import type { Dashboard } from "@/lib/stats";

export const ROTULOS_CONSUMO_TIMES = {
  bebidas: "Total de bebidas",
  mediaBebidasPorPessoa: "Média por pessoa",
} as const;

export type MetricaTimes = keyof typeof ROTULOS_CONSUMO_TIMES;

export function ordenarTimes(dados: Dashboard["areas"], metrica: MetricaTimes) {
  const desempate = metrica === "bebidas" ? "mediaBebidasPorPessoa" : "bebidas";
  return dados.filter((time) => time.bebidas > 0)
    .sort((a, b) => b[metrica] - a[metrica] || b[desempate] - a[desempate]);
}
