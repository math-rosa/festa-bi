import "server-only";
import { createHash, randomBytes } from "node:crypto";

export const DURACAO_RECUPERACAO_MINUTOS = 30;
export const gerarCodigoRecuperacao = () => randomBytes(12).toString("hex");
export const hashRecuperacao = (codigo: string) => createHash("sha256").update(`recuperacao:${codigo}`).digest("hex");

export function tokenDeRecuperacao(codigo: string, envio: string) {
  return createHash("sha256").update(`cadastro-recuperado:${codigo}:${envio}`).digest("base64url");
}
