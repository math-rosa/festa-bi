"use client";

import { ArrowLeft, CheckCircle2, CircleAlert, ImageIcon, KeyRound, Link2, Pencil, Plus, RefreshCw, Trash2, Users, X, Zap } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { ErroResposta, hora, lerResposta, num } from "@/lib/cliente";
import { MAX_COPO_PADRAO_ML, MAX_VOLUME_REGISTRO_ML, RESERVA_LITROS } from "@/lib/config";
import { deCampoLocal, paraCampoLocal } from "@/lib/contagem";
import { EQUIPES, listaEquipes } from "@/lib/equipes";
import { ROTULO_GENERO, type Genero } from "@/lib/genero";
import { chaveArea, chaveNome } from "@/lib/stats";
import { TIPOS_PUBLICACAO, type Ajustes, type TipoPublicacao } from "@/lib/types";
import type { EnvioRetrospectiva } from "@/lib/notificacoes";
import { cn } from "@/lib/utils";

const MISSOES_PRONTAS = [
  "Selfie com alguém de outro time!",
  "Rodada da água: registre um copo de água!",
  "Brinde coletivo: foto do seu grupo brindando!",
  "Foto com a organização da festa!",
];
const DURACOES_MISSAO = [5, 10, 15, 30, 45, 60];

type CopoAdmin = { id: string; nome: string; foto: string | null; fotoOculta?: boolean; criadoEm: string; volumeMl?: number | null };
type MensagemAdmin = { id: string; nome: string; copoId: string | null; mensagemId?: string | null; texto: string; criadoEm: string; foto?: string | null; tipoPublicacao?: TipoPublicacao | null };
type PerfilAdmin = { id: string; nome: string; area: string; genero: Genero };
type Estado = {
  ajustes: Ajustes;
  participantes: number;
  perfis: PerfilAdmin[];
  copos: CopoAdmin[];
  mensagens: MensagemAdmin[];
  convite: string;
  painel: string;
};
type Exclusao =
  | { tipo: "copo"; copo: CopoAdmin }
  | { tipo: "mensagem"; mensagem: MensagemAdmin }
  | { tipo: "perfil"; perfil: PerfilAdmin }
  | { tipo: "registros" }
  | { tipo: "encerrar" }
  | { tipo: "todos" };

function detalhesExclusao(acao: Exclusao) {
  switch (acao.tipo) {
    case "copo":
      return { titulo: "Apagar este copo?", descricao: `O copo de ${acao.copo.nome}, registrado às ${hora(acao.copo.criadoEm)}, e sua selfie serão removidos.` };
    case "mensagem":
      if (acao.mensagem.tipoPublicacao) {
        return { titulo: "Apagar esta publicação?", descricao: `A publicação de ${acao.mensagem.nome} será removida do feed.` };
      }
      return { titulo: "Apagar esta mensagem?", descricao: `A mensagem de ${acao.mensagem.nome} será removida do feed.` };
    case "perfil":
      return { titulo: `Excluir o perfil de ${acao.perfil.nome}?`, descricao: `O perfil da equipe ${acao.perfil.area}, suas fotos, copos e mensagens serão removidos de forma definitiva.` };
    case "registros":
      return {
        titulo: "Zerar os registros?",
        descricao: "Apaga copos, selfies, recados, comentários e reações e volta ao estoque inicial. Os perfis, fotos de perfil e acessos ficam salvos.",
        frase: "ZERAR REGISTROS",
      };
    case "encerrar":
      return {
        titulo: "Encerrar a festa?",
        descricao: "Fecha os cadastros, registros e interações do feed, publica a retrospectiva e avisa quem ativou as notificações.",
        frase: "ENCERRAR FESTA",
      };
    case "todos":
      return {
        titulo: "Apagar todos os dados?",
        descricao: "Participantes, copos, fotos e mensagens da festa serão removidos de forma definitiva.",
        frase: "APAGAR TUDO",
      };
  }
}

async function chamar<T>(corpo: object, signal?: AbortSignal) {
  const resposta = await fetch("/api/admin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
    signal,
  });
  return lerResposta<T>(resposta);
}

export default function Admin() {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [copoMl, setCopoMl] = useState("");
  const [estoque, setEstoque] = useState("");
  const [inicioContagem, setInicioContagem] = useState("");
  const [fimContagem, setFimContagem] = useState("");
  const [mensagem, setMensagem] = useState<{ texto: string; erro?: boolean } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [listaCompleta, setListaCompleta] = useState(false);
  const [mensagensCompletas, setMensagensCompletas] = useState(false);
  const [conviteVisivel, setConviteVisivel] = useState("");
  const [exclusao, setExclusao] = useState<Exclusao | null>(null);
  const [recuperacao, setRecuperacao] = useState<{ perfil: PerfilAdmin; codigo: string; expiraEm: string } | null>(null);
  const [codigoCopiado, setCodigoCopiado] = useState(false);
  const [unificacao, setUnificacao] = useState<{ destino: PerfilAdmin; origens: PerfilAdmin[]; origem: string } | null>(null);
  const [emEdicao, setEmEdicao] = useState<CopoAdmin | null>(null);
  const [fotoOculta, setFotoOculta] = useState(false);
  const [confirmacao, setConfirmacao] = useState("");
  const [textoMissao, setTextoMissao] = useState(MISSOES_PRONTAS[0]);
  const [minutosMissao, setMinutosMissao] = useState(15);
  const [novoTime, setNovoTime] = useState("");
  const [relogio, setRelogio] = useState(0);
  const operacao = useRef(false);
  const gatilho = useRef<HTMLButtonElement | null>(null);
  const tituloCopos = useRef<HTMLHeadingElement>(null);
  const tituloMensagens = useRef<HTMLHeadingElement>(null);
  const tituloPerfis = useRef<HTMLElement>(null);
  const dialogo = exclusao && detalhesExclusao(exclusao);
  const confirmaExclusao = !dialogo?.frase || confirmacao === dialogo.frase;

  function mostrarEstado(dados: Estado) {
    setEstado(dados);
    setCopoMl(String(dados.ajustes.copoMl));
    setEstoque(String(dados.ajustes.estoqueLitros));
    setInicioContagem(paraCampoLocal(dados.ajustes.inicioContagem));
    setFimContagem(paraCampoLocal(dados.ajustes.fimContagem));
  }

  useEffect(() => {
    try {
      sessionStorage.removeItem("dashboard-alcoolico:admin");
    } catch {}
    const controle = new AbortController();
    chamar<Estado>({ acao: "listar" }, controle.signal)
      .then((dados) => {
        if (!controle.signal.aborted && !operacao.current) mostrarEstado(dados);
      })
      .catch((erro) => {
        if (!controle.signal.aborted && !operacao.current && erro instanceof ErroResposta && erro.status === 503) {
          setMensagem({ texto: erro.message, erro: true });
        }
      });
    return () => controle.abort();
  }, []);

  useEffect(() => {
    const tique = () => setRelogio(Date.now());
    const primeiro = setTimeout(tique, 0);
    const intervalo = setInterval(tique, 30_000);
    return () => {
      clearTimeout(primeiro);
      clearInterval(intervalo);
    };
  }, []);

  async function executar(acao: () => Promise<void>) {
    if (operacao.current) return;
    operacao.current = true;
    setOcupado(true);
    setMensagem(null);
    try {
      await acao();
    } catch (erro) {
      if (erro instanceof ErroResposta && erro.status === 401) setEstado(null);
      setMensagem({ texto: erro instanceof TypeError ? "Confira a conexão e tente novamente." : (erro as Error).message, erro: true });
    } finally {
      operacao.current = false;
      setOcupado(false);
    }
  }

  function entrar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const chave = String(new FormData(evento.currentTarget).get("senha") ?? "");
    void executar(async () => {
      mostrarEstado(await chamar<Estado>({ acao: "entrar", senha: chave }));
    });
  }

  function sair() {
    void executar(async () => {
      await chamar({ acao: "sair" });
      setEstado(null);
      setConviteVisivel("");
    });
  }

  function atualizar() {
    void executar(async () => {
      mostrarEstado(await chamar<Estado>({ acao: "listar" }));
      setMensagem({ texto: "Listas atualizadas." });
    });
  }

  async function copiarConvite() {
    if (!estado) return;
    const url = new URL(estado.convite, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setMensagem({ texto: "Link da festa copiado." });
    } catch {
      setConviteVisivel(url);
    }
  }

  function salvar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    void executar(async () => {
      const { ajustes } = await chamar<{ ajustes: Ajustes }>({
        acao: "ajustes",
        copoMl: Number(copoMl),
        estoqueLitros: Number(estoque),
        inicioContagem: deCampoLocal(inicioContagem),
        fimContagem: deCampoLocal(fimContagem),
      });
      setEstado((anterior) => anterior && { ...anterior, ajustes });
      setMensagem({ texto: "Ajustes salvos." });
    });
  }

  function liberarReserva() {
    void executar(async () => {
      const { ajustes } = await chamar<{ ajustes: Ajustes }>({ acao: "liberarReserva" });
      setEstado((anterior) => anterior && { ...anterior, ajustes });
      setMensagem({ texto: `Reserva liberada. Estoque disponível para o evento: ${num(ajustes.estoqueLitros + RESERVA_LITROS)} L.` });
    });
  }

  function lancarMissao(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    void executar(async () => {
      const { ajustes } = await chamar<{ ajustes: Ajustes }>({ acao: "missao", texto: textoMissao, minutos: minutosMissao });
      setEstado((anterior) => anterior && { ...anterior, ajustes });
      setMensagem({ texto: `Missão lançada por ${minutosMissao} min.` });
    });
  }

  function criarTime(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const nome = novoTime.replace(/\s+/g, " ").trim();
    void executar(async () => {
      const { ajustes } = await chamar<{ ajustes: Ajustes }>({ acao: "criarEquipe", nome });
      setEstado((anterior) => anterior && { ...anterior, ajustes });
      setNovoTime("");
      setMensagem({ texto: `Time "${nome}" criado. Ele já aparece no cadastro e no perfil.` });
    });
  }

  function removerTime(nome: string) {
    void executar(async () => {
      const { ajustes } = await chamar<{ ajustes: Ajustes }>({ acao: "removerEquipe", nome });
      setEstado((anterior) => anterior && { ...anterior, ajustes });
      setMensagem({ texto: `Time "${nome}" removido.` });
    });
  }

  function definirGenero(perfil: PerfilAdmin, genero: Genero) {
    if (perfil.genero === genero) return;
    void executar(async () => {
      const { ajustes } = await chamar<{ ajustes: Ajustes }>({ acao: "definirGenero", id: perfil.id, genero });
      setEstado((anterior) => anterior && {
        ...anterior, ajustes, perfis: anterior.perfis.map((p) => p.id === perfil.id ? { ...p, genero } : p),
      });
      setMensagem({ texto: `${perfil.nome} agora conta no ${ROTULO_GENERO[genero].toLowerCase()}.` });
    });
  }

  function encerrarMissao() {
    void executar(async () => {
      const { ajustes } = await chamar<{ ajustes: Ajustes }>({ acao: "encerrarMissao" });
      setEstado((anterior) => anterior && { ...anterior, ajustes });
      setMensagem({ texto: "Missão encerrada." });
    });
  }

  function abrirEdicao(copo: CopoAdmin, botao: HTMLButtonElement) {
    gatilho.current = botao;
    setMensagem(null);
    setFotoOculta(Boolean(copo.fotoOculta));
    setEmEdicao(copo);
  }

  function abrirUnificacao(destino: PerfilAdmin, botao: HTMLButtonElement) {
    if (!estado) return;
    gatilho.current = botao;
    const origens = estado.perfis.filter((p) => p.id !== destino.id && chaveNome(p.nome) === chaveNome(destino.nome));
    if (origens.length) setUnificacao({ destino, origens, origem: origens.length === 1 ? origens[0].id : "" });
  }

  function confirmarUnificacao() {
    if (!unificacao?.origem) return;
    void executar(async () => {
      mostrarEstado(await chamar<Estado>({
        acao: "unificarParticipantes", origem: unificacao.origem, destino: unificacao.destino.id,
      }));
      setUnificacao(null);
      setMensagem({ texto: `Cadastros unificados. O time de ${unificacao.destino.nome} é ${unificacao.destino.area}.` });
      tituloPerfis.current?.focus();
    });
  }

  function gerarRecuperacao(perfil: PerfilAdmin, botao: HTMLButtonElement) {
    gatilho.current = botao;
    setCodigoCopiado(false);
    void executar(async () => {
      const { codigo, expiraEm } = await chamar<{ codigo: string; expiraEm: string }>({ acao: "gerarCodigoRecuperacao", id: perfil.id });
      setRecuperacao({ perfil, codigo, expiraEm });
    });
  }

  async function copiarCodigoRecuperacao() {
    if (!recuperacao) return;
    try {
      await navigator.clipboard.writeText(recuperacao.codigo);
      setCodigoCopiado(true);
    } catch {
      const campo = document.getElementById("codigo-gerado") as HTMLInputElement | null;
      campo?.focus();
      campo?.select();
    }
  }

  function corrigirCopo(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!emEdicao || !estado) return;
    const { id, volumeMl: volumeSalvo, fotoOculta: ocultacaoSalva } = emEdicao;
    const volumeAnterior = volumeSalvo ?? estado.ajustes.copoMl;
    const volumeMl = Number(new FormData(evento.currentTarget).get("volumeMl"));
    const correcao = {
      volumeMl: volumeMl === volumeAnterior ? undefined : volumeMl,
      fotoOculta: fotoOculta === Boolean(ocultacaoSalva) ? undefined : fotoOculta,
    };
    if (correcao.volumeMl === undefined && correcao.fotoOculta === undefined) {
      setEmEdicao(null);
      return;
    }
    void executar(async () => {
      const atualizado = await chamar<Pick<CopoAdmin, "volumeMl" | "fotoOculta">>({ acao: "corrigirCopo", id, ...correcao });
      setEstado((anterior) => anterior && {
        ...anterior,
        copos: anterior.copos.map((copo) => copo.id === id ? { ...copo, ...atualizado } : copo),
      });
      setEmEdicao(null);
      setMensagem({ texto: "Registro corrigido." });
    });
  }

  function abrirExclusao(acao: Exclusao, botao: HTMLButtonElement) {
    gatilho.current = botao;
    setConfirmacao("");
    setExclusao(acao);
  }

  function resultadoAviso(envio: EnvioRetrospectiva) {
    if (!envio.configurado) return "As notificações ainda precisam ser configuradas na Vercel.";
    if (envio.inscritos === 0) return "Nenhum aparelho está inscrito para receber avisos.";
    return `${num(envio.enviados)} de ${num(envio.inscritos)} avisos aceitos pelo serviço de notificações.`;
  }

  function avisarNovamente() {
    void executar(async () => {
      const { envio } = await chamar<{ envio: EnvioRetrospectiva }>({ acao: "avisarRetrospectiva" });
      setMensagem({ texto: resultadoAviso(envio) });
    });
  }

  function confirmarOperacao() {
    if (!exclusao || !confirmaExclusao) return;
    const acao = exclusao;
    setExclusao(null);
    void executar(async () => {
      if (acao.tipo === "encerrar") {
        const { encerradaEm, envio } = await chamar<{ encerradaEm: string; envio: EnvioRetrospectiva | null }>({
          acao: "encerrarFesta", confirmacao,
        });
        setEstado((anterior) => anterior && { ...anterior, ajustes: { ...anterior.ajustes, encerradaEm } });
        setMensagem({ texto: `Festa encerrada. Retrospectiva disponível.${envio ? ` ${resultadoAviso(envio)}` : ""}` });
      } else if (acao.tipo === "todos" || acao.tipo === "registros") {
        await chamar({ acao: acao.tipo === "todos" ? "apagarTudo" : "zerarRegistros", confirmacao });
        mostrarEstado(await chamar<Estado>({ acao: "listar" }));
        setMensagem({ texto: acao.tipo === "todos" ? "Dados da festa apagados." : "Registros zerados. Os perfis continuam ativos." });
      } else if (acao.tipo === "perfil") {
        await chamar({ acao: "apagarParticipante", id: acao.perfil.id });
        mostrarEstado(await chamar<Estado>({ acao: "listar" }));
        setMensagem({ texto: `Perfil de ${acao.perfil.nome} excluído.` });
        tituloPerfis.current?.focus();
      } else if (acao.tipo === "copo") {
        const { ok } = await chamar<{ ok: boolean }>({ acao: "apagarCopo", id: acao.copo.id });
        setEstado((anterior) => anterior && {
          ...anterior, copos: anterior.copos.filter((copo) => copo.id !== acao.copo.id),
          mensagens: anterior.mensagens.filter((m) => m.copoId !== acao.copo.id),
        });
        setMensagem({ texto: ok ? "Copo apagado." : "Este copo já havia sido removido." });
        tituloCopos.current?.focus();
      } else {
        const { ok } = await chamar<{ ok: boolean }>({ acao: "apagarMensagem", id: acao.mensagem.id });
        setEstado((anterior) => anterior && { ...anterior, mensagens: anterior.mensagens.filter((m) => m.id !== acao.mensagem.id && m.mensagemId !== acao.mensagem.id) });
        setMensagem({ texto: ok ? "Mensagem removida do feed." : "Esta mensagem já havia sido removida." });
        tituloMensagens.current?.focus();
      }
    });
  }

  const missao = estado?.ajustes.missao;
  const missaoAtiva = missao && Date.parse(missao.fim) > relogio ? missao : null;
  const retorno = <Link href="/dashboard" className={cn(buttonVariants({ size: "touch", variant: "ghost" }), "-ml-2 w-fit px-2 text-muted-foreground")}><ArrowLeft className="size-5" aria-hidden="true" /> Painel</Link>;
  const aviso = mensagem && (
    <Alert variant={mensagem.erro ? "destructive" : "default"} role={mensagem.erro ? "alert" : "status"} className="p-3">
      {mensagem.erro ? <CircleAlert aria-hidden="true" /> : <CheckCircle2 className="text-success" aria-hidden="true" />}
      <AlertDescription>{mensagem.texto}</AlertDescription>
    </Alert>
  );

  if (!estado) return (
    <main className="mx-auto w-full max-w-[512px] space-y-6 px-4 py-5 sm:px-6 sm:py-8">
      {retorno}
      <div><h1 className="text-[28px]/[34px] font-[650] tracking-tight">Administração</h1><p className="mt-1 text-muted-foreground">Acesso da organização da festa.</p></div>
      <Card className="border border-border ring-0"><CardContent>
        <form onSubmit={entrar} className="space-y-4" aria-busy={ocupado}>
          <Field className="gap-2"><FieldLabel htmlFor="senha-admin">Senha de administração</FieldLabel><Input id="senha-admin" name="senha" type="password" autoComplete="current-password" required className="h-12 bg-background px-3 text-base md:text-base" /></Field>
          {aviso}
          <Button size="action" type="submit" disabled={ocupado} className="w-full">{ocupado && <Spinner aria-hidden="true" />}Entrar</Button>
        </form>
      </CardContent></Card>
    </main>
  );

  return (
    <main className="mx-auto w-full max-w-6xl space-y-5 px-4 py-5 sm:px-6 sm:py-8">
      <header className="space-y-2 border-b border-border pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <a href={estado.painel} className={cn(buttonVariants({ size: "touch", variant: "ghost" }), "-ml-2 px-2")}>
            <ArrowLeft className="size-5" aria-hidden="true" /> Abrir painel
          </a>
          <Button type="button" variant="ghost" size="touch" onClick={sair} disabled={ocupado}>Sair da administração</Button>
        </div>
        <h1 className="text-[28px]/[34px] font-[650] tracking-tight">Administração</h1>
        <p className="text-sm text-muted-foreground tabular-nums">{num(estado.participantes)} participantes · {num(estado.copos.length)} copos registrados</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="touch" onClick={atualizar} disabled={ocupado}>
            <RefreshCw className="size-4" aria-hidden="true" /> Atualizar listas
          </Button>
          <Button type="button" variant="outline" size="touch" onClick={() => void copiarConvite()}>
            <Link2 className="size-4" aria-hidden="true" /> Copiar link da festa
          </Button>
        </div>
        {conviteVisivel && <Input aria-label="Link de convite" value={conviteVisivel} readOnly onFocus={(e) => e.currentTarget.select()} />}
      </header>
      {!emEdicao && aviso}
      <Card className="border border-cerveja/54 ring-0" role="region" aria-labelledby="encerramento-admin">
        <CardHeader><h2 id="encerramento-admin" className="text-lg font-semibold">Encerramento da festa</h2></CardHeader>
        <CardContent className="space-y-2">
          {estado.ajustes.encerradaEm ? (
            <>
              <p className="text-sm text-muted-foreground">Festa encerrada às {hora(estado.ajustes.encerradaEm)}.</p>
              <div className="flex flex-wrap gap-2">
                <Link href="/retrospectiva" className={buttonVariants({ size: "touch" })}>Abrir retrospectiva</Link>
                <Button type="button" size="touch" variant="outline" disabled={ocupado} onClick={avisarNovamente}>Enviar aviso da retrospectiva</Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">Finalize os registros e libere a apresentação com as selfies da festa.</p>
              <div className="flex flex-wrap gap-2">
                <Link href="/admin/retrospectiva" className={buttonVariants({ size: "touch" })}>Ver prévia</Link>
                <Button type="button" size="touch" variant="outline" disabled={ocupado}
                  onClick={(e) => abrirExclusao({ tipo: "encerrar" }, e.currentTarget)}>Encerrar festa</Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
      {!estado.ajustes.encerradaEm && (
        <Card className="border border-border ring-0" role="region" aria-labelledby="missao-admin">
          <CardHeader>
            <h2 id="missao-admin" className="flex items-center gap-2 text-lg font-semibold"><Zap className="size-5 text-primary" aria-hidden="true" /> Missão relâmpago</h2>
            <p className="text-sm text-muted-foreground">Um aviso no topo do app (e nas notificações) por alguns minutos.</p>
          </CardHeader>
          <CardContent className="space-y-3">
            {missaoAtiva && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cerveja/60 bg-cerveja/10 p-3">
                <p className="min-w-0 text-sm"><strong className="font-semibold">No ar até {hora(missaoAtiva.fim)}:</strong> {missaoAtiva.texto}</p>
                <Button type="button" size="touch" variant="outline" disabled={ocupado} onClick={encerrarMissao}>Encerrar missão</Button>
              </div>
            )}
            <form onSubmit={lancarMissao} className="space-y-3" aria-busy={ocupado}>
              <div role="group" aria-label="Missões prontas" className="flex flex-wrap gap-2">
                {MISSOES_PRONTAS.map((pronta) => (
                  <Button key={pronta} type="button" size="sm" variant={textoMissao === pronta ? "secondary" : "outline"}
                    aria-pressed={textoMissao === pronta} className="min-h-9" onClick={() => setTextoMissao(pronta)}>{pronta}</Button>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                <Field className="gap-2"><FieldLabel htmlFor="texto-missao">Texto da missão</FieldLabel>
                  <Input id="texto-missao" value={textoMissao} onChange={(e) => setTextoMissao(e.target.value)} maxLength={120} required minLength={3}
                    className="h-12 bg-background px-3 text-base md:text-base" /></Field>
                <Field className="gap-2"><FieldLabel htmlFor="duracao-missao">Duração</FieldLabel>
                  <select id="duracao-missao" value={minutosMissao} onChange={(e) => setMinutosMissao(Number(e.target.value))}
                    className="h-12 rounded-lg border border-input bg-background px-3 text-base">
                    {DURACOES_MISSAO.map((m) => <option key={m} value={m}>{m === 60 ? "1 h" : `${m} min`}</option>)}
                  </select></Field>
              </div>
              <Button size="touch" type="submit" disabled={ocupado || textoMissao.trim().length < 3}>
                <Zap className="size-4" aria-hidden="true" /> {missaoAtiva ? "Trocar missão" : "Lançar missão"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
      {!estado.ajustes.encerradaEm && (
        <CardTimes estado={estado} ocupado={ocupado} novoTime={novoTime} setNovoTime={setNovoTime} criar={criarTime} remover={removerTime} />
      )}
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.3fr)] lg:grid-rows-[auto_1fr]">
          <Card className="border border-border ring-0" role="region" aria-labelledby="ajustes">
            <CardHeader><h2 id="ajustes" className="text-lg font-semibold">Ajustes da festa</h2></CardHeader>
            <CardContent>
              <form onSubmit={salvar} className="grid gap-4 sm:grid-cols-2" aria-busy={ocupado}>
                <Field className="gap-2"><FieldLabel htmlFor="copo-ml">Copo (ml)</FieldLabel><Input id="copo-ml" value={copoMl} onChange={(e) => setCopoMl(e.target.value)} type="number" inputMode="decimal" min={1} max={MAX_COPO_PADRAO_ML} step="any" required className="h-12 bg-background px-3 text-base md:text-base" /></Field>
                <Field className="gap-2"><FieldLabel htmlFor="estoque-litros">Estoque inicial (L)</FieldLabel><Input id="estoque-litros" value={estoque} onChange={(e) => setEstoque(e.target.value)} type="number" inputMode="decimal" min={0} max={100000} step="any" required className="h-12 bg-background px-3 text-base md:text-base" /></Field>
                <Field className="gap-2"><FieldLabel htmlFor="inicio-contagem">Início da contagem</FieldLabel><Input id="inicio-contagem" value={inicioContagem} onChange={(e) => setInicioContagem(e.target.value)} type="datetime-local" required className="h-12 bg-background px-3 text-base md:text-base" /></Field>
                <Field className="gap-2"><FieldLabel htmlFor="fim-contagem">Fim esperado do estoque</FieldLabel><Input id="fim-contagem" value={fimContagem} onChange={(e) => setFimContagem(e.target.value)} type="datetime-local" min={inicioContagem || undefined} required className="h-12 bg-background px-3 text-base md:text-base" /></Field>
                <p className="text-sm text-muted-foreground sm:col-span-2">O copo <strong className="font-medium text-foreground">Esperado</strong> da tela inicial começa cheio com o estoque e esvazia até o fim esperado. Horário de Brasília.</p>
                <Button size="action" type="submit" disabled={ocupado} className="sm:col-span-2 sm:justify-self-start">Salvar ajustes</Button>
              </form>
              <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-4">
                <p className="text-sm text-muted-foreground">
                  {estado.ajustes.reservaLiberada
                    ? `Reserva liberada · ${num(estado.ajustes.estoqueLitros + RESERVA_LITROS)} L no total`
                    : `${RESERVA_LITROS} L em reserva`}
                </p>
                {!estado.ajustes.reservaLiberada && (
                  <Button type="button" variant="outline" size="touch" disabled={ocupado} onClick={liberarReserva}>
                    Liberar {RESERVA_LITROS} L
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        <Card className="min-w-0 border border-border ring-0 lg:col-start-2 lg:row-span-2 lg:row-start-1" role="region" aria-labelledby="copos-admin">
          <CardHeader><h2 ref={tituloCopos} id="copos-admin" tabIndex={-1} className="text-lg font-semibold">Copos registrados</h2><p className="text-muted-foreground">Mais recentes primeiro.</p></CardHeader>
          <CardContent>
            {estado.copos.length ? <ul id="registros-admin" className="divide-y divide-border">
              {(listaCompleta ? estado.copos : estado.copos.slice(0, 10)).map((copo) => (
                <li key={copo.id} className="flex min-w-0 items-center gap-2 py-2 sm:gap-3">
                  <span className="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-md bg-secondary text-muted-foreground">
                    {copo.foto ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={copo.foto} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
                    ) : <ImageIcon className="size-4" aria-hidden="true" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="wrap-anywhere text-sm font-medium">{copo.nome}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      <time dateTime={copo.criadoEm}>{hora(copo.criadoEm)}</time>
                      {" · ≈ "}{num(copo.volumeMl ?? estado.ajustes.copoMl)} ml
                    </p>
                    {copo.fotoOculta && <p className="text-xs text-muted-foreground">Selfie oculta</p>}
                  </div>
                  <Button size="touch" type="button" variant="ghost" aria-label={`Corrigir copo de ${copo.nome}`}
                    disabled={ocupado} className="size-11 shrink-0 px-0"
                    onClick={(e) => abrirEdicao(copo, e.currentTarget)}><Pencil className="size-4" aria-hidden="true" /></Button>
                  <Button size="touch" type="button" variant="ghost" aria-label={`Apagar copo de ${copo.nome}`} disabled={ocupado} className="size-11 px-0 text-error hover:text-error" onClick={(e) => abrirExclusao({ tipo: "copo", copo }, e.currentTarget)}><Trash2 className="size-5" aria-hidden="true" /></Button>
                </li>
              ))}
            </ul> : <Empty className="border-0 p-4 md:p-4"><EmptyHeader><EmptyDescription>Nenhum copo registrado ainda.</EmptyDescription></EmptyHeader></Empty>}
            {estado.copos.length > 10 && <Button variant="ghost" size="touch" aria-expanded={listaCompleta} aria-controls="registros-admin" className="mt-2 px-2" onClick={() => setListaCompleta(!listaCompleta)}>{listaCompleta ? "Ver menos registros" : `Ver os ${num(estado.copos.length)} registros`}</Button>}
          </CardContent>
        </Card>
        <Card className="border border-error/30 ring-0 lg:col-start-1 lg:row-start-2" role="region" aria-labelledby="excluir-dados">
          <CardHeader><h2 id="excluir-dados" className="text-lg font-semibold">Exclusão dos dados</h2></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">Limpa o painel e o feed para o início da festa. Os perfis continuam ativos.</p>
              <Button size="touch" type="button" variant="outline" disabled={ocupado}
                onClick={(e) => abrirExclusao({ tipo: "registros" }, e.currentTarget)}>Zerar registros</Button>
            </div>
            <div className="space-y-2 border-t border-border pt-3">
              <p className="text-sm text-muted-foreground">Exclusão definitiva dos registros e de todos os perfis.</p>
              <Button size="touch" type="button" variant="destructive" disabled={ocupado}
                onClick={(e) => abrirExclusao({ tipo: "todos" }, e.currentTarget)}>Apagar todos os dados</Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="min-w-0 border border-border ring-0" role="region" aria-label="Perfis cadastrados">
        <CardContent>
          <details>
            <summary ref={tituloPerfis} className="min-h-11 cursor-pointer rounded-sm py-2 text-lg font-semibold focus-visible:outline-2 focus-visible:outline-ring">
              Perfis cadastrados ({num(estado.participantes)})
            </summary>
            <p className="pb-1 text-sm text-muted-foreground">F/M define em qual grupo a pessoa conta no feminino × masculino. Começa por um palpite pelo nome; toque para corrigir.</p>
            {estado.perfis.length ? (
              <ul className="divide-y divide-border">
                {[...estado.perfis].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")).map((perfil) => (
                  <li key={perfil.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0 wrap-anywhere">
                      <p className="text-sm font-medium">{perfil.nome}</p>
                      <p className="text-xs text-muted-foreground">{perfil.area}</p>
                    </div>
                    <div role="group" aria-label={`Gênero de ${perfil.nome}`} className="ml-auto flex shrink-0 rounded-lg border border-border p-0.5">
                      {(["F", "M"] as const).map((genero) => (
                        <button key={genero} type="button" disabled={ocupado} aria-pressed={perfil.genero === genero}
                          aria-label={`${ROTULO_GENERO[genero]}: ${perfil.nome}`}
                          onClick={() => definirGenero(perfil, genero)}
                          className="min-h-10 min-w-10 rounded-md px-2 text-xs font-semibold text-muted-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60">
                          {genero}
                        </button>
                      ))}
                    </div>
                    {estado.perfis.some((p) => p.id !== perfil.id && chaveNome(p.nome) === chaveNome(perfil.nome)) && (
                      <Button size="touch" type="button" variant="ghost" aria-label={`Unificar perfis mantendo ${perfil.nome} (${perfil.area})`}
                        disabled={ocupado} className="size-11 shrink-0 px-0"
                        onClick={(e) => abrirUnificacao(perfil, e.currentTarget)}>
                        <Users className="size-5" aria-hidden="true" />
                      </Button>
                    )}
                    <Button size="touch" type="button" variant="ghost" aria-label={`Gerar código de recuperação para ${perfil.nome} (${perfil.area})`}
                      disabled={ocupado} className="size-11 shrink-0 px-0"
                      onClick={(e) => gerarRecuperacao(perfil, e.currentTarget)}>
                      <KeyRound className="size-5" aria-hidden="true" />
                    </Button>
                    <Button size="touch" type="button" variant="ghost" aria-label={`Excluir perfil de ${perfil.nome} (${perfil.area})`}
                      disabled={ocupado} className="size-11 shrink-0 px-0 text-error hover:text-error"
                      onClick={(e) => abrirExclusao({ tipo: "perfil", perfil }, e.currentTarget)}>
                      <Trash2 className="size-5" aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted-foreground">Nenhum perfil cadastrado.</p>}
          </details>
        </CardContent>
      </Card>

      <Card className="min-w-0 border border-border ring-0" role="region" aria-labelledby="mensagens-admin">
        <CardHeader>
          <h2 id="mensagens-admin" ref={tituloMensagens} tabIndex={-1} className="text-lg font-semibold">Publicações e comentários</h2>
          <p className="text-sm text-muted-foreground">Moderação do feed da festa.</p>
        </CardHeader>
        <CardContent>
          {estado.mensagens.length ? (
            <ul id="lista-mensagens-admin" className="divide-y divide-border">
              {(mensagensCompletas ? estado.mensagens : estado.mensagens.slice(0, 8)).map((m) => (
                <li key={m.id} className="flex items-start gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="wrap-anywhere text-sm font-medium">{m.nome}</p>
                    {m.texto && <p className="wrap-anywhere whitespace-pre-wrap text-sm">{m.texto}</p>}
                    <p className="mt-1 text-xs text-muted-foreground">
                      {m.copoId || m.mensagemId ? "Comentário" : m.tipoPublicacao ? TIPOS_PUBLICACAO[m.tipoPublicacao] : "Recado"} · <time dateTime={m.criadoEm}>{hora(m.criadoEm)}</time>
                    </p>
                    {m.foto && <a href={m.foto} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-11 items-center gap-2 text-sm underline"><ImageIcon className="size-4" aria-hidden="true" /> Ver foto</a>}
                  </div>
                  <Button type="button" size="touch" variant="ghost"
                    aria-label={`Apagar ${m.copoId || m.mensagemId ? "comentário" : m.tipoPublicacao ? "publicação" : "recado"} de ${m.nome}`} disabled={ocupado}
                    className="size-11 shrink-0 px-0 text-error hover:text-error"
                    onClick={(e) => abrirExclusao({ tipo: "mensagem", mensagem: m }, e.currentTarget)}>
                    <Trash2 className="size-5" aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">Nenhuma mensagem no feed.</p>}
          {estado.mensagens.length > 8 && (
            <Button type="button" variant="ghost" size="touch" aria-expanded={mensagensCompletas}
              aria-controls="lista-mensagens-admin" onClick={() => setMensagensCompletas(!mensagensCompletas)}>
              {mensagensCompletas ? "Ver menos mensagens" : `Ver as ${num(estado.mensagens.length)} mensagens`}
            </Button>
          )}
        </CardContent>
      </Card>

      <Dialog open={unificacao !== null} onOpenChange={(aberto) => { if (!aberto && !ocupado) setUnificacao(null); }}>
        <DialogContent finalFocus={gatilho} showCloseButton={!ocupado}>
          {unificacao && (
            <>
              <DialogTitle>Unificar cadastros</DialogTitle>
              <DialogDescription>
                As publicações e interações vão para {unificacao.destino.nome} ({unificacao.destino.area}). Use esta ação para cadastros da mesma pessoa.
              </DialogDescription>
              <label className="grid gap-1.5 text-sm font-medium">
                Cadastro de origem
                <select value={unificacao.origem} disabled={ocupado} className="min-h-11 rounded-md border border-input bg-background px-3"
                  onChange={(e) => setUnificacao({ ...unificacao, origem: e.target.value })}>
                  <option value="" disabled>Selecione o cadastro</option>
                  {unificacao.origens.map((origem) => <option key={origem.id} value={origem.id}>{origem.nome} ({origem.area})</option>)}
                </select>
              </label>
              {mensagem?.erro && aviso}
              <Button type="button" size="touch" disabled={ocupado || !unificacao.origem} onClick={confirmarUnificacao}>
                {ocupado ? "Unificando…" : `Unificar e manter ${unificacao.destino.area}`}
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={recuperacao !== null} onOpenChange={(aberto) => { if (!aberto) setRecuperacao(null); }}>
        <DialogContent finalFocus={gatilho}>
          {recuperacao && (
            <>
              <DialogTitle>Código de recuperação</DialogTitle>
              <DialogDescription>{recuperacao.perfil.nome} · {recuperacao.perfil.area}</DialogDescription>
              <p className="text-sm text-muted-foreground">
                Informe o código em particular à pessoa titular do perfil. Ele vale até {hora(recuperacao.expiraEm)} e pode ser usado uma vez.
              </p>
              <Input id="codigo-gerado" aria-label="Código gerado" value={recuperacao.codigo} readOnly className="font-mono text-base" />
              <Button type="button" size="touch" onClick={() => void copiarCodigoRecuperacao()}>
                {codigoCopiado ? "Código copiado" : "Copiar código"}
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={emEdicao !== null} onOpenChange={(aberto) => { if (!aberto && !ocupado) setEmEdicao(null); }}>
        <DialogContent finalFocus={gatilho} showCloseButton={!ocupado}>
          {emEdicao && (
            <>
              <DialogTitle>Corrigir registro</DialogTitle>
              <DialogDescription>{emEdicao.nome} · {hora(emEdicao.criadoEm)}</DialogDescription>
              <form key={emEdicao.id} className="space-y-4" onSubmit={corrigirCopo} aria-busy={ocupado}>
                <Field className="gap-2">
                  <FieldLabel htmlFor="volume-corrigido">Volume deste copo (ml)</FieldLabel>
                  <Input id="volume-corrigido" name="volumeMl" type="number" inputMode="decimal" min={1} max={MAX_VOLUME_REGISTRO_ML}
                    step="any" required defaultValue={emEdicao.volumeMl ?? estado.ajustes.copoMl}
                    className="h-11 text-base md:text-base" disabled={ocupado} />
                </Field>
                {emEdicao.foto && (
                  <label htmlFor="ocultar-selfie" className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border p-3">
                    <Checkbox id="ocultar-selfie" checked={fotoOculta} onCheckedChange={setFotoOculta} disabled={ocupado} />
                    <span>Ocultar selfie no painel, feed e linha do tempo</span>
                  </label>
                )}
                {mensagem?.erro && aviso}
                <Button type="submit" size="touch" className="w-full" disabled={ocupado}>
                  {ocupado && <Spinner aria-hidden="true" />}Salvar correção
                </Button>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={exclusao !== null} onOpenChange={(aberto) => { if (!aberto) setExclusao(null); }}>
        <AlertDialogContent finalFocus={gatilho} className="w-[calc(100%-2rem)] motion-reduce:animate-none">
          <AlertDialogHeader>
            <AlertDialogTitle>{dialogo?.titulo}</AlertDialogTitle>
            <AlertDialogDescription>{dialogo?.descricao}</AlertDialogDescription>
          </AlertDialogHeader>
          {dialogo?.frase && <Field className="gap-2"><FieldLabel htmlFor="confirmar-exclusao">Digite {dialogo.frase} para confirmar</FieldLabel><Input id="confirmar-exclusao" className="h-11 text-base md:text-base" autoComplete="off" value={confirmacao} onChange={(evento) => setConfirmacao(evento.target.value)} /></Field>}
          <AlertDialogFooter><AlertDialogCancel size="touch">Cancelar</AlertDialogCancel><AlertDialogAction size="touch" variant="destructive" disabled={!confirmaExclusao} onClick={confirmarOperacao}>{exclusao?.tipo === "encerrar" ? "Encerrar festa" : exclusao?.tipo === "registros" ? "Zerar" : "Apagar"}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}

const FIXAS = new Set<string>(EQUIPES);

/** Times do cadastro: os fixos e os criados aqui (só dá para remover um time criado e vazio). */
function CardTimes({ estado, ocupado, novoTime, setNovoTime, criar, remover }: {
  estado: Estado;
  ocupado: boolean;
  novoTime: string;
  setNovoTime: (valor: string) => void;
  criar: (evento: React.FormEvent<HTMLFormElement>) => void;
  remover: (nome: string) => void;
}) {
  const extras = estado.ajustes.equipesExtras ?? [];
  const pessoas = (time: string) => estado.perfis.filter((p) => chaveArea(p.area) === chaveArea(time)).length;
  const nome = novoTime.replace(/\s+/g, " ").trim();
  return (
    <Card className="border border-border ring-0" role="region" aria-labelledby="times-admin">
      <CardHeader>
        <h2 id="times-admin" className="flex items-center gap-2 text-lg font-semibold"><Users className="size-5 text-primary" aria-hidden="true" /> Times</h2>
        <p className="text-sm text-muted-foreground">Crie um time e ele aparece na hora na lista do cadastro e do &quot;Editar perfil&quot;.</p>
      </CardHeader>
      <CardContent className="space-y-3">
        <form onSubmit={criar} className="flex flex-wrap items-end gap-2" aria-busy={ocupado}>
          <Field className="min-w-48 flex-1 gap-2"><FieldLabel htmlFor="novo-time">Nome do time</FieldLabel>
            <Input id="novo-time" value={novoTime} onChange={(e) => setNovoTime(e.target.value)} maxLength={40} minLength={2} required
              placeholder="Ex.: Marketing" className="h-12 bg-background px-3 text-base md:text-base" /></Field>
          <Button size="touch" type="submit" disabled={ocupado || nome.length < 2}>
            <Plus className="size-4" aria-hidden="true" /> Criar time
          </Button>
        </form>
        <ul aria-label="Times do cadastro" className="flex flex-wrap gap-2">
          {listaEquipes(extras).map((time) => {
            const criado = !FIXAS.has(time);
            const total = pessoas(time);
            return (
              <li key={time} className={cn("flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm",
                criado ? "border-cerveja/60 bg-cerveja/10" : "border-border bg-background")}>
                <span className="font-medium">{time}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{num(total)}</span>
                {criado && total === 0 && (
                  <button type="button" disabled={ocupado} onClick={() => remover(time)} aria-label={`Remover o time ${time}`}
                    className="-mr-1.5 grid size-7 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-50">
                    <X className="size-4" aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <p className="text-xs text-muted-foreground">O número é quantas pessoas estão em cada time. Só dá para remover um time criado aqui e sem ninguém.</p>
      </CardContent>
    </Card>
  );
}
