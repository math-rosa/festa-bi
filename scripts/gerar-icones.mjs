// Gera os ícones do app a partir de public/logo-chopp-bi.svg.
// Uso: node scripts/gerar-icones.mjs
import fs from "node:fs/promises";
import sharp from "sharp";

const svg = await fs.readFile("public/logo-chopp-bi.svg");
const AREIA = "#fff3d9";

const logo = (tamanho) => sharp(svg, { density: 1024 }).resize(tamanho, tamanho).png().toBuffer();

/** Ícone de app: logo centralizado sobre fundo areia (o sistema arredonda os cantos). */
async function iconeApp(tamanho, arquivo) {
  const miolo = Math.round(tamanho * 0.78);
  await sharp({ create: { width: tamanho, height: tamanho, channels: 4, background: AREIA } })
    .composite([{ input: await logo(miolo), gravity: "center" }])
    .png()
    .toFile(arquivo);
}

await sharp(await logo(256)).toFile("public/logo-chopp-bi.png");
await iconeApp(192, "src/app/icon.png");
await iconeApp(180, "src/app/apple-icon.png");
await iconeApp(512, "public/icone-app-512.png");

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
await fs.writeFile("src/app/favicon.ico", Buffer.concat([cabecalho, ...imagens]));

console.log("Ícones gerados: logo-chopp-bi.png, icon.png, apple-icon.png, icone-app-512.png, favicon.ico");
