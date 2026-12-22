import "server-only";
import { MAX_MARCADOS } from "./config";
import { db } from "./db";
import { fotoUrl } from "./fotos";
import { calcularBrindes, FOTO_DA_GALERA, tipoDoBrinde, type Ritmo } from "./pontos";
import { calcularDashboard } from "./stats";
import type { Ajustes, DadosFesta, TipoRegistro } from "./types";

/** Convite para confirmar um brinde em grupo, mostrado para quem foi marcado. */
export type ConviteBrinde = { registroId: string; nome: string; foto: string | null; texto: string; criadoEm: string; galera: boolean };

/** O que mudou no placar com o registro que acabou de ser enviado. */
export type PlacarRegistro = {
  total: number;
  posicao: number | null;
  /** Pontos deste registro (null: foto comum, que não vale brinde). */
  pontos: number | null;
  bonus: boolean;
  motivo: "pausa" | "intervalo" | null;
  ritmo: Ritmo;
};

export function missaoAtiva({ missao, encerradaEm }: Ajustes) {
  return missao && !encerradaEm && Date.parse(missao.fim) > Date.now() ? missao : null;
}

/** Pessoas marcadas e missão enviadas com o registro; devolve uma resposta de erro quando algo não vale. */
export async function lerExtras(form: FormData | null, euId: string, ajustes: Ajustes, tipo: TipoRegistro) {
  const marcados = [...new Set((form?.getAll("marcados") ?? []).filter((id): id is string => typeof id === "string" && id.length > 0 && id.length <= 128))]
    .filter((id) => id !== euId);
  if (marcados.length > MAX_MARCADOS) {
    return Response.json({ erro: `Marque até ${MAX_MARCADOS} pessoas por brinde.` }, { status: 400 });
  }
  const pedida = form?.get("missao");
  if (tipo === "foto") {
    if (pedida !== FOTO_DA_GALERA) return { marcados: [], missao: null };
    const { metaBrindes } = ajustes;
    if (!(metaBrindes > 0) || calcularBrindes(await db.listarFeed()).total < metaBrindes) {
      return Response.json({ erro: "A foto da galera libera quando a festa bater a meta de brindes." }, { status: 409 });
    }
    return { marcados, missao: FOTO_DA_GALERA };
  }
  // A missão pode ter acabado enquanto a foto era tirada: o brinde continua valendo, sem o ponto extra.
  const ativa = missaoAtiva(ajustes);
  return { marcados, missao: ativa && pedida === ativa.inicio ? ativa.inicio : null };
}

export async function placarDoRegistro(registroId: string, participanteId: string): Promise<PlacarRegistro> {
  const [dados, ajustes] = await Promise.all([db.listarFeed(), db.ajustes()]);
  const placar = calcularBrindes(dados);
  const { ranking } = calcularDashboard(dados, ajustes);
  const indice = ranking.findIndex((p) => p.id === participanteId);
  const total = ranking[indice]?.brindes ?? 0;
  const brinde = placar.brindes.find((b) => b.id === registroId);
  return {
    total,
    posicao: total > 0 ? indice + 1 : null,
    pontos: brinde?.pontos ?? null,
    bonus: brinde?.bonus ?? false,
    motivo: brinde?.motivo ?? null,
    ritmo: placar.ritmo(participanteId),
  };
}

/** Convites ainda sem resposta, do mais recente para o mais antigo. */
export function convitesPendentes({ participantes, copos, mensagens, marcacoes }: DadosFesta, euId: string): ConviteBrinde[] {
  return marcacoes.filter((m) => m.participanteId === euId && !m.confirmadaEm).flatMap(({ registroId }) => {
    const copo = copos.find((c) => c.id === registroId);
    const mensagem = copo ? undefined : mensagens.find((m) => m.id === registroId && tipoDoBrinde(m));
    const registro = copo ?? mensagem;
    const autor = registro && participantes.find((p) => p.id === registro.participanteId);
    if (!registro || !autor) return [];
    return [{
      registroId,
      nome: autor.nome,
      foto: copo?.fotoOculta ? null : fotoUrl(registro.foto ?? null),
      texto: copo ? copo.legenda ?? "" : mensagem!.texto,
      criadoEm: registro.criadoEm,
      galera: mensagem?.missao === FOTO_DA_GALERA,
    }];
  }).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
}
