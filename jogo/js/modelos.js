// Modelos 3D montados por código: armas, robôs e agentes.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Lote, mat4 } from './lote.js';

const cache = new Map();
const rbox = (w, h, d, r) => { const k = [w, h, d, r].join(); if (!cache.has(k)) cache.set(k, new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01))); return cache.get(k); };
const esf = new THREE.SphereGeometry(1, 24, 16), cil = new THREE.CylinderGeometry(1, 1, 1, 20), cilz = cil.clone().rotateX(Math.PI / 2), tor = new THREE.TorusGeometry(1, 0.16, 8, 28), cap = new THREE.CapsuleGeometry(1, 1, 6, 16);

let pal = null; // troca de cores usada pelas skins
// Peça = conjunto com partes foscas, metálicas e luminosas
class Peca {
  constructor() { this.l = { fosco: new Lote(), metal: new Lote(), luz: new Lote() }; for (const l of Object.values(this.l)) { const g = l.geo; l.geo = (a, m, c) => g.call(l, a, m, pal ? pal(c) : c); } }
  c(w, h, d, x, y, z, cor, k = 'metal', rx = 0, ry = 0, rz = 0, r = 0.012) { this.l[k].geo(rbox(w, h, d, r), mat4(x, y, z, rx, ry, rz), cor); return this; }
  z(r, len, x, y, z, cor, k = 'metal') { this.l[k].geo(cilz, mat4(x, y, z, 0, 0, 0, r, r, len), cor); return this; }
  y(r, len, x, y, z, cor, k = 'metal', rx = 0, rz = 0) { this.l[k].geo(cil, mat4(x, y, z, rx, 0, rz, r, len, r), cor); return this; }
  e(rx, ry, rz, x, y, z, cor, k = 'fosco', a = 0, b = 0, c = 0) { this.l[k].geo(esf, mat4(x, y, z, a, b, c, rx, ry, rz), cor); return this; }
  t(r, x, y, z, cor, k = 'metal', rx = 0, ry = 0, e = 1) { this.l[k].geo(tor, mat4(x, y, z, rx, ry, 0, r, r, r * e), cor); return this; }
  cap(r, len, x, y, z, cor, k = 'fosco', rx = 0, rz = 0, f = 1) { this.l[k].geo(cap, mat4(x, y, z, rx, 0, rz, r, len / 3, r * f), cor); return this; }
  geos() { const g = {}; for (const k in this.l) if (this.l[k].i.length) g[k] = this.l[k].geometria(); return g; }
}
export const MAT = {
  fosco: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68 }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.78 }),
  luz: new THREE.MeshBasicMaterial({ vertexColors: true }),
};
MAT.luz.color.setScalar(2.6);
function grupo(geos, mats = MAT, sombra = true) {
  const g = new THREE.Group();
  for (const k in geos) { const m = new THREE.Mesh(geos[k], mats[k]); m.castShadow = sombra; m.receiveShadow = sombra; g.add(m); }
  return g;
}

// ---------------------------------------------------------------- armas
// Cano aponta para -z; origem na empunhadura.
const ESC = 0x23272d, MED = 0x4a5159, CLA = 0xb9bdc0, MAD = 0x8a4f2b, OURO = 0xd9a24a;
const FORMAS = {
  pardal: (p, m, s, ac) => { // pistola
    s.c(0.042, 0.046, 0.23, 0, 0.055, -0.07, CLA).c(0.044, 0.02, 0.05, 0, 0.055, 0.02, MED); for (let k = 0; k < 4; k++) s.c(0.046, 0.034, 0.005, 0, 0.055, 0.005 + k * 0.011, ESC);
    s.c(0.006, 0.012, 0.012, 0, 0.084, -0.17, OURO).c(0.03, 0.012, 0.012, 0, 0.083, 0.03, ESC);
    p.c(0.036, 0.03, 0.2, 0, 0.018, -0.065, ESC).c(0.034, 0.12, 0.052, 0, -0.045, 0.02, MAD, 'fosco', 0.22).c(0.008, 0.026, 0.01, 0, -0.012, -0.03, OURO).c(0.012, 0.008, 0.06, 0, -0.03, -0.035, ESC).z(0.011, 0.03, 0, 0.055, -0.19, ESC).c(0.038, 0.008, 0.08, 0, 0.022, -0.1, ac, 'luz');
    m.c(0.026, 0.1, 0.036, 0, -0.06, 0.024, MED, 'metal', 0.22);
  },
  vespa: (p, m, s, ac) => { // submetralhadora
    p.c(0.056, 0.08, 0.3, 0, 0.045, -0.08, 0xe0a030, 'fosco', 0, 0, 0, 0.02).c(0.058, 0.03, 0.31, 0, 0.082, -0.08, ESC).z(0.02, 0.16, 0, 0.045, -0.29, ESC).z(0.028, 0.07, 0, 0.045, -0.36, MED);
    p.c(0.036, 0.11, 0.05, 0, -0.045, 0.03, ESC, 'fosco', 0.2).c(0.034, 0.09, 0.04, 0, -0.03, -0.2, ESC, 'fosco', -0.12).c(0.03, 0.03, 0.18, 0, 0.055, 0.15, MED).c(0.034, 0.1, 0.022, 0, 0.03, 0.24, ESC, 'fosco');
    p.c(0.03, 0.03, 0.05, 0, 0.115, -0.04, ESC).t(0.022, 0, 0.14, -0.04, ESC).c(0.06, 0.007, 0.12, 0, 0.032, -0.13, ac, 'luz');
    for (let k = 0; k < 3; k++) p.c(0.06, 0.02, 0.016, 0, 0.05, -0.02 - k * 0.028, 0x3a2a14, 'fosco');
    m.c(0.028, 0.19, 0.04, 0, -0.09, -0.09, ESC, 'metal', -0.08); s.c(0.02, 0.012, 0.03, 0.035, 0.075, -0.02, CLA);
  },
  carcara: (p, m, s, ac) => { // fuzil
    p.c(0.054, 0.078, 0.3, 0, 0.045, -0.04, ESC, 'metal', 0, 0, 0, 0.016).c(0.06, 0.066, 0.26, 0, 0.045, -0.3, 0x2f6f73, 'fosco', 0, 0, 0, 0.018).z(0.013, 0.3, 0, 0.05, -0.55, MED).z(0.021, 0.09, 0, 0.05, -0.7, ESC);
    p.c(0.024, 0.016, 0.48, 0, 0.092, -0.16, MED); for (let k = 0; k < 12; k++) p.c(0.028, 0.008, 0.012, 0, 0.102, 0.05 - k * 0.038, ESC);
    p.c(0.046, 0.05, 0.1, 0, 0.13, -0.06, ESC, 'metal', 0, 0, 0, 0.014).t(0.03, 0, 0.162, -0.06, ESC).c(0.006, 0.05, 0.006, 0, 0.12, -0.42, OURO);
    p.c(0.036, 0.11, 0.05, 0, -0.045, 0.06, ESC, 'fosco', 0.28).c(0.036, 0.055, 0.14, 0, 0.035, 0.17, MED).c(0.042, 0.12, 0.12, 0, 0.015, 0.28, 0x2f6f73, 'fosco', 0, 0, 0, 0.02).c(0.038, 0.06, 0.045, 0, -0.01, -0.28, ESC, 'fosco');
    for (const q of [-1, 1]) for (let k = 0; k < 4; k++) p.c(0.006, 0.02, 0.034, q * 0.031, 0.05, -0.21 - k * 0.055, ESC); p.c(0.063, 0.007, 0.2, 0, 0.022, -0.3, ac, 'luz');
    m.c(0.03, 0.12, 0.064, 0, -0.045, -0.08, MED, 'metal', 0.05).c(0.03, 0.08, 0.06, 0, -0.125, -0.098, MED, 'metal', 0.3); s.c(0.026, 0.014, 0.04, 0.034, 0.07, 0.01, CLA);
  },
  jiboia: (p, m, s, ac) => { // escopeta
    p.c(0.058, 0.082, 0.24, 0, 0.04, -0.02, MED, 'metal', 0, 0, 0, 0.018).z(0.02, 0.56, 0, 0.062, -0.4, ESC).z(0.017, 0.48, 0, 0.022, -0.36, MED).c(0.05, 0.012, 0.02, 0, 0.044, -0.6, ESC).c(0.008, 0.016, 0.008, 0, 0.088, -0.66, OURO);
    p.c(0.04, 0.06, 0.14, 0, 0, 0.14, MAD, 'fosco', 0.35).c(0.046, 0.11, 0.2, 0, -0.035, 0.28, MAD, 'fosco', 0.1, 0, 0, 0.022).c(0.048, 0.11, 0.02, 0, -0.045, 0.385, ESC, 'fosco', 0.1).c(0.06, 0.008, 0.16, 0, 0.012, -0.03, ac, 'luz');
    for (let k = 0; k < 4; k++) p.z(0.011, 0.055, 0.04, 0.05, -0.06, 0xd8342c, 'fosco'), p.y(0.011, 0.06, 0.038, 0.04, 0.05 - k * 0.028, 0xd8342c, 'fosco');
    s.c(0.062, 0.058, 0.17, 0, 0.022, -0.34, MAD, 'fosco', 0, 0, 0, 0.022); for (let k = 0; k < 5; k++) s.c(0.066, 0.044, 0.008, 0, 0.022, -0.28 - k * 0.028, 0x5c321a, 'fosco');
  },
  gaviao: (p, m, s, ac) => { // rifle de precisão
    p.c(0.052, 0.07, 0.42, 0, 0.035, -0.04, 0xe8dcc4, 'fosco', 0, 0, 0, 0.02).z(0.016, 0.62, 0, 0.055, -0.55, ESC).c(0.05, 0.045, 0.1, 0, 0.055, -0.87, ESC).c(0.046, 0.12, 0.2, 0, 0.0, 0.25, 0xe8dcc4, 'fosco', 0, 0, 0, 0.024).c(0.05, 0.12, 0.02, 0, 0, 0.355, ESC, 'fosco').c(0.04, 0.03, 0.12, 0, 0.075, 0.23, ESC, 'fosco');
    p.c(0.036, 0.12, 0.05, 0, -0.05, 0.08, ESC, 'fosco', 0.25).z(0.027, 0.24, 0, 0.125, -0.06, ESC).z(0.036, 0.07, 0, 0.125, -0.2, ESC).z(0.033, 0.05, 0, 0.125, 0.07, ESC).z(0.03, 0.004, 0, 0.125, -0.237, 0x67d5e8, 'luz').y(0.013, 0.03, 0, 0.158, -0.06, MED);
    for (const z of [-0.13, 0.02]) p.c(0.03, 0.04, 0.03, 0, 0.09, z, MED); for (const q of [-1, 1]) p.y(0.007, 0.2, q * 0.05, -0.05, -0.32, MED, 'metal', 0, q * 0.35); p.c(0.054, 0.008, 0.3, 0, 0.012, -0.1, ac, 'luz');
    m.c(0.032, 0.09, 0.08, 0, -0.025, -0.07, ESC); s.y(0.007, 0.05, 0.045, 0.045, 0.05, CLA, 'metal', 0, 1.2).e(0.013, 0.013, 0.013, 0.07, 0.037, 0.05, CLA, 'metal');
  },
  onca: (p, m, s, ac) => { // metralhadora pesada
    p.c(0.08, 0.1, 0.34, 0, 0.035, -0.04, 0xc77c2e, 'fosco', 0, 0, 0, 0.022).c(0.084, 0.03, 0.36, 0, 0.09, -0.04, ESC).z(0.034, 0.34, 0, 0.045, -0.38, MED).z(0.018, 0.2, 0, 0.045, -0.62, ESC).z(0.03, 0.07, 0, 0.045, -0.7, ESC);
    for (let k = 0; k < 7; k++) p.z(0.039, 0.014, 0, 0.045, -0.24 - k * 0.044, ESC); for (const [a, b, c] of [[0.02, 0.03, -0.12], [-0.03, 0.06, 0.02], [0.035, 0.0, 0.05], [-0.02, 0.01, -0.16]]) p.c(0.083, 0.02, 0.03, 0, b, c, 0x3a2212, 'fosco', a * 8);
    p.c(0.04, 0.11, 0.05, 0, -0.06, 0.07, ESC, 'fosco', 0.25).c(0.05, 0.1, 0.16, 0, 0.01, 0.23, ESC, 'fosco', 0, 0, 0, 0.02).c(0.012, 0.05, 0.012, 0, 0.13, -0.22, OURO).c(0.05, 0.02, 0.012, 0, 0.115, 0.08, MED).c(0.03, 0.03, 0.14, 0, 0.14, -0.05, MED).c(0.086, 0.008, 0.2, 0, 0, -0.06, ac, 'luz');
    m.c(0.13, 0.13, 0.12, -0.03, -0.07, -0.09, ESC, 'fosco', 0, 0, 0, 0.02); for (let k = 0; k < 5; k++) m.z(0.008, 0.06, -0.07 + k * 0.004, 0.01 + k * 0.014, -0.09, OURO); s.c(0.03, 0.016, 0.03, 0.05, 0.07, 0, CLA);
  },
};
export const BOCA = { pardal: -0.21, vespa: -0.4, carcara: -0.75, jiboia: -0.69, gaviao: -0.93, onca: -0.74 };

export function criarArma(id, corAc = 0xff8a3c, skin = null, simples = false) {
  const p = new Peca(), m = simples ? p : new Peca(), s = simples ? p : new Peca();
  if (skin?.c) { const [a, b, c, d] = skin.c; pal = (x) => (x === ESC || x === 0x3a2a14 || x === 0x3a2212 || x === 0x5c321a ? c : x === MED ? b : x === OURO ? d : x === corAc ? skin.luz : x === 0x67d5e8 || x === 0xd8342c ? x : a); }
  FORMAS[id](p, m, s, corAc); pal = null;
  if (simples) return grupo(p.geos());
  const g = new THREE.Group(), pente = grupo(m.geos()), ferrolho = grupo(s.geos());
  g.add(grupo(p.geos()), pente, ferrolho);
  g.userData = { pente, ferrolho, boca: BOCA[id] };
  return g;
}
// braço em primeira pessoa: mão na origem, antebraço vai para trás
export function criarBraco(ag, lado) {
  const p = new Peca(), l = ag.luva, d = ag.manga;
  p.e(0.043, 0.05, 0.052, 0, 0, 0, l); for (let k = 0; k < 4; k++) p.cap(0.0135, 0.05, lado * -0.024, 0.026 - k * 0.021, -0.034, l, 'fosco', 1.35, lado * 0.5); p.cap(0.014, 0.05, lado * 0.005, 0.044, -0.026, l, 'fosco', 1.2, 0);
  p.l.fosco.geo(new THREE.CylinderGeometry(0.044, 0.066, 0.42, 18), mat4(0, -0.035, 0.27, Math.PI / 2 - 0.12, 0, 0), d); p.l.metal.geo(cilz, mat4(0, -0.008, 0.075, 0.12, 0, 0, 0.047, 0.047, 0.035), ag.metal); p.c(0.03, 0.008, 0.05, 0, 0.044, 0.13, ag.corHex, 'luz', 0.12);
  return grupo(p.geos(), MAT, false);
}

// ---------------------------------------------------------------- robôs
export const ROBOS = {
  soldado: { esc: 1, cor: 0xe9e2d3, cor2: 0xd9512c, olho: 0xff5a26, largo: 1 }, corredor: { esc: 0.9, cor: 0xf2b233, cor2: 0x2b2d33, olho: 0xff3020, largo: 0.82 },
  atirador: { esc: 1.06, cor: 0x4f7f86, cor2: 0xe9e2d3, olho: 0xff2a55, largo: 0.86 }, pesado: { esc: 1.32, cor: 0x9c3b2c, cor2: 0x33363d, olho: 0xffb020, largo: 1.4 },
  colosso: { esc: 2.3, cor: 0x3c3f4a, cor2: 0xd9512c, olho: 0xff4a1a, largo: 1.35 }, drone: { esc: 1, cor: 0xe9e2d3, cor2: 0x2c8c99, olho: 0xff5a26, largo: 1 },
};
const geosRobo = {};
function pecasRobo(tipo) {
  if (geosRobo[tipo]) return geosRobo[tipo];
  const d = ROBOS[tipo], w = d.largo, P = {}, n = () => new Peca(), E = 0x2b2d33;
  if (tipo === 'drone') {
    const c = (P.corpo = n()); c.e(0.36, 0.26, 0.4, 0, 0, 0, d.cor).e(0.37, 0.12, 0.41, 0, -0.03, 0, d.cor2).e(0.17, 0.17, 0.14, 0, -0.02, -0.33, E, 'metal').e(0.1, 0.1, 0.07, 0, -0.02, -0.44, d.olho, 'luz').z(0.035, 0.3, 0, -0.24, -0.22, E).y(0.015, 0.25, 0, 0.35, 0.1, E).e(0.03, 0.03, 0.03, 0, 0.48, 0.1, d.olho, 'luz');
    for (const s of [-1, 1]) { c.c(0.4, 0.05, 0.1, s * 0.48, 0.05, 0, E).t(0.27, s * 0.78, 0.05, 0, d.cor2, 'fosco', Math.PI / 2); P['helice' + s] = n().c(0.46, 0.012, 0.05, 0, 0, 0, E).e(0.05, 0.05, 0.05, 0, 0, 0, d.cor, 'metal'); }
  } else {
    P.corpo = n().c(0.5 * w, 0.42, 0.32, 0, 0.42, 0, d.cor, 'fosco', 0, 0, 0, 0.09).c(0.42 * w, 0.16, 0.34, 0, 0.5, -0.02, d.cor2, 'fosco', 0, 0, 0, 0.05).y(0.12 * w, 0.24, 0, 0.14, 0, E).c(0.36 * w, 0.16, 0.26, 0, 0.0, 0, d.cor, 'fosco', 0, 0, 0, 0.06)
      .c(0.34 * w, 0.32, 0.16, 0, 0.42, 0.2, E, 'metal', 0, 0, 0, 0.03).e(0.055, 0.055, 0.04, 0, 0.36, -0.165, d.olho, 'luz').z(0.04, 0.12, 0.1 * w, 0.5, 0.29, d.cor2).z(0.04, 0.12, -0.1 * w, 0.5, 0.29, d.cor2).y(0.07, 0.12, 0, 0.67, 0, E);
    P.cabeca = n().c(0.27, 0.25, 0.3, 0, 0.12, 0, d.cor, 'fosco', 0, 0, 0, 0.08).c(0.24, 0.085, 0.06, 0, 0.14, -0.135, E, 'metal', 0, 0, 0, 0.02).c(0.19, 0.035, 0.05, 0, 0.14, -0.15, d.olho, 'luz').c(0.05, 0.05, 0.3, 0, 0.255, 0.01, d.cor2, 'fosco').y(0.05, 0.04, 0.15, 0.12, 0, d.cor2, 'metal', 0, Math.PI / 2).y(0.05, 0.04, -0.15, 0.12, 0, d.cor2, 'metal', 0, Math.PI / 2).y(0.008, 0.22, 0.15, 0.27, 0.03, E);
    for (const s of [-1, 1]) {
      const b = (P['braco' + s] = n()); b.e(0.13, 0.12, 0.13, 0, 0, 0, d.cor2).cap(0.055, 0.26, 0, -0.18, 0, E, 'metal').e(0.07, 0.07, 0.07, 0, -0.33, 0, d.cor2, 'metal').c(0.13, 0.28, 0.14, 0, -0.49, 0, d.cor, 'fosco', 0, 0, 0, 0.04).e(0.06, 0.07, 0.06, 0, -0.66, 0, E, 'metal');
      if (tipo === 'corredor') for (const q of [-1, 0, 1]) b.c(0.018, 0.34, 0.05, q * 0.045, -0.82, 0, 0xe8ecee, 'metal', 0.12);
      else if (s === 1) { const g = tipo === 'atirador' ? 1.7 : 1; b.c(0.09, 0.3, 0.13, -0.05, -0.76, -0.05, E).y(0.025, 0.5 * g, -0.05, -0.95 - 0.12 * (g - 1), -0.05, 0x5a6068).y(0.036, 0.08, -0.05, -1.18 - 0.35 * (g - 1), -0.05, d.olho, 'luz'); if (tipo === 'pesado' || tipo === 'colosso') for (let k = 0; k < 5; k++) b.y(0.022, 0.5, -0.05 + Math.cos(k * 1.256) * 0.06, -1.0, -0.05 + Math.sin(k * 1.256) * 0.06, 0x5a6068); }
      else if (tipo === 'colosso') b.c(0.26, 0.34, 0.26, 0, -0.76, 0, d.cor2, 'fosco', 0, 0, 0, 0.04).y(0.05, 0.05, 0.06, -0.94, 0.06, d.olho, 'luz').y(0.05, 0.05, -0.06, -0.94, 0.06, d.olho, 'luz').y(0.05, 0.05, 0.06, -0.94, -0.06, d.olho, 'luz').y(0.05, 0.05, -0.06, -0.94, -0.06, d.olho, 'luz');
      if (d.largo > 1.2) b.c(0.3, 0.13, 0.32, s * 0.05, 0.1, 0, d.cor, 'fosco', 0, 0, s * -0.25, 0.05);
      P['coxa' + s] = n().e(0.09, 0.09, 0.09, 0, 0, 0, E, 'metal').c(0.15 * Math.sqrt(w), 0.36, 0.17, 0, -0.2, 0, d.cor, 'fosco', 0, 0, 0, 0.05).e(0.075, 0.075, 0.075, 0, -0.43, 0, d.cor2, 'metal');
      P['perna' + s] = n().y(0.045, 0.3, 0, -0.16, 0.02, E).c(0.14 * Math.sqrt(w), 0.28, 0.15, 0, -0.2, 0, d.cor, 'fosco', 0, 0, 0, 0.04).c(0.16 * Math.sqrt(w), 0.1, 0.3, 0, -0.42, -0.05, d.cor2, 'fosco', 0, 0, 0, 0.035);
    }
  }
  for (const k in P) P[k] = P[k].geos();
  return (geosRobo[tipo] = P);
}
const matRaioX = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.5, 0.3), transparent: true, opacity: 0.55, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false });

export function criarRobo(tipo) {
  const P = pecasRobo(tipo), d = ROBOS[tipo], raiz = new THREE.Group(), j = {}, mats = { fosco: MAT.fosco.clone(), metal: MAT.metal.clone(), luz: MAT.luz }, raiox = [];
  mats.fosco.roughness = 0.42;
  for (const k in P) { j[k] = grupo(P[k], mats); for (const m of [...j[k].children]) { const x = new THREE.Mesh(m.geometry, matRaioX); x.visible = false; x.renderOrder = 5; j[k].add(x); raiox.push(x); } }
  if (tipo === 'drone') { raiz.add(j.corpo); for (const s of [-1, 1]) { j['helice' + s].position.set(s * 0.78, 0.08, 0); j.corpo.add(j['helice' + s]); } }
  else {
    const w = d.largo; raiz.add(j.corpo); j.corpo.position.y = 0.98; j.corpo.add(j.cabeca); j.cabeca.position.y = 0.7;
    for (const s of [-1, 1]) { j['braco' + s].position.set(s * (0.25 * w + 0.1), 0.54, 0); j.corpo.add(j['braco' + s]); j['coxa' + s].position.set(s * 0.13 * w, 0.95, 0); raiz.add(j['coxa' + s]); j['perna' + s].position.y = -0.43; j['coxa' + s].add(j['perna' + s]); }
  }
  raiz.scale.setScalar(d.esc);
  return { raiz, j, mats, raiox };
}

// ---------------------------------------------------------------- agentes (tela de seleção)
export function criarAgente(a, mats = MAT) {
  const n = () => new Peca(), g = new THREE.Group(), F = a.forma, sk = a.pele, larg = F.largo;
  const c = n(), pernas = {}; // o agente olha para +z
  for (const s of [-1, 1]) {
    const cx = n().cap(0.092 * larg, 0.5, s * -0.005, -0.23, 0, a.calca, 'fosco', 0, s * 0.05), pe = n().cap(0.07 * larg, 0.42, s * 0.01, -0.14, -0.01, a.calca).c(0.135, 0.24, 0.16, s * 0.012, -0.28, 0, a.bota, 'fosco', 0, 0, 0, 0.05).c(0.14, 0.1, 0.29, s * 0.015, -0.43, 0.05, a.bota, 'fosco', 0, s * 0.12, 0, 0.045).c(0.145, 0.03, 0.3, s * 0.015, -0.465, 0.05, 0x1c1c20, 'fosco', 0, s * 0.12).c(0.12, 0.13, 0.06, 0, 0.02, 0.07, a.metal, 'metal', -0.1, 0, 0, 0.03);
    const C = grupo(cx.geos(), mats), Pe = grupo(pe.geos(), mats); C.position.set(s * 0.11, 0.93, 0); Pe.position.set(s * 0.015, -0.45, 0); C.add(Pe); g.add(C); pernas[s] = [C, Pe];
  }
  c.e(0.17 * larg, 0.14, 0.125, 0, 0.92, 0, a.calca).e(0.165 * larg, 0.2, 0.12, 0, 1.08, 0, a.roupa).e(0.215 * larg, 0.21, 0.145, 0, 1.3, 0, a.roupa).c(0.34 * larg, 0.055, 0.25, 0, 0.97, 0, 0x3a2a22, 'fosco', 0, 0, 0, 0.025).c(0.07, 0.06, 0.03, 0, 0.97, 0.125, a.metal, 'metal').cap(0.05, 0.14, 0, 1.52, -0.005, sk);
  c.c(0.05, 0.05, 0.03, 0.09, 1.34, 0.135, a.corHex, 'luz', 0, 0, 0.78, 0.01).c(0.035, 0.42, 0.02, -0.08, 1.2, 0.132, a.detalhe, 'fosco', -0.1, 0, 0.35).c(0.09, 0.09, 0.05, -0.15, 0.95, 0.11, 0x4a382c, 'fosco', 0, -0.4, 0, 0.02).c(0.08, 0.1, 0.05, 0.17, 0.94, 0.09, 0x4a382c, 'fosco', 0, 0.5, 0, 0.02);
  // cabeça
  const h = n(); h.e(0.108, 0.135, 0.12, 0, 0.13, 0.01, sk).e(0.082, 0.075, 0.085, 0, 0.05, 0.03, sk).e(0.016, 0.026, 0.02, 0, 0.115, 0.13, sk);
  for (const s of [-1, 1]) h.e(0.02, 0.03, 0.02, s * 0.108, 0.12, 0, sk).e(0.021, 0.015, 0.012, s * 0.041, 0.145, 0.111, 0xfffaf2).e(0.0105, 0.0125, 0.008, s * 0.041, 0.145, 0.1205, F.olho).c(0.042, 0.01, 0.014, s * 0.043, 0.178, 0.114, a.cabelo, 'fosco', 0, 0, s * -0.12, 0.004);
  h.c(0.045, 0.009, 0.01, 0, 0.058, 0.113, 0x9c4a44, 'fosco', 0, 0, 0, 0.004);
  const K = a.cabelo;
  if (a.id === 'brisa') {
    h.e(0.122, 0.12, 0.125, 0, 0.18, -0.025, K); for (let k = 0; k < 9; k++) h.e(0.035, 0.03, 0.09, -0.08 + k * 0.02, 0.25 + Math.sin(k) * 0.015, 0.03 - (k % 3) * 0.04, k % 2 ? K : a.detalhe, 'fosco', -0.5 - (k % 3) * 0.25, (k - 4) * 0.16);
    h.e(0.04, 0.08, 0.05, 0.1, 0.12, -0.04, K).e(0.04, 0.08, 0.05, -0.1, 0.12, -0.04, K).c(0.2, 0.045, 0.03, 0, 0.225, 0.105, 0x2b2d33, 'metal', -0.35, 0, 0, 0.02).c(0.17, 0.028, 0.03, 0, 0.226, 0.112, a.corHex, 'luz', -0.35, 0, 0, 0.014);
    c.t(0.1, 0, 1.49, 0, a.detalhe, 'fosco', Math.PI / 2, 0, 2.6).e(0.11, 0.05, 0.1, 0, 1.47, 0.02, a.detalhe);
  } else if (a.id === 'brasa') {
    h.e(0.118, 0.085, 0.124, 0, 0.215, -0.012, K).e(0.115, 0.11, 0.09, 0, 0.13, -0.045, K); for (let k = 0; k < 8; k++) h.e(0.03, 0.055, 0.035, Math.sin(k * 0.8) * 0.05, 0.29 + (k % 2) * 0.012, 0.075 - k * 0.026, k % 3 ? K : a.corHex, 'fosco', -0.4);
    h.c(0.13, 0.075, 0.075, 0, 0.052, 0.085, 0x2b2d33, 'fosco', 0, 0, 0, 0.03).z(0.024, 0.03, 0.045, 0.045, 0.118, a.metal).z(0.024, 0.03, -0.045, 0.045, 0.118, a.metal).c(0.05, 0.008, 0.01, 0, 0.07, 0.123, a.corHex, 'luz'); c.e(0.15, 0.075, 0.13, 0, 1.48, -0.03, a.roupa).e(0.12, 0.05, 0.1, 0, 1.51, -0.015, a.detalhe);
  } else if (a.id === 'jaci') {
    h.e(0.122, 0.125, 0.126, 0, 0.172, -0.022, K); for (let k = 0; k < 9; k++) { const x = -0.105 + k * 0.026; h.cap(0.03, 0.5, x, -0.06 - Math.cos(x * 12) * 0.03, -0.09 - Math.cos(x * 14) * 0.03, K, 'fosco', 0.08, x * 0.6); }
    for (const s of [-1, 1]) h.cap(0.022, 0.34, s * 0.108, 0.02, 0.03, K, 'fosco', 0, s * 0.1).e(0.012, 0.03, 0.012, s * 0.115, 0.055, 0.02, a.metal, 'metal'); h.t(0.119, 0, 0.215, 0.0, a.metal, 'metal', Math.PI / 2 - 0.12, 0, 0.6);
    h.l.luz.geo(new THREE.TorusGeometry(0.035, 0.009, 8, 20, Math.PI * 1.25), mat4(0, 0.245, 0.127, -0.1, 0, Math.PI * 0.87), a.corHex);
    c.e(0.27, 0.1, 0.19, 0, 1.42, -0.01, a.detalhe).l.fosco.geo(new THREE.CylinderGeometry(0.2, 0.32, 0.95, 24, 1, true, Math.PI * 0.62, Math.PI * 0.76), mat4(0, 0.98, 0.02), a.detalhe).geo(new THREE.CylinderGeometry(0.19, 0.31, 0.95, 24, 1, true, Math.PI * 0.62, Math.PI * 0.76).scale(-1, 1, 1), mat4(0, 0.98, 0.02, 0, 0, 0), 0x1f4a6b);
  } else if (a.id === 'nevoa') {
    h.e(0.12, 0.115, 0.122, 0, 0.18, -0.02, K).e(0.05, 0.13, 0.04, -0.095, 0.1, 0.06, K, 'fosco', 0, 0, 0.12).e(0.04, 0.1, 0.035, 0.1, 0.13, 0.05, K, 'fosco', 0, 0, -0.12).c(0.16, 0.05, 0.05, 0.02, 0.225, 0.085, K, 'fosco', -0.4, 0, -0.25, 0.024);
    h.l.fosco.geo(new THREE.SphereGeometry(0.168, 28, 18, Math.PI * 0.8, Math.PI * 1.4), mat4(0, 0.14, -0.03, 0, 0, 0, 1, 1.12, 1.05), a.roupa); h.e(0.15, 0.07, 0.13, 0, 0.0, -0.03, a.roupa).c(0.05, 0.05, 0.02, 0, 0.215, 0.125, a.corHex, 'luz', 0, 0, 0.785, 0.008).c(0.125, 0.07, 0.06, 0, 0.048, 0.09, a.detalhe, 'fosco', 0, 0, 0, 0.028);
    c.e(0.25, 0.1, 0.18, 0, 1.44, -0.01, a.detalhe).l.fosco.geo(new THREE.CylinderGeometry(0.19, 0.33, 0.8, 24, 1, true, Math.PI * 0.55, Math.PI * 0.9), mat4(0, 1.06, 0.01), a.roupa); for (const s of [-1, 1]) c.c(0.03, 0.5, 0.02, s * 0.12, 1.2, 0.13, a.corHex, 'luz', 0, 0, s * -0.12, 0.005);
  } else if (a.id === 'lince') {
    h.e(0.118, 0.1, 0.122, 0, 0.2, -0.015, a.roupa).c(0.17, 0.02, 0.12, 0, 0.215, 0.13, a.roupa, 'fosco', 0.15, 0, 0, 0.01).e(0.112, 0.1, 0.08, 0, 0.11, -0.05, K).e(0.075, 0.03, 0.05, 0, 0.03, 0.07, K);
    for (const s of [-1, 1]) h.l.fosco.geo(new THREE.ConeGeometry(0.04, 0.13, 4), mat4(s * 0.085, 0.31, -0.01, 0, 0.78, s * -0.25), a.roupa), h.e(0.012, 0.035, 0.012, s * 0.103, 0.385, -0.01, a.detalhe), h.y(0.042, 0.035, s * 0.12, 0.12, 0, 0x2b2d33, 'metal', 0, Math.PI / 2);
    h.z(0.032, 0.05, 0.045, 0.145, 0.135, 0x2b2d33).z(0.024, 0.052, 0.045, 0.145, 0.137, a.corHex, 'luz'); c.t(0.1, 0, 1.49, 0, a.detalhe, 'fosco', Math.PI / 2, 0, 2.2).c(0.3, 0.32, 0.12, 0, 1.24, -0.16, 0x6b5a3e, 'fosco', 0, 0, 0, 0.05).y(0.06, 0.34, 0, 1.45, -0.17, a.detalhe, 'fosco', 0, Math.PI / 2).c(0.4, 0.04, 0.27, 0, 1.18, 0, 0x3b2c22, 'fosco', 0, 0, 0.55, 0.015);
  } else {
    h.e(0.114, 0.075, 0.122, 0, 0.225, -0.008, K).e(0.095, 0.06, 0.07, 0, 0.035, 0.052, K).e(0.05, 0.05, 0.04, 0, -0.01, 0.075, K); for (const s of [-1, 1]) h.y(0.05, 0.04, s * 0.122, 0.13, 0, a.metal, 'metal', 0, Math.PI / 2).y(0.034, 0.05, s * 0.123, 0.13, 0, a.corHex, 'luz', 0, Math.PI / 2).c(0.03, 0.09, 0.09, s * 0.096, 0.07, 0.04, K, 'fosco', 0, 0, 0, 0.014);
    h.t(0.133, 0, 0.14, 0, 0x2b2d33, 'fosco', 0, 0, 0.8); for (const s of [-1, 1]) c.c(0.19, 0.1, 0.24, s * 0.27, 1.45, 0, a.metal, 'metal', 0, 0, s * -0.3, 0.04).c(0.12, 0.015, 0.05, s * 0.28, 1.505, 0, a.corHex, 'luz', 0, 0, s * -0.3);
    c.c(0.32, 0.36, 0.13, 0, 1.24, -0.17, 0x2b2d33, 'metal', 0, 0, 0, 0.04); for (const s of [-1, 1]) c.y(0.045, 0.32, s * 0.09, 1.24, -0.25, a.corHex, 'luz').y(0.05, 0.05, s * 0.09, 1.42, -0.25, a.metal);
  }
  const corpo = grupo(c.geos(), mats), cab = grupo(h.geos(), mats), mirar = new THREE.Group(); mirar.position.y = 1.38; corpo.add(mirar); cab.position.set(0, 0.18, 0); cab.scale.setScalar(1.07); mirar.add(cab);
  const br = {};
  for (const s of [-1, 1]) {
    const b = n(), f = n();
    b.e(0.088 * larg, 0.085, 0.085, 0, 0, 0, a.roupa).cap(0.06 * larg, 0.31, 0, -0.15, 0, a.manga); f.cap(0.052 * larg, 0.27, 0, -0.12, 0, F.bracoNu ? sk : a.manga).c(0.1 * larg, 0.13, 0.1, 0, -0.16, 0, a.metal, 'metal', 0, 0, 0, 0.035).c(0.03, 0.09, 0.012, 0, -0.16, 0.054, a.corHex, 'luz').e(0.042, 0.055, 0.035, 0, -0.285, 0, a.luva); for (let k = 0; k < 4; k++) f.cap(0.0115, 0.075, -0.026 + k * 0.0175, -0.345, 0.006, a.luva, 'fosco', -0.18); f.cap(0.0125, 0.06, s * -0.042, -0.29, 0.02, a.luva, 'fosco', -0.3, s * -0.5);
    const B = grupo(b.geos(), mats), A = grupo(f.geos(), mats); A.position.y = -0.29; B.add(A); B.position.set(s * 0.235 * larg, 0.02, 0); mirar.add(B); br[s] = [B, A];
  }
  g.add(corpo); g.scale.setScalar(F.altura);
  g.userData.rig = { corpo, cab, mirar, br, pernas };
  if (mats !== MAT) return g; // versão de partida: sem a esfera do menu
  const orbe = new THREE.Mesh(new THREE.IcosahedronGeometry(0.065, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(a.corHex).multiplyScalar(3) })); br[1][1].add(orbe); orbe.position.set(0, -0.5, 0.05);
  const aneis = []; for (let k = 0; k < 2; k++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.11 + k * 0.03, 0.005, 6, 32), orbe.material); orbe.add(t); aneis.push(t); }
  let ativ = 0;
  g.userData.animar = (t, foco, dt) => {
    ativ += ((foco ? 1 : 0) - ativ) * Math.min(1, dt * 5);
    corpo.position.y = Math.sin(t * 1.6 + a.fase) * 0.006; corpo.rotation.y = Math.sin(t * 0.6 + a.fase) * 0.05; cab.rotation.set(Math.sin(t * 0.8 + a.fase) * 0.03, Math.sin(t * 0.45 + a.fase) * 0.16 * (1 - ativ * 0.6), 0);
    br[1][0].rotation.set(-0.35 - ativ * 0.45, 0, 0.12); br[1][1].rotation.set(-0.5 - ativ * 1.25, 0, -0.1); br[-1][0].rotation.set(0.12 + Math.sin(t * 1.6) * 0.02, 0, -0.16 - ativ * 0.22); br[-1][1].rotation.set(-0.3 - ativ * 0.3, 0, 0.12 + ativ * 0.5);
    orbe.scale.setScalar(0.001 + ativ * (1 + Math.sin(t * 5) * 0.08)); aneis[0].rotation.set(t * 1.7, t, 0); aneis[1].rotation.set(-t, t * 1.3, 1);
  };
  g.userData.orbe = orbe;
  return g;
}

// Braço de dois ossos: leva a mão até o ponto t (no espaço do ombro)
const _h = new THREE.Vector3(), _t = new THREE.Vector3();
function ik([B, A], x, y, z) {
  _t.set(x, y, z).sub(B.position); const a = 0.29, b = 0.29, d = Math.min(0.57, _t.length()), q = Math.acos(Math.max(-1, Math.min(1, (d * d - a * a - b * b) / (2 * a * b))));
  A.rotation.set(-q, 0, 0); _h.set(0, -a - b * Math.cos(q), b * Math.sin(q)).normalize(); B.quaternion.setFromUnitVectors(_h, _t.normalize());
}
const APOIO = { pardal: 0.02, vespa: 0.2, carcara: 0.3, jiboia: 0.34, gaviao: 0.24, onca: 0.3 };
// Agente de partida: segura a arma, anda e mira
export function criarCombatente(a, corTime) {
  const mats = { fosco: MAT.fosco.clone(), metal: MAT.metal.clone(), luz: MAT.luz }, raiz = criarAgente(a, mats), R = raiz.userData.rig, raiox = []; let arma, idArma;
  R.mirar.add(new THREE.Object3D()); const faixa = new THREE.Mesh(rbox(0.36 * a.forma.largo, 0.05, 0.27, 0.02), new THREE.MeshBasicMaterial({ color: new THREE.Color(corTime).multiplyScalar(1.7) })); faixa.position.y = 1.12; R.corpo.add(faixa);
  const lista = []; raiz.traverse((o) => o.isMesh && lista.push(o)); for (const m of lista) { const x = new THREE.Mesh(m.geometry, matRaioX); x.visible = false; x.renderOrder = 5; m.add(x); raiox.push(x); }
  const armar = (id) => { if (id === idArma) return; if (arma) R.mirar.remove(arma); idArma = id; arma = criarArma(id, a.corHex, null, true); arma.rotation.y = Math.PI; R.mirar.add(arma); };
  const pose = (e) => { // e: passo, anda 0..1, frente, pitch, coice, agacha
    const s = Math.sin(e.passo), c = Math.cos(e.passo), k = e.anda, f = e.frente < -0.2 ? -1 : 1, ag = e.agacha || 0;
    for (const q of [1, -1]) { const [C, P] = R.pernas[q]; C.rotation.x = -s * q * 0.7 * k * f - ag * 0.95; P.rotation.x = Math.max(0, c * q * f) * 1.15 * k + 0.05 + ag * 1.6; }
    raiz.children.forEach((m) => { if (m === R.corpo) m.position.y = Math.abs(c) * 0.035 * k - ag * 0.3; }); for (const q of [1, -1]) R.pernas[q][0].position.y = 0.93 - ag * 0.3;
    R.corpo.rotation.set(0.1 * k * f, Math.sin(e.passo) * 0.05 * k, 0); R.mirar.rotation.x = -e.pitch; R.cab.rotation.x = e.pitch * 0.35;
    const z = 0.3 - e.coice * 0.05, y = -0.1; arma.position.set(-0.1, y, z); arma.rotation.x = -e.coice * 0.06; ik(R.br[-1], -0.1, y - 0.05, z - 0.03); ik(R.br[1], -0.08, y - 0.04, z + APOIO[idArma] * 0.8);
  };
  return { raiz, mats, raiox, armar, pose, rig: R, j: {} };
}
export function criarTorreta(cor) {
  const base = new Peca(), topo = new Peca(); for (let k = 0; k < 3; k++) { const q = k * 2.094; base.c(0.06, 0.55, 0.06, Math.sin(q) * 0.16, 0.24, Math.cos(q) * 0.16, 0x33383f, 'metal', Math.cos(q) * -0.55, 0, Math.sin(q) * 0.55); } base.y(0.07, 0.3, 0, 0.55, 0, 0x4a5159);
  topo.c(0.3, 0.22, 0.34, 0, 0, 0, 0x5e7a3a, 'fosco', 0, 0, 0, 0.05).e(0.055, 0.055, 0.03, 0, 0.03, -0.175, cor, 'luz').c(0.32, 0.03, 0.2, 0, 0.12, 0, 0xe08a3a, 'fosco'); for (const s of [-1, 1]) topo.z(0.022, 0.36, s * 0.09, -0.04, -0.28, 0x33383f);
  const g = new THREE.Group(), t = grupo(topo.geos()); t.position.y = 0.78; g.add(grupo(base.geos()), t); g.userData.topo = t; return g;
}
