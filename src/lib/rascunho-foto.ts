"use client";

import { useEffect, useState } from "react";
import type { TipoRegistro } from "./types";

type Rascunho = {
  blob: Blob;
  largura: number;
  altura: number;
  envio: string;
  tipo: TipoRegistro;
  texto: string;
  /** Pessoas marcadas no brinde. */
  marcados?: string[];
  /** Foto da galera, liberada pela meta da festa. */
  galera?: boolean;
};
type Previa = Rascunho & { url: string };
type RascunhoSalvo = Omit<Rascunho, "blob"> & { bytes: ArrayBuffer };

async function acessar<T>(modo: IDBTransactionMode, operar: (arquivos: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const banco = await new Promise<IDBDatabase>((resolve, reject) => {
    const pedido = indexedDB.open("chopp-bi-rascunhos", 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore("fotos");
    pedido.onsuccess = () => resolve(pedido.result);
    pedido.onerror = () => reject(pedido.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transacao = banco.transaction("fotos", modo);
      const pedido = operar(transacao.objectStore("fotos"));
      transacao.oncomplete = () => resolve(pedido.result);
      transacao.onabort = () => reject(transacao.error);
    });
  } finally {
    banco.close();
  }
}

export function useRascunhoFoto(
  origem: "copo" | "feed",
  token: string | null | undefined,
  restaurar: (rascunho: Rascunho) => void,
) {
  const chave = token ? `${origem}:${token}` : null;
  const [previa, setPrevia] = useState<{ chave: string; foto: Previa } | null>(null);
  const [carregada, setCarregada] = useState<string | null>(null);
  const [envioSalvo, setEnvioSalvo] = useState<string>();
  const [falha, setFalha] = useState("");
  const foto = previa?.chave === chave ? previa.foto : null;

  useEffect(() => {
    if (!chave) return;
    let ativo = true;
    void acessar<RascunhoSalvo | undefined>("readonly", (arquivos) => arquivos.get(chave))
      .then((salvo) => {
        if (!ativo || !salvo) return;
        const { bytes, ...dados } = salvo;
        const rascunho = { ...dados, blob: new Blob([bytes], { type: "image/jpeg" }) };
        setEnvioSalvo(rascunho.envio);
        setPrevia({ chave, foto: { ...rascunho, url: URL.createObjectURL(rascunho.blob) } });
        restaurar(rascunho);
      })
      .catch(() => {
        if (ativo) setFalha("O navegador não conseguiu abrir os rascunhos deste aparelho.");
      })
      .finally(() => {
        if (ativo) setCarregada(chave);
      });
    return () => { ativo = false; };
  }, [chave, restaurar]);

  useEffect(() => {
    if (previa) return () => URL.revokeObjectURL(previa.foto.url);
  }, [previa]);

  async function guardar(rascunho: Rascunho) {
    if (!chave) return;
    const url = URL.createObjectURL(rascunho.blob);
    setPrevia({ chave, foto: { ...rascunho, url } });
    try {
      const { blob, ...dados } = rascunho;
      const salvo: RascunhoSalvo = { ...dados, bytes: await blob.arrayBuffer() };
      await acessar("readwrite", (arquivos) => arquivos.put(salvo, chave));
      setEnvioSalvo(rascunho.envio);
      setFalha("");
    } catch {
      setFalha("Não foi possível salvar a foto neste aparelho. Mantenha esta tela aberta para publicar.");
    }
  }

  async function atualizar(mudancas: Partial<Pick<Rascunho, "tipo" | "texto" | "marcados" | "galera">>) {
    if (!chave || !foto) return;
    const { envio } = foto;
    try {
      await acessar("readwrite", (arquivos) => {
        const pedido = arquivos.get(chave);
        pedido.onsuccess = () => {
          if (pedido.result?.envio === envio) arquivos.put({ ...pedido.result, ...mudancas }, chave);
        };
        return pedido;
      });
    } catch {
      setFalha("Não foi possível salvar as alterações do rascunho neste aparelho.");
    }
  }

  async function limpar(publicada = false) {
    if (!chave || !foto) return;
    const { envio } = foto;
    try {
      await acessar("readwrite", (arquivos) => {
        const pedido = arquivos.get(chave);
        pedido.onsuccess = () => {
          if (pedido.result?.envio === envio) arquivos.delete(chave);
        };
        return pedido;
      });
      setFalha("");
    } catch {
      setFalha("Não foi possível remover o rascunho salvo neste aparelho.");
      if (!publicada && envioSalvo === envio) return;
    }
    setPrevia((atual) => atual?.chave === chave && atual.foto.envio === envio ? null : atual);
  }

  return { foto, guardando: Boolean(chave && carregada !== chave), falha, guardar, atualizar, limpar };
}
