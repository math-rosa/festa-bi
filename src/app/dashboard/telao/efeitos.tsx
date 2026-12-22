"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { LogoChoppBi } from "@/components/IconesChopp";
import { num } from "@/lib/cliente";
import { useMovimentoReduzido } from "@/lib/useMovimentoReduzido";
import { cn } from "@/lib/utils";

/** Posições fixas (sem Math.random) para o desenho ser igual em todo render. */
const BOLHAS = [
  { x: 4, t: 0.9, d: 3.4, a: 0.1 }, { x: 11, t: 0.5, d: 2.6, a: 1.2 }, { x: 17, t: 1.3, d: 3.9, a: 0.4 },
  { x: 24, t: 0.7, d: 2.9, a: 2.1 }, { x: 31, t: 1.1, d: 3.6, a: 0.8 }, { x: 38, t: 0.45, d: 2.4, a: 1.7 },
  { x: 45, t: 1.6, d: 4.2, a: 0.2 }, { x: 52, t: 0.8, d: 3.1, a: 2.6 }, { x: 59, t: 0.55, d: 2.7, a: 1 },
  { x: 66, t: 1.25, d: 3.8, a: 1.9 }, { x: 73, t: 0.65, d: 2.8, a: 0.5 }, { x: 80, t: 1, d: 3.3, a: 2.3 },
  { x: 86, t: 0.5, d: 2.5, a: 1.4 }, { x: 92, t: 1.4, d: 4, a: 0.7 }, { x: 97, t: 0.7, d: 3, a: 2.8 },
];

/** Bolhas de chopp subindo sem parar (fundo decorativo). */
export function Bolhas({ quantidade = BOLHAS.length, className }: { quantidade?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      {BOLHAS.slice(0, quantidade).map((b, i) => (
        <span key={i} className="telao-bolha"
          style={{ left: `${b.x}%`, width: `${b.t}em`, height: `${b.t}em`, "--duracao": `${b.d}s`, "--atraso": `${b.a}s` } as React.CSSProperties} />
      ))}
    </div>
  );
}

/** Onda de espuma: duas cópias lado a lado para o deslocamento repetir sem emenda. */
function Espuma({ className, lenta }: { className?: string; lenta?: boolean }) {
  const onda = "M0 40 Q 90 8 180 40 T 360 40 T 540 40 T 720 40 V 80 H 0 Z";
  return (
    <div aria-hidden="true" className={cn("absolute inset-x-0 overflow-hidden", className)}>
      <svg viewBox="0 0 1440 80" preserveAspectRatio="none" className={cn("h-full w-[200%]", lenta ? "telao-onda-lenta" : "telao-onda")}>
        <path d={onda} fill="currentColor" />
        <path d={onda} transform="translate(720 0)" fill="currentColor" />
        <path d={onda} transform="translate(1440 0)" fill="currentColor" />
        <path d={onda} transform="translate(2160 0)" fill="currentColor" />
      </svg>
    </div>
  );
}

export type FaseTransicao = "enche" | "esvazia";

/**
 * Cobre a tela com cerveja subindo (com espuma e bolhas), troca a tela por baixo e
 * deixa a cerveja seguir subindo até sair por cima.
 */
export function TransicaoChopp({ fase, titulo }: { fase: FaseTransicao | null; titulo: string }) {
  if (!fase) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[80] overflow-hidden">
      <div className={cn("telao-cerveja absolute inset-0", fase === "enche" ? "telao-chopp-enche" : "telao-chopp-esvazia")}>
        {/* espuma no topo da coluna de cerveja */}
        <div className="absolute inset-x-0 -top-[13dvh] h-[14dvh] bg-[#fffaf0]" style={{ maskImage: "linear-gradient(to top, #000 55%, transparent)" }} />
        <Espuma className="-top-[19dvh] h-[8dvh] text-[#fffaf0]" />
        <Espuma lenta className="-top-[16dvh] h-[6dvh] text-[#fdf0d2]" />
        {/* rabo da coluna: some em degradê quando a cerveja passa */}
        <div className="absolute inset-x-0 -bottom-[18dvh] h-[18dvh] bg-gradient-to-b from-[var(--beer-deep)] to-transparent" />
        <div className="telao"><div className="absolute inset-0 text-[2.2em]"><Bolhas /></div></div>
        <div className="telao telao-chopp-titulo absolute inset-0 grid place-content-center justify-items-center gap-[1em] text-tinta">
          <LogoChoppBi className="size-[7em] drop-shadow-[0_0.3em_0.6em_rgba(120,60,0,0.35)]" />
          <p className="font-display text-[3.4em] leading-none font-bold tracking-tight">{titulo}</p>
        </div>
      </div>
    </div>
  );
}

/** Conta do valor anterior até o novo (do zero na primeira vez), com desaceleração no fim. */
export function NumeroAnimado({ valor, casas = 0 }: { valor: number; casas?: number }) {
  const reduzido = useMovimentoReduzido();
  const [exibido, setExibido] = useState(0);
  const atual = useRef(0);
  useEffect(() => {
    const de = reduzido ? valor : atual.current;
    const inicio = performance.now();
    const duracao = de === 0 ? 1400 : 1000;
    let quadro = 0;
    const passo = (agora: number) => {
      const p = reduzido ? 1 : Math.min(1, (agora - inicio) / duracao);
      const v = de + (valor - de) * (1 - (1 - p) ** 3);
      atual.current = v;
      setExibido(v);
      if (p < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [valor, reduzido]);
  return (
    <>
      <span aria-hidden="true">{num(casas ? exibido : Math.round(exibido), casas)}</span>
      <span className="sr-only">{num(valor, casas)}</span>
    </>
  );
}

/** Falso no primeiro quadro: evita disparar animações de "mudou!" na montagem. */
export function useMontado() {
  const [montado, setMontado] = useState(false);
  useEffect(() => {
    const quadro = setTimeout(() => setMontado(true), 400);
    return () => clearTimeout(quadro);
  }, []);
  return montado;
}

/**
 * Animação FLIP: quando a ordem de uma lista muda, cada item desliza da posição
 * antiga para a nova em vez de pular.
 */
export function useReordenacao(ordem: string) {
  const itens = useRef(new Map<string, HTMLElement>());
  const posicoes = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const novas = new Map<string, number>();
    for (const [id, no] of itens.current) {
      const topo = no.getBoundingClientRect().top;
      novas.set(id, topo);
      const antes = posicoes.current.get(id);
      if (antes === undefined || Math.abs(antes - topo) < 1) continue;
      no.style.transition = "none";
      no.style.transform = `translateY(${antes - topo}px)`;
      requestAnimationFrame(() => {
        no.style.transition = "transform 900ms cubic-bezier(0.2, 0.8, 0.2, 1)";
        no.style.transform = "";
      });
    }
    posicoes.current = novas;
  }, [ordem]);
  return (id: string) => (no: HTMLElement | null) => {
    if (no) itens.current.set(id, no);
    else itens.current.delete(id);
  };
}
