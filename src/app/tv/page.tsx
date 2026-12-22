import { redirect } from "next/navigation";

/** Atalho para a TV do local: abre direto no modo telão. */
export default function Tv() {
  redirect("/dashboard?telao=1");
}
