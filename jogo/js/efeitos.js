// Partículas, clarões, rastros, explosões, marcas de tiro e números de dano.
import * as THREE from 'three';
import { G, V, cor, efeito, rnd, clamp } from './estado.js';

const VS = `attribute vec4 cor;attribute float tam;varying vec4 vC;uniform float esc;
void main(){vC=cor;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(tam*esc/max(.1,-p.z),420.);}`;
class Particulas {
  constructor(n, aditiva) {
    Object.assign(this, { n, k: 0, vivas: [], livre: 0 });
    this.d = Array.from({ length: n }, () => ({ vida: 0 }));
    const g = (this.g = new THREE.BufferGeometry());
    for (const [a, s] of [['position', 3], ['cor', 4], ['tam', 1]]) g.setAttribute(a, new THREE.BufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { esc: { value: 800 } }, vertexShader: VS, transparent: true, depthWrite: false, blending: aditiva ? THREE.AdditiveBlending : THREE.NormalBlending,
      fragmentShader: aditiva
        ? 'varying vec4 vC;void main(){float d=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-d),1.6);gl_FragColor=vec4(vC.rgb,vC.a*a);}'
        : 'varying vec4 vC;void main(){vec2 q=gl_PointCoord-.5;float d=length(q)*2.;float a=smoothstep(1.,.15,d);gl_FragColor=vec4(vC.rgb*(1.-q.y*.7),vC.a*a);}',
    });
    this.m = new THREE.Points(g, this.mat); this.m.frustumCulled = false; this.m.renderOrder = aditiva ? 12 : 11;
  }
  solta(o) { const p = this.d[this.k]; this.k = (this.k + 1) % this.n; p.grav = 0; p.arr = 0; p.vx = p.vy = p.vz = 0; p.a = 1; p.t2 = undefined; Object.assign(p, o); p.v0 = p.vida; }
  passo(dt) {
    const P = this.g.attributes.position.array, C = this.g.attributes.cor.array, T = this.g.attributes.tam.array;
    for (let i = 0; i < this.n; i++) {
      const p = this.d[i];
      if (p.vida <= 0) { T[i] = 0; continue; }
      p.vida -= dt; const f = clamp(p.vida / p.v0, 0, 1), k = Math.exp(-p.arr * dt);
      p.vy -= p.grav * dt; p.vx *= k; p.vy *= k; p.vz *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.grav > 0 && p.y < 0.03) { p.y = 0.03; p.vy *= -0.4; p.vx *= 0.6; p.vz *= 0.6; }
      P[i * 3] = p.x; P[i * 3 + 1] = p.y; P[i * 3 + 2] = p.z;
      C[i * 4] = p.c.r; C[i * 4 + 1] = p.c.g; C[i * 4 + 2] = p.c.b; C[i * 4 + 3] = p.a * Math.min(1, f * 1.6) * Math.min(1, (1 - f) * 12 + 0.25);
      T[i] = p.vida > 0 ? p.t1 + ((p.t2 ?? p.t1) - p.t1) * (1 - f) : 0;
    }
    for (const a of ['position', 'cor', 'tam']) this.g.attributes[a].needsUpdate = true;
  }
}

let brilho, fumaca, luzes, rastros, iRastro = 0, marcas, iMarca = 0, balas;
const o3 = new THREE.Object3D(), CIMA = V(0, 1, 0), FRENTE = V(0, 0, 1);
const caixaZ = new THREE.BoxGeometry(1, 1, 1), anelG = new THREE.RingGeometry(0.82, 1, 56).rotateX(-Math.PI / 2), esfG = new THREE.SphereGeometry(1, 36, 24);
export const brilhante = (c, f = 2.5, extra = {}) => new THREE.MeshBasicMaterial({ color: cor(c).multiplyScalar(f), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, ...extra });
const cores = new Map();
const hdr = (c, f) => { const k = c + '_' + f; if (!cores.has(k)) cores.set(k, cor(c).multiplyScalar(f)); return cores.get(k); };

function texMarca() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(12,8,8,1)'); g.addColorStop(0.28, 'rgba(24,16,14,.95)'); g.addColorStop(0.42, 'rgba(110,90,76,.5)'); g.addColorStop(1, 'rgba(90,70,60,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
export function iniciarEfeitos(cena) {
  brilho = new Particulas(1600, true); fumaca = new Particulas(700, false); cena.add(brilho.m, fumaca.m);
  luzes = Array.from({ length: 3 }, () => { const l = new THREE.PointLight(0xffffff, 0, 16, 1.8); l.userData.v = 0; l.userData.q = 10; cena.add(l); return l; });
  rastros = Array.from({ length: 48 }, () => { const m = new THREE.Mesh(caixaZ, brilhante(0xffffff, 1)); m.visible = false; m.frustumCulled = false; cena.add(m); return m; });
  marcas = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ map: texMarca(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), 140); marcas.frustumCulled = false; marcas.count = 0; cena.add(marcas);
  balas = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.07, 0.55, 4, 8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ fog: false }), 160); balas.setColorAt(0, cor(1)); balas.frustumCulled = false; balas.count = 0; cena.add(balas);
}
export function desenharBalas() {
  let n = 0;
  for (const p of G.projeteis) { if (n >= 160 || p.semMalha) continue; o3.position.copy(p.pos); o3.quaternion.setFromUnitVectors(FRENTE, p.dir); o3.scale.setScalar(p.tam); o3.updateMatrix(); balas.setMatrixAt(n, o3.matrix); balas.setColorAt(n++, hdr(p.cor, 5)); }
  balas.count = n; balas.instanceMatrix.needsUpdate = true; if (balas.instanceColor) balas.instanceColor.needsUpdate = true;
}
export function passoEfeitos(dt, altura) {
  brilho.mat.uniforms.esc.value = fumaca.mat.uniforms.esc.value = altura / (2 * Math.tan((G.camera.fov * Math.PI) / 360));
  brilho.passo(dt); fumaca.passo(dt);
  for (const l of luzes) { l.userData.v *= Math.exp(-dt * l.userData.q); l.intensity = l.userData.v < 0.05 ? 0 : l.userData.v; }
  for (const r of rastros) if (r.visible) { r.userData.v -= dt; const f = r.userData.v / r.userData.v0; r.material.opacity = Math.max(0, f); if (f <= 0) r.visible = false; }
  for (let i = G.efeitos.length - 1; i >= 0; i--) { const e = G.efeitos[i]; e.t += dt; e.passo?.(Math.min(1, e.t / e.dur), dt); if (e.t >= e.dur) { G.efeitos.splice(i, 1); e.fim?.(); } }
}
export function faisca(p, c, n = 8, vel = 5, tam = 0.09, vida = 0.45, grav = 9, f = 3.5) {
  for (let i = 0; i < n; i++) { const a = rnd(6.283), u = rnd(-1, 1), s = Math.sqrt(1 - u * u), v = vel * rnd(0.35, 1); brilho.solta({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * s * v, vy: u * v + vel * 0.25, vz: Math.sin(a) * s * v, vida: vida * rnd(0.5, 1.2), t1: tam * rnd(0.6, 1.4), t2: 0, c: hdr(c, f), grav, arr: 1.5 }); }
}
export const brasa = (x, y, z, vx, vy, vz, vida, t1, t2, c, f = 2.5, a = 1, grav = 0) => brilho.solta({ x, y, z, vx, vy, vz, vida, t1, t2, c: hdr(c, f), a, grav, arr: 0.6 });
export const nevoa = (x, y, z, vx, vy, vz, vida, t1, t2, c, a = 0.4) => fumaca.solta({ x, y, z, vx, vy, vz, vida, t1, t2, c: hdr(c, 1), a, arr: 1.4 });
export function clarao(p, c, forca = 40, q = 14, alcance = 16) { const l = luzes.reduce((a, b) => (a.userData.v < b.userData.v ? a : b)); l.position.copy(p); l.color.set(c); l.userData.v = forca; l.userData.q = q; l.distance = alcance; }
export function rastro(a, b, c, larg = 0.025, vida = 0.09, f = 3) {
  const m = rastros[iRastro++ % rastros.length], d = a.distanceTo(b); if (d < 0.5) return;
  m.visible = true; m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b); m.scale.set(larg, larg, d); m.material.color.copy(hdr(c, f)); m.userData.v = m.userData.v0 = vida;
}
export function raioEletrico(a, b, c, vida = 0.22) {
  const n = Math.max(3, Math.ceil(a.distanceTo(b) / 1.1)); let u = a.clone();
  for (let i = 1; i <= n; i++) { const p = a.clone().lerp(b, i / n); if (i < n) p.add(V(rnd(-0.32, 0.32), rnd(-0.32, 0.32), rnd(-0.32, 0.32))); rastro(u, p, c, 0.045, vida, 6); u = p; }
}
export function marcaTiro(p, nx, ny, nz) {
  o3.position.set(p.x + nx * 0.012, p.y + ny * 0.012, p.z + nz * 0.012); o3.scale.setScalar(rnd(0.7, 1.2)); o3.lookAt(o3.position.x + nx, o3.position.y + ny, o3.position.z + nz); o3.updateMatrix();
  marcas.setMatrixAt(iMarca++ % 140, o3.matrix); marcas.count = Math.min(140, iMarca); marcas.instanceMatrix.needsUpdate = true;
}
export function impacto(p, nx, ny, nz) {
  marcaTiro(p, nx, ny, nz); faisca(p, 0xffc070, 4, 4, 0.05, 0.25);
  for (let i = 0; i < 3; i++) nevoa(p.x, p.y, p.z, nx * rnd(1, 2.4) + rnd(-0.5, 0.5), ny * rnd(1, 2) + rnd(0.6), nz * rnd(1, 2.4) + rnd(-0.5, 0.5), rnd(0.4, 0.8), 0.12, rnd(0.5, 0.9), 0xd9b99c, 0.35);
}
export function anel(p, c, r, dur = 0.5, f = 2.5) {
  const m = new THREE.Mesh(anelG, brilhante(c, f, { side: THREE.DoubleSide })); m.position.copy(p); m.position.y += 0.06; G.cena.add(m);
  efeito(dur, (t) => { const e = 1 - (1 - t) ** 3; m.scale.setScalar(Math.max(0.01, r * e)); m.material.opacity = 1 - t; }, () => { G.cena.remove(m); m.material.dispose(); });
}
export function esferaLuz(p, c, r, dur = 0.35, f = 2, op = 0.6) {
  const m = new THREE.Mesh(esfG, brilhante(c, f)); m.position.copy(p); G.cena.add(m);
  efeito(dur, (t) => { m.scale.setScalar(Math.max(0.01, r * (1 - (1 - t) ** 3))); m.material.opacity = (1 - t) * op; }, () => { G.cena.remove(m); m.material.dispose(); });
}
export function explosao(p, r = 4, c = 0xff7a2a) {
  esferaLuz(p, c, r * 0.6, 0.28, 4, 0.9); anel(p, c, r * 1.15, 0.5); faisca(p, 0xffb050, 34, 13, 0.16, 0.8); clarao(p, c, 160, 7, r * 5);
  for (let i = 0; i < 16; i++) { const a = rnd(6.28), v = rnd(1, r * 1.1); brasa(p.x, p.y + 0.2, p.z, Math.cos(a) * v, rnd(1, 4), Math.sin(a) * v, rnd(0.25, 0.55), rnd(1, 1.8), 0.2, c, 2.2, 0.8); nevoa(p.x, p.y + 0.3, p.z, Math.cos(a) * v, rnd(1, 3), Math.sin(a) * v, rnd(0.8, 1.7), 0.8, rnd(2, 3.4), i % 2 ? 0x4a3a38 : 0x7a5e52, 0.42); }
  tremer(clamp(r * 1.6 / (1 + G.jogador.pos.distanceTo(p) * 0.18), 0, 1.4));
}
export function tremer(f) { G.tremor = Math.min(1.6, Math.max(G.tremor || 0, f)); }

const nums = []; let camadaNum;
export function numeroDano(p, v, critico) {
  camadaNum ??= document.getElementById('numeros');
  let e = nums.find((n) => n.t <= 0); if (!e) { if (nums.length > 26) return; e = { el: document.createElement('b'), p: V(), t: 0 }; camadaNum.append(e.el); nums.push(e); }
  e.t = 0.75; e.p.copy(p); e.dx = rnd(-26, 26); e.el.textContent = Math.round(v); e.el.className = critico ? 'crit' : ''; e.el.hidden = false;
}
const pv = V();
export function passoNumeros(dt) {
  for (const n of nums) { if (n.t <= 0) continue; n.t -= dt; const k = 1 - n.t / 0.75; pv.copy(n.p).project(G.camera); if (n.t <= 0 || pv.z > 1) { n.el.hidden = true; continue; } n.el.style.transform = `translate(${(pv.x * 0.5 + 0.5) * innerWidth + n.dx * k}px,${(-pv.y * 0.5 + 0.5) * innerHeight - 50 * Math.sqrt(k)}px) translate(-50%,-50%) scale(${1.35 - Math.min(1, k * 5) * 0.35})`; n.el.style.opacity = Math.min(1, n.t * 4); }
}
export function detrito(malha, vel) { // pedaço de robô que quica e some
  const giro = V(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)); G.cena.attach(malha); const e0 = malha.scale.x, chao = Math.max(0, malha.userData.chao || 0);
  efeito(rnd(1.6, 2.4), (t, dt) => { vel.y -= 16 * dt; malha.position.addScaledVector(vel, dt); if (malha.position.y < chao + 0.12) { malha.position.y = chao + 0.12; vel.y *= -0.38; vel.x *= 0.65; vel.z *= 0.65; giro.multiplyScalar(0.6); } malha.rotation.x += giro.x * dt; malha.rotation.y += giro.y * dt; malha.rotation.z += giro.z * dt; malha.scale.setScalar(e0 * (t > 0.75 ? Math.max(0.001, (1 - t) * 4) : 1)); }, () => G.cena.remove(malha));
}
