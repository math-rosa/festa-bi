import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { FullConfig } from "@playwright/test";

export default function limparDados(config: FullConfig) {
  const servidor = Array.isArray(config.webServer) ? config.webServer[0] : config.webServer;
  const valor = servidor?.env?.CHOPP_DATA_DIR;
  const dir = valor ? path.resolve(valor) : null;
  if (!dir || path.dirname(dir) !== path.resolve(tmpdir()) || !/^chopp-bi-e2e-[0-9a-f-]{36}$/.test(path.basename(dir))) {
    throw new Error("Diretório temporário do teste inválido.");
  }
  return () => rm(dir, { recursive: true, force: true });
}
