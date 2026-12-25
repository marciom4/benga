// Texturas procedurais (cor + relevo) geradas na hora: nenhum arquivo de imagem.
import * as THREE from 'three';

const hash = (x, y, s) => {
  let h = (x * 374761393 + y * 668265263 + s * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const mod = (a, n) => ((a % n) + n) % n;
function ruido(u, v, p, s) { // ruído de valor que se repete a cada p células
  const x = u * p, y = v * p, i = Math.floor(x), j = Math.floor(y);
  let f = x - i, g = y - j;
  f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
  const a = mod(i, p), b = mod(i + 1, p), c = mod(j, p), d = mod(j + 1, p);
  return (hash(a, c, s) * (1 - f) + hash(b, c, s) * f) * (1 - g) + (hash(a, d, s) * (1 - f) + hash(b, d, s) * f) * g;
}
function fbm(u, v, p, s, o = 4) {
  let r = 0, a = 0.5;
  for (let i = 0; i < o; i++) { r += a * ruido(u, v, p, s + i); p *= 2; a *= 0.5; }
  return r / (1 - Math.pow(0.5, o));
}
function voronoi(u, v, n, s, jit = 0.8) {
  const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y);
  let a = 9, b = 9, id = 0;
  for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
    const ci = mod(i + p, n), cj = mod(j + q, n);
    const dx = i + p + 0.5 + (hash(ci, cj, s) - 0.5) * jit - x, dy = j + q + 0.5 + (hash(ci, cj, s + 1) - 0.5) * jit - y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < a) { b = a; a = d; id = hash(ci, cj, s + 2); } else if (d < b) b = d;
  }
  return [b - a, id];
}

let aniso = 4;
export const definirAniso = (a) => (aniso = Math.min(a, 8));

// f(u,v) -> [r,g,b,altura] em 0..1
function criar(f, forca = 3, T = 512) {
  const corD = new Uint8Array(T * T * 4), nor = new Uint8Array(T * T * 4), alt = new Float32Array(T * T);
  for (let y = 0, k = 0; y < T; y++) for (let x = 0; x < T; x++, k++) {
    const c = f(x / T, y / T);
    corD[k * 4] = Math.min(255, c[0] * 255); corD[k * 4 + 1] = Math.min(255, c[1] * 255); corD[k * 4 + 2] = Math.min(255, c[2] * 255); corD[k * 4 + 3] = 255;
    alt[k] = c[3];
  }
  for (let y = 0, k = 0; y < T; y++) for (let x = 0; x < T; x++, k++) {
    const dx = (alt[y * T + ((x + T - 1) % T)] - alt[y * T + ((x + 1) % T)]) * forca, dy = (alt[((y + T - 1) % T) * T + x] - alt[((y + 1) % T) * T + x]) * forca;
    const l = 1 / Math.hypot(dx, dy, 1);
    nor[k * 4] = (dx * l * 0.5 + 0.5) * 255; nor[k * 4 + 1] = (dy * l * 0.5 + 0.5) * 255; nor[k * 4 + 2] = (l * 0.5 + 0.5) * 255; nor[k * 4 + 3] = 255;
  }
  const tex = (d, srgb) => {
    const t = new THREE.DataTexture(d, T, T);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
    return t;
  };
  return { map: tex(corD, true), normalMap: tex(nor, false) };
}
const tom = (r, g, b, k, h) => [r * k, g * k, b * k, h];
const degrau = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

export function texturas() {
  return {
    reboco: criar((u, v) => {
      const n = fbm(u, v, 4, 3), f = fbm(u, v, 48, 9, 2), mancha = degrau(0.58, 0.72, fbm(u, v, 3, 21));
      return tom(1, 0.985, 0.96, 0.86 + n * 0.16 - mancha * 0.12, n * 0.5 + f * 0.35);
    }, 2.2),
    pedra: criar((u, v) => { // paralelepípedos
      const [d, id] = voronoi(u, v, 11, 5, 0.55), e = degrau(0.02, 0.22, d), n = fbm(u, v, 24, 7, 3);
      const k = (0.3 + e * 0.5) * (0.78 + id * 0.36) * (0.8 + n * 0.4);
      return [k * (0.98 + id * 0.06), k * 0.93, k * (0.9 - id * 0.06), e * 0.8 + n * 0.25];
    }, 5),
    calcada: criar((u, v) => { // calçadão de ondas
      const [d] = voronoi(u, v, 30, 11, 0.5), e = degrau(0.02, 0.2, d), n = fbm(u, v, 16, 4, 3);
      const o = v * 2 + 0.17 * Math.sin(u * Math.PI * 4), preto = o - Math.floor(o) < 0.5;
      const k = (preto ? 0.17 : 0.88) * (0.72 + e * 0.28) * (0.86 + n * 0.26);
      return [k, k * 0.975, k * 0.93, e * 0.5 + n * 0.2];
    }, 3),
    telha: criar((u, v) => {
      const c = u * 8, f = (c - Math.floor(c)) * 2 - 1, r = v * 6, g = r - Math.floor(r), id = hash(Math.floor(c), Math.floor(r), 3);
      const h = Math.sqrt(Math.max(0, 1 - f * f)) * 0.8 + (1 - g) * 0.3, n = fbm(u, v, 16, 2, 3);
      const k = (0.5 + h * 0.45) * (0.75 + id * 0.35) * (0.8 + n * 0.35) * (g < 0.07 ? 0.55 : 1);
      return [k * 0.93, k * 0.47, k * 0.31, h];
    }, 5),
    madeira: criar((u, v) => {
      const p = u * 5, q = p - Math.floor(p), id = hash(Math.floor(p), 0, 8), borda = degrau(0, 0.06, Math.min(q, 1 - q));
      const n = fbm(u * 6 - Math.floor(u * 6), v, 4, 40 + ((id * 9) | 0), 4), veio = Math.sin((n * 9 + u * 40) * 2) * 0.5 + 0.5;
      const k = (0.68 + id * 0.25) * (0.35 + borda * 0.65) * (0.84 + veio * 0.2);
      return tom(1, 0.93, 0.84, k, borda * 0.7 + veio * 0.12);
    }, 3),
    cantaria: criar((u, v) => { // blocos de pedra
      const r = v * 4, j = Math.floor(r), c = u * 3 + (j % 2) * 0.5, i = Math.floor(c), a = c - i, b = r - j;
      const e = degrau(0, 0.05, Math.min(a * 1.3, (1 - a) * 1.3, b, 1 - b)), n = fbm(u, v, 12, 6, 4), id = hash(mod(i, 3), j, 4);
      return tom(1, 0.95, 0.86, (0.5 + e * 0.4) * (0.82 + id * 0.18) * (0.72 + n * 0.45), e * 0.7 + n * 0.5);
    }, 4),
    azulejo: criar((u, v) => {
      const a = (u * 4) % 1 - 0.5, b = (v * 4) % 1 - 0.5, r = Math.hypot(a, b), t = Math.atan2(b, a);
      const e = degrau(0, 0.03, 0.5 - Math.max(Math.abs(a), Math.abs(b)));
      const flor = r < 0.2 + 0.13 * Math.cos(t * 4), canto = Math.hypot(Math.abs(a) - 0.5, Math.abs(b) - 0.5), arco = Math.abs(canto - 0.24) < 0.035 || canto < 0.09;
      const azul = (flor && r > 0.075) || arco, n = 0.92 + ruido(u, v, 32, 3) * 0.1;
      return azul ? [0.1 * n * e, 0.27 * n * e, 0.6 * n * e, e] : [0.93 * n * (0.6 + e * 0.4), 0.94 * n * (0.6 + e * 0.4), 0.92 * n * (0.6 + e * 0.4), e];
    }, 2),
  };
}

export function texturaFolha() { // folha de palmeira com transparência
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const x = c.getContext('2d');
  x.lineCap = 'round';
  for (let i = 0; i < 64; i++) {
    const t = i / 63, px = 8 + t * 480, comp = 60 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86));
    for (const s of [-1, 1]) {
      const g = x.createLinearGradient(px, 64, px + 26, 64 + s * comp);
      const v = 95 + ((i * 37) % 40); g.addColorStop(0, `rgb(${50},${v - 10},42)`); g.addColorStop(1, `rgb(${120},${v + 45},58)`);
      x.strokeStyle = g; x.lineWidth = 5.5; x.beginPath(); x.moveTo(px, 64); x.quadraticCurveTo(px + 14, 64 + s * comp * 0.5, px + 26, 64 + s * comp); x.stroke();
    }
  }
  x.strokeStyle = '#8a9a4a'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, 64); x.lineTo(500, 64); x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  return t;
}
