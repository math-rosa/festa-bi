import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { comAcessoEvento, festaEncerrada } from "@/lib/api";
import { lerExtras, placarDoRegistro } from "@/lib/brindar";
import { db } from "@/lib/db";
import { apagarFotos, fotoUrl, salvarFoto } from "@/lib/fotos";
import { avisarMarcados, avisarMudancaPodio } from "@/lib/notificacoes";
import { valeBrinde } from "@/lib/stats";
import { TIPOS_PUBLICACAO, type MensagemFeed, type TipoPublicacao } from "@/lib/types";

const COOLDOWN_MENSAGEM_MS = 3000;

async function _POST(req: Request) {
  const token = req.headers.get("x-token") ?? "";
  const eu = token ? await db.participantePorToken(token) : null;
  if (!eu) return Response.json({ erro: "Cadastre-se primeiro para participar do feed." }, { status: 401 });
  const { nome, area } = eu;
  async function confirmar(mensagem: MensagemFeed) {
    const placar = mensagem.tipoPublicacao ? await placarDoRegistro(mensagem.id, mensagem.participanteId) : undefined;
    return Response.json({ placar, mensagem: {
      ...mensagem, nome, area, copoId: mensagem.copoId ?? null, mensagemId: mensagem.mensagemId ?? null, foto: fotoUrl(mensagem.foto ?? null),
    } }, { status: 201 });
  }
  const envio = req.headers.get("x-envio-id");
  if (envio !== null && !/^[0-9a-f]{32}$/.test(envio))
    return Response.json({ erro: "Identificador de envio inválido." }, { status: 400 });
  const id = envio ? createHash("sha256").update(`feed:${eu.id}:${envio}`).digest("hex") : randomUUID();
  const anterior = envio ? await db.mensagemPorId(id) : null;
  if (anterior) return confirmar(anterior);
  const ajustes = await db.ajustes();
  if (ajustes.encerradaEm) return festaEncerrada();

  const multipart = req.headers.get("content-type")?.startsWith("multipart/form-data");
  const form = multipart ? await req.formData().catch(() => null) : null;
  const corpo = multipart ? { texto: form?.get("texto") } : await req.json().catch(() => null);
  const textoBruto = typeof corpo?.texto === "string" ? corpo.texto.trim() : "";
  const tipo = form?.get("tipo");
  if (multipart && (typeof tipo !== "string" || !Object.hasOwn(TIPOS_PUBLICACAO, tipo)))
    return Response.json({ erro: "Escolha o tipo de publicação." }, { status: 400 });
  const tipoPublicacao = multipart ? tipo as TipoPublicacao : null;
  const foto = form?.get("foto");
  if ((tipoPublicacao === "foto" || foto != null) && (!(foto instanceof Blob) || !foto.size))
    return Response.json({ erro: "Adicione uma foto para publicar." }, { status: 400 });
  if (foto instanceof Blob && foto.size > 3 * 1024 * 1024)
    return Response.json({ erro: "Foto grande demais." }, { status: 413 });
  if ((!tipoPublicacao && !textoBruto) || textoBruto.length > 240) {
    return Response.json(
      { erro: "Escreva uma mensagem entre 1 e 240 caracteres." },
      { status: 400 },
    );
  }

  const copoId = typeof corpo?.copoId === "string" && corpo.copoId.trim() ? corpo.copoId.trim() : null;
  if (copoId && !(await db.existeAlvo("copo", copoId))) {
    return Response.json({ erro: "Este registro não foi encontrado." }, { status: 404 });
  }
  // Comentário em recado ou publicação: só no item principal (não existe resposta de comentário) e sem foto.
  const mensagemId = typeof corpo?.mensagemId === "string" && corpo.mensagemId.trim() ? corpo.mensagemId.trim().slice(0, 128) : null;
  if (mensagemId) {
    if (copoId || multipart) return Response.json({ erro: "Comentário inválido." }, { status: 400 });
    const alvo = await db.mensagemPorId(mensagemId);
    if (!alvo) return Response.json({ erro: "Esta publicação não existe mais." }, { status: 404 });
    if (alvo.copoId || alvo.mensagemId) return Response.json({ erro: "Não é possível responder a um comentário." }, { status: 400 });
  }

  const ultima = await db.ultimaMensagem(eu.id);
  if (ultima) {
    if (ultima.id === id) return confirmar(ultima);
    const restanteMs = COOLDOWN_MENSAGEM_MS - (Date.now() - Date.parse(ultima.criadoEm));
    if (restanteMs > 0) {
      const segundos = Math.max(1, Math.ceil(restanteMs / 1000));
      return Response.json(
        { erro: `Aguarde ${segundos} s para enviar outra mensagem.` },
        { status: 429, headers: { "Retry-After": String(segundos) } },
      );
    }
  }

  const extras = tipoPublicacao ? await lerExtras(form, eu.id, ajustes, tipoPublicacao) : { marcados: [], missao: null };
  if (extras instanceof Response) return extras;

  let chave: string | null = null;
  if (foto instanceof Blob) {
    const bytes = await sharp(await foto.arrayBuffer(), { limitInputPixels: 16_000_000 })
      .rotate().resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 82 }).toBuffer().catch(() => null);
    if (!bytes) return Response.json({ erro: "Não foi possível abrir a foto. Escolha outra imagem." }, { status: 400 });
    chave = await salvarFoto(new Blob([new Uint8Array(bytes)], { type: "image/jpeg" }));
  }

  const descartar = () => chave ? apagarFotos([chave]).catch((erro) => console.error("[feed] falha ao descartar foto:", erro)) : Promise.resolve();
  let mensagem: MensagemFeed | null;
  try {
    mensagem = await db.criarMensagem({ id, participanteId: eu.id, texto: textoBruto, copoId, mensagemId, foto: chave, tipoPublicacao, missao: extras.missao }, extras.marcados);
  } catch (erro) {
    // Em caso de confirmação incerta, só descarte a imagem depois de consultar o registro.
    const leitura = await db.mensagemPorId(id).then((registro) => ({ registro })).catch(() => null);
    if (!leitura) throw erro;
    mensagem = leitura.registro;
    if (!mensagem) {
      await descartar();
      throw erro;
    }
  }
  if (!mensagem) {
    await descartar();
    const repetida = await db.mensagemPorId(id);
    return repetida ? confirmar(repetida) : festaEncerrada();
  }
  if (mensagem.foto !== chave) await descartar();
  if (valeBrinde(mensagem)) avisarMudancaPodio();
  avisarMarcados(extras.marcados, nome);
  return confirmar(mensagem);
}

export const POST = comAcessoEvento(_POST);

/** DELETE /api/feed/mensagens?id=…: o autor apaga o próprio recado, comentário ou publicação. */
async function _DELETE(req: Request) {
  const token = req.headers.get("x-token") ?? "";
  const eu = token ? await db.participantePorToken(token) : null;
  if (!eu) return Response.json({ erro: "Entre na festa para excluir sua publicação." }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!id || id.length > 128) return Response.json({ erro: "Selecione a publicação." }, { status: 400 });
  const mensagem = await db.mensagemPorId(id);
  if (!mensagem) return Response.json({ erro: "Esta publicação não existe mais." }, { status: 404 });
  if (mensagem.participanteId !== eu.id) return Response.json({ erro: "Você só pode excluir o que publicou." }, { status: 403 });
  const apagada = await db.apagarMensagem(id);
  if (apagada && valeBrinde(apagada)) avisarMudancaPodio();
  if (apagada?.foto) await apagarFotos([apagada.foto]).catch((erro) => console.error("[feed] falha ao remover foto:", erro));
  return Response.json({ ok: Boolean(apagada) });
}

export const DELETE = comAcessoEvento(_DELETE);
