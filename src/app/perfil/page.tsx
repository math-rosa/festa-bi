"use client";

import { TEMA } from "@/lib/tema";
import { Camera, Check, CircleAlert, Download, Share2, Shield, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { BarraInferior } from "@/components/BarraInferior";
import { Creditos } from "@/components/Creditos";
import { esquecerResumoPerfil } from "@/components/LinkPerfil";
import { EditarPerfil } from "@/components/EditarPerfil";
import { LogoChoppBi } from "@/components/IconesChopp";
import { NavegacaoEvento } from "@/components/NavegacaoEvento";
import { PreferenciaNotificacoes } from "@/components/PreferenciaNotificacoes";
import { InstalarChopp } from "@/components/AcessoNoCelular";
import { ListaMedalhas } from "@/components/Medalhas";
import type { MedalhaId } from "@/lib/medalhas";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AspectRatio } from "@/components/ui/aspect-ratio";
import { AvatarPessoa } from "@/components/AvatarPessoa";
import { miniaturaFoto } from "@/lib/miniaturas";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "@/components/ui/carousel";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { esquecerToken, hora, lerResposta, lerToken, num, useToken } from "@/lib/cliente";
import { useInstalacao } from "@/lib/instalacao-app";
import { TIPOS_REGISTRO, type FotoPublicada, type Participante, type SelfiePerfil, type TipoRegistro } from "@/lib/types";
import { cn } from "@/lib/utils";

type Eu = {
  participante: Participante;
  administrador: boolean;
  copos: number;
  litros: number;
  posicao: number | null;
  posicaoArea: number | null;
  totalAreas: number;
  ultimoCopo: string | null;
  fotos: string[];
  selfiesPerfil: SelfiePerfil[];
  fotosPublicadas: FotoPublicada[];
  encerradaEm?: string;
  medalhas?: MedalhaId[];
  resumo?: { aguas: number; drinks: number; fotos: number; recados: number; participantes: number };
};

export default function PerfilPage() {
  const router = useRouter();
  const token = useToken();
  const instalacao = useInstalacao();
  const [eu, setEu] = useState<Eu | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [perfilSalvo, setPerfilSalvo] = useState(false);
  const [abrindoAdmin, setAbrindoAdmin] = useState(false);
  const [editandoFoto, setEditandoFoto] = useState<string | null>(null);
  const [avisoFoto, setAvisoFoto] = useState<{ id: string; texto: string; erro?: boolean } | null>(null);

  const carregar = useCallback(async (signal?: AbortSignal) => {
    const t = lerToken();
    if (!t) {
      setEu(null);
      setCarregando(false);
      return;
    }
    setCarregando(true);
    setErro("");
    try {
      const resposta = await fetch("/api/eu", { headers: { "x-token": t }, cache: "no-store", signal });
      if (resposta.status === 404) {
        esquecerToken();
        router.replace("/?cadastro=invalido");
        return;
      }
      const dados = await lerResposta<Eu>(resposta);
      if (!signal?.aborted) setEu(dados);
    } catch (falha) {
      if (!signal?.aborted) setErro(falha instanceof TypeError ? "Não foi possível carregar seu perfil. Confira sua conexão." : (falha as Error).message);
    } finally {
      if (!signal?.aborted) setCarregando(false);
    }
  }, [router]);

  useEffect(() => {
    const controle = new AbortController();
    void Promise.resolve().then(() => {
      if (!controle.signal.aborted) return carregar(controle.signal);
    });
    return () => controle.abort();
  }, [carregar, token]);

  async function compartilhar() {
    let url: string;
    try {
      const resposta = await fetch("/api/evento");
      const { caminho } = await lerResposta<{ caminho: string }>(resposta);
      url = new URL(caminho, window.location.origin).href;
    } catch (erro) {
      setErro((erro as Error).message);
      return;
    }
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({
          title: TEMA.nomeApp,
          text: `Entre no ${TEMA.nomeApp} da festa!`,
          url,
        });
        return;
      }
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 3000);
    } catch {
      setErro(`Copie o endereço: ${url}`);
    }
  }

  async function salvarPerfil(dados: FormData) {
    if (!token || lerToken() !== token) throw new Error("Entre novamente para editar seu perfil.");
    const resposta = await fetch("/api/eu", { method: "PATCH", headers: { "x-token": token }, body: dados });
    const atualizado = await lerResposta<Eu>(resposta);
    esquecerResumoPerfil(token);
    if (lerToken() === token) {
      setEu(atualizado);
      setPerfilSalvo(true);
    }
  }

  async function abrirAdministracao() {
    setAbrindoAdmin(true);
    setErro("");
    try {
      const resposta = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: "entrarPerfil" }),
      });
      await lerResposta<{ ok: boolean }>(resposta);
      router.push("/admin");
    } catch (falha) {
      setErro(falha instanceof TypeError ? "Confira sua conexão e tente abrir a administração novamente." : (falha as Error).message);
    } finally {
      setAbrindoAdmin(false);
    }
  }

  async function editarTipoFoto(evento: FormEvent<HTMLFormElement>, foto: FotoPublicada) {
    evento.preventDefault();
    if (!token || lerToken() !== token || editandoFoto) return;
    const tipo = new FormData(evento.currentTarget).get("tipo") as TipoRegistro;
    if (tipo === foto.tipo) return;
    setEditandoFoto(foto.id);
    setAvisoFoto(null);
    try {
      const resposta = await fetch("/api/eu", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-token": token },
        body: JSON.stringify({ id: foto.id, tipo }),
      });
      const atualizado = await lerResposta<Eu>(resposta);
      esquecerResumoPerfil(token);
      if (lerToken() === token) {
        setEu(atualizado);
        setAvisoFoto({ id: foto.id, texto: "Tipo atualizado." });
      }
    } catch (erro) {
      setAvisoFoto({ id: foto.id, texto: erro instanceof TypeError ? "Confira a conexão e tente novamente." : (erro as Error).message, erro: true });
    } finally {
      setEditandoFoto(null);
    }
  }

  const avatar = eu?.participante.fotoPerfil ?? eu?.fotos.at(-1) ?? null;

  return (
    <main className="mx-auto w-full max-w-[760px] space-y-5 px-4 pt-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:px-6 lg:pt-6 lg:pb-8">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex min-w-0 items-center gap-3">
          <LogoChoppBi className="size-10 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-[clamp(1.25rem,4vw,1.65rem)] leading-tight font-bold tracking-tight">
              Meu perfil
            </h1>
            <p className="text-xs text-muted-foreground sm:text-sm">Seus copos, posição e selfies salvas</p>
          </div>
        </div>
        <NavegacaoEvento atual="perfil" />
      </header>

      {token === undefined || (carregando && !eu) ? (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner aria-hidden="true" /> Carregando perfil…
        </p>
      ) : token === null ? (
        <Card className="border border-border ring-0">
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold">Você ainda não entrou na festa</h2>
              <p className="text-sm text-muted-foreground">
                Informe seu nome e área para registrar copos, aparecer no ranking e guardar suas selfies.
              </p>
            </div>
            <Link href="/?destino=/perfil" className={buttonVariants({ size: "action" })}>
              Entrar na festa
            </Link>
          </CardContent>
        </Card>
      ) : (
        <>
          {erro && (
            <div className="space-y-2">
              <Alert variant="destructive" className="rounded-xl p-3">
                <CircleAlert aria-hidden="true" />
                <AlertDescription>{erro}</AlertDescription>
              </Alert>
              <Button type="button" size="touch" variant="secondary" onClick={() => void carregar()}>
                Tentar novamente
              </Button>
            </div>
          )}

          {eu && (
            <>
              <Card className="border border-border ring-0 [--card-spacing:--spacing(4)]">
                <CardHeader className="flex flex-row items-center gap-3.5">
                  <AvatarPessoa foto={avatar} nome={eu.participante.nome} className="size-14 border border-cerveja/54"
                    classNameIniciais="bg-secondary text-base font-semibold text-foreground" />
                  <div className="min-w-0 flex-1">
                    <h2 className="wrap-anywhere text-xl font-semibold tracking-tight">
                      {eu.participante.nome}
                    </h2>
                    <p className="wrap-anywhere text-sm text-muted-foreground">{eu.participante.area}</p>
                    {eu.resumo && eu.resumo.drinks > 0 && (
                      <p className="mt-0.5 text-sm font-medium text-foreground">
                        {num(eu.resumo.drinks)} {eu.resumo.drinks === 1 ? "drink registrado" : "drinks registrados"}
                      </p>
                    )}
                    {eu.ultimoCopo && (
                      <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                        Último copo às {hora(eu.ultimoCopo)}
                      </p>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-lg border border-border bg-background/60 p-3">
                      <dt className="text-xs text-muted-foreground">Copos</dt>
                      <dd className="text-2xl font-semibold tabular-nums">{num(eu.copos)}</dd>
                    </div>
                    <div className="rounded-lg border border-border bg-background/60 p-3">
                      <dt className="text-xs text-muted-foreground">Litros</dt>
                      <dd className="text-2xl font-semibold tabular-nums">{num(eu.litros, 1)} L</dd>
                    </div>
                    <div className="rounded-lg border border-border bg-background/60 p-3">
                      <dt className="text-xs text-muted-foreground">Ranking geral</dt>
                      <dd className="text-2xl font-semibold tabular-nums">
                        {eu.posicao ? `${num(eu.posicao)}º` : "—"}
                      </dd>
                    </div>
                    <div className="rounded-lg border border-border bg-background/60 p-3">
                      <dt className="text-xs text-muted-foreground">Sua área</dt>
                      <dd className="text-2xl font-semibold tabular-nums">
                        {eu.posicaoArea ? `${num(eu.posicaoArea)}º/${num(eu.totalAreas)}` : "—"}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-wrap gap-2">
                    <EditarPerfil key={eu.participante.id} perfil={eu.participante} avatarAtual={avatar} selfies={eu.selfiesPerfil ?? []} salvar={salvarPerfil} />
                    {eu.administrador && (
                      <Button type="button" size="touch" variant="outline" disabled={abrindoAdmin}
                        onClick={() => void abrirAdministracao()}>
                        {abrindoAdmin ? <Spinner aria-hidden="true" /> : <Shield aria-hidden="true" />}
                        Administração
                      </Button>
                    )}
                    <Button type="button" size="touch" variant="outline" onClick={() => void compartilhar()}>
                      {copiado ? (
                        <>
                          <Check className="size-4 text-success" aria-hidden="true" /> Link copiado!
                        </>
                      ) : (
                        <>
                          <Share2 className="size-4" aria-hidden="true" /> Compartilhar link da festa
                        </>
                      )}
                    </Button>
                    <Link href="/copo" className={cn(buttonVariants({ size: "touch" }), "hidden lg:inline-flex")}>
                      <Camera className="size-4" aria-hidden="true" /> Registrar copo
                    </Link>
                  </div>
                  {perfilSalvo && <p role="status" className="text-sm text-success">Perfil atualizado.</p>}
                  <InstalarChopp />
                  {token && instalacao !== "ios" && <PreferenciaNotificacoes key={token} token={token} />}
                </CardContent>
              </Card>

              <ResumoConfra eu={eu} token={token} />

              <section aria-labelledby="minhas-fotos" className="space-y-2">
                {eu.fotosPublicadas?.length > 0 ? (
                  <Carousel
                    opts={{ align: "start", breakpoints: { "(prefers-reduced-motion: reduce)": { duration: 0 } } }}
                    aria-label="Minhas fotos"
                    className="space-y-2"
                    aria-roledescription="carrossel"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h2 id="minhas-fotos" className="text-lg leading-6 font-semibold">
                        Minhas fotos
                      </h2>
                      {eu.fotosPublicadas.length > 1 && (
                        <div className="flex gap-1">
                          <CarouselPrevious variant="ghost" aria-label="Foto anterior" className="static m-0 size-11" />
                          <CarouselNext variant="ghost" aria-label="Próxima foto" className="static m-0 size-11" />
                        </div>
                      )}
                    </div>
                    <CarouselContent className="-ml-2">
                      {eu.fotosPublicadas.map((foto, indice) => (
                        <CarouselItem key={foto.id} className="basis-32 pl-2" aria-roledescription="foto">
                          <Dialog>
                            <DialogTrigger
                              render={<button type="button" />}
                              aria-label={`Abrir foto ${indice + 1}, ${TIPOS_REGISTRO[foto.tipo]}`}
                              className="block w-full rounded-md focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                            >
                              <AspectRatio ratio={3 / 4} className="overflow-hidden rounded-md bg-card">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={miniaturaFoto(foto.foto, "feed")} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover" />
                              </AspectRatio>
                              <span className="mt-1 block text-sm">{TIPOS_REGISTRO[foto.tipo]}</span>
                            </DialogTrigger>
                            <DialogContent
                              className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-xl p-4"
                              closeLabel="Fechar foto"
                            >
                              <DialogTitle>Foto de {new Date(foto.criadoEm).toLocaleDateString("pt-BR")} às {hora(foto.criadoEm)}</DialogTitle>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={foto.foto} alt={`Sua foto ${indice + 1}`} className="max-h-[48dvh] w-full rounded-md object-contain" />
                              {!eu.encerradaEm && (
                                <form onSubmit={(evento) => void editarTipoFoto(evento, foto)} className="grid gap-2">
                                  <label className="grid gap-1 text-sm font-medium">
                                    Tipo de registro
                                    <select key={foto.tipo} name="tipo" defaultValue={foto.tipo} disabled={Boolean(editandoFoto)}
                                      className="min-h-11 rounded-md border border-input bg-background px-3 text-foreground">
                                      {Object.entries(TIPOS_REGISTRO).map(([tipo, rotulo]) => <option key={tipo} value={tipo}>{rotulo}</option>)}
                                    </select>
                                  </label>
                                  <p className="text-xs text-muted-foreground">{TEMA.principal} e drink contam no ranking. O estoque contabiliza {TEMA.principalComArtigo}.</p>
                                  <Button type="submit" size="touch" disabled={Boolean(editandoFoto)}>
                                    {editandoFoto === foto.id ? "Salvando…" : "Salvar tipo"}
                                  </Button>
                                  {avisoFoto?.id === foto.id && <p role={avisoFoto.erro ? "alert" : "status"} className="text-sm">{avisoFoto.texto}</p>}
                                </form>
                              )}
                            </DialogContent>
                          </Dialog>
                        </CarouselItem>
                      ))}
                    </CarouselContent>
                  </Carousel>
                ) : (
                  <Card className="border border-border ring-0 [--card-spacing:--spacing(4)]">
                    <CardContent className="space-y-1">
                      <h2 id="minhas-fotos" className="text-base font-semibold">
                        Minhas fotos
                      </h2>
                      <p className="text-sm text-muted-foreground">
                        As fotos que você publicar aparecem aqui.
                      </p>
                    </CardContent>
                  </Card>
                )}
              </section>

            </>
          )}
        </>
      )}

      <footer className="border-t border-border pt-3">
        <Creditos />
      </footer>
      <BarraInferior atual="perfil" />
    </main>
  );
}

/** "Resumo da festa": medalhas e uma imagem pessoal para baixar ou compartilhar. */
function ResumoConfra({ eu, token }: { eu: Eu; token: string }) {
  const [imagem, setImagem] = useState<{ arquivo: File; url: string } | null>(null);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState("");
  const medalhas = eu.medalhas ?? [];

  useEffect(() => {
    if (imagem) return () => URL.revokeObjectURL(imagem.url);
  }, [imagem]);

  async function gerar() {
    setGerando(true);
    setErro("");
    try {
      const resposta = await fetch("/api/eu/resumo", { headers: { "x-token": token }, cache: "no-store" });
      if (!resposta.ok || !resposta.headers.get("content-type")?.startsWith("image/")) throw new Error();
      const blob = await resposta.blob();
      const arquivo = new File([blob], "resumo-chopp-bi.png", { type: "image/png" });
      setImagem({ arquivo, url: URL.createObjectURL(blob) });
    } catch {
      setErro("Não foi possível gerar o resumo agora. Tente novamente.");
    } finally {
      setGerando(false);
    }
  }

  async function compartilhar() {
    if (!imagem) return;
    const dados = { files: [imagem.arquivo], title: `Resumo da festa · ${TEMA.nomeApp}` };
    try {
      if (typeof navigator.canShare === "function" && navigator.canShare(dados)) {
        await navigator.share(dados);
        return;
      }
    } catch (falha) {
      if (falha instanceof Error && falha.name === "AbortError") return;
    }
    baixar();
  }

  function baixar() {
    if (!imagem) return;
    const link = document.createElement("a");
    link.href = imagem.url;
    link.download = imagem.arquivo.name;
    link.click();
  }

  return (
    <Card role="region" aria-labelledby="resumo-confra" className="border border-cerveja/55 ring-0 [--card-spacing:--spacing(4)]">
      <CardHeader>
        <h2 id="resumo-confra" className="flex items-center gap-2 text-lg leading-6 font-semibold">
          <Sparkles className="size-5 text-primary" aria-hidden="true" /> Resumo da festa
        </h2>
        <p className="text-sm text-muted-foreground">
          {eu.encerradaEm ? "Sua festa em números, pronta para compartilhar." : "Sua festa até agora. Gere de novo no fim para atualizar."}
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {eu.resumo && (
          <p className="text-sm tabular-nums">
            {num(eu.copos)} {eu.copos === 1 ? "copo" : "copos"} de chopp · {num(eu.resumo.aguas)} {eu.resumo.aguas === 1 ? "copo" : "copos"} de água
            {" · "}{num(eu.resumo.drinks)} {eu.resumo.drinks === 1 ? "drink" : "drinks"}
            {" · "}{num(eu.resumo.fotos)} {eu.resumo.fotos === 1 ? "foto" : "fotos"} · {num(eu.resumo.recados)} {eu.resumo.recados === 1 ? "recado" : "recados"}
          </p>
        )}
        {medalhas.length > 0 ? (
          <ListaMedalhas medalhas={medalhas} encerrada={Boolean(eu.encerradaEm)} />
        ) : (
          <p className="text-sm text-muted-foreground">
            Nenhuma medalha ainda. Tem Early Adopter, Hidratação em dia, Influencer da Festa, Time Completo e Saideira em jogo.
          </p>
        )}
        {imagem ? (
          <div className="space-y-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imagem.url} alt="Prévia do seu Resumo da festa" className="mx-auto max-h-80 rounded-lg border border-border" />
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="touch" onClick={() => void compartilhar()}>
                <Share2 aria-hidden="true" /> Compartilhar imagem
              </Button>
              <Button type="button" size="touch" variant="outline" onClick={baixar}>
                <Download aria-hidden="true" /> Baixar
              </Button>
            </div>
          </div>
        ) : (
          <Button type="button" size="touch" variant="outline" disabled={gerando} onClick={() => void gerar()}>
            {gerando ? <Spinner aria-hidden="true" /> : <Sparkles aria-hidden="true" />} Gerar meu resumo
          </Button>
        )}
        {erro && <p role="alert" className="text-sm text-error">{erro}</p>}
      </CardContent>
    </Card>
  );
}
