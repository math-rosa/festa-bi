import { TEMA } from "@/lib/tema";
import "server-only";
import { after } from "next/server";
import { sendNotification } from "web-push";
import { db } from "./db";
import { descreverMudancaPodio } from "./stats";
import type { InscricaoPush } from "./types";

export function configuracaoPush() {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || "https://github.com/math-rosa/festa-bi";
  return publicKey && privateKey ? { publicKey, privateKey, subject } : null;
}

export function endpointPushValido(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== "string" || endpoint.length > 4096) return false;
  try {
    const url = new URL(endpoint);
    const host = url.hostname;
    return endpoint === url.href && url.protocol === "https:" && !url.port && !url.username && !url.password && !url.hash &&
      (host === "fcm.googleapis.com" || host === "updates.push.services.mozilla.com" ||
        host === "web.push.apple.com" || host.endsWith(".push.apple.com") || host.endsWith(".notify.windows.com"));
  } catch {
    return false;
  }
}

type Aviso = { titulo: string; mensagem: string; destino: "/feed" | "/dashboard" | "/inicio" | "/retrospectiva"; tag: string };

async function entregar(
  inscricao: InscricaoPush,
  aviso: Aviso,
  vapidDetails: NonNullable<ReturnType<typeof configuracaoPush>>,
) {
  if (!endpointPushValido(inscricao.endpoint)) return false;
  try {
    const retrospectiva = aviso.destino === "/retrospectiva";
    await sendNotification(inscricao, JSON.stringify(aviso), {
      vapidDetails, TTL: retrospectiva ? 86400 : 300, timeout: 4000,
      ...(retrospectiva && { topic: aviso.tag }),
    });
    return true;
  } catch (erro) {
    const status = (erro as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) {
      await db.apagarInscricaoPush(inscricao.endpoint, inscricao.participanteId, inscricao.keys.auth);
    } else {
      console.warn("[notificações] envio indisponível", status ?? "timeout ou erro de conexão");
    }
    return false;
  }
}

export type EnvioRetrospectiva = { configurado: boolean; inscritos: number; enviados: number };

export async function avisarRetrospectiva(encerradaEm: string): Promise<EnvioRetrospectiva> {
  const vapid = configuracaoPush();
  if (!vapid) return { configurado: false, inscritos: 0, enviados: 0 };

  const inscricoes = await db.listarInscricoesPush();
  const aviso: Aviso = {
    titulo: `A retrospectiva do ${TEMA.nomeApp} chegou`,
    mensagem: "Veja as fotos da festa, do primeiro brinde aos créditos.",
    destino: "/retrospectiva",
    tag: `retrospectiva-${Date.parse(encerradaEm)}`,
  };
  let enviados = 0;
  for (let indice = 0; indice < inscricoes.length; indice += 25) {
    const lote = inscricoes.slice(indice, indice + 25);
    const resultados = await Promise.allSettled(lote.map((inscricao) => entregar(inscricao, aviso, vapid)));
    enviados += resultados.filter((r) => r.status === "fulfilled" && r.value).length;
  }
  return { configurado: true, inscritos: inscricoes.length, enviados };
}

/** Avisa só quem foi marcado num brinde em grupo: a confirmação é feita no Início. */
export function avisarMarcados(marcados: string[], autor: string) {
  const vapid = configuracaoPush();
  if (!vapid || marcados.length === 0) return;
  after(async () => {
    const inscricoes = (await db.listarInscricoesPush()).filter((i) => marcados.includes(i.participanteId));
    const aviso: Aviso = { titulo: `${autor} brindou com você!`, mensagem: "Confirme no app e ganhe 1 brinde.", destino: "/inicio", tag: "brinde-em-grupo" };
    await Promise.allSettled(inscricoes.map((inscricao) => entregar(inscricao, aviso, vapid)));
  });
}

/** Avisa todos os aparelhos inscritos quando a organização lança uma missão relâmpago. */
export function avisarMissao(texto: string, inicio: string) {
  const vapid = configuracaoPush();
  if (!vapid) return;
  const aviso: Aviso = { titulo: "Missão relâmpago!", mensagem: texto, destino: "/inicio", tag: `missao-${Date.parse(inicio)}` };
  after(async () => {
    const inscricoes = await db.listarInscricoesPush();
    for (let indice = 0; indice < inscricoes.length; indice += 25) {
      await Promise.allSettled(inscricoes.slice(indice, indice + 25).map((inscricao) => entregar(inscricao, aviso, vapid)));
    }
  });
}

/**
 * Aviso automático para todos: mudança no pódio (top 3 do ranking individual), para
 * todos os inscritos. A mesma mudança aparece como narração no feed.
 * Chamado depois de mudanças em brindes ou perfis que podem alterar o placar.
 */
export function avisarMudancaPodio() {
  const vapid = configuracaoPush();
  if (!vapid) return;
  after(async () => {
    const mudanca = await db.registrarPodioPush();
    if (!mudanca) return;
    const [inscricoes, { participantes }] = await Promise.all([db.listarInscricoesPush(), db.tudo()]);
    if (inscricoes.length === 0) return;
    const nomes = new Map(participantes.map((p) => [p.id, p.nome]));
    const texto = descreverMudancaPodio(mudanca.antes, mudanca.depois, (id) => nomes.get(id) ?? "Alguém");
    if (!texto) return;
    const aviso: Aviso = { titulo: "Mudança no pódio 🏆", mensagem: texto, destino: "/feed", tag: "podio" };
    for (let indice = 0; indice < inscricoes.length; indice += 25) {
      await Promise.allSettled(inscricoes.slice(indice, indice + 25).map((inscricao) => entregar(inscricao, aviso, vapid)));
    }
  });
}
