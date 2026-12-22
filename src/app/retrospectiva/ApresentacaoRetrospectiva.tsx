"use client";

import { TEMA } from "@/lib/tema";
import { ArrowLeft, ChevronLeft, ChevronRight, Clapperboard, Flame, Images, Maximize2, Pause, Play, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AvatarPessoa } from "@/components/AvatarPessoa";
import { Creditos } from "@/components/Creditos";
import { LogoChoppBi, MedalhaPosicao } from "@/components/IconesChopp";
import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { ErroResposta, hora, lerResposta, num } from "@/lib/cliente";
import { FEED_ATIVO, HORARIO_FESTA, VIDEO_ENCERRAMENTO } from "@/lib/config";
import { miniaturaFoto } from "@/lib/miniaturas";
import type { Retrospectiva } from "@/lib/retrospectiva";
import { cn } from "@/lib/utils";

type Foto = Retrospectiva["fotos"][number];
type Slide =
  | { tipo: "abertura" | "podio" | "creditos" }
  | { tipo: "comparacao"; primeira: Foto; ultima: Foto }
  | { tipo: "fotos"; fotos: Foto[] };

function montarSlides(dados: Retrospectiva): Slide[] {
  const slides: Slide[] = [{ tipo: "abertura" }];
  const primeira = dados.fotos[0];
  const ultima = dados.fotos.at(-1);
  if (primeira && ultima && primeira !== ultima) slides.push({ tipo: "comparacao", primeira, ultima });
  for (let indice = 0; indice < dados.fotos.length; indice += 4) {
    slides.push({ tipo: "fotos", fotos: dados.fotos.slice(indice, indice + 4) });
  }
  if (dados.podio.length) slides.push({ tipo: "podio" });
  slides.push({ tipo: "creditos" });
  return slides;
}

export function ApresentacaoRetrospectiva({ previa = false }: { previa?: boolean }) {
  const [dados, setDados] = useState<Retrospectiva | null>(null);
  const [erro, setErro] = useState("");
  const [aguardando, setAguardando] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const retorno = previa ? { href: "/admin", rotulo: "Administração" } : { href: "/dashboard", rotulo: "Painel" };

  useEffect(() => {
    const controle = new AbortController();
    fetch(previa ? "/api/retrospectiva?previa=1" : "/api/retrospectiva", { signal: controle.signal, cache: "no-store" })
      .then((resposta) => lerResposta<Retrospectiva>(resposta))
      .then((retrospectiva) => {
        if (!controle.signal.aborted) { setDados(retrospectiva); setAguardando(false); }
      })
      .catch((falha) => {
        if (!controle.signal.aborted) {
          // 409: a festa ainda não acabou. Mostra quando fica pronta em vez de um erro.
          setAguardando(falha instanceof ErroResposta && falha.status === 409);
          setErro(falha instanceof TypeError ? "Confira sua conexão para carregar a retrospectiva." : falha.message);
        }
      });
    return () => controle.abort();
  }, [previa, tentativa]);

  if (dados) return <Apresentacao dados={dados} previa={previa} retorno={retorno} />;
  const horaFim = new Intl.DateTimeFormat("pt-BR", { timeZone: HORARIO_FESTA.fuso, hour: "2-digit", minute: "2-digit" })
    .format(Date.parse(HORARIO_FESTA.fim)).replace(":00", "h");

  return (
    <main className="mx-auto w-full max-w-lg space-y-4 px-4 py-8">
      <Link href={retorno.href} className={buttonVariants({ size: "touch", variant: "ghost" })}><ArrowLeft aria-hidden="true" /> {retorno.rotulo}</Link>
      <h1 className="text-3xl font-bold">{previa ? "Prévia da retrospectiva" : "Retrospectiva da festa"}</h1>
      {aguardando ? (
        <section aria-labelledby="retro-espera" className="space-y-4 rounded-2xl border border-border bg-card p-5">
          <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-cerveja/25 text-primary"><Clapperboard className="size-6" /></span>
          <div className="space-y-1">
            <h2 id="retro-espera" className="text-lg font-semibold">Fica pronta no fim da festa</h2>
            <p className="text-muted-foreground">
              Às {horaFim} a organização encerra a festa e a retrospectiva é liberada, com o ranking final e as selfies de todo mundo.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {FEED_ATIVO
              ? <Link href="/feed" className={buttonVariants({ size: "touch" })}><Flame aria-hidden="true" /> Ver o feed</Link>
              : VIDEO_ENCERRAMENTO && <Link href="/video" className={buttonVariants({ size: "touch" })}><Clapperboard aria-hidden="true" /> Ver o vídeo</Link>}
            <Link href="/linha-do-tempo" className={buttonVariants({ size: "touch", variant: "outline" })}><Images aria-hidden="true" /> Linha do tempo</Link>
            <Button size="touch" variant="ghost" onClick={() => { setErro(""); setAguardando(false); setTentativa((atual) => atual + 1); }}>Atualizar</Button>
          </div>
        </section>
      ) : erro ? (
        <div className="space-y-3">
          <p role="alert" className="text-muted-foreground">{erro}</p>
          <Button size="touch" variant="outline" onClick={() => { setErro(""); setTentativa((atual) => atual + 1); }}>Atualizar</Button>
        </div>
      ) : <p role="status" className="flex items-center gap-2 text-muted-foreground"><Spinner aria-hidden="true" /> Carregando retrospectiva…</p>}
    </main>
  );
}

function Apresentacao({ dados, previa, retorno }: {
  dados: Retrospectiva;
  previa: boolean;
  retorno: { href: string; rotulo: string };
}) {
  const slides = useMemo(() => montarSlides(dados), [dados]);
  const [indice, setIndice] = useState(0);
  const [rodando, setRodando] = useState(false);
  const conteudo = useRef<HTMLElement>(null);
  const ultimo = indice === slides.length - 1;
  const slide = slides[indice];
  const mover = useCallback((delta: number) => {
    setIndice((atual) => Math.max(0, Math.min(atual + delta, slides.length - 1)));
  }, [slides.length]);
  const alternar = useCallback(() => {
    if (!ultimo) setRodando((atual) => !atual);
  }, [ultimo]);

  useEffect(() => {
    if (!rodando || ultimo) return;
    const imagens = Array.from(conteudo.current?.querySelectorAll<HTMLImageElement>("picture img") ?? []);
    let tempo: ReturnType<typeof setTimeout> | undefined;
    function programar() {
      if (tempo || imagens.some((img) => !img.complete)) return;
      tempo = setTimeout(() => mover(1), slide.tipo === "fotos" ? 5500 : 7000);
    }
    for (const img of imagens) {
      img.addEventListener("load", programar);
      img.addEventListener("error", programar);
    }
    programar();
    return () => {
      clearTimeout(tempo);
      for (const img of imagens) {
        img.removeEventListener("load", programar);
        img.removeEventListener("error", programar);
      }
    };
  }, [indice, mover, rodando, slide.tipo, ultimo]);

  useEffect(() => {
    function tecla(evento: KeyboardEvent) {
      if (evento.altKey || evento.ctrlKey || evento.metaKey) return;
      if (evento.key === "ArrowLeft") {
        evento.preventDefault();
        mover(-1);
      } else if (evento.key === "ArrowRight") {
        evento.preventDefault();
        mover(1);
      } else if (evento.key === " " && !(evento.target instanceof Element && evento.target.closest("button, a"))) {
        evento.preventDefault();
        alternar();
      }
    }
    function mudouVisibilidade() {
      if (document.hidden) setRodando(false);
    }
    document.addEventListener("keydown", tecla);
    document.addEventListener("visibilitychange", mudouVisibilidade);
    return () => {
      document.removeEventListener("keydown", tecla);
      document.removeEventListener("visibilitychange", mudouVisibilidade);
    };
  }, [alternar, mover]);

  function comecar() {
    setRodando(!matchMedia("(prefers-reduced-motion: reduce)").matches);
    mover(1);
  }

  function alternarTelaCheia() {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  }

  return (
    <main className="min-h-dvh bg-background text-foreground">
      <div className="mx-auto grid min-h-dvh w-full max-w-[1600px] grid-rows-[auto_1fr_auto] gap-4 px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8">
        <header className="flex items-center justify-between gap-2 border-b border-border pb-3">
          <Link href={retorno.href} className={cn(buttonVariants({ size: "touch", variant: "ghost" }), "px-2")}>
            <ArrowLeft aria-hidden="true" /> {retorno.rotulo}
          </Link>
          <span className="flex items-center gap-1.5 text-sm font-bold">
            <LogoChoppBi className="size-8" /> {previa ? "Prévia administrativa" : TEMA.nomeApp}
          </span>
          <Button size="touch" variant="ghost" className="hidden sm:inline-flex" onClick={alternarTelaCheia}>
            <Maximize2 aria-hidden="true" /> Tela cheia
          </Button>
        </header>

        <section key={indice} ref={conteudo} aria-labelledby="titulo-slide"
          className="flex min-w-0 flex-col items-center justify-center gap-4 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500">
          {slide.tipo === "abertura" && (
            <div className="grid max-w-3xl justify-items-center gap-5 py-4 text-center">
              <p className="text-sm font-semibold tracking-widest text-primary uppercase">Retrospectiva da festa</p>
              <h1 id="titulo-slide" className="text-[clamp(2.3rem,7vw,6rem)] leading-[0.96] font-bold tracking-tight">Da primeira rodada aos créditos</h1>
              <dl className="grid w-full max-w-xl grid-cols-3 gap-4 border-y border-border py-4">
                {[
                  ["Copos", num(dados.resumo.copos)],
                  ["Litros", num(dados.resumo.litros, 1)],
                  ["Participantes", num(dados.resumo.participantes)],
                ].map(([rotulo, valor]) => (
                  <div key={rotulo}>
                    <dt className="text-xs text-muted-foreground sm:text-sm">{rotulo}</dt>
                    <dd className="text-2xl font-semibold tabular-nums sm:text-4xl">{valor}</dd>
                  </div>
                ))}
              </dl>
              <Button size="action" onClick={comecar}><Play aria-hidden="true" /> Começar apresentação</Button>
            </div>
          )}
          {slide.tipo === "comparacao" && (
            <>
              <h1 id="titulo-slide" className="text-center text-3xl font-bold tracking-tight sm:text-5xl">Como começou · Como terminou</h1>
              <div className="grid w-full max-w-5xl grid-cols-2 gap-2 sm:gap-5">
                <Quadro foto={slide.primeira} rotulo="Primeira selfie" />
                <Quadro foto={slide.ultima} rotulo="Última selfie" />
              </div>
            </>
          )}
          {slide.tipo === "fotos" && (
            <>
              <h1 id="titulo-slide" className="text-center text-3xl font-bold tracking-tight sm:text-5xl">O álbum da festa</h1>
              <div className={cn("grid w-full gap-2 sm:gap-4", {
                "max-w-lg": slide.fotos.length === 1,
                "max-w-4xl grid-cols-2": slide.fotos.length === 2,
                "max-w-6xl grid-cols-2 lg:grid-cols-3": slide.fotos.length === 3,
                "max-w-7xl grid-cols-2 lg:grid-cols-4": slide.fotos.length === 4,
              })}>
                {slide.fotos.map((foto) => <Quadro key={foto.id} foto={foto} ampliada={slide.fotos.length === 1} />)}
              </div>
            </>
          )}
          {slide.tipo === "podio" && (
            <>
              <h1 id="titulo-slide" className="text-center text-3xl font-bold tracking-tight sm:text-5xl">Pódio da festa</h1>
              <ol className="grid w-full max-w-4xl gap-3 sm:grid-cols-3">
                {dados.podio.map((pessoa, posicao) => (
                  <li key={pessoa.id} className="flex min-w-0 items-center gap-3 rounded-xl border border-cerveja/54 bg-card p-3 sm:flex-col sm:gap-4 sm:p-6 sm:text-center">
                    <MedalhaPosicao posicao={posicao + 1} />
                    <AvatarPessoa foto={pessoa.foto} nome={pessoa.nome} className="size-12 sm:size-20" />
                    <div className="min-w-0">
                      <p className="wrap-anywhere font-bold sm:text-xl">{pessoa.nome}</p>
                      <p className="wrap-anywhere text-sm text-muted-foreground">{pessoa.area} · {num(pessoa.bebidas)} {pessoa.bebidas === 1 ? "bebida" : "bebidas"}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </>
          )}
          {slide.tipo === "creditos" && (
            <div className="grid justify-items-center gap-5 text-center">
              <LogoChoppBi className="size-24 sm:size-36" />
              <h1 id="titulo-slide" className="text-4xl font-bold tracking-tight sm:text-7xl">Valeu pela festa!</h1>
              <Creditos />
              <Button size="touch" variant="outline" onClick={() => { setIndice(0); setRodando(false); }}><RotateCcw aria-hidden="true" /> Rever retrospectiva</Button>
            </div>
          )}
        </section>

        <footer className="flex flex-wrap items-center justify-center gap-1.5 border-t border-border pt-3 sm:gap-3">
          <Button size="touch" variant="outline" aria-label="Slide anterior" className="px-2.5" disabled={indice === 0} onClick={() => mover(-1)}>
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button size="touch" variant="secondary" onClick={alternar} disabled={ultimo}>
            {rodando && !ultimo ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
            {rodando && !ultimo ? "Pausar" : "Reproduzir"}
          </Button>
          <Button size="touch" variant="outline" aria-label="Próximo slide" className="px-2.5" disabled={ultimo} onClick={() => mover(1)}>
            <ChevronRight aria-hidden="true" />
          </Button>
          <p aria-live={rodando && !ultimo ? "off" : "polite"} className="px-2 text-xs text-muted-foreground tabular-nums">Slide {num(indice + 1)} de {num(slides.length)}</p>
        </footer>
      </div>
    </main>
  );
}

function Quadro({ foto, rotulo, ampliada }: { foto: Foto; rotulo?: string; ampliada?: boolean }) {
  return (
    <figure className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
      <picture className="block bg-secondary">
        <source media="(min-width: 1024px)" srcSet={foto.foto} />
        <img src={miniaturaFoto(foto.foto, "feed")} alt={`Selfie de ${foto.nome}`} decoding="async"
          className={cn("block w-full object-contain", rotulo || ampliada
            ? "h-[clamp(9rem,42dvh,28rem)]"
            : "h-[clamp(5rem,18dvh,19rem)] sm:h-[clamp(6rem,24dvh,19rem)] lg:h-[clamp(10rem,45dvh,27rem)]")} />
      </picture>
      <figcaption className="space-y-0.5 px-2 py-1.5 sm:p-3">
        {rotulo && <p className="text-xs font-semibold text-primary sm:text-sm">{rotulo}</p>}
        <p className="wrap-anywhere text-sm font-semibold sm:text-lg">{foto.nome}</p>
        <p className="wrap-anywhere text-xs text-muted-foreground sm:text-sm">{foto.area} · {hora(foto.criadoEm)}</p>
      </figcaption>
    </figure>
  );
}
