"use client";

import { TEMA } from "@/lib/tema";
import { BarChart3, Camera, Images, Maximize, Minimize2, Pause, Play, Sparkles } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { AvatarPessoa } from "@/components/AvatarPessoa";
import { IconeReacao } from "@/components/IconesReacoes";
import { LogoChoppBi } from "@/components/IconesChopp";
import { Button } from "@/components/ui/button";
import { lerResposta, num } from "@/lib/cliente";
import { miniaturaFoto } from "@/lib/miniaturas";
import { REACOES } from "@/lib/reacoes";
import type { Dashboard, EventoFeed, FeedDados, ItemFeed } from "@/lib/stats";
import { useMovimentoReduzido } from "@/lib/useMovimentoReduzido";
import { cn } from "@/lib/utils";
import { Bolhas, TransicaoChopp, type FaseTransicao } from "./telao/efeitos";
import { avancarMural, MURAL_VAZIO, quadrosPara, resolverMural, type EstadoMural } from "./telao/mural";
import { PainelTelao, type ItemAoVivo } from "./telao/PainelTelao";

const CENAS = [
  { id: "painel", titulo: "Painel", icone: BarChart3, duracao: 30_000 },
  { id: "destaque", titulo: "Foto em destaque", icone: Camera, duracao: 10_000 },
  { id: "fotos", titulo: "Fotos do feed", icone: Images, duracao: 24_000 },
] as const;
type IdCena = (typeof CENAS)[number]["id"];

/** Tempo da cerveja subindo até cobrir a tela (a troca de tela acontece aí) e saindo por cima. */
const TEMPO_ENCHER = 1_000;
const TEMPO_ESVAZIAR = 900;
const PASSO_MURAL = 1_800;
const ATUALIZAR_FOTOS = 8_000;
const FOTOS_NO_RODIZIO = 24;
const DURACAO_AVISO = 6_500;

/** Chama `avancar` a cada `duracao` ms; recomeça a contagem quando `chave` muda e pausa com a aba escondida. */
function useRotacao(ativa: boolean, duracao: number, avancar: () => void, chave?: string) {
  const aoAvancar = useEffectEvent(avancar);
  useEffect(() => {
    if (!ativa) return;
    let timer: ReturnType<typeof setInterval>;
    function agendar() {
      clearInterval(timer);
      if (!document.hidden) timer = setInterval(() => aoAvancar(), duracao);
    }
    document.addEventListener("visibilitychange", agendar);
    agendar();
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", agendar);
    };
  }, [ativa, duracao, chave]);
}

/** Mantém a tela da TV/notebook acesa enquanto o telão estiver aberto (Screen Wake Lock). */
function useTelaAcesa() {
  useEffect(() => {
    let trava: { release: () => Promise<void> } | null = null;
    let ativo = true;
    async function pedir() {
      if (document.hidden || !("wakeLock" in navigator)) return;
      try {
        const nova = await (navigator as Navigator & { wakeLock: { request: (tipo: "screen") => Promise<{ release: () => Promise<void> }> } })
          .wakeLock.request("screen");
        if (ativo) trava = nova;
        else void nova.release();
      } catch {
        // Sem permissão ou bateria fraca: segue sem a trava.
      }
    }
    document.addEventListener("visibilitychange", pedir);
    void pedir();
    return () => {
      ativo = false;
      document.removeEventListener("visibilitychange", pedir);
      void trava?.release().catch(() => {});
    };
  }, []);
}

const OCIOSO_MS = 4_000;

/** Verdadeiro depois de alguns segundos sem mexer mouse, teclado ou toque. */
function useOcioso() {
  const [ocioso, setOcioso] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const mexeu = () => {
      setOcioso(false);
      clearTimeout(timer);
      timer = setTimeout(() => setOcioso(true), OCIOSO_MS);
    };
    const eventos = ["pointermove", "pointerdown", "keydown", "wheel"] as const;
    eventos.forEach((nome) => window.addEventListener(nome, mexeu, { passive: true }));
    timer = setTimeout(() => setOcioso(true), OCIOSO_MS);
    return () => {
      clearTimeout(timer);
      eventos.forEach((nome) => window.removeEventListener(nome, mexeu));
    };
  }, []);
  // Esconde o cursor parado no meio da TV.
  useEffect(() => {
    document.documentElement.classList.toggle("telao-ocioso", ocioso);
    return () => document.documentElement.classList.remove("telao-ocioso");
  }, [ocioso]);
  return ocioso;
}

export function ApresentacaoTelao({ children, dados, offline, sair, telaCheia }: {
  children: ReactNode;
  /** Presente enquanto a festa está rolando; sem ele (carregando ou encerrada) mostra `children`. */
  dados: Dashboard | null;
  offline: boolean;
  sair: () => void;
  telaCheia?: () => void;
}) {
  useTelaAcesa();
  const ocioso = useOcioso();
  const pronto = Boolean(dados);
  const reduzido = useMovimentoReduzido();
  const [emTelaCheia, setEmTelaCheia] = useState(true);
  useEffect(() => {
    const atualizar = () => setEmTelaCheia(Boolean(document.fullscreenElement) || !document.fullscreenEnabled);
    const quadro = setTimeout(atualizar, 0);
    document.addEventListener("fullscreenchange", atualizar);
    return () => {
      clearTimeout(quadro);
      document.removeEventListener("fullscreenchange", atualizar);
    };
  }, []);
  const [selecionada, setSelecionada] = useState<IdCena>("painel");
  const [transicao, setTransicao] = useState<{ para: IdCena; fase: FaseTransicao } | null>(null);
  const [pausada, setPausada] = useState(false);
  const { fotos, destaque, carregando, recados, eventos } = useFotosTelao(pronto);
  const cenas = destaque ? CENAS : CENAS.filter(({ id }) => id !== "destaque");
  const indice = selecionada === "destaque" && !destaque
    ? cenas.findIndex(({ id }) => id === "fotos")
    : cenas.findIndex(({ id }) => id === selecionada);
  const cena = pronto ? cenas[indice] : CENAS[0];

  function irPara(id: IdCena) {
    if (id === cena.id || transicao?.fase === "enche") return;
    if (reduzido) setSelecionada(id);
    else setTransicao({ para: id, fase: "enche" });
  }

  useEffect(() => {
    if (!transicao) return;
    const timer = setTimeout(() => {
      if (transicao.fase === "enche") {
        setSelecionada(transicao.para);
        setTransicao({ ...transicao, fase: "esvazia" });
      } else {
        setTransicao(null);
      }
    }, transicao.fase === "enche" ? TEMPO_ENCHER : TEMPO_ESVAZIAR);
    return () => clearTimeout(timer);
  }, [transicao]);

  const girando = pronto && !pausada && transicao?.fase !== "enche";
  useRotacao(girando, cena.duracao, () => irPara(cenas[(indice + 1) % cenas.length].id), cena.id);

  const tituloTransicao = transicao ? CENAS.find(({ id }) => id === transicao.para)!.titulo : "";

  return (
    <>
      <header className={cn("flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2", pronto ? "pb-[0.2em]" : "border-b border-border pb-2")}>
        <div className="flex items-center gap-2.5">
          <LogoChoppBi className="size-[2.4em] shrink-0" />
          <h1 className="font-display text-[1.6em] leading-none font-bold tracking-tight">{TEMA.nomeApp}</h1>
          {offline && <span role="status" className="text-xs font-medium text-error">Sem conexão</span>}
        </div>
        <div className={cn("flex flex-wrap items-center justify-end gap-2 transition-opacity duration-700 has-[:focus-visible]:opacity-100",
          pronto && ocioso && "opacity-0")}>
          {pronto && (
            <>
              <div role="group" aria-label="Telas do telão" className="flex flex-wrap gap-1 rounded-full border border-border bg-card p-1">
                {cenas.map(({ id, titulo, icone: Icone }) => {
                  const ativa = cena.id === id;
                  return (
                    <Button key={id} type="button" size="sm" variant="ghost"
                      aria-pressed={ativa}
                      className={cn("relative min-h-9 overflow-hidden rounded-full", ativa && "bg-cerveja/20 text-foreground")}
                      onClick={() => irPara(id)}>
                      <Icone aria-hidden="true" /> {titulo}
                      {/* quanto falta para a próxima tela */}
                      {ativa && girando && (
                        <span key={`${id}-${transicao?.fase ?? ""}`} aria-hidden="true"
                          className="telao-progresso absolute inset-x-3 bottom-0.5 h-0.5 rounded-full bg-primary"
                          style={{ "--duracao": `${cena.duracao}ms` } as React.CSSProperties} />
                      )}
                    </Button>
                  );
                })}
              </div>
              <Button type="button" variant="outline" size="icon" className="size-10 rounded-full"
                title={pausada ? "Retomar apresentação" : "Pausar apresentação"}
                aria-label={pausada ? "Retomar apresentação" : "Pausar apresentação"} onClick={() => setPausada((valor) => !valor)}>
                {pausada ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
              </Button>
            </>
          )}
          {telaCheia && !emTelaCheia && (
            <Button type="button" variant="outline" size="touch" className="rounded-full" onClick={telaCheia}>
              <Maximize aria-hidden="true" /> Tela cheia
            </Button>
          )}
          <Button type="button" variant="outline" size="touch" className="rounded-full" onClick={sair}>
            <Minimize2 aria-hidden="true" /> Sair do telão
          </Button>
        </div>
      </header>
      {dados ? (
        <div className="relative min-h-0 flex-1">
          {cena.id === "painel" && <PainelTelao dados={dados} aoVivo={montarAoVivo(dados.feed, recados, eventos)} pausado={pausada} />}
          {cena.id === "destaque" && destaque && <DestaqueTelao foto={destaque} />}
          {cena.id === "fotos" && <MuralFotos fotos={fotos} carregando={carregando} pausada={pausada} />}
        </div>
      ) : children}
      {dados && <AvisoNovoCopo feed={dados.feed} />}
      <TransicaoChopp fase={transicao?.fase ?? null} titulo={tituloTransicao} />
    </>
  );
}

function useFotosTelao(ativa: boolean) {
  const [feed, setFeed] = useState<{ fotos: ItemFeed[]; destaque: ItemFeed | null; recados: ItemFeed[]; eventos: EventoFeed[] }>(
    { fotos: [], destaque: null, recados: [], eventos: [] });
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    if (!ativa) return;
    const controle = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function carregar() {
      try {
        const resposta = await fetch("/api/feed", { cache: "no-store", signal: controle.signal });
        const { itens, fotoDestaque, eventos } = await lerResposta<FeedDados>(resposta);
        if (!controle.signal.aborted) {
          setFeed({
            fotos: itens.filter((item) => item.foto).slice(0, FOTOS_NO_RODIZIO),
            destaque: fotoDestaque ?? null,
            recados: itens.filter((item) => item.tipo === "mensagem").slice(0, 10),
            eventos: eventos ?? [],
          });
        }
      } catch {
        // Retém as últimas fotos recebidas durante uma falha temporária.
      } finally {
        if (!controle.signal.aborted) {
          setCarregando(false);
          timer = setTimeout(carregar, ATUALIZAR_FOTOS);
        }
      }
    }
    void carregar();
    return () => {
      controle.abort();
      clearTimeout(timer);
    };
  }, [ativa]);

  return { ...feed, carregando };
}

const ICONE_EVENTO: Record<EventoFeed["tipo"], string> = { primeiro: "🚀", podio: "🏆", "virada-time": "🔥", estoque: TEMA.emoji.estoque };
const ICONE_RECADO: Record<string, string> = { agua: "💧", drink: "🍹", foto: "📸" };

/** Junta viradas, marcos, copos e recados numa linha do tempo, do mais recente para o mais antigo. */
function montarAoVivo(copos: Dashboard["feed"], recados: ItemFeed[], eventos: EventoFeed[]): ItemAoVivo[] {
  const itens: ItemAoVivo[] = [
    ...eventos.map((e) => ({ id: `evento-${e.id}`, icone: ICONE_EVENTO[e.tipo] ?? "📣", texto: e.texto, criadoEm: e.criadoEm, destaque: true })),
    ...copos.map((c) => ({
      id: `copo-${c.id}`, icone: TEMA.emoji.copo, nome: c.nome, foto: c.foto, criadoEm: c.criadoEm,
      texto: `${c.nome} pegou o ${num(c.n)}º copo`,
    })),
    ...recados.flatMap((r) => {
      if (r.tipo !== "mensagem") return [];
      const tipo = r.tipoPublicacao ?? "";
      const texto = tipo === "agua" ? `${r.nome} se hidratou com um copo de água`
        : tipo === "drink" ? `${r.nome} pegou um drink`
        : r.texto ? `${r.nome}: “${r.texto}”`
        : `${r.nome} postou uma foto`;
      return [{ id: `recado-${r.id}`, icone: ICONE_RECADO[tipo] ?? (r.foto ? "📸" : "💬"), nome: r.nome, foto: r.avatar, criadoEm: r.criadoEm, texto }];
    }),
  ];
  return itens.sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)).slice(0, 12);
}

const legendaDe = (foto: ItemFeed) => (foto.tipo === "copo" ? foto.legenda : foto.texto);

function ReacoesFoto({ foto, ignorar, className }: { foto: ItemFeed; ignorar?: string; className?: string }) {
  const reacoes = REACOES.filter(({ tipo }) => (foto.contagens[tipo] ?? 0) > 0 && tipo !== ignorar);
  if (!reacoes.length) return null;
  return (
    <ul aria-label="Reações à foto" className={cn("flex flex-wrap gap-[0.5em]", className)}>
      {reacoes.map(({ tipo, label }) => (
        <li key={tipo} className="flex items-center gap-[0.4em] rounded-full bg-white/90 px-[0.8em] py-[0.3em] text-[1.05em] font-medium text-tinta tabular-nums">
          <IconeReacao tipo={tipo} className="size-[1.4em]" /> {label} <strong>{num(foto.contagens[tipo])}</strong>
        </li>
      ))}
    </ul>
  );
}

/** Layout do mural conforme quantas fotos pequenas existem. */
function gradeMural(quadros: number) {
  if (quadros === 0) return "grid-cols-1 grid-rows-1";
  if (quadros <= 2) return "grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] grid-rows-2";
  if (quadros <= 4) return "grid-cols-[minmax(0,1.5fr)_repeat(2,minmax(0,1fr))] grid-rows-2";
  return "grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))] grid-rows-2";
}

function MuralFotos({ fotos, carregando, pausada }: { fotos: ItemFeed[]; carregando: boolean; pausada: boolean }) {
  const [estado, setEstado] = useState<EstadoMural>(MURAL_VAZIO);
  const ids = fotos.map((f) => f.id);
  const porId = new Map(fotos.map((f) => [f.id, f]));
  const { principal, quadros } = resolverMural(estado, ids);
  useRotacao(!pausada && fotos.length > 1, PASSO_MURAL, () => setEstado((atual) => avancarMural(atual, ids)));

  const foto = principal ? porId.get(principal) : undefined;
  if (!foto?.foto) {
    return (
      <section aria-labelledby="fotos-telao" className="telao-cerveja relative grid h-full place-items-center overflow-hidden rounded-[1.4em] text-tinta">
        <Bolhas />
        <div className="relative text-center">
          <Images aria-hidden="true" className="mx-auto size-[6em]" />
          <h2 id="fotos-telao" className="mt-[0.4em] font-display text-[3em] font-bold">Fotos do feed</h2>
          <p className="text-[1.6em]">{carregando ? "Carregando fotos…" : "Poste uma foto no feed e ela aparece aqui!"}</p>
        </div>
      </section>
    );
  }

  const legenda = legendaDe(foto);
  const qtd = quadrosPara(ids.length);
  return (
    <section aria-labelledby="fotos-telao" className={cn("grid h-full gap-[0.8em]", gradeMural(qtd))}>
      <h2 id="fotos-telao" className="sr-only">Fotos do feed</h2>
      <figure className={cn("relative min-h-0 overflow-hidden rounded-[1.4em] bg-tinta", qtd > 0 && "row-span-2")}>
        <div key={foto.id} className="absolute inset-0 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-700">
          {/* fundo desfocado da própria foto: preenche as sobras sem cortar o rosto */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={miniaturaFoto(foto.foto, "feed")} alt="" aria-hidden="true" className="absolute inset-0 size-full scale-110 object-cover opacity-60 blur-2xl" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={foto.foto} alt={`Foto publicada por ${foto.nome}`} className="telao-ken-burns absolute inset-0 size-full object-contain" />
        </div>
        {estado.nova === foto.id && (
          <p className="telao-pulso absolute top-[1em] left-[1em] flex items-center gap-[0.4em] rounded-full bg-cerveja px-[0.9em] py-[0.35em] text-[1.3em] font-bold text-tinta shadow-lg">
            <Sparkles aria-hidden="true" className="size-[1.1em]" /> Nova foto!
          </p>
        )}
        <figcaption key={`legenda-${foto.id}`} className="telao-entra absolute inset-x-0 bottom-0 space-y-[0.5em] bg-gradient-to-t from-black/85 via-black/55 to-transparent p-[1.4em] pt-[4em] text-white">
          <div className="flex items-center gap-[0.7em]">
            <AvatarPessoa foto={foto.avatar} nome={foto.nome} className="size-[3em] ring-2 ring-white/80" classNameIniciais="bg-secondary text-[1em] font-bold text-foreground" />
            <div className="min-w-0">
              <p className="truncate font-display text-[2em] leading-tight font-bold">{foto.nome}</p>
              {foto.area && <p className="truncate text-[1.1em] text-white/80">{foto.area}</p>}
            </div>
          </div>
          {legenda && <p className="line-clamp-2 text-[1.4em] font-medium">{legenda}</p>}
          <ReacoesFoto foto={foto} />
        </figcaption>
      </figure>
      {quadros.map((id, vaga) => {
        const item = porId.get(id);
        if (!item?.foto) return <div key={vaga} />;
        const total = Object.values(item.contagens).reduce((soma, n) => soma + n, 0);
        return (
          <figure key={vaga} className="relative min-h-0 overflow-hidden rounded-[1.1em] bg-tinta">
            <div key={item.id} className="telao-vira absolute inset-0" style={{ animationDelay: `${vaga * 70}ms` }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={miniaturaFoto(item.foto, "feed")} alt={`Foto publicada por ${item.nome}`} className="size-full object-cover" />
              <figcaption className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-[0.4em] bg-gradient-to-t from-black/80 to-transparent p-[0.7em] pt-[2em] text-white">
                <span className="truncate text-[1.05em] font-semibold">{item.nome}</span>
                {total > 0 && <span className="shrink-0 rounded-full bg-white/90 px-[0.5em] text-[0.9em] font-bold text-tinta tabular-nums">♥ {num(total)}</span>}
              </figcaption>
            </div>
          </figure>
        );
      })}
    </section>
  );
}

function DestaqueTelao({ foto }: { foto: ItemFeed }) {
  const votos = foto.contagens["foto-capa"] ?? 0;
  const legenda = legendaDe(foto);
  return (
    <section aria-labelledby="destaque-telao" className="relative grid h-full grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] overflow-hidden rounded-[1.4em] bg-tinta text-white">
      {foto.foto && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={miniaturaFoto(foto.foto, "feed")} alt="" aria-hidden="true" className="absolute inset-0 size-full scale-110 object-cover opacity-45 blur-3xl" />
      )}
      <div className="relative flex h-full min-h-0 items-center justify-center p-[1.5em]">
        {foto.foto && (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={foto.id} src={foto.foto} alt={`Foto publicada por ${foto.nome}`}
            className="telao-entra max-h-full max-w-full rounded-[1.2em] object-contain shadow-[0_2em_4em_-1em_rgba(0,0,0,0.6)] ring-[0.35em] ring-cerveja" />
        )}
      </div>
      <div className="telao-entra relative flex min-w-0 flex-col justify-center gap-[1em] p-[2.5em]" style={{ animationDelay: "200ms" }}>
        <h2 id="destaque-telao" className="flex items-center gap-[0.4em] text-[1.6em] font-bold text-cerveja">
          <IconeReacao tipo="foto-capa" className="size-[1.6em]" /> Foto em destaque
        </h2>
        <div>
          <p className="wrap-anywhere font-display text-[4em] leading-[1.02] font-bold tracking-tight">{foto.nome}</p>
          {foto.area && <p className="text-[1.4em] text-white/75">{foto.area}</p>}
        </div>
        {legenda && <p className="text-[1.6em] text-white/90">{legenda}</p>}
        <p className="telao-pulso w-fit rounded-full bg-cerveja px-[1em] py-[0.45em] text-[1.4em] font-bold text-tinta">
          {num(votos)} {votos === 1 ? "voto" : "votos"} em Foto de capa!
        </p>
        <ReacoesFoto foto={foto} ignorar="foto-capa" />
      </div>
    </section>
  );
}

/** Quando alguém registra um copo, aparece um aviso no canto da TV com a selfie. */
function AvisoNovoCopo({ feed }: { feed: Dashboard["feed"] }) {
  const id = feed[0]?.id ?? null;
  const ultimo = useEffectEvent(() => feed[0] ?? null);
  const conhecido = useRef<string | null | undefined>(undefined);
  const [aviso, setAviso] = useState<Dashboard["feed"][number] | null>(null);
  useEffect(() => {
    // O primeiro valor é o que já existia ao abrir o telão: só avisa o que chegar depois.
    const anterior = conhecido.current;
    conhecido.current = id;
    if (anterior === undefined || anterior === id || !id) return;
    const item = ultimo();
    const mostrar = setTimeout(() => setAviso(item), 0);
    const esconder = setTimeout(() => setAviso((atual) => (atual?.id === item?.id ? null : atual)), DURACAO_AVISO);
    return () => {
      clearTimeout(mostrar);
      clearTimeout(esconder);
    };
  }, [id]);
  if (!aviso) return null;
  return (
    <div role="status" key={aviso.id}
      className="telao-aviso fixed right-[1.4em] bottom-[4.4em] z-[70] flex max-w-[24em] text-[1.25em] items-center gap-[0.9em] overflow-hidden rounded-[1.2em] border-2 border-cerveja bg-card p-[0.8em] pr-[1.4em] shadow-[0_1em_2.5em_-0.6em_rgba(90,45,0,0.45)]">
      <AvatarPessoa foto={aviso.foto} nome={aviso.nome} className="size-[4em] ring-[0.2em] ring-cerveja" classNameIniciais="bg-secondary text-[1.2em] font-bold text-foreground" />
      <div className="min-w-0">
        <p className="text-[1em] font-semibold text-primary">Saúde! {TEMA.emoji.brinde}</p>
        <p className="truncate font-display text-[1.5em] leading-tight font-bold">{aviso.nome}</p>
        <p className="text-[1.05em] text-muted-foreground">pegou o {num(aviso.n)}º copo{aviso.area ? ` · ${aviso.area}` : ""}</p>
      </div>
    </div>
  );
}
