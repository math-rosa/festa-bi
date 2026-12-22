import { adminKey } from "@/lib/config";
import { adminPorPerfilConfigurado } from "@/lib/acesso-admin";
import { bancoConfigurado, db, usandoPostgres } from "@/lib/db";
import { fotosConfiguradas, usandoBlob } from "@/lib/fotos";
import { mensagemDeErro } from "@/lib/api";
import { configuracaoPush } from "@/lib/notificacoes";

/** Diagnóstico rápido do deploy (não expõe segredos). Abra /api/saude no navegador. */
export async function GET() {
  let bancoOk = false;
  let erroBanco: string | null = null;
  try {
    await db.ajustes();
    bancoOk = true;
  } catch (e) {
    erroBanco = mensagemDeErro(e);
  }
  return Response.json(
    {
      banco: usandoPostgres ? "postgres" : "arquivo local",
      bancoConfigurado,
      bancoOk,
      erroBanco,
      fotos: usandoBlob ? "vercel blob" : "arquivo local",
      fotosConfiguradas,
      adminAtivo: !!adminKey() || adminPorPerfilConfigurado(),
      notificacoesConfiguradas: Boolean(configuracaoPush()),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
