import { INTERVALO_AGUA_MIN, JANELA_DRINKS_MIN, LIMITE_DRINKS } from "./config";
import type { DadosFesta, MensagemFeed } from "./types";

const MIN = 60_000;

/** Valor gravado em `missao` quando o registro é a foto da galera (meta da festa batida). */
export const FOTO_DA_GALERA = "galera";

export type Brinde = {
  id: string;
  registroId: string;
  participanteId: string;
  criadoEm: string;
  tipo: "drink" | "agua" | "grupo" | "galera";
  pontos: number;
  /** Ganhou o ponto extra da missão relâmpago. */
  bonus: boolean;
  /** Por que não pontuou: pausa para água ou outra água há poucos minutos. */
  motivo: "pausa" | "intervalo" | null;
};

export type Ritmo = {
  /** Drinks na última hora, contados desde a última água. */
  drinks: number;
  horarios: string[];
  /** Chegou ao limite: drinks e brindes em grupo só voltam a pontuar depois de uma água. */
  pausado: boolean;
  /** Drinks registrados durante a pausa, sem pontuar. */
  ignorados: number;
};

export function ehRegistroLivre(m: MensagemFeed) {
  return Boolean(m.tipoPublicacao) && !m.copoId && !m.mensagemId;
}

/** Como a publicação do feed entra no placar (null: foto comum ou recado, que não valem brinde). */
export function tipoDoBrinde(m: MensagemFeed): "drink" | "agua" | "galera" | null {
  if (!ehRegistroLivre(m)) return null;
  if (m.tipoPublicacao === "foto") return m.missao === FOTO_DA_GALERA ? "galera" : null;
  return m.tipoPublicacao ?? null;
}

type Acao = { tipo: Brinde["tipo"]; id: string; registroId: string; participanteId: string; criadoEm: string; missao?: string | null };

/**
 * Placar da festa. Drink e água valem 1 brinde cada. Ao chegar a LIMITE_DRINKS drinks em
 * JANELA_DRINKS_MIN minutos, o próximo só pontua depois de uma água, que zera a contagem.
 * Nada disso fica gravado: apagar ou corrigir um registro recalcula o placar.
 */
export function calcularBrindes({ copos, mensagens, marcacoes }: Pick<DadosFesta, "copos" | "mensagens" | "marcacoes">) {
  // Só drink, água e a foto da galera aceitam pessoas marcadas.
  const registros = new Map<string, { autor: string; tipo: Brinde["tipo"] }>();
  const acoes: Acao[] = [];
  for (const c of copos) {
    registros.set(c.id, { autor: c.participanteId, tipo: "drink" });
    acoes.push({ tipo: "drink", id: c.id, registroId: c.id, participanteId: c.participanteId, criadoEm: c.criadoEm, missao: c.missao });
  }
  for (const m of mensagens) {
    const tipo = tipoDoBrinde(m);
    if (!tipo) continue;
    registros.set(m.id, { autor: m.participanteId, tipo });
    acoes.push({ tipo, id: m.id, registroId: m.id, participanteId: m.participanteId, criadoEm: m.criadoEm, missao: m.missao });
  }
  for (const { registroId, participanteId, confirmadaEm } of marcacoes) {
    const registro = registros.get(registroId);
    if (!confirmadaEm || !registro || registro.autor === participanteId) continue;
    acoes.push({ tipo: registro.tipo === "galera" ? "galera" : "grupo", id: `${registroId}:${participanteId}`, registroId, participanteId, criadoEm: confirmadaEm });
  }
  acoes.sort((a, b) => a.criadoEm.localeCompare(b.criadoEm) || a.id.localeCompare(b.id));

  const estados = new Map<string, { drinks: string[]; pausado: boolean; ignorados: number; ultimaAgua: number; naGalera: boolean; missoes: Set<string> }>();
  const brindes = acoes.map((acao): Brinde => {
    let estado = estados.get(acao.participanteId);
    if (!estado) estados.set(acao.participanteId, estado = { drinks: [], pausado: false, ignorados: 0, ultimaAgua: -Infinity, naGalera: false, missoes: new Set() });
    const instante = Date.parse(acao.criadoEm);
    let pontos = 1;
    let motivo: Brinde["motivo"] = null;
    if (acao.tipo === "drink") {
      if (estado.pausado) {
        estado.ignorados++;
        pontos = 0;
        motivo = "pausa";
      } else {
        estado.drinks = [...estado.drinks.filter((d) => instante - Date.parse(d) < JANELA_DRINKS_MIN * MIN), acao.criadoEm];
        estado.pausado = estado.drinks.length >= LIMITE_DRINKS;
      }
    } else if (acao.tipo === "agua") {
      // A água que encerra uma pausa sempre pontua; fora dela, há um intervalo para o ranking não virar disputa de cliques.
      if (!estado.pausado && instante - estado.ultimaAgua < INTERVALO_AGUA_MIN * MIN) {
        pontos = 0;
        motivo = "intervalo";
      } else {
        estado.ultimaAgua = instante;
      }
      estado.drinks = [];
      estado.pausado = false;
      estado.ignorados = 0;
    } else if (acao.tipo === "galera") {
      // A foto da meta vale uma vez por pessoa, para quem tirou e para quem apareceu.
      if (estado.naGalera) pontos = 0;
      estado.naGalera = true;
    } else if (estado.pausado) {
      pontos = 0;
      motivo = "pausa";
    }
    // Cada missão dá um ponto extra por pessoa, só em registros que pontuaram.
    const missao = (acao.tipo === "drink" || acao.tipo === "agua") && acao.missao !== FOTO_DA_GALERA ? acao.missao : null;
    const bonus = Boolean(missao && pontos && !estado.missoes.has(missao));
    if (bonus) estado.missoes.add(missao!);
    const { tipo, id, registroId, participanteId, criadoEm } = acao;
    return { tipo, id, registroId, participanteId, criadoEm, pontos: pontos + (bonus ? 1 : 0), bonus, motivo };
  });

  return {
    brindes,
    total: brindes.reduce((soma, b) => soma + b.pontos, 0),
    ritmo(participanteId: string, agora = Date.now()): Ritmo {
      const estado = estados.get(participanteId);
      if (!estado) return { drinks: 0, horarios: [], pausado: false, ignorados: 0 };
      const horarios = estado.pausado ? estado.drinks : estado.drinks.filter((d) => agora - Date.parse(d) < JANELA_DRINKS_MIN * MIN);
      return { drinks: horarios.length, horarios, pausado: estado.pausado, ignorados: estado.ignorados };
    },
    missaoCumprida(participanteId: string, missao: string) {
      return Boolean(estados.get(participanteId)?.missoes.has(missao));
    },
  };
}
