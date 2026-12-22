import { INTERVALO_SERIE_MIN, JANELA_RITMO_MIN } from "./config";
import { ORDEM_MEDALHAS, type MedalhaId } from "./medalhas";
import { generoDe } from "./genero";
import { calcularBrindes, ehRegistroLivre, FOTO_DA_GALERA, tipoDoBrinde, type Brinde } from "./pontos";
import { contagensVazias } from "./reacoes";
import type { Ajustes, AlvoReacao, Copo, DadosFesta, MensagemFeed, Participante, Reacao, TipoPublicacao, TipoReacao, TipoRegistro } from "./types";

const fotoUrl = (chave: string | null) => (chave ? `/api/fotos/${chave}` : null);
export const selfiePublica = (copo: Copo) => fotoUrl(copo.fotoOculta ? null : copo.foto);
export function fotoPerfilPublica(perfil: Participante | undefined, copo?: Copo) {
  if (perfil?.fotoPerfil) return fotoUrl(perfil.fotoPerfil);
  return copo && copo.participanteId === perfil?.id && copo.id === perfil.fotoPerfilCopoId ? selfiePublica(copo) : null;
}
const MIN = 60_000;

export const chaveArea = (area: string) =>
  area
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");

export const chaveNome = (nome: string) =>
  nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** Publicação que entra no placar: apagar ou mudar uma delas pode mexer no pódio. */
export function valeBrinde(mensagem: MensagemFeed) {
  return tipoDoBrinde(mensagem) !== null;
}

type Pontuacao = { brindes: number; ultimoBrinde: string | null; nome: string; id: string };

function compararPontuacao(a: Pontuacao, b: Pontuacao) {
  return b.brindes - a.brindes ||
    (a.ultimoBrinde ?? "").localeCompare(b.ultimoBrinde ?? "") ||
    a.nome.localeCompare(b.nome) || a.id.localeCompare(b.id);
}

function montarRankingIndividual(
  { participantes, copos }: DadosFesta, brindes: Brinde[], agora: number, generos?: Ajustes["generos"],
) {
  const inicioJanela = agora - JANELA_RITMO_MIN * MIN;
  const brindesPorPessoa = Map.groupBy(brindes, (b) => b.participanteId);
  const coposPorPessoa = Map.groupBy(copos, (c) => c.participanteId);
  return participantes
    .map((p) => {
      const meus = brindesPorPessoa.get(p.id) ?? [];
      const meusCopos = coposPorPessoa.get(p.id) ?? [];
      const comFoto = meusCopos.findLast((c) => c.foto && !c.fotoOculta);
      const selfie = comFoto ? selfiePublica(comFoto) : null;
      const somar = (lista: Brinde[]) => lista.reduce((soma, b) => soma + b.pontos, 0);
      return {
        id: p.id,
        nome: p.nome,
        area: p.area,
        genero: generoDe(p, generos),
        brindes: somar(meus),
        drinks: meus.filter((b) => b.tipo === "drink").length,
        aguas: meus.filter((b) => b.tipo === "agua").length,
        ultimoBrinde: meus.findLast((b) => b.pontos > 0)?.criadoEm ?? null,
        foto: fotoPerfilPublica(p, p.fotoPerfilCopoId ? meusCopos.find((copo) => copo.id === p.fotoPerfilCopoId) : undefined) ?? selfie,
        selfie,
        naJanela: somar(meus.filter((b) => Date.parse(b.criadoEm) >= inicioJanela && Date.parse(b.criadoEm) <= agora)),
      };
    })
    .sort(compararPontuacao);
}

export type Dashboard = ReturnType<typeof calcularDashboard> & { social?: Social };

export function calcularDashboard(dados: DadosFesta, ajustes: Ajustes, agora = Date.now()) {
  const { participantes } = dados;
  const placar = calcularBrindes(dados);
  const pontuaram = placar.brindes.filter((b) => b.pontos > 0);

  // ---- KPIs
  const inicioJanela = agora - JANELA_RITMO_MIN * MIN;
  const naJanela = pontuaram.filter((b) => Date.parse(b.criadoEm) >= inicioJanela && Date.parse(b.criadoEm) <= agora);
  const brindesNaJanela = naJanela.reduce((soma, b) => soma + b.pontos, 0);
  const brindaram = new Set(pontuaram.map((b) => b.participanteId)).size;
  const { metaBrindes } = ajustes;
  let acumuladoMeta = 0;
  const metaBatidaEm = metaBrindes > 0
    ? pontuaram.find((b) => (acumuladoMeta += b.pontos) >= metaBrindes)?.criadoEm ?? null
    : null;

  const ranking = montarRankingIndividual(dados, placar.brindes, agora, ajustes.generos);
  const rankingPorPessoa = new Map(ranking.map((p) => [p.id, p]));

  // ---- Feminino × masculino (média sobre todas as pessoas do grupo, como nos times)
  const generos = (["F", "M"] as const).map((genero) => {
    const grupo = ranking.filter((p) => p.genero === genero);
    const brindes = grupo.reduce((total, p) => total + p.brindes, 0);
    return {
      genero,
      pessoas: grupo.length,
      brindaram: grupo.filter((p) => p.brindes > 0).length,
      brindes,
      mediaPorPessoa: grupo.length ? brindes / grupo.length : 0,
    };
  });

  // ---- Por área (agrupa grafias diferentes: "TI", "ti", "T.I.")
  const grupos = new Map<string, { nomes: Map<string, number>; pessoas: number; brindes: number }>();
  for (const p of participantes) {
    const k = chaveArea(p.area) || "semarea";
    const g = grupos.get(k) ?? { nomes: new Map(), pessoas: 0, brindes: 0 };
    g.nomes.set(p.area, (g.nomes.get(p.area) ?? 0) + 1);
    g.pessoas += 1;
    g.brindes += rankingPorPessoa.get(p.id)?.brindes ?? 0;
    grupos.set(k, g);
  }
  const areas = [...grupos.values()]
    .map((g) => ({
      area: [...g.nomes.entries()].sort((a, b) => b[1] - a[1])[0][0],
      pessoas: g.pessoas,
      brindes: g.brindes,
      mediaBrindesPorPessoa: g.brindes / g.pessoas,
    }))
    .sort((a, b) => b.mediaBrindesPorPessoa - a.mediaBrindesPorPessoa || b.brindes - a.brindes);

  // ---- Série temporal em baldes de 15 min
  const BALDE = INTERVALO_SERIE_MIN * MIN;
  const serie: { t: string; brindes: number; acumulado: number }[] = [];
  if (pontuaram.length) {
    const instante = (b: Brinde) => Date.parse(b.criadoEm);
    const inicio = Math.floor(instante(pontuaram[0]) / BALDE) * BALDE;
    const fim = Math.max(agora, instante(pontuaram.at(-1)!));
    let acumulado = 0;
    let i = 0;
    for (let t = inicio; t <= fim; t += BALDE) {
      let brindes = 0;
      for (; i < pontuaram.length && instante(pontuaram[i]) < t + BALDE; i++) brindes += pontuaram[i].pontos;
      acumulado += brindes;
      serie.push({ t: new Date(t).toISOString(), brindes, acumulado });
    }
  }

  // ---- Fotos da festa: a primeira e as mais recentes, em ordem cronológica
  const fotos = listarFotos(dados);
  const momentos = fotos.length > MAX_MOMENTOS ? [fotos[0], ...fotos.slice(1 - MAX_MOMENTOS)] : fotos;

  // ---- Destaques
  const lider = ranking[0]?.brindes ? ranking[0] : null;
  const timeLider = areas.find((a) => a.brindes > 0) ?? null;
  const embalado = [...ranking].filter((r) => r.naJanela > 0).sort((a, b) => b.naJanela - a.naJanela)[0] ?? null;

  return {
    agora: new Date(agora).toISOString(),
    ajustes,
    kpis: {
      brindes: placar.total,
      drinks: placar.brindes.filter((b) => b.tipo === "drink").length,
      aguas: placar.brindes.filter((b) => b.tipo === "agua").length,
      participantes: participantes.length,
      brindaram,
      ativos: new Set(naJanela.map((b) => b.participanteId)).size,
      ritmoHora: (brindesNaJanela * 60) / JANELA_RITMO_MIN,
      brindesNaJanela,
      mediaPorPessoa: brindaram ? placar.total / brindaram : 0,
      primeiroBrinde: pontuaram[0]?.criadoEm ?? null,
      metaBatidaEm,
    },
    ranking,
    areas,
    generos,
    serie,
    momentos,
    destaques: { lider, timeLider, embalado },
  };
}

const MAX_MOMENTOS = 12;

export type Momento = {
  id: string;
  participanteId: string;
  nome: string;
  area: string;
  foto: string;
  texto: string;
  tipo: TipoRegistro;
  criadoEm: string;
  /** Ordem deste drink ou água entre os registros da pessoa (null em fotos comuns). */
  n: number | null;
};

/** Todas as fotos visíveis publicadas na festa, da primeira à última. */
export function listarFotos({ participantes, copos, mensagens }: Pick<DadosFesta, "participantes" | "copos" | "mensagens">): Momento[] {
  const pessoa = new Map(participantes.map((p) => [p.id, p]));
  const contagem = new Map<string, number>();
  return [
    ...copos.map((c) => ({ registro: c, tipo: "chopp" as const, foto: selfiePublica(c), texto: c.legenda ?? "", conta: true })),
    ...mensagens.filter(ehRegistroLivre).map((m) => ({
      registro: m, tipo: m.tipoPublicacao!, foto: fotoUrl(m.foto ?? null), texto: m.texto, conta: m.tipoPublicacao !== "foto",
    })),
  ]
    .sort((a, b) => a.registro.criadoEm.localeCompare(b.registro.criadoEm) || a.registro.id.localeCompare(b.registro.id))
    .flatMap(({ registro, tipo, foto, texto, conta }) => {
      const { id, participanteId, criadoEm } = registro;
      const n = conta ? (contagem.get(participanteId) ?? 0) + 1 : null;
      if (n) contagem.set(participanteId, n);
      const autor = pessoa.get(participanteId);
      return foto && autor ? [{ id, participanteId, nome: autor.nome, area: autor.area, foto, texto, tipo, criadoEm, n }] : [];
    });
}

export type LinhaDoTempo = ReturnType<typeof calcularLinhaDoTempo>;

export function calcularLinhaDoTempo(dados: DadosFesta) {
  const fotosPorPessoa = Map.groupBy(listarFotos(dados), (f) => f.participanteId);
  const totais = new Map(montarRankingIndividual(dados, calcularBrindes(dados).brindes, Date.now()).map((p) => [p.id, p.brindes]));
  return dados.participantes
    .map((p) => ({
      id: p.id,
      nome: p.nome,
      area: p.area,
      total: totais.get(p.id) ?? 0,
      fotos: (fotosPorPessoa.get(p.id) ?? []).map(({ id, n, tipo, criadoEm, foto }) => ({ id, n, tipo, criadoEm, foto })),
    }))
    .filter((p) => p.fotos.length > 0)
    .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome));
}

export type ResumoReacoes = {
  contagens: Record<TipoReacao, number>;
  minhasReacoes: TipoReacao[];
};

export function resumirReacoes(reacoes: Reacao[], meuId: string | null = null): ResumoReacoes {
  const contagens = contagensVazias();
  const minhas = new Set<TipoReacao>();
  for (const r of reacoes) {
    if (r.emoji in contagens) {
      contagens[r.emoji] += 1;
      if (meuId && r.participanteId === meuId) minhas.add(r.emoji);
    }
  }
  return { contagens, minhasReacoes: [...minhas] };
}

export type ComentarioFeed = {
  id: string;
  participanteId: string;
  nome: string;
  area: string;
  avatar: string | null;
  texto: string;
  criadoEm: string;
};

export type ItemFeed =
  | {
      tipo: "copo";
      id: string;
      participanteId: string;
      nome: string;
      area: string;
      avatar: string | null;
      temSelfies?: boolean;
      n: number;
      foto: string | null;
      legenda: string | null;
      criadoEm: string;
      contagens: Record<TipoReacao, number>;
      minhasReacoes: TipoReacao[];
      comentarios: ComentarioFeed[];
      junto: string[];
    }
  | {
      tipo: "mensagem";
      id: string;
      participanteId: string;
      nome: string;
      area: string;
      avatar: string | null;
      temSelfies?: boolean;
      texto: string;
      foto?: string | null;
      tipoPublicacao?: TipoPublicacao | null;
      criadoEm: string;
      contagens: Record<TipoReacao, number>;
      minhasReacoes: TipoReacao[];
      comentarios?: ComentarioFeed[];
      junto?: string[];
    };

export type FeedDados = ReturnType<typeof calcularFeed> & { encerradaEm?: string; eventos?: EventoFeed[]; meuId?: string | null };

export function calcularFeed(
  { participantes, copos, mensagens, reacoes, marcacoes }: DadosFesta,
  meuId: string | null = null,
  agora = Date.now(),
) {
  const pessoa = new Map(participantes.map((p) => [p.id, p]));
  const porPessoa = new Map<string, Copo[]>();
  const avatarPorPessoa = new Map<string, string | null>();
  const copoPorId = new Map<string, Copo>();
  const avatarDe = (id: string) => {
    const perfil = pessoa.get(id);
    const copo = perfil?.fotoPerfilCopoId ? copoPorId.get(perfil.fotoPerfilCopoId) : undefined;
    return fotoPerfilPublica(perfil, copo) ?? avatarPorPessoa.get(id) ?? null;
  };
  const ordem = new Map<string, number>();

  for (const c of copos) {
    copoPorId.set(c.id, c);
    const lista = porPessoa.get(c.participanteId) ?? [];
    lista.push(c);
    porPessoa.set(c.participanteId, lista);
    ordem.set(c.id, lista.length);
    const selfie = selfiePublica(c);
    if (selfie) avatarPorPessoa.set(c.participanteId, selfie);
  }

  const reacoesPorAlvo = new Map<string, Reacao[]>();
  for (const r of reacoes) {
    const chave = `${r.alvoTipo}:${r.alvoId}`;
    const lista = reacoesPorAlvo.get(chave) ?? [];
    lista.push(r);
    reacoesPorAlvo.set(chave, lista);
  }
  const resumo = (alvoTipo: AlvoReacao, alvoId: string) =>
    resumirReacoes(reacoesPorAlvo.get(`${alvoTipo}:${alvoId}`) ?? [], meuId);

  // Comentários ficam agrupados pelo item comentado: `copo:<id>` ou `mensagem:<id>`.
  const comentariosPorAlvo = new Map<string, ComentarioFeed[]>();
  const mensagensLivres: MensagemFeed[] = [];
  for (const m of mensagens) {
    const alvo = m.copoId ? `copo:${m.copoId}` : m.mensagemId ? `mensagem:${m.mensagemId}` : null;
    if (alvo) {
      const autor = pessoa.get(m.participanteId);
      const lista = comentariosPorAlvo.get(alvo) ?? [];
      lista.push({
        id: m.id,
        participanteId: m.participanteId,
        nome: autor?.nome ?? "?",
        area: autor?.area ?? "",
        avatar: avatarDe(m.participanteId),
        texto: m.texto,
        criadoEm: m.criadoEm,
      });
      comentariosPorAlvo.set(alvo, lista);
    } else {
      mensagensLivres.push(m);
    }
  }

  // Quem brindou junto só aparece depois de confirmar.
  const junto = new Map<string, string[]>();
  for (const { registroId, participanteId, confirmadaEm } of marcacoes) {
    const nome = confirmadaEm ? pessoa.get(participanteId)?.nome : undefined;
    if (nome) junto.set(registroId, [...(junto.get(registroId) ?? []), nome]);
  }

  const itensCopos: ItemFeed[] = copos.map((c) => {
    const autor = pessoa.get(c.participanteId);
    const { contagens, minhasReacoes } = resumo("copo", c.id);
    return {
      tipo: "copo",
      id: c.id,
      participanteId: c.participanteId,
      nome: autor?.nome ?? "?",
      area: autor?.area ?? "",
      avatar: avatarDe(c.participanteId),
      temSelfies: avatarPorPessoa.has(c.participanteId),
      n: ordem.get(c.id) ?? 1,
      foto: selfiePublica(c),
      legenda: c.legenda ?? null,
      criadoEm: c.criadoEm,
      contagens,
      minhasReacoes,
      comentarios: comentariosPorAlvo.get(`copo:${c.id}`) ?? [],
      junto: junto.get(c.id) ?? [],
    };
  });

  const itensMensagens: ItemFeed[] = mensagensLivres.map((m) => {
    const autor = pessoa.get(m.participanteId);
    const { contagens, minhasReacoes } = resumo("mensagem", m.id);
    return {
      tipo: "mensagem",
      id: m.id,
      participanteId: m.participanteId,
      nome: autor?.nome ?? "?",
      area: autor?.area ?? "",
      avatar: avatarDe(m.participanteId),
      temSelfies: avatarPorPessoa.has(m.participanteId),
      texto: m.texto,
      foto: fotoUrl(m.foto ?? null),
      tipoPublicacao: m.tipoPublicacao ?? null,
      criadoEm: m.criadoEm,
      contagens,
      minhasReacoes,
      comentarios: comentariosPorAlvo.get(`mensagem:${m.id}`) ?? [],
      junto: junto.get(m.id) ?? [],
    };
  });

  const itens = [...itensCopos, ...itensMensagens]
    .sort((a, b) => Date.parse(b.criadoEm) - Date.parse(a.criadoEm));
  let fotoDestaque: ItemFeed | null = null;
  // A ordem cronológica prioriza a foto mais recente em caso de empate.
  for (const item of itens) {
    if (item.foto && item.contagens["foto-capa"] > (fotoDestaque?.contagens["foto-capa"] ?? 0)) {
      fotoDestaque = item;
    }
  }

  return {
    agora: new Date(agora).toISOString(),
    totalFotos: copos.filter((c) => c.foto && !c.fotoOculta).length + mensagensLivres.filter((m) => m.foto).length,
    totalMensagens: mensagensLivres.filter((m) => !m.tipoPublicacao).length,
    itens: itens.slice(0, 60),
    fotoDestaque,
  };
}

// ---------------------------------------------------------------- Dinâmicas da festa

export type DestaqueSocial = { id: string; nome: string; area: string; total: number } | null;

export type Premios = {
  fotoMaisCurtida: { participanteId: string; nome: string; foto: string; total: number } | null;
  melhorLegenda: { participanteId: string; nome: string; foto: string; texto: string; total: number } | null;
  craqueDaAgua: { participanteId: string; nome: string; total: number } | null;
  timeMaisAnimado: { time: string; foto: string | null; total: number } | null;
};

export type Social = {
  /** Medalhas por participante (ordem fixa de exibição). */
  medalhas: Record<string, MedalhaId[]>;
  fotoMaisCurtida: DestaqueSocial;
  maisHidratado: DestaqueSocial;
  maisAtivoFeed: DestaqueSocial;
  /** Prêmios do fim da festa: nenhum deles olha para a quantidade de álcool. */
  premios: Premios;
};

function maisFrequente(contagem: Map<string, number>, pessoa: Map<string, Participante>): DestaqueSocial {
  let melhor: DestaqueSocial = null;
  for (const [id, total] of contagem) {
    const p = pessoa.get(id);
    if (p && total > 0 && total > (melhor?.total ?? 0)) melhor = { id, nome: p.nome, area: p.area, total };
  }
  return melhor;
}

/** Medalhas, perguntas e prêmios que valorizam também quem não bebe (água, fotos, recados). */
export function calcularSocial(dados: DadosFesta): Social {
  const { participantes, mensagens, reacoes, marcacoes } = dados;
  const pessoa = new Map(participantes.map((p) => [p.id, p]));
  const somar = (mapa: Map<string, number>, id: string, n = 1) => mapa.set(id, (mapa.get(id) ?? 0) + n);
  const { brindes } = calcularBrindes(dados);
  const drinks = brindes.filter((b) => b.tipo === "drink");
  const aguas = brindes.filter((b) => b.tipo === "agua");

  const reacoesPorAlvo = new Map<string, number>();
  for (const r of reacoes) somar(reacoesPorAlvo, r.alvoId);

  // Mais reações primeiro; a mais recente vence o empate.
  const fotos = listarFotos(dados);
  const curtidas = fotos
    .map((foto) => ({ ...foto, total: reacoesPorAlvo.get(foto.id) ?? 0 }))
    .filter((foto) => foto.total > 0)
    .sort((a, b) => b.total - a.total || b.criadoEm.localeCompare(a.criadoEm));
  const campea = curtidas[0];
  const fotoMaisCurtida: DestaqueSocial = campea
    ? { id: campea.participanteId, nome: campea.nome, area: campea.area, total: campea.total } : null;
  // A foto campeã já tem o prêmio dela: a legenda premiada sai das outras.
  const legenda = curtidas.find((foto) => foto.texto && foto !== campea);

  const aguasPorPessoa = new Map<string, number>();
  for (const { participanteId } of aguas) somar(aguasPorPessoa, participanteId);
  const interacoes = new Map<string, number>();
  for (const m of mensagens) if (!m.tipoPublicacao) somar(interacoes, m.participanteId);

  const medalhas: Record<string, Set<MedalhaId>> = {};
  const dar = (id: string | undefined, medalha: MedalhaId) => {
    if (!id || !pessoa.has(id)) return;
    (medalhas[id] ??= new Set()).add(medalha);
  };
  dar(brindes[0]?.participanteId, "pioneiro");
  if (brindes.length > 1) dar(brindes.at(-1)?.participanteId, "saideira");
  if (fotoMaisCurtida) dar(fotoMaisCurtida.id, "influencer");

  const primeiroDrink = new Map<string, string>();
  for (const { participanteId, criadoEm } of drinks) if (!primeiroDrink.has(participanteId)) primeiroDrink.set(participanteId, criadoEm);
  for (const { participanteId, criadoEm } of aguas) {
    const drink = primeiroDrink.get(participanteId);
    if (drink && criadoEm > drink) dar(participanteId, "hidratado");
  }

  const ativos = new Set([...brindes, ...mensagens.filter((m) => m.tipoPublicacao)].map((r) => r.participanteId));
  const times = Map.groupBy(participantes, (p) => chaveArea(p.area) || "semarea");
  for (const membros of times.values()) {
    if (membros.length >= 2 && membros.every((p) => ativos.has(p.id))) for (const p of membros) dar(p.id, "timeCompleto");
  }

  // Time mais animado: em quantos brindes em grupo confirmados o time apareceu.
  const autorDoRegistro = new Map(brindes.filter((b) => b.id === b.registroId).map((b) => [b.registroId, b.participanteId]));
  const gruposPorTime = new Map<string, Set<string>>();
  for (const { registroId, participanteId, confirmadaEm } of marcacoes) {
    const autor = autorDoRegistro.get(registroId);
    if (!confirmadaEm || !autor) continue;
    for (const id of [autor, participanteId]) {
      const p = pessoa.get(id);
      if (!p) continue;
      const time = chaveArea(p.area) || "semarea";
      gruposPorTime.set(time, (gruposPorTime.get(time) ?? new Set()).add(registroId));
    }
  }
  const [melhorTime] = [...gruposPorTime].sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]));

  return {
    medalhas: Object.fromEntries(Object.entries(medalhas).map(([id, lista]) => [id, ORDEM_MEDALHAS.filter((m) => lista.has(m))])),
    fotoMaisCurtida,
    maisHidratado: maisFrequente(aguasPorPessoa, pessoa),
    maisAtivoFeed: maisFrequente(interacoes, pessoa),
    premios: {
      fotoMaisCurtida: campea ? { participanteId: campea.participanteId, nome: campea.nome, foto: campea.foto, total: campea.total } : null,
      melhorLegenda: legenda
        ? { participanteId: legenda.participanteId, nome: legenda.nome, foto: legenda.foto, texto: legenda.texto, total: legenda.total } : null,
      craqueDaAgua: ((craque) => craque && { participanteId: craque.id, nome: craque.nome, total: craque.total })(maisFrequente(aguasPorPessoa, pessoa)),
      timeMaisAnimado: melhorTime ? {
        time: times.get(melhorTime[0])![0].area,
        foto: fotos.findLast((f) => melhorTime[1].has(f.id))?.foto ?? null,
        total: melhorTime[1].size,
      } : null,
    },
  };
}

export type EventoFeed = {
  id: string;
  tipo: "primeiro" | "meta" | "galera" | "virada-time" | "podio";
  texto: string;
  criadoEm: string;
};

/** Os 3 primeiros do ranking (IDs, em ordem), com o mesmo critério do ranking individual. */
export function podioAtual(dados: DadosFesta) {
  return montarRankingIndividual(dados, calcularBrindes(dados).brindes, Date.now())
    .filter((p) => p.brindes > 0).slice(0, 3).map((p) => p.id);
}

/**
 * Frase da mudança no pódio, ou null se nada mudou. Enquanto o pódio ainda não
 * tem 3 pessoas, as entradas não são anunciadas (o primeiro brinde já tem evento).
 */
export function descreverMudancaPodio(antes: string[], depois: string[], nome: (id: string) => string) {
  if (antes.length < 3 || antes.join() === depois.join()) return null;
  const lider = depois[0];
  if (lider && lider !== antes[0]) {
    return antes[0] && depois.includes(antes[0])
      ? `${nome(lider)} passou ${nome(antes[0])} e assumiu a liderança!`
      : `${nome(lider)} assumiu a liderança!`;
  }
  const indice = depois.findIndex((id, i) => id !== antes[i]);
  if (indice === -1) return "O pódio mudou!";
  const quem = depois[indice];
  const lugar = `${indice + 1}º lugar`;
  if (!antes.includes(quem)) {
    const saiu = antes.find((id) => !depois.includes(id));
    return saiu ? `${nome(quem)} entrou no pódio em ${lugar} e tirou ${nome(saiu)}!` : `${nome(quem)} entrou no pódio em ${lugar}!`;
  }
  const passou = antes[indice];
  return passou && passou !== quem ? `${nome(quem)} passou ${nome(passou)} e subiu para o ${lugar}!` : `${nome(quem)} subiu para o ${lugar}!`;
}

const MIN_BRINDES_VIRADA = 3;
const INTERVALO_VIRADA_MS = 10 * MIN;

/**
 * Narração automática da festa, derivada dos registros (nada é gravado no banco):
 * primeiro brinde, meta da festa, foto da galera e viradas na liderança de times e pessoas.
 */
export function calcularEventosFeed(dados: DadosFesta, ajustes: Ajustes): EventoFeed[] {
  const { participantes } = dados;
  const eventos: EventoFeed[] = [];
  const brindes = calcularBrindes(dados).brindes.filter((b) => b.pontos > 0);
  const pessoa = new Map(participantes.map((p) => [p.id, p]));
  const times = Map.groupBy(participantes, (p) => chaveArea(p.area) || "semarea");
  const nomeTime = (k: string) => {
    const nomes = Map.groupBy(times.get(k) ?? [], (p) => p.area);
    return [...nomes].sort((a, b) => b[1].length - a[1].length)[0]?.[0] ?? k;
  };
  const nomePessoa = (id: string) => pessoa.get(id)?.nome ?? "Alguém";

  // Times competem pela média por pessoa: anuncia quando outro passa o líder anunciado.
  const contagem = new Map<string, number>();
  const media = (k: string) => (contagem.get(k) ?? 0) / Math.max(1, times.get(k)?.length ?? 0);
  let lider: string | null = null;
  let anunciado: string | null = null;
  let ultimoAnuncio = -Infinity;
  function contarTime(k: string, brinde: Brinde) {
    const total = (contagem.get(k) ?? 0) + brinde.pontos;
    contagem.set(k, total);
    if (lider === null || (k !== lider && media(k) > media(lider))) lider = k;
    const instante = Date.parse(brinde.criadoEm);
    if (anunciado === null) {
      anunciado = lider;
    } else if (lider !== anunciado && total >= MIN_BRINDES_VIRADA && instante - ultimoAnuncio >= INTERVALO_VIRADA_MS) {
      eventos.push({
        id: `virada-time-${brinde.id}`, tipo: "virada-time",
        texto: `Virada no ranking: ${nomeTime(lider)} passou ${nomeTime(anunciado)}!`, criadoEm: brinde.criadoEm,
      });
      anunciado = lider;
      ultimoAnuncio = instante;
    }
  }

  // Pódio: toda mudança entre os 3 primeiros vira evento (mesmo critério do ranking).
  const placarPessoas = new Map<string, Pontuacao>();
  let podio: string[] = [];
  function contarPodio(autor: Participante, brinde: Brinde) {
    const atual = placarPessoas.get(autor.id);
    placarPessoas.set(autor.id, {
      id: autor.id, nome: autor.nome, brindes: (atual?.brindes ?? 0) + brinde.pontos, ultimoBrinde: brinde.criadoEm,
    });
    const novo = [...placarPessoas.values()].sort(compararPontuacao).slice(0, 3).map(({ id }) => id);
    const texto = descreverMudancaPodio(podio, novo, nomePessoa);
    if (texto) eventos.push({ id: `podio-${brinde.id}`, tipo: "podio", texto, criadoEm: brinde.criadoEm });
    podio = novo;
  }

  let total = 0;
  for (const brinde of brindes) {
    const autor = pessoa.get(brinde.participanteId);
    if (!autor) continue;
    if (total === 0) {
      eventos.push({ id: `primeiro-${brinde.id}`, tipo: "primeiro", texto: `${autor.nome} abriu a festa com o primeiro brinde!`, criadoEm: brinde.criadoEm });
    }
    const antes = total;
    total += brinde.pontos;
    contarTime(chaveArea(autor.area) || "semarea", brinde);
    contarPodio(autor, brinde);
    const meta = ajustes.metaBrindes;
    if (meta > 0 && antes < meta && total >= meta) {
      eventos.push({ id: "meta", tipo: "meta", texto: `${meta.toLocaleString("pt-BR")} brindes! Todo mundo pra foto da galera!`, criadoEm: brinde.criadoEm });
    }
  }
  const galera = dados.mensagens.find((m) => m.missao === FOTO_DA_GALERA && m.tipoPublicacao === "foto");
  if (galera) {
    eventos.push({ id: "galera", tipo: "galera", texto: `${nomePessoa(galera.participanteId)} registrou a foto da galera!`, criadoEm: galera.criadoEm });
  }
  return eventos.sort((a, b) => Date.parse(b.criadoEm) - Date.parse(a.criadoEm));
}

/** Mantém só os eventos que cabem no intervalo de tempo das publicações exibidas. */
export function eventosVisiveis(eventos: EventoFeed[], itens: ItemFeed[], limite = 60) {
  const maisAntigo = itens.length >= limite ? itens.at(-1)?.criadoEm : undefined;
  return eventos.filter((e) => !maisAntigo || e.criadoEm >= maisAntigo).slice(0, 30);
}
