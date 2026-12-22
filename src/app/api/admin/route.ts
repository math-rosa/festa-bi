import { NextResponse } from "next/server";
import { adminPorPerfilConfigurado, gravarSessaoAdmin, perfilEhAdmin, senhaAdminValida, temAcessoAdmin, tokenDoPerfil, tokenEhDeAdmin } from "@/lib/acesso-admin";
import { caminhoCompartilhamento, caminhoConvite, chaveEvento } from "@/lib/acesso-evento";
import { comErros, limparTexto } from "@/lib/api";
import { adminKey, MAX_COPO_PADRAO_ML, MAX_VOLUME_REGISTRO_ML } from "@/lib/config";
import { db } from "@/lib/db";
import { equipeOficial, MAX_EQUIPES_EXTRAS, nomeEquipeNova } from "@/lib/equipes";
import { ehGenero, generoDe } from "@/lib/genero";
import { chaveArea, chaveNome, ehDrink } from "@/lib/stats";
import { apagarFotos, fotoUrl } from "@/lib/fotos";
import { avisarMissao, avisarMudancaPodio, avisarRetrospectiva } from "@/lib/notificacoes";
import { DURACAO_RECUPERACAO_MINUTOS, gerarCodigoRecuperacao, hashRecuperacao } from "@/lib/recuperacao";

export const maxDuration = 60;

async function listar() {
  const [{ participantes, copos, mensagens }, ajustes] = await Promise.all([db.listarFeed(), db.ajustes()]);
  const nomes = new Map(participantes.map((p) => [p.id, `${p.nome} (${p.area})`]));
  return NextResponse.json({
    ajustes,
    participantes: participantes.length,
    perfis: participantes.map(({ id, nome, area }) => ({ id, nome, area, genero: generoDe({ id, nome }, ajustes.generos) })),
    convite: caminhoCompartilhamento(),
    painel: chaveEvento() ? caminhoConvite("/dashboard") : "/dashboard",
    copos: copos.slice().reverse().map((c) => ({
      ...c, nome: nomes.get(c.participanteId) ?? "?", foto: c.foto ? `/api/fotos/${c.foto}` : null,
    })),
    mensagens: mensagens.slice().reverse().map((m) => ({
      id: m.id, nome: nomes.get(m.participanteId) ?? "?", texto: m.texto,
      copoId: m.copoId ?? null, mensagemId: m.mensagemId ?? null, criadoEm: m.criadoEm, tipoPublicacao: m.tipoPublicacao, foto: fotoUrl(m.foto ?? null),
    })),
  }, { headers: { "Cache-Control": "no-store" } });
}

async function _POST(req: Request) {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return Response.json({ erro: "Origem inválida." }, { status: 403 });
  }
  if (req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return Response.json({ erro: "Envie os dados em JSON." }, { status: 415 });
  }
  const chave = adminKey();
  const body = await req.json().catch(() => null);
  if (!body) return Response.json({ erro: "Ação desconhecida." }, { status: 400 });
  if (body.acao === "sair") return gravarSessaoAdmin(NextResponse.json({ ok: true }), req);
  if (body.acao === "entrarPerfil") {
    const token = tokenDoPerfil(req);
    if (!token) return Response.json({ erro: "Entre na festa para acessar a administração." }, { status: 401 });
    if (!await tokenEhDeAdmin(token)) return Response.json({ erro: "Seu perfil não tem acesso à administração." }, { status: 403 });
    return gravarSessaoAdmin(NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } }), req, token, "perfil");
  }
  if (body.acao === "entrar") {
    if (!chave) return Response.json({ erro: "Use o botão Administração em Meu perfil." }, { status: 503 });
    if (!senhaAdminValida(chave, body.senha)) return Response.json({ erro: "Senha incorreta." }, { status: 401 });
    return gravarSessaoAdmin(await listar(), req, chave);
  }
  if (!(chave && senhaAdminValida(chave, req.headers.get("x-admin-key"))) && !await temAcessoAdmin(req)) {
    if (!chave && !adminPorPerfilConfigurado()) {
      return Response.json({ erro: "A organização precisa configurar o acesso à administração." }, { status: 503 });
    }
    return Response.json({ erro: "Entre na administração para continuar." }, { status: 401 });
  }
  switch (body.acao) {
    case "verificar":
    case "listar":
      return listar();
    case "unificarParticipantes": {
      const origem = limparTexto(body.origem, 128);
      const destino = limparTexto(body.destino, 128);
      if (!origem || !destino || origem === destino) {
        return Response.json({ erro: "Selecione dois cadastros diferentes." }, { status: 400 });
      }
      if (perfilEhAdmin(origem) || perfilEhAdmin(destino)) {
        return Response.json({ erro: "Cadastros com acesso à administração não podem ser unificados por aqui." }, { status: 403 });
      }
      const { participantes } = await db.tudo();
      const anterior = participantes.find((p) => p.id === origem);
      const mantido = participantes.find((p) => p.id === destino);
      if (!anterior || !mantido) {
        return Response.json({ erro: "Um dos cadastros já não está disponível." }, { status: 404 });
      }
      if (chaveNome(anterior.nome) !== chaveNome(mantido.nome)) {
        return Response.json({ erro: "Selecione cadastros com o mesmo nome." }, { status: 400 });
      }
      if (!await db.unificarParticipantes(origem, destino)) {
        return Response.json({ erro: "Os cadastros mudaram. Atualize a lista e confira os dois perfis." }, { status: 409 });
      }
      avisarMudancaPodio();
      return listar();
    }
    case "gerarCodigoRecuperacao": {
      const id = limparTexto(body.id, 128);
      if (!id) return Response.json({ erro: "Selecione o perfil a recuperar." }, { status: 400 });
      const codigo = gerarCodigoRecuperacao();
      const expiraEm = new Date(Date.now() + DURACAO_RECUPERACAO_MINUTOS * 60_000).toISOString();
      if (!await db.salvarRecuperacao(id, hashRecuperacao(codigo), expiraEm)) {
        return Response.json({ erro: "Perfil não encontrado." }, { status: 404 });
      }
      return Response.json({ codigo, expiraEm }, { headers: { "Cache-Control": "no-store" } });
    }
    case "ajustes": {
      const copoMl = Number(body.copoMl);
      const estoqueLitros = Number(body.estoqueLitros);
      if (!(copoMl > 0 && copoMl <= MAX_COPO_PADRAO_ML) || !(estoqueLitros >= 0 && estoqueLitros <= 100000))
        return Response.json({ erro: "Valores inválidos." }, { status: 400 });
      const janela: { inicioContagem?: string; fimContagem?: string } = {};
      if (body.inicioContagem !== undefined || body.fimContagem !== undefined) {
        const inicio = Date.parse(String(body.inicioContagem));
        const fim = Date.parse(String(body.fimContagem));
        if (!Number.isFinite(inicio) || !Number.isFinite(fim))
          return Response.json({ erro: "Informe o início e o fim da contagem." }, { status: 400 });
        if (fim <= inicio)
          return Response.json({ erro: "O fim da contagem precisa ser depois do início." }, { status: 400 });
        janela.inicioContagem = new Date(inicio).toISOString();
        janela.fimContagem = new Date(fim).toISOString();
      }
      return Response.json({ ajustes: await db.salvarAjustes({ copoMl, estoqueLitros, ...janela }) });
    }
    case "missao": {
      const texto = limparTexto(body.texto, 120);
      const minutos = Number(body.minutos);
      if (texto.length < 3) return Response.json({ erro: "Escreva a missão (pelo menos 3 caracteres)." }, { status: 400 });
      if (!Number.isInteger(minutos) || minutos < 1 || minutos > 120) {
        return Response.json({ erro: "Escolha uma duração entre 1 e 120 minutos." }, { status: 400 });
      }
      if ((await db.ajustes()).encerradaEm) return Response.json({ erro: "A festa já foi encerrada." }, { status: 409 });
      const inicio = new Date();
      const missao = { texto, inicio: inicio.toISOString(), fim: new Date(inicio.getTime() + minutos * 60_000).toISOString() };
      const ajustes = await db.salvarAjustes({ missao });
      avisarMissao(texto, missao.inicio);
      return Response.json({ ajustes });
    }
    case "criarEquipe": {
      const nome = nomeEquipeNova(body.nome);
      if (!nome) return Response.json({ erro: "O nome do time precisa ter de 2 a 40 caracteres." }, { status: 400 });
      const extras = (await db.ajustes()).equipesExtras ?? [];
      const existente = equipeOficial(nome, extras);
      if (existente) return Response.json({ erro: `O time "${existente}" já existe.` }, { status: 409 });
      if (extras.length >= MAX_EQUIPES_EXTRAS) return Response.json({ erro: `Limite de ${MAX_EQUIPES_EXTRAS} times criados.` }, { status: 400 });
      return Response.json({ ajustes: await db.salvarAjustes({ equipesExtras: [...extras, nome] }) });
    }
    case "removerEquipe": {
      const extras = (await db.ajustes()).equipesExtras ?? [];
      const nome = equipeOficial(body.nome, extras);
      if (!nome || !extras.includes(nome)) return Response.json({ erro: "Só dá para remover times criados aqui." }, { status: 400 });
      const membros = (await db.tudo()).participantes.filter((p) => chaveArea(p.area) === chaveArea(nome)).length;
      if (membros) {
        return Response.json({ erro: `${nome} tem ${membros} ${membros === 1 ? "pessoa" : "pessoas"}. Só dá para remover um time vazio.` }, { status: 409 });
      }
      return Response.json({ ajustes: await db.salvarAjustes({ equipesExtras: extras.filter((e) => e !== nome) }) });
    }
    case "definirGenero": {
      const { id, genero } = body;
      if (typeof id !== "string" || !ehGenero(genero)) return Response.json({ erro: "Escolha feminino ou masculino." }, { status: 400 });
      if (!(await db.tudo()).participantes.some((p) => p.id === id)) {
        return Response.json({ erro: "Perfil não encontrado." }, { status: 404 });
      }
      const generos = (await db.ajustes()).generos ?? {};
      return Response.json({ ajustes: await db.salvarAjustes({ generos: { ...generos, [id]: genero } }) });
    }
    case "encerrarMissao":
      return Response.json({ ajustes: await db.salvarAjustes({ missao: null }) });
    case "liberarReserva":
      return Response.json({ ajustes: await db.salvarAjustes({ reservaLiberada: true }) });
    case "encerrarFesta": {
      if (body.confirmacao !== "ENCERRAR FESTA") {
        return Response.json({ erro: "Digite ENCERRAR FESTA para confirmar." }, { status: 400 });
      }
      const { encerradaEm, novo } = await db.encerrarFesta();
      const envio = novo ? await avisarRetrospectiva(encerradaEm) : null;
      return Response.json({ encerradaEm, envio });
    }
    case "avisarRetrospectiva": {
      const { encerradaEm } = await db.ajustes();
      if (!encerradaEm) return Response.json({ erro: "Encerre a festa para liberar a retrospectiva." }, { status: 409 });
      return Response.json({ envio: await avisarRetrospectiva(encerradaEm) });
    }
    case "corrigirCopo": {
      const { id, volumeMl, fotoOculta } = body;
      if (typeof id !== "string" || !id || (volumeMl === undefined && fotoOculta === undefined)) {
        return Response.json({ erro: "Selecione um copo e informe o que deseja corrigir." }, { status: 400 });
      }
      if (volumeMl !== undefined &&
          (typeof volumeMl !== "number" || !Number.isFinite(volumeMl) || volumeMl < 1 || volumeMl > MAX_VOLUME_REGISTRO_ML)) {
        return Response.json({ erro: `Informe um volume entre 1 e ${MAX_VOLUME_REGISTRO_ML} ml.` }, { status: 400 });
      }
      if (fotoOculta !== undefined && typeof fotoOculta !== "boolean") {
        return Response.json({ erro: "Informe se a selfie deve ficar oculta." }, { status: 400 });
      }
      const copo = await db.corrigirCopo(id, { volumeMl, fotoOculta });
      if (!copo) return Response.json({ erro: "Registro de copo não encontrado." }, { status: 404 });
      return Response.json({ volumeMl: copo.volumeMl ?? null, fotoOculta: Boolean(copo.fotoOculta) });
    }
    case "apagarCopo": {
      const copo = await db.apagarCopo(String(body.id ?? ""));
      if (copo) avisarMudancaPodio();
      if (copo?.foto) await apagarFotos([copo.foto]);
      return Response.json({ ok: !!copo });
    }
    case "apagarMensagem": {
      const mensagem = await db.apagarMensagem(String(body.id ?? ""));
      if (mensagem && ehDrink(mensagem)) avisarMudancaPodio();
      if (mensagem?.foto) await apagarFotos([mensagem.foto]);
      return Response.json({ ok: Boolean(mensagem) });
    }
    case "apagarParticipante": {
      const fotos = await db.apagarParticipante(String(body.id ?? ""));
      if (fotos === null) return Response.json({ erro: "Perfil não encontrado." }, { status: 404 });
      avisarMudancaPodio();
      await apagarFotos(fotos);
      return Response.json({ ok: true });
    }
    case "apagarTudo":
    case "zerarRegistros": {
      const manterPerfis = body.acao === "zerarRegistros";
      const confirmacao = manterPerfis ? "ZERAR REGISTROS" : "APAGAR TUDO";
      if (body.confirmacao !== confirmacao)
        return Response.json({ erro: `Digite ${confirmacao} para confirmar.` }, { status: 400 });
      const fotos = await db.limparDados(manterPerfis);
      await apagarFotos(fotos);
      return Response.json({ ok: true, fotosApagadas: fotos.length });
    }
    default:
      return Response.json({ erro: "Ação desconhecida." }, { status: 400 });
  }
}

export const POST = comErros(_POST);
