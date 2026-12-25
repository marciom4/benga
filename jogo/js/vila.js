// Vila Maré Alta: casario colonial, igreja, praça e calçadão.
import * as THREE from 'three';
import { G, V } from './estado.js';
import { colisor } from './fisica.js';
import { mat4 } from './lote.js';
import { oficina } from './cenario.js';
import { darVida, bandeirinhas } from './vida.js';

export function montarVila(grupo) {
  const { cena, L, contato, solido, sr, flor, arbusto, caixote, barril, conteiner, jersey, carro, sacos, poeira, canteiro, banco, barraca, palmeira, fio, morro, fechar } = oficina(grupo, 'vMu.y>1.99&&vMu.z>15.9?2.:0.');

  // ---- chão ----
  L.pedra.poli([V(-66, 0, 34), V(66, 0, 34), V(66, 0, -22), V(-66, 0, -22)], 0xb9ab98);
  L.calcada.poli([V(-66, 0, -22.4), V(66, 0, -22.4), V(66, 0, -33), V(-66, 0, -33)], 0xb5b1a8); L.concreto.poli([V(-66, 0, -33), V(66, 0, -33), V(66, 0, -59), V(-66, 0, -59)], 0x9a968e);
  L.cantaria.caixa(0, 0.03, -22.2, 132, 0.1, 0.5, 0xd9c8b2);

  // ---- telhado de quatro águas ----
  const telhado = (x, y, z, w, d, h) => {
    const b = 0.55, X = w / 2 + b, Z = d / 2 + b, lx = w >= d, r = Math.abs(X - Z);
    const A = V(x - X, y, z + Z), B = V(x + X, y, z + Z), C = V(x + X, y, z - Z), D = V(x - X, y, z - Z);
    const e = lx ? V(x - r, y + h, z) : V(x, y + h, z + r), f = lx ? V(x + r, y + h, z) : V(x, y + h, z - r);
    if (lx) { L.telha.poli([A, B, f, e]).poli([C, D, e, f]).poli([B, C, f]).poli([D, A, e]); }
    else { L.telha.poli([B, C, f, e]).poli([D, A, e, f]).poli([A, B, e]).poli([C, D, f]); }
    L.reboco.caixa(x, y - 0.12, z, w + 0.7, 0.26, d + 0.7, 0xd3cab8);
    L.madeira.caixa(x, y + 0.03, z, w + 1.05, 0.08, d + 1.05, 0x8a5a3c);
  };

  const DIR = { n: [0, -1], s: [0, 1], l: [1, 0], o: [-1, 0] };
  const PORTAS = [0x4a6264, 0x6b4234, 0x3f5262, 0x4a5c50, 0x5e4636];

  function casa(x, z, w, d, h, corP, faces, { teto = 'telha', y = 0, porta = true, vao = 0 } = {}) {
    L.reboco.caixa(x, y + h / 2 + vao / 2, z, w, h - vao, d, corP);
    colisor(x - w / 2, y + vao, z - d / 2, x + w / 2, y + h, z + d / 2);
    if (!vao) { L.cantaria.caixa(x, y + 0.35, z, w + 0.14, 0.7, d + 0.14, 0xcbb9a2); contato(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y, 1.6, 0.6); }
    if (teto === 'telha') telhado(x, y + h, z, w, d, Math.min(w, d) * 0.26);
    else {
      L.reboco.caixa(x, y + h + 0.1, z, w + 0.5, 0.25, d + 0.5, 0xd3cab8);
      for (const s of [-1, 1]) { L.reboco.caixa(x + s * w / 2, y + h + 0.6, z, 0.25, 0.8, d + 0.25, corP); L.reboco.caixa(x, y + h + 0.6, z + s * d / 2, w + 0.25, 0.8, 0.25, corP); }
      L.reboco.caixa(x, y + h + 1.04, z, w + 0.4, 0.09, d + 0.4, 0xd3cab8);
    }
    const venez = PORTAS[(sr() * PORTAS.length) | 0];
    for (const f of faces) {
      const [nx, nz] = DIR[f], W = nx ? d : w, m = (nx ? w : d) / 2;
      const cx = (l, s, yy, a, b, c, fora, co) => L[l].caixa(x + nx * (m + fora) + (nx ? 0 : s), y + yy, z + nz * (m + fora) + (nx ? s : 0), nx ? c : a, b, nx ? a : c, co);
      for (const s of [-1, 1]) cx('reboco', s * (W / 2 - 0.14), h / 2 + vao / 2, 0.32, h - vao, 0.16, 0, 0xd3cab8);
      const hr = (n) => { const q1 = Math.sin(x * 12.9 + z * 78.2 + nx * 3.1 + nz * 5.7 + n * 37.7) * 43758.5; return q1 - Math.floor(q1); };
      if (!vao) { const c = W / 2 - 0.42; cx('metal', c, h / 2, 0.1, h, 0.1, 0.1, 0x4d5356); for (let q2 = 1; q2 < h; q2 += 2.4) cx('metal', c, q2, 0.17, 0.06, 0.16, 0.08, 0x3a3f42); }
      for (let p = 1; p < Math.floor(h / 3); p++) if (hr(p) < 0.5) { const s = (hr(p + 9) - 0.5) * (W - 2.4), yb = p * 3.05 + 0.42; cx('chapa', s, yb, 0.84, 0.56, 0.34, 0.2, 0xc9ccca); cx('metal', s - 0.12, yb, 0.44, 0.44, 0.36, 0.2, 0x24282b); cx('metal', s, yb - 0.34, 0.7, 0.05, 0.4, 0.18, 0x3a3f42); }
      const cols = Math.max(1, Math.floor(W / 2.7)), pisos = Math.floor(h / 3), pc = (sr() * cols) | 0;
      for (let p = 0; p < pisos; p++) {
        if (p * 3 + 0.6 < vao) continue;
        if (p) cx('reboco', 0, p * 3.05 + 0.12, W, 0.14, 0.12, 0.02, 0xd3cab8);
        for (let k = 0; k < cols; k++) {
          const s = (k + 0.5) * (W / cols) - W / 2, yb = p * 3.05;
          if (!p && porta && (k === pc || sr() < 0.22)) {
            cx('cantaria', s, 1.35, 1.75, 2.7, 0.22, 0, 0xe9dcc6); cx('madeira', s, 1.22, 1.3, 2.35, 0.28, 0, venez);
            cx('metal', s + 0.42, 1.1, 0.08, 0.18, 0.4, 0, 0x8a7a58); cx('cantaria', s, 0.08, 1.9, 0.16, 0.7, 0.2, 0xcbb9a2);
            continue;
          }
          const acesa = sr() < 0.05;
          cx('reboco', s, yb + 1.85, 1.24, 1.72, 0.18, 0, 0xcdc6b8);
          cx(acesa ? 'luz' : 'vidro', s, yb + 1.85, 0.94, 1.42, 0.22, 0, acesa ? 0x74512c : 0x3a5870); if (acesa) for (const q of [-1, 1]) for (let f = 0; f < 3; f++) cx('liso', s + q * (0.41 - f * 0.09), yb + 1.85, 0.085, 1.42, 0.226 + (f % 2) * 0.01, 0, [0x7a6d58, 0x877a64, 0x6d614e][f]);
          cx('reboco', s, yb + 1.85, 0.06, 1.42, 0.26, 0, 0xcdc6b8); cx('reboco', s, yb + 2.05, 0.94, 0.06, 0.26, 0, 0xcdc6b8);
          for (const q2 of [-1, 1]) cx('madeira', s + q2 * 0.87, yb + 1.85, 0.5, 1.56, 0.1, 0.05, venez);
          cx('cantaria', s, yb + 0.95, 1.5, 0.12, 0.42, 0.08, 0xe9dcc6);
          if (p && sr() < 0.42) { // sacada de ferro ou floreira
            if (sr() < 0.5) {
              cx('cantaria', s, yb + 0.72, 1.9, 0.12, 0.8, 0.4, 0xe0d0b8); cx('metal', s, yb + 1.5, 1.9, 0.06, 0.06, 0.77, 0x22282c);
              for (let g = -4; g <= 4; g++) cx('metal', s + g * 0.23, yb + 1.12, 0.03, 0.72, 0.03, 0.77, 0x22282c);
              for (const q2 of [-1, 1]) cx('metal', s + q2 * 0.93, yb + 1.5, 0.05, 0.06, 0.75, 0.4, 0x22282c);
            } else {
              cx('madeira', s, yb + 0.86, 1.3, 0.26, 0.3, 0.28, 0xa5623c);
              for (let g = 0; g < 7; g++) flor(x + nx * (m + 0.3) + (nx ? 0 : s - 0.55 + g * 0.18), y + yb + 1.08, z + nz * (m + 0.3) + (nx ? s - 0.55 + g * 0.18 : 0), 0.13);
            }
          }
        }
      }
    }
  }

  // ---- casario do contorno ----
  const C = { coral: 0xb07a62, ocre: 0xc4ab7c, verde: 0x7f968c, rosa: 0xbb9a88, azul: 0x7d929e, creme: 0xcbbfa8, lilas: 0xb9aea2, menta: 0x9aaba0 };
  casa(-31, -16, 6, 11.8, 9.4, C.ocre, ['l', 'n', 's']); casa(-31, 8, 6, 11.8, 9.4, C.rosa, ['l', 'n']);
  casa(31, -16, 6, 11.8, 6.6, C.verde, ['o', 'n', 's']); casa(31, 8, 6, 11.8, 6.5, C.creme, ['o', 'n'], { teto: 'reto' });
  casa(-15.2, 31.5, 10, 7, 9.2, C.coral, ['n', 'o', 's'], { y: 2 }); casa(15.2, 31.5, 10, 7, 9.2, C.azul, ['n', 'l', 's'], { y: 2 }); setores();

  // ---- quarteirões do meio e passagens elevadas ----
  casa(-14.5, 3, 11, 5.9, 6.3, C.lilas, ['n', 'l', 'o', 's']); casa(-14.5, 9, 11, 6, 9.3, C.ocre, ['l', 'o', 's', 'n']);
  casa(14.5, 3, 11, 5.9, 9.3, C.rosa, ['n', 'l', 'o', 's']); casa(14.5, 9, 11, 6, 6.3, C.menta, ['l', 'o', 's'], { teto: 'reto' });
  for (const s of [-1, 1]) {
    casa(s * 24, 6, 8.1, 4, 7.2, s < 0 ? C.creme : C.coral, ['n', 's'], { vao: 3.7, porta: false });
    for (const f of [-1, 1]) { // arco
      for (let k = 0; k < 12; k++) {
        const a0 = Math.PI * k / 12, a = a0 + Math.PI / 24;
        L.cantaria.geo(new THREE.BoxGeometry(0.42, 1.08, 0.3), mat4(s * 24 + Math.cos(a) * 3.8, 2.45 + Math.sin(a) * 1.45, 6 + f * 2, 0, 0, a), 0xe9dcc6);
      }
    }
  }

  // ---- terraço, escadas e guarda-corpo ----
  solido('cantaria', 0, 0, 41, 132, 1.98, 50, 0xbfae98);
  L.pedra.caixa(0, 1.98, 41, 132, 0.05, 50, 0xb0a698); G.colisores.at(-1).y1 = 2;
  for (const [cx, w] of [[0, 9], [-24, 4.4], [24, 4.4], [-46, 4.4], [46, 4.4]]) {
    for (let k = 0; k < 8; k++) { const h = (k + 1) * 0.25, z = 12.25 + k * 0.5; solido('cantaria', cx, 0, z, w, h, 0.5, k % 2 ? 0xf0e0c8 : 0xe4d2b8, k === 0); }
    if (w > 5) for (const s of [-1, 1]) { solido('cantaria', cx + s * (w / 2 + 0.3), 0, 14, 0.6, 2.5, 4.2, 0xd9c6ac); esferaPedra(cx + s * (w / 2 + 0.3), 2.8, 12.2); }
  }
  // muretas em degrau dos dois lados das escadas laterais: ninguém entra por cima da quina
  for (const s of [-1, 1]) for (const x of [s * 21.66, s * 26.34, s * 43.66, s * 48.34]) for (let k = 0; k < 4; k++) { const z = 12.5 + k, h = 1.35 + k * 0.5; solido('cantaria', x, 0, z, 0.28, h, 1, 0xe2cfb5, k === 0); L.cantaria.caixa(x, h + 0.05, z, 0.38, 0.1, 1.04, 0xf3e6d0); }
  function esferaPedra(x, y, z) { L.cantaria.geo(new THREE.SphereGeometry(0.34, 16, 12), mat4(x, y, z), 0xf0e0c8); }
  const balaustre = new THREE.LatheGeometry([[0.06, 0], [0.12, 0.06], [0.06, 0.14], [0.13, 0.32], [0.06, 0.52], [0.1, 0.6]].map(([a, b]) => new THREE.Vector2(a, b)), 8);
  const guarda = (x0, x1, y, z) => {
    const w = x1 - x0, c = (x0 + x1) / 2;
    colisor(x0, y, z - 0.18, x1, y + 0.95, z + 0.18);
    L.cantaria.caixa(c, y + 0.08, z, w, 0.16, 0.36, 0xe9dcc6); L.cantaria.caixa(c, y + 0.86, z, w, 0.16, 0.4, 0xf3e6d0);
    for (let x = x0 + 0.25; x < x1; x += 0.42) L.reboco.geo(balaustre, mat4(x, y + 0.16, z), 0xd3cab8);
    for (let x = x0; x <= x1 + 0.01; x += w / Math.max(1, Math.round(w / 4))) L.cantaria.caixa(x, y + 0.52, z, 0.4, 1.04, 0.44, 0xe9dcc6);
  };
  guarda(-21.6, -5.1, 2, 16.2); guarda(5.1, 21.6, 2, 16.2); for (const s of [-1, 1]) { guarda(s < 0 ? -43.5 : 26.4, s < 0 ? -26.4 : 43.5, 2, 16.2); guarda(s < 0 ? -59.6 : 48.5, s < 0 ? -48.5 : 59.6, 2, 16.2); }
  colisor(-66, 0, -66, 66, 40, -58.4, true); colisor(-66, 0, -66, -59.4, 40, 66, true); colisor(59.4, 0, -66, 66, 40, 66, true); colisor(-66, 0, 58.6, 66, 40, 66, true);
  L.cantaria.caixa(0, -1.6, -59.4, 240, 3.2, 1.2, 0x8f8576); L.pedra.caixa(-108, -0.1, 0, 84, 0.2, 118, 0x9a8f80); L.pedra.caixa(108, -0.1, 0, 84, 0.2, 118, 0x9a8f80);

  // ---- igreja ----
  (() => {
    const y = 2, z = 31;
    colisor(-10, 0, 28, 10, 18, 34);
    L.reboco.caixa(0, y + 5, z, 9, 10, 6, 0xcfc6b5); contato(-8, 28, 8, 34, 2, 1.8, 0.6);
    const s = new THREE.Shape(); s.moveTo(-4.7, 0); s.bezierCurveTo(-4.4, 1.6, -2.6, 1, -2.3, 2.4); s.bezierCurveTo(-2, 3.8, -0.8, 3.5, 0, 4.4); s.bezierCurveTo(0.8, 3.5, 2, 3.8, 2.3, 2.4); s.bezierCurveTo(2.6, 1, 4.4, 1.6, 4.7, 0); s.closePath();
    const gx = new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.1, bevelSegments: 2, curveSegments: 12 });
    L.liso.geo(gx, mat4(0, y + 10, 27.9), 0xd9a860); L.liso.geo(gx, mat4(0, y + 10.1, 27.7, 0, 0, 0, 0.86), 0xcfc6b5);
    L.liso.caixa(0, y + 15.3, 28.2, 0.14, 1.7, 0.14, 0xd9a860); L.liso.caixa(0, y + 15.6, 28.2, 0.8, 0.14, 0.14, 0xd9a860);
    const roda = new THREE.CylinderGeometry(1.05, 1.05, 0.3, 32).rotateX(Math.PI / 2);
    L.liso.geo(roda, mat4(0, y + 8, 27.95), 0xd9a860); L.luz.geo(roda, mat4(0, y + 8, 27.87, 0, 0, 0, 0.8), 0x8a6a48);
    for (let k = 0; k < 4; k++) L.liso.geo(new THREE.BoxGeometry(1.7, 0.08, 0.1), mat4(0, y + 8, 27.68, 0, 0, k * Math.PI / 4), 0xd9a860);
    L.cantaria.caixa(0, y + 2.1, 27.95, 3.3, 4.2, 0.4, 0xe0bd88); L.madeira.caixa(0, y + 1.8, 27.8, 2.5, 3.6, 0.3, 0x7a3b28); L.cantaria.caixa(0, y + 4.4, 27.8, 4, 0.3, 0.8, 0xe0bd88);
    L.metal.caixa(0, y + 1.8, 27.63, 0.05, 3.6, 0.03, 0xe0a83c);
    for (const q2 of [-1, 1]) {
      L.azulejo.caixa(q2 * 3, y + 2, 27.95, 1.8, 3.2, 0.12, 0xffffff); L.liso.caixa(q2 * 3, y + 6, 27.95, 1.4, 1.9, 0.14, 0xd9a860); L.vidro.caixa(q2 * 3, y + 6, 27.92, 1.1, 1.6, 0.16, 0x3a5870);
      const tx = q2 * 6.6; // torres
      L.reboco.caixa(tx, y + 6.5, z - 0.6, 4, 13, 5.2, 0xcfc6b5);
      for (const yy of [4.7, 9.6, 13]) L.liso.caixa(tx, y + yy, z - 0.6, 4.5, 0.3, 5.7, 0xd9a860);
      for (const e of [-1, 1]) L.liso.caixa(tx + e * 1.85, y + 6.5, 27.82, 0.36, 13, 0.16, 0xd9a860);
      L.azulejo.caixa(tx, y + 2, 27.75, 2.4, 3, 0.14, 0xffffff); L.liso.caixa(tx, y + 7.1, 27.78, 1.3, 2.2, 0.12, 0xd9a860); L.vidro.caixa(tx, y + 7.1, 27.75, 1, 1.9, 0.14, 0x3a5870);
      L.liso.caixa(tx, y + 11.3, 27.78, 1.8, 2.4, 0.1, 0x3a2830); L.metal.geo(new THREE.LatheGeometry([[0.05, 0.9], [0.32, 0.8], [0.4, 0.3], [0.62, 0]].map(([a, b]) => new THREE.Vector2(a, b)), 16), mat4(tx, y + 10.8, 27.75), 0xd99a35);
      L.azulejo.geo(new THREE.LatheGeometry([[2.1, 0], [2.05, 0.7], [1.5, 1.7], [0.7, 2.3], [0.4, 2.7], [0.1, 3.6]].map(([a, b]) => new THREE.Vector2(a, b)).reverse(), 20), mat4(tx, y + 13.1, z - 0.6), 0x4f8f9a);
      L.metal.geo(new THREE.SphereGeometry(0.22, 12, 10), mat4(tx, y + 16.7, z - 0.6), 0xe0a83c);
    }
  })();

  // ---- zonas novas: porto, laterais, pontos A e B e a parte alta ----
  function setores() {
    const T = ['n', 's', 'l', 'o'], cs = Object.values(C), cor = () => cs[(sr() * cs.length) | 0], lados = (f) => { for (const s of [-1, 1]) f(s, s < 0 ? 'l' : 'o', s < 0 ? 'o' : 'l'); };
    lados((s, d) => { for (const [z, p, y, h] of [[-38, 9.6, 0, 6.6], [-26, 14, 0, 9.4], [-13, 11.8, 0, 6.6], [-1, 11.8, 0, 9.4], [10, 10, 0, 9.6], [21.4, 12.4, 2, 6.6], [34, 12.4, 2, 9.4], [46.6, 12.4, 2, 6.6], [56.4, 7, 2, 9.4]]) casa(s * 62.6, z, 6.2, p, h, cor(), [d], { y }); });
    for (let k = -4; k <= 4; k++) casa(k * 13, 61.8, 12.8, 6.2, k % 2 ? 9.4 : 6.6, cor(), ['n'], { y: 2 });
    // armazéns do porto
    lados((s) => { casa(s * 14.4, -38, 15, 8, 6.4, C.creme, T); casa(s * 34.4, -38, 13.6, 8, 6.5, C.lilas, T, { teto: 'reto' }); casa(s * 52.6, -38, 9, 8, 6.4, C.verde, T); });
    // laterais
    lados((s, d, e) => {
      casa(s * 38, -16, 8, 11.8, 9.4, cor(), [e, 'n', 's']); casa(s * 38, 8, 8, 11.8, s < 0 ? 6.4 : 9.4, cor(), [e, 'n']);
      casa(s * 31.6, 31.5, 7, 7, 6.6, cor(), T, { y: 2 }); casa(s * 39, 37.6, 7.6, 5, 9.2, cor(), T, { y: 2 }); casa(s * 54.4, 37.6, 9.8, 5, 6.6, cor(), T, { y: 2 });
      casa(s * 15.5, 44.4, 11.4, 5.6, 9.2, cor(), T, { y: 2 }); casa(s * 31.6, 44.4, 9.6, 5.6, 6.6, cor(), T, { y: 2 }); casa(s * 49, 45.4, 11, 5.4, 9.2, cor(), T, { y: 2 });
    }); casa(0, 44.4, 9, 5.6, 6.6, C.creme, T, { y: 2 });
    // ponto A: mercado coberto
    for (const x of [38.6, 43.8, 49, 54.2]) for (const z of [20.4, 28.6]) { solido('cantaria', x, 2, z, 0.6, 4, 0.6, 0xb3a690); L.cantaria.caixa(x, 2.25, z, 0.84, 0.5, 0.84, 0x9f937f); L.cantaria.caixa(x, 5.9, z, 0.84, 0.24, 0.84, 0x9f937f); }
    for (const z of [20.4, 28.6]) L.madeira.caixa(46.4, 6.15, z, 17, 0.34, 0.34, 0x7a6248); for (let k = 0; k < 12; k++) L.madeira.caixa(38.4 + k * 1.46, 6.36, 24.5, 0.16, 0.2, 9.4, 0x7a6248); telhado(46.4, 6.5, 24.5, 16.6, 9, 2.1);
    for (const [x, z, w, d] of [[41.2, 24.2, 1.1, 3.6], [51.4, 25.2, 1.1, 3.6], [46.2, 28.4, 3.4, 1]]) { solido('madeira', x, 2, z, w, 1, d, 0x9a8468); L.madeira.caixa(x, 3.04, z, w + 0.16, 0.08, d + 0.16, 0x7d6a52); } caixote(46.4, 19.6, 1.2, 2); caixote(47.6, 19.7, 1.05, 2); caixote(56.8, 19, 1.2, 2); caixote(36.4, 22.6, 1.2, 2); sacos(50, 31.4, 2, 2.6, 'x', 4); carro(40.4, 32.6, 2, 0, 0x5b6468);
    // ponto B: pátio de carga
    conteiner(-37.6, 24.6, 2, 'z', 0x3a4c55); conteiner(-53.6, 23.4, 2, 'z', 0x6a3a2c); conteiner(-53.6, 23.4, 4.58, 'z', 0x59604f); conteiner(-44.6, 31.6, 2, 'x', 0x6b6248); carro(-43, 19.6, 2, 0, 0x7a7c78); jersey(-49.4, 19, 2); jersey(-50.2, 27.6, 2, 'z'); sacos(-47.6, 27.8, 2, 2.6, 'x', 5); caixote(-40.6, 28.2, 1.2, 2); caixote(-40.7, 26.9, 1.1, 2); caixote(-57, 30.8, 1.2, 2); poeira(-45, 24, 2.02, 8, 60);
    // porto: contêineres empilhados e guindaste
    conteiner(-24, -54.4, 0, 'x', 0x6a3a2c); conteiner(-24, -54.4, 2.58, 'x', 0x3a4c55); conteiner(-31, -54.4, 0, 'x', 0x59604f); conteiner(27, -54.6, 0, 'x', 0x3a4c55); conteiner(34, -54.6, 0, 'x', 0x6b6248); conteiner(34, -54.6, 2.58, 'x', 0x6a3a2c); conteiner(50, -51, 0, 'z', 0x59604f); conteiner(-50, -51, 0, 'z', 0x6b6248);
    for (const x of [-15, 15]) for (const z of [-57.6, -66]) L.metal.caixa(x, 9, z, 0.7, 18, 0.7, 0x7a6a34); for (const x of [-15, 15]) L.metal.caixa(x, 9, -61.8, 0.4, 0.5, 9, 0x7a6a34); for (const z of [-57.6, -66]) L.metal.caixa(0, 18, z, 31, 0.9, 0.7, 0x7a6a34); L.metal.caixa(3, 18.8, -72, 1.4, 1, 40, 0x7a6a34); L.metal.caixa(3, 16.8, -70, 0.05, 3.6, 0.05, 0x1a1b1c); L.metal.caixa(3, 14.8, -70, 1.6, 0.5, 4, 0x2a2c2d);
    // cobertura
    carro(2.4, -36.6, 0, Math.PI / 2, 0x4a5258); jersey(-3, -40); sacos(24.2, -33, 0, 2.4, 'x', 4); sacos(-24.4, -33, 0, 2.4, 'x', 4); caixote(44.8, -36, 1.2); caixote(-44.6, -37, 1.2); jersey(36, -27); jersey(38.2, -27); jersey(-36.4, -26.4); carro(48, -25.8, 0, 0, 0x6d4236); carro(-49, -27.4, 0, Math.PI, 0x39424a);
    carro(50.8, -8, 0, Math.PI / 2, 0x7a7c78); carro(-50.6, -11, 0, -Math.PI / 2, 0x51382f, true); caixote(43.4, -6, 1.2); caixote(43.5, -4.7, 1.1); caixote(-43.4, -4.4, 1.2); sacos(46.8, 2.6, 0, 2.6, 'x', 5); sacos(-46.6, 1.4, 0, 2.6, 'x', 5); jersey(33, -4, 0, 'z'); jersey(-33.4, -4.6, 0, 'z'); caixote(-33.2, 20.4, 1.2, 2); caixote(32.6, 22.4, 1.2, 2);
    carro(-7.4, 39, 2, 0, 0x5a6066); carro(24.6, 38.6, 2, 0, 0x3a3f44); jersey(3, 38.4, 2); jersey(-23, 38, 2); caixote(8.6, 41, 1.2, 2); conteiner(-28, 54.6, 2, 'x', 0x59604f); conteiner(29, 54.6, 2, 'x', 0x3a4c55); sacos(45.4, 39, 2, 2.4, 'x', 4); sacos(-45.4, 39, 2, 2.4, 'x', 4);
    for (const [x, z, y] of [[47, -14, 0], [-47, -16, 0], [0, -46, 0], [30, -48, 0], [0, 40, 2], [46, 6, 0], [-46, 6, 0]]) poeira(x, z, y + 0.02, 5, 30);
    fio(V(34, 7, -12), V(56, 7.4, -8), 1); fio(V(-34, 7, -12), V(-56, 7.4, -8), 1); fio(V(34, 7.4, 8), V(56, 7, 4), 1); fio(V(-34, 6, 8), V(-56, 7, 4), 1); fio(V(-10, 6, -36), V(10, 6, -40), 0.8);
  }

  // ---- fonte ----
  const fz = -8;
  (() => {
    const anel = (r0, r1, h, y0, l, c) => L[l].geo(new THREE.LatheGeometry([[r1, y0], [r1 + 0.12, y0 + h * 0.2], [r1, y0 + h * 0.8], [r1 + 0.14, y0 + h], [r0, y0 + h], [r0, y0]].map(([a, b]) => new THREE.Vector2(a, b)).reverse(), 32), mat4(0, 0, fz), c);
    anel(2.7, 3.05, 0.75, 0, 'azulejo', 0xffffff); L.cantaria.geo(new THREE.TorusGeometry(2.92, 0.17, 10, 48).rotateX(Math.PI / 2), mat4(0, 0.78, fz), 0xf0e0c8);
    L.cantaria.geo(new THREE.LatheGeometry([[0.6, 0], [0.42, 0.5], [0.3, 1.5], [1.35, 1.95], [1.4, 2.08], [0.3, 2.0], [0.2, 2.8], [0.68, 3.05], [0.7, 3.14], [0.1, 3.1], [0.07, 3.5], [0.01, 3.55]].map(([a, b]) => new THREE.Vector2(a, b)).reverse(), 28), mat4(0, 0, fz), 0xf3e6d0);
    colisor(-2.9, 0, fz - 1.7, 2.9, 0.9, fz + 1.7); colisor(-1.7, 0, fz - 2.9, 1.7, 0.9, fz + 2.9); colisor(-2.35, 0, fz - 2.35, 2.35, 0.9, fz + 2.35); colisor(-0.45, 0, fz - 0.45, 0.45, 3.2, fz + 0.45);
    contato(-2.2, fz - 2.2, 2.2, fz + 2.2, 0, 2, 0.5);
    const agua = new THREE.MeshStandardMaterial({ color: 0x2a8f98, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.86, envMapIntensity: 1.4 });
    for (const [r, h] of [[2.72, 0.6], [1.3, 2.05], [0.62, 3.12]]) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 32).rotateX(-Math.PI / 2), agua); m.position.set(0, h, fz); m.receiveShadow = true; cena.add(m); }
  })();

  for (const [x, z, t] of [[-17, -17.5, 1.2], [-15.7, -17.2, 1.1], [7.5, -14, 1.2], [8.8, -14.2, 1.15], [-7, 6, 1.2], [6.6, 10.4, 1.25], [-25.6, -9, 1.2], [21.5, 1, 1.2], [-22, 10.8, 1.1], [9, -2.2, 1.1]]) caixote(x, z, t);
  caixote(-16.4, -17.3, 1.05, 1.1); caixote(8.1, -14.1, 1.05, 1.15);
  for (const [x, z] of [[-7.2, 7.4], [-14.4, -16.6], [22, 2.4], [26.8, 9.6], [-26.7, -7.6], [6.9, -13.3], [-8, -2.4]]) barril(x, z);
  canteiro(-8, -14, 4.5, 1.3); canteiro(-9.5, -7, 1.3, 4.5); canteiro(9.5, -7.5, 1.3, 4.5); canteiro(-22, -20.4, 5, 1.2); canteiro(17, -20.4, 6, 1.2);
  banco(-4.5, -15); banco(4, -15.2); banco(-13, -23.6); banco(13, -23.6);
  barraca(-17, -9, 0xd86a52); barraca(17, -9.5, 0x4fa39c); barraca(20, -15, 0xe8d8b4);
  for (const [x, z, w, d] of [[-14, 21, 4, 1.2], [14, 21, 4, 1.2], [-3, 21.5, 1.2, 1.2], [3, 21.5, 1.2, 1.2]]) {
    solido('concreto', x, 2, z, w, 0.9, d, 0xffffff); arbusto(x, 3.1, z, 0.6); if (w > 2) { arbusto(x - 1.2, 3.1, z, 0.55); arbusto(x + 1.2, 3.1, z, 0.55); }
  }

  // barreiras de concreto e baú de metal (cobertura)
  (() => {
    const x = 23, z = -5, s = new THREE.Shape(); for (const [k, [a, b]] of [[-0.42, 0], [-0.42, 0.2], [-0.2, 0.42], [-0.13, 1.05], [0.13, 1.05], [0.2, 0.42], [0.42, 0.2], [0.42, 0]].entries()) k ? s.lineTo(a, b) : s.moveTo(a, b);
    const g = new THREE.ExtrudeGeometry(s, { depth: 1.92, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }).translate(0, 0, -0.96); { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let k = 0; k < p.count; k++) Math.abs(n.getZ(k)) > 0.7 ? u.setXY(k, p.getX(k) / 3, p.getY(k) / 3) : u.setXY(k, p.getZ(k) / 3, p.getY(k) / 3 + p.getX(k) / 3); }
    for (const a of [-0.46, 0.46]) for (const b of [-1, 1]) L.concreto.geo(g, mat4(x + a, 0, z + b), 0xf0ece4); L.chapa.caixa(x, 1.32, z + 0.15, 1.24, 0.55, 1.9, 0x3f8f94); L.chapa.caixa(x, 1.6, z + 0.15, 1.3, 0.06, 1.96, 0x357a80); for (const b of [-0.6, 0, 0.6]) L.metal.caixa(x, 1.33, z + 0.15 + b, 1.29, 0.6, 0.05, 0x2c2f2c);
    colisor(x - 0.9, 0, z - 2, x + 0.9, 1.05, z + 2); colisor(x - 0.62, 0, z - 0.8, x + 0.62, 1.6, z + 1.1); contato(x - 0.88, z - 1.95, x + 0.88, z + 1.95, 0, 0.8, 0.75);
  })();

  // postes
  const lampada = [];
  for (const [x, z] of [[-6.5, -20.8], [6.5, -20.8], [-22, -23.4], [22, -23.4], [-7.6, 0.6], [7.6, 0.6], [-20.7, 14.8], [20.7, 14.8]]) {
    L.metal.geo(new THREE.LatheGeometry([[0.2, 0], [0.16, 0.3], [0.07, 0.5], [0.055, 3.3], [0.12, 3.4], [0.02, 3.45]].map(([a, b]) => new THREE.Vector2(a, b)).reverse(), 12), mat4(x, 0, z), 0x24393a);
    L.luz.geo(new THREE.CylinderGeometry(0.17, 0.11, 0.4, 6), mat4(x, 3.66, z), 0xffe2b8); L.metal.geo(new THREE.ConeGeometry(0.28, 0.26, 6), mat4(x, 3.99, z), 0x24393a);
    colisor(x - 0.13, 0, z - 0.13, x + 0.13, 3.6, z + 0.13); contato(x - 0.12, z - 0.12, x + 0.12, z + 0.12, 0, 0.4); lampada.push([x, 3.66, z]);
  }

  for (const [x, z, h] of [[-27, -25.5, 7.5], [-17, -26, 8.4], [-8.5, -25.6, 7.2], [9, -26, 8.2], [18.5, -25.5, 7.4], [27, -26, 8.6], [-11.4, -19.3, 6.2], [12.2, -17.8, 6.6]]) palmeira(x, z, h);
  palmeira(-10, 25, 7, 2); palmeira(10.3, 25, 7.4, 2);

  fio(V(-9, 6, 1), V(9, 7.4, 2.5)); fio(V(-9, 6.2, 1.2), V(9, 7.1, 2.8), 0.8); fio(V(-9, 7.6, 9), V(9, 6, 8.4)); fio(V(-28, 6, -12), V(-9.2, 5.8, 1), 1); fio(V(28, 6, -12), V(9.2, 7.6, 1), 1); fio(V(28, 6.3, -12), V(9.2, 7.9, 1), 1.2);

  // festa na praça: bandeirinhas, mesas de café e redes de pesca
  for (const [a, b, f] of [[V(-9, 6, 4), V(9, 6.4, 5), 0.9]]) bandeirinhas(L, fio, a, b, f);
  for (const [x, z, c] of [[-10.6, -1.6, 0xf4efe2], [-13.4, -1.7, 0xf4efe2], [12.6, -1.6, 0x4fa39c]]) { L.metal.geo(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 24), mat4(x, 0.74, z), c); L.metal.geo(new THREE.CylinderGeometry(0.035, 0.05, 0.72, 10), mat4(x, 0.37, z), 0x24393a); L.metal.geo(new THREE.CylinderGeometry(0.24, 0.26, 0.03, 18), mat4(x, 0.02, z), 0x24393a); colisor(x - 0.38, 0, z - 0.38, x + 0.38, 0.78, z + 0.38); contato(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 0, 0.6); for (const s of [-1, 1]) { L.madeira.caixa(x + s * 0.78, 0.46, z, 0.42, 0.05, 0.42, 0xb58a5c); L.madeira.caixa(x + s * 0.97, 0.76, z, 0.04, 0.5, 0.4, 0xb58a5c); for (const a of [-1, 1]) for (const b of [-1, 1]) L.metal.caixa(x + s * 0.78 + a * 0.17, 0.22, z + b * 0.17, 0.035, 0.44, 0.035, 0x24393a); } L.madeira.geo(new THREE.CylinderGeometry(0.03, 0.03, 2.5, 8), mat4(x, 1.3, z), 0x8a6a48); L.pano.geo(new THREE.ConeGeometry(1.25, 0.5, 8, 1, true), mat4(x, 2.5, z), c === 0x4fa39c ? 0xf4efe2 : 0xd86a52); }
  // barcos no mar
  for (const [x, z, r, c, s] of [[-24, -74, 0.4, 0x5c4038, 1.4], [14, -84, -0.5, 0x3f5054, 1.6], [38, -104, 0.9, 0x8a867c, 1.8], [-70, -140, 0.2, 0x8f8b82, 2.6]]) {
    const casco = new THREE.SphereGeometry(1, 20, 10, 0, 6.29, Math.PI / 2, Math.PI / 2);
    L.liso.geo(casco, mat4(x, -1.5, z, 0, r, 0, s, s * 0.8, s * 2.6), c).geo(casco, mat4(x, -1.42, z, 0, r, 0, s * 1.03, s * 0.2, s * 2.65), 0xcfc6b5);
    L.madeira.geo(new THREE.CylinderGeometry(0.06, 0.08, s * 5, 8), mat4(x, -1.5 + s * 2.5, z), 0xb5a48c);
    const vx = Math.sin(r), vz = Math.cos(r), h = s * 4.8 - 1.5; L.pano.poli([V(x, -0.6, z), V(x + vx * s * 2.2, -0.4, z + vz * s * 2.2), V(x, h, z)], 0xfff3df);
  }

  morro(-150, -190, 38, 92, 0x5c8878); morro(-205, -185, 62, 46, 0x5c8878); morro(-108, -205, 34, 34, 0x5c8878); morro(170, -250, 80, 50, 0x5c8878); morro(235, -210, 70, 84, 0x5c8878);
  morro(-170, 60, 78, 66, 0x4c6656); morro(175, 70, 82, 72, 0x4c6656); morro(0, 200, 130, 72, 0x566f62); morro(-70, 175, 70, 88, 0x4c6656); morro(100, 190, 80, 90, 0x4c6656);
  const cs = Object.values(C);
  const casinhas = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.9 }), 420), tetos = new THREE.InstancedMesh(new THREE.ConeGeometry(0.78, 0.5, 4).rotateY(Math.PI / 4), new THREE.MeshStandardMaterial({ color: 0x5e3e32, roughness: 0.95 }), 420);
  for (let k = 0; k < 420; k++) {
    const lado = k % 3, u = sr(), w = 4 + sr() * 3, h = 3.5 + sr() * 4;
    let x, z, y;
    if (lado === 0) { x = -110 + u * 220; const t = sr(); z = 72 + t * 50; y = 2 + Math.max(0, (z - 72) * 0.62 - 1 + sr() * 2 - Math.abs(x) * 0.05); }
    else { const s = lado === 1 ? -1 : 1, t = sr(); x = s * (72 + t * 44); z = -40 + u * 120; y = Math.max(0, (t * 40 - 8) * 0.75); }
    casinhas.setMatrixAt(k, mat4(x, y + h / 2 - 1, z, 0, 0, 0, w, h + 2, w)); casinhas.setColorAt(k, new THREE.Color(cs[(sr() * cs.length) | 0]).multiplyScalar(0.6)); tetos.setMatrixAt(k, mat4(x, y + h + w * 0.12 + 0.2, z, 0, 0, 0, w, w * 0.6, w));
  }
  cena.add(casinhas, tetos);

  const animar = darVida(cena, { aves: 16, ave: 0xf2f4f4 });
  fechar(); return { fonte: V(0, 3.4, fz), animar };
}
