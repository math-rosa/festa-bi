import { Suspense } from "react";
import { Brindar } from "./Brindar";

/** /copo?tipo=agua abre com a água escolhida; /copo?galera=1 abre a foto da meta da festa. */
export default function Copo({ searchParams }: PageProps<"/copo">) {
  return <Suspense><Abertura searchParams={searchParams} /></Suspense>;
}

async function Abertura({ searchParams }: Pick<PageProps<"/copo">, "searchParams">) {
  const { tipo, galera } = await searchParams;
  const daGalera = galera === "1";
  return <Brindar tipoInicial={daGalera ? "foto" : tipo === "agua" ? "agua" : "chopp"} galeraInicial={daGalera} />;
}
