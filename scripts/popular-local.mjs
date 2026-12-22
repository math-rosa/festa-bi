// Popula o banco LOCAL (.data/db.json e .data/fotos/) com dados fictícios para
// avaliar a interface. Nunca toca no Postgres nem no Blob: recusa rodar se houver
// credenciais de produção no ambiente ou em .env.local.
//
// Uso: node scripts/popular-local.mjs        (substitui os dados locais atuais)

import fs from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { randomUUID, randomBytes } from "node:crypto";
import sharp from "sharp";

const PERIGOSAS = ["DATABASE_URL", "POSTGRES_URL", "BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID"];
const envLocal = existsSync(".env.local") ? readFileSync(".env.local", "utf8") : "";
const configurada = PERIGOSAS.filter(
  (v) => process.env[v] || new RegExp(`^\\s*${v}\\s*=\\s*\\S`, "m").test(envLocal),
);
if (configurada.length) {
  console.error(`Abortado: ${configurada.join(", ")} configurada(s). Este script só popula o banco local.`);
  process.exit(1);
}

const dir = process.env.CHOPP_DATA_DIR ? path.resolve(process.env.CHOPP_DATA_DIR) : path.join(process.cwd(), ".data");
const dirSelfies = path.join(dir, "fotos", "selfies");

// Sorteio determinístico, para os dados saírem iguais a cada execução.
let semente = 42;
const rand = () => ((semente = (semente * 1664525 + 1013904223) % 4294967296) / 4294967296);
const escolher = (lista) => lista[Math.floor(rand() * lista.length)];

const PESSOAS = [
  ["Ana Beatriz", "Marketing"], ["Bruno Costa", "Marketing"], ["Carla Mendes", "Marketing"],
  ["Diego Ramos", "Operações"], ["Eduarda Lima", "Operações"], ["Felipe Souza", "Operações"],
  ["Gabriel Rocha", "Tecnologia"], ["Helena Duarte", "Tecnologia"], ["Igor Martins", "Vendas"],
  ["Juliana Alves", "Vendas"], ["Karina Teles", "Economia"], ["Leonardo Pires", "Economia"],
  ["Marina Castro", "Atendimento"], ["Nicolas Freitas", "Atendimento"], ["Olivia Prado", "Produto"],
  ["Paulo Henrique", "Financeiro"], ["Rafaela Nunes", "Financeiro"], ["Sérgio Bastos", "Outro"],
];
// Peso de consumo: quem bebe mais aparece mais (pódio com diferença visível).
const PESOS = [9, 4, 6, 2, 7, 11, 3, 5, 3, 4, 8, 2, 5, 3, 2, 4, 3, 6];

const CORES = [
  ["#f59e0b", "#7c2d12"], ["#22d3ee", "#1e3a8a"], ["#a78bfa", "#4c1d95"], ["#34d399", "#064e3b"],
  ["#f472b6", "#831843"], ["#fb923c", "#7f1d1d"], ["#60a5fa", "#1e293b"], ["#facc15", "#713f12"],
];

const LEGENDAS = [
  "Saúde, time!", "Primeira do dia", "KPI de hidratação batido", "Só mais uma", "Bora!",
  "Esse dashboard tá subindo", "Refresh no copo", "Meta do trimestre: atingida", "Gelada demais",
  "Quem paga a próxima?", "ETL: Extrair, Tomar, Levantar", "Outlier detectado", null, null, null, null,
];
const MENSAGENS = [
  "Alguém viu o pessoal do Comercial? Já estão em primeiro 😂",
  "O gráfico acumulado tá com cara de crescimento exponencial",
  "Quem trouxe o petisco de queijo é meu herói",
  "Engenharia, cadê a performance?",
  "Lembrete: tem água ali do lado do barril 💧",
  "Esse painel deveria ir pra apresentação do board",
  "Felipe tá pegando a liderança, alguém faz um deploy de freio",
  "A previsão do estoque tá me deixando nervoso",
];
const REACOES = ["saude", "risada", "amei"];

const iniciais = (nome) => nome.split(" ").map((p) => p[0]).slice(0, 2).join("");

async function gerarSelfie(nome, indice) {
  const [claro, escuro] = CORES[indice % CORES.length];
  const angulo = Math.floor(rand() * 360);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="900">
    <defs><linearGradient id="g" gradientTransform="rotate(${angulo} .5 .5)">
      <stop offset="0" stop-color="${claro}"/><stop offset="1" stop-color="${escuro}"/></linearGradient></defs>
    <rect width="720" height="900" fill="url(#g)"/>
    <circle cx="360" cy="360" r="190" fill="rgba(255,255,255,.18)"/>
    <text x="360" y="420" font-family="Segoe UI, Arial" font-weight="700" font-size="170" fill="#fff" text-anchor="middle">${iniciais(nome)}</text>
    <text x="360" y="850" font-family="Segoe UI, Arial" font-size="34" fill="rgba(255,255,255,.85)" text-anchor="middle">copo #${indice + 1}</text>
  </svg>`;
  const chave = `selfies/${Date.now()}-${randomUUID()}.jpg`;
  await sharp(Buffer.from(svg)).jpeg({ quality: 78 }).toFile(path.join(dir, "fotos", chave));
  return chave;
}

await fs.rm(dir, { recursive: true, force: true });
await fs.mkdir(dirSelfies, { recursive: true });

const agora = Date.now();
const HORA = 3600_000;
const inicio = agora - 4 * HORA; // festa "começou" há 4 horas

const participantes = PESSOAS.map(([nome, area], i) => ({
  id: randomUUID(),
  token: randomBytes(24).toString("base64url"),
  nome,
  area,
  criadoEm: new Date(inicio - (10 - (i % 10)) * 60_000).toISOString(),
}));

// Copos: distribuídos em 4 h, com ritmo crescendo ao longo da festa.
const copos = [];
const contagem = new Map();
const TOTAL_COPOS = 120;
const somaPesos = PESOS.reduce((a, b) => a + b, 0);
for (let i = 0; i < TOTAL_COPOS; i++) {
  let alvo = rand() * somaPesos;
  let idx = 0;
  while ((alvo -= PESOS[idx]) > 0) idx++;
  const p = participantes[idx];
  const t = inicio + Math.sqrt(rand()) * (agora - inicio - 2 * 60_000);
  const n = contagem.get(p.id) ?? 0;
  contagem.set(p.id, n + 1);
  const nivel = rand();
  copos.push({
    id: randomUUID(),
    participanteId: p.id,
    foto: null,
    legenda: escolher(LEGENDAS),
    volumeMl: nivel < 0.15 ? 150 : nivel > 0.85 ? 375 : 300,
    criadoEm: new Date(t).toISOString(),
    _nome: p.nome,
  });
}
copos.sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));

// Selfie em ~85% dos copos; numeração por participante segue a ordem cronológica.
const numero = new Map();
for (const c of copos) {
  const n = numero.get(c.participanteId) ?? 0;
  numero.set(c.participanteId, n + 1);
  if (rand() < 0.85) c.foto = await gerarSelfie(c._nome, n);
  delete c._nome;
}

// Foto de perfil: a última selfie de cada um, para metade dos participantes.
for (const p of participantes) {
  if (rand() < 0.5) continue;
  const ultimo = copos.filter((c) => c.participanteId === p.id && c.foto).at(-1);
  if (ultimo) {
    p.fotoPerfil = ultimo.foto;
    p.fotoPerfilCopoId = ultimo.id;
  }
}

const mensagens = MENSAGENS.map((texto, i) => ({
  id: randomUUID(),
  participanteId: escolher(participantes).id,
  texto,
  copoId: null,
  criadoEm: new Date(inicio + ((i + 1) / (MENSAGENS.length + 1)) * (agora - inicio)).toISOString(),
}));
// Comentários espalhados pelos copos com foto (cerca de 40% deles, 1 a 2 cada).
const COMENTARIOS = [
  "Lenda!", "Vai com calma 😅", "Esse é dos meus", "Foto de LinkedIn", "Mais uma!",
  "Saúde! 🍻", "Hidrata entre um e outro", "Esse ritmo vai pro relatório", "Kkkkk", "Cadê o convite pra mim?",
];
for (const c of copos.filter((x) => x.foto)) {
  if (rand() < 0.6) continue;
  const quantos = rand() < 0.3 ? 2 : 1;
  for (let k = 0; k < quantos; k++) {
    mensagens.push({
      id: randomUUID(),
      participanteId: escolher(participantes).id,
      texto: escolher(COMENTARIOS),
      copoId: c.id,
      criadoEm: new Date(Math.min(agora, new Date(c.criadoEm).getTime() + (k + 1) * 90_000)).toISOString(),
    });
  }
}
mensagens.sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));

const reacoes = [];
const alvos = [...copos.filter((c) => c.foto).map((c) => ["copo", c]), ...mensagens.filter((m) => !m.copoId).map((m) => ["mensagem", m])];
for (const [alvoTipo, alvo] of alvos) {
  const quem = new Set();
  const qtd = Math.floor(rand() * 5);
  for (let k = 0; k < qtd; k++) {
    const p = escolher(participantes);
    if (quem.has(p.id)) continue;
    quem.add(p.id);
    reacoes.push({
      id: randomUUID(),
      alvoTipo,
      alvoId: alvo.id,
      participanteId: p.id,
      emoji: escolher(REACOES),
      criadoEm: new Date(Math.min(agora, new Date(alvo.criadoEm).getTime() + (k + 1) * 45_000)).toISOString(),
    });
  }
}

// A janela da contagem acompanha os dados: começou há 4 h e termina daqui a 2h30,
// para o copo "Esperado" da tela inicial já estar esvaziando.
const ajustes = {
  inicioContagem: new Date(inicio).toISOString(),
  fimContagem: new Date(agora + 2.5 * HORA).toISOString(),
};
const banco = { participantes, copos, mensagens, reacoes, ajustes, inscricoesPush: [] };
await fs.writeFile(path.join(dir, "db.json"), JSON.stringify(banco, null, 2));

const litros = copos.reduce((s, c) => s + c.volumeMl, 0) / 1000;
console.log(
  `Banco local populado em ${dir}: ${participantes.length} participantes, ${copos.length} copos ` +
    `(${litros.toFixed(1)} L), ${copos.filter((c) => c.foto).length} selfies, ${mensagens.length} mensagens, ${reacoes.length} reações.`,
);
