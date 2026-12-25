// A vila: céu, mar, casario, igreja, praça e calçadão.
import * as THREE from 'three';
import { G, V, rnd } from './estado.js';
import { colisor } from './fisica.js';
import { TEX } from './recursos.js';
import { texturaFolha, texturaMato } from './texturas.js';
import { Lote, mat4 } from './lote.js';

export const SOL = V(-0.52, 0.44, -0.73).normalize();
const tempo = { value: 0 };

const GLSL_CEU = /* glsl */`
  uniform vec3 uSol; uniform float uDisco;
  float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
  float fb(vec2 p){float r=0.,a=.5;for(int i=0;i<5;i++){r+=a*vn(p);p=p*2.03+vec2(7.1,3.7);a*=.5;}return r;}
  vec3 ceuBase(vec3 d){
    float y=max(d.y,0.), s=max(dot(d,uSol),0.);
    vec3 c=mix(vec3(.92,.88,.80),vec3(.66,.80,.88),smoothstep(0.,.13,y));
    c=mix(c,vec3(.30,.58,.82),smoothstep(.07,.42,y));
    c=mix(c,vec3(.12,.36,.70),smoothstep(.35,1.,y));
    c+=vec3(1.,.74,.46)*pow(s,5.)*.24+vec3(1.,.84,.6)*pow(s,40.)*.7;
    return c;
  }`;

function ceu() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSol: { value: SOL }, uDisco: { value: 1 }, uT: tempo },
    vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: GLSL_CEU + /* glsl */`
      varying vec3 vD; uniform float uT;
      void main(){
        vec3 d=normalize(vD); vec3 c=ceuBase(d); float s=max(dot(d,uSol),0.);
        if(d.y>.015){
          vec2 p=d.xz/(d.y+.16)*1.15+uT*.004;
          float n=fb(p*vec2(1.,1.7)), m=smoothstep(.52,.66,n), l=fb(p*vec2(1.,1.7)+uSol.xz*.16);
          vec3 luz=mix(vec3(.78,.84,.92),vec3(1.4,1.32,1.2),clamp((n-l)*4.+.45,0.,1.));
          luz=mix(luz,vec3(.70,.76,.86),smoothstep(.62,.92,n)*.6);
          c=mix(c,luz+vec3(1.,.7,.45)*pow(s,8.)*.45,m*smoothstep(.015,.14,d.y)*.88);
        }
        c+=uDisco*vec3(1.,.82,.55)*smoothstep(.9992,.99965,dot(d,uSol))*18.;
        gl_FragColor=vec4(c,1.);
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
  m.scale.setScalar(500); m.frustumCulled = false; m.renderOrder = -10;
  return m;
}

function mar() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uSol: { value: SOL }, uDisco: { value: 0 }, uT: tempo },
    vertexShader: 'varying vec3 vP;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: GLSL_CEU + /* glsl */`
      varying vec3 vP; uniform float uT;
      float onda(vec2 p){return vn(p*.35+vec2(uT*.35,uT*.22))*.9+vn(p*.9-vec2(uT*.5,-uT*.3))*.42+vn(p*2.6+vec2(uT*.9,0.))*.16;}
      void main(){
        vec3 v=cameraPosition-vP; float dist=length(v); v/=dist;
        vec2 p=vP.xz; float e=.12+dist*.004, a=onda(p);
        float k=.55/(1.+dist*.012);
        vec3 n=normalize(vec3((a-onda(p+vec2(e,0.)))/e*k,1.,(a-onda(p+vec2(0.,e)))/e*k));
        vec3 r=reflect(-v,n); r.y=abs(r.y);
        float f=.03+.97*pow(1.-max(dot(n,v),0.),5.);
        vec3 fundo=mix(vec3(.01,.17,.24),vec3(.06,.42,.46),smoothstep(.5,1.25,a)*.6);
        vec3 c=mix(fundo,ceuBase(r),clamp(f,0.,.85));
        c+=vec3(1.,.70,.40)*pow(max(dot(r,uSol),0.),260.)*14.;
        float beira=-34.-vP.z; // espuma perto da mureta
        float es=smoothstep(.62,.8,vn(p*1.3+uT*.4)+.55*exp(-beira*.35)+.18*sin(beira*1.1+uT*1.2)*exp(-beira*.12));
        c=mix(c,vec3(.85,.87,.87),es*exp(-beira*.09)*.75);
        c=mix(c,ceuBase(normalize(vec3(-v.x,.012,-v.z))),1.-exp(-pow(dist*.0042,2.)));
        gl_FragColor=vec4(c,1.);
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1000, 700).rotateX(-Math.PI / 2), mat);
  m.position.set(0, -2.2, -384);
  return m;
}

function balanco(mat, forca, cond) { // vento no vertex shader
  mat.onBeforeCompile = (s) => {
    s.uniforms.uT = tempo;
    s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float w=${cond}; transformed.x+=sin(uT*1.7+position.z*.6+position.y)*w*${forca}; transformed.z+=cos(uT*2.1+position.x*.7)*w*${forca}; transformed.y+=sin(uT*2.6+position.x)*w*${forca}*.5;`);
  };
  return mat;
}

// sujeira perto do chão e variação grande de tom, para o ladrilho da textura não se repetir à vista
function sujeira(mat) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = 'varying vec3 vMu;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vMu=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = 'varying vec3 vMu;float hs(vec3 p){p=fract(p*vec3(.1031,.11369,.13787));p+=dot(p,p.yzx+19.19);return fract((p.x+p.y)*p.z);}float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float g1=ns(vMu*.33), g2=ns(vMu*vec3(1.7,.45,1.7)), alt=vMu.y>1.99&&vMu.z>15.9?vMu.y-2.:vMu.y; diffuseColor.rgb*=.92+.14*smoothstep(.3,.7,g1); diffuseColor.rgb*=mix(vec3(1.),vec3(.70,.66,.68),(1.-smoothstep(.0,.5+g2*.7,alt))*step(.02,alt)*.7); diffuseColor.rgb*=mix(1.,1.06,smoothstep(2.,9.,alt));`);
  }; mat.customProgramCacheKey = () => 'sujeira'; return mat;
}

export function criarCenario(renderer, q) {
  const cena = new THREE.Scene();
  cena.fog = new THREE.FogExp2(0xbcd4de, 0.0062);
  const P = (t, o = {}, nf = 1) => sujeira(new THREE.MeshStandardMaterial({ ...TEX[t], normalScale: new THREE.Vector2(nf, nf), vertexColors: true, roughness: 1, ...o }));
  const liso = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, ...o });
  const L = {
    reboco: new Lote(P('reboco'), 4), pedra: new Lote(P('pedra'), 3.2), calcada: new Lote(P('calcada'), 4.2), tijolo: new Lote(P('tijolo'), 4),
    telha: new Lote(P('telha'), 2), madeira: new Lote(P('madeira'), 1.4), cantaria: new Lote(P('cantaria'), 2.4), concreto: new Lote(P('concreto'), 3), chapa: new Lote(P('chapa', { metalness: 0.25 }), 1.6),
    azulejo: new Lote(P('concreto'), 1.6), liso: new Lote(P('concreto', {}, 0.6), 2), metal: new Lote(liso({ metalness: 0.7, roughness: 0.5 })),
    vidro: new Lote(liso({ metalness: 0.9, roughness: 0.08, envMapIntensity: 1.5 })), planta: new Lote(liso({ roughness: 1 })), mato: new Lote(balanco(new THREE.MeshStandardMaterial({ map: texturaMato(), alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true, roughness: 0.75 }), 0.04, 'uv.y')),
    luz: new Lote(new THREE.MeshBasicMaterial({ vertexColors: true })),
    folha: new Lote(balanco(new THREE.MeshStandardMaterial({ map: texturaFolha(), alphaTest: 0.35, side: THREE.DoubleSide, vertexColors: true, roughness: 0.6 }), 0.16, 'uv.x*uv.x')),
    pano: new Lote(balanco(new THREE.MeshStandardMaterial({ map: TEX.tecido.map, normalMap: TEX.tecido.normalMap, side: THREE.DoubleSide, vertexColors: true, roughness: 0.95 }), 0.05, 'uv.y')),
  };
  L.luz.mat.color.setScalar(2.4);

  // ---- oclusão falsa: sombra suave ao redor da base das coisas ----
  const ao = { p: [], c: [], i: [] };
  const contato = (x0, z0, x1, z1, y = 0, r = 1.1, a = 0.5) => {
    const o = ao.p.length / 3, h = y + 0.012;
    for (const [d, al] of [[0, a], [r * 0.35, a * 0.42], [r, 0]])
      for (const [x, z] of [[x0 - d, z0 - d], [x1 + d, z0 - d], [x1 + d, z1 + d], [x0 - d, z1 + d]]) { ao.p.push(x, h, z); ao.c.push(0.09, 0.05, 0.07, al); }
    for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, a0 = o + k * 4 + i, b0 = o + k * 4 + j;
      ao.i.push(a0, b0 + 4, b0, a0, a0 + 4, b0 + 4);
    }
  };

  // caixa sólida com colisão
  const solido = (l, x, y, z, w, h, d, c, sombra = true) => {
    L[l].caixa(x, y + h / 2, z, w, h, d, c); colisor(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2);
    if (sombra) contato(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y, Math.min(1.1, h * 0.7));
  };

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
  let semente = 7;
  const sr = () => ((semente = (semente * 16807) % 2147483647) / 2147483647); // casario sempre igual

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
  const ico = new THREE.IcosahedronGeometry(1, 1), ico0 = new THREE.IcosahedronGeometry(1, 0);
  const folhas = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), VERDES = [0xb8d68a, 0x94c07a, 0xd2dc90];
  const tufo = (x, y, z, r, n) => { for (let k = 0; k < n; k++) { const a = sr() * 6.28, d = Math.sqrt(sr()) * r, t = r * (0.95 + sr() * 0.6), o = L.mato.n.length; L.mato.geo(folhas, mat4(x + Math.cos(a) * d, y - r * 0.35, z + Math.sin(a) * d, (sr() - 0.5) * 0.7, sr() * 6.28, (sr() - 0.5) * 0.7, t * 1.1, t, t), VERDES[k % 3]); for (let q2 = o; q2 < L.mato.n.length; q2 += 3) { L.mato.n[q2] = Math.cos(a) * 0.45; L.mato.n[q2 + 1] = 0.85; L.mato.n[q2 + 2] = Math.sin(a) * 0.45; } } };
  const flor = (x, y, z) => tufo(x, y, z, 0.16, 3);
  const arbusto = (x, y, z, r) => tufo(x, y, z, r, 13);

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

  // ---- objetos da praça ----
  const caixote = (x, z, t = 1.1, y = 0, c = 0xffffff) => {
    solido('madeira', x, y, z, t, t, t, c, !y);
    for (const s of [-1, 1]) { L.madeira.caixa(x, y + t / 2 + s * t * 0.45, z, t + 0.07, t * 0.1, t + 0.07, 0xb5a48c); for (const r of [-1, 1]) L.madeira.caixa(x + s * t * 0.46, y + t / 2, z + r * t * 0.46, t * 0.13, t, t * 0.13, 0xb5a48c); }
  };
  const barril = (x, z) => { const c = [0x4f93a8, 0xd0644a, 0xe0b050][(sr() * 3) | 0]; L.chapa.geo(new THREE.CylinderGeometry(0.4, 0.4, 1.13, 28), mat4(x, 0.565, z), c); for (const h of [0.03, 0.4, 0.76, 1.12]) L.chapa.geo(new THREE.TorusGeometry(0.4, 0.024, 8, 32).rotateX(Math.PI / 2), mat4(x, h, z), c); L.metal.geo(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 12), mat4(x + 0.22, 1.145, z), 0x2a2c2e); colisor(x - 0.42, 0, z - 0.42, x + 0.42, 1.15, z + 0.42); contato(x - 0.35, z - 0.35, x + 0.35, z + 0.35, 0, 0.6); };
  const canteiro = (x, z, w, d) => { solido('concreto', x, 0, z, w, 0.8, d, 0xffffff); L.concreto.caixa(x, 0.84, z, w + 0.12, 0.1, d + 0.12, 0xe8e4dc); L.liso.caixa(x, 0.87, z, w - 0.2, 0.08, d - 0.2, 0x4a3c30); for (let k = 0; k < Math.max(w, d) / 0.9; k++) arbusto(x + (w > d ? -w / 2 + 0.5 + k * 0.9 : 0), 1, z + (w > d ? 0 : -d / 2 + 0.5 + k * 0.9), 0.55); G.colisores.at(-1).y1 = 1.35; };
  const banco = (x, z) => { L.madeira.caixa(x, 0.48, z, 2, 0.09, 0.55, 0xbfa888); L.madeira.caixa(x, 0.85, z + 0.27, 2, 0.4, 0.07, 0xbfa888); for (const s of [-1, 1]) L.metal.caixa(x + s * 0.8, 0.24, z, 0.08, 0.48, 0.5, 0x22282c); colisor(x - 1, 0, z - 0.28, x + 1, 1, z + 0.32); };
  const barraca = (x, z, c) => {
    for (const a of [-1, 1]) for (const b of [-1, 1]) L.madeira.caixa(x + a * 1.9, 1.3, z + b * 1.1, 0.12, 2.6, 0.12, 0xa8957c);
    solido('madeira', x, 0, z, 3.6, 1.05, 1.5, 0xcbbda6);
    const N = 6; for (const lz of [1, -1]) for (let k = 0; k < N; k++) for (let i = 0; i < 4; i++) { const f = (a, b) => { const u = a / N, v = b / 4; return V(x - 2.1 + u * 4.2, 3.02 - v * 0.5 - Math.sin(u * Math.PI) * 0.1 - Math.sin(v * Math.PI) * 0.07, z + lz * v * 1.5); }, q2 = [f(k, i), f(k, i + 1), f(k + 1, i + 1), f(k + 1, i)]; L.pano.poli(lz > 0 ? q2 : q2.reverse(), c); }
    for (const lz of [1, -1]) L.pano.poli([V(x - 2.1, 2.24, z + lz * 1.5), V(x + 2.1, 2.24, z + lz * 1.5), V(x + 2.1, 2.52, z + lz * 1.5), V(x - 2.1, 2.52, z + lz * 1.5)], c);
    for (const [a, w, h] of [[-1.2, 0.8, 0.42], [-0.25, 0.7, 0.3], [0.95, 1.1, 0.5]]) { L.madeira.caixa(x + a, 1.05 + h / 2, z, w, h, 0.8, 0xb5a48c); L.madeira.caixa(x + a, 1.05 + h, z, w + 0.05, 0.05, 0.85, 0x9a8a74); }
  };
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

  // palmeiras
  const palmeira = (x, z, h, y = 0, inc = 0.12) => {
    const a = sr() * 6.28, topo = V(x + Math.cos(a) * h * inc, y + h, z + Math.sin(a) * h * inc);
    const curva = new THREE.QuadraticBezierCurve3(V(x, y - 0.1, z), V(x, y + h * 0.55, z), topo);
    for (let k = 0; k < 14; k++) { const p = curva.getPoint(k / 14), q2 = curva.getPoint((k + 1) / 14), r = 0.24 - k * 0.0085, o = new THREE.Object3D(); o.position.copy(p).add(q2).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), q2.clone().sub(p).normalize()); o.updateMatrix(); L.madeira.geo(new THREE.CylinderGeometry(r * 1.12, r * 0.9, p.distanceTo(q2) * 1.05, 9), o.matrix, k % 2 ? 0x94775b : 0xa98a68); }
    const nf = 13;
    for (let f = 0; f < nf; f++) {
      const g = (f / nf) * 6.283 + sr() * 0.3, el = 0.75 - (f % 3) * 0.42, comp = 3.1 + sr() * 0.8, S = 7, dx = Math.cos(g), dz = Math.sin(g), pos = [], uv = [], idx = [], nor = [];
      let px = 0, py = 0;
      for (let k = 0; k <= S; k++) {
        const t = k / S, an = el - t * 1.75; if (k) { px += Math.cos(an) * comp / S; py += Math.sin(an) * comp / S; }
        for (const s of [-1, 1]) { pos.push(topo.x + dx * px - dz * s * 0.5, topo.y + py - 0.14, topo.z + dz * px + dx * s * 0.5); uv.push(t, s * 0.5 + 0.5); nor.push(-Math.sin(an) * dx * 0.5, 1, -Math.sin(an) * dz * 0.5); }
        if (k < S) { const b = k * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
      }
      const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); ge.setIndex(idx);
      L.folha.geo(ge, mat4(), 0xffffff);
    }
    for (let k = 0; k < 5; k++) L.liso.geo(ico, mat4(topo.x + Math.cos(k * 1.3) * 0.26, topo.y - 0.28, topo.z + Math.sin(k * 1.3) * 0.26, 0, 0, 0, 0.17), 0x6b6a40);
    colisor(x - 0.2, y, z - 0.2, x + 0.2, y + 5, z + 0.2); contato(x - 0.15, z - 0.15, x + 0.15, z + 0.15, y, 0.7);
  };
  for (const [x, z, h] of [[-27, -25.5, 7.5], [-17, -26, 8.4], [-8.5, -25.6, 7.2], [9, -26, 8.2], [18.5, -25.5, 7.4], [27, -26, 8.6], [-11.4, -19.3, 6.2], [12.2, -17.8, 6.6]]) palmeira(x, z, h);
  palmeira(-10, 25, 7, 2); palmeira(10.3, 25, 7.4, 2);

  // fios de luz
  const fio = (a, b, folga = 0.6) => { const pt = (t) => { const p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * folga; return p; }; for (let k = 0; k < 14; k++) { const p = pt(k / 14), q2 = pt((k + 1) / 14), o = new THREE.Object3D(); o.position.copy(p).add(q2).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), q2.clone().sub(p).normalize()); o.updateMatrix(); L.metal.geo(new THREE.CylinderGeometry(0.014, 0.014, p.distanceTo(q2) * 1.02, 5), o.matrix, 0x17191a); } };
  fio(V(-9, 6, 1), V(9, 7.4, 2.5)); fio(V(-9, 6.2, 1.2), V(9, 7.1, 2.8), 0.8); fio(V(-9, 7.6, 9), V(9, 6, 8.4)); fio(V(-28, 6, -12), V(-9.2, 5.8, 1), 1); fio(V(28, 6, -12), V(9.2, 7.6, 1), 1); fio(V(28, 6.3, -12), V(9.2, 7.9, 1), 1.2);

  // barcos no mar
  for (const [x, z, r, c, s] of [[-24, -52, 0.4, 0x8a5a4c, 1.2], [14, -60, -0.5, 0x5f7a80, 1.4], [38, -80, 0.9, 0xb8b4aa, 1.6], [-70, -120, 0.2, 0xc4c0b6, 2.4]]) {
    const casco = new THREE.SphereGeometry(1, 20, 10, 0, 6.29, Math.PI / 2, Math.PI / 2);
    L.liso.geo(casco, mat4(x, -1.5, z, 0, r, 0, s, s * 0.8, s * 2.6), c).geo(casco, mat4(x, -1.42, z, 0, r, 0, s * 1.03, s * 0.2, s * 2.65), 0xfaf4e8);
    L.madeira.geo(new THREE.CylinderGeometry(0.06, 0.08, s * 5, 8), mat4(x, -1.5 + s * 2.5, z), 0xb5a48c);
    const vx = Math.sin(r), vz = Math.cos(r), h = s * 4.8 - 1.5; L.pano.poli([V(x, -0.6, z), V(x + vx * s * 2.2, -0.4, z + vz * s * 2.2), V(x, h, z)], 0xfff3df);
  }

  // morros e casinhas ao longe
  const morro = (x, z, r, h, c) => {
    const g = new THREE.SphereGeometry(1, 90, 46, 0, 6.29, 0, Math.PI / 2), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const a = p.getX(k), b = p.getY(k), d = p.getZ(k), n = 1 + 0.07 * Math.sin(a * 7 + z) + 0.06 * Math.sin(d * 9 + x) + 0.04 * Math.sin(b * 15 + a * 11) + 0.018 * Math.sin(a * 41 + d * 23) * Math.sin(b * 37 + d * 31) + 0.012 * Math.sin(a * 83 - d * 71); p.setXYZ(k, a * n, b * n, d * n); }
    g.computeVertexNormals(); L.planta.geo(g, mat4(x, -3, z, 0, 0, 0, r, h, r * 0.8), c);
  };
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

  for (const [k, l] of Object.entries(L)) if (l.i.length) { const m = l.malha(k !== 'luz'); m.name = k; cena.add(m); }
  const ga = new THREE.BufferGeometry(); ga.setAttribute('position', new THREE.Float32BufferAttribute(ao.p, 3)); ga.setAttribute('color', new THREE.Float32BufferAttribute(ao.c, 4)); ga.setIndex(ao.i);
  const ma = new THREE.Mesh(ga, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }));
  ma.renderOrder = 1; cena.add(ma);

  // ---- luz ----
  const sky = ceu(); cena.add(sky, mar());
  const pm = new THREE.PMREMGenerator(renderer), cs2 = new THREE.Scene(), s2 = ceu(); s2.material.uniforms.uDisco = { value: 0 }; s2.scale.setScalar(10); cs2.add(s2);
  // rebatimento quente do chão
  const piso = new THREE.Mesh(new THREE.CircleGeometry(9, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xa8967e })); piso.position.y = -0.6; cs2.add(piso);
  cena.environment = pm.fromScene(cs2, 0, 0.1, 100).texture; cena.environmentIntensity = 0.8;
  const sol = new THREE.DirectionalLight(0xffedd0, 4.6); sol.position.copy(SOL).multiplyScalar(90); sol.castShadow = true;
  sol.shadow.mapSize.setScalar(q.sombra); const sc = sol.shadow.camera; sc.left = -46; sc.right = 46; sc.top = 40; sc.bottom = -40; sc.near = 10; sc.far = 190; sol.shadow.normalBias = 0.05; sol.shadow.bias = -0.0003; sol.shadow.radius = 2.5;
  cena.add(sol, sol.target, new THREE.HemisphereLight(0xa8c8f0, 0xc0a890, 0.95));

  return { cena, sol, atualizar(t) { tempo.value = t; }, fonte: V(0, 3.4, fz), lampada };
}
