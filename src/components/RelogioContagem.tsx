import { cn } from "@/lib/utils";

const C = 100;
const RAIO_ANEL = 84;
const CIRCUNFERENCIA = 2 * Math.PI * RAIO_ANEL;

const ponto = (fracao: number, raio: number) => {
  const angulo = fracao * 2 * Math.PI - Math.PI / 2;
  return { x: C + raio * Math.cos(angulo), y: C + raio * Math.sin(angulo) };
};

/**
 * Relógio de uma volta só: o topo é o início e também o fim da contagem.
 * O ponteiro azul-marinho marca o tempo decorrido (o consumo esperado, que é linear no tempo)
 * e o anel dourado marca quanto do estoque já foi consumido de verdade.
 */
export function RelogioContagem({
  tempo,
  consumoReal,
  className,
}: {
  /** Fração do tempo da contagem já decorrida, de 0 a 1. */
  tempo: number;
  /** Fração do estoque já consumida, de 0 a 1. */
  consumoReal: number;
  className?: string;
}) {
  const t = Math.min(1, Math.max(0, tempo));
  const r = Math.min(1, Math.max(0, consumoReal));
  const ponta = ponto(t, 62);
  const fimAnel = ponto(r, RAIO_ANEL);

  return (
    <svg viewBox="0 0 200 200" aria-hidden="true" className={cn("h-auto w-full", className)}>
      {/* mostrador */}
      <circle cx={C} cy={C} r="96" className="fill-card stroke-border" strokeWidth="2" />
      {Array.from({ length: 12 }, (_, i) => {
        const fora = ponto(i / 12, 72);
        const dentro = ponto(i / 12, i % 3 === 0 ? 63 : 67);
        return (
          <line
            key={i}
            x1={dentro.x}
            y1={dentro.y}
            x2={fora.x}
            y2={fora.y}
            className="stroke-tinta/35"
            strokeWidth={i % 3 === 0 ? 3 : 2}
            strokeLinecap="round"
          />
        );
      })}

      {/* consumo real: anel dourado a partir do topo */}
      <circle cx={C} cy={C} r={RAIO_ANEL} fill="none" className="stroke-secondary" strokeWidth="12" />
      <circle
        cx={C}
        cy={C}
        r={RAIO_ANEL}
        fill="none"
        className="stroke-cerveja transition-[stroke-dashoffset] duration-700 motion-reduce:transition-none"
        strokeWidth="12"
        strokeLinecap="round"
        strokeDasharray={CIRCUNFERENCIA}
        strokeDashoffset={CIRCUNFERENCIA * (1 - r)}
        transform={`rotate(-90 ${C} ${C})`}
        opacity={r > 0 ? 1 : 0}
      />
      {r > 0 && <circle cx={fimAnel.x} cy={fimAnel.y} r="4" className="fill-card" />}

      {/* tempo / consumo esperado: ponteiro */}
      <line x1={C} y1={C} x2={ponta.x} y2={ponta.y} className="stroke-tinta" strokeWidth="5" strokeLinecap="round" />
      <circle cx={C} cy={C} r="7" className="fill-tinta" />
      <circle cx={C} cy={C} r="2.5" className="fill-card" />
    </svg>
  );
}
