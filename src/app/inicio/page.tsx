"use client";

import { Camera, ChevronRight, CircleAlert, Clapperboard, Droplet, Trophy, X, Zap } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { BarraInferior } from "@/components/BarraInferior";
import { LinkPerfil } from "@/components/LinkPerfil";
import { Faiscas, Marca } from "@/components/Marca";
import { NavegacaoEvento } from "@/components/NavegacaoEvento";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { VoltarPraCasa } from "@/components/VoltarPraCasa";
import type { ConviteBrinde } from "@/lib/brindar";
import { haQuanto, hora, lerResposta, num, useToken } from "@/lib/cliente";
import { AVISO_CARONA_MIN, HORARIO_FESTA, VIDEO_ENCERRAMENTO } from "@/lib/config";
import { miniaturaFoto } from "@/lib/miniaturas";
import type { Ritmo } from "@/lib/pontos";
import type { Dashboard, Momento } from "@/lib/stats";
import type { Missao } from "@/lib/types";
import { cn } from "@/lib/utils";

const ATUALIZAR_MS = 10_000;
const CHAVE_META = "brindai:meta-vista";
const horaFesta = new Intl.DateTimeFormat("pt-BR", { timeZone: HORARIO_FESTA.fuso, hour: "2-digit", minute: "2-digit" });
const rotuloHora = (instante: number) => horaFesta.format(instante).replace(/^0/, "").replace(/:00$/, "h").replace(":", "h");
const cartao = "rounded-2xl bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

type Eu = {
  participante: { nome: string; foto: string | null };
  brindes: number;
  posicao: number | null;
  ritmo: Ritmo;
  convites: ConviteBrinde[];
  missao: (Missao & { cumprida: boolean }) | null;
};

export default function Inicio() {
  const token = useToken();
  const [dados, setDados] = useState<Dashboard | null>(null);
  const [eu, setEu] = useState<Eu | null>(null);
  const [offline, setOffline] = useState(false);
  const [semConvite, setSemConvite] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  // Relógio lido só no navegador (o Next não aceita Date.now() na renderização inicial).
  const [agora, setAgora] = useState(0);
  const atualizarAgora = useCallback(() => setTentativa((t) => t + 1), []);

  useEffect(() => {
    if (token === undefined) return;
    const controle = new AbortController();
    const { signal } = controle;
    let timer: ReturnType<typeof setTimeout>;
    let buscando = false;
    let bloqueado = false;

    async function buscar() {
      if (document.hidden || buscando || bloqueado || signal.aborted) return;
      buscando = true;
      try {
        const [painel, perfil] = await Promise.all([
          fetch("/api/dashboard", { cache: "no-store", signal }),
          token ? fetch("/api/eu?resumido=1", { headers: { "x-token": token }, cache: "no-store", signal }) : null,
        ]);
        if (painel.status === 403) {
          bloqueado = true;
          setSemConvite(true);
          setDados(null);
          setOffline(false);
          return;
        }
        const novo = await lerResposta<Dashboard>(painel);
        const meu = perfil?.ok ? await lerResposta<Eu>(perfil) : null;
        if (signal.aborted) return;
        setDados(novo);
        // Uma falha passageira do perfil não apaga o que já está na tela.
        if (meu || perfil?.status === 404 || !perfil) setEu(meu);
        setAgora(Date.now());
        setOffline(false);
      } catch {
        if (!signal.aborted) setOffline(true);
      } finally {
        buscando = false;
        if (!signal.aborted && !document.hidden && !bloqueado) timer = setTimeout(buscar, ATUALIZAR_MS);
      }
    }
    function aoMudarVisibilidade() {
      clearTimeout(timer);
      void buscar();
    }
    document.addEventListener("visibilitychange", aoMudarVisibilidade);
    void buscar();
    return () => {
      controle.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", aoMudarVisibilidade);
    };
  }, [token, tentativa]);

  const topo = (
    <header className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-3 px-4.5 pt-[max(0.75rem,env(safe-area-inset-top))] lg:static lg:border-b lg:border-border lg:px-0 lg:pt-5 lg:pb-4">
      <h1><Marca /></h1>
      <div className="flex items-center gap-3">
        {offline && dados && <span role="status" className="rounded-full bg-card px-3 py-1 text-xs font-medium text-error">Sem conexão</span>}
        <NavegacaoEvento atual="inicio" />
        <LinkPerfil />
      </div>
    </header>
  );
  const aviso = (titulo: string, texto: string, acao?: React.ReactNode) => (
    <div className="px-5 pt-28 lg:px-0 lg:pt-8">
      <Alert>
        <CircleAlert aria-hidden="true" />
        <AlertTitle>{titulo}</AlertTitle>
        <AlertDescription className="space-y-3"><p>{texto}</p>{acao}</AlertDescription>
      </Alert>
    </div>
  );

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-[560px] flex-col pb-[calc(6.25rem+env(safe-area-inset-bottom))] lg:block lg:max-w-[1180px] lg:px-6 lg:pb-10">
      {topo}
      {semConvite ? aviso("Acesse pelo convite", "Abra o link enviado pela organização para entrar na festa.")
        : dados ? <Festa dados={dados} eu={eu} logado={Boolean(token)} token={token ?? null} agora={agora} aoResponder={atualizarAgora} />
        : offline ? aviso("Não deu para carregar a festa", "Confira a conexão e tente de novo.",
          <Button type="button" variant="outline" size="touch" onClick={atualizarAgora}>Tentar novamente</Button>)
        : (
          <div aria-hidden="true" className="flex flex-1 flex-col gap-3 lg:pt-8">
            <Skeleton className="min-h-40 flex-1 rounded-none motion-reduce:animate-none lg:min-h-[340px] lg:rounded-3xl" />
            <Skeleton className="mx-5 h-20 motion-reduce:animate-none" />
          </div>
        )}
      <BarraInferior atual="inicio" />
    </main>
  );
}

function Festa({ dados, eu, logado, token, agora, aoResponder }: {
  dados: Dashboard; eu: Eu | null; logado: boolean; token: string | null; agora: number; aoResponder: () => void;
}) {
  const { momentos, kpis, ajustes } = dados;
  const ultimo = momentos.at(-1);
  const encerrada = Boolean(ajustes.encerradaEm);
  const fim = Date.parse(ajustes.fimContagem);
  const reta = agora >= fim - AVISO_CARONA_MIN * 60_000;
  const meta = ajustes.metaBrindes;
  const metaBatida = meta > 0 && kpis.brindes >= meta;

  return (
    <div className="flex flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-x-10 lg:pt-8">
      <Destaque momento={ultimo} fim={encerrada || reta} agora={agora} />
      <div className="min-w-0 lg:flex lg:flex-col lg:justify-center">
        {/* No celular o Início cabe em uma tela: a sequência de fotos fica na aba Timeline. */}
        <h2 className="hidden font-display text-3xl/tight font-extrabold tracking-tight italic lg:block">Do primeiro brinde ao último</h2>
        {momentos.length > 0 ? (
          <Link href="/linha-do-tempo" aria-label="Ver a linha do tempo da festa"
            className="-mx-2 mt-1 hidden gap-1.5 overflow-x-auto px-2 py-3 [scrollbar-width:none] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring lg:flex">
            {momentos.map((m, i) => (
              <span key={m.id} className={cn("foto-impressa relative w-[150px] shrink-0", ["-rotate-3", "rotate-2", "-rotate-2", "rotate-1"][i % 4])}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={miniaturaFoto(m.foto, "feed")} alt={`Foto de ${m.nome}`} loading="lazy" className="h-[95px] w-full object-cover object-[50%_35%]" />
                <time dateTime={m.criadoEm} className="absolute -right-1 -bottom-1 -rotate-3 rounded-lg bg-cerveja px-2.5 pt-1.5 pb-1 font-display text-base/none font-extrabold text-tinta">{hora(m.criadoEm)}</time>
              </span>
            ))}
          </Link>
        ) : <p className="mt-1.5 hidden text-[15px] text-muted-foreground lg:block">As fotos da festa aparecem aqui, na ordem em que acontecem.</p>}

        <div className="mt-3 grid gap-3 px-5 lg:mt-5 lg:px-0">
          <Momentos eu={eu} token={token} agora={agora} encerrada={encerrada} fim={reta ? fim : null} aoResponder={aoResponder} />
          <div className="grid grid-cols-2 gap-3">
            <Link href={logado ? "/dashboard" : "/?destino=/inicio"} className={cn(cartao, "flex min-h-20 min-w-0 items-center px-4 py-3")}>
              {eu ? (
                <span className="min-w-0 text-[13px]/4.5 font-medium">
                  <b className="mb-0.5 block font-display text-[clamp(1.35rem,6.6vw,1.7rem)]/none font-extrabold tracking-tight">{eu.posicao ? `${num(eu.posicao)}º lugar` : "Sua vez!"}</b>
                  {eu.brindes === 0 ? "Faça o 1º brinde" : `${num(eu.brindes)} ${eu.brindes === 1 ? "brinde" : "brindes"}`}
                </span>
              ) : logado ? <span className="text-[15px] text-muted-foreground">Carregando seu placar…</span> : (
                <span className="text-[15px]/5"><b className="block font-display text-xl font-black">Entre na festa</b>Faça seu cadastro para brindar.</span>
              )}
            </Link>
            <Link href={metaBatida && !encerrada ? "/copo?galera=1" : "/dashboard"} className={cn(cartao, "flex min-h-20 min-w-0 items-center px-4 py-3")}>
              <span className="min-w-0 text-[13px]/4.5 font-medium">
                <b className="mb-0.5 block font-display text-[clamp(1.35rem,6.6vw,1.7rem)]/none font-extrabold tracking-tight tabular-nums">{num(kpis.brindes)}{!encerrada && meta > kpis.brindes && <span className="font-sans text-[13px] font-medium tracking-normal"> {kpis.brindes === 1 ? "brinde" : "brindes"}</span>}</b>
                {encerrada || !(meta > 0) ? (kpis.brindes === 1 ? "brinde na festa" : "brindes na festa")
                  : metaBatida ? "meta batida! tire a foto" : `${meta - kpis.brindes === 1 ? "falta" : "faltam"} ${num(meta - kpis.brindes)} pra foto`}
              </span>
            </Link>
          </div>
        </div>
      </div>
      {logado && metaBatida && !encerrada && <MetaBatida meta={meta} batidaEm={kpis.metaBatidaEm ?? String(meta)} foto={ultimo?.foto} />}
    </div>
  );
}

function Destaque({ momento, fim, agora }: { momento?: Momento; fim: boolean; agora: number }) {
  if (!momento) {
    return (
      <section aria-label="Começo da festa" className="relative grid min-h-52 flex-1 place-items-center bg-card pt-16 lg:h-full lg:min-h-[30rem] lg:rounded-3xl lg:pt-0">
        <div className="space-y-3 text-center">
          <Faiscas className="mx-auto h-10" />
          <p className="etiqueta text-[26px]">Bora brindar?</p>
          <p className="px-8 pt-1 text-[15px] text-muted-foreground">A primeira foto da festa abre o álbum.</p>
        </div>
      </section>
    );
  }
  const frase = momento.texto || (fim ? "Que noite, hein?" : "Saúde!");
  return (
    <section aria-label="Último momento" className="relative flex min-h-40 flex-1 flex-col lg:block">
      <Link href="/feed" className="relative block flex-1 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring lg:h-full">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={momento.id} src={momento.foto} alt={`Foto mais recente, de ${momento.nome}`} fetchPriority="high"
          className="absolute inset-0 size-full object-cover object-[50%_35%] motion-safe:animate-in motion-safe:fade-in lg:static lg:h-[min(68dvh,38rem)] lg:rounded-3xl" />
        <span aria-hidden="true" className="absolute inset-x-0 top-0 h-28 bg-linear-to-b from-background/85 to-transparent lg:hidden" />
        <span className="absolute inset-x-0 bottom-0 block bg-linear-to-t from-background via-background/75 to-transparent px-4.5 pt-14 pb-1 lg:rounded-b-3xl lg:pb-4">
          <span className={cn("etiqueta max-w-full wrap-anywhere", frase.length > 24 ? "text-lg" : "text-[26px]")}>
            <span className="line-clamp-2">{frase}</span>
          </span>
          <span className="mt-2 block truncate text-[13px] font-medium text-foreground">{momento.nome}, {haQuanto(momento.criadoEm, agora)}</span>
        </span>
      </Link>
    </section>
  );
}

/** Um aviso por vez: convite para confirmar, depois missão, depois o fim da festa. */
function Momentos({ eu, token, agora, encerrada, fim, aoResponder }: {
  eu: Eu | null; token: string | null; agora: number; encerrada: boolean; fim: number | null; aoResponder: () => void;
}) {
  const convite = eu?.convites[0];
  if (convite && token) return <Convite key={convite.registroId} convite={convite} token={token} pausado={!convite.galera && Boolean(eu?.ritmo.pausado)} aoResponder={aoResponder} />;
  const missao = eu?.missao;
  const faltam = missao ? Math.ceil((Date.parse(missao.fim) - agora) / 60_000) : 0;
  if (missao && !missao.cumprida && faltam > 0) {
    return (
      <Link href="/copo" className="flex min-h-17 items-center gap-4 rounded-2xl bg-cerveja px-4 py-3 text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        <Zap className="size-8 shrink-0 fill-destaque text-destaque" aria-hidden="true" />
        <span className="min-w-0"><b className="block font-display text-xl/6 font-extrabold tracking-tight wrap-anywhere">{missao.texto}</b>
          <span className="text-[13px]">Missão relâmpago: vale 2, acaba em {faltam} min</span></span>
      </Link>
    );
  }
  if (encerrada) {
    const video = VIDEO_ENCERRAMENTO;
    const Icone = video ? Clapperboard : Trophy;
    return (
      <Link href={video ? "/video" : "/premios"} className="flex min-h-15 items-center gap-3.5 rounded-2xl bg-cerveja px-4 py-2 text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        <Icone className="size-7 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1"><b className="block font-display text-xl/6 font-extrabold tracking-tight">{video ? "O vídeo da festa chegou" : "Prêmios da festa"}</b>
          <span className="text-[13px]">{video ? "Com as fotos de todo mundo." : "Veja quem levou cada um."}</span></span>
        <ChevronRight className="size-5.5 shrink-0" aria-hidden="true" />
      </Link>
    );
  }
  if (fim !== null) return <VoltarPraCasa destaque nota={agora < fim ? `A festa acaba às ${rotuloHora(fim)}. Bebeu? Não dirija.` : "A festa acabou. Bebeu? Não dirija."} />;
  return null;
}

function Convite({ convite, token, pausado, aoResponder }: { convite: ConviteBrinde; token: string; pausado: boolean; aoResponder: () => void }) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  async function responder(aceitar: boolean) {
    setEnviando(true);
    setErro("");
    try {
      await lerResposta(await fetch("/api/marcacoes", {
        method: "POST", headers: { "x-token": token, "content-type": "application/json" },
        body: JSON.stringify({ registroId: convite.registroId, aceitar }),
      }));
      aoResponder();
    } catch (falha) {
      setErro(falha instanceof TypeError ? "A conexão falhou. Tente de novo." : (falha as Error).message);
      setEnviando(false);
    }
  }

  return (
    <section aria-label="Convite de brinde" className="rounded-2xl border-2 border-cerveja bg-card p-3.5">
      <div className="flex items-center gap-3">
        {convite.foto && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={miniaturaFoto(convite.foto, "feed")} alt="" className="foto-impressa h-14 w-18 shrink-0 -rotate-3 object-cover object-[50%_35%]" />
        )}
        <p className="min-w-0 text-[15px]/5">
          <b className="block font-display text-xl/6 font-extrabold tracking-tight wrap-anywhere">{convite.galera ? "Você na foto da galera?" : `Brindou com ${convite.nome}?`}</b>
          {pausado ? "Agora vai uma água! Depois dela você confirma." : `${convite.nome} marcou você. Confirme e ganhe 1 brinde.`}
        </p>
      </div>
      {erro && <p role="alert" className="mt-2 text-sm text-error">{erro}</p>}
      <div className="mt-3 flex gap-2">
        {pausado
          ? <Link href="/copo?tipo=agua" className={cn(buttonVariants({ size: "touch" }), "flex-1")}><Droplet aria-hidden="true" /> Brindar com água</Link>
          : <Button type="button" size="touch" className="flex-1" disabled={enviando} onClick={() => void responder(true)}>Confirmar</Button>}
        <Button type="button" size="touch" variant="ghost" disabled={enviando} onClick={() => void responder(false)}>Não fui eu</Button>
      </div>
    </section>
  );
}

/** Tela cheia da meta: aparece uma vez por aparelho para cada meta batida. */
function MetaBatida({ meta, batidaEm, foto }: { meta: number; batidaEm: string; foto?: string }) {
  const [aberta, setAberta] = useState(false);
  useEffect(() => {
    let vista: string | null = null;
    try { vista = localStorage.getItem(CHAVE_META); } catch {}
    if (vista !== batidaEm) queueMicrotask(() => setAberta(true));
  }, [batidaEm]);
  function fechar() {
    setAberta(false);
    try { localStorage.setItem(CHAVE_META, batidaEm); } catch {}
  }
  return (
    <Dialog open={aberta} onOpenChange={(abrir) => { if (!abrir) fechar(); }}>
      <DialogContent showCloseButton={false} className="flex h-dvh max-w-none flex-col gap-0 overflow-y-auto rounded-none bg-background px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1.75rem,env(safe-area-inset-bottom))] text-center ring-0 sm:h-auto sm:max-h-[calc(100dvh-2rem)] sm:max-w-md sm:rounded-3xl">
        <DialogClose aria-label="Fechar" className="-ml-2 grid size-11 shrink-0 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-ring"><X className="size-7" strokeWidth={2.4} aria-hidden="true" /></DialogClose>
        <Faiscas className="mx-auto mt-3 h-12 shrink-0 baixa:mt-0 baixa:h-8" />
        <DialogTitle className="mt-3 font-display text-primary">
          <span className="block text-[clamp(5rem,34vw,8.5rem)]/[0.9] baixa:text-[6rem]/[0.9] font-black tracking-tighter tabular-nums">{num(meta)}</span>
          <span className="mt-2 block text-[clamp(2.25rem,12vw,2.9rem)]/none font-black tracking-tight">brindes!</span>
        </DialogTitle>
        {foto && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={foto} alt="" className="foto-impressa mx-auto mt-6 h-[clamp(7rem,21dvh,11rem)] shrink-0 baixa:mt-4 baixa:h-[14dvh] w-[86%] rotate-3 object-cover object-[50%_35%] p-2" />
        )}
        <p className="mt-7 baixa:mt-5 font-display text-2xl font-extrabold tracking-tight">Todo mundo pra foto!</p>
        <p className="mt-1.5 text-[17px]/6 text-muted-foreground">A festa bateu a meta junta.<br />Quem aparecer ganha 1 brinde.</p>
        <div className="mt-auto pt-6 baixa:pt-3">
          <Link href="/copo?galera=1" onClick={fechar} className={cn(buttonVariants({ size: "action" }), "h-15 w-full text-[17px]")}><Camera className="size-5.5" aria-hidden="true" /> Tirar a foto da galera</Link>
        </div>
      </DialogContent>
    </Dialog>
  );
}
