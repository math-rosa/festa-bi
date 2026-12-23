"use client";

import { Camera, Check, ChevronLeft, CircleAlert, Droplet, ImagePlus, Images, Martini, X, Zap } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AvisoRetrospectiva } from "@/components/AvisoRetrospectiva";
import { EscolherPessoas, type Pessoa } from "@/components/EscolherPessoas";
import { IconeRegistroAgua, IconeRegistroChopp, IconeRegistroDrink } from "@/components/IconesChopp";
import { Faiscas } from "@/components/Marca";
import { MedidorRitmo } from "@/components/MedidorRitmo";
import { VoltarPraCasa } from "@/components/VoltarPraCasa";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import type { PlacarRegistro } from "@/lib/brindar";
import { comprimirFoto, esquecerToken, hora, idEnvio, lerResposta, lerToken, listarNomes, num, publicarMomento, registrarDrink, useToken } from "@/lib/cliente";
import { COOLDOWN_SEGUNDOS, INTERVALO_AGUA_MIN } from "@/lib/config";
import type { Ritmo } from "@/lib/pontos";
import { useRascunhoFoto } from "@/lib/rascunho-foto";
import { TIPOS_ESCOLHA, TIPOS_REGISTRO, type Missao, type TipoRegistro } from "@/lib/types";
import { cn } from "@/lib/utils";

type Eu = {
  participante: { id: string; nome: string };
  ultimoCopo: string | null;
  encerradaEm?: string;
  ritmo: Ritmo;
  missao: (Missao & { cumprida: boolean }) | null;
};

type Feito = { placar: PlacarRegistro; tipo: TipoRegistro; galera: boolean; foto: string | null; nomes: string[]; missao: boolean };

const ICONES = { chopp: IconeRegistroChopp, agua: IconeRegistroAgua, drink: IconeRegistroDrink } as const;
const BEBIDAS = TIPOS_ESCOLHA.filter((tipo): tipo is keyof typeof ICONES => tipo !== "foto");
const ehDrink = (tipo: TipoRegistro) => tipo === "chopp" || tipo === "drink";
const prazoRegistro = (ultimo: string | null) => (ultimo ? Date.parse(ultimo) + COOLDOWN_SEGUNDOS * 1000 : 0);

const titulo = "font-display text-[40px]/none font-black tracking-tight";
const acaoGrande = "h-15 w-full text-[17px]";
const acaoLeve = "h-11 text-[15px] font-semibold text-primary hover:text-primary";

type Abertura = { tipoInicial: TipoRegistro; galeraInicial: boolean };

/** O Next guarda a tela ao sair dela: a chave nova faz cada visita começar do zero (o rascunho da foto continua salvo). */
export function Brindar(props: Abertura) {
  const [visita, setVisita] = useState(0);
  useLayoutEffect(() => () => setVisita((n) => n + 1), []);
  return <Registro key={visita} {...props} />;
}

function Registro({ tipoInicial, galeraInicial }: Abertura) {
  const router = useRouter();
  const token = useToken();
  const camera = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const cabecalho = useRef<HTMLHeadingElement>(null);
  const emAndamento = useRef(false);
  const envioSemFoto = useRef<string | null>(null);
  /** O seletor de fotos pode ser cancelado: o tipo só muda quando a foto chega. */
  const tipoDaFoto = useRef<TipoRegistro | null>(null);
  const [eu, setEu] = useState<Eu | null>(null);
  const [estado, setEstado] = useState<"pronto" | "processando" | "enviando">("pronto");
  const [etapa, setEtapa] = useState<"escolher" | "detalhes">("escolher");
  const [tipo, setTipo] = useState<TipoRegistro>(tipoInicial);
  const [galera, setGalera] = useState(galeraInicial);
  const [legenda, setLegenda] = useState("");
  const [marcados, setMarcados] = useState<string[]>([]);
  const [pessoas, setPessoas] = useState<Pessoa[]>([]);
  const [naMissao, setNaMissao] = useState(false);
  /** A pessoa leu o aviso da água e quis registrar o drink mesmo assim. */
  const [semPontuar, setSemPontuar] = useState(false);
  const [feito, setFeito] = useState<Feito | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [prazo, setPrazo] = useState(0);
  const [agora, setAgora] = useState(0);
  const [encerrou, setEncerrou] = useState(false);
  const encerrada = encerrou || Boolean(eu?.encerradaEm);

  const restaurar = useCallback((salvo: { tipo: TipoRegistro; texto: string; marcados?: string[]; galera?: boolean }) => {
    // Quem veio brindar com água ou tirar a foto da galera decide na tela se aproveita a foto do rascunho.
    if ((galeraInicial && !salvo.galera) || (tipoInicial === "agua" && salvo.tipo !== "agua")) return;
    setTipo(salvo.tipo);
    setLegenda(salvo.texto);
    setMarcados(salvo.marcados ?? []);
    setGalera(Boolean(salvo.galera));
    setSemPontuar(true);
    setEtapa("detalhes");
  }, [galeraInicial, tipoInicial]);
  const rascunho = useRascunhoFoto("copo", token, restaurar);
  const { foto } = rascunho;

  const voltarCadastro = useCallback((invalido: boolean) => {
    esquecerToken();
    router.replace(invalido ? "/?cadastro=invalido&destino=/copo" : "/?destino=/copo");
  }, [router]);

  const carregar = useCallback(async (signal?: AbortSignal) => {
    setCarregando(true);
    setErro("");
    try {
      const atual = lerToken();
      if (!atual) return voltarCadastro(false);
      const resposta = await fetch("/api/eu", { headers: { "x-token": atual }, cache: "no-store", signal });
      if (resposta.status === 404) return voltarCadastro(true);
      const dados = await lerResposta<Eu>(resposta);
      setEu(dados);
      setAgora(Date.now());
      setPrazo(prazoRegistro(dados.ultimoCopo));
    } catch (falha) {
      if (!signal?.aborted) setErro(falha instanceof TypeError ? "Não foi possível carregar seu cadastro. Confira a conexão e tente novamente." : (falha as Error).message);
    } finally {
      if (!signal?.aborted) setCarregando(false);
    }
  }, [voltarCadastro]);

  useEffect(() => {
    const controle = new AbortController();
    void Promise.resolve().then(() => { if (!controle.signal.aborted) return carregar(controle.signal); });
    return () => controle.abort();
  }, [carregar]);

  useEffect(() => {
    if (!prazo || prazo <= Date.now()) return;
    const relogio = setInterval(() => {
      const instante = Date.now();
      setAgora(instante);
      if (instante >= prazo) clearInterval(relogio);
    }, 250);
    return () => clearInterval(relogio);
  }, [prazo]);

  const pausado = Boolean(eu?.ritmo.pausado);
  const avisarAgua = !feito && !galera && pausado && ehDrink(tipo) && !semPontuar;
  const tela = feito ? "feito" : avisarAgua ? "agua" : etapa;
  const pronta = Boolean(eu) && !rascunho.guardando;

  // A troca de tela leva o foco para o título novo, para quem usa leitor de tela ou teclado.
  const telaAnterior = useRef<string | null>(null);
  useEffect(() => {
    if (!pronta) return;
    if (telaAnterior.current && telaAnterior.current !== tela) cabecalho.current?.focus({ preventScroll: true });
    telaAnterior.current = tela;
    window.scrollTo({ top: 0 });
  }, [tela, pronta]);

  const espera = tipo === "chopp" ? Math.max(0, Math.ceil((prazo - agora) / 1000)) : 0;
  const ocupado = estado !== "pronto" || rascunho.guardando;
  const missao = eu?.missao && !eu.missao.cumprida && tipo !== "foto" ? eu.missao : null;

  function escolherTipo(novo: TipoRegistro) {
    setTipo(novo);
    setSemPontuar(false);
    setErro("");
    envioSemFoto.current = null;
    void rascunho.atualizar({ tipo: novo });
  }

  function abrir(entrada: typeof camera, novoTipo?: TipoRegistro) {
    tipoDaFoto.current = novoTipo ?? null;
    entrada.current?.click();
  }

  async function receberFoto(evento: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!arquivo || emAndamento.current) return;
    emAndamento.current = true;
    setErro("");
    setEstado("processando");
    const tipoFinal = tipoDaFoto.current ?? tipo;
    try {
      const comprimida = await comprimirFoto(arquivo);
      await rascunho.guardar({ ...comprimida, envio: idEnvio(), tipo: tipoFinal, texto: legenda, marcados, galera });
      setTipo(tipoFinal);
      setEtapa("detalhes");
    } catch {
      setErro("Não foi possível abrir a foto. Tire outra ou escolha outra imagem.");
    } finally {
      emAndamento.current = false;
      setEstado("pronto");
    }
  }

  async function descartar() {
    if (emAndamento.current) return;
    await rascunho.limpar();
    setEtapa("escolher");
  }

  async function brindar() {
    if (!eu || emAndamento.current || ((tipo === "chopp" || tipo === "foto") && !foto) || (tipo === "chopp" && prazo > Date.now())) return;
    const atual = lerToken();
    if (!atual) return voltarCadastro(false);
    emAndamento.current = true;
    setErro("");
    setEstado("enviando");
    try {
      const envio = foto?.envio ?? (envioSemFoto.current ??= idEnvio());
      const extras = { marcados: tipo === "foto" && !galera ? [] : marcados, missao: galera ? "galera" : naMissao && missao ? missao.inicio : null };
      const resposta = tipo === "chopp" && foto
        ? await registrarDrink(atual, envio, foto.blob, legenda, extras)
        : await publicarMomento(atual, envio, tipo as Exclude<TipoRegistro, "chopp">, legenda, foto?.blob, extras);
      if (resposta.status === 401) return voltarCadastro(true);
      if (resposta.status === 423) return setEncerrou(true);
      if (resposta.status === 429 && tipo === "chopp") {
        const segundos = Number(resposta.headers.get("Retry-After")) || COOLDOWN_SEGUNDOS;
        const instante = Date.now();
        setAgora(instante);
        setPrazo(instante + segundos * 1000);
        setErro("Aguarde o tempo indicado para registrar outro drink. Sua foto foi mantida.");
        return;
      }
      const { copo, mensagem, placar } = await lerResposta<{
        copo?: { foto: string | null; criadoEm: string }; mensagem?: { foto: string | null }; placar: PlacarRegistro;
      }>(resposta);
      const publicada = copo ? copo.foto && `/api/fotos/${copo.foto}` : mensagem?.foto ?? null;
      setFeito({
        placar, tipo, galera, foto: publicada || null, missao: Boolean(extras.missao) && !galera,
        nomes: pessoas.filter((p) => extras.marcados.includes(p.id)).map((p) => p.nome),
      });
      envioSemFoto.current = null;
      await rascunho.limpar(true);
      setEu({ ...eu, ritmo: placar.ritmo, ultimoCopo: copo?.criadoEm ?? eu.ultimoCopo, missao: eu.missao && { ...eu.missao, cumprida: eu.missao.cumprida || placar.bonus } });
      setAgora(Date.now());
      if (copo) setPrazo(prazoRegistro(copo.criadoEm));
    } catch (falha) {
      const mensagem = falha instanceof TypeError ? "A conexão falhou. Tente novamente para verificar o envio." : (falha as Error).message;
      setErro(foto ? `${mensagem} Sua foto foi mantida.` : mensagem);
    } finally {
      emAndamento.current = false;
      setEstado("pronto");
    }
  }

  /** Começa outro registro sem sair da tela. */
  function recomecar(novoTipo: TipoRegistro) {
    setFeito(null);
    setTipo(novoTipo);
    setEtapa("escolher");
    setGalera(false);
    setLegenda("");
    setMarcados([]);
    setNaMissao(false);
    setSemPontuar(false);
    setErro("");
  }

  const mostrarErro = erro && (
    <Alert variant="destructive" className="rounded-2xl p-3">
      <CircleAlert aria-hidden="true" />
      <AlertDescription>{erro}</AlertDescription>
    </Alert>
  );
  const fechar = (
    <Link href="/inicio" aria-label="Fechar" className="-ml-2.5 grid size-11 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-ring">
      <X className="size-7" strokeWidth={2.4} aria-hidden="true" />
    </Link>
  );

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-1 flex-col">
      <input ref={camera} type="file" accept="image/*" capture={galera ? "environment" : "user"} tabIndex={-1} aria-label="Tirar foto" className="sr-only" onChange={receberFoto} />
      <input ref={galeria} type="file" accept="image/*" tabIndex={-1} aria-label="Escolher foto" className="sr-only" onChange={receberFoto} />

      {encerrada ? (
        <Tela>
          {fechar}
          <h1 className={cn(titulo, "mt-5")}>Que noite, hein?</h1>
          <div className="mt-6"><AvisoRetrospectiva /></div>
          {foto && <Button type="button" variant="outline" size="touch" className="mt-3" disabled={ocupado} onClick={() => void descartar()}>Descartar foto do rascunho</Button>}
        </Tela>
      ) : !eu || rascunho.guardando ? (
        <Tela>
          {fechar}
          <h1 className={cn(titulo, "mt-5")}>Brindar</h1>
          {carregando || rascunho.guardando
            ? <p role="status" className="mt-6 flex items-center gap-2 text-muted-foreground"><Spinner aria-hidden="true" /> Carregando…</p>
            : <div className="mt-6 space-y-3">{mostrarErro}<Button type="button" size="touch" variant="secondary" onClick={() => void carregar()}>Tentar novamente</Button></div>}
        </Tela>
      ) : feito ? (
        <Tela className="text-center">
          <BrindeFeito feito={feito} cabecalho={cabecalho} />
          <div className="mt-auto grid gap-1.5 pt-6 baixa:gap-0.5 baixa:pt-3">
            <Link href="/inicio" className={cn(buttonVariants({ size: "action" }), acaoGrande)}><Check className="size-5.5" aria-hidden="true" /> Voltar pra festa</Link>
            {ehDrink(feito.tipo) && feito.placar.ritmo.drinks > 1 ? (
              <Button type="button" variant="ghost" className={acaoLeve} onClick={() => recomecar("agua")}><Droplet aria-hidden="true" /> Brindar com água</Button>
            ) : (
              <Link href="/feed" className={cn(buttonVariants({ variant: "ghost" }), acaoLeve)}>Ver no feed</Link>
            )}
          </div>
        </Tela>
      ) : avisarAgua ? (
        <Tela className="text-center">
          <button type="button" aria-label="Escolher outra coisa" onClick={() => escolherTipo("agua")} className="-ml-2.5 grid size-11 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-ring">
            <X className="size-7" strokeWidth={2.4} aria-hidden="true" />
          </button>
          <Faiscas className="mx-auto mt-3 h-12 shrink-0 baixa:hidden" />
          <div className="relative mt-3 max-h-52 min-h-14 flex-1 baixa:-mt-7"><CopoDagua className="absolute inset-0 size-full" /></div>
          <h1 ref={cabecalho} tabIndex={-1} className={cn(titulo, "mt-6 text-primary outline-none baixa:mt-3 baixa:text-[32px]/none")}>Agora vai<br />uma água!</h1>
          <p className="mt-4 text-[17px]/6 baixa:mt-2.5 baixa:text-[15px]/5">Foram {eu.ritmo.drinks} drinks em menos de 1 hora.<br />O próximo só pontua depois da água.</p>
          <ol aria-label="Seus drinks na última hora" className="mt-5 flex justify-center gap-4 baixa:mt-3 text-[13px] font-semibold tabular-nums">
            {eu.ritmo.horarios.map((instante) => (
              <li key={instante}>
                <span className="mb-1.5 grid size-15 baixa:mb-1 baixa:size-10 place-items-center rounded-full bg-card"><Martini className="size-8 text-cerveja baixa:size-5" aria-hidden="true" /></span>
                {hora(instante)}
              </li>
            ))}
            <li>
              <span className="mb-1.5 grid size-15 baixa:mb-1 baixa:size-10 place-items-center rounded-full border-3 border-dashed border-agua text-agua"><Droplet className="size-6 fill-current" aria-hidden="true" /></span>
              Agora
            </li>
          </ol>
          <div className="mt-auto grid gap-1.5 pt-6 baixa:gap-0.5 baixa:pt-3">
            {/* Segundo aviso seguido: a pessoa já registrou um drink sem pontuar e voltou. */}
            {eu.ritmo.ignorados > 0 && <VoltarPraCasa nota="Que tal encerrar a noite? Bebeu, não dirija." className="mb-2 text-left" />}
            <Button type="button" size="action" className={acaoGrande} onClick={() => { escolherTipo("agua"); if (!foto) abrir(camera, "agua"); }}>
              <Camera className="size-5.5" aria-hidden="true" /> Brindar com água
            </Button>
            <Button type="button" variant="ghost" className={acaoLeve} onClick={() => setSemPontuar(true)}><Check aria-hidden="true" /> Registrar drink sem pontuar</Button>
          </div>
        </Tela>
      ) : etapa === "escolher" ? (
        <Tela>
          {fechar}
          {galera ? (
            <>
              <h1 ref={cabecalho} tabIndex={-1} className={cn(titulo, "mt-5 outline-none")}>Todo mundo<br />pra foto!</h1>
              <p className="mt-4 text-[17px]/6 text-muted-foreground">Junte a galera e depois marque quem apareceu. A foto vale 1 brinde para cada um.</p>
              <Images className="m-auto size-28 text-primary" strokeWidth={1.4} aria-hidden="true" />
            </>
          ) : (
            <>
              <h1 ref={cabecalho} tabIndex={-1} className={cn(titulo, "mt-5 outline-none baixa:mt-2 baixa:text-[28px]")}>O que vai<br className="baixa:hidden" /> no copo?</h1>
              <fieldset disabled={ocupado} className="mt-6 baixa:mt-4">
                <legend className="sr-only">O que vai no copo?</legend>
                <div className={cn("grid gap-3", BEBIDAS.length > 2 ? "grid-cols-3" : "grid-cols-2")}>
                  {BEBIDAS.map((opcao) => {
                    const Icone = ICONES[opcao];
                    return (
                      <label key={opcao}>
                        <input type="radio" name="tipo-registro" checked={tipo === opcao} onChange={() => escolherTipo(opcao)} className="peer sr-only" />
                        <span className="tile-brinde flex h-[clamp(7rem,26dvh,13.5rem)] cursor-pointer baixa:h-[clamp(5.5rem,17dvh,8rem)] baixa:gap-2 flex-col items-center justify-center gap-3 rounded-[28px] border-2 border-input bg-card font-display text-[clamp(1.25rem,7vw,1.75rem)]/none font-extrabold tracking-tight peer-checked:border-cerveja peer-checked:bg-cerveja peer-checked:text-tinta peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-ring">
                          <Icone className="h-1/2 max-w-[70%] flex-none" />
                          {TIPOS_REGISTRO[opcao]}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              <p className="mt-3.5 mb-5 text-center text-[15px] text-muted-foreground baixa:my-2">
                {BEBIDAS.length > 2 ? "Todos valem" : "Os dois valem"} 1 brinde.
              </p>
              <MedidorRitmo drinks={eu.ritmo.drinks} pausado={pausado} />
            </>
          )}
          <div className="mt-auto grid gap-1.5 pt-6 baixa:pt-3">
            {mostrarErro}
            {foto ? (
              <>
                <Button type="button" size="action" className={acaoGrande} disabled={ocupado} onClick={() => setEtapa("detalhes")}><Check className="size-5.5" aria-hidden="true" /> Usar a foto tirada</Button>
                <Button type="button" variant="ghost" className={acaoLeve} disabled={ocupado} onClick={() => void descartar()}>Descartar foto</Button>
              </>
            ) : (
              <>
                <Button type="button" size="action" className={acaoGrande} disabled={ocupado} onClick={() => abrir(camera)}>
                  {estado === "processando" ? <><Spinner aria-hidden="true" /> Preparando foto…</> : <><Camera className="size-5.5" aria-hidden="true" /> {galera ? "Tirar a foto da galera" : "Tirar selfie"}</>}
                </Button>
                <div className="flex flex-wrap justify-center gap-x-2">
                  <Button type="button" variant="ghost" className={acaoLeve} disabled={ocupado} onClick={() => abrir(galeria)}><Images aria-hidden="true" /> Da galeria</Button>
                  {galera ? null : ehDrink(tipo) && tipo === "chopp"
                    ? <Button type="button" variant="ghost" className={acaoLeve} disabled={ocupado} onClick={() => abrir(galeria, "foto")}><ImagePlus aria-hidden="true" /> Só postar uma foto</Button>
                    : <Button type="button" variant="ghost" className={acaoLeve} disabled={ocupado} onClick={() => setEtapa("detalhes")}><Check aria-hidden="true" /> Registrar sem foto</Button>}
                </div>
              </>
            )}
          </div>
        </Tela>
      ) : (
        <>
          {/* A foto usa a altura que sobrar: os campos e o botão ficam sempre na tela. */}
          <div className="relative min-h-28 flex-1">
            {foto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={foto.url} width={foto.largura} height={foto.altura} alt="Prévia da sua foto" className="absolute inset-0 size-full object-cover object-[50%_35%]" />
            ) : (
              <div className="absolute inset-0 grid place-items-center bg-card">
                {tipo === "agua" ? <CopoDagua className="h-[min(60%,11rem)]" /> : <IconeRegistroDrink className="h-[min(60%,11rem)]" />}
              </div>
            )}
            <button type="button" aria-label="Voltar" disabled={ocupado} onClick={() => { setErro(""); if (tipo === "foto" && !galera) escolherTipo("chopp"); setEtapa("escolher"); }}
              className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-3 grid size-11 place-items-center rounded-full bg-[#101010] text-[#fff9ed] focus-visible:outline-2 focus-visible:outline-ring">
              <ChevronLeft className="size-6.5" strokeWidth={2.4} aria-hidden="true" />
            </button>
            <Button type="button" variant="outline" size="touch" disabled={ocupado} onClick={() => abrir(camera)}
              className="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-3 border-2 border-foreground bg-card font-semibold">
              <Camera aria-hidden="true" /> {foto ? "Tirar outra" : "Adicionar foto"}
            </Button>
          </div>
          <Tela className="flex-none pt-4">
            <h1 ref={cabecalho} tabIndex={-1} className="font-display baixa:text-2xl/none text-[30px]/none font-black tracking-tight outline-none">
              {tipo === "foto" && !galera ? "Foto pro álbum" : galera ? "Quem apareceu?" : "Quem brindou junto?"}
            </h1>
            {tipo === "foto" && !galera ? (
              <p className="mt-1.5 text-[15px]/[1.4] text-muted-foreground">Vai para o feed e para a linha do tempo. Só foto não vale brinde.</p>
            ) : (
              <>
                <p className="mt-1.5 mb-3 text-[15px]/[1.4] baixa:text-[13px]/[1.35] text-muted-foreground">Cada um confirma no próprio celular e ganha 1 brinde.</p>
                <EscolherPessoas euId={eu.participante.id} marcados={marcados} disabled={ocupado} aoCarregar={setPessoas}
                  aoMudar={(ids) => { setMarcados(ids); void rascunho.atualizar({ marcados: ids }); }} />
              </>
            )}
            {missao && (
              <label className="mt-3 flex min-h-14 cursor-pointer baixa:py-1.5 items-center gap-3 rounded-2xl border-2 border-input bg-card px-4 py-2.5 has-checked:border-cerveja">
                <Zap className="size-6 shrink-0 fill-destaque text-destaque" aria-hidden="true" />
                <span className="min-w-0 flex-1 text-[15px]/5"><span className="block font-semibold wrap-anywhere">{missao.texto}</span>Cumpri a missão: vale 2</span>
                <input type="checkbox" className="size-6 shrink-0 accent-primary" checked={naMissao} disabled={ocupado} onChange={(e) => setNaMissao(e.target.checked)} />
              </label>
            )}
            <Label htmlFor="legenda" className="sr-only">Legenda (opcional)</Label>
            <Input id="legenda" value={legenda} maxLength={140} disabled={ocupado} placeholder="Legenda (opcional)"
              onChange={(e) => { setLegenda(e.target.value); void rascunho.atualizar({ texto: e.target.value }); }}
              className="mt-3 h-13.5 baixa:h-12 rounded-2xl border-2 bg-card px-4 text-[17px] md:text-[17px]" />
            {pausado && ehDrink(tipo) && <p role="status" className="mt-4 text-[15px]/5 text-muted-foreground">Este drink entra no seu histórico sem pontuar. Uma água libera os pontos de novo.</p>}
            {rascunho.falha && <p role="alert" className="mt-4 text-sm text-destructive">{rascunho.falha}</p>}
            <div className="mt-auto grid gap-2 pt-3">
              {mostrarErro}
              {foto && !rascunho.falha && !ocupado && <p className="text-center text-[13px] text-muted-foreground">Rascunho salvo neste aparelho.</p>}
              <Button type="button" size="action" className={acaoGrande} disabled={ocupado || espera > 0 || (tipo === "chopp" && !foto)} onClick={() => void brindar()}>
                {estado === "enviando" ? <><Spinner aria-hidden="true" /> Enviando…</>
                  : estado === "processando" ? <><Spinner aria-hidden="true" /> Preparando foto…</>
                  : espera > 0 ? `Próximo drink em ${espera} s`
                  : <><Check className="size-5.5" aria-hidden="true" /> {tipo === "foto" && !galera ? "Publicar foto" : pausado && ehDrink(tipo) ? "Registrar sem pontuar" : "Brindar"}</>}
              </Button>
            </div>
          </Tela>
        </>
      )}
    </main>
  );
}

function Tela({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("flex flex-1 flex-col pt-[max(0.75rem,env(safe-area-inset-top))] pr-[max(1.25rem,env(safe-area-inset-right))] pb-[max(1.5rem,env(safe-area-inset-bottom))] pl-[max(1.25rem,env(safe-area-inset-left))] [img+&]:pt-6", className)}>
      {children}
    </div>
  );
}

function CopoDagua({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 150 210" fill="none" aria-hidden="true" className={className}>
      <path d="M22 66c20 8 36 12 54 2s34-12 54-2l-10 124a14 14 0 0 1-14 13H46a14 14 0 0 1-14-13Z" className="fill-agua" />
      <path d="M8 8h134l-13 183a14 14 0 0 1-14 13H35a14 14 0 0 1-14-13L8 8Z" stroke="currentColor" strokeWidth="9" strokeLinejoin="round" />
      <path d="m36 32 4 50" stroke="currentColor" strokeWidth="9" strokeLinecap="round" />
    </svg>
  );
}

function BrindeFeito({ feito, cabecalho }: { feito: Feito; cabecalho: React.RefObject<HTMLHeadingElement | null> }) {
  const { placar, tipo, galera, foto, nomes, missao } = feito;
  const { total, posicao, motivo, bonus, ritmo } = placar;
  const frase = galera ? "Galera reunida!" : tipo === "foto" ? "Foto no álbum!" : motivo === "pausa" ? "Drink anotado" : motivo === "intervalo" ? "Água anotada!" : "Brinde feito!";
  return (
    <div role="status" className="brinde-entra pt-5 baixa:pt-0">
      <Faiscas className="mx-auto h-11 baixa:h-8" />
      {foto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={foto} alt="Sua foto publicada" className="foto-impressa mx-auto mt-3 h-[clamp(5.5rem,calc(40dvh-8.5rem),13rem)] w-[86%] -rotate-3 object-cover object-[50%_35%] p-2.5" />
      ) : tipo === "agua" ? <CopoDagua className="mx-auto mt-3 h-36 baixa:h-24" /> : <IconeRegistroDrink className="mx-auto mt-3 size-36 baixa:size-24" />}
      <h1 ref={cabecalho} tabIndex={-1} className="mt-6 baixa:mt-4 font-display text-[clamp(2.25rem,12vw,3rem)]/none font-black tracking-tight text-primary outline-none">{frase}</h1>
      <p className="mt-3 text-[17px]/6 font-semibold baixa:mt-1.5">
        Você tem {num(total)} {total === 1 ? "brinde" : "brindes"}{posicao && ` e está em ${posicao}º`}.
      </p>
      <div className="text-[17px]/6 text-pretty text-muted-foreground">
        {motivo === "pausa" && <p>Este não pontuou. Uma água libera os próximos.</p>}
        {motivo === "intervalo" && <p>Boa! Águas pontuam a cada {INTERVALO_AGUA_MIN} minutos, e esta já zerou seu ritmo.</p>}
        {bonus && <p>Missão cumprida: valeu 2.</p>}
        {missao && !bonus && <p>A missão não somou ponto extra desta vez.</p>}
        {nomes.length > 0 && <p>{listarNomes(nomes)} já {nomes.length === 1 ? "pode" : "podem"} confirmar.</p>}
      </div>
      {ehDrink(tipo) && <MedidorRitmo drinks={ritmo.drinks} pausado={ritmo.pausado} className="mt-6 text-left baixa:mt-3" />}
    </div>
  );
}
