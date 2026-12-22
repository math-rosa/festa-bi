import { perfilEhAdmin } from "@/lib/acesso-admin";
import { comAcessoEvento, festaEncerrada, limparTexto } from "@/lib/api";
import { convitesPendentes, missaoAtiva } from "@/lib/brindar";
import { db } from "@/lib/db";
import { equipeOficial } from "@/lib/equipes";
import { apagarFotos, fotoUrl, salvarFoto } from "@/lib/fotos";
import { avisarMudancaPodio } from "@/lib/notificacoes";
import { calcularBrindes } from "@/lib/pontos";
import { calcularDashboard, calcularSocial, chaveArea, fotoPerfilPublica, selfiePublica } from "@/lib/stats";
import { TIPOS_REGISTRO, type FotoPublicada, type Participante, type SelfiePerfil, type TipoRegistro } from "@/lib/types";

async function responderPerfil(eu: Participante, resumido = false) {
  const [dados, ajustes] = await Promise.all([db.listarFeed(), db.ajustes()]);
  const { participantes, copos, mensagens } = dados;
  const painel = calcularDashboard(dados, ajustes);
  const placar = calcularBrindes(dados);
  const missao = missaoAtiva(ajustes);
  const social = calcularSocial(dados);
  const minhasPublicacoes = mensagens.filter((m) => m.participanteId === eu.id);
  const idx = painel.ranking.findIndex((r) => r.id === eu.id);
  const minhaLinha = idx >= 0 ? painel.ranking[idx] : null;
  const posicao = minhaLinha && minhaLinha.brindes > 0 ? idx + 1 : null;

  const areasComBrindes = painel.areas.filter((a) => a.brindes > 0);
  const minhaAreaChave = chaveArea(eu.area);
  const idxArea = areasComBrindes.findIndex((a) => chaveArea(a.area) === minhaAreaChave);
  const posicaoArea = idxArea >= 0 ? idxArea + 1 : null;

  const essencial = {
    brindes: minhaLinha?.brindes ?? 0,
    posicao,
    encerradaEm: ajustes.encerradaEm,
    ritmo: placar.ritmo(eu.id),
    convites: ajustes.encerradaEm ? [] : convitesPendentes(dados, eu.id),
    missao: missao && { ...missao, cumprida: placar.missaoCumprida(eu.id, missao.inicio) },
    meta: { brindes: ajustes.metaBrindes, total: placar.total },
  };
  if (resumido) {
    return Response.json({ ...essencial, participante: { nome: eu.nome, foto: minhaLinha?.foto ?? null } }, { headers: { "Cache-Control": "no-store" } });
  }

  const meus = copos.filter((c) => c.participanteId === eu.id);
  const selfieDoPerfil = eu.fotoPerfilCopoId ? meus.find((c) => c.id === eu.fotoPerfilCopoId) : undefined;
  const selfies: SelfiePerfil[] = meus.flatMap((c) => {
    const foto = selfiePublica(c);
    return foto ? [{ copoId: c.id, foto, criadoEm: c.criadoEm }] : [];
  });
  const fotosPublicadas: FotoPublicada[] = [
    ...selfies.map(({ copoId, foto, criadoEm }) => ({ id: copoId, foto, criadoEm, tipo: "chopp" as const })),
    ...minhasPublicacoes.flatMap((m) => {
      const foto = fotoUrl(m.foto ?? null);
      return foto && !m.copoId && !m.mensagemId
        ? [{ id: m.id, foto, criadoEm: m.criadoEm, tipo: m.tipoPublicacao ?? "foto" }]
        : [];
    }),
  ].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
  return Response.json(
    {
      participante: { ...eu, fotoPerfil: fotoPerfilPublica(eu, selfieDoPerfil) },
      administrador: perfilEhAdmin(eu.id),
      ...essencial,
      posicaoArea,
      totalAreas: areasComBrindes.length,
      ultimoCopo: meus.at(-1)?.criadoEm ?? null,
      medalhas: social.medalhas[eu.id] ?? [],
      resumo: {
        aguas: minhaLinha?.aguas ?? 0,
        drinks: minhaLinha?.drinks ?? 0,
        fotos: selfies.length + minhasPublicacoes.filter((m) => m.foto).length,
        recados: minhasPublicacoes.filter((m) => !m.tipoPublicacao).length,
        participantes: participantes.length,
      },
      fotos: selfies.slice(-6).map(({ foto }) => foto),
      selfiesPerfil: selfies.reverse(),
      fotosPublicadas,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

async function _GET(req: Request) {
  const token = req.headers.get("x-token") ?? "";
  const eu = token ? await db.participantePorToken(token) : null;
  if (!eu) return Response.json({ erro: "Participante não encontrado." }, { status: 404 });
  const parametros = new URL(req.url).searchParams;
  if (parametros.get("somenteId") === "1") {
    return Response.json({ id: eu.id }, { headers: { "Cache-Control": "no-store" } });
  }
  // O Início consulta a cada poucos segundos e só precisa do placar e dos convites.
  return responderPerfil(eu, parametros.get("resumido") === "1");
}

async function descartarFoto(chave: string) {
  await apagarFotos([chave]).catch((erro) => console.error("[perfil] falha ao remover foto:", erro));
}

async function _PATCH(req: Request) {
  const token = req.headers.get("x-token") ?? "";
  const eu = token ? await db.participantePorToken(token) : null;
  if (!eu) return Response.json({ erro: "Entre na festa para editar seu perfil." }, { status: 401 });

  if (req.headers.get("content-type")?.startsWith("application/json")) {
    const dados = await req.json().catch(() => null);
    const { id, tipo } = dados ?? {};
    if (typeof id !== "string" || !id || id.length > 128 || typeof tipo !== "string" || !Object.hasOwn(TIPOS_REGISTRO, tipo)) {
      return Response.json({ erro: "Escolha a foto e o tipo de registro." }, { status: 400 });
    }
    const resultado = await db.editarTipoFoto(id, eu.id, tipo as TipoRegistro);
    if (resultado === "encerrada") return festaEncerrada();
    if (resultado === "ausente") return Response.json({ erro: "Essa foto não está disponível no seu perfil." }, { status: 404 });
    avisarMudancaPodio();
    const atualizado = await db.participantePorToken(token);
    return atualizado ? responderPerfil(atualizado) : Response.json({ erro: "Participante não encontrado." }, { status: 404 });
  }

  const form = await req.formData().catch(() => null);
  const nome = limparTexto(form?.get("nome"), 40);
  const area = equipeOficial(limparTexto(form?.get("area"), 40), (await db.ajustes()).equipesExtras);
  if (nome.length < 2) return Response.json({ erro: "Informe seu nome." }, { status: 400 });
  if (!area) return Response.json({ erro: "Escolha sua equipe na lista." }, { status: 400 });

  const arquivo = form?.get("foto");
  const copoSelecionado = form?.get("fotoPerfilCopoId");
  const removerFoto = form?.get("removerFoto") === "1";
  if (copoSelecionado != null && (
    typeof copoSelecionado !== "string" || !copoSelecionado || copoSelecionado.length > 128 || arquivo != null || removerFoto
  )) {
    return Response.json({ erro: "Escolha uma selfie ou envie uma nova foto." }, { status: 400 });
  }
  let fotoPerfil: string | null | undefined = removerFoto ? null : undefined;
  if (arquivo != null) {
    if (!(arquivo instanceof Blob) || arquivo.type !== "image/jpeg" || arquivo.size < 4) {
      return Response.json({ erro: "Escolha uma foto válida." }, { status: 400 });
    }
    if (arquivo.size > 3 * 1024 * 1024) return Response.json({ erro: "A foto é grande demais." }, { status: 413 });
    const assinatura = new Uint8Array(await arquivo.slice(0, 3).arrayBuffer());
    if (assinatura[0] !== 0xff || assinatura[1] !== 0xd8 || assinatura[2] !== 0xff) {
      return Response.json({ erro: "Escolha uma foto válida." }, { status: 400 });
    }
    fotoPerfil = await salvarFoto(arquivo);
  }

  let resultado: Awaited<ReturnType<typeof db.atualizarPerfil>>;
  try {
    resultado = await db.atualizarPerfil(eu.id, { nome, area, fotoPerfil, fotoPerfilCopoId: copoSelecionado ?? undefined });
  } catch (erro) {
    if (fotoPerfil) {
      // Se a confirmação da gravação se perdeu, confira a referência antes de remover o arquivo.
      const leitura = await db.participantePorToken(token).then((perfil) => ({ perfil })).catch(() => null);
      if (leitura && leitura.perfil?.fotoPerfil !== fotoPerfil) await descartarFoto(fotoPerfil);
    }
    throw erro;
  }
  if (typeof resultado === "string") {
    if (fotoPerfil) await descartarFoto(fotoPerfil);
    if (resultado === "selfieIndisponivel") {
      return Response.json({ erro: "Essa selfie está indisponível. Escolha outra foto." }, { status: 404 });
    }
    return resultado === "conflito"
      ? Response.json({ erro: "Já existe um perfil com esse nome e equipe." }, { status: 409 })
      : Response.json({ erro: "Entre na festa para editar seu perfil." }, { status: 401 });
  }
  if (resultado.fotoAnterior && resultado.fotoAnterior !== resultado.participante.fotoPerfil) {
    await descartarFoto(resultado.fotoAnterior);
  }
  return responderPerfil(resultado.participante);
}

export const GET = comAcessoEvento(_GET);
export const PATCH = comAcessoEvento(_PATCH);
