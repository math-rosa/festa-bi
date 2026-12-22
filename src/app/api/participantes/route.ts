import { TEMA } from "@/lib/tema";
import { createHash } from "node:crypto";
import { comAcessoEvento, festaEncerrada, limparTexto } from "@/lib/api";
import { db } from "@/lib/db";
import { equipeOficial } from "@/lib/equipes";
import { hashRecuperacao, tokenDeRecuperacao } from "@/lib/recuperacao";

async function _POST(req: Request) {
  const body = await req.json().catch(() => null);
  const nome = limparTexto(body?.nome, 40);
  const area = equipeOficial(limparTexto(body?.area, 40), (await db.ajustes()).equipesExtras);

  if (nome.length < 2) return Response.json({ erro: "Informe seu nome." }, { status: 400 });
  if (!area) return Response.json({ erro: "Escolha sua equipe na lista." }, { status: 400 });
  if (body?.acao !== "resgatarCadastro" && (body?.acao === "recuperar" || body?.codigo)) {
    return Response.json({ erro: `Abra o ${TEMA.nomeApp} onde você fez o cadastro.` }, { status: 410 });
  }

  const envio = req.headers.get("x-envio-id");
  if (envio !== null && !/^[0-9a-f]{32}$/.test(envio))
    return Response.json({ erro: "Identificador de cadastro inválido." }, { status: 400 });
  if (body?.acao === "resgatarCadastro") {
    const codigo = typeof body.codigo === "string" ? body.codigo.trim().toLowerCase() : "";
    if (!envio || !/^[a-f0-9]{24}$/.test(codigo)) {
      return Response.json({ erro: "Informe o código de recuperação enviado pela organização." }, { status: 400 });
    }
    const existente = await db.participantePorNomeArea(nome, area);
    const token = tokenDeRecuperacao(codigo, envio);
    const perfil = existente && await db.recuperarCadastro(existente, hashRecuperacao(codigo), token);
    if (!perfil) {
      return Response.json({ erro: "Confira o nome, o time e o código. Se o código expirou, peça outro à organização." }, { status: 403 });
    }
    return Response.json({
      token,
      participante: { id: perfil.id, nome: perfil.nome, area: perfil.area },
      retomado: true,
    }, { headers: { "Cache-Control": "no-store" } });
  }
  const tokenCadastro = envio ? createHash("sha256").update(`cadastro:${envio}`).digest("base64url") : undefined;
  let existente = await db.participantePorNomeArea(nome, area);
  if (!existente) {
    const p = await db.criarParticipante(nome, area, tokenCadastro);
    if (p) return Response.json({ token: p.token, participante: { id: p.id, nome: p.nome, area: p.area } });
    existente = await db.participantePorNomeArea(nome, area);
  }
  if (existente) {
    if (existente.token !== tokenCadastro) {
      return Response.json(
        {
          erro: "Já existe um perfil com esse nome e equipe. Informe o código da organização para recuperar seu cadastro.",
          recuperacaoDisponivel: true,
        },
        { status: 409 },
      );
    }
    return Response.json({
      token: existente.token,
      participante: { id: existente.id, nome: existente.nome, area: existente.area },
      retomado: true,
    });
  }

  if ((await db.ajustes()).encerradaEm) return festaEncerrada();
  return Response.json({ erro: "Tente entrar novamente." }, { status: 409 });
}

export const POST = comAcessoEvento(_POST);
