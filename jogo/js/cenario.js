// Céu, mar, luz e as ferramentas usadas para montar os mapas (vila.js e favela.js).
import * as THREE from 'three';
import { G, V, rnd } from './estado.js';
import { colisor } from './fisica.js';
import { TEX } from './recursos.js';
import { texturaFolha, texturaMato } from './texturas.js';
import { Lote, mat4 } from './lote.js';
import { assar, iluminarTudo } from './luminarias.js';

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
    c=mix(c,q,min(uTarde,1.)); c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,.62)*.88; c+=vec3(1.,.74,.46)*pow(s,5.)*.24+vec3(1.,.84,.6)*pow(s,40.)*.7;
    float cr=clamp(uTarde-1.,0.,1.); vec3 e=mix(vec3(1.,.62,.34),vec3(.92,.55,.42),smoothstep(0.,.12,y)); e=mix(e,vec3(.42,.52,.66),smoothstep(.08,.34,y)); e=mix(e,vec3(.10,.30,.52),smoothstep(.28,.85,y));
    e+=vec3(1.,.50,.18)*pow(s,6.)*.55; c=mix(c,e,cr);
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
          float cr=clamp(uTarde-1.,0.,1.); vec3 nv=mix(vec3(.50,.40,.46),vec3(1.05,.74,.56),clamp((n-l)*4.+.4,0.,1.)); nv=mix(nv,vec3(1.1,.72,.5),pow(s,4.)*.6); luz=mix(luz+vec3(1.,.7,.45)*pow(s,8.)*.45,nv,cr);
          c=mix(c,luz,mix(m,smoothstep(.44,.7,n)*.8,cr)*smoothstep(.015,.14,d.y)*.88);
        }
        c+=uDisco*(1.-clamp(uTarde-1.,0.,1.))*vec3(1.,.82,.55)*smoothstep(.9992,.99965,dot(d,uSol))*18.;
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

// material pintado: cor chapada com pinceladas, tijolo à mostra onde o reboco caiu, lajotas no chão e quina clara.
// Os desenhos são feitos por fórmula, então continuam nítidos de perto. tipo: 0 reboco, 1 tijolo, 2 só textura
const RUIDO = `float hs(vec3 p){p=fract(p*vec3(.1031,.11369,.13787));p+=dot(p,p.yzx+19.19);return fract((p.x+p.y)*p.z);}float hz(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}
  // fiada de blocos: x dentro (0..1), y luz da quina, z sorteio do bloco
  vec3 fiada(vec2 p,vec2 t,float g,float rr){float l=floor(p.y/t.y);p.x+=t.x*(.5*mod(l,2.)+hz(vec2(l,3.))*.24);vec2 c=floor(p/t),f=(fract(p/t)-.5)*t,b=t*.5-g-rr-(hz(c)-.3)*g*.7;vec2 q=abs(f)-b;float d=length(max(q,0.))+min(max(q.x,q.y),0.)-rr,w=length(fwidth(p))*.7+1e-4;return vec3(1.-smoothstep(-w,w,d),smoothstep(-.035-w,-.004,d)*sign(f.y+f.x*.3)*(1.-smoothstep(.012,.05,w)),hz(c+7.));}\n`;
function pintura(mat, piso, tipo, det = 1, tom = 0) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute vec4 borda;varying vec4 vBo;varying vec3 vMu,vNu;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vMu=(modelMatrix*vec4(position,1.)).xyz;vNu=normal;vBo=borda;');
    s.fragmentShader = 'varying vec4 vBo;varying vec3 vMu,vNu;float gRug,gQ;vec3 gN;\n' + RUIDO + s.fragmentShader.replace('#include <map_fragment>', '').replace('#include <color_fragment>', `
      vec3 cor=vColor, an=abs(vNu); float pa=1.-smoothstep(.5,.8,an.y), alt=vMu.y-(${piso}); vec2 pw=an.y>.6?vMu.xz:an.x>an.z?vMu.zy:vMu.xy; bool gr=vBo.w>.45&&vBo.z>.45||vBo.w<.001; gRug=0.;gN=vec3(0.);
      vec3 tx=texture2D(map,vMapUv).rgb,tm=texture2D(map,vMapUv,7.).rgb; float lm=max(dot(tm,vec3(.3,.59,.11)),.02); vec3 rel=mix(tx/tm,tx/lm,${tom.toFixed(2)}); cor*=mix(vec3(1.),rel,${det.toFixed(2)});
      float n1=ns(vMu*.62),n2=ns(vMu*2.3+9.),n3=ns(vMu*7.1);
      ${tipo < 2 ? `if(pa>.5&&gr){ float k=n1*.62+n2*.26+n3*.12+.13*(1.-smoothstep(0.,1.5,alt))${tipo === 1 ? '+.36' : ''},w=fwidth(k)+.002, ex=smoothstep(.655-w,.655+w,k);
        if(k>.6){ vec3 b=fiada(pw,vec2(.46,.2),.012,.022); vec3 tj=${tipo === 1 ? 'cor' : 'mix(cor,vec3(.52,.235,.17),.55)'}*(.72+.42*b.z)*mix(vec3(1.08,.96,.9),vec3(.92,.97,1.08),hz(vec2(b.z*91.,2.))); tj=tj*(1.+b.y*.26)*(.93+.14*n3); tj=mix(tj*.42,tj,b.x); vec3 resto=cor*1.12; float q=smoothstep(.615-w,.65,k)*(1.-ex); cor=mix(cor,resto,q); cor=mix(cor,tj,ex); cor*=1.-.35*ex*(1.-smoothstep(.655,.672,k)); } }
      if(pa<.5&&vNu.y>.5&&gr&&alt<.06){ vec3 b=fiada(pw,vec2(.94,.52),.014,.05); float v=abs(ns(vec3(pw*.55,3.))-.5)+abs(ns(vec3(pw*1.9,8.))-.5)*.22, terra=smoothstep(.60,.66,ns(vec3(pw*.23,5.))*.7+n2*.3); vec3 lj=cor*(.8+.34*b.z)*mix(vec3(1.05,.98,.93),vec3(.95,.96,1.07),hz(vec2(b.z*37.,5.))); lj*=(1.+b.y*.2)*(.94+.12*n3); lj=mix(lj*.45,lj,b.x); vec3 cim=cor*(.86+.24*n1)*(.95+.1*n3); float tr=smoothstep(.0035,.012+fwidth(v),v); cim*=mix(.48,1.,tr); cor=mix(lj,cim,smoothstep(.49,.5,ns(vec3(pw*.12,1.))*.75+n1*.25)); cor=mix(cor,vec3(.27,.17,.115)*(.85+.3*n3),terra*.8); gRug=.05; }` : ''}
      cor*=mix(vec3(.93,.94,1.05),vec3(1.05,1.01,.95),smoothstep(.35,.65,n1)); cor*=1.-.07*smoothstep(.5,.53,n2); cor*=mix(1.,mix(.74,1.03,smoothstep(0.,2.4,alt)),pa);
      gQ=0.; if(vBo.z>.035&&vBo.w>.035){ vec2 d=vBo.zw-abs(vBo.xy); float m=min(min(vBo.z,vBo.w)*.12,.035),e=min(d.x,d.y),w=fwidth(e); float q=1.-smoothstep(m*.55-w,m*.55+w,e); gQ=q; cor=mix(cor,cor*1.32+.02,q*(.45+.55*smoothstep(.35,.6,n3))); cor*=1.-.16*(1.-smoothstep(m,m*4.,e))*(1.-q);
        vec3 a=an.x>.5?vec3(0.,0.,-sign(vNu.x)):an.y>.5?vec3(1.,0.,0.):vec3(sign(vNu.z),0.,0.),b=an.y>.5?vec3(0.,0.,-sign(vNu.y)):vec3(0.,1.,0.); vec2 o=smoothstep(m*1.2+w,0.,d)*sign(vBo.xy); gN=(a*o.x+b*o.y)*.75; }
      diffuseColor.rgb=cor;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(roughness*mix(.86,.72,gQ)-gRug,.3,1.);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal=normalize(normal+(viewMatrix*vec4(gN,0.)).xyz);');
  }; mat.customProgramCacheKey = () => 'pint' + piso + tipo + det + tom; return mat;
}

export function oficina(cena, piso) {
  const P = (t, o = {}, tipo = 2, det = 0.5, tom = 0, nf = 0.5) => pintura(new THREE.MeshStandardMaterial({ map: TEX[t].map, normalMap: TEX[t].normalMap, normalScale: new THREE.Vector2(nf, nf), vertexColors: true, roughness: 0.92, ...o }), piso, tipo, det, tom);
  const liso = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, ...o });
  const L = {
    reboco: new Lote(P('reboco', {}, 0, 0.35, 0, 0.35), 4), pedra: new Lote(P('pedra', {}, 2, 0.8, 0.6, 0.7), 3.2), calcada: new Lote(P('calcada', {}, 2, 0.9, 1, 0.6), 4.2), tijolo: new Lote(P('tijolo', {}, 1, 0.12, 0, 0.2), 2.7),
    telha: new Lote(P('telha', {}, 2, 0.75, 0.5, 0.8), 2), madeira: new Lote(P('madeira', {}, 2, 0.7, 0.4, 0.7), 1.4), cantaria: new Lote(P('cantaria', {}, 2, 0.6, 0.3, 0.6), 2.4), concreto: new Lote(P('concreto', {}, 0, 0.3, 0, 0.35), 3), chapa: new Lote(P('chapa', { metalness: 0.12, roughness: 0.7 }, 2, 0.35, 0, 0.7), 1.6),
    azulejo: new Lote(P('concreto', {}, 2, 0.3), 1.6), liso: new Lote(P('concreto', {}, 2, 0.12, 0, 0.15), 2), metal: new Lote(liso({ metalness: 0.35, roughness: 0.55 })),
    vidro: new Lote(liso({ metalness: 0.9, roughness: 0.08, envMapIntensity: 1.5 })), planta: new Lote(liso({ roughness: 1 })), mato: new Lote(balanco(new THREE.MeshStandardMaterial({ map: texturaMato(), alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true, roughness: 0.75 }), 0.04, 'uv.y')),
    luz: new Lote(new THREE.MeshBasicMaterial({ vertexColors: true })),
    folha: new Lote(balanco(new THREE.MeshStandardMaterial({ map: texturaFolha(), alphaTest: 0.35, side: THREE.DoubleSide, vertexColors: true, roughness: 0.6 }), 0.16, 'uv.x*uv.x')),
    pano: new Lote(balanco(new THREE.MeshStandardMaterial({ map: TEX.tecido.map, normalMap: TEX.tecido.normalMap, side: THREE.DoubleSide, vertexColors: true, roughness: 0.95 }), 0.05, 'uv.y')),
  };
  L.lataria = new Lote(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1, clearcoat: 0.6, clearcoatRoughness: 0.25 }));
  L.luz.mat.color.setScalar(1.9); for (const k of ['folha', 'mato']) L[k].mat.alphaToCoverage = true; for (const [k, l] of Object.entries(L)) if (k !== 'luz') { l.sat = 0.8; l.ganho = 0.86; }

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
  // casca lisa a partir de anéis de pontos (carroceria e sacos)
  const casca = (an) => { const P = [], I = [], n = an[0].length; for (const a of an) for (const p of a) P.push(...p); for (let r = 0; r < an.length - 1; r++) for (let q = 0; q < n; q++) { const a = r * n + q, b = r * n + (q + 1) % n; I.push(a, b, a + n, b, b + n, a + n); } for (const r of [0, an.length - 1]) { const c = P.length / 3, m = [0, 1, 2].map((e) => an[r].reduce((t, p) => t + p[e], 0) / n); P.push(...m); for (let q = 0; q < n; q++) { const a = r * n + q, b = r * n + (q + 1) % n; r ? I.push(a, b, c) : I.push(b, a, c); } }
    let v = 0; for (let q = 0; q < I.length; q += 3) { const [a, b, c] = [I[q] * 3, I[q + 1] * 3, I[q + 2] * 3]; v += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) + P[a + 1] * (P[b + 2] * P[c] - P[b] * P[c + 2]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]); } if (v < 0) for (let q = 0; q < I.length; q += 3) [I[q], I[q + 1]] = [I[q + 1], I[q]];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
  const sup = (a, e) => { const c = Math.cos(a), q = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** e, Math.sign(q) * Math.abs(q) ** e]; }, volta = (n, f) => Array.from({ length: n }, (_, q) => f((q / n) * Math.PI * 2));
  const liga = (t, n) => { const o = []; for (let q = 0; q < t.length - 1; q++) { const [a, b, c, d] = [t[Math.max(0, q - 1)], t[q], t[q + 1], t[Math.min(t.length - 1, q + 2)]]; for (let r = 0; r < n; r++) { const u = r / n; o.push(b.map((_, e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * u + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * u * u + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * u * u * u))); } } o.push(t.at(-1)); return o; };
  // carro parado, carroceria modelada por seções; frente em +x local
  const gCorpo = casca(liga([[-2.11, 0.42, 0.72, 0.66], [-2.07, 0.33, 0.85, 0.77], [-1.9, 0.28, 0.925, 0.82], [-1.3, 0.25, 0.95, 0.845], [-0.3, 0.24, 0.945, 0.855], [0.6, 0.24, 0.93, 0.85], [1.15, 0.25, 0.89, 0.84], [1.7, 0.27, 0.82, 0.815], [2, 0.32, 0.75, 0.765], [2.09, 0.4, 0.66, 0.68]], 3).map(([x, a, b, w]) => volta(28, (t) => { const [c, q] = sup(t, 0.42); return [x, (a + b) / 2 + q * (b - a) / 2, c * w * (1 - Math.max(0, -q) * 0.07)]; })));
  const cabine = (l) => casca(l.map(([y, a, b, w]) => volta(32, (t) => { const [c, q] = sup(t, 0.34); return [(a + b) / 2 + c * (b - a) / 2, y, q * w]; }))), gVidro = cabine([[0.86, -1.66, 1.16, 0.765], [1.1, -1.36, 0.83, 0.69], [1.36, -1.02, 0.44, 0.61]]), gTeto = cabine([[1.345, -1.09, 0.5, 0.632], [1.385, -1.06, 0.46, 0.62], [1.42, -0.98, 0.37, 0.57], [1.437, -0.78, 0.18, 0.42]]);
  const gPneu = new THREE.LatheGeometry([[0.19, -0.1], [0.28, -0.105], [0.31, -0.08], [0.315, 0], [0.31, 0.08], [0.28, 0.105], [0.19, 0.1]].map(([a, b]) => new THREE.Vector2(a, b)), 28), gAba = new THREE.TorusGeometry(0.375, 0.022, 8, 26, Math.PI);
  const carro = (x, z, y = 0, ry = 0, c = 0x5a6066, queimado = false) => {
    const M = mat4(x, y, z, 0, ry, 0), cor = queimado ? 0x2a2522 : c, k = queimado ? 'chapa' : 'lataria', em = (l, g, m, co) => L[l].geo(g, M.clone().multiply(m), co), p = (l, w, h, d, a, b, e, co, rz = 0, rx = 0) => em(l, new THREE.BoxGeometry(w, h, d), mat4(a, b, e, rx, 0, rz), co);
    const haste = (a, b, t, e, co = cor) => { const o = new THREE.Object3D(); o.position.copy(a).add(b).multiplyScalar(0.5); o.lookAt(b); o.updateMatrix(); em(k, new THREE.BoxGeometry(t, e, a.distanceTo(b)), o.matrix, co); };
    em(k, gCorpo, mat4(), cor); em(queimado ? 'metal' : 'vidro', gVidro, mat4(), queimado ? 0x0c0b0a : 0x20282c); em(k, gTeto, mat4(), cor);
    for (const s of [-1, 1]) {
      haste(V(1.12, 0.87, s * 0.735), V(0.44, 1.37, s * 0.6), 0.05, 0.06); haste(V(-1.6, 0.87, s * 0.735), V(-1.03, 1.37, s * 0.6), 0.05, 0.075); haste(V(-0.26, 0.88, s * 0.765), V(-0.3, 1.37, s * 0.618), 0.03, 0.085, queimado ? cor : 0x131516); haste(V(-1.5, 0.925, s * 0.782), V(1.1, 0.9, s * 0.782), 0.02, 0.018, 0x0d0e0f);
      for (const a of [-1.28, 1.3]) { const yy = queimado ? 0.25 : 0.31, R = mat4(a, yy, s * 0.75, Math.PI / 2); em('liso', new THREE.CylinderGeometry(0.372, 0.372, 0.05, 28), mat4(a, 0.33, s * 0.822, Math.PI / 2), 0x040505); em(k, gAba, mat4(a, 0.33, s * 0.842), cor); em('liso', gPneu, mat4(a, yy, s * 0.768, Math.PI / 2), 0x131415); em('metal', new THREE.CylinderGeometry(0.192, 0.192, 0.13, 24), mat4(a, yy, s * 0.785, Math.PI / 2), queimado ? 0x4a3226 : 0x2c2e30); for (let q = 0; q < 5; q++) { const t = q * 1.2566; p('metal', 0.055, 0.17, 0.02, a - Math.sin(t) * 0.1, yy + Math.cos(t) * 0.1, s * 0.856, queimado ? 0x5a3a28 : 0x85898c, t); } em('metal', new THREE.CylinderGeometry(0.045, 0.045, 0.03, 14), mat4(a, yy, s * 0.862, Math.PI / 2), queimado ? 0x5a3a28 : 0x9a9ea1); }
      for (const a of [0.82, -0.28]) p('liso', 0.009, 0.52, 0.012, a, 0.62, s * 0.849, 0x070809); p('liso', 1.12, 0.009, 0.012, 0.27, 0.345, s * 0.842, 0x070809); p('metal', 0.15, 0.026, 0.03, -0.12, 0.79, s * 0.852, 0x101213); p('liso', 1.95, 0.075, 0.02, 0.01, 0.52, s * 0.856, 0x141617); p('liso', 1.9, 0.07, 0.03, 0.01, 0.285, s * 0.835, 0x0c0d0e);
      p('liso', 0.03, 0.05, 0.05, 0.8, 0.95, s * 0.79, 0x101213); em('liso', casca(volta(9, (t) => t).slice(0, 5).map((_, q) => volta(12, (t) => { const [c2, q2] = sup(t, 0.6), f = [0.7, 1, 1, 0.95, 0.8][q]; return [0.78 - q * 0.025, 1.0 + q2 * 0.06 * f, s * (0.88 + c2 * 0.085 * f)]; }))), mat4(), 0x141617);
      if (!queimado) { p('metal', 0.05, 0.15, 0.36, 2.045, 0.6, s * 0.49, 0x1a1c1e); p('vidro', 0.05, 0.12, 0.27, 2.06, 0.6, s * 0.455, 0xb9bfbd); p('liso', 0.05, 0.12, 0.07, 2.045, 0.6, s * 0.635, 0x9a5a22); p('liso', 0.05, 0.17, 0.28, -2.075, 0.69, s * 0.53, 0x5e1210); p('liso', 0.055, 0.05, 0.28, -2.075, 0.645, s * 0.53, 0xa79c92); }
      p('metal', 0.5, 0.012, 0.014, 0.95, 0.925, s * 0.3, 0x0c0d0e, -0.05); }
    p('liso', 0.04, 0.12, 0.6, 2.065, 0.6, 0, 0x090a0b); for (let q = 0; q < 4; q++) p('metal', 0.045, 0.008, 0.58, 2.07, 0.56 + q * 0.027, 0, 0x34383a); for (const a of [-1, 1]) { em('liso', casca(liga([[-0.8, 0.86], [-0.7, 1], [0, 1.05], [0.7, 1], [0.8, 0.86]], 2).map(([zz, f]) => volta(12, (t) => { const [c2, q2] = sup(t, 0.55); return [a * (2.03 * f ** 0.25) + c2 * 0.075, 0.385 + q2 * 0.085, zz]; }))), mat4(), 0x17191a); p('liso', 0.02, 0.1, 0.36, a * 2.135, 0.39, 0, 0xa6a49c); p('liso', 0.022, 0.05, 0.28, a * 2.137, 0.385, 0, 0x24262a); }
    p('metal', 0.5, 0.004, 1.25, 1.5, 0.857, 0, 0x0a0b0c, -0.13); for (const e of [0.62, -0.62]) p('liso', 0.85, 0.008, 0.008, 1.45, 0.866, e, 0x070809, -0.13); if (!queimado) p('metal', 0.006, 0.45, 0.006, -0.9, 1.6, 0.4, 0x0d0e0f, 0.35);
    const v = Math.abs(Math.sin(ry)) > 0.7, q = (a, b, h) => colisor(x - (v ? b : a), y, z - (v ? a : b), x + (v ? b : a), y + h, z + (v ? a : b)); q(2.1, 0.86, 0.9); q(1.05, 0.78, 1.42); const [a, b] = v ? [0.8, 2] : [2, 0.8]; contato(x - a, z - b, x + a, z + b, y, 0.7, 0.85);
  };
  // trincheira de sacos de areia: sacos achatados, caídos nas pontas, com a boca costurada
  const saco = new THREE.SphereGeometry(1, 12, 7); { const P = saco.attributes.position, e = (v, n) => Math.sign(v) * Math.abs(v) ** n; for (let q = 0; q < P.count; q++) { const X = e(P.getX(q), 0.62), Y = e(P.getY(q), 0.8), Z = e(P.getZ(q), 0.75); P.setXYZ(q, X * (1 + 0.05 * Math.sin(Z * 5)), Y * (1 - 0.3 * X ** 4) - 0.35 * X * X + Math.sin(X * 7 + Z * 4) * 0.07, Z * (1 - 0.16 * X ** 4)); } saco.computeVertexNormals(); }
  const sacos = (x, z, y = 0, w = 2.4, e = 'x', n = 4) => { const F = Math.round(n * 0.23 / 0.155), N = Math.round(w / 0.5); for (let f = 0; f < F; f++) for (let k = 0; k < N - (f % 2); k++) for (const l of [-1, 1]) { const a = -w / 2 + 0.25 + k * (w / N) + (f % 2) * 0.25, r = (sr() - 0.5) * 0.16, d = l * 0.13 + (sr() - 0.5) * 0.04, g = e === 'x' ? 0 : Math.PI / 2, co = [0x857a62, 0x776d58, 0x6d6452, 0x7f7660][(k * 3 + f + (l > 0 ? 1 : 0)) % 4]; L.pano.geo(saco, mat4(e === 'x' ? x + a : x + d, y + 0.1 + f * 0.155, e === 'x' ? z + d : z + a, 0, g + r, (sr() - 0.5) * 0.08, 0.275, 0.098, 0.15), co); }
    const a = e === 'x' ? w / 2 : 0.26, b = e === 'x' ? 0.26 : w / 2; colisor(x - a, y, z - b, x + a, y + n * 0.23, z + b); contato(x - a, z - b, x + a, z + b, y, 0.6, 0.6); };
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
    const nf = 30;
    for (let f = 0; f < nf; f++) {
      const g = (f / nf) * 6.283 + sr() * 0.3, el = 1.05 - (f % 5) * 0.36, comp = 2.5 + sr() * 0.7, S = 7, dx = Math.cos(g), dz = Math.sin(g), pos = [], uv = [], idx = [], nor = [];
      let px = 0, py = 0;
      for (let k = 0; k <= S; k++) {
        const t = k / S, an = el - t * 1.55; if (k) { px += Math.cos(an) * comp / S; py += Math.sin(an) * comp / S; }
        for (const s of [-1, 1]) { pos.push(topo.x + dx * px - dz * s * 0.42, topo.y + py - 0.14, topo.z + dz * px + dx * s * 0.42); uv.push(t, s * 0.5 + 0.5); nor.push(-Math.sin(an) * dx * 0.5, 1, -Math.sin(an) * dz * 0.5); }
        if (k < S) { const b = k * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
      }
      const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); ge.setIndex(idx);
      L.folha.geo(ge, mat4(), 0xffffff);
    }
    for (let k = 0; k < 5; k++) L.liso.geo(ico, mat4(topo.x + Math.cos(k * 1.3) * 0.26, topo.y - 0.28, topo.z + Math.sin(k * 1.3) * 0.26, 0, 0, 0, 0.17), 0x6b6a40);
    colisor(x - 0.2, y, z - 0.2, x + 0.2, y + 5, z + 0.2); contato(x - 0.15, z - 0.15, x + 0.15, z + 0.15, y, 0.7);
  };
  // fios de luz
  const fio = (a, b, folga = 0.6) => { const pt = (t) => { const p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * folga; return p; }; for (let k = 0; k < 14; k++) { const p = pt(k / 14), q2 = pt((k + 1) / 14), o = new THREE.Object3D(); o.position.copy(p).add(q2).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), q2.clone().sub(p).normalize()); o.updateMatrix(); L.metal.geo(new THREE.CylinderGeometry(0.02, 0.02, p.distanceTo(q2) * 1.02, 5), o.matrix, 0x17191a); } };
  // morros e casinhas ao longe
  const morro = (x, z, r, h, c) => {
    const g = new THREE.SphereGeometry(1, 90, 46, 0, 6.29, 0, Math.PI / 2), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const a = p.getX(k), b = p.getY(k), d = p.getZ(k), n = 1 + 0.07 * Math.sin(a * 7 + z) + 0.06 * Math.sin(d * 9 + x) + 0.04 * Math.sin(b * 15 + a * 11) + 0.018 * Math.sin(a * 41 + d * 23) * Math.sin(b * 37 + d * 31) + 0.012 * Math.sin(a * 83 - d * 71); p.setXYZ(k, a * n, b * n, d * n); }
    g.computeVertexNormals(); L.planta.geo(g, mat4(x, -3, z, 0, 0, 0, r, h, r * 0.8), c);
  };
  const lampadas = []; // luz de cada luminária do mapa
  const fechar = () => { // cada material vira uma malha só
  for (const [k, l] of Object.entries(L)) if (l.i.length) for (const m of l.fatias(40, !['luz', 'vidro', 'azulejo', 'mato'].includes(k))) { m.name = k; cena.add(m); }
  const ga = new THREE.BufferGeometry(); ga.setAttribute('position', new THREE.Float32BufferAttribute(ao.p, 3)); ga.setAttribute('color', new THREE.Float32BufferAttribute(ao.c, 4)); ga.setIndex(ao.i);
  const ma = new THREE.Mesh(ga, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }));
  ma.renderOrder = 1; cena.add(ma); iluminarTudo(cena); return lampadas.length ? assar(lampadas) : null;
  };
  return { cena, L, lampadas, contato, solido, sr, tufo, flor, arbusto, caixote, barril, conteiner, jersey, carro, sacos, poeira, canteiro, banco, barraca, palmeira, fio, morro, fechar };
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
    tarde.value = a.tarde; cena.fog.color.set(a.nevoa); cena.fog.density = a.densidade; sol.color.set(a.sol); sol.intensity = a.forca; hemi.color.set(a.ceu); hemi.groundColor.set(a.chao); hemi.intensity = a.hemi; piso.material.color.set(a.rebate ?? 0xa8967e);
    cena.environment?.dispose(); cena.environment = pm.fromScene(cs2, 0, 0.1, 100).texture; cena.environmentIntensity = cena.userData.reflexo = a.reflexo ?? 0.55;
  } };
}
