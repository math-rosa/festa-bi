import { comAcessoEvento, festaEncerrada } from "@/lib/api";
import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { lerExtras, placarDoRegistro } from "@/lib/brindar";
import { COOLDOWN_SEGUNDOS } from "@/lib/config";
import { db } from "@/lib/db";
import { apagarFotos, salvarFoto } from "@/lib/fotos";
import { avisarMarcados, avisarMudancaPodio } from "@/lib/notificacoes";
import type { Copo } from "@/lib/types";

const MAX_BYTES = 3 * 1024 * 1024;

function aguardar(ultimo: Copo | null) {
  const espera = ultimo ? COOLDOWN_SEGUNDOS - (Date.now() - Date.parse(ultimo.criadoEm)) / 1000 : 0;
  if (espera <= 0) return null;
  const segundos = Math.ceil(espera);
  return Response.json(
    { erro: `Espere ${segundos} s para registrar outro drink.` },
    { status: 429, headers: { "Retry-After": String(segundos) } },
  );
}

async function confirmar(copo: Copo) {
  return Response.json({
    copo: { ...copo, foto: copo.fotoOculta ? null : copo.foto },
    placar: await placarDoRegistro(copo.id, copo.participanteId),
  });
}

/**
 * O app já envia JPEG de até 900 px; só refaz a imagem quando chega algo fora do padrão
 * (PNG/HEIC, foto enorme, metadados com localização), para manter o Blob leve.
 */
async function normalizarSelfie(foto: Blob): Promise<Blob | null> {
  const bytes = Buffer.from(await foto.arrayBuffer());
  const meta = await sharp(bytes, { limitInputPixels: 40_000_000 }).metadata().catch(() => null);
  if (!meta?.width || !meta.height) return null;
  if (meta.format === "jpeg" && Math.max(meta.width, meta.height) <= 1280 && !meta.exif && bytes.length <= 450_000) {
    return new Blob([new Uint8Array(bytes)], { type: "image/jpeg" });
  }
  const saida = await sharp(bytes, { limitInputPixels: 40_000_000 }).rotate()
    .resize({ width: 1080, height: 1080, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 80, mozjpeg: true }).toBuffer().catch(() => null);
  return saida ? new Blob([new Uint8Array(saida)], { type: "image/jpeg" }) : null;
}

async function descartarFoto(chave: string) {
  await apagarFotos([chave]).catch((erro) => console.error("[copos] falha ao descartar selfie:", erro));
}

async function _POST(req: Request) {
  const token = req.headers.get("x-token") ?? "";
  const eu = token ? await db.participantePorToken(token) : null;
  if (!eu) return Response.json({ erro: "Cadastre-se primeiro." }, { status: 401 });

  const envio = req.headers.get("x-envio-id");
  if (envio !== null && !/^[0-9a-f]{32}$/.test(envio))
    return Response.json({ erro: "Identificador de envio inválido." }, { status: 400 });
  const id = envio ? createHash("sha256").update(`${eu.id}:${envio}`).digest("hex") : randomUUID();
  const existente = envio ? await db.copoPorId(id) : null;
  if (existente) return confirmar(existente);
  const ajustes = await db.ajustes();
  if (ajustes.encerradaEm) return festaEncerrada();

  const espera = aguardar(await db.ultimoCopo(eu.id));
  if (espera) {
    const repetido = envio ? await db.copoPorId(id) : null;
    return repetido ? confirmar(repetido) : espera;
  }

  const form = await req.formData().catch(() => null);
  const foto = form?.get("foto");
  if (!(foto instanceof Blob) || foto.size === 0)
    return Response.json({ erro: "Cadê a selfie? Tire uma foto para registrar o drink." }, { status: 400 });
  if (foto.size > MAX_BYTES) return Response.json({ erro: "Foto grande demais." }, { status: 413 });
  if (foto.type && !foto.type.startsWith("image/"))
    return Response.json({ erro: "O arquivo precisa ser uma imagem." }, { status: 400 });

  const extras = await lerExtras(form, eu.id, ajustes, "chopp");
  if (extras instanceof Response) return extras;
  const legendaBruta = form?.get("legenda");
  let legenda: string | null = null;
  if (typeof legendaBruta === "string") {
    const limpa = legendaBruta.trim();
    if (limpa.length > 140) {
      return Response.json({ erro: "A legenda pode ter no máximo 140 caracteres." }, { status: 400 });
    }
    if (limpa.length > 0) legenda = limpa;
  }

  const normalizada = await normalizarSelfie(foto);
  if (!normalizada) return Response.json({ erro: "Não foi possível abrir a foto. Tire outra selfie." }, { status: 400 });
  const chave = await salvarFoto(normalizada);
  let copo: Copo | null;
  try {
    copo = await db.registrarCopo({ id, participanteId: eu.id, foto: chave, legenda, missao: extras.missao }, extras.marcados);
  } catch (erro) {
    // Uma falha de conexão com o banco também pode acontecer após a confirmação.
    const leitura = await db.copoPorId(id).then((registro) => ({ registro })).catch(() => null);
    if (!leitura) throw erro;
    if (leitura.registro?.foto !== chave) await descartarFoto(chave);
    if (leitura.registro) {
      if (leitura.registro.foto === chave) avisarMudancaPodio();
      return confirmar(leitura.registro);
    }
    throw erro;
  }
  if (copo?.foto !== chave) await descartarFoto(chave);
  if (copo) {
    if (copo.foto === chave) {
      avisarMudancaPodio();
      avisarMarcados(extras.marcados, eu.nome);
    }
    return confirmar(copo);
  }
  if ((await db.ajustes()).encerradaEm) return festaEncerrada();
  return aguardar(await db.ultimoCopo(eu.id)) ??
    Response.json({ erro: "O registro não foi concluído. Tente novamente." }, { status: 409 });
}

/** DELETE /api/copos?id=…: o autor apaga a selfie do copo. O drink continua contando no ranking. */
async function _DELETE(req: Request) {
  const token = req.headers.get("x-token") ?? "";
  const eu = token ? await db.participantePorToken(token) : null;
  if (!eu) return Response.json({ erro: "Entre na festa para excluir sua foto." }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!id || id.length > 128) return Response.json({ erro: "Selecione a foto." }, { status: 400 });
  const copo = await db.copoPorId(id);
  if (!copo) return Response.json({ erro: "Este drink não existe mais." }, { status: 404 });
  if (copo.participanteId !== eu.id) return Response.json({ erro: "Você só pode excluir as suas fotos." }, { status: 403 });
  const chave = await db.removerFotoCopo(id, eu.id);
  if (chave) await descartarFoto(chave);
  return Response.json({ ok: true });
}

export const POST = comAcessoEvento(_POST);
export const DELETE = comAcessoEvento(_DELETE);
