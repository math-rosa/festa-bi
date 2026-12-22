"use client";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { miniaturaFoto } from "@/lib/miniaturas";

export function AvatarPessoa({ foto, nome, className, classNameIniciais }: {
  foto: string | null;
  nome: string;
  className?: string;
  classNameIniciais?: string;
}) {
  const iniciais = nome.trim().split(/\s+/).slice(0, 2)
    .map((parte) => parte[0]?.toUpperCase()).join("") || "?";

  return (
    <Avatar aria-hidden="true" className={className}>
      <AvatarFallback className={classNameIniciais}>{iniciais}</AvatarFallback>
      {foto && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          key={foto}
          src={miniaturaFoto(foto, "avatar")}
          alt=""
          loading="lazy"
          fetchPriority="low"
          decoding="async"
          onError={(evento) => { evento.currentTarget.hidden = true; }}
          className="absolute inset-0 size-full rounded-full object-cover"
        />
      )}
    </Avatar>
  );
}
