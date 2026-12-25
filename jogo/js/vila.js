// Vila Maré Alta: casario colonial, igreja, praça e calçadão.
import * as THREE from 'three';
import { G, V } from './estado.js';
import { colisor } from './fisica.js';
import { mat4 } from './lote.js';
import { oficina } from './cenario.js';
import { darVida, bandeirinhas } from './vida.js';

export function montarVila(grupo) {
  const { cena, L, contato, solido, sr, flor, arbusto, caixote, barril, canteiro, banco, barraca, palmeira, fio, morro, fechar } = oficina(grupo, 'vMu.y>1.99&&vMu.z>15.9?2.:0.');

  // ---- chão ----
  L.pedra.poli([V(-34, 0, 34), V(34, 0, 34), V(34, 0, -22), V(-34, 0, -22)], 0xf6e6cf);
  L.calcada.poli([V(-34, 0, -22.4), V(34, 0, -22.4), V(34, 0, -32), V(-34, 0, -32)], 0xd8d4cc);
  L.cantaria.caixa(0, 0.03, -22.2, 68, 0.1, 0.5, 0xd9c8b2);

  // ---- telhado de quatro águas ----
  const telhado = (x, y, z, w, d, h) => {
    const b = 0.55, X = w / 2 + b, Z = d / 2 + b, lx = w >= d, r = Math.abs(X - Z);
    const A = V(x - X, y, z + Z), B = V(x + X, y, z + Z), C = V(x + X, y, z - Z), D = V(x - X, y, z - Z);
    const e = lx ? V(x - r, y + h, z) : V(x, y + h, z + r), f = lx ? V(x + r, y + h, z) : V(x, y + h, z - r);
    if (lx) { L.telha.poli([A, B, f, e]).poli([C, D, e, f]).poli([B, C, f]).poli([D, A, e]); }
    else { L.telha.poli([B, C, f, e]).poli([D, A, e, f]).poli([A, B, e]).poli([C, D, f]); }
    L.reboco.caixa(x, y - 0.12, z, w + 0.7, 0.26, d + 0.7, 0xfaf3e4);
    L.madeira.caixa(x, y + 0.03, z, w + 1.05, 0.08, d + 1.05, 0x8a5a3c);
  };

  const DIR = { n: [0, -1], s: [0, 1], l: [1, 0], o: [-1, 0] };
  const PORTAS = [0x4f9a9a, 0xb5654a, 0x5580a8, 0x5f8f78, 0xa87c58];

  function casa(x, z, w, d, h, corP, faces, { teto = 'telha', y = 0, porta = true, vao = 0 } = {}) {
    L.reboco.caixa(x, y + h / 2 + vao / 2, z, w, h - vao, d, corP);
    colisor(x - w / 2, y + vao, z - d / 2, x + w / 2, y + h, z + d / 2);
    if (!vao) { L.cantaria.caixa(x, y + 0.35, z, w + 0.14, 0.7, d + 0.14, 0xcbb9a2); contato(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y, 1.6, 0.6); }
    if (teto === 'telha') telhado(x, y + h, z, w, d, Math.min(w, d) * 0.26);
    else {
      L.reboco.caixa(x, y + h + 0.1, z, w + 0.5, 0.25, d + 0.5, 0xfaf3e4);
      for (const s of [-1, 1]) { L.reboco.caixa(x + s * w / 2, y + h + 0.6, z, 0.25, 0.8, d + 0.25, corP); L.reboco.caixa(x, y + h + 0.6, z + s * d / 2, w + 0.25, 0.8, 0.25, corP); }
      L.reboco.caixa(x, y + h + 1.04, z, w + 0.4, 0.09, d + 0.4, 0xfaf3e4);
    }
    const venez = PORTAS[(sr() * PORTAS.length) | 0];
    for (const f of faces) {
      const [nx, nz] = DIR[f], W = nx ? d : w, m = (nx ? w : d) / 2;
      const cx = (l, s, yy, a, b, c, fora, co) => L[l].caixa(x + nx * (m + fora) + (nx ? 0 : s), y + yy, z + nz * (m + fora) + (nx ? s : 0), nx ? c : a, b, nx ? a : c, co);
      for (const s of [-1, 1]) cx('reboco', s * (W / 2 - 0.14), h / 2 + vao / 2, 0.32, h - vao, 0.16, 0, 0xfaf3e4);
      const hr = (n) => { const q1 = Math.sin(x * 12.9 + z * 78.2 + nx * 3.1 + nz * 5.7 + n * 37.7) * 43758.5; return q1 - Math.floor(q1); };
      if (!vao) { const c = W / 2 - 0.42; cx('metal', c, h / 2, 0.1, h, 0.1, 0.1, 0x4d5356); for (let q2 = 1; q2 < h; q2 += 2.4) cx('metal', c, q2, 0.17, 0.06, 0.16, 0.08, 0x3a3f42); }
      for (let p = 1; p < Math.floor(h / 3); p++) if (hr(p) < 0.5) { const s = (hr(p + 9) - 0.5) * (W - 2.4), yb = p * 3.05 + 0.42; cx('chapa', s, yb, 0.84, 0.56, 0.34, 0.2, 0xc9ccca); cx('metal', s - 0.12, yb, 0.44, 0.44, 0.36, 0.2, 0x24282b); cx('metal', s, yb - 0.34, 0.7, 0.05, 0.4, 0.18, 0x3a3f42); }
      const cols = Math.max(1, Math.floor(W / 2.7)), pisos = Math.floor(h / 3), pc = (sr() * cols) | 0;
      for (let p = 0; p < pisos; p++) {
        if (p * 3 + 0.6 < vao) continue;
        if (p) cx('reboco', 0, p * 3.05 + 0.12, W, 0.14, 0.12, 0.02, 0xfaf3e4);
        for (let k = 0; k < cols; k++) {
          const s = (k + 0.5) * (W / cols) - W / 2, yb = p * 3.05;
          if (!p && porta && (k === pc || sr() < 0.22)) {
            cx('cantaria', s, 1.35, 1.75, 2.7, 0.22, 0, 0xe9dcc6); cx('madeira', s, 1.22, 1.3, 2.35, 0.28, 0, venez);
            cx('metal', s + 0.42, 1.1, 0.08, 0.18, 0.4, 0, 0x8a7a58); cx('cantaria', s, 0.08, 1.9, 0.16, 0.7, 0.2, 0xcbb9a2);
            continue;
          }
          const acesa = sr() < 0.05;
          cx('reboco', s, yb + 1.85, 1.24, 1.72, 0.18, 0, 0xcdc6b8);
          cx(acesa ? 'luz' : 'vidro', s, yb + 1.85, 0.94, 1.42, 0.22, 0, acesa ? 0xffc98a : 0x3a5870);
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
  const C = { coral: 0xe08f6c, ocre: 0xf0cf94, verde: 0x86bdb0, rosa: 0xeab9a0, azul: 0x8db4cc, creme: 0xf6ead2, lilas: 0xe9ddd0, menta: 0xb6d4c4 };
  casa(-31, -16, 6, 11.8, 9.4, C.ocre, ['l', 'n']); casa(-31, -4, 6, 12, 6.4, C.azul, ['l'], { teto: 'reto' });
  casa(-31, 8, 6, 11.8, 9.4, C.rosa, ['l']); casa(-31, 21, 6, 14, 9.6, C.verde, ['l'], { y: 0 });
  casa(31, -16, 6, 11.8, 6.6, C.verde, ['o', 'n']); casa(31, -4, 6, 12, 9.5, C.coral, ['o']);
  casa(31, 8, 6, 11.8, 6.5, C.creme, ['o'], { teto: 'reto' }); casa(31, 21, 6, 14, 9.6, C.lilas, ['o']);
  casa(-19, 31.5, 17.6, 7, 9.2, C.coral, ['n'], { y: 2 }); casa(19, 31.5, 17.6, 7, 9.2, C.azul, ['n'], { y: 2 });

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
  solido('cantaria', 0, 0, 23.5, 56, 1.98, 15, 0xe2cfb5);
  L.pedra.caixa(0, 1.98, 23.5, 56, 0.05, 15, 0xd8d0c4); G.colisores.at(-1).y1 = 2;
  for (const [cx, w] of [[0, 9], [-24, 4.4], [24, 4.4]]) {
    for (let k = 0; k < 8; k++) { const h = (k + 1) * 0.25, z = 12.25 + k * 0.5; solido('cantaria', cx, 0, z, w, h, 0.5, k % 2 ? 0xf0e0c8 : 0xe4d2b8, k === 0); }
    if (w > 5) for (const s of [-1, 1]) { solido('cantaria', cx + s * (w / 2 + 0.3), 0, 14, 0.6, 2.5, 4.2, 0xd9c6ac); esferaPedra(cx + s * (w / 2 + 0.3), 2.8, 12.2); }
  }
  // muretas em degrau dos dois lados das escadas laterais: ninguém entra por cima da quina
  for (const s of [-1, 1]) for (const x of [s * 21.66, s * 26.34]) for (let k = 0; k < 4; k++) { const z = 12.5 + k, h = 1.35 + k * 0.5; solido('cantaria', x, 0, z, 0.28, h, 1, 0xe2cfb5, k === 0); L.cantaria.caixa(x, h + 0.05, z, 0.38, 0.1, 1.04, 0xf3e6d0); }
  function esferaPedra(x, y, z) { L.cantaria.geo(new THREE.SphereGeometry(0.34, 16, 12), mat4(x, y, z), 0xf0e0c8); }
  const balaustre = new THREE.LatheGeometry([[0.06, 0], [0.12, 0.06], [0.06, 0.14], [0.13, 0.32], [0.06, 0.52], [0.1, 0.6]].map(([a, b]) => new THREE.Vector2(a, b)), 8);
  const guarda = (x0, x1, y, z) => {
    const w = x1 - x0, c = (x0 + x1) / 2;
    colisor(x0, y, z - 0.18, x1, y + 0.95, z + 0.18);
    L.cantaria.caixa(c, y + 0.08, z, w, 0.16, 0.36, 0xe9dcc6); L.cantaria.caixa(c, y + 0.86, z, w, 0.16, 0.4, 0xf3e6d0);
    for (let x = x0 + 0.25; x < x1; x += 0.42) L.reboco.geo(balaustre, mat4(x, y + 0.16, z), 0xfaf3e4);
    for (let x = x0; x <= x1 + 0.01; x += w / Math.max(1, Math.round(w / 4))) L.cantaria.caixa(x, y + 0.52, z, 0.4, 1.04, 0.44, 0xe9dcc6);
  };
  guarda(-21.6, -5.1, 2, 16.2); guarda(5.1, 21.6, 2, 16.2); guarda(-34, 34, 0, -31.8);
  colisor(-34, 0, -34, 34, 30, -32, true); colisor(-36, 0, -34, -34, 30, 34, true); colisor(34, 0, -34, 36, 30, 34, true); colisor(-34, 0, 34, 34, 30, 36, true);
  L.cantaria.caixa(0, -1.6, -32.5, 200, 3.2, 1.2, 0xbfa88d); L.pedra.caixa(-67, -0.1, 0, 66, 0.2, 64, 0xd8c3ad); L.pedra.caixa(67, -0.1, 0, 66, 0.2, 64, 0xd8c3ad);
  // fecha as pontas do calçadão
  for (const s of [-1, 1]) { solido('reboco', s * 32.4, 0, -27, 1.2, 3.4, 10.4, 0xf5e6c8); L.telha.caixa(s * 32.4, 3.5, -27, 1.6, 0.25, 10.8, 0xffffff); casa(s * 38, -27, 9, 9, 7, s < 0 ? C.coral : C.azul, ['n', 'o', 'l']); }

  // ---- igreja ----
  (() => {
    const y = 2, z = 31;
    colisor(-10, 0, 28, 10, 18, 34);
    L.reboco.caixa(0, y + 5, z, 9, 10, 6, 0xfaf4e8); contato(-8, 28, 8, 34, 2, 1.8, 0.6);
    const s = new THREE.Shape(); s.moveTo(-4.7, 0); s.bezierCurveTo(-4.4, 1.6, -2.6, 1, -2.3, 2.4); s.bezierCurveTo(-2, 3.8, -0.8, 3.5, 0, 4.4); s.bezierCurveTo(0.8, 3.5, 2, 3.8, 2.3, 2.4); s.bezierCurveTo(2.6, 1, 4.4, 1.6, 4.7, 0); s.closePath();
    const gx = new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.1, bevelSegments: 2, curveSegments: 12 });
    L.liso.geo(gx, mat4(0, y + 10, 27.9), 0xd9a860); L.liso.geo(gx, mat4(0, y + 10.1, 27.7, 0, 0, 0, 0.86), 0xfaf4e8);
    L.liso.caixa(0, y + 15.3, 28.2, 0.14, 1.7, 0.14, 0xd9a860); L.liso.caixa(0, y + 15.6, 28.2, 0.8, 0.14, 0.14, 0xd9a860);
    const roda = new THREE.CylinderGeometry(1.05, 1.05, 0.3, 32).rotateX(Math.PI / 2);
    L.liso.geo(roda, mat4(0, y + 8, 27.95), 0xd9a860); L.luz.geo(roda, mat4(0, y + 8, 27.87, 0, 0, 0, 0.8), 0x8a6a48);
    for (let k = 0; k < 4; k++) L.liso.geo(new THREE.BoxGeometry(1.7, 0.08, 0.1), mat4(0, y + 8, 27.68, 0, 0, k * Math.PI / 4), 0xd9a860);
    L.cantaria.caixa(0, y + 2.1, 27.95, 3.3, 4.2, 0.4, 0xe0bd88); L.madeira.caixa(0, y + 1.8, 27.8, 2.5, 3.6, 0.3, 0x7a3b28); L.cantaria.caixa(0, y + 4.4, 27.8, 4, 0.3, 0.8, 0xe0bd88);
    L.metal.caixa(0, y + 1.8, 27.63, 0.05, 3.6, 0.03, 0xe0a83c);
    for (const q2 of [-1, 1]) {
      L.azulejo.caixa(q2 * 3, y + 2, 27.95, 1.8, 3.2, 0.12, 0xffffff); L.liso.caixa(q2 * 3, y + 6, 27.95, 1.4, 1.9, 0.14, 0xd9a860); L.vidro.caixa(q2 * 3, y + 6, 27.92, 1.1, 1.6, 0.16, 0x3a5870);
      const tx = q2 * 6.6; // torres
      L.reboco.caixa(tx, y + 6.5, z - 0.6, 4, 13, 5.2, 0xfaf4e8);
      for (const yy of [4.7, 9.6, 13]) L.liso.caixa(tx, y + yy, z - 0.6, 4.5, 0.3, 5.7, 0xd9a860);
      for (const e of [-1, 1]) L.liso.caixa(tx + e * 1.85, y + 6.5, 27.82, 0.36, 13, 0.16, 0xd9a860);
      L.azulejo.caixa(tx, y + 2, 27.75, 2.4, 3, 0.14, 0xffffff); L.liso.caixa(tx, y + 7.1, 27.78, 1.3, 2.2, 0.12, 0xd9a860); L.vidro.caixa(tx, y + 7.1, 27.75, 1, 1.9, 0.14, 0x3a5870);
      L.liso.caixa(tx, y + 11.3, 27.78, 1.8, 2.4, 0.1, 0x3a2830); L.metal.geo(new THREE.LatheGeometry([[0.05, 0.9], [0.32, 0.8], [0.4, 0.3], [0.62, 0]].map(([a, b]) => new THREE.Vector2(a, b)), 16), mat4(tx, y + 10.8, 27.75), 0xd99a35);
      L.azulejo.geo(new THREE.LatheGeometry([[2.1, 0], [2.05, 0.7], [1.5, 1.7], [0.7, 2.3], [0.4, 2.7], [0.1, 3.6]].map(([a, b]) => new THREE.Vector2(a, b)).reverse(), 20), mat4(tx, y + 13.1, z - 0.6), 0x4f8f9a);
      L.metal.geo(new THREE.SphereGeometry(0.22, 12, 10), mat4(tx, y + 16.7, z - 0.6), 0xe0a83c);
    }
  })();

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
  for (const [a, b, f] of [[V(-9, 6, 4), V(9, 6.4, 5), 0.9], [V(-9, 5.8, 7.4), V(9, 5.6, 7), 0.9], [V(-6.5, 3.5, -20.8), V(6.5, 3.5, -20.8), 0.5], [V(-28, 5.4, -4), V(-20, 5.6, 1), 0.6], [V(28, 5.4, -4), V(20, 5.6, 1), 0.6]]) bandeirinhas(L, fio, a, b, f);
  for (const [x, z, c] of [[-10.6, -1.6, 0xf4efe2], [-13.4, -1.7, 0xf4efe2], [12.6, -1.6, 0x4fa39c]]) { L.metal.geo(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 24), mat4(x, 0.74, z), c); L.metal.geo(new THREE.CylinderGeometry(0.035, 0.05, 0.72, 10), mat4(x, 0.37, z), 0x24393a); L.metal.geo(new THREE.CylinderGeometry(0.24, 0.26, 0.03, 18), mat4(x, 0.02, z), 0x24393a); colisor(x - 0.38, 0, z - 0.38, x + 0.38, 0.78, z + 0.38); contato(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 0, 0.6); for (const s of [-1, 1]) { L.madeira.caixa(x + s * 0.78, 0.46, z, 0.42, 0.05, 0.42, 0xb58a5c); L.madeira.caixa(x + s * 0.97, 0.76, z, 0.04, 0.5, 0.4, 0xb58a5c); for (const a of [-1, 1]) for (const b of [-1, 1]) L.metal.caixa(x + s * 0.78 + a * 0.17, 0.22, z + b * 0.17, 0.035, 0.44, 0.035, 0x24393a); } L.madeira.geo(new THREE.CylinderGeometry(0.03, 0.03, 2.5, 8), mat4(x, 1.3, z), 0x8a6a48); L.pano.geo(new THREE.ConeGeometry(1.25, 0.5, 8, 1, true), mat4(x, 2.5, z), c === 0x4fa39c ? 0xf4efe2 : 0xd86a52); }
  // barcos no mar
  for (const [x, z, r, c, s] of [[-24, -52, 0.4, 0x8a5a4c, 1.2], [14, -60, -0.5, 0x5f7a80, 1.4], [38, -80, 0.9, 0xb8b4aa, 1.6], [-70, -120, 0.2, 0xc4c0b6, 2.4]]) {
    const casco = new THREE.SphereGeometry(1, 20, 10, 0, 6.29, Math.PI / 2, Math.PI / 2);
    L.liso.geo(casco, mat4(x, -1.5, z, 0, r, 0, s, s * 0.8, s * 2.6), c).geo(casco, mat4(x, -1.42, z, 0, r, 0, s * 1.03, s * 0.2, s * 2.65), 0xfaf4e8);
    L.madeira.geo(new THREE.CylinderGeometry(0.06, 0.08, s * 5, 8), mat4(x, -1.5 + s * 2.5, z), 0xb5a48c);
    const vx = Math.sin(r), vz = Math.cos(r), h = s * 4.8 - 1.5; L.pano.poli([V(x, -0.6, z), V(x + vx * s * 2.2, -0.4, z + vz * s * 2.2), V(x, h, z)], 0xfff3df);
  }

  morro(-150, -190, 38, 92, 0x5c8878); morro(-205, -185, 62, 46, 0x5c8878); morro(-108, -205, 34, 34, 0x5c8878); morro(170, -250, 80, 50, 0x5c8878); morro(235, -210, 70, 84, 0x5c8878);
  morro(-120, 60, 75, 60, 0x507c6a); morro(125, 70, 80, 66, 0x507c6a); morro(0, 130, 120, 62, 0x5c8878); morro(-60, 110, 60, 78, 0x507c6a); morro(90, 125, 70, 80, 0x507c6a);
  const cs = Object.values(C);
  const casinhas = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.9 }), 420), tetos = new THREE.InstancedMesh(new THREE.ConeGeometry(0.78, 0.5, 4).rotateY(Math.PI / 4), new THREE.MeshStandardMaterial({ color: 0xc27a58, roughness: 0.9 }), 420);
  for (let k = 0; k < 420; k++) {
    const lado = k % 3, u = sr(), w = 4 + sr() * 3, h = 3.5 + sr() * 4;
    let x, z, y;
    if (lado === 0) { x = -75 + u * 150; const t = sr(); z = 42 + t * 48; y = Math.max(0, (z - 42) * 0.62 - 1 + sr() * 2 - Math.abs(x) * 0.05); }
    else { const s = lado === 1 ? -1 : 1, t = sr(); x = s * (42 + t * 40); z = -24 + u * 80; y = Math.max(0, (t * 40 - 8) * 0.75); }
    casinhas.setMatrixAt(k, mat4(x, y + h / 2 - 1, z, 0, 0, 0, w, h + 2, w)); casinhas.setColorAt(k, new THREE.Color(cs[(sr() * cs.length) | 0])); tetos.setMatrixAt(k, mat4(x, y + h + w * 0.12 + 0.2, z, 0, 0, 0, w, w * 0.6, w));
  }
  cena.add(casinhas, tetos);

  const animar = darVida(cena, { aves: 16, ave: 0xf2f4f4 });
  fechar(); return { fonte: V(0, 3.4, fz), animar };
}
