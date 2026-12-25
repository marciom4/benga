// Cidade Alta: favela no morro, em três níveis (0, 2 e 4 m), com becos, lajes, quadra e caixa d'água.
import * as THREE from 'three';
import { G, V } from './estado.js';
import { colisor } from './fisica.js';
import { mat4 } from './lote.js';
import { oficina } from './cenario.js';
import { darVida, bandeirinhas } from './vida.js';

const CORES = [0x8fa3ab, 0xb8a074, 0xa9816c, 0x93a08c, 0xc9bfac, 0xa8918c, 0x73899a, 0xb3967a, 0x87998f, 0xc2b9a8];
const ROUPA = [0xf2f0ea, 0xd9483b, 0x2f74b8, 0xf0c23c, 0x3a9a63, 0xe58fb0, 0x2c3440];
const PORTAO = [0x2f6d8c, 0x8c3b30, 0x4a5257, 0x3b7a58, 0xb5862f, 0xd9d6cc];

const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
// ---- grafites ----
const spray = (x, n, cor, w, h, r) => { x.fillStyle = cor; for (let k = 0; k < n; k++) { x.globalAlpha = 0.05; x.beginPath(); x.arc(((k * 7919) % 997) / 997 * w, ((k * 104729) % 991) / 991 * h, r * (0.5 + (k % 5) / 5), 0, 7); x.fill(); } x.globalAlpha = 1; };
function letreiro(x, t, cx, cy, tam, c1, c2) { // letras gordas com contorno e sombra
  x.save(); x.translate(cx, cy); x.transform(1, -0.05, -0.2, 1, 0, 0); x.font = `900 ${tam}px "Saira Extra Condensed",Impact,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  x.strokeStyle = '#14121c'; x.lineWidth = tam * 0.3; x.strokeText(t, tam * 0.05, tam * 0.06); x.strokeStyle = '#fff'; x.lineWidth = tam * 0.16; x.strokeText(t, 0, 0); x.strokeStyle = '#14121c'; x.lineWidth = tam * 0.07; x.strokeText(t, 0, 0);
  const g = x.createLinearGradient(0, -tam / 2, 0, tam / 2); g.addColorStop(0.1, c1); g.addColorStop(0.9, c2); x.fillStyle = g; x.fillText(t, 0, 0); x.restore();
}
const MURAIS = {
  drn: (x, w, h) => { spray(x, 260, '#2f6b48', w, h, h * 0.16); spray(x, 120, '#22424f', w, h, h * 0.12); letreiro(x, 'DRN', w / 2, h * 0.52, h * 0.72, '#b9b69c', '#1d4a34'); },
  alta: (x, w, h) => { spray(x, 240, '#7a4a34', w, h, h * 0.2); spray(x, 160, '#4b2c38', w, h, h * 0.14); letreiro(x, 'CIDADE ALTA', w / 2, h * 0.52, h * 0.5, '#c2b492', '#5c2a20'); },
  raios: (x, w, h) => { const c = ['#f04e3e', '#f9a03a', '#ffd94a', '#4bbf73', '#2d9cc9', '#5a4fb0', '#e8568c', '#f5efe0']; for (let k = 0; k < 18; k++) { const a = Math.PI + k * Math.PI / 18, b = a + Math.PI / 18; x.fillStyle = c[k % 8]; x.beginPath(); x.moveTo(w * 0.5, h); x.lineTo(w * 0.5 + Math.cos(a) * w, h + Math.sin(a) * w); x.lineTo(w * 0.5 + Math.cos(b) * w, h + Math.sin(b) * w); x.fill(); } x.fillStyle = '#fff3c9'; x.beginPath(); x.arc(w / 2, h, h * 0.3, 0, 7); x.fill(); x.fillStyle = '#f9a03a'; x.beginPath(); x.arc(w / 2, h, h * 0.24, 0, 7); x.fill(); },
  pipa: (x, w, h) => { x.fillStyle = '#2d86b8'; x.fillRect(0, 0, w, h); spray(x, 140, '#8fd6ee', w, h, h * 0.18); for (const [a, b, r, c, d, g] of [[0.27, 0.36, 0.26, '#ffd23f', '#e8432e', 0.3], [0.7, 0.3, 0.2, '#3fd07a', '#fff', -0.35], [0.52, 0.72, 0.15, '#ff7ab0', '#5a2d82', 0.15]]) { x.save(); x.translate(w * a, h * b); x.rotate(g); const s = h * r; x.fillStyle = c; x.beginPath(); x.moveTo(0, -s); x.lineTo(s * 0.8, 0); x.lineTo(0, s); x.lineTo(-s * 0.8, 0); x.fill(); x.fillStyle = d; x.beginPath(); x.moveTo(0, -s); x.lineTo(s * 0.8, 0); x.lineTo(0, 0); x.fill(); x.beginPath(); x.moveTo(0, s); x.lineTo(-s * 0.8, 0); x.lineTo(0, 0); x.fill(); x.strokeStyle = '#16202a'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, s); x.bezierCurveTo(s * 0.6, s * 1.5, -s * 0.6, s * 1.9, s * 0.3, s * 2.6); x.stroke(); x.restore(); } },
  onda: (x, w, h) => { const c = ['#134a6b', '#1f7fa3', '#36b3b8', '#ffd76a', '#ff8f4d', '#e2504a']; c.forEach((k, i) => { x.fillStyle = k; x.beginPath(); x.moveTo(0, h); for (let a = 0; a <= 40; a++) x.lineTo(w * a / 40, h * (0.12 + i * 0.15) + Math.sin(a / 40 * 9 + i * 1.3) * h * 0.09); x.lineTo(w, h); x.fill(); }); },
};
const placa = (t, f, c) => cv(512, 128, (x, w, h) => { x.fillStyle = f; x.fillRect(0, 0, w, h); x.strokeStyle = c; x.lineWidth = 6; x.strokeRect(9, 9, w - 18, h - 18); x.fillStyle = c; x.font = '800 78px "Saira Condensed",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, w / 2, h / 2 + 5, w - 50); });

export function montarFavela(grupo) {
  const { cena, L, contato, solido, sr, tufo, caixote, barril, conteiner, jersey, carro, sacos, poeira, barraca, fio, morro, fechar } = oficina(grupo, 'vMu.z>13.99?4.:vMu.z>-3.99?2.:0.');
  const cil = (l, x, y, z, r, h, c, r2 = r, n = 14) => L[l].geo(new THREE.CylinderGeometry(r2, r, h, n), mat4(x, y + h / 2, z), c);
  const barra = (l, a, b, r, c) => { const o = new THREE.Object3D(); o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); o.updateMatrix(); L[l].geo(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 6), o.matrix, c); };
  const painel = (tex, w, h, x, y, z, ry, transp) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, transparent: !!transp, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; cena.add(m); return m; };
  const mural = (k, w, h, x, y, z, ry, transp) => painel(cv(1024, Math.round(1024 * h / w), MURAIS[k]), w, h, x, y, z, ry, transp);

  // ---- chão e níveis ----
  const piso = (l, x0, z0, x1, z1, y, c) => L[l].poli([V(x0, y, z1), V(x1, y, z1), V(x1, y, z0), V(x0, y, z0)], c);
  piso('concreto', -66, -21, 66, -4, 0, 0xb5ada0); piso('concreto', -66, -30, 66, -21, 0, 0xc4c4c6); piso('concreto', -66, -66, 66, -30, 0, 0xa8a196);
  for (let x = -57; x < 58; x += 4) L.liso.caixa(x, 0.006, -25.6, 2, 0.012, 0.16, 0xf0c64a);
  for (const z of [-21, -30]) L.concreto.caixa(0, 0.05, z, 132, 0.1, 0.3, 0xc9c2b6);
  for (let k = 0; k < 7; k++) L.liso.caixa(0.5, 0.007, -29.2 + k * 1.2, 3.4, 0.014, 0.6, 0xf2f0ea); // faixa de pedestre
  for (const s of [-1, 1]) piso('concreto', s < 0 ? -150 : 66, -66, s < 0 ? -66 : 150, 66, -0.05, 0x9a9488);
  for (const [y, z0] of [[2, -4], [4, 14]]) {
    L.concreto.caixa(0, y / 2 + (y - 2) / 4, (z0 + 66) / 2, 132, y - (y - 2) / 2 - 0.02, 66 - z0, y === 2 ? 0xa8a093 : 0xaea394); colisor(-66, 0, z0, 66, y, 66);
    piso('concreto', -66, z0, 66, y === 2 ? 14 : 66, y, y === 2 ? 0xb8aea0 : 0xb4aa9c); L.concreto.caixa(0, y - 0.07, z0 - 0.04, 132, 0.16, 0.16, 0xe6e0d4);
  }
  // escadas; a do meio tem espelhos coloridos
  const AZ = [0x9a5a4c, 0xa89468, 0x5d7886, 0x6d8470, 0xb5ae9e, 0x8c8078];
  for (const [y, zf] of [[0, -4], [2, 14]]) for (const [cx, w] of [[0.5, 5], [21, 4], [-22, 4], [47, 6], [-47, 6]]) {
    for (let k = 0; k < 8; k++) {
      const h = (k + 1) * 0.25, z = zf - 3.75 + k * 0.5; solido('concreto', cx, y, z, w, h - (k === 7 ? 0.003 : 0), 0.5, 0xddd4c6, false); const c = G.colisores.at(-1); c.y1 = y + h; c.degrau = true;
      if (w === 5) for (let i = 0; i < 16; i++) L.azulejo.caixa(cx - w / 2 + (i + 0.5) * w / 16, y + h - 0.125, z - 0.252, w / 16 - 0.02, 0.2, 0.012, AZ[(i * 5 + k * 7 + ((i * k) % 3)) % 6]);
    }
    contato(cx - w / 2, zf - 4, cx + w / 2, zf, y, 0.5, 0.4);
    for (const s of [-1, 1]) { const x = cx + s * (w / 2 + 0.05); barra('metal', V(x, y + 0.95, zf - 4), V(x, y + 2.95, zf), 0.035, 0x3a7d6a); for (const t of [0, 0.5, 1]) barra('metal', V(x, y + t * 2, zf - 4 + t * 4), V(x, y + t * 2 + 0.95, zf - 4 + t * 4), 0.028, 0x3a7d6a); }
  }
  // muretas nas beiradas
  const mureta = (x0, x1, y, z) => { const w = x1 - x0, c = (x0 + x1) / 2, n = Math.max(1, Math.round(w / 5)); colisor(x0, y, z - 0.12, x1, y + 0.95, z + 0.12); L.tijolo.caixa(c, y + 0.44, z, w, 0.88, 0.2); L.concreto.caixa(c, y + 0.91, z, w + 0.04, 0.09, 0.28, 0xd8d2c6); for (let k = 0; k <= n; k++) L.concreto.caixa(x0 + 0.1 + (w - 0.2) * k / n, y + 0.45, z, 0.22, 0.9, 0.25, 0xc9c2b6); };
  for (const [y, z] of [[2, -3.8], [4, 14.2]]) for (const [a, b] of [[-60, -50.1], [-43.9, -24.1], [-19.9, -2.1], [3.1, 18.9], [23.1, 43.9], [50.1, 60]]) mureta(a, b, y, z);

  // ---- casas ----
  const DIR = { n: [0, -1], s: [0, 1], l: [1, 0], o: [-1, 0] };
  const caixaDagua = (x, y, z, r = 0.62) => { cil('liso', x, y, z, r * 0.86, r * 1.15, 0x2f78c4, r, 20); cil('liso', x, y + r * 1.15, z, r * 1.06, 0.07, 0x3a88d6, r * 1.06, 20); cil('liso', x, y + r * 1.2, z, r * 0.9, 0.16, 0x3a88d6, r * 0.3, 20); };
  const parabolica = (x, y, z, a) => { barra('metal', V(x, y, z), V(x, y + 0.7, z), 0.03, 0x8a8e90); L.metal.geo(new THREE.SphereGeometry(0.5, 16, 5, 0, 6.29, 0, 0.85), mat4(x + Math.sin(a) * 0.3, y + 0.55, z + Math.cos(a) * 0.3, -2.2, a, 0, 1), 0xc8cbcc); };
  const varal = (a, b) => { fio(a, b, 0.12); const n = Math.floor(a.distanceTo(b) / 0.62); for (let k = 0; k < n; k++) { if (sr() < 0.2) continue; const p = a.clone().lerp(b, (k + 0.5) / n), d = b.clone().sub(a).normalize().multiplyScalar(0.2 + sr() * 0.06), h = 0.45 + sr() * 0.4, y = p.y - 0.1; L.pano.poli([V(p.x - d.x, y - h, p.z - d.z), V(p.x + d.x, y - h, p.z + d.z), V(p.x + d.x, y, p.z + d.z), V(p.x - d.x, y, p.z - d.z)], ROUPA[(sr() * 7) | 0]); } };

  function casa(x, z, w, d, y, pisos, faces, { cores = null, vao = 0, topo = null, loja = null, lisa = '' } = {}) {
    const PH = 2.85, h = pisos * PH; colisor(x - w / 2, y + vao, z - d / 2, x + w / 2, y + h + 0.6, z + d / 2);
    if (!vao) contato(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y, 1.4, 0.6);
    const reb = cores || CORES[(sr() * CORES.length) | 0];
    for (let p = 0; p < pisos; p++) {
      const y0 = y + p * PH; if (y0 + 1 < y + vao) continue;
      const r = sr(), tipo = cores ? 'reboco' : r < (p ? 0.56 : 0.34) ? 'tijolo' : r < 0.78 ? 'cru' : 'reboco', av = p ? 0.1 + sr() * 0.14 : 0.01 + sr() * 0.02, W = w + av * 2, D = d + av * 2;
      const cor = tipo === 'reboco' ? (sr() < 0.7 ? reb : CORES[(sr() * CORES.length) | 0]) : tipo === 'cru' ? 0xb9b2a6 : 0xffffff;
      L[tipo === 'cru' ? 'concreto' : tipo].caixa(x, y0 + PH / 2, z, W, PH, D, cor);
      if (p) L.concreto.caixa(x, y0, z, W + 0.16, 0.2, D + 0.16, 0xc4bdb0);
      if (tipo === 'tijolo') for (const a of [-1, 1]) for (const b of [-1, 1]) L.concreto.caixa(x + a * (W / 2 - 0.09), y0 + PH / 2, z + b * (D / 2 - 0.09), 0.24, PH, 0.24, 0xb8b1a5);
      if (!p && tipo === 'reboco') L.liso.caixa(x, y0 + 0.45, z, W + 0.03, 0.9, D + 0.03, new THREE.Color(cor).multiplyScalar(0.62).getHex()); // barrado
      for (const f of faces) {
        if (lisa.includes(f)) continue;
        const [nx, nz] = DIR[f], F = nx ? d : w, m = (nx ? W : D) / 2;
        const cx = (l, s, yy, a, b, c, fora, co) => L[l].caixa(x + nx * (m + fora) + (nx ? 0 : s), y0 + yy, z + nz * (m + fora) + (nx ? s : 0), nx ? c : a, b, nx ? a : c, co);
        const n = Math.max(1, Math.floor(F / 2.5)), pc = (sr() * n) | 0;
        for (let k = 0; k < n; k++) {
          const s = (k + 0.5) * F / n - F / 2, q = sr();
          if (!p && !vao && loja === f && k <= 1) { // porta de enrolar
            if (k) continue; const lw = Math.min(F - 0.6, 3.6), c = PORTAO[(sr() * 6) | 0]; cx('concreto', 0, 1.35, lw + 0.3, 2.7, 0.14, 0, 0xc9c2b6); cx('chapa', 0, 1.25, lw, 2.5, 0.2, 0, c); for (let g = 0; g < 12; g++) cx('chapa', 0, 0.14 + g * 0.205, lw, 0.05, 0.25, 0, c); cx('metal', 0, 2.62, lw + 0.2, 0.3, 0.42, 0.05, 0x777c7f); continue;
          }
          if (!p && !vao && loja !== f && k === pc) { const c = PORTAO[(sr() * 6) | 0]; cx('concreto', s, 1.12, 1.12, 2.24, 0.12, 0, 0xcfc8bb); cx('chapa', s, 1.08, 0.92, 2.12, 0.18, 0, c); for (const g of [0.5, 1.1, 1.7]) cx('chapa', s, g, 0.74, 0.42, 0.22, 0, c); cx('metal', s + 0.34, 1.05, 0.05, 0.16, 0.3, 0, 0xc9c9c4); cx('concreto', s, 0.06, 1.3, 0.12, 0.5, 0.18, 0xc4bdb0); continue; }
          if (loja === f && !p) continue; if (q < 0.1) continue;
          const lg = q < 0.4 ? 0.62 : 1.15, al = q < 0.4 ? 0.62 : 1.05, yy = q < 0.4 ? 1.9 : 1.62, acesa = sr() < 0.2, quadro = sr() < 0.5 ? 0xf2efe8 : 0x9aa0a3;
          cx('liso', s, yy, lg + 0.16, al + 0.16, 0.1, 0, quadro); cx(acesa ? 'luz' : 'vidro', s, yy, lg, al, 0.14, 0, acesa ? 0x6e431c : 0x35485a); if (acesa) for (const q of [-1, 1]) for (let f = 0; f < 3; f++) cx('liso', s + q * lg * (0.44 - f * 0.1), yy, lg * 0.095, al, 0.15 + (f % 2) * 0.012, 0, [0x5c4a35, 0x6b563d, 0x54432f][f]); cx('liso', s, yy, 0.05, al, 0.18, 0, quadro); cx('concreto', s, yy - al / 2 - 0.11, lg + 0.34, 0.09, 0.32, 0.05, 0xd4cdc0);
          if (lg > 1 && sr() < 0.6) { for (let g = -3; g <= 3; g++) cx('metal', s + g * 0.17, yy, 0.022, al + 0.1, 0.022, 0.13, 0x2c3033); for (const g of [-1, 1]) cx('metal', s, yy + g * al * 0.36, lg + 0.12, 0.022, 0.022, 0.13, 0x2c3033); }
          if (p && sr() < 0.24) { cx('chapa', s, yy - al / 2 - 0.48, 0.8, 0.52, 0.34, 0.2, 0xdedfda); cx('metal', s - 0.1, yy - al / 2 - 0.48, 0.42, 0.42, 0.36, 0.2, 0x2a2e31); }
          else if (p && lg > 1 && sr() < 0.42) { const t = nx ? [0, 1] : [1, 0], bx = x + nx * (m + 0.42) + (nx ? 0 : s), bz = z + nz * (m + 0.42) + (nx ? s : 0); varal(V(bx - t[0] * 0.95, y0 + yy - al / 2 - 0.05, bz - t[1] * 0.95), V(bx + t[0] * 0.95, y0 + yy - al / 2 - 0.05, bz + t[1] * 0.95)); }
        }
        if (!vao && !p) { const s = F / 2 - 0.35; cx('liso', s, h / 2, 0.1, h, 0.1, 0.1, 0xe8e6e0); cx('chapa', -s, 1.5, 0.42, 0.55, 0.16, 0.08, 0xb9bcba); cx('metal', -s, 1.52, 0.26, 0.26, 0.2, 0.08, 0x3a4044); cx('liso', -s + 0.1, 2.6, 0.05, 1.7, 0.05, 0.05, 0x2c3033); }
      }
    }
    // cobertura: laje com ferragem à espera ou telha de zinco
    const yt = y + h, t = topo ?? (sr() < 0.68 ? 'laje' : 'zinco'); L.concreto.caixa(x, yt + 0.06, z, w + 0.45, 0.2, d + 0.45, 0xc4bdb0);
    if (t === 'laje') {
      for (const s of [-1, 1]) { L.tijolo.caixa(x + s * (w / 2 - 0.08), yt + 0.5, z, 0.16, 0.7, d); L.tijolo.caixa(x, yt + 0.5, z + s * (d / 2 - 0.08), w, 0.7, 0.16); }
      for (const a of [-1, 1]) for (const b of [-1, 1]) if (sr() < 0.75) { const px = x + a * (w / 2 - 0.12), pz = z + b * (d / 2 - 0.12), hh = 0.9 + sr() * 0.8; L.concreto.caixa(px, yt + hh / 2, pz, 0.26, hh, 0.26, 0xb8b1a5); for (const i of [-1, 1]) for (const j of [-1, 1]) L.metal.caixa(px + i * 0.08, yt + hh + 0.35, pz + j * 0.08, 0.02, 0.7, 0.02, 0x7a4a30); }
      const a = sr() < 0.5 ? -1 : 1, px = x + a * (w / 2 - 1.05), pz = z + (sr() - 0.5) * Math.max(0, d - 2.4); L.tijolo.caixa(px, yt + 0.6, pz, 1.2, 1, 1.2); L.concreto.caixa(px, yt + 1.14, pz, 1.4, 0.1, 1.4, 0xc4bdb0); caixaDagua(px, yt + 1.19, pz, 0.6 + sr() * 0.12);
      if (w > 4 && sr() < 0.8) { const b = -a; for (const s of [-1, 1]) barra('metal', V(x + b * (w / 2 - 0.5), yt + 0.1, z + s * (d / 2 - 0.4)), V(x + b * (w / 2 - 0.5), yt + 2, z + s * (d / 2 - 0.4)), 0.035, 0x7d8284); varal(V(x + b * (w / 2 - 0.5), yt + 1.95, z - d / 2 + 0.4), V(x + b * (w / 2 - 0.5), yt + 1.95, z + d / 2 - 0.4)); }
      if (sr() < 0.6) parabolica(x - a * 0.6, yt + 0.1, z - d / 2 + 0.6, Math.PI - 0.6 + sr());
    } else {
      const inc = 0.13, c = [0xb9c0c2, 0xa8745a, 0x8fa3ab][(sr() * 3) | 0]; L.chapa.geo(new THREE.BoxGeometry(w + 0.9, 0.07, d + 0.9), mat4(x, yt + 0.5, z, inc, 0, 0), c); for (let k = 0; k < (w + 0.8) / 0.32; k++) L.chapa.geo(new THREE.BoxGeometry(0.09, 0.06, d + 0.92), mat4(x - w / 2 - 0.38 + k * 0.32, yt + 0.55, z, inc, 0, 0), c); L.tijolo.caixa(x, yt + 0.3, z, w - 0.1, 0.36, d - 0.1); if (sr() < 0.5) parabolica(x + w * 0.2, yt + 0.6, z, Math.PI + sr());
    }
  }

  // contorno: nível da rua
  casa(-30, -13.5, 8, 6.8, 0, 3, ['l']); casa(-30, -7, 8, 6, 0, 2, ['l']); casa(-31, -19, 6, 4, 0, 2, ['l', 'n'], { topo: 'laje' });
  casa(30, -13.5, 8, 6.8, 0, 2, ['o']); casa(30, -7, 8, 6, 0, 3, ['o']); casa(31, -19, 6, 4, 0, 3, ['o', 'n']);
  for (const [x, w, n] of [[-55, 8.6, 2], [-39.4, 9, 2], [-18.8, 10, 2], [-9.6, 8, 1], [9.5, 8.5, 1], [18.8, 9.6, 2], [39.4, 9, 2], [55, 8.6, 3]]) casa(x, -33, w, 4.6, 0, n, ['s', 'n', 'l', 'o'], { loja: sr() < 0.7 ? 's' : null, topo: n === 2 ? 'laje' : null });
  // nível do meio
  casa(-29.8, -0.2, 8.5, 6.8, 2, 2, ['l', 'n', 's'], { topo: 'laje' }); casa(-29.8, 11.4, 8.5, 4.6, 2, 2, ['l', 'n']);
  casa(29.8, -0.2, 8.5, 6.8, 2, 3, ['o', 'n', 's']); casa(29.8, 11.4, 8.5, 4.6, 2, 3, ['o', 'n'], { topo: 'laje' });
  // nível de cima
  casa(-31, 17.6, 6, 6.8, 4, 2, ['l', 'o', 's']); casa(31, 17.6, 6, 6.8, 4, 3, ['o', 'l', 's']);
  for (const [x, w, n, o] of [[-31.4, 7.2, 2], [-24, 7.6, 3], [-16.2, 7.6, 2], [0, 9.6, 4, { cores: 0xb8ad9a, lisa: 'n', topo: 'laje' }], [16.3, 7.8, 3], [24.2, 7.6, 2], [31.6, 7.2, 3]]) casa(x, 31, w, 6, 4, n, ['n', 's', 'l', 'o'], o);
  // quarteirões, cortados por becos
  casa(-11, -15, 12, 3.8, 0, 2, ['n', 'l', 'o', 's'], { loja: 'n' }); casa(-14, -10.5, 6, 5.1, 0, 3, ['o', 's', 'n']); casa(-8, -10.5, 5.9, 5.1, 0, 2, ['l', 's', 'n'], { topo: 'laje' });
  casa(11, -16.3, 12, 3.5, 0, 2, ['n', 'l', 'o', 's'], { loja: 'n' }); casa(8, -9.7, 5.9, 3.5, 0, 2, ['n', 'o', 's']); casa(14, -9.7, 6, 3.5, 0, 3, ['n', 'l', 's']);
  casa(-11, 1.8, 12, 3.5, 2, 2, ['n', 'l', 'o', 's'], { loja: 'l' }); casa(-14, 8, 6, 3.1, 2, 3, ['n', 'o', 's']); casa(-8, 8, 5.9, 3.1, 2, 2, ['n', 'l', 's'], { topo: 'laje' });
  casa(9, 4.8, 5.9, 9.5, 2, 2, ['n', 'o', 's']); casa(14.5, 2.4, 5, 4.6, 2, 3, ['n', 'l', 's']); casa(14.5, 7.2, 5, 4.8, 2, 2, ['l', 's'], { topo: 'laje' });
  casa(21.3, 5.6, 8.5, 4, 2, 3, ['n', 's'], { vao: 4.2 }); casa(-21.3, 5.8, 8.5, 4, 2, 3, ['n', 's'], { vao: 4.2 });
  for (const s of [-1, 1]) { const z = s < 0 ? 5.8 : 5.6; L.concreto.caixa(s * 21.3, 5.62, z, 8.6, 0.3, 4.3, 0xc4bdb0); for (const f of [-1.7, 0, 1.7]) L.concreto.caixa(s * 21.3, 5.4, z + f, 8.6, 0.3, 0.26, 0xb8b1a5); }
  casa(6.5, 22, 3, 5, 4, 2, ['n', 'l', 'o', 's'], { topo: 'laje' }); casa(-6.5, 22, 3, 5, 4, 1, ['n', 'l', 'o', 's'], { topo: 'laje' });
  setores();
  colisor(-66, 0, -66, 66, 40, -58.6, true); colisor(-66, 0, -66, -59.4, 40, 66, true); colisor(59.4, 0, -66, 66, 40, 66, true); colisor(-66, 0, 58.6, 66, 40, 66, true);

  // ---- zonas novas: baixada, laterais, pontos A e B e o alto ----
  function setores() {
    const T = ['n', 's', 'l', 'o'], lados = (f) => { for (const s of [-1, 1]) f(s, s < 0 ? 'l' : 'o', s < 0 ? 'o' : 'l'); };
    // casario de fora, encostado no limite do mapa
    lados((s, d) => { for (const [z, p, y, n] of [[-54, 8.6, 0, 2], [-45, 8.8, 0, 3], [-36, 8.8, 0, 2], [-26, 10.6, 0, 3], [-16, 8.8, 0, 2], [-7.7, 7.4, 0, 3], [0.6, 8.8, 2, 2], [9.6, 8.6, 2, 3], [18.6, 8.8, 4, 2], [27.6, 8.8, 4, 3], [36.6, 8.8, 4, 2], [45.6, 8.8, 4, 3], [54.6, 8.8, 4, 2]]) casa(s * 62.6, z, 6.2, p, y, n, [d], { loja: sr() < 0.3 ? d : null }); });
    for (let k = -5; k <= 5; k++) { casa(k * 10.8, -61.8, 10.5, 6.2, 0, 2 + ((k * 7 + 70) % 2), ['s'], { loja: k % 3 ? null : 's' }); casa(k * 10.8, 61.8, 10.5, 6.2, 4, 2 + ((k * 5 + 71) % 2), ['n']); }
    // baixada: quarteirões entre a base do ataque e a avenida
    lados((s) => { casa(s * 13, -43.5, 11.6, 5.4, 0, 2, T, { loja: 'n' }); casa(s * 31, -43.5, 11.6, 5.4, 0, s < 0 ? 3 : 2, T); casa(s * 50, -43.5, 8.6, 5.4, 0, 2, T, { topo: 'laje' }); });
    // laterais
    lados((s, d, e) => {
      casa(s * 38, -15, 8, 11.6, 0, s < 0 ? 3 : 2, T, { loja: e }); casa(s * 38, -6.6, 8, 5.2, 0, 3, [e]);
      casa(s * 38, -0.2, 8, 6.8, 2, 2, [e, 's'], { topo: 'laje' }); casa(s * 38, 11.4, 8, 4.6, 2, s < 0 ? 2 : 3, [e, 'n']);
      casa(s * 38, 36.8, 7, 4.8, 4, 2, T); casa(s * 54.2, 36.8, 10.2, 4.8, 4, 3, T);
      casa(s * 15.5, 44, 11, 5.4, 4, s < 0 ? 2 : 3, T, { loja: 's' }); casa(s * 31, 44, 9, 5.4, 4, 2, T); casa(s * 48.6, 44.6, 10.4, 5.4, 4, s < 0 ? 3 : 2, T);
    }); casa(0, 44, 9, 5.4, 4, 3, T, { topo: 'laje' });

    // ---- ponto A: pátio do baile, com contêineres e paredão ----
    piso('concreto', 35, 14.6, 59.5, 34, 4.008, 0xaeaaa2);
    conteiner(37.6, 24.6, 4, 'z', 0x5f3226); conteiner(53.4, 24.6, 4, 'z', 0x33464f); conteiner(53.4, 24.2, 6.58, 'z', 0x6a6248); conteiner(43.2, 31.6, 4, 'x', 0x3f4a3c);
    carro(43.6, 19.4, 4, 0, 0x74787a); jersey(49.6, 18.8, 4); jersey(51.7, 18.8, 4); sacos(49.4, 27.4, 4, 2.6, 'x', 5); caixote(40.4, 27.8, 1.2, 4); caixote(41.6, 27.9, 1.05, 4); caixote(56.8, 17.2, 1.2, 4); caixote(56.7, 18.5, 1.1, 4);
    solido('concreto', 57.6, 4, 30.2, 3.4, 0.9, 6, 0x8f8a80); for (const z of [28.2, 30.2, 32.2]) { solido('liso', 58.4, 4.9, z, 1.1, 2.4, 1.6, 0x141517); for (const [b, r] of [[0.55, 0.42], [1.5, 0.42], [2.16, 0.16]]) { L.liso.geo(new THREE.CylinderGeometry(r, r, 0.05, 26).rotateZ(Math.PI / 2), mat4(57.84, 4.9 + b, z), 0x2b2e32); L.liso.geo(new THREE.CylinderGeometry(r * 0.8, r * 0.5, 0.07, 26).rotateZ(Math.PI / 2), mat4(57.83, 4.9 + b, z), 0x08090a); } }
    for (const z of [26.6, 33.6]) { barra('metal', V(56.4, 4.9, z), V(56.4, 9.4, z), 0.06, 0x3a3e41); colisor(56.3, 4, z - 0.1, 56.5, 9.4, z + 0.1); } for (const y of [9, 9.4]) barra('metal', V(56.4, y, 26.6), V(56.4, y, 33.6), 0.05, 0x3a3e41); for (let k = 0; k < 6; k++) { L.metal.caixa(56.3, 8.7, 27.4 + k * 1.1, 0.34, 0.4, 0.34, 0x18191b); L.luz.caixa(56.12, 8.66, 27.4 + k * 1.1, 0.02, 0.24, 0.24, 0xffd9a0); }

    // ---- ponto B: obra parada, laje sobre pilares ----
    piso('concreto', -59.5, 14.6, -35, 34, 4.008, 0x857d72);
    for (const x of [-52, -47.4, -42.8, -38.2]) for (const z of [18.8, 23.6, 28.4]) { solido('concreto', x, 4, z, 0.42, 3.3, 0.42, 0x9c968b); L.concreto.caixa(x, 8.3, z, 0.36, 1.4, 0.36, 0x9c968b); for (const a of [-1, 1]) for (const b of [-1, 1]) barra('metal', V(x + a * 0.12, 8.9, z + b * 0.12), V(x + a * 0.16, 10 + sr() * 0.4, z + b * 0.12), 0.012, 0x6a3e28); }
    L.concreto.caixa(-45.1, 7.45, 23.6, 15, 0.3, 11, 0x958f85); colisor(-52.6, 7.3, 18.1, -37.6, 7.6, 29.1); for (const z of [18.8, 23.6, 28.4]) L.concreto.caixa(-45.1, 7.15, z, 14.6, 0.34, 0.26, 0x8d877d);
    for (let k = 0; k < 9; k++) barra('madeira', V(-51 + k * 1.5, 4, 20.6 + (k % 3) * 0.4), V(-51 + k * 1.5, 7.2, 20.6 + (k % 3) * 0.4), 0.045, 0x9a8260);
    for (const [x, z, w, d, h] of [[-49.6, 26, 2.6, 0.9, 1.15], [-40.4, 20.4, 0.9, 2.2, 1.2], [-44.6, 30.6, 3.4, 0.9, 1.3], [-55.6, 22.4, 0.9, 2.6, 1.1]]) { solido('tijolo', x, 4, z, w, h, d, 0xe0dad2); L.tijolo.caixa(x + 0.1, 4 + h + 0.1, z, w * 0.6, 0.2, d * 0.6, 0xe0dad2); }
    solido('tijolo', -40.4, 4, 28.4, 4.2, 2.2, 0.16, 0xffffff); sacos(-47.4, 18.2, 4, 2.4, 'x', 4); caixote(-36.4, 24.4, 1.2, 4); caixote(-36.5, 25.7, 1.1, 4); conteiner(-55.4, 30.6, 4, 'x', 0x56605e); carro(-40.6, 16.6, 4, 0, 0x4b4038, true);
    { const M = mat4(-53.6, 4, 26.4, 0, 0.5, 0); L.metal.geo(new THREE.CylinderGeometry(0.34, 0.5, 0.7, 18), M.clone().multiply(mat4(0, 0.95, 0, 0.5)), 0x8a7a3c); L.metal.geo(new THREE.CylinderGeometry(0.5, 0.36, 0.4, 18), M.clone().multiply(mat4(0, 0.5, -0.24, 0.5)), 0x8a7a3c); for (const a of [-0.45, 0.45]) L.metal.geo(new THREE.BoxGeometry(0.06, 1, 0.06), M.clone().multiply(mat4(a, 0.5, 0)), 0x3a3c3c); colisor(-54.1, 4, 25.9, -53.1, 5.3, 26.9); }
    poeira(-45, 23, 4.01, 9, 120); { const g = new THREE.ConeGeometry(1.7, 1, 26, 4), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const r = 1 + 0.12 * Math.sin(p.getX(k) * 5) * Math.cos(p.getZ(k) * 6); p.setX(k, p.getX(k) * r); p.setZ(k, p.getZ(k) * r); } g.computeVertexNormals(); L.concreto.geo(g, mat4(-57, 4.45, 17.6), 0xb09a74); colisor(-58, 4, 16.6, -56, 4.8, 18.6); }

    // cobertura nas ruas novas
    carro(50.6, -15.6, 0, Math.PI / 2, 0x6a3a30); carro(-50.8, -14, 0, -Math.PI / 2, 0x3d4348); jersey(46, -12.4); jersey(-46.4, -13.6); jersey(-44.3, -13.6); caixote(43.4, -9.4, 1.2); caixote(43.5, -10.7, 1.1); caixote(-43.4, -8.8, 1.2);
    conteiner(56, 4.6, 2, 'z', 0x4d5a58); conteiner(-56, 5.4, 2, 'z', 0x6b4a34); carro(45, 0.2, 2, Math.PI / 2, 0x2f3a44); sacos(48.6, 6.4, 2, 2.4, 'x', 5); sacos(-47.6, 5.8, 2, 2.6, 'x', 5); caixote(-43.4, 0.4, 1.2, 2); caixote(-43.5, 1.7, 1.1, 2); jersey(30, 6.2, 2, 'z'); jersey(-30.4, 6.4, 2, 'z');
    carro(3.6, -37.4, 0, 0, 0x808486); carro(-29, -37.6, 0, Math.PI, 0x5a2f2a, true); jersey(-2.6, -33.4); caixote(24.6, -35.6, 1.2); caixote(25.8, -35.7, 1.1); conteiner(46.8, -37.6, 0, 'x', 0x35424a); conteiner(-47.4, -38, 0, 'x', 0x5c3a2a); sacos(-29.4, -31.4, 0, 2.4, 'x', 4); sacos(29.6, -31.6, 0, 2.6, 'x', 4);
    conteiner(-24, -53.4, 0, 'x', 0x59604f); conteiner(26, -54.4, 0, 'x', 0x5f3226); carro(-14, -56, 0, 0, 0x33383c); carro(15, -49, 0, Math.PI, 0x6d6a60);
    carro(-8.6, 37.2, 4, 0, 0x4a5258); carro(24, 37.6, 4, 0, 0x7c7a72); jersey(3.6, 36, 4); jersey(-22, 36.4, 4); jersey(-24.1, 36.4, 4); caixote(9, 39.6, 1.2, 4); sacos(45.4, 38.6, 4, 2.4, 'x', 4); sacos(-45.4, 38.6, 4, 2.4, 'x', 4); conteiner(-28, 54.6, 4, 'x', 0x3f4a3c); conteiner(30, 54.4, 4, 'x', 0x59402f); caixote(-31.6, 24.4, 1.2, 4); caixote(31.4, 25.6, 1.2, 4);
    for (const [x, z, y] of [[47, -26, 0], [-47, -24, 0], [0, -36, 0], [46, 4, 2], [-46, 3, 2], [0, 38, 4], [46, 23, 4], [28, -38, 0], [-20, -50, 0]]) poeira(x, z, y + 0.01, 5, 34);
    for (const [x, y, z] of [[42.4, 0, -5], [-42.4, 0, -20], [34.6, 0, -30.4], [59, 4, 20], [-59, 4, 33], [12.6, 4, 33.6], [-12.6, 4, 28.4], [21.6, 4, 47], [-26, 4, 41], [42.3, 2, 13], [-42.3, 2, -3], [7, 0, -46.4], [-19.4, 0, -40.6], [44.6, 0, -46]]) tufo(x, y + 0.1, z, 0.6, 9);
    mural('drn', 5, 2, -42.18, 3.9, 11.2, -Math.PI / 2, true); mural('drn', 4.6, 1.9, 13, 1.7, -40.6, 0, true);
  }

  // ---- grafites e letreiros ----
  mural('drn', 7.6, 3.4, 0, 6.6, 27.83, Math.PI, true); mural('alta', 8.4, 1.75, -11.2, 1, -4.13, Math.PI, true); mural('drn', 5.4, 1.75, 11, 1, -4.13, Math.PI, true);
  mural('alta', 6.4, 1.6, 11, 3.04, 13.87, Math.PI, true); mural('drn', 4, 1.7, 5.86, 3.35, 7.4, -Math.PI / 2, true);
  for (let [t, f, c, x, y, z, r] of [['BAR DO ZECA', '#d8322a', '#fff6d8', -11, 3.05, -17.16, Math.PI], ['MERCEARIA DA NINA', '#f4c430', '#17427a', 11, 3.05, -18.3, Math.PI], ['BARBEARIA', '#14507d', '#ffffff', -4.72, 5.05, 1.8, Math.PI / 2], ['AÇAÍ', '#5a2d82', '#ffe9ff', -18.8, 3.05, -30.42, 0], ['LAN HOUSE', '#12804a', '#eaffd8', 18.8, 3.05, -30.42, 0]]) { x += Math.sin(r) * 0.36; z += Math.cos(r) * 0.36; painel(placa(t, f, c), 3.1, 0.78, x, y, z, r); const s = Math.abs(Math.cos(r)) > 0.5; L.metal.caixa(x - Math.sin(r) * 0.05, y, z - Math.cos(r) * 0.05, s ? 3.2 : 0.08, 0.88, s ? 0.08 : 3.2, 0x2c3033); }

  // ---- veículos ----
  const kombi = (x, z, ry, cor) => {
    const s = new THREE.Shape(); s.moveTo(-2.1, 0.32); s.lineTo(2.08, 0.32); s.quadraticCurveTo(2.2, 0.5, 2.16, 1.02); s.lineTo(1.86, 1.72); s.quadraticCurveTo(1.78, 1.94, 1.5, 1.95); s.lineTo(-1.8, 1.95); s.quadraticCurveTo(-2.08, 1.94, -2.12, 1.66); s.lineTo(-2.16, 0.5); s.closePath();
    const corpo = new THREE.ExtrudeGeometry(s, { depth: 1.52, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.1, bevelSegments: 3, curveSegments: 8 }).translate(0, 0, -0.76); const M = mat4(x, 0, z, 0, ry, 0), p = (l, a, b, c, w, h, d, co, rz = 0) => L[l].geo(new THREE.BoxGeometry(w, h, d), M.clone().multiply(mat4(a, b, c, 0, 0, rz)), co);
    L.liso.geo(corpo, M, 0xf4f1e8); p('liso', -0.01, 0.72, 0, 4.36, 0.6, 1.76, cor); p('liso', 0, 1.05, 0, 4.36, 0.05, 1.78, 0xe8e6e0);
    for (const c of [-1, 1]) { for (let k = 0; k < 4; k++) p('vidro', -1.5 + k * 0.92, 1.45, c * 0.862, 0.76, 0.48, 0.03, 0x22303a); for (const a of [-1.35, 1.3]) { const R = M.clone().multiply(mat4(a, 0.34, c * 0.74, Math.PI / 2, 0, 0)); L.liso.geo(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 22), R, 0x1c1d1f); L.metal.geo(new THREE.CylinderGeometry(0.19, 0.19, 0.27, 16), R, 0xd9dadb); } L.luz.geo(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 16), M.clone().multiply(mat4(2.19, 0.78, c * 0.56, 0, 0, Math.PI / 2)), 0x9a8a62); p('liso', -2.2, 0.8, c * 0.64, 0.04, 0.3, 0.13, 0xb82a22); }
    p('vidro', 2.05, 1.42, 0, 0.04, 0.6, 1.4, 0x22303a, 0.4); p('vidro', -2.17, 1.5, 0, 0.04, 0.4, 1.2, 0x22303a); p('metal', 2.24, 0.42, 0, 0.1, 0.14, 1.74, 0xd9dadb); p('metal', -2.24, 0.42, 0, 0.1, 0.14, 1.74, 0xd9dadb);
    const v = Math.abs(Math.sin(ry)) > 0.7, a = v ? 0.95 : 2.25, b = v ? 2.25 : 0.95; colisor(x - a, 0, z - b, x + a, 1.98, z + b); contato(x - a + 0.1, z - b + 0.1, x + a - 0.1, z + b - 0.1, 0, 0.7, 0.8);
  };
  kombi(11.5, -22.6, 0, 0x3f9fb8); kombi(-24.4, -13.6, Math.PI / 2, 0xe07a3c); kombi(-16, -28.4, Math.PI, 0x5b9a5a);
  const moto = (x, y, z, ry, cor) => { const M = mat4(x, y, z, 0, ry, -0.06), p = (l, g, a, b, c, rx, r2, rz, co) => L[l].geo(g, M.clone().multiply(mat4(a, b, c, rx, r2, rz)), co); for (const a of [-0.62, 0.64]) { p('liso', new THREE.TorusGeometry(0.27, 0.06, 8, 24), a, 0.33, 0, 0, 0, 0, 0x1c1d1f); p('metal', new THREE.CylinderGeometry(0.08, 0.08, 0.12, 12), a, 0.33, 0, Math.PI / 2, 0, 0, 0xb9bcbe); } const B = (a, b, c) => new THREE.BoxGeometry(a, b, c); p('liso', new THREE.SphereGeometry(0.22, 14, 10).scale(1.35, 0.8, 0.8), 0.14, 0.82, 0, 0, 0, 0.2, cor); p('liso', B(0.72, 0.1, 0.24), -0.42, 0.8, 0, 0, 0, -0.08, 0x202225); p('metal', B(0.4, 0.3, 0.26), 0, 0.42, 0, 0, 0, 0, 0x6d7274); p('metal', B(0.05, 0.78, 0.05), 0.52, 0.68, 0.08, 0, 0, 0.35, 0xb9bcbe); p('metal', B(0.05, 0.78, 0.05), 0.52, 0.68, -0.08, 0, 0, 0.35, 0xb9bcbe); p('metal', B(0.04, 0.04, 0.68), 0.36, 1.06, 0, 0, 0, 0, 0x2a2d30); p('luz', new THREE.SphereGeometry(0.09, 10, 8), 0.52, 0.92, 0, 0, 0, 0, 0x9a8a62); p('liso', B(0.4, 0.05, 0.2), -0.75, 0.68, 0, 0, 0, 0.2, cor); p('metal', new THREE.CylinderGeometry(0.045, 0.06, 0.7, 10), -0.42, 0.32, 0.17, 0, 0, Math.PI / 2, 0xc9cccd); const v = Math.abs(Math.sin(ry)) > 0.7; colisor(x - (v ? 0.3 : 0.9), y, z - (v ? 0.9 : 0.3), x + (v ? 0.3 : 0.9), y + 1, z + (v ? 0.9 : 0.3)); contato(x - (v ? 0.1 : 0.8), z - (v ? 0.8 : 0.1), x + (v ? 0.1 : 0.8), z + (v ? 0.8 : 0.1), y, 0.4, 0.6); };
  moto(-5.6, 0, -18.1, 0.3, 0xc22f2a); moto(-7.2, 0, -18.1, 0.25, 0x2a5fb0); moto(17.9, 0, -9, Math.PI / 2, 0xe0a52c); moto(-24.6, 2, 0.8, Math.PI / 2, 0x2f9a5a);

  // ---- coberturas ----
  const cx2 = (x, z, t, y = 0) => { caixote(x, z, t, y); };
  for (const [x, z, t, y] of [[4.1, -10, 1.2, 0], [4.2, -11.3, 1.1, 0], [23.9, -13.4, 1.25, 0], [22.6, -13.6, 1.15, 0], [-18.2, -9.4, 1.2, 0], [4.9, 3.6, 1.2, 2], [-4, 6.6, 1.2, 2], [23.9, 1.4, 1.2, 2], [18.4, 9.2, 1.15, 2], [-18.1, 2.4, 1.2, 2], [-10.5, -1.6, 1.15, 2], [10.6, -1.7, 1.15, 2]]) cx2(x, z, t, y);
  caixote(23.4, -13.5, 1, 1.25); caixote(4.15, -10.6, 1, 1.2);
  const lata = (x, y, z, c) => { cil('chapa', x, y, z, 0.4, 1.13, c, 0.4, 26); for (const h of [0.03, 0.4, 0.76, 1.12]) L.chapa.geo(new THREE.TorusGeometry(0.4, 0.024, 6, 26).rotateX(Math.PI / 2), mat4(x, y + h, z), c); colisor(x - 0.42, y, z - 0.42, x + 0.42, y + 1.15, z + 0.42); contato(x - 0.35, z - 0.35, x + 0.35, z + 0.35, y, 0.6); };
  for (const [x, y, z, c] of [[-4.4, 0, -16.2, 0x2f74b8], [17.6, 0, -13.9, 0xd0644a], [5.1, 2, 2.3, 0x4f93a8], [-24.5, 2, 9.4, 0xe0b050], [17.6, 2, 0.4, 0x2f74b8], [-17.6, 2, 9.6, 0xd0644a]]) lata(x, y, z, c);
  barraca(-3, -12.4, 0xf0b63c);
  // blocos de concreto, areia e tijolos de obra
  const pilha = (x, y, z, w, d, h) => { solido('tijolo', x, y, z, w, h, d, 0xffffff); L.tijolo.caixa(x + 0.1, y + h + 0.1, z - 0.05, w * 0.6, 0.2, d * 0.7, 0xffffff); }; pilha(-2.8, 2, 11.4, 1.6, 0.8, 0.95); pilha(24.4, 2, 9.9, 0.9, 1.7, 1); pilha(-17.7, 0, -13.2, 0.9, 1.8, 1);

  // ---- ponto A: quadra ----
  piso('concreto', 10, 15.2, 27.8, 27.8, 4.012, 0x5f6b60); piso('concreto', 11.2, 16.4, 26.8, 26.8, 4.02, 0x56646c);
  const li = (x, z, w, d) => L.liso.caixa(x, 4.026, z, w, 0.014, d, 0xf4f2ea); li(19, 16.4, 15.6, 0.1); li(19, 26.8, 15.6, 0.1); li(11.2, 21.6, 0.1, 10.4); li(26.8, 21.6, 0.1, 10.4);
  for (let k = 0; k < 40; k++) { const a = k / 40 * 6.283; L.liso.geo(new THREE.BoxGeometry(0.1, 0.014, 0.4), mat4(19 + Math.cos(a) * 2.4, 4.026, 21.6 + Math.sin(a) * 2.4, 0, -a, 0), 0xf4f2ea); }
  for (const [x, s] of [[27.3, 1], [10.5, -1]]) { const z = 21.6; for (const a of [-1.5, 1.5]) { barra('metal', V(x, 4, z + a), V(x, 6.1, z + a), 0.05, 0xf4f2ea); barra('metal', V(x, 6.1, z + a), V(x + s * 0.6, 4, z + a), 0.03, 0xf4f2ea); colisor(x - 0.07, 4, z + a - 0.07, x + 0.07, 6.1, z + a + 0.07); } barra('metal', V(x, 6.1, z - 1.5), V(x, 6.1, z + 1.5), 0.05, 0xf4f2ea); for (let k = 0; k < 9; k++) barra('metal', V(x, 6.1, z - 1.5 + k * 0.375), V(x + s * 0.6, 4, z - 1.5 + k * 0.375), 0.007, 0xdadcd8); for (let k = 1; k < 6; k++) barra('metal', V(x + s * 0.1 * k, 6.1 - k * 0.35, z - 1.5), V(x + s * 0.1 * k, 6.1 - k * 0.35, z + 1.5), 0.007, 0xdadcd8); }
  // alambrado atrás da quadra
  for (let x = 12.85; x <= 27.7; x += 2.45) barra('metal', V(x, 4, 27.75), V(x, 7.6, 27.75), 0.045, 0x3a7d6a); for (const y of [4.1, 5.9, 7.6]) barra('metal', V(12.85, y, 27.75), V(27.6, y, 27.75), 0.035, 0x3a7d6a);
  { const t = cv(64, 64, (x) => { x.strokeStyle = '#cfd6d2'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, 0); x.lineTo(64, 64); x.moveTo(64, 0); x.lineTo(0, 64); x.stroke(); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(74, 18); const m = new THREE.Mesh(new THREE.PlaneGeometry(14.8, 3.6), new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.35, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.5 })); m.position.set(20.2, 5.8, 27.75); cena.add(m); }
  solido('concreto', 14, 4, 21, 0.9, 1, 3.4, 0xe4ddd0); L.liso.caixa(14, 5.02, 21, 1, 0.06, 3.5, 0xf0b63c); caixote(22, 17.4, 1.2, 4); caixote(23.15, 17.5, 1.05, 4);

  // ---- ponto B: largo da caixa d'água ----
  piso('pedra', -27.8, 15.2, -9.2, 27.8, 4.012, 0xe8cfae); solido('concreto', -14, 4, 21, 1.9, 1.05, 1.9, 0xc9c2b6);
  for (const a of [-1.5, 1.5]) for (const b of [-1.5, 1.5]) { L.concreto.caixa(-14 + a, 7.6, 21 + b, 0.34, 7.2, 0.34, 0xcfc8bc); colisor(-14.17 + a, 4, 20.83 + b, -13.83 + a, 11, 21.17 + b); contato(-14.15 + a, 20.85 + b, -13.85 + a, 21.15 + b, 4, 0.5); }
  for (const y of [7.4, 10.9]) { for (const a of [-1.5, 1.5]) { L.concreto.caixa(-14 + a, y, 21, 0.26, 0.3, 3, 0xc4bdb0); L.concreto.caixa(-14, y, 21 + a, 3, 0.3, 0.26, 0xc4bdb0); } } L.concreto.caixa(-14, 11.2, 21, 4.4, 0.24, 4.4, 0xc4bdb0);
  cil('liso', -14, 11.3, 21, 1.9, 2.9, 0x2f78c4, 2.05, 32); cil('liso', -14, 14.2, 21, 2.15, 0.12, 0x3a88d6, 2.15, 32); cil('liso', -14, 14.3, 21, 2, 0.5, 0x3a88d6, 0.5, 32); for (const y of [12.1, 13.1]) L.liso.geo(new THREE.TorusGeometry(2, 0.05, 6, 36).rotateX(Math.PI / 2), mat4(-14, y, 21), 0x2566a8); barra('liso', V(-14, 4, 21), V(-14, 11.2, 21), 0.12, 0xe8e6e0);
  caixote(-22, 17.4, 1.2, 4); caixote(-23.1, 17.6, 1.05, 4); solido('concreto', -20, 4, 27.2, 3, 0.5, 0.6, 0xd8a25c);

  // ---- postes com gambiarra de fios ----
  const poste = (x, y, z) => { cil('concreto', x, y, z, 0.17, 7.4, 0xc9c2b6, 0.11, 10); for (const h of [6.3, 6.9]) L.madeira.caixa(x, y + h, z, 1.7, 0.1, 0.1, 0x7a6a58); for (const a of [-0.7, -0.25, 0.25, 0.7]) cil('liso', x + a, y + 6.95, z, 0.04, 0.14, 0xd9e2e0, 0.04, 6); cil('chapa', x + 0.3, y + 5.1, z, 0.24, 0.7, 0x9aa3a5, 0.24, 14); barra('metal', V(x, y + 5.6, z), V(x, y + 5.9, z - 1.1), 0.035, 0x8a8e90); L.luz.caixa(x, y + 5.86, z - 1.2, 0.2, 0.07, 0.42, 0xffc98a); L.metal.caixa(x, y + 5.92, z - 1.2, 0.24, 0.06, 0.48, 0x6d7274); colisor(x - 0.16, y, z - 0.16, x + 0.16, y + 7, z + 0.16); contato(x - 0.12, z - 0.12, x + 0.12, z + 0.12, y, 0.4); return V(x, y + 6.9, z); };
  const pe = [poste(-8.4, 0, -20.4), poste(8.4, 0, -20.4), poste(17.6, 0, -20.2), poste(-18.2, 0, -20.2), poste(4.9, 2, -0.6), poste(-17.6, 2, -2.6), poste(17.4, 2, -2.4), poste(-4.2, 4, 15.4), poste(9.2, 4, 15.6), poste(43.2, 0, -20.4), poste(-43.2, 0, -20.4), poste(52.4, 2, 1.5), poste(-52.4, 2, 1.5), poste(35.4, 4, 34.8), poste(-35.4, 4, 34.8), poste(10.5, 0, -46.9), poste(-10.5, 0, -46.9)];
  const liga = (a, b, n = 4) => { for (let k = 0; k < n; k++) { const o = (k - (n - 1) / 2) * 0.42; fio(V(a.x + o, a.y + (k % 2) * 0.1, a.z), V(b.x + o, b.y + (k % 2) * 0.1, b.z), 0.5 + sr() * 0.6); } };
  liga(pe[0], pe[1]); liga(pe[1], pe[2]); liga(pe[3], pe[0]); liga(pe[1], pe[4]); liga(pe[0], pe[5], 3); liga(pe[2], pe[6]); liga(pe[4], pe[7]); liga(pe[4], pe[8], 3); liga(pe[7], pe[8]); liga(pe[2], pe[9]); liga(pe[3], pe[10]); liga(pe[9], pe[11]); liga(pe[10], pe[12]); liga(pe[11], pe[13]); liga(pe[12], pe[14]); liga(pe[13], pe[14], 5); liga(pe[15], pe[16]);
  for (const [p, x, y, z] of [[0, -8, 5.6, -13], [0, -6, 4.8, -17], [1, 7, 5.4, -14.6], [1, 11, 5.6, -14.6], [2, 26, 5.6, -13], [2, 16, 6, -14.6], [3, -26, 6, -13], [3, -14, 5.4, -13], [4, 6.2, 7.4, 3], [4, -5, 7, 2], [5, -25.5, 7, 0], [5, -13, 7, 0], [6, 25.5, 8, 0], [6, 14, 8.6, 0.2], [7, -6.5, 6.8, 20], [7, 0, 11, 28], [8, 6.6, 8.6, 20], [8, 16, 9, 28]]) fio(pe[p].clone(), V(x, y, z), 0.35 + sr() * 0.5);
  varal(V(-4.9, 7.4, 3), V(6, 7.2, 4)); varal(V(-4.9, 4.4, -9.5), V(5, 4.6, -9)); varal(V(17.2, 6.6, 9), V(25.4, 6.8, 10.5));
  // bandeirinhas entre os becos
  const bandeiras = (a, b, f) => bandeirinhas(L, fio, a, b, f);
  bandeiras(V(-5, 7.4, 6.8), V(6, 7.4, 6.4), 0.7);
  // ---- vida de rua ----
  const cadeira = (x, y, z, ry, c) => { const M = mat4(x, y, z, 0, ry, 0), p = (w, h, d, a, b, e, rx = 0) => L.liso.geo(new THREE.BoxGeometry(w, h, d), M.clone().multiply(mat4(a, b, e, rx)), c); p(0.44, 0.04, 0.44, 0, 0.44, 0); p(0.44, 0.46, 0.04, 0, 0.7, 0.22, 0.14); for (const a of [-1, 1]) { for (const b of [-1, 1]) p(0.045, 0.44, 0.045, a * 0.19, 0.22, b * 0.19); p(0.04, 0.03, 0.42, a * 0.22, 0.64, 0.02); } };
  const mesa = (x, y, z, c) => { L.liso.caixa(x, y + 0.72, z, 0.76, 0.05, 0.76, c); for (const a of [-1, 1]) for (const b of [-1, 1]) L.liso.caixa(x + a * 0.3, y + 0.36, z + b * 0.3, 0.05, 0.72, 0.05, c); cil('vidro', x + 0.12, y + 0.745, z - 0.08, 0.035, 0.24, 0x6a3a18, 0.02); for (const q of [-0.16, 0.22]) cil('vidro', x + q, y + 0.745, z + 0.16, 0.03, 0.09, 0xd9b04a, 0.035); colisor(x - 0.4, y, z - 0.4, x + 0.4, y + 0.76, z + 0.4); contato(x - 0.35, z - 0.35, x + 0.35, z + 0.35, y, 0.6); };
  for (const [x, z, c] of [[-12.6, -18.9, 0xe8c22e], [-14.9, -19, 0xd8322a]]) { mesa(x, 0, z, c); cadeira(x - 0.72, 0, z, Math.PI * 1.5, c); cadeira(x + 0.72, 0, z + 0.1, Math.PI * 0.5, c); }
  const toldo = (x, y, z, w, sz, c1, c2) => { const n = Math.round(w / 0.42); for (let k = 0; k < n; k++) { const a = x - w / 2 + (k * w) / n, b = a + w / n, q = [V(a, y, z), V(a, y - 0.42, z + sz * 1.25), V(b, y - 0.42, z + sz * 1.25), V(b, y, z)], c = k % 2 ? c1 : c2; L.pano.poli(sz < 0 ? q.reverse() : q, c); L.pano.poli([V(a, y - 0.64, z + sz * 1.25), V(b, y - 0.64, z + sz * 1.25), V(b, y - 0.42, z + sz * 1.25), V(a, y - 0.42, z + sz * 1.25)], c); } for (const s of [-1, 1]) barra('metal', V(x + s * w / 2, y - 0.42, z + sz * 1.25), V(x + s * w / 2, y - 0.75, z), 0.02, 0x4a5052); };
  toldo(-14.6, 2.78, -16.95, 3.6, -1, 0xd8322a, 0xf4efe2); toldo(14.6, 2.78, -18.1, 3.6, -1, 0x2f8f5a, 0xf4efe2); toldo(-22.2, 2.78, -30.65, 3, 1, 0x5a2d82, 0xf4efe2);
  // churrasqueira de tambor
  L.metal.geo(new THREE.CylinderGeometry(0.3, 0.3, 0.95, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI / 2), mat4(-16.4, 0.86, -18.2), 0x2c2a2a); for (const a of [-1, 1]) for (const b of [-1, 1]) L.metal.caixa(-16.4 + a * 0.4, 0.36, -18.2 + b * 0.16, 0.04, 0.72, 0.04, 0x3a3838); L.luz.caixa(-16.4, 0.83, -18.2, 0.85, 0.02, 0.46, 0xc23a10); for (let k = 0; k < 9; k++) L.metal.caixa(-16.78 + k * 0.095, 0.9, -18.2, 0.015, 0.015, 0.6, 0x9a9c9c); for (let k = 0; k < 4; k++) { barra('metal', V(-16.7 + k * 0.2, 0.93, -18.55), V(-16.7 + k * 0.2, 0.93, -17.95), 0.007, 0xb9bcbe); for (const q of [-18.35, -18.24, -18.13]) L.liso.caixa(-16.7 + k * 0.2, 0.94, q, 0.07, 0.06, 0.08, 0x6a2e1a); } colisor(-16.95, 0, -18.55, -15.9, 1, -17.9);
  // paredão de som na quadra
  { const x = 12.3, z = 15.95, y = 4; solido('liso', x, y, z, 2.6, 2.3, 0.95, 0x17191c); for (const a of [-0.86, 0, 0.86]) for (const [b, r] of [[0.52, 0.36], [1.34, 0.36], [1.98, 0.17]]) for (const s of [1, -1]) { const g = (q, w, c, o) => L.liso.geo(new THREE.CylinderGeometry(q, q, w, 26).rotateX(Math.PI / 2), mat4(x + a, y + b, z + s * (0.475 + o)), c); g(r, 0.03, 0x33383d, 0); g(r * 0.86, 0.035, 0x0c0d0e, 0.004); g(r * 0.34, 0.06, 0x36e566, 0.004); } L.luz.caixa(x, y + 2.31, z - 0.48, 2.5, 0.03, 0.02, 0x36e566); L.luz.caixa(x, y + 2.31, z + 0.48, 2.5, 0.03, 0.02, 0x36e566); }
  // trailer de lanche no largo
  { const x = -26.3, z = 22.4, y = 4; solido('liso', x, y + 0.42, z, 1.8, 2, 3.8, 0xe04a34); G.colisores.at(-1).y0 = y; L.liso.caixa(x, y + 0.95, z, 1.84, 0.32, 3.84, 0xf4efe2); L.chapa.caixa(x, y + 2.46, z, 2, 0.1, 4, 0xd8dcdc); L.luz.caixa(x + 0.905, y + 1.72, z, 0.02, 0.78, 2.3, 0xd98a3a); L.metal.caixa(x + 1.02, y + 1.28, z, 0.28, 0.05, 2.5, 0xc9cccd); for (const a of [-1, 1]) L.liso.geo(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 22).rotateZ(Math.PI / 2), mat4(x + 0.86, y + 0.32, z + a * 1.1), 0x1a1b1d); const n = 7; for (let k = 0; k < n; k++) { const a = z - 1.3 + (k * 2.6) / n, b = a + 2.6 / n; L.pano.poli([V(x + 0.92, y + 2.38, a), V(x + 1.75, y + 2.02, a), V(x + 1.75, y + 2.02, b), V(x + 0.92, y + 2.38, b)].reverse(), k % 2 ? 0xe04a34 : 0xf4efe2); } painel(placa('LANCHE DO CAJU', '#1d2b24', '#ffd95a'), 2.3, 0.4, x + 0.93, y + 1.02, z, Math.PI / 2); }
  // vasos, sacos de entulho e botijões junto às paredes
  const vaso = (x, y, z, r = 0.2) => { cil('telha', x, y, z, r * 0.72, r * 1.7, 0xc8744a, r); tufo(x, y + r * 1.9, z, r * 1.5, 5); };
  for (const [x, y, z] of [[-4.72, 0, -9.3], [-4.72, 0, -10.6], [4.75, 0, -8.6], [17.3, 0, -10.8], [-4.7, 2, 3], [-4.7, 2, 9.2], [17.3, 2, 3.6], [-17.3, 2, 7.2], [25.3, 2, -2.4], [-25.2, 2, 5], [8.3, 4, 24.1], [-8.3, 4, 20]]) vaso(x, y, z, 0.18 + sr() * 0.08);
  for (const [x, y, z] of [[17.45, 0, -16.6], [-17.45, 0, -16.4], [25.4, 2, 7.6]]) for (let k = 0; k < 3; k++) L.liso.geo(new THREE.SphereGeometry(0.3, 14, 10), mat4(x + (k - 1) * 0.12, y + 0.2 + (k === 1 ? 0.24 : 0), z + (k - 1) * 0.34, 0, k, 0.2, 1, 0.78, 1), [0x1d2023, 0xe2dfd6, 0x24272b][k]);
  for (const [x, y, z] of [[-25.6, 0, -9.4], [25.6, 0, -9.8], [5.65, 2, 8.6]]) { cil('liso', x, y, z, 0.18, 0.46, 0x3c6fa8, 0.18, 18); cil('metal', x, y + 0.46, z, 0.1, 0.12, 0x9aa0a3, 0.08); }
  // bola na quadra
  L.liso.geo(new THREE.IcosahedronGeometry(0.15, 2), mat4(21, 4.17, 23.4), 0xf4f2ea);
  mural('drn', 5.4, 2.2, -13.9, 5.1, 10.62, 0, true); mural('alta', 7, 1.6, 19, 5.1, 27.6 + 0.36, Math.PI, true);
  const animar = darVida(cena, { aves: 12, ave: 0x1d2024, fumaca: V(-16.4, 1.05, -18.2), pipas: [[-34, 34, 74, 0x8a3a30, 0x2a2c30], [40, 38, 80, 0x2e3a48, 0xb0aa9c]] });
  // mato nas frestas
  for (const [x, y, z] of [[-6.2, 0, -7.4], [15.8, 0, -4.4], [-16.4, 0, -4.4], [25.4, 0, -4.5], [-25.5, 0, -4.6], [-16, 2, 13.6], [16.6, 2, 13.5], [-3.2, 2, 13.6], [27.4, 4, 27.2], [-27.3, 4, 27.2], [-27.2, 4, 15], [9.2, 4, 27.3]]) tufo(x, y + 0.1, z, 0.5, 8);

  // ---- o morro em volta: centenas de casas empilhadas ----
  const fachada = (tijolo) => cv(256, 256, (x) => { x.fillStyle = tijolo ? '#94644a' : '#cfcac0'; x.fillRect(0, 0, 256, 256); if (tijolo) { x.fillStyle = 'rgba(120,70,48,.35)'; for (let y = 0; y < 256; y += 10) { x.fillRect(0, y, 256, 1.5); for (let a = (y / 10 % 2) * 9; a < 256; a += 18) x.fillRect(a, y, 1.5, 10); } x.fillStyle = '#b8b0a4'; for (const a of [0, 122, 244]) x.fillRect(a, 0, 12, 256); } x.fillStyle = '#b4ada2'; x.fillRect(0, 120, 256, 11); x.fillRect(0, 0, 256, 8); for (const [a, b, w, h] of [[30, 34, 56, 48], [160, 30, 62, 54], [150, 160, 44, 90], [32, 166, 62, 46]]) { x.fillStyle = '#ece8de'; x.fillRect(a - 5, b - 5, w + 10, h + 10); x.fillStyle = h > 80 ? '#54727c' : '#28343f'; x.fillRect(a, b, w, h); x.fillStyle = '#ece8de'; if (h < 80) x.fillRect(a + w / 2 - 2, b, 4, h); } x.fillStyle = '#c4bdb0'; x.fillRect(100, 100, 6, 6); });
  const bloco = new THREE.BoxGeometry(1, 1, 1); { const u = bloco.attributes.uv; for (let k = 8; k < 16; k++) u.setXY(k, 103 / 256, 1 - 103 / 256); }
  const encosta = []; const alto = (x, z) => { const a = Math.max(0, Math.abs(x) - 66), b = Math.max(0, z - 66); return Math.min(40, Math.hypot(a * 0.72, b * 0.78) + Math.sin(x * 0.13) * 1.4 + Math.sin(z * 0.17 + 1) * 1.4 + (z > 14 ? 3.5 : z > -4 ? 1.8 : 0)); };
  for (let k = 0; k < 2000 && encosta.length < 1250; k++) { const s = k % 5, t = Math.pow(sr(), 1.15); let x, z; if (s < 2) { x = (s ? 1 : -1) * (69 + t * 52); z = -62 + sr() * 150; } else { z = 69 + t * 54; x = (sr() - 0.5) * 220; } if (z < -50 && Math.abs(x) > 90) continue; encosta.push([x, z, alto(x, z)]); }
  const nT = encosta.map((_, i) => i % 5 < 2), quais = [encosta.filter((_, i) => nT[i]), encosta.filter((_, i) => !nT[i])], cr = new THREE.Color(), agua = [];
  quais.forEach((l, i) => { const m = new THREE.InstancedMesh(bloco, new THREE.MeshStandardMaterial({ map: fachada(i === 0), roughness: 0.92 }), l.length); l.forEach(([x, z, y], k) => { const w = 4.2 + sr() * 2.6, n = 1 + ((sr() * 2.6) | 0), h = n * 2.7 + 3, ry = (sr() - 0.5) * 0.35; m.setMatrixAt(k, mat4(x, y + h / 2 - 3, z, 0, ry, 0, w, h, w * (0.8 + sr() * 0.3))); cr.set(i ? CORES[(sr() * CORES.length) | 0] : 0xffffff).multiplyScalar(0.5 + sr() * 0.35); m.setColorAt(k, cr); if (sr() < 0.55) agua.push([x + (sr() - 0.5) * 2, y + h - 3, z + (sr() - 0.5) * 2]); }); m.frustumCulled = false; cena.add(m); });
  const ma = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.75, 0.62, 1.1, 10), new THREE.MeshStandardMaterial({ color: 0x3a566e, roughness: 0.7 }), agua.length); agua.forEach(([x, y, z], k) => ma.setMatrixAt(k, mat4(x, y + 0.55, z))); ma.frustumCulled = false; cena.add(ma);
  // barranco por baixo das casas e copas de árvore
  { const g = new THREE.PlaneGeometry(330, 210, 100, 64).rotateX(-Math.PI / 2).translate(0, 0, 40), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), z = p.getZ(k), d = Math.abs(x) < 67 && z < 67; p.setY(k, d ? -3 : alto(x, z) - 1.1); } g.computeVertexNormals(); L.planta.geo(g, mat4(), 0x6f7f52); }
  const copa = new THREE.IcosahedronGeometry(1, 1); { const p = copa.attributes.position; for (let k = 0; k < p.count; k++) { const a = p.getX(k), b = p.getY(k), c = p.getZ(k), n = 1 + 0.16 * Math.sin(a * 9 + c * 4) * Math.sin(b * 8 + a * 3); p.setXYZ(k, a * n, b * n, c * n); } copa.computeVertexNormals(); }
  const arv = new THREE.InstancedMesh(copa, new THREE.MeshStandardMaterial({ roughness: 1 }), 150); for (let k = 0; k < 150; k++) { const s = k % 3, t = sr(); let x = s < 2 ? (s ? 1 : -1) * (72 + t * 60) : (sr() - 0.5) * 230, z = s < 2 ? -58 + sr() * 150 : 73 + t * 55; const r = 1.6 + sr() * 1.8; arv.setMatrixAt(k, mat4(x, alto(x, z) + r * 0.9, z, 0, sr() * 6, 0, r * 1.15, r * 0.9, r * 1.1)); arv.setColorAt(k, cr.set([0x36452f, 0x424e30, 0x2c3b2c][k % 3])); } arv.frustumCulled = false; cena.add(arv);
  // torre de antenas no alto
  for (const [x, z, h] of [[-52, 104, 26], [40, 112, 20]]) { const y = alto(x, z) + 2; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) barra('metal', V(x + a * 1.5, y, z + b * 1.5), V(x + a * 0.3, y + h, z + b * 0.3), 0.14, 0xc24a38); for (let k = 0; k < 9; k++) { const r = 1.5 - 1.2 * k / 9, q = y + h * k / 9; for (const s of [-1, 1]) { barra('metal', V(x - r, q, z + s * r), V(x + r, q + h / 9, z + s * r), 0.07, k % 2 ? 0xf2efe8 : 0xc24a38); barra('metal', V(x + s * r, q, z - r), V(x + s * r, q + h / 9, z + r), 0.07, k % 2 ? 0xf2efe8 : 0xc24a38); } } L.luz.caixa(x, y + h + 0.3, z, 0.5, 0.5, 0.5, 0xff4030); }
  morro(-150, -190, 38, 92, 0x6d7f86); morro(-205, -185, 62, 46, 0x6d7f86); morro(170, -250, 80, 50, 0x6d7f86); morro(235, -210, 70, 84, 0x6d7f86); morro(-190, 70, 66, 78, 0x5d7a62); morro(195, 90, 72, 84, 0x5d7a62); morro(-40, 215, 100, 92, 0x5d7a62); morro(90, 210, 90, 104, 0x5d7a62);
  fechar(); return { fonte: null, animar };
}
