// Gera os ícones do app de cada tema a partir de public/temas/<tema>/logo.svg.
// Uso: node scripts/gerar-icones.mjs
import fs from "node:fs/promises";
import sharp from "sharp";

/** Fundo do ícone do app em cada tema. */
const TEMAS = { chopp: "#fff3d9", drinks: "#fde8ef", festa: "#ffda00" };

async function gerar(tema, fundo) {
  const pasta = `public/temas/${tema}`;
  const svg = await fs.readFile(`${pasta}/logo.svg`);
  const logo = (tamanho) => sharp(svg, { density: 1024 }).resize(tamanho, tamanho).png().toBuffer();

  /** Ícone de app: logo centralizado sobre o fundo do tema (o sistema arredonda os cantos). */
  async function iconeApp(tamanho, arquivo) {
    const miolo = Math.round(tamanho * 0.78);
    await sharp({ create: { width: tamanho, height: tamanho, channels: 4, background: fundo } })
      .composite([{ input: await logo(miolo), gravity: "center" }])
      .png()
      .toFile(`${pasta}/${arquivo}`);
  }

  await fs.writeFile(`${pasta}/logo.png`, await logo(256));
  await iconeApp(192, "icone-192.png");
  await iconeApp(180, "icone-apple.png");
  await iconeApp(512, "icone-512.png");

  // Logotipo por extenso (quando o tema tem um), usado nas imagens geradas.
  const marca = await fs.readFile(`${pasta}/marca.svg`).catch(() => null);
  if (marca) await sharp(marca, { density: 300 }).resize({ width: 900 }).png().toFile(`${pasta}/marca.png`);

  // favicon.ico com PNGs de 16, 32 e 48 px (formato ICO com imagens PNG embutidas).
  const tamanhos = [16, 32, 48];
  const imagens = await Promise.all(tamanhos.map(logo));
  const cabecalho = Buffer.alloc(6 + 16 * imagens.length);
  cabecalho.writeUInt16LE(0, 0);
  cabecalho.writeUInt16LE(1, 2);
  cabecalho.writeUInt16LE(imagens.length, 4);
  let deslocamento = cabecalho.length;
  imagens.forEach((img, i) => {
    const base = 6 + 16 * i;
    cabecalho.writeUInt8(tamanhos[i], base);
    cabecalho.writeUInt8(tamanhos[i], base + 1);
    cabecalho.writeUInt16LE(1, base + 4);
    cabecalho.writeUInt16LE(32, base + 6);
    cabecalho.writeUInt32LE(img.length, base + 8);
    cabecalho.writeUInt32LE(deslocamento, base + 12);
    deslocamento += img.length;
  });
  await fs.writeFile(`${pasta}/favicon.ico`, Buffer.concat([cabecalho, ...imagens]));
  console.log(`Ícones do tema ${tema} gerados em ${pasta}`);
}

for (const [tema, fundo] of Object.entries(TEMAS)) await gerar(tema, fundo);
