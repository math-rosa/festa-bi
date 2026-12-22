import { comAcessoEvento } from "@/lib/api";
import { db } from "@/lib/db";
import { listaEquipes } from "@/lib/equipes";

/** Equipes aceitas no cadastro (fixas + criadas no /admin) e se a festa já foi encerrada. */
async function _GET() {
  const ajustes = await db.ajustes();
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (ajustes.encerradaEm) headers.set("x-festa-encerrada", "1");
  return Response.json(listaEquipes(ajustes.equipesExtras), { headers });
}

export const GET = comAcessoEvento(_GET);
