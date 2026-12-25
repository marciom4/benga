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
// ---------------------------------------------------------------- drone e torreta
const DRONE = { esc: 1, cor: 0x3a3f44, cor2: 0x24282c, olho: 0xff3a24, largo: 1 };
const geosRobo = {};
function pecasRobo(tipo) {
  if (geosRobo[tipo]) return geosRobo[tipo];
  const d = DRONE, w = d.largo, P = {}, n = () => new Peca(), E = 0x2b2d33;
  if (tipo === 'drone') {
    const c = (P.corpo = n()); c.e(0.36, 0.26, 0.4, 0, 0, 0, d.cor).e(0.37, 0.12, 0.41, 0, -0.03, 0, d.cor2).e(0.17, 0.17, 0.14, 0, -0.02, -0.33, E, 'metal').e(0.1, 0.1, 0.07, 0, -0.02, -0.44, d.olho, 'luz').z(0.035, 0.3, 0, -0.24, -0.22, E).y(0.015, 0.25, 0, 0.35, 0.1, E).e(0.03, 0.03, 0.03, 0, 0.48, 0.1, d.olho, 'luz');
    for (const s of [-1, 1]) { c.c(0.4, 0.05, 0.1, s * 0.48, 0.05, 0, E).t(0.27, s * 0.78, 0.05, 0, d.cor2, 'fosco', Math.PI / 2); P['helice' + s] = n().c(0.46, 0.012, 0.05, 0, 0, 0, E).e(0.05, 0.05, 0.05, 0, 0, 0, d.cor, 'metal'); }
  }
  for (const k in P) P[k] = P[k].geos();
  return (geosRobo[tipo] = P);
}
const matRaioX = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.5, 0.3), transparent: true, opacity: 0.55, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false });

export function criarRobo(tipo) {
  const P = pecasRobo(tipo), d = DRONE, raiz = new THREE.Group(), j = {}, mats = { fosco: MAT.fosco.clone(), metal: MAT.metal.clone(), luz: MAT.luz }, raiox = [];
  mats.fosco.roughness = 0.42;
  for (const k in P) { j[k] = grupo(P[k], mats); for (const m of [...j[k].children]) { const x = new THREE.Mesh(m.geometry, matRaioX); x.visible = false; x.renderOrder = 5; j[k].add(x); raiox.push(x); } }
  if (tipo === 'drone') { raiz.add(j.corpo); for (const s of [-1, 1]) { j['helice' + s].position.set(s * 0.78, 0.08, 0); j.corpo.add(j['helice' + s]); } }
  raiz.scale.setScalar(d.esc);
  return { raiz, j, mats, raiox };
}

export function criarTorreta(cor) {
  const base = new Peca(), topo = new Peca(); for (let k = 0; k < 3; k++) { const q = k * 2.094; base.c(0.06, 0.55, 0.06, Math.sin(q) * 0.16, 0.24, Math.cos(q) * 0.16, 0x33383f, 'metal', Math.cos(q) * -0.55, 0, Math.sin(q) * 0.55); } base.y(0.07, 0.3, 0, 0.55, 0, 0x4a5159);
  topo.c(0.3, 0.22, 0.34, 0, 0, 0, 0x4c5140, 'fosco', 0, 0, 0, 0.02).e(0.055, 0.055, 0.03, 0, 0.03, -0.175, cor, 'luz').c(0.32, 0.03, 0.2, 0, 0.12, 0, 0x2a2d28, 'fosco'); for (const s of [-1, 1]) topo.z(0.022, 0.36, s * 0.09, -0.04, -0.28, 0x33383f);
  const g = new THREE.Group(), t = grupo(topo.geos()); t.position.y = 0.78; g.add(grupo(base.geos()), t); g.userData.topo = t; return g;
}
