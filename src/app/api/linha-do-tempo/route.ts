import { comAcessoEvento } from "@/lib/api";
import { db } from "@/lib/db";
import { calcularLinhaDoTempo } from "@/lib/stats";

async function _GET() {
  return Response.json(calcularLinhaDoTempo(await db.listarFeed()), {
    headers: { "Cache-Control": "no-store" },
  });
}

export const GET = comAcessoEvento(_GET);
