import { comAcessoEvento } from "@/lib/api";
import { FEED_ATIVO } from "@/lib/config";
import { db } from "@/lib/db";
import { calcularEventosFeed, calcularFeed, eventosVisiveis } from "@/lib/stats";

async function _GET(req: Request) {
  if (!FEED_ATIVO) return Response.json({ erro: "O feed da festa foi encerrado." }, { status: 410, headers: { "Cache-Control": "no-store" } });
  const token = req.headers.get("x-token") ?? "";
  const [eu, dados, ajustes] = await Promise.all([
    token ? db.participantePorToken(token) : Promise.resolve(null),
    db.listarFeed(),
    db.ajustes(),
  ]);
  const feed = calcularFeed(dados.participantes, dados.copos, dados.mensagens, dados.reacoes, eu?.id ?? null);
  const eventos = eventosVisiveis(calcularEventosFeed(dados.participantes, dados.copos, ajustes, dados.mensagens), feed.itens);
  return Response.json(
    { ...feed, eventos, meuId: eu?.id ?? null, encerradaEm: ajustes.encerradaEm },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export const GET = comAcessoEvento(_GET);
