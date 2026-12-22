import { PartyPopper, BarChart3, Clapperboard, Flame, House, Images, Trophy, User } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { FEED_ATIVO, VIDEO_ENCERRAMENTO } from "@/lib/config";

const itemClasse =
  "nav-evento-item inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-[current=page]:bg-cerveja/24 aria-[current=page]:text-foreground aria-[current=page]:ring-1 aria-[current=page]:ring-inset aria-[current=page]:ring-cerveja/54 [&_svg]:size-4 [&_svg]:shrink-0 aria-[current=page]:[&_svg]:text-primary";

export function NavegacaoEvento({ atual }: { atual?: "inicio" | "painel" | "feed" | "video" | "linha" | "perfil" }) {
  return (
    <div className="hidden items-center gap-3 lg:flex">
    <nav
      aria-label="Navegação do evento"
      className="inline-flex items-center gap-0.5 rounded-full border border-border bg-card/90 p-1"
    >
      <Link href="/inicio" aria-current={atual === "inicio" ? "page" : undefined} className={itemClasse}>
        <House aria-hidden="true" /> Início
      </Link>
      <Link href="/dashboard" aria-current={atual === "painel" ? "page" : undefined} className={itemClasse}>
        <BarChart3 aria-hidden="true" /> Painel
      </Link>
      {FEED_ATIVO ? (
        <Link href="/feed" aria-current={atual === "feed" ? "page" : undefined} className={itemClasse}>
          <Flame aria-hidden="true" /> Feed
        </Link>
      ) : VIDEO_ENCERRAMENTO ? (
        <Link href="/video" aria-current={atual === "video" ? "page" : undefined} className={itemClasse}>
          <Clapperboard aria-hidden="true" /> Vídeo
        </Link>
      ) : (
        <Link href="/retrospectiva" className={itemClasse}>
          <Trophy aria-hidden="true" /> Retrospectiva
        </Link>
      )}
      <Link href="/linha-do-tempo" aria-current={atual === "linha" ? "page" : undefined} className={itemClasse}>
        <Images aria-hidden="true" /> Linha do tempo
      </Link>
      <Link href="/perfil" aria-current={atual === "perfil" ? "page" : undefined} className={itemClasse}>
        <User aria-hidden="true" /> Perfil
      </Link>
    </nav>
    <Link href="/copo" className={buttonVariants({ size: "touch" })}><PartyPopper aria-hidden="true" /> Brindar</Link>
    </div>
  );
}
