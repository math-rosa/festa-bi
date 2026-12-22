import { comAcessoEvento, festaEncerrada } from "@/lib/api";
import { convitesPendentes, placarDoRegistro } from "@/lib/brindar";
import { db } from "@/lib/db";
import { avisarMudancaPodio } from "@/lib/notificacoes";
import { calcularBrindes } from "@/lib/pontos";

/** POST /api/marcacoes: quem foi marcado confirma ou recusa o brinde em grupo no próprio celular. */
async function _POST(req: Request) {
  const token = req.headers.get("x-token") ?? "";
  const eu = token ? await db.participantePorToken(token) : null;
  if (!eu) return Response.json({ erro: "Entre na festa para confirmar o brinde." }, { status: 401 });
  const corpo = await req.json().catch(() => null);
  const { registroId, aceitar } = corpo ?? {};
  if (typeof registroId !== "string" || !registroId || registroId.length > 128 || typeof aceitar !== "boolean") {
    return Response.json({ erro: "Escolha o brinde que você quer confirmar." }, { status: 400 });
  }
  if (aceitar) {
    const dados = await db.listarFeed();
    const convite = convitesPendentes(dados, eu.id).find((c) => c.registroId === registroId);
    if (convite && !convite.galera && calcularBrindes(dados).ritmo(eu.id).pausado) {
      return Response.json({ erro: "Agora vai uma água! Depois dela você confirma este brinde." }, { status: 409 });
    }
  }
  const resultado = await db.responderMarcacao(registroId, eu.id, aceitar);
  if (resultado === "encerrada") return festaEncerrada();
  if (resultado === "ausente") return Response.json({ erro: "Este brinde não está mais disponível." }, { status: 404 });
  if (resultado === "confirmada") avisarMudancaPodio();
  return Response.json({ placar: await placarDoRegistro(`${registroId}:${eu.id}`, eu.id) });
}

export const POST = comAcessoEvento(_POST);
