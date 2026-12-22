// Configurações gerais da brincadeira. O horário e a meta de brindes podem ser
// alterados na página /admin durante a festa.

/**
 * Feed ao vivo. Depois da festa, NEXT_PUBLIC_FEED_ATIVO=0 tira o feed do ar: a aba vira "Vídeo"
 * (se houver vídeo de encerramento) ou "Retrospectiva", /feed redireciona e GET /api/feed responde 410.
 */
export const FEED_ATIVO = process.env.NEXT_PUBLIC_FEED_ATIVO !== "0";

/**
 * Vídeo de encerramento (opcional): URL de um MP4 vertical, em public/ ou externo.
 * Com ele, a página /video mostra o vídeo e o agradecimento da organização.
 */
export const VIDEO_ENCERRAMENTO = process.env.NEXT_PUBLIC_VIDEO_ENCERRAMENTO_URL
  ? { src: process.env.NEXT_PUBLIC_VIDEO_ENCERRAMENTO_URL, capa: process.env.NEXT_PUBLIC_VIDEO_ENCERRAMENTO_CAPA || undefined }
  : null;

/** Nome do evento usado nos textos de encerramento (ex.: "Confra 2027"). */
export const NOME_EVENTO = process.env.NEXT_PUBLIC_NOME_EVENTO || "a festa";

/** Horário padrão da festa; a organização ajusta no /admin. */
export const HORARIO_FESTA = {
  inicio: process.env.NEXT_PUBLIC_FESTA_INICIO || "2027-12-11T11:30:00-03:00",
  fim: process.env.NEXT_PUBLIC_FESTA_FIM || "2027-12-11T18:00:00-03:00",
  fuso: "America/Sao_Paulo",
} as const;

export const DEFAULTS = {
  /** Total de brindes que chama todo mundo para a foto da galera (0 desliga a meta). */
  metaBrindes: 100,
  /** Início e fim da festa; o admin pode alterar. */
  inicioContagem: HORARIO_FESTA.inicio as string,
  fimContagem: HORARIO_FESTA.fim as string,
};

export const MAX_META_BRINDES = 100_000;

/** Ritmo: depois de LIMITE_DRINKS drinks em JANELA_DRINKS_MIN minutos, o próximo só pontua após uma água. */
export const LIMITE_DRINKS = 3;
export const JANELA_DRINKS_MIN = 60;
/** Intervalo entre duas águas que pontuam (a que encerra uma pausa sempre pontua). */
export const INTERVALO_AGUA_MIN = 15;

/** Quantas pessoas cabem num brinde em grupo. */
export const MAX_MARCADOS = 12;

/** "Voltar pra casa" aparece a partir desta antecedência do fim da festa. */
export const AVISO_CARONA_MIN = 60;

/** Intervalo mínimo entre dois drinks da mesma pessoa (evita clique duplo). */
export const COOLDOWN_SEGUNDOS = 45;

/** Janela usada para calcular o "ritmo atual" (brindes por hora). */
export const JANELA_RITMO_MIN = 60;
export const INTERVALO_SERIE_MIN = 15;

/** Senha do /admin. Em produção, defina ADMIN_KEY nas variáveis de ambiente. */
export function adminKey(): string | null {
  if (process.env.ADMIN_KEY) return process.env.ADMIN_KEY;
  if (process.env.NODE_ENV !== "production") return "cerveja";
  return null;
}
