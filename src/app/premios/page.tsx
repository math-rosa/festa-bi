"use client";

import { CircleAlert, Droplet, Images } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AvatarPessoa } from "@/components/AvatarPessoa";
import { BarraInferior } from "@/components/BarraInferior";
import { LinkPerfil } from "@/components/LinkPerfil";
import { Marca } from "@/components/Marca";
import { NavegacaoEvento } from "@/components/NavegacaoEvento";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { VoltarPraCasa } from "@/components/VoltarPraCasa";
import { lerResposta, num } from "@/lib/cliente";
import { AVISO_CARONA_MIN } from "@/lib/config";
import type { Dashboard } from "@/lib/stats";
import { cn } from "@/lib/utils";

export default function Premios() {
  const [dados, setDados] = useState<Dashboard | null>(null);
  const [erro, setErro] = useState("");
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    const controle = new AbortController();
    fetch("/api/dashboard", { cache: "no-store", signal: controle.signal })
      .then((resposta) => lerResposta<Dashboard>(resposta))
      .then((painel) => { setDados(painel); setErro(""); })
      .catch((falha) => {
        if (!controle.signal.aborted) setErro(falha instanceof TypeError ? "Confira a conexão e tente de novo." : (falha as Error).message);
      });
    return () => controle.abort();
  }, [tentativa]);

  const premios = dados?.social?.premios;
  const encerrada = Boolean(dados?.ajustes.encerradaEm);
  // A carona só aparece na última hora e depois da festa.
  const fimDaFesta = encerrada || Boolean(dados && Date.parse(dados.agora) >= Date.parse(dados.ajustes.fimContagem) - AVISO_CARONA_MIN * 60_000);
  const fotoDe = (id: string) => dados?.ranking.find((p) => p.id === id)?.foto ?? null;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[calc(6.25rem+env(safe-area-inset-bottom))] lg:max-w-[880px] lg:pt-5 lg:pb-10">
      <header className="flex items-center justify-between gap-3">
        <Link href="/inicio" aria-label="Início"><Marca className="-ml-0.5" /></Link>
        <div className="flex items-center gap-3"><NavegacaoEvento /><LinkPerfil /></div>
      </header>
      <h1 className="mt-7 text-center baixa:mt-2"><span className="etiqueta text-[26px]">Prêmios da festa</span></h1>
      {erro && !dados ? (
        <Alert className="mt-6">
          <CircleAlert aria-hidden="true" />
          <AlertDescription className="space-y-3"><p>{erro}</p>
            <Button type="button" variant="outline" size="touch" onClick={() => setTentativa((t) => t + 1)}>Tentar novamente</Button></AlertDescription>
        </Alert>
      ) : !dados || !premios ? (
        <div aria-hidden="true" className="mt-12 grid gap-2.5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-23 rounded-2xl motion-reduce:animate-none" />)}</div>
      ) : (
        <>
          <p className="mt-3.5 mb-5 text-center text-[15px] baixa:mt-1.5 baixa:mb-2 baixa:text-[13px] text-muted-foreground">
            {encerrada ? `${num(dados.kpis.brindes)} ${dados.kpis.brindes === 1 ? "brinde" : "brindes"}, do primeiro ao último.` : "Parcial: vale até a festa ser encerrada."}
          </p>
          <ul className="grid gap-2.5 baixa:max-h-88 baixa:flex-1 baixa:auto-rows-fr baixa:gap-2 lg:grid-cols-2">
            <Premio titulo="Foto mais curtida" vazio="Reaja às fotos no feed" nome={premios.fotoMaisCurtida?.nome}
              detalhe={premios.fotoMaisCurtida && `${num(premios.fotoMaisCurtida.total)} ${premios.fotoMaisCurtida.total === 1 ? "reação" : "reações"}`}
              imagem={premios.fotoMaisCurtida && <Impressa foto={premios.fotoMaisCurtida.foto} />} />
            <Premio titulo="Melhor legenda" vazio="Ainda sem dono" nome={premios.melhorLegenda?.nome}
              detalhe={premios.melhorLegenda && `“${premios.melhorLegenda.texto}”`}
              imagem={premios.melhorLegenda && <Impressa foto={premios.melhorLegenda.foto} />} />
            <Premio titulo="Craque da água" vazio="Brinde com água para concorrer" nome={premios.craqueDaAgua?.nome}
              detalhe={premios.craqueDaAgua && `${num(premios.craqueDaAgua.total)} ${premios.craqueDaAgua.total === 1 ? "água" : "águas"} na festa`}
              imagem={premios.craqueDaAgua && (
                <span className="relative">
                  <AvatarPessoa foto={fotoDe(premios.craqueDaAgua.participanteId)} nome={premios.craqueDaAgua.nome} className="size-17 baixa:size-10 ring-3 ring-foreground" classNameIniciais="bg-areia font-display text-xl font-extrabold" />
                  <Droplet className="absolute -right-1 -bottom-1 size-7 fill-agua baixa:size-5 text-tinta" aria-hidden="true" />
                </span>
              )} />
            <Premio titulo="Time mais animado" vazio="Marque a galera nos brindes" nome={premios.timeMaisAnimado?.time}
              detalhe={premios.timeMaisAnimado && `${num(premios.timeMaisAnimado.total)} ${premios.timeMaisAnimado.total === 1 ? "brinde" : "brindes"} em grupo`}
              imagem={premios.timeMaisAnimado?.foto && <Impressa foto={premios.timeMaisAnimado.foto} />} />
          </ul>
          <div className="mt-auto grid gap-3 pt-3 lg:mt-0 lg:pt-7 lg:grid-cols-2">
            <Link href="/linha-do-tempo" className={cn(buttonVariants({ size: "action" }), "hidden h-15 text-[17px] lg:inline-flex")}><Images className="size-5.5" aria-hidden="true" /> Ver álbum da festa</Link>
            {fimDaFesta && <VoltarPraCasa />}
          </div>
        </>
      )}
      <BarraInferior atual="premios" />
    </main>
  );
}

function Impressa({ foto }: { foto: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={foto} alt="" className="foto-impressa h-16 w-19 -rotate-4 baixa:h-10 baixa:w-13 object-cover object-[50%_35%]" />;
}

function Premio({ titulo, nome, detalhe, vazio, imagem }: { titulo: string; nome?: string; detalhe?: string | null; vazio: string; imagem?: React.ReactNode }) {
  return (
    <li className="flex min-h-23 items-center gap-3.5 rounded-2xl bg-card py-2.5 pr-4 pl-2.5 baixa:min-h-0 baixa:gap-2.5 baixa:py-1">
      <span aria-hidden="true" className="grid w-21 shrink-0 place-items-center baixa:w-15">{imagem || <span className="size-14 rounded-full border-2 baixa:size-10 border-dashed border-input" />}</span>
      {/* Em tela baixa, o detalhe sobe para a linha do título. */}
      <div className="min-w-0 baixa:flex baixa:flex-1 baixa:flex-wrap baixa:items-baseline baixa:gap-x-2">
        <p className="text-[15px]/5 font-medium baixa:text-[13px]/4.5">{titulo}</p>
        <p className="truncate pt-1 baixa:order-1 baixa:w-full baixa:pt-0 baixa:text-xl/6 font-display text-[23px]/7 font-extrabold tracking-tight text-primary">{nome ?? "—"}</p>
        <p className="line-clamp-2 text-[13px]/4.5 baixa:line-clamp-1 baixa:min-w-0 baixa:flex-1 text-muted-foreground">{detalhe || vazio}</p>
      </div>
    </li>
  );
}
