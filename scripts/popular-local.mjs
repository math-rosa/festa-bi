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
// Quantos drinks e águas cada pessoa registra: o pódio fica com diferença visível.
const DRINKS = [4, 2, 3, 1, 3, 6, 2, 3, 2, 2, 4, 1, 3, 2, 0, 2, 2, 3];
const AGUAS = [3, 1, 3, 2, 2, 3, 1, 4, 1, 1, 2, 1, 2, 1, 4, 1, 2, 2];

const CORES = [
  ["#f59e0b", "#7c2d12"], ["#22d3ee", "#1e3a8a"], ["#a78bfa", "#4c1d95"], ["#34d399", "#064e3b"],
  ["#f472b6", "#831843"], ["#fb923c", "#7f1d1d"], ["#60a5fa", "#1e293b"], ["#facc15", "#713f12"],
];

const LEGENDAS = [
  "Saúde, time!", "Primeiro da noite", "A essa amizade", "Bora!", "Que noite boa", "Cheguei!",
  "Esse merece foto", "Pra lembrar amanhã", "Olha essa turma", null, null, null, null,
];
const MENSAGENS = [
  "Alguém viu o pessoal do Comercial? Já estão em primeiro 😂",
  "Quem escolheu essa playlist merece um prêmio",
  "Quem trouxe o petisco de queijo é meu herói",
  "Cadê o pessoal do karaokê?",
  "Lembrete: tem água ali do lado do bar 💧",
  "Foto da turma toda antes do bolo, hein?",
  "Alguém divide o carro pra zona sul mais tarde?",
  "Faltam poucos brindes pra meta da festa!",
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
    <text x="360" y="850" font-family="Segoe UI, Arial" font-size="34" fill="rgba(255,255,255,.85)" text-anchor="middle">momento ${indice + 1}</text>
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

// Drinks e águas espalhados pela festa, um a cada 20 min ou mais por pessoa.
const copos = [];
const aguas = [];
for (const [i, p] of participantes.entries()) {
  const tipos = [];
  for (let d = DRINKS[i], a = AGUAS[i]; d + a > 0;) {
    if (d > 0) { tipos.push("drink"); d--; }
    if (a > 0) { tipos.push("agua"); a--; }
  }
  const passo = (agora - inicio - 10 * 60_000) / tipos.length;
  for (const [k, tipo] of tipos.entries()) {
    const registro = {
      id: randomUUID(),
      participanteId: p.id,
      foto: rand() < (tipo === "drink" ? 0.8 : 0.4) ? await gerarSelfie(p.nome, k) : null,
      criadoEm: new Date(inicio + (k + 0.2 + rand() * 0.6) * passo).toISOString(),
    };
    if (tipo === "drink") copos.push({ ...registro, legenda: escolher(LEGENDAS) });
    else aguas.push({ ...registro, texto: escolher(["Água!", "Pausa pra água", "Hidratando"]), tipoPublicacao: "agua", copoId: null });
  }
}
copos.sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));

// Brindes em grupo: quase todos confirmados, com um convite esperando a primeira pessoa da lista.
const marcacoes = [];
for (const [i, c] of copos.entries()) {
  if (i % 7 !== 3) continue;
  for (const p of participantes.filter((x) => x.id !== c.participanteId).slice(i % 9, (i % 9) + 3)) {
    marcacoes.push({ registroId: c.id, participanteId: p.id, criadoEm: c.criadoEm, confirmadaEm: new Date(Math.min(agora, Date.parse(c.criadoEm) + 120_000)).toISOString() });
  }
}
const ultimoDeOutro = copos.filter((c) => c.participanteId !== participantes[0].id).at(-1);
const convite = marcacoes.find((m) => m.registroId === ultimoDeOutro.id && m.participanteId === participantes[0].id);
if (convite) convite.confirmadaEm = null;
else marcacoes.push({ registroId: ultimoDeOutro.id, participanteId: participantes[0].id, criadoEm: ultimoDeOutro.criadoEm, confirmadaEm: null });

// Foto de perfil: a última selfie de cada um, para metade dos participantes.
for (const p of participantes) {
  if (rand() < 0.5) continue;
  const ultimo = copos.filter((c) => c.participanteId === p.id && c.foto).at(-1);
  if (ultimo) {
    p.fotoPerfil = ultimo.foto;
    p.fotoPerfilCopoId = ultimo.id;
  }
}

const mensagens = [...aguas, ...MENSAGENS.map((texto, i) => ({
  id: randomUUID(),
  participanteId: escolher(participantes).id,
  texto,
  copoId: null,
  criadoEm: new Date(inicio + ((i + 1) / (MENSAGENS.length + 1)) * (agora - inicio)).toISOString(),
}))];
// Comentários espalhados pelos registros com foto (cerca de 40% deles, 1 a 2 cada).
const COMENTARIOS = [
  "Lenda!", "Vai com calma 😅", "Esse é dos meus", "Foto de LinkedIn", "Mais uma!",
  "Saúde! 🍻", "Hidrata entre um e outro", "Essa vai pro álbum", "Kkkkk", "Cadê o convite pra mim?",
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

// A festa começou há 4 h e termina daqui a 2h30, com uma missão no ar.
const ajustes = {
  metaBrindes: 100,
  missao: {
    texto: "Brinde com alguém que você conheceu hoje",
    inicio: new Date(agora - 60_000).toISOString(),
    fim: new Date(agora + 14 * 60_000).toISOString(),
  },
  inicioContagem: new Date(inicio).toISOString(),
  fimContagem: new Date(agora + 2.5 * HORA).toISOString(),
};
const banco = { participantes, copos, mensagens, reacoes, marcacoes, ajustes, inscricoesPush: [] };
await fs.writeFile(path.join(dir, "db.json"), JSON.stringify(banco, null, 2));

console.log(
  `Banco local populado em ${dir}: ${participantes.length} participantes, ${copos.length} drinks, ${aguas.length} águas, ` +
    `${marcacoes.length} marcações, ${mensagens.length - aguas.length} mensagens e ${reacoes.length} reações.`,
);
