#!/usr/bin/env node
/**
 * Gera os ativos da marca a partir do logotipo oficial (assets/brand/tvbola-logo-original.png):
 * logo para fundo escuro e claro, favicon "TVB", apple-touch-icon, imagem Open Graph e logo do schema.
 * Cores ajustadas à paleta do site: verde-limão #b9f23c e azul-marinho #0d1624.
 */
import sharp from 'sharp';
import { writeFileSync, mkdirSync } from 'node:fs';

const LIME = [0xb9, 0xf2, 0x3c];
const NAVY = [0x0d, 0x16, 0x24];
const WHITE = [255, 255, 255];
const SRC = 'assets/brand/tvbola-logo-original.png';

const { data: src, info } = await sharp(SRC).flatten({ background: '#ffffff' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height;
// Borda direita do retângulo verde (paralelogramo): medida no original, escalada pela largura.
const k = W / 2172;
const boxEdge = (y) => (777 - (y / k - 210) * (140 / 325)) * k;

// Para cada pixel: opacidade (separando do fundo branco) e "verdor" (0 = letra escura, 1 = verde).
const alpha = new Float32Array(W * H), green = new Float32Array(W * H);
for (let i = 0; i < W * H; i++) {
  const r = src[i * 3], g = src[i * 3 + 1], b = src[i * 3 + 2];
  const a = Math.min(1, (255 - Math.min(r, g, b)) / 240);
  alpha[i] = a < 0.02 ? 0 : a;
  if (a > 0) {
    const cg = (g - 255 * (1 - a)) / a, cb = (b - 255 * (1 - a)) / a;
    green[i] = Math.max(0, Math.min(1, (cg - cb) / 192));
  }
}

function render(darkOutside, mask = null) {
  const out = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (!alpha[i] || (mask && !mask[i])) continue;
    const dark = x < boxEdge(y) ? NAVY : darkOutside;
    const w = green[i];
    for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.round(w * LIME[c] + (1 - w) * dark[c]);
    out[i * 4 + 3] = Math.round(alpha[i] * 255);
  }
  return sharp(out, { raw: { width: W, height: H, channels: 4 } });
}

mkdirSync('public/images/brand', { recursive: true });
const trimmed = async (img) => sharp(await img.png().toBuffer()).trim({ threshold: 1 });

// 1. Logos
const darkBg = await trimmed(render(WHITE));
await darkBg.clone().resize({ height: 80 }).webp({ quality: 92, alphaQuality: 100 }).toFile('public/images/brand/tvbola-logo-dark.webp');
const lightBg = await trimmed(render(NAVY));
await lightBg.clone().resize({ height: 80 }).webp({ quality: 92, alphaQuality: 100 }).toFile('public/images/brand/tvbola-logo.webp');
const schemaLogo = await lightBg.clone().resize({ width: 600 }).png().toBuffer();
writeFileSync('public/images/tvbola-logo.png', schemaLogo);
const darkMeta = await sharp(await darkBg.clone().resize({ height: 80 }).png().toBuffer()).metadata();

// 2. Letras T, V (dentro do retângulo) e B (componente conexo a partir de um ponto da haste)
const isInk = (i) => alpha[i] > 0.35 && green[i] < 0.5;
const tv = new Uint8Array(W * H), bMask = new Uint8Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (x < boxEdge(y) && alpha[i] && green[i] < 0.5) tv[i] = 1; }
const seed = Math.round(480 * k) * W + Math.round(705 * k);
if (!isInk(seed)) throw new Error('semente do B fora da letra');
const stack = [seed]; bMask[seed] = 1;
while (stack.length) {
  const i = stack.pop(); const x = i % W;
  for (const j of [i - 1, i + 1, i - W, i + W]) {
    if (j < 0 || j >= W * H || bMask[j] || (j % W === 0 && x === W - 1)) continue;
    if (x >= Math.round(1095 * k) && j === i + 1) continue; // não invade o "O"
    if (isInk(j)) { bMask[j] = 1; stack.push(j); }
  }
}
// inclui a borda suavizada do B (pixels vizinhos com alguma opacidade)
const bSoft = bMask.slice();
for (let i = W; i < W * H - W; i++) if (!bMask[i] && alpha[i] && green[i] < 0.5 && (bMask[i - 1] || bMask[i + 1] || bMask[i - W] || bMask[i + W])) bSoft[i] = 1;

const layer = async (mask) => sharp(await render(NAVY, mask).png().toBuffer()).trim({ threshold: 1 }).png().toBuffer({ resolveWithObject: true });
const tvL = await layer(tv.map((v, i) => v && green[i] < 0.5 ? 1 : 0));
const bL = await layer(bSoft);

// 3. Favicon: paralelogramo verde com "TVB"
const letterH = tvL.info.height;
const bScaled = await sharp(bL.data).resize({ height: letterH }).png().toBuffer({ resolveWithObject: true });
const gap = Math.round(letterH * 0.06);
const padY = Math.round(letterH * 0.2);
const boxH = letterH + padY * 2;
const slant = boxH * (140 / 325);
const padX = Math.round(letterH * 0.18);
const textW = tvL.info.width + gap + bScaled.info.width;
const boxW = Math.round(textW + padX * 2 + slant);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${boxW}" height="${boxH}"><polygon points="${slant},0 ${boxW},0 ${boxW - slant},${boxH} 0,${boxH}" fill="#b9f23c"/></svg>`;
const left = Math.round(padX + slant / 2);
const iconWide = await sharp(Buffer.from(svg)).composite([
  { input: tvL.data, left, top: padY },
  { input: bScaled.data, left: left + tvL.info.width + gap, top: padY },
]).png().toBuffer();
await sharp(iconWide).resize({ width: 600 }).png().toFile('public/images/brand/tvb-mark.png');

const square = async (size, bg, scale = 0.94) => {
  const inner = await sharp(iconWide).resize({ width: Math.round(size * scale) }).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background: bg } }).composite([{ input: inner, gravity: 'center' }]).png().toBuffer();
};
const transparent = { r: 0, g: 0, b: 0, alpha: 0 };
const ico = await Promise.all([16, 32, 48].map((s) => square(s, transparent, 1)));
const header = Buffer.alloc(6 + 16 * ico.length);
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(ico.length, 4);
let offset = header.length;
ico.forEach((png, n) => {
  const s = [16, 32, 48][n], e = 6 + n * 16;
  header.writeUInt8(s, e); header.writeUInt8(s, e + 1); header.writeUInt16LE(1, e + 4); header.writeUInt16LE(32, e + 6);
  header.writeUInt32LE(png.length, e + 8); header.writeUInt32LE(offset, e + 12); offset += png.length;
});
writeFileSync('public/favicon.ico', Buffer.concat([header, ...ico]));
writeFileSync('public/favicon-32.png', ico[1]);
writeFileSync('public/favicon-192.png', await square(192, transparent, 0.96));
writeFileSync('public/images/apple-touch-icon.png', await square(180, { r: 13, g: 22, b: 36, alpha: 1 }, 0.84));

// 4. Open Graph 1200x630: logo sobre azul-marinho
const ogLogo = await darkBg.clone().resize({ width: 820 }).png().toBuffer();
await sharp({ create: { width: 1200, height: 630, channels: 4, background: { r: 13, g: 22, b: 36, alpha: 1 } } })
  .composite([{ input: ogLogo, gravity: 'center' }]).png({ compressionLevel: 9 }).toFile('public/images/og-tvbola.png');

console.log(`logo escuro: ${darkMeta.width}x${darkMeta.height} | favicon TVB ${boxW}x${boxH} (letras ${letterH}px) | B ${bL.info.width}x${bL.info.height}`);
