"use client";

import { Check, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { AvatarPessoa } from "@/components/AvatarPessoa";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { lerResposta } from "@/lib/cliente";
import { MAX_MARCADOS } from "@/lib/config";
import { chaveNome, type Dashboard } from "@/lib/stats";

export type Pessoa = { id: string; nome: string; area: string; foto: string | null };

/** Marca quem brindou junto. Cada pessoa confirma depois, no próprio celular. */
export function EscolherPessoas({ euId, marcados, aoMudar, aoCarregar, disabled }: {
  euId: string;
  marcados: string[];
  aoMudar: (ids: string[]) => void;
  aoCarregar: (pessoas: Pessoa[]) => void;
  disabled?: boolean;
}) {
  const [pessoas, setPessoas] = useState<Pessoa[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [busca, setBusca] = useState("");

  useEffect(() => {
    const controle = new AbortController();
    fetch("/api/dashboard", { cache: "no-store", signal: controle.signal })
      .then((resposta) => lerResposta<Dashboard>(resposta))
      .then(({ ranking }) => {
        const lista = ranking.filter((p) => p.id !== euId)
          .map(({ id, nome, area, foto }) => ({ id, nome, area, foto }))
          .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
        setPessoas(lista);
        setFalhou(false);
        aoCarregar(lista);
      })
      .catch(() => { if (!controle.signal.aborted) setFalhou(true); });
    return () => controle.abort();
  }, [euId, tentativa, aoCarregar]);

  const alternar = (id: string) => aoMudar(marcados.includes(id) ? marcados.filter((m) => m !== id) : [...marcados, id]);
  const termo = chaveNome(busca);
  const visiveis = (pessoas ?? []).filter((p) => chaveNome(`${p.nome} ${p.area}`).includes(termo));
  const selecionadas = (pessoas ?? []).filter((p) => marcados.includes(p.id));

  return (
    <div className="-m-1 flex gap-2 overflow-x-auto p-1 [scrollbar-width:none]">
      {selecionadas.map((p) => (
        <button key={p.id} type="button" disabled={disabled} onClick={() => alternar(p.id)} aria-label={`Desmarcar ${p.nome}`}
          className="order-1 inline-flex h-13 max-w-56 shrink-0 items-center gap-2 rounded-full bg-cerveja pr-4 pl-1.5 text-[15px] font-semibold text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60">
          <AvatarPessoa foto={p.foto} nome={p.nome} className="size-10" classNameIniciais="bg-tinta text-xs text-cerveja" />
          <span className="truncate">{p.nome}</span>
          <Check className="size-4.5 shrink-0" strokeWidth={3} aria-hidden="true" />
        </button>
      ))}
      <Dialog onOpenChange={(aberto) => { if (!aberto) setBusca(""); }}>
        <DialogTrigger disabled={disabled} aria-label={selecionadas.length === 0 ? "Marcar alguém" : "Marcar mais alguém"}
          className="inline-flex h-13 min-w-13 shrink-0 items-center justify-center gap-2 rounded-full border-2 border-input text-[15px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60">
          {selecionadas.length === 0 && <span className="pl-4">Marcar alguém</span>}
          <Plus className={selecionadas.length === 0 ? "mr-4 size-5" : "size-6"} aria-hidden="true" />
        </DialogTrigger>
        <DialogContent closeLabel="Fechar lista de pessoas" className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_auto_minmax(0,1fr)_auto]">
          <DialogTitle className="pr-10 font-display text-xl font-bold">Quem brindou junto?</DialogTitle>
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar pessoa" placeholder="Buscar por nome ou time" className="h-12 px-4 text-base md:text-base" />
          <div className="min-h-32 overflow-y-auto" role="group" aria-label="Pessoas da festa">
            {falhou && !pessoas ? (
              <div className="space-y-2 py-4 text-center">
                <p>Não deu para carregar a lista.</p>
                <Button type="button" variant="outline" size="touch" onClick={() => setTentativa((t) => t + 1)}>Tentar novamente</Button>
              </div>
            ) : !pessoas ? <p role="status" className="py-4 text-center text-muted-foreground">Carregando pessoas…</p>
              : visiveis.length === 0 ? <p className="py-4 text-center text-muted-foreground">{pessoas.length ? "Ninguém com esse nome." : "Ainda não tem mais ninguém na festa."}</p>
              : visiveis.map((p) => {
                const marcada = marcados.includes(p.id);
                return (
                  <label key={p.id} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl px-2 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-ring has-disabled:opacity-50">
                    <AvatarPessoa foto={p.foto} nome={p.nome} className="size-10" classNameIniciais="bg-areia text-xs font-semibold" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-semibold">{p.nome}</span>
                      <span className="block truncate text-[13px] text-muted-foreground">{p.area}</span>
                    </span>
                    <input type="checkbox" className="size-6 accent-primary" checked={marcada}
                      disabled={!marcada && marcados.length >= MAX_MARCADOS} onChange={() => alternar(p.id)} />
                  </label>
                );
              })}
          </div>
          <DialogClose render={<Button type="button" size="action" />}>
            {marcados.length ? `Marcar ${marcados.length} ${marcados.length === 1 ? "pessoa" : "pessoas"}` : "Voltar"}
          </DialogClose>
        </DialogContent>
      </Dialog>
    </div>
  );
}
