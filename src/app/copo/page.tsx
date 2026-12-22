"use client";

import { Camera, Check, CheckCircle2, CircleAlert, Clock, ImagePlus, MessageSquarePlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { BotaoChopp, type EstadoBotaoChopp } from "@/components/BotaoChopp";
import { AvisoRetrospectiva } from "@/components/AvisoRetrospectiva";
import { BarraInferior } from "@/components/BarraInferior";
import { IconeRegistroAgua, IconeRegistroChopp, IconeRegistroDrink, IconeRegistroFoto, IconeTorneira } from "@/components/IconesChopp";
import { NavegacaoEvento } from "@/components/NavegacaoEvento";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { comprimirFoto, esquecerToken, hora, idEnvio, lerResposta, lerToken, num, publicarMomento, useToken } from "@/lib/cliente";
import { COOLDOWN_SEGUNDOS } from "@/lib/config";
import { useRascunhoFoto } from "@/lib/rascunho-foto";
import { TIPOS_REGISTRO, type Copo as RegistroCopo, type TipoRegistro } from "@/lib/types";
import { cn } from "@/lib/utils";

type Eu = {
  participante: { id: string; nome: string; area: string };
  copos: number;
  copoMl: number;
  posicao?: number | null;
  ultimoCopo: string | null;
  encerradaEm?: string;
};

type Registro = { copo: RegistroCopo; total: number; posicao: number | null };
const ICONES_REGISTRO = { chopp: IconeRegistroChopp, agua: IconeRegistroAgua, drink: IconeRegistroDrink, foto: IconeRegistroFoto } as const;

const LEGENDAS_RAPIDAS = [
  "Trincando!",
  "Mais uma!",
  "Saúde!",
  "Domingou!",
  "Cadê o líder?",
] as const;

function prazoRegistro(ultimoCopo: string | null) {
  return ultimoCopo ? Date.parse(ultimoCopo) + COOLDOWN_SEGUNDOS * 1000 : 0;
}

export default function Copo() {
  const router = useRouter();
  const tokenLocal = useToken();
  const camera = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const tituloPrevia = useRef<HTMLHeadingElement>(null);
  const confirmacao = useRef<HTMLDivElement>(null);
  const emAndamento = useRef(false);
  const envioSemFoto = useRef<string | null>(null);
  const focarAcao = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [eu, setEu] = useState<Eu | null>(null);
  const [estado, setEstado] = useState<"pronto" | "processando" | "enviando">("pronto");
  const [faseBotao, setFaseBotao] = useState<EstadoBotaoChopp>("idle");
  const [badgeBumped, setBadgeBumped] = useState(false);
  const [legenda, setLegenda] = useState("");
  const [tipoRegistro, setTipoRegistro] = useState<TipoRegistro>("chopp");
  const restaurarRascunho = useCallback(({ tipo, texto }: { tipo: TipoRegistro; texto: string }) => {
    setTipoRegistro(tipo);
    setLegenda(texto);
  }, []);
  const rascunho = useRascunhoFoto("copo", tokenLocal, restaurarRascunho);
  const { foto } = rascunho;
  const [publicado, setPublicado] = useState(false);
  const [volumeConfirmado, setVolumeConfirmado] = useState<number | null>(null);
  const [confirmado, setConfirmado] = useState(false);
  const [posicaoConfirmada, setPosicaoConfirmada] = useState<number | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [prazo, setPrazo] = useState(0);
  const [agora, setAgora] = useState(0);
  const [registroEncerrado, setRegistroEncerrado] = useState(false);
  const encerrada = registroEncerrado || Boolean(eu?.encerradaEm);

  const limparTimers = useCallback(() => {
    for (const id of timers.current) clearTimeout(id);
    timers.current = [];
  }, []);

  const agendar = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timers.current = timers.current.filter((item) => item !== id);
      fn();
    }, ms);
    timers.current.push(id);
  }, []);

  useEffect(() => limparTimers, [limparTimers]);

  const voltarCadastro = useCallback((invalido: boolean) => {
    esquecerToken();
    router.replace(invalido ? "/?cadastro=invalido&destino=/copo" : "/?destino=/copo");
  }, [router]);

  const buscarEu = useCallback(async (signal?: AbortSignal): Promise<Eu | null> => {
    const token = lerToken();
    if (!token) {
      voltarCadastro(false);
      return null;
    }
    const resposta = await fetch("/api/eu", { headers: { "x-token": token }, cache: "no-store", signal });
    if (resposta.status === 404) {
      voltarCadastro(true);
      return null;
    }
    return lerResposta<Eu>(resposta);
  }, [voltarCadastro]);

  const carregar = useCallback(async (signal?: AbortSignal) => {
    setCarregando(true);
    setErro("");
    try {
      const dados = await buscarEu(signal);
      if (dados) {
        setEu(dados);
        setAgora(Date.now());
        setPrazo(prazoRegistro(dados.ultimoCopo));
      }
    } catch (falha) {
      if (!signal?.aborted) setErro(falha instanceof TypeError ? "Não foi possível carregar seu cadastro. Confira a conexão e tente novamente." : (falha as Error).message);
    } finally {
      if (!signal?.aborted) setCarregando(false);
    }
  }, [buscarEu]);

  useEffect(() => {
    const controle = new AbortController();
    void Promise.resolve().then(() => {
      if (!controle.signal.aborted) return carregar(controle.signal);
    });
    return () => controle.abort();
  }, [carregar]);

  useEffect(() => {
    if (!prazo || prazo <= Date.now()) return;
    const atualizar = () => {
      const instante = Date.now();
      setAgora(instante);
      if (instante >= prazo) window.clearInterval(intervalo);
    };
    const intervalo = window.setInterval(atualizar, 250);
    document.addEventListener("visibilitychange", atualizar);
    return () => {
      window.clearInterval(intervalo);
      document.removeEventListener("visibilitychange", atualizar);
    };
  }, [prazo]);

  useEffect(() => {
    if (estado !== "pronto" || !focarAcao.current) return;
    const destino = foto ? tituloPrevia.current : confirmacao.current;
    destino?.focus({ preventScroll: Boolean(foto) });
    focarAcao.current = false;
  }, [estado, foto]);

  const espera = Math.max(0, Math.ceil((prazo - agora) / 1000));
  const ocupado = estado !== "pronto" || rascunho.guardando;
  const contabiliza = tipoRegistro === "chopp";
  const avisoEspera = contabiliza && espera > 0 && (
    <p id="espera-registro" className="text-center text-sm text-muted-foreground tabular-nums">
      Próximo registro em {espera} s
    </p>
  );

  async function escolher(evento: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!arquivo || emAndamento.current) return;
    emAndamento.current = true;
    limparTimers();
    setFaseBotao("idle");
    setBadgeBumped(false);
    setErro("");
    setEstado("processando");
    try {
      const comprimida = await comprimirFoto(arquivo);
      await rascunho.guardar({ ...comprimida, envio: idEnvio(), tipo: tipoRegistro, texto: legenda });
      setConfirmado(false);
      setPublicado(false);
      focarAcao.current = true;
    } catch {
      setErro("Não foi possível abrir a foto. Tire outra selfie ou escolha outra imagem.");
    } finally {
      emAndamento.current = false;
      setEstado("pronto");
    }
  }

  function confirmar(dados: Eu, volumeMl: number | null, posicao: number | null) {
    setEu(dados);
    setAgora(Date.now());
    setPrazo(prazoRegistro(dados.ultimoCopo));
    setLegenda("");
    setVolumeConfirmado(volumeMl);
    setPublicado(false);
    setConfirmado(true);
    setPosicaoConfirmada(posicao ?? dados.posicao ?? null);
    focarAcao.current = true;
    limparTimers();
    setFaseBotao("done");
    setBadgeBumped(true);
    const reduzido = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    agendar(() => setBadgeBumped(false), reduzido ? 50 : 550);
    if (reduzido) {
      agendar(() => setFaseBotao("idle"), 900);
    } else {
      agendar(() => {
        setFaseBotao("draining");
        agendar(() => setFaseBotao("idle"), 780);
      }, 1250);
    }
  }

  async function registrar() {
    if (!eu || emAndamento.current || (contabiliza && (!foto || prazo > Date.now())) || (tipoRegistro === "foto" && !foto)) return;
    emAndamento.current = true;
    limparTimers();
    setErro("");
    setEstado("enviando");
    if (contabiliza) setFaseBotao("pouring");
    try {
      const token = lerToken();
      if (!token) {
        setFaseBotao("idle");
        return voltarCadastro(false);
      }
      let resposta: Response;
      if (tipoRegistro === "chopp" && foto) {
        const formulario = new FormData();
        formulario.append("foto", foto.blob, "selfie.jpg");
        if (legenda.trim()) formulario.append("legenda", legenda.trim());
        resposta = await fetch("/api/copos", {
          method: "POST",
          headers: { "x-token": token, "x-envio-id": foto.envio },
          body: formulario,
        });
      } else if (tipoRegistro !== "chopp") {
        const envio = foto?.envio ?? (envioSemFoto.current ??= idEnvio());
        resposta = await publicarMomento(token, envio, tipoRegistro, legenda, foto?.blob);
      } else {
        return;
      }
      if (resposta.status === 401) {
        setFaseBotao("idle");
        return voltarCadastro(true);
      }
      if (resposta.status === 423) {
        setFaseBotao("idle");
        setRegistroEncerrado(true);
        return;
      }
      if (resposta.status === 429 && contabiliza) {
        setFaseBotao("idle");
        const segundos = Number(resposta.headers.get("Retry-After")) || COOLDOWN_SEGUNDOS;
        const instante = Date.now();
        setAgora(instante);
        setPrazo(instante + segundos * 1000);
        setErro("Aguarde o tempo indicado para registrar outro copo. Sua foto foi mantida.");
        return;
      }
      if (!contabiliza) {
        await lerResposta(resposta);
        envioSemFoto.current = null;
        await rascunho.limpar(true);
        setLegenda("");
        setPublicado(true);
        setConfirmado(true);
        focarAcao.current = true;
        return;
      }
      const { copo, total, posicao } = await lerResposta<Registro>(resposta);
      await rascunho.limpar(true);
      confirmar(
        {
          ...eu,
          copos: total,
          posicao,
          ultimoCopo: copo.criadoEm,
        },
        copo.volumeMl ?? null,
        posicao,
      );
    } catch (falha) {
      setFaseBotao("idle");
      const mensagem = falha instanceof TypeError ? "A conexão falhou. Tente novamente para verificar o envio." : (falha as Error).message;
      setErro(foto ? `${mensagem} Sua foto foi mantida.` : mensagem);
    } finally {
      emAndamento.current = false;
      setEstado("pronto");
    }
  }

  function mudarLegenda(texto: string) {
    setLegenda(texto);
    void rascunho.atualizar(tipoRegistro, texto);
  }

  async function descartarFoto() {
    if (emAndamento.current) return;
    emAndamento.current = true;
    setEstado("processando");
    try {
      await rascunho.limpar();
    } finally {
      emAndamento.current = false;
      setEstado("pronto");
    }
  }

  function campoLegenda(id: string) {
    return (
      <div className="space-y-2">
        <Label htmlFor={id}>Legenda para o feed (opcional)</Label>
        <Input
          id={id}
          value={legenda}
          onChange={(e) => mudarLegenda(e.target.value)}
          maxLength={140}
          disabled={ocupado}
          placeholder="Ex.: Primeira gelada do dia!"
          className="h-11 bg-card px-3 text-base md:text-base"
        />
        {contabiliza && <div role="group" aria-label="Sugestões rápidas de legenda" className="flex flex-wrap gap-2">
          {LEGENDAS_RAPIDAS.map((sugestao) => {
            const selecionada = legenda === sugestao;
            return (
              <button
                key={sugestao}
                type="button"
                disabled={ocupado}
                aria-pressed={selecionada}
                onClick={() => mudarLegenda(legenda === sugestao ? "" : sugestao)}
                className={cn(
                  "inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium touch-manipulation transition-[background-color,border-color,color,transform] duration-150 motion-safe:active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  selecionada
                    ? "border-transparent bg-tinta text-[#fffbf2] shadow-sm forced-colors:border-[Highlight] forced-colors:bg-[Highlight] forced-colors:text-[HighlightText]"
                    : "border-foreground/[0.10] bg-foreground/[0.04] text-muted-foreground hover:border-foreground/[0.22] hover:bg-foreground/[0.08] hover:text-foreground",
                )}
              >
                {selecionada && (
                  <Check className="size-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                )}
                {sugestao}
              </button>
            );
          })}
        </div>}
      </div>
    );
  }

  function editarLegenda() {
    return (
      <Dialog>
        <DialogTrigger disabled={ocupado} render={<Button type="button" size="touch" variant="ghost" className="max-w-full px-2" />}>
          <MessageSquarePlus aria-hidden="true" /> {legenda.trim() ? "Editar legenda" : "Adicionar legenda"}
        </DialogTrigger>
        <DialogContent closeLabel="Fechar legenda" className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
          <DialogTitle>Legenda do registro</DialogTitle>
          {campoLegenda("legenda-mobile")}
          <DialogClose render={<Button type="button" size="action" />}>Concluir</DialogClose>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[512px] flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-3 pt-3 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] lg:gap-4 lg:pt-8 lg:pb-8">
        <div className="hidden lg:block"><NavegacaoEvento /></div>
        <header className="flex items-center justify-between gap-2 border-b border-border pb-2 lg:items-start lg:gap-3 lg:pb-3">
          <div className="min-w-0 flex-1 space-y-1">
            <h1 className="text-[22px]/7 font-[650] tracking-tight lg:text-[28px]/[34px]">Registrar copo</h1>
            {eu && (
              <p className="truncate text-xs text-muted-foreground lg:wrap-anywhere lg:whitespace-normal lg:text-base">
                <span className="font-medium text-foreground lg:block">{eu.participante.nome}</span>
                <span aria-hidden="true" className="lg:hidden"> · </span>
                <span className="lg:block lg:text-sm">{eu.participante.area}</span>
              </p>
            )}
          </div>
          {eu && (
            <div className="max-w-full shrink-0 text-right">
              <p className="text-2xl/7 font-semibold tracking-tight tabular-nums lg:text-4xl/10">{num(eu.copos)}</p>
              <p className="text-xs text-muted-foreground lg:text-sm">{eu.copos === 1 ? "copo" : "copos"}</p>
            </div>
          )}
        </header>

        {carregando && (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner aria-hidden="true" /> Carregando cadastro…
          </p>
        )}

        {encerrada && <AvisoRetrospectiva />}
        {eu && !encerrada && (
          <>
            <input ref={camera} type="file" accept="image/*" capture="user" tabIndex={-1} className="sr-only" onChange={escolher} />
            <input ref={galeria} type="file" accept="image/*" tabIndex={-1} className="sr-only" onChange={escolher} />

            <div ref={confirmacao} tabIndex={confirmado ? -1 : undefined} role="status" aria-atomic="true" className={confirmado ? "rounded-xl focus:outline-none motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150" : "absolute"}>
              {confirmado && (
                <Alert role="presentation" className="rounded-xl border-success/30 p-4">
                  <CheckCircle2 className="size-5 text-success" aria-hidden="true" />
                  <AlertTitle>{publicado ? "Publicado no feed" : <>Copo registrado{volumeConfirmado !== null && ` · ≈ ${num(volumeConfirmado)} ml`}</>}</AlertTitle>
                  <AlertDescription>
                    {publicado ? <Link href="/feed" className="font-medium underline underline-offset-4">Ver no feed</Link> : <>
                      {num(eu.copos)} {eu.copos === 1 ? "copo registrado" : "copos registrados"} no total
                      {posicaoConfirmada ? ` · ${num(posicaoConfirmada)}º no ranking.` : "."}
                    </>}
                  </AlertDescription>
                </Alert>
              )}
            </div>

            <fieldset disabled={ocupado}>
              <legend className="mb-1.5 text-xs font-medium lg:mb-2 lg:text-sm">O que você quer registrar?</legend>
              <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                {(Object.keys(TIPOS_REGISTRO) as (keyof typeof TIPOS_REGISTRO)[]).map((tipo) => (
                  <label key={tipo}>
                    <input type="radio" name="tipo-registro" checked={tipoRegistro === tipo}
                      onChange={() => {
                        setTipoRegistro(tipo);
                        void rascunho.atualizar(tipo, legenda);
                        setErro("");
                        envioSemFoto.current = null;
                      }} className="peer sr-only" />
                    <span className="flex h-full min-h-11 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-border bg-card px-1 py-2 text-center text-xs leading-tight font-medium peer-checked:border-primary peer-checked:bg-cerveja/16 peer-checked:text-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-disabled:opacity-50 sm:px-2 sm:text-sm">
                      {(() => { const Icone = ICONES_REGISTRO[tipo]; return <Icone className="size-8 sm:size-9 [@media(max-height:699px)]:hidden" />; })()}
                      {TIPOS_REGISTRO[tipo]}
                    </span>
                  </label>
                ))}
              </div>
              {!contabiliza && <p className="mt-2 text-sm text-muted-foreground">{tipoRegistro === "drink" ? "O drink vale uma bebida no ranking." : "Vai para o feed."}</p>}
            </fieldset>

            {foto ? (
              <section aria-labelledby="preview" className="space-y-2 lg:space-y-3">
                <div className="grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-2 rounded-xl border border-border bg-card px-2 py-1.5 lg:block lg:space-y-3 lg:border-0 lg:bg-transparent lg:p-0">
                  <h2 ref={tituloPrevia} id="preview" tabIndex={-1} className="sr-only font-semibold focus:outline-none lg:not-sr-only lg:text-lg">
                    Prévia da selfie
                  </h2>
                  <Dialog>
                    <DialogTrigger aria-label="Ampliar prévia da selfie" className="aspect-square overflow-hidden rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={foto.url} width={foto.largura} height={foto.altura} alt="Prévia da sua selfie" className="size-full object-contain" />
                    </DialogTrigger>
                    <DialogContent closeLabel="Fechar prévia" className="gap-2 pt-10">
                      <DialogTitle>Prévia da selfie</DialogTitle>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={foto.url} width={foto.largura} height={foto.altura} alt="Prévia ampliada da sua selfie" className="max-h-[72dvh] w-full rounded-md object-contain" />
                    </DialogContent>
                  </Dialog>
                  <div className="hidden items-center justify-center rounded-xl border border-border bg-card p-2 lg:flex">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={foto.url} width={foto.largura} height={foto.altura} alt="Prévia da sua selfie" className="h-auto max-h-[36dvh] max-w-full rounded-md object-contain" />
                  </div>
                  <div className="flex min-w-0 flex-col items-start lg:flex-row lg:flex-wrap lg:gap-x-2">
                    <Button type="button" size="touch" variant="ghost" disabled={ocupado} className="max-w-full px-2 text-xs lg:text-sm" onClick={() => camera.current?.click()}>
                      <Camera aria-hidden="true" /> Tirar outra selfie
                    </Button>
                    <Button type="button" size="touch" variant="ghost" disabled={ocupado} className="max-w-full px-2 text-xs lg:text-sm" onClick={() => galeria.current?.click()}>
                      <ImagePlus aria-hidden="true" /> Anexar outra imagem
                    </Button>
                    <Button type="button" size="touch" variant="ghost" disabled={ocupado} className="px-2 text-xs lg:text-sm" onClick={() => void descartarFoto()}>
                      Descartar foto
                    </Button>
                  </div>
                </div>
                {!rascunho.falha && !ocupado && <p className="text-xs text-muted-foreground">Rascunho salvo neste aparelho.</p>}
                <div className="lg:hidden">{editarLegenda()}</div>
                <div className="hidden lg:block">{campoLegenda("legenda-desktop")}</div>
                <div>
                  {contabiliza ? <BotaoChopp
                    estado={faseBotao}
                    pronto
                    disabled={ocupado || espera > 0}
                    onClick={registrar}
                    icone={ocupado ? <Spinner aria-hidden="true" /> : <Check aria-hidden="true" />}
                    rotulo={estado === "enviando" ? "Registrando…" : estado === "processando" ? "Preparando foto…" : espera > 0 ? `Próximo registro em ${espera} s` : "Registrar copo"}
                  /> : <Button type="button" size="action" className="w-full" disabled={ocupado} onClick={registrar}>
                    {estado === "enviando" ? <><Spinner aria-hidden="true" /> Publicando…</> : "Publicar no feed"}
                  </Button>}
                </div>
              </section>
            ) : (
              <section aria-labelledby="adicionar-selfie" className="my-auto grid gap-3 rounded-2xl border border-border bg-card px-4 py-4 sm:gap-5 sm:px-6 sm:py-6">
                <div className="text-center">
                  <div className="mx-auto mb-2 grid size-14 place-items-center rounded-2xl border border-primary/20 bg-background sm:mb-3 sm:size-16">
                    <IconeTorneira className="size-10 sm:size-12" />
                  </div>
                  <h2 id="adicionar-selfie" className="text-xl font-semibold tracking-tight">
                    {contabiliza ? "Adicione a selfie do copo" : tipoRegistro === "foto" ? "Adicione uma foto da festa" : TIPOS_REGISTRO[tipoRegistro]}
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {contabiliza || tipoRegistro === "foto" ? "A foto aparece no feed da festa." : "Se quiser, adicione uma foto ao registro."}
                  </p>
                </div>
                <div className="grid gap-2">
                  {contabiliza ? <BotaoChopp
                    estado={faseBotao}
                    badge={faseBotao === "idle" ? undefined : num(eu.copos)}
                    badgeBumped={badgeBumped}
                    disabled={ocupado || faseBotao === "done"}
                    onClick={() => camera.current?.click()}
                    icone={ocupado ? <Spinner aria-hidden="true" /> : <Camera className="size-5" aria-hidden="true" />}
                    rotulo={estado === "processando" ? "Preparando foto…" : faseBotao === "done" ? "Copo registrado +1" : "Tirar selfie"}
                  /> : <Button type="button" size="action" variant="outline" disabled={ocupado} onClick={() => camera.current?.click()}>
                    <Camera aria-hidden="true" /> Tirar selfie
                  </Button>}
                  <Button type="button" size="action" variant="outline" disabled={ocupado}
                    className={contabiliza ? "justify-start" : undefined} onClick={() => galeria.current?.click()}>
                    <ImagePlus aria-hidden="true" /> Anexar imagem
                  </Button>
                  {!contabiliza && tipoRegistro !== "foto" && (
                    <>
                      {editarLegenda()}
                      <Button type="button" size="action" disabled={ocupado} onClick={registrar}>
                        {estado === "enviando" ? <><Spinner aria-hidden="true" /> Publicando…</> : "Publicar sem foto"}
                      </Button>
                    </>
                  )}
                  {avisoEspera}
                </div>
              </section>
            )}
          </>
        )}

        {rascunho.falha && <p role="alert" className="text-sm text-destructive">{rascunho.falha}</p>}
        {encerrada && foto && (
          <Button type="button" variant="outline" disabled={ocupado} onClick={() => void descartarFoto()}>Descartar foto do rascunho</Button>
        )}
        {erro && (
          <div className="space-y-2">
            <Alert variant="destructive" className="rounded-xl p-3">
              <CircleAlert aria-hidden="true" />
              <AlertDescription>{erro}</AlertDescription>
            </Alert>
            {!eu && (
              <Button type="button" size="touch" variant="secondary" onClick={() => void carregar()}>
                Tentar novamente
              </Button>
            )}
          </div>
        )}

        {eu?.ultimoCopo && !confirmado && !foto && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground tabular-nums">
            <Clock className="size-4" aria-hidden="true" /> Último copo às {hora(eu.ultimoCopo)}
          </p>
        )}
      </div>

      <BarraInferior atual="copo" />
    </main>
  );
}
