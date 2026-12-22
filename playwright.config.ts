import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { defineConfig } from "@playwright/test";
import { generateVAPIDKeys } from "web-push";

const porta = process.env.E2E_PORT ?? "3199";
const baseURL = `http://127.0.0.1:${porta}`;
const vapid = generateVAPIDKeys();
const dirDados = process.env.CHOPP_E2E_DATA_DIR ?? path.join(tmpdir(), `chopp-bi-e2e-${randomUUID()}`);
process.env.CHOPP_E2E_DATA_DIR = dirDados;

export default defineConfig({
  testDir: "./tests",
  globalSetup: "./tests/limpar-dados.ts",
  workers: 1,
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
  webServer: {
    command: `npm run start -- --hostname 127.0.0.1 --port ${porta}`,
    url: baseURL + "/api/saude",
    env: {
      CHOPP_DATA_DIR: dirDados,
      DATABASE_URL: "",
      POSTGRES_URL: "",
      BLOB_READ_WRITE_TOKEN: "",
      BLOB_STORE_ID: "",
      VERCEL: "",
      ADMIN_KEY: "admin-e2e",
      ADMIN_PARTICIPANT_IDS: "00000000-0000-4000-8000-000000000001,00000000-0000-4000-8000-000000000002",
      EVENT_INVITE_KEY: "convite-e2e",
      VAPID_PUBLIC_KEY: vapid.publicKey,
      VAPID_PRIVATE_KEY: vapid.privateKey,
    },
  },
});
