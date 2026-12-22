import { Brinde, COR, CopoTema, IconeCoroa, IconeSino, Svg } from "@/components/IconesChopp";
import { TEMA } from "@/lib/tema";
import type { TipoReacao } from "@/lib/types";

const traco = {
  stroke: COR.tinta,
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

function Saude({ className }: { className?: string }) {
  if (TEMA.id !== "chopp") return <Svg className={className}><Brinde /></Svg>;
  return (
    <Svg className={className}>
      <g transform="rotate(-14 10 18)">
        <path d="M4.6 14h9.8v10a2.5 2.5 0 0 1-2.5 2.5H7.1a2.5 2.5 0 0 1-2.5-2.5V14Z" fill={COR.ouro} />
        <path d="M4 11h11v13a2.5 2.5 0 0 1-2.5 2.5h-6A2.5 2.5 0 0 1 4 24V11Z" fill="none" {...traco} />
        <path d="M3.5 11.5c0-1.6 1.4-2.6 2.8-2.2.8-1.3 2.4-1.8 3.8-1.2 1.2-.8 3-.5 3.8.8 1.3 0 2.3 1.2 2 2.6H3.5Z" fill={COR.espuma} {...traco} />
      </g>
      <g transform="rotate(14 22 18)">
        <path d="M17.6 14h9.8v10a2.5 2.5 0 0 1-2.5 2.5h-4.8a2.5 2.5 0 0 1-2.5-2.5V14Z" fill={COR.ouro} />
        <path d="M17 11h11v13a2.5 2.5 0 0 1-2.5 2.5h-6A2.5 2.5 0 0 1 17 24V11Z" fill="none" {...traco} />
        <path d="M16.5 11.5c0-1.6 1.4-2.6 2.8-2.2.8-1.3 2.4-1.8 3.8-1.2 1.2-.8 3-.5 3.8.8 1.3 0 2.3 1.2 2 2.6H16.5Z" fill={COR.espuma} {...traco} />
      </g>
      <path d="M16 2.5v2.5M12.5 3.5l1.2 2M19.5 3.5l-1.2 2" stroke={COR.laranja} strokeWidth="1.8" strokeLinecap="round" />
    </Svg>
  );
}

function Gelada({ className }: { className?: string }) {
  if (TEMA.id !== "chopp") {
    return (
      <Svg className={className}>
        <g transform="translate(-3.5 4.5) scale(0.84)"><CopoTema espessura={2.3} /></g>
        <g stroke="#0e7490" strokeWidth="1.8" strokeLinecap="round">
          <path d="M25.5 3.5v9M21.6 5.75l7.8 4.5M21.6 10.25l7.8-4.5" />
        </g>
      </Svg>
    );
  }
  return (
    <Svg className={className}>
      <path d="M6.6 12h11.8v12a3 3 0 0 1-3 3H9.6a3 3 0 0 1-3-3V12Z" fill={COR.ouro} />
      <path d="M18 13h2a2.5 2.5 0 0 1 2.5 2.5v3.5a2.5 2.5 0 0 1-2.5 2.5h-2" {...traco} />
      <path d="M6 9h12v15a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V9Z" {...traco} />
      <path d="M5.5 9.5c0-1.7 1.4-2.8 3-2.4.8-1.4 2.6-2 4-1.3 1.4-.8 3.2-.3 3.9 1 1.4 0 2.5 1.3 2.1 2.7H5.5Z" fill={COR.espuma} {...traco} />
      <g stroke="#0e7490" strokeWidth="1.8" strokeLinecap="round">
        <path d="M25.5 3.5v9M21.6 5.75l7.8 4.5M21.6 10.25l7.8-4.5" />
      </g>
    </Svg>
  );
}

function Fogo({ className }: { className?: string }) {
  return (
    <Svg className={className}>
      <path
        d="M16 29c-5.5 0-9-3.6-9-8.4 0-4.4 3-7 4.6-10.6.4 2.3 1.5 3.6 2.8 4.2C14.3 9.6 16.6 6 20 3c-.2 4.4 1.6 6.6 3.4 9 1.2 1.8 1.6 3.6 1.6 5.6 0 6.6-3.8 11.4-9 11.4Z"
        fill={COR.ouro}
        {...traco}
      />
      <path d="M16 26c-2.4 0-4-1.6-4-3.8 0-2 1.4-3.4 2.4-5 .4 1.4 1.2 2.2 2 2.4.4-1.6 1.2-3 2.4-4 .6 2.6 1.2 4 1.2 5.8 0 2.8-1.6 4.6-4 4.6Z" fill={COR.laranja} />
    </Svg>
  );
}

/** Rostinho rindo: olhos fechados em arco e boca aberta. */
function Risada({ className }: { className?: string }) {
  return (
    <Svg className={className}>
      <circle cx="16" cy="16" r="12" fill={COR.ouro} {...traco} />
      <path d="M9.5 13.5c.8-1.6 3.2-1.6 4 0M18.5 13.5c.8-1.6 3.2-1.6 4 0" {...traco} />
      <path d="M9.5 18h13c0 3.8-2.9 6.5-6.5 6.5S9.5 21.8 9.5 18Z" fill={COR.espuma} {...traco} />
    </Svg>
  );
}

/** "Amei": coração dourado com contorno azul-marinho. */
function Coracao({ className }: { className?: string }) {
  return (
    <Svg className={className}>
      <path
        d="M16 27.5S4 20.4 4 12.2C4 8.2 7 5.5 10.4 5.5c2.4 0 4.4 1.3 5.6 3.3 1.2-2 3.2-3.3 5.6-3.3 3.4 0 6.4 2.7 6.4 6.7 0 8.2-12 15.3-12 15.3Z"
        fill={COR.ouro}
        {...traco}
      />
      <path d="M9.2 11.2c.3-1.4 1.4-2.4 2.8-2.6" stroke={COR.espuma} strokeWidth="2" strokeLinecap="round" fill="none" />
    </Svg>
  );
}

function FotoCapa({ className }: { className?: string }) {
  return (
    <Svg className={className}>
      <path d="M5 11h5l2.5-4h7l2.5 4h5a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V13a2 2 0 0 1 2-2Z" fill={COR.ouro} {...traco} />
      <circle cx="16" cy="18.5" r="4.8" fill={COR.espuma} {...traco} />
      <path d="M24 15h1" {...traco} />
    </Svg>
  );
}

export function IconeReacao({
  tipo,
  className = "size-5",
}: {
  tipo: TipoReacao;
  className?: string;
}) {
  switch (tipo) {
    case "saude":
      return <Saude className={className} />;
    case "gelada":
      return <Gelada className={className} />;
    case "fogo":
      return <Fogo className={className} />;
    case "coroa":
      return <IconeCoroa className={className} />;
    case "risada":
      return <Risada className={className} />;
    case "sino":
      return <IconeSino className={className} />;
    case "amei":
      return <Coracao className={className} />;
    case "foto-capa":
      return <FotoCapa className={className} />;
  }
}
