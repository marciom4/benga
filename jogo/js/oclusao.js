// Oclusão de ambiente em espaço de tela: escurece cantos e encontros de parede com chão.
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
export class Oclusao extends ShaderPass {
  constructor(camera) {
    super({ uniforms: { tDiffuse: { value: null }, tD: { value: null }, k: { value: new THREE.Vector2() }, pl: { value: new THREE.Vector2() }, asp: { value: 1 } },
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `uniform sampler2D tDiffuse;uniform highp sampler2D tD;uniform vec2 k,pl;varying vec2 u;
      float lz(vec2 p){float d=texture2D(tD,p).r*2.-1.;return 2.*pl.x*pl.y/(pl.y+pl.x-d*(pl.y-pl.x));}
      vec3 vp(vec2 p){float z=lz(p);return vec3((p*2.-1.)*k*z,-z);}
      void main(){vec4 c=texture2D(tDiffuse,u);vec3 P=vp(u);float z=-P.z;if(z>70.){gl_FragColor=c;return;}
        vec3 n=normalize(cross(dFdx(P),dFdy(P)));float a=6.283*fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))),o=0.;
        for(int i=0;i<12;i++){float f=(float(i)+.5)/12.,r=mix(.08,1.1,f*f);a+=2.39996;vec2 q=u+vec2(cos(a),sin(a))*r/(z*2.*k);if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)continue;vec3 v=vp(q)-P;float l=length(v);o+=max(0.,dot(n,v)/(l+.02)-.12)*smoothstep(1.6,.3,l);}
        c.rgb*=mix(1.,max(.28,1.-o/12.*2.3),smoothstep(70.,35.,z));gl_FragColor=c;}` });
    this.cam = camera;
  }
  render(r, w, le, dt, m) { const c = this.cam, t = Math.tan((c.fov * Math.PI) / 360) / c.zoom; this.uniforms.tD.value = le.depthTexture; this.uniforms.k.value.set(t * c.aspect, t); this.uniforms.pl.value.set(c.near, c.far); super.render(r, w, le, dt, m); }
}
