"use client";

import { TEMA } from "@/lib/tema";
import { Camera, CircleAlert, Maximize2 } from "lucide-react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { BarraInferior } from "@/components/BarraInferior";
import { AcessoNoCelular } from "@/components/AcessoNoCelular";
import { AvisoRetrospectiva } from "@/components/AvisoRetrospectiva";
import { AvatarPessoa } from "@/components/AvatarPessoa";
import { LinkBotaoChopp } from "@/components/BotaoChopp";
import {
  BarrisEstoque,
  IconeCopos,
  IconeEstoque,
  IconeLitros,
  IconeMedia,
  IconeParticipantes,
  IconeRitmo,
  IconeUltimaRodada,
  LogoChoppBi,
} from "@/components/IconesChopp";
import { LinkPerfil } from "@/components/LinkPerfil";
import { MedalhasCompactas } from "@/components/Medalhas";
import type { MedalhaId } from "@/lib/medalhas";
import { NavegacaoEvento } from "@/components/NavegacaoEvento";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { lerResposta, num, useToken } from "@/lib/cliente";
import { RESERVA_LITROS } from "@/lib/config";
import { ROTULO_GENERO, type Genero } from "@/lib/genero";
import { calcularPrevisaoEstoque } from "@/lib/previsao";
import type { Dashboard } from "@/lib/stats";
import { ApresentacaoTelao } from "./ApresentacaoTelao";
import { PerguntasTematicas } from "./PerguntasTematicas";
import { ordenarTimes, ROTULOS_CONSUMO_TIMES, type MetricaTimes } from "./consumo-times";
import { cn } from "@/lib/utils";

const GraficoConsumo = dynamic(() => import("./GraficoConsumo"), { ssr: false, loading: EspacoGrafico });

function EspacoGrafico() {
  return <Skeleton aria-hidden="true" className="h-(--altura-grafico) w-full motion-reduce:animate-none" />;
}

const ATUALIZAR_MS = 5000;
const LIMITE_RANKING_MOBILE = 5;
const LIMITE_RANKING_DESKTOP = 7;

function observarAlturaTela(aoRedimensionar: () => void) {
  window.addEventListener("resize", aoRedimensionar);
  return () => window.removeEventListener("resize", aoRedimensionar);
}

function limiteRankingTelao() {
  if (window.innerHeight >= 1360) return 12;
  if (window.innerHeight >= 1050) return 10;
  return LIMITE_RANKING_DESKTOP;
}

const limiteRankingInicial = () => LIMITE_RANKING_DESKTOP;
export default function Painel() {
  const [dados, setDados] = useState<Dashboard | null>(null);
  const [perfil, setPerfil] = useState<{ token: string; id: string } | null>(null);
  const [offline, setOffline] = useState(false);
  const [semConvite, setSemConvite] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [modoTelao, setModoTelao] = useState(false);
  const [metricaTimes, setMetricaTimes] = useState<MetricaTimes>("bebidas");
  const fullscreenAtivo = useRef(false);
  const token = useToken();
  const meuId = perfil?.token === token ? perfil?.id : undefined;
  const limiteTelao = useSyncExternalStore(observarAlturaTela, limiteRankingTelao, limiteRankingInicial);

  useEffect(() => {
    if (token === undefined) return;
    const controle = new AbortController();
    let intervalo: ReturnType<typeof setTimeout>;
    let buscando = false;
    let bloqueado = false;
    let perfilSolicitado = false;

    async function buscarPerfil() {
      if (!token || perfilSolicitado) return;
      perfilSolicitado = true;
      try {
        const resposta = await fetch("/api/eu?somenteId=1", {
          headers: { "x-token": token },
          cache: "no-store",
          signal: controle.signal,
        });
        if (resposta.status === 404 || resposta.status === 403) {
          if (!controle.signal.aborted) setPerfil(null);
          return;
        }
        const { id } = await lerResposta<{ id: string }>(resposta);
        if (!controle.signal.aborted) setPerfil({ token, id });
      } catch {
        perfilSolicitado = false;
      }
    }

    async function buscar() {
      if (document.hidden || buscando || bloqueado || controle.signal.aborted) return;
      buscando = true;
      void buscarPerfil();
      try {
        const resposta = await fetch("/api/dashboard", { cache: "no-store", signal: controle.signal });
        if (resposta.status === 403) {
          bloqueado = true;
          setSemConvite(true);
          setDados(null);
          setOffline(false);
          return;
        }
        const painel = await lerResposta<Dashboard>(resposta);
        if (!controle.signal.aborted) {
          setDados((anterior) => {
            const serie = anterior?.serie;
            const semMudanca = serie?.length === painel.serie.length && serie.every((ponto, indice) => {
              const novo = painel.serie[indice];
              return ponto.t === novo.t && ponto.acumulado === novo.acumulado && ponto.litros === novo.litros && ponto.copos === novo.copos;
            });
            return { ...painel, serie: semMudanca && serie ? serie : painel.serie };
          });
          setOffline(false);
          setSemConvite(false);
        }
      } catch {
        if (!controle.signal.aborted) setOffline(true);
      } finally {
        buscando = false;
        if (!controle.signal.aborted && !document.hidden && !bloqueado) intervalo = setTimeout(buscar, ATUALIZAR_MS);
      }
    }
    function aoMudarVisibilidade() {
      clearTimeout(intervalo);
      void buscar();
    }
    document.addEventListener("visibilitychange", aoMudarVisibilidade);
    void buscar();
    return () => {
      controle.abort();
      clearTimeout(intervalo);
      document.removeEventListener("visibilitychange", aoMudarVisibilidade);
    };
  }, [tentativa, token]);

  // /tv (ou /dashboard?telao=1) abre direto no modo telão, para a TV do local.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("telao") !== "1") return;
    const quadro = setTimeout(() => setModoTelao(true), 0);
    return () => clearTimeout(quadro);
  }, []);

  const telaCheia = useCallback(() => {
    const req = document.documentElement.requestFullscreen?.();
    if (req && typeof req.then === "function") {
      req.then(() => {
        fullscreenAtivo.current = true;
      }).catch(() => {
        fullscreenAtivo.current = false;
      });
    }
  }, []);

  const sairTelao = useCallback(() => {
    fullscreenAtivo.current = false;
    setModoTelao(false);
    if (new URLSearchParams(window.location.search).has("telao")) window.history.replaceState(null, "", "/dashboard");
    if (typeof document !== "undefined" && document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
  }, []);

  const alternarTelao = useCallback(() => {
    if (modoTelao) {
      sairTelao();
    } else {
      setModoTelao(true);
      telaCheia();
    }
  }, [modoTelao, sairTelao, telaCheia]);

  useEffect(() => {
    if (!modoTelao) return;
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === "Escape") sairTelao();
    }
    function aoMudarFullscreen() {
      if (fullscreenAtivo.current && !document.fullscreenElement) {
        fullscreenAtivo.current = false;
        setModoTelao(false);
      }
    }
    window.addEventListener("keydown", aoTeclar);
    document.addEventListener("fullscreenchange", aoMudarFullscreen);
    document.addEventListener("webkitfullscreenchange", aoMudarFullscreen);
    return () => {
      window.removeEventListener("keydown", aoTeclar);
      document.removeEventListener("fullscreenchange", aoMudarFullscreen);
      document.removeEventListener("webkitfullscreenchange", aoMudarFullscreen);
    };
  }, [modoTelao, sairTelao]);

  const percentualEstoque = dados?.kpis.estoqueLitros
    ? Math.min(100, Math.max(0, (dados.kpis.estoqueRestanteL / dados.kpis.estoqueLitros) * 100))
    : 0;
  const estoqueCritico = Boolean(dados && (dados.kpis.estoqueRestanteL <= 0 || percentualEstoque <= 15));

  const painel = (
      semConvite ? (
        <Alert>
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Acesse pelo convite</AlertTitle>
          <AlertDescription>Abra o link enviado pela organização para ver o painel.</AlertDescription>
        </Alert>
      ) : dados ? (
        <div className="grid min-w-0 gap-3 lg:grid-cols-7">
          {/* KPIs principais: no topo em todas as larguras */}
          <section
            aria-label="Resumo de consumo"
            className="order-1 grid min-w-0 grid-cols-2 gap-3 lg:col-span-2"
          >
            <Metrica titulo="Copos registrados" valor={num(dados.kpis.copos)} icone={<IconeCopos />} destaque />
            <Metrica titulo="Litros consumidos" valor={num(dados.kpis.litros, 1)} unidade="L" icone={<IconeLitros />} destaque />
          </section>

          <BarrilMobile dados={dados} critico={estoqueCritico} />
          <PodioMobile dados={dados.ranking} meuId={meuId} medalhas={dados.social?.medalhas} />

          {/* No desktop, a previsão ocupa duas colunas na faixa de indicadores. */}
          <section
            aria-label="Ritmo, participantes e estoque"
            className="order-2 hidden min-w-0 grid-cols-5 gap-3 lg:col-span-5 lg:grid"
          >
            <Metrica
              titulo="Ritmo atual"
              valor={num(dados.kpis.ritmoHora)}
              unidade={dados.kpis.ritmoHora === 1 ? "copo/h" : "copos/h"}
              detalhe="última hora"
              icone={<IconeRitmo />}
            />
            <Metrica
              titulo="Média por bebedor"
              valor={num(dados.kpis.mediaPorPessoa, 1)}
              unidade="copos"
              detalhe={`${num(dados.kpis.bebedores)} com registro`}
              icone={<IconeMedia />}
            />
            <Metrica
              titulo="Participantes"
              valor={num(dados.kpis.participantes)}
              unidade="pessoas"
              icone={<IconeParticipantes />}
            />
            <CardEstoque
              kpis={dados.kpis}
              agora={dados.agora}
              critico={estoqueCritico}
              reserva={dados.ajustes.reservaLiberada}
            />
          </section>

          <div className="order-4 grid min-w-0 items-start gap-3 lg:order-3 lg:col-span-7 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
            <div className="grid min-w-0 content-start gap-3">
              <Grafico dados={dados} prioritario={modoTelao} />

              <div className="hidden items-start gap-3 lg:grid lg:grid-cols-2">
                <Card
                  role="region"
                  aria-labelledby="consumo-por-time"
                  className={cn("min-w-0 gap-2 border border-border ring-0", modoTelao && "[--card-spacing:--spacing(3)]")}
                >
                  <CardHeader>
                    <h2 id="consumo-por-time" className="text-base font-semibold tracking-tight">
                      Consumo por time
                    </h2>
                  </CardHeader>
                  <CardContent>
                    <RankingAreas dados={dados.areas} metrica={metricaTimes} selecionar={setMetricaTimes} compacto={modoTelao} />
                  </CardContent>
                </Card>

                <PerguntasTematicas dados={dados} headingId="perguntas-desktop" compacto={modoTelao} />
              </div>
            </div>

            <Card
              role="region"
              aria-labelledby="ranking-individual"
              className={cn("hidden min-w-0 flex-col gap-2 border border-border ring-0 lg:flex", modoTelao && "[--card-spacing:--spacing(3)]")}
            >
              <CardHeader>
                <h2 id="ranking-individual" className="text-base font-semibold tracking-tight">
                  Ranking individual
                </h2>
              </CardHeader>
              <CardContent className="min-w-0 flex-1">
                <RankingPessoas
                  dados={dados.ranking}
                  medalhas={dados.social?.medalhas}
                  limite={modoTelao ? limiteTelao : LIMITE_RANKING_DESKTOP}
                  /* No telão a TV pode estar logada em alguém: sem destaque de "você" para todo mundo ver. */
                  meuId={modoTelao ? undefined : meuId}
                  compacto={modoTelao}
                />
              </CardContent>
            </Card>
          </div>

          <div className="order-5 min-w-0 space-y-3 lg:hidden">
            <Card role="region" aria-labelledby="areas-mobile" className="min-w-0 border border-border ring-0">
              <CardHeader>
                <h2 id="areas-mobile" className="text-lg leading-6 font-semibold tracking-tight">Consumo por time</h2>
              </CardHeader>
              <CardContent>
                <RankingAreas dados={dados.areas} metrica={metricaTimes} selecionar={setMetricaTimes} />
              </CardContent>
            </Card>
            <GenerosMobile dados={dados.generos} />
            <IndicadoresMobile kpis={dados.kpis} />
            <PerguntasTematicas dados={dados} headingId="perguntas-mobile" />
          </div>
        </div>
      ) : offline ? (
        <Alert variant="destructive" className="p-4">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Não foi possível carregar o painel</AlertTitle>
          <AlertDescription>Confira sua conexão e tente novamente.</AlertDescription>
          <Button
            type="button"
            size="touch"
            variant="secondary"
            className="col-start-2 mt-2 justify-self-start"
            onClick={() => setTentativa((n) => n + 1)}
          >
            Tentar novamente
          </Button>
        </Alert>
      ) : (
        <div role="status" aria-label="Carregando painel" className="space-y-3">
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-7">
            <Skeleton className="h-24 motion-reduce:animate-none" />
            <Skeleton className="h-24 motion-reduce:animate-none" />
            <Skeleton className="hidden h-24 motion-reduce:animate-none xl:block" />
            <Skeleton className="hidden h-24 motion-reduce:animate-none xl:block" />
            <Skeleton className="hidden h-24 motion-reduce:animate-none xl:block" />
            <Skeleton className="hidden h-24 motion-reduce:animate-none xl:col-span-2 xl:block" />
          </div>
          <Skeleton className="h-72 motion-reduce:animate-none" />
        </div>
      )
  );

  if (modoTelao) {
    const festaRolando = dados && !dados.ajustes.encerradaEm ? dados : null;
    return (
      <main className={cn("telao flex w-full flex-col gap-[0.8em] px-[1.2em] py-[0.9em]", festaRolando ? "h-dvh overflow-hidden" : "min-h-dvh")}>
        <ApresentacaoTelao dados={festaRolando} offline={offline} sair={sairTelao} telaCheia={telaCheia}>
          {dados?.ajustes.encerradaEm && <AvisoRetrospectiva />}
          {painel}
        </ApresentacaoTelao>
      </main>
    );
  }

  return (
    <main
      className="mx-auto w-full max-w-[1680px] space-y-3.5 px-4 pt-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:px-6 lg:space-y-4 lg:pt-5 lg:pb-6 xl:px-7"
    >
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border pb-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <LogoChoppBi className="size-8 shrink-0 sm:size-10" />
          <h1 className="text-lg/6 font-bold tracking-tight text-foreground sm:text-2xl/7">{TEMA.nomeApp}</h1>
          {offline && <span role="status" className="text-xs font-medium text-error sm:text-sm">Sem conexão</span>}
        </div>

        <div className="hidden flex-wrap items-center justify-end gap-3 lg:flex">
          <NavegacaoEvento atual="painel" />
          {token && !dados?.ajustes.encerradaEm && (
            <div className="hidden lg:block">
              <LinkBotaoChopp
                href="/copo"
                rotulo="Registrar copo"
                compacto
                icone={<Camera className="size-4" />}
                className="w-auto"
              />
            </div>
          )}
          <Button
            type="button"
            variant="outline"
            size="touch"
            onClick={alternarTelao}
            className="hidden rounded-full lg:inline-flex"
          >
            <Maximize2 className="size-4" aria-hidden="true" /> Modo telão
          </Button>
        </div>
        <LinkPerfil />
      </header>

      {dados?.ajustes.encerradaEm && <AvisoRetrospectiva />}
      {token && dados && !dados.ajustes.encerradaEm && <AcessoNoCelular token={token} />}

      {painel}

      <BarraInferior atual="painel" />
    </main>
  );
}

const classeCardMetrica = "min-w-0 gap-1.5 border border-border bg-card ring-0 [--card-spacing:--spacing(3.5)] lg:min-h-28 lg:[--card-spacing:--spacing(3)]";
const classeTituloMetrica = "text-[0.8125rem] leading-4 text-muted-foreground sm:text-sm lg:min-h-8";

function BarrilMobile({ dados, critico }: { dados: Dashboard; critico: boolean }) {
  const { kpis } = dados;
  return (
    <Card role="region" aria-labelledby="estoque-mobile" className="order-2 min-w-0 gap-0 border border-border bg-card ring-0 [--card-spacing:--spacing(3.5)] lg:hidden">
      <CardContent>
        <ConteudoEstoque id="estoque-mobile" kpis={kpis} agora={dados.agora} critico={critico} reserva={dados.ajustes.reservaLiberada}
          lateral={<BarrisEstoque restante={kpis.estoqueRestanteL} total={kpis.estoqueLitros} className="max-w-56 flex-1 gap-[clamp(0.25rem,1.5vw,0.5rem)]" />}
        />
      </CardContent>
    </Card>
  );
}

/** Título, litros restantes e barra do estoque; o fim previsto só aparece quando há um horário calculado. */
function ConteudoEstoque({
  id,
  kpis,
  agora,
  critico,
  reserva,
  lateral,
}: {
  id: string;
  kpis: Dashboard["kpis"];
  agora: string;
  critico: boolean;
  reserva?: boolean;
  /** Elemento mostrado à direita do número (a fileira de barris no mobile). */
  lateral?: ReactNode;
}) {
  const esgotado = kpis.estoqueRestanteL <= 0;
  const previsao = calcularPrevisaoEstoque(kpis, agora);
  return (
    <div className="min-w-0 flex-1 space-y-1.5">
      <h2 id={id} className={cn(classeTituloMetrica, critico && "font-semibold text-error")}>
        {esgotado ? "Estoque esgotado" : critico ? "Estoque baixo" : TEMA.estoque}
      </h2>
      <div className="flex items-center justify-between gap-3 lg:items-start">
        <p className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 tabular-nums">
          <strong className={cn("font-display text-[clamp(1.6rem,8.5vw,2.75rem)] leading-none font-bold tracking-tight lg:text-[clamp(1.75rem,2.5vw,2.5rem)]", esgotado && "text-error")}>
            {num(kpis.estoqueRestanteL, 1)}
          </strong>
          <span className="text-xs font-semibold whitespace-nowrap text-muted-foreground sm:text-base">de {num(kpis.estoqueLitros)} L</span>
        </p>
        {lateral}
      </div>
      {(previsao.horario || previsao.duraAteOFim || reserva) && (
        <p className="text-xs text-muted-foreground tabular-nums">
          {previsao.horario && (
            <>{TEMA.acabaAs} <time dateTime={previsao.horario} className="font-medium text-foreground">{previsao.data && `${previsao.data}, `}{previsao.texto}</time></>
          )}
          {previsao.duraAteOFim && previsao.texto}
          {(previsao.horario || previsao.duraAteOFim) && reserva && " · "}
          {reserva && `Reserva de ${RESERVA_LITROS} L liberada`}
        </p>
      )}
    </div>
  );
}

/** Ordem visual do pódio (2º, 1º, 3º) e altura de cada degrau. */
const degrausPodio = [
  { coluna: "col-start-2", altura: "h-20" },
  { coluna: "col-start-1", altura: "h-14" },
  { coluna: "col-start-3", altura: "h-10" },
];

type FiltroGenero = "todos" | Genero;

const FILTROS_GENERO: { valor: FiltroGenero; rotulo: string }[] = [
  { valor: "todos", rotulo: "Todos" },
  { valor: "F", rotulo: ROTULO_GENERO.F },
  { valor: "M", rotulo: ROTULO_GENERO.M },
];

function PodioMobile({ dados, meuId, medalhas }: { dados: Dashboard["ranking"]; meuId?: string; medalhas?: Record<string, MedalhaId[]> }) {
  const [expandido, setExpandido] = useState(false);
  const [filtro, setFiltro] = useState<FiltroGenero>("todos");
  const pessoas = dados.filter((p) => p.bebidas > 0 && (filtro === "todos" || p.genero === filtro));
  const minhaPosicao = pessoas.findIndex((p) => p.id === meuId) + 1;
  const titulo = filtro === "todos" ? "Pódio da festa" : `Pódio ${ROTULO_GENERO[filtro].toLowerCase()}`;

  return (
    <Card role="region" aria-labelledby="podio-mobile" className="order-3 min-w-0 gap-2 border border-border ring-0 [--card-spacing:--spacing(3)] lg:hidden">
      <CardHeader className="gap-2">
        <h2 id="podio-mobile" className="text-base font-semibold tracking-tight">{titulo}</h2>
        <div role="group" aria-label="Filtrar pódio por gênero" className="grid grid-cols-3 rounded-lg bg-secondary p-0.5">
          {FILTROS_GENERO.map(({ valor, rotulo }) => (
            <button key={valor} type="button" aria-pressed={filtro === valor} onClick={() => setFiltro(valor)}
              className="min-h-9 rounded-md px-1 text-xs font-semibold text-muted-foreground transition-colors aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm focus-visible:outline-2 focus-visible:outline-ring">
              {rotulo}
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent className="space-y-2.5">
        {pessoas.length ? (
          <>
            <ol className="grid grid-cols-3 items-end gap-1.5">
              {pessoas.slice(0, 3).map((pessoa, indice) => {
                const souEu = pessoa.id === meuId;
                const { coluna, altura } = degrausPodio[indice];
                const identidade = (
                  <div className="px-1 pb-2 text-center">
                    <Retrato src={pessoa.foto} nome={pessoa.nome}
                      className={cn("mx-auto size-12 sm:size-14", indice === 0 && "size-16 sm:size-18")}
                    />
                    <p className="mt-1.5 line-clamp-2 wrap-anywhere text-xs/4 font-semibold sm:text-sm/4">{pessoa.nome}</p>
                    <p className="text-[11px] whitespace-nowrap text-muted-foreground tabular-nums sm:text-xs">
                      <strong className="font-semibold text-foreground">{num(pessoa.bebidas)}</strong>{" "}
                      {pessoa.bebidas === 1 ? "bebida" : "bebidas"}
                    </p>
                    <MedalhasCompactas medalhas={medalhas?.[pessoa.id]} className="mt-0.5 justify-center" />
                    {souEu && <p className="text-[11px] font-medium text-primary">Você</p>}
                  </div>
                );
                return (
                  <li key={pessoa.id} className={cn("row-start-1 flex min-w-0 flex-col justify-end", coluna)}>
                    <span className="sr-only">{indice + 1}º lugar. </span>
                    {pessoa.selfie ? (
                      <Link href={`/linha-do-tempo#participante-${pessoa.id}`}
                        className="block rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                        {identidade}
                      </Link>
                    ) : identidade}
                    <div aria-hidden="true" className={cn(
                      "flex items-start justify-center rounded-t-lg border border-b-0 border-border bg-secondary pt-1.5 font-display text-2xl leading-none font-bold text-foreground",
                      altura,
                    )}>
                      {indice + 1}
                    </div>
                  </li>
                );
              })}
            </ol>
            {minhaPosicao > 3 && (
              <p className="rounded-lg border border-cerveja/45 bg-cerveja/[0.112] px-2.5 py-1.5 text-xs tabular-nums">
                Você está em <strong className="text-primary">{num(minhaPosicao)}º lugar</strong>
              </p>
            )}
            {pessoas.length > 3 && (
              <>
                <Button type="button" size="touch" variant="ghost" className="w-full"
                  aria-expanded={expandido} aria-controls="ranking-mobile-restante" onClick={() => setExpandido(!expandido)}>
                  {expandido ? "Recolher ranking" : "Ver ranking completo"}
                </Button>
                <div id="ranking-mobile-restante" hidden={!expandido}>
                  {expandido && <RankingPessoas dados={pessoas} inicio={3} limite={pessoas.length} meuId={meuId} medalhas={medalhas} />}
                </div>
              </>
            )}
          </>
        ) : <p className="text-sm text-muted-foreground">
          {filtro === "todos" ? "O pódio aparece após o primeiro registro." : `Ninguém do ${ROTULO_GENERO[filtro].toLowerCase()} registrou copo ainda.`}
        </p>}
      </CardContent>
    </Card>
  );
}

function GenerosMobile({ dados }: { dados: Dashboard["generos"] }) {
  const maior = Math.max(...dados.map((g) => g.mediaPorPessoa));
  const lider = dados.every((g) => g.mediaPorPessoa === maior) ? null : dados.find((g) => g.mediaPorPessoa === maior);
  return (
    <Card role="region" aria-labelledby="generos-mobile" className="min-w-0 border border-border ring-0">
      <CardHeader>
        <h2 id="generos-mobile" className="text-lg leading-6 font-semibold tracking-tight">Feminino × Masculino</h2>
        <p className="text-sm text-muted-foreground">
          {lider ? <>O <strong className="font-semibold text-foreground">{ROTULO_GENERO[lider.genero].toLowerCase()}</strong> lidera na média por pessoa.</> : "Empate na média por pessoa."}
        </p>
      </CardHeader>
      <CardContent>
        <ul className="grid grid-cols-2 gap-3">
          {dados.map((g) => (
            <li key={g.genero} className={cn("min-w-0 rounded-lg border border-border p-3", lider?.genero === g.genero && "border-cerveja bg-cerveja/[0.112]")}>
              <p className="text-sm font-medium">{ROTULO_GENERO[g.genero]}</p>
              <p className="mt-1 font-display text-3xl leading-none font-bold tabular-nums">{num(g.mediaPorPessoa, 1)}</p>
              <p className="text-xs text-muted-foreground">copos por pessoa</p>
              <div aria-hidden="true" className="mt-2 h-2.5 overflow-hidden rounded-full bg-secondary ring-1 ring-inset ring-foreground/[0.06]">
                <div className="h-full rounded-full bg-cerveja" style={{ width: `${maior ? (g.mediaPorPessoa / maior) * 100 : 0}%` }} />
              </div>
              <dl className="mt-2 space-y-0.5 text-xs tabular-nums">
                <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Copos</dt><dd className="font-semibold">{num(g.copos)}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Litros</dt><dd className="font-semibold">{num(g.litros, 1)} L</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Pessoas</dt><dd className="font-semibold">{num(g.pessoas)}</dd></div>
              </dl>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function IndicadoresMobile({ kpis }: { kpis: Dashboard["kpis"] }) {
  const indicadores = [
    { titulo: "Ritmo atual", valor: num(kpis.ritmoHora), detalhe: kpis.ritmoHora === 1 ? "copo/h" : "copos/h", icone: <IconeRitmo /> },
    { titulo: "Média por bebedor", valor: num(kpis.mediaPorPessoa, 1), detalhe: "copos", icone: <IconeMedia /> },
    { titulo: "Participantes", valor: num(kpis.participantes), detalhe: "pessoas", icone: <IconeParticipantes /> },
  ];
  return (
    <Card role="region" aria-label="Outros indicadores" className="border border-border ring-0 [--card-spacing:--spacing(3)]">
      <CardContent className="grid grid-cols-3 divide-x divide-border">
        {indicadores.map(({ titulo, valor, detalhe, icone }) => (
          <div key={titulo} className="flex min-w-0 flex-col items-center px-1.5 text-center">
            <span aria-hidden="true" className="mb-1.5 [&_svg]:size-8">{icone}</span>
            <p className="flex min-h-8 items-center text-xs/4 text-muted-foreground">{titulo}</p>
            <p className="mt-1 font-display text-2xl/7 font-bold tabular-nums">{valor}</p>
            <p className="text-[11px] text-muted-foreground">{detalhe}</p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

const classeIconeMetrica = "shrink-0 [&_svg]:size-[clamp(2.25rem,11vw,3rem)] lg:[&_svg]:size-[clamp(1.75rem,2.6vw,3rem)]";

function Metrica({
  titulo,
  valor,
  unidade,
  detalhe,
  icone,
  destaque,
}: {
  titulo: string;
  valor: string;
  unidade?: string;
  detalhe?: string;
  icone: ReactNode;
  destaque?: boolean;
}) {
  return (
    <Card className={classeCardMetrica}>
      <CardHeader>
        <p className={classeTituloMetrica}>{titulo}</p>
      </CardHeader>
      <CardContent className="flex items-center justify-between gap-1.5 lg:items-start">
        <div className="min-w-0">
          <p className={cn(
            "flex flex-wrap items-baseline gap-x-1 font-display font-bold tracking-tight tabular-nums",
            destaque ? "text-[clamp(1.6rem,8.5vw,2.75rem)] leading-none lg:text-[clamp(1.75rem,2.5vw,2.5rem)]" : "text-[clamp(1.5rem,2.15vw,2rem)] leading-none",
          )}>
            <span className="wrap-anywhere">{valor}</span>
            {unidade && <span className="text-xs font-medium whitespace-nowrap text-muted-foreground">{unidade}</span>}
          </p>
          {detalhe && <p className="mt-1 text-xs leading-4 text-muted-foreground tabular-nums">{detalhe}</p>}
        </div>
        <span aria-hidden="true" className={classeIconeMetrica}>{icone}</span>
      </CardContent>
    </Card>
  );
}

function CardEstoque({
  kpis,
  agora,
  critico,
  reserva,
}: {
  kpis: Dashboard["kpis"];
  agora: string;
  critico: boolean;
  reserva?: boolean;
}) {
  return (
    <Card role="region" aria-labelledby="estoque" className={cn(classeCardMetrica, "border-cerveja/55 bg-areia/65 lg:col-span-2")}>
      <CardContent>
        <ConteudoEstoque id="estoque" kpis={kpis} agora={agora} critico={critico} reserva={reserva}
          lateral={<span aria-hidden="true" className={classeIconeMetrica}>{critico ? <IconeUltimaRodada /> : <IconeEstoque />}</span>} />
      </CardContent>
    </Card>
  );
}

function Grafico({ dados, prioritario }: { dados: Dashboard; prioritario: boolean }) {
  const [visivel, setVisivel] = useState(false);
  const regiao = useRef<HTMLDivElement>(null);
  const temPontos = dados.serie.length > 0;

  useEffect(() => {
    if (!temPontos || visivel || !regiao.current) return;
    if (!("IntersectionObserver" in window)) {
      const quadro = requestAnimationFrame(() => setVisivel(true));
      return () => cancelAnimationFrame(quadro);
    }
    const observador = new IntersectionObserver(([entrada]) => {
      if (entrada.isIntersecting) {
        setVisivel(true);
        observador.disconnect();
      }
    }, { rootMargin: "80px 0px" });
    observador.observe(regiao.current);
    return () => observador.disconnect();
  }, [temPontos, visivel]);

  return (
    <Card
      ref={regiao}
      role="region"
      aria-labelledby="consumo"
      className={cn(
        "min-w-0 gap-2 border border-border ring-0",
        prioritario
          ? "[--altura-grafico:clamp(140px,calc(100dvh_-_617px),820px)] [--card-spacing:--spacing(3)]"
          : "[--altura-grafico:220px] [--card-spacing:--spacing(3.5)] sm:[--card-spacing:--spacing(4)] xl:[--altura-grafico:245px] 2xl:[--altura-grafico:280px]",
      )}
    >
      <CardHeader className="flex flex-row flex-wrap items-baseline justify-between gap-2">
        <h2 id="consumo" className="text-base font-semibold tracking-tight sm:text-lg">
          Consumo acumulado
        </h2>
        <p className="text-xs text-muted-foreground tabular-nums sm:text-sm">
          {num(dados.kpis.copos)} {dados.kpis.copos === 1 ? "copo no total" : "copos no total"}
        </p>
      </CardHeader>
      <CardContent className="min-w-0 pl-2 sm:pl-3">
        {temPontos ? (
          (visivel || prioritario) ? <GraficoConsumo serie={dados.serie} /> : <EspacoGrafico />
        ) : (
          <Vazio>O gráfico aparece depois do primeiro registro.</Vazio>
        )}
      </CardContent>
    </Card>
  );
}

function RankingPessoas({
  dados,
  inicio = 0,
  limite = LIMITE_RANKING_MOBILE,
  meuId,
  compacto = false,
  medalhas,
}: {
  dados: Dashboard["ranking"];
  inicio?: number;
  limite?: number;
  meuId?: string | null;
  compacto?: boolean;
  medalhas?: Record<string, MedalhaId[]>;
}) {
  const [expandido, setExpandido] = useState(false);
  const pessoas = dados.filter((pessoa) => pessoa.bebidas > 0).slice(inicio);
  if (!pessoas.length) return <Vazio>Nenhum participante registrou {TEMA.registros} ainda.</Vazio>;

  return (
    <>
      <ol start={inicio + 1} className={compacto ? "space-y-0.5" : "space-y-1.5"}>
        {(expandido ? pessoas : pessoas.slice(0, limite)).map((pessoa, indice) => {
          const posicao = indice + inicio;
          const souEu = Boolean(meuId && meuId === pessoa.id);
          const identidade = (
            <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
              <Retrato src={pessoa.foto} nome={pessoa.nome} className={compacto ? "size-[clamp(2rem,3.6dvh,3rem)]" : undefined} />
              <div className="min-w-0">
                <p className="wrap-anywhere text-sm font-medium leading-tight">
                  {pessoa.nome}
                  {souEu && (
                    <span className="ml-1.5 inline-block rounded bg-cerveja/32 px-1.5 py-0.5 text-[10px] font-semibold text-primary uppercase">
                      você
                    </span>
                  )}
                  <MedalhasCompactas medalhas={medalhas?.[pessoa.id]} className="ml-1.5" />
                </p>
                <p className="wrap-anywhere text-xs text-muted-foreground">{pessoa.area}</p>
              </div>
            </div>
          );

          return (
            <li
              key={pessoa.id}
              className={cn(
                "grid grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-2 rounded-lg px-2 sm:gap-2.5",
                compacto ? "min-h-[clamp(2.5rem,5.6dvh,4.5rem)] py-1" : "min-h-12 py-1.5",
                souEu && "border border-cerveja/63 bg-cerveja/[0.112]",
                !souEu && "border border-transparent border-b-border/60 rounded-none",
              )}
            >
              <span className="text-center font-display text-base font-bold text-muted-foreground tabular-nums">{posicao + 1}</span>
              {pessoa.selfie ? (
                <Link
                  href={`/linha-do-tempo#participante-${pessoa.id}`}
                  className="min-w-0 rounded-md hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {identidade}
                </Link>
              ) : (
                identidade
              )}
              <div className="text-right tabular-nums">
                <p className="text-sm font-semibold leading-tight">
                  {num(pessoa.bebidas)} <span className="text-xs font-normal text-muted-foreground">{pessoa.bebidas === 1 ? "bebida" : "bebidas"}</span>
                </p>
                <p className="text-xs text-muted-foreground">{num(pessoa.litros, 1)} L de chopp</p>
              </div>
            </li>
          );
        })}
      </ol>
      {pessoas.length > limite && (
        <Button
          variant="ghost"
          size="touch"
          aria-expanded={expandido}
          onClick={() => setExpandido(!expandido)}
          className="mt-1 px-2"
        >
          {expandido ? "Ver menos pessoas" : `Ver todas as ${num(pessoas.length)} pessoas`}
        </Button>
      )}
    </>
  );
}

function RankingAreas({ dados, metrica, selecionar, compacto = false }: {
  dados: Dashboard["areas"];
  metrica: MetricaTimes;
  selecionar: (metrica: MetricaTimes) => void;
  compacto?: boolean;
}) {
  const [expandido, setExpandido] = useState(false);
  const areas = ordenarTimes(dados, metrica);
  const limite = compacto ? 4 : LIMITE_RANKING_MOBILE;
  if (!areas.length) return <Vazio>Nenhum time registrou {TEMA.registros} ainda.</Vazio>;
  const media = metrica === "mediaBebidasPorPessoa";

  return (
    <>
      <div role="group" aria-label="Visualização do consumo por time" className="mb-2 flex flex-wrap gap-1">
        {(["bebidas", "mediaBebidasPorPessoa"] as const).map((opcao) => (
          <Button key={opcao} type="button" size="sm" variant={metrica === opcao ? "secondary" : "ghost"}
            aria-pressed={metrica === opcao} onClick={() => selecionar(opcao)} className="min-h-10">
            {ROTULOS_CONSUMO_TIMES[opcao]}
          </Button>
        ))}
      </div>
      <ol className={compacto ? "space-y-1" : "space-y-2.5"}>
        {(expandido ? areas : areas.slice(0, limite)).map((area) => (
          <li key={area.area} className={cn("flex items-center gap-3", compacto ? "min-h-9" : "min-h-10")}>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <p className="wrap-anywhere text-sm font-medium">{area.area}</p>
                <p className="shrink-0 text-sm font-semibold tabular-nums">
                  {num(area[metrica], media ? 1 : 0)}{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    {media ? "por pessoa" : area.bebidas === 1 ? "bebida" : "bebidas"}
                  </span>
                </p>
              </div>
              <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-secondary ring-1 ring-inset ring-foreground/[0.06]">
                <div
                  className="h-full rounded-full bg-cerveja"
                  style={{ width: `${(area[metrica] / areas[0][metrica]) * 100}%` }}
                />
              </div>
            </div>
          </li>
        ))}
      </ol>
      {areas.length > limite && (
        <Button
          variant="ghost"
          size="touch"
          aria-expanded={expandido}
          onClick={() => setExpandido(!expandido)}
          className="mt-1 px-2"
        >
          {expandido ? "Ver menos times" : `Ver todos os ${num(areas.length)} times`}
        </Button>
      )}
    </>
  );
}

function Retrato({ src, nome, className }: { src: string | null; nome: string; className?: string }) {
  return (
    <AvatarPessoa foto={src} nome={nome} className={className} classNameIniciais="bg-secondary text-xs font-medium text-foreground" />
  );
}

function Vazio({ children }: { children: ReactNode }) {
  return (
    <Empty className="min-h-28 border-0 p-4 md:p-4">
      <EmptyHeader>
        <EmptyDescription>{children}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
