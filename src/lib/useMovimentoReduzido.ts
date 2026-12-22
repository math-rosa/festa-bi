"use client";

import { useSyncExternalStore } from "react";

const consulta = "(prefers-reduced-motion: reduce)";

function assinar(aviso: () => void) {
  const lista = window.matchMedia(consulta);
  lista.addEventListener("change", aviso);
  return () => lista.removeEventListener("change", aviso);
}

/** Verdadeiro quando o aparelho pede menos movimento (no servidor, assume que sim). */
export function useMovimentoReduzido() {
  return useSyncExternalStore(assinar, () => window.matchMedia(consulta).matches, () => true);
}
