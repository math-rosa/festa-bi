import { comAcessoEvento } from "@/lib/api";
import { db } from "@/lib/db";
import { calcularLinhaDoTempo } from "@/lib/stats";

async function _GET() {
  const { participantes, copos } = await db.tudo();
  return Response.json(calcularLinhaDoTempo(participantes, copos), {
    headers: { "Cache-Control": "no-store" },
  });
}

export const GET = comAcessoEvento(_GET);
