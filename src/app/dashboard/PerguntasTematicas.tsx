"use client";

import { Droplets, Heart, MessagesSquare } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { IconeCopos, IconeTime, IconeTimePorPessoa, IconeUltimaHora } from "@/components/IconesChopp";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { num } from "@/lib/cliente";
import type { Dashboard } from "@/lib/stats";
import { ordenarTimes } from "./consumo-times";

type Resposta = { destaque: string; detalhe: string } | null;
export type Pergunta = { id: string; texto: string; icone: ReactNode; responder: (dados: Dashboard) => Resposta; semResposta: string };

const brindes = (n: number) => `${num(n)} ${n === 1 ? "brinde" : "brindes"}`;
const plural = (n: number, um: string, varios: string) => `${num(n)} ${n === 1 ? um : varios}`;
const iconeSocial = (icone: ReactNode) => (
  <span className="grid size-7 place-items-center rounded-full bg-cerveja/30 text-primary [&_svg]:size-4!">{icone}</span>
);

export const PERGUNTAS: Pergunta[] = [
  {
    id: "pessoa-total",
    texto: "Quem brindou mais na festa?",
    icone: <IconeCopos />,
    responder: ({ ranking }) => {
      const lider = ranking.find((p) => p.brindes > 0);
      return lider ? { destaque: lider.nome, detalhe: brindes(lider.brindes) } : null;
    },
    semResposta: "Ninguém brindou ainda.",
  },
  {
    id: "time-total",
    texto: "Qual time brindou mais?",
    icone: <IconeTime />,
    responder: ({ areas }) => {
      const time = ordenarTimes(areas, "brindes")[0];
      return time ? { destaque: time.area, detalhe: brindes(time.brindes) } : null;
    },
    semResposta: "Nenhum time brindou ainda.",
  },
  {
    id: "time-media",
    texto: "Qual time brindou mais por pessoa?",
    icone: <IconeTimePorPessoa />,
    responder: ({ destaques: { timeLider: time } }) =>
      time ? { destaque: time.area, detalhe: `${num(time.mediaBrindesPorPessoa, 1)} ${Math.round(time.mediaBrindesPorPessoa * 10) === 10 ? "brinde" : "brindes"} por pessoa` } : null,
    semResposta: "Nenhum time brindou ainda.",
  },
  {
    id: "ultima-hora",
    texto: "Quem mais brindou na última hora?",
    icone: <IconeUltimaHora />,
    responder: ({ destaques: { embalado } }) =>
      embalado ? { destaque: embalado.nome, detalhe: `${brindes(embalado.naJanela)} na última hora` } : null,
    semResposta: "Ninguém brindou na última hora.",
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
      social?.maisHidratado ? { destaque: social.maisHidratado.nome, detalhe: plural(social.maisHidratado.total, "água", "águas") } : null,
    semResposta: "Ninguém brindou com água ainda.",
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
export const PERGUNTAS_SOCIAIS = new Set(["foto-curtida", "hidratado", "feed"]);

export function PerguntasTematicas({ dados, headingId, compacto = false }: { dados: Dashboard; headingId: string; compacto?: boolean }) {
  // No telão não cabem todas as perguntas: alterna entre as do placar e as que premiam todo mundo.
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
