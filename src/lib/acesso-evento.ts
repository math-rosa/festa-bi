import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const COOKIE_EVENTO = "chopp_bi_evento";
export const DURACAO_CONVITE = 7 * 24 * 60 * 60;
export const chaveEvento = () => process.env.EVENT_INVITE_KEY?.trim() || null;

function igual(a: string, b: string) {
  const digest = (valor: string) => createHash("sha256").update(valor).digest();
  return timingSafeEqual(digest(a), digest(b));
}

export function conviteValido(convite: string) {
  const chave = chaveEvento();
  return chave !== null && igual(chave, convite);
}

export function sessaoEvento(chave: string) {
  return createHmac("sha256", chave).update(COOKIE_EVENTO).digest("hex");
}

export function temAcessoEvento(req: Request) {
  const chave = chaveEvento();
  if (!chave) return true;
  const cookie = req.headers.get("cookie")?.match(/(?:^|;\s*)chopp_bi_evento=([a-f0-9]{64})(?:;|$)/)?.[1];
  return Boolean(cookie && igual(cookie, sessaoEvento(chave)));
}

export function caminhoConvite(destino: "/copo" | "/dashboard") {
  const chave = chaveEvento();
  const parametros = new URLSearchParams({ destino });
  if (!chave) return `/?${parametros}`;
  parametros.set("convite", chave);
  return `/api/evento?${parametros}`;
}

export function caminhoCompartilhamento() {
  return chaveEvento() ? caminhoConvite("/copo") : "/";
}
