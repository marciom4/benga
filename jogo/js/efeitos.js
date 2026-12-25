// Partículas, clarões, rastros, explosões, marcas de tiro e números de dano.
import * as THREE from 'three';
import { G, V, cor, efeito, rnd, clamp } from './estado.js';
import { Particulas, CHAMA, FUMACA, RISCO, luzFumaca, texTufos } from './particulas.js';
import { SOL } from './cenario.js';
import { pulsar } from './oclusao.js';

let brilho, fumaca, luzes, rastros, iRastro = 0, marcas, iMarca = 0, balas;
const o3 = new THREE.Object3D(), CIMA = V(0, 1, 0), FRENTE = V(0, 0, 1);
const caixaZ = new THREE.BoxGeometry(1, 1, 1), esfG = new THREE.SphereGeometry(1, 36, 24);
export const brilhante = (c, f = 2.5, extra = {}) => new THREE.MeshBasicMaterial({ color: cor(c).multiplyScalar(f), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, ...extra });
const cores = new Map();
const hdr = (c, f) => { const k = c + '_' + f; if (!cores.has(k)) cores.set(k, cor(c).multiplyScalar(f)); return cores.get(k); };

function texMarca() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(12,8,8,1)'); g.addColorStop(0.28, 'rgba(24,16,14,.95)'); g.addColorStop(0.42, 'rgba(110,90,76,.5)'); g.addColorStop(1, 'rgba(90,70,60,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
export function iniciarEfeitos(cena) {
  brilho = new Particulas(2200); fumaca = new Particulas(1100); fumaca.m.renderOrder = 11; brilho.m.renderOrder = 12; cena.add(brilho.m, fumaca.m);
  luzes = Array.from({ length: 3 }, () => { const l = new THREE.PointLight(0xffffff, 0, 16, 1.8); l.userData.v = 0; l.userData.q = 10; cena.add(l); return l; });
  rastros = Array.from({ length: 48 }, () => { const m = new THREE.Mesh(caixaZ, brilhante(0xffffff, 1)); m.visible = false; m.frustumCulled = false; cena.add(m); return m; });
  marcas = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ map: texMarca(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), 140); marcas.frustumCulled = false; marcas.count = 0; cena.add(marcas);
  balas = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.022, 1.1, 3, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ fog: false }), 160); balas.setColorAt(0, cor(1)); balas.frustumCulled = false; balas.count = 0; cena.add(balas);
}
export function desenharBalas() {
  let n = 0;
  for (const p of G.projeteis) { if (n >= 160 || p.semMalha) continue; o3.position.copy(p.pos); o3.quaternion.setFromUnitVectors(FRENTE, p.dir); o3.scale.setScalar(p.tam); o3.updateMatrix(); balas.setMatrixAt(n, o3.matrix); balas.setColorAt(n++, hdr(p.cor, 5)); }
  balas.count = n; balas.instanceMatrix.needsUpdate = true; if (balas.instanceColor) balas.instanceColor.needsUpdate = true;
}
export function passoEfeitos(dt) {
  luzFumaca.sol.value.copy(SOL).transformDirection(G.camera.matrixWorldInverse); for (let i = raios.length - 1; i >= 0; i--) if (!raios[i].passo(dt)) raios.splice(i, 1);
  brilho.passo(dt); fumaca.passo(dt);
  for (const l of luzes) { l.userData.v *= Math.exp(-dt * l.userData.q); l.intensity = l.userData.v < 0.05 ? 0 : l.userData.v; }
  for (const r of rastros) if (r.visible) { r.userData.v -= dt; const f = r.userData.v / r.userData.v0; r.material.opacity = Math.max(0, f); if (f <= 0) r.visible = false; }
  for (let i = G.efeitos.length - 1; i >= 0; i--) { const e = G.efeitos[i]; e.t += dt; e.passo?.(Math.min(1, e.t / e.dur), dt); if (e.t >= e.dur) { G.efeitos.splice(i, 1); e.fim?.(); } }
}
export function faisca(p, c, n = 8, vel = 5, tam = 0.09, vida = 0.45, grav = 9, f = 3.5) {
  for (let i = 0; i < n; i++) { const a = rnd(6.283), u = rnd(-1, 1), s = Math.sqrt(1 - u * u), v = vel * rnd(0.35, 1.25); brilho.solta({ tipo: RISCO, x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * s * v, vy: u * v + vel * 0.25, vz: Math.sin(a) * s * v, vida: vida * rnd(0.4, 1.3), t1: tam * rnd(0.35, 0.8), t2: 0.004, c: hdr(c, f), grav, arr: 1.5, chao: p.y > G.mapa.topo - 0.4 ? G.mapa.topo : 0 }); }
}
export const brasa = (x, y, z, vx, vy, vz, vida, t1, t2, c, f = 2.5, a = 1, grav = 0) => brilho.solta({ tipo: Math.hypot(vx, vy, vz) > 1.2 ? RISCO : 0, x, y, z, vx, vy, vz, vida, t1: t1 * 0.6, t2: t2 * 0.6, c: hdr(c, f), a, grav, arr: 0.6 });
export const chama = (x, y, z, vx, vy, vz, vida, t1, t2, c = 0xff6a1e, f = 2, a = 0.85) => brilho.solta({ tipo: CHAMA, x, y, z, vx, vy, vz, vida, t1, t2, c: hdr(c, f), a, arr: 1.1, giro: rnd(-1.4, 1.4) });
export const nevoa = (x, y, z, vx, vy, vz, vida, t1, t2, c, a = 0.4) => fumaca.solta({ tipo: FUMACA, x, y, z, vx, vy, vz, vida, t1: t1 * 1.35, t2: t2 * 1.35, c: hdr(c, 1), a: Math.min(1, a * 1.5), arr: 1.4, giro: rnd(-0.7, 0.7) });
export function clarao(p, c, forca = 40, q = 14, alcance = 16) { const l = luzes.reduce((a, b) => (a.userData.v < b.userData.v ? a : b)); l.position.copy(p); l.color.set(c); l.userData.v = forca; l.userData.q = q; l.distance = alcance; }
export function rastro(a, b, c, larg = 0.025, vida = 0.09, f = 3) {
  const m = rastros[iRastro++ % rastros.length], d = a.distanceTo(b); if (d < 0.5) return;
  m.visible = true; m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b); m.scale.set(larg, larg, d); m.material.color.copy(hdr(c, f)); m.userData.v = m.userData.v0 = vida;
}
// raio: fitas finas viradas para a câmera, com quebras em várias escalas, ramos e tremor
const raios = [], matRaio = () => new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color() }, a: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform vec3 c;uniform float a;void main(){float d=abs(u.y*2.-1.);float n=smoothstep(.16,.03,d),h=pow(max(0.,1.-d),2.6);gl_FragColor=vec4((c*h*.55+(c*.5+vec3(2.6))*n)*a*u.x,1.);}' });
const rP = V(), rT = V(), rL = V();
function caminho(a, b, f) { let l = [a, b], amp = a.distanceTo(b) * f; for (let k = 0; k < 5 && amp > 0.012; k++) { const n = []; for (let i = 0; i < l.length - 1; i++) { const m = l[i].clone().lerp(l[i + 1], rnd(0.4, 0.6)); m.x += rnd(-amp, amp); m.y += rnd(-amp, amp); m.z += rnd(-amp, amp); n.push(l[i], m); } n.push(l[l.length - 1]); l = n; amp *= 0.52; } return l; }
class Raio {
  constructor(a, b, c, vida, larg) { Object.assign(this, { a: a.clone(), b: b.clone(), vida, v0: vida, larg, t: 0 }); this.g = new THREE.BufferGeometry(); this.m = new THREE.Mesh(this.g, matRaio()); this.m.material.uniforms.c.value.copy(hdr(c, 2.2)); this.m.frustumCulled = false; this.m.renderOrder = 13; G.cena.add(this.m); this.traca(); }
  traca() {
    const P = [], U = [], I = [], cam = G.camera.position, fita = (l, w, forca) => { const i0 = P.length / 3; l.forEach((p, i) => { rT.copy(l[Math.min(l.length - 1, i + 1)]).sub(l[Math.max(0, i - 1)]); rP.copy(p).sub(cam); const ww = w * clamp(rP.length() / 3, 0.12, 2.2) * (1 - (i / l.length) * (forca < 1 ? 0.8 : 0.15)); rL.crossVectors(rT, rP).normalize().multiplyScalar(ww); P.push(p.x + rL.x, p.y + rL.y, p.z + rL.z, p.x - rL.x, p.y - rL.y, p.z - rL.z); U.push(forca, 0, forca, 1); if (i < l.length - 1) { const k = i0 + i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }); };
    const L = caminho(this.a, this.b, 0.09), d = this.a.distanceTo(this.b); fita(L, this.larg, 1); fita(caminho(this.a, this.b, 0.12), this.larg * 0.45, 0.5);
    for (let k = 0; k < 4; k++) { const p = L[(rnd(0.15, 0.85) * L.length) | 0], q = p.clone().add(V(rnd(-1, 1), rnd(-1, 0.8), rnd(-1, 1)).multiplyScalar(d * 0.16)); fita(caminho(p, q, 0.16), this.larg * 0.4, 0.55); }
    this.g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); this.g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); this.g.setIndex(I);
  }
  passo(dt) { this.vida -= dt; if (this.vida <= 0) { G.cena.remove(this.m); this.g.dispose(); this.m.material.dispose(); return false; } if ((this.t += dt) > 0.045) { this.t = 0; this.traca(); } const f = this.vida / this.v0; this.m.material.uniforms.a.value = f * rnd(0.65, 1.1); return true; }
}
export function raioEletrico(a, b, c, vida = 0.22, larg = 0.11) { raios.push(new Raio(a, b, c, vida, larg)); }
// mancha de queimado no chão, que some devagar
let matQ; const queimas = [];
export function queimado(p, r, dur = 14) {
  matQ ??= new THREE.ShaderMaterial({ uniforms: { tx: { value: texTufos() }, a: { value: 1 } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D tx;uniform float a;varying vec2 u;void main(){float t=texture2D(tx,u*.49+.005).r,d=length(u-.5)*2.;gl_FragColor=vec4(vec3(.012,.01,.009),smoothstep(.0,.5,t*.8+(1.-d)*.45)*smoothstep(1.,.6,d)*.86*a);}' });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), matQ.clone()); m.material.uniforms.tx.value = texTufos(); m.position.copy(p); m.position.y += 0.03; m.rotation.y = rnd(6.28); m.renderOrder = 2; G.cena.add(m); const fim = () => { G.cena.remove(m); m.geometry.dispose(); m.material.dispose(); };
  queimas.push(m); efeito(dur, (k) => (m.material.uniforms.a.value = Math.min(1, (1 - k) * 4)), fim);
}
export function marcaTiro(p, nx, ny, nz) {
  o3.position.set(p.x + nx * 0.012, p.y + ny * 0.012, p.z + nz * 0.012); o3.scale.setScalar(rnd(0.7, 1.2)); o3.lookAt(o3.position.x + nx, o3.position.y + ny, o3.position.z + nz); o3.updateMatrix();
  marcas.setMatrixAt(iMarca++ % 140, o3.matrix); marcas.count = Math.min(140, iMarca); marcas.instanceMatrix.needsUpdate = true;
}
export function impacto(p, nx, ny, nz) {
  marcaTiro(p, nx, ny, nz); const ch = p.y > G.mapa.topo - 0.4 ? G.mapa.topo : 0;
  for (let i = 0; i < 6; i++) { const v = rnd(2, 7); brilho.solta({ tipo: RISCO, x: p.x, y: p.y, z: p.z, vx: nx * v + rnd(-2, 2), vy: ny * v + rnd(-1, 2.4), vz: nz * v + rnd(-2, 2), vida: rnd(0.1, 0.32), t1: 0.03, t2: 0.004, c: hdr(0xffc070, 5), grav: 11, arr: 1, chao: ch }); }
  for (let i = 0; i < 4; i++) { const v = rnd(0.6, 3.4); nevoa(p.x + nx * 0.05, p.y + ny * 0.05, p.z + nz * 0.05, nx * v + rnd(-0.35, 0.35), ny * v + rnd(0.1, 0.5), nz * v + rnd(-0.35, 0.35), rnd(0.35, 1), 0.07, rnd(0.35, 0.8), 0x8f7f70, 0.32); }
  for (let i = 0; i < 4; i++) fumaca.solta({ tipo: FUMACA, x: p.x, y: p.y, z: p.z, vx: nx * rnd(1, 4) + rnd(-1.4, 1.4), vy: ny * 2 + rnd(0.5, 3), vz: nz * rnd(1, 4) + rnd(-1.4, 1.4), vida: rnd(0.4, 0.8), t1: rnd(0.03, 0.07), c: hdr(0x5a4c40, 1), grav: 13, chao: ch }); // lascas
}
const anelG2 = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
export function anel(p, c, r, dur = 0.5, f = 2.5) { // onda de choque rente ao chão
  if (r > 20) return pulsar(p, c, r, dur); const m = new THREE.Mesh(anelG2, new THREE.ShaderMaterial({ uniforms: { c: { value: hdr(c, f) }, k: { value: 0 }, tx: { value: texTufos() } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D tx;uniform vec3 c;uniform float k;varying vec2 u;void main(){vec2 q=u*2.-1.;float d=length(q),n=texture2D(tx,vec2(atan(q.y,q.x)*.1592*2.,d*.6-k*.4)).a,l=.022+.05*(1.-k);float b=smoothstep(l,0.,abs(d-.93+n*.05)),h=smoothstep(.35,.93,d)*step(d,.93)*(.1+.45*n*n);gl_FragColor=vec4(c*(b*.8+h*.5)*(1.-k)*(1.-k),1.);}' }));
  m.position.copy(p); m.position.y += 0.06; m.renderOrder = 10; G.cena.add(m); efeito(dur, (t) => { m.scale.setScalar(Math.max(0.01, r * (1 - (1 - t) ** 3))); m.material.uniforms.k.value = t; }, () => { G.cena.remove(m); m.material.dispose(); });
}
export function esferaLuz(p, c, r, dur = 0.35, f = 2, op = 0.6) { // casca de ar comprimido: só a borda aparece
  if (r > 20) return pulsar(p, c, r, dur); const m = new THREE.Mesh(esfG, new THREE.ShaderMaterial({ uniforms: { c: { value: hdr(c, f) }, a: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec3 n,v;uniform vec3 c;uniform float a;void main(){float f=1.-abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(c*pow(f,3.5)*a,1.);}' })); m.position.copy(p); G.cena.add(m);
  efeito(dur, (t) => { m.scale.setScalar(Math.max(0.01, r * (1 - (1 - t) ** 3))); m.material.uniforms.a.value = (1 - t) * op; }, () => { G.cena.remove(m); m.material.dispose(); });
}
export function explosao(p, r = 4, c = 0xff6a1e) {
  const n = clamp(r / 4, 0.5, 2.2), ch = p.y > G.mapa.topo - 0.4 ? G.mapa.topo : 0; clarao(p, c, 190, 6, r * 6); esferaLuz(p, 0xffe0c0, r * 1.1, 0.22, 1.2, 0.5); if (r > 3) queimado(V(p.x, G.pisoEm ? G.pisoEm(p.x, p.z, p.y) : ch, p.z), r * 0.62);
  brilho.solta({ x: p.x, y: p.y, z: p.z, vida: 0.09, t1: r * 1.5, t2: r * 0.8, c: hdr(0xffd9a0, 5), a: 0.8 });
  for (let i = 0; i < 26 * n; i++) { const a = rnd(6.28), u = rnd(-0.15, 1), s = Math.sqrt(1 - u * u), v = r * rnd(0.6, 2.6), q = r * rnd(0, 0.16); chama(p.x + Math.cos(a) * s * q, p.y + u * q, p.z + Math.sin(a) * s * q, Math.cos(a) * s * v, u * v + rnd(0.5, 1.5), Math.sin(a) * s * v, rnd(0.35, 0.85), r * rnd(0.22, 0.36), r * rnd(0.42, 0.72), c, rnd(2, 3.4), 0.9); }
  for (let i = 0; i < 22 * n; i++) { const a = rnd(6.28), v = r * rnd(0.2, 1.1), t = rnd(1.4, 3.4); fumaca.solta({ tipo: FUMACA, x: p.x + Math.cos(a) * r * 0.12, y: p.y + rnd(0.6), z: p.z + Math.sin(a) * r * 0.12, vx: Math.cos(a) * v, vy: rnd(0.8, r * 0.75), vz: Math.sin(a) * v, vida: t, t1: r * 0.25, t2: r * rnd(0.6, 1.05), c: hdr(i % 3 ? 0x3a3330 : 0x5c5048, 1), a: 0.62, arr: 1.3, giro: rnd(-0.5, 0.5) }); }
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.28; nevoa(p.x, ch + 0.25, p.z, Math.cos(a) * r * 2.2, 0.25, Math.sin(a) * r * 2.2, rnd(0.6, 1.2), 0.4, r * 0.36, 0x8a7766, 0.26); } // poeira rente ao chão
  faisca(p, 0xffb050, 46 * n, r * 4.4, 0.11, 0.9, 12, 5); for (let i = 0; i < 24; i++) fumaca.solta({ tipo: FUMACA, x: p.x, y: p.y, z: p.z, vx: rnd(-1, 1) * r * 2.2, vy: rnd(2, r * 2.6), vz: rnd(-1, 1) * r * 2.2, vida: rnd(0.8, 1.7), t1: rnd(0.06, 0.18), c: hdr(0x2c2420, 1), grav: 15, chao: ch });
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
