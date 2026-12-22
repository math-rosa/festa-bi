"use client";

import { useId, useMemo } from "react";
import { Area, AreaChart, AreaRevealShape, CartesianGrid, matchByDataKey, XAxis, YAxis, type AreaRevealShapeProps } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { hora, num } from "@/lib/cliente";
import { HORARIO_FESTA, INTERVALO_SERIE_MIN } from "@/lib/config";
import type { Dashboard } from "@/lib/stats";
import { useMovimentoReduzido } from "@/lib/useMovimentoReduzido";

const configuracaoGrafico = { acumulado: { label: "Copos", color: "var(--primary)" } };
const acompanharHorario = matchByDataKey("t");
const diaFesta = new Intl.DateTimeFormat("pt-BR", { timeZone: HORARIO_FESTA.fuso, day: "2-digit", month: "2-digit" });
const horaFesta = new Intl.DateTimeFormat("pt-BR", { timeZone: HORARIO_FESTA.fuso, hour: "2-digit", minute: "2-digit" });

/** Bolhas de uma camada; repetidas uma altura abaixo para o loop subir sem emenda. */
type Bolha = { x: number; y: number; r: number; o: number };
const CAMADAS: { largura: number; altura: number; duracao: number; bolhas: Bolha[] }[] = [
  {
    largura: 88, altura: 76, duracao: 7,
    bolhas: [
      { x: 13, y: 23, r: 2.2, o: 0.5 }, { x: 28, y: 57, r: 3, o: 0.35 }, { x: 44, y: 14, r: 1.4, o: 0.6 },
      { x: 63, y: 44, r: 2.5, o: 0.42 }, { x: 78, y: 65, r: 1.6, o: 0.5 },
    ],
  },
  {
    largura: 64, altura: 54, duracao: 4.5,
    bolhas: [{ x: 8, y: 40, r: 1, o: 0.55 }, { x: 34, y: 18, r: 1.2, o: 0.5 }, { x: 52, y: 46, r: 0.9, o: 0.6 }],
  },
];

function AreaCerveja(props: AreaRevealShapeProps) {
  const id = useId();
  const chopp = `${id}-chopp`;
  const reduzido = useMovimentoReduzido();
  return (
    <>
      <defs>
        <linearGradient id={chopp} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="var(--bebida-clara)" stopOpacity={0.95} />
          <stop offset="44%" stopColor="var(--beer-bright)" stopOpacity={0.82} />
          <stop offset="100%" stopColor="var(--beer-mid)" stopOpacity={0.5} />
        </linearGradient>
        {CAMADAS.map((camada, c) => (
          <pattern key={c} id={`${id}-bolhas-${c}`} width={camada.largura} height={camada.altura} patternUnits="userSpaceOnUse">
            <g fill="none" stroke="#ffffff" strokeWidth={0.9}>
              {!reduzido && (
                <animateTransform attributeName="transform" type="translate" from="0 0" to={`0 ${-camada.altura}`}
                  dur={`${camada.duracao}s`} repeatCount="indefinite" />
              )}
              {[0, camada.altura].flatMap((deslocamento) =>
                camada.bolhas.map((b, i) => (
                  <circle key={`${deslocamento}-${i}`} cx={b.x} cy={b.y + deslocamento} r={b.r} opacity={b.o} />
                )),
              )}
            </g>
          </pattern>
        ))}
      </defs>
      <AreaRevealShape {...props} fill={`url(#${chopp})`} fillOpacity={1} />
      <g pointerEvents="none" aria-hidden="true">
        {CAMADAS.map((_, c) => (
          <AreaRevealShape key={c} {...props} id={undefined} stroke="none" fill={`url(#${id}-bolhas-${c})`} fillOpacity={1} />
        ))}
      </g>
    </>
  );
}

/** `semDica`: no telão ninguém passa o mouse; a caixinha só ficaria presa onde o cursor parou. */
export default function GraficoConsumo({ serie, semDica = false }: { serie: Dashboard["serie"]; semDica?: boolean }) {
  const pontos = useMemo(() => {
    const primeiro = serie[0];
    if (!primeiro) return serie;
    const t = new Date(Date.parse(primeiro.t) - INTERVALO_SERIE_MIN * 60_000).toISOString();
    return [{ t, copos: 0, acumulado: 0, litros: 0 }, ...serie];
  }, [serie]);
  const primeiro = pontos[0];
  const ultimo = pontos.at(-1);
  const variosDias = Boolean(primeiro && ultimo &&
    diaFesta.format(Date.parse(primeiro.t)) !== diaFesta.format(Date.parse(ultimo.t)));
  function rotulo(iso: string) {
    if (!variosDias) return hora(iso);
    const instante = Date.parse(iso);
    return `${diaFesta.format(instante)} ${horaFesta.format(instante)}`;
  }
  return (
    <ChartContainer
      config={configuracaoGrafico}
      className="aspect-auto h-(--altura-grafico) w-full rounded-md focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring [&_.recharts-area-curve]:drop-shadow-[0_1px_2px_rgba(185,82,11,0.35)]"
    >
      <AreaChart accessibilityLayer data={pontos} margin={{ top: 10, right: variosDias ? 38 : 12, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis
          dataKey="t"
          tickFormatter={rotulo}
          tick={{ fill: "var(--muted-foreground)" }}
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={28}
          interval="preserveStartEnd"
          padding={{ left: 4, right: 4 }}
        />
        <YAxis
          width={43}
          allowDecimals={false}
          tickCount={5}
          tick={{ fill: "var(--muted-foreground)" }}
          tickLine={false}
          axisLine={false}
          tickMargin={5}
          tickFormatter={(valor: number) =>
            valor >= 1000 ? Intl.NumberFormat("pt-BR", { notation: "compact" }).format(valor) : num(valor)
          }
        />
        {!semDica && (
          <ChartTooltip
            isAnimationActive={false}
            content={<ChartTooltipContent labelFormatter={(valor) => rotulo(String(valor))} />}
          />
        )}
        <Area
          type="monotone"
          dataKey="acumulado"
          stroke="var(--primary)"
          strokeWidth={3}
          fill="var(--color-acumulado)"
          shape={AreaCerveja}
          dot={false}
          isAnimationActive="auto"
          animationDuration={380}
          animationMatchBy={acompanharHorario}
          activeDot={{ r: 5, fill: "#ffffff", stroke: "var(--primary)", strokeWidth: 2 }}
        />
      </AreaChart>
    </ChartContainer>
  );
}
