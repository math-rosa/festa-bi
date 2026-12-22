import { NextResponse } from "next/server";
import { caminhoCompartilhamento, COOKIE_EVENTO, conviteValido, DURACAO_CONVITE, sessaoEvento } from "@/lib/acesso-evento";
import { comAcessoEvento } from "@/lib/api";

const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };

const compartilhar = comAcessoEvento(async () => Response.json({ caminho: caminhoCompartilhamento() }, { headers }));

export async function GET(req: Request) {
  const url = new URL(req.url);
  const convite = url.searchParams.get("convite");
  if (convite === null) return compartilhar(req);
  const destino = url.searchParams.get("destino") === "/dashboard" ? "/dashboard" : "/copo";
  if (!conviteValido(convite)) {
    return new Response(null, { status: 303, headers: { ...headers, Location: "/?convite=invalido" } });
  }
  const resposta = new NextResponse(null, {
    status: 303,
    headers: { ...headers, Location: destino === "/dashboard" ? destino : "/?destino=/copo" },
  });
  resposta.cookies.set(COOKIE_EVENTO, sessaoEvento(convite), {
    httpOnly: true,
    sameSite: "lax",
    secure: url.protocol === "https:",
    path: "/",
    maxAge: DURACAO_CONVITE,
  });
  return resposta;
}
