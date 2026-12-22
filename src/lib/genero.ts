export type Genero = "F" | "M";

export const ROTULO_GENERO: Record<Genero, string> = { F: "Feminino", M: "Masculino" };

/** Primeiros nomes femininos que não terminam em "a" (sem acento, minúsculos). */
const FEMININOS = new Set([
  "camille", "yasmin", "yasmim", "jasmin", "isabel", "isabelle", "raquel", "beatriz", "bia", "ingrid",
  "carmen", "ester", "esther", "rute", "ruth", "lis", "liz", "alice", "kelly", "keli", "michele", "michelle", "gabriele",
  "gabrielle", "daniele", "danielle", "caroline", "carol", "aline", "jaqueline", "jacqueline", "simone", "ivone", "rosane",
  "viviane", "tatiane", "cristiane", "josiane", "luciane", "eliane", "elaine", "francine", "manu", "malu",
  "lu", "ju", "gabi", "dani", "nicole", "rafaele", "rachel", "mirian", "miriam", "lais", "thais", "tais", "ines",
  "suelen", "suellen", "evelyn", "evelin", "karen", "kauane", "kauany", "stefany", "stephanie", "tiffany",
  "agnes", "mel", "lari", "pri", "rose", "sol",
  "rayane", "raiane", "eloise", "heloise", "monique", "denise", "deise",
]);

/** Primeiros nomes masculinos que terminam em "a" ou que não seguem a regra geral. */
const MASCULINOS = new Set([
  "luca", "lucca", "joshua", "nikita", "juca", "batista",
  "dan", "jose", "josé", "noah", "elias", "jonas", "matias", "tobias",
  "isaias", "zacarias", "messias", "jeremias", "andrea",
]);

function primeiroNome(nome: string) {
  return nome.trim().split(/\s+/)[0]?.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu, "") ?? "";
}

/** Palpite pelo primeiro nome; a organização corrige no /admin quando errar. */
export function generoPeloNome(nome: string): Genero {
  const primeiro = primeiroNome(nome);
  if (MASCULINOS.has(primeiro)) return "M";
  if (FEMININOS.has(primeiro) || primeiro.endsWith("a")) return "F";
  return "M";
}

export function generoDe(pessoa: { id: string; nome: string }, definidos?: Record<string, Genero>): Genero {
  return definidos?.[pessoa.id] ?? generoPeloNome(pessoa.nome);
}

export function ehGenero(valor: unknown): valor is Genero {
  return valor === "F" || valor === "M";
}
