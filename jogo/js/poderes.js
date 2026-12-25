// Os doze poderes. Cada função devolve false se não pôde ser usada.
import * as THREE from 'three';
import { G, V, clamp, rnd, efeito } from './estado.js';
import { raio, visao, moverCorpo, livre } from './fisica.js';
import { criarTorreta } from './modelos.js';
import { ferir, centro } from './inimigos.js';
import * as fx from './efeitos.js';
import { som } from './audio.js';
import { SOL } from './cenario.js';

// G.barreiras: funções (origem, dir, max) -> distância ou -1
const olhar = () => G.camera.getWorldDirection(V());
const plano = () => { const d = olhar(); d.y = 0; return d.normalize(); };
const perto = (p, r) => G.inimigos.filter((e) => centro(e).distanceTo(p) < r + e.r);
const area = (p, r, dano, empurrao = 0, cb) => { for (const e of perto(p, r)) { const d = centro(e).sub(p), l = d.length() || 1; d.divideScalar(l); if (empurrao && !e.d.chefe) { e.empurra.addScaledVector(d, empurrao); e.vel.y = empurrao * 0.35; } cb?.(e); ferir(e, dano * (1 - (l / (r + 1)) * 0.45), { dir: d }); } };
export const chaoEm = (x, z, y) => { const h = raio(V(x, y + 1.2, z), V(0, -1, 0), 12); return h ? y + 1.2 - h.t : 0; };

const RUIDO = `float h(vec2 p){p=fract(p*vec2(123.3,456.2));p+=dot(p,p+45.3);return fract(p.x*p.y);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){return n(p)*.55+n(p*2.1+3.)*.3+n(p*4.3+9.)*.15;}`;
const sombreado = (frag, extra = {}) => new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, a: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 u;varying vec3 nn,vv;void main(){u=uv;vec4 p=modelViewMatrix*vec4(position,1.);nn=normalMatrix*normal;vv=-p.xyz;gl_Position=projectionMatrix*p;}', fragmentShader: `varying vec2 u;varying vec3 nn,vv;uniform float t,a;${RUIDO}void main(){${frag}}`, ...extra });
const FOGO = (larg) => `float k=fb(vec2(u.x*${larg.toFixed(1)},u.y*2.2-t*2.4));float f=smoothstep(u.y*.95,u.y*.95+.42,k+.12*(1.-u.y))*smoothstep(0.,.03,u.y+.02);vec3 c=mix(vec3(1.1,.16,.02),vec3(1.5,.72,.16),smoothstep(.25,.9,f*(1.15-u.y)));gl_FragColor=vec4(c,f*a*.8);`;
const junta = (m) => { G.cena.add(m); return () => { G.cena.remove(m); m.geometry?.dispose(); m.material?.dispose?.(); }; };
const vida = (t, dur, i = 0.3, f = 0.5) => clamp(t / i, 0, 1) * clamp((dur - t) / f, 0, 1);

// Cortina de fumaça: volume percorrido raio a raio, com sombra própria e luz do mapa
const VOLUME = `varying vec3 vP;uniform vec3 cam,sol,cS,cC;uniform float t,a,dentro;
float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float dens(vec3 p){vec3 q=p*3.1+vec3(0.,-t*.16,t*.05);float n=n3(q)*.6+n3(q*2.3+4.)*.28+n3(q*5.1)*.12;return smoothstep(0.,.22,1.-length(p*vec3(1.,1.12,1.))-n*.5+.06*a);}
void main(){vec3 d=normalize(vP-cam);float b=dot(cam,d),c=dot(cam,cam)-1.,q=b*b-c;if(q<0.)discard;q=sqrt(q);float t0=max(0.,-b-q),t1=-b+q,P=(t1-t0)/18.;vec3 p=cam+d*(t0+P*h3(vec3(gl_FragCoord.xy,t)));float T=1.;vec3 C=vec3(0.);
 for(int i=0;i<18;i++){float k=dens(p);if(k>.01){float s=dens(p+sol*.2),v=n3(p*3.1+vec3(0.,-t*.16,t*.05)+vec3(0.,.5,0.)),w=n3(p*7.+vec3(0.,-t*.3,0.)),o=1.-exp(-k*P*17.);vec3 l=(cC*(.6+.4*p.y)+cS*exp(-s*1.5))*(.4+.75*v+.35*(w-.5));C+=T*o*l;T*=1.-o;if(T<.02)break;}p+=d*P;}
 float A=(1.-T)*a;if(A<.06)discard;gl_FragColor=vec4(C*a,A);}`;
export function cortina(p, dur = 12, R = 4.2) {
  const f = { p: p.clone().setY(p.y + 1.6), r: R }, L = G.mapa.luz, cS = new THREE.Color(L.sol).multiplyScalar(0.1 + L.forca * 0.09), cC = new THREE.Color(L.ceu).multiplyScalar(0.1 + L.hemi * 0.2), u = { t: { value: 0 }, a: { value: 0 }, cam: { value: V() }, sol: { value: SOL }, cS: { value: cS }, cC: { value: cC }, dentro: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: VOLUME, depthWrite: true }), m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), mat); m.position.copy(f.p); m.renderOrder = 6; const tira = junta(m); G.fumacas.push(f); som('vento', p, 0.6);
  efeito(dur, (k) => { const s = k * dur, e = clamp(s / 0.9, 0, 1), r = R * 1.12 * Math.max(0.05, 1 - (1 - e) ** 3); u.t.value = s; u.a.value = clamp((dur - s) * 0.8, 0, 1) * clamp(s * 4, 0, 1); m.scale.setScalar(r); u.cam.value.copy(G.camera.position).sub(m.position).divideScalar(r); const de = u.cam.value.length() < 1.05; mat.side = de ? THREE.BackSide : THREE.FrontSide; mat.depthFunc = de ? THREE.AlwaysDepth : THREE.LessEqualDepth; if (s < 0.5) for (let i = 0; i < 3; i++) { const a = rnd(6.28); fx.nevoa(p.x, p.y + 0.4, p.z, Math.cos(a) * 6, rnd(0.5, 3), Math.sin(a) * 6, 0.9, 0.6, 2, 0x9a9aa0, 0.3); } }, () => { tira(); G.fumacas.splice(G.fumacas.indexOf(f), 1); });
}
// labaredas em pontos do chão; n: quantas por segundo
let restoF = 0; const labaredas = (dt, n, ponto, alt = 1, forca = 1) => { restoF += dt * n; for (; restoF > 1; restoF--) { const [x, y, z] = ponto(), g = rnd(0.6, 1.25) * alt; fx.chama(x, y + 0.12, z, rnd(-0.25, 0.25), 1.5 * g, rnd(-0.25, 0.25), rnd(0.4, 0.75), 0.42 * g, 0.95 * g, Math.random() < 0.3 ? 0xff8a30 : 0xff5410, 1.05 * forca, 0.6); if (Math.random() < 0.16) fx.brasa(x, y + 0.4, z, rnd(-0.6, 0.6), rnd(2, 4.5), rnd(-0.6, 0.6), rnd(0.6, 1.2), 0.045, 0.01, 0xffa04a, 4); if (Math.random() < 0.1) fx.nevoa(x, y + 1.3 * alt, z, rnd(-0.2, 0.2), 1.5, rnd(-0.2, 0.2), 1.7, 0.5, 1.6, 0x26221f, 0.3); } };
function pocaDeFogo(p, r, dur, dps) {
  fx.queimado(p, r * 1.05, dur + 8); let acc = 0, tl = 0;
  efeito(dur, (k, dt) => { const s = k * dur, vv = vida(s, dur, 0.3, 1); labaredas(dt, 26 * r * vv, () => { const a = rnd(6.28), q = Math.sqrt(Math.random()) * r * 0.92; return [p.x + Math.cos(a) * q, p.y, p.z + Math.sin(a) * q]; }, 0.85); if ((tl -= dt) < 0) { tl = 0.1; fx.clarao(V(p.x + rnd(-0.6, 0.6), p.y + 1, p.z + rnd(-0.6, 0.6)), 0xff7a2a, 11 * vv, 6, r * 3); } acc += dt; if (acc > 0.25) { acc -= 0.25; for (const e of perto(p, r)) if (!e.d.voa || e.pos.y < p.y + 2.5) { e.queima = 1.5; ferir(e, dps * 0.25); } } });
}

export const PODERES = {
  brisa: {
    q() {
      const J = G.jogador, d = J.desejo.lengthSq() > 0.01 ? J.desejo.clone().normalize() : plano(); J.impulso = { t: 0.2, x: d.x * 27, z: d.z * 27 }; J.vel.y = Math.max(J.vel.y, 1); som('vento'); G.fovExtra = 14;
      efeito(0.25, () => { for (let i = 0; i < 3; i++) fx.brasa(J.pos.x + rnd(-0.6, 0.6), J.pos.y + rnd(0.2, 1.7), J.pos.z + rnd(-0.6, 0.6), -d.x * 4, 0, -d.z * 4, 0.4, 0.16, 0, 0xc8d4d6, 2.5); });
    },
    e() {
      const J = G.jogador, d = olhar(), o = G.camera.position.clone(); som('vento', null, 1.2); fx.tremer(0.35);
      if (d.y < -0.55) { J.vel.y = 12.5; J.vel.x -= d.x * 5; J.vel.z -= d.z * 5; J.noChao = false; fx.anel(J.pos, 0xc8d4d6, 3.5, 0.5); }
      for (const e of perto(o, 10)) { const c = centro(e).sub(o), l = c.length(); c.divideScalar(l); if (c.dot(d) < 0.55 && l > 2) continue; if (!e.d.chefe) { e.empurra.addScaledVector(c, 19).setY(3); e.vel.y = 6; } e.paralisa = Math.max(e.paralisa, 0.6); ferir(e, 45, { dir: c }); }
      for (let i = 0; i < 46; i++) { const v = d.clone().add(V(rnd(-0.45, 0.45), rnd(-0.3, 0.3), rnd(-0.45, 0.45))).multiplyScalar(rnd(12, 24)); fx.brasa(o.x + d.x, o.y - 0.3, o.z + d.z, v.x, v.y, v.z, rnd(0.3, 0.5), rnd(0.1, 0.24), 0, 0xd6dee0, 1.8, 0.8); if (i % 3 === 0) fx.nevoa(o.x + d.x, o.y - 0.3, o.z + d.z, v.x * 0.7, v.y * 0.7, v.z * 0.7, 0.7, 0.4, 2, 0x9aa09f, 0.2); }
    },
    x() {
      const d = plano(), p = G.jogador.pos.clone().addScaledVector(d, 4), g = new THREE.Group(), mats = [], corpo = { pos: p, vel: V(), r: 0.4, h: 1.2, noChao: true }; som('suprema'); som('vento', null, 1.4);
      for (let i = 0; i < 3; i++) { const mat = sombreado(`float s=fb(vec2(u.x*6.+u.y*2.2-t*${(1.6 + i * 0.5).toFixed(1)},u.y*5.+t*.6));float f=smoothstep(.42,.72,s)*smoothstep(0.,.12,u.y)*smoothstep(1.,.62,u.y);gl_FragColor=vec4(mix(vec3(.42,.42,.44),vec3(.8,.76,.72),s)*.6,f*a*.4);`), pts = []; for (let k = 0; k <= 14; k++) { const y = k / 14; pts.push(new THREE.Vector2((0.35 + Math.pow(y, 1.5) * 3.1) * (0.6 + i * 0.26), y * 8.5)); } g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 40), mat)); mats.push(mat); }
      G.cena.add(g); let acc = 0, av = 0;
      efeito(7, (k, dt) => {
        const s = k * 7; corpo.vel.set(d.x * 4.6, corpo.vel.y - 12 * dt, d.z * 4.6); if (s < 5) moverCorpo(corpo, dt); g.position.copy(p); g.rotation.y -= dt * 3; mats.forEach((m) => { m.uniforms.t.value = s; m.uniforms.a.value = vida(s, 7, 0.5, 0.8); });
        for (let i = 0; i < 4; i++) { const a = rnd(6.28), y = rnd(7), r = 0.4 + Math.pow(y / 7, 1.5) * 3; fx.nevoa(p.x + Math.cos(a) * r, p.y + y, p.z + Math.sin(a) * r, -Math.sin(a) * 7, 2, Math.cos(a) * 7, 0.55, 0.3, 1, i % 2 ? 0x8a7a68 : 0x9a9a98, 0.4); }
        if ((av -= dt) < 0) { av = 0.8; som('vento', p, 0.6); }
        for (const e of perto(p, 9)) if (!e.d.chefe) { const c = p.clone().sub(e.pos), l = Math.hypot(c.x, c.z) || 1; e.empurra.x += ((c.x / l) * 26 - (c.z / l) * 20) * dt; e.empurra.z += ((c.z / l) * 26 + (c.x / l) * 20) * dt; if (l < 3 && e.pos.y < p.y + 2) e.vel.y += 40 * dt; }
        acc += dt; if (acc > 0.2) { acc -= 0.2; for (const e of perto(p, 4.6)) ferir(e, 17); }
      }, () => G.cena.remove(g));
    },
  },
  brasa: {
    q() {
      const d = olhar(), b = { pos: G.camera.position.clone().addScaledVector(d, 0.6), vel: d.multiplyScalar(19).add(V(0, 3.5, 0)) }, m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 1.6, 0.3) })), tira = junta(m); som('fogo', null, 0.6);
      const ef = efeito(4, (k, dt) => {
        b.vel.y -= 17 * dt; const l = b.vel.length(), u = b.vel.clone().divideScalar(l), h = raio(b.pos, u, l * dt + 0.1), al = perto(b.pos, 0.5)[0]; fx.brasa(b.pos.x, b.pos.y, b.pos.z, rnd(-0.5, 0.5), rnd(0.5), rnd(-0.5, 0.5), 0.4, 0.35, 0.02, 0xff7a2a, 3);
        if (h || al) { if (h) b.pos.addScaledVector(u, Math.max(0, h.t - 0.25)); ef.t = 99; const c = b.pos.clone(); c.y = chaoEm(c.x, c.z, c.y); fx.explosao(c.clone().setY(c.y + 0.4), 3.4); som('explosao', c, 0.8); area(c.clone().setY(c.y + 0.8), 3.8, 65, 5, (e) => (e.queima = 2.5)); pocaDeFogo(c, 3.5, 5.5, 45); return; }
        b.pos.addScaledVector(b.vel, dt); m.position.copy(b.pos);
      }, tira);
    },
    e() {
      const d = plano(), lado = V(-d.z, 0, d.x), c = G.jogador.pos.clone().addScaledVector(d, 4.5), L = 11, seg = 11, mats = [], malhas = [], pts = []; som('fogo', null, 1.3);
      for (let i = 0; i < seg; i++) { const p = c.clone().addScaledVector(lado, (i / (seg - 1) - 0.5) * L); p.y = chaoEm(p.x, p.z, G.jogador.pos.y); if (Math.abs(p.y - G.jogador.pos.y) > 2.4) continue; pts.push(p); fx.queimado(p, 1, 15); }
      const barra = (o, u, max) => { const dn = u.x * d.x + u.z * d.z; if (Math.abs(dn) < 1e-4) return -1; const t = ((c.x - o.x) * d.x + (c.z - o.z) * d.z) / dn; if (t < 0 || t > max) return -1; const s = (o.x + u.x * t - c.x) * lado.x + (o.z + u.z * t - c.z) * lado.z, y = o.y + u.y * t; return Math.abs(s) < L / 2 + 0.6 && y < c.y + 3.2 ? t : -1; };
      G.barreiras.push(barra); let acc = 0, tl = 0;
      efeito(7, (k, dt) => { const s = k * 7; const n = Math.min(pts.length, Math.ceil(s * 22)), vv = clamp((7 - s) * 1.6, 0, 1); if (n) labaredas(dt, 15 * n * vv, () => { const q = pts[Math.floor(Math.random() * n)], w = rnd(-0.55, 0.55); return [q.x + lado.x * w + rnd(-0.12, 0.12), q.y, q.z + lado.z * w + rnd(-0.12, 0.12)]; }, 1.75); if ((tl -= dt) < 0) { tl = 0.14; fx.clarao(c.clone().setY(c.y + 1.6), 0xff7a2a, 13, 6, 14); } acc += dt; if (acc > 0.2) { acc -= 0.2; for (const e of G.inimigos) { const q = (e.pos.x - c.x) * d.x + (e.pos.z - c.z) * d.z, w = (e.pos.x - c.x) * lado.x + (e.pos.z - c.z) * lado.z; if (Math.abs(q) < 0.8 + e.r && Math.abs(w) < L / 2 + 0.5 && e.pos.y < c.y + 3) { e.queima = 2.5; e.lento = 1; ferir(e, 15); } } } }, () => { malhas.forEach((f) => f()); G.barreiras.splice(G.barreiras.indexOf(barra), 1); });
    },
    x() {
      const o = G.camera.position, d = olhar(), h = raio(o, d, 45), p = o.clone().addScaledVector(d, h ? h.t - 0.3 : 40); p.y = chaoEm(p.x, p.z, p.y); som('suprema'); const alvo = new THREE.Mesh(new THREE.RingGeometry(6.4, 7, 56).rotateX(-Math.PI / 2), fx.brilhante(0xff5a1a, 3)); alvo.position.copy(p).setY(p.y + 0.08); const tA = junta(alvo);
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 2), new THREE.MeshStandardMaterial({ color: 0x2a1712, emissive: 0xff3a08, emissiveIntensity: 0.9, roughness: 1, flatShading: true })), tM = junta(m), ini = p.clone().add(V(-26, 46, -30));
      efeito(1.35, (k, dt) => { const q = k * k; m.position.lerpVectors(ini, p, q); m.rotation.x += dt * 5; m.rotation.z += dt * 3; alvo.material.opacity = 0.4 + Math.sin(k * 40) * 0.3; for (let i = 0; i < 5; i++) { fx.chama(m.position.x + rnd(-1, 1), m.position.y + rnd(-1, 1), m.position.z + rnd(-1, 1), 0, 2, 0, 0.55, 2.2, 0.8, 0xff6418, 2.4, 0.8); } fx.nevoa(m.position.x, m.position.y + 1, m.position.z, 0, 1, 0, 1.4, 1.5, 3.4, 0x2c2623, 0.5); }, () => { tA(); tM(); fx.explosao(p.clone().setY(p.y + 0.8), 8.5, 0xff6a1a); fx.anel(p, 0xffb050, 14, 0.9, 4); fx.tremer(1.6); som('explosao', null, 1.6); area(p.clone().setY(p.y + 1), 8, 620, 14, (e) => (e.queima = 3)); pocaDeFogo(p, 4.6, 4, 50); });
    },
  },
  jaci: {
    q() {
      const J = G.jogador; J.escudo = Math.min(100, J.escudo + 25); som('agua'); fx.anel(J.pos, 0x5aa8ff, 3, 0.7);
      efeito(1.5, (k, dt) => { J.vida = Math.min(J.max, J.vida + 40 * dt); for (let i = 0; i < 2; i++) { const a = G.tempo * 7 + i * Math.PI; fx.brasa(J.pos.x + Math.cos(a) * 0.95, J.pos.y + rnd(0.1, 1.6), J.pos.z + Math.sin(a) * 0.95, 0, 1.6, 0, 0.6, 0.2, 0, i ? 0x8fd0ff : 0xffffff, 2); } });
    },
    e() {
      const R = 4.2, p = G.jogador.pos.clone().setY(G.jogador.pos.y + 0.3), mat = sombreado('float f=pow(1.-abs(dot(normalize(nn),normalize(vv))),2.2);float w=fb(vec2(u.x*30.+t*.3,u.y*15.-t*.5)),l=pow(1.-abs(w*2.-1.),9.);gl_FragColor=vec4(mix(vec3(.10,.28,.55),vec3(.55,.75,.95),f),(f*.55+l*.13+.02)*a);'), m = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 32), mat); m.position.copy(p); const tira = junta(m); som('agua');
      const barra = (o, u, max) => { const x = o.x - p.x, y = o.y - p.y, z = o.z - p.z, c = x * x + y * y + z * z - R * R; if (c < 0) return -1; const b = x * u.x + y * u.y + z * u.z, q = b * b - c; if (q < 0) return -1; const t = -b - Math.sqrt(q); if (t < 0 || t > max) return -1; fx.anel(V(o.x + u.x * t, o.y + u.y * t, o.z + u.z * t), 0x8fd0ff, 0.6, 0.25); return t; };
      G.barreiras.push(barra); efeito(8, (k, dt) => { const s = k * 8; mat.uniforms.t.value = s; mat.uniforms.a.value = clamp((8 - s) * 2, 0, 1); m.scale.setScalar(1 - (1 - clamp(s / 0.35, 0, 1)) ** 3 || 0.01); for (const e of perto(p, R)) e.lento = 0.3; }, () => { tira(); G.barreiras.splice(G.barreiras.indexOf(barra), 1); });
    },
    x() {
      const d = plano(), lado = V(-d.z, 0, d.x), p = G.jogador.pos.clone().addScaledVector(d, 1.5), feitos = new Set(), W = 16, y0 = G.jogador.pos.y; som('suprema'); som('agua', null, 1.6);
      const perf = [[-2.6, 0], [-1.9, 0.9], [-1.2, 2.2], [-0.5, 3.4], [0.4, 4.1], [1.2, 4], [1.7, 3.4], [1.55, 2.9], [1, 3.1], [0.5, 2.6], [0.35, 1.6], [0.7, 0.6], [1.3, 0]], pos = [], uv = [], idx = [], Nx = 28; for (let i = 0; i <= Nx; i++) perf.forEach(([a, b], k) => { const s = i / Nx, e = Math.sin(s * Math.PI) ** 0.45; pos.push((s - 0.5) * W, b * (0.35 + 0.65 * e) + 0.02, a * (0.5 + e * 0.5) - (1 - e) * 1.5); uv.push(s * 4, k / (perf.length - 1)); if (i < Nx && k < perf.length - 1) { const q = i * perf.length + k; idx.push(q, q + perf.length, q + 1, q + 1, q + perf.length, q + perf.length + 1); } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const mat = sombreado('float k=fb(vec2(u.x*9.,u.y*16.+t*5.)),k2=fb(vec2(u.x*26.,u.y*30.+t*9.));float es=smoothstep(.58,.85,k*.6+k2*.45+smoothstep(.3,.55,u.y)*.3*smoothstep(.8,.55,u.y));float f=pow(1.-abs(dot(normalize(nn),normalize(vv))),2.);vec3 c=mix(vec3(.008,.02,.03),vec3(.03,.075,.1),k*.8+f*.6);c=mix(c,vec3(.3,.31,.35),es);gl_FragColor=vec4(c,(.86+es*.14)*a);', { blending: THREE.NormalBlending, depthWrite: true }), m = new THREE.Mesh(g, mat), tira = junta(m); m.rotation.y = Math.atan2(d.x, d.z);
      efeito(2.7, (k, dt) => { const s = k * 2.7; p.addScaledVector(d, 16 * dt); m.position.set(p.x, y0 - (1 - clamp(s * 4, 0, 1)) * 4 - clamp((s - 2.2) * 6, 0, 4), p.z); mat.uniforms.t.value = s; mat.uniforms.a.value = clamp((2.7 - s) * 3, 0, 1); fx.tremer(0.35); for (let i = 0; i < 8; i++) { const q = rnd(-W / 2, W / 2); fx.nevoa(p.x + lado.x * q + d.x * 1.5, y0 + rnd(0.2, 4), p.z + lado.z * q + d.z * 1.5, d.x * 9, rnd(1, 4), d.z * 9, 0.8, 0.8, 2.4, 0xb8c0c8, 0.22); } for (const e of G.inimigos) { const a = (e.pos.x - p.x) * d.x + (e.pos.z - p.z) * d.z, b = (e.pos.x - p.x) * lado.x + (e.pos.z - p.z) * lado.z; if (!feitos.has(e) && Math.abs(a) < 2.4 && Math.abs(b) < W / 2 && e.pos.y < y0 + 5) { feitos.add(e); if (!e.d.chefe) { e.empurra.addScaledVector(d, 24); e.vel.y = 6; } e.paralisa = 1.5; ferir(e, 340, { dir: d }); } } }, tira);
    },
  },
  nevoa: {
    q() { const o = G.camera.position, d = olhar(), h = raio(o, d, 38), p = o.clone().addScaledVector(d, h ? Math.max(1, h.t - 0.4) : 38); p.y = chaoEm(p.x, p.z, p.y); cortina(p, 13); },
    e() {
      const J = G.jogador, o = G.camera.position, d = olhar(), h = raio(o, d, 14); let t = h ? h.t - 0.5 : 14, ok = false; const p = V();
      for (; t > 2; t -= 0.4) { p.copy(o).addScaledVector(d, t); p.y = chaoEm(p.x, p.z, p.y); if (p.y < G.mapa.topo + 0.3 && livre(p.x, p.y + 0.02, p.z, J.r, 1.75)) { ok = true; break; } }
      if (!ok) { G.aviso?.('Sem espaço para o Passo sombrio'); som('negado'); return false; }
      for (const q of [J.pos.clone(), p]) { fx.anel(q, 0xb08cff, 2, 0.5); for (let i = 0; i < 24; i++) fx.brasa(q.x + rnd(-0.4, 0.4), q.y + rnd(1.8), q.z + rnd(-0.4, 0.4), rnd(-1, 1), rnd(1, 3), rnd(-1, 1), 0.7, 0.2, 0, 0xb08cff, 2.4); } J.pos.copy(p); J.vel.set(0, 0, 0); G.fovExtra = 26; som('vento');
    },
    x() { som('suprema'); G.noite = 6; fx.esferaLuz(G.jogador.pos, 0x7a4cff, 50, 1.2, 0.8, 0.3); for (const e of G.inimigos) { e.cego = 6; e.revela = 6; } },
  },
  lince: {
    q() {
      const d = olhar(), pos = G.camera.position.clone().addScaledVector(d, 0.5), vel = d.multiplyScalar(17).add(V(0, 3, 0)), m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 4, 2) })), tira = junta(m); som('pulo');
      efeito(0.75, (k, dt) => { vel.y -= 14 * dt; const l = vel.length(), u = vel.clone().divideScalar(l), h = raio(pos, u, l * dt + 0.1); if (h) { const n = V(h.nx, h.ny, h.nz); vel.addScaledVector(n, -1.6 * vel.dot(n)); } else pos.addScaledVector(vel, dt); m.position.copy(pos); }, () => { tira(); som('choque', pos, 1.2); fx.esferaLuz(pos, 0xffffff, 5, 0.3, 6, 1); fx.clarao(pos, 0xffffff, 260, 6, 30); fx.faisca(pos, 0xf4ffd8, 30, 14, 0.12, 0.5); for (const e of G.inimigos) if (centro(e).distanceTo(pos) < 32 && visao(pos, centro(e))) { e.cego = 3.2; fx.anel(e.pos, 0xffffff, 1.4, 0.6); } });
    },
    e() {
      const J = G.jogador, d = plano(), p = J.pos.clone().addScaledVector(d, 1.6); p.y = chaoEm(p.x, p.z, J.pos.y + 0.3); if (Math.abs(p.y - J.pos.y) > 0.7) { G.aviso?.('Sem espaço para a Torreta'); som('negado'); return false; }
      const g = criarTorreta(0x9be04a), topo = g.userData.topo, o = p.clone().setY(p.y + 0.8); g.position.copy(p); G.cena.add(g); som('recarga2'); fx.anel(p, 0x9be04a, 1.6, 0.5); let t = 0.8, alvo = null;
      efeito(14, (k, dt) => { t -= dt; if (t <= 0) { t = 0.17; alvo = G.inimigos.filter((e) => !e.morto && centro(e).distanceTo(o) < 26 && visao(o, centro(e))).sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p))[0]; if (alvo) { const c = centro(alvo); fx.rastro(o, c, 0xc8ff7a, 0.02, 0.07, 3); fx.faisca(c, 0xc8ff7a, 3, 3, 0.06, 0.2); som('vespa', p, 0.35); ferir(alvo, 11, { dir: c.sub(o).normalize() }); } } if (alvo && !alvo.morto) { const c = centro(alvo).sub(o); topo.rotation.set(Math.atan2(c.y, Math.hypot(c.x, c.z)), Math.atan2(-c.x, -c.z), 0, 'YXZ'); } else topo.rotation.y += dt * 0.8; }, () => { fx.faisca(o, 0xffb060, 14, 5); G.cena.remove(g); });
    },
    x() { const J = G.jogador; J.atravessa = 8; som('suprema'); som('pronto'); fx.esferaLuz(J.pos, 0x9be04a, 45, 1, 0.9, 0.25); for (const e of G.inimigos) e.revela = 8; },
  },
  trovao: {
    q() {
      const p = G.camera.position.clone(); som('choque', null, 0.7); som('pronto'); fx.esferaLuz(p, 0xffd83a, 42, 1.1, 1, 0.22); fx.anel(G.jogador.pos, 0xffd83a, 42, 1.1, 3);
      for (const e of perto(p, 48)) setTimeout(() => { if (!e.morto) { e.revela = 9; e.lento = 4; ferir(e, 12); } }, centro(e).distanceTo(p) * 18);
    },
    e() {
      const o = G.camera.position.clone(), d = olhar(); let melhor, m = 0.86; for (const e of G.inimigos) { const c = centro(e).sub(o), l = c.length(), a = c.divideScalar(l).dot(d); if (l < 30 && a > m && visao(o, centro(e))) { m = a; melhor = e; } }
      if (!melhor) { G.aviso?.('Mire em um inimigo para soltar a Corrente'); som('negado'); return false; }
      som('choque', null, 1.2); const feitos = new Set(); let de = o.clone().add(V(0, -0.3, 0)).addScaledVector(d, 0.6), at = melhor, dano = 120; const alvos = []; while (at && feitos.size < 5) { feitos.add(at); alvos.push(at); const c = centro(at); at = G.inimigos.filter((e) => !feitos.has(e) && centro(e).distanceTo(c) < 10).sort((a, b) => centro(a).distanceTo(c) - centro(b).distanceTo(c))[0]; }
      for (const e of alvos) { const c = centro(e); fx.raioEletrico(de, c, 0xffe45a, 0.3); fx.raioEletrico(de, c, 0xfff6c0, 0.2); fx.faisca(c, 0xffe45a, 14, 7, 0.1, 0.4, 5, 5); fx.clarao(c, 0xffe45a, 50, 9); e.paralisa = e.d.chefe ? 0.6 : 1.8; de = c; ferir(e, dano); dano *= 0.85; }
    },
    x() {
      const J = G.jogador; J.sobrecarga = 9; som('suprema'); som('choque', null, 1.3); fx.anel(J.pos, 0xffd83a, 6, 0.6, 4); fx.clarao(G.camera.position, 0xffd83a, 80, 5); J.reabastecer(true);
      for (let i = 0; i < 5; i++) { const a = i * 1.256; fx.raioEletrico(J.pos.clone().add(V(Math.cos(a) * 3, 9, Math.sin(a) * 3)), J.pos.clone().add(V(Math.cos(a) * 1.5, 0, Math.sin(a) * 1.5)), 0xffe45a, 0.35); }
    },
  },
};
