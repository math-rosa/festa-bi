import { TEMA } from "@/lib/tema";
import { DEFAULTS, INTERVALO_SERIE_MIN, JANELA_RITMO_MIN, MIN_REGISTROS_PREVISAO, RESERVA_LITROS } from "./config";
import { ORDEM_MEDALHAS, type MedalhaId } from "./medalhas";
import { generoDe } from "./genero";
import { contagensVazias } from "./reacoes";
import type { Ajustes, AlvoReacao, Copo, MensagemFeed, Participante, Reacao, TipoPublicacao, TipoReacao } from "./types";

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

function agruparCopos(copos: Copo[]) {
  const porPessoa = new Map<string, Copo[]>();
  for (const c of copos) {
    const lista = porPessoa.get(c.participanteId) ?? [];
    lista.push(c);
    porPessoa.set(c.participanteId, lista);
  }
  return porPessoa;
}

export function ehDrink(mensagem: MensagemFeed) {
  return mensagem.tipoPublicacao === "drink" && !mensagem.copoId && !mensagem.mensagemId;
}

type Pontuacao = { bebidas: number; ultimaBebida: string | null; nome: string; id: string };

function compararPontuacao(a: Pontuacao, b: Pontuacao) {
  return b.bebidas - a.bebidas ||
    (a.ultimaBebida ?? "").localeCompare(b.ultimaBebida ?? "") ||
    a.nome.localeCompare(b.nome) || a.id.localeCompare(b.id);
}

function montarRankingIndividual(
  participantes: Participante[], porPessoa: Map<string, Copo[]>, mensagens: MensagemFeed[], copoMl: number, agora: number, inicioJanela: number,
  generos?: Ajustes["generos"],
) {
  const drinksPorPessoa = new Map<string, MensagemFeed[]>();
  for (const drink of mensagens.filter(ehDrink)) {
    const lista = drinksPorPessoa.get(drink.participanteId) ?? [];
    lista.push(drink);
    drinksPorPessoa.set(drink.participanteId, lista);
  }
  return participantes
    .map((p) => {
      const meus = porPessoa.get(p.id) ?? [];
      const ultimo = meus.at(-1);
      const drinks = drinksPorPessoa.get(p.id) ?? [];
      const ultimaBebida = drinks.reduce((ultima, drink) => drink.criadoEm > ultima ? drink.criadoEm : ultima, ultimo?.criadoEm ?? "");
      const comFoto = meus.findLast((c) => c.foto && !c.fotoOculta);
      const selfie = comFoto ? selfiePublica(comFoto) : null;
      return {
        id: p.id,
        nome: p.nome,
        area: p.area,
        genero: generoDe(p, generos),
        copos: meus.length,
        drinks: drinks.length,
        bebidas: meus.length + drinks.length,
        litros: meus.reduce((total, copo) => total + (copo.volumeMl ?? copoMl), 0) / 1000,
        ultimoCopo: ultimo?.criadoEm ?? null,
        ultimaBebida: ultimaBebida || null,
        foto: fotoPerfilPublica(p, p.fotoPerfilCopoId ? meus.find((copo) => copo.id === p.fotoPerfilCopoId) : undefined) ?? selfie,
        selfie,
        naJanela: [...meus, ...drinks].filter((c) => Date.parse(c.criadoEm) >= inicioJanela && Date.parse(c.criadoEm) <= agora).length,
      };
    })
    .sort(compararPontuacao);
}

export type Dashboard = ReturnType<typeof calcularDashboard> & { social?: Social };

export function calcularDashboard(
  participantes: Participante[],
  copos: Copo[],
  ajustes: Ajustes,
  mensagens: MensagemFeed[],
  agora = Date.now(),
) {
  const volumeMl = (c: Copo) => c.volumeMl ?? ajustes.copoMl;
  const somarVolume = (lista: Copo[]) => lista.reduce((total, c) => total + volumeMl(c), 0);
  const porPessoa = agruparCopos(copos);
  const pessoa = new Map(participantes.map((p) => [p.id, p]));
  const ts = (c: Copo) => new Date(c.criadoEm).getTime();

  // ---- KPIs
  const inicioJanela = agora - JANELA_RITMO_MIN * MIN;
  const coposJanela = copos.filter((c) => ts(c) >= inicioJanela && ts(c) <= agora);
  const ritmoHora = (coposJanela.length * 60) / JANELA_RITMO_MIN;
  const ativos = new Set(coposJanela.map((c) => c.participanteId)).size;
  const litros = somarVolume(copos) / 1000;
  const estoqueLitros = ajustes.estoqueLitros + (ajustes.reservaLiberada ? RESERVA_LITROS : 0);
  const estoqueRestanteL = Math.max(0, estoqueLitros - litros);
  const litrosPorHora = (somarVolume(coposJanela) / 1000) * (60 / JANELA_RITMO_MIN);
  const fimPrevisto =
    estoqueRestanteL > 0 && litrosPorHora > 0 && coposJanela.length >= MIN_REGISTROS_PREVISAO
      ? new Date(agora + (estoqueRestanteL / litrosPorHora) * 60 * MIN).toISOString()
      : null;
  const bebedores = porPessoa.size;

  const ranking = montarRankingIndividual(participantes, porPessoa, mensagens, ajustes.copoMl, agora, inicioJanela, ajustes.generos);
  const rankingPorPessoa = new Map(ranking.map((p) => [p.id, p]));

  // ---- Feminino × masculino (média sobre todas as pessoas do grupo, como nos times)
  const generos = (["F", "M"] as const).map((genero) => {
    const grupo = ranking.filter((p) => p.genero === genero);
    const coposGrupo = grupo.reduce((total, p) => total + p.copos, 0);
    return {
      genero,
      pessoas: grupo.length,
      bebedores: grupo.filter((p) => p.copos > 0).length,
      copos: coposGrupo,
      litros: grupo.reduce((total, p) => total + p.litros, 0),
      mediaPorPessoa: grupo.length ? coposGrupo / grupo.length : 0,
    };
  });

  // ---- Por área (agrupa grafias diferentes: "TI", "ti", "T.I.")
  const grupos = new Map<string, { nomes: Map<string, number>; pessoas: number; copos: number; bebidas: number; volumeMl: number }>();
  for (const p of participantes) {
    const k = chaveArea(p.area) || "semarea";
    const g = grupos.get(k) ?? { nomes: new Map(), pessoas: 0, copos: 0, bebidas: 0, volumeMl: 0 };
    g.nomes.set(p.area, (g.nomes.get(p.area) ?? 0) + 1);
    g.pessoas += 1;
    const meuRanking = rankingPorPessoa.get(p.id);
    g.copos += meuRanking?.copos ?? 0;
    g.bebidas += meuRanking?.bebidas ?? 0;
    g.volumeMl += somarVolume(porPessoa.get(p.id) ?? []);
    grupos.set(k, g);
  }
  const areas = [...grupos.values()]
    .map((g) => ({
      area: [...g.nomes.entries()].sort((a, b) => b[1] - a[1])[0][0],
      pessoas: g.pessoas,
      copos: g.copos,
      bebidas: g.bebidas,
      litros: g.volumeMl / 1000,
      mediaPorPessoa: g.copos / g.pessoas,
      mediaBebidasPorPessoa: g.bebidas / g.pessoas,
    }))
    .sort((a, b) => b.mediaBebidasPorPessoa - a.mediaBebidasPorPessoa || b.bebidas - a.bebidas);

  // ---- Série temporal em baldes de 15 min
  const BALDE = INTERVALO_SERIE_MIN * MIN;
  const serie: { t: string; copos: number; acumulado: number; litros: number }[] = [];
  if (copos.length) {
    const inicio = Math.floor(ts(copos[0]) / BALDE) * BALDE;
    const fim = Math.max(agora, ts(copos[copos.length - 1]));
    let acumulado = 0;
    let volumeAcumulado = 0;
    let i = 0;
    for (let t = inicio; t <= fim; t += BALDE) {
      let n = 0;
      while (i < copos.length && ts(copos[i]) < t + BALDE) {
        n++;
        volumeAcumulado += volumeMl(copos[i]);
        i++;
      }
      acumulado += n;
      serie.push({ t: new Date(t).toISOString(), copos: n, acumulado, litros: volumeAcumulado / 1000 });
    }
  }

  // ---- Feed dos últimos copos
  const ordem = new Map<string, number>();
  for (const lista of porPessoa.values()) lista.forEach((c, i) => ordem.set(c.id, i + 1));
  const feed = copos
    .slice(-12)
    .reverse()
    .map((c) => ({
      id: c.id,
      nome: pessoa.get(c.participanteId)?.nome ?? "?",
      area: pessoa.get(c.participanteId)?.area ?? "",
      foto: selfiePublica(c),
      criadoEm: c.criadoEm,
      n: ordem.get(c.id) ?? 0,
    }));

  // ---- Destaques
  const lider = ranking[0]?.bebidas ? ranking[0] : null;
  const areaMaisSedenta = areas.find((a) => a.bebidas > 0) ?? null;
  const embalado = [...ranking].filter((r) => r.naJanela > 0).sort((a, b) => b.naJanela - a.naJanela)[0] ?? null;

  return {
    agora: new Date(agora).toISOString(),
    ajustes,
    kpis: {
      copos: copos.length,
      litros,
      participantes: participantes.length,
      bebedores,
      ativos,
      ritmoHora,
      registrosNaJanela: coposJanela.length,
      mediaPorPessoa: bebedores ? copos.length / bebedores : 0,
      estoqueLitros,
      estoqueRestanteL,
      fimPrevisto,
      primeiroCopo: copos[0]?.criadoEm ?? null,
    },
    ranking,
    areas,
    generos,
    serie,
    feed,
    destaques: { lider, areaMaisSedenta, embalado },
  };
}

export type LinhaDoTempo = ReturnType<typeof calcularLinhaDoTempo>;

export function calcularLinhaDoTempo(participantes: Participante[], copos: Copo[]) {
  return participantes
    .map((p) => {
      const meus = copos.filter((c) => c.participanteId === p.id);
      return {
        id: p.id,
        nome: p.nome,
        area: p.area,
        total: meus.length,
        fotos: meus
          .map((c, i) => ({ id: c.id, n: i + 1, criadoEm: c.criadoEm, foto: selfiePublica(c) }))
          .filter((f): f is typeof f & { foto: string } => !!f.foto),
      };
    })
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
    };

export type FeedDados = ReturnType<typeof calcularFeed> & { encerradaEm?: string; eventos?: EventoFeed[]; meuId?: string | null };

export function calcularFeed(
  participantes: Participante[],
  copos: Copo[],
  mensagens: MensagemFeed[],
  reacoes: Reacao[],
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

export type Social = {
  /** Medalhas por participante (ordem fixa de exibição). */
  medalhas: Record<string, MedalhaId[]>;
  fotoMaisCurtida: DestaqueSocial;
  maisHidratado: DestaqueSocial;
  maisAtivoFeed: DestaqueSocial;
  /** Quem mais registrou drinks (publicações do tipo "Drink"), do maior para o menor. */
  rankingDrinks: { id: string; nome: string; area: string; total: number }[];
};

function maisFrequente(contagem: Map<string, number>, pessoa: Map<string, Participante>): DestaqueSocial {
  let melhor: DestaqueSocial = null;
  for (const [id, total] of contagem) {
    const p = pessoa.get(id);
    if (p && total > 0 && total > (melhor?.total ?? 0)) melhor = { id, nome: p.nome, area: p.area, total };
  }
  return melhor;
}

/** Medalhas e perguntas que premiam também quem não bebe (água, fotos, recados). */
export function calcularSocial(
  participantes: Participante[],
  copos: Copo[],
  mensagens: MensagemFeed[],
  reacoes: Reacao[],
): Social {
  const pessoa = new Map(participantes.map((p) => [p.id, p]));
  const somar = (mapa: Map<string, number>, id: string, n = 1) => mapa.set(id, (mapa.get(id) ?? 0) + n);

  const reacoesPorAlvo = new Map<string, number>();
  for (const r of reacoes) somar(reacoesPorAlvo, `${r.alvoTipo}:${r.alvoId}`);

  // Foto com mais reações (a mais recente vence o empate).
  const fotos = [
    ...copos.filter((c) => c.foto && !c.fotoOculta).map((c) => ({ autor: c.participanteId, chave: `copo:${c.id}`, criadoEm: c.criadoEm })),
    ...mensagens.filter((m) => m.foto && !m.copoId).map((m) => ({ autor: m.participanteId, chave: `mensagem:${m.id}`, criadoEm: m.criadoEm })),
  ].sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
  let fotoMaisCurtida: DestaqueSocial = null;
  for (const foto of fotos) {
    const total = reacoesPorAlvo.get(foto.chave) ?? 0;
    const autor = pessoa.get(foto.autor);
    if (autor && total > 0 && total >= (fotoMaisCurtida?.total ?? 0)) {
      fotoMaisCurtida = { id: autor.id, nome: autor.nome, area: autor.area, total };
    }
  }

  const aguas = new Map<string, number>();
  const drinks = new Map<string, number>();
  const interacoes = new Map<string, number>();
  for (const m of mensagens) {
    if (m.tipoPublicacao === "agua") somar(aguas, m.participanteId);
    if (ehDrink(m)) somar(drinks, m.participanteId);
    if (!m.tipoPublicacao) somar(interacoes, m.participanteId);
  }

  const medalhas: Record<string, Set<MedalhaId>> = {};
  const dar = (id: string | undefined, medalha: MedalhaId) => {
    if (!id || !pessoa.has(id)) return;
    (medalhas[id] ??= new Set()).add(medalha);
  };
  dar(copos[0]?.participanteId, "pioneiro");
  if (copos.length > 1) dar(copos.at(-1)?.participanteId, "saideira");
  if (fotoMaisCurtida) dar(fotoMaisCurtida.id, "influencer");

  const primeiroChopp = new Map<string, string>();
  for (const c of copos) if (!primeiroChopp.has(c.participanteId)) primeiroChopp.set(c.participanteId, c.criadoEm);
  for (const m of mensagens) {
    const chopp = primeiroChopp.get(m.participanteId);
    if (m.tipoPublicacao === "agua" && chopp && m.criadoEm > chopp) dar(m.participanteId, "hidratado");
  }

  const ativos = new Set([...copos.map((c) => c.participanteId), ...mensagens.filter((m) => m.tipoPublicacao).map((m) => m.participanteId)]);
  const times = new Map<string, Participante[]>();
  for (const p of participantes) {
    const k = chaveArea(p.area) || "semarea";
    times.set(k, [...(times.get(k) ?? []), p]);
  }
  for (const membros of times.values()) {
    if (membros.length >= 2 && membros.every((p) => ativos.has(p.id))) for (const p of membros) dar(p.id, "timeCompleto");
  }

  return {
    medalhas: Object.fromEntries(Object.entries(medalhas).map(([id, lista]) => [id, ORDEM_MEDALHAS.filter((m) => lista.has(m))])),
    fotoMaisCurtida,
    maisHidratado: maisFrequente(aguas, pessoa),
    maisAtivoFeed: maisFrequente(interacoes, pessoa),
    rankingDrinks: [...drinks]
      .flatMap(([id, total]) => {
        const p = pessoa.get(id);
        return p ? [{ id, nome: p.nome, area: p.area, total }] : [];
      })
      .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, "pt-BR")),
  };
}

export type EventoFeed = {
  id: string;
  tipo: "primeiro" | "estoque" | "virada-time" | "podio";
  texto: string;
  criadoEm: string;
};

/** Os 3 primeiros do ranking (IDs, em ordem), com o mesmo critério do ranking individual. */
export function podioAtual(participantes: Participante[], copos: Copo[], mensagens: MensagemFeed[]) {
  const agora = Date.now();
  return montarRankingIndividual(participantes, agruparCopos(copos), mensagens, DEFAULTS.copoMl, agora, agora - JANELA_RITMO_MIN * MIN)
    .filter((p) => p.bebidas > 0).slice(0, 3).map((p) => p.id);
}

/**
 * Frase da mudança no pódio, ou null se nada mudou. Enquanto o pódio ainda não
 * tem 3 pessoas, as entradas não são anunciadas (o primeiro copo já tem evento).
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

const MIN_BEBIDAS_VIRADA = 3;
const INTERVALO_VIRADA_MS = 10 * MIN;
const MARCOS_ESTOQUE = [
  { limite: 50, texto: `Metade ${TEMA.doEstoque} já foi!` },
  { limite: 25, texto: `Só resta 1/4 ${TEMA.doEstoque}. Bora intercalar com água!` },
  { limite: 10, texto: `Últimos 10% ${TEMA.doEstoque}: modo saideira ativado!` },
  { limite: 0, texto: `${TEMA.acabou} Obrigado por participarem do ${TEMA.nomeApp}.` },
];

/**
 * Narração automática da festa, derivada dos registros (nada é gravado no banco):
 * primeiro copo, marcos do estoque e viradas na liderança de times e pessoas.
 */
export function calcularEventosFeed(participantes: Participante[], copos: Copo[], ajustes: Ajustes, mensagens: MensagemFeed[]): EventoFeed[] {
  const eventos: EventoFeed[] = [];
  const bebidas = [
    ...copos.map((copo) => ({ ...copo, chopp: true as const })),
    ...mensagens.filter(ehDrink).map((drink) => ({ ...drink, chopp: false as const })),
  ].sort((a, b) => a.criadoEm.localeCompare(b.criadoEm) || a.id.localeCompare(b.id));
  if (!bebidas.length) return eventos;
  const pessoa = new Map(participantes.map((p) => [p.id, p]));
  const nomesTime = new Map<string, Map<string, number>>();
  for (const p of participantes) {
    const k = chaveArea(p.area) || "semarea";
    const nomes = nomesTime.get(k) ?? new Map<string, number>();
    nomes.set(p.area, (nomes.get(p.area) ?? 0) + 1);
    nomesTime.set(k, nomes);
  }
  const nomeTime = (k: string) => [...(nomesTime.get(k)?.entries() ?? [])].sort((a, b) => b[1] - a[1])[0]?.[0] ?? k;

  const estoque = ajustes.estoqueLitros + (ajustes.reservaLiberada ? RESERVA_LITROS : 0);
  let consumidoMl = 0;
  let marco = 0;

  /**
   * Acompanha um placar e anuncia quando outro competidor passa o líder anunciado.
   * `tamanho` divide a contagem (times competem pela média por pessoa).
   */
  function placar(tipo: "virada-time", texto: (novo: string, antigo: string) => string, tamanho: (chave: string) => number = () => 1) {
    const contagem = new Map<string, number>();
    const valor = (chave: string) => (contagem.get(chave) ?? 0) / Math.max(1, tamanho(chave));
    let lider: string | null = null;
    let anunciado: string | null = null;
    let ultimoAnuncio = -Infinity;
    return (chave: string, bebida: { id: string; criadoEm: string }) => {
      const total = (contagem.get(chave) ?? 0) + 1;
      contagem.set(chave, total);
      if (lider === null || (chave !== lider && valor(chave) > valor(lider))) lider = chave;
      const instante = Date.parse(bebida.criadoEm);
      if (anunciado === null) {
        anunciado = lider;
      } else if (lider !== anunciado && total >= MIN_BEBIDAS_VIRADA && instante - ultimoAnuncio >= INTERVALO_VIRADA_MS) {
        eventos.push({ id: `${tipo}-${bebida.id}`, tipo, texto: texto(lider, anunciado), criadoEm: bebida.criadoEm });
        anunciado = lider;
        ultimoAnuncio = instante;
      }
    };
  }
  const nomePessoa = (id: string) => pessoa.get(id)?.nome ?? "Alguém";
  const pessoasNoTime = (k: string) => [...(nomesTime.get(k)?.values() ?? [])].reduce((soma, n) => soma + n, 0);
  const contarTime = placar("virada-time", (novo, antigo) => `Virada no ranking: ${nomeTime(novo)} passou ${nomeTime(antigo)}!`, pessoasNoTime);
  // Pódio: toda mudança entre os 3 primeiros vira evento (mesmo critério do ranking).
  const placarPessoas = new Map<string, Pontuacao>();
  let podio: string[] = [];
  function contarPodio(autor: Participante, bebida: typeof bebidas[number]) {
    const atual = placarPessoas.get(autor.id) ?? { id: autor.id, nome: autor.nome, bebidas: 0, ultimaBebida: null };
    placarPessoas.set(autor.id, { ...atual, bebidas: atual.bebidas + 1, ultimaBebida: bebida.criadoEm });
    const novo = [...placarPessoas.values()]
      .sort(compararPontuacao)
      .slice(0, 3)
      .map(({ id }) => id);
    const texto = descreverMudancaPodio(podio, novo, nomePessoa);
    if (texto) eventos.push({ id: `podio-${bebida.id}`, tipo: "podio", texto, criadoEm: bebida.criadoEm });
    podio = novo;
  }

  bebidas.forEach((bebida) => {
    const autor = pessoa.get(bebida.participanteId);
    if (!autor) return;
    if (bebida.chopp && consumidoMl === 0) {
      eventos.push({ id: `primeiro-${bebida.id}`, tipo: "primeiro", texto: `${autor.nome} abriu a torneira: primeiro copo da festa!`, criadoEm: bebida.criadoEm });
    }
    contarTime(chaveArea(autor.area) || "semarea", bebida);
    contarPodio(autor, bebida);
    if (!bebida.chopp) return;
    consumidoMl += bebida.volumeMl ?? ajustes.copoMl;
    if (estoque > 0) {
      const restante = ((estoque - consumidoMl / 1000) / estoque) * 100;
      while (marco < MARCOS_ESTOQUE.length && restante <= MARCOS_ESTOQUE[marco].limite) {
        const { limite, texto } = MARCOS_ESTOQUE[marco];
        eventos.push({ id: `estoque-${limite}`, tipo: "estoque", texto, criadoEm: bebida.criadoEm });
        marco++;
      }
    }
  });
  return eventos.sort((a, b) => Date.parse(b.criadoEm) - Date.parse(a.criadoEm));
}

/** Mantém só os eventos que cabem no intervalo de tempo das publicações exibidas. */
export function eventosVisiveis(eventos: EventoFeed[], itens: ItemFeed[], limite = 60) {
  const maisAntigo = itens.length >= limite ? itens.at(-1)?.criadoEm : undefined;
  return eventos.filter((e) => !maisAntigo || e.criadoEm >= maisAntigo).slice(0, 30);
}
