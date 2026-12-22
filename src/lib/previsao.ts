import { TEMA } from "@/lib/tema";
import { HORARIO_FESTA } from "./config";
import type { Dashboard } from "./stats";

const diaFesta = new Intl.DateTimeFormat("pt-BR", { timeZone: HORARIO_FESTA.fuso, day: "2-digit", month: "2-digit" });
export const horaFesta = new Intl.DateTimeFormat("pt-BR", { timeZone: HORARIO_FESTA.fuso, hour: "2-digit", minute: "2-digit" });
const inicioFesta = Date.parse(HORARIO_FESTA.inicio);
const fimFesta = Date.parse(HORARIO_FESTA.fim);
export const rotuloHorario = (instante: number) => horaFesta.format(instante).replace(/:00$/, "h").replace(":", "h");

export type PrevisaoEstoque = { texto: string; horario?: string; data?: string; duraAteOFim?: boolean };

/** Forecast do barril a partir do ritmo da última hora (a cara de BI do painel). */
export function calcularPrevisaoEstoque(kpis: Dashboard["kpis"], agora: string): PrevisaoEstoque {
  if (kpis.estoqueRestanteL <= 0) return { texto: "Esgotado" };
  if (!kpis.fimPrevisto) {
    if (kpis.registrosNaJanela > 0) return { texto: "Calculando o ritmo" };
    return { texto: kpis.copos > 0 ? "Sem registros recentes" : "Aguardando registros" };
  }
  const instante = Date.parse(agora);
  const fim = Date.parse(kpis.fimPrevisto);
  if (instante >= inicioFesta && instante < fimFesta && fim >= fimFesta) {
    return { texto: `${TEMA.duraAteOFim} (${rotuloHorario(fimFesta)})`, duraAteOFim: true };
  }
  const data = diaFesta.format(fim);
  return {
    texto: horaFesta.format(fim),
    horario: kpis.fimPrevisto,
    data: data === diaFesta.format(instante) ? undefined : data,
  };
}
