"use client";

import { BarChart3, Clapperboard, Flame, House, Images, Trophy } from "lucide-react";
import { IconeBebida } from "@/components/IconesChopp";
import Link from "next/link";
import type { ComponentType } from "react";
import { useToken } from "@/lib/cliente";
import { FEED_ATIVO, VIDEO_ENCERRAMENTO } from "@/lib/config";
import { cn } from "@/lib/utils";

export type AbaInferior = "inicio" | "painel" | "feed" | "video" | "copo" | "linha" | "perfil";

type IconeAba = ComponentType<{
  className?: string;
  strokeWidth?: number;
  "aria-hidden"?: boolean;
}>;

function Aba({
  href,
  ativa,
  rotulo,
  ariaLabel,
  Icone,
}: {
  href: string;
  ativa: boolean;
  rotulo: string;
  ariaLabel?: string;
  Icone: IconeAba;
}) {
  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      aria-current={ativa ? "page" : undefined}
      className="barra-inferior__aba group relative flex min-h-12 min-w-0 flex-col items-center justify-end gap-1 rounded-xl px-1 py-1 text-[11px] leading-tight touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <span
        aria-hidden="true"
        className={cn(
          "barra-inferior__pill inline-flex h-8 w-14 max-w-full items-center justify-center rounded-full",
          !ativa && "text-muted-foreground group-hover:text-foreground",
        )}
      >
        <Icone
          className="size-5 shrink-0"
          strokeWidth={ativa ? 2.3 : 1.75}
          aria-hidden={true}
        />
      </span>
      <span
        className={cn(
          "max-w-full truncate transition-colors",
          ativa
            ? "font-semibold text-foreground"
            : "font-medium text-muted-foreground group-hover:text-foreground",
        )}
      >
        {rotulo}
      </span>
    </Link>
  );
}

export function BarraInferior({ atual }: { atual: AbaInferior }) {
  const token = useToken();
  const destinoRegistrar = token === null ? "/?destino=/copo" : "/copo";

  return (
    <nav
      aria-label="Navegação do aplicativo"
      className="barra-inferior fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/92 shadow-[0_-6px_20px_-12px_rgba(30,42,58,0.18)] backdrop-blur-xl lg:hidden print:hidden"
    >
      <div className="mx-auto grid max-w-[540px] grid-cols-5 items-end gap-0.5 pt-1.5">
        <Aba
          href="/inicio"
          ativa={atual === "inicio"}
          rotulo="Início"
          Icone={House}
        />
        <Aba
          href="/dashboard"
          ativa={atual === "painel"}
          rotulo="Painel"
          Icone={BarChart3}
        />

        <Link
          href={destinoRegistrar}
          aria-label="Registrar copo"
          aria-current={atual === "copo" ? "page" : undefined}
          className="barra-inferior__hero-link -mt-5 flex min-h-12 min-w-0 flex-col items-center justify-end gap-1 rounded-xl px-1 py-1 text-[11px] leading-tight touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <span aria-hidden="true" className="barra-inferior__fab">
            <IconeBebida className="size-[22px] shrink-0" strokeWidth={2.25} />
          </span>
          <span
            className={cn(
              "max-w-full truncate font-semibold",
              atual === "copo" ? "text-primary" : "text-foreground",
            )}
          >
            Registrar
          </span>
        </Link>

        {FEED_ATIVO ? (
          <Aba href="/feed" ativa={atual === "feed"} rotulo="Feed" Icone={Flame} />
        ) : VIDEO_ENCERRAMENTO ? (
          <Aba href="/video" ativa={atual === "video"} rotulo="Vídeo" Icone={Clapperboard} />
        ) : (
          <Aba href="/retrospectiva" ativa={false} rotulo="Retrô" ariaLabel="Retrospectiva" Icone={Trophy} />
        )}
        <Aba
          href="/linha-do-tempo"
          ativa={atual === "linha"}
          rotulo="Timeline"
          ariaLabel="Linha do tempo"
          Icone={Images}
        />
      </div>
    </nav>
  );
}
