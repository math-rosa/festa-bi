"use client";

import { X, Zap } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { Missao } from "@/lib/types";

const ATUALIZAR_MS = 20_000;
const RELOGIO_MS = 15_000;
const CHAVE_DISPENSADA = "chopp-bi:missao-dispensada";

function restante(ms: number) {
  const minutos = Math.max(1, Math.ceil(ms / 60_000));
  return minutos === 1 ? "último minuto" : `termina em ${minutos} min`;
}

/** Banner da missão relâmpago lançada no /admin. Aparece no topo das telas da festa enquanto a missão vale. */
export function MissaoRelampago() {
  const caminho = usePathname();
  // O Início e a tela Brindar já mostram a missão no próprio desenho.
  const oculto = caminho === "/" || caminho === "/inicio" || caminho === "/copo" || caminho === "/premios" || caminho.startsWith("/admin") || caminho.startsWith("/retrospectiva");
  const [missao, setMissao] = useState<Missao | null>(null);
  const [desvio, setDesvio] = useState(0);
  const [agora, setAgora] = useState(0);
  const [dispensada, setDispensada] = useState<string | null>(null);

  useEffect(() => {
    if (oculto) return;
    const controle = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let bloqueado = false;
    try {
      const salva = sessionStorage.getItem(CHAVE_DISPENSADA);
      if (salva) queueMicrotask(() => setDispensada(salva));
    } catch {}
    async function buscar() {
      if (document.hidden || bloqueado || controle.signal.aborted) return;
      try {
        const resposta = await fetch("/api/missao", { cache: "no-store", signal: controle.signal });
        if (resposta.status === 403) {
          bloqueado = true;
          return;
        }
        if (!resposta.ok) return;
        const dados = (await resposta.json()) as { missao: Missao | null; agora: string };
        if (controle.signal.aborted) return;
        setMissao(dados.missao);
        setDesvio(Date.parse(dados.agora) - Date.now());
        setAgora(Date.now());
      } catch {
        // Mantém o último estado durante uma falha de conexão.
      } finally {
        if (!controle.signal.aborted && !bloqueado && !document.hidden) timer = setTimeout(buscar, ATUALIZAR_MS);
      }
    }
    function aoMudarVisibilidade() {
      clearTimeout(timer);
      void buscar();
    }
    const relogio = setInterval(() => setAgora(Date.now()), RELOGIO_MS);
    document.addEventListener("visibilitychange", aoMudarVisibilidade);
    void buscar();
    return () => {
      controle.abort();
      clearTimeout(timer);
      clearInterval(relogio);
      document.removeEventListener("visibilitychange", aoMudarVisibilidade);
    };
  }, [oculto]);

  if (oculto || !missao || dispensada === missao.inicio) return null;
  const faltam = Date.parse(missao.fim) - (agora + desvio);
  if (faltam <= 0) return null;

  function dispensar() {
    if (!missao) return;
    setDispensada(missao.inicio);
    try {
      sessionStorage.setItem(CHAVE_DISPENSADA, missao.inicio);
    } catch {}
  }

  return (
    <aside
      aria-label="Missão relâmpago"
      className="sticky top-0 z-40 border-b border-cerveja/60 bg-areia px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 text-foreground shadow-sm"
    >
      <div className="mx-auto flex max-w-[1280px] items-center gap-3">
        <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-cerveja text-tinta">
          <Zap className="size-5" />
        </span>
        <div role="status" className="min-w-0 flex-1">
          <p className="text-xs font-semibold tracking-wide text-primary uppercase">
            Missão relâmpago: vale 2 · <span className="tabular-nums normal-case">{restante(faltam)}</span>
          </p>
          <p className="wrap-anywhere text-sm/5 font-semibold sm:text-base">{missao.texto}</p>
        </div>
        <button
          type="button"
          onClick={dispensar}
          aria-label="Dispensar missão"
          className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-foreground/5 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
