// Colisão por caixas alinhadas aos eixos, raios e navegação em grade.
import { G } from './estado.js';

// fantasma: segura corpos, mas deixa passar tiros e visão
export function colisor(x0, y0, z0, x1, y1, z1, fantasma = false) {
  const c = { x0, y0, z0, x1, y1, z1, fantasma };
  G.colisores.push(c);
  return c;
}

const EPS = 1e-4, DEGRAU = 0.55;
const sobrepoe = (c, x, y, z, r, h) =>
  x + r > c.x0 + EPS && x - r < c.x1 - EPS && z + r > c.z0 + EPS && z - r < c.z1 - EPS && y + h > c.y0 + EPS && y < c.y1 - EPS;

// índice por células de 8 m: cada corpo só testa o que está perto
let refC = null, qtd = -1, grade = new Map(); const VAZIO = [];
function perto(x, z) {
  if (refC !== G.colisores || qtd !== G.colisores.length) { refC = G.colisores; qtd = refC.length; grade = new Map(); for (const c of refC) for (let i = Math.floor((c.x0 - 2) / 8); i <= Math.floor((c.x1 + 2) / 8); i++) for (let j = Math.floor((c.z0 - 2) / 8); j <= Math.floor((c.z1 + 2) / 8); j++) { const k = i * 1000 + j; let l = grade.get(k); if (!l) grade.set(k, (l = [])); l.push(c); } }
  return grade.get(Math.floor(x / 8) * 1000 + Math.floor(z / 8)) || VAZIO;
}
export function livre(x, y, z, r, h) {
  for (const c of perto(x, z)) if (sobrepoe(c, x, y, z, r, h)) return false;
  return true;
}

function eixo(b, e, d) {
  const p = b.pos;
  p[e] += d;
  for (const c of perto(p.x, p.z)) {
    if (!sobrepoe(c, p.x, p.y, p.z, b.r, b.h)) continue;
    const sobe = c.y1 - p.y;
    if (b.noChao && sobe <= DEGRAU && livre(p.x, c.y1, p.z, b.r, b.h)) { p.y = c.y1; continue; }
    p[e] = d > 0 ? c[e + '0'] - b.r : c[e + '1'] + b.r;
    b.vel[e] = 0;
    b.bateu = true;
  }
}

// b: {pos (pés), vel, r, h, noChao}
export function moverCorpo(b, dt) {
  const passo = Math.max(Math.abs(b.vel.x), Math.abs(b.vel.y), Math.abs(b.vel.z)) * dt;
  const n = Math.max(1, Math.ceil(passo / 0.25)), s = dt / n;
  b.bateu = false;
  for (let i = 0; i < n; i++) {
    if (b.vel.x) eixo(b, 'x', b.vel.x * s);
    if (b.vel.z) eixo(b, 'z', b.vel.z * s);
    const dy = b.vel.y * s, p = b.pos;
    p.y += dy;
    b.noChao = false;
    for (const c of perto(p.x, p.z)) {
      if (!sobrepoe(c, p.x, p.y, p.z, b.r, b.h)) continue;
      if (dy <= 0) { p.y = c.y1; b.noChao = true; } else p.y = c.y0 - b.h;
      b.vel.y = 0;
    }
    if (p.y <= 0) { p.y = 0; b.noChao = true; if (b.vel.y < 0) b.vel.y = 0; }
  }
}

const res = { t: 0, nx: 0, ny: 0, nz: 0, c: null };
// Raio contra o cenário; devolve um objeto reutilizado ou null.
export function raio(o, d, max) {
  let melhor = max, achou = false;
  if (d.y < 0) {
    const t = -o.y / d.y;
    if (t > 0 && t < melhor) { melhor = t; achou = true; res.nx = 0; res.ny = 1; res.nz = 0; res.c = null; }
  }
  const ix = 1 / (d.x || 1e-9), iy = 1 / (d.y || 1e-9), iz = 1 / (d.z || 1e-9); // evita 0/0 quando a origem está na face de um bloco
  for (const c of G.colisores) {
    if (c.fantasma || (d.x > 0 ? c.x1 < o.x || c.x0 > o.x + d.x * melhor : c.x0 > o.x || c.x1 < o.x + d.x * melhor)) continue;
    const ax = (c.x0 - o.x) * ix, bx = (c.x1 - o.x) * ix, ay = (c.y0 - o.y) * iy, by = (c.y1 - o.y) * iy, az = (c.z0 - o.z) * iz, bz = (c.z1 - o.z) * iz;
    const mx = Math.min(ax, bx), my = Math.min(ay, by), mz = Math.min(az, bz);
    const t0 = Math.max(mx, my, mz), t1 = Math.min(Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz));
    if (t0 > t1 || t0 < 0 || t0 >= melhor) continue;
    melhor = t0; achou = true; res.c = c;
    res.nx = t0 === mx ? -Math.sign(d.x) : 0;
    res.ny = t0 !== mx && t0 === my ? -Math.sign(d.y) : 0;
    res.nz = t0 !== mx && t0 !== my ? -Math.sign(d.z) : 0;
  }
  res.t = melhor;
  return achou ? res : null;
}

const dir = { x: 0, y: 0, z: 0 };
export function visao(a, b) {
  dir.x = b.x - a.x; dir.y = b.y - a.y; dir.z = b.z - a.z;
  const l = Math.hypot(dir.x, dir.y, dir.z) || 1;
  dir.x /= l; dir.y /= l; dir.z /= l;
  for (const f of G.fumacas) { // cortinas de fumaça bloqueiam a visão
    const x = f.p.x - a.x, y = f.p.y - a.y, z = f.p.z - a.z, k = Math.min(l, Math.max(0, x * dir.x + y * dir.y + z * dir.z));
    if ((x - dir.x * k) ** 2 + (y - dir.y * k) ** 2 + (z - dir.z * k) ** 2 < f.r * f.r * 0.8) return false;
  }
  return !raio(a, dir, l - 0.05);
}

// ---------- navegação: campo de distâncias a partir do jogador ----------
export const N = 128, M = 64;
export class Nav {
  constructor(folga) {
    this.alt = new Float32Array(N * N); // altura para andar (99 = bloqueado)
    this.chao = new Float32Array(N * N); // altura real no centro da célula
    this.dist = new Float32Array(N * N).fill(Infinity);
    const lista = [...G.colisores].sort((a, b) => a.y0 - b.y0);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i - M + 0.502, z = j - M + 0.502; // fora da emenda entre degraus
      let h = 0;
      for (const c of lista)
        if (x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1 && c.y0 < h + 1.9 && c.y1 > h) h = c.y1;
      this.chao[j * N + i] = h;
      for (const c of lista) if (x > c.x0 - folga && x < c.x1 + folga && z > c.z0 - folga && z < c.z1 + folga && c.y0 < h + 1.9 && c.y1 > h + 0.6) { h = 99; break; }
      this.alt[j * N + i] = h;
    }
  }
  idx(x, z) {
    const i = Math.floor(x + M), j = Math.floor(z + M);
    return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i;
  }
  altura(x, z) { const k = this.idx(x, z); return k < 0 ? 99 : this.alt[k]; }
  piso(x, z) { const k = this.idx(x, z); return k < 0 ? 0 : this.chao[k]; }
  passa(de, para) { const d = this.alt[para] - this.alt[de]; return d <= 0.6 && d >= -2.6; }
  calcular(p) {
    const D = this.dist.fill(Infinity), fila = [], s = this.idx(p.x, p.z);
    if (s < 0) return;
    D[s] = 0; fila.push(s);
    let n = this.espalhar(fila);
    if (n < 100) { // jogador em cima de algo inalcançável: mira nos arredores
      for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) {
        const k = this.idx(p.x + a, p.z + b);
        if (k >= 0 && this.alt[k] < G.mapa.topo + 0.3 && D[k] === Infinity) { D[k] = Math.hypot(a, b); fila.push(k); }
      }
      this.espalhar(fila);
    }
  }
  espalhar(fila) {
    const D = this.dist;
    let q = 0;
    while (q < fila.length) {
      const k = fila[q++], i = k % N, j = (k / N) | 0, d = D[k] + 1;
      if (i > 0) this.tenta(k - 1, k, d, fila);
      if (i < N - 1) this.tenta(k + 1, k, d, fila);
      if (j > 0) this.tenta(k - N, k, d, fila);
      if (j < N - 1) this.tenta(k + N, k, d, fila);
    }
    return q;
  }
  tenta(a, b, d, fila) { if (d < this.dist[a] && this.passa(a, b)) { this.dist[a] = d; fila.push(a); } }
  // direção (x,z) que aproxima do jogador
  direcao(x, z, out) {
    const k = this.idx(x, z);
    out.x = out.z = 0;
    if (k < 0) return false;
    const i = k % N, j = (k / N) | 0;
    let m = this.dist[k], mi = 0, mj = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      if ((!a && !b) || i + a < 0 || i + a >= N || j + b < 0 || j + b >= N) continue;
      const q = k + a + b * N;
      if (this.dist[k] < Infinity && !this.passa(k, q)) continue;
      if (a && b && !(this.passa(k, k + a) && this.passa(k, k + b * N) && this.dist[k + a] < Infinity && this.dist[k + b * N] < Infinity)) continue;
      if (this.dist[q] + (a && b ? 0.01 : 0) < m) { m = this.dist[q]; mi = a; mj = b; }
    }
    if (!mi && !mj) return false;
    const dx = i + mi - M + 0.5 - x, dz = j + mj - M + 0.5 - z, l = Math.hypot(dx, dz) || 1;
    out.x = dx / l; out.z = dz / l;
    return true;
  }
}
