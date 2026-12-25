// Céu, mar, luz e as ferramentas usadas para montar os mapas (vila.js e favela.js).
import * as THREE from 'three';
import { G, V, rnd } from './estado.js';
import { colisor } from './fisica.js';
import { TEX } from './recursos.js';
import { texturaFolha, texturaMato } from './texturas.js';
import { Lote, mat4 } from './lote.js';

export const SOL = V(-0.52, 0.44, -0.73).normalize();
const tempo = { value: 0 }, tarde = { value: 0 }; // tarde: 0 = dia claro, 1 = fim de tarde

const GLSL_CEU = /* glsl */`
  uniform vec3 uSol; uniform float uDisco,uTarde;
  float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
  float fb(vec2 p){float r=0.,a=.5;for(int i=0;i<5;i++){r+=a*vn(p);p=p*2.03+vec2(7.1,3.7);a*=.5;}return r;}
  vec3 ceuBase(vec3 d){
    float y=max(d.y,0.), s=max(dot(d,uSol),0.);
    vec3 c=mix(vec3(.92,.88,.80),vec3(.66,.80,.88),smoothstep(0.,.13,y));
    c=mix(c,vec3(.30,.58,.82),smoothstep(.07,.42,y));
    c=mix(c,vec3(.12,.36,.70),smoothstep(.35,1.,y));
    vec3 q=mix(vec3(1.,.74,.50),vec3(.93,.68,.62),smoothstep(0.,.13,y)); q=mix(q,vec3(.50,.55,.74),smoothstep(.07,.42,y)); q=mix(q,vec3(.17,.29,.56),smoothstep(.35,1.,y));
    c=mix(c,q,uTarde); c+=vec3(1.,.74,.46)*pow(s,5.)*.24+vec3(1.,.84,.6)*pow(s,40.)*.7;
    return c;
  }`;

function ceu() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSol: { value: SOL }, uDisco: { value: 1 }, uT: tempo, uTarde: tarde },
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
    uniforms: { uSol: { value: SOL }, uDisco: { value: 0 }, uT: tempo, uTarde: tarde },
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
function sujeira(mat, piso) { // piso: expressão GLSL com a altura do chão em cada ponto
  mat.onBeforeCompile = (s) => {
    s.vertexShader = 'varying vec3 vMu;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vMu=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = 'varying vec3 vMu;float hs(vec3 p){p=fract(p*vec3(.1031,.11369,.13787));p+=dot(p,p.yzx+19.19);return fract((p.x+p.y)*p.z);}float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float g1=ns(vMu*.33), g2=ns(vMu*vec3(1.7,.45,1.7)), alt=vMu.y-(${piso}); diffuseColor.rgb*=.92+.14*smoothstep(.3,.7,g1); diffuseColor.rgb*=mix(vec3(1.),vec3(.70,.66,.68),(1.-smoothstep(.0,.5+g2*.7,alt))*step(.02,alt)*.7); diffuseColor.rgb*=mix(1.,1.06,smoothstep(2.,9.,alt));`);
  }; mat.customProgramCacheKey = () => 'sujeira' + piso; return mat;
}

export function oficina(cena, piso) {
  const P = (t, o = {}, nf = 1) => sujeira(new THREE.MeshStandardMaterial({ ...TEX[t], normalScale: new THREE.Vector2(nf, nf), vertexColors: true, roughness: 1, ...o }), piso);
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

  let semente = 7;
  const sr = () => ((semente = (semente * 16807) % 2147483647) / 2147483647); // casario sempre igual
  const ico = new THREE.IcosahedronGeometry(1, 1), ico0 = new THREE.IcosahedronGeometry(1, 0);
  const folhas = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), VERDES = [0xb8d68a, 0x94c07a, 0xd2dc90];
  const tufo = (x, y, z, r, n) => { for (let k = 0; k < n; k++) { const a = sr() * 6.28, d = Math.sqrt(sr()) * r, t = r * (0.95 + sr() * 0.6), o = L.mato.n.length; L.mato.geo(folhas, mat4(x + Math.cos(a) * d, y - r * 0.35, z + Math.sin(a) * d, (sr() - 0.5) * 0.7, sr() * 6.28, (sr() - 0.5) * 0.7, t * 1.1, t, t), VERDES[k % 3]); for (let q2 = o; q2 < L.mato.n.length; q2 += 3) { L.mato.n[q2] = Math.cos(a) * 0.45; L.mato.n[q2 + 1] = 0.85; L.mato.n[q2 + 2] = Math.sin(a) * 0.45; } } };
  const flor = (x, y, z) => tufo(x, y, z, 0.16, 3);
  const arbusto = (x, y, z, r) => tufo(x, y, z, r, 13);

  // ---- objetos ----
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
  // fios de luz
  const fio = (a, b, folga = 0.6) => { const pt = (t) => { const p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * folga; return p; }; for (let k = 0; k < 14; k++) { const p = pt(k / 14), q2 = pt((k + 1) / 14), o = new THREE.Object3D(); o.position.copy(p).add(q2).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), q2.clone().sub(p).normalize()); o.updateMatrix(); L.metal.geo(new THREE.CylinderGeometry(0.014, 0.014, p.distanceTo(q2) * 1.02, 5), o.matrix, 0x17191a); } };
  // morros e casinhas ao longe
  const morro = (x, z, r, h, c) => {
    const g = new THREE.SphereGeometry(1, 90, 46, 0, 6.29, 0, Math.PI / 2), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const a = p.getX(k), b = p.getY(k), d = p.getZ(k), n = 1 + 0.07 * Math.sin(a * 7 + z) + 0.06 * Math.sin(d * 9 + x) + 0.04 * Math.sin(b * 15 + a * 11) + 0.018 * Math.sin(a * 41 + d * 23) * Math.sin(b * 37 + d * 31) + 0.012 * Math.sin(a * 83 - d * 71); p.setXYZ(k, a * n, b * n, d * n); }
    g.computeVertexNormals(); L.planta.geo(g, mat4(x, -3, z, 0, 0, 0, r, h, r * 0.8), c);
  };
  const fechar = () => { // cada material vira uma malha só
  for (const [k, l] of Object.entries(L)) if (l.i.length) { const m = l.malha(k !== 'luz'); m.name = k; cena.add(m); }
  const ga = new THREE.BufferGeometry(); ga.setAttribute('position', new THREE.Float32BufferAttribute(ao.p, 3)); ga.setAttribute('color', new THREE.Float32BufferAttribute(ao.c, 4)); ga.setIndex(ao.i);
  const ma = new THREE.Mesh(ga, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }));
  ma.renderOrder = 1; cena.add(ma);
  };
  return { cena, L, contato, solido, sr, tufo, flor, arbusto, caixote, barril, canteiro, banco, barraca, palmeira, fio, morro, fechar };
}

// luz, céu e mar valem para todos os mapas; cada mapa só ajusta as cores
export function criarMundo(renderer, q) {
  const cena = new THREE.Scene(); cena.fog = new THREE.FogExp2(0xbcd4de, 0.0062);
  const sky = ceu(); cena.add(sky, mar());
  const pm = new THREE.PMREMGenerator(renderer), cs2 = new THREE.Scene(), s2 = ceu(); s2.material.uniforms.uDisco = { value: 0 }; s2.scale.setScalar(10); cs2.add(s2);
  // rebatimento quente do chão
  const piso = new THREE.Mesh(new THREE.CircleGeometry(9, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xa8967e })); piso.position.y = -0.6; cs2.add(piso);
  const sol = new THREE.DirectionalLight(0xffedd0, 4.6); sol.position.copy(SOL).multiplyScalar(90); sol.castShadow = true;
  sol.shadow.mapSize.setScalar(q.sombra); const sc = sol.shadow.camera; sc.left = -46; sc.right = 46; sc.top = 40; sc.bottom = -40; sc.near = 10; sc.far = 190; sol.shadow.normalBias = 0.05; sol.shadow.bias = -0.0003; sol.shadow.radius = 2.5;
  const hemi = new THREE.HemisphereLight(0xa8c8f0, 0xc0a890, 0.95); cena.add(sol, sol.target, hemi);
  return { cena, sol, atualizar(t) { tempo.value = t; }, ambiente(a) {
    tarde.value = a.tarde; cena.fog.color.set(a.nevoa); cena.fog.density = a.densidade; sol.color.set(a.sol); sol.intensity = a.forca; hemi.color.set(a.ceu); hemi.groundColor.set(a.chao); hemi.intensity = a.hemi;
    cena.environment?.dispose(); cena.environment = pm.fromScene(cs2, 0, 0.1, 100).texture; cena.environmentIntensity = 0.8;
  } };
}
