import { cacheCurto, comAcessoEvento } from "@/lib/api";
import { db } from "@/lib/db";
import { calcularDashboard, calcularSocial } from "@/lib/stats";

async function _GET() {
  const [{ participantes, copos, mensagens, reacoes }, ajustes] = await Promise.all([db.listarFeed(), db.ajustes()]);
  const painel = calcularDashboard(participantes, copos, ajustes, mensagens, ajustes.encerradaEm ? Date.parse(ajustes.encerradaEm) : undefined);
  return Response.json({ ...painel, social: calcularSocial(participantes, copos, mensagens, reacoes) }, {
    headers: cacheCurto(5),
  });
}

export const GET = comAcessoEvento(_GET);
