'use strict';

const zlib = require('node:zlib');
const crypto = require('node:crypto');

/**
 * Gera um captcha em PNG sem dependências: letras de uma fonte 5x7 ampliadas, inclinadas e
 * deslocadas, com linhas e pontos de ruído por cima.
 */

// Sem caracteres parecidos (0/O, 1/I/L, 2/Z, 5/S, 8/B).
const CHARS = 'ACDEFHJKMNPRTUVWXY34679';
const FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  6: ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  9: ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
};

const rand = (min, max) => min + crypto.randomInt(0, 1_000_000) / 1_000_000 * (max - min);

function randomCode(length = 5) {
  let s = '';
  for (let i = 0; i < length; i++) s += CHARS[crypto.randomInt(CHARS.length)];
  return s;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, rgb) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0;
    rgb.copy(raw, y * (width * 3 + 1) + 1, y * width * 3, (y + 1) * width * 3);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** Desenha o código e devolve o PNG. */
function render(code) {
  const W = 260; const H = 90;
  const img = Buffer.alloc(W * H * 3);
  const set = (x, y, [r, g, b]) => {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 3; img[i] = r; img[i + 1] = g; img[i + 2] = b;
  };
  // Fundo com leve gradiente
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) set(x, y, [18 + (x % 7), 24 + (y % 5), 20]);
  // Pontos de ruído
  for (let i = 0; i < 900; i++) set(rand(0, W), rand(0, H), [rand(40, 120), rand(60, 140), rand(40, 120)]);

  const scale = 6;
  const step = (W - 30) / code.length;
  [...code].forEach((ch, idx) => {
    const glyph = FONT[ch];
    const ox = 15 + idx * step + rand(0, step - 5 * scale * 0.9);
    const oy = rand(10, H - 7 * scale - 8);
    const shear = rand(-0.35, 0.35);
    const color = [rand(150, 255), rand(200, 255), rand(150, 230)];
    for (let gy = 0; gy < 7; gy++) {
      for (let gx = 0; gx < 5; gx++) {
        if (glyph[gy][gx] !== '1') continue;
        for (let py = 0; py < scale; py++) {
          for (let px = 0; px < scale; px++) {
            const y = gy * scale + py;
            set(ox + gx * scale + px + shear * (y - 21), oy + y, color);
          }
        }
      }
    }
  });
  // Linhas por cima das letras
  for (let l = 0; l < 4; l++) {
    let x = 0; let y = rand(10, H - 10);
    const dy = rand(-0.5, 0.5);
    const color = [rand(100, 220), rand(160, 255), rand(100, 200)];
    while (x < W) { set(x, y, color); set(x, y + 1, color); x += 1; y += dy + Math.sin(x / rand(8, 20)) * 0.6; }
  }
  return encodePng(W, H, img);
}

module.exports = { randomCode, render, CHARS };
