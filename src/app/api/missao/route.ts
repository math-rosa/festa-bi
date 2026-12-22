import { cacheCurto, comAcessoEvento } from "@/lib/api";
import { missaoAtiva } from "@/lib/brindar";
import { db } from "@/lib/db";

/** Missão relâmpago ativa (ou null), consultada pelo banner que aparece em todas as telas da festa. */
async function _GET() {
  return Response.json({ missao: missaoAtiva(await db.ajustes()), agora: new Date().toISOString() }, { headers: cacheCurto(10) });
}

export const GET = comAcessoEvento(_GET);
