import { Play } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function AvisoRetrospectiva() {
  return (
    <aside className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cerveja/54 bg-cerveja/16 px-3.5 py-2">
      <p className="text-sm font-semibold">A festa foi encerrada</p>
      <Link href="/retrospectiva" className={cn(buttonVariants({ size: "touch", variant: "secondary" }), "w-fit")}>
        <Play className="size-4" aria-hidden="true" /> Ver retrospectiva
      </Link>
    </aside>
  );
}
