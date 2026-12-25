// Distrito: zona de galpões e concreto ao anoitecer, com luminárias quentes, palmeiras e a cidade acesa ao fundo.
import * as THREE from 'three';
import { G, V } from './estado.js';
import { colisor } from './fisica.js';
import { mat4 } from './lote.js';
import { oficina } from './cenario.js';

const cv = (w, h, f, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const QUENTE = 0xffab55, TUBO = 0xffd9a0, CONC = [0xb9ae9c, 0xa79f92, 0xc2b7a4, 0x9c968c, 0xb0a08c];
// tinta vermelha de pincel largo, com falhas e escorridos
const pintura = (f, w = 1024, h = 512) => cv(w, h, (x) => { x.lineCap = 'round'; x.lineJoin = 'round'; f(x); x.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 1500; k++) { x.globalAlpha = 0.1 + Math.random() * 0.4; x.beginPath(); x.arc(Math.random() * w, Math.random() * h, Math.random() ** 3 * 7, 0, 7); x.fill(); } for (let k = 0; k < 140; k++) { x.globalAlpha = 0.18; x.fillRect(Math.random() * w, Math.random() * h, 60 + Math.random() * 160, 1.5); } });
const traco = (x, pts, l = 50) => { for (let k = 0; k < 7; k++) { x.strokeStyle = `rgba(${132 + k * 3},${26 + k},${24 + k},.5)`; x.lineWidth = l * (0.5 + Math.random() * 0.5); x.beginPath(); pts.forEach(([a, b], i) => { const p = [a + Math.random() * 12 - 6, b + Math.random() * 12 - 6]; i ? x.lineTo(...p) : x.moveTo(...p); }); x.stroke(); } };
const LETRA = { A: [[[60, 430], [170, 80], [285, 430]], [[105, 310], [245, 310]]], B: [[[80, 90], [95, 430]], [[60, 100], [230, 80], [280, 160], [200, 235], [95, 250]], [[95, 250], [260, 250], [310, 340], [230, 430], [90, 435]]] };
const seta = (l, dir) => pintura((x) => { x.save(); if (dir < 0) x.translate(540, 0); LETRA[l].forEach((t) => traco(x, t)); x.restore(); const m = (a) => (dir > 0 ? a : 1024 - a); traco(x, [[m(370), 440], [m(700), 345]], 36); traco(x, [[m(580), 315], [m(710), 342], [m(645), 440]], 34); });

export function montarDistrito(grupo) {
  const { cena, L, lampadas, contato, solido, sr, tufo, caixote, barril, conteiner, jersey, carro, sacos, poeira, palmeira, fio, fechar } = oficina(grupo, '0.');
  const cil = (l, x, y, z, r, h, c, r2 = r, n = 18) => L[l].geo(new THREE.CylinderGeometry(r2, r, h, n), mat4(x, y + h / 2, z), c);
  const barra = (l, a, b, r, c) => { const o = new THREE.Object3D(); o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); o.updateMatrix(); L[l].geo(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 7), o.matrix, c); };
  const decal = (tex, w, h, x, y, z, ry, op = 1) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; m.renderOrder = 2; cena.add(m); return m; };
  const luz = (x, y, z, cor, forca, R, cone = true) => lampadas.push({ p: V(x, y, z), cor, forca, R, cone });

  // ---- chão: placas de concreto com juntas, remendos e grelhas ----
  const piso = (l, x0, z0, x1, z1, y, c) => L[l].poli([V(x0, y, z1), V(x1, y, z1), V(x1, y, z0), V(x0, y, z0)], c);
  for (let i = -8; i < 8; i++) for (let j = -8; j < 8; j++) { const t = 0x8a + ((sr() * 26) | 0); piso('concreto', i * 8, j * 8, i * 8 + 8, j * 8 + 8, 0, (t << 16) | ((t - 5) << 8) | (t - 12)); }
  piso('concreto', -400, -400, 400, -64, -0.05, 0x55524e); piso('concreto', -400, 64, 400, 400, -0.05, 0x55524e); piso('concreto', -400, -64, -64, 64, -0.05, 0x55524e); piso('concreto', 64, -64, 400, 64, -0.05, 0x55524e);
  for (let k = -7; k < 8; k++) { L.liso.caixa(k * 8 + 2.6, 0.003, 0, 0.022, 0.006, 128, 0x2c2a28); L.liso.caixa(0, 0.003, k * 8 - 1, 128, 0.006, 0.022, 0x2c2a28); }
  for (let k = 0; k < 46; k++) { const x = (sr() - 0.5) * 112, z = (sr() - 0.5) * 110, w = 1 + sr() * 3.4, d = 0.8 + sr() * 2.6; L.concreto.caixa(x, 0.003, z, w, 0.008, d, k % 2 ? 0x5c5a57 : 0x77736c); }
  const canaleta = (x, z, l, e) => { const w = e === 'x' ? l : 0.34, d = e === 'x' ? 0.34 : l; L.metal.caixa(x, 0.006, z, w, 0.014, d, 0x0b0b0c); for (let k = 0; k < l / 0.12; k++) { const q = -l / 2 + k * 0.12; L.metal.caixa(e === 'x' ? x + q : x, 0.012, e === 'x' ? z : z + q, e === 'x' ? 0.03 : 0.3, 0.016, e === 'x' ? 0.3 : 0.03, 0x34332f); } };
  canaleta(0, -41.6, 22, 'x'); canaleta(0, 8, 24, 'x'); canaleta(46, -8, 14, 'x'); canaleta(-46, -8, 14, 'x');

  // ---- luminárias ----
  // arandela: braço, cúpula e lâmpada; (nx, nz) é para fora da parede
  const arandela = (x, y, z, nx, nz, forca = 7, R = 9.5) => { const a = V(x, y + 0.16, z), b = V(x + nx * 0.42, y + 0.2, z + nz * 0.42); barra('metal', a, b, 0.018, 0x1a1a1a); L.metal.caixa(x + nx * 0.02, y + 0.14, z + nz * 0.02, 0.12 + Math.abs(nz) * 0.04, 0.2, 0.12 + Math.abs(nx) * 0.04, 0x232323); L.chapa.geo(new THREE.CylinderGeometry(0.08, 0.26, 0.15, 20, 1, true), mat4(x + nx * 0.45, y + 0.13, z + nz * 0.45), 0x2c2d2c); L.luz.geo(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 18), mat4(x + nx * 0.45, y + 0.07, z + nz * 0.45), 0xffc070); luz(x + nx * 0.6, y - 0.05, z + nz * 0.6, QUENTE, forca, R); };
  const tubo = (x, y, z, e = 'x', forca = 9, R = 11) => { const l = e === 'x', c = (w, h, d, dy, k, co) => L[k].caixa(x, y + dy, z, l ? w : d, h, l ? d : w, co); c(1.7, 0.07, 0.2, 0.06, 'metal', 0x3a3b3b); c(1.6, 0.045, 0.1, 0, 'luz', 0xffe2ae); luz(x, y - 0.12, z, TUBO, forca, R); };
  const poste = (x, z, dx, dz) => { cil('metal', x, 0, z, 0.1, 6.4, 0x26282a, 0.065); cil('concreto', x, 0, z, 0.26, 0.35, 0x8d8a84); barra('metal', V(x, 6.35, z), V(x + dx * 1.6, 6.62, z + dz * 1.6), 0.04, 0x26282a); L.metal.caixa(x + dx * 1.8, 6.6, z + dz * 1.8, 0.3 + Math.abs(dx) * 0.4, 0.12, 0.3 + Math.abs(dz) * 0.4, 0x2b2d2f); L.luz.caixa(x + dx * 1.8, 6.53, z + dz * 1.8, 0.2 + Math.abs(dx) * 0.34, 0.03, 0.2 + Math.abs(dz) * 0.34, 0xffb866); luz(x + dx * 1.8, 6.35, z + dz * 1.8, QUENTE, 26, 15); colisor(x - 0.14, 0, z - 0.14, x + 0.14, 6, z + 0.14); contato(x - 0.1, z - 0.1, x + 0.1, z + 0.1, 0, 0.5); };

  // ---- peças de fachada; face: [nx, nz], u ao longo da parede ----
  const FACE = { n: [0, 1], s: [0, -1], l: [1, 0], o: [-1, 0] };
  const naFace = (f, x0, z0, x1, z1, u) => { const [nx, nz] = FACE[f]; return nz ? [u, nz > 0 ? z1 : z0] : [nx > 0 ? x1 : x0, u]; };
  const peca = (l, f, x, y, z, w, h, prof, sai, c) => { const [nx, nz] = FACE[f]; L[l].caixa(x + nx * sai, y, z + nz * sai, nz ? w : prof, h, nz ? prof : w, c); };
  const lado = (f, d) => (FACE[f][1] ? [d, 0] : [0, d]);
  const janela = (f, x, y, z, w = 1.3, h = 1.5, acesa = false, grade = true) => {
    peca('liso', f, x, y, z, w, h, 0.03, 0.006, 0x050607); if (acesa) peca('luz', f, x, y, z, w - 0.12, h - 0.12, 0.02, 0.016, 0x5c3a18); else peca('vidro', f, x, y, z, w - 0.1, h - 0.1, 0.02, 0.018, 0x1a2228);
    for (const s of [-1, 1]) { const [a, b] = lado(f, s * (w / 2)); peca('concreto', f, x + a, y, z + b, 0.09, h + 0.16, 0.14, 0.05, 0x8f887c); } peca('concreto', f, x, y - h / 2 - 0.05, z, w + 0.3, 0.1, 0.26, 0.09, 0x9a9386); peca('concreto', f, x, y + h / 2 + 0.05, z, w + 0.18, 0.1, 0.16, 0.05, 0x8f887c);
    peca('metal', f, x, y, z, 0.045, h, 0.04, 0.035, 0x1b1c1d); peca('metal', f, x, y + h * 0.18, z, w, 0.04, 0.04, 0.035, 0x1b1c1d); if (grade) for (let k = 1; k < 7; k++) { const [a, b] = lado(f, -w / 2 + (k * w) / 7); peca('metal', f, x + a, y, z + b, 0.016, h, 0.016, 0.1, 0x191a1a); }
  };
  const porta = (f, x, z, c = 0x4a5450, w = 1.05, h = 2.2) => { peca('liso', f, x, h / 2, z, w + 0.1, h + 0.05, 0.03, 0.006, 0x080808); peca('chapa', f, x, h / 2, z, w, h, 0.05, 0.03, c); for (const s of [-1, 1]) { const [a, b] = lado(f, s * (w / 2 + 0.07)); peca('metal', f, x + a, h / 2, z + b, 0.12, h + 0.12, 0.12, 0.05, 0x33332f); } peca('metal', f, x, h + 0.07, z, w + 0.26, 0.13, 0.12, 0.05, 0x33332f); const [a, b] = lado(f, w * 0.36); peca('metal', f, x + a, 1.02, z + b, 0.05, 0.16, 0.06, 0.09, 0xb8b2a4); peca('metal', f, x, 0.2, z, w - 0.1, 0.3, 0.02, 0.062, 0x5a5a56); };
  const portaRolo = (f, x, z, w = 4, h = 3.4, c = 0x5b5f5e) => { peca('liso', f, x, h / 2, z, w + 0.1, h, 0.02, 0.005, 0x0a0a0a); for (let k = 0; k < h / 0.13; k++) peca('chapa', f, x, 0.08 + k * 0.13, z, w, 0.112, 0.05, 0.035 + (k % 2) * 0.008, c); for (const s of [-1, 1]) { const [a, b] = lado(f, s * (w / 2 + 0.09)); peca('metal', f, x + a, h / 2, z + b, 0.18, h + 0.1, 0.16, 0.07, 0x2c2d2c); } peca('metal', f, x, h + 0.16, z, w + 0.4, 0.36, 0.34, 0.15, 0x3a3b39); };
  const ar = (f, x, y, z) => { peca('liso', f, x, y, z, 0.92, 0.62, 0.34, 0.28, 0xa8a69e); peca('metal', f, x, y, z, 0.52, 0.5, 0.02, 0.455, 0x1d1f20); for (let k = -3; k < 4; k++) peca('metal', f, x, y + k * 0.07, z, 0.5, 0.012, 0.02, 0.468, 0x77766f); for (const s of [-1, 1]) { const [a, b] = lado(f, s * 0.34); peca('metal', f, x + a, y - 0.36, z + b, 0.04, 0.05, 0.5, 0.25, 0x2a2a28); } };
  const cano = (f, x, z, h, c = 0x4a4844) => { const [nx, nz] = FACE[f]; cil('metal', x + nx * 0.09, 0, z + nz * 0.09, 0.05, h, c); for (let y = 0.6; y < h; y += 1.9) peca('metal', f, x, y, z, 0.2, 0.05, 0.12, 0.07, 0x2c2b29); };
  const quadro = (f, x, y, z) => { peca('metal', f, x, y, z, 0.5, 0.7, 0.2, 0.1, 0x6b6c66); peca('metal', f, x, y, z, 0.42, 0.62, 0.02, 0.205, 0x77786f); const [nx, nz] = FACE[f]; cil('metal', x + nx * 0.08, y + 0.35, z + nz * 0.08, 0.025, 2.2, 0x3a3936); };

  // prédio de concreto: base mais escura, frisos, platibanda e, se pedido, janelas e portas em cada face
  const predio = (x0, z0, x1, z1, h, o = {}) => {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, c = o.c ?? CONC[(sr() * 5) | 0], mat = o.mat || 'concreto'; solido(mat, cx, 0, cz, w, h, d, c); contato(x0, z0, x1, z1, 0, 1.5, 0.75);
    L.concreto.caixa(cx, 0.3, cz, w + 0.09, 0.6, d + 0.09, 0x7d776c); L.concreto.caixa(cx, h + 0.1, cz, w + 0.34, 0.24, d + 0.34, 0x9b9488); L.concreto.caixa(cx, h + 0.42, cz, w, 0.6, d, 0x8d867b); L.concreto.caixa(cx, h + 0.74, cz, w + 0.18, 0.09, d + 0.18, 0xa59e91);
    if (h > 5) L.concreto.caixa(cx, 3.72, cz, w + 0.14, 0.2, d + 0.14, 0x969084);
    for (const f of o.faces ?? 'nslo') { const v = FACE[f][1], a = v ? x0 : z0, b = v ? x1 : z1, C = b - a, n = Math.max(1, Math.floor(C / 3.6)), P = C / n; for (let k = 0; k < n; k++) { const u = a + (k + 0.5) * P, [x, z] = naFace(f, x0, z0, x1, z1, u), r = sr();
      if (o.limpo?.includes(f)) continue; if (r < 0.2 && C > 4) porta(f, x, z, [0x46504c, 0x5a3428, 0x3e4650][(sr() * 3) | 0]); else if (r < 0.52) janela(f, x, 1.95, z, 1.3, 1.3, sr() < 0.16); else if (r < 0.64) quadro(f, x, 1.6, z);
      if (h > 5) { if (sr() < 0.72) janela(f, x, 5.25, z, 1.4, 1.5, sr() < 0.3, false); if (sr() < 0.3) ar(f, x, 4.15, z); } if (sr() < 0.34) cano(f, x + (v ? P * 0.42 : 0), z + (v ? 0 : P * 0.42), h); } }
    for (const [f, u, y = 3.1] of o.luzes ?? []) { const [x, z] = naFace(f, x0, z0, x1, z1, u); arandela(x, y, z, ...FACE[f]); }
    if (w > 5 && d > 5) for (let k = 0; k < 2; k++) { const x = x0 + 1.6 + sr() * (w - 3.2), z = z0 + 1.6 + sr() * (d - 3.2), t = 1 + sr() * 0.7; L.chapa.caixa(x, h + 0.7 + t / 2, z, t * 1.5, t, t, 0x5f625f); L.metal.caixa(x, h + 0.75 + t, z, t * 1.55, 0.08, t * 1.05, 0x343634); L.metal.caixa(x, h + 0.7 + t * 0.55, z - t / 2 - 0.01, t * 1.2, t * 0.6, 0.02, 0x171819); }
    if (o.antena) antena(cx + w * 0.3, h + 0.7, cz - d * 0.2, 4.4); if (o.grade) guarda([[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]], h + 0.76);
  };
  const antena = (x, y, z, h) => { cil('metal', x, y, z, 0.035, h, 0x1d1e20, 0.02, 8); for (const [q, l] of [[0.95, 1.7], [0.86, 1.3]]) { barra('metal', V(x - l / 2, y + h * q, z), V(x + l / 2, y + h * q + 0.12, z), 0.014, 0x1d1e20); for (let k = -4; k < 5; k++) barra('metal', V(x + k * l / 9, y + h * q + 0.05, z - 0.34), V(x + k * l / 9, y + h * q + 0.05, z + 0.34), 0.009, 0x1d1e20); } };
  const guarda = (pts, y, alt = 1) => { for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 1.3)); for (const h of [0.35, 0.68, 1]) barra('metal', V(a[0], y + h * alt, a[1]), V(b[0], y + h * alt, b[1]), h === 1 ? 0.028 : 0.016, 0x232426); for (let k = 0; k <= n; k++) barra('metal', V(a[0] + (b[0] - a[0]) * k / n, y, a[1] + (b[1] - a[1]) * k / n), V(a[0] + (b[0] - a[0]) * k / n, y + alt, a[1] + (b[1] - a[1]) * k / n), 0.022, 0x232426); } };
  const muro = (x0, z0, x1, z1, h, c = 0xb6ab99) => { const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, l = w > d; solido('concreto', cx, 0, cz, w, h, d, c); L.concreto.caixa(cx, h + 0.05, cz, w + 0.12, 0.12, d + 0.12, 0x9a9387); L.concreto.caixa(cx, 0.2, cz, w + 0.06, 0.4, d + 0.06, 0x7f796e); const C = l ? w : d, n = Math.round(C / 4); for (let k = 1; k < n; k++) { const u = -C / 2 + k * C / n; L.concreto.caixa(l ? cx + u : cx, h / 2, l ? cz : cz + u, l ? 0.035 : w + 0.01, h, l ? d + 0.01 : 0.035, 0x5d574e); } };
  // tela de alambrado com mureta
  const tTela = cv(128, 128, (x) => { x.strokeStyle = '#8f9290'; x.lineWidth = 5; for (const s of [-1, 1]) for (let k = -2; k < 4; k++) { x.beginPath(); x.moveTo(k * 64 - 8, s > 0 ? -8 : 136); x.lineTo(k * 64 + 136, s > 0 ? 136 : -8); x.stroke(); } }); tTela.wrapS = tTela.wrapT = THREE.RepeatWrapping;
  const mTela = new THREE.MeshStandardMaterial({ map: tTela, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.6 });
  const alambrado = (x0, z0, x1, z1, base = 1.05, h = 3.3) => { const l = Math.hypot(x1 - x0, z1 - z0), e = Math.abs(x1 - x0) > Math.abs(z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; if (base) { solido('concreto', cx, 0, cz, e ? l : 0.3, base, e ? 0.3 : l, 0xb3a895); L.concreto.caixa(cx, base + 0.04, cz, e ? l + 0.06 : 0.38, 0.09, e ? 0.38 : l + 0.06, 0xa29b8e); }
    colisor(Math.min(x0, x1) - 0.06, base, Math.min(z0, z1) - 0.06, Math.max(x0, x1) + 0.06, h, Math.max(z0, z1) + 0.06, true); const g = new THREE.PlaneGeometry(l, h - base - 0.1), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * l / 0.26, u.getY(i) * (h - base) / 0.26); const m = new THREE.Mesh(g, mTela); m.position.set(cx, (h + base) / 2, cz); if (!e) m.rotation.y = Math.PI / 2; m.castShadow = false; m.receiveShadow = true; cena.add(m);
    const n = Math.round(l / 2.6); for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, z = z0 + (z1 - z0) * k / n; cil('metal', x, 0, z, 0.045, h + 0.1, 0x53565a, 0.045, 10); } for (const y of [base + 0.1, h]) barra('metal', V(x0, y, z0), V(x1, y, z1), 0.028, 0x53565a); };
  // caixote de carga: tábuas, travessas e estrado
  const carga = (x, z, w = 2.2, d = 1.7, h = 1.25, y = 0, c = 0xa3b6bb) => { const e = y ? 0 : 0.17; if (e) { for (const s of [-1, 0, 1]) L.madeira.caixa(x, 0.07, z + s * d * 0.42, w + 0.12, 0.1, 0.12, 0x7d6a50); for (let k = 0; k < 7; k++) L.madeira.caixa(x - w / 2 + (k + 0.5) * w / 7, 0.145, z, w / 7 - 0.05, 0.035, d + 0.12, 0x8d785a); }
    solido('madeira', x, y + e, z, w, h, d, c, !y); G.colisores.at(-1).y0 = y; const T = 0.05, k2 = 0x8b9ca1; for (let q = 1; q < 4; q++) for (const s of [-1, 1]) { L.liso.caixa(x, y + e + q * h / 4, z + s * d / 2, w, 0.012, 0.006, 0x140f0a); L.liso.caixa(x + s * w / 2, y + e + q * h / 4, z, 0.006, 0.012, d, 0x140f0a); }
    for (const s of [-1, 1]) { for (const q of [-1, 0, 1]) { L.madeira.caixa(x + q * (w / 2 - 0.05), y + e + h / 2, z + s * (d / 2 + T / 2), 0.12, h + 0.02, T, k2); L.madeira.caixa(x + s * (w / 2 + T / 2), y + e + h / 2, z + q * (d / 2 - 0.05), T, h + 0.02, 0.12, k2); } for (const q of [0.06, h - 0.06]) { L.madeira.caixa(x, y + e + q, z + s * (d / 2 + T / 2 + 0.004), w + 0.1, 0.12, T, k2); L.madeira.caixa(x + s * (w / 2 + T / 2 + 0.004), y + e + q, z, T, 0.12, d + 0.1, k2); } } L.madeira.caixa(x, y + e + h + 0.02, z, w + 0.1, 0.05, d + 0.1, 0x98a8ac); };
  // caixa metálica escura com cantoneiras
  const bau = (x, z, w = 2.6, d = 2, h = 1.6, y = 0) => { solido('madeira', x, y, z, w, h, d, 0x57707a, !y); for (const a of [-1, 1]) for (const b of [-1, 1]) L.madeira.caixa(x + a * w / 2, y + h / 2, z + b * d / 2, 0.13, h + 0.04, 0.13, 0x46606a); for (const a of [-1, 1]) for (const q of [0.05, h - 0.05]) { L.madeira.caixa(x, y + q, z + a * d / 2, w + 0.1, 0.12, 0.1, 0x46606a); L.madeira.caixa(x + a * w / 2, y + q, z, 0.1, 0.12, d + 0.1, 0x46606a); } for (const a of [-1, 1]) { L.chapa.caixa(x, y + h / 2, z + a * d / 2, 0.1, h, 0.09, 0x46606a); L.metal.caixa(x + w * 0.22, y + h * 0.55, z + a * (d / 2 + 0.05), 0.2, 0.08, 0.05, 0x55585a); } };
  const tambor = (x, z, c = 0x33373a) => { L.metal.geo(new THREE.LatheGeometry([[0, 0.02], [0.375, 0.02], [0.4, 0], [0.4, 0.05], [0.385, 0.07], [0.385, 0.36], [0.402, 0.385], [0.385, 0.41], [0.385, 0.74], [0.402, 0.765], [0.385, 0.79], [0.385, 1.07], [0.4, 1.09], [0.4, 1.13], [0.378, 1.13], [0.37, 1.1], [0, 1.1]].map(([a, b]) => new THREE.Vector2(a, b)), 40), mat4(x, 0, z), c); L.metal.geo(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 14), mat4(x + 0.2, 1.115, z), 0x4b4d4e); colisor(x - 0.38, 0, z - 0.38, x + 0.38, 1.13, z + 0.38); contato(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 0, 0.6, 0.8); };
  const cone = (x, z, ry = 0) => { L.liso.geo(new THREE.BoxGeometry(0.46, 0.045, 0.46), mat4(x, 0.023, z, 0, ry), 0x2a1a14); const r = (y) => 0.17 - y * 0.185; for (const [a, b, c] of [[0.04, 0.24, 0xc8401c], [0.24, 0.38, 0xd8d4cc], [0.38, 0.5, 0xc8401c], [0.5, 0.6, 0xd8d4cc], [0.6, 0.76, 0xc8401c]]) L.lataria.geo(new THREE.CylinderGeometry(r(b), r(a), b - a, 26, 1, true), mat4(x, (a + b) / 2, z), c); contato(x - 0.16, z - 0.16, x + 0.16, z + 0.16, 0, 0.35, 0.7); };
  const pneus = (x, z, n = 3) => { for (let k = 0; k < n; k++) L.liso.geo(new THREE.TorusGeometry(0.27, 0.11, 10, 26).rotateX(Math.PI / 2), mat4(x + (sr() - 0.5) * 0.08, 0.11 + k * 0.2, z), 0x121314); colisor(x - 0.33, 0, z - 0.33, x + 0.33, n * 0.2, z + 0.33); contato(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 0, 0.4, 0.7); };
  // galpão aberto de um lado: pórticos de aço, telhado, tubos de luz
  const galpao = (x0, z0, x1, z1, h, boca, o = {}) => { // boca: face aberta
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, t = 0.35, C = 0xb9aa8c; piso('concreto', x0, z0, x1, z1, 0.012, 0x8e8778);
    const par = { n: [cx, z1 - t / 2, w, t], s: [cx, z0 + t / 2, w, t], l: [x1 - t / 2, cz, t, d], o: [x0 + t / 2, cz, t, d] }; for (const f of 'nslo') if (!boca.includes(f)) { const [a, b, c, e] = par[f]; solido('concreto', a, 0, b, c, h, e, C); L.concreto.caixa(a, 0.55, b, c + 0.03, 1.1, e + 0.03, 0x6e6a60); }
    colisor(x0, h, z0, x1, h + 0.5, z1); L.chapa.caixa(cx, h + 0.25, cz, w + 0.8, 0.14, d + 0.8, 0x4a4c4a); for (const s of [-1, 1]) { L.chapa.caixa(cx, h + 0.05, cz + s * (d / 2 + 0.3), w + 0.9, 0.7, 0.12, 0x3f4241); L.chapa.caixa(cx + s * (w / 2 + 0.3), h + 0.05, cz, 0.12, 0.7, d + 0.9, 0x3f4241); }
    const lx = w > d, N = Math.max(2, Math.round((lx ? w : d) / 4)); for (let k = 0; k <= N; k++) { const u = -(lx ? w : d) / 2 + 0.2 + k * ((lx ? w : d) - 0.4) / N; L.metal.caixa(lx ? cx + u : cx, h - 0.2, lx ? cz : cz + u, lx ? 0.18 : w, 0.36, lx ? d : 0.18, 0x3b3a34); }
    for (const f of boca) { const v = FACE[f][1], a = v ? x0 : z0, b = v ? x1 : z1, n = Math.max(1, Math.round((b - a) / (o.vao || 5))); for (let k = 0; k <= n; k++) { const [x, z] = naFace(f, x0, z0, x1, z1, a + 0.18 + k * (b - a - 0.36) / n), [nx, nz] = FACE[f]; if (o.livre?.(x, z)) continue; solido('chapa', x - nx * 0.18, 0, z - nz * 0.18, 0.34, h, 0.34, 0x474943, true); L.concreto.caixa(x - nx * 0.18, 0.3, z - nz * 0.18, 0.5, 0.6, 0.5, 0x8d877a); } }
    for (const [x, z, e] of o.tubos ?? []) tubo(x, h - 0.55, z, e);
  };

  // =============== base do ataque: a cena de abertura ===============
  alambrado(4.8, -57.6, 4.8, -45.4); alambrado(4.8, -45.4, 9.4, -45.4); alambrado(9.4, -45.4, 15.4, -45.4);
  predio(9.4, -57.6, 19.6, -49, 4.4, { c: 0x9c9384, luzes: [['o', -52.5, 3.2]], faces: 'on' });
  bau(6.4, -43.4, 2.7, 1.9, 1.62); bau(6.5, -43.4, 2.7, 1.9, 1.62, 1.62); bau(9.5, -43.3, 2.6, 1.9, 1.62);
  carga(3.5, -42.5, 2.5, 1.7, 1.3); tambor(3.05, -46.3); cone(3.62, -47.05, 0.3); pneus(3.6, -52.2);
  predio(7, -36.4, 20, -18, 8.6, { c: 0xb8ab97, faces: 'nl', grade: true, luzes: [['n', 13], ['l', -30], ['l', -22]] });
  { // fachada com varanda, voltada para a rua do meio
    const x = 7; janela('s', 15.6, 5.6, -36.4, 0.9, 1, false); janela('s', 10.2, 5.9, -36.4, 0.8, 0.8, false); cano('s', 12.4, -36.4, 8.6); arandela(8.5, 4.75, -36.4, 0, -1, 15, 13); quadro('s', 17.6, 1.6, -36.4); porta('s', 14.4, -36.4, 0x3a403e);
    L.concreto.caixa(x - 0.8, 3.95, -27.4, 1.8, 0.22, 16, 0x8f887b); L.chapa.caixa(x - 1.68, 3.86, -27.4, 0.1, 0.36, 16.1, 0x5a2c22); colisor(x - 1.7, 3.8, -35.4, x, 4.1, -19.4); guarda([[x, -35.4], [x - 1.66, -35.4], [x - 1.66, -19.4], [x, -19.4]], 4.06); for (const z of [-35, -31, -27.4, -23.6, -19.8]) { barra('metal', V(x, 3.1, z), V(x - 1.55, 3.86, z), 0.045, 0x4a2a22); }
    peca('chapa', 'o', x, 1.9, -31, 7.6, 3.6, 0.03, 0.015, 0x6b3a2c); for (const [z, a] of [[-33.6, 0], [-30.4, 1], [-26, 0], [-22, 0]]) janela('o', x, 5.5, z, 1.9, 2, !!a, false); porta('o', x, -29.2, 0x33302c, 1.2, 2.3); janela('o', x, 1.9, -32.6, 1.3, 1.4); janela('o', x, 1.9, -22, 1.3, 1.4); ar('o', x, 2.9, -25.4); arandela(x, 3.05, -27.4, -1, 0, 5, 8); quadro('o', x, 1.5, -24.4);
  }
  // muro com a seta do ponto B
  muro(-14, -37.2, -2, -36.7, 3.9, 0xbdb2a0); decal(seta('B', 1), 6.4, 3.2, -7.5, 2.1, -37.24, Math.PI, 0.86); arandela(-3.2, 3.3, -36.7, 0, 1, 7);
  predio(-20, -36.7, -14, -18, 4.4, { c: 0xa9a192, faces: 'nos', luzes: [['o', -30], ['s', -17]] }); predio(-14, -30.6, -5, -18, 4.8, { c: 0xa39b8c, faces: 'nsl', antena: true, luzes: [['l', -29], ['s', -8], ['l', -20.5]] });
  { const x = -6, y = 5.6, z = -29.6; L.chapa.caixa(x, y + 0.75, z, 1.5, 1.3, 1.5, 0x4a4c4c); L.metal.caixa(x, y + 1.44, z, 1.62, 0.1, 1.62, 0x2c2e2f); for (const a of [-1, 1]) for (const b of [-1, 1]) L.metal.caixa(x + a * 0.65, y - 0.1, z + b * 0.65, 0.08, 0.5, 0.08, 0x2a2b2c); antena(x + 0.1, y + 1.45, z, 1.6); }
  antena(-12.4, 4.4, -35.6, 5.2); barra('metal', V(-12.4, 0, -35.6), V(-12.4, 4.6, -35.6), 0.05, 0x1d1e20); ar('l', -14, 5.2, -36); for (const [a, b] of [[[7, 8.4, -35], [-12.4, 8.4, -35.6]], [[7, 7.7, -30], [-12.4, 7.6, -35.6]], [[-12.4, 9, -35.6], [-19, 6, -42]], [[-6, 7.6, -29.6], [-12.4, 8, -35.6]], [[7, 7, -20], [-6, 7.4, -29.6]]]) fio(V(...a), V(...b), 0.9);
  // galpão da direita
  galpao(-19.6, -57.6, -6.4, -42.2, 5.2, 'l', { vao: 14.4, tubos: [[-8.6, -43.5, 'x'], [-9.6, -49, 'x'], [-9.6, -54, 'x'], [-15.6, -46, 'z'], [-15.6, -53, 'z']] }); porta('s', -10.2, -42.5, 0x6b7068); janela('s', -14.6, 2.1, -42.5, 1.5, 1.2, false);
  for (const [x, z] of [[-10.2, -42.62]]) { peca('liso', 's', -12.6, 2.4, z, 1.1, 0.8, 0.05, 0.05, 0x2b231a); peca('liso', 's', -12.6, 2.4, z, 0.95, 0.65, 0.02, 0.08, 0x5a4a34); }
  carga(-13.2, -44, 2, 1.6, 1.2); carga(-15.6, -44, 2, 1.6, 1.2); carga(-14.4, -44, 2, 1.5, 1.1, 1.38); bau(-17.6, -48.6, 2.2, 2.4, 1.6); tambor(-18.6, -51.4); tambor(-18.7, -52.3, 0x5a3324); carga(-17.6, -55, 2.4, 2, 1.4); cone(-8.4, -44.2);
  muro(-60, -58.4, 60, -57.6, 5, 0x9f9687); muro(-19.6, -42.2, -19.2, -41.8, 3.4);

  // =============== contorno ===============
  muro(-60.4, -58, -59.6, 58, 5.2, 0xa89f8f); muro(59.6, -58, 60.4, 58, 5.2, 0xa89f8f); muro(-60, 57.6, 60, 58.4, 5.2, 0xa89f8f);
  predio(24, -57.6, 60, -45, 6.6, { c: 0xada392, faces: 'n', luzes: [['n', 27], ['n', 36], ['n', 45], ['n', 54]] }); predio(-60, -57.6, -24, -45, 6.6, { c: 0xa19a8c, faces: 'n', luzes: [['n', -28], ['n', -38], ['n', -48]] });
  colisor(19.6, 0, -57.6, 24, 6, -45.4); L.concreto.caixa(21.8, 2.2, -46, 4.4, 4.4, 1, 0xa79f90); colisor(-24, 0, -57.6, -19.6, 6, -45); L.concreto.caixa(-21.8, 2.2, -45.6, 4.4, 4.4, 1, 0xa79f90);

  // =============== ruas laterais e miolo (espelhado, com acabamento diferente) ===============
  for (const s of [-1, 1]) {
    const m = (a, b) => (s > 0 ? [a, b] : [-b, -a]), P = (a, z0, b, z1, h, o) => { const [x0, x1] = m(a, b); const f = o?.luzes?.map(([q, u, y]) => [s > 0 ? q : { l: 'o', o: 'l' }[q] || q, FACE[q][1] ? u * s : u, y]); predio(x0, z0, x1, z1, h, { ...o, luzes: f }); };
    P(26, -36.6, 39, -14, s > 0 ? 7.4 : 5.2, { luzes: [['s', 32], ['l', -30], ['l', -19], ['o', -24]], antena: s < 0, grade: s > 0 });
    P(26, -8, 39, 12, s > 0 ? 5 : 7.8, { luzes: [['l', -3], ['l', 8], ['s', 32], ['o', 2], ['n', 32]], antena: s > 0 });
    P(12.5, -12, 20, 12, s > 0 ? 6.8 : 4.6, { luzes: [['o', -8], ['o', 6], ['l', 0], ['n', 16]] });
    P(15, 24.5, 29.5, 37, 5.4, { luzes: [['s', 22], ['l', 31], ['n', 22], ['o', 31]] });
    // rua larga: cobertura
    const X = (x) => x * s; conteiner(X(43), -27, 0, 'z', s > 0 ? 0x4a3a30 : 0x33454a); carga(X(50.4), -20, 2.2, 1.8, 1.3); bau(X(52.8), -20.2, 2.2, 2.2, 1.6); jersey(X(45.6), -11.6); jersey(X(47.7), -11.6); carro(X(53.6), -4, 0, Math.PI / 2, s > 0 ? 0x4a5054 : 0x5c5148); carga(X(42), 0, 2, 2, 1.3); tambor(X(43.6), 0.6, 0x4a2c22); tambor(X(43.5), -0.4); sacos(X(49.6), 6.4, 0, 2.6); pneus(X(41), -9.2, 4); cone(X(44), -12.6); cone(X(49.2), -12.4);
    poste(X(56.8), -28, -s, 0); poste(X(41.2), -14.4, s, 0); poste(X(56.8), 3, -s, 0); poste(X(24.2), -42.8, 0, 1); poste(X(23), 16, 0, 1);
    // beco entre os blocos
    bau(X(24.4), -12.2, 2, 1.8, 1.5); tambor(X(21), -5.6); tambor(X(21.2), 3); carga(X(24.6), 6.6, 1.8, 1.8, 1.25); poeira(X(23), -4, 0, 4, 30); poeira(X(48), -16, 0, 7, 40); poeira(X(46), 14, 0, 5, 26);
    for (const [x, z] of [[58.6, -40], [58.7, 12], [40, 13.2], [11.6, 13]]) tufo(X(x), 0, z, 0.45, 9);
    fio(V(X(41.2), 6.3, -14.4), V(X(56.8), 6.3, -28), 1); fio(V(X(23), 6.3, 16), V(X(20), 6.6, -36), 1.4);
    // rua até o ponto, vinda do meio
    jersey(X(32), 19); carga(X(27.4), 15.4, 2, 1.7, 1.25); sacos(X(33.4), 27.6, 0, 2.4, 'z');
    // base da defesa
    P(16.5, 43.4, 60, 57.6, 6.2, { faces: 's', luzes: [['s', 24], ['s', 34], ['s', 44], ['s', 54]] }); palmeira(X(13.2), 55.8, 9); carga(X(9.8), 47.6, 2.2, 1.7, 1.3); bau(X(12.8), 47.4, 2.4, 2, 1.6);
  }
  // miolo: caixas e contêineres entre as duas rotas
  conteiner(-5.4, -10.6, 0, 'z', 0x59382c); conteiner(6.6, 3.4, 0, 'z', 0x32454c); bau(7.4, -11, 2.4, 2, 1.6); carga(5, -13.4, 2.2, 1.7, 1.3); tambor(-2.6, -15.4); jersey(-3.6, 1.2); jersey(-5.7, 1.2); carga(-8.6, 7.6, 2.2, 2, 1.35); tambor(-6.8, 8.3, 0x4a2c22); sacos(3, -3, 0, 2.6); cone(2, -6); poste(-11.4, -13.4, 1, 0); poste(4.7, -25, -1, 0); poste(11.4, 14, -1, 0); palmeira(-10.4, 13.6, 10); palmeira(-10.4, -33.8, 9.6); palmeira(-3.4, -17, 8.2); palmeira(8.6, -16.6, 9); palmeira(23, -34, 12); palmeira(10.6, -14.6, 11); poeira(0, -4, 0, 9, 60); poeira(1, -30, 0, 5, 26);
  predio(-7, 25, 7, 36.4, 5, { c: 0xb2a693, faces: 'nslo', luzes: [['s', 0, 3.3], ['l', 31], ['o', 31], ['n', 0]] }); decal(seta('A', -1), 4.4, 2.2, 4.2, 2, 24.96, Math.PI, 0.9); sacos(-3.2, 21.2, 0, 2.6); jersey(4, 21.4); fio(V(-11.4, 6.2, -13.4), V(11.4, 6.2, 14), 1.4);

  // =============== ponto A: pátio de carga a céu aberto ===============
  muro(57, 14, 57.5, 43.4, 4.4); muro(33.4, 37, 34, 43.4, 4.4); decal(seta('A', 1), 5, 2.5, 56.96, 2.2, 25, -Math.PI / 2, 0.9);
  conteiner(41, 18.6, 0, 'x', 0x6a3a28); conteiner(41, 18.6, 2.58, 'x', 0x3c4a4c); carga(50, 25.4, 2.2, 1.8, 1.3); bau(43.6, 28, 2.2, 2, 1.6); bau(43.6, 28, 2, 1.8, 1.4, 1.62); carga(53.4, 15.6, 2.2, 1.8, 1.3); tambor(47.6, 20.4); tambor(48.4, 20.6, 0x5a3324); jersey(50.4, 33.6); jersey(52.5, 33.6); carga(38.4, 33.4, 2, 2, 1.35); poste(56, 29, -1, 0); poste(35, 38, 0.7, -0.7); poste(48, 41.6, 0, -1); palmeira(55, 39.6, 11); palmeira(36.6, 15.2, 9.5); cone(45, 33); cone(42.6, 22.4); poeira(46, 25, 0, 8, 50);
  // =============== ponto B: dentro do galpão ===============
  galpao(-57.4, 15.6, -34.6, 37, 6.2, 'lsno', { vao: 7.4, livre: (x, z) => (Math.abs(x + 46) < 3 && z < 16) || (z > 21 && z < 26 && x > -36) || (Math.abs(x + 46) < 4.6 && z > 36) || x < -56, tubos: [[-52, 20, 'x'], [-46, 20, 'x'], [-40, 20, 'x'], [-52, 27, 'x'], [-46, 27, 'x'], [-40, 27, 'x'], [-52, 34, 'x'], [-46, 34, 'x'], [-40, 34, 'x']] });
  muro(-58, 14, -57.5, 43.4, 6.2, 0xb9aa8c); muro(-34, 37, -33.4, 43.4, 4.4); decal(seta('B', -1), 5, 2.5, -57.46, 2.2, 25, Math.PI / 2, 0.9);
  bau(-41, 18.8, 2.6, 2, 1.7); bau(-43.7, 18.8, 2.4, 2, 1.7); bau(-41, 18.8, 2.4, 1.8, 1.5, 1.72); carga(-50, 25.4, 2.2, 1.8, 1.3); carga(-43.6, 28, 2.2, 1.9, 1.4); carga(-43.6, 28, 1.9, 1.7, 1.1, 1.59); bau(-53.4, 17.4, 2.2, 1.8, 1.5); tambor(-47.6, 20.4); tambor(-48.4, 20.7, 0x5a3324); jersey(-50.4, 33.6); jersey(-52.5, 33.6); carga(-38.4, 33.4, 2, 2, 1.35); pneus(-55.6, 34.6, 4); cone(-45, 33); poste(-48, 41.6, 0, -1); palmeira(-37.4, 40.6, 10); porta('l', -57.5, 31, 0x4a5450);

  // =============== fora do alcance: prédios vizinhos e a cidade ===============
  const fundo = (x, z, w, d, h) => { L.concreto.caixa(x, h / 2, z, w, h, d, CONC[(sr() * 5) | 0]); L.concreto.caixa(x, h + 0.2, z, w + 0.4, 0.4, d + 0.4, 0x6b665e); const n = Math.floor(w / 3); for (let k = 0; k < n; k++) for (let q = 0; q < Math.floor(h / 3); q++) if (sr() < 0.7) janela('s', x - w / 2 + (k + 0.5) * w / n, 1.8 + q * 3, z - d / 2, 1.2, 1.3, sr() < 0.32, false); if (sr() < 0.6) antena(x + w * 0.2, h + 0.4, z, 5); };
  for (let k = 0; k < 15; k++) fundo(-84 + k * 12, 68 + sr() * 14, 8 + sr() * 5, 9, 6 + sr() * 7); for (let k = 0; k < 8; k++) palmeira(-70 + k * 20 + sr() * 8, 62 + sr() * 3, 10 + sr() * 5);
  for (const s of [-1, 1]) for (let k = 0; k < 9; k++) { const h = 6 + sr() * 8; L.concreto.caixa(s * (69 + sr() * 6), h / 2, -54 + k * 14, 12, h, 10, CONC[k % 5]); }
  const T = [], U = [], C = [], I = [], torre = (x, z, w, d, h, br) => { for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) { const o = T.length / 3, l = ax === bx ? d : w; for (const [px, pz, y, u] of [[bx, bz, -4, 0], [ax, az, -4, 1], [ax, az, h, 1], [bx, bz, h, 0]]) { T.push(x + px * w / 2, y, z + pz * d / 2); U.push(u * l, y); C.push(br, h, x + z); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); } };
  for (let k = 0; k < 90; k++) { const a = -1.5 + sr() * 3, R = 210 + sr() * 170, h = 18 + sr() ** 2 * 62; torre(Math.sin(a) * R, Math.cos(a) * R, 12 + sr() * 14, 12 + sr() * 14, h, 0.5 + sr() * 0.5); }
  torre(-3, 215, 15, 15, 88, 1); torre(-3, 215, 10, 10, 97, 1); torre(-3, 215, 1.2, 1.2, 124, 0.2); torre(-28, 235, 20, 16, 56, 0.8); torre(-66, 240, 26, 20, 62, 0.9); torre(-92, 230, 20, 20, 70, 0.9); torre(-60, 262, 17, 17, 74, 1); torre(26, 240, 22, 18, 44, 0.8); torre(58, 260, 24, 20, 66, 0.8);
  const gt = new THREE.BufferGeometry(); gt.setAttribute('position', new THREE.Float32BufferAttribute(T, 3)); gt.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); gt.setAttribute('d', new THREE.Float32BufferAttribute(C, 3)); gt.setIndex(I);
  const mt = new THREE.Mesh(gt, new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'attribute vec3 d;varying vec3 D,W;varying vec2 u;void main(){D=d;u=uv;W=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 D,W;varying vec2 u;float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    void main(){vec2 g=vec2(u.x/1.9,u.y/3.3),c=floor(g),f=fract(g);vec2 fw=fwidth(g);float j=smoothstep(.12,.12+fw.x*1.5,f.x)*smoothstep(.88,.88-fw.x*1.5,f.x)*smoothstep(.2,.2+fw.y*1.5,f.y)*smoothstep(.8,.8-fw.y*1.5,f.y);float r=h(c+D.z*.37),an=h(vec2(c.y,D.z)),on=step(1.-D.x*(.2+.35*step(.7,an)),r);
      vec3 b=mix(vec3(.035,.04,.07),vec3(.1,.095,.15),smoothstep(0.,1.,W.y/D.y));b*=mix(1.,.5,j);b+=vec3(1.35,.72,.3)*j*on*(.35+.9*h(c*1.7+3.));b+=vec3(.5,.26,.12)*exp(-W.y*.06)*D.x;
      vec3 n=vec3(.24,.19,.27);gl_FragColor=vec4(mix(b,n,.22*smoothstep(80.,-10.,W.y)+.07),1.);}` })); mt.frustumCulled = false; cena.add(mt);
  return { fonte: null, luz: fechar() };
}
