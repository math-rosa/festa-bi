import { cacheCurto, comAcessoEvento } from "@/lib/api";
import { db } from "@/lib/db";
import { calcularDashboard, calcularSocial } from "@/lib/stats";

async function _GET() {
  const [dados, ajustes] = await Promise.all([db.listarFeed(), db.ajustes()]);
  const painel = calcularDashboard(dados, ajustes, ajustes.encerradaEm ? Date.parse(ajustes.encerradaEm) : undefined);
  return Response.json({ ...painel, social: calcularSocial(dados) }, {
    headers: cacheCurto(5),
  });
}

export const GET = comAcessoEvento(_GET);
