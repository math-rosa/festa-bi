"use client";

import { useEffect, useState } from "react";
import { listaEquipes } from "./equipes";
import { chaveArea } from "./stats";

/** Lista compartilhada entre os componentes da página (uma busca só). */
let emAndamento: Promise<string[]> | null = null;

function buscarEquipes() {
  emAndamento ??= fetch("/api/areas", { cache: "no-store" })
    .then(async (resposta) => {
      const lista = resposta.ok ? ((await resposta.json()) as unknown) : null;
      if (!Array.isArray(lista)) throw new Error("lista inválida");
      return lista.filter((item): item is string => typeof item === "string");
    })
    .catch((erro) => {
      emAndamento = null;
      throw erro;
    });
  return emAndamento;
}

/**
 * Equipes aceitas no cadastro: as fixas aparecem na hora e as criadas pela
 * organização no /admin entram quando a lista do servidor chega.
 */
export function useEquipes() {
  const [equipes, setEquipes] = useState<string[]>(() => listaEquipes());
  useEffect(() => {
    let ativo = true;
    // Busca nova a cada abertura de tela: times criados há pouco aparecem sem recarregar o app.
    emAndamento = null;
    buscarEquipes().then((lista) => ativo && setEquipes(lista)).catch(() => {});
    return () => {
      ativo = false;
    };
  }, []);
  return equipes;
}

/** Nome oficial na lista (ignorando acentos e maiúsculas) ou "" se a equipe não existir mais. */
export function equipeNaLista(valor: string, equipes: readonly string[]) {
  const chave = chaveArea(valor);
  return (chave && equipes.find((e) => chaveArea(e) === chave)) || "";
}
