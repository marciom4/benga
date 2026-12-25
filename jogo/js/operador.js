// Operadores: corpo humano com esqueleto, animação capturada, mira com as duas mãos e braços em primeira pessoa.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { OPER, TEX } from './recursos.js';
import { Lote, mat4 } from './lote.js';
import { G, rnd } from './estado.js';
import { iluminar } from './luminarias.js';
import { GLSL, unifEstampa } from './estampas.js';
import { criarArma, APOIO, OMBRO } from './armas.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const EIXO_Y = V(0, 1, 0);
let clipes, molde;
const ss = THREE.MathUtils.smoothstep, corpos = {};
// corpo de cada agente: engrossa ou afina tronco, braços e pernas em torno do eixo de cada parte (malha em cm, z para cima)
function corpoDe(a, g, nome) {
  const k = a.id + nome; if (corpos[k]) return corpos[k]; const n = g.clone(), p = n.attributes.position, { tronco: T = 0, braco: B = 0, perna: P = 0 } = a.forma, o = molde.o, az = o.LeftArm.pw.y * 100, ay = -o.LeftArm.pw.z * 100;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const l = Math.abs(x), alto = z > 118 ? 1 : 0, mB = ss(l, 15, 25) * (1 - ss(l, 56, 68)) * alto, mT = ss(z, 84, 100) * (1 - ss(z, 143, 154)) * (1 - ss(l, 15, 25) * alto), mP = (1 - ss(z, 80, 96)) * ss(z, 9, 20) * (1 - ss(l, 24, 30)), cx = Math.sign(x) * 9.5 * (1 - ss(z, 72, 90));
    x *= 1 + T * mT; y *= 1 + T * 0.8 * mT; y = ay + (y - ay) * (1 + B * mB); z = az + (z - az) * (1 + B * mB) * 1; x = cx + (x - cx) * (1 + P * mP); y *= 1 + P * mP; p.setXYZ(i, x, y, z);
  } p.needsUpdate = true; n.boundingBox = null; return (corpos[k] = n);
}

function preparar() {
  if (molde) return; const T = OPER.clipes.find((c) => c.name === 'TPose');
  // braços e mãos ficam por conta da pose de tiro
  clipes = Object.fromEntries(['Idle', 'Walk', 'Run'].map((n) => { const c = OPER.clipes.find((x) => x.name === n).clone(); c.tracks = c.tracks.filter((t) => !/(Arm|Hand|Shoulder)/.test(t.name) && !/\.scale$/.test(t.name) && (!t.name.endsWith('.position') || /Hips/.test(t.name))); return [n, c]; }));
  const m = OPER.cena, mix = new THREE.AnimationMixer(m); mix.clipAction(T).play(); mix.update(0); m.updateMatrixWorld(true);
  const o = {}; m.traverse((b) => { if (!b.isBone) return; const n = b.name.replace('mixamorig', ''); o[n] = { q: b.quaternion.clone(), p: b.position.clone(), w: b.getWorldQuaternion(Q()), pw: b.getWorldPosition(V()) }; });
  mix.stopAllAction(); molde = { o };
  // geometria só dos braços, para a primeira pessoa
  m.traverse((s) => { if (!s.isSkinnedMesh || !/mesh/i.test(s.name)) return; const g = s.geometry, J = g.attributes.skinIndex, W = g.attributes.skinWeight, b = s.skeleton.bones.map((x) => /(Arm|Hand)/.test(x.name)), id = g.index.array, ok = (v) => { let a = 0; for (let k = 0; k < 4; k++) if (b[J.getComponent(v, k)]) a += W.getComponent(v, k); return a > 0.55; }, n = []; for (let k = 0; k < id.length; k += 3) if (ok(id[k]) && ok(id[k + 1]) && ok(id[k + 2])) n.push(id[k], id[k + 1], id[k + 2]); const c = new THREE.BufferGeometry(); for (const a in g.attributes) c.setAttribute(a, g.attributes[a]); c.setIndex(n); molde.bracos = c; });
}

// ---------------------------------------------------------------- material: troca as cores do uniforme e contorna por time
function uniforme(a, corTime, fp) {
  const m = new THREE.MeshStandardMaterial({ map: OPER.map, normalMap: OPER.normalMap, roughness: 1, metalness: 0, envMapIntensity: 1 }); m.normalScale.set(1.1, 1.1);
  const u = { cA: { value: new THREE.Color(a.uni.placa) }, cP: { value: new THREE.Color(a.uni.pano) }, cE: { value: new THREE.Color(a.uni.escuro) }, cD: { value: new THREE.Color(a.corHex) }, cT: { value: new THREE.Color(corTime || 0) }, kT: { value: corTime ? 1 : 0 } };
  Object.assign(u, unifEstampa(a.traje?.tipo ? a.traje : null)); m.userData.u = u; m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'varying vec3 vPe,vNe,vRw;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRw=position;vPe=position*.0028;vNe=normal;');
    s.fragmentShader = 'varying vec3 vPe,vNe,vRw;float zPano;uniform vec3 cA,cP,cE,cD,cT;uniform float kT;float mPl,mMe,bEs;vec3 cEs;\n' + GLSL + s.fragmentShader.replace('#include <map_fragment>', `
      vec3 t0=texture2D(map,vMapUv).rgb; float l0=dot(t0,vec3(.3,.59,.11)), sat=t0.r-t0.b;
      float mVerm=smoothstep(.12,.25,t0.r-t0.g*2.2), mBege=smoothstep(.10,.22,sat)*smoothstep(.16,.34,l0)*(1.-mVerm);
      float mVerde=smoothstep(.004,.016,t0.g-t0.b)*(1.-mBege)*(1.-mVerm)*smoothstep(.012,.03,l0); mMe=smoothstep(.015,.05,t0.b-t0.r)*(1.-mBege);
      mPl=max(mBege,mVerm);
      vec3 c0=cE*(.7+min(l0*14.,.75)); c0=mix(c0,cP*(.6+min(l0*16.,.8)),mVerde*.92); c0=mix(c0,cA*(.52+.95*smoothstep(.08,.62,l0))*.86,mBege); c0=mix(c0,mix(cD,vec3(.2),.55)*.3*(.3+t0.r*1.4),mVerm); c0=mix(c0,vec3(.09,.1,.11)+t0*1.2,mMe);
      // zonas do corpo em pose T, em cm: farda nos membros, colete no tronco, luva e bota de couro
      float ax=abs(vRw.x), bota=1.-smoothstep(27.,31.,vRw.z), luva=smoothstep(70.,73.,ax), capa=smoothstep(151.,154.,vRw.z)*step(ax,16.), colete=smoothstep(97.,99.,vRw.z)*(1.-smoothstep(18.,21.,ax))*(1.-capa); zPano=(1.-bota)*(1.-luva)*(1.-capa)*(1.-colete);
      float sb=.34+.85*smoothstep(.04,.62,l0), mc=ef(vRw.xz*.075+vRw.y*.05), md=ef(vRw.xz*.13+40.), tr=.9+.2*en(vRw.xz*5.+vRw.y*3.);
      vec3 farda=mix(cP,mix(cP,cA,.6)*.78,smoothstep(.47,.5,mc)); farda=mix(farda,cE*1.7,smoothstep(.55,.58,md)*.75); farda*=(.5+.7*smoothstep(.02,.5,l0+mVerde*.2))*tr;
      c0=mix(c0*.9,farda,zPano*max(mPl,mVerde*.9)); c0=mix(c0,cA*sb*tr*.85,colete*mPl); c0=mix(c0,mix(cA,cE,.35)*sb*.9,capa*mPl); c0=mix(c0,vec3(.022,.018,.014)*(.5+1.1*l0+.5*en(vRw.xz*2.)),bota); c0=mix(c0,vec3(.022,.022,.023)*(.6+1.8*l0),luva);
      float po=ef(vRw.xz*.05+9.)*(1.-smoothstep(10.,95.,vRw.z)); c0=mix(c0,vec3(.16,.125,.09),po*.3);
      bEs=0.;cEs=vec3(0.);if(eT>.5){vec4 es=estampa(vPe,vNe);float me=max(mBege,mVerde*.85)*(1.-bota)*(1.-luva)*.94;es.rgb=mix(vec3(dot(es.rgb,vec3(.33))),es.rgb,.75)*.5;c0=mix(c0,es.rgb*(.35+.9*smoothstep(.03,.5,l0+mVerde*.2)),me);bEs=es.a*me;cEs=es.rgb;}
      diffuseColor.rgb*=c0;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.95,mix(.74,.97,zPano),mPl); roughnessFactor=mix(roughnessFactor,.36,mMe);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mMe*.8;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n float fr=pow(1.-clamp(dot(normalize(vViewPosition),normalize(vNormal)),0.,1.),5.); totalEmissiveRadiance+=cT*kT*fr*.2+cEs*bEs*.8;');
  }; m.customProgramCacheKey = () => 'operador'; return iluminar(m);
}
const matVisor = (cor) => new THREE.MeshPhysicalMaterial({ color: 0x0b0d10, roughness: 0.12, metalness: 0.6, clearcoat: 1, clearcoatRoughness: 0.05, emissive: cor, emissiveIntensity: 0.025, envMapIntensity: 1.6 });
let mEq; const matEq = () => (mEq ??= { pano: new THREE.MeshStandardMaterial({ vertexColors: true, map: TEX.tecido.map, normalMap: TEX.tecido.normalMap, roughness: 0.95, side: THREE.DoubleSide }), duro: new THREE.MeshStandardMaterial({ vertexColors: true, map: TEX.arma.map, roughnessMap: TEX.arma.roughnessMap, roughness: 0.8, metalness: 0.25 }), luz: new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x4a4a4a, roughness: 0.16, metalness: 0.55, envMapIntensity: 1.5 }) });

// ---------------------------------------------------------------- equipamento que muda a silhueta de cada agente (modelo olha para -z)
const rb = (w, h, d, r = 0.015) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), esf = new THREE.SphereGeometry(1, 28, 18), cil = new THREE.CylinderGeometry(1, 1, 1, 20);
function equipamento(a) {
  const P = { Head: {}, Spine2: {}, Hips: {}, BracoE: {}, BracoD: {}, AnteE: {}, AnteD: {}, PernaE: {}, PernaD: {}, CanelaE: {}, CanelaD: {} }, U = a.uni, add = (o, k, g, m, c) => { (P[o][k] ??= new Lote()).geo(g, m, c); };
  const cx = (o, k, w, h, d, x, y, z, c, rx = 0, ry = 0, rz = 0, r) => add(o, k, rb(w, h, d, r), mat4(x, y, z, rx, ry, rz), c), bola = (o, k, x, y, z, sx, sy, sz, c, rx = 0) => add(o, k, esf, mat4(x, y, z, rx, 0, 0, sx, sy, sz), c), tubo = (o, k, r, h, x, y, z, c, rx = 0, rz = 0) => add(o, k, cil, mat4(x, y, z, rx, 0, rz, r, h, r), c);
  const mochila = (w, h, d, c) => { cx('Spine2', 'pano', w, h, d, 0, 1.3, 0.2 + d / 2, c, 0.04, 0, 0, 0.05); cx('Spine2', 'pano', w * 0.8, h * 0.38, d * 0.5, 0, 1.2, 0.2 + d * 1.12, c, 0.04, 0, 0, 0.035); for (const s of [-1, 1]) cx('Spine2', 'pano', 0.07, h * 0.5, d * 0.7, s * (w / 2 + 0.03), 1.24, 0.2 + d / 2, c, 0, 0, 0, 0.025); for (const y of [1.2, 1.4]) cx('Spine2', 'duro', w * 1.02, 0.022, d * 1.04, 0, y, 0.2 + d / 2, 0x1c1d1e, 0.04, 0, 0, 0.004); };
  const bolsos = (n, c) => { for (let k = 0; k < n; k++) cx('Spine2', 'pano', 0.072, 0.13, 0.045, (k - (n - 1) / 2) * 0.082, 1.14, -0.185, c, 0.12, 0, 0, 0.014); };
  const LD = [[-1, 'E'], [1, 'D']], w3 = (o) => molde.o[o].pw, om = w3('LeftArm'), co = w3('LeftForeArm'), jo = w3('LeftLeg'), ax = Math.abs(om.x), cx1 = Math.abs(co.x), F = 1 + (a.forma.braco || 0), FP = 1 + (a.forma.perna || 0);
  const AC = new THREE.Color(a.corHex).lerp(new THREE.Color(0x3a3c3a), 0.8).multiplyScalar(0.42).getHex(); // cor do agente, só em panos e detalhes
  // ombreira em gomos sobre o braço estendido
  const ombreira = (n, t, c, lados = LD) => { for (const [s, l] of lados) for (let k = 0; k < n; k++) add('Braco' + l, 'duro', rb(0.085 * t, 0.026, 0.15 * t * F, 0.012), mat4(s * (ax + 0.03 + k * 0.062 * t), om.y + 0.072 * F - k * 0.012, om.z, 0, 0, s * -(0.16 + k * 0.13)), k % 2 ? U.escuro : c); };
  const joelheira = (c, t = 1) => { for (const [s, l] of LD) { cx('Canela' + l, 'duro', 0.105 * t * FP, 0.13 * t, 0.05, s * Math.abs(jo.x), jo.y + 0.005, jo.z - 0.068 * FP, c, 0.08, 0, 0, 0.022); cx('Canela' + l, 'duro', 0.07 * t * FP, 0.05, 0.03, s * Math.abs(jo.x), jo.y + 0.005, jo.z - 0.093 * FP, U.escuro, 0.08, 0, 0, 0.012); } };
  const antebraco = (c, luz) => { for (const [s, l] of LD) { const x = s * (cx1 + 0.12); cx('Ante' + l, 'duro', 0.17, 0.05, 0.095 * F, x, co.y + 0.038 * F, co.z, c, 0, 0, 0, 0.018); if (luz) cx('Ante' + l, 'luz', 0.11, 0.006, 0.012, x, co.y + 0.038 * F + 0.027, co.z, a.corHex); } };
  const coxa = (l, s, c) => { cx('Perna' + l, 'pano', 0.05, 0.17, 0.12, s * (Math.abs(jo.x) + 0.085 * FP), jo.y + 0.24, jo.z, c, 0, 0, 0, 0.02); cx('Perna' + l, 'duro', 0.056, 0.02, 0.126, s * (Math.abs(jo.x) + 0.085 * FP), jo.y + 0.28, jo.z, 0x17191a, 0, 0, 0, 0.006); };
  if (a.id === 'brisa') { // corredora: crista no capacete, cachecol comprido e joelheiras leves
    cx('Head', 'duro', 0.05, 0.022, 0.2, 0, 1.795, 0.01, U.escuro, 0.05, 0, 0, 0.008);
    add('Spine2', 'pano', new THREE.TorusGeometry(0.098, 0.036, 12, 30).rotateX(Math.PI / 2), mat4(0, 1.525, 0.015, 0.16, 0, 0, 1, 1, 1.05), AC); for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(0.1, 0.52, 4, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.5 - p.getY(i) / 0.52; p.setZ(i, k * k * 0.2 + Math.sin(k * 8 + s) * 0.018); p.setX(i, p.getX(i) * (1 - k * 0.25) + s * k * 0.05); } g.computeVertexNormals(); add('Spine2', 'pano', g, mat4(s * 0.05, 1.27, 0.13 + s * 0.01), AC); }
    joelheira(U.placa, 0.92); antebraco(U.pano, true); ombreira(1, 0.86, U.placa, [LD[1]]); }
  else if (a.id === 'brasa') { // blindagem de demolição: gola alta, filtros e ombreiras pesadas
    ombreira(3, 1.2, U.placa); joelheira(U.placa, 1.12); antebraco(U.placa); add('Spine2', 'duro', new THREE.CylinderGeometry(0.15, 0.17, 0.1, 30, 1, true, Math.PI * 0.18, Math.PI * 1.64).rotateY(Math.PI), mat4(0, 1.545, 0.02), U.escuro);
    for (const s of [-1, 1]) { tubo('Head', 'duro', 0.034, 0.05, s * 0.062, 1.625, -0.1, 0x26282a, Math.PI / 2 - 0.25, s * 0.5); tubo('Head', 'luz', 0.017, 0.052, s * 0.062, 1.625, -0.1005, a.corHex, Math.PI / 2 - 0.25, s * 0.5); } cx('Head', 'duro', 0.19, 0.03, 0.1, 0, 1.79, -0.075, U.placa, 0.25, 0, 0, 0.012); coxa('D', 1, U.pano); }
  else if (a.id === 'jaci') { // sentinela: lua no capacete, meia-capa e braçadeira
    cx('Head', 'duro', 0.07, 0.045, 0.05, 0, 1.775, -0.12, 0x1a1c1e, 0.3, 0, 0, 0.01);
    const g = new THREE.CylinderGeometry(0.17, 0.27, 0.5, 40, 10, true, Math.PI * 0.05, Math.PI * 0.72), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.5 - p.getY(i) / 0.5, an = Math.atan2(p.getX(i), p.getZ(i)), r = 1 + Math.sin(an * 15) * 0.05 * k; p.setX(i, p.getX(i) * r); p.setZ(i, p.getZ(i) * r * 0.9); } g.computeVertexNormals(); add('Spine2', 'pano', g, mat4(0, 1.26, 0.02), AC); ombreira(2, 0.98, U.placa); joelheira(U.placa); antebraco(U.escuro); coxa('E', -1, U.pano); }
  else if (a.id === 'trovao') { // tanque: ombros enormes, gola, bobinas nos braços
    ombreira(3, 1.42, U.placa); joelheira(U.placa, 1.2); antebraco(U.placa, true);
    add('Spine2', 'duro', new THREE.CylinderGeometry(0.17, 0.2, 0.12, 30, 1, true, Math.PI * 0.2, Math.PI * 1.6).rotateY(Math.PI), mat4(0, 1.55, 0.02), U.escuro); cx('Spine2', 'duro', 0.24, 0.13, 0.05, 0, 1.36, -0.185, U.escuro, 0.1, 0, 0, 0.02); cx('Spine2', 'luz', 0.1, 0.012, 0.01, 0, 1.37, -0.212, a.corHex); cx('Head', 'duro', 0.05, 0.03, 0.22, 0, 1.808, 0.01, U.placa, 0.06, 0, 0, 0.012); coxa('D', 1, U.escuro); coxa('E', -1, U.escuro); }
  else if (a.id === 'nevoa') { // capuz fundo e manto até o joelho
    const g = new THREE.SphereGeometry(1, 40, 26, 0, Math.PI * 2, 0, Math.PI * 0.72), p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const f = Math.max(0, -z), ab = f > 0.35 && y < 0.62 ? 1 : 0; if (ab) { x = Math.sign(x || 1) * Math.max(Math.abs(x), Math.min(0.92, 0.72 + (0.62 - y) * 0.12)); z = -0.42 - Math.max(0, y) * 0.35; } if (y > 0.5 && z > 0) z += (y - 0.5) * 0.55; p.setXYZ(i, x * (1 + Math.sin(y * 15) * 0.012), y, z); } g.computeVertexNormals(); add('Head', 'pano', g, mat4(0, 1.7, 0.012, 0, 0, 0, 0.142, 0.178, 0.168), U.pano);
    joelheira(U.placa, 0.92); antebraco(U.placa, true); }
  else if (a.id === 'lince') { // rastreador: chapéu de selva, manta camuflada e coldre
    add('Head', 'pano', new THREE.LatheGeometry([[0.001, 0.085], [0.07, 0.082], [0.108, 0.06], [0.119, 0.0], [0.17, -0.012], [0.196, -0.03]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 40), mat4(0, 1.768, 0.005, -0.05), U.pano); add('Head', 'duro', new THREE.TorusGeometry(0.119, 0.008, 8, 36).rotateX(Math.PI / 2), mat4(0, 1.785, 0.005, -0.05), U.escuro);
    const tr = new THREE.BoxGeometry(0.03, 0.1, 0.008); for (let k = 0; k < 70; k++) { const q = Math.sin(k * 12.98) * 43758.5, r = q - Math.floor(q), an = k * 2.399, y = 1.47 - (k % 7) * 0.028, R = 0.17 + (k % 7) * 0.012; add('Spine2', 'pano', tr, mat4(Math.sin(an) * R * 1.12, y, 0.03 + Math.cos(an) * R * 0.85, 0.2 + r * 0.3, an, r * 0.8 - 0.4), [U.pano, U.placa, U.escuro][k % 3]); }
    joelheira(U.escuro, 0.95); antebraco(U.pano); coxa('D', 1, U.pano); ombreira(1, 0.9, U.placa); }
  if (a.id === 'brisa') { bolsos(3, U.pano); cx('Spine2', 'duro', 0.2, 0.26, 0.09, 0, 1.32, 0.24, U.escuro, 0, 0, 0, 0.03); for (const s of [-1, 1]) { tubo('Spine2', 'duro', 0.034, 0.24, s * 0.075, 1.3, 0.31, 0x34383b); tubo('Spine2', 'luz', 0.0345, 0.012, s * 0.075, 1.37, 0.31, a.corHex); cx('Head', 'duro', 0.02, 0.05, 0.09, s * 0.112, 1.735, 0.01, 0x202224, 0, 0, 0, 0.01); } }
  else if (a.id === 'brasa') { bolsos(4, U.pano); for (const s of [-1, 1]) { tubo('Spine2', 'duro', 0.072, 0.4, s * 0.085, 1.27, 0.27, 0x4b3a30); bola('Spine2', 'duro', s * 0.085, 1.47, 0.27, 0.072, 0.045, 0.072, 0x4b3a30); tubo('Spine2', 'duro', 0.018, 0.05, s * 0.085, 1.52, 0.27, 0x8a8172); } cx('Spine2', 'duro', 0.3, 0.03, 0.17, 0, 1.36, 0.25, 0x191a1a); }
  else if (a.id === 'jaci') { bolsos(3, U.pano); mochila(0.27, 0.34, 0.12, U.pano); cx('Spine2', 'duro', 0.085, 0.024, 0.01, 0, 1.24, 0.383, 0xd8dde0, 0.04, 0, 0, 0.003); cx('Spine2', 'duro', 0.024, 0.085, 0.01, 0, 1.24, 0.383, 0xd8dde0, 0.04, 0, 0, 0.003); }
  else if (a.id === 'trovao') { bolsos(4, U.pano); mochila(0.33, 0.44, 0.17, U.pano); tubo('Spine2', 'duro', 0.0045, 0.75, 0.15, 1.82, 0.27, 0x121314, 0.08, -0.05); cx('Spine2', 'duro', 0.1, 0.17, 0.06, -0.1, 1.42, 0.42, 0x23262a, 0, 0, 0, 0.008); cx('Spine2', 'luz', 0.05, 0.006, 0.004, -0.1, 1.46, 0.451, a.corHex); for (const s of [-1, 1]) tubo('Head', 'duro', 0.047, 0.045, s * 0.122, 1.71, 0.02, 0x202225, 0, Math.PI / 2); }
  else if (a.id === 'nevoa') { bolsos(2, U.escuro); const g = new THREE.CylinderGeometry(0.2, 0.36, 0.86, 48, 12, true, -Math.PI * 0.34, Math.PI * 0.68), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 0.5 - y / 0.86, an = Math.atan2(p.getX(i), p.getZ(i)), r = 1 + Math.sin(an * 17) * 0.05 * k + Math.sin(an * 7 + 1) * 0.05 * k; p.setX(i, p.getX(i) * r); p.setZ(i, p.getZ(i) * r * 0.8); } g.computeVertexNormals(); add('Spine2', 'pano', g, mat4(0, 1.05, 0.02), U.pano); bola('Spine2', 'pano', 0, 1.47, 0.06, 0.23, 0.09, 0.17, U.pano, 0.25); }
  else if (a.id === 'lince') { bolsos(3, U.pano); mochila(0.29, 0.36, 0.14, U.pano); tubo('Spine2', 'pano', 0.065, 0.36, 0, 1.53, 0.28, U.escuro, 0, Math.PI / 2); cx('Head', 'duro', 0.09, 0.045, 0.05, 0, 1.775, -0.125, 0x1d1f20, 0.3, 0, 0, 0.01); for (const s of [-1, 1]) { tubo('Head', 'duro', 0.021, 0.075, s * 0.032, 1.765, -0.185, 0x1d1f20, Math.PI / 2 + 0.35); tubo('Head', 'luz', 0.016, 0.077, s * 0.032, 1.765, -0.1855, a.corHex, Math.PI / 2 + 0.35); } }
  // equipamento comum: cinto com bolsas, carregadores à mostra, rádio com fio, granadas e emblema no braço
  const T = 1 + (a.forma.tronco || 0), cinza = 0x1d1f20, hy = 1.0; for (let k = 0; k < 9; k++) { const an = -2.2 + k * 0.55 + Math.PI, g = k % 3; cx('Hips', 'pano', [0.075, 0.055, 0.09][g], [0.12, 0.1, 0.095][g], [0.05, 0.045, 0.06][g], Math.sin(an + Math.PI) * 0.178 * T, hy - 0.035 - g * 0.008, Math.cos(an + Math.PI) * 0.15 * T, k % 2 ? U.escuro : U.pano, 0, an + Math.PI, 0, 0.012); cx('Hips', 'duro', 0.02, 0.014, 0.008, Math.sin(an + Math.PI) * 0.206 * T, hy - 0.002, Math.cos(an + Math.PI) * 0.178 * T, cinza, 0, an + Math.PI, 0, 0.003); }
  for (let k = 0; k < 3; k++) { cx('Spine2', 'duro', 0.05, 0.05, 0.022, (k - 1) * 0.082, 1.212, -0.176 * T, 0x26282a, 0.12, 0, 0, 0.004); cx('Spine2', 'pano', 0.018, 0.075, 0.006, (k - 1) * 0.082, 1.17, -0.21 * T, U.escuro, 0.12, 0, 0, 0.002); }
  cx('Spine2', 'duro', 0.05, 0.1, 0.034, -0.125 * T, 1.37, -0.14 * T, cinza, 0.12, -0.35, 0.06, 0.007); tubo('Spine2', 'duro', 0.0042, 0.16, -0.142 * T, 1.485, -0.128 * T, 0x101112, 0.05, 0.1); for (const q of [0, 1]) tubo('Spine2', 'duro', 0.007, 0.014, -0.112 * T - q * 0.02, 1.427, -0.146 * T, 0x35383a);
  add('Spine2', 'duro', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-0.11 * T, 1.42, -0.15 * T), V(-0.06, 1.44, -0.175 * T), V(-0.055, 1.5, -0.13), V(-0.09, 1.56, -0.05)]), 20, 0.0034, 6), mat4(), 0x0f1011);
  for (const k of [0, 1]) { bola('Spine2', 'duro', 0.13 * T, 1.33 - k * 0.075, -0.15 * T, 0.024, 0.03, 0.024, 0x3a3f33); tubo('Spine2', 'duro', 0.009, 0.02, 0.13 * T, 1.363 - k * 0.075, -0.15 * T, 0x5c5a50); }
  cx('BracoD', 'pano', 0.075, 0.006, 0.06, ax + 0.135, om.y + 0.052 * F, om.z, U.escuro, 0, 0, -0.03, 0.002); cx('BracoD', 'pano', 0.05, 0.007, 0.036, ax + 0.135, om.y + 0.0535 * F, om.z, AC, 0, 0, -0.03, 0.002);
  return P;
}

// ---------------------------------------------------------------- esqueleto
const OSSO = { BracoE: 'LeftArm', BracoD: 'RightArm', AnteE: 'LeftForeArm', AnteD: 'RightForeArm', PernaE: 'LeftUpLeg', PernaD: 'RightUpLeg', CanelaE: 'LeftLeg', CanelaD: 'RightLeg' };
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _f = V(), _q = Q(), _q2 = Q(), _p = Q();
const posM = (o, v) => v.setFromMatrixPosition(o.matrixWorld);
function girarMundo(b, q) { b.parent.getWorldQuaternion(_p); b.getWorldQuaternion(_q2); b.quaternion.copy(_p.invert().multiply(q).multiply(_q2)); b.updateMatrixWorld(true); }
// dois ossos: leva C até o alvo, com a dobra apontando para o polo
function ik(A, B, C, alvo, polo) {
  posM(A, _a); posM(B, _b); posM(C, _c); const l1 = _a.distanceTo(_b), l2 = _b.distanceTo(_c); _d.copy(alvo).sub(_a); const d = Math.min(_d.length(), (l1 + l2) * 0.999); _d.normalize();
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); _e.copy(polo).addScaledVector(_d, -polo.dot(_d)).normalize(); _f.copy(_a).addScaledVector(_d, x).addScaledVector(_e, h);
  girarMundo(A, _q.setFromUnitVectors(_b.sub(_a).normalize(), _e.copy(_f).sub(_a).normalize())); posM(B, _b); posM(C, _c); _e.copy(_a).addScaledVector(_d, d);
  girarMundo(B, _q.setFromUnitVectors(_c.sub(_b).normalize(), _e.sub(_b).normalize()));
}
const base3 = (f, n) => { const z = f.clone().normalize(), y = n.clone().addScaledVector(z, -n.dot(z)).normalize(), x = V().crossVectors(y, z); return new THREE.Matrix4().makeBasis(x, y, z); };
const _m = new THREE.Matrix4(), _x = V(), _y = V(), _z = V();
function orientar(b, inv0, w0, f, n, qPai) { // mão: dedos para f, palma para n (no espaço da arma)
  _z.copy(f).applyQuaternion(qPai).normalize(); _y.copy(n).applyQuaternion(qPai); _y.addScaledVector(_z, -_y.dot(_z)).normalize(); _x.crossVectors(_y, _z); _m.makeBasis(_x, _y, _z).multiply(inv0); _q.setFromRotationMatrix(_m).multiply(w0); b.parent.getWorldQuaternion(_p); b.quaternion.copy(_p.invert().multiply(_q)); b.updateMatrixWorld(true);
}
// curvas dos dedos: [base, meio, ponta]
const CURVA = { punho: { Index: [0.55, 0.75, 0.4], Middle: [1.15, 1.25, 0.8], Ring: [1.2, 1.3, 0.8], Pinky: [1.25, 1.3, 0.8] }, guarda: { Index: [0.75, 0.85, 0.55], Middle: [0.8, 0.9, 0.55], Ring: [0.85, 0.95, 0.6], Pinky: [0.9, 1, 0.6] } };
function prepararBracos(ossos, orig) {
  const L = {};
  for (const [s, nome] of [[1, 'Right'], [-1, 'Left']]) {
    const o0 = molde.o, f0 = o0[nome + 'HandMiddle1'].pw.clone().sub(o0[nome + 'Hand'].pw).normalize(), n0 = V(0, -1, 0);
    L[s] = { A: ossos[nome + 'Arm'], B: ossos[nome + 'ForeArm'], C: ossos[nome + 'Hand'], inv0: base3(f0, n0).invert(), w0: o0[nome + 'Hand'].w, p0: ossos[nome + 'Arm'].position.clone() };
    for (const k of ['Shoulder', 'Arm', 'ForeArm', 'Hand']) ossos[nome + k]?.quaternion.copy(o0[nome + k].q);
    const cv = CURVA[s === 1 ? 'punho' : 'guarda'], eixo = V().crossVectors(f0, n0).normalize();
    for (const d in cv) cv[d].forEach((an, i) => { const n = nome + 'Hand' + d + (i + 1), b = ossos[n]; if (!b) return; const ex = eixo.clone().applyQuaternion(o0[n].w.clone().invert()); b.quaternion.copy(o0[n].q).multiply(Q().setFromAxisAngle(ex, an)); });
    for (let i = 1; i <= 3; i++) { const n = nome + 'HandThumb' + i, b = ossos[n]; if (!b) continue; const iv = o0[n].w.clone().invert(), ex = V(-1, 0, 0).applyQuaternion(iv), e2 = eixo.clone().applyQuaternion(iv); const giro = (v) => o0[n].q.clone().multiply(Q().setFromAxisAngle(ex, v)).multiply(Q().setFromAxisAngle(e2, i === 1 ? 0.35 : 0.1)); (L[s].pol ??= []).push([b, giro(i === 1 ? 0.15 : 0.3), giro(i === 1 ? -0.4 : -0.3)]); }
  } return L;
}
// onde cada mão fica na arma: punho, dedos e palma
const PEGA_D = { p: V(0.02, -0.012, 0.075), f: V(-0.12, -0.32, -1), n: V(-1, 0.05, 0.05), polo: V(0.55, -1, 0.35) };
const pegaE = (id) => { const [x, y, z] = APOIO[id]; return id === 'pardal' ? { p: V(-0.045, y + 0.0, 0.065), f: V(0.32, -0.12, -1), n: V(1, 0.2, 0.1), polo: V(-0.6, -1, 0.35) } : { p: V(x - 0.072, y - 0.05, z + 0.05), f: V(0.95, 0.12, -0.62), n: V(-0.05, 1, 0.1), polo: V(-0.6, -1, 0.3) }; };
const _t = V(), _po = V(), _qa = Q();
function segurar(br, arma, id, soltaE, folga = 0.09) {
  arma.updateWorldMatrix(true, false); arma.getWorldQuaternion(_qa); const E = pegas[id] ??= pegaE(id);
  for (const [s, g] of [[1, PEGA_D], [-1, E]]) { _t.copy(g.p); if (s < 0 && soltaE) _t.add(soltaE); for (const [b, longa, curta] of br[s].pol) b.quaternion.copy(id === 'pardal' ? curta : longa); // polegar: em volta do cano ou ao longo da pistola
    _t.applyMatrix4(arma.matrixWorld); _po.copy(g.polo).applyQuaternion(_qa); alcancar(br[s], _t, folga); ik(br[s].A, br[s].B, br[s].C, _t, _po); orientar(br[s].C, br[s].inv0, br[s].w0, g.f, g.n, _qa); }
}
const pegas = {};
// se o alvo está longe, o ombro avança um pouco (até a folga)
function alcancar(b, alvo, folga) { b.A.position.copy(b.p0); b.A.updateMatrixWorld(true); posM(b.A, _a); posM(b.B, _b); posM(b.C, _c); const m = (_a.distanceTo(_b) + _b.distanceTo(_c)) * 0.94, d = _a.distanceTo(alvo); if (d <= m) return; _a.lerp(alvo, Math.min(folga, d - m) / d); b.A.position.copy(b.A.parent.worldToLocal(_a)); b.A.updateMatrixWorld(true); }

const matX = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 0.26, 0.18), transparent: true, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false });
matX.onBeforeCompile = (s) => { s.vertexShader = 'varying float bX;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{vec3 nX=normal;\n#ifdef USE_SKINNING\nnX=(bindMatrixInverse*(skinWeight.x*boneMatX+skinWeight.y*boneMatY+skinWeight.z*boneMatZ+skinWeight.w*boneMatW)*bindMatrix*vec4(nX,0.)).xyz;\n#endif\nbX=1.-abs(dot(normalize(normalMatrix*nX),normalize(-mvPosition.xyz)));}'); s.fragmentShader = 'varying float bX;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a=.08+.92*smoothstep(.45,.85,bX);\n#include <opaque_fragment>'); };
// linha vermelha em volta dos rivais: a mesma malha, um pouco inflada e virada do avesso
let mC; const contorno = (m) => { if (mC) return mC; m.geometry.computeBoundingBox(); const s = m.geometry.boundingBox.getSize(V()), k = Math.max(s.x, s.y, s.z) / 1.83; mC = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.05, 0.045), side: THREE.BackSide, fog: false }); mC.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>').replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed += normal * ${(k * 0.0055).toFixed(6)};`); }; return mC; };
export function criarOperador(a, corTime = 0) {
  preparar(); const raiz = new THREE.Group(), corpo = new THREE.Group(), giro = new THREE.Group(), modelo = clone(OPER.cena); raiz.add(corpo); corpo.rotation.y = Math.PI; corpo.add(giro); giro.add(modelo); raiz.scale.setScalar(a.forma.altura); raiz.rotation.order = 'YXZ';
  const ossos = {}, raiox = [], linhas = [], mU = uniforme(a, corTime), mV = matVisor(a.corHex), pecas = []; modelo.traverse((o) => { if (o.isBone) { const n = o.name.replace('mixamorig', ''); ossos[n] = o; const z = molde.o[n]; if (z) { o.quaternion.copy(z.q); o.position.copy(z.p); } } else if (o.isSkinnedMesh) pecas.push(o); });
  for (const m of pecas) if (/mesh/i.test(m.name)) m.geometry = corpoDe(a, m.geometry, m.name);
  for (const m of pecas) { m.material = /visor/i.test(m.name) ? mV : mU; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; const x = new THREE.SkinnedMesh(m.geometry, matX); x.bind(m.skeleton, m.bindMatrix); x.visible = false; x.frustumCulled = false; x.renderOrder = 5; m.parent.add(x); raiox.push(x); }
  if (corTime === 0xff4a3a) for (const m of pecas) { const c = new THREE.SkinnedMesh(m.geometry, contorno(m)); c.bind(m.skeleton, m.bindMatrix); c.frustumCulled = false; m.parent.add(c); linhas.push(c); }
  // prende o equipamento aos ossos na pose neutra
  corpo.rotation.y = 0; raiz.updateMatrixWorld(true); const k0 = molde.o.Head.pw.y; const M = matEq(), eq = equipamento(a), mE = {}; for (const o in eq) { const g = new THREE.Group(); for (const k in eq[o]) { const me = new THREE.Mesh(eq[o][k].geometria(), (mE[k] ??= k === 'luz' ? M.luz : iluminar(M[k].clone()))); me.castShadow = k !== 'luz'; me.receiveShadow = true; g.add(me); } if (!g.children.length) continue; if (o === 'Spine2') g.scale.set(1 + (a.forma.tronco || 0) * 0.85, 1, 1 + (a.forma.tronco || 0) * 0.75); corpo.add(g); g.updateMatrixWorld(true); ossos[OSSO[o] || o].attach(g); } corpo.rotation.y = Math.PI;
  const br = prepararBracos(ossos), mix = new THREE.AnimationMixer(modelo), ac = {}; for (const n in clipes) { ac[n] = mix.clipAction(clipes[n]); ac[n].play(); ac[n].setEffectiveWeight(n === 'Idle' ? 1 : 0); }
  const suporte = new THREE.Group(); corpo.add(suporte); let arma, idA, ult = performance.now(), giroA = 0, quadril = ossos.Hips.position.clone();
  const armar = (id, skin = null) => { if (id === idA) return; if (arma) suporte.remove(arma); idA = id; arma = criarArma(id, 0, skin, true); suporte.add(arma); };
  const pe = { Left: V(), Right: V() }, polo = V();
  const pose = (e, dtF) => { // e: anda 0..1, vx, vz, yaw, pitch, coice, agacha, baixa (arma abaixada)
    const ag = performance.now(), dt = dtF ?? Math.min(0.05, (ag - ult) / 1000); ult = ag; const v = Math.hypot(e.vx || 0, e.vz || 0), mo = e.morte || 0, agc = mo ? Math.sin(mo * Math.PI) * 0.7 : e.agacha || 0;
    const wR = THREE.MathUtils.smoothstep(v, 2.6, 4.6), wW = THREE.MathUtils.smoothstep(v, 0.15, 1.1) * (1 - wR); ac.Run.setEffectiveWeight(wR); ac.Walk.setEffectiveWeight(wW); ac.Idle.setEffectiveWeight(1 - wR - wW);
    // pernas seguem o deslocamento, tronco segue a mira
    let alvo = 0, re = 1; if (v > 0.4) { const f = -Math.sin(e.yaw) * e.vx - Math.cos(e.yaw) * e.vz, l = Math.cos(e.yaw) * e.vx - Math.sin(e.yaw) * e.vz; alvo = Math.atan2(-l, f); if (Math.abs(alvo) > 1.75) { alvo -= Math.sign(alvo) * Math.PI; re = -1; } } giroA += (alvo - giroA) * Math.min(1, dt * 9);
    ac.Run.timeScale = re * Math.max(0.5, v / 4.6); ac.Walk.timeScale = re * Math.max(0.5, v / 1.9); mix.update(dt); giro.rotation.y = giroA; ossos.Hips.position.y = quadril.y + (ossos.Hips.position.y - quadril.y); raiz.updateMatrixWorld(true);
    if (agc > 0.02) { for (const s of ['Left', 'Right']) posM(ossos[s + 'Foot'], pe[s]); ossos.Hips.parent.worldToLocal(posM(ossos.Hips, _a).add(_b.set(0, -agc * 0.42, 0))); ossos.Hips.position.copy(_a); ossos.Hips.updateMatrixWorld(true); for (const s of ['Left', 'Right']) { polo.set(s === 'Left' ? -0.35 : 0.35, 0.1, -1).applyQuaternion(corpo.getWorldQuaternion(_q)); const q = ossos[s + 'Foot'].getWorldQuaternion(Q()); ik(ossos[s + 'UpLeg'], ossos[s + 'Leg'], ossos[s + 'Foot'], pe[s], polo); ossos[s + 'Foot'].parent.getWorldQuaternion(_p); ossos[s + 'Foot'].quaternion.copy(_p.invert().multiply(q)); ossos[s + 'Foot'].updateMatrixWorld(true); } }
    const pist = idA === 'pardal', lad = pist ? 0.05 : -0.42, dir = _x.set(1, 0, 0).applyQuaternion(corpo.getWorldQuaternion(_q)).clone(), pit = e.pitch || 0; // torce o tronco e inclina com a mira
    for (const [n, k] of [['Spine', 0.33], ['Spine1', 0.33], ['Spine2', 0.34]]) { girarMundo(ossos[n], Q().setFromAxisAngle(EIXO_Y, (-giroA + lad) * k)); girarMundo(ossos[n], Q().setFromAxisAngle(dir, (pit * 0.7 - (0.1 + agc * 0.22)) * k)); }
    girarMundo(ossos.Neck, Q().setFromAxisAngle(EIXO_Y, -lad * 0.55)); girarMundo(ossos.Head, Q().setFromAxisAngle(EIXO_Y, -lad * 0.4)); girarMundo(ossos.Head, Q().setFromAxisAngle(dir, pit * 0.3 + 0.06));
    if (mo) { if (arma) arma.visible = false; for (const s of [1, -1]) for (const b of [br[s].A, br[s].B, br[s].C]) { const n = b.name.replace('mixamorig', ''); b.quaternion.slerp(molde.o[n].q, Math.min(1, dt * 7)); } return; }
    if (!arma) return; const o = corpo.worldToLocal(posM(ossos.RightArm, _a)), n = corpo.worldToLocal(posM(ossos.Neck, _b)), bx = e.baixa || 0, om = OMBRO[idA]; // apoia a coronha no ombro direito
    if (pist) { suporte.position.set(0.02, n.y - 0.005, n.z - 0.47 + e.coice * 0.03); arma.position.set(0, 0, 0); } else { suporte.position.set(o.x * 0.72, n.y - 0.06, o.z - 0.06 + (e.coice || 0) * 0.02); arma.position.set(0, -0.02, -om); }
    suporte.rotation.set(pit - bx * 0.62 + (e.coice || 0) * 0.04, bx * 0.5, bx * -0.1); if (bx) { suporte.position.y -= bx * 0.13; } segurar(br, arma, idA);
  };
  return { raiz, mats: { fosco: mU, metal: mE.pano ?? mU, todos: [mU, mV, ...Object.values(mE).filter((m) => m !== M.luz)] }, raiox, linhas, armar, pose, ossos, corpo, j: {} };
}
// ---------------------------------------------------------------- braços em primeira pessoa
export function criarBracos(a) {
  preparar(); if (!a.traje) a = { ...a, uni: { ...a.uni, pano: 0x1b1c1e, placa: 0x1e2022, escuro: 0x0e0f10 } }; const g = new THREE.Group(), m = clone(OPER.cena), ossos = {}; g.add(m); let malha; const fora = [];
  m.traverse((o) => { if (o.isBone) { const n = o.name.replace('mixamorig', ''), z = molde.o[n]; ossos[n] = o; if (z) { o.quaternion.copy(z.q); o.position.copy(z.p); } } else if (o.isSkinnedMesh) /mesh/i.test(o.name) ? (malha = o) : fora.push(o); }); for (const o of fora) o.removeFromParent();
  malha.geometry = molde.bracos.clone(); malha.geometry.setAttribute('position', corpoDe(a, OPER.cena.getObjectByName(malha.name).geometry, malha.name).attributes.position); malha.material = uniforme(a); malha.frustumCulled = false; const br = prepararBracos(ossos); const y = molde.o.RightArm.pw.y; m.position.set(0, -y, 0);
  return { g, segurar: (arma, id, solta) => { g.updateMatrixWorld(true); segurar(br, arma, id, solta, 0.4); } };
}

// ---------------------------------------------------------------- agentes do lobby
export const ARMA_AG = { brisa: 'vespa', brasa: 'jiboia', jaci: 'carcara', trovao: 'onca', nevoa: 'carcara', lince: 'gaviao' };
export function criarAgente(a, skinDe) {
  const id0 = ARMA_AG[a.id], o = criarOperador(a); o.armar(id0, skinDe?.(id0)); let foco = 0; const f0 = a.id.length + a.uni.pano % 7;
  o.raiz.userData.animar = (t, sel, dt) => { foco += ((sel ? 1 : 0) - foco) * Math.min(1, dt * 5); o.pose({ yaw: 0, vx: 0, vz: 0, pitch: Math.sin(t * 0.7 + f0) * 0.015, coice: 0, agacha: 0, baixa: 1 - foco * 0.12 }, dt); };
  o.raiz.userData.animar(0, false, f0 * 0.3); return o.raiz;
}
// ---------------------------------------------------------------- queda: o corpo tomba, fica no chão e some
export function tombar(e, dir) {
  const q = rnd(-0.5, 0.5), costas = !dir || dir.x * -Math.sin(e.yaw) + dir.z * -Math.cos(e.yaw) < 0.2 ? 1 : -1, chao = e.pos.y, y = G.pisoEm ? G.pisoEm(e.pos.x, e.pos.z, chao) : chao, z = e.raiz.scale.y; let vy = 0, alt = chao, k0 = 0;
  for (const l of e.linhas || []) l.visible = false; for (const m of e.mats.todos) m.emissive?.setScalar(0);
  G.efeitos.push({ t: 0, dur: 6, passo: (k, dt) => {
    k0 = Math.min(1, k0 + dt * 1.75); const s = k0 * k0 * (3 - 2 * k0); vy -= 18 * dt; alt = Math.max(y, alt + vy * dt); if (alt <= y) vy = 0; const some = Math.max(0, (k - 0.88) / 0.12);
    if (k0 < 1 || !e.parou) { e.vx = e.vz = 0; e.morte = s; e.pose(e, dt); if (k0 >= 1) e.parou = true; }
    e.raiz.rotation.set(-1.5 * s * costas, e.yaw + Math.PI + q * s, 0, 'YXZ'); e.raiz.position.set(e.pos.x, alt + (Math.sin(s * 1.5) * 0.17 - some * 0.6) * z, e.pos.z);
  }, fim: () => { G.cena.remove(e.raiz); for (const m of e.mats.todos) m.dispose(); } });
}
