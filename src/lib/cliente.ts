"use client";

import { useSyncExternalStore } from "react";
import type { TipoPublicacao } from "./types";

type Extras = { marcados?: string[]; missao?: string | null };

function anexarExtras(formulario: FormData, { marcados = [], missao }: Extras) {
  for (const id of marcados) formulario.append("marcados", id);
  if (missao) formulario.set("missao", missao);
}

export function publicarMomento(token: string, envio: string, tipo: TipoPublicacao, texto: string, foto?: Blob, extras: Extras = {}) {
  const formulario = new FormData();
  anexarExtras(formulario, extras);
  formulario.set("tipo", tipo);
  formulario.set("texto", texto.trim());
  if (foto) formulario.set("foto", foto, "momento.jpg");
  return fetch("/api/feed/mensagens", { method: "POST", headers: { "x-token": token, "x-envio-id": envio }, body: formulario });
}

/** Registra o drink principal, que sempre leva uma selfie. */
export function registrarDrink(token: string, envio: string, foto: Blob, legenda: string, extras: Extras = {}) {
  const formulario = new FormData();
  anexarExtras(formulario, extras);
  formulario.set("foto", foto, "selfie.jpg");
  if (legenda.trim()) formulario.set("legenda", legenda.trim());
  return fetch("/api/copos", { method: "POST", headers: { "x-token": token, "x-envio-id": envio }, body: formulario });
}

const CHAVE = "dashboard-alcoolico:token";
const COOKIE = "chopp_bi_token";
const EVENTO_TOKEN = "chopp-bi:token";
const DIAS_30 = 60 * 60 * 24 * 30;

export function idEnvio() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function lerCookie(): string | null {
  if (typeof document === "undefined") return null;
  const partes = document.cookie ? document.cookie.split("; ") : [];
  for (const parte of partes) {
    const eq = parte.indexOf("=");
    if (eq > 0 && parte.slice(0, eq) === COOKIE) {
      try {
        const valor = decodeURIComponent(parte.slice(eq + 1));
        return valor || null;
      } catch {
        return null;
      }
    }
  }
  return null;
}

function gravarCookie(valor: string, maxAgeSeg: number) {
  if (typeof document === "undefined") return;
  const seguro = typeof window !== "undefined" && window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${COOKIE}=${encodeURIComponent(valor)}; Path=/; SameSite=Lax; Max-Age=${maxAgeSeg}${seguro}`;
}

export const lerToken = (): string | null => {
  if (typeof window === "undefined") return null;
  let token: string | null = null;
  try {
    token = localStorage.getItem(CHAVE);
  } catch {
    token = null;
  }
  if (token) return token;

  const doCookie = lerCookie();
  if (doCookie) {
    try {
      localStorage.setItem(CHAVE, doCookie);
    } catch {
      // Safari privado ou WebView com localStorage restrito: cookie segue ativo.
    }
    return doCookie;
  }
  return null;
};

export const salvarToken = (t: string) => {
  try {
    localStorage.setItem(CHAVE, t);
  } catch {
    // Segue usando cookie como persistência principal se localStorage falhar.
  }
  gravarCookie(t, DIAS_30);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENTO_TOKEN));
};

export const esquecerToken = () => {
  try {
    localStorage.removeItem(CHAVE);
  } catch {
    // Ignora falha de acesso ao storage.
  }
  gravarCookie("", 0);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENTO_TOKEN));
};

const assinarStorage = (avisar: () => void) => {
  window.addEventListener("storage", avisar);
  window.addEventListener(EVENTO_TOKEN, avisar);
  return () => {
    window.removeEventListener("storage", avisar);
    window.removeEventListener(EVENTO_TOKEN, avisar);
  };
};

/**
 * Token do participante salvo neste aparelho (localStorage + cookie).
 * `undefined` enquanto ainda não dá para saber (renderização no servidor), `null` se não houver cadastro.
 */
export function useToken(): string | null | undefined {
  return useSyncExternalStore(assinarStorage, lerToken, () => undefined);
}

/** Reduz a foto no próprio celular antes de enviar (lado maior = `max` px, JPEG). */
export async function comprimirFoto(arquivo: File, max = 900, qualidade = 0.8) {
  const bitmap = typeof createImageBitmap === "function"
    ? await createImageBitmap(arquivo, { imageOrientation: "from-image" }).catch(() => null)
    : null;
  const fonte: CanvasImageSource & { width: number; height: number } =
    bitmap ?? (await carregarImagem(arquivo));
  const escala = Math.min(1, max / Math.max(fonte.width, fonte.height));
  const w = Math.round(fonte.width * escala);
  const h = Math.round(fonte.height * escala);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(fonte, 0, 0, w, h);
  bitmap?.close();
  try {
    const blob = await new Promise<Blob>((ok, erro) =>
      canvas.toBlob((b) => (b ? ok(b) : erro(new Error("Falha ao processar a foto"))), "image/jpeg", qualidade),
    );
    return { blob, largura: w, altura: h };
  } finally {
    // Libera memória de GPU no iOS Safari após fotos de alta resolução.
    canvas.width = 0;
    canvas.height = 0;
  }
}

function carregarImagem(arquivo: File): Promise<HTMLImageElement> {
  return new Promise((ok, erro) => {
    const img = new Image();
    const url = URL.createObjectURL(arquivo);
    img.onload = () => {
      URL.revokeObjectURL(url);
      ok(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      erro(new Error("Não consegui abrir a foto"));
    };
    img.src = url;
  });
}

export const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** "há 5 min", "há 2 h" ou "agora". */
export function haQuanto(iso: string, agora: number) {
  const minutos = Math.floor((agora - Date.parse(iso)) / 60_000);
  if (minutos < 1) return "agora";
  if (minutos < 60) return `há ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  return horas < 24 ? `há ${horas} h` : `há ${Math.floor(horas / 24)} d`;
}

/** "Bia", "Bia e Dani" ou "Bia, Dani e Rafa". */
export const listarNomes = (nomes: string[]) => new Intl.ListFormat("pt-BR", { type: "conjunction" }).format(nomes);

export const num = (n: number, casas = 0) =>
  n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });

export class ErroResposta extends Error {
  constructor(public status: number, mensagem: string) {
    super(mensagem);
  }
}

/**
 * Lê a resposta de uma rota da API como JSON sem quebrar quando o corpo vem vazio ou em HTML
 * (ex.: erro 500 da plataforma ou 413 por foto grande). Lança Error com mensagem legível se !ok.
 */
export async function lerResposta<T = Record<string, unknown>>(r: Response): Promise<T> {
  const texto = await r.text();
  let dados: (T & { erro?: string }) | null = null;
  try {
    dados = texto ? JSON.parse(texto) : null;
  } catch {
    dados = null;
  }
  if (!r.ok) {
    if (dados?.erro) throw new ErroResposta(r.status, dados.erro);
    if (r.status === 413) throw new ErroResposta(r.status, "A foto ficou grande demais para enviar. Tente de novo.");
    throw new ErroResposta(r.status, `Erro no servidor (HTTP ${r.status}). Tente de novo em instantes.`);
  }
  if (dados === null) throw new Error("O servidor respondeu vazio. Tente de novo.");
  return dados;
}
