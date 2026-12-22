import type { TipoReacao } from "./types";

/** Rótulos e ordem das reações exibidas no feed e no arquivo de testes. */
export const ROTULOS_REACAO: Record<TipoReacao, string> = {
  saude: "Saúde!",
  gelada: "Trincando",
  fogo: "Embalado",
  coroa: "Lenda",
  risada: "Kkkk",
  sino: "Mais uma!",
  amei: "Amei",
  "foto-capa": "Foto de capa!",
};

export const EMOJIS_REACAO: readonly TipoReacao[] = Object.keys(ROTULOS_REACAO) as TipoReacao[];
export const REACOES = EMOJIS_REACAO.map((tipo) => ({ tipo, label: ROTULOS_REACAO[tipo] }));

export function ehTipoReacao(valor: string): valor is TipoReacao {
  return EMOJIS_REACAO.includes(valor as TipoReacao);
}

export function contagensVazias(): Record<TipoReacao, number> {
  return {
    saude: 0,
    gelada: 0,
    fogo: 0,
    coroa: 0,
    risada: 0,
    sino: 0,
    amei: 0,
    "foto-capa": 0,
  };
}
