import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { runInNewContext } from "node:vm";
import { devices, expect, test } from "@playwright/test";
import sharp from "sharp";

const convite = "/api/evento?convite=convite-e2e";
const admin = { "x-admin-key": "admin-e2e" };
const selfie = "tests/fixtures/selfie.png";
const aceiteCadastro = "Aceito os combinados da festa";
/** JPEG válido de 8 × 8 px: o servidor confere se a selfie abre como imagem. */
const jpegMinimo = Buffer.from("/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABgf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwC7AR85f/Z", "base64");

test.beforeEach(async ({ request }) => {
  expect((await request.post("/api/admin", { headers: admin, data: { acao: "apagarTudo", confirmacao: "APAGAR TUDO" } })).ok()).toBeTruthy();
  expect((await request.post("/api/admin", { headers: admin, data: { acao: "ajustes", copoMl: 300, estoqueLitros: 50 } })).ok()).toBeTruthy();
});

test("convite, estimativa no celular e acesso salvo neste aparelho", async ({ page, browser, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByText("Acesso pelo convite da festa")).toBeVisible();
  await page.goto(convite);
  await page.getByRole("textbox", { name: "Seu nome", exact: true }).fill("Ana Teste");
  await page.getByRole("combobox", { name: "Área ou time" }).click();
  await page.getByRole("option", { name: "Tecnologia" }).click();
  const aceite = page.getByRole("checkbox", { name: aceiteCadastro });
  await expect(aceite).toHaveAccessibleDescription(/uso das minhas fotos no especial da festa nos grupos da empresa/);
  await expect(aceite).toHaveAccessibleDescription(/Se eu beber, vai ser com moderação\. O ranking é só uma brincadeira\./);
  const entrar = page.getByRole("button", { name: "Entrar", exact: true });
  await expect(entrar).toBeDisabled();
  await aceite.click();
  const nomeCadastro = page.getByRole("textbox", { name: "Seu nome", exact: true });
  await nomeCadastro.fill("   ");
  await expect(entrar).toBeDisabled();
  await nomeCadastro.fill("Ana Teste");
  await entrar.click();
  await expect(page).toHaveURL(/\/copo$/);
  await page.locator('input[capture="user"]').setInputFiles({
    name: "selfie.png",
    mimeType: "image/png",
    buffer: await sharp(selfie).resize(800, 800).png().toBuffer(),
  });
  await expect(page.getByText("Quanto chopp tem no copo?")).toHaveCount(0);
  await expect(page.getByText(/Meio cheio|Super cheio/)).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 720 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.route("**/api/copos", async (rota) => {
    await rota.fetch();
    await rota.abort("failed");
  }, { times: 1 });
  await page.getByRole("button", { name: "Registrar copo" }).click();
  await expect(page.getByText(/Sua foto foi mantida/)).toBeVisible();
  await page.getByRole("button", { name: "Registrar copo" }).click();
  await expect(page.getByText("Copo registrado · ≈ 300 ml")).toBeVisible();

  await page.goto("/feed");
  const abrirFoto = page.getByRole("button", { name: /Ampliar selfie de Ana Teste/ });
  const fotoNaLista = abrirFoto.getByRole("img");
  await expect(fotoNaLista).toHaveAttribute("src", /\?tamanho=feed$/);
  const miniatura = new URL((await fotoNaLista.getAttribute("src"))!, baseURL);
  const fotoOriginal = new URL(miniatura.pathname, baseURL);
  const respostaMiniatura = await page.request.get(miniatura.href);
  expect(respostaMiniatura.headers()["content-type"]).toBe("image/webp");
  expect(respostaMiniatura.headers()["cache-control"]).toBe("private, max-age=31536000, immutable");
  expect((await sharp(await respostaMiniatura.body()).metadata()).width).toBe(480);
  const avatar = await page.request.get(`${fotoOriginal.href}?tamanho=avatar`);
  expect(avatar.headers()["content-type"]).toBe("image/webp");
  expect(await sharp(await avatar.body()).metadata()).toMatchObject({ width: 128, height: 128 });
  await abrirFoto.click();
  await expect(page.getByRole("dialog").getByRole("img")).toHaveAttribute("src", fotoOriginal.pathname);

  await page.goto("/perfil");
  await expect(page.getByRole("button", { name: "Editar perfil" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Trocar participante|Código de recuperação/ })).toHaveCount(0);

  const cookies = await page.context().cookies();
  const sessao = cookies.find((cookie) => cookie.name === "chopp_bi_token");
  expect(sessao).toBeDefined();
  const outro = await browser.newPage({ baseURL, viewport: { width: 320, height: 568 } });
  try {
    await outro.goto(convite);
    await expect(outro.getByRole("heading", { name: "Entrar na festa" })).toBeVisible();
    const entrarNoCelular = outro.getByRole("button", { name: "Entrar", exact: true });
    await expect(entrarNoCelular).toBeInViewport({ ratio: 1 });
    await expect(outro.getByRole("button", { name: "Recuperar cadastro" })).toBeAttached();
    await expect(outro.getByRole("checkbox", { name: aceiteCadastro })).toBeVisible();
    expect(await outro.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await outro.getByRole("textbox", { name: "Seu nome", exact: true }).fill("Ana Teste");
    await outro.getByRole("combobox", { name: "Área ou time" }).click();
    await outro.getByRole("option", { name: "Tecnologia" }).click();
    await outro.getByRole("checkbox", { name: aceiteCadastro }).click();
    await entrarNoCelular.click();
    await expect(outro.locator("main").getByRole("alert")).toContainText("Já existe um perfil com esse nome e equipe.");

    await outro.context().addCookies([sessao!]);
    await outro.goto("/?destino=/copo");
    await expect(outro).toHaveURL(/\/copo$/);
    await expect(outro.getByText("Ana Teste")).toBeVisible();
    await expect(outro.getByText(/Último copo às/)).toBeVisible();
  } finally {
    await outro.close();
  }

  const painel = await browser.newPage({ baseURL, viewport: { width: 320, height: 420 } });
  try {
    await painel.context().addCookies(cookies);
    await painel.addInitScript(() => {
      const buscar = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        if (input === "/api/eu?somenteId=1") {
          document.documentElement.dataset.perfilPendente = "sim";
          await new Promise<void>((resolve) => window.addEventListener("liberar-perfil-e2e", () => resolve(), { once: true }));
        }
        return buscar(input, init);
      };
    });
    await painel.goto("/dashboard");
    await expect(painel.getByRole("region", { name: "Consumo acumulado" })).toBeVisible();
    await expect(painel.locator("html")).toHaveAttribute("data-perfil-pendente", "sim");
    const grafico = painel.getByRole("region", { name: "Consumo acumulado" });
    await expect(grafico.locator(".recharts-wrapper")).toHaveCount(0);
    await grafico.scrollIntoViewIfNeeded();
    await expect(grafico.locator(".recharts-wrapper")).toBeVisible();
    await painel.evaluate(() => window.dispatchEvent(new Event("liberar-perfil-e2e")));
  } finally {
    await painel.close();
  }
  const telao = await browser.newPage({ baseURL, viewport: { width: 1920, height: 1080 } });
  try {
    await telao.context().addCookies(cookies);
    await telao.goto("/dashboard");
    const linhaAna = telao.getByRole("region", { name: "Ranking individual" }).getByRole("listitem").filter({ hasText: "Ana Teste" });
    await expect(linhaAna.getByText("você", { exact: true })).toBeVisible();
    await expect(telao.getByText(/Você \(Ana Teste\):/)).toHaveCount(0);
    await telao.getByRole("button", { name: "Modo telão" }).click();
    await expect(telao.getByRole("group", { name: "Telas do telão" })).toBeVisible();
    expect(await telao.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(1080);
    await telao.getByRole("button", { name: "Sair do telão" }).click();
    await telao.goto("/admin");
    await telao.getByLabel("Senha de administração").fill("admin-e2e");
    await telao.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(telao.getByLabel("Estoque inicial (L)")).toHaveValue("50");
    await telao.getByRole("button", { name: "Liberar 30 L" }).click();
    await expect(telao.getByText("Reserva liberada · 80 L no total")).toBeVisible();
  } finally {
    await telao.close();
  }
});

test("unifica cadastros e recupera o perfil principal com código da organização", async ({ page, request }) => {
  await request.get(convite);
  const nome = "Pessoa que saiu";
  const area = "Tecnologia";
  const cadastro = await request.post("/api/participantes", { data: { nome, area } });
  expect(cadastro.ok()).toBeTruthy();
  const { token, participante } = await cadastro.json();
  const outro = await request.post("/api/participantes", { data: { nome, area: "Vendas" } });
  expect(outro.ok()).toBeTruthy();
  const outroPerfil = await outro.json();
  const posts: string[] = [];
  for (const acesso of [token, outroPerfil.token]) {
    const drink = await request.post("/api/feed/mensagens", {
      headers: { "x-token": acesso },
      multipart: { tipo: "drink", texto: "Brinde" },
    });
    expect(drink.ok()).toBeTruthy();
    posts.push((await drink.json()).mensagem.id);
  }
  for (const acesso of [token, outroPerfil.token]) {
    expect((await request.post("/api/feed/reacoes", {
      headers: { "x-token": acesso }, data: { alvoTipo: "mensagem", alvoId: posts[0], emoji: "saude" },
    })).ok()).toBeTruthy();
  }
  expect((await request.post("/api/copos", {
    headers: { "x-token": token },
    multipart: { foto: { name: "copo.jpg", mimeType: "image/jpeg", buffer: jpegMinimo } },
  })).ok()).toBeTruthy();

  const gerar = { acao: "gerarCodigoRecuperacao", id: participante.id };
  expect((await request.post("/api/admin", { data: gerar })).status()).toBe(401);
  await page.goto("/admin");
  await page.getByLabel("Senha de administração").fill("admin-e2e");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.getByText("Perfis cadastrados (2)").click();
  await page.getByRole("button", { name: `Unificar perfis mantendo ${nome} (${area})` }).click();
  const unificacao = page.getByRole("dialog", { name: "Unificar cadastros" });
  await expect(unificacao.getByLabel("Cadastro de origem")).toHaveValue(outroPerfil.participante.id);
  await unificacao.getByRole("button", { name: `Unificar e manter ${area}` }).click();
  await expect(page.getByText("Perfis cadastrados (1)")).toBeVisible();
  expect((await request.get("/api/eu", { headers: { "x-token": outroPerfil.token } })).status()).toBe(404);
  const feedUnificado = await (await request.get("/api/feed")).json();
  for (const id of posts) {
    expect(feedUnificado.itens.find((item: { id: string }) => item.id === id)).toMatchObject({
      participanteId: participante.id, area,
    });
  }
  expect(feedUnificado.itens.find((item: { id: string }) => item.id === posts[0]).contagens.saude).toBe(1);
  await page.getByRole("button", { name: `Gerar código de recuperação para ${nome} (${area})` }).click();
  const dialogo = page.getByRole("dialog", { name: "Código de recuperação" });
  await expect(dialogo.getByLabel("Código gerado")).toHaveValue(/^[a-f0-9]{24}$/);
  const codigo = await dialogo.getByLabel("Código gerado").inputValue();
  const recuperar = { acao: "resgatarCadastro", nome, area, codigo };
  expect((await request.post("/api/participantes", {
    data: { ...recuperar, area: "Vendas" }, headers: { "x-envio-id": randomBytes(16).toString("hex") },
  })).status()).toBe(403);
  expect((await request.get("/api/eu", { headers: { "x-token": token } })).ok()).toBeTruthy();

  await page.goto(convite);
  await page.getByRole("textbox", { name: "Seu nome", exact: true }).fill(nome.toUpperCase());
  await page.getByRole("combobox", { name: "Área ou time" }).click();
  await page.getByRole("option", { name: area, exact: true }).click();
  await page.getByRole("checkbox", { name: aceiteCadastro }).click();
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Recuperar cadastro" })).toBeVisible();
  await page.getByLabel("Código de recuperação").fill(codigo);
  const resgate = page.waitForResponse((r) => r.url().endsWith("/api/participantes") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Acessar meu cadastro" }).click();
  const resposta = await resgate;
  expect(resposta.ok()).toBeTruthy();
  const dados = await resposta.json();
  expect(dados.participante.id).toBe(participante.id);
  expect(dados.token === token).toBe(false);
  await expect(page).toHaveURL(/\/copo$/);
  await expect(page.getByText("Último copo às", { exact: false })).toBeVisible();

  await page.goto("/perfil");
  await expect(page.getByText("2 drinks registrados", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Resumo da festa" })).toContainText("2 drinks");

  expect((await request.get("/api/eu", { headers: { "x-token": token } })).status()).toBe(404);
  const reenvio = await request.post("/api/participantes", { data: recuperar, headers: { "x-envio-id": resposta.request().headers()["x-envio-id"] } });
  expect(reenvio.ok()).toBeTruthy();
  expect((await reenvio.json()).token === dados.token).toBe(true);
  expect((await request.post("/api/participantes", {
    data: recuperar, headers: { "x-envio-id": randomBytes(16).toString("hex") },
  })).status()).toBe(403);
});

test("cadastro oferece galeria enquanto a câmera aguarda permissão e permite remover a foto", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: () => new Promise(() => {}) });
  });
  await page.goto(convite);
  await page.getByRole("button", { name: /Adicionar foto de perfil/ }).click();
  const modal = page.getByRole("dialog", { name: "Foto do perfil" });
  await expect(modal.getByText("Abrindo câmera…")).toBeVisible();
  const arquivo = page.waitForEvent("filechooser");
  await modal.getByRole("button", { name: "Escolher da galeria" }).click();
  await (await arquivo).setFiles(selfie);
  await modal.getByRole("button", { name: "Usar foto" }).click();
  const trocar = page.getByRole("button", { name: "Trocar foto de perfil" });
  await expect.poll(() => trocar.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Remover foto" }).click();
  await expect(page.getByRole("button", { name: /Adicionar foto de perfil/ })).toBeVisible();

  // Com a foto escolhida, o avatar do topo já sai com ela depois do cadastro, sem recarregar,
  // mesmo quando o envio da foto demora (rede da festa).
  await page.route("**/api/eu", async (rota) => {
    if (rota.request().method() === "PATCH") await new Promise((r) => setTimeout(r, 1500));
    await rota.continue();
  });
  await page.getByRole("button", { name: /Adicionar foto de perfil/ }).click();
  const outraEscolha = page.waitForEvent("filechooser");
  await modal.getByRole("button", { name: "Escolher da galeria" }).click();
  await (await outraEscolha).setFiles(selfie);
  await modal.getByRole("button", { name: "Usar foto" }).click();
  await page.getByRole("textbox", { name: "Seu nome", exact: true }).fill("Foto No Topo");
  await page.getByRole("combobox", { name: "Área ou time" }).click();
  await page.getByRole("option", { name: "Tecnologia" }).click();
  await page.getByRole("checkbox", { name: aceiteCadastro }).check();
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).not.toHaveURL(/\/$|convite/);
  await page.getByRole("link", { name: "Feed" }).click();
  const avatarTopo = page.getByRole("link", { name: "Meu perfil" }).locator("img");
  await expect.poll(() => avatarTopo.evaluate((img: HTMLImageElement) => (img.hidden ? 0 : img.naturalWidth)).catch(() => 0), { timeout: 15_000 }).toBeGreaterThan(0);
});

test("relógio fica legível em telas estreitas antes da festa", async ({ page }) => {
  await page.goto(convite);
  await page.clock.setFixedTime(new Date("2027-12-10T23:25:00-03:00"));
  for (const largura of [360, 393]) {
    await page.setViewportSize({ width: largura, height: 740 });
    await page.goto("/inicio");
    await expect(page.getByRole("heading", { name: "Chopp restante" })).toBeVisible();
    const relogio = page.getByRole("region", { name: /Começa em 12h05/ });
    const duracao = await relogio.getByText("12h05", { exact: true }).boundingBox();
    const mostrador = await relogio.locator("svg").boundingBox();
    expect(duracao!.x + duracao!.width).toBeLessThan(mostrador!.x);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(largura);
  }
});

test("painel desktop e telão mantêm indicadores, gráfico e rankings dentro da tela", async ({ page }) => {
  await page.goto(convite);
  const equipes = ["Tecnologia", "Vendas", "Economia", "Financeiro", "Atendimento", "Operações"];
  const jpeg = await sharp(selfie).jpeg().toBuffer();
  for (const [indice, area] of [...equipes, ...equipes].entries()) {
    const cadastro = await page.request.post("/api/participantes", { data: { nome: `Participante do painel ${indice + 1}`, area } });
    expect(cadastro.ok()).toBeTruthy();
    const { token } = await cadastro.json();
    const registro = await page.request.post("/api/copos", {
      headers: { "x-token": token },
      multipart: { foto: { name: "selfie.jpg", mimeType: "image/jpeg", buffer: jpeg } },
    });
    expect(registro.ok()).toBeTruthy();
  }

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/dashboard");
  const grafico = page.getByRole("region", { name: "Consumo acumulado" });
  const ranking = page.getByRole("region", { name: "Ranking individual" });
  const times = page.getByRole("region", { name: "Consumo por time" });
  const perguntas = page.getByRole("region", { name: "Perguntas temáticas" });
  const consumo = page.getByRole("region", { name: "Resumo de consumo" });
  const indicadores = page.getByRole("region", { name: "Ritmo, participantes e estoque" });
  await expect(grafico.locator(".recharts-wrapper")).toBeVisible();
  await expect(ranking).toBeVisible();
  expect((await ranking.boundingBox())!.x).toBeGreaterThan((await grafico.boundingBox())!.x);
  expect(Math.abs((await consumo.boundingBox())!.y - (await indicadores.boundingBox())!.y)).toBeLessThan(2);
  await expect(perguntas.locator("dt")).toHaveText([
    "Quem bebeu mais na festa?",
    "Qual time bebeu mais?",
    "Qual time bebeu mais por pessoa?",
    "Quem mais bebeu na última hora?",
    "Qual a foto mais curtida da festa?",
    "Quem está mais hidratado?",
    "Quem mais tomou drinks?",
    "Quem mais movimentou o feed?",
  ]);
  await expect(perguntas.locator("dd")).toHaveCount(8);
  await expect(perguntas.locator("dd").nth(1)).toContainText("2 bebidas");

  // Mantém as dimensões emuladas mesmo nos navegadores que redimensionam a janela ao entrar em tela cheia.
  await page.evaluate(() => Object.defineProperty(document.documentElement, "requestFullscreen", { value: undefined }));
  await page.getByRole("button", { name: "Modo telão" }).click();
  await expect(page.getByRole("group", { name: "Telas do telão" })).toBeVisible();
  await expect(perguntas.locator("dt")).toHaveCount(4);
  // No telão, "Consumo por time" vira a corrida dos 5 primeiros times.
  const corrida = page.getByRole("region", { name: "Corrida dos times" });
  await expect(corrida.getByRole("listitem")).toHaveCount(5);
  await expect(corrida).toContainText("+1 time");
  for (const [width, height] of [[1024, 768], [1366, 768], [1920, 1080], [2560, 1440]]) {
    await page.setViewportSize({ width, height });
    // Pódio (1 item) + as linhas que couberem; quem não cabe vira "e mais N no placar".
    await expect.poll(async () => {
      const itens = await ranking.getByRole("list").first().getByRole("listitem").allInnerTexts();
      const resto = Number(itens.at(-1)?.match(/^e mais (\d+) no placar$/)?.[1] ?? 0);
      const linhas = itens.length - 1 - (resto ? 1 : 0);
      return { cabemPeloMenos4: linhas >= 4, total: 3 + linhas + resto };
    }).toEqual({ cabemPeloMenos4: true, total: 12 });
    for (const bloco of [grafico, ranking, corrida, perguntas]) {
      await expect(bloco).toBeInViewport({ ratio: 1 });
    }
    expect(await page.evaluate(() => [
      document.documentElement.scrollWidth - innerWidth,
      document.documentElement.scrollHeight - innerHeight,
    ])).toEqual([0, 0]);
    if (height >= 1080) {
      expect((await grafico.locator(".recharts-wrapper").boundingBox())!.height).toBeGreaterThan(height * 0.2);
      expect((await page.getByRole("main").boundingBox())!.width).toBe(width);
    }
  }
  await page.getByRole("button", { name: "Sair do telão" }).click();
  await expect(times.getByRole("button", { name: "Ver todos os 6 times" })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 680 });
  await expect(perguntas.locator("dt")).toHaveCount(8);
  await expect(perguntas.getByText("Quem mais bebeu na última hora?")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("consumo por time classifica por total e média no painel e alterna no telão", async ({ page }) => {
  await page.goto(convite);
  const foto = { name: "selfie.png", mimeType: "image/png", buffer: await readFile(selfie) };
  for (const [indice, area] of ["Vendas", "Vendas", "Tecnologia", "Vendas", "Vendas"].entries()) {
    const cadastro = await page.request.post("/api/participantes", {
      data: { nome: `Participante da corrida ${indice + 1}`, area },
    });
    expect(cadastro.ok()).toBeTruthy();
    const { token } = await cadastro.json();
    const headers = { "x-token": token };
    if (indice < 3) {
      expect((await page.request.post("/api/copos", { headers, multipart: { foto } })).ok()).toBeTruthy();
    }
    if (indice === 3) {
      expect((await page.request.post("/api/feed/mensagens", {
        headers, multipart: { tipo: "drink", texto: "Brinde do time" },
      })).ok()).toBeTruthy();
    }
  }

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/dashboard");
  const times = page.getByRole("region", { name: "Consumo por time" });
  const primeiro = times.getByRole("listitem").first();
  await expect(times.getByRole("button", { name: "Total de bebidas", pressed: true })).toBeVisible();
  await expect(primeiro).toHaveText(/Vendas.*3 bebidas/);
  await times.getByRole("button", { name: "Média por pessoa" }).click();
  await expect(primeiro).toHaveText(/Tecnologia.*1,0 por pessoa/);
  await expect(times.getByRole("listitem").last()).toHaveText(/Vendas.*0,8 por pessoa/);
  await page.setViewportSize({ width: 320, height: 680 });
  await expect(times.getByRole("button", { name: "Média por pessoa", pressed: true })).toBeVisible();
  await times.getByRole("button", { name: "Total de bebidas" }).click();
  await expect(primeiro).toHaveText(/Vendas.*3 bebidas/);

  await page.setViewportSize({ width: 1366, height: 768 });
  await page.clock.install();
  await page.goto("/tv");
  const corrida = page.getByRole("region", { name: "Corrida dos times" });
  const lider = corrida.getByRole("listitem").first();
  await expect(corrida.getByText("Total de bebidas", { exact: true })).toBeVisible();
  await expect(lider).toHaveText(/Vendas.*3 bebidas/);
  await page.clock.fastForward(8_000);
  await expect(corrida.getByText("Média por pessoa", { exact: true })).toBeVisible();
  await expect(lider).toHaveText(/Tecnologia.*1,0 por pessoa/);
  await page.getByRole("button", { name: "Pausar apresentação" }).click();
  await page.clock.fastForward(8_000);
  await expect(corrida.getByText("Média por pessoa", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Retomar apresentação" }).click();
  await page.clock.fastForward(8_000);
  await expect(page.getByRole("region", { name: /Ranking de drinks/ })).toBeVisible();
  await page.clock.fastForward(8_000);
  await expect(lider).toHaveText(/Vendas.*3 bebidas/);
});

test("telão alterna diretamente entre painel e fotos do feed com reações", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(convite);
  const cadastro = await page.request.post("/api/participantes", { data: { nome: "Pessoa do telão", area: "Tecnologia" } });
  expect(cadastro.ok()).toBeTruthy();
  const { token } = await cadastro.json();
  const headers = { "x-token": token };
  const foto = { name: "selfie.png", mimeType: "image/png", buffer: await readFile(selfie) };
  const copo = await page.request.post("/api/copos", { headers, multipart: { foto } });
  expect(copo.ok()).toBeTruthy();
  const postagem = await page.request.post("/api/feed/mensagens", {
    headers, multipart: { tipo: "foto", foto, texto: "Um momento no telão" },
  });
  expect(postagem.ok()).toBeTruthy();
  const { mensagem } = await postagem.json();
  expect((await page.request.post("/api/feed/reacoes", {
    headers, data: { alvoTipo: "mensagem", alvoId: mensagem.id, emoji: "coroa" },
  })).ok()).toBeTruthy();

  await page.clock.install();
  await page.goto("/tv");
  const telas = page.getByRole("group", { name: "Telas do telão" });
  await expect(telas.getByRole("button", { name: "Painel", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(telas.getByRole("button")).toHaveText(["Painel", "Fotos do feed"]);
  await expect(page.getByRole("img", { name: /QR Code/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /QR Code/ })).toHaveCount(0);

  // A troca de tela acontece 1 s depois, quando a cerveja da transição cobre a tela.
  await page.clock.fastForward(31_000);
  const fotos = page.getByRole("region", { name: "Fotos do feed" });
  await expect(fotos.getByText("Um momento no telão", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Pausar apresentação" }).click();
  await expect(fotos.getByRole("list", { name: "Reações à foto" })).toContainText("Lenda 1");
  await expect(fotos).toBeInViewport({ ratio: 1 });
  // O mural mostra várias fotos ao mesmo tempo: a selfie do copo aparece num quadro menor.
  await expect(fotos.getByRole("img", { name: "Foto publicada por Pessoa do telão" })).toHaveCount(2);
  await page.clock.fastForward(30_000);
  await expect(fotos.getByText("Um momento no telão", { exact: true })).toBeVisible();
  expect((await page.request.post("/api/feed/reacoes", {
    headers, data: { alvoTipo: "mensagem", alvoId: mensagem.id, emoji: "saude" },
  })).ok()).toBeTruthy();
  await page.clock.fastForward(8_000);
  await expect(fotos.getByRole("list", { name: "Reações à foto" })).toContainText("Saúde! 1");
  await page.getByRole("button", { name: "Retomar apresentação" }).click();
  await page.clock.fastForward(25_000);
  await expect(page.getByRole("region", { name: "Consumo acumulado" })).toBeVisible();
  await telas.getByRole("button", { name: "Fotos do feed", exact: true }).click();
  await page.clock.fastForward(1_000);
  await expect(fotos).toBeVisible();
  await telas.getByRole("button", { name: "Painel", exact: true }).click();
  await page.clock.fastForward(1_000);
  await expect(page.getByRole("region", { name: "Consumo acumulado" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Modo telão" })).toBeVisible();
});

test("Foto de capa elege a foto em destaque no telão", async ({ page, browser, baseURL }) => {
  await page.goto(convite);
  async function cadastrar(nome: string) {
    const resposta = await page.request.post("/api/participantes", { data: { nome, area: "Tecnologia" } });
    expect(resposta.ok()).toBeTruthy();
    const { token } = await resposta.json();
    return { "x-token": token };
  }
  const ana = await cadastrar("Ana");
  const bia = await cadastrar("Bia");
  const caio = await cadastrar("Caio");
  const foto = { name: "selfie.png", mimeType: "image/png", buffer: await readFile(selfie) };
  const copo = await page.request.post("/api/copos", { headers: ana, multipart: { foto } });
  expect(copo.ok()).toBeTruthy();
  const postar = await page.request.post("/api/feed/mensagens", {
    headers: bia, multipart: { tipo: "foto", foto, texto: "A turma reunida" },
  });
  const recado = await page.request.post("/api/feed/mensagens", { headers: caio, data: { texto: "Boa festa!" } });
  expect(postar.ok()).toBeTruthy();
  expect(recado.ok()).toBeTruthy();
  const { mensagem } = await postar.json();
  const { mensagem: texto } = await recado.json();
  const votar = (headers: Record<string, string>, alvoId: string) => page.request.post("/api/feed/reacoes", {
    headers, data: { alvoTipo: "mensagem", alvoId, emoji: "foto-capa" },
  });
  expect((await votar(caio, texto.id)).status()).toBe(400);

  const celular = await browser.newPage({ baseURL, viewport: { width: 320, height: 680 } });
  try {
    await celular.goto(convite);
    await celular.context().addCookies([{ name: "chopp_bi_token", value: caio["x-token"], url: baseURL! }]);
    await celular.goto("/feed");
    const carta = celular.locator('[data-slot="card"]').filter({ hasText: "A turma reunida" });
    await carta.getByRole("button", { name: "Reagir", exact: true }).click();
    const voto = celular.getByRole("dialog", { name: "Reagir à publicação" }).getByRole("button", { name: "Foto de capa!: 0" });
    await voto.click();
    await expect(carta.getByRole("button", { name: "Foto de capa!: 1" })).toHaveAttribute("aria-pressed", "true");
    await celular.locator('[data-slot="card"]').filter({ hasText: "Boa festa!" })
      .getByRole("button", { name: "Reagir", exact: true }).click();
    await expect(celular.getByRole("dialog").getByRole("button", { name: /Foto de capa/ })).toHaveCount(0);
    await celular.getByRole("dialog").getByRole("button", { name: "Fechar", exact: true }).click();
    expect(await celular.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  } finally {
    await celular.close();
  }

  const feed = await page.request.get("/api/feed");
  const { itens } = await feed.json();
  const selfieAna = itens.find((item: { tipo: string }) => item.tipo === "copo");
  const votarSelfie = () => page.request.post("/api/feed/reacoes", {
    headers: bia, data: { alvoTipo: "copo", alvoId: selfieAna.id, emoji: "foto-capa" },
  });
  expect((await votarSelfie()).ok()).toBeTruthy();
  expect((await votar(ana, mensagem.id)).ok()).toBeTruthy();

  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/dashboard");
  await page.evaluate(() => Object.defineProperty(document.documentElement, "requestFullscreen", { value: undefined }));
  await page.clock.install();
  await page.getByRole("button", { name: "Modo telão" }).click();
  await expect(page.getByRole("button", { name: "Foto em destaque" })).toBeVisible();
  await page.clock.fastForward(31_000);
  const destaque = page.getByRole("region", { name: "Foto em destaque" });
  await expect(destaque.getByRole("img", { name: "Foto publicada por Bia" })).toBeVisible();
  await expect(destaque.getByText("2 votos em Foto de capa!")).toBeVisible();
  await expect(destaque).toBeInViewport({ ratio: 1 });
  await page.getByRole("button", { name: "Pausar apresentação" }).click();

  // Com um voto para cada, a foto mais recente mantém o destaque.
  expect((await votar(ana, mensagem.id)).ok()).toBeTruthy();
  await page.clock.fastForward(8_000);
  await expect(destaque.getByText("1 voto em Foto de capa!")).toBeVisible();
  await expect(destaque.getByRole("img", { name: "Foto publicada por Bia" })).toBeVisible();

  expect((await votar(caio, mensagem.id)).ok()).toBeTruthy();
  await page.clock.fastForward(8_000);
  await expect(destaque.getByRole("img", { name: "Foto publicada por Ana" })).toBeVisible();
  expect((await votarSelfie()).ok()).toBeTruthy();
  await page.clock.fastForward(8_000);
  await expect(page.getByRole("button", { name: "Foto em destaque" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Fotos do feed" })).toBeVisible();
});

test("feed mantém recados, comentários e reações e a Evolução apresenta as selfies", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(convite);
  const nomes = ["Ana do Feed", "Bia do Feed"];
  const foto = { name: "selfie.png", mimeType: "image/png", buffer: await readFile(selfie) };
  for (const nome of nomes) {
    const cadastro = await page.request.post("/api/participantes", { data: { nome, area: "Tecnologia" } });
    expect(cadastro.ok()).toBeTruthy();
    const { token } = await cadastro.json();
    const registro = await page.request.post("/api/copos", {
      headers: { "x-token": token },
      multipart: { foto },
    });
    expect(registro.ok()).toBeTruthy();
    if (nome === nomes[0]) {
      await page.context().addCookies([{ name: "chopp_bi_token", value: token, url: baseURL! }]);
    }
  }

  await page.goto("/feed");
  const recado = page.getByRole("form", { name: "Enviar mensagem no feed" });
  await recado.getByRole("textbox").fill("Boa festa, pessoal!");
  const publicacao = page.waitForResponse((resposta) => resposta.url().endsWith("/api/feed/mensagens") && resposta.request().method() === "POST");
  await recado.getByRole("button", { name: "Enviar" }).click();
  expect((await publicacao).status()).toBe(201);
  await expect(page.getByText("Boa festa, pessoal!")).toBeVisible();
  const copo = page.locator('[data-slot="card"]').filter({
    has: page.getByRole("button", { name: /Ampliar selfie de Bia do Feed/ }),
  });
  await copo.getByRole("button", { name: "Comentar", exact: true }).click();
  await copo.getByRole("textbox", { name: "Comentar no copo de Bia do Feed" }).fill("Saúde, Bia!");
  const comentar = page.waitForResponse((resposta) => resposta.url().endsWith("/api/feed/mensagens") && resposta.request().method() === "POST");
  await copo.getByRole("button", { name: "Enviar", exact: true }).click();
  const respostaComentario = await comentar;
  if (respostaComentario.status() === 429) {
    const erro = await respostaComentario.json();
    await expect(copo.getByText(erro.erro)).toBeVisible();
    const esperaSegundos = Number(respostaComentario.headers()["retry-after"]);
    expect(esperaSegundos).toBeGreaterThan(0);
    // Aguarda o intervalo informado pela API antes de repetir o comentário.
    await new Promise<void>((resolve) => setTimeout(resolve, esperaSegundos * 1000));
    await copo.getByRole("button", { name: "Enviar", exact: true }).click();
  }
  await expect(copo.getByText("Saúde, Bia!")).toBeVisible();
  const reacao = page.waitForResponse((resposta) => resposta.url().endsWith("/api/feed/reacoes") && resposta.request().method() === "POST");
  await copo.getByRole("button", { name: "Reagir", exact: true }).click();
  const seletorReacoes = page.getByRole("dialog", { name: "Reagir à publicação" });
  await seletorReacoes.getByRole("button", { name: "Saúde!: 0" }).click();
  expect((await reacao).ok()).toBeTruthy();
  await expect(copo.getByRole("button", { name: "Saúde!: 1" })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.getByText("Boa festa, pessoal!")).toBeVisible();
  await expect(copo.getByText("Saúde, Bia!")).toBeVisible();
  await expect(copo.getByRole("button", { name: "Saúde!: 1" })).toHaveAttribute("aria-pressed", "true");
  await copo.getByRole("button", { name: "Saúde!: 1" }).click();
  await expect(copo.getByRole("button", { name: "Saúde!: 1" })).toHaveCount(0);

  // Sem reações, o celular mostra só a linha de ações: Reagir e Comentar lado a lado.
  const reacoes = copo.getByRole("group", { name: "Reações", exact: true });
  await expect(reacoes).toBeHidden();
  const botaoReagir = copo.getByRole("button", { name: "Reagir", exact: true });
  const botaoComentar = copo.getByRole("button", { name: "Comentar", exact: true });
  expect(Math.abs((await botaoReagir.boundingBox())!.y - (await botaoComentar.boundingBox())!.y)).toBeLessThan(4);
  await botaoReagir.click();
  for (const label of ["Saúde!", "Trincando", "Embalado", "Lenda", "Kkkk", "Mais uma!", "Amei", "Foto de capa!"]) {
    await expect(seletorReacoes.getByRole("button", { name: `${label}: 0`, exact: true })).toBeVisible();
  }
  const respostaTrincando = page.waitForResponse((resposta) => resposta.url().endsWith("/api/feed/reacoes") && resposta.request().method() === "POST");
  await seletorReacoes.getByRole("button", { name: "Trincando: 0", exact: true }).click();
  expect((await respostaTrincando).ok()).toBeTruthy();
  await page.reload();
  await expect(reacoes.getByRole("button", { name: "Trincando: 1", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(await reacoes.evaluate((grupo) => grupo.scrollWidth)).toBeLessThanOrEqual(await reacoes.evaluate((grupo) => grupo.clientWidth));

  const painel = await (await page.request.get("/api/dashboard")).json();
  expect(painel.ranking.map((pessoa: { nome: string }) => pessoa.nome)).toEqual(["Ana do Feed", "Bia do Feed"]);
  await page.goto("/linha-do-tempo");
  await page.getByRole("tab", { name: "Times" }).click();
  await expect(page.getByRole("tab", { name: "Times" })).toHaveAttribute("aria-selected", "true");
  expect((await page.getByRole("tab", { name: "Times" }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.getByRole("link", { name: "Feed", exact: true }).click();
  await copo.getByRole("link", { name: "Ver selfies de Bia do Feed" }).click();
  await expect(page).toHaveURL(/\/linha-do-tempo#participante-/);
  await expect(page.getByRole("tab", { name: "Pessoas" })).toHaveAttribute("aria-selected", "true");
  const evolucao = page.getByRole("region", { name: "Bia do Feed" });
  await evolucao.getByRole("button", { name: "Ampliar selfie: Bia do Feed · Copo 1" }).click();
  const modal = page.getByRole("dialog", { name: "Bia do Feed · Copo 1" });
  await expect.poll(() => modal.getByRole("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await modal.getByRole("button", { name: "Fechar selfie" }).click();
  await evolucao.getByRole("button", { name: "Apresentar Bia do Feed" }).click();
  await expect(page.getByRole("heading", { name: "Bia do Feed" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continuar" })).toBeVisible();
  await page.getByRole("button", { name: "Próxima selfie" }).click();
  await expect(page.getByRole("heading", { name: "Ana do Feed" })).toBeVisible();
  await page.getByRole("button", { name: "Sair", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Linha do tempo" })).toBeVisible();
});

test("drink entra no ranking e foto, água e drink não consomem o estoque de chopp", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto(convite);
  const cadastro = await page.request.post("/api/participantes", { data: { nome: "Pessoa dos momentos", area: "Tecnologia" } });
  expect(cadastro.ok()).toBeTruthy();
  const { token } = await cadastro.json();
  await page.context().addCookies([{ name: "chopp_bi_token", value: token, url: baseURL! }]);
  const headers = { "x-token": token };
  const painelAntes = await (await page.request.get("/api/dashboard")).json();
  const ultimoCopo = await (await page.request.get("/api/eu", { headers })).json();

  await page.goto("/feed");
  const anexo = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Adicionar foto" }).click();
  await (await anexo).setFiles(selfie);
  await expect(page.getByRole("img", { name: "Prévia da foto para o feed" })).toBeVisible();
  await page.getByRole("form", { name: "Enviar mensagem no feed" }).getByRole("button", { name: "Enviar" }).click();
  await page.getByRole("button", { name: "Ampliar foto de Pessoa dos momentos" }).click();
  const modal = page.getByRole("dialog");
  await expect.poll(() => modal.getByRole("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  const fotoPublicada = (await modal.getByRole("img").getAttribute("src"))!;

  await page.goto("/copo");
  await page.getByText("Copo de água", { exact: true }).click();
  await expect(page.getByText("Quanto chopp tem no copo?")).toHaveCount(0);
  await page.getByRole("button", { name: "Adicionar legenda" }).click();
  const legenda = page.getByRole("dialog", { name: "Legenda do registro" });
  await legenda.getByRole("textbox").fill("Pausa para hidratar");
  await legenda.getByRole("button", { name: "Concluir" }).click();
  // O feed limita a frequência de publicações do mesmo participante.
  const intervalo = () => new Promise<void>((resolve) => setTimeout(resolve, 3000));
  await intervalo();
  await page.getByRole("button", { name: "Publicar sem foto" }).click();
  await expect(page.getByText("Publicado no feed")).toBeVisible();

  await page.getByText("Drink", { exact: true }).click();
  await page.locator('input[type="file"]:not([capture])').setInputFiles(selfie);
  await expect(page.getByText("Prévia da selfie")).toBeVisible();
  await expect(page.getByText("Quanto chopp tem no copo?")).toHaveCount(0);
  await intervalo();
  await page.getByRole("button", { name: "Publicar no feed" }).click();
  await expect(page.getByText("Publicado no feed")).toBeVisible();

  await page.getByText("Só foto", { exact: true }).click();
  await expect(page.getByRole("button", { name: "Publicar sem foto" })).toHaveCount(0);
  await page.locator('input[type="file"]:not([capture])').setInputFiles(selfie);
  await intervalo();
  await page.getByRole("button", { name: "Publicar no feed" }).click();
  await expect(page.getByText("Publicado no feed")).toBeVisible();

  const feed = await (await page.request.get("/api/feed", { headers })).json();
  expect(feed.itens.map((item: { tipoPublicacao: string }) => item.tipoPublicacao)).toEqual(["foto", "drink", "agua", "foto"]);
  expect(feed.totalFotos).toBe(3);
  expect(feed.itens.find((item: { tipoPublicacao: string }) => item.tipoPublicacao === "agua"))
    .toMatchObject({ texto: "Pausa para hidratar", foto: null });
  const perfil = await (await page.request.get("/api/eu", { headers })).json();
  expect(perfil).toMatchObject({ copos: 0, litros: 0, posicao: 1, ultimoCopo: ultimoCopo.ultimoCopo });
  const painelDepois = await (await page.request.get("/api/dashboard")).json();
  expect(painelDepois.ranking[0]).toMatchObject({ bebidas: 1, drinks: 1, copos: 0, litros: 0 });
  expect(painelDepois.areas[0]).toMatchObject({ bebidas: 1, copos: 0, litros: 0, mediaBebidasPorPessoa: 1 });
  expect(painelDepois.kpis).toMatchObject({
    copos: painelAntes.kpis.copos,
    litros: painelAntes.kpis.litros,
    estoqueRestanteL: painelAntes.kpis.estoqueRestanteL,
  });

  const fotoAvulsa = feed.itens.find((item: { foto: string }) => item.foto === fotoPublicada);
  const apagada = await page.request.post("/api/admin", { headers: admin, data: { acao: "apagarMensagem", id: fotoAvulsa.id } });
  expect(await apagada.json()).toMatchObject({ ok: true });
  expect((await page.request.get(fotoPublicada)).status()).toBe(404);
});

test("rascunhos de foto sobrevivem à navegação e saem após publicar ou descartar", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.request.get(convite);
  const { token } = await (await page.request.post("/api/participantes", {
    data: { nome: "Pessoa do rascunho", area: "Marketing" },
  })).json();
  await page.addInitScript((valor) => localStorage.setItem("dashboard-alcoolico:token", valor), token);

  await page.goto("/copo");
  await page.getByText("Drink", { exact: true }).click();
  await page.locator('input[type="file"]:not([capture])').setInputFiles(selfie);
  await expect(page.getByText("Rascunho salvo neste aparelho.")).toBeVisible();
  await page.getByRole("button", { name: "Adicionar legenda" }).click();
  const legenda = page.getByRole("dialog", { name: "Legenda do registro" });
  await legenda.getByRole("textbox").fill("Receita da festa");
  await legenda.getByRole("button", { name: "Concluir" }).click();
  await page.goto("/inicio");
  await page.goto("/copo");
  await expect(page.getByRole("radio", { name: "Drink" })).toBeChecked();
  await expect(page.getByRole("button", { name: "Editar legenda" })).toBeVisible();
  await page.getByRole("button", { name: "Publicar no feed" }).click();
  await expect(page.getByText("Publicado no feed")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Anexar imagem" })).toBeEnabled();
  await expect(page.getByText("Rascunho salvo neste aparelho.")).toHaveCount(0);

  await page.goto("/feed");
  const anexo = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Adicionar foto" }).click();
  await (await anexo).setFiles(selfie);
  await expect(page.getByText("Rascunho salvo neste aparelho.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("img", { name: "Prévia da foto para o feed" })).toBeVisible();
  await page.getByRole("button", { name: "Remover foto" }).click();
  await expect(page.getByRole("img", { name: "Prévia da foto para o feed" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "Adicionar foto" })).toBeEnabled();

  const feed = await (await page.request.get("/api/feed")).json();
  expect(feed.itens).toHaveLength(1);
  expect(feed.itens[0]).toMatchObject({ tipoPublicacao: "drink", texto: "Receita da festa" });
});

test("minhas fotos permite corrigir o tipo mantendo foto, horário, comentários e reações", async ({ page }) => {
  await page.request.get(convite);
  const buffer = await sharp(selfie).jpeg().toBuffer();
  async function criarPessoa(nome: string) {
    const { token } = await (await page.request.post("/api/participantes", {
      data: { nome, area: "Marketing" },
    })).json();
    const headers = { "x-token": token };
    const resposta = await page.request.post("/api/feed/mensagens", {
      headers, multipart: { tipo: "foto", texto: nome, foto: { name: "foto.jpg", mimeType: "image/jpeg", buffer } },
    });
    expect(resposta.ok(), await resposta.text()).toBeTruthy();
    const { mensagem } = await resposta.json();
    return { token, headers, mensagem };
  }
  const autora = await criarPessoa("Autora da foto");
  const outra = await criarPessoa("Outra pessoa");
  const { id, foto, criadoEm } = autora.mensagem;
  expect((await page.request.patch("/api/eu", { headers: outra.headers, data: { id, tipo: "chopp" } })).status()).toBe(404);
  expect((await page.request.post("/api/feed/reacoes", {
    headers: outra.headers, data: { alvoTipo: "mensagem", alvoId: id, emoji: "saude" },
  })).ok()).toBeTruthy();
  const { token: tokenComentario } = await (await page.request.post("/api/participantes", {
    data: { nome: "Pessoa do comentário", area: "Marketing" },
  })).json();
  expect((await page.request.post("/api/feed/mensagens", {
    headers: { "x-token": tokenComentario }, data: { mensagemId: id, texto: "Comentário preservado" },
  })).ok()).toBeTruthy();

  await page.addInitScript((valor) => localStorage.setItem("dashboard-alcoolico:token", valor), autora.token);
  await page.goto("/perfil");
  const galeria = page.getByRole("region", { name: "Minhas fotos" }).first();
  await expect(galeria.getByRole("button", { name: /Abrir foto/ })).toHaveCount(1);
  await galeria.getByRole("button", { name: "Abrir foto 1, Só foto" }).click();
  const editor = page.getByRole("dialog");
  for (const [tipo, copos, drinks, aguas] of [["drink", 0, 1, 0], ["chopp", 1, 0, 0], ["agua", 0, 0, 1]] as const) {
    await editor.getByLabel("Tipo de registro").selectOption(tipo);
    const envio = page.waitForResponse((r) => r.url().endsWith("/api/eu") && r.request().method() === "PATCH");
    await editor.getByRole("button", { name: "Salvar tipo" }).click();
    const resultado = await envio;
    expect(resultado.ok()).toBeTruthy();
    expect(await resultado.json()).toMatchObject({ copos, resumo: { drinks, aguas, fotos: 1 }, fotosPublicadas: [{ id, foto, criadoEm, tipo }] });
    await expect(editor.getByRole("status")).toHaveText("Tipo atualizado.");
    const feed = await (await page.request.get("/api/feed")).json();
    expect(feed.itens.find((item: { id: string }) => item.id === id)).toMatchObject({
      id, foto, criadoEm, tipo: tipo === "chopp" ? "copo" : "mensagem",
      contagens: { saude: 1 }, comentarios: [{ texto: "Comentário preservado" }],
    });
  }
});

test("sessão admin permite moderar recados sem precisar participar da festa", async ({ page, request }) => {
  await request.get(convite);
  const { token } = await (await request.post("/api/participantes", {
    data: { nome: "Pessoa do Feed", area: "Marketing" },
  })).json();
  const headers = { "x-token": token };
  const { mensagem } = await (await request.post("/api/feed/mensagens", {
    headers, data: { texto: "Recado de moderação" },
  })).json();
  expect((await page.request.post("/api/admin", { data: { acao: "apagarMensagem", id: mensagem.id } })).status()).toBe(401);
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto("/");
  await page.getByRole("link", { name: "Acesso da organização" }).click();
  await page.getByLabel("Senha de administração").fill("senha-errada");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByText("Senha incorreta.")).toBeVisible();
  await page.getByLabel("Senha de administração").fill("admin-e2e");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByText("Recado de moderação")).toBeVisible();
  const cookie = (await page.context().cookies()).find((c) => c.name === "chopp_bi_admin");
  expect(cookie?.httpOnly).toBe(true);
  expect(await page.evaluate(() => sessionStorage.getItem("dashboard-alcoolico:admin"))).toBeNull();
  await page.reload();
  await page.getByRole("button", { name: /Apagar recado de Pessoa do Feed/ }).click();
  const dialogo = page.getByRole("alertdialog", { name: "Apagar esta mensagem?" });
  await dialogo.getByRole("button", { name: "Apagar", exact: true }).click();
  await expect(page.getByText("Mensagem removida do feed.")).toBeVisible();
  const feed = await (await request.get("/api/feed", { headers })).json();
  expect(feed.itens).toHaveLength(0);
  await page.getByRole("button", { name: "Sair da administração" }).click();
  await expect(page.getByLabel("Senha de administração")).toBeVisible();
  expect((await page.request.post("/api/admin", { data: { acao: "listar" } })).status()).toBe(401);
});

test("acesso da organização fica vinculado ao ID do perfil cadastrado", async ({ page, browser, baseURL }, info) => {
  const servidor = Array.isArray(info.config.webServer) ? info.config.webServer[0] : info.config.webServer;
  const dir = path.resolve(servidor?.env?.CHOPP_DATA_DIR ?? ".");
  if (path.dirname(dir) !== path.resolve(tmpdir()) || !/^chopp-bi-e2e-[0-9a-f-]{36}$/.test(path.basename(dir))) {
    throw new Error("A conta administrativa do teste exige o banco temporário.");
  }
  const arquivo = path.join(dir, "db.json");
  const dados = JSON.parse(await readFile(arquivo, "utf8"));
  const tokenAdmin = randomBytes(24).toString("base64url");
  const tokenRosa = randomBytes(24).toString("base64url");
  const criadoEm = new Date().toISOString();
  dados.participantes.push(
    { id: "00000000-0000-4000-8000-000000000001", nome: "Org Teste", area: "Teste", token: tokenAdmin, criadoEm },
    { id: "00000000-0000-4000-8000-000000000002", nome: "Org Dois", area: "Organização", token: tokenRosa, criadoEm },
  );
  await writeFile(arquivo, JSON.stringify(dados));

  await page.goto(convite);
  const comum = await page.request.post("/api/participantes", { data: { nome: "Org Teste", area: "Economia" } });
  const { token } = await comum.json();
  const sessaoEvento = (await page.context().cookies()).filter((cookie) => cookie.name === "chopp_bi_evento");
  function cookiePerfil(valor: string) {
    return { name: "chopp_bi_token", value: valor, url: baseURL! };
  }
  const acao = (nome: string) => page.request.post("/api/admin", { data: { acao: nome } });
  await page.context().addCookies([cookiePerfil(token)]);
  await page.goto("/perfil");
  await expect(page.getByRole("button", { name: "Editar perfil" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Administração", exact: true })).toHaveCount(0);
  expect((await acao("entrarPerfil")).status()).toBe(403);
  for (const area of ["Vendas", "Tecnologia"]) {
    const homonimo = await page.request.post("/api/participantes", { data: { nome: "Ana Teste", area } });
    const { token: tokenComum } = await homonimo.json();
    await page.context().addCookies([cookiePerfil(tokenComum)]);
    expect((await acao("entrarPerfil")).status()).toBe(403);
  }

  for (const valor of [tokenAdmin, tokenRosa]) {
    const organizador = await browser.newPage({ baseURL, reducedMotion: "reduce", serviceWorkers: info.project.use.serviceWorkers });
    try {
      await organizador.context().addCookies([...sessaoEvento, cookiePerfil(valor)]);
      await organizador.goto("/perfil");
      const listar = () => organizador.request.post("/api/admin", { data: { acao: "listar" } });
      expect((await listar()).status()).toBe(401);
      await organizador.getByRole("button", { name: "Administração", exact: true }).click();
      await expect(organizador).toHaveURL(/\/admin$/);
      await expect(organizador.getByRole("button", { name: "Zerar registros", exact: true })).toBeVisible();
      const cookie = (await organizador.context().cookies()).find((item) => item.name === "chopp_bi_admin");
      expect(cookie?.httpOnly).toBe(true);
      await organizador.context().addCookies([cookiePerfil(token)]);
      expect((await listar()).status()).toBe(401);
      await organizador.context().addCookies([cookiePerfil(valor)]);
      await organizador.getByRole("button", { name: "Sair da administração" }).click();
      await expect(organizador.getByLabel("Senha de administração")).toBeVisible();
      expect((await listar()).status()).toBe(401);
    } finally {
      await organizador.close();
    }
  }
});

test("admin exclui um perfil de teste e zera registros mantendo os demais acessos", async ({ page, request }) => {
  await request.get(convite);
  async function cadastrar(nome: string) {
    const { token } = await (await request.post("/api/participantes", { data: { nome, area: "Marketing" } })).json();
    const headers = { "x-token": token };
    const resposta = await request.post("/api/copos", {
      headers,
      multipart: { foto: { name: "selfie.jpg", mimeType: "image/jpeg", buffer: jpegMinimo } },
    });
    expect(resposta.ok()).toBeTruthy();
    const { copo } = await resposta.json();
    return { headers, foto: `/api/fotos/${copo.foto}` };
  }
  const teste = await cadastrar("Conta de teste");
  const real = await cadastrar("Pessoa da festa");
  const fotoPerfil = await request.patch("/api/eu", {
    headers: real.headers,
    multipart: {
      nome: "Pessoa da festa", area: "Marketing",
      foto: { name: "perfil.jpg", mimeType: "image/jpeg", buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) },
    },
  });
  expect(fotoPerfil.ok()).toBeTruthy();
  const { participante } = await fotoPerfil.json();
  expect((await request.post("/api/feed/mensagens", { headers: real.headers, data: { texto: "Preparando a festa" } })).ok()).toBeTruthy();
  expect((await request.post("/api/admin", { headers: admin, data: { acao: "liberarReserva" } })).ok()).toBeTruthy();
  expect((await request.post("/api/admin", { headers: admin, data: { acao: "zerarRegistros" } })).status()).toBe(400);

  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto("/admin");
  await page.getByLabel("Senha de administração").fill("admin-e2e");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.getByText("Perfis cadastrados (2)", { exact: true }).click();
  await page.getByRole("button", { name: "Excluir perfil de Conta de teste (Marketing)" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Apagar", exact: true }).click();
  await expect(page.getByText("Perfil de Conta de teste excluído.")).toBeVisible();
  expect((await request.get("/api/eu", { headers: teste.headers })).status()).toBe(404);
  expect((await request.get(teste.foto)).status()).toBe(404);
  expect((await request.get(real.foto)).ok()).toBeTruthy();

  await page.getByRole("button", { name: "Zerar registros", exact: true }).click();
  const dialogo = page.getByRole("alertdialog", { name: "Zerar os registros?" });
  const zerar = dialogo.getByRole("button", { name: "Zerar", exact: true });
  await expect(zerar).toBeDisabled();
  await dialogo.getByLabel("Digite ZERAR REGISTROS para confirmar").fill("ZERAR REGISTROS");
  await zerar.click();
  await expect(page.getByText("Registros zerados. Os perfis continuam ativos.")).toBeVisible();
  await expect(page.getByText("Perfis cadastrados (1)", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Liberar 30 L" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect((await (await request.get("/api/eu", { headers: real.headers })).json()).copos).toBe(0);
  expect((await (await request.get("/api/feed", { headers: real.headers })).json()).itens).toHaveLength(0);
  expect((await request.get(real.foto)).status()).toBe(404);
  expect((await request.get(participante.fotoPerfil)).ok()).toBeTruthy();
});

test("encerrar a festa libera a retrospectiva, congela os registros e define o destino do aviso", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto(convite);
  const req = page.request;
  expect((await req.get("/api/retrospectiva")).status()).toBe(409);
  expect((await req.get("/api/retrospectiva?previa=1")).status()).toBe(401);

  const fotos = await Promise.all(["Pessoa do começo", "Pessoa da festa", "Foto moderada"].map(async (nome) => {
    const cadastro = await req.post("/api/participantes", { data: { nome, area: "Vendas" } });
    const { token } = await cadastro.json();
    return { token, nome };
  }));
  const imagem = await sharp(selfie).jpeg().toBuffer();
  const enviadas: { id: string; token: string; nome: string }[] = [];
  for (const { token, nome } of fotos) {
    const resultado = await req.post("/api/copos", {
      headers: { "x-token": token },
      multipart: { foto: { name: "selfie.jpg", mimeType: "image/jpeg", buffer: imagem } },
    });
    expect(resultado.ok()).toBeTruthy();
    const { copo } = await resultado.json();
    enviadas.push({ id: copo.id, token, nome });
  }
  const ultima = enviadas[2];
  expect((await req.post("/api/admin", { headers: admin, data: { acao: "corrigirCopo", id: ultima.id, fotoOculta: true } })).ok()).toBeTruthy();
  expect((await req.post("/api/admin", { data: { acao: "encerrarFesta", confirmacao: "ENCERRAR FESTA" } })).status()).toBe(401);

  await page.goto("/admin");
  await page.getByLabel("Senha de administração").fill("admin-e2e");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.getByRole("link", { name: "Ver prévia", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/retrospectiva$/);
  await expect(page.getByText("Prévia administrativa", { exact: true })).toBeVisible();
  const previa = await req.get("/api/retrospectiva?previa=1");
  expect(previa.headers()["cache-control"]).toBe("no-store");
  const previaDados = await previa.json();
  expect(previaDados.encerradaEm).toBeNull();
  expect(previaDados.fotos.map((foto: { id: string }) => foto.id)).toEqual(enviadas.slice(0, 2).map(({ id }) => id));
  await page.getByRole("button", { name: "Próximo slide" }).click();
  await expect(page.getByRole("img", { name: "Selfie de Pessoa do começo" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Selfie de Foto moderada" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect((await req.get("/api/retrospectiva")).status()).toBe(409);
  await page.getByRole("link", { name: "Administração", exact: true }).click();
  await page.getByRole("button", { name: "Encerrar festa" }).click();
  const dialogo = page.getByRole("alertdialog", { name: "Encerrar a festa?" });
  const encerrar = dialogo.getByRole("button", { name: "Encerrar festa" });
  await expect(encerrar).toBeDisabled();
  await dialogo.getByLabel("Digite ENCERRAR FESTA para confirmar").fill("ENCERRAR FESTA");
  await encerrar.click();
  await expect(page.getByText(/Retrospectiva disponível/)).toBeVisible();
  const repetido = await req.post("/api/admin", { headers: admin, data: { acao: "encerrarFesta", confirmacao: "ENCERRAR FESTA" } });
  expect((await repetido.json()).envio).toBeNull();

  const headers = { "x-token": fotos[0].token };
  expect((await req.post("/api/copos", { headers, multipart: { foto: { name: "selfie.jpg", mimeType: "image/jpeg", buffer: imagem } } })).status()).toBe(423);
  expect((await req.post("/api/feed/mensagens", { headers, data: { texto: "Outro recado" } })).status()).toBe(423);
  expect((await req.post("/api/feed/reacoes", { headers, data: { alvoTipo: "copo", alvoId: enviadas[0].id, emoji: "saude" } })).status()).toBe(423);
  expect((await req.post("/api/participantes", { data: { nome: "Visitante depois da festa", area: "Vendas" } })).status()).toBe(423);

  const retrospectiva = await (await req.get("/api/retrospectiva")).json();
  expect(retrospectiva.resumo.copos).toBe(3);
  expect(retrospectiva.fotos.map((foto: { id: string }) => foto.id)).toEqual(enviadas.slice(0, 2).map(({ id }) => id));
  await page.getByRole("link", { name: "Abrir retrospectiva" }).click();
  await expect(page.getByRole("heading", { name: "Da primeira rodada aos créditos" })).toBeVisible();
  await page.getByRole("button", { name: "Próximo slide" }).click();
  await expect(page.getByRole("img", { name: "Selfie de Pessoa do começo" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Selfie de Foto moderada" })).toHaveCount(0);
  await page.getByRole("button", { name: "Próximo slide" }).click();
  await expect(page.getByRole("heading", { name: "O álbum da festa" })).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("heading", { name: "Pódio da festa" })).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("heading", { name: "Valeu pela festa!" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: "Ver retrospectiva", exact: true })).toBeVisible();
  await page.evaluate((token) => localStorage.setItem("dashboard-alcoolico:token", token), fotos[0].token);
  await page.goto("/copo");
  await expect(page.getByRole("link", { name: "Ver retrospectiva", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Tirar selfie", exact: true })).toHaveCount(0);
  await page.goto("/feed");
  await expect(page.getByRole("link", { name: "Ver retrospectiva", exact: true })).toBeVisible();
  await expect(page.getByRole("form", { name: "Enviar mensagem no feed" })).toHaveCount(0);

  let abrirUrl: string | undefined;
  let destinoNotificacao: string | undefined;
  const eventos = new Map<string, (evento: object) => void>();
  runInNewContext(await readFile("public/notificacoes.js", "utf8"), {
    self: {
      location: { origin: "https://chopp.example" },
      addEventListener: (nome: string, fn: (evento: object) => void) => eventos.set(nome, fn),
      registration: { showNotification: async (_titulo: string, entrada: { data: { destino: string } }) => { destinoNotificacao = entrada.data.destino; } },
      clients: { matchAll: async () => [], openWindow: async (url: string) => { abrirUrl = url; } },
    },
    URL,
  });
  let resultado: Promise<unknown> | undefined;
  const waitUntil = (operacao: Promise<unknown>) => { resultado = operacao; };
  eventos.get("push")?.({ data: { json: () => ({ destino: "/retrospectiva" }) }, waitUntil });
  await resultado;
  expect(destinoNotificacao).toBe("/retrospectiva");
  eventos.get("notificationclick")?.({ notification: { close() {}, data: { destino: destinoNotificacao } }, waitUntil });
  await resultado;
  expect(abrirUrl).toBe("https://chopp.example/retrospectiva");
});

test("admin corrige volume e visibilidade da selfie e a previsão espera amostra suficiente", async ({ page, request }) => {
  await request.get(convite);
  const painel = async () => (await request.get("/api/dashboard")).json();
  const registrar = async (numero: number) => {
    const { token } = await (await request.post("/api/participantes", {
      data: { nome: `Pessoa ${numero}`, area: "Marketing" },
    })).json();
    const resposta = await request.post("/api/copos", {
      headers: { "x-token": token },
      multipart: { foto: { name: "selfie.jpg", mimeType: "image/jpeg", buffer: jpegMinimo } },
    });
    expect(resposta.ok(), await resposta.text()).toBeTruthy();
    const { copo } = await resposta.json();
    return { token, copo };
  };

  const primeiro = await registrar(1);
  const foto = `/api/fotos/${primeiro.copo.foto}`;
  for (const numero of [2, 3, 4]) await registrar(numero);
  expect((await painel()).kpis).toMatchObject({ registrosNaJanela: 4, fimPrevisto: null });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(convite);
  await page.goto("/dashboard");
  const estoqueMobile = page.getByRole("region", { name: "Estoque de chopp", exact: true });
  // Sem amostra mínima, o card mostra só o estoque: nada de aviso de status nem previsão.
  await expect(estoqueMobile.getByText("de 50 L")).toBeVisible();
  await expect(estoqueMobile.getByText(/Nesse ritmo|Calculando|registros em/)).toHaveCount(0);
  await registrar(5);
  const comPrevisao = (await painel()).kpis;
  expect(comPrevisao.registrosNaJanela).toBe(5);
  expect(comPrevisao.fimPrevisto).toBeTruthy();

  expect((await request.post("/api/admin", {
    data: { acao: "corrigirCopo", id: primeiro.copo.id, volumeMl: 450 },
  })).status()).toBe(401);
  await page.goto("/admin");
  await page.getByLabel("Senha de administração").fill("admin-e2e");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  const corrigir = page.getByRole("button", { name: "Corrigir copo de Pessoa 1 (Marketing)", exact: true });
  await corrigir.click();
  const dialogo = page.getByRole("dialog", { name: "Corrigir registro" });
  await dialogo.getByLabel("Volume deste copo (ml)").fill("450");
  await dialogo.getByRole("checkbox", { name: "Ocultar selfie no painel, feed e linha do tempo" }).click();
  await dialogo.getByRole("button", { name: "Salvar correção" }).click();
  await expect(page.getByText("Registro corrigido.")).toBeVisible();
  await expect(page.getByText("Selfie oculta")).toBeVisible();
  const depois = await painel();
  expect(depois.kpis.copos).toBe(5);
  expect(depois.kpis.litros).toBeCloseTo(1.65);
  expect(depois.kpis.estoqueRestanteL).toBeCloseTo(48.35);
  expect(Date.parse(depois.kpis.fimPrevisto)).toBeLessThan(Date.parse(comPrevisao.fimPrevisto));
  expect(depois.ranking.find((p: { id: string }) => p.id === primeiro.copo.participanteId).selfie).toBeNull();
  const feed = await (await request.get("/api/feed")).json();
  expect(feed.itens.find((item: { id: string }) => item.id === primeiro.copo.id)).toMatchObject({ foto: null, avatar: null });
  const evolucao = await (await request.get("/api/linha-do-tempo")).json();
  expect(evolucao.some((p: { id: string }) => p.id === primeiro.copo.participanteId)).toBe(false);
  const perfil = await (await request.get("/api/eu", { headers: { "x-token": primeiro.token } })).json();
  expect(perfil).toMatchObject({ copos: 1, fotos: [] });
  expect((await request.get(foto)).status()).toBe(404);
  expect((await request.get(`${foto}?tamanho=avatar`)).status()).toBe(404);
  expect((await request.get(`${foto}?tamanho=feed`)).status()).toBe(404);
  expect((await page.request.get(foto)).status()).toBe(200);

  await corrigir.click();
  await expect(dialogo.getByLabel("Volume deste copo (ml)")).toHaveValue("450");
  await dialogo.getByRole("checkbox", { name: "Ocultar selfie no painel, feed e linha do tempo" }).click();
  await dialogo.getByRole("button", { name: "Salvar correção" }).click();
  await expect(page.getByText("Registro corrigido.")).toBeVisible();
  expect((await request.get(foto)).status()).toBe(200);
});

test("previsão usa o horário da festa e compara o estoque com o encerramento", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, timezoneId: "America/Los_Angeles", viewport: { width: 390, height: 844 } });
  let esgotamento = "2027-12-11T21:00:00Z";
  try {
    await page.route("**/api/dashboard", async (route) => {
      const resposta = await route.fetch();
      const dados = await resposta.json();
      await route.fulfill({
        json: {
          ...dados,
          agora: "2027-12-11T18:00:00Z",
          serie: [
            { t: "2027-12-10T19:00:00Z", copos: 1, acumulado: 1, litros: 0.3 },
            { t: "2027-12-11T17:00:00Z", copos: 1, acumulado: 2, litros: 0.6 },
          ],
          kpis: { ...dados.kpis, estoqueRestanteL: 20, registrosNaJanela: 5, fimPrevisto: esgotamento },
        },
      });
    });
    await page.goto(convite);
    await page.goto("/dashboard");
    const cabecalho = await page.locator("main > header").boundingBox();
    // Área de toque de 44 px, espaçamento de 8 px e borda de 1 px.
    expect(cabecalho?.height).toBeLessThanOrEqual(53);
    const estoqueMobile = page.getByRole("region", { name: "Estoque de chopp", exact: true });
    // Quando o estoque passa do encerramento, o forecast avisa que dura até o fim.
    await expect(estoqueMobile.getByText("Nesse ritmo, o chopp dura até o fim da festa (18h)")).toBeVisible();

    esgotamento = "2027-12-11T19:30:00Z";
    await page.reload();
    await expect(estoqueMobile.getByText(/Nesse ritmo, o chopp acaba às 16:30/)).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 860 });
    const estoqueDesktop = page.getByRole("region", { name: "Estoque de chopp", exact: true });
    await expect(estoqueDesktop.getByText("16:30", { exact: true })).toBeVisible();
    const consumo = page.getByRole("region", { name: "Consumo acumulado" });
    await consumo.scrollIntoViewIfNeeded();
    await expect(consumo.getByText(/^10\/12 \d\d:\d\d$/).first()).toBeVisible();
    await expect(consumo.getByText("11/12 14:00", { exact: true })).toBeVisible();
  } finally {
    await page.close();
  }
});

test("a mesma selfie retorna o mesmo registro, bloqueia duplicatas e mantém o volume salvo", async ({ request, playwright, baseURL }) => {
  const visitante = await playwright.request.newContext({ baseURL });
  try {
    expect((await visitante.get("/api/dashboard")).status()).toBe(403);
    expect((await visitante.get("/api/feed")).status()).toBe(403);
    const entrada = await request.get(convite, { maxRedirects: 0 });
    expect(entrada.status()).toBe(303);
    expect(entrada.headers()["set-cookie"]).toContain("HttpOnly");
    const cadastro = { nome: "Bia Teste", area: "Tecnologia" };
    const cabecalhoCadastro = { "x-envio-id": randomBytes(16).toString("hex") };
    const novos = await Promise.all([
      request.post("/api/participantes", { data: cadastro, headers: cabecalhoCadastro }),
      request.post("/api/participantes", { data: cadastro, headers: cabecalhoCadastro }),
    ]);
    const [{ token }, cadastroRepetido] = await Promise.all(novos.map((r) => r.json()));
    expect(token).toBeTruthy();
    expect(cadastroRepetido.token).toBe(token);
    const retomada = await request.post("/api/participantes", { data: { ...cadastro, continuar: true } });
    expect(retomada.status()).toBe(409);
    expect((await retomada.json()).token).toBeUndefined();
    const recuperacaoAntiga = await request.post("/api/participantes", {
      data: { ...cadastro, acao: "recuperar", codigo: "CODIGO-ANTIGO" },
    });
    expect(recuperacaoAntiga.status()).toBe(410);
    expect((await recuperacaoAntiga.json()).token).toBeUndefined();

    const enviar = (id: string) => request.post("/api/copos", {
      headers: { "x-token": token, "x-envio-id": id },
      multipart: {
        nivel: "meio",
        foto: { name: "selfie.jpg", mimeType: "image/jpeg", buffer: jpegMinimo },
      },
    });
    const id = randomBytes(16).toString("hex");
    const [primeiro, repetido] = await Promise.all([enviar(id), enviar(id)]);
    expect(primeiro.ok()).toBeTruthy();
    expect(repetido.ok()).toBeTruthy();
    const { copo, total } = await primeiro.json();
    expect(total).toBe(1);
    expect(copo.volumeMl).toBe(300);
    expect((await repetido.json()).copo.id).toBe(copo.id);
    expect((await enviar(randomBytes(16).toString("hex"))).status()).toBe(429);
    expect((await visitante.get(`/api/fotos/${copo.foto}`)).status()).toBe(403);
    expect((await request.get(`/api/fotos/${copo.foto}`)).headers()["cache-control"]).toBe("private, max-age=31536000, immutable");
    expect((await request.get("/api/dashboard").then((resposta) => resposta.json())).kpis.litros).toBeCloseTo(0.3);

    await request.post("/api/admin", { headers: admin, data: { acao: "ajustes", copoMl: 400, estoqueLitros: 50 } });
    const estoqueAntes = await request.get("/api/dashboard").then((resposta) => resposta.json());
    for (let i = 0; i < 2; i++) {
      expect((await request.post("/api/admin", { headers: admin, data: { acao: "liberarReserva" } })).ok()).toBeTruthy();
    }
    const estoqueDepois = await request.get("/api/dashboard").then((resposta) => resposta.json());
    expect(estoqueAntes.kpis.estoqueLitros).toBe(50);
    expect(estoqueDepois.kpis.estoqueLitros).toBe(80);
    expect(estoqueDepois.kpis.estoqueRestanteL).toBeCloseTo(79.7);
    expect((await request.get("/api/eu", { headers: { "x-token": token } }).then((resposta) => resposta.json())).litros).toBeCloseTo(0.3);
  } finally {
    await visitante.dispose();
  }
});

test("navegação e ações de captura no celular", async ({ browser, baseURL }, info) => {
  const aparelho = info.project.name === "webkit" ? "iPhone SE (3rd gen)" : "Pixel 7";
  const contexto = await browser.newContext({ ...devices[aparelho], baseURL, reducedMotion: "reduce" });
  try {
    const page = await contexto.newPage();
    await page.goto(convite);
    const procurarCreditos = () => page.getByText(/Desenvolvido com <3 por/);
    await expect(procurarCreditos()).toContainText("M. Rosa e Lulu");
    await expect(page.getByRole("link", { name: "M. Rosa", exact: true })).toHaveAttribute("href", "https://github.com/math-rosa");
    await expect(page.getByRole("link", { name: "Lulu", exact: true })).toHaveAttribute("href", "https://github.com/LuizFAAlthoff");

    const cadastro = await page.request.post("/api/participantes", {
      data: { nome: "Participante Mobile", area: "Tecnologia" },
    });
    const { token } = await cadastro.json();
    expect(token).toBeTruthy();
    await page.addInitScript((chave) => localStorage.setItem("dashboard-alcoolico:token", chave), token);
    await page.goto("/copo");
    const rodape = page.getByRole("navigation", { name: "Navegação do aplicativo" });
    for (const aba of ["Início", "Painel", "Feed", "Registrar copo", "Linha do tempo"]) {
      await expect(rodape.getByRole("link", { name: aba, exact: true })).toBeVisible();
    }
    await expect(rodape.getByRole("link", { name: "Registrar copo", exact: true })).toHaveAttribute("aria-current", "page");

    await page.setViewportSize({ width: 320, height: 568 });
    const captura = page.getByRole("region", { name: "Adicione a selfie do copo" });
    const tirarFoto = captura.getByRole("button", { name: "Tirar selfie", exact: true });
    const anexarImagem = captura.getByRole("button", { name: "Anexar imagem", exact: true });
    await expect(tirarFoto).toBeInViewport({ ratio: 1 });
    await expect(anexarImagem).toBeInViewport({ ratio: 1 });
    const areaAnexar = (await anexarImagem.boundingBox())!;
    expect(areaAnexar.y + areaAnexar.height).toBeLessThan((await rodape.boundingBox())!.y);

    const camera = page.waitForEvent("filechooser");
    await tirarFoto.click();
    const entradaCamera = await camera;
    expect(await entradaCamera.element().getAttribute("capture")).toBe("user");
    await entradaCamera.setFiles([]);
    const galeria = page.waitForEvent("filechooser");
    await anexarImagem.click();
    const entradaGaleria = await galeria;
    expect(await entradaGaleria.element().getAttribute("capture")).toBeNull();
    await entradaGaleria.setFiles(selfie);
    const previa = page.getByRole("region", { name: "Prévia da selfie" });
    await expect(previa.getByRole("button", { name: "Tirar outra selfie", exact: true })).toBeVisible();
    await expect(previa.getByRole("button", { name: "Anexar outra imagem", exact: true })).toBeVisible();
    const registrar = previa.getByRole("button", { name: "Registrar copo", exact: true });
    await expect(previa.getByRole("textbox", { name: "Legenda para o feed (opcional)" })).toHaveCount(0);
    await previa.getByRole("button", { name: "Ampliar prévia da selfie", exact: true }).click();
    const fotoAmpliada = page.getByRole("dialog", { name: "Prévia da selfie" });
    await expect(fotoAmpliada.getByRole("img", { name: "Prévia ampliada da sua selfie" })).toBeVisible();
    await fotoAmpliada.getByRole("button", { name: "Fechar prévia" }).click();

    for (const [width, height] of [[320, 568], [360, 640], [430, 932], [667, 375]]) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => rodape.evaluate((elemento) => {
        const area = elemento.getBoundingClientRect();
        return area.top >= 0 && Math.abs(area.bottom - window.innerHeight) <= 2 &&
          document.documentElement.scrollWidth <= window.innerWidth;
      })).toBe(true);
      if (height < width) {
        await registrar.evaluate((elemento) => elemento.scrollIntoView({ block: "center" }));
      } else {
        await page.evaluate(() => window.scrollTo(0, 0));
        await expect(registrar).toBeInViewport({ ratio: 1 });
        expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(height + 1);
      }
      const botao = (await registrar.boundingBox())!;
      expect(botao.y + botao.height).toBeLessThan((await rodape.boundingBox())!.y);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await previa.getByRole("button", { name: "Adicionar legenda" }).click();
    const dialogoLegenda = page.getByRole("dialog", { name: "Legenda do registro" });
    await dialogoLegenda.getByRole("textbox", { name: "Legenda para o feed (opcional)" }).fill("Selfie mobile");
    await dialogoLegenda.getByRole("button", { name: "Concluir" }).click();
    await expect(previa.getByRole("button", { name: "Editar legenda" })).toBeVisible();
    await registrar.click();
    await expect(page.getByText("Copo registrado · ≈ 300 ml")).toBeVisible();
    await expect(captura.getByText(/Próximo registro em/)).toBeVisible();
    await rodape.getByRole("link", { name: "Feed", exact: true }).click();
    await page.getByRole("textbox", { name: "Mande um recado para a festa" }).fill("Recado mobile");
    await page.getByRole("button", { name: "Enviar", exact: true }).click();
    await expect(page.getByText("Recado mobile", { exact: true })).toBeVisible();
    await expect(page.getByText("Selfie mobile", { exact: true })).toBeVisible();
    await expect(page.getByRole("group", { name: "Filtrar feed" })).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.goto("/perfil");
    await expect(procurarCreditos()).toBeVisible();
  } finally {
    await contexto.close();
  }
});

test("edição do perfil preserva o histórico e atualiza equipe e avatar", async ({ page }) => {
  const area = "Economia";
  const nome = "Ana Perfil";
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto(convite);
  const cadastro = await page.request.post("/api/participantes", { data: { nome, area } });
  const { token, participante } = await cadastro.json();
  expect(token).toBeTruthy();
  await page.addInitScript((chave) => localStorage.setItem("dashboard-alcoolico:token", chave), token);
  await page.goto("/copo");
  await page.locator('input[capture="user"]').setInputFiles(selfie);
  await page.getByRole("button", { name: "Registrar copo", exact: true }).click();
  await expect(page.getByText("Copo registrado · ≈ 300 ml")).toBeVisible();
  await page.goto("/perfil");
  const headers = { "x-token": token };
  const consultarPerfil = async () => (await page.request.get("/api/eu", { headers })).json();
  const antes = await consultarPerfil();
  const existente = await page.request.post("/api/participantes", { data: { nome, area: "Vendas" } });
  expect(existente.ok()).toBeTruthy();

  await page.getByRole("button", { name: "Editar perfil" }).click();
  const modal = page.getByRole("dialog", { name: "Editar perfil" });
  const equipe = modal.getByLabel("Equipe ou área");
  await expect(equipe).toHaveText(area);
  await equipe.click();
  await page.getByRole("option", { name: "Vendas" }).click();
  const salvar = modal.getByRole("button", { name: "Salvar alterações" });
  await salvar.click();
  await expect(modal.getByText("Já existe um perfil com esse nome e equipe.")).toBeVisible();
  await expect(equipe).toHaveText("Vendas");

  await modal.getByLabel("Nome", { exact: true }).fill("Ana Rosa");
  await equipe.click();
  await page.getByRole("option", { name: "Financeiro" }).click();
  const seletor = page.waitForEvent("filechooser");
  await modal.getByRole("button", { name: "Enviar nova foto" }).click();
  await (await seletor).setFiles("tests/fixtures/selfie-2.png");
  await expect(modal.getByRole("button", { name: "Descartar seleção" })).toBeVisible();
  await salvar.click();
  await expect(page.getByText("Perfil atualizado.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Ana Rosa" })).toBeVisible();
  await expect(page.getByText("Financeiro", { exact: true })).toBeVisible();
  const depois = await consultarPerfil();
  const fotoPerfil = depois.participante.fotoPerfil;
  expect(depois.participante.id).toBe(participante.id);
  expect(depois.copos).toBe(antes.copos);
  expect(depois.fotos).toEqual(antes.fotos);
  expect(fotoPerfil).toMatch(/^\/api\/fotos\//);
  expect(fotoPerfil).not.toBe(antes.fotos[0]);
  expect((await page.request.get(fotoPerfil)).ok()).toBeTruthy();

  const painel = await (await page.request.get("/api/dashboard")).json();
  expect(painel.areas.find((a: { area: string }) => a.area === "Financeiro")?.copos).toBe(1);
  expect(painel.ranking.find((p: { id: string }) => p.id === participante.id)?.foto).toBe(fotoPerfil);
  const feed = await (await page.request.get("/api/feed", { headers })).json();
  expect(feed.itens[0]).toMatchObject({ nome: "Ana Rosa", area: "Financeiro", foto: antes.fotos[0], avatar: fotoPerfil });

  await page.goto("/dashboard");
  const retratoNoPodio = page.getByRole("region", { name: "Pódio da festa" }).locator('img[src$="?tamanho=avatar"]');
  await expect(retratoNoPodio).toHaveAttribute("src", `${fotoPerfil}?tamanho=avatar`);
  await page.goto("/perfil");

  await page.getByRole("button", { name: "Editar perfil" }).click();
  await modal.getByRole("button", { name: "Remover foto" }).click();
  await salvar.click();
  await expect(modal).toBeHidden();
  const semFoto = await consultarPerfil();
  expect(semFoto.participante.fotoPerfil).toBeNull();
  expect(semFoto.fotos).toEqual(antes.fotos);
  expect((await page.request.get(fotoPerfil)).status()).toBe(404);

  const { copoId, foto: selfieSalva } = antes.selfiesPerfil[0];
  const outroPerfil = await existente.json();
  const usarSelfie = (cabecalhos: { "x-token": string }, nomeAtual: string, areaAtual: string) =>
    page.request.patch("/api/eu", {
      headers: cabecalhos,
      multipart: { nome: nomeAtual, area: areaAtual, fotoPerfilCopoId: copoId },
    });
  expect((await usarSelfie({ "x-token": outroPerfil.token }, nome, "Vendas")).status()).toBe(404);

  await page.getByRole("button", { name: "Editar perfil" }).click();
  await modal.getByRole("button", { name: "Usar selfie enviada", exact: true }).click();
  const opcao = modal.getByRole("button", { name: /Usar selfie 1/ });
  await opcao.click();
  await expect(opcao).toHaveAttribute("aria-pressed", "true");
  await salvar.click();
  await expect(modal).toBeHidden();
  expect((await consultarPerfil()).participante).toMatchObject({ fotoPerfil: selfieSalva, fotoPerfilCopoId: copoId });

  const moderar = (fotoOculta: boolean) => page.request.post("/api/admin", {
    headers: admin, data: { acao: "corrigirCopo", id: copoId, fotoOculta },
  });
  expect((await moderar(true)).ok()).toBeTruthy();
  const oculto = await consultarPerfil();
  expect(oculto.participante.fotoPerfil).toBeNull();
  expect(oculto.selfiesPerfil).toHaveLength(0);
  expect((await usarSelfie(headers, "Ana Rosa", "Financeiro")).status()).toBe(404);
  expect((await moderar(false)).ok()).toBeTruthy();
  expect((await consultarPerfil()).participante.fotoPerfil).toBe(selfieSalva);

  const limpar = await page.request.post("/api/admin", {
    headers: admin, data: { acao: "zerarRegistros", confirmacao: "ZERAR REGISTROS" },
  });
  expect(limpar.ok()).toBeTruthy();
  const aposLimpeza = await consultarPerfil();
  expect(aposLimpeza.fotos).toHaveLength(0);
  expect(aposLimpeza.participante).toMatchObject({ fotoPerfil: selfieSalva, fotoPerfilCopoId: null });
  expect((await page.request.get(selfieSalva)).ok()).toBeTruthy();
});

test("painel sugere instalação no celular e respeita quem dispensa a sugestão", async ({ browser, request, baseURL }) => {
  await request.get(convite);
  const { token } = await (await request.post("/api/participantes", {
    data: { nome: "Pessoa no celular", area: "Vendas" },
  })).json();

  for (const aparelho of ["Pixel 7", "iPhone 13"]) {
    const contexto = await browser.newContext({ ...devices[aparelho], baseURL });
    try {
      const page = await contexto.newPage();
      await page.goto(convite);
      await page.evaluate((id) => localStorage.setItem("dashboard-alcoolico:token", id), token);
      let consultas = 0;
      page.on("request", (req) => {
        if (new URL(req.url()).pathname === "/api/notificacoes") consultas++;
      });

      await page.goto("/dashboard");
      const banner = page.getByRole("complementary", { name: "Acesso rápido no celular" });
      await expect(banner).toBeVisible();
      expect(consultas).toBe(0);
      await banner.getByRole("button", { name: "Configurar" }).click();

      if (aparelho === "iPhone 13") {
        await expect(banner.getByText("Adicionar à Tela de Início", { exact: true })).toBeVisible();
        await expect(banner.getByRole("button", { name: "Ativar notificações" })).toHaveCount(0);
        expect(consultas).toBe(0);
      } else {
        await expect(banner.getByText("Instalar app", { exact: true })).toBeVisible();
        await page.evaluate(() => {
          const pedido = new Event("beforeinstallprompt", { cancelable: true });
          Object.defineProperties(pedido, {
            prompt: { value: async () => { document.documentElement.dataset.instalacao = "pedida"; } },
            userChoice: { value: Promise.resolve({ outcome: "accepted" }) },
          });
          window.dispatchEvent(pedido);
        });
        await banner.getByRole("button", { name: "Instalar CHOPP BI" }).click();
        await expect(page.locator("html")).toHaveAttribute("data-instalacao", "pedida");
        await expect(banner.getByText("Avisos da festa", { exact: true })).toBeVisible();
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(devices[aparelho].viewport.width);
      await banner.getByRole("button", { name: "Agora não" }).click();
      await page.reload();
      await expect(banner).toHaveCount(0);
      await page.goto("/perfil");
      await expect(page.getByRole("region", { name: "Instalação do CHOPP BI" })).toBeVisible();
    } finally {
      await contexto.close();
    }
  }
});

test("participante pode ativar e desativar avisos neste navegador", async ({ page }) => {
  await page.goto(convite);
  const cadastro = await page.request.post("/api/participantes", { data: { nome: "Pessoa Notificada", area: "Vendas" } });
  const { token } = await cadastro.json();
  const endpoint = "https://fcm.googleapis.com/fcm/send/inscricao-e2e";
  await page.addInitScript(({ token, endpoint }) => {
    localStorage.setItem("dashboard-alcoolico:token", token);
    let inscrito = false;
    const inscricao = {
      endpoint,
      toJSON: () => ({ endpoint, keys: { p256dh: "A".repeat(87), auth: "B".repeat(22) } }),
      unsubscribe: async () => { inscrito = false; return true; },
    };
    Object.defineProperty(window, "PushManager", { configurable: true, value: class {} });
    Object.defineProperty(Notification, "requestPermission", { configurable: true, value: async () => "granted" });
    Object.defineProperty(ServiceWorkerRegistration.prototype, "pushManager", {
      configurable: true,
      get: () => ({
        getSubscription: async () => inscrito ? inscricao : null,
        subscribe: async () => { inscrito = true; return inscricao; },
      }),
    });
  }, { token, endpoint });
  await page.goto("/perfil");
  const ativar = page.getByRole("button", { name: "Ativar notificações", exact: true });
  const desativar = page.getByRole("button", { name: "Desativar notificações", exact: true });
  await expect(ativar).toBeVisible();
  expect(await page.evaluate(async () => Boolean(await navigator.serviceWorker.getRegistration()))).toBe(false);
  await ativar.click();
  await expect(desativar).toBeVisible();
  const estado = (id: string) => page.request.post("/api/notificacoes", {
    headers: { "x-token": id },
    data: { acao: "verificar", endpoint },
  });
  expect((await (await estado(token)).json()).ativa).toBe(true);

  const outro = await page.request.post("/api/participantes", { data: { nome: "Outro Participante", area: "Vendas" } });
  const { token: outroToken } = await outro.json();
  expect((await (await estado(outroToken)).json()).ativa).toBe(false);
  expect((await page.request.post("/api/notificacoes", {
    headers: { "x-token": token },
    data: { endpoint: "https://fcm.googleapis.com.example.org/fcm/send/inscricao-e2e" },
  })).status()).toBe(400);
  await desativar.click();
  await expect(ativar).toBeVisible();
  expect((await (await estado(token)).json()).ativa).toBe(false);
  const manifest = await page.request.get("/manifest.webmanifest");
  const app = await manifest.json();
  expect(app.display).toBe("standalone");
  const icone = app.icons.find((item: { sizes: string }) => item.sizes === "512x512");
  expect(await sharp(await (await page.request.get(icone.src)).body()).metadata()).toMatchObject({ width: 512, height: 512 });
  expect((await (await page.request.get("/api/saude")).json()).notificacoesConfiguradas).toBe(true);
});

test("dinâmicas: narração no feed, medalhas, perguntas temáticas e resumo da confra", async ({ page, request, baseURL }) => {
  await request.get(convite);
  expect((await request.post("/api/admin", { headers: admin, data: { acao: "ajustes", copoMl: 300, estoqueLitros: 1.2 } })).ok()).toBeTruthy();
  const foto = { name: "selfie.jpg", mimeType: "image/jpeg", buffer: jpegMinimo };
  const cadastrar = async (nome: string, area: string) =>
    (await (await request.post("/api/participantes", { data: { nome, area } })).json()).token as string;
  const registrar = async (token: string) => {
    const resposta = await request.post("/api/copos", { headers: { "x-token": token }, multipart: { foto } });
    expect(resposta.ok()).toBeTruthy();
    return (await resposta.json()).copo as { id: string };
  };

  const ana = await cadastrar("Ana Pioneira", "Vendas");
  // Vendas tem 2 pessoas e só Ana bebe (média 0,5): com 3 de 3, Marketing passa na média por pessoa.
  await cadastrar("Eva Vendas", "Vendas");
  const time = [await cadastrar("Bia Dados", "Marketing"), await cadastrar("Caio Dados", "Marketing"), await cadastrar("Duda Dados", "Marketing")];
  await registrar(ana);
  const copoBia = await registrar(time[0]);
  await registrar(time[1]);
  await registrar(time[2]);
  // Pódio cheio (Ana, Bia, Caio); o drink de Duda muda a liderança.
  expect((await request.post("/api/feed/mensagens", { headers: { "x-token": ana }, multipart: { tipo: "agua", texto: "Água!" } })).ok()).toBeTruthy();
  expect((await request.post("/api/feed/mensagens", { headers: { "x-token": time[0] }, data: { texto: "Bora, Dados!" } })).ok()).toBeTruthy();
  for (const quem of [time[2], time[1]]) {
    expect((await request.post("/api/feed/mensagens", { headers: { "x-token": quem }, multipart: { tipo: "drink", texto: "Caipirinha" } })).ok()).toBeTruthy();
  }
  expect((await request.post("/api/feed/reacoes", {
    headers: { "x-token": ana }, data: { alvoTipo: "copo", alvoId: copoBia.id, emoji: "saude" },
  })).ok()).toBeTruthy();

  const feed = await (await request.get("/api/feed")).json();
  const textos = feed.eventos.map((e: { texto: string }) => e.texto);
  expect(textos).toContain("Ana Pioneira abriu a torneira: primeiro copo da festa!");
  expect(textos).toContain("Virada no ranking: Marketing passou Vendas!");
  expect(textos).toContain("Duda Dados passou Ana Pioneira e assumiu a liderança!");
  expect(feed.eventos.find((e: { texto: string }) => e.texto.startsWith("Duda Dados")).tipo).toBe("podio");
  expect(textos).toEqual(expect.arrayContaining(["Metade do barril já foi!", "O barril secou! Obrigado por participarem do CHOPP BI."]));

  const painel = await (await request.get("/api/dashboard")).json();
  const idDe = (nome: string) => painel.ranking.find((p: { nome: string }) => p.nome === nome).id;
  expect(painel.social.medalhas[idDe("Ana Pioneira")]).toEqual(["pioneiro", "hidratado"]);
  expect(painel.social.medalhas[idDe("Bia Dados")]).toEqual(["influencer", "timeCompleto"]);
  expect(painel.social.medalhas[idDe("Duda Dados")]).toEqual(["timeCompleto", "saideira"]);
  expect(painel.social).toMatchObject({
    fotoMaisCurtida: { nome: "Bia Dados", total: 1 },
    maisHidratado: { nome: "Ana Pioneira", total: 1 },
    maisAtivoFeed: { nome: "Bia Dados", total: 1 },
  });
  // Empate em drinks: ordem alfabética.
  expect(painel.social.rankingDrinks.map(({ nome, total }: { nome: string; total: number }) => [nome, total]))
    .toEqual([["Caio Dados", 1], ["Duda Dados", 1]]);

  await page.context().addCookies([{ name: "chopp_bi_token", value: time[0], url: baseURL! }]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(convite);
  await page.goto("/feed");
  await expect(page.getByRole("article", { name: "Narração da festa" }).filter({ hasText: "Virada no ranking" })).toBeVisible();
  await page.goto("/dashboard");
  const perguntas = page.getByRole("region", { name: "Perguntas temáticas" });
  await expect(perguntas.getByText("Quem está mais hidratado?")).toBeVisible();
  await expect(perguntas.getByText("1 copo de água", { exact: true })).toBeVisible();
  await expect(perguntas.getByText("Quem mais tomou drinks?")).toBeVisible();
  await expect(perguntas.getByText("1 drink", { exact: true })).toBeVisible();
  await page.goto("/inicio");
  await expect(page.getByRole("status", { name: "Previsão do barril" })).toHaveText(/O barril secou!/);

  await page.goto("/perfil");
  const resumo = page.getByRole("region", { name: "Resumo da festa" });
  await expect(resumo.getByText("Influencer da Festa")).toBeVisible();
  await expect(resumo.getByText("Time Completo")).toBeVisible();
  await resumo.getByRole("button", { name: "Gerar meu resumo" }).click();
  await expect.poll(() => resumo.getByRole("img", { name: "Prévia do seu Resumo da festa" })
    .evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1080);
  await expect(resumo.getByRole("button", { name: "Baixar" })).toBeVisible();
  expect((await request.get("/api/eu/resumo")).status()).toBe(401);
});

test("missão relâmpago aparece no app e a TV abre o modo telão", async ({ page, request, baseURL }) => {
  await request.get(convite);
  const { token } = await (await request.post("/api/participantes", { data: { nome: "Pessoa da Missão", area: "Economia" } })).json();
  await page.context().addCookies([{ name: "chopp_bi_token", value: token, url: baseURL! }]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(convite);
  await page.goto("/inicio");
  await expect(page.getByRole("complementary", { name: "Missão relâmpago" })).toHaveCount(0);

  expect((await request.post("/api/admin", { headers: admin, data: { acao: "missao", texto: "x", minutos: 15 } })).status()).toBe(400);
  expect((await request.post("/api/admin", { data: { acao: "missao", texto: "Sem acesso", minutos: 15 } })).status()).toBe(401);
  expect((await request.post("/api/admin", {
    headers: admin, data: { acao: "missao", texto: "Selfie com alguém de outro time!", minutos: 15 },
  })).ok()).toBeTruthy();
  await page.reload();
  const banner = page.getByRole("complementary", { name: "Missão relâmpago" });
  await expect(banner).toContainText("Selfie com alguém de outro time!");
  await expect(banner).toContainText(/termina em 1[45] min/);
  await page.goto("/feed");
  await expect(banner).toBeVisible();
  await banner.getByRole("button", { name: "Dispensar missão" }).click();
  await expect(banner).toHaveCount(0);
  await page.goto("/dashboard");
  await expect(banner).toHaveCount(0);

  const tv = await page.context().newPage();
  try {
    await tv.setViewportSize({ width: 1920, height: 1080 });
    await tv.goto("/tv");
    await expect(tv).toHaveURL(/\/dashboard\?telao=1$/);
    await expect(tv.getByRole("group", { name: "Telas do telão" })).toBeVisible();
    await tv.getByRole("button", { name: "Sair do telão" }).click();
    await expect(tv).toHaveURL(/\/dashboard$/);
  } finally {
    await tv.close();
  }

  expect((await request.post("/api/admin", { headers: admin, data: { acao: "encerrarMissao" } })).ok()).toBeTruthy();
  expect(await (await request.get("/api/missao")).json()).toMatchObject({ missao: null });

  await page.goto("/admin");
  await page.getByLabel("Senha de administração").fill("admin-e2e");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  const cartao = page.getByRole("region", { name: "Missão relâmpago" });
  await cartao.getByRole("button", { name: "Rodada da água: registre um copo de água!" }).click();
  await cartao.getByLabel("Duração").selectOption("5");
  await cartao.getByRole("button", { name: "Lançar missão" }).click();
  await expect(page.getByText("Missão lançada por 5 min.")).toBeVisible();
  await expect(cartao.getByText(/No ar até/)).toBeVisible();
  expect((await (await request.get("/api/missao")).json()).missao).toMatchObject({ texto: "Rodada da água: registre um copo de água!" });
  await cartao.getByRole("button", { name: "Encerrar missão" }).click();
  await expect(page.getByText("Missão encerrada.")).toBeVisible();
});

test("recados e publicações aceitam comentários, com reagir e comentar na mesma linha", async ({ page, request, baseURL }) => {
  await request.get(convite);
  const cadastrar = async (nome: string) => (await (await request.post("/api/participantes", { data: { nome, area: "Vendas" } })).json()).token as string;
  const autora = await cadastrar("Iara Recado");
  const leitor = await cadastrar("Joca Comenta");
  const { mensagem: recado } = await (await request.post("/api/feed/mensagens", { headers: { "x-token": autora }, data: { texto: "Quem topa a foto do time?" } })).json();

  // Não existe resposta de comentário nem comentário com foto.
  const { mensagem: comentarioApi } = await (await request.post("/api/feed/mensagens", { headers: { "x-token": leitor }, data: { texto: "Eu!", mensagemId: recado.id } })).json();
  expect(comentarioApi.mensagemId).toBe(recado.id);
  await new Promise((resolve) => setTimeout(resolve, 3100));
  expect((await request.post("/api/feed/mensagens", { headers: { "x-token": leitor }, data: { texto: "Resposta", mensagemId: comentarioApi.id } })).status()).toBe(400);
  expect((await request.post("/api/feed/mensagens", { headers: { "x-token": leitor }, data: { texto: "x", mensagemId: "nao-existe" } })).status()).toBe(404);

  await page.context().addCookies([{ name: "chopp_bi_token", value: leitor, url: baseURL! }]);
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(convite);
  await page.goto("/feed");
  const card = page.locator('[data-slot="card"]').filter({ hasText: "Quem topa a foto do time?" });
  await expect(card.getByRole("list", { name: "Comentários" }).getByText("Eu!")).toBeVisible();

  // Reagir e Comentar ficam na mesma linha, sem estourar a largura do card.
  const reagir = card.getByRole("button", { name: "Reagir", exact: true });
  const comentar = card.getByRole("button", { name: "Comentar", exact: true });
  const [caixaReagir, caixaComentar] = [(await reagir.boundingBox())!, (await comentar.boundingBox())!];
  expect(Math.abs(caixaReagir.y - caixaComentar.y)).toBeLessThan(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

  await comentar.click();
  await card.getByRole("textbox", { name: "Comentar no recado de Iara Recado" }).fill("Bora!");
  await card.getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(card.getByText("Bora!")).toBeVisible();

  // A autora apaga o recado e os comentários vão junto.
  expect((await request.delete(`/api/feed/mensagens?id=${recado.id}`, { headers: { "x-token": autora } })).ok()).toBeTruthy();
  const feed = await (await request.get("/api/feed")).json();
  expect(JSON.stringify(feed)).not.toContain("Bora!");
  expect(feed.itens.some((item: { texto?: string }) => item.texto === "Eu!")).toBe(false);
  expect((await request.delete(`/api/feed/mensagens?id=${comentarioApi.id}`, { headers: { "x-token": leitor } })).status()).toBe(404);
});

test("participante exclui a própria selfie, recado e comentário, sem mexer no que é dos outros", async ({ page, request, baseURL }) => {
  await request.get(convite);
  const cadastrar = async (nome: string) => (await (await request.post("/api/participantes", { data: { nome, area: "Economia" } })).json()).token as string;
  const eu = await cadastrar("Gabi Exclui");
  const outro = await cadastrar("Hugo Outro");
  const foto = { name: "selfie.png", mimeType: "image/png", buffer: await readFile(selfie) };
  const { copo } = await (await request.post("/api/copos", { headers: { "x-token": eu }, multipart: { foto } })).json();
  const { mensagem: recado } = await (await request.post("/api/feed/mensagens", { headers: { "x-token": eu }, data: { texto: "Recado para apagar" } })).json();
  const { mensagem: doOutro } = await (await request.post("/api/feed/mensagens", { headers: { "x-token": outro }, data: { texto: "Recado do Hugo", copoId: copo.id } })).json();
  await new Promise((resolve) => setTimeout(resolve, 3100));
  expect((await request.post("/api/feed/mensagens", { headers: { "x-token": eu }, data: { texto: "Meu comentário", copoId: copo.id } })).ok()).toBeTruthy();

  expect((await request.delete(`/api/copos?id=${copo.id}`, { headers: { "x-token": outro } })).status()).toBe(403);
  expect((await request.delete(`/api/feed/mensagens?id=${doOutro.id}`, { headers: { "x-token": eu } })).status()).toBe(403);
  expect((await request.delete(`/api/feed/mensagens?id=${recado.id}`)).status()).toBe(401);

  await page.context().addCookies([{ name: "chopp_bi_token", value: eu, url: baseURL! }]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(convite);
  await page.goto("/feed");
  await expect(page.getByRole("button", { name: "Excluir meu recado" })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Excluir meu comentário" })).toHaveCount(1);

  await page.getByRole("button", { name: "Excluir meu recado" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Excluir" }).click();
  await expect(page.getByText("Recado para apagar")).toHaveCount(0);

  await page.getByRole("button", { name: "Excluir meu comentário" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Excluir" }).click();
  await expect(page.getByText("Meu comentário")).toHaveCount(0);
  await expect(page.getByText("Recado do Hugo")).toBeVisible();

  await page.getByRole("button", { name: "Excluir minha foto" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("O copo continua contando");
  await page.getByRole("alertdialog").getByRole("button", { name: "Excluir" }).click();
  await expect(page.getByRole("button", { name: /Ampliar selfie de Gabi Exclui/ })).toHaveCount(0);
  await expect(page.getByText("Registrou o 1º copo")).toBeVisible();

  expect((await request.get(`/api/fotos/${copo.foto}`)).status()).toBe(404);
  // Um arquivo que ficou para trás (ou em cache de outra instância) sem registro no banco não é servido.
  const dirFotos = path.join(process.env.CHOPP_E2E_DATA_DIR!, "fotos");
  await writeFile(path.join(dirFotos, copo.foto), jpegMinimo);
  const orfa = await request.get(`/api/fotos/${copo.foto}?tamanho=feed`);
  expect(orfa.status()).toBe(404);
  expect(orfa.headers()["cache-control"]).toBe("no-store");
  const perfil = await (await request.get("/api/eu", { headers: { "x-token": eu } })).json();
  expect(perfil).toMatchObject({ copos: 1, fotos: [] });
});

test("admin cria times que aparecem no cadastro e só remove time vazio", async ({ page, request }) => {
  const acao = (data: object) => request.post("/api/admin", { headers: admin, data });
  // Os times criados ficam nos ajustes (não somem com "apagar tudo"): limpa o que sobrou de outra execução.
  await acao({ acao: "removerEquipe", nome: "Marketing Digital" });
  expect((await acao({ acao: "criarEquipe", nome: "  Marketing   Digital " })).ok()).toBeTruthy();
  expect((await acao({ acao: "criarEquipe", nome: "marketing digital" })).status()).toBe(409);
  expect((await acao({ acao: "criarEquipe", nome: "tecnologia" })).status()).toBe(409);
  expect((await acao({ acao: "criarEquipe", nome: "x" })).status()).toBe(400);
  expect((await acao({ acao: "removerEquipe", nome: "Vendas" })).status()).toBe(400);
  expect((await request.post("/api/admin", { data: { acao: "criarEquipe", nome: "Sem acesso" } })).status()).toBe(401);

  await request.get(convite);
  const areas = await (await request.get("/api/areas")).json();
  expect(areas).toContain("Marketing Digital");
  expect(areas.at(-1)).toBe("Outro");

  // Cadastro pela tela, escolhendo o time novo.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(convite);
  await page.getByRole("textbox", { name: "Seu nome", exact: true }).fill("Mia Marketing");
  await page.getByRole("combobox", { name: "Área ou time" }).click();
  await page.getByRole("option", { name: "Marketing Digital" }).click();
  await page.getByRole("checkbox", { name: aceiteCadastro }).click();
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL(/\/copo$/);
  const painel = await (await request.get("/api/dashboard")).json();
  expect(painel.ranking.find((p: { nome: string }) => p.nome === "Mia Marketing").area).toBe("Marketing Digital");

  // Com alguém dentro, o time não sai; um time vazio sai.
  expect((await acao({ acao: "removerEquipe", nome: "Marketing Digital" })).status()).toBe(409);
  expect((await acao({ acao: "criarEquipe", nome: "Jurídico" })).ok()).toBeTruthy();
  const removido = await acao({ acao: "removerEquipe", nome: "juridico" });
  expect(removido.ok()).toBeTruthy();
  expect((await removido.json()).ajustes.equipesExtras).toEqual(["Marketing Digital"]);
});

test("feminino × masculino: palpite pelo nome, correção no admin e filtro do pódio no celular", async ({ page, request }) => {
  await request.get(convite);
  const foto = { name: "selfie.png", mimeType: "image/png", buffer: await readFile(selfie) };
  for (const nome of ["Lara Gênero", "Dani Gênero", "Otto Gênero"]) {
    const cadastro = await request.post("/api/participantes", { data: { nome, area: "Vendas" } });
    expect(cadastro.ok()).toBeTruthy();
    const { token } = await cadastro.json();
    expect((await request.post("/api/copos", { headers: { "x-token": token }, multipart: { foto, nivel: "super" } })).ok()).toBeTruthy();
  }
  const genero = async (nome: string) => {
    const painel = await (await request.get("/api/dashboard")).json();
    return painel.ranking.find((p: { nome: string }) => p.nome === nome);
  };
  // Todo copo vale 300 ml, mesmo se um app antigo mandar "super".
  expect((await genero("Lara Gênero")).litros).toBeCloseTo(0.3);
  expect((await genero("Lara Gênero")).genero).toBe("F");
  expect((await genero("Otto Gênero")).genero).toBe("M");
  const dani = await genero("Dani Gênero");
  expect(dani.genero).toBe("F");

  const acao = (data: object) => request.post("/api/admin", { headers: admin, data });
  expect((await acao({ acao: "definirGenero", id: dani.id, genero: "X" })).status()).toBe(400);
  expect((await request.post("/api/admin", { data: { acao: "definirGenero", id: dani.id, genero: "M" } })).status()).toBe(401);
  expect((await acao({ acao: "definirGenero", id: dani.id, genero: "M" })).ok()).toBeTruthy();
  expect((await genero("Dani Gênero")).genero).toBe("M");
  const painel = await (await request.get("/api/dashboard")).json();
  const feminino = painel.generos.find((g: { genero: string }) => g.genero === "F");
  expect(feminino.pessoas).toBe(painel.ranking.filter((p: { genero: string }) => p.genero === "F").length);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(convite);
  await page.goto("/dashboard");
  const podio = page.getByRole("region", { name: "Pódio da festa" });
  await podio.getByRole("button", { name: "Feminino" }).click();
  const podioFeminino = page.getByRole("region", { name: "Pódio feminino" });
  await expect(podioFeminino.getByRole("button", { name: "Feminino" })).toHaveAttribute("aria-pressed", "true");
  const expandir = podioFeminino.getByRole("button", { name: "Ver ranking completo" });
  if (await expandir.count()) await expandir.click();
  await expect(podioFeminino.getByText("Lara Gênero").first()).toBeVisible();
  await expect(podioFeminino.getByText("Otto Gênero")).toHaveCount(0);
  await expect(podioFeminino.getByText("Dani Gênero")).toHaveCount(0);
  const comparacao = page.getByRole("region", { name: "Feminino × Masculino" });
  await comparacao.scrollIntoViewIfNeeded();
  await expect(comparacao.getByText("copos por pessoa")).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
