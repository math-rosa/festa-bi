import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import sharp from "sharp";

const convite = "/api/evento?convite=convite-e2e";
const admin = { "x-admin-key": "admin-e2e" };
const selfie = "tests/fixtures/selfie.png";
const arquivo = path.join(process.env.CHOPP_E2E_DATA_DIR!, "db.json");
const minutosAtras = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const acao = (request: APIRequestContext, data: object) => request.post("/api/admin", { headers: admin, data });

type Pessoa = { id: string; token: string; headers: { "x-token": string } };

async function cadastrar(request: APIRequestContext, nome: string, area = "Vendas"): Promise<Pessoa> {
  const { token, participante } = await (await request.post("/api/participantes", { data: { nome, area } })).json();
  return { id: participante.id, token, headers: { "x-token": token } };
}

/** Grava registros no passado direto no banco temporário: a regra da água depende do relógio. */
async function gravar(request: APIRequestContext, registros: { quem: Pessoa; tipo: "drink" | "agua"; ha: number }[]) {
  // O servidor atualiza o pódio em segundo plano depois de cada registro: espera ele terminar para não perder a edição.
  await new Promise((resolve) => setTimeout(resolve, 800));
  const dados = JSON.parse(await readFile(arquivo, "utf8"));
  dados.copos ??= [];
  dados.mensagens ??= [];
  registros.forEach(({ quem, tipo, ha }, i) => {
    const base = { id: `passado-${ha}-${i}`, participanteId: quem.id, foto: null, criadoEm: minutosAtras(ha) };
    if (tipo === "drink") dados.copos.push({ ...base, legenda: null });
    else dados.mensagens.push({ ...base, texto: "Água!", copoId: null, tipoPublicacao: "agua" });
  });
  dados.copos.sort((a: { criadoEm: string }, b: { criadoEm: string }) => a.criadoEm.localeCompare(b.criadoEm));
  await writeFile(arquivo, JSON.stringify(dados));
  // A leitura do banco fica guardada por alguns segundos; uma gravação pelo servidor descarta a cópia antiga.
  expect((await acao(request, { acao: "encerrarMissao" })).ok()).toBeTruthy();
}

async function publicar(request: APIRequestContext, quem: Pessoa, tipo: "agua" | "foto", extras: Record<string, string> = {}, marcados: string[] = []) {
  const form = new FormData();
  form.set("tipo", tipo);
  form.set("texto", tipo === "agua" ? "Água!" : "Galera");
  if (tipo === "foto") form.set("foto", new File([new Uint8Array(await sharp(selfie).jpeg().toBuffer())], "foto.jpg", { type: "image/jpeg" }));
  for (const [chave, valor] of Object.entries(extras)) form.set(chave, valor);
  for (const id of marcados) form.append("marcados", id);
  return request.post("/api/feed/mensagens", { headers: quem.headers, multipart: form });
}

const eu = async (request: APIRequestContext, quem: Pessoa) => (await request.get("/api/eu?resumido=1", { headers: quem.headers })).json();
const responder = (request: APIRequestContext, quem: Pessoa, registroId: string, aceitar: boolean) =>
  request.post("/api/marcacoes", { headers: quem.headers, data: { registroId, aceitar } });

async function entrar(page: Page, quem: Pessoa, baseURL?: string) {
  await page.context().addCookies([{ name: "chopp_bi_token", value: quem.token, url: baseURL! }]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(convite);
}

test.beforeEach(async ({ request }) => {
  expect((await acao(request, { acao: "apagarTudo", confirmacao: "APAGAR TUDO" })).ok()).toBeTruthy();
  expect((await acao(request, { acao: "ajustes", metaBrindes: 100, inicioContagem: "2027-12-11T14:30:00Z", fimContagem: "2027-12-11T21:00:00Z" })).ok()).toBeTruthy();
  expect((await acao(request, { acao: "encerrarMissao" })).ok()).toBeTruthy();
  await request.get(convite);
});

test("avisa antes, pede água no 3º drink e só volta a pontuar depois dela", async ({ page, request, baseURL }) => {
  const ana = await cadastrar(request, "Ana Ritmo");
  await gravar(request, [{ quem: ana, tipo: "drink", ha: 40 }, { quem: ana, tipo: "drink", ha: 20 }]);
  await entrar(page, ana, baseURL);
  await page.goto("/copo");
  const ritmo = page.getByRole("region", { name: "Seu ritmo" });
  await expect(ritmo).toContainText("Já são 2 drinks na última hora");
  await expect(ritmo).toContainText("Depois do 3º, só uma água libera os pontos.");
  await expect(page.getByRole("button", { name: /^Tirar (selfie|a foto da galera)$/ })).toBeEnabled();
  await page.locator('input[capture="user"]').setInputFiles(selfie);
  await page.getByRole("button", { name: "Brindar", exact: true }).click();
  await expect(page.getByText("Você tem 3 brindes e está em 1º.")).toBeVisible();
  await expect(ritmo).toContainText("Agora vai uma água!");

  // O drink seguinte pode ser registrado, mas não pontua.
  await page.goto("/copo");
  await expect(page.getByRole("heading", { name: /Agora vai\s*uma água!/ })).toBeVisible();
  await expect(page.getByText("Voltar pra casa")).toHaveCount(0);
  await gravar(request, [{ quem: ana, tipo: "drink", ha: 0 }]);
  expect(await eu(request, ana)).toMatchObject({ brindes: 3, ritmo: { pausado: true, ignorados: 1 } });

  // Segundo aviso seguido: aí sim o app oferece a volta pra casa.
  await page.reload();
  await expect(page.getByRole("link", { name: /Voltar pra casa/ })).toBeVisible();
  await page.getByRole("button", { name: "Registrar drink sem pontuar" }).click();
  await expect(page.getByRole("heading", { name: /O que vai\s*no copo\?/ })).toBeVisible();

  await page.goto("/copo?tipo=agua");
  await page.getByRole("button", { name: "Registrar sem foto" }).click();
  await page.getByRole("button", { name: "Brindar", exact: true }).click();
  await expect(page.getByText("Você tem 4 brindes e está em 1º.")).toBeVisible();
  expect(await eu(request, ana)).toMatchObject({ brindes: 4, ritmo: { drinks: 0, pausado: false, ignorados: 0 } });
});

test("drinks espaçados não pedem água e águas seguidas não somam pontos", async ({ request }) => {
  const ana = await cadastrar(request, "Ana Calma");
  const bia = await cadastrar(request, "Bia Água");
  await gravar(request, [
    ...[170, 130, 90, 50, 10].map((ha) => ({ quem: ana, tipo: "drink" as const, ha })),
    ...[60, 55, 50, 40].map((ha) => ({ quem: bia, tipo: "agua" as const, ha })),
  ]);
  expect(await eu(request, ana)).toMatchObject({ brindes: 5, ritmo: { drinks: 2, pausado: false } });
  // A de 60 e a de 40 min valem; as do meio vieram a menos de 15 min da última que pontuou.
  expect(await eu(request, bia)).toMatchObject({ brindes: 2 });
});

test("brinde em grupo só vale quando a pessoa confirma, e espera a água de quem está em pausa", async ({ page, request, baseURL }) => {
  const [ana, bia, caio] = [await cadastrar(request, "Ana Grupo"), await cadastrar(request, "Bia Grupo"), await cadastrar(request, "Caio Grupo", "Tecnologia")];
  await gravar(request, [50, 30, 10].map((ha) => ({ quem: caio, tipo: "drink" as const, ha })));
  await entrar(page, ana, baseURL);
  await page.goto("/copo");
  await expect(page.getByRole("button", { name: /^Tirar (selfie|a foto da galera)$/ })).toBeEnabled();
  await page.locator('input[capture="user"]').setInputFiles(selfie);
  await page.getByRole("button", { name: "Marcar alguém" }).click();
  const lista = page.getByRole("dialog", { name: "Quem brindou junto?" });
  await expect(lista.getByText("Ana Grupo")).toHaveCount(0);
  await lista.getByRole("textbox", { name: "Buscar pessoa" }).fill("grupo");
  await lista.getByRole("checkbox", { name: /Bia Grupo/ }).check();
  await lista.getByRole("checkbox", { name: /Caio Grupo/ }).check();
  await lista.getByRole("button", { name: /Pronto|Marcar|Voltar/ }).click();
  await page.getByRole("button", { name: "Brindar", exact: true }).click();
  await expect(page.getByText("Bia Grupo e Caio Grupo já podem confirmar.")).toBeVisible();

  const antes = await eu(request, bia);
  expect(antes).toMatchObject({ brindes: 0, convites: [{ nome: "Ana Grupo" }] });
  const { registroId } = antes.convites[0];
  expect((await request.post("/api/marcacoes", { data: { registroId, aceitar: true } })).status()).toBe(401);
  // Quem não foi marcado não confirma nada.
  expect((await responder(request, ana, registroId, true)).status()).toBe(404);
  const pausa = await responder(request, caio, registroId, true);
  expect(pausa.status()).toBe(409);
  expect((await pausa.json()).erro).toContain("água");

  await page.context().addCookies([{ name: "chopp_bi_token", value: bia.token, url: baseURL! }]);
  await page.evaluate((token) => localStorage.setItem("dashboard-alcoolico:token", token), bia.token);
  await page.goto("/inicio");
  const cartao = page.getByRole("region", { name: "Convite de brinde" });
  await expect(cartao).toContainText("Brindou com Ana Grupo?");
  await cartao.getByRole("button", { name: "Confirmar" }).click();
  await expect(cartao).toHaveCount(0);
  // Vale 1 brinde, sem contar como drink de quem foi marcado.
  expect(await eu(request, bia)).toMatchObject({ brindes: 1, convites: [], ritmo: { drinks: 0 } });
  // Repetir a confirmação (rede instável) não soma de novo.
  expect((await responder(request, bia, registroId, true)).ok()).toBeTruthy();
  expect(await eu(request, bia)).toMatchObject({ brindes: 1 });

  expect((await publicar(request, caio, "agua")).ok()).toBeTruthy();
  expect((await responder(request, caio, registroId, true)).ok()).toBeTruthy();
  expect(await eu(request, caio)).toMatchObject({ brindes: 5 });
  const painel = await (await request.get("/api/dashboard")).json();
  expect(painel.social.premios.timeMaisAnimado).toMatchObject({ total: 1 });
  const feed = await (await request.get("/api/feed")).json();
  expect(feed.itens.find((item: { id: string }) => item.id === registroId).junto).toEqual(expect.arrayContaining(["Bia Grupo", "Caio Grupo"]));
});

test("recusar o convite tira a pessoa do brinde sem dar pontos", async ({ request }) => {
  const [ana, bia] = [await cadastrar(request, "Ana Recusa"), await cadastrar(request, "Bia Recusa")];
  const { mensagem } = await (await publicar(request, ana, "agua", {}, [bia.id, ana.id, "nao-existe"])).json();
  expect((await eu(request, ana)).convites).toEqual([]);
  expect((await responder(request, bia, mensagem.id, false)).ok()).toBeTruthy();
  expect(await eu(request, bia)).toMatchObject({ brindes: 0, convites: [] });
});

test("missão relâmpago vale 2 uma vez por pessoa", async ({ page, request, baseURL }) => {
  const ana = await cadastrar(request, "Ana Missão");
  const { ajustes } = await (await acao(request, { acao: "missao", texto: "Brinde com alguém novo!", minutos: 15 })).json();
  await entrar(page, ana, baseURL);
  await page.goto("/inicio");
  await page.getByRole("link", { name: /Brinde com alguém novo!/ }).click();
  await expect(page.getByRole("button", { name: /^Tirar (selfie|a foto da galera)$/ })).toBeEnabled();
  await page.locator('input[capture="user"]').setInputFiles(selfie);
  await page.getByRole("checkbox", { name: /Cumpri a missão/ }).check();
  await page.getByRole("button", { name: "Brindar", exact: true }).click();
  await expect(page.getByText("Missão cumprida: valeu 2.")).toBeVisible();
  expect(await eu(request, ana)).toMatchObject({ brindes: 2, missao: { cumprida: true } });
  const { placar } = await (await publicar(request, ana, "agua", { missao: ajustes.missao.inicio })).json();
  expect(placar).toMatchObject({ total: 3, pontos: 1, bonus: false });
});

test("a meta da festa libera a foto da galera, que vale 1 para cada pessoa", async ({ page, request, baseURL }) => {
  const [ana, bia] = [await cadastrar(request, "Ana Meta"), await cadastrar(request, "Bia Meta")];
  expect((await publicar(request, ana, "foto", { missao: "galera" })).status()).toBe(409);
  await acao(request, { acao: "ajustes", metaBrindes: 2 });
  await gravar(request, [{ quem: ana, tipo: "agua", ha: 30 }, { quem: bia, tipo: "agua", ha: 20 }]);
  await entrar(page, ana, baseURL);
  await page.goto("/inicio");
  const aviso = page.getByRole("dialog");
  await expect(aviso).toContainText("Todo mundo pra foto!");
  await aviso.getByRole("link", { name: "Tirar a foto da galera" }).click();
  await expect(page.getByRole("heading", { name: /Todo mundo\s*pra foto!/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Tirar (selfie|a foto da galera)$/ })).toBeEnabled();
  await page.locator("input[capture]").setInputFiles(selfie);
  await expect(page.getByRole("heading", { name: "Quem apareceu?" })).toBeVisible();
  await page.getByRole("button", { name: "Marcar alguém" }).click();
  await page.getByRole("dialog").getByRole("checkbox", { name: /Bia Meta/ }).check();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Brindar", exact: true }).click();
  await expect(page.getByText("Galera reunida!")).toBeVisible();
  const { convites } = await eu(request, bia);
  expect(convites).toMatchObject([{ galera: true }]);
  expect((await responder(request, bia, convites[0].registroId, true)).ok()).toBeTruthy();
  // A foto não conta como drink e uma segunda não soma de novo.
  expect(await eu(request, ana)).toMatchObject({ brindes: 2, ritmo: { drinks: 0 } });
  expect(await eu(request, bia)).toMatchObject({ brindes: 2 });
  await new Promise((resolve) => setTimeout(resolve, 3100));
  expect((await (await publicar(request, ana, "foto", { missao: "galera" })).json()).placar).toMatchObject({ total: 2, pontos: 0 });
});

test("voltar pra casa só aparece na última hora e os prêmios fecham a festa", async ({ page, request, baseURL }) => {
  const [ana, bia] = [await cadastrar(request, "Ana Prêmio"), await cadastrar(request, "Bia Prêmio", "Tecnologia")];
  await gravar(request, [...[60, 40, 20].map((ha) => ({ quem: ana, tipo: "agua" as const, ha })), ...[50, 30].map((ha) => ({ quem: bia, tipo: "drink" as const, ha }))]);
  await entrar(page, ana, baseURL);
  const carona = page.getByRole("link", { name: /Voltar pra casa/ });
  await page.goto("/inicio");
  await expect(page.getByText("1º lugar")).toBeVisible();
  await expect(carona).toHaveCount(0);
  await page.goto("/premios");
  await expect(page.getByText("Parcial: vale até a festa ser encerrada.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Craque da água" })).toContainText("Ana Prêmio");
  await expect(carona).toHaveCount(0);

  await acao(request, { acao: "ajustes", metaBrindes: 100, inicioContagem: minutosAtras(300), fimContagem: minutosAtras(-40) });
  await page.goto("/inicio");
  await expect(carona).toBeVisible();
  await expect(carona).toHaveAttribute("href", /^https:\/\/m\.uber\.com\//);
  await page.goto("/premios");
  await expect(carona).toBeVisible();

  expect((await acao(request, { acao: "encerrarFesta", confirmacao: "ENCERRAR FESTA" })).ok()).toBeTruthy();
  await page.goto("/inicio");
  await page.getByRole("link", { name: /Prêmios da festa/ }).click();
  await expect(page.getByText("5 brindes, do primeiro ao último.")).toBeVisible();
  await expect(page.getByText(/quem bebeu mais/i)).toHaveCount(0);
});

test("telas de tarefa cabem no celular sem rolar", async ({ page, request, baseURL }) => {
  const semRolar = async (tela: string) => {
    for (const [width, height] of [[320, 568], [375, 553], [360, 640], [390, 664], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - innerHeight), { message: `${tela} em ${width}x${height}` }).toBeLessThanOrEqual(0);
    }
  };
  await page.goto(convite);
  await expect(page.getByRole("button", { name: "Entrar", exact: true })).toBeVisible();
  await semRolar("cadastro");
  await page.goto("/inicio");
  await expect(page.getByText("Bora brindar?")).toBeVisible();
  await semRolar("Início vazio");

  const [ana, bia] = [await cadastrar(request, "Ana Tela"), await cadastrar(request, "Maria Fernanda", "Tecnologia")];
  await gravar(request, [50, 30, 10].map((ha) => ({ quem: ana, tipo: "drink" as const, ha })));
  expect((await publicar(request, bia, "agua", {}, [ana.id])).ok()).toBeTruthy();
  expect((await publicar(request, await cadastrar(request, "Caio Foto"), "foto")).ok()).toBeTruthy();
  await entrar(page, ana, baseURL);
  await page.goto("/inicio");
  await expect(page.getByText("Brindou com Maria Fernanda?")).toBeVisible();
  await expect(page.getByAltText("Foto mais recente, de Caio Foto")).toBeVisible();
  await semRolar("Início com convite");
  await page.goto("/copo");
  await expect(page.getByRole("heading", { name: /Agora vai\s*uma água!/ })).toBeVisible();
  await semRolar("pausa da água");
  await page.getByRole("button", { name: "Escolher outra coisa" }).click();
  await expect(page.getByRole("heading", { name: /O que vai\s*no copo\?/ })).toBeVisible();
  await semRolar("escolha");
  await page.getByRole("button", { name: "Registrar sem foto" }).click();
  await expect(page.getByRole("heading", { name: "Quem brindou junto?" })).toBeVisible();
  await semRolar("detalhes");
  await page.getByRole("button", { name: "Brindar", exact: true }).click();
  await expect(page.getByText("Brinde feito!")).toBeVisible();
  await semRolar("brinde feito");

  await acao(request, { acao: "ajustes", metaBrindes: 100, inicioContagem: minutosAtras(300), fimContagem: minutosAtras(-40) });
  await page.goto("/premios");
  await expect(page.getByRole("link", { name: /Voltar pra casa/ })).toBeVisible();
  await semRolar("prêmios com carona");
});
