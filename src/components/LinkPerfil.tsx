"use client";

import { User } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AvatarPessoa } from "@/components/AvatarPessoa";
import { lerResposta, useToken } from "@/lib/cliente";
import { cn } from "@/lib/utils";

type Resumo = { nome: string; fotoPerfil: string | null };

// Uma consulta por token durante a sessão da página: o avatar aparece em várias telas.
const cache = new Map<string, Promise<Resumo | null>>();
const EVENTO_RESUMO = "chopp:resumo-perfil";

/** Chame depois de mudar nome ou foto: o avatar do topo busca o perfil de novo. */
export function esquecerResumoPerfil(token: string) {
  cache.delete(token);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENTO_RESUMO));
}

function buscarResumo(token: string) {
  let pedido = cache.get(token);
  if (!pedido) {
    pedido = fetch("/api/eu", { headers: { "x-token": token }, cache: "no-store" })
      .then(async (resposta) => {
        if (!resposta.ok) return null;
        const { participante } = await lerResposta<{ participante: Resumo }>(resposta);
        return { nome: participante.nome, fotoPerfil: participante.fotoPerfil ?? null };
      })
      .catch(() => {
        cache.delete(token);
        return null;
      });
    cache.set(token, pedido);
  }
  return pedido;
}

/** Atalho para o perfil no topo das telas do celular (o rodapé não tem a aba Perfil). */
export function LinkPerfil({ className }: { className?: string }) {
  const token = useToken();
  const [resumo, setResumo] = useState<Resumo | null>(null);

  useEffect(() => {
    if (!token) return;
    let ativo = true;
    const carregar = () => void buscarResumo(token).then((r) => ativo && setResumo(r));
    carregar();
    window.addEventListener(EVENTO_RESUMO, carregar);
    return () => {
      ativo = false;
      window.removeEventListener(EVENTO_RESUMO, carregar);
    };
  }, [token]);

  const href = token === null ? "/?destino=/perfil" : "/perfil";
  return (
    <Link
      href={href}
      aria-label="Meu perfil"
      className={cn(
        "inline-flex size-11 shrink-0 items-center justify-center rounded-full touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:hidden",
        className,
      )}
    >
      {resumo ? (
        <AvatarPessoa
          foto={resumo.fotoPerfil}
          nome={resumo.nome}
          className="size-9 ring-2 ring-cerveja/70"
          classNameIniciais="bg-areia text-xs font-semibold text-foreground"
        />
      ) : (
        <span className="grid size-9 place-items-center rounded-full border border-border bg-card text-muted-foreground">
          <User className="size-5" aria-hidden="true" />
        </span>
      )}
    </Link>
  );
}
