import { cacheCurto, comAcessoEvento } from "@/lib/api";
import { db } from "@/lib/db";

/** Missão relâmpago ativa (ou null), consultada pelo banner que aparece em todas as telas da festa. */
async function _GET() {
  const { missao, encerradaEm } = await db.ajustes();
  const ativa = missao && !encerradaEm && Date.parse(missao.fim) > Date.now() ? missao : null;
  return Response.json({ missao: ativa, agora: new Date().toISOString() }, { headers: cacheCurto(10) });
}

export const GET = comAcessoEvento(_GET);
