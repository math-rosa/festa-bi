"use client";

import { miniaturaFoto } from "@/lib/miniaturas";

import { ChevronLeft, ChevronRight, CircleAlert, ImageIcon, Pause, Play, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { BarraInferior } from "@/components/BarraInferior";
import { LogoChoppBi } from "@/components/IconesChopp";
import { LinkPerfil } from "@/components/LinkPerfil";
import { NavegacaoEvento } from "@/components/NavegacaoEvento";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AspectRatio } from "@/components/ui/aspect-ratio";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "@/components/ui/carousel";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { hora, lerResposta, num } from "@/lib/cliente";
import type { LinhaDoTempo } from "@/lib/stats";
import { TIPOS_REGISTRO } from "@/lib/types";

/** Tempo de cada foto na apresentação (o fade dura ~0,7 s dentro dele). */
const PASSO_MS = 2400;
/** Pausa maior na última foto de cada grupo, antes de passar para o próximo. */
const PAUSA_FINAL_MS = 4000;

type FotoLinha = {
  id: string;
  src: string;
  criadoEm: string;
  /** Legenda curta embaixo da miniatura, em duas linhas. */
  legenda: [string, string];
  /** Legenda da apresentação. */
  legendaGrande: string;
  /** Título do diálogo ao ampliar. */
  titulo: string;
  alt: string;
};

type Grupo = { id: string; titulo: string; subtitulo: string; fotos: FotoLinha[] };

type Modo = "pessoas" | "times" | "festa";

const ROTULO_GRUPO: Record<Modo, string> = { pessoas: "Participante", times: "Time", festa: "" };

function observarAncora(atualizar: () => void) {
  window.addEventListener("hashchange", atualizar);
  window.addEventListener("popstate", atualizar);
  return () => {
    window.removeEventListener("hashchange", atualizar);
    window.removeEventListener("popstate", atualizar);
  };
}

const ancoraAtual = () => window.location.hash;
const ancoraInicial = () => "";

function primeiroNome(nome: string) {
  return nome.trim().split(/\s+/)[0] ?? nome;
}

function plural(n: number, um: string, varios: string) {
  return `${num(n)} ${n === 1 ? um : varios}`;
}

function montarGrupos(dados: LinhaDoTempo) {
  const pessoas: Grupo[] = dados.map((p) => ({
    id: p.id,
    titulo: p.nome,
    subtitulo: p.area,
    fotos: p.fotos.map((f) => ({
      id: f.id,
      src: f.foto,
      criadoEm: f.criadoEm,
      legenda: [TIPOS_REGISTRO[f.tipo], hora(f.criadoEm)],
      legendaGrande: `${TIPOS_REGISTRO[f.tipo]} · ${hora(f.criadoEm)}`,
      titulo: `${p.nome} · ${TIPOS_REGISTRO[f.tipo]}`,
      alt: `Foto de ${p.nome} às ${hora(f.criadoEm)}`,
    })),
  }));

  // Fotos de todo mundo, em ordem de horário, com o nome de quem tirou.
  const todas = dados
    .flatMap((p) =>
      p.fotos.map((f) => ({
        area: p.area,
        foto: {
          id: f.id,
          src: f.foto,
          criadoEm: f.criadoEm,
          legenda: [primeiroNome(p.nome), hora(f.criadoEm)],
          legendaGrande: `${p.nome} · ${p.area} · ${hora(f.criadoEm)}`,
          titulo: `${p.nome} · ${TIPOS_REGISTRO[f.tipo]}`,
          alt: `Foto de ${p.nome} às ${hora(f.criadoEm)}`,
        } satisfies FotoLinha,
      })),
    )
    .sort((a, b) => a.foto.criadoEm.localeCompare(b.foto.criadoEm));

  const porTime = new Map<string, FotoLinha[]>();
  for (const { area, foto } of todas) {
    const lista = porTime.get(area) ?? [];
    lista.push(foto);
    porTime.set(area, lista);
  }
  const membros = new Map<string, number>();
  for (const p of dados) membros.set(p.area, (membros.get(p.area) ?? 0) + 1);

  const times: Grupo[] = [...porTime.entries()]
    .map(([area, fotos]) => ({
      id: `time-${area}`,
      titulo: area,
      subtitulo: `${plural(membros.get(area) ?? 0, "pessoa", "pessoas")} · ${plural(fotos.length, "selfie", "selfies")}`,
      fotos,
    }))
    .sort((a, b) => b.fotos.length - a.fotos.length || a.titulo.localeCompare(b.titulo, "pt-BR"));

  const festa: Grupo[] = [
    { id: "festa", titulo: "Festa inteira", subtitulo: plural(todas.length, "selfie", "selfies"), fotos: todas.map((t) => t.foto) },
  ];

  return { pessoas, times, festa };
}

export default function LinhaDoTempoPage() {
  const [dados, setDados] = useState<LinhaDoTempo | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const ancora = useSyncExternalStore(observarAncora, ancoraAtual, ancoraInicial);
  const [escolha, setEscolha] = useState<{ ancora: string; aba: "pessoas" | "times" } | null>(null);
  const aba = escolha?.ancora === ancora ? escolha.aba : "pessoas";
  const [apresentacao, setApresentacao] = useState<{ modo: Modo; inicio: number } | null>(null);
  const botaoApresentacao = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const controle = new AbortController();
    fetch("/api/linha-do-tempo", { cache: "no-store", signal: controle.signal })
      .then(lerResposta<LinhaDoTempo>)
      .then((lista) => { if (!controle.signal.aborted) setDados(lista); })
      .catch(() => { if (!controle.signal.aborted) setFalhou(true); });
    return () => controle.abort();
  }, [tentativa]);

  const grupos = useMemo(() => (dados ? montarGrupos(dados) : null), [dados]);

  useEffect(() => {
    if (!grupos || aba !== "pessoas" || apresentacao || !ancora.startsWith("#participante-")) return;
    const alvo = document.getElementById(ancora.slice(1));
    alvo?.scrollIntoView({ block: "start" });
  }, [aba, ancora, apresentacao, grupos]);

  const sair = useCallback(() => {
    setApresentacao(null);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    requestAnimationFrame(() => botaoApresentacao.current?.focus());
  }, []);

  function apresentar(modo: Modo, inicio: number) {
    setApresentacao({ modo, inicio });
    void document.documentElement.requestFullscreen?.().catch(() => {});
  }

  if (apresentacao && grupos && grupos[apresentacao.modo].length) {
    return <Apresentacao grupos={grupos[apresentacao.modo]} modo={apresentacao.modo} inicio={apresentacao.inicio} sair={sair} />;
  }

  const lista = grupos ? grupos[aba] : [];

  return (
    <main className="mx-auto w-full max-w-7xl space-y-5 px-4 pt-5 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-8 lg:pb-8 xl:px-8">
      <header className="flex items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex min-w-0 items-center gap-3">
          <LogoChoppBi className="size-10 shrink-0" />
          <h1 className="truncate text-[clamp(1.25rem,4vw,1.65rem)] leading-tight font-bold tracking-tight">Linha do tempo</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <NavegacaoEvento atual="linha" />
          <div className="flex shrink-0 items-center gap-2">
            {/* Passa todas as selfies da festa, em ordem de horário. No celular, só o ícone. */}
            {Boolean(dados?.length) && (
              <Button ref={botaoApresentacao} size="touch" aria-label="Iniciar apresentação" className="size-11 px-0 sm:w-auto sm:px-4" onClick={() => apresentar("festa", 0)}>
                <Play className="size-4" aria-hidden="true" /><span className="hidden sm:inline">Iniciar apresentação</span>
              </Button>
            )}
            <LinkPerfil />
          </div>
        </div>
      </header>

      {falhou ? (
        <Alert variant="destructive" className="p-4">
          <CircleAlert aria-hidden="true" /><AlertTitle>Não foi possível carregar as selfies</AlertTitle>
          <AlertDescription>Confira sua conexão e tente novamente.</AlertDescription>
          <Button size="touch" variant="secondary" className="col-start-2 mt-2 justify-self-start" onClick={() => { setFalhou(false); setTentativa((n) => n + 1); }}>Tentar novamente</Button>
        </Alert>
      ) : !dados ? (
        <Skeleton role="status" aria-label="Carregando selfies" className="h-56 motion-reduce:animate-none" />
      ) : dados.length === 0 ? (
        <Empty className="min-h-64 border border-border bg-card">
          <EmptyHeader><EmptyMedia variant="icon"><ImageIcon aria-hidden="true" /></EmptyMedia><h2 className="text-lg font-semibold">Nenhuma foto ainda</h2><EmptyDescription>As fotos aparecem aqui depois do primeiro registro com selfie.</EmptyDescription></EmptyHeader>
        </Empty>
      ) : (
        <>
          <Tabs value={aba} onValueChange={(valor) => {
            if (valor === "pessoas" || valor === "times") setEscolha({ ancora, aba: valor });
          }}>
            <TabsList aria-label="Agrupar selfies por" className="h-auto">
              <TabsTrigger value="pessoas" className="min-h-11 px-3">Pessoas</TabsTrigger>
              <TabsTrigger value="times" className="min-h-11 px-3">Times</TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="grid gap-4 lg:grid-cols-2">
            {lista.map((grupo, indice) => (
              <CarrosselGrupo key={grupo.id} grupo={grupo} apresentar={() => apresentar(aba, indice)} />
            ))}
          </div>
        </>
      )}

      <BarraInferior atual="linha" />
    </main>
  );
}

function CarrosselGrupo({ grupo, apresentar }: { grupo: Grupo; apresentar: () => void }) {
  const titulo = `titulo-${grupo.id}`;
  return (
    <Card id={grupo.id.startsWith("time-") ? undefined : `participante-${grupo.id}`} role="region" aria-labelledby={titulo} className="min-w-0 scroll-mt-4 border border-border ring-0">
      <Carousel aria-label={`Selfies de ${grupo.titulo}`} className="flex flex-col gap-(--card-spacing)" opts={{ align: "start", breakpoints: { "(prefers-reduced-motion: reduce)": { duration: 0 } } }}>
        <CardHeader className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 id={titulo} className="wrap-anywhere text-lg font-semibold">{grupo.titulo}</h2>
            <p className="wrap-anywhere text-sm text-muted-foreground">{grupo.subtitulo}</p>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <Button size="touch" variant="ghost" aria-label={`Apresentar ${grupo.titulo}`} className="size-11 px-0 text-muted-foreground sm:w-auto sm:px-2" onClick={apresentar}><Play className="size-4" aria-hidden="true" /><span className="hidden sm:inline">Apresentar</span></Button>
            {grupo.fotos.length > 1 && (
              <>
                <CarouselPrevious variant="ghost" aria-label="Selfie anterior" className="static m-0 size-11 translate-y-0" />
                <CarouselNext variant="ghost" aria-label="Próxima selfie" className="static m-0 size-11 translate-y-0" />
              </>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <CarouselContent className="-ml-2">
            {grupo.fotos.map((foto) => (
              <CarouselItem key={foto.id} aria-roledescription="foto" className="basis-[42%] pl-2 sm:basis-40">
                <figure className="space-y-1.5">
                  <Dialog>
                    <DialogTrigger aria-label={`Ampliar selfie: ${foto.titulo}`} className="block w-full rounded-md focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
                      <AspectRatio ratio={3 / 4} className="overflow-hidden rounded-md bg-background">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={miniaturaFoto(foto.src, "feed")} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover" />
                      </AspectRatio>
                    </DialogTrigger>
                    <DialogContent closeLabel="Fechar selfie" className="gap-2 pt-12 data-open:duration-180 data-closed:duration-120 motion-reduce:animate-none sm:max-w-lg">
                      <DialogTitle>{foto.titulo}</DialogTitle>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={foto.src} alt={`Selfie: ${foto.alt}`} className="max-h-[68dvh] w-full rounded-md object-contain" />
                    </DialogContent>
                  </Dialog>
                  <figcaption className="text-center text-xs/4 text-muted-foreground tabular-nums"><span className="block truncate font-medium text-foreground">{foto.legenda[0]}</span><span className="block">{foto.legenda[1]}</span></figcaption>
                </figure>
              </CarouselItem>
            ))}
          </CarouselContent>
        </CardContent>
      </Carousel>
    </Card>
  );
}

function Apresentacao({ grupos, modo, inicio, sair }: { grupos: Grupo[]; modo: Modo; inicio: number; sair: () => void }) {
  const [posicao, setPosicao] = useState({ grupo: inicio, foto: 0 });
  const [pausado, setPausado] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const sairBotao = useRef<HTMLButtonElement>(null);
  const grupo = grupos[posicao.grupo];
  const foto = grupo.fotos[posicao.foto];
  // No desktop, pessoas e times mostram as últimas fotos lado a lado (a evolução);
  // a festa inteira mostra uma foto grande por vez.
  const faixa = modo !== "festa";
  const reveladas = grupo.fotos.slice(Math.max(0, posicao.foto - 5), posicao.foto + 1);

  const proxima = useCallback((p: typeof posicao, delta: -1 | 1) => {
    const proximaFoto = p.foto + delta;
    if (proximaFoto >= 0 && proximaFoto < grupos[p.grupo].fotos.length) return { ...p, foto: proximaFoto };
    const proximoGrupo = (p.grupo + delta + grupos.length) % grupos.length;
    return { grupo: proximoGrupo, foto: delta === 1 ? 0 : grupos[proximoGrupo].fotos.length - 1 };
  }, [grupos]);

  const mover = useCallback((delta: -1 | 1) => setPosicao((p) => proxima(p, delta)), [proxima]);

  useEffect(() => sairBotao.current?.focus(), []);

  // Carrega a próxima foto antes da troca, para o fade não cair numa imagem vazia.
  useEffect(() => {
    const seguinte = proxima(posicao, 1);
    const img = new Image();
    img.src = grupos[seguinte.grupo].fotos[seguinte.foto].src;
  }, [grupos, posicao, proxima]);

  useEffect(() => {
    if (pausado) return;
    const tempo = setTimeout(() => mover(1), posicao.foto === grupo.fotos.length - 1 ? PAUSA_FINAL_MS : PASSO_MS);
    return () => clearTimeout(tempo);
  }, [mover, pausado, grupo, posicao]);

  useEffect(() => {
    function tecla(evento: KeyboardEvent) {
      if (evento.key === "Escape") sair();
      else if (evento.key === "ArrowLeft") mover(-1);
      else if (evento.key === "ArrowRight") mover(1);
      else if (evento.key === " " && !(evento.target instanceof HTMLButtonElement)) {
        evento.preventDefault();
        setPausado((valor) => !valor);
      }
    }
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [mover, sair]);

  const contador = grupos.length > 1
    ? `${ROTULO_GRUPO[modo]} ${num(posicao.grupo + 1)} de ${num(grupos.length)}`
    : `Foto ${num(posicao.foto + 1)} de ${num(grupo.fotos.length)}`;

  return (
    <main className="fixed inset-0 z-20 grid grid-rows-[auto_minmax(0,1fr)_auto] gap-3 overflow-y-auto bg-background p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:gap-5 sm:p-8">
      <header className="flex min-w-0 items-start justify-between gap-4 border-b border-border pb-3">
        <div className="min-w-0"><p className="text-sm text-muted-foreground tabular-nums">{contador}</p><h1 className="wrap-anywhere text-2xl font-semibold tracking-tight sm:text-4xl">{grupo.titulo}</h1><p className="wrap-anywhere text-sm text-muted-foreground">{grupo.subtitulo}</p></div>
        <Button ref={sairBotao} size="touch" variant="secondary" onClick={sair}><X className="size-4" aria-hidden="true" /> Sair</Button>
      </header>
      <QuadroTransicao foto={foto} className={faixa ? "lg:hidden" : ""} />
      {faixa && (
        <div className="hidden min-h-0 min-w-0 gap-4 lg:grid" style={{ gridTemplateColumns: `repeat(${reveladas.length}, minmax(0, 1fr))` }}>
          {reveladas.map((imagem) => (
            <figure key={imagem.id} className="foto-entra flex min-h-0 min-w-0 flex-col items-center justify-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imagem.src} alt={imagem.alt} className="max-h-full min-h-0 min-w-0 rounded-xl object-contain" />
              <figcaption className="text-center text-sm text-muted-foreground tabular-nums">{imagem.legendaGrande}</figcaption>
            </figure>
          ))}
        </div>
      )}
      <footer className="flex flex-wrap items-center justify-center gap-2 border-t border-border pt-3 sm:gap-3">
        <Button size="touch" variant="outline" className="size-11 px-0" aria-label="Selfie anterior" onClick={() => mover(-1)}><ChevronLeft className="size-5" aria-hidden="true" /></Button>
        <Button size="touch" variant="secondary" onClick={() => setPausado(!pausado)}>{pausado ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}{pausado ? "Continuar" : "Pausar"}</Button>
        <Button size="touch" variant="outline" className="size-11 px-0" aria-label="Próxima selfie" onClick={() => mover(1)}><ChevronRight className="size-5" aria-hidden="true" /></Button>
      </footer>
    </main>
  );
}

/**
 * Foto grande com transição suave: a nova entra com fade por cima da anterior,
 * que sai com fade. As duas ocupam a mesma célula da grade.
 */
function QuadroTransicao({ foto, className = "" }: { foto: FotoLinha; className?: string }) {
  const [atual, setAtual] = useState(foto);
  const [anterior, setAnterior] = useState<FotoLinha | null>(null);
  if (foto.id !== atual.id) {
    setAnterior(atual);
    setAtual(foto);
  }

  return (
    <div className={`grid min-h-0 min-w-0 ${className}`}>
      {anterior && <Quadro key={`sai-${anterior.id}`} foto={anterior} classe="foto-sai" oculto />}
      <Quadro key={atual.id} foto={atual} classe={anterior ? "foto-entra" : ""} />
    </div>
  );
}

function Quadro({ foto, classe, oculto = false }: { foto: FotoLinha; classe: string; oculto?: boolean }) {
  return (
    <figure aria-hidden={oculto || undefined} className={`flex min-h-0 min-w-0 flex-col items-center justify-center gap-2 [grid-area:1/1] ${classe}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={foto.src} alt={oculto ? "" : foto.alt} className="max-h-full min-h-0 min-w-0 rounded-xl object-contain" />
      <figcaption className="text-center text-sm text-muted-foreground tabular-nums">{foto.legendaGrande}</figcaption>
    </figure>
  );
}
