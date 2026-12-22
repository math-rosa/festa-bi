import { LogoChoppBi } from "@/components/IconesChopp";
import { TEMA } from "@/lib/tema";
import { cn } from "@/lib/utils";

/** Logotipo do topo: "brindaí" desenhado no tema padrão, símbolo e nome nos demais. */
export function Marca({ className }: { className?: string }) {
  if (TEMA.id === "festa") {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src="/temas/festa/marca.svg" alt={TEMA.nomeApp} width={150} height={48} className={cn("h-auto w-[clamp(7.5rem,38vw,9.4rem)] shrink-0", className)} />;
  }
  return (
    <span className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <LogoChoppBi className="size-9 shrink-0" />
      <span className="font-display text-xl font-bold tracking-tight">{TEMA.nomeApp}</span>
    </span>
  );
}

/** Três faíscas rosas que comemoram um brinde. */
export function Faiscas({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 48" fill="none" strokeWidth="11" strokeLinecap="round" aria-hidden="true" className={cn("stroke-destaque", className)}>
      <path d="M12 12 24 38M60 8v28M108 12 96 38" />
    </svg>
  );
}
