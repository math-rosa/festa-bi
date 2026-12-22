import { comAcessoEvento, festaEncerrada } from "@/lib/api";
import { db } from "@/lib/db";
import { ehTipoReacao } from "@/lib/reacoes";
import { resumirReacoes } from "@/lib/stats";

async function _POST(req: Request) {
  const token = req.headers.get("x-token") ?? "";
  const eu = token ? await db.participantePorToken(token) : null;
  if (!eu) return Response.json({ erro: "Cadastre-se primeiro para reagir no feed." }, { status: 401 });

  const corpo = await req.json().catch(() => null);
  const alvoTipo = corpo?.alvoTipo;
  const alvoId = typeof corpo?.alvoId === "string" ? corpo.alvoId.trim() : "";
  const emoji = typeof corpo?.emoji === "string" ? corpo.emoji : "";

  if ((alvoTipo !== "copo" && alvoTipo !== "mensagem") || !alvoId || !ehTipoReacao(emoji)) {
    return Response.json({ erro: "Reação inválida." }, { status: 400 });
  }

  if (emoji === "foto-capa") {
    const copo = alvoTipo === "copo" ? await db.copoPorId(alvoId) : null;
    const mensagem = alvoTipo === "mensagem" ? await db.mensagemPorId(alvoId) : null;
    if (!copo && !mensagem) {
      return Response.json({ erro: "Publicação não encontrada." }, { status: 404 });
    }
    if (!(copo?.foto && !copo.fotoOculta) && !(mensagem?.foto && !mensagem.copoId)) {
      return Response.json({ erro: "Vote em uma publicação com foto." }, { status: 400 });
    }
  } else if (!(await db.existeAlvo(alvoTipo, alvoId))) {
    return Response.json({ erro: "Publicação não encontrada." }, { status: 404 });
  }

  const resultado = await db.alternarReacao(alvoTipo, alvoId, eu.id, emoji);
  if (!resultado) {
    if ((await db.ajustes()).encerradaEm) return festaEncerrada();
    return Response.json({ erro: "A publicação mudou. Atualize o feed e tente novamente." }, { status: 409 });
  }
  const { ativo } = resultado;
  const reacoes = await db.reacoesDoAlvo(alvoTipo, alvoId);
  return Response.json({ ativo, ...resumirReacoes(reacoes, eu.id) });
}

export const POST = comAcessoEvento(_POST);
