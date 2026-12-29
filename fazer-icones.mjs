// Desenha o ícone da app (linha a subir sobre fundo escuro) e grava os PNG.  Correr:  node fazer-icones.mjs
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const crcTab = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = 0xffffffff; for (const x of b) c = crcTab[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function bloco(tipo, dados) {
  const n = Buffer.alloc(4), s = Buffer.alloc(4), corpo = Buffer.concat([Buffer.from(tipo), dados]);
  n.writeUInt32BE(dados.length); s.writeUInt32BE(crc(corpo));
  return Buffer.concat([n, corpo, s]);
}

// mesmo desenho do logótipo da página (grelha de 64), com margem à volta
const pontos = [[17, 42], [27, 31], [35, 37], [48, 21]];
const hex = [[32, 3], [57, 17.5], [57, 46.5], [32, 61], [7, 46.5], [7, 17.5]];
const azul = [53, 214, 255], violeta = [139, 123, 255], branco = [255, 255, 255];
const mistura = (a, b, t) => a.map((v, i) => v + (b[i] - v) * Math.max(0, Math.min(1, t)));
function distancia(x, y, [ax, ay], [bx, by]) {
  const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
  return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay));
}
function cor(x, y) {
  const grad = mistura(azul, violeta, ((x - 7) + (y - 3)) / 108);
  if (Math.hypot(x - 48, y - 21) <= 4.5) return branco;
  if (pontos.slice(1).some((p, i) => distancia(x, y, pontos[i], p) <= 2.25)) return grad;
  const borda = Math.min(...hex.map((p, i) => distancia(x, y, p, hex[(i + 1) % 6])));
  if (borda <= 1.5) return grad;
  const fundo = mistura([14, 22, 46], [4, 7, 16], (x + y) / 128);
  return mistura(fundo, grad, 0.35 * Math.max(0, 1 - borda / 7));   // brilho à volta do contorno
}
const A = 4;   // amostras por píxel em cada direção, para os contornos ficarem suaves
for (const n of [180, 192, 512]) {
  const linhas = Buffer.alloc(n * (n * 3 + 1));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const soma = [0, 0, 0];
    for (let i = 0; i < A; i++) for (let j = 0; j < A; j++)
      cor(-6 + 76 * (x + (i + 0.5) / A) / n, -6 + 76 * (y + (j + 0.5) / A) / n).forEach((v, k) => soma[k] += v);
    linhas.set(soma.map(v => Math.round(v / (A * A))), y * (n * 3 + 1) + 1 + x * 3);
  }
  const cab = Buffer.alloc(13);
  cab.writeUInt32BE(n, 0); cab.writeUInt32BE(n, 4); cab.set([8, 2, 0, 0, 0], 8);
  writeFileSync(new URL(`./icone-${n}.png`, import.meta.url), Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco('IHDR', cab), bloco('IDAT', deflateSync(linhas)), bloco('IEND', Buffer.alloc(0))]));
}
console.log('icones gravados');