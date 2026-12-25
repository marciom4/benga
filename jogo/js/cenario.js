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
    c=mix(c,q,uTarde); c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,.62)*.88; c+=vec3(1.,.74,.46)*pow(s,5.)*.24+vec3(1.,.84,.6)*pow(s,40.)*.7;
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
    uniforms: { uSol: { value: SOL }, uDisco: { value: 0 }, uT: tempo, uTarde: tarde, uBeira: { value: -61 } },
    vertexShader: 'varying vec3 vP;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: GLSL_CEU + /* glsl */`
      varying vec3 vP; uniform float uT,uBeira;
      float onda(vec2 p){return vn(p*.35+vec2(uT*.35,uT*.22))*.9+vn(p*.9-vec2(uT*.5,-uT*.3))*.42+vn(p*2.6+vec2(uT*.9,0.))*.16;}
      void main(){
        vec3 v=cameraPosition-vP; float dist=length(v); v/=dist;
        vec2 p=vP.xz; float e=.12+dist*.004, a=onda(p);
        float k=.55/(1.+dist*.012);
        vec3 n=normalize(vec3((a-onda(p+vec2(e,0.)))/e*k,1.,(a-onda(p+vec2(0.,e)))/e*k));
        vec3 r=reflect(-v,n); r.y=abs(r.y);
        float f=.03+.97*pow(1.-max(dot(n,v),0.),5.);
        vec3 fundo=mix(vec3(.012,.07,.09),vec3(.05,.19,.2),smoothstep(.5,1.25,a)*.6);
        vec3 c=mix(fundo,ceuBase(r),clamp(f,0.,.85));
        c+=vec3(1.,.70,.40)*pow(max(dot(r,uSol),0.),260.)*14.;
        float beira=uBeira-vP.z; // espuma perto da mureta
        float es=smoothstep(.62,.8,vn(p*1.3+uT*.4)+.55*exp(-beira*.35)+.18*sin(beira*1.1+uT*1.2)*exp(-beira*.12));
        c=mix(c,vec3(.85,.87,.87),es*exp(-beira*.09)*.75);
        c=mix(c,ceuBase(normalize(vec3(-v.x,.012,-v.z))),1.-exp(-pow(dist*.0042,2.)));
        gl_FragColor=vec4(c,1.);
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1000, 700).rotateX(-Math.PI / 2), mat);
  m.position.set(0, -2.2, -411);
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

// desgaste: escorrido de chuva, umidade na base, tinta descascada, poeira e manchas no piso
function sujeira(mat, piso, tinta, cor = 0.9) { // piso: expressão GLSL com a altura do chão em cada ponto
  mat.onBeforeCompile = (s) => {
    s.vertexShader = 'varying vec3 vMu,vNu;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vMu=(modelMatrix*vec4(position,1.)).xyz;vNu=normal;');
    s.fragmentShader = `varying vec3 vMu,vNu;float gRug;float hs(vec3 p){p=fract(p*vec3(.1031,.11369,.13787));p+=dot(p,p.yzx+19.19);return fract((p.x+p.y)*p.z);}float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}\n` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float pa=1.-smoothstep(.5,.8,abs(vNu.y)), alt=vMu.y-(${piso}), g1=ns(vMu*.31), g2=ns(vMu*vec3(1.7,.5,1.7)), g3=ns(vMu*7.3), g4=ns(vMu*23.); gRug=0.;
      float mancha=g1*.5+g2*.32+g3*.18; diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.28,.6,.12))),diffuseColor.rgb,${cor.toFixed(2)});
      ${tinta ? `float desc=smoothstep(.6,.615,mancha*.82+g3*.12+(1.-smoothstep(0.,2.2,alt))*.1+g4*.03)*pa, borda=smoothstep(.575,.6,mancha*.82+g3*.12+(1.-smoothstep(0.,2.2,alt))*.1+g4*.03)*pa*(1.-desc);
      vec3 massa=vec3(.33,.305,.27)*(.62+.5*g3+.25*g4)*dot(texture2D(map,vMapUv).rgb,vec3(.4)); diffuseColor.rgb=mix(diffuseColor.rgb*(1.-borda*.4),massa,desc);` : ''}
      float esc=smoothstep(.5,.86,ns(vec3(vMu.x*3.1,vMu.y*.22,vMu.z*3.1))*.62+ns(vec3(vMu.x*11.,vMu.y*.5,vMu.z*11.))*.38)*pa; diffuseColor.rgb*=1.-esc*.5;
      float um=(1.-smoothstep(.05,.45+g2*1.5,alt))*pa*step(.02,alt); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.42,.41,.35)+vec3(.006,.008,.003),um*.85);
      diffuseColor.rgb*=.74+.42*smoothstep(.22,.78,mancha); diffuseColor.rgb*=.9+.2*g4;
      float ch=1.-pa; float oleo=smoothstep(.62,.8,ns(vMu*.83+7.)*.6+g3*.4)*ch; diffuseColor.rgb*=1.-oleo*.45; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.33)))*vec3(1.12,1.02,.88),ch*smoothstep(.4,.7,g1)*.4); gRug=oleo*.4+um*.15;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor-gRug,.25,1.);');
  }; mat.customProgramCacheKey = () => 'sujeira' + piso + !!tinta + cor; return mat;
}

export function oficina(cena, piso) {
  const P = (t, o = {}, nf = 1.5) => sujeira(new THREE.MeshStandardMaterial({ ...TEX[t], normalScale: new THREE.Vector2(nf, nf), vertexColors: true, roughness: 1, ...o }), piso, t === 'reboco', t === 'tijolo' ? 0.6 : 0.9);
  const liso = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, ...o });
  const L = {
    reboco: new Lote(P('reboco'), 4), pedra: new Lote(P('pedra'), 3.2), calcada: new Lote(P('calcada'), 4.2), tijolo: new Lote(P('tijolo'), 2.7),
    telha: new Lote(P('telha'), 2), madeira: new Lote(P('madeira'), 1.4), cantaria: new Lote(P('cantaria'), 2.4), concreto: new Lote(P('concreto'), 3), chapa: new Lote(P('chapa', { metalness: 0.25 }), 1.6),
    azulejo: new Lote(P('concreto'), 1.6), liso: new Lote(P('concreto', {}, 0.6), 2), metal: new Lote(liso({ metalness: 0.7, roughness: 0.5 })),
    vidro: new Lote(liso({ metalness: 0.9, roughness: 0.08, envMapIntensity: 1.5 })), planta: new Lote(liso({ roughness: 1 })), mato: new Lote(balanco(new THREE.MeshStandardMaterial({ map: texturaMato(), alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true, roughness: 0.75 }), 0.04, 'uv.y')),
    luz: new Lote(new THREE.MeshBasicMaterial({ vertexColors: true })),
    folha: new Lote(balanco(new THREE.MeshStandardMaterial({ map: texturaFolha(), alphaTest: 0.35, side: THREE.DoubleSide, vertexColors: true, roughness: 0.6 }), 0.16, 'uv.x*uv.x')),
    pano: new Lote(balanco(new THREE.MeshStandardMaterial({ map: TEX.tecido.map, normalMap: TEX.tecido.normalMap, side: THREE.DoubleSide, vertexColors: true, roughness: 0.95 }), 0.05, 'uv.y')),
  };
  L.lataria = new Lote(sujeira(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.3, envMapIntensity: 1.3 }), piso, false, 0.95));
  L.luz.mat.color.setScalar(2.4); for (const [k, l] of Object.entries(L)) if (k !== 'luz') { l.sat = { madeira: 0.42, tijolo: 0.5, reboco: 0.7, chapa: 0.95, liso: 0.8, telha: 0.5, folha: 0.6, mato: 0.55, planta: 0.55, pano: 0.5 }[k] ?? 0.52; l.ganho = { madeira: 0.62, tijolo: 0.66, chapa: 1.15, telha: 0.6, folha: 0.62, mato: 0.55, vidro: 0.7, concreto: 0.82, pano: 0.8 }[k] ?? 0.78; }

  // ---- oclusão falsa: sombra suave ao redor da base das coisas ----
  const ao = { p: [], c: [], i: [] };
  const contato = (x0, z0, x1, z1, y = 0, r = 1.1, a = 0.5) => {
    const o = ao.p.length / 3, h = y + 0.012;
    for (const [d, al] of [[0, a], [r * 0.35, a * 0.42], [r, 0]])
      for (const [x, z] of [[x0 - d, z0 - d], [x1 + d, z0 - d], [x1 + d, z1 + d], [x0 - d, z1 + d]]) { ao.p.push(x, h, z); ao.c.push(0.03, 0.027, 0.024, al); }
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
  const barril = (x, z) => { const c = [0x4a5a60, 0x6e4236, 0x5c5a48][(sr() * 3) | 0]; L.chapa.geo(new THREE.CylinderGeometry(0.4, 0.4, 1.13, 28), mat4(x, 0.565, z), c); for (const h of [0.03, 0.4, 0.76, 1.12]) L.chapa.geo(new THREE.TorusGeometry(0.4, 0.024, 8, 32).rotateX(Math.PI / 2), mat4(x, h, z), c); L.metal.geo(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 12), mat4(x + 0.22, 1.145, z), 0x2a2c2e); colisor(x - 0.42, 0, z - 0.42, x + 0.42, 1.15, z + 0.42); contato(x - 0.35, z - 0.35, x + 0.35, z + 0.35, 0, 0.6); };
  // contêiner marítimo; e: eixo do comprimento
  const CX6 = 6.06, conteiner = (x, z, y = 0, e = 'x', c = 0x6d3b2e) => {
    const l = e === 'x', q = (a, b, h, w, t, d, co, k = 'chapa') => L[k].caixa(l ? x + a : x + b, y + h, l ? z + b : z + a, l ? w : d, t, l ? d : w, co), esc = new THREE.Color(c).multiplyScalar(0.62).getHex();
    solido('chapa', x, y, z, l ? CX6 : 2.36, 2.56, l ? 2.36 : CX6, c); for (const s of [-1, 1]) { for (let k = 0; k < 21; k++) q(-2.8 + k * 0.28, s * 1.19, 1.3, 0.13, 2.2, 0.07, c); q(0, s * 1.19, 0.09, CX6, 0.18, 0.12, esc); q(0, s * 1.19, 2.5, CX6, 0.13, 0.12, esc); for (const r of [-1, 1]) q(r * 2.98, s * 1.17, 1.3, 0.14, 2.6, 0.14, esc); }
    for (const s of [-0.75, -0.3, 0.3, 0.75]) q(3.07, s, 1.28, 0.05, 2.3, 0.04, 0x8a8c88, 'metal'); q(3.05, 0, 1.28, 0.06, 2.4, 0.03, 0x111111); for (const h of [0.7, 1.25, 1.9]) q(3.06, 0, h, 0.04, 0.07, 2.1, esc);
  };
  // barreira de concreto; e: eixo do comprimento
  const jersey = (x, z, y = 0, e = 'x', c = 0xcfcac0) => {
    const s = new THREE.Shape(); for (const [k, [a, b]] of [[-0.32, 0], [-0.32, 0.14], [-0.17, 0.4], [-0.1, 0.98], [0.1, 0.98], [0.17, 0.4], [0.32, 0.14], [0.32, 0]].entries()) k ? s.lineTo(a, b) : s.moveTo(a, b);
    const g = new THREE.ExtrudeGeometry(s, { depth: 1.9, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }).translate(0, 0, -0.95), p = g.attributes.position, u = g.attributes.uv; for (let k = 0; k < p.count; k++) u.setXY(k, p.getZ(k) / 3, p.getY(k) / 3 + p.getX(k) / 3);
    L.concreto.geo(g, mat4(x, y, z, 0, e === 'x' ? Math.PI / 2 : 0, 0), c); const a = e === 'x' ? 0.98 : 0.3, b = e === 'x' ? 0.3 : 0.98; colisor(x - a, y, z - b, x + a, y + 1, z + b); contato(x - a, z - b, x + a, z + b, y, 0.6, 0.6);
  };
  // carro parado; frente em +x local
  const carro = (x, z, y = 0, ry = 0, c = 0x5a6066, queimado = false) => {
    const M = mat4(x, y, z, 0, ry, 0), cor = queimado ? 0x2a2522 : c, S = (pts) => { const s = new THREE.Shape(); pts.forEach(([a, b], k) => (k ? s.lineTo(a, b) : s.moveTo(a, b))); s.closePath(); return s; }, ex = (s, d, b) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 3 }).translate(0, 0, -d / 2), p = (l, w, h, d, a, b, e, co, rz = 0) => L[l].geo(new THREE.BoxGeometry(w, h, d), M.clone().multiply(mat4(a, b, e, 0, 0, rz)), co), k = queimado ? 'chapa' : 'lataria';
    L[k].geo(ex(S([[-2, 0.3], [2, 0.3], [2.06, 0.5], [2, 0.72], [1.1, 0.86], [-1.45, 0.9], [-2, 0.84], [-2.06, 0.5]]), 1.5, 0.06), M, cor);
    L[queimado ? 'metal' : 'vidro'].geo(ex(S([[-1.5, 0.88], [1.05, 0.84], [0.42, 1.34], [-0.95, 1.36]]), 1.32, 0.03), M, queimado ? 0x0c0b0a : 0x1d252a); L[k].geo(ex(S([[-1, 1.35], [0.45, 1.33], [0.36, 1.41], [-0.9, 1.42]]), 1.3, 0.04), M, cor);
    for (const s of [-1, 1]) { for (const [a, b, r] of [[0.76, 1.09, -0.68], [-1.24, 1.12, 0.72]]) p(k, 0.07, 0.66, 0.06, a, b, s * 0.69, cor, r > 0 ? -r : -r); p(k, 0.07, 0.5, 0.06, -0.28, 1.1, s * 0.71, cor); p('metal', 0.14, 0.03, 0.03, -0.55, 0.78, s * 0.83, 0x15171a); for (const a of [-1.28, 1.3]) { const R = M.clone().multiply(mat4(a, queimado ? 0.25 : 0.31, s * 0.72, Math.PI / 2)); L.liso.geo(new THREE.CylinderGeometry(0.31, 0.31, 0.2, 24), R, 0x141516); L.metal.geo(new THREE.CylinderGeometry(0.19, 0.19, 0.22, 10), R, queimado ? 0x5a3a28 : 0x55585b); } if (!queimado) { p('vidro', 0.05, 0.13, 0.34, 2.05, 0.62, s * 0.52, 0xc8ccc8); p('liso', 0.05, 0.14, 0.3, -2.05, 0.7, s * 0.56, 0x7a1512); } p('liso', 0.12, 0.11, 0.16, 0.62, 0.95, s * 0.86, cor); }
    for (const s of [-1, 1]) { for (const a of [0.86, -0.3, -1.3]) p('liso', 0.012, 0.46, 0.012, a, 0.64, s * 0.812, 0x08090a); p('liso', 2.16, 0.012, 0.012, -0.22, 0.86, s * 0.8, 0x08090a); p('liso', 2.9, 0.1, 0.03, 0, 0.3, s * 0.8, 0x121314); for (const a of [-1.28, 1.3]) L.liso.geo(new THREE.TorusGeometry(0.37, 0.035, 8, 22, Math.PI), M.clone().multiply(mat4(a, 0.31, s * 0.8)), 0x0b0c0d); }
    p('liso', 0.03, 0.13, 0.6, 2.1, 0.62, 0, 0x0a0b0c); p('liso', 0.02, 0.1, 0.42, 2.13, 0.44, 0, 0xb8b6ae); p('liso', 0.02, 0.1, 0.42, -2.13, 0.52, 0, 0xb8b6ae); p('metal', 0.08, 0.16, 1.5, 2.08, 0.38, 0, 0x202224); p('metal', 0.08, 0.16, 1.5, -2.08, 0.38, 0, 0x202224);
    const v = Math.abs(Math.sin(ry)) > 0.7, q = (a, b, h) => colisor(x - (v ? b : a), y, z - (v ? a : b), x + (v ? b : a), y + h, z + (v ? a : b)); q(2.1, 0.86, 0.9); q(1.05, 0.78, 1.42); const [a, b] = v ? [0.8, 2] : [2, 0.8]; contato(x - a, z - b, x + a, z + b, y, 0.7, 0.85);
  };
  // trincheira de sacos de areia
  const saco = new THREE.SphereGeometry(1, 12, 8), sacos = (x, z, y = 0, w = 2.4, e = 'x', n = 4) => { for (let f = 0; f < n; f++) for (let k = 0; k < Math.round(w / 0.58) - (f % 2); k++) { const a = -w / 2 + 0.3 + k * 0.58 + (f % 2) * 0.29, r = (sr() - 0.5) * 0.12; L.pano.geo(saco, mat4(e === 'x' ? x + a : x + r * 0.4, y + 0.12 + f * 0.22, e === 'x' ? z + r * 0.4 : z + a, 0, (e === 'x' ? 0 : Math.PI / 2) + r, 0, 0.33, 0.145, 0.23), [0xa39678, 0x94886c, 0x8a7f68][(k + f) % 3]); } const a = e === 'x' ? w / 2 : 0.24, b = e === 'x' ? 0.24 : w / 2; colisor(x - a, y, z - b, x + a, y + n * 0.23, z + b); contato(x - a, z - b, x + a, z + b, y, 0.6, 0.6); };
  // entulho miúdo espalhado pelo chão
  const poeira = (x, z, y, r, n = 26) => { for (let k = 0; k < n; k++) { const a = sr() * 6.28, d = Math.sqrt(sr()) * r, t = 0.03 + sr() * sr() * 0.13; L[k % 3 ? 'concreto' : 'tijolo'].geo(ico0, mat4(x + Math.cos(a) * d, y + t * 0.4, z + Math.sin(a) * d, sr() * 3, sr() * 3, 0, t * 1.4, t, t), 0xb0a89a); } };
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
  for (const [k, l] of Object.entries(L)) if (l.i.length) for (const m of l.fatias(40, !['luz', 'vidro', 'azulejo', 'mato'].includes(k))) { m.name = k; cena.add(m); }
  const ga = new THREE.BufferGeometry(); ga.setAttribute('position', new THREE.Float32BufferAttribute(ao.p, 3)); ga.setAttribute('color', new THREE.Float32BufferAttribute(ao.c, 4)); ga.setIndex(ao.i);
  const ma = new THREE.Mesh(ga, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }));
  ma.renderOrder = 1; cena.add(ma);
  };
  return { cena, L, contato, solido, sr, tufo, flor, arbusto, caixote, barril, conteiner, jersey, carro, sacos, poeira, canteiro, banco, barraca, palmeira, fio, morro, fechar };
}

// luz, céu e mar valem para todos os mapas; cada mapa só ajusta as cores
export function criarMundo(renderer, q) {
  const cena = new THREE.Scene(); cena.fog = new THREE.FogExp2(0xbcd4de, 0.0062);
  const sky = ceu(); cena.add(sky, mar()); const alvo = V(), dir = SOL.clone().multiplyScalar(90);
  const pm = new THREE.PMREMGenerator(renderer), cs2 = new THREE.Scene(), s2 = ceu(); s2.material.uniforms.uDisco = { value: 0 }; s2.scale.setScalar(10); cs2.add(s2);
  // rebatimento quente do chão
  const piso = new THREE.Mesh(new THREE.CircleGeometry(9, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xa8967e })); piso.position.y = -0.6; cs2.add(piso);
  const sol = new THREE.DirectionalLight(0xffedd0, 4.6); sol.position.copy(SOL).multiplyScalar(90); sol.castShadow = true;
  sol.shadow.mapSize.setScalar(q.sombra); const sc = sol.shadow.camera; sc.left = -46; sc.right = 46; sc.top = 40; sc.bottom = -40; sc.near = 10; sc.far = 190; sol.shadow.normalBias = 0.05; sol.shadow.bias = -0.0003; sol.shadow.radius = 2.5;
  const hemi = new THREE.HemisphereLight(0xa8c8f0, 0xc0a890, 0.95); cena.add(sol, sol.target, hemi);
  return { cena, sol, atualizar(t, foco) { // a sombra acompanha quem joga, em passos fixos para não tremer
    tempo.value = t; if (!foco) return; const p = 92 / sol.shadow.mapSize.x * 8; alvo.set(Math.round(foco.x / p) * p, 0, Math.round(foco.z / p) * p); if (!alvo.equals(sol.target.position)) { sol.target.position.copy(alvo); sol.position.copy(alvo).add(dir); sol.target.updateMatrixWorld(); }
  }, ambiente(a) {
    tarde.value = a.tarde; cena.fog.color.set(a.nevoa); cena.fog.density = a.densidade; sol.color.set(a.sol); sol.intensity = a.forca; hemi.color.set(a.ceu); hemi.groundColor.set(a.chao); hemi.intensity = a.hemi;
    cena.environment?.dispose(); cena.environment = pm.fromScene(cs2, 0, 0.1, 100).texture; cena.environmentIntensity = cena.userData.reflexo = a.reflexo ?? 0.55;
  } };
}
