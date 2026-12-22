import { comAcessoEvento } from "@/lib/api";
import { db } from "@/lib/db";
import { configuracaoPush, endpointPushValido } from "@/lib/notificacoes";

const headers = { "Cache-Control": "no-store" };
const sessaoInvalida = () => Response.json({ erro: "Entre na festa para gerenciar notificações." }, { status: 401, headers });

async function participante(req: Request) {
  const token = req.headers.get("x-token");
  return token ? db.participantePorToken(token) : null;
}

export const GET = comAcessoEvento(async (req) => {
  if (!await participante(req)) return sessaoInvalida();
  return Response.json({ chave: configuracaoPush()?.publicKey ?? null }, { headers });
});

export const POST = comAcessoEvento(async (req) => {
  const eu = await participante(req);
  if (!eu) return sessaoInvalida();
  const corpo = await req.json().catch(() => null);
  const { endpoint, keys } = corpo ?? {};
  if (!endpointPushValido(endpoint)) return Response.json({ erro: "Inscrição inválida." }, { status: 400, headers });

  if (corpo.acao === "verificar") {
    const inscricoes = await db.listarInscricoesPush();
    return Response.json({ ativa: inscricoes.some((i) => i.endpoint === endpoint && i.participanteId === eu.id) }, { headers });
  }
  if (!configuracaoPush()) return Response.json({ erro: "Notificações indisponíveis." }, { status: 503, headers });
  if (typeof keys?.p256dh !== "string" || !/^[\w-]{87}$/.test(keys.p256dh) ||
      typeof keys?.auth !== "string" || !/^[\w-]{22}$/.test(keys.auth)) {
    return Response.json({ erro: "Inscrição inválida." }, { status: 400, headers });
  }
  await db.registrarPodioPush(true);
  await db.salvarInscricaoPush({ endpoint, participanteId: eu.id, keys: { p256dh: keys.p256dh, auth: keys.auth } });
  return Response.json({ ativa: true }, { headers });
});

export const DELETE = comAcessoEvento(async (req) => {
  const eu = await participante(req);
  if (!eu) return sessaoInvalida();
  const corpo = await req.json().catch(() => null);
  if (!endpointPushValido(corpo?.endpoint)) {
    return Response.json({ erro: "Inscrição inválida." }, { status: 400, headers });
  }
  await db.apagarInscricaoPush(corpo.endpoint, eu.id);
  return Response.json({ ativa: false }, { headers });
});
