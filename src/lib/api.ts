import "server-only";
import { BlobError } from "@vercel/blob";
import { unstable_rethrow } from "next/navigation";
import { chaveEvento, temAcessoEvento } from "./acesso-evento";

export const limparTexto = (valor: unknown, max: number) =>
  typeof valor === "string" ? valor.replace(/\s+/g, " ").trim().slice(0, max) : "";

/** Traduz erros conhecidos em mensagens úteis para quem está na festa (e para quem está consertando). */
export function mensagemDeErro(e: unknown): string {
  if (e instanceof BlobError) return `Falha ao salvar a foto no Blob: ${e.message}`;
  if (e instanceof Error) {
    if (/EROFS|read-only file system/i.test(e.message))
      return "O servidor não tem onde gravar: conecte o Postgres e o Blob ao projeto na Vercel.";
    return e.message;
  }
  return "Erro inesperado no servidor.";
}

/** Garante que toda rota responda JSON, mesmo quando algo quebra lá dentro. */
export function comErros<A extends unknown[]>(handler: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (e) {
      // Sinais internos do Next (ex.: "esta rota é dinâmica") precisam seguir adiante.
      unstable_rethrow(e);
      console.error("[api] erro não tratado:", e);
      return Response.json({ erro: mensagemDeErro(e) }, { status: 500 });
    }
  };
}

export function comAcessoEvento<A extends unknown[]>(handler: (req: Request, ...args: A) => Promise<Response>) {
  return comErros(async (req: Request, ...args: A) => {
    if (!temAcessoEvento(req)) return Response.json(
      { erro: "Abra o convite da festa ou escaneie o QR Code no telão." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
    return handler(req, ...args);
  });
}
export const festaEncerrada = () => Response.json({ erro: "A festa foi encerrada." }, { status: 423 });

/**
 * Respostas iguais para todo mundo (painel, missão) podem ficar alguns segundos na CDN da
 * Vercel: com dezenas de celulares atualizando a cada 5 s, quase todas as requisições são
 * respondidas pela borda sem acordar a função nem o banco. Com convite configurado, a CDN
 * não pode servir sem conferir o cookie, então o cache fica desligado.
 */
export function cacheCurto(segundos: number): Record<string, string> {
  return chaveEvento()
    ? { "Cache-Control": "no-store" }
    : { "Cache-Control": `public, max-age=0, s-maxage=${segundos}, stale-while-revalidate=${segundos}` };
}
