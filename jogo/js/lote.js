// Junta muitas peças em uma única malha por material (poucas chamadas de desenho).
import * as THREE from 'three';

const _c = new THREE.Color(), _v = new THREE.Vector3(), _n = new THREE.Matrix3();
const FACES = [ // normal, eixo u, eixo v
  [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
];

export class Lote {
  constructor(mat, esc = 1) { this.mat = mat; this.esc = esc; this.sat = 1; this.ganho = 1; this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.b = []; }
  tinta(c) { _c.set(c); if (this.sat < 1) { const l = _c.r * 0.25 + _c.g * 0.65 + _c.b * 0.1; _c.r = (l + (_c.r - l) * this.sat) * this.ganho; _c.g = (l + (_c.g - l) * this.sat) * this.ganho; _c.b = (l + (_c.b - l) * this.sat) * this.ganho; } }
  vert(x, y, z, nx, ny, nz, u, v, c) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(c.r, c.g, c.b); }
  caixa(cx, cy, cz, sx, sy, sz, cor = 0xffffff) { // UV em escala do mundo
    this.tinta(cor);
    const e = 1 / this.esc;
    for (const [n, a, b] of FACES) {
      const o = this.p.length / 3;
      for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const x = cx + ((n[0] + a[0] * s + b[0] * t) * sx) / 2, y = cy + ((n[1] + a[1] * s + b[1] * t) * sy) / 2, z = cz + ((n[2] + a[2] * s + b[2] * t) * sz) / 2;
        this.vert(x, y, z, n[0], n[1], n[2], (n[1] ? x : n[0] ? z : x) * e, (n[1] ? z : y) * e, _c); const hu = (n[0] ? sz : sx) / 2, hv = (n[1] ? sz : sy) / 2; this.b[(this.p.length / 3 - 1) * 4] = s * hu; this.b.push(t * hv, hu, hv);
      }
      this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    return this;
  }
  poli(pts, cor = 0xffffff) { // polígono plano convexo; UV: u ao longo de p0->p1
    this.tinta(cor);
    const a = pts[0], e1 = pts[1].clone().sub(a).normalize(), n = e1.clone().cross(pts[pts.length - 1].clone().sub(a)).normalize(), e2 = n.clone().cross(e1), o = this.p.length / 3;
    for (const p of pts) { _v.copy(p).sub(a); this.vert(p.x, p.y, p.z, n.x, n.y, n.z, _v.dot(e1) / this.esc, _v.dot(e2) / this.esc, _c); }
    for (let k = 1; k < pts.length - 1; k++) this.i.push(o, o + k, o + k + 1);
    return this;
  }
  geo(g, m, cor = 0xffffff) {
    this.tinta(cor);
    _n.getNormalMatrix(m);
    const o = this.p.length / 3, P = g.attributes.position, Nn = g.attributes.normal, U = g.attributes.uv;
    for (let k = 0; k < P.count; k++) {
      _v.fromBufferAttribute(P, k).applyMatrix4(m); this.p.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(Nn, k).applyMatrix3(_n).normalize(); this.n.push(_v.x, _v.y, _v.z);
      this.u.push(U ? U.getX(k) : 0, U ? U.getY(k) : 0); this.c.push(_c.r, _c.g, _c.b);
    }
    const flip = m.determinant() < 0;
    const id = g.index ? g.index.array : [...Array(P.count).keys()];
    for (let k = 0; k < id.length; k += 3) flip ? this.i.push(o + id[k], o + id[k + 2], o + id[k + 1]) : this.i.push(o + id[k], o + id[k + 1], o + id[k + 2]);
    return this;
  }
  geometria() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (this.b.length) { const b = new Float32Array(this.p.length / 3 * 4); for (let k = 0; k < this.b.length; k++) b[k] = this.b[k] || 0; g.setAttribute('borda', new THREE.BufferAttribute(b, 4)); }
    g.setIndex(this.i);
    return g;
  }
  fatias(T, sombra = true) { // uma malha por quadra do mapa, para não desenhar o que está fora da vista
    const g = this.geometria(), P = this.p, q = new Map(); for (let k = 0; k < this.i.length; k += 3) { const [a, b, c] = [this.i[k], this.i[k + 1], this.i[k + 2]], cx = (P[a * 3] + P[b * 3] + P[c * 3]) / 3, cz = (P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2]) / 3, h = Math.max(-3, Math.min(2, Math.floor(cx / T))) + ',' + Math.max(-3, Math.min(2, Math.floor(cz / T))); let l = q.get(h); if (!l) q.set(h, (l = [])); l.push(a, b, c); }
    return [...q.values()].map((l) => { const n = new THREE.BufferGeometry(); for (const k in g.attributes) n.setAttribute(k, g.attributes[k]); n.setIndex(l); const bb = new THREE.Box3(), v = new THREE.Vector3(); for (const i of l) bb.expandByPoint(v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])); n.boundingBox = bb; n.boundingSphere = bb.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(n, this.mat); m.castShadow = sombra; m.receiveShadow = true; return m; });
  }
  malha(sombra = true) {
    const m = new THREE.Mesh(this.geometria(), this.mat);
    m.castShadow = sombra; m.receiveShadow = true;
    return m;
  }
}
const _o = new THREE.Object3D();
export function mat4(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  _o.position.set(x, y, z); _o.rotation.set(rx, ry, rz); _o.scale.set(sx, sy, sz); _o.updateMatrix();
  return _o.matrix.clone();
}
