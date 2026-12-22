import sharp from "sharp";
import { temAcessoAdmin } from "@/lib/acesso-admin";
import { chaveEvento, temAcessoEvento } from "@/lib/acesso-evento";
import { comErros } from "@/lib/api";
import { db } from "@/lib/db";
import { cacheMiniaturas, lerFoto, tagCacheFoto } from "@/lib/fotos";
import { TAMANHOS_MINIATURA } from "@/lib/miniaturas";

const semCache = { "Cache-Control": "no-store" };

/**
 * As chaves das fotos são únicas e nunca mudam de conteúdo, então a resposta pode ficar em
 * cache "para sempre". Sem convite configurado o site é aberto: a CDN da Vercel também guarda
 * a foto e cada imagem sai do Blob uma única vez (o plano Hobby tem cota baixa de leituras).
 */
function cacheFoto(caminho: string): Record<string, string> {
  return chaveEvento()
    ? { "Cache-Control": "private, max-age=31536000, immutable" }
    : { "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable", "Vercel-Cache-Tag": tagCacheFoto(caminho) };
}

async function _GET(req: Request, ctx: RouteContext<"/api/fotos/[...chave]">) {
  const acessoEvento = temAcessoEvento(req);
  const { chave } = await ctx.params;
  const caminho = chave.join("/");
  // Consulta o banco antes de qualquer cache: foto excluída some na hora, inclusive de outras instâncias.
  const estado = await db.estadoFoto(caminho);
  const fotoOculta = estado === "oculta";
  const admin = (!acessoEvento || fotoOculta) && await temAcessoAdmin(req);
  if (!acessoEvento && !admin) {
    return Response.json({ erro: "Abra o convite da festa para ver as fotos." }, { status: 403, headers: semCache });
  }
  if (estado === "ausente" || (fotoOculta && !admin)) {
    return new Response("Não encontrada", { status: 404, headers: semCache });
  }
  // Selfie oculta vista pela organização: nunca guardar em cache compartilhado.
  const cache = fotoOculta ? { "Cache-Control": "private, no-store" } : cacheFoto(caminho);

  const tamanho = new URL(req.url).searchParams.get("tamanho");
  const miniatura = tamanho === "avatar" || tamanho === "feed" ? tamanho : null;
  const chaveMiniatura = miniatura && `${caminho}?${miniatura}`;
  const pronta = chaveMiniatura && cacheMiniaturas.ler(chaveMiniatura);
  if (pronta) return new Response(pronta, { headers: { ...cache, "Content-Type": "image/webp" } });

  const original = await lerFoto(caminho);
  if (!original) return new Response("Não encontrada", { status: 404, headers: semCache });

  if (miniatura && chaveMiniatura) {
    const largura = TAMANHOS_MINIATURA[miniatura];
    const imagem = sharp(original, { limitInputPixels: 16_000_000 }).rotate();
    if (miniatura === "avatar") imagem.resize(largura, largura, { fit: "cover", withoutEnlargement: true });
    else imagem.resize({ width: largura, withoutEnlargement: true });
    const convertida = await imagem.webp({ quality: miniatura === "avatar" ? 72 : 78, effort: 3 }).toBuffer().catch(() => null);
    if (convertida) {
      const bytes = new Uint8Array(convertida);
      cacheMiniaturas.gravar(chaveMiniatura, bytes);
      return new Response(bytes, { headers: { ...cache, "Content-Type": "image/webp" } });
    }
    return new Response(original, { headers: { ...cache, "Content-Type": "image/jpeg" } });
  }

  return new Response(original, { headers: { ...cache, "Content-Type": "image/jpeg" } });
}

export const GET = comErros(_GET);
