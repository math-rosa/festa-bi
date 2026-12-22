import { useId, type CSSProperties } from "react";
import { COR } from "@/components/IconesChopp";
import { TEMA } from "@/lib/tema";
import { cn } from "@/lib/utils";

// Copo grande da tela inicial: pilsner no tema chopp, copo longo em "drinks" e taça de
// espumante em "festa". No chopp: boca larga, laterais arredondadas afinando até um
// pé de vidro grosso, chope com colarinho. O vidro é desenhado num contorno só (sem linha
// entre o chope e o pé). O nível é uma fração de 0 a 1 e anima por transform.

const L = 160;
const TOPO_INTERNO = 26;
// Altura do colarinho; o copo cheio deixa esse espaço abaixo da boca.
const COLARINHO = TEMA.id === "chopp" ? 34 : 22;

// Contornos por tema. Externo: um único traço, da boca ao pé. Interno: onde fica a bebida,
// acompanhando o contorno com a parede do vidro.
const FORMA = {
  chopp: {
    fundo: 266,
    externo:
      "M24 20Q24 15 29 15H131Q136 15 136 20" +
      "C141 50 141 122 128 190C122 222 113 240 111 262" +
      "C110 290 124 300 125 318Q125 332 112 332H48Q35 332 35 318" +
      "C36 300 50 290 49 262C47 240 38 222 32 190C19 122 19 50 24 20Z",
    interno:
      `M29.5 ${TOPO_INTERNO}H130.5` +
      "C135 56 135 122 123 188C118 214 111 234 106 252C102 262 96 266 88 266H72" +
      "C64 266 58 262 54 252C49 234 42 214 37 188C25 122 25 56 29.5 26Z",
    reflexos: ["M36 42C34 100 40 160 48 204", "M126 52C127 96 124 136 118 168", "M58 300C66 296 94 296 102 300"],
    liquido: ["#e7930f", "#f7b92a", "#fcc93f", "#e28a0c"],
  },
  drinks: {
    fundo: 304,
    externo: "M22 20Q22 15 27 15H133Q138 15 138 20L127 319Q126 332 113 332H47Q34 332 33 319Z",
    interno: `M28 ${TOPO_INTERNO}H132L122 296Q121.5 304 113 304H47Q38.5 304 38 296Z`,
    reflexos: ["M36 44 43 250", "M124 52 119 190", "M54 318H106"],
    liquido: ["#d63a75", "#f06a99", "#f78db2", "#cc2f6b"],
  },
  festa: {
    fundo: 234,
    externo:
      "M34 20Q34 15 39 15H121Q126 15 126 20" +
      "C132 84 134 150 122 194C113 226 98 238 87 246V300" +
      "C90 312 128 310 128 323Q128 332 118 332H42Q32 332 32 323" +
      "C32 310 70 312 73 300V246C62 238 47 226 38 194C26 150 28 84 34 20Z",
    interno:
      `M39.5 ${TOPO_INTERNO}H120.5` +
      "C126 86 128 148 117 190C109 218 94 229 80 234C66 229 51 218 43 190C32 148 34 86 39.5 26Z",
    reflexos: ["M44 42C39 100 40 152 50 188", "M116 52C119 96 119 136 113 164", "M52 323H108"],
    liquido: ["#efb52b", "#fbcf4b", "#ffe285", "#ecae24"],
  },
}[TEMA.id];
const { externo: EXTERNO, interno: INTERNO, fundo: FUNDO_INTERNO } = FORMA;
const ALTURA_UTIL = FUNDO_INTERNO - TOPO_INTERNO - COLARINHO;

// Espaço dos dois lados do copo para os rótulos das linhas, que ficam fora do desenho.
const MARGEM = 74;
const ROTULO = { largura: 66, altura: 18 } as const;

// Borda de cima do colarinho: bolhas grandes de espuma.
const ESPUMA_TOPO =
  "M0 2C6-8 14-9 20-3C24-11 36-12 41-4C46-12 58-11 62-3C67-11 80-12 84-3C89-11 101-11 105-3C110-10 122-11 126-3C131-10 142-9 146-2C150-7 156-6 160-1";

const BOLHAS = [
  { x: 62, r: 2, atraso: 0, duracao: 3.4 },
  { x: 74, r: 1.5, atraso: 1.2, duracao: 2.8 },
  { x: 86, r: 2.4, atraso: 0.6, duracao: 3.9 },
  { x: 98, r: 1.6, atraso: 2, duracao: 3.1 },
  { x: 68, r: 1.3, atraso: 2.6, duracao: 2.6 },
  { x: 92, r: 1.2, atraso: 0.3, duracao: 2.9 },
];

// Gotas de condensação no vidro (estáticas).
const GOTAS = [
  [44, 70, 2.2], [52, 118, 1.6], [112, 92, 2], [120, 140, 1.5], [60, 190, 1.8],
  [104, 206, 2.2], [48, 156, 1.2], [116, 60, 1.4], [96, 168, 1.3], [70, 232, 1.5],
] as const;

export function CopoGrande({
  fracao,
  marca,
  rotuloMarca,
  rotuloNivel,
  className,
}: {
  /** Nível do chope, de 0 (vazio) a 1 (cheio). */
  fracao: number;
  /** Nível de referência opcional, desenhado como linha tracejada. */
  marca?: number;
  rotuloMarca?: string;
  /** Rótulo da linha preta do nível atual. */
  rotuloNivel?: string;
  className?: string;
}) {
  const id = useId().replace(/:/g, "");
  const f = Math.min(1, Math.max(0, fracao));
  const nivelY = FUNDO_INTERNO - f * ALTURA_UTIL;
  const subida = Math.max(0, f * ALTURA_UTIL - 10);
  const marcaY = marca === undefined ? null : FUNDO_INTERNO - Math.min(1, Math.max(0, marca)) * ALTURA_UTIL;

  return (
    <svg viewBox={`${-MARGEM} 0 ${L + 2 * MARGEM} 340`} fill="none" aria-hidden="true" className={cn("copo-grande h-auto w-full", className)}>
      <defs>
        <clipPath id={`${id}-interno`}>
          <path d={INTERNO} />
        </clipPath>
        <clipPath id={`${id}-externo`}>
          <path d={EXTERNO} />
        </clipPath>
        <linearGradient id={`${id}-chope`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={FORMA.liquido[0]} />
          <stop offset="0.35" stopColor={FORMA.liquido[1]} />
          <stop offset="0.6" stopColor={FORMA.liquido[2]} />
          <stop offset="1" stopColor={FORMA.liquido[3]} />
        </linearGradient>
        <linearGradient id={`${id}-vidro`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#dfe7ee" />
          <stop offset="0.5" stopColor="#f3f7fa" />
          <stop offset="1" stopColor="#d9e2ea" />
        </linearGradient>
      </defs>

      {/* vidro: corpo e pé grosso no mesmo tom, interior mais claro */}
      <path d={EXTERNO} fill={`url(#${id}-vidro)`} />
      <path d={INTERNO} fill="#eaf1f6" />

      {/* chope e colarinho */}
      <g clipPath={`url(#${id}-interno)`}>
        <g className="copo-grande__nivel" style={{ transform: `translateY(${nivelY}px)` }}>
          <rect x="0" y="0" width={L} height={FUNDO_INTERNO} fill={`url(#${id}-chope)`} />
          {f > 0.01 && (
            <>
              {BOLHAS.map((b, i) => (
                <circle
                  key={i}
                  className="copo-grande__bolha"
                  cx={b.x}
                  cy={f * ALTURA_UTIL}
                  r={b.r}
                  fill="#fff8e1"
                  style={
                    {
                      "--subida": `${-subida}px`,
                      animationDelay: `${b.atraso}s`,
                      animationDuration: `${b.duracao}s`,
                    } as CSSProperties
                  }
                />
              ))}
              {TEMA.id === "chopp" ? (
              <g className="copo-grande__espuma">
                {/* bolhas do topo começam em -COLARINHO e o corpo da espuma desce até o nível do chope */}
                <path d={`${ESPUMA_TOPO}V${COLARINHO - 10}H0Z`} transform={`translate(0 ${12 - COLARINHO})`} fill="#fffaf0" />
                {[[52, -20, 2.2], [70, -12, 1.6], [88, -22, 1.8], [104, -14, 2.4], [62, -6, 1.4], [96, -6, 1.6], [116, -20, 1.5], [44, -10, 1.6]].map(([x, y, r], i) => (
                  <circle key={i} cx={x} cy={y} r={r} fill="#f1e3c2" />
                ))}
                <rect x="0" y="-4" width={L} height="6" fill="#fde9b8" />
                <path d={ESPUMA_TOPO} transform={`translate(0 ${12 - COLARINHO})`} stroke="#dcc28a" strokeWidth="2.5" strokeLinecap="round" />
              </g>
              ) : (
                /* sem colarinho: só a superfície mais clara e as bolhinhas que estouram */
                <g className="copo-grande__espuma">
                  <rect x="-10" y="-3" width={L + 20} height="8" fill={COR.liquidoClaro} />
                  {[[52, -8, 2.2], [66, -13, 1.6], [80, -7, 2], [94, -14, 1.8], [108, -8, 2.2], [73, -18, 1.3], [101, -19, 1.2]].map(([x, y, r], i) => (
                    <circle key={i} cx={x} cy={y} r={r} fill={FORMA.liquido[1]} opacity="0.75" />
                  ))}
                </g>
              )}
            </>
          )}
        </g>
      </g>

      {/* condensação e reflexos, presos ao vidro */}
      <g clipPath={`url(#${id}-externo)`}>
        {GOTAS.map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill="#ffffff" opacity="0.55" />
        ))}
        <path d={FORMA.reflexos[0]} stroke="#ffffff" strokeWidth="5" strokeLinecap="round" opacity="0.6" />
        <path d={FORMA.reflexos[1]} stroke="#ffffff" strokeWidth="3" strokeLinecap="round" opacity="0.5" />
        <path d={FORMA.reflexos[2]} stroke="#ffffff" strokeWidth="4" strokeLinecap="round" opacity="0.7" />
      </g>

      {/* contorno único */}
      <path d={EXTERNO} stroke={COR.tinta} strokeWidth="5" strokeLinejoin="round" />
      {/* referência: pontilhado cinza, rótulo fora do copo, à direita */}
      {marcaY !== null && (
        <g className="copo-grande__marca" style={{ transform: `translateY(${marcaY}px)` }}>
          <path d={`M8 0H${L + 6}`} stroke="#6b7785" strokeWidth="2.5" strokeDasharray="0.1 6" strokeLinecap="round" />
          {rotuloMarca && (
            <>
              <rect x={L + 6} y={-ROTULO.altura / 2} width={ROTULO.largura} height={ROTULO.altura} rx={ROTULO.altura / 2} fill="#eef1f4" stroke="#9aa4af" strokeWidth="1" />
              <text x={L + 6 + ROTULO.largura / 2} y="4" textAnchor="middle" fill="#4b5563" fontSize="11" fontWeight="700" fontFamily="system-ui, sans-serif">
                {rotuloMarca}
              </text>
            </>
          )}
        </g>
      )}

      {/* nível atual: linha preta contínua exatamente no topo do chope (abaixo do colarinho), rótulo fora do copo, à esquerda */}
      {f > 0 && (
        <g className="copo-grande__nivel" style={{ transform: `translateY(${nivelY}px)` }}>
          <path d={`M-6 0H${L - 8}`} stroke={COR.tinta} strokeWidth="2.5" strokeLinecap="round" />
          {rotuloNivel && (
            <>
              <rect x={-6 - ROTULO.largura} y={-ROTULO.altura / 2} width={ROTULO.largura} height={ROTULO.altura} rx={ROTULO.altura / 2} fill={COR.tinta} />
              <text x={-6 - ROTULO.largura / 2} y="4" textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="700" fontFamily="system-ui, sans-serif">
                {rotuloNivel}
              </text>
            </>
          )}
        </g>
      )}
    </svg>
  );
}
