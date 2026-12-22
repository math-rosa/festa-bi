import { temAcessoAdmin } from "@/lib/acesso-admin";
import { comAcessoEvento, comErros } from "@/lib/api";
import { db } from "@/lib/db";
import { montarRetrospectiva } from "@/lib/retrospectiva";

const headers = { "Cache-Control": "no-store" };

async function responderRetrospectiva(previa: boolean) {
  const ajustes = await db.ajustes();
  if (!ajustes.encerradaEm && !previa) {
    return Response.json({ erro: "A retrospectiva será liberada no encerramento da festa." }, { headers, status: 409 });
  }
  const { participantes, copos, mensagens } = await db.listarFeed();
  return Response.json(montarRetrospectiva(participantes, copos, ajustes, ajustes.encerradaEm ?? null, mensagens), { headers });
}

const retrospectivaPublica = comAcessoEvento(() => responderRetrospectiva(false));

export const GET = comErros(async (req: Request) => {
  if (new URL(req.url).searchParams.get("previa") !== "1") return retrospectivaPublica(req);
  if (!await temAcessoAdmin(req)) {
    return Response.json({ erro: "Entre na administração para ver a prévia." }, { headers, status: 401 });
  }
  return responderRetrospectiva(true);
});
