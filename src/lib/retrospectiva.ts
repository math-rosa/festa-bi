import { calcularDashboard, listarFotos } from "./stats";
import type { Ajustes, DadosFesta } from "./types";

export type Retrospectiva = ReturnType<typeof montarRetrospectiva>;

export function montarRetrospectiva(
  dados: DadosFesta,
  ajustes: Ajustes,
  encerradaEm: string | null,
) {
  const painel = calcularDashboard(dados, ajustes, encerradaEm ? Date.parse(encerradaEm) : Date.now());
  const fotos = listarFotos(dados).map(({ id, nome, area, foto, criadoEm, n, tipo }) => ({ id, nome, area, foto, criadoEm, n, tipo }));
  return {
    encerradaEm,
    resumo: {
      brindes: painel.kpis.brindes,
      aguas: painel.kpis.aguas,
      participantes: painel.kpis.participantes,
    },
    fotos,
    podio: painel.ranking.filter((pessoa) => pessoa.brindes > 0).slice(0, 3).map(({ id, nome, area, foto, brindes }) => ({
      id, nome, area, foto, brindes,
    })),
  };
}
