import { useId, type ReactNode } from "react";
import { Beer, Martini, PartyPopper } from "lucide-react";
import { TEMA } from "@/lib/tema";
import { cn } from "@/lib/utils";

// Conjunto de ícones CHOPP BI (direção "Lager de praia"): traço azul-marinho
// arredondado, chope dourado e espuma creme. Todos em 32 × 32 e sem efeitos,
// para conversarem com os ícones Lucide da navegação.
export const COR = {
  tinta: "#1e2a3a",
  ouro: "#f2a516",
  ouroClaro: "#fde7b0",
  espuma: "#fffdf7",
  laranja: "#c2410c",
  prata: "#cbd5e1",
  /** Bebida principal do tema: chope, drink rosado ou espumante. */
  liquido: { chopp: "#f2a516", drinks: "#f06a99", festa: "#fbcf4b" }[TEMA.id],
  liquidoClaro: { chopp: "#fde7b0", drinks: "#fbd3e0", festa: "#fff0b8" }[TEMA.id],
  /** Vidro da garrafa que representa o estoque nos temas sem barril. */
  garrafa: { chopp: "#a8682f", drinks: "#c22d68", festa: "#14b8a6" }[TEMA.id],
} as const;

/** Ícone de linha (Lucide) da bebida, usado na navegação, no feed e nas medalhas. */
export const IconeBebida = { chopp: Beer, drinks: Martini, festa: PartyPopper }[TEMA.id];

const traco = {
  stroke: COR.tinta,
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

export function Svg({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={cn("shrink-0", className)}>
      {children}
    </svg>
  );
}

export function LogoChoppBi({
  className = "size-10",
  monocromatico = false,
}: {
  className?: string;
  monocromatico?: boolean;
}) {
  const t = monocromatico ? "currentColor" : COR.tinta;
  const cor = (valor: string) => (monocromatico ? "none" : valor);
  // Os desenhos acompanham public/temas/<tema>/logo.svg, que gera os ícones do app.
  if (TEMA.id === "drinks") {
    return (
      <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={cn("shrink-0", className)}>
        <path d="M38 22 43 7l8-2" stroke={t} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M15.2 28h33.6l-2.3 24.4A4 4 0 0 1 42.5 56h-21a4 4 0 0 1-4-3.6L15.2 28Z" fill={cor(COR.liquido)} />
        <path d="M14 18h36l-3.4 34.4a4 4 0 0 1-4 3.6H21.4a4 4 0 0 1-4-3.6L14 18Z" stroke={t} strokeWidth="3.5" strokeLinejoin="round" />
        <circle cx="15" cy="17" r="8" fill={cor("#c5e063")} stroke={t} strokeWidth="3.5" />
        <path d="M15 12.5v9M10.5 17h9" stroke={t} strokeWidth="2" strokeLinecap="round" />
        <rect x="22.5" y="42" width="4.5" height="8" rx="1.2" fill={t} />
        <rect x="29.75" y="37" width="4.5" height="13" rx="1.2" fill={t} />
        <rect x="37" y="31" width="4.5" height="19" rx="1.2" fill={t} />
      </svg>
    );
  }
  if (TEMA.id === "festa") {
    return (
      <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={cn("shrink-0", className)}>
        <path d="M32 14 51 55H13L32 14Z" fill={cor("#a78bfa")} stroke={t} strokeWidth="3.5" strokeLinejoin="round" />
        <circle cx="32" cy="12" r="5.5" fill={cor("#fbcf4b")} stroke={t} strokeWidth="3.5" />
        <rect x="22.5" y="43" width="4.5" height="8" rx="1.2" fill={t} />
        <rect x="29.75" y="33" width="4.5" height="18" rx="1.2" fill={t} />
        <rect x="37" y="39" width="4.5" height="12" rx="1.2" fill={t} />
        <circle cx="13" cy="24" r="3" fill={monocromatico ? t : "#2dd4bf"} />
        <circle cx="51" cy="24" r="3" fill={monocromatico ? t : "#f0568c"} />
        <path d="m18 9 3 4M46 9l-3 4" stroke={t} strokeWidth="3" strokeLinecap="round" />
        <path d="m8 36 4-2M56 36l-4-2" stroke={monocromatico ? t : "#fbcf4b"} strokeWidth="3.5" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={cn("shrink-0", className)}>
      {!monocromatico && <path d="M15 24h27v26a6 6 0 0 1-6 6H21a6 6 0 0 1-6-6V24Z" fill={COR.ouro} />}
      <path
        d="M42 27h6a5 5 0 0 1 5 5v9a5 5 0 0 1-5 5h-6"
        stroke={t}
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <path d="M15 21h27v29a6 6 0 0 1-6 6H21a6 6 0 0 1-6-6V21Z" stroke={t} strokeWidth="3.5" strokeLinejoin="round" />
      <path
        d="M12.5 21.5c0-3.4 2.8-5.8 6-5.2 1.4-2.8 4.4-4.3 7.4-3.8 1.8-1.6 4.6-2 6.9-.8 2.8-.6 5.8 1.1 6.6 3.9 2.8.4 4.8 2.8 4.5 5.6-.2 1.6-1.6 2.8-3.3 2.8H16c-1.9 0-3.5-1-3.5-2.5Z"
        fill={monocromatico ? "none" : COR.espuma}
        stroke={t}
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <rect x="20" y="41" width="4.5" height="9" rx="1.2" fill={t} />
      <rect x="26.5" y="36" width="4.5" height="14" rx="1.2" fill={t} />
      <rect x="33" y="30" width="4.5" height="20" rx="1.2" fill={t} />
    </svg>
  );
}

/** Copo do tema (32 × 32): copo baixo com gelo em "drinks", taça de espumante em "festa". */
export function CopoTema({ espessura = 2 }: { espessura?: number }) {
  const t = { ...traco, strokeWidth: espessura };
  return TEMA.id === "drinks" ? (
    <>
      <path d="M7.7 14h16.6l-1.2 11.8a2.4 2.4 0 0 1-2.4 2.2h-9.4a2.4 2.4 0 0 1-2.4-2.2L7.7 14Z" fill={COR.liquido} />
      <rect x="11" y="15.5" width="6" height="6" rx="1.2" transform="rotate(-12 14 18.5)" fill={COR.espuma} opacity="0.85" />
      <path d="M6.5 8h19l-1.9 17.8a2.4 2.4 0 0 1-2.4 2.2H10.8a2.4 2.4 0 0 1-2.4-2.2L6.5 8Z" {...t} />
    </>
  ) : (
    <>
      <path d="M10.7 9.5h10.6l-.5 5.2a4.8 4.8 0 0 1-9.6 0l-.5-5.2Z" fill={COR.liquido} />
      <path d="M10 4h12l-.9 11a5.1 5.1 0 0 1-10.2 0L10 4Z" {...t} />
      <path d="M16 20.2V28M11 28h10" {...t} />
      <path d="M14.5 12.2v.1M17.4 14.6v.1" stroke={COR.espuma} strokeWidth="1.8" strokeLinecap="round" />
    </>
  );
}

/** Garrafa em coordenadas locais (12 × 28), o "barril" dos temas sem chopp. */
const GARRAFA = "M4.4 1h3.2v7.2c0 1.6 3.4 2.6 3.4 6.4V25a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V14.6c0-3.8 3.4-4.8 3.4-6.4V1Z";

function Garrafa({ x = 0, y = 0, escala = 1 }: { x?: number; y?: number; escala?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${escala})`}>
      <path d={GARRAFA} fill={COR.garrafa} {...traco} strokeWidth={1.8 / escala} />
      <path d="M1.4 16.5h9.2v5.5H1.4Z" fill={COR.espuma} />
      <path d="M4.4 4.4h3.2" {...traco} strokeWidth={1.4 / escala} />
    </g>
  );
}

/** Caneca pequena em coordenadas locais (≈13 × 16), para compor grupos. */
function MiniCaneca({ x, y, escala = 1, recorte = false }: { x: number; y: number; escala?: number; recorte?: boolean }) {
  const t = { ...traco, strokeWidth: 1.7 / escala };
  const corpo = "M1 4h9v9.5a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V4Z";
  const alca = "M10 6.5h1.6a1.6 1.6 0 0 1 1.6 1.6v2.6a1.6 1.6 0 0 1-1.6 1.6H10";
  const espuma =
    "M.4 4.4c0-1.4 1.2-2.4 2.4-2 .6-1.2 2-1.8 3.2-1.2 1-.8 2.6-.6 3.4.4 1 .1 1.6 1 1.4 2 0 .6-.5 1-1.1 1H1.4c-.6 0-1-.2-1-.6Z";
  return (
    <g transform={`translate(${x} ${y}) scale(${escala})`}>
      {/* recorte: contorno da cor do fundo, para a caneca da frente se destacar das de trás */}
      {recorte && (
        <g className="stroke-card" strokeWidth={5 / escala} strokeLinejoin="round" strokeLinecap="round" fill="none">
          <path d={corpo} />
          <path d={alca} />
          <path d={espuma} />
        </g>
      )}
      <path d={alca} {...t} />
      <path d={corpo} fill={COR.ouro} {...t} />
      <path d={espuma} fill={COR.espuma} {...t} />
    </g>
  );
}

/** Três canecas (duas atrás, uma na frente): a soma dos copos registrados. */
export function IconeCopos({ className = "size-8" }: { className?: string }) {
  if (TEMA.id !== "chopp") {
    return (
      <Svg className={className}>
        <g transform="translate(-1.5 2) scale(0.6)"><CopoTema espessura={2.8} /></g>
        <g transform="translate(14.3 2) scale(0.6)"><CopoTema espessura={2.8} /></g>
        <g transform="translate(4.6 7.4) scale(0.72)">
          <circle cx="16" cy="16" r="11" className="fill-card" />
          <CopoTema espessura={2.6} />
        </g>
      </Svg>
    );
  }
  return (
    <Svg className={className}>
      <MiniCaneca x={2.2} y={5.6} escala={0.74} />
      <MiniCaneca x={19.2} y={5.6} escala={0.74} />
      <MiniCaneca x={8.6} y={12.4} escala={1.1} recorte />
    </Svg>
  );
}

/** O volume que já saiu do estoque: torneira de chope ou garrafa servindo, conforme o tema. */
export function IconeLitros({ className = "size-8" }: { className?: string }) {
  if (TEMA.id !== "chopp") return <GarrafaServindo className={className} />;
  return (
    <Svg className={className}>
      {/* jato contínuo de chope */}
      <path d="M20 16v13.5" stroke={COR.ouro} strokeWidth="3" strokeLinecap="round" />
      {/* parede, cano e bico */}
      <rect x="3" y="7" width="4" height="10" rx="1.4" fill={COR.prata} {...traco} />
      <path d="M7 10h11a4 4 0 0 1 4 4v1.5h-4V14H7Z" fill={COR.espuma} {...traco} />
      {/* alavanca */}
      <path d="M12.5 10V5.5" {...traco} strokeWidth={2.2} />
      <rect x="10.4" y="1.8" width="4.2" height="5.6" rx="2.1" fill={COR.laranja} stroke={COR.tinta} strokeWidth="1.6" />
    </Svg>
  );
}

/** Garrafa inclinada servindo no copo. */
function GarrafaServindo({ className }: { className?: string }) {
  return (
    <Svg className={className}>
      <path d="M8.5 13.5V20" stroke={COR.liquido} strokeWidth="2.6" strokeLinecap="round" />
      <g transform="translate(6.6 13.6) rotate(-118) scale(0.82)">
        <g transform="translate(-6 0)"><Garrafa /></g>
      </g>
      <path d="M3.8 22.5h9.4l-.5 4.3a1.8 1.8 0 0 1-1.8 1.6H6.1a1.8 1.8 0 0 1-1.8-1.6l-.5-4.3Z" fill={COR.liquido} />
      <path d="M3 18.5h11l-.9 8.2a2 2 0 0 1-2 1.8H5.9a2 2 0 0 1-2-1.8L3 18.5Z" {...traco} />
    </Svg>
  );
}

export function IconeRitmo({ className = "size-8" }: { className?: string }) {
  return (
    <Svg className={className}>
      <path d="M5 22a11 11 0 0 1 22 0" stroke={COR.ouroClaro} strokeWidth="5" strokeLinecap="round" />
      <path d="M18 12.2A11 11 0 0 1 27 22" stroke={COR.ouro} strokeWidth="5" strokeLinecap="round" />
      <path d="M4 22a12 12 0 0 1 24 0" {...traco} />
      <path d="M16 22l5.5-6.5" stroke={COR.laranja} strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="16" cy="22" r="2.4" fill={COR.tinta} />
      <path d="M4 26h24" {...traco} />
    </Svg>
  );
}

export function IconeMedia({ className = "size-8" }: { className?: string }) {
  return (
    <Svg className={className}>
      <path d="M10.6 14h10.8v11a3 3 0 0 1-3 3h-4.8a3 3 0 0 1-3-3V14Z" fill={COR.ouro} />
      <path d="M10 6h12v19a3 3 0 0 1-3 3h-6a3 3 0 0 1-3-3V6Z" {...traco} />
      <path d="M5 14h22" stroke={COR.laranja} strokeWidth="2" strokeLinecap="round" strokeDasharray="2.5 3" />
    </Svg>
  );
}

export function IconeParticipantes({ className = "size-8" }: { className?: string }) {
  return (
    <Svg className={className}>
      <circle cx="11" cy="10" r="4" fill={COR.ouroClaro} {...traco} />
      <circle cx="22" cy="11.5" r="3.5" fill={COR.ouroClaro} {...traco} />
      <path d="M3.5 26c.6-4.6 3.6-7.5 7.5-7.5s6.9 2.9 7.5 7.5" fill={COR.ouro} {...traco} />
      <path d="M17.6 20.4c1.2-1.2 2.7-1.9 4.4-1.9 3.4 0 6 2.6 6.5 6.5h-8" {...traco} />
    </Svg>
  );
}

/** Barril deitado em vista 3/4: corpo em profundidade e tampo de frente. */
function BarrilDeitado({ x, y, r = 5.8 }: { x: number; y: number; r?: number }) {
  const fundo = { x: x + 3.6, y: y - 2.6 };
  const corpo = `M${x} ${y}L${fundo.x} ${fundo.y}`;
  return (
    <g>
      <path d={corpo} stroke={COR.tinta} strokeWidth={2 * r + 3.4} strokeLinecap="round" />
      <path d={corpo} stroke="#a8682f" strokeWidth={2 * r} strokeLinecap="round" />
      <circle cx={x} cy={y} r={r} fill="#d9a066" stroke={COR.tinta} strokeWidth="1.7" />
      <circle cx={x} cy={y} r={r - 1.9} stroke="#8a5528" strokeWidth="1.2" />
      <path d={`M${x - 1.6} ${y - r + 2.3}V${y + r - 2.3}M${x + 1.6} ${y - r + 2.3}V${y + r - 2.3}`} stroke="#8a5528" strokeWidth="1" strokeLinecap="round" />
    </g>
  );
}

/** Três barris deitados e empilhados (dois embaixo, um em cima): o estoque de chope. */
export function IconeEstoque({ className = "size-8" }: { className?: string }) {
  if (TEMA.id !== "chopp") {
    return (
      <Svg className={className}>
        <Garrafa x={1.6} y={6.4} escala={0.82} />
        <Garrafa x={20.6} y={6.4} escala={0.82} />
        <Garrafa x={10} y={2} />
      </Svg>
    );
  }
  return (
    <Svg className={className}>
      <BarrilDeitado x={7.8} y={24.2} />
      <BarrilDeitado x={20.6} y={24.2} />
      <BarrilDeitado x={14.2} y={13} />
    </Svg>
  );
}

export function IconeSino({ className = "size-8" }: { className?: string }) {
  return (
    <Svg className={className}>
      <path d="M8 21v-6a8 8 0 0 1 16 0v6l2 3H6l2-3Z" fill={COR.ouro} {...traco} />
      <path d="M13 27a3 3 0 0 0 6 0" {...traco} />
      <path d="M16 4v3" {...traco} />
      <path d="M3.5 12.5c.4-2 1.3-3.6 2.6-5M28.5 12.5c-.4-2-1.3-3.6-2.6-5" stroke={COR.laranja} strokeWidth="2" strokeLinecap="round" />
    </Svg>
  );
}

export function IconeCoroa({ className = "size-8" }: { className?: string }) {
  return (
    <Svg className={className}>
      <path d="M4 11l6 5 6-9 6 9 6-5-2.5 14h-19L4 11Z" fill={COR.ouro} {...traco} />
      <path d="M7.5 25h17" {...traco} />
      <circle cx="16" cy="19.5" r="2" fill={COR.laranja} />
      <circle cx="4" cy="10" r="1.6" fill={COR.tinta} />
      <circle cx="28" cy="10" r="1.6" fill={COR.tinta} />
      <circle cx="16" cy="6" r="1.6" fill={COR.tinta} />
    </Svg>
  );
}

export function IconeUltimaRodada({ className = "size-8" }: { className?: string }) {
  return <IconeSino className={className} />;
}

export function IconeLider({ className = "size-9" }: { className?: string }) {
  return <IconeCoroa className={className} />;
}

/** Bandeira do time: mastro e flâmula dourada. */
function Bandeira({ x = 0, escala = 1 }: { x?: number; escala?: number }) {
  return (
    <g transform={`translate(${x} 0) scale(${escala})`}>
      <path d="M8 6.5h13.5l-3.2 4.75 3.2 4.75H8Z" fill={COR.ouro} {...traco} strokeWidth={2 / escala} />
      <path d="M8 4v24" {...traco} strokeWidth={2 / escala} />
    </g>
  );
}

/** Time: a bandeira sozinha. */
export function IconeTime({ className = "size-9" }: { className?: string }) {
  return (
    <Svg className={className}>
      <Bandeira x={4.5} />
      <path d="M7.5 28h10" {...traco} />
    </Svg>
  );
}

/** Time por pessoa: a mesma bandeira com uma pessoa ao lado. */
export function IconeTimePorPessoa({ className = "size-9" }: { className?: string }) {
  return (
    <Svg className={className}>
      <Bandeira x={-2} />
      <path d="M1 28h10" {...traco} />
      <circle cx="23" cy="17.5" r="3.2" fill={COR.ouroClaro} {...traco} />
      <path d="M17 28c.4-3.6 2.8-5.8 6-5.8s5.6 2.2 6 5.8" fill={COR.ouroClaro} {...traco} />
    </Svg>
  );
}

/** Última hora: relógio com o último trecho da volta preenchido de chope. */
export function IconeUltimaHora({ className = "size-9" }: { className?: string }) {
  return (
    <Svg className={className}>
      <path d="M16 17V6a11 11 0 0 1 11 11Z" fill={COR.ouro} />
      <circle cx="16" cy="17" r="11" {...traco} />
      <path d="M16 17V9.5M16 17h5.5" {...traco} />
      <path d="M13 3h6" {...traco} />
    </Svg>
  );
}

export function IconeTorneira({ className = "size-11" }: { className?: string }) {
  if (TEMA.id !== "chopp") return <IconeRegistroChopp className={className} />;
  return (
    <Svg className={className}>
      <path d="M4 5h11v4H9.5" {...traco} />
      <path d="M8 3v8" stroke={COR.laranja} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M12 9v3.5" {...traco} />
      <path d="M12 14v2" stroke={COR.ouro} strokeWidth="2" strokeLinecap="round" />
      <path d="M8.6 20h11.8v5a3 3 0 0 1-3 3h-5.8a3 3 0 0 1-3-3v-5Z" fill={COR.ouro} />
      <path d="M8 17.5h13V25a3 3 0 0 1-3 3h-7a3 3 0 0 1-3-3v-7.5Z" {...traco} />
      <path d="M21 19.5h2a2 2 0 0 1 2 2v1.5a2 2 0 0 1-2 2h-2" {...traco} />
      <path d="M8.2 19.4c1.6.9 3.1-.4 4.4.2 1.5.7 3-.4 4.4.1 1.4.5 2.7-.2 3.9-.4" stroke={COR.tinta} strokeWidth="1.4" strokeLinecap="round" />
    </Svg>
  );
}

export function MedalhaPosicao({ posicao }: { posicao: number }) {
  const cores: Record<number, { fundo: string; fita: string }> = {
    1: { fundo: COR.ouro, fita: COR.laranja },
    2: { fundo: COR.prata, fita: "#64748b" },
    3: { fundo: "#e8975c", fita: "#7c2d12" },
  };
  const estilo = cores[posicao];
  if (!estilo) {
    return (
      <span className="text-center text-xs text-muted-foreground tabular-nums">
        {posicao}
      </span>
    );
  }
  return (
    <svg viewBox="0 0 28 32" fill="none" aria-hidden="true" className="mx-auto size-6 shrink-0">
      <path d="M8.5 2h4.2l2 8h-4.2L8.5 2Zm11 0h-4.2l-2 8h4.2l2-8Z" fill={estilo.fita} stroke={COR.tinta} strokeWidth="1.2" strokeLinejoin="round" />
      <circle cx="14" cy="19" r="9.5" fill={estilo.fundo} stroke={COR.tinta} strokeWidth="1.8" />
      <text
        x="14"
        y="23"
        textAnchor="middle"
        fill={COR.tinta}
        fontSize="11.5"
        fontWeight="800"
        fontFamily="system-ui, sans-serif"
      >
        {posicao}
      </text>
    </svg>
  );
}

/**
 * Fileira de barris do estoque (gráfico de unidades), ou de garrafas nos temas sem
 * chopp: cada unidade vale `litrosPorBarril`. As cheias vêm coloridas, o parcial preenchido de baixo
 * para cima e os vazios só no contorno claro.
 */
export function BarrisEstoque({
  restante,
  total,
  litrosPorBarril = 10,
  className,
}: {
  restante: number;
  total: number;
  litrosPorBarril?: number;
  className?: string;
}) {
  const id = useId();
  const quantidade = Math.max(1, Math.ceil(total / litrosPorBarril));
  return (
    <div aria-hidden="true" className={cn("flex items-center", className)}>
      {Array.from({ length: quantidade }, (_, i) => {
        const capacidade = Math.min(litrosPorBarril, total - i * litrosPorBarril);
        const nivel = Math.max(0, Math.min(1, (restante - i * litrosPorBarril) / capacidade));
        const clip = `${id}-b${i}`;
        if (TEMA.id !== "chopp") {
          return (
            <svg key={i} viewBox="0 0 24 28" fill="none" className="min-w-0 flex-1">
              <defs>
                <clipPath id={clip}>
                  <rect x="0" y={27 - 26 * nivel} width="24" height={26 * nivel + 1} />
                </clipPath>
              </defs>
              <g transform="translate(6 0)">
                <path d={GARRAFA} className="fill-secondary stroke-border" strokeWidth="1.6" strokeLinejoin="round" />
              </g>
              {nivel > 0 && <g clipPath={`url(#${clip})`}><Garrafa x={6} /></g>}
            </svg>
          );
        }
        return (
          <svg key={i} viewBox="0 0 24 24" fill="none" className="aspect-square min-w-0 flex-1">
            <defs>
              <clipPath id={clip}>
                <rect x="0" y={24 - 24 * nivel} width="24" height={24 * nivel} />
              </clipPath>
            </defs>
            <circle cx="12" cy="12" r="10" fill="#f6efe2" stroke="#dcc9a6" strokeWidth="1.6" />
            {nivel > 0 && (
              <g clipPath={`url(#${clip})`}>
                <circle cx="12" cy="12" r="10" fill="#d9a066" />
                <circle cx="12" cy="12" r="6.6" stroke="#8a5528" strokeWidth="1.2" />
                <path d="M10 6.6v10.8M14 6.6v10.8" stroke="#8a5528" strokeWidth="1" strokeLinecap="round" />
                <circle cx="12" cy="12" r="10" stroke={COR.tinta} strokeWidth="1.8" />
              </g>
            )}
          </svg>
        );
      })}
    </div>
  );
}

// ---- Ícones dos botões de registro (tipo e nível do copo)

const AGUA = "#9ad4f0";

/** Dois copos do tema se tocando, com faíscas. */
export function Brinde() {
  return (
    <>
      <g transform="translate(-3.4 8.6) rotate(12 16 16) scale(0.74)"><CopoTema espessura={2.5} /></g>
      <g transform="translate(11.7 5.3) rotate(-12 16 16) scale(0.74)"><CopoTema espessura={2.5} /></g>
      <path d="M16 1.8v3M11.6 2.8l1.4 2.4M20.4 2.8 19 5.2" stroke={COR.laranja} strokeWidth="1.8" strokeLinecap="round" />
    </>
  );
}

/** Item principal do tema: caneca de chopp, copo com gelo ou duas taças brindando. */
export function IconeRegistroChopp({ className = "size-7" }: { className?: string }) {
  if (TEMA.id === "drinks") return <Svg className={className}><CopoTema /></Svg>;
  if (TEMA.id === "festa") return <Svg className={className}><Brinde /></Svg>;
  return (
    <Svg className={className}>
      <path d="M22 13h2.6a2.6 2.6 0 0 1 2.6 2.6v4.8a2.6 2.6 0 0 1-2.6 2.6H22" {...traco} />
      <path d="M8 11h14v14.5a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 8 25.5V11Z" fill={COR.ouro} {...traco} />
      <path d="M6.8 11.6c0-2 1.7-3.4 3.6-3 .9-1.7 2.9-2.5 4.7-1.9 1.3-1 3.3-1 4.6.2 1.7-.1 3.3 1.2 3.4 2.9.1 1.2-.8 2.2-2 2.2H8.6c-1 0-1.8-.2-1.8-.4Z" fill={COR.espuma} {...traco} />
      <path d="M12 16v8M16 16v8" stroke={COR.espuma} strokeWidth={1.6} strokeLinecap="round" opacity={0.7} />
    </Svg>
  );
}

/** Copo de água com uma gota. */
export function IconeRegistroAgua({ className = "size-7" }: { className?: string }) {
  return (
    <Svg className={className}>
      <path d="M8.6 14h12.8l-1.3 12.2a2 2 0 0 1-2 1.8h-6.2a2 2 0 0 1-2-1.8L8.6 14Z" fill={AGUA} />
      <path d="M7.5 6h15l-2.4 20.2a2 2 0 0 1-2 1.8h-6.2a2 2 0 0 1-2-1.8L7.5 6Z" {...traco} />
      <path d="M8.6 14c2.2-1 4.3 1 6.4 0s4.3-1 6.4 0" {...traco} strokeWidth={1.6} />
      <path d="M25.5 3.5c1.6 2.2 2.4 3.6 2.4 4.6a2.4 2.4 0 0 1-4.8 0c0-1 .8-2.4 2.4-4.6Z" fill={AGUA} {...traco} strokeWidth={1.6} />
    </Svg>
  );
}

/** Taça de drink com canudo e rodela de limão. */
export function IconeRegistroDrink({ className = "size-7" }: { className?: string }) {
  return (
    <Svg className={className}>
      <path d="M19 3.5 16.4 13" {...traco} />
      <path d="M8.5 10.5h15L16 19.5 8.5 10.5Z" fill="#f2836b" />
      <path d="M5.5 7h21L16 19.5 5.5 7Z" {...traco} />
      <path d="M16 19.5V27M11 28h10" {...traco} />
      <circle cx="24.5" cy="6.5" r="3.4" fill="#c5e063" {...traco} strokeWidth={1.6} />
    </Svg>
  );
}

/** Câmera de foto. */
export function IconeRegistroFoto({ className = "size-7" }: { className?: string }) {
  return (
    <Svg className={className}>
      <path d="M4 11.5A2.5 2.5 0 0 1 6.5 9h3.4l1.8-3h8.6l1.8 3h3.4a2.5 2.5 0 0 1 2.5 2.5v12A2.5 2.5 0 0 1 25.5 26h-19A2.5 2.5 0 0 1 4 23.5v-12Z" fill={COR.ouroClaro} {...traco} />
      <circle cx="16" cy="17" r="5" fill={COR.espuma} {...traco} />
      <circle cx="16" cy="17" r="2" fill={COR.ouro} />
      <path d="M23.5 12.5h1" {...traco} />
    </Svg>
  );
}

/** Copo pilsner pela metade, cheio ou transbordando de espuma (nível do chopp). */
export function IconeNivelCopo({ nivel, className = "size-7" }: { nivel: "meio" | "normal" | "super"; className?: string }) {
  const id = useId();
  const copo = "M9 7h14l-2 19a2.4 2.4 0 0 1-2.4 2.1h-5.2A2.4 2.4 0 0 1 11 26L9 7Z";
  const topo = nivel === "meio" ? 17.5 : 11;
  return (
    <Svg className={className}>
      <clipPath id={id}><path d={copo} /></clipPath>
      <g clipPath={`url(#${id})`}>
        <rect x="0" y={topo} width="32" height="32" fill={COR.liquido} />
        <rect x="0" y={topo - 3.5} width="32" height="3.6" fill={TEMA.id === "chopp" ? COR.espuma : COR.liquidoClaro} />
      </g>
      <path d={copo} {...traco} />
      {nivel === "super" && (
        <path
          d="M6.6 8.4c-.6-2.4 1.2-4.4 3.5-4 .8-2 3.1-3 5.2-2.2 1.5-1.2 3.8-1.1 5.1.4 2.1-.2 3.9 1.5 3.7 3.6.8.8 1 2 .4 3h-2.1v4.3a1.4 1.4 0 0 1-2.8 0v-3.9c-.9.6-2 .6-2.9 0-1 .7-2.4.7-3.3-.1-1.1.7-2.6.5-3.4-.4H7.4c-.4-.2-.7-.4-.8-.7Z"
          fill={COR.espuma} {...traco} strokeWidth={1.7}
        />
      )}
      {nivel === "meio" && <path d="M10 12.5h12" stroke={COR.tinta} strokeWidth={1.3} strokeDasharray="1.6 1.8" opacity={0.45} />}
    </Svg>
  );
}
