// Armas: perfis recortados e chanfrados, com aço, polímero e madeira. Cano para -z, origem na empunhadura.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Lote, mat4 } from './lote.js';
import { TEX } from './recursos.js';
import { GLSL, unifEstampa } from './estampas.js';

const ACO = 0x4a4e53, NEGRO = 0x24272a, GRAFITE = 0x34383c, CLARO = 0x868b90, POLI = 0x272a2c, AREIA = 0x8d8066, OLIVA = 0x4c513e, NOGUEIRA = 0x74503a, LATAO = 0x8a6a36;
const cx = new Map(), rbox = (w, h, d, r) => { const k = [w, h, d, r].join(); if (!cx.has(k)) cx.set(k, new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.02, h / 2.02, d / 2.02))); return cx.get(k); };
const cilZ = new THREE.CylinderGeometry(1, 1, 1, 28).rotateX(Math.PI / 2), cilX = new THREE.CylinderGeometry(1, 1, 1, 20).rotateZ(Math.PI / 2), hex = new THREE.CylinderGeometry(1, 1, 1, 6).rotateZ(Math.PI / 2);
let mats; let pal = null, estamp = null;
const mEst = new Map();
// uso: quinas gastas (só os chanfros têm normal inclinada), riscos, óleo e poeira
const USO = `varying vec3 vPu,vNu;float uh(vec3 p){p=fract(p*vec3(.1031,.11369,.13787));p+=dot(p,p.yzx+19.19);return fract((p.x+p.y)*p.z);}float un(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(uh(i),uh(i+vec3(1,0,0)),f.x),mix(uh(i+vec3(0,1,0)),uh(i+vec3(1,1,0)),f.x),f.y),mix(mix(uh(i+vec3(0,0,1)),uh(i+vec3(1,0,1)),f.x),mix(uh(i+vec3(0,1,1)),uh(i+vec3(1,1,1)),f.x),f.y),f.z);}float gQ,gN;
void gastar(inout vec3 c,float metal){vec3 a=abs(normalize(vNu));float q=smoothstep(.97,.86,max(a.x,max(a.y,a.z)));gN=un(vPu*55.)*.6+un(vPu*190.)*.4;gQ=q*smoothstep(.56,.78,gN);float r=smoothstep(.8,.86,un(vec3(vPu.x*60.,vPu.y*620.+vPu.z*90.,vPu.z*34.)))*smoothstep(.5,.75,un(vPu*28.+5.));
 c*=.78+.44*un(vPu*24.);c=mix(c,metal>.5?vec3(.42,.41,.39):c*1.9+.02,gQ*(metal>.5?.45:.4));c=mix(c,metal>.5?vec3(.3,.29,.28):c*1.6+.012,r*.5);c=mix(c,vec3(.17,.145,.11),smoothstep(.55,.85,un(vPu*15.+3.))*.16);}\n`;
const usar = (m, metal, nome) => { m.onBeforeCompile = (h) => { h.vertexShader = 'varying vec3 vPu,vNu;\n' + h.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPu=position;vNu=normal;'); h.fragmentShader = USO + h.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n gastar(diffuseColor.rgb,${metal}.);`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor*(.7+.7*gN)-gQ*.2,.2,1.);'); }; m.customProgramCacheKey = () => 'uso' + nome; return m; };
function matEstampa(s) { // peças com estampa: um material por skin
  if (mEst.has(s)) return mEst.get(s); const t = TEX.arma, brilho = ['aurora', 'cosmo'].includes(s.tipo);
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughnessMap: t.roughnessMap, normalMap: t.normalMap, normalScale: new THREE.Vector2(0.25, 0.25), metalness: brilho ? 0.7 : 0.25, roughness: brilho ? 0.45 : 0.68, clearcoat: brilho ? 0.4 : 0.12, clearcoatRoughness: 0.4, envMapIntensity: 1.2 });
  const u = unifEstampa(s); m.onBeforeCompile = (h) => { Object.assign(h.uniforms, u); h.vertexShader = 'varying vec3 vPe,vNe,vPu,vNu;\n' + h.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPe=position;vNe=normal;vPu=position;vNu=normal;'); h.fragmentShader = 'varying vec3 vPe,vNe;\n' + USO + GLSL + h.fragmentShader.replace('#include <map_fragment>', 'vec4 es=estampa(vPe,vNe);es.rgb=mix(vec3(dot(es.rgb,vec3(.3,.59,.11))),es.rgb,.82)*.72;diffuseColor.rgb*=es.rgb;gastar(diffuseColor.rgb,1.);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=es.rgb*es.a*vColor.rgb;'); }; m.customProgramCacheKey = () => 'estampa'; mEst.set(s, m); return m;
}
function materiais() {
  if (mats) return mats; const t = TEX.arma, m = TEX.madeira, rel = new THREE.Vector2(0.35, 0.35);
  mats = {
    aco: usar(new THREE.MeshStandardMaterial({ vertexColors: true, map: t.map, roughnessMap: t.roughnessMap, normalMap: t.normalMap, normalScale: rel, metalness: 0.72, roughness: 0.66, envMapIntensity: 1.5 }), 1, 'aco'),
    poli: usar(new THREE.MeshStandardMaterial({ vertexColors: true, map: t.map, normalMap: t.normalMap, normalScale: new THREE.Vector2(1.3, 1.3), roughness: 0.82, metalness: 0.02 }), 0, 'poli'),
    mad: new THREE.MeshPhysicalMaterial({ vertexColors: true, map: m.map, roughness: 0.62, clearcoat: 0.12, clearcoatRoughness: 0.5 }),
    vidro: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.28, envMapIntensity: 1.6, depthWrite: false }),
    luz: new THREE.MeshBasicMaterial({ vertexColors: true }),
  }; mats.luz.color.setScalar(2.2); return mats;
}
class Peca {
  constructor() { this.l = {}; for (const k of ['aco', 'poli', 'mad', 'vidro', 'luz', 'est']) this.l[k] = new Lote(); }
  g(geo, m, cor, k) { const c = pal ? pal(cor, k) : cor; if (estamp && (c === estamp.c[0] || c === estamp.c[1]) && k !== 'luz' && k !== 'vidro') this.l.est.geo(geo, m, c === estamp.c[0] ? 0xffffff : 0xc4c4c4); else this.l[k].geo(geo, m, c); return this; }
  c(w, h, d, x, y, z, cor = NEGRO, k = 'aco', rx = 0, ry = 0, rz = 0, r = 0.0025) { return this.g(rbox(w, h, d, r), mat4(x, y, z, rx, ry, rz), cor, k); }
  z(r, len, x, y, z, cor = NEGRO, k = 'aco', r2 = r) { return this.g(r2 === r ? cilZ : new THREE.CylinderGeometry(r2 / r, 1, 1, 28).rotateX(-Math.PI / 2), mat4(x, y, z, 0, 0, 0, r, r, len), cor, k); }
  x(r, len, y, z, cor = CLARO, k = 'aco', x = 0) { return this.g(cilX, mat4(x, y, z, 0, 0, 0, len, r, r), cor, k); }
  h(r, len, y, z, cor = CLARO, x = 0) { return this.g(hex, mat4(x, y, z, 0, 0, 0, len, r, r), cor, 'aco'); }
  // recorte lateral [z, y] com espessura w
  p(pts, w, cor = NEGRO, k = 'aco', x = 0, ch = 0.003, furos = []) {
    const f = (l) => l.map(([z, y]) => new THREE.Vector2(-z, y)), s = new THREE.Shape(f(pts)); for (const q of furos) s.holes.push(new THREE.Path(f(q)));
    const b = Math.min(ch, w * 0.3), e = new THREE.ExtrudeGeometry(s, { depth: w - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 2 }); e.translate(0, 0, -(w - 2 * b) / 2); e.rotateY(Math.PI / 2); return this.g(e, mat4(x, 0, 0), cor, k);
  }
  tubo(re, ri, len, x, y, z, cor = NEGRO) { return this.g(new THREE.LatheGeometry([[ri, -0.5], [re, -0.5], [re, 0.5], [ri, 0.5], [ri, -0.5]].map(([a, b]) => new THREE.Vector2(a, b * len)), 28).rotateX(Math.PI / 2), mat4(x, y, z), cor, 'aco'); }
  trilho(z0, z1, y, w = 0.021, cor = NEGRO) { const n = Math.round(Math.abs(z1 - z0) / 0.0102), a = Math.min(z0, z1); this.c(w * 0.76, 0.006, Math.abs(z1 - z0), 0, y - 0.004, (z0 + z1) / 2, cor); for (let k = 0; k < n; k++) this.c(w, 0.0052, 0.0054, 0, y + 0.0005, a + (k + 0.5) * 0.0102, cor, 'aco', 0, 0, 0, 0.0012); return this; }
  pinos(l, w, cor = CLARO) { for (const [z, y, r = 0.0035] of l) this.x(r, w, y, z, cor); return this; }
  malhas(sombra = true) {
    const g = new THREE.Group(), M = materiais();
    for (const k in this.l) { const l = this.l[k]; if (!l.i.length) continue; const ge = l.geometria(), P = ge.attributes.position, N = ge.attributes.normal, U = ge.attributes.uv, esc = k === 'mad' ? 2.2 : 7; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.abs(N.getX(i)), b = Math.abs(N.getY(i)), c = Math.abs(N.getZ(i)); a >= b && a >= c ? U.setXY(i, y * esc, z * esc) : b >= c ? U.setXY(i, x * esc, z * esc) : U.setXY(i, x * esc, y * esc); } const m = new THREE.Mesh(ge, k === 'est' ? matEstampa(this.skin) : M[k]); m.castShadow = sombra && k !== 'vidro'; m.receiveShadow = sombra; g.add(m); }
    return g;
  }
}
const gatilho = (p, z, y) => { // guarda-mato e gatilho
  const e = []; for (let k = 0; k <= 10; k++) { const a = Math.PI + (k / 10) * Math.PI; e.push([z + Math.cos(a) * 0.03, y + Math.sin(a) * 0.027]); } const i = e.map(([a, b]) => [z + (a - z) * 0.86, y + (b - y) * 0.84]).reverse(); p.p([...e, [z + 0.03, y + 0.004], ...[[z + 0.0258, y + 0.004]], ...i, [z - 0.0258, y + 0.004], [z - 0.03, y + 0.004]], 0.011, NEGRO, 'aco', 0, 0.0015);
  p.p([[z + 0.006, y + 0.006], [z + 0.002, y - 0.006], [z - 0.004, y - 0.017], [z - 0.0005, y - 0.018], [z + 0.007, y - 0.006], [z + 0.013, y + 0.006]], 0.006, CLARO, 'aco', 0, 0.0012);
};
const punho = (p, cor = POLI, z = 0, y = 0, k = 'poli') => { p.p([[z - 0.02, y + 0.012], [z + 0.026, y + 0.012], [z + 0.034, y - 0.01], [z + 0.032, y - 0.03], [z + 0.05, y - 0.098], [z + 0.012, y - 0.108], [z - 0.006, y - 0.06], [z - 0.014, y - 0.03]], 0.031, cor, k, 0, 0.007); for (let q = 0; q < 7; q++) p.c(0.0325, 0.002, 0.026, 0, y - 0.03 - q * 0.009, z + 0.015 + q * 0.0032, cor, k, 0.28, 0, 0, 0.0009); };
const pontoVermelho = (p, z, y) => { // mira de ponto com o anel centrado em y
  p.c(0.026, 0.012, 0.052, 0, y - 0.035, z, GRAFITE).tubo(0.0215, 0.0178, 0.058, 0, y, z, NEGRO).tubo(0.023, 0.0178, 0.007, 0, y, z - 0.03, NEGRO).tubo(0.023, 0.0178, 0.007, 0, y, z + 0.03, NEGRO).c(0.014, 0.012, 0.03, 0, y - 0.0235, z, NEGRO).x(0.008, 0.014, y - 0.002, z - 0.006, GRAFITE, 'aco', 0.026).x(0.005, 0.02, y - 0.034, z + 0.012, CLARO, 'aco', 0.012); p.z(0.0178, 0.0015, 0, y, z - 0.026, 0x8fb4c8, 'vidro').z(0.0011, 0.001, 0, y, z - 0.024, 0xff2a1a, 'luz');
};
const freio = (p, z, y, r = 0.0125, len = 0.055) => { p.z(r, len, 0, y, z, NEGRO); for (let k = 0; k < 3; k++) p.c(r * 2.03, r * 0.8, 0.006, 0, y, z - len * 0.28 + k * len * 0.26, 0x0c0d0e, 'aco', 0, 0, 0, 0.001); p.z(r * 0.62, 0.002, 0, y, z - len / 2 - 0.0002, 0x050505); };

const FORMAS = {
  pardal: (p, m, s) => { // pistola 9 mm de armação de polímero
    s.p([[-0.158, 0.034], [-0.158, 0.056], [-0.15, 0.066], [0.03, 0.066], [0.036, 0.06], [0.036, 0.034]], 0.0265, ACO, 'aco', 0, 0.0035); for (let k = 0; k < 7; k++) for (const q of [-1, 1]) s.c(0.0016, 0.024, 0.0026, q * 0.0134, 0.05, 0.026 - k * 0.0058, 0x17181a, 'aco', 0.16, 0, 0, 0.0005); for (let k = 0; k < 4; k++) for (const q of [-1, 1]) s.c(0.0016, 0.02, 0.0026, q * 0.0134, 0.05, -0.132 - k * 0.0058, 0x17181a, 'aco', 0.16, 0, 0, 0.0005);
    s.c(0.003, 0.013, 0.034, 0.0125, 0.0565, -0.034, CLARO).c(0.014, 0.0028, 0.034, 0.006, 0.0655, -0.034, CLARO); s.p([[-0.15, 0.066], [-0.139, 0.066], [-0.141, 0.0742], [-0.146, 0.0742]], 0.004, NEGRO, 'aco', 0, 0.0008).z(0.0014, 0.001, 0, 0.0715, -0.1385, 0xf2f2ea, 'luz'); for (const q of [-1, 1]) s.c(0.0065, 0.0092, 0.009, q * 0.0062, 0.0702, 0.026, NEGRO, 'aco', 0, 0, 0, 0.001).z(0.0012, 0.001, q * 0.0062, 0.0715, 0.0309, 0xf2f2ea, 'luz');
    p.z(0.0072, 0.012, 0, 0.051, -0.161, CLARO).z(0.0048, 0.001, 0, 0.051, -0.1675, 0x050505).z(0.004, 0.02, 0, 0.0395, -0.152, CLARO);
    p.p([[-0.15, 0.016], [-0.15, 0.034], [0.04, 0.034], [0.05, 0.028], [0.034, 0.012], [0.036, -0.004], [0.058, -0.088], [0.012, -0.1], [-0.012, -0.022], [-0.024, 0.01], [-0.08, 0.012]], 0.0285, POLI, 'poli', 0, 0.006); gatilho(p, -0.045, 0.012); for (let k = 0; k < 9; k++) p.c(0.0302, 0.0022, 0.034, 0, -0.016 - k * 0.0082, 0.017 + k * 0.0023, 0x1b1c1e, 'poli', 0.26, 0, 0, 0.001);
    p.c(0.0215, 0.006, 0.05, 0, 0.013, -0.12, POLI, 'poli'); p.pinos([[0.004, 0.022, 0.002], [-0.03, 0.024, 0.0022]], 0.0296).c(0.0035, 0.006, 0.026, -0.0152, 0.03, -0.022, ACO); m.p([[-0.004, -0.09], [0.046, -0.076], [0.062, -0.088], [0.06, -0.1], [0.006, -0.113]], 0.029, NEGRO, 'poli', 0, 0.003).p([[-0.004, 0.0], [0.03, 0.006], [0.05, -0.08], [0.012, -0.09]], 0.02, ACO);
  },
  vespa: (p, m, s) => { // submetralhadora compacta
    p.p([[-0.21, 0.034], [-0.21, 0.084], [-0.2, 0.092], [0.09, 0.092], [0.1, 0.086], [0.1, 0.05], [0.09, 0.034]], 0.043, ACO, 'aco', 0, 0.006).p([[-0.12, 0.036], [0.095, 0.036], [0.095, 0.014], [0.036, 0.008], [-0.02, 0.008], [-0.06, 0.004], [-0.066, -0.028], [-0.112, -0.024]], 0.036, POLI, 'poli', 0, 0.004); punho(p, POLI, 0.004, 0.002); gatilho(p, -0.04, 0.008);
    p.p([[-0.33, 0.03], [-0.33, 0.07], [-0.316, 0.082], [-0.2, 0.084], [-0.2, 0.024], [-0.29, 0.02]], 0.042, POLI, 'poli', 0, 0.008); for (let k = 0; k < 4; k++) for (const q of [-1, 1]) p.c(0.002, 0.012, 0.016, q * 0.0208, 0.056, -0.225 - k * 0.026, 0x0e0f10, 'poli', 0, 0, 0, 0.0009);
    p.p([[-0.31, 0.022], [-0.262, 0.022], [-0.266, -0.05], [-0.282, -0.062], [-0.302, -0.05]], 0.026, POLI, 'poli', 0, 0.007).z(0.009, 0.05, 0, 0.06, -0.35, NEGRO).tubo(0.0165, 0.008, 0.13, 0, 0.06, -0.415, GRAFITE); for (let k = 0; k < 5; k++) p.tubo(0.0172, 0.012, 0.0035, 0, 0.06, -0.37 - k * 0.022, NEGRO); p.trilho(-0.2, 0.085, 0.0965); pontoVermelho(p, -0.045, 0.14);
    for (const q of [-1, 1]) p.c(0.005, 0.009, 0.17, q * 0.017, 0.062, 0.175, GRAFITE); p.p([[0.252, 0.082], [0.268, 0.08], [0.272, -0.012], [0.258, -0.016], [0.252, 0.02]], 0.034, POLI, 'poli', 0, 0.005); p.pinos([[0.075, 0.025], [-0.095, 0.022]], 0.0385);
    m.p([[-0.112, 0.0], [-0.07, 0.0], [-0.074, -0.08], [-0.088, -0.165], [-0.13, -0.158], [-0.116, -0.08]], 0.021, NEGRO, 'aco', 0, 0.003).p([[-0.086, -0.158], [-0.084, -0.17], [-0.134, -0.164], [-0.134, -0.15]], 0.025, POLI, 'poli'); s.c(0.0025, 0.013, 0.05, 0.0208, 0.07, -0.05, CLARO).x(0.0042, 0.03, 0.078, -0.16, CLARO, 'aco', -0.028).c(0.012, 0.012, 0.012, -0.044, 0.078, -0.16, NEGRO, 'poli', 0, 0, 0, 0.004);
  },
  carcara: (p, m, s) => { // fuzil 5,56 com guarda-mão trilhado
    p.p([[-0.155, 0.044], [-0.155, 0.088], [-0.148, 0.095], [0.085, 0.095], [0.094, 0.088], [0.1, 0.06], [0.086, 0.044]], 0.0365, GRAFITE, 'aco', 0, 0.005).p([[-0.15, 0.045], [0.095, 0.045], [0.104, 0.034], [0.088, 0.014], [0.03, 0.01], [-0.052, 0.008], [-0.058, -0.02], [-0.128, -0.014], [-0.132, 0.02]], 0.0335, GRAFITE, 'aco', 0, 0.004); punho(p, POLI, 0.03, 0.002); gatilho(p, -0.024, 0.012);
    p.p([[-0.43, 0.036], [-0.43, 0.08], [-0.422, 0.09], [-0.156, 0.092], [-0.156, 0.028], [-0.42, 0.03]], 0.043, NEGRO, 'aco', 0, 0.01); for (let k = 0; k < 6; k++) { for (const q of [-1, 1]) p.p([[-0.405 + k * 0.04, 0.054], [-0.398 + k * 0.04, 0.064], [-0.383 + k * 0.04, 0.064], [-0.376 + k * 0.04, 0.054], [-0.383 + k * 0.04, 0.046], [-0.398 + k * 0.04, 0.046]], 0.002, 0x08090a, 'aco', q * 0.0212, 0.0005); p.c(0.0436, 0.004, 0.018, 0, 0.0425, -0.39 + k * 0.04, 0x0b0c0d, 'aco', 0, 0, 0, 0.001); }
    p.trilho(-0.43, 0.085, 0.099).z(0.0088, 0.2, 0, 0.06, -0.5, ACO).z(0.0125, 0.03, 0, 0.06, -0.45, NEGRO); freio(p, -0.622, 0.06);
    p.p([[-0.36, 0.026], [-0.31, 0.026], [-0.325, -0.045], [-0.338, -0.054], [-0.355, -0.046]], 0.024, POLI, 'poli', 0, 0.007).z(0.0145, 0.11, 0, 0.058, 0.15, GRAFITE); // tubo e coronha
    p.p([[0.115, 0.03], [0.115, 0.078], [0.13, 0.086], [0.268, 0.086], [0.276, 0.078], [0.28, -0.036], [0.266, -0.042], [0.236, -0.01], [0.17, 0.026]], 0.034, POLI, 'poli', 0, 0.008, [[[0.19, 0.036], [0.245, 0.04], [0.25, 0.012], [0.236, 0.01]]]).c(0.036, 0.122, 0.012, 0, 0.022, 0.283, 0x141516, 'poli', 0, 0, 0, 0.005); for (let k = 0; k < 6; k++) p.c(0.0368, 0.003, 0.0122, 0, -0.02 + k * 0.016, 0.284, 0x0b0b0c, 'poli', 0, 0, 0, 0.001);
    pontoVermelho(p, -0.02, 0.1475 - 0.0005 + 0.015); p.c(0.02, 0.026, 0.044, 0, 0.114, -0.02, NEGRO); p.p([[-0.412, 0.1], [-0.392, 0.1], [-0.397, 0.128], [-0.407, 0.128]], 0.012, NEGRO); p.pinos([[0.08, 0.034, 0.004], [-0.115, 0.034, 0.004], [-0.01, 0.026, 0.0028], [0.018, 0.028, 0.0028]], 0.0355).c(0.004, 0.018, 0.012, 0.0185, 0.03, -0.045, ACO).x(0.0055, 0.004, 0.03, 0.045, CLARO, 'aco', -0.0185).c(0.003, 0.004, 0.018, -0.02, 0.032, 0.05, CLARO).c(0.012, 0.008, 0.02, 0.014, 0.088, 0.092, NEGRO); p.c(0.024, 0.024, 0.055, 0.031, 0.062, -0.38, NEGRO, 'poli', 0, 0, 0, 0.006).z(0.009, 0.003, 0.031, 0.062, -0.409, 0xbfd6e2, 'aco');
    m.p([[-0.124, 0.01], [-0.064, 0.01], [-0.066, -0.05], [-0.082, -0.125], [-0.1, -0.168], [-0.156, -0.152], [-0.138, -0.1], [-0.126, -0.045]], 0.0225, GRAFITE, 'aco', 0, 0.003).p([[-0.098, -0.162], [-0.094, -0.176], [-0.162, -0.158], [-0.158, -0.144]], 0.0265, NEGRO, 'poli'); for (const [z, y] of [[-0.099, -0.05], [-0.108, -0.09], [-0.12, -0.13]]) m.c(0.0238, 0.004, 0.042, 0, y, z, NEGRO, 'aco', -0.26 - (y + 0.05) * -2); s.c(0.002, 0.0125, 0.055, 0.0182, 0.07, -0.05, CLARO).c(0.005, 0.005, 0.06, 0.0185, 0.0615, -0.05, NEGRO).c(0.036, 0.007, 0.013, 0, 0.0935, 0.094, NEGRO);
  },
  jiboia: (p, m, s) => { // escopeta de repetição
    p.p([[-0.17, 0.0], [-0.17, 0.066], [-0.15, 0.078], [0.03, 0.078], [0.062, 0.056], [0.066, 0.02], [0.05, 0.0]], 0.038, ACO, 'aco', 0, 0.007); gatilho(p, -0.022, 0.0); p.z(0.0118, 0.5, 0, 0.0575, -0.41, GRAFITE).z(0.0128, 0.4, 0, 0.0255, -0.37, NEGRO).z(0.0145, 0.022, 0, 0.0255, -0.578, ACO).p([[-0.56, 0.012], [-0.545, 0.012], [-0.545, 0.071], [-0.56, 0.071]], 0.018, NEGRO).z(0.009, 0.002, 0, 0.0575, -0.6612, 0x050505).z(0.0034, 0.01, 0, 0.0755, -0.645, LATAO);
    p.trilho(-0.15, 0.02, 0.0825); p.p([[-0.008, 0.083], [0.008, 0.083], [0.006, 0.097], [-0.006, 0.097]], 0.022, NEGRO, 'aco', 0, 0.002, [[[-0.0001, 0.086], [0.0001, 0.086], [0.0001, 0.0865]]]);
    p.p([[0.045, 0.054], [0.09, 0.042], [0.29, 0.03], [0.312, 0.026], [0.316, -0.098], [0.3, -0.102], [0.15, -0.046], [0.1, -0.052], [0.075, -0.074], [0.05, -0.07], [0.034, -0.03], [0.04, 0.002]], 0.037, NOGUEIRA, 'mad', 0, 0.012).p([[0.312, 0.028], [0.33, 0.024], [0.333, -0.1], [0.316, -0.1]], 0.037, 0x1a1a1b, 'poli', 0, 0.005);
    for (let k = 0; k < 5; k++) p.g(new THREE.CylinderGeometry(0.0095, 0.0095, 0.044, 18), mat4(-0.029, 0.046, -0.135 + k * 0.0215), 0x7c2a22, 'poli').g(new THREE.CylinderGeometry(0.0099, 0.0099, 0.012, 18), mat4(-0.029, 0.021, -0.135 + k * 0.0215), LATAO, 'aco'); p.c(0.006, 0.03, 0.12, -0.021, 0.04, -0.09, NEGRO, 'poli'); p.pinos([[0.02, 0.014], [-0.13, 0.012]], 0.04);
    s.p([[-0.42, 0.006], [-0.42, 0.042], [-0.41, 0.048], [-0.25, 0.048], [-0.24, 0.04], [-0.24, 0.006], [-0.255, -0.004], [-0.405, -0.004]], 0.047, NOGUEIRA, 'mad', 0, 0.013); for (let k = 0; k < 9; k++) s.c(0.0478, 0.03, 0.004, 0, 0.02, -0.395 + k * 0.0162, 0x5e4632, 'mad', 0, 0, 0, 0.0018); s.c(0.0025, 0.022, 0.075, 0.0186, 0.052, -0.08, CLARO);
  },
  gaviao: (p, m, s) => { // fuzil de ferrolho com luneta
    p.p([[-0.4, 0.012], [-0.4, 0.044], [-0.38, 0.05], [0.07, 0.05], [0.1, 0.044], [0.17, 0.04], [0.19, 0.064], [0.29, 0.066], [0.31, 0.056], [0.316, -0.07], [0.3, -0.076], [0.236, -0.058], [0.15, -0.028], [0.11, -0.034], [0.108, -0.09], [0.064, -0.098], [0.046, -0.03], [0.03, -0.004], [-0.1, -0.008], [-0.2, 0.002]], 0.047, AREIA, 'poli', 0, 0.011, [[[0.17, 0.012], [0.225, 0.018], [0.24, -0.026], [0.21, -0.026]]]).c(0.044, 0.135, 0.018, 0, -0.005, 0.322, 0x161718, 'poli', 0, 0, 0, 0.007).c(0.034, 0.014, 0.1, 0, 0.076, 0.235, NEGRO, 'poli', 0, 0, 0, 0.006); gatilho(p, 0.0, -0.004);
    p.z(0.0165, 0.28, 0, 0.058, -0.05, GRAFITE).z(0.0142, 0.6, 0, 0.058, -0.47, NEGRO, 'aco', 0.0115); for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283; p.c(0.0024, 0.0024, 0.34, Math.cos(a) * 0.0128, 0.058 + Math.sin(a) * 0.0128, -0.52, 0x101112, 'aco', 0, 0, a, 0.0008); } p.c(0.036, 0.024, 0.07, 0, 0.058, -0.795, NEGRO, 'aco', 0, 0, 0, 0.005); for (let k = 0; k < 3; k++) p.c(0.037, 0.014, 0.009, 0, 0.058, -0.816 + k * 0.02, 0x070808, 'aco', 0, 0, 0, 0.002); p.z(0.0068, 0.002, 0, 0.058, -0.8305, 0x050505);
    p.trilho(-0.16, 0.05, 0.081); const y = 0.125; p.z(0.0152, 0.24, 0, y, -0.05, NEGRO).z(0.026, 0.085, 0, y, -0.205, NEGRO, 'aco', 0.0275).z(0.0152, 0.03, 0, y, -0.155, NEGRO, 'aco', 0.026).z(0.021, 0.07, 0, y, 0.085, NEGRO).z(0.0225, 0.018, 0, y, 0.108, 0x101112, 'poli').z(0.0245, 0.002, 0, y, -0.2475, 0x35556e, 'aco').z(0.018, 0.002, 0, y, 0.12, 0x223a4c, 'aco'); p.g(new THREE.CylinderGeometry(0.0115, 0.0125, 0.022, 20), mat4(0, y + 0.024, -0.045), NEGRO, 'aco').x(0.0115, 0.022, y, -0.045, NEGRO, 'aco', 0.024); for (const z of [-0.11, 0.02]) p.c(0.03, 0.03, 0.02, 0, y - 0.022, z, GRAFITE).tubo(0.0195, 0.015, 0.02, 0, y, z, GRAFITE);
    for (const q of [-1, 1]) p.g(new THREE.CylinderGeometry(0.0055, 0.0045, 0.22, 12), mat4(q * 0.018, 0.0, -0.27, 1.38, 0, q * 0.05), NEGRO, 'aco'); p.c(0.034, 0.018, 0.03, 0, 0.006, -0.37, NEGRO);
    m.p([[-0.11, 0.0], [-0.03, 0.0], [-0.034, -0.052], [-0.112, -0.046]], 0.03, GRAFITE, 'aco', 0, 0.004); s.z(0.0088, 0.1, 0, 0.062, 0.115, CLARO).g(new THREE.CylinderGeometry(0.0046, 0.0052, 0.052, 12), mat4(0.03, 0.046, 0.098, 0, 0, 1.05), CLARO, 'aco').g(new THREE.SphereGeometry(0.0105, 20, 14), mat4(0.054, 0.032, 0.098), NEGRO, 'poli');
  },
  onca: (p, m, s) => { // metralhadora leve de fita
    p.p([[-0.2, 0.004], [-0.2, 0.07], [0.1, 0.07], [0.118, 0.058], [0.118, 0.01], [0.1, 0.0]], 0.052, OLIVA, 'aco', 0, 0.006).p([[-0.17, 0.07], [-0.165, 0.1], [0.07, 0.102], [0.1, 0.09], [0.104, 0.07]], 0.05, NEGRO, 'aco', 0, 0.006); punho(p, POLI, 0.05, -0.004); gatilho(p, 0.0, 0.0);
    p.z(0.0135, 0.42, 0, 0.056, -0.41, GRAFITE).z(0.0095, 0.24, 0, 0.022, -0.32, NEGRO).p([[-0.44, 0.008], [-0.42, 0.008], [-0.42, 0.074], [-0.44, 0.074]], 0.026, NEGRO); for (let k = 0; k < 9; k++) p.c(0.036, 0.004, 0.011, 0, 0.078, -0.23 - k * 0.021, NEGRO, 'aco'), p.tubo(0.0155, 0.013, 0.004, 0, 0.056, -0.23 - k * 0.021, NEGRO); p.c(0.032, 0.003, 0.2, 0, 0.081, -0.315, NEGRO); freio(p, -0.645, 0.056, 0.0155, 0.07);
    p.p([[-0.36, -0.008], [-0.36, 0.034], [-0.205, 0.036], [-0.205, -0.014], [-0.33, -0.022]], 0.048, POLI, 'poli', 0, 0.01); for (const q of [-1, 1]) p.g(new THREE.CylinderGeometry(0.006, 0.005, 0.25, 12), mat4(q * 0.022, -0.012, -0.34, 1.45, 0, q * 0.06), NEGRO, 'aco');
    p.p([[0.112, 0.062], [0.29, 0.06], [0.31, 0.052], [0.316, -0.062], [0.3, -0.068], [0.25, -0.02], [0.13, 0.008]], 0.038, POLI, 'poli', 0, 0.009).c(0.04, 0.122, 0.014, 0, -0.005, 0.318, 0x141516, 'poli', 0, 0, 0, 0.005).trilho(-0.15, 0.07, 0.106); pontoVermelho(p, -0.03, 0.16); p.c(0.02, 0.02, 0.05, 0, 0.115, -0.03, NEGRO).c(0.012, 0.012, 0.1, 0, 0.112, -0.24, NEGRO).c(0.01, 0.034, 0.01, 0, 0.096, -0.2, NEGRO).c(0.01, 0.034, 0.01, 0, 0.096, -0.28, NEGRO); p.pinos([[0.09, 0.02], [-0.17, 0.02], [0.03, 0.03, 0.003]], 0.055);
    m.c(0.085, 0.105, 0.125, -0.02, -0.055, -0.09, OLIVA, 'poli', 0, 0, 0, 0.008).c(0.088, 0.012, 0.128, -0.02, -0.012, -0.09, POLI, 'poli', 0, 0, 0, 0.004); for (let k = 0; k < 7; k++) { const a = k / 6, x = -0.062 + a * 0.034, y = -0.004 + Math.sin(a * 1.5) * 0.074; m.z(0.0052, 0.05, x, y, -0.09, LATAO).z(0.0036, 0.016, x, y, -0.122, 0x9a5a3a, 'aco', 0.0012); } s.c(0.003, 0.014, 0.05, 0.026, 0.05, -0.06, CLARO).x(0.005, 0.03, 0.05, 0.0, CLARO, 'aco', 0.036);
  },
};
export const BOCA = { pardal: -0.17, vespa: -0.485, carcara: -0.655, jiboia: -0.665, gaviao: -0.835, onca: -0.685 };
// mão esquerda: [x, y, z] do centro da palma, e se envolve por baixo (guarda-mão) ou de lado (pistola)
export const APOIO = { pardal: [-0.012, -0.045, -0.002], vespa: [0, -0.012, -0.284], carcara: [0, 0.008, -0.285], jiboia: [0, -0.006, -0.33], gaviao: [0, 0.0, -0.24], onca: [0, -0.022, -0.27] };
export const OMBRO = { pardal: null, vespa: 0.27, carcara: 0.285, jiboia: 0.33, gaviao: 0.325, onca: 0.32 }; // fim da coronha

const escuro = (c) => { const h = {}; new THREE.Color(c).getHSL(h); return h.l < 0.055; };
export function criarArma(id, corAc = 0, skin = null, simples = false) {
  const p = new Peca(), m = simples ? p : new Peca(), s = simples ? p : new Peca();
  if (skin?.c) { const [a, b, c, d] = skin.c; pal = (x, k) => (k === 'luz' || k === 'vidro' || escuro(x) && k === 'aco' && x < 0x181818 ? x : x === LATAO ? d : x === CLARO ? d : x === NEGRO ? c : x === ACO || x === POLI ? b : x < 0x181818 ? x : a); }
  if (skin?.tipo) { estamp = skin; for (const x of [p, m, s]) x.skin = skin; }
  FORMAS[id](p, m, s, corAc); pal = estamp = null; if (simples) return p.malhas();
  const g = new THREE.Group(), pente = m.malhas(), ferrolho = s.malhas(); g.add(p.malhas(), pente, ferrolho); g.userData = { pente, ferrolho, boca: BOCA[id] }; return g;
}
