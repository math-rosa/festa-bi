import type { Metadata } from "next";
import { Clapperboard, Download, Images, Trophy } from "lucide-react";
import Link from "next/link";
import { BarraInferior } from "@/components/BarraInferior";
import { LogoChoppBi } from "@/components/IconesChopp";
import { LinkPerfil } from "@/components/LinkPerfil";
import { NavegacaoEvento } from "@/components/NavegacaoEvento";
import { buttonVariants } from "@/components/ui/button";
import { notFound } from "next/navigation";
import { NOME_EVENTO, VIDEO_ENCERRAMENTO } from "@/lib/config";
import { TEMA } from "@/lib/tema";

export const metadata: Metadata = {
  title: `Vídeo de encerramento — ${TEMA.nomeApp}`,
  description: "O vídeo de encerramento da festa.",
};

/** Mensagem da organização: NEXT_PUBLIC_VIDEO_MENSAGEM, com parágrafos separados por "|". */
const MENSAGEM = (process.env.NEXT_PUBLIC_VIDEO_MENSAGEM ||
  `Obrigado por fazer ${NOME_EVENTO} acontecer! Cada registro, selfie e recado entrou para a história.|Até a próxima!`)
  .split("|").map((p) => p.trim()).filter(Boolean);

export default function VideoPage() {
  const video = VIDEO_ENCERRAMENTO;
  if (!video) notFound();
  return (
    <main className="mx-auto w-full max-w-5xl space-y-5 px-4 pt-5 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-8 lg:pb-8">
      <header className="flex items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex min-w-0 items-center gap-3">
          <LogoChoppBi className="size-10 shrink-0" />
          <h1 className="truncate text-[clamp(1.25rem,4vw,1.65rem)] leading-tight font-bold tracking-tight">Vídeo da festa</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <NavegacaoEvento atual="video" />
          <LinkPerfil />
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:items-start lg:gap-10">
        {/* Vídeo vertical: no celular ocupa a largura da tela; no desktop fica ao lado do recado. */}
        <video
          className="mx-auto aspect-[9/16] w-full max-w-[360px] rounded-2xl bg-foreground shadow-lg lg:max-w-none"
          src={video.src}
          poster={video.capa}
          controls
          playsInline
          preload="metadata"
        >
          Seu navegador não reproduz vídeos. <a href={video.src}>Baixe o vídeo</a>.
        </video>

        <section aria-labelledby="obrigado" className="space-y-4 rounded-2xl border border-border bg-card p-5 sm:p-6">
          <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-cerveja/25 text-primary">
            <Clapperboard className="size-6" />
          </span>
          <div className="space-y-3">
            <h2 id="obrigado" className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Obrigado, galera!</h2>
            {MENSAGEM.map((paragrafo, i) => (
              <p key={i} className={i === MENSAGEM.length - 1 ? "font-display text-xl font-bold text-primary" : "text-pretty"}>{paragrafo}</p>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            O feed da festa foi encerrado. As fotos continuam na linha do tempo e o ranking final está na retrospectiva.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href="/retrospectiva" className={buttonVariants({ size: "touch" })}><Trophy aria-hidden="true" /> Retrospectiva</Link>
            <Link href="/linha-do-tempo" className={buttonVariants({ size: "touch", variant: "outline" })}><Images aria-hidden="true" /> Linha do tempo</Link>
            <a href={video.src} download className={buttonVariants({ size: "touch", variant: "ghost" })}>
              <Download aria-hidden="true" /> Baixar vídeo
            </a>
          </div>
        </section>
      </div>

      <BarraInferior atual="video" />
    </main>
  );
}
