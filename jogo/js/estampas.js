// Estampas animadas, desenhadas no shader e usadas nas skins de arma e nos trajes dos agentes.
import * as THREE from 'three';
export const tempoEst = { value: 0 };
export const TIPO = { camuflagem: 1, pintada: 2, calcadao: 3, circuito: 4, magma: 5, aurora: 6, cosmo: 7, grafite: 8, chama: 9 };
export const GLSL = `
uniform float eT,eK;uniform vec3 e1,e2,e3;
float eh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 eh2(vec2 p){float n=eh(p);return vec2(n,eh(p+n+7.1));}
float en(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(eh(i),eh(i+vec2(1,0)),f.x),mix(eh(i+vec2(0,1)),eh(i+vec2(1,1)),f.x),f.y);}
float ef(vec2 p){return en(p)*.55+en(p*2.1+3.7)*.3+en(p*4.3+9.1)*.15;}
vec2 ev(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=g+eh2(i+g)*.8+.1-f;float d=dot(o,o);if(d<a){b=a;a=d;}else if(d<b)b=d;}return sqrt(vec2(a,b));}
// p em metros na escala da arma; devolve cor e quanto brilha
vec4 estampa(vec3 p,vec3 n){
  vec3 a=abs(n);vec2 u=a.x>=a.y&&a.x>=a.z?p.zy:a.y>=a.z?p.zx:p.xy;float t=eK;
  if(eT<1.5){float k=ef(u*22.),j=ef(u*31.+19.);vec3 c=mix(e1,e2,step(.5,k));return vec4(mix(c,e3,step(.6,j)),0.);}
  if(eT<2.5){vec2 v=ev(u*34.);float r=v.x+.12*en(u*160.);float anel=smoothstep(.2,.26,r)*(1.-smoothstep(.4,.46,r))*step(.3,en(u*75.));vec3 c=mix(e1,e1*.78,ef(u*14.));c=mix(c,e3,1.-smoothstep(.2,.27,r));return vec4(mix(c,e2,anel),0.);}
  if(eT<3.5){float s=sin(u.y*150.+sin(u.x*52.)*2.6);return vec4(mix(e1,e2,smoothstep(-.12,.12,s)),0.);}
  if(eT<4.5){vec2 q=u*42.,i=floor(q),f=fract(q)-.5;float r=eh(i),l=r<.35?abs(f.x):r<.7?abs(f.y):min(abs(f.x+f.y-.5),abs(f.x+f.y+.5))*.7;float li=1.-smoothstep(.045,.085,l),no=step(.86,eh(i+3.3))*(1.-smoothstep(.13,.19,length(f)));float g=max(li,no),pu=.35+.65*pow(.5+.5*sin(t*2.6-u.x*24.+r*2.),3.);return vec4(mix(mix(e1,e2,step(.8,eh(i+9.))*.5),e3,g),g*pu*1.5);}
  if(eT<5.5){vec2 w=u+.006*vec2(ef(u*50.+t*.15),ef(u*50.+7.));vec2 v=ev(w*26.);float g=1.-smoothstep(.02,.15,v.y-v.x),q=.55+.45*sin(t*1.7+ef(u*9.)*12.);return vec4(mix(mix(e1,e2,ef(u*60.)*.6),mix(e3,vec3(1.,.82,.35),g*q),g),g*(.7+q)*1.3);}
  if(eT<6.5){float h=ef(u*7.+t*.05)*1.6+u.x*2.2+t*.07;vec3 c=.55+.45*cos(6.283*(h+vec3(0.,.33,.67)));c=mix(c,e1,.18);float f=pow(1.-abs(sin(h*9.)),6.);return vec4(c*.42+f*.14,.02+f*.1);}
  if(eT<7.5){vec2 w=u*9.+vec2(t*.02,0.);float k=ef(w+ef(w*1.7)*1.4);vec3 c=mix(e1,e2,smoothstep(.36,.62,k));c=mix(c,e3,smoothstep(.56,.8,k));vec2 q=u*95.,i=floor(q);float s=step(.88,eh(i))*(1.-smoothstep(.06,.24,length(fract(q)-.5)))*(.5+.5*sin(t*3.+eh(i+1.)*20.));return vec4(c+s,smoothstep(.45,.8,k)*.55+s*2.);}
  if(eT<8.5){float k=ef(u*11.),j=ef(u*13.+31.),l=ef(u*9.+57.);vec3 c=e1;c=mix(c,e2,smoothstep(.5,.52,k));c=mix(c,e3,smoothstep(.55,.57,j));c=mix(c,vec3(.42,.37,.27),smoothstep(.62,.64,l));float o=max(max(1.-smoothstep(.0,.018,abs(k-.5)),1.-smoothstep(.0,.018,abs(j-.55))),0.);c=mix(c,vec3(.04),o*.85);vec2 q=u*70.;c=mix(c,vec3(.45),step(.9,eh(floor(q)))*(1.-smoothstep(.12,.25,length(fract(q)-.5))));return vec4(c,0.);}
  float y=ef(vec2(u.x*16.+t*.9,u.y*34.))+u.x*1.9+.25;float k=smoothstep(.45,.95,y),m=smoothstep(.75,1.15,y);return vec4(mix(mix(e1,e2,k),e3,m),k*.35+m*.9);
}
`;
export function unifEstampa(s) { const c = s?.e || [0, 0, 0]; return { eT: { value: s ? TIPO[s.tipo] || 0 : 0 }, eK: tempoEst, e1: { value: new THREE.Color(c[0]) }, e2: { value: new THREE.Color(c[1]) }, e3: { value: new THREE.Color(c[2]) } }; }
