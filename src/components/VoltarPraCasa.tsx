import { Car, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** Abre o app da Uber (ou o site) com a partida no local da pessoa. */
const LINK_CARONA = "https://m.uber.com/ul/?action=setPickup&pickup=my_location";

/** Carona por aplicativo. Só aparece no fim da festa e no segundo aviso de água seguido. */
export function VoltarPraCasa({ nota = "Bebeu? Não dirija.", destaque = false, className }: { nota?: string; destaque?: boolean; className?: string }) {
  return (
    <a
      href={LINK_CARONA}
      target="_blank"
      rel="noreferrer"
      className={cn(
        "flex min-h-15 items-center gap-3.5 rounded-2xl border-2 px-4 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        destaque ? "border-cerveja bg-cerveja text-tinta" : "border-foreground bg-card text-foreground",
        className,
      )}
    >
      <Car className="size-6.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block text-[17px]/6 font-semibold">Voltar pra casa</span>
        <span className="block text-[13px]/4.5">{nota}</span>
      </span>
      <ChevronRight className="size-5.5 shrink-0" aria-hidden="true" />
      <span className="sr-only">(abre a Uber em outra aba)</span>
    </a>
  );
}
