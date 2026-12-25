// Partículas em quadros instanciados: fumaça iluminada pelo sol, chama que se desfaz, faísca esticada e brilho.
import * as THREE from 'three';
import { clamp, rnd } from './estado.js';

export const BRILHO = 0, CHAMA = 1, FUMACA = 2, RISCO = 3;
// ruído em blocos que se repete, para montar os tufos
function tufos() {
  const N = 256, T = N * 2, dados = new Uint8Array(T * T * 4), tab = new Float32Array(4096); let s = 7; for (let i = 0; i < 4096; i++) tab[i] = (s = (s * 16807) % 2147483647) / 2147483647;
  const h = (x, y, o) => tab[(x * 53 + y * 971 + o * 389) & 4095], rn = (x, y, o) => { const a = Math.floor(x), b = Math.floor(y); let f = x - a, g = y - b; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return (h(a, b, o) * (1 - f) + h(a + 1, b, o) * f) * (1 - g) + (h(a, b + 1, o) * (1 - f) + h(a + 1, b + 1, o) * f) * g; };
  const fb = (x, y, o) => rn(x, y, o) * 0.5 + rn(x * 2.1, y * 2.1, o + 1) * 0.26 + rn(x * 4.3, y * 4.3, o + 2) * 0.14 + rn(x * 8.7, y * 8.7, o + 3) * 0.1;
  for (let c = 0; c < 4; c++) {
    const A = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = (x + 0.5) / N * 2 - 1, v = (y + 0.5) / N * 2 - 1, w = fb(u * 2.2 + 9 + c * 17, v * 2.2 + 5, c * 7) - 0.5, r = Math.hypot(u + w * 0.55, v + (fb(u * 2.2 + 31, v * 2.2 + c * 9, c * 7 + 3) - 0.5) * 0.55), bo = clamp((1 - Math.hypot(u, v)) * 5, 0, 1); A[y * N + x] = clamp((0.92 - r) * 1.25 + (fb(u * 3.4 + 50, v * 3.4 + 20 + c * 11, c * 7 + 5) - 0.5) * 1.15, 0, 1) * bo; }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const p = (i, j) => A[clamp(y + j, 0, N - 1) * N + clamp(x + i, 0, N - 1)], k = ((y + (c >> 1) * N) * T + x + (c & 1) * N) * 4; dados[k] = p(0, 0) * 255; dados[k + 1] = clamp((p(-3, 0) - p(3, 0)) * 1.6 + 0.5, 0, 1) * 255; dados[k + 2] = clamp((p(0, -3) - p(0, 3)) * 1.6 + 0.5, 0, 1) * 255; dados[k + 3] = clamp(fb(x / N * 9 + c * 5, y / N * 9, c * 7 + 6), 0, 1) * 255; }
  }
  const t = new THREE.DataTexture(dados, T, T); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
let atlas; export const texTufos = () => (atlas ??= tufos());
export const luzFumaca = { sol: { value: new THREE.Vector3(0, 1, 0) }, corSol: { value: new THREE.Color(1.5, 1.25, 1) }, corCeu: { value: new THREE.Color(0.55, 0.6, 0.7) } };

const VS = `attribute vec3 iPos,iVel;attribute vec4 iCor,iDado;varying vec4 vC;varying vec2 vQ,vUv;varying vec3 vD;varying float vR;
void main(){float t=iDado.z,tam=iDado.x;vec4 p=modelViewMatrix*vec4(iPos,1.);vec2 q=position.xy;vQ=q*2.;vR=iDado.y;vC=iCor;float v=floor(mod(t,4.)+.01);vD=vec3(floor(t*.25+.01),iDado.w,v);
vUv=(q+.5)*.5*.985+.004+vec2(mod(v,2.),floor(v*.5))*.5;
if(vD.x>2.5){vec3 w=(modelViewMatrix*vec4(iVel,0.)).xyz;float l=length(w.xy);vec2 d=l>.001?w.xy/l:vec2(0.,1.);float L=tam+min(l*.035,tam*14.);p.xy+=d*q.y*L+vec2(-d.y,d.x)*q.x*tam*.42;}
else{float c=cos(vR),s=sin(vR);p.xy+=vec2(q.x*c-q.y*s,q.x*s+q.y*c)*tam;}
vC.a*=smoothstep(.12,.12+min(.9,tam*.45),-p.z);gl_Position=tam<=0.?vec4(2.,2.,2.,1.):projectionMatrix*p;}`;
const FS = `uniform sampler2D tx;uniform vec3 sol,corSol,corCeu;varying vec4 vC;varying vec2 vQ,vUv;varying vec3 vD;varying float vR;
void main(){float id=vD.y,d=length(vQ);
if(vD.x<.5){float a=pow(max(0.,1.-d),2.2)+smoothstep(.34,.05,d)*.8;gl_FragColor=vec4(vC.rgb*a*vC.a,0.);return;}
if(vD.x>2.5){float a=pow(max(0.,1.-abs(vQ.x)),1.6)*smoothstep(1.,.2,abs(vQ.y));gl_FragColor=vec4(vC.rgb*a*vC.a,0.);return;}
vec4 t=texture2D(tx,vUv);
if(vD.x<1.5){float e=id*id*.75+.02,k=t.r*(.55+.65*t.a),a=smoothstep(e,e+.22,k),q=clamp((k-e)*1.9*(1.15-id*.75),0.,1.);vec3 c=mix(vC.rgb*vec3(.42,.2,.13),vC.rgb,smoothstep(.05,.42,q));c=mix(c,vC.rgb*.55+vec3(1.5,1.25,.9)*max(vC.r,max(vC.g,vC.b))*.62,smoothstep(.4,.95,q));gl_FragColor=vec4(c*a*vC.a,a*vC.a*.32*id);return;}
float e=id*.5,a=smoothstep(e*.75,e+.42,t.r*(.6+.55*t.a));if(a<.004)discard;vec2 n=(t.gb-.5)*2.;float c=cos(vR),s=sin(vR);n=vec2(n.x*c-n.y*s,n.x*s+n.y*c);vec3 N=normalize(vec3(n*1.5+vec2(vQ.x*c-vQ.y*s,vQ.x*s+vQ.y*c)*.55,.62));
float l=dot(N,sol)*.5+.5;vec3 b=vC.rgb*(corCeu*(.55+.3*N.y)+corSol*l*l*.95);gl_FragColor=vec4(b*a*vC.a,a*vC.a);}`;

export class Particulas {
  constructor(n) {
    Object.assign(this, { n, k: 0, d: Array.from({ length: n }, () => ({ vida: 0 })) }); const g = (this.g = new THREE.InstancedBufferGeometry()), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); this.a = {};
    for (const [a, s] of [['iPos', 3], ['iVel', 3], ['iCor', 4], ['iDado', 4]]) g.setAttribute(a, (this.a[a] = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage)));
    this.mat = new THREE.ShaderMaterial({ uniforms: { tx: { value: texTufos() }, ...luzFumaca }, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
    this.m = new THREE.Mesh(g, this.mat); this.m.frustumCulled = false; g.instanceCount = 0;
  }
  solta(o) { const p = this.d[this.k]; this.k = (this.k + 1) % this.n; p.grav = 0; p.arr = 0; p.vx = p.vy = p.vz = 0; p.a = 1; p.t2 = undefined; p.tipo = BRILHO; p.giro = 0; p.rot = rnd(6.283); p.var = (Math.random() * 4) | 0; p.chao = 0; Object.assign(p, o); p.v0 = p.vida; }
  passo(dt) {
    const P = this.a.iPos.array, W = this.a.iVel.array, C = this.a.iCor.array, D = this.a.iDado.array; let j = 0;
    for (let i = 0; i < this.n; i++) { // só as vivas ocupam lugar no desenho
      const p = this.d[i]; if (p.vida <= 0) continue; p.vida -= dt; if (p.vida <= 0) continue;
      const f = p.vida / p.v0, id = 1 - f, k = Math.exp(-p.arr * dt); p.vy -= p.grav * dt; p.vx *= k; p.vy *= k; p.vz *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.giro * dt;
      if (p.grav > 0 && p.y < p.chao + 0.03) { p.y = p.chao + 0.03; p.vy *= -0.4; p.vx *= 0.6; p.vz *= 0.6; }
      const a = j * 3, b = j * 4; P[a] = p.x; P[a + 1] = p.y; P[a + 2] = p.z; W[a] = p.vx; W[a + 1] = p.vy; W[a + 2] = p.vz; C[b] = p.c.r; C[b + 1] = p.c.g; C[b + 2] = p.c.b;
      C[b + 3] = p.a * Math.min(1, id * 10 + 0.2) * (p.tipo === FUMACA ? Math.min(1, f * 2.2) : Math.min(1, f * 3)); D[b] = p.t1 + ((p.t2 ?? p.t1) - p.t1) * (p.tipo === FUMACA ? 1 - f * f : id); D[b + 1] = p.rot; D[b + 2] = p.tipo * 4 + p.var; D[b + 3] = id; j++;
    }
    this.g.instanceCount = j; for (const a in this.a) { const t = this.a[a]; t.clearUpdateRanges(); t.addUpdateRange(0, j * t.itemSize); t.needsUpdate = true; } this.m.visible = j > 0;
  }
}
