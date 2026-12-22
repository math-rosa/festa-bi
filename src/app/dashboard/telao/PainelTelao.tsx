"use client";

import { TEMA } from "@/lib/tema";
import dynamic from "next/dynamic";
import { Crown } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AvatarPessoa } from "@/components/AvatarPessoa";
import { IconeCopos, IconeLitros, IconeParticipantes, IconeRitmo } from "@/components/IconesChopp";
import { MedalhasCompactas } from "@/components/Medalhas";
import type { MedalhaId } from "@/lib/medalhas";
import { hora, num } from "@/lib/cliente";
import { calcularPrevisaoEstoque } from "@/lib/previsao";
import type { Dashboard } from "@/lib/stats";
import { cn } from "@/lib/utils";
import { ordenarTimes, ROTULOS_CONSUMO_TIMES, type MetricaTimes } from "../consumo-times";
import { PERGUNTAS, PERGUNTAS_SOCIAIS } from "../PerguntasTematicas";
import { NumeroAnimado, useMontado, useReordenacao } from "./efeitos";

const GraficoConsumo = dynamic(() => import("../GraficoConsumo"), { ssr: false });

/** Altura de cada linha do ranking (em "em"): a lista mostra quantas couberem na tela. */
const ALTURA_LINHA_EM = 3.1;
const MAXIMO_LISTA = 12;
const LIMITE_TIMES = 5;
const ROTACAO_PERGUNTAS_MS = 12_000;

const cartao = "relative min-w-0 overflow-hidden rounded-[1.1em] border border-border bg-card shadow-[0_0.2em_0.8em_-0.4em_rgba(120,70,10,0.18)]";
const tituloCartao = "font-display text-[1.35em] leading-none font-bold tracking-tight";

/** Entrada em cascata: cada bloco aparece um pouco depois do anterior. */
const atraso = (ordem: number) => ({ animationDelay: `${ordem * 90}ms` });

/** Acontecimentos recentes da festa (viradas, marcos do barril, copos e recados). */
export type ItemAoVivo = {
  id: string;
  icone: string;
  texto: string;
  /** Quem fez (para mostrar a foto); vazio nos avisos gerais. */
  nome?: string;
  foto?: string | null;
  criadoEm: string;
  destaque?: boolean;
};

export function PainelTelao({ dados, aoVivo = [], pausado = false }: { dados: Dashboard; aoVivo?: ItemAoVivo[]; pausado?: boolean }) {
  return (
    <div className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] gap-[0.9em]">
      <section aria-label="Resumo de consumo" className="grid min-w-0 grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,1.55fr)] gap-[0.9em]">
        <Indicador ordem={0} titulo="Copos registrados" valor={dados.kpis.copos} icone={<IconeCopos className="size-full" />} realce />
        <Indicador ordem={1} titulo="Litros consumidos" valor={dados.kpis.litros} casas={1} unidade="L" icone={<IconeLitros className="size-full" />} />
        <Indicador ordem={2} titulo="Ritmo atual" valor={dados.kpis.ritmoHora} unidade={dados.kpis.ritmoHora === 1 ? "copo/h" : "copos/h"}
          detalhe="na última hora" icone={<IconeRitmo className="size-full" />} />
        <Indicador ordem={3} titulo="Participantes" valor={dados.kpis.participantes} unidade="pessoas"
          detalhe={`${num(dados.kpis.bebedores)} já brindaram`} icone={<IconeParticipantes className="size-full" />} />
        <Estoque dados={dados} />
      </section>

      <div className="grid min-h-0 grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-[0.9em]">
        <div className="grid min-h-0 grid-rows-[minmax(0,1.05fr)_minmax(0,1fr)] gap-[0.9em]">
          <Grafico dados={dados} />
          <div className="grid min-h-0 grid-cols-2 gap-[0.9em]">
            <TimesOuDrinks dados={dados} pausado={pausado} />
            <Perguntas dados={dados} />
          </div>
        </div>
        <Ranking dados={dados.ranking} medalhas={dados.social?.medalhas} aoVivo={aoVivo} />
      </div>
      <Letreiro itens={aoVivo} />
    </div>
  );
}

function Indicador({ ordem, titulo, valor, casas = 0, unidade, detalhe, icone, realce }: {
  ordem: number;
  titulo: string;
  valor: number;
  casas?: number;
  unidade?: string;
  detalhe?: string;
  icone: ReactNode;
  realce?: boolean;
}) {
  const montado = useMontado();
  const [anterior, setAnterior] = useState(valor);
  const [aumento, setAumento] = useState<{ chave: number; delta: number } | null>(null);
  // "+1" flutuando quando o número sobe (só depois da montagem).
  if (valor !== anterior) {
    setAnterior(valor);
    if (montado && valor > anterior) setAumento({ chave: valor, delta: valor - anterior });
  }
  return (
    <article style={atraso(ordem)} className={cn(cartao, "telao-entra flex flex-col justify-between gap-[0.3em] p-[0.9em]", realce && "border-cerveja/60 bg-areia/60")}>
      <h2 className="text-[1.05em] leading-tight font-medium text-muted-foreground">{titulo}</h2>
      <div className="flex items-end justify-between gap-[0.5em]">
        <div className="min-w-0">
          <p className="flex flex-wrap items-baseline gap-x-[0.3em] tabular-nums">
            <strong className="font-display text-[3.3em] leading-[0.95] font-bold tracking-tight"><NumeroAnimado valor={valor} casas={casas} /></strong>
            {unidade && <span className="text-[1.05em] font-semibold text-muted-foreground">{unidade}</span>}
          </p>
          {detalhe && <p className="mt-[0.2em] text-[0.95em] text-muted-foreground tabular-nums">{detalhe}</p>}
        </div>
        <span aria-hidden="true" className="size-[3.6em] shrink-0">{icone}</span>
      </div>
      {aumento && realce && (
        <span key={aumento.chave} aria-hidden="true"
          className="telao-mais-um absolute top-[0.6em] right-[0.8em] rounded-full bg-cerveja px-[0.6em] py-[0.15em] font-display text-[1.6em] font-bold text-tinta">
          +{num(aumento.delta)}
        </span>
      )}
    </article>
  );
}

function Estoque({ dados }: { dados: Dashboard }) {
  const { kpis } = dados;
  const pct = kpis.estoqueLitros ? Math.min(100, Math.max(0, (kpis.estoqueRestanteL / kpis.estoqueLitros) * 100)) : 0;
  const esgotado = kpis.estoqueRestanteL <= 0;
  const critico = esgotado || pct <= 15;
  const previsao = calcularPrevisaoEstoque(kpis, dados.agora);
  return (
    <section aria-labelledby="estoque-telao" style={atraso(4)}
      className={cn(cartao, "telao-entra flex flex-col justify-between gap-[0.4em] border-cerveja/60 bg-areia/70 p-[0.9em]", critico && "border-error/60")}>
      <div className="flex items-baseline justify-between gap-[0.6em]">
        <h2 id="estoque-telao" className={cn("text-[1.05em] font-medium text-muted-foreground", critico && "font-bold text-error")}>
          {esgotado ? TEMA.acabou : critico ? "Últimas rodadas!" : TEMA.restante}
        </h2>
        <p className="text-[0.95em] text-muted-foreground tabular-nums">{num(pct)}% {TEMA.doEstoque}</p>
      </div>
      <p className="flex items-baseline gap-[0.35em] tabular-nums">
        <strong className={cn("font-display text-[3.3em] leading-[0.95] font-bold tracking-tight", esgotado && "text-error")}>
          <NumeroAnimado valor={kpis.estoqueRestanteL} casas={1} />
        </strong>
        <span className="text-[1.15em] font-semibold text-muted-foreground">de {num(kpis.estoqueLitros)} L</span>
      </p>
      {/* barril deitado: a cerveja (com espuma e bolhas) baixa conforme o estoque acaba */}
      <div aria-hidden="true" className="relative h-[1.5em] overflow-hidden rounded-full bg-secondary ring-1 ring-foreground/10 ring-inset">
        <div className="telao-cerveja absolute inset-y-0 left-0 overflow-hidden rounded-full transition-[width] duration-[1600ms] ease-out" style={{ width: `${pct}%` }}>
          <div className="absolute inset-y-0 right-0 w-[0.6em] bg-[#fffaf0]/90 blur-[0.1em]" />
          <div className="telao-onda absolute inset-y-0 left-0 w-[200%] bg-[radial-gradient(circle,rgba(255,255,255,0.75)_0.1em,transparent_0.14em)] bg-[length:1.6em_1em] opacity-70" />
        </div>
      </div>
      <p className="truncate text-[0.95em] text-muted-foreground tabular-nums">
        {previsao.horario ? <>Nesse ritmo, acaba às <strong className="text-foreground">{previsao.texto}</strong></>
          : previsao.duraAteOFim ? previsao.texto : esgotado ? "Obrigado por brindar com a gente!" : TEMA.bomRitmo}
      </p>
    </section>
  );
}

function Grafico({ dados }: { dados: Dashboard }) {
  return (
    <section role="region" aria-labelledby="consumo" style={atraso(5)} className={cn(cartao, "telao-entra flex min-h-0 flex-col p-[0.9em] pb-[0.5em]")}>
      <div className="flex items-baseline justify-between gap-[0.6em]">
        <h2 id="consumo" className={tituloCartao}>Consumo acumulado</h2>
        <p className="text-[1.05em] text-muted-foreground tabular-nums">
          <strong className="text-foreground">{num(dados.kpis.copos)}</strong> {dados.kpis.copos === 1 ? "copo" : "copos"} · {num(dados.kpis.litros, 1)} L
        </p>
      </div>
      <div className="relative mt-[0.5em] min-h-0 flex-1 [--altura-grafico:100%] [&_.recharts-text]:[font-size:min(1.45dvh,0.82vw)]">
        {dados.serie.length ? (
          <div className="absolute inset-0"><GraficoConsumo serie={dados.serie} semDica /></div>
        ) : (
          <p className="grid h-full place-items-center text-[1.2em] text-muted-foreground">O gráfico começa no primeiro brinde.</p>
        )}
      </div>
    </section>
  );
}

const ROTACAO_RANKINGS_MS = 8_000;
type RankingTelao = MetricaTimes | "drinks";

function TimesOuDrinks({ dados, pausado }: { dados: Dashboard; pausado: boolean }) {
  const drinks = dados.social?.rankingDrinks ?? [];
  const temDrinks = drinks.length > 0;
  const temBebidas = dados.areas.some((time) => time.bebidas > 0);
  const [visualizacao, setVisualizacao] = useState<RankingTelao>("bebidas");
  useEffect(() => {
    if (pausado || !temBebidas) return;
    const visoes: RankingTelao[] = ["bebidas", "mediaBebidasPorPessoa"];
    if (temDrinks) visoes.push("drinks");
    const intervalo = setInterval(() => {
      if (!document.hidden) setVisualizacao((atual) => visoes[(visoes.indexOf(atual) + 1) % visoes.length]);
    }, ROTACAO_RANKINGS_MS);
    return () => clearInterval(intervalo);
  }, [temBebidas, temDrinks, pausado]);
  if (temDrinks && visualizacao === "drinks") return <RankingDrinks drinks={drinks} pessoas={dados.ranking} />;
  return <Times dados={dados.areas} metrica={visualizacao === "mediaBebidasPorPessoa" ? "mediaBebidasPorPessoa" : "bebidas"} />;
}

function RankingDrinks({ drinks, pessoas }: { drinks: NonNullable<Dashboard["social"]>["rankingDrinks"]; pessoas: Dashboard["ranking"] }) {
  const top = drinks.slice(0, LIMITE_TIMES);
  const foto = new Map(pessoas.map((p) => [p.id, p.foto]));
  const maximo = top[0]?.total || 1;
  const total = drinks.reduce((soma, d) => soma + d.total, 0);
  return (
    <section role="region" aria-labelledby="ranking-drinks" className={cn(cartao, "telao-entra flex min-h-0 flex-col p-[0.9em]")}>
      <div className="flex items-baseline justify-between gap-[0.6em]">
        <h2 id="ranking-drinks" className={tituloCartao}>Ranking de drinks 🍹</h2>
        <p className="text-[0.95em] text-muted-foreground tabular-nums">{num(total)} {total === 1 ? "drink" : "drinks"} na festa</p>
      </div>
      <ol className="mt-[0.6em] flex min-h-0 flex-1 flex-col">
        {top.map((pessoa, i) => (
          <li key={pessoa.id} className="telao-entra flex max-h-[4.2em] min-h-0 flex-1 items-center gap-[0.6em]" style={{ animationDelay: `${i * 90}ms` }}>
            <span className="w-[1.2em] text-center font-display text-[1.1em] font-bold text-muted-foreground tabular-nums">{i + 1}</span>
            <AvatarPessoa foto={foto.get(pessoa.id) ?? null} nome={pessoa.nome} className="size-[2.2em]" classNameIniciais="bg-secondary text-[0.8em] font-semibold text-foreground" />
            <div className="min-w-0 flex-1 space-y-[0.25em]">
              <div className="flex items-baseline justify-between gap-[0.5em]">
                <p className="truncate text-[1.1em] font-semibold">{pessoa.nome}</p>
                <p className="shrink-0 text-[1.1em] font-bold tabular-nums">
                  {num(pessoa.total)} <span className="text-[0.85em] font-normal text-muted-foreground">{pessoa.total === 1 ? "drink" : "drinks"}</span>
                </p>
              </div>
              <div aria-hidden="true" className="h-[0.6em] overflow-hidden rounded-full bg-secondary ring-1 ring-foreground/[0.06] ring-inset">
                <div className="h-full rounded-full bg-gradient-to-r from-[#ff8fa3] to-[#e0457b] transition-[width] duration-[1400ms] ease-out"
                  style={{ width: `${Math.max(6, (pessoa.total / maximo) * 100)}%` }} />
              </div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Times({ dados, metrica }: { dados: Dashboard["areas"]; metrica: MetricaTimes }) {
  const classificacao = ordenarTimes(dados, metrica);
  const areas = classificacao.slice(0, LIMITE_TIMES);
  const registrar = useReordenacao(areas.map((a) => a.area).join("|"));
  const maximo = areas[0]?.[metrica] || 1;
  const outros = classificacao.length - areas.length;
  const media = metrica === "mediaBebidasPorPessoa";
  return (
    <section role="region" aria-labelledby="consumo-por-time" style={atraso(6)} className={cn(cartao, "telao-entra flex min-h-0 flex-col p-[0.9em]")}>
      <div className="flex items-baseline justify-between gap-[0.6em]">
        <div className="flex flex-wrap items-baseline gap-x-[0.5em] gap-y-[0.15em]">
          <h2 id="consumo-por-time" className={tituloCartao}>Corrida dos times</h2>
          <p className="text-[0.95em] font-medium text-muted-foreground">{ROTULOS_CONSUMO_TIMES[metrica]}</p>
        </div>
        {outros > 0 && <p className="text-[0.95em] text-muted-foreground">+{num(outros)} {outros === 1 ? "time" : "times"}</p>}
      </div>
      {areas.length ? (
        <ol className="mt-[0.6em] flex min-h-0 flex-1 flex-col">
          {areas.map((area, i) => (
            <li key={area.area} ref={registrar(area.area)} className="flex max-h-[4.2em] min-h-0 flex-1 flex-col justify-center gap-[0.3em]">
              <div className="flex items-baseline justify-between gap-[0.5em]">
                <p className="truncate text-[1.1em] font-semibold">
                  <span className="mr-[0.35em] font-display text-muted-foreground tabular-nums">{i + 1}</span>{area.area}
                </p>
                <p className="shrink-0 text-[1.1em] font-bold tabular-nums">
                  {num(area[metrica], media ? 1 : 0)}{" "}
                  <span className="text-[0.85em] font-normal text-muted-foreground">
                    {media ? "por pessoa" : area.bebidas === 1 ? "bebida" : "bebidas"}
                  </span>
                </p>
              </div>
              <div aria-hidden="true" className="h-[0.8em] overflow-hidden rounded-full bg-secondary ring-1 ring-foreground/[0.06] ring-inset">
                <div className={cn("telao-cerveja h-full rounded-full transition-[width] duration-[1400ms] ease-out", i === 0 && "shadow-[0_0_0.8em_rgba(242,165,22,0.7)]")}
                  style={{ width: `${Math.max(4, (area[metrica] / maximo) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ol>
      ) : <p className="grid flex-1 place-items-center text-[1.1em] text-muted-foreground">Nenhum time brindou ainda.</p>}
    </section>
  );
}

function Perguntas({ dados }: { dados: Dashboard }) {
  // Sete perguntas não cabem: alterna entre as de consumo e as que premiam todo mundo.
  const [sociais, setSociais] = useState(false);
  useEffect(() => {
    const intervalo = setInterval(() => setSociais((atual) => !atual), ROTACAO_PERGUNTAS_MS);
    return () => clearInterval(intervalo);
  }, []);
  const perguntas = PERGUNTAS.filter((p) => PERGUNTAS_SOCIAIS.has(p.id) === sociais);
  return (
    <section role="region" aria-labelledby="perguntas-telao" style={atraso(7)} className={cn(cartao, "telao-entra flex min-h-0 flex-col p-[0.9em]")}>
      <div className="flex items-center justify-between gap-[0.6em]">
        <h2 id="perguntas-telao" className={tituloCartao}>Perguntas temáticas</h2>
        <span className="flex items-center gap-[0.3em]" aria-label={`Página ${sociais ? 2 : 1} de 2`} role="img">
          {[false, true].map((pagina) => (
            <span key={String(pagina)}
              className={cn("h-[0.4em] rounded-full transition-all duration-500", pagina === sociais ? "w-[1.3em] bg-primary" : "w-[0.4em] bg-border")} />
          ))}
        </span>
      </div>
      <dl key={String(sociais)} className="mt-[0.5em] flex min-h-0 flex-1 flex-col divide-y divide-border">
        {perguntas.map((pergunta, i) => {
          const resposta = pergunta.responder(dados);
          return (
            <div key={pergunta.id} className="telao-entra flex min-h-0 flex-1 items-center gap-[0.7em]" style={{ animationDelay: `${i * 110}ms` }}>
              <span aria-hidden="true" className="grid size-[2.3em] shrink-0 place-items-center [&>svg]:size-full [&>span]:size-full [&>span>svg]:size-[55%]!">{pergunta.icone}</span>
              <div className="min-w-0">
                <dt className="truncate text-[0.95em] text-muted-foreground">{pergunta.texto}</dt>
                <dd className="flex min-w-0 items-baseline gap-[0.5em]">
                  {resposta ? (
                    <>
                      <strong className="truncate font-display text-[1.25em] font-bold tracking-tight">{resposta.destaque}</strong>
                      <span className="shrink-0 text-[0.9em] text-muted-foreground tabular-nums">{resposta.detalhe}</span>
                    </>
                  ) : <span className="text-[0.95em] text-muted-foreground">{pergunta.semResposta}</span>}
                </dd>
              </div>
            </div>
          );
        })}
      </dl>
    </section>
  );
}

/** As medalhas têm tamanho fixo em px no app; no telão acompanham o tamanho do texto. */
const medalhaProporcional = "[&>span[aria-hidden]]:size-[1.15em] [&_svg]:size-[0.7em]";

/** Quantas linhas cabem abaixo do pódio, recalculado quando a tela muda de tamanho. */
function useLinhasQueCabem() {
  const lista = useRef<HTMLDivElement>(null);
  const podio = useRef<HTMLLIElement>(null);
  const [linhas, setLinhas] = useState(7);
  useEffect(() => {
    const no = lista.current;
    if (!no || !("ResizeObserver" in window)) return;
    const medir = () => {
      const em = parseFloat(getComputedStyle(no).fontSize) || 16;
      const livre = no.clientHeight - (podio.current?.offsetHeight ?? 0) - 1.6 * em;
      setLinhas(Math.max(1, Math.min(MAXIMO_LISTA, Math.floor(livre / (ALTURA_LINHA_EM * em)))));
    };
    const observador = new ResizeObserver(medir);
    observador.observe(no);
    return () => observador.disconnect();
  }, []);
  return { lista, podio, linhas };
}

const CORES_PODIO = [
  { base: "from-[#ffd56e] to-[#e8a10f]", anel: "ring-[#f2a516]", texto: "text-tinta" },
  { base: "from-[#eef1f5] to-[#b9c2cd]", anel: "ring-[#b9c2cd]", texto: "text-tinta" },
  { base: "from-[#f0c29a] to-[#c27a43]", anel: "ring-[#d08a4e]", texto: "text-tinta" },
];
/** Ordem visual do pódio: 2º, 1º, 3º. */
const ORDEM_PODIO = [1, 0, 2];
const ALTURA_DEGRAU = ["h-[3.4em]", "h-[2.4em]", "h-[1.7em]"];

function Ranking({ dados, medalhas, aoVivo }: { dados: Dashboard["ranking"]; medalhas?: Record<string, MedalhaId[]>; aoVivo: ItemAoVivo[] }) {
  const pessoas = dados.filter((p) => p.bebidas > 0);
  const podio = pessoas.slice(0, 3);
  const { lista: refLista, podio: refPodio, linhas } = useLinhasQueCabem();
  const lista = pessoas.slice(3, 3 + linhas);
  const registrar = useReordenacao(lista.map((p) => p.id).join("|"));
  const montado = useMontado();
  const restantes = pessoas.length - podio.length - lista.length;
  // Sobrando pelo menos duas linhas abaixo do ranking, o espaço vira o "Ao vivo na festa".
  const mostrarAoVivo = aoVivo.length > 0 && linhas - lista.length >= 2;
  return (
    <section role="region" aria-labelledby="ranking-individual" style={atraso(8)} className={cn(cartao, "telao-entra flex min-h-0 flex-col p-[0.9em]")}>
      <div className="flex items-baseline justify-between gap-[0.6em]">
        <h2 id="ranking-individual" className={tituloCartao}>Ranking individual</h2>
        <p className="text-[0.95em] text-muted-foreground tabular-nums">{num(pessoas.length)} {pessoas.length === 1 ? "pessoa" : "pessoas"} no placar</p>
      </div>
      <div ref={refLista} className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {pessoas.length ? (
        <ol className="flex shrink-0 flex-col">
          <li ref={refPodio} className="grid shrink-0 grid-cols-3 items-end gap-[0.6em] pt-[1.5em]">
            <span className="sr-only">Pódio</span>
            {ORDEM_PODIO.map((indice) => {
              const pessoa = podio[indice];
              if (!pessoa) return <div key={indice} />;
              const cor = CORES_PODIO[indice];
              return (
                <div key={pessoa.id} className="flex min-w-0 flex-col items-center text-center">
                  <div className="relative">
                    {indice === 0 && <Crown aria-hidden="true" className="telao-pulso absolute -top-[1.3em] left-1/2 size-[1.8em] -translate-x-1/2 fill-cerveja text-primary" />}
                    <AvatarPessoa foto={pessoa.foto} nome={pessoa.nome}
                      className={cn("ring-[0.22em] ring-offset-[0.12em] ring-offset-card", cor.anel, indice === 0 ? "size-[5.2em]" : "size-[4em]", montado && "telao-vira")}
                      classNameIniciais="bg-secondary text-[1.3em] font-bold text-foreground" />
                  </div>
                  <p className="mt-[0.4em] line-clamp-1 w-full text-[1.05em] font-bold">{pessoa.nome}</p>
                  <p className="line-clamp-1 w-full text-[0.85em] text-muted-foreground">{pessoa.area}</p>
                  <MedalhasCompactas medalhas={medalhas?.[pessoa.id]} className={cn("mt-[0.15em] justify-center", medalhaProporcional)} />
                  <div className={cn("mt-[0.3em] flex w-full items-start justify-center rounded-t-[0.6em] bg-gradient-to-b pt-[0.2em] font-display font-bold", cor.base, cor.texto, ALTURA_DEGRAU[indice])}>
                    <span className="text-[1.5em] leading-none tabular-nums">{num(pessoa.bebidas)}</span>
                    <span className="ml-[0.25em] pt-[0.35em] text-[0.8em] font-semibold">{pessoa.bebidas === 1 ? "bebida" : "bebidas"}</span>
                  </div>
                </div>
              );
            })}
          </li>
          {lista.map((pessoa, i) => (
            <li key={pessoa.id} ref={registrar(pessoa.id)}
              className="relative grid h-[3.1em] shrink-0 grid-cols-[1.8em_auto_minmax(0,1fr)_auto] items-center gap-[0.6em] border-b border-border/70 px-[0.3em] last:border-b-0">
              {montado && <span key={`${pessoa.id}-${pessoa.bebidas}`} aria-hidden="true" className="telao-brilho absolute inset-0 rounded-[0.5em]" />}
              <span className="relative text-center font-display text-[1.2em] font-bold text-muted-foreground tabular-nums">{i + 4}</span>
              <AvatarPessoa foto={pessoa.foto} nome={pessoa.nome} className="relative size-[2.4em]" classNameIniciais="bg-secondary text-[0.85em] font-semibold text-foreground" />
              <div className="relative min-w-0">
                <p className="flex min-w-0 items-center gap-[0.4em] text-[1.05em] font-semibold">
                  <span className="truncate">{pessoa.nome}</span>
                  <MedalhasCompactas medalhas={medalhas?.[pessoa.id]} className={medalhaProporcional} />
                </p>
                <p className="truncate text-[0.85em] text-muted-foreground">{pessoa.area}</p>
              </div>
              <p className="relative flex flex-col items-end leading-none tabular-nums">
                <strong className="font-display text-[1.3em]">{num(pessoa.bebidas)}</strong>
                <span className="mt-[0.2em] text-[0.8em] text-muted-foreground">{pessoa.bebidas === 1 ? "bebida" : "bebidas"}</span>
              </p>
            </li>
          ))}
          {restantes > 0 && (
            <li className="shrink-0 pt-[0.4em] text-center text-[0.9em] text-muted-foreground">e mais {num(restantes)} no placar</li>
          )}
        </ol>
      ) : <p className="grid shrink-0 place-items-center py-[2em] text-[1.2em] text-muted-foreground">O placar começa no primeiro brinde.</p>}
      {(mostrarAoVivo || !pessoas.length) && aoVivo.length > 0 && <AoVivo itens={aoVivo} />}
      </div>
    </section>
  );
}

function AoVivo({ itens }: { itens: ItemAoVivo[] }) {
  return (
    <section aria-labelledby="ao-vivo-telao" className="mt-[0.8em] flex min-h-0 flex-1 flex-col border-t border-border pt-[0.7em]">
      <h3 id="ao-vivo-telao" className="flex items-center gap-[0.5em] font-display text-[1.15em] font-bold">
        <span aria-hidden="true" className="relative flex size-[0.6em]">
          <span className="absolute inset-0 animate-ping rounded-full bg-error/60 motion-reduce:animate-none" />
          <span className="relative size-full rounded-full bg-error" />
        </span>
        Ao vivo na festa
      </h3>
      {/* o mais recente em cima; o que não cabe some em degradê no rodapé */}
      <ol className="mt-[0.5em] flex min-h-0 flex-1 flex-col gap-[0.45em] overflow-hidden [mask-image:linear-gradient(to_bottom,#000_80%,transparent)]">
        {itens.map((item) => (
          <li key={item.id}
            className={cn("telao-entra flex shrink-0 items-center gap-[0.6em] rounded-[0.7em] px-[0.6em] py-[0.45em]", item.destaque ? "bg-cerveja/20" : "bg-secondary/60")}>
            {item.nome ? (
              <span className="relative shrink-0">
                <AvatarPessoa foto={item.foto ?? null} nome={item.nome} className="size-[2.2em]" classNameIniciais="bg-secondary text-[0.8em] font-semibold text-foreground" />
                <span aria-hidden="true" className="absolute -right-[0.3em] -bottom-[0.2em] text-[0.85em]">{item.icone}</span>
              </span>
            ) : (
              <span aria-hidden="true" className="grid size-[2.2em] shrink-0 place-items-center rounded-full bg-cerveja/30 text-[1.1em]">{item.icone}</span>
            )}
            <p className={cn("min-w-0 flex-1 text-[1em] leading-snug line-clamp-2", item.destaque && "font-semibold")}>{item.texto}</p>
            <time dateTime={item.criadoEm} className="shrink-0 text-[0.85em] text-muted-foreground tabular-nums">{hora(item.criadoEm)}</time>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Faixa no rodapé, como letreiro de jornal: sempre visível, com qualquer número de pessoas no ranking. */
function Letreiro({ itens }: { itens: ItemAoVivo[] }) {
  const textos = itens.length ? itens : null;
  const conteudo = (copia: boolean) => (
    <ul aria-hidden={copia || undefined} className="flex shrink-0 items-center">
      {textos ? textos.map((item) => (
        <li key={item.id} className="flex shrink-0 items-center gap-[0.5em] pr-[2.2em] whitespace-nowrap">
          <span aria-hidden="true">{item.icone}</span>
          <span className={cn(item.destaque && "font-bold text-cerveja")}>{item.texto}</span>
          <time dateTime={item.criadoEm} className="text-[0.85em] text-white/60 tabular-nums">{hora(item.criadoEm)}</time>
        </li>
      )) : (
        <li className="pr-[4em] whitespace-nowrap">Registre seu copo e poste fotos no feed: tudo aparece aqui na TV! {TEMA.emoji.brinde}</li>
      )}
    </ul>
  );
  return (
    <section aria-label="Ao vivo na festa (letreiro)" className="flex h-[2.6em] min-w-0 items-center overflow-hidden rounded-full bg-tinta text-[1.15em] text-white">
      <p className="z-10 flex h-full shrink-0 items-center gap-[0.45em] rounded-full bg-error px-[1em] font-display font-bold tracking-wide">
        <span aria-hidden="true" className="size-[0.5em] rounded-full bg-white motion-safe:animate-pulse" />
        AO VIVO
      </p>
      <div className="min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(to_right,transparent,#000_3%,#000_97%,transparent)]">
        {/* duas cópias lado a lado: o deslocamento de -50% emenda sem salto */}
        <div className="telao-letreiro flex w-max pl-[1.5em]" style={{ "--duracao": `${Math.max(40, (textos?.length ?? 2) * 7)}s` } as React.CSSProperties}>
          {conteudo(false)}
          {conteudo(true)}
        </div>
      </div>
    </section>
  );
}
