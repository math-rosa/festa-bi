import "server-only";
import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { del, get, put } from "@vercel/blob";
import { dangerouslyDeleteByTag } from "@vercel/functions";
import { chaveEvento } from "./acesso-evento";

/**
 * Armazenamento das selfies. Usa Vercel Blob (store PRIVADO) quando configurado;
 * caso contrário grava em .data/fotos. Em ambos os casos as fotos são servidas
 * pela rota /api/fotos/<chave>.
 */
export const usandoBlob = !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const dirLocal = process.env.CHOPP_DATA_DIR
  ? path.resolve(/* turbopackIgnore: true */ process.env.CHOPP_DATA_DIR, "fotos")
  : path.join(process.cwd(), ".data", "fotos");

/** Na Vercel o disco é somente leitura: sem Blob configurado, não há onde guardar as fotos. */
export const fotosConfiguradas = usandoBlob || !process.env.VERCEL;

/**
 * Cache em memória por instância (LRU por bytes). No plano Hobby o Blob tem cota baixa de
 * leituras (simple operations): cada foto deve sair do Blob o mínimo de vezes possível.
 * A foto recém-enviada já entra no cache, então as primeiras visualizações nem tocam o Blob.
 */
class CacheBytes {
  private itens = new Map<string, Uint8Array<ArrayBuffer>>();
  private total = 0;
  constructor(private limite: number) {}
  ler(chave: string) {
    const valor = this.itens.get(chave);
    if (valor) {
      this.itens.delete(chave);
      this.itens.set(chave, valor);
    }
    return valor;
  }
  gravar(chave: string, valor: Uint8Array<ArrayBuffer>) {
    if (valor.byteLength > this.limite / 4) return;
    this.apagar(chave);
    this.itens.set(chave, valor);
    this.total += valor.byteLength;
    for (const [antiga, bytes] of this.itens) {
      if (this.total <= this.limite) break;
      this.itens.delete(antiga);
      this.total -= bytes.byteLength;
    }
  }
  apagar(prefixo: string) {
    for (const [chave, bytes] of this.itens) {
      if (chave === prefixo || chave.startsWith(`${prefixo}?`)) {
        this.itens.delete(chave);
        this.total -= bytes.byteLength;
      }
    }
  }
}
const cacheOriginais = new CacheBytes(48 * 1024 * 1024);
/** Miniaturas já convertidas (chave + "?tamanho"), para não rodar o sharp de novo. */
export const cacheMiniaturas = new CacheBytes(24 * 1024 * 1024);

/** Tag da CDN de cada foto, para apagar todas as versões em cache quando a foto é excluída. */
export const tagCacheFoto = (chave: string) => `foto:${chave}`;

const chaveValida = (chave: string) => /^selfies\/[\w-]+\.jpg$/.test(chave);

// O store pode ter sido criado como privado (recomendado) ou público. Tentamos o modo
// preferido e, se o store recusar, o outro; o modo que funcionou fica lembrado.
type Acesso = "private" | "public";
let acessoBlob: Acesso | null = process.env.BLOB_ACCESS === "public" ? "public" : null;
const ordemAcesso = (): Acesso[] =>
  chaveEvento() ? ["private"] : acessoBlob ? [acessoBlob, acessoBlob === "private" ? "public" : "private"] : ["private", "public"];

export async function salvarFoto(dados: Blob): Promise<string> {
  const chave = `selfies/${Date.now()}-${randomUUID()}.jpg`;
  const bytes = new Uint8Array(await dados.arrayBuffer());
  if (usandoBlob) {
    let primeiroErro: unknown;
    for (const access of ordemAcesso()) {
      try {
        await put(chave, Buffer.from(bytes), { access, contentType: "image/jpeg", addRandomSuffix: false });
        acessoBlob = access;
        cacheOriginais.gravar(chave, bytes);
        return chave;
      } catch (e) {
        primeiroErro ??= e;
        console.error(`[fotos] put com access=${access} falhou:`, e);
      }
    }
    throw primeiroErro;
  }
  if (!fotosConfiguradas) throw new Error("Armazenamento de fotos não configurado (conecte um Blob store ao projeto).");
  await fs.mkdir(path.join(dirLocal, "selfies"), { recursive: true });
  await fs.writeFile(path.join(dirLocal, chave), bytes);
  cacheOriginais.gravar(chave, bytes);
  return chave;
}

export async function lerFoto(chave: string): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!chaveValida(chave)) return null;
  const emCache = cacheOriginais.ler(chave);
  if (emCache) return emCache;
  if (usandoBlob) {
    for (const access of ordemAcesso()) {
      try {
        const r = await get(chave, { access });
        if (r?.stream) {
          acessoBlob = access;
          const bytes = new Uint8Array(await new Response(r.stream).arrayBuffer());
          cacheOriginais.gravar(chave, bytes);
          return bytes;
        }
      } catch (e) {
        console.error(`[fotos] get com access=${access} falhou:`, e);
      }
    }
    return null;
  }
  try {
    const bytes = new Uint8Array(await fs.readFile(path.join(dirLocal, chave)));
    cacheOriginais.gravar(chave, bytes);
    return bytes;
  } catch {
    return null;
  }
}

export async function apagarFotos(chaves: string[]): Promise<void> {
  const validas = chaves.filter(chaveValida);
  if (!validas.length) return;
  for (const chave of validas) {
    cacheOriginais.apagar(chave);
    cacheMiniaturas.apagar(chave);
  }
  // Tira da CDN da Vercel a foto e as miniaturas (todas levam a mesma tag). Fora da Vercel não faz nada.
  await dangerouslyDeleteByTag(validas.map(tagCacheFoto), { revalidationDeadlineSeconds: 0 })
    .catch((erro) => console.error("[fotos] falha ao limpar a CDN:", erro));
  if (usandoBlob) {
    for (let i = 0; i < validas.length; i += 500) await del(validas.slice(i, i + 500));
  } else {
    await Promise.all(validas.map((c) => fs.rm(path.join(dirLocal, c), { force: true })));
  }
}

export const fotoUrl = (chave: string | null) => (chave ? `/api/fotos/${chave}` : null);
