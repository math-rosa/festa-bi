import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { NextResponse } from "next/server";
import { adminKey } from "./config";
import { db } from "./db";

const COOKIE = "chopp_bi_admin";
const DURACAO = 8 * 60 * 60;
// Perfis que entram no /admin pelo botão em "Meu perfil": IDs separados por vírgula em ADMIN_PARTICIPANT_IDS.
const perfisAdmin = new Set((process.env.ADMIN_PARTICIPANT_IDS?.split(",") ?? [])
  .map((id) => id.trim().toLowerCase()).filter((id) => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)));

export const perfilEhAdmin = (id: string) => perfisAdmin.has(id);
export const adminPorPerfilConfigurado = () => perfisAdmin.size > 0;

type EscopoAdmin = "senha" | "perfil";
const digest = (valor: string) => createHash("sha256").update(valor).digest();
const assinatura = (chave: string, dados: string, escopo: EscopoAdmin) =>
  createHmac("sha256", chave).update(`${COOKIE}:${escopo === "perfil" ? "perfil:" : ""}${dados}`).digest("hex");

export function senhaAdminValida(chave: string, informada: unknown) {
  return typeof informada === "string" && informada.length <= 1024 && timingSafeEqual(digest(chave), digest(informada));
}

function temSessaoAdmin(req: Request, chave: string | null, escopo: EscopoAdmin) {
  const cookie = req.headers.get("cookie")?.match(/(?:^|;\s*)chopp_bi_admin=(\d{13}\.[a-f0-9]{24})\.([a-f0-9]{64})(?:;|$)/);
  if (!chave || !cookie || Number(cookie[1].split(".")[0]) <= Date.now()) return false;
  return timingSafeEqual(Buffer.from(assinatura(chave, cookie[1], escopo), "hex"), Buffer.from(cookie[2], "hex"));
}

export function tokenDoPerfil(req: Request) {
  return req.headers.get("cookie")?.match(/(?:^|;\s*)chopp_bi_token=([\w-]{1,128})(?:;|$)/)?.[1] ?? null;
}

export async function tokenEhDeAdmin(token: string) {
  const perfil = await db.participantePorToken(token);
  return !!perfil && perfilEhAdmin(perfil.id);
}

export async function temAcessoAdmin(req: Request) {
  if (temSessaoAdmin(req, adminKey(), "senha")) return true;
  const token = tokenDoPerfil(req);
  return !!token && temSessaoAdmin(req, token, "perfil") && await tokenEhDeAdmin(token);
}

export function gravarSessaoAdmin(resposta: NextResponse, req: Request, chave?: string, escopo: EscopoAdmin = "senha") {
  const dados = `${Date.now() + DURACAO * 1000}.${randomBytes(12).toString("hex")}`;
  resposta.cookies.set(COOKIE, chave ? `${dados}.${assinatura(chave, dados, escopo)}` : "", {
    httpOnly: true,
    sameSite: "strict",
    secure: Boolean(process.env.VERCEL) || new URL(req.url).protocol === "https:",
    path: "/",
    maxAge: chave ? DURACAO : 0,
  });
  return resposta;
}
