import { chaveArea } from "./stats";

/**
 * Equipes fixas do cadastro e da edição de perfil. A lista é fechada para que a
 * mesma equipe não apareça com grafias diferentes no ranking por área; a
 * organização pode criar outras pelo /admin (ficam em `ajustes.equipesExtras`).
 */
export const EQUIPES = [
  "Atendimento",
  "Design",
  "Economia",
  "Financeiro",
  "Marketing",
  "Operações",
  "Produto",
  "Tecnologia",
  "Vendas",
  "Outro",
] as const;

export const MAX_EQUIPES_EXTRAS = 30;

/** Fixas + criadas pela organização, em ordem alfabética, com "Outro" sempre no fim. */
export function listaEquipes(extras: readonly string[] = []): string[] {
  const nomes = [...EQUIPES.filter((e) => e !== "Outro"), ...extras];
  return [...nomes.sort((a, b) => a.localeCompare(b, "pt-BR")), "Outro"];
}

/** Devolve o nome oficial da equipe (ignorando acentos e maiúsculas) ou null se não estiver na lista. */
export function equipeOficial(valor: unknown, extras: readonly string[] = []): string | null {
  if (typeof valor !== "string") return null;
  const chave = chaveArea(valor);
  return (chave && listaEquipes(extras).find((e) => chaveArea(e) === chave)) || null;
}

/** Nome de uma equipe nova: espaços normalizados, de 2 a 40 caracteres. */
export function nomeEquipeNova(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const nome = valor.replace(/\s+/g, " ").trim();
  return nome.length >= 2 && nome.length <= 40 ? nome : null;
}
