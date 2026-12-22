import type { Dashboard } from "@/lib/stats";

export const ROTULOS_CONSUMO_TIMES = {
  brindes: "Total de brindes",
  mediaBrindesPorPessoa: "Média por pessoa",
} as const;

export type MetricaTimes = keyof typeof ROTULOS_CONSUMO_TIMES;

export function ordenarTimes(dados: Dashboard["areas"], metrica: MetricaTimes) {
  const desempate = metrica === "brindes" ? "mediaBrindesPorPessoa" : "brindes";
  return dados.filter((time) => time.brindes > 0)
    .sort((a, b) => b[metrica] - a[metrica] || b[desempate] - a[desempate]);
}
