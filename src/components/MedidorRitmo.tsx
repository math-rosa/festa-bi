import { Droplet, Martini } from "lucide-react";
import { LIMITE_DRINKS } from "@/lib/config";
import { cn } from "@/lib/utils";

function aviso(drinks: number, pausado: boolean) {
  if (pausado) return { titulo: "Agora vai uma água!", nota: "O próximo drink só pontua depois dela." };
  if (drinks === 0) return { titulo: "Nenhum drink na última hora", nota: `Depois do ${LIMITE_DRINKS}º, o próximo é água.` };
  if (drinks < LIMITE_DRINKS - 1) {
    return { titulo: `${drinks} ${drinks === 1 ? "drink" : "drinks"} na última hora`, nota: `Depois do ${LIMITE_DRINKS}º, o próximo é água.` };
  }
  return {
    titulo: `Já ${drinks === 1 ? "é 1 drink" : `são ${drinks} drinks`} na última hora`,
    nota: `Depois do ${LIMITE_DRINKS}º, só uma água libera os pontos. Tomar agora zera a contagem.`,
  };
}

/** Quantos drinks a pessoa já tomou na última hora e quando a água vai ser pedida. */
export function MedidorRitmo({ drinks, pausado, className }: { drinks: number; pausado: boolean; className?: string }) {
  const { titulo, nota } = aviso(drinks, pausado);
  return (
    <section aria-label="Seu ritmo" className={cn("rounded-2xl bg-card p-4 text-[15px]/[1.4] baixa:p-3 baixa:text-[13px]/[1.35]", className)}>
      <div aria-hidden="true" className="mb-3 flex gap-2.5 baixa:mb-1.5">
        {Array.from({ length: LIMITE_DRINKS }, (_, i) => (
          <span key={i} className={cn("grid size-11 place-items-center baixa:size-8 rounded-full border-2",
            i < drinks || pausado ? "border-cerveja bg-cerveja text-tinta" : "border-input text-input")}>
            <Martini className="size-5.5 baixa:size-4" />
          </span>
        ))}
        <span className={cn("grid size-11 place-items-center baixa:size-8 rounded-full border-2 border-dashed border-agua text-agua", pausado && "bg-agua/20")}>
          <Droplet className="size-5.5 fill-current baixa:size-4" />
        </span>
      </div>
      <p className="text-[17px] font-semibold baixa:text-[15px]">{titulo}</p>
      <p className="text-muted-foreground">{nota}</p>
    </section>
  );
}
