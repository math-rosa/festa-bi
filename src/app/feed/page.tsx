"use client";

import { TEMA } from "@/lib/tema";
import { ArrowUp, Camera, CircleAlert, Gauge, MessageSquare, Repeat2, Send, SmilePlus, Trash2, Trophy, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { BarraInferior } from "@/components/BarraInferior";
import { AvisoRetrospectiva } from "@/components/AvisoRetrospectiva";
import { IconeBebida, IconeCopos, LogoChoppBi } from "@/components/IconesChopp";
import { IconeReacao } from "@/components/IconesReacoes";
import { LinkPerfil } from "@/components/LinkPerfil";
import { NavegacaoEvento } from "@/components/NavegacaoEvento";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { AspectRatio } from "@/components/ui/aspect-ratio";
import { AvatarPessoa } from "@/components/AvatarPessoa";
import { miniaturaFoto } from "@/lib/miniaturas";
import { useRascunhoFoto } from "@/lib/rascunho-foto";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { comprimirFoto, ErroResposta, hora, idEnvio, lerResposta, lerToken, num, publicarMomento, useToken } from "@/lib/cliente";
import { REACOES, ROTULOS_REACAO } from "@/lib/reacoes";
import type { EventoFeed, FeedDados, ItemFeed } from "@/lib/stats";
import { TIPOS_PUBLICACAO, type AlvoReacao, type TipoReacao } from "@/lib/types";
import { cn } from "@/lib/utils";

const ATUALIZAR_MS = 8000;

/** O que o próprio participante pode excluir: a selfie de um copo (o copo continua contando) ou uma mensagem sua. */
export type PedidoExclusao = { tipo: "foto-copo" | "mensagem"; id: string; titulo: string; descricao: string };

export default function FeedPage() {
  const [dados, setDados] = useState<FeedDados | null>(null);
  const [pendentes, setPendentes] = useState<FeedDados | null>(null);
  const [offline, setOffline] = useState(false);
  const [semConvite, setSemConvite] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [texto, setTexto] = useState("");
  const [preparandoFoto, setPreparandoFoto] = useState(false);
  const entradaFoto = useRef<HTMLInputElement>(null);
  const [enviandoMsg, setEnviandoMsg] = useState(false);
  const [erroAcao, setErroAcao] = useState("");
  const [popId, setPopId] = useState<string | null>(null);
  const [exclusao, setExclusao] = useState<PedidoExclusao | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const envioRef = useRef(false);
  const dadosRef = useRef<FeedDados | null>(null);
  const token = useToken();

  const restaurarRascunho = useCallback(({ texto }: { texto: string }) => setTexto(texto), []);
  const rascunho = useRascunhoFoto("feed", token, restaurarRascunho);
  const fotoFeed = rascunho.foto;

  async function escolherFoto(evento: ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!arquivo || envioRef.current || preparandoFoto) return;
    setPreparandoFoto(true);
    setErroAcao("");
    try {
      const comprimida = await comprimirFoto(arquivo);
      await rascunho.guardar({ ...comprimida, envio: idEnvio(), tipo: "foto", texto });
    } catch {
      setErroAcao("Não foi possível abrir a foto. Escolha outra imagem.");
    } finally {
      setPreparandoFoto(false);
    }
  }

  useEffect(() => {
    dadosRef.current = dados;
  }, [dados]);

  const carregar = useCallback(async (signal?: AbortSignal) => {
    const tokenAtual = lerToken();
    const resposta = await fetch("/api/feed", {
      cache: "no-store",
      headers: tokenAtual ? { "x-token": tokenAtual } : undefined,
      signal,
    });
    return lerResposta<FeedDados>(resposta);
  }, []);

  useEffect(() => {
    const controle = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let buscando = false;
    let bloqueado = false;
    async function buscar() {
      if (document.hidden || buscando || bloqueado || controle.signal.aborted) return;
      buscando = true;
      try {
        const feed = await carregar(controle.signal);
        if (!controle.signal.aborted) {
          const atual = dadosRef.current;
          const rolado = typeof window !== "undefined" && window.scrollY > 220;
          const mudouTopo =
            atual &&
            (feed.itens[0]?.id !== atual.itens[0]?.id || feed.itens.length > atual.itens.length);
          if (!feed.encerradaEm && rolado && mudouTopo) {
            setPendentes(feed);
          } else {
            setDados(feed);
            setPendentes(null);
          }
          setOffline(false);
          setSemConvite(false);
        }
      } catch (erro) {
        if (controle.signal.aborted) return;
        if (erro instanceof ErroResposta && erro.status === 403) {
          bloqueado = true;
          setSemConvite(true);
          setDados(null);
          setPendentes(null);
          setOffline(false);
        } else {
          setOffline(true);
        }
      } finally {
        buscando = false;
        if (!controle.signal.aborted && !document.hidden && !bloqueado) timer = setTimeout(buscar, ATUALIZAR_MS);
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
  }, [carregar, tentativa, token]);

  function verNovos() {
    if (!pendentes) return;
    setDados(pendentes);
    setPendentes(null);
    const reduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduzido ? "auto" : "smooth" });
  }

  async function enviarMensagem(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const tokenAtual = lerToken();
    if (!tokenAtual || envioRef.current || preparandoFoto || rascunho.guardando) return;
    const limpa = texto.trim();
    if (!limpa && !fotoFeed) return;

    envioRef.current = true;
    setEnviandoMsg(true);
    setErroAcao("");
    try {
      const resposta = fotoFeed ? await publicarMomento(tokenAtual, fotoFeed.envio, "foto", limpa, fotoFeed.blob) : await fetch("/api/feed/mensagens", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-token": tokenAtual,
        },
        body: JSON.stringify({ texto: limpa }),
      });
      await lerResposta(resposta);
      setTexto("");
      await rascunho.limpar(true);
      const atualizado = await carregar();
      setDados(atualizado);
    } catch (erro) {
      setErroAcao(
        erro instanceof TypeError
          ? "Confira sua conexão para publicar no feed."
          : (erro as Error).message,
      );
    } finally {
      envioRef.current = false;
      setEnviandoMsg(false);
    }
  }

  async function enviarComentario(alvoTipo: AlvoReacao, alvoId: string, comentarioTexto: string) {
    const tokenAtual = lerToken();
    if (!tokenAtual) {
      setErroAcao("Cadastre-se primeiro para comentar no feed.");
      return false;
    }
    const resposta = await fetch("/api/feed/mensagens", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-token": tokenAtual,
      },
      body: JSON.stringify({ texto: comentarioTexto, ...(alvoTipo === "copo" ? { copoId: alvoId } : { mensagemId: alvoId }) }),
    });
    await lerResposta(resposta);
    const atualizado = await carregar();
    setDados(atualizado);
    return true;
  }

  async function confirmarExclusao() {
    const tokenAtual = lerToken();
    if (!exclusao || !tokenAtual || excluindo) return;
    const pedido = exclusao;
    setExcluindo(true);
    setErroAcao("");
    try {
      const rota = pedido.tipo === "foto-copo" ? "/api/copos" : "/api/feed/mensagens";
      const resposta = await fetch(`${rota}?id=${encodeURIComponent(pedido.id)}`, { method: "DELETE", headers: { "x-token": tokenAtual } });
      await lerResposta(resposta);
      setExclusao(null);
      setDados(await carregar());
      setPendentes(null);
    } catch (erro) {
      setExclusao(null);
      setErroAcao(erro instanceof TypeError ? "Confira sua conexão e tente excluir de novo." : (erro as Error).message);
    } finally {
      setExcluindo(false);
    }
  }

  async function alternarReacao(alvoTipo: AlvoReacao, alvoId: string, emoji: TipoReacao) {
    const tokenAtual = lerToken();
    if (!tokenAtual) {
      setErroAcao("Cadastre-se primeiro para reagir com emoticons.");
      return;
    }

    setErroAcao("");
    const chavePop = `${alvoTipo}:${alvoId}:${emoji}`;
    setPopId(chavePop);
    setTimeout(() => setPopId((atual) => (atual === chavePop ? null : atual)), 320);

    const snapshot = dados;
    if (dados) {
      setDados({
        ...dados,
        itens: dados.itens.map((item) => {
          if (item.tipo !== alvoTipo || item.id !== alvoId) return item;
          const jaAtivo = item.minhasReacoes.includes(emoji);
          const contagens = {
            ...item.contagens,
            [emoji]: Math.max(0, item.contagens[emoji] + (jaAtivo ? -1 : 1)),
          };
          const minhasReacoes = jaAtivo
            ? item.minhasReacoes.filter((e) => e !== emoji)
            : [...item.minhasReacoes, emoji];
          return { ...item, contagens, minhasReacoes };
        }),
      });
    }

    try {
      const resposta = await fetch("/api/feed/reacoes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-token": tokenAtual,
        },
        body: JSON.stringify({ alvoTipo, alvoId, emoji }),
      });
      const resultado = await lerResposta<{
        ativo: boolean;
        contagens: Record<TipoReacao, number>;
        minhasReacoes: TipoReacao[];
      }>(resposta);
      setDados((atual) =>
        atual
          ? {
              ...atual,
              itens: atual.itens.map((item) =>
                item.tipo === alvoTipo && item.id === alvoId
                  ? {
                      ...item,
                      contagens: resultado.contagens,
                      minhasReacoes: resultado.minhasReacoes,
                    }
                  : item,
              ),
            }
          : atual,
      );
    } catch (erro) {
      if (snapshot) setDados(snapshot);
      setErroAcao(
        erro instanceof TypeError
          ? "Não foi possível registrar sua reação agora."
          : (erro as Error).message,
      );
    }
  }

  const primeiraFoto = dados?.itens.find((item) => item.foto)?.id;
  const linhas: ({ tipo: "item"; item: ItemFeed } | { tipo: "evento"; evento: EventoFeed })[] = dados
    ? [
        ...dados.itens.map((item) => ({ tipo: "item" as const, item })),
        ...(dados.eventos ?? []).map((evento) => ({ tipo: "evento" as const, evento })),
      ].sort((a, b) =>
        Date.parse(b.tipo === "item" ? b.item.criadoEm : b.evento.criadoEm) - Date.parse(a.tipo === "item" ? a.item.criadoEm : a.evento.criadoEm) ||
        // No mesmo instante, o evento (ex.: virada) aparece acima do copo que o provocou.
        (a.tipo === "evento" ? -1 : 0) + (b.tipo === "evento" ? 1 : 0))
    : [];
  return (
    <main className="mx-auto w-full max-w-[820px] space-y-4 px-4 pt-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:px-6 lg:pb-8">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-border pb-3">
        <div className="flex min-w-0 items-center gap-3">
          <LogoChoppBi className="size-10 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-[clamp(1.25rem,4vw,1.65rem)] leading-tight font-bold tracking-tight">
              Feed da festa
            </h1>
            {offline && <span role="status" className="text-xs font-medium text-error sm:text-sm">Sem conexão</span>}
          </div>
        </div>

        <div className="hidden items-center gap-2 lg:flex">
          <NavegacaoEvento atual="feed" />
          {token && !dados?.encerradaEm && (
            <Link href="/copo" className={buttonVariants({ size: "touch" })}>
              <Camera className="size-4" aria-hidden="true" /> Registrar copo
            </Link>
          )}
        </div>
        <LinkPerfil />
      </header>

      {/* Composer compacto de 1 linha */}
      {dados?.encerradaEm ? <AvisoRetrospectiva /> : token ? (
        <Card className="border border-border ring-0 [--card-spacing:--spacing(2.5)]">
          <CardContent>
            <form
              onSubmit={enviarMensagem}
              aria-label="Enviar mensagem no feed"
              className="space-y-1.5"
              aria-busy={enviandoMsg || preparandoFoto}
            >
              <input ref={entradaFoto} type="file" accept="image/*" hidden onChange={escolherFoto} />
              {fotoFeed && (
                <div className="relative w-fit max-w-full">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={fotoFeed.url} alt="Prévia da foto para o feed" className="max-h-44 rounded-lg object-contain" />
                  <Button type="button" variant="secondary" size="touch" className="absolute right-1 top-1"
                    aria-label="Remover foto" disabled={enviandoMsg || preparandoFoto} onClick={() => void rascunho.limpar()}>
                    <X aria-hidden="true" />
                  </Button>
                </div>
              )}
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="icon" disabled={enviandoMsg || preparandoFoto || rascunho.guardando}
                  aria-label={fotoFeed ? "Trocar foto" : "Adicionar foto"} title={fotoFeed ? "Trocar foto" : "Adicionar foto"}
                  className="size-11 shrink-0 rounded-full text-primary"
                  onClick={() => entradaFoto.current?.click()}>
                  {preparandoFoto ? <Spinner aria-hidden="true" /> : <Camera className="size-5" aria-hidden="true" />}
                </Button>
                <Input
                  id="mensagem-feed"
                  aria-label="Mande um recado para a festa"
                  value={texto}
                  onChange={(e) => {
                    setTexto(e.target.value);
                    void rascunho.atualizar("foto", e.target.value);
                  }}
                  maxLength={240}
                  placeholder={fotoFeed ? "Legenda opcional…" : "Mande um recado…"}
                  className="h-11 min-w-0 flex-1 bg-background px-3 text-base md:text-base"
                  disabled={enviandoMsg || preparandoFoto || rascunho.guardando}
                />
                <Button
                  type="submit"
                  size="touch"
                  aria-label="Enviar"
                  disabled={enviandoMsg || preparandoFoto || rascunho.guardando || (!texto.trim() && !fotoFeed)}
                  className="shrink-0"
                >
                  {enviandoMsg ? <Spinner aria-hidden="true" /> : <Send className="size-4" aria-hidden="true" />}
                  <span className="hidden sm:inline">Enviar</span>
                </Button>
              </div>
              {preparandoFoto && <p role="status" className="text-xs text-muted-foreground">Preparando foto…</p>}
              {fotoFeed && !rascunho.falha && !preparandoFoto && <p className="text-xs text-muted-foreground">Rascunho salvo neste aparelho.</p>}
              {texto.length > 180 && (
                <p className="text-right text-xs text-muted-foreground tabular-nums">
                  {texto.length}/240
                </p>
              )}
            </form>
          </CardContent>
        </Card>
      ) : (
        token === null && (
          <Card className="border border-border ring-0 [--card-spacing:--spacing(3)]">
            <CardContent className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                Entre com seu nome e área para mandar mensagens, reagir com emoticons e postar selfies.
              </p>
              <Link href="/?destino=/feed" className={buttonVariants({ size: "touch" })}>
                Fazer cadastro
              </Link>
            </CardContent>
          </Card>
        )
      )}

      {dados?.encerradaEm && fotoFeed && (
        <Button type="button" variant="outline" onClick={() => void rascunho.limpar()}>Descartar foto do rascunho</Button>
      )}
      {rascunho.falha && <p role="alert" className="text-sm text-destructive">{rascunho.falha}</p>}
      {erroAcao && (
        <Alert variant="destructive" className="p-3">
          <CircleAlert aria-hidden="true" />
          <AlertDescription>{erroAcao}</AlertDescription>
        </Alert>
      )}

      {/* Lista do Feed */}
      {dados ? (
        dados.itens.length ? (
          <ul className="space-y-3.5">
            {linhas.map((linha) => linha.tipo === "evento" ? (
              <li key={`evento-${linha.evento.id}`}>
                <CardEventoFeed evento={linha.evento} />
              </li>
            ) : (
              <li key={`${linha.item.tipo}-${linha.item.id}`}>
                <CardItemFeed
                  item={linha.item}
                  fotoPrioritaria={linha.item.id === primeiraFoto}
                  podeInteragir={Boolean(token && !dados.encerradaEm)}
                  popId={popId}
                  aoReagir={alternarReacao}
                  aoComentar={enviarComentario}
                  meuId={token ? dados.meuId : null}
                  aoPedirExclusao={setExclusao}
                />
              </li>
            ))}
          </ul>
        ) : (
          <Empty className="min-h-56 border border-border bg-card">
            <EmptyHeader>
              <h2 className="text-lg font-semibold">Nada por aqui ainda</h2>
              <EmptyDescription>
                Registre o primeiro copo ou mande um recado.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )
      ) : semConvite ? (
        <Alert className="p-4">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Acesse pelo convite</AlertTitle>
          <AlertDescription>Abra o link enviado pela organização para ver o feed.</AlertDescription>
        </Alert>
      ) : offline ? (
        <Alert variant="destructive" className="p-4">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Não foi possível carregar o feed</AlertTitle>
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
        <div role="status" aria-label="Carregando feed" className="space-y-3">
          <Skeleton className="h-32 motion-reduce:animate-none" />
          <Skeleton className="h-44 motion-reduce:animate-none" />
        </div>
      )}


      {pendentes && (
        <div className="fixed inset-x-0 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-20 flex justify-center px-4 lg:bottom-6">
          <Button
            type="button"
            size="touch"
            onClick={verNovos}
            className="rounded-full shadow-lg"
          >
            <ArrowUp className="size-4" aria-hidden="true" /> Novos registros
          </Button>
        </div>
      )}

      <AlertDialog open={exclusao !== null} onOpenChange={(aberto) => { if (!aberto && !excluindo) setExclusao(null); }}>
        <AlertDialogContent className="w-[calc(100%-2rem)] motion-reduce:animate-none">
          <AlertDialogHeader>
            <AlertDialogTitle>{exclusao?.titulo}</AlertDialogTitle>
            <AlertDialogDescription>{exclusao?.descricao}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel size="touch" disabled={excluindo}>Cancelar</AlertDialogCancel>
            <AlertDialogAction size="touch" variant="destructive" disabled={excluindo} onClick={() => void confirmarExclusao()}>
              {excluindo && <Spinner aria-hidden="true" />} Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <BarraInferior atual="feed" />
    </main>
  );
}


const ICONES_EVENTO = { primeiro: IconeBebida, estoque: Gauge, "virada-time": Repeat2, podio: Trophy } as const;

/** Narração automática da festa (primeiro copo, marcos do barril e viradas no ranking). */
function CardEventoFeed({ evento }: { evento: EventoFeed }) {
  const Icone = ICONES_EVENTO[evento.tipo];
  return (
    <article aria-label="Narração da festa" className="flex items-center gap-3 rounded-xl border border-dashed border-cerveja/70 bg-cerveja/10 px-3.5 py-2.5">
      <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-cerveja/30 text-primary">
        <Icone className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold tracking-wide text-primary uppercase">{TEMA.nomeApp} informa</p>
        <p className="wrap-anywhere text-sm/5 font-semibold">{evento.texto}</p>
      </div>
      <time dateTime={evento.criadoEm} className="shrink-0 text-xs text-muted-foreground tabular-nums">{hora(evento.criadoEm)}</time>
    </article>
  );
}

function dataHora(iso: string) {
  const data = new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  return `${data} · ${hora(iso)}`;
}

function CardItemFeed({
  item,
  fotoPrioritaria,
  podeInteragir,
  arquivado = false,
  popId,
  aoReagir,
  aoComentar,
  meuId = null,
  aoPedirExclusao,
}: {
  meuId?: string | null;
  aoPedirExclusao?: (pedido: PedidoExclusao) => void;
  item: ItemFeed;
  fotoPrioritaria: boolean;
  podeInteragir: boolean;
  /** Post do arquivo de testes: mostra a data e as reações sem botões. */
  arquivado?: boolean;
  popId: string | null;
  aoReagir: (alvoTipo: AlvoReacao, alvoId: string, emoji: TipoReacao) => Promise<void>;
  aoComentar: (alvoTipo: AlvoReacao, alvoId: string, texto: string) => Promise<boolean>;
}) {
  const [comentando, setComentando] = useState(false);
  const [comentario, setComentario] = useState("");
  const [enviandoComent, setEnviandoComent] = useState(false);
  const [erroComent, setErroComent] = useState("");

  async function enviarComent(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (enviandoComent) return;
    const limpo = comentario.trim();
    if (!limpo) return;
    setEnviandoComent(true);
    setErroComent("");
    try {
      const ok = await aoComentar(item.tipo, item.id, limpo);
      if (ok) {
        setComentario("");
        setComentando(false);
      }
    } catch (erro) {
      setErroComent(
        erro instanceof TypeError ? "Confira sua conexão para comentar." : (erro as Error).message,
      );
    } finally {
      setEnviandoComent(false);
    }
  }

  const meu = !arquivado && meuId !== null && item.participanteId === meuId;
  const pedidoExclusao: PedidoExclusao | null = !meu ? null : item.tipo === "copo"
    ? item.foto
      ? { tipo: "foto-copo", id: item.id, titulo: "Excluir minha foto?", descricao: `A selfie do copo #${num(item.n)} sai do feed, do painel e da linha do tempo. O copo continua contando no ranking e no estoque.` }
      : null
    : {
        tipo: "mensagem", id: item.id,
        titulo: item.tipoPublicacao ? "Excluir minha publicação?" : "Excluir meu recado?",
        descricao: item.foto ? "A publicação e a foto saem do feed de forma definitiva." : "A publicação sai do feed de forma definitiva.",
      };

  const comentarios = item.comentarios ?? [];
  const textoItem = item.tipo === "copo" ? item.legenda : item.texto;
  const rotuloAlvo = item.tipo === "copo" ? `no copo de ${item.nome}` : item.tipoPublicacao ? `na publicação de ${item.nome}` : `no recado de ${item.nome}`;
  const autor = (
    <>
      <AvatarPessoa foto={item.avatar} nome={item.nome} className="size-10" classNameIniciais="bg-secondary text-xs font-semibold text-foreground" />
      <div className="min-w-0">
        <p className="truncate text-[15px] font-semibold leading-tight">{item.nome}</p>
        <p className="truncate text-xs text-muted-foreground">
          {item.area}
          <span aria-hidden="true"> · </span>
          <time dateTime={item.criadoEm} className="tabular-nums">{arquivado ? dataHora(item.criadoEm) : hora(item.criadoEm)}</time>
        </p>
      </div>
    </>
  );

  return (
    <Card
      className={cn(
        "min-w-0 gap-3 border border-border ring-0 [--card-spacing:--spacing(3.5)] sm:[--card-spacing:--spacing(4)]",
        item.tipo === "mensagem" && "border-l-2 border-l-primary/80",
      )}
    >
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        {item.temSelfies && !arquivado ? (
          <Link href={`/linha-do-tempo#participante-${item.participanteId}`}
            aria-label={`Ver selfies de ${item.nome}`}
            className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-md hover:underline focus-visible:outline-2 focus-visible:outline-ring">
            {autor}
          </Link>
        ) : <div className="flex min-w-0 items-center gap-2.5">{autor}</div>}

        <div className="flex shrink-0 items-center gap-1 text-xs tabular-nums">
          <span
            className={cn(
              "rounded-full border px-2 py-0.5 font-medium whitespace-nowrap",
              item.tipo === "copo"
                ? "border-cerveja/63 bg-cerveja/16 text-primary"
                : "border-border bg-secondary text-foreground",
            )}
          >
            {item.tipo === "copo" ? `Copo #${num(item.n)}` : item.tipoPublicacao === "foto" ? "Foto" : item.tipoPublicacao ? TIPOS_PUBLICACAO[item.tipoPublicacao] : "Recado"}
          </span>
          {pedidoExclusao && aoPedirExclusao && (
            <Button type="button" size="icon" variant="ghost" aria-label={pedidoExclusao.titulo.replace("?", "")}
              className="-mr-2 size-11 text-muted-foreground hover:text-error" onClick={() => aoPedirExclusao(pedidoExclusao)}>
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {item.foto ? (
          <div className="mx-auto w-full max-w-sm">
            <Dialog>
              <DialogTrigger
                render={<button type="button" />}
                aria-label={item.tipo === "copo" ? `Ampliar selfie de ${item.nome}, copo ${item.n}` : `Ampliar foto de ${item.nome}`}
                className="block w-full rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <AspectRatio ratio={item.tipo === "copo" ? 3 / 4 : 4 / 5} className="overflow-hidden rounded-xl border border-border bg-background">
                  {item.tipo !== "copo" && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={miniaturaFoto(item.foto, "feed")} alt="" aria-hidden="true" loading="lazy" decoding="async"
                      className="absolute inset-0 size-full scale-110 object-cover opacity-60 blur-xl" />
                  )}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={miniaturaFoto(item.foto, "feed")}
                    alt={item.tipo === "copo" ? `Selfie de ${item.nome}, copo ${item.n}` : `Foto de ${item.nome}`}
                    loading={fotoPrioritaria ? "eager" : "lazy"}
                    fetchPriority={fotoPrioritaria ? "high" : undefined}
                    decoding="async"
                    className={cn("absolute inset-0 size-full", item.tipo === "copo" ? "object-cover" : "object-contain")}
                  />
                </AspectRatio>
              </DialogTrigger>
              <DialogContent
                closeLabel="Fechar foto"
                className="gap-2 pt-12 data-open:duration-180 data-closed:duration-120 motion-reduce:animate-none sm:max-w-lg"
              >
                <DialogTitle>
                  {item.tipo === "copo" ? `${item.nome} · Copo #${num(item.n)}` : `Foto de ${item.nome}`}
                </DialogTitle>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.foto}
                  alt={`${item.tipo === "copo" ? "Selfie" : "Foto"} de ${item.nome}`}
                  className="max-h-[68dvh] w-full rounded-md object-contain"
                />
                {(item.tipo === "copo" ? item.legenda : item.texto) && <p className="text-sm text-foreground">{item.tipo === "copo" ? item.legenda : item.texto}</p>}
              </DialogContent>
            </Dialog>
          </div>
        ) : item.tipo === "copo" ? (
          <div className="flex items-center gap-3 rounded-lg border border-border/80 bg-background/60 px-3 py-2.5">
            <IconeCopos className="size-8 shrink-0" />
            <p className="text-sm text-muted-foreground">
              Registrou o <strong className="font-semibold text-foreground">{num(item.n)}º copo</strong>.
            </p>
          </div>
        ) : null}
        {textoItem && (
          <p className={cn("wrap-anywhere leading-relaxed text-foreground", item.tipo === "mensagem" && !item.foto ? "text-base" : "text-[15px]")}>
            {textoItem}
          </p>
        )}

        {/* Reações e comentar na mesma linha */}
        {arquivado ? (
          <ReacoesArquivadas contagens={item.contagens} />
        ) : (
          <BarraReacoes
            alvoTipo={item.tipo}
            alvoId={item.id}
            temFoto={Boolean(item.foto)}
            contagens={item.contagens}
            minhasReacoes={item.minhasReacoes}
            popId={popId}
            aoReagir={aoReagir}
            acaoExtra={podeInteragir && (
              <Button
                type="button"
                size="touch"
                variant={comentando ? "secondary" : "outline"}
                aria-expanded={comentando}
                aria-label={comentando ? "Fechar comentário" : "Comentar"}
                onClick={() => setComentando((v) => !v)}
                className="rounded-full px-3"
              >
                <MessageSquare className="size-4" aria-hidden="true" />
                <span>Comentar</span>
                {comentarios.length > 0 && (
                  <span aria-hidden="true" className="rounded-full bg-foreground/[0.08] px-1.5 py-0.5 text-[11px] leading-none font-semibold tabular-nums">
                    {num(comentarios.length)}
                  </span>
                )}
              </Button>
            )}
          />
        )}

        {/* Comentários (copos, recados e publicações) */}
        {(comentarios.length > 0 || comentando) && (
          <div className="space-y-2 border-t border-border/70 pt-3">
            {comentarios.length > 0 && (
              <ul aria-label="Comentários" className="space-y-2">
                {comentarios.map((c) => (
                  <li key={c.id} className="flex items-start gap-2">
                    <AvatarPessoa foto={c.avatar} nome={c.nome} className="mt-0.5 size-7" classNameIniciais="bg-secondary text-[10px] font-semibold text-foreground" />
                    <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm bg-background/80 px-3 py-2 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold text-foreground">{c.nome}</span>
                        <span className="flex shrink-0 items-center gap-1">
                          <time dateTime={c.criadoEm} className="text-[11px] text-muted-foreground tabular-nums">
                            {hora(c.criadoEm)}
                          </time>
                          {!arquivado && meuId !== null && c.participanteId === meuId && aoPedirExclusao && (
                            <Button type="button" size="icon" variant="ghost" aria-label="Excluir meu comentário"
                              className="-my-2 -mr-2.5 size-9 text-muted-foreground hover:text-error"
                              onClick={() => aoPedirExclusao({ tipo: "mensagem", id: c.id, titulo: "Excluir meu comentário?", descricao: "O comentário sai do feed de forma definitiva." })}>
                              <Trash2 className="size-4" aria-hidden="true" />
                            </Button>
                          )}
                        </span>
                      </div>
                      <p className="wrap-anywhere text-foreground/85">{c.texto}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {podeInteragir && comentando && (
              <form onSubmit={enviarComent} className="space-y-1.5">
                <div className="flex gap-2">
                  <Input
                    autoFocus
                    value={comentario}
                    onChange={(e) => setComentario(e.target.value)}
                    maxLength={240}
                    aria-label={`Comentar ${rotuloAlvo}`}
                    placeholder="Escreva um comentário…"
                    enterKeyHint="send"
                    className="h-11 min-w-0 flex-1 rounded-full bg-background px-4 text-base md:text-base"
                  />
                  <Button
                    type="submit"
                    size="touch"
                    aria-label="Enviar"
                    disabled={enviandoComent || !comentario.trim()}
                    className="shrink-0 rounded-full"
                  >
                    {enviandoComent ? <Spinner aria-hidden="true" /> : <Send className="size-4" aria-hidden="true" />}
                  </Button>
                </div>
                {erroComent && <p role="alert" className="text-xs text-error">{erroComent}</p>}
              </form>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ReacoesArquivadas({ contagens }: { contagens: Record<TipoReacao, number> }) {
  const lista = (Object.keys(ROTULOS_REACAO) as TipoReacao[]).filter((tipo) => (contagens[tipo] ?? 0) > 0);
  if (lista.length === 0) return null;
  return (
    <ul aria-label="Reações" className="flex flex-wrap items-center gap-1 sm:gap-2">
      {lista.map((tipo) => (
        <li
          key={tipo}
          aria-label={`${ROTULOS_REACAO[tipo]}: ${num(contagens[tipo])}`}
          className="inline-flex min-h-9 items-center gap-1 rounded-full border border-foreground/[0.14] bg-foreground/[0.05] px-2 py-1 text-[11px] font-medium text-foreground sm:text-xs"
        >
          <IconeReacao tipo={tipo} className="size-[18px] sm:size-5" />
          <span>{ROTULOS_REACAO[tipo]}</span>
          <span className="rounded-full bg-foreground/[0.08] px-1 py-0.5 text-[11px] leading-none font-semibold tabular-nums">{num(contagens[tipo])}</span>
        </li>
      ))}
    </ul>
  );
}

function BarraReacoes({
  alvoTipo,
  alvoId,
  temFoto,
  contagens,
  minhasReacoes,
  popId,
  aoReagir,
  acaoExtra,
}: {
  /** Ação exibida ao lado de "Reagir" (ex.: comentar). */
  acaoExtra?: ReactNode;
  alvoTipo: AlvoReacao;
  alvoId: string;
  temFoto: boolean;
  contagens: Record<TipoReacao, number>;
  minhasReacoes: TipoReacao[];
  popId: string | null;
  aoReagir: (alvoTipo: AlvoReacao, alvoId: string, emoji: TipoReacao) => Promise<void>;
}) {
  const [aberto, setAberto] = useState(false);
  const reacoes = temFoto ? REACOES : REACOES.filter(({ tipo }) => tipo !== "foto-capa");
  function botaoReacao(r: (typeof REACOES)[number], noSeletor = false) {
    const qtd = contagens[r.tipo] ?? 0;
    const ativo = minhasReacoes.includes(r.tipo);
    const animando = popId === `${alvoTipo}:${alvoId}:${r.tipo}`;
    return (
      <button
        key={r.tipo}
        type="button"
        title={r.label}
        aria-pressed={ativo}
        aria-label={`${r.label}: ${num(qtd)}`}
        onClick={() => {
          if (noSeletor) setAberto(false);
          void aoReagir(alvoTipo, alvoId, r.tipo);
        }}
        className={cn(
          "group inline-flex min-h-11 items-center gap-1 rounded-full border px-1.5 py-1 text-[11px] font-medium whitespace-nowrap touch-manipulation transition-[background-color,border-color,color,transform] duration-150 motion-safe:active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:min-h-10 sm:px-3 sm:text-xs",
          noSeletor ? "justify-start px-2 text-xs" : qtd === 0 && "hidden lg:inline-flex",
          ativo
            ? "border-cerveja/85 bg-cerveja/16 text-primary ring-1 ring-inset ring-cerveja/45 forced-colors:border-[Highlight] forced-colors:bg-[Highlight] forced-colors:text-[HighlightText]"
            : qtd > 0
              ? "border-foreground/[0.14] bg-foreground/[0.07] text-foreground hover:border-foreground/[0.24] hover:bg-foreground/[0.11]"
              : "border-foreground/[0.06] bg-foreground/[0.03] text-muted-foreground hover:border-foreground/[0.14] hover:bg-foreground/[0.07] hover:text-foreground",
        )}
      >
        <span
          className={cn(
            "inline-flex shrink-0 transition-opacity",
            !ativo && qtd === 0 && "opacity-90 group-hover:opacity-100",
            animando && "reacao-pop",
          )}
        >
          <IconeReacao tipo={r.tipo} className="size-[18px] sm:size-[22px]" />
        </span>
        <span
          className={cn(
            ativo
              ? "text-primary forced-colors:text-[HighlightText]"
              : qtd > 0
                ? "text-foreground"
                : "text-muted-foreground group-hover:text-foreground",
          )}
        >
          {r.label}
        </span>
        {qtd > 0 && (
          <span
            className={cn(
              "rounded-full px-1 py-0.5 text-[11px] leading-none font-semibold tabular-nums sm:px-1.5",
              ativo
                ? "bg-cerveja/24 text-primary forced-colors:bg-transparent forced-colors:text-[HighlightText]"
                : "bg-foreground/[0.08] text-foreground",
            )}
          >
            {num(qtd)}
          </span>
        )}
      </button>
    );
  }
  return (
    <div className="space-y-2">
      {/* No celular só aparecem as reações já usadas; no desktop, todas. */}
      <div role="group" aria-label="Reações" className={cn("flex flex-wrap items-center gap-1 sm:gap-2", !reacoes.some((r) => (contagens[r.tipo] ?? 0) > 0) && "hidden lg:flex")}>
        {reacoes.map((r) => botaoReacao(r))}
      </div>
      <div className={cn("flex flex-wrap items-center gap-2", !acaoExtra && "lg:hidden")}>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogTrigger render={<Button type="button" size="touch" variant="outline" className="rounded-full px-3 lg:hidden" />}>
          <SmilePlus aria-hidden="true" /> Reagir
        </DialogTrigger>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
          <DialogTitle className="pr-8">Reagir à publicação</DialogTitle>
          <div className="grid grid-cols-2 gap-2">{reacoes.map((r) => botaoReacao(r, true))}</div>
        </DialogContent>
      </Dialog>
      {acaoExtra}
      </div>
    </div>
  );
}
