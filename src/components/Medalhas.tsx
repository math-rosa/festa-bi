import { Droplets, Rocket, Star, Users } from "lucide-react";
import { IconeBebida } from "@/components/IconesChopp";
import { descricaoMedalha, MEDALHAS, type MedalhaId } from "@/lib/medalhas";
import { cn } from "@/lib/utils";

const ICONES = { pioneiro: Rocket, hidratado: Droplets, influencer: Star, timeCompleto: Users, saideira: IconeBebida } as const;

/** Ícones compactos das medalhas, ao lado do nome no ranking. */
export function MedalhasCompactas({ medalhas, className }: { medalhas?: MedalhaId[]; className?: string }) {
  if (!medalhas?.length) return null;
  return (
    <span className={cn("inline-flex items-center gap-0.5 align-middle", className)}>
      <span className="sr-only">Medalhas: {medalhas.map((id) => MEDALHAS[id].nome).join(", ")}.</span>
      {medalhas.map((id) => {
        const Icone = ICONES[id];
        return (
          <span key={id} title={MEDALHAS[id].nome} aria-hidden="true"
            className="grid size-5 place-items-center rounded-full bg-cerveja/35 text-primary">
            <Icone className="size-3" strokeWidth={2.4} />
          </span>
        );
      })}
    </span>
  );
}

/** Lista completa, com nome e descrição, no perfil. */
export function ListaMedalhas({ medalhas, encerrada = false }: { medalhas: MedalhaId[]; encerrada?: boolean }) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {medalhas.map((id) => {
        const Icone = ICONES[id];
        return (
          <li key={id} className="flex items-center gap-3 rounded-lg border border-cerveja/55 bg-cerveja/10 p-2.5">
            <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-cerveja/40 text-primary">
              <Icone className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold">{MEDALHAS[id].nome}</p>
              <p className="text-xs text-muted-foreground">{descricaoMedalha(id, encerrada)}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
