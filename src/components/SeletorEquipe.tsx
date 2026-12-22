"use client";

import { Select } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  id: string;
  valor: string;
  aoMudar: (equipe: string) => void;
  name?: string;
  disabled?: boolean;
  invalido?: boolean;
  descricao?: string;
  className?: string;
  /** Lista de equipes (fixas + criadas no /admin); vem de `useEquipes()`. */
  equipes: readonly string[];
};

/** Lista fechada de equipes (a organização cria novas no /admin): a pessoa escolhe, não digita. A lista abre com a mesma largura do campo. */
export function SeletorEquipe({ id, valor, aoMudar, name, disabled, invalido, descricao, className, equipes }: Props) {
  return (
    <Select.Root<string>
      value={valor || null}
      onValueChange={(selecao) => aoMudar(selecao ?? "")}
      name={name}
      disabled={disabled}
      required
    >
      <Select.Trigger
        id={id}
        aria-invalid={invalido || undefined}
        aria-describedby={descricao}
        className={cn(
          "flex h-12 w-full items-center justify-between gap-2 rounded-lg border border-input bg-card px-3 text-left text-base outline-none transition-colors select-none",
          "hover:border-cerveja focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
          "aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",
          "data-disabled:cursor-not-allowed data-disabled:opacity-50 data-popup-open:border-ring",
          className,
        )}
      >
        <Select.Value placeholder="Selecione sua equipe" className="truncate data-placeholder:text-muted-foreground" />
        <Select.Icon className="shrink-0 text-muted-foreground transition-transform data-popup-open:rotate-180 motion-reduce:transition-none">
          <ChevronDown className="size-5" aria-hidden="true" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner alignItemWithTrigger={false} sideOffset={6} className="isolate z-50 outline-none">
          <Select.Popup
            className={cn(
              "w-(--anchor-width) min-w-(--anchor-width) max-w-(--available-width) origin-(--transform-origin) overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-none",
              "transition-[scale,opacity] duration-150 ease-out data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0 motion-reduce:transition-none",
            )}
          >
            <Select.List className="max-h-[min(22rem,var(--available-height))] scroll-py-1 overflow-y-auto overscroll-contain p-1">
              {equipes.map((equipe) => (
                <Select.Item
                  key={equipe}
                  value={equipe}
                  className="flex min-h-11 cursor-default items-center justify-between gap-2 rounded-md px-3 text-base outline-none select-none data-highlighted:bg-areia data-selected:font-semibold"
                >
                  <Select.ItemText>{equipe}</Select.ItemText>
                  <Select.ItemIndicator className="text-primary">
                    <Check className="size-4" aria-hidden="true" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
