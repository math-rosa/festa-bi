"use client";

import { ArrowRight, Camera, CircleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { Marca } from "@/components/Marca";
import { AvisoRetrospectiva } from "@/components/AvisoRetrospectiva";
import { CameraAvatar, type FotoAvatar } from "@/components/CameraAvatar";
import { Creditos } from "@/components/Creditos";
import { esquecerResumoPerfil } from "@/components/LinkPerfil";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SeletorEquipe } from "@/components/SeletorEquipe";
import { useEquipes } from "@/lib/useEquipes";
import { Spinner } from "@/components/ui/spinner";
import { esquecerToken, idEnvio, lerResposta, salvarToken, useToken } from "@/lib/cliente";

function destinoSeguro(bruto: string | null) {
  if (bruto && ["/inicio", "/dashboard", "/copo", "/premios", "/feed", "/video", "/linha-do-tempo", "/perfil"].includes(bruto)) return bruto;
  return "/inicio";
}

function CadastroConteudo() {
  const router = useRouter();
  const parametros = useSearchParams();
  const destino = destinoSeguro(parametros.get("destino"));
  const cadastroInvalido = parametros.get("cadastro") === "invalido";
  const conviteInvalido = parametros.get("convite") === "invalido";

  const token = useToken();
  const [verificado, setVerificado] = useState(false);
  const [nome, setNome] = useState("");
  const [area, setArea] = useState("");
  const [aceito, setAceito] = useState(false);
  const [recuperando, setRecuperando] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [validar, setValidar] = useState(false);
  const [semConvite, setSemConvite] = useState(false);
  const [fotoPerfil, setFotoPerfil] = useState<FotoAvatar | null>(null);
  const [cameraAberta, setCameraAberta] = useState(false);
  const [encerrada, setEncerrada] = useState(false);
  const envio = useRef(false);
  const tentativa = useRef<{ nome: string; area: string; id: string } | null>(null);

  useEffect(() => {
    // Durante o cadastro quem navega é o próprio envio, depois de mandar a foto do perfil.
    if (!token || envio.current) return;
    const controle = new AbortController();

    fetch("/api/eu", { headers: { "x-token": token }, signal: controle.signal })
      .then((resposta) => {
        if (resposta.ok) {
          router.replace(destino);
        } else if (resposta.status === 404) {
          esquecerToken();
          router.replace("/?cadastro=invalido");
          setVerificado(true);
        } else if (resposta.status === 403) {
          setSemConvite(true);
          setVerificado(true);
        } else {
          throw new Error();
        }
      })
      .catch(() => {
        if (!controle.signal.aborted) router.replace(destino);
      });

    return () => controle.abort();
  }, [destino, router, token]);

  useEffect(() => {
    const controle = new AbortController();
    fetch("/api/areas", { signal: controle.signal })
      .then((resposta) => {
        if (resposta.status === 403) setSemConvite(true);
        else setEncerrada(resposta.headers.get("x-festa-encerrada") === "1");
      })
      .catch(() => {});
    return () => controle.abort();
  }, []);

  const equipes = useEquipes();
  const areaDigitada = area;
  const nomeValido = nome.trim().length >= 2;

  const erroNome = (validar || nome.length > 0) && !nomeValido;
  const erroArea = validar && !areaDigitada;

  async function enviarCadastro() {
    if (envio.current || (recuperando ? !codigo.trim() : !aceito)) return;
    setValidar(true);
    setErro("");

    if (nome.trim().length < 2 || !areaDigitada) {
      document.getElementById(nome.trim().length < 2 ? "nome" : "area")?.focus();
      return;
    }

    envio.current = true;
    setEnviando(true);
    try {
      const nomeDigitado = nome.trim();
      if (tentativa.current?.nome !== nomeDigitado || tentativa.current?.area !== areaDigitada) {
        tentativa.current = { nome: nomeDigitado, area: areaDigitada, id: idEnvio() };
      }
      const resposta = await fetch("/api/participantes", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-envio-id": tentativa.current.id },
        body: JSON.stringify({
          nome: nomeDigitado,
          area: areaDigitada,
          ...(recuperando && { acao: "resgatarCadastro", codigo }),
        }),
      });

      if (resposta.status === 423) {
        setEncerrada(true);
        return;
      }
      if (resposta.status === 409 && !recuperando) {
        const conflito = await resposta.clone().json().catch(() => null);
        if (conflito?.recuperacaoDisponivel) setRecuperando(true);
      }
      const dados = await lerResposta<{ token: string }>(resposta);
      salvarToken(dados.token);
      if (fotoPerfil && !recuperando) {
        // A foto é um extra: se o envio falhar, a pessoa entra mesmo assim e troca depois no perfil.
        const formulario = new FormData();
        formulario.set("nome", nomeDigitado);
        formulario.set("area", areaDigitada);
        formulario.set("foto", fotoPerfil.blob, "perfil.jpg");
        await fetch("/api/eu", { method: "PATCH", headers: { "x-token": dados.token }, body: formulario }).catch(() => null);
        esquecerResumoPerfil(dados.token);
      }
      router.replace(destino);
    } catch (falha) {
      setErro(falha instanceof TypeError ? "Confira sua conexão e tente entrar novamente." : (falha as Error).message);
      envio.current = false;
      setEnviando(false);
    }
  }

  function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    void enviarCadastro();
  }

  function alternarRecuperacao() {
    setRecuperando(!recuperando);
    setCodigo("");
    setErro("");
    setValidar(false);
  }

  const formulario = token !== undefined && !(token && !verificado) && !semConvite && (!encerrada || recuperando);

  return (
    <>
    <main inert={cameraAberta} className="mx-auto flex w-full max-w-[480px] flex-1 flex-col px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-10">
      <header className="flex items-center justify-between gap-2">
        <Marca />
        {formulario && (
          <Button type="button" variant="ghost" size="touch" className="-mr-2 px-2" disabled={enviando} onClick={alternarRecuperacao}>
            {recuperando ? "Voltar" : "Recuperar cadastro"}
          </Button>
        )}
      </header>

      <div className="mt-2">
        <h1 className="text-[28px]/[34px] font-[650] tracking-tight">{recuperando ? "Recuperar cadastro" : encerrada ? "Retrospectiva da festa" : "Entrar na festa"}</h1>
        {recuperando ? (
          <p className="mt-1 text-sm text-muted-foreground">Use o mesmo nome e time e informe o código enviado pela organização.</p>
        ) : !encerrada && (
          <p className="mt-1 text-sm text-muted-foreground baixa:hidden">
            Brinde com a galera, poste suas fotos e acompanhe o ranking ao vivo.
          </p>
        )}
      </div>

      {token === undefined || (token && !verificado) ? (
        <div role="status" className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner aria-hidden="true" /> Verificando cadastro…
        </div>
      ) : semConvite ? (
        <Alert className="mt-6 rounded-lg p-3">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>{conviteInvalido ? "Convite inválido ou expirado" : "Acesso pelo convite da festa"}</AlertTitle>
          <AlertDescription>Abra o link enviado pela organização.</AlertDescription>
        </Alert>
      ) : encerrada && !recuperando ? (
        <div className="mt-5 space-y-2">
          <AvisoRetrospectiva />
          <Button type="button" variant="outline" size="touch" onClick={alternarRecuperacao}>Recuperar cadastro</Button>
        </div>
      ) : (
        <form onSubmit={enviar} noValidate className="mt-3 space-y-2.5 baixa:mt-2" aria-busy={enviando}>
          {cadastroInvalido && !recuperando && (
            <Alert className="rounded-lg p-3">
              <CircleAlert />
              <AlertDescription>Para acessar um cadastro existente, selecione Recuperar cadastro.</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2.5">
            <Field data-invalid={erroNome} className="gap-1.5">
              {/* O aviso fica na linha do rótulo: aparecer ou sumir não empurra o campo de baixo no meio do toque. */}
              <div className="flex min-h-5 items-baseline justify-between gap-2">
                <FieldLabel htmlFor="nome">Seu nome</FieldLabel>
                {erroNome && <FieldError id="nome-erro" className="text-right text-xs text-error">Informe pelo menos 2 caracteres.</FieldError>}
              </div>
              <div className="flex gap-2">
              <Input
                id="nome"
                value={nome}
                onChange={(evento) => setNome(evento.target.value)}
                autoComplete="given-name"
                maxLength={40}
                required
                aria-invalid={erroNome || undefined}
                aria-describedby={erroNome ? "nome-erro" : undefined}
                placeholder="Nome ou apelido"
                className="h-11 min-w-0 flex-1 bg-card px-3 text-base md:text-base"
              />
              {!recuperando && (
                <button
                  type="button"
                  onClick={() => setCameraAberta(true)}
                  aria-label={fotoPerfil ? "Trocar foto de perfil" : "Adicionar foto de perfil (opcional)"}
                  className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full border border-input bg-card text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {fotoPerfil ? (
                    // Prévia local (blob:), o next/image não se aplica.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={fotoPerfil.previa} alt="" className="size-full object-cover" />
                  ) : <Camera className="size-5" aria-hidden="true" />}
                </button>
              )}
              </div>
            </Field>

            <Field data-invalid={erroArea} className="gap-1.5">
              <div className="flex min-h-5 items-baseline justify-between gap-2">
                <FieldLabel htmlFor="area">Área ou time</FieldLabel>
                {erroArea && <FieldError id="area-erro" className="text-right text-xs text-error">Escolha sua equipe.</FieldError>}
              </div>
              <SeletorEquipe id="area" equipes={equipes} valor={area} aoMudar={setArea} invalido={erroArea} descricao={erroArea ? "area-erro" : undefined} className="h-11" />
            </Field>
          </div>

          {recuperando ? (
            <Field className="gap-1.5">
              <FieldLabel htmlFor="codigo-recuperacao">Código de recuperação</FieldLabel>
              <Input id="codigo-recuperacao" value={codigo} maxLength={32} autoComplete="one-time-code"
                autoCapitalize="none" spellCheck={false} onChange={(evento) => setCodigo(evento.target.value)}
                className="h-11 bg-card px-3 text-base" />
            </Field>
          ) : (
            <div className="rounded-xl border border-border bg-card px-3 py-2.5 focus-within:border-ring">
              <label htmlFor="aceite" className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                <Checkbox id="aceite" checked={aceito} onCheckedChange={setAceito} className="size-5 shrink-0 rounded-sm" aria-labelledby="aceite-titulo" aria-describedby="aceite-aviso" />
                <span id="aceite-titulo">Aceito os combinados da festa</span>
              </label>
              <div id="aceite-aviso" className="mt-1.5 space-y-1 text-[13px]/[1.35] text-muted-foreground">
                <p>Autorizo mostrar meu nome e minhas selfies no app e usar minhas fotos no especial da festa, nos grupos da empresa.</p>
                <p>Se eu beber, vai ser com moderação. O ranking é brincadeira.</p>
                <p>Depois da festa, os registros são apagados do app.</p>
              </div>
            </div>
          )}

          {erro && <Alert variant="destructive" className="p-3"><CircleAlert /><AlertDescription>{erro}</AlertDescription></Alert>}

          <Button type="submit" size="action" disabled={enviando || !nomeValido || !areaDigitada || (recuperando ? !codigo.trim() : !aceito)} className="w-full">
            {enviando ? <><Spinner aria-hidden="true" /> Entrando…</> : <>
              {recuperando ? "Acessar meu cadastro" : "Entrar"} <ArrowRight className="size-5" aria-hidden="true" />
            </>}
          </Button>

          {fotoPerfil && !recuperando && (
            <Button type="button" size="touch" variant="ghost" className="px-2" onClick={() => {
              URL.revokeObjectURL(fotoPerfil.previa);
              setFotoPerfil(null);
            }}>
              Remover foto
            </Button>
          )}
        </form>
      )}

      <footer className="mt-auto flex flex-wrap items-center justify-between gap-x-3 pt-1 text-muted-foreground baixa:pt-0">
        <Creditos />
        <Link href="/admin" aria-label="Acesso da organização" className="inline-flex min-h-11 items-center text-xs underline underline-offset-4">Organização</Link>
      </footer>
    </main>
    {cameraAberta && (
      <CameraAvatar
        aoFechar={() => setCameraAberta(false)}
        aoConfirmar={(foto) => {
          if (fotoPerfil) URL.revokeObjectURL(fotoPerfil.previa);
          setFotoPerfil(foto);
          setCameraAberta(false);
        }}
      />
    )}

    </>
  );
}

export default function Cadastro() {
  return (
    <Suspense>
      <CadastroConteudo />
    </Suspense>
  );
}
