// Oclusão de ambiente: calculada em meia resolução, desfocada respeitando a profundidade e só então aplicada, sem granulado.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
// pulso que varre o mapa: uma faixa de luz que percorre paredes e chão
const U = { on: 0, t: 0, dur: 1, R: 40, p: new THREE.Vector3(), c: new THREE.Color() };
export function pulsar(p, c, R, dur) { U.on = 1; U.t = 0; U.dur = Math.max(0.9, dur); U.R = R; U.p.copy(p); U.c.set(c); }
export function passoPulso(dt) { if (U.on && (U.t += dt) > U.dur) U.on = 0; }
const _v = new THREE.Vector3(), VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const PROF = 'uniform highp sampler2D tD;uniform vec2 k,pl;varying vec2 u;float lz(vec2 p){float d=texture2D(tD,p).r*2.-1.;return 2.*pl.x*pl.y/(pl.y+pl.x-d*(pl.y-pl.x));}vec3 vp(vec2 p){float z=lz(p);return vec3((p*2.-1.)*k*z,-z);}';
const mat = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
export class Oclusao extends Pass {
  constructor(camera) {
    super(); this.cam = camera; this.ao = true; this.needsSwap = true;
    const o = { type: THREE.HalfFloatType, format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }; this.a = new THREE.WebGLRenderTarget(4, 4, o); this.b = new THREE.WebGLRenderTarget(4, 4, o);
    const D = { value: null }, k = { value: new THREE.Vector2() }, pl = { value: new THREE.Vector2() }, px = { value: new THREE.Vector2() }; this.u = { D, k, pl, px };
    this.mA = mat({ tD: D, k, pl, px }, PROF + `uniform vec2 px;
      void main(){vec3 P=vp(u);float z=-P.z;if(z>60.){gl_FragColor=vec4(1.,z,0.,1.);return;}
        vec3 l=P-vp(u-vec2(px.x,0.)),r=vp(u+vec2(px.x,0.))-P,b=P-vp(u-vec2(0.,px.y)),t=vp(u+vec2(0.,px.y))-P; vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t));
        vec2 g=floor(mod(gl_FragCoord.xy,4.));float a=6.283*fract((g.x*4.+g.y)*.0625*7.+.03),o=0.;
        for(int i=0;i<12;i++){float f=(float(i)+.5)/12.,R=mix(.06,1.0,f*f);a+=2.39996;vec2 q=u+vec2(cos(a),sin(a))*R/(z*2.*k);if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)continue;vec3 v=vp(q)-P;float m=length(v);o+=max(0.,dot(n,v)/(m+.02)-.14)*smoothstep(1.5,.3,m);}
        gl_FragColor=vec4(mix(1.,max(.3,1.-o/12.*2.2),smoothstep(60.,34.,z)),z,0.,1.);}`);
    this.mB = mat({ t: { value: null }, e: { value: new THREE.Vector2() } }, `uniform sampler2D t;uniform vec2 e;varying vec2 u;void main(){vec2 c=texture2D(t,u).rg;float s=c.r,w=1.;for(int i=-3;i<=3;i++){if(i==0)continue;vec2 q=texture2D(t,u+e*float(i)).rg;float k=exp(-float(i*i)*.12)*max(0.,1.-abs(q.g-c.g)/(c.g*.03+.04));s+=q.r*k;w+=k;}gl_FragColor=vec4(s/w,c.g,0.,1.);}`);
    this.mC = mat({ tDiffuse: { value: null }, tA: { value: null }, tD: D, k, pl, ao: { value: 1 }, px, pu: { value: new THREE.Vector4() }, pc: { value: new THREE.Vector4() } }, PROF + `uniform sampler2D tDiffuse,tA;uniform vec2 px;uniform float ao;uniform vec4 pu,pc;
      void main(){vec4 c=texture2D(tDiffuse,u);vec3 P=vp(u);float z=-P.z;
        if(pc.a>0.&&z<200.){float d=length(P-pu.xyz)-pu.w,b=smoothstep(.35,0.,abs(d))*1.4+smoothstep(-9.,0.,d)*step(d,0.)*.22;c.rgb+=pc.rgb*b*pc.a*(.35+dot(c.rgb,vec3(.4)));}
        if(ao>.5&&z<60.){vec2 g=u/px-.5,f=fract(g),b=(floor(g)+.5)*px;float s=0.,w=0.;for(int i=0;i<4;i++){vec2 q=vec2(float(i&1),float(i>>1));vec2 a=texture2D(tA,b+q*px).rg;float m=mix(1.-f.x,f.x,q.x)*mix(1.-f.y,f.y,q.y)*max(.001,1.-abs(a.g-z)/(z*.03+.05));s+=a.r*m;w+=m;}float o=s/max(w,1e-4);c.rgb*=mix(vec3(o),vec3(1.),vec3(.12,.02,.14)*(1.-o));}
        gl_FragColor=c;}`);
    this.q = new FullScreenQuad(this.mA);
  }
  setSize(w, h) { const a = Math.max(2, Math.ceil(w / 2)), b = Math.max(2, Math.ceil(h / 2)); this.a.setSize(a, b); this.b.setSize(a, b); this.u.px.value.set(1 / a, 1 / b); }
  render(r, w, le) {
    const c = this.cam, t = Math.tan((c.fov * Math.PI) / 360) / c.zoom, d = (m, alvo) => { this.q.material = m; r.setRenderTarget(alvo); this.q.render(r); }; this.u.D.value = le.depthTexture; this.u.k.value.set(t * c.aspect, t); this.u.pl.value.set(c.near, c.far);
    if (this.ao) { const p = this.u.px.value; d(this.mA, this.a); this.mB.uniforms.t.value = this.a.texture; this.mB.uniforms.e.value.set(p.x, 0); d(this.mB, this.b); this.mB.uniforms.t.value = this.b.texture; this.mB.uniforms.e.value.set(0, p.y); d(this.mB, this.a); }
    const k = U.t / U.dur, C = this.mC.uniforms; C.pu.value.set(..._v.copy(U.p).applyMatrix4(c.matrixWorldInverse), U.R * (1 - (1 - k) ** 1.7)); C.pc.value.set(U.c.r, U.c.g, U.c.b, U.on ? Math.min(1, (1 - k) * 2.5) : 0); C.ao.value = this.ao ? 1 : 0; C.tDiffuse.value = le.texture; C.tA.value = this.a.texture; d(this.mC, this.renderToScreen ? null : w);
  }
}
