"use client";

import { TEMA } from "@/lib/tema";
import { Droplets, Heart, Martini, MessagesSquare } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { IconeCopos, IconeTime, IconeTimePorPessoa, IconeUltimaHora } from "@/components/IconesChopp";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { num } from "@/lib/cliente";
import type { Dashboard } from "@/lib/stats";
import { ordenarTimes } from "./consumo-times";

type Resposta = { destaque: string; detalhe: string } | null;
export type Pergunta = { id: string; texto: string; icone: ReactNode; responder: (dados: Dashboard) => Resposta; semResposta: string };

const bebidas = (n: number) => `${num(n)} ${n === 1 ? "bebida" : "bebidas"}`;
const plural = (n: number, um: string, varios: string) => `${num(n)} ${n === 1 ? um : varios}`;
const iconeSocial = (icone: ReactNode) => (
  <span className="grid size-7 place-items-center rounded-full bg-cerveja/30 text-primary [&_svg]:size-4!">{icone}</span>
);

export const PERGUNTAS: Pergunta[] = [
  {
    id: "pessoa-total",
    texto: "Quem bebeu mais na festa?",
    icone: <IconeCopos />,
    responder: ({ ranking }) => {
      const lider = ranking.find((p) => p.bebidas > 0);
      return lider ? { destaque: lider.nome, detalhe: bebidas(lider.bebidas) } : null;
    },
    semResposta: `Ninguém registrou ${TEMA.registros} ainda.`,
  },
  {
    id: "time-total",
    texto: "Qual time bebeu mais?",
    icone: <IconeTime />,
    responder: ({ areas }) => {
      const time = ordenarTimes(areas, "bebidas")[0];
      return time ? { destaque: time.area, detalhe: bebidas(time.bebidas) } : null;
    },
    semResposta: `Nenhum time registrou ${TEMA.registros} ainda.`,
  },
  {
    id: "time-media",
    texto: "Qual time bebeu mais por pessoa?",
    icone: <IconeTimePorPessoa />,
    responder: ({ destaques: { areaMaisSedenta: time } }) =>
      time ? { destaque: time.area, detalhe: `${num(time.mediaBebidasPorPessoa, 1)} ${Math.round(time.mediaBebidasPorPessoa * 10) === 10 ? "bebida" : "bebidas"} por pessoa` } : null,
    semResposta: `Nenhum time registrou ${TEMA.registros} ainda.`,
  },
  {
    id: "ultima-hora",
    texto: "Quem mais bebeu na última hora?",
    icone: <IconeUltimaHora />,
    responder: ({ destaques: { embalado } }) =>
      embalado ? { destaque: embalado.nome, detalhe: `${bebidas(embalado.naJanela)} na última hora` } : null,
    semResposta: `Ninguém registrou ${TEMA.registros} na última hora.`,
  },
  {
    id: "foto-curtida",
    texto: "Qual a foto mais curtida da festa?",
    icone: iconeSocial(<Heart />),
    responder: ({ social }) =>
      social?.fotoMaisCurtida ? { destaque: social.fotoMaisCurtida.nome, detalhe: plural(social.fotoMaisCurtida.total, "reação", "reações") } : null,
    semResposta: "Nenhuma foto recebeu reações ainda.",
  },
  {
    id: "hidratado",
    texto: "Quem está mais hidratado?",
    icone: iconeSocial(<Droplets />),
    responder: ({ social }) =>
      social?.maisHidratado ? { destaque: social.maisHidratado.nome, detalhe: plural(social.maisHidratado.total, "copo de água", "copos de água") } : null,
    semResposta: "Ninguém registrou copo de água ainda.",
  },
  {
    id: "drinks",
    texto: "Quem mais tomou drinks?",
    icone: iconeSocial(<Martini />),
    responder: ({ social }) => {
      const lider = social?.rankingDrinks[0];
      return lider ? { destaque: lider.nome, detalhe: plural(lider.total, "drink", "drinks") } : null;
    },
    semResposta: "Ninguém registrou drink ainda.",
  },
  {
    id: "feed",
    texto: "Quem mais movimentou o feed?",
    icone: iconeSocial(<MessagesSquare />),
    responder: ({ social }) =>
      social?.maisAtivoFeed ? { destaque: social.maisAtivoFeed.nome, detalhe: plural(social.maisAtivoFeed.total, "recado ou comentário", "recados e comentários") } : null,
    semResposta: "O feed ainda está esperando o primeiro recado.",
  },
];

const ROTACAO_TELAO_MS = 12_000;
export const PERGUNTAS_SOCIAIS = new Set(["foto-curtida", "hidratado", "drinks", "feed"]);

export function PerguntasTematicas({ dados, headingId, compacto = false }: { dados: Dashboard; headingId: string; compacto?: boolean }) {
  // No telão não cabem as sete perguntas: alterna entre as de consumo e as que premiam todo mundo.
  const [sociais, setSociais] = useState(false);
  useEffect(() => {
    if (!compacto) return;
    const intervalo = setInterval(() => setSociais((atual) => !atual), ROTACAO_TELAO_MS);
    return () => clearInterval(intervalo);
  }, [compacto]);
  const perguntas = compacto ? PERGUNTAS.filter((p) => PERGUNTAS_SOCIAIS.has(p.id) === sociais) : PERGUNTAS;
  return (
    <Card role="region" aria-labelledby={headingId} className="min-w-0 gap-2 border border-border bg-card ring-0">
      <CardHeader className="flex items-center justify-between gap-2">
        <h2 id={headingId} className="text-base font-semibold tracking-tight">Perguntas temáticas</h2>
        {compacto && (
          // Mostra que as perguntas se alternam: sem isso parece que só existem as da tela atual.
          <span className="flex items-center gap-1.5" aria-label={`Página ${sociais ? 2 : 1} de 2`} role="img">
            {[false, true].map((pagina) => (
              <span
                key={String(pagina)}
                className={`h-1.5 rounded-full transition-all duration-500 ${pagina === sociais ? "w-4 bg-primary" : "w-1.5 bg-border"}`}
              />
            ))}
          </span>
        )}
      </CardHeader>
      <CardContent>
        <dl className="divide-y divide-border">
          {perguntas.map((pergunta) => {
            const resposta = pergunta.responder(dados);
            return (
              <div key={pergunta.id} className="relative py-1.5 pl-9 first:pt-0 last:pb-0">
                <dt className="text-xs leading-4 text-muted-foreground">
                  <span aria-hidden="true" className="absolute top-1/2 left-0 -translate-y-1/2 [&_svg]:size-7">{pergunta.icone}</span>
                  {pergunta.texto}
                </dt>
                <dd className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  {resposta ? (
                    <>
                      <strong className="wrap-anywhere font-display text-sm leading-5 font-bold tracking-tight">{resposta.destaque}</strong>
                      <span className="text-xs leading-4 text-muted-foreground tabular-nums">{resposta.detalhe}</span>
                    </>
                  ) : (
                    <span className="text-xs leading-4 text-muted-foreground">{pergunta.semResposta}</span>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      </CardContent>
    </Card>
  );
}
