import { TEMA } from "@/lib/tema";
import type { Metadata } from "next";
import { ApresentacaoRetrospectiva } from "@/app/retrospectiva/ApresentacaoRetrospectiva";

export const metadata: Metadata = {
  title: `Prévia da retrospectiva · ${TEMA.nomeApp}`,
  robots: { index: false, follow: false },
};

export default function PreviaRetrospectivaPage() {
  return <ApresentacaoRetrospectiva previa />;
}
