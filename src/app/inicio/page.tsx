"use client";

import { TEMA } from "@/lib/tema";
import { ArrowDownUp, ChevronRight, CircleAlert, Clapperboard, TrendingDown } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { BarraInferior } from "@/components/BarraInferior";
import { LinkBotaoChopp } from "@/components/BotaoChopp";
import { CopoGrande } from "@/components/CopoGrande";
import { LogoChoppBi } from "@/components/IconesChopp";
import { LinkPerfil } from "@/components/LinkPerfil";
import { NavegacaoEvento } from "@/components/NavegacaoEvento";
import { RelogioContagem } from "@/components/RelogioContagem";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { lerResposta, num, useToken } from "@/lib/cliente";
import { HORARIO_FESTA, VIDEO_ENCERRAMENTO } from "@/lib/config";
import { litrosEsperados } from "@/lib/contagem";
import { calcularPrevisaoEstoque } from "@/lib/previsao";
import type { Dashboard } from "@/lib/stats";

const ATUALIZAR_MS = 10_000;
const RELOGIO_MS = 10_000;
const horaFesta = new Intl.DateTimeFormat("pt-BR", { timeZone: HORARIO_FESTA.fuso, hour: "2-digit", minute: "2-digit" });
const rotuloHora = (instante: number) => horaFesta.format(instante).replace(/:00$/, "h").replace(":", "h");

function duracao(ms: number) {
  const minutos = Math.max(0, Math.round(ms / 60_000));
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}

export default function Inicio() {
  const [dados, setDados] = useState<Dashboard | null>(null);
  const [offline, setOffline] = useState(false);
  const [semConvite, setSemConvite] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  // O copo mostra o consumo real (com o esperado tracejado) ou o inverso.
  const [visao, setVisao] = useState<"real" | "esperado">("real");
  // Relógio lido só no navegador (o Next não aceita Date.now() na renderização inicial).
  const [agora, setAgora] = useState<number | null>(null);
  const token = useToken();

  useEffect(() => {
    const tique = () => setAgora(Date.now());
    const primeiro = setTimeout(tique, 0);
    const relogio = setInterval(tique, RELOGIO_MS);
    return () => {
      clearTimeout(primeiro);
      clearInterval(relogio);
    };
  }, []);

  useEffect(() => {
    const controle = new AbortController();
    let intervalo: ReturnType<typeof setTimeout>;
    let buscando = false;
    let bloqueado = false;

    async function buscar() {
      if (document.hidden || buscando || bloqueado || controle.signal.aborted) return;
      buscando = true;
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
          setDados(painel);
          setAgora(Date.now());
          setOffline(false);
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
  }, [tentativa]);

  const ajustes = dados?.ajustes;
  const inicio = Date.parse(ajustes?.inicioContagem ?? HORARIO_FESTA.inicio);
  const fim = Date.parse(ajustes?.fimContagem ?? HORARIO_FESTA.fim);
  // Depois do encerramento da festa, o relógio da contagem para no horário de encerramento.
  const relogio = agora ?? (dados ? Date.parse(dados.agora) : inicio);
  const instante = ajustes?.encerradaEm ? Math.min(relogio, Date.parse(ajustes.encerradaEm)) : relogio;
  const total = dados?.kpis.estoqueLitros ?? 0;
  const real = dados?.kpis.estoqueRestanteL ?? 0;
  const esperado = litrosEsperados(total, ajustes?.inicioContagem ?? HORARIO_FESTA.inicio, ajustes?.fimContagem ?? HORARIO_FESTA.fim, instante);
  const progressoTempo = Math.min(1, Math.max(0, (instante - inicio) / (fim - inicio)));
  const statusRelogio = instante < inicio ? "Começa em" : instante >= fim ? "Encerrada" : "Faltam";
  const tempoRestante = instante >= fim ? null : duracao((instante < inicio ? inicio : fim) - instante);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[1280px] flex-col gap-4 px-4 pt-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:px-6 lg:gap-6 lg:pt-5 lg:pb-8">
      <header className="flex items-center justify-between gap-3 border-b border-border pb-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <LogoChoppBi className="size-8 shrink-0 sm:size-10" />
          <p className="font-display text-lg/6 font-bold tracking-tight text-foreground sm:text-2xl/7">{TEMA.nomeApp}</p>
          {offline && <span role="status" className="text-xs font-medium text-error sm:text-sm">Sem conexão</span>}
        </div>
        <div className="flex items-center gap-3">
          <NavegacaoEvento atual="inicio" />
          {token && <LinkBotaoChopp href="/copo" rotulo="Registrar copo" compacto className="hidden w-auto lg:inline-flex" />}
          <LinkPerfil />
        </div>
      </header>

      {VIDEO_ENCERRAMENTO && (
        <Link
          href="/video"
          className="group flex items-center gap-4 rounded-2xl bg-tinta p-4 text-white shadow-md transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-5"
        >
          <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-cerveja text-tinta">
            <Clapperboard className="size-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-lg/6 font-bold sm:text-xl">Obrigado por fazer parte! O vídeo da festa chegou 🎬</span>
            <span className="block text-sm text-white/80">Pódio, destaques e as fotos de todo mundo. Toque para assistir.</span>
          </span>
          <ChevronRight aria-hidden="true" className="size-5 shrink-0 transition-transform group-hover:translate-x-0.5" />
        </Link>
      )}

      {semConvite ? (
        <Alert>
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Acesse pelo convite</AlertTitle>
          <AlertDescription>Abra o link enviado pela organização para ver o placar.</AlertDescription>
        </Alert>
      ) : dados ? (
        // No desktop, copo e relógio lado a lado; no celular, um embaixo do outro.
        <div className="flex flex-1 flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-center lg:gap-10">
          <PainelCopo
            visao={visao}
            aoInverter={() => setVisao((v) => (v === "real" ? "esperado" : "real"))}
            real={real}
            esperado={esperado}
            total={total}
          />

          <div className="flex flex-col gap-4 lg:gap-6">
          <section aria-labelledby="relogio-titulo" className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-6 lg:rounded-2xl lg:border lg:border-border lg:bg-card lg:p-6">
            <div className="min-w-0 space-y-0.5 text-right">
              <p id="relogio-titulo" className="font-display text-[clamp(0.9rem,4.6vw,1.125rem)] leading-tight font-bold tracking-tight tabular-nums sm:text-2xl/8">
                {statusRelogio}{tempoRestante && <> <span className="block whitespace-nowrap sm:inline">{tempoRestante}</span></>}
              </p>
              <p className="text-[clamp(0.68rem,3.3vw,0.75rem)] text-muted-foreground tabular-nums sm:text-sm">
                {rotuloHora(inicio)} – {rotuloHora(fim)}
              </p>
            </div>
            <RelogioContagem
              tempo={progressoTempo}
              consumoReal={total > 0 ? 1 - real / total : 0}
              className="w-[clamp(4.5rem,24vw,6rem)] sm:w-32 lg:w-40"
            />
            <ul className="min-w-0 space-y-1 text-[clamp(0.68rem,3.4vw,0.875rem)] whitespace-nowrap tabular-nums">
              <li className="flex items-center gap-1.5 sm:gap-2">
                <span className="h-1 w-3 shrink-0 rounded-full bg-tinta sm:w-4" aria-hidden="true" />
                Esperado <span className="font-semibold">{num(progressoTempo * 100)}%</span>
              </li>
              <li className="flex items-center gap-1.5 sm:gap-2">
                <span className="h-1 w-3 shrink-0 rounded-full bg-cerveja sm:w-4" aria-hidden="true" />
                Real <span className="font-semibold">{num(total > 0 ? (1 - real / total) * 100 : 0)}%</span>
              </li>
            </ul>
          </section>
          <Forecast dados={dados} />
          </div>
        </div>
      ) : offline ? (
        <Alert>
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Não deu para carregar o placar</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>Confira a conexão e tente de novo.</p>
            <Button type="button" variant="outline" onClick={() => setTentativa((t) => t + 1)}>Tentar novamente</Button>
          </AlertDescription>
        </Alert>
      ) : (
        <div className="grid flex-1 grid-cols-2 gap-3 sm:gap-5" aria-hidden="true">
          <Skeleton className="min-h-80 motion-reduce:animate-none" />
          <Skeleton className="min-h-80 motion-reduce:animate-none" />
        </div>
      )}

      <BarraInferior atual="inicio" />
    </main>
  );
}

function Forecast({ dados }: { dados: Dashboard }) {
  const previsao = calcularPrevisaoEstoque(dados.kpis, dados.agora);
  const texto = previsao.horario
    ? `${TEMA.acabaAs} ${previsao.data ? `${previsao.data}, ` : ""}${previsao.texto}`
    : previsao.duraAteOFim ? previsao.texto : previsao.texto === "Esgotado" ? TEMA.acabou : null;
  if (!texto || dados.ajustes.encerradaEm) return null;
  return (
    <p role="status" aria-label={TEMA.previsao}
      className="mx-auto flex w-full max-w-xl items-center gap-2 rounded-xl border border-cerveja/55 bg-cerveja/10 px-3 py-2 text-sm font-medium tabular-nums">
      <TrendingDown className="size-4 shrink-0 text-primary" aria-hidden="true" /> {texto}
    </p>
  );
}

const ROTULO = { real: TEMA.restante, esperado: "Estoque esperado" } as const;

function PainelCopo({
  visao,
  aoInverter,
  real,
  esperado,
  total,
}: {
  visao: "real" | "esperado";
  aoInverter: () => void;
  real: number;
  esperado: number;
  total: number;
}) {
  const outra = visao === "real" ? "esperado" : "real";
  const litros = visao === "real" ? real : esperado;
  const litrosMarca = visao === "real" ? esperado : real;
  return (
    <section aria-labelledby="copo-titulo" className="flex flex-1 flex-col items-center gap-2 sm:gap-3">
      <h1 id="copo-titulo" className="text-center font-display text-2xl/8 font-bold tracking-tight sm:text-4xl/11">
        {ROTULO[visao]}
      </h1>
      <Card className="w-full max-w-xl flex-1 border border-border bg-card ring-0 [--card-spacing:--spacing(3)] sm:[--card-spacing:--spacing(5)]">
        <CardContent className="relative flex h-full flex-col items-center gap-2 sm:gap-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={aoInverter}
            aria-label={`Inverter: mostrar ${ROTULO[outra].toLowerCase()} no copo`}
            className="absolute top-0 right-1 text-muted-foreground after:absolute after:-inset-2 hover:text-foreground sm:right-3"
          >
            <ArrowDownUp aria-hidden="true" />
            Inverter
          </Button>
          <div className="flex w-full flex-1 items-center justify-center pt-6">
            <CopoGrande
              fracao={total > 0 ? litros / total : 0}
              marca={total > 0 ? litrosMarca / total : undefined}
              rotuloMarca={outra}
              rotuloNivel={visao}
              className="max-h-[min(40vh,calc(100dvh-30rem))] w-auto max-w-full lg:max-h-[33vh]"
            />
          </div>
          <div className="text-center">
            <p className="font-display text-4xl/10 font-bold tracking-tight tabular-nums sm:text-6xl/[1.05]">
              {num(litros, 1)}
              <span className="ml-1 text-lg font-semibold text-muted-foreground sm:text-2xl">L</span>
            </p>
            <p className="text-sm text-muted-foreground tabular-nums">de {num(total)} L</p>
            <p className="mt-1 inline-flex items-center gap-2 text-sm tabular-nums">
              <span className="w-4 border-t-2 border-dotted border-[#6b7785]" aria-hidden="true" />
              {outra === "real" ? "Real" : "Esperado"} <span className="font-semibold">{num(litrosMarca, 1)} L</span>
            </p>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
