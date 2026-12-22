"use client";

import { Check, ImagePlus, Images, Pencil, UserRound } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { SeletorEquipe } from "@/components/SeletorEquipe";
import { comprimirFoto, hora } from "@/lib/cliente";
import { equipeNaLista, useEquipes } from "@/lib/useEquipes";
import { miniaturaFoto } from "@/lib/miniaturas";
import type { Participante, SelfiePerfil } from "@/lib/types";
import { cn } from "@/lib/utils";

type EdicaoFoto =
  | { tipo: "arquivo"; blob: Blob; previa: string }
  | { tipo: "selfie"; selfie: SelfiePerfil }
  | { tipo: "remover" };

export function EditarPerfil({
  perfil,
  avatarAtual,
  selfies,
  salvar,
}: {
  perfil: Participante;
  avatarAtual: string | null;
  selfies: SelfiePerfil[];
  salvar: (dados: FormData) => Promise<void>;
}) {
  const entradaFoto = useRef<HTMLInputElement>(null);
  const galeriaId = useId();
  const [aberto, setAberto] = useState(false);
  const [galeriaAberta, setGaleriaAberta] = useState(false);
  const [foto, setFoto] = useState<EdicaoFoto | null>(null);
  const [estado, setEstado] = useState<"pronto" | "processando" | "salvando">("pronto");
  const [erro, setErro] = useState("");
  const equipes = useEquipes();
  const [escolhida, setEquipe] = useState<string>(perfil.area);
  // Perfis antigos podem ter uma equipe fora da lista: nesse caso o campo fica vazio e a pessoa escolhe de novo.
  const equipe = equipeNaLista(escolhida, equipes);
  const ocupado = estado !== "pronto";
  const selfieSelecionada = foto?.tipo === "selfie" ? foto.selfie : null;
  const idSelecionado = foto ? selfieSelecionada?.copoId : perfil.fotoPerfilCopoId;
  const fotoParaPrevia = selfieSelecionada?.foto ?? avatarAtual;
  const previa = foto?.tipo === "arquivo" ? foto.previa
    : foto?.tipo !== "remover" && fotoParaPrevia ? miniaturaFoto(fotoParaPrevia, "avatar") : null;

  useEffect(() => {
    if (foto?.tipo === "arquivo") return () => URL.revokeObjectURL(foto.previa);
  }, [foto]);

  function mudarAbertura(abrir: boolean) {
    if (ocupado) return;
    setErro("");
    setFoto(null);
    setGaleriaAberta(false);
    setEquipe(perfil.area);
    setAberto(abrir);
  }

  async function escolherFoto(evento: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.currentTarget.files?.[0];
    evento.currentTarget.value = "";
    if (!arquivo || ocupado) return;
    setEstado("processando");
    setErro("");
    try {
      const { blob } = await comprimirFoto(arquivo, 480);
      setFoto({ tipo: "arquivo", blob, previa: URL.createObjectURL(blob) });
      setGaleriaAberta(false);
    } catch {
      setErro("Não foi possível abrir a foto. Escolha outra imagem.");
    } finally {
      setEstado("pronto");
    }
  }

  async function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (ocupado) return;
    if (!equipe) {
      setErro("Escolha sua equipe.");
      document.getElementById("perfil-equipe")?.focus();
      return;
    }
    const dados = new FormData(evento.currentTarget);
    dados.set("area", equipe);
    if (foto?.tipo === "arquivo") dados.set("foto", foto.blob, "perfil.jpg");
    if (foto?.tipo === "selfie") dados.set("fotoPerfilCopoId", foto.selfie.copoId);
    if (foto?.tipo === "remover") dados.set("removerFoto", "1");
    setEstado("salvando");
    setErro("");
    try {
      await salvar(dados);
      setFoto(null);
      setAberto(false);
    } catch (falha) {
      setErro(falha instanceof TypeError ? "Confira a conexão e tente salvar novamente." : (falha as Error).message);
    } finally {
      setEstado("pronto");
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={mudarAbertura}>
      <DialogTrigger render={<Button type="button" size="touch" variant="outline" />}>
        <Pencil className="size-4" aria-hidden="true" /> Editar perfil
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md" closeLabel="Fechar edição" showCloseButton={!ocupado}>
        <DialogTitle>Editar perfil</DialogTitle>
        <DialogDescription>Seu nome, equipe e foto aparecem no painel e no feed.</DialogDescription>
        <form onSubmit={enviar} className="space-y-4" aria-busy={ocupado}>
          <div className="flex items-center gap-3">
            <Avatar aria-hidden="true" className="size-14 shrink-0 border border-cerveja/54">
              {previa && <AvatarImage src={previa} alt="" />}
              <AvatarFallback><UserRound className="size-5" /></AvatarFallback>
            </Avatar>
            <div className="flex flex-wrap gap-1">
              <input ref={entradaFoto} type="file" accept="image/*" hidden onChange={escolherFoto} />
              <Button type="button" size="touch" variant="outline" disabled={ocupado} onClick={() => entradaFoto.current?.click()}>
                {estado === "processando" ? <Spinner aria-hidden="true" /> : <ImagePlus className="size-4" aria-hidden="true" />}
                {estado === "processando" ? "Preparando foto…" : "Enviar nova foto"}
              </Button>
              {selfies.length > 0 && (
                <Button type="button" size="touch" variant="outline" disabled={ocupado}
                  aria-expanded={galeriaAberta} aria-controls={galeriaId} onClick={() => setGaleriaAberta((atual) => !atual)}>
                  <Images className="size-4" aria-hidden="true" /> Usar selfie enviada
                </Button>
              )}
              {(foto || perfil.fotoPerfil || perfil.fotoPerfilCopoId) && (
                <Button type="button" size="touch" variant="ghost" disabled={ocupado}
                  onClick={() => setFoto(foto ? null : { tipo: "remover" })}>
                  {foto ? "Descartar seleção" : "Remover foto"}
                </Button>
              )}
            </div>
          </div>
          {selfies.length > 0 && (
            <div id={galeriaId} hidden={!galeriaAberta} className="space-y-2">
              <p className="text-sm font-medium">Suas selfies enviadas</p>
              <ul aria-label="Suas selfies enviadas" className="grid grid-cols-3 gap-2 min-[380px]:grid-cols-4">
                {galeriaAberta && selfies.map((selfie, indice) => {
                  const selecionada = selfie.copoId === idSelecionado;
                  return (
                    <li key={selfie.copoId} className="min-w-0">
                      <button type="button" disabled={ocupado} aria-pressed={selecionada}
                        aria-label={`Usar selfie ${indice + 1}, enviada às ${hora(selfie.criadoEm)}`}
                        onClick={() => { setFoto({ tipo: "selfie", selfie }); setErro(""); }}
                        className={cn("relative block aspect-square w-full overflow-hidden rounded-lg bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                          selecionada ? "ring-2 ring-primary" : "ring-1 ring-border")}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={miniaturaFoto(selfie.foto, "avatar")} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
                        {selecionada && (
                          <span className="absolute right-1 bottom-1 rounded-full bg-primary p-1 text-primary-foreground">
                            <Check className="size-3.5" aria-hidden="true" />
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="perfil-nome">Nome</Label>
            <Input id="perfil-nome" name="nome" defaultValue={perfil.nome} minLength={2} maxLength={40} required disabled={ocupado} className="h-11 text-base md:text-base" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="perfil-equipe">Equipe ou área</Label>
            <SeletorEquipe id="perfil-equipe" equipes={equipes} valor={equipe} aoMudar={setEquipe} disabled={ocupado} descricao="perfil-equipe-ajuda" className="h-11" />
            <p id="perfil-equipe-ajuda" className="text-xs text-muted-foreground">Seus brindes contam para a equipe selecionada.</p>
          </div>
          {erro && <Alert variant="destructive"><AlertDescription>{erro}</AlertDescription></Alert>}
          <Button type="submit" size="action" disabled={ocupado} className="w-full">
            {estado === "salvando" ? <><Spinner aria-hidden="true" /> Salvando…</> : "Salvar alterações"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
