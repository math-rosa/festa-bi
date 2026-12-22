import { TEMA } from "@/lib/tema";
/** Medalhas ("KPIs" engraçados) mostradas no perfil, no ranking e no resumo da confra. */
export const MEDALHAS = {
  pioneiro: { nome: "Early Adopter", descricao: "Registrou o primeiro copo da festa." },
  hidratado: { nome: "Hidratação em dia", descricao: `Intercalou ${TEMA.principalComArtigo} com um copo de água.` },
  influencer: { nome: "Influencer da Festa", descricao: "Publicou a foto com mais reações no feed." },
  timeCompleto: { nome: "Time Completo", descricao: "Todo mundo do time já registrou alguma coisa." },
  saideira: { nome: "Saideira", descricao: `Fez o último registro de ${TEMA.principalMin} até agora.` },
} as const;

export type MedalhaId = keyof typeof MEDALHAS;
export const ORDEM_MEDALHAS = Object.keys(MEDALHAS) as MedalhaId[];

export function descricaoMedalha(id: MedalhaId, encerrada: boolean) {
  return id === "saideira" && encerrada ? `Fez o último registro de ${TEMA.principalMin} da festa.` : MEDALHAS[id].descricao;
}
