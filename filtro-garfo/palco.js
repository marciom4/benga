// Fundo do palco, brilhos e fumaça.
import * as THREE from './vendor/three.module.min.js';

const PALETAS = {
  azul: { ceu: ['#070b24', '#0c2a63', '#23160f'], telao: ['#2f74f2', '#0b3fc4', '#06123f'], feixe: '120,170,255', canto: '#e87a35' },
  rosa: { ceu: ['#1c0620', '#6a1458', '#2a0d14'], telao: ['#ff7db4', '#c81f78', '#3d0a35'], feixe: '255,150,210', canto: '#ffb13c' },
};

export function pintarPalco(tela, w, h, nome) {
  const pal = PALETAS[nome] ?? PALETAS.azul;
  tela.width = w; tela.height = h;
  const g = tela.getContext('2d');
  const grad = (x0, y0, x1, y1, cores) => { const d = g.createLinearGradient(x0, y0, x1, y1); cores.forEach((c, i) => d.addColorStop(i / (cores.length - 1), c)); return d; };
  g.fillStyle = grad(0, 0, 0, h, pal.ceu); g.fillRect(0, 0, w, h);
  g.fillStyle = `rgba(${pal.feixe},.35)`;
  const passo = h / 48;
  for (let x = passo / 2, i = 0; x < w * 0.62; x += passo, i++) g.fillRect(x, 0, Math.max(1, h / 900), h * (0.35 + 0.5 * Math.abs(Math.sin(i * 12.9898) * 43758.5453 % 1)));
  // telão
  const luz = (cor, larg, brilho) => { g.strokeStyle = cor; g.lineWidth = larg * h / 100; g.shadowColor = brilho; g.shadowBlur = h / 22; };
  const tx = w * 0.5, ty = h * 0.1, tb = h * 0.62;
  g.beginPath(); g.moveTo(tx, ty); g.lineTo(w + 20, h * 0.04); g.lineTo(w + 20, tb); g.lineTo(tx, tb); g.closePath();
  g.fillStyle = grad(0, ty, 0, tb, pal.telao); g.fill();
  luz('#ffe6c4', 1.1, '#ff9d4a'); g.beginPath(); g.moveTo(tx, tb); g.lineTo(tx, ty); g.lineTo(w + 20, h * 0.04); g.stroke();
  // escadaria
  g.shadowBlur = 0; g.fillStyle = grad(0, tb, 0, h, ['#2a1a18', '#0b0a16']); g.beginPath(); g.moveTo(tx, tb); g.lineTo(w, tb); g.lineTo(w, h); g.lineTo(tx - (h - tb) * 0.814, h); g.fill();
  for (let i = 0; i < 9; i++) {
    const y = tb + i * h * 0.043;
    luz('#ffdcae', 0.35, '#ff9d4a'); g.beginPath(); g.moveTo(tx - i * h * 0.035, y); g.lineTo(w + 20, y + h * 0.012 * i / 3); g.stroke();
  }
  // canto quente e feixe
  g.shadowBlur = 0; g.globalCompositeOperation = 'lighter';
  let d = g.createRadialGradient(0, h * 0.3, 0, 0, h * 0.3, h * 0.45); d.addColorStop(0, pal.canto); d.addColorStop(1, 'transparent'); g.fillStyle = d; g.fillRect(0, 0, w, h);
  d = g.createLinearGradient(h * 0.03, 0, h * 0.2, 0); d.addColorStop(0, 'transparent'); d.addColorStop(0.5, `rgba(${pal.feixe},.6)`); d.addColorStop(1, 'transparent'); g.fillStyle = d; g.fillRect(0, 0, h * 0.25, h);
  g.globalCompositeOperation = 'source-over';
  // arcos
  const arco = (cx, r, cor, brilho, larg) => { luz(cor, larg, brilho); g.beginPath(); g.ellipse(cx, h * 0.86, r, h * 1.02, 0, Math.PI, Math.PI * 1.5); g.stroke(); };
  arco(w * 0.46, w * 0.42, '#eef4ff', '#5b93ff', 1.5);
  arco(w * 0.6, w * 0.41, '#ffe9cb', '#ff9440', 1.2);
  g.shadowBlur = 0;
}

export function criarBrilhos() {
  const n = 170, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) p.set([Math.random() * 2 - 1, Math.random() * 1.8 - 0.8, Math.random()], i * 3);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const u = { t: { value: 0 }, tam: { value: 4 } };
  const m = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: 'uniform float t, tam; varying float a; void main(){ a = pow(.5 + .5 * sin(t * (.6 + position.z * 2.) + position.z * 90.), 3.); gl_Position = vec4(position.xy, .9999, 1.); gl_PointSize = tam * (.6 + position.z); }',
    fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(1., .97, .92, a * smoothstep(.5, .15, length(gl_PointCoord - .5))); }',
  }));
  m.frustumCulled = false; m.renderOrder = -10; m.userData = u;
  return m;
}

export function criarFumaca() {
  const u = { t: { value: 0 }, asp: { value: 1 } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec2 p; void main(){ p = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform float t, asp; varying vec2 p;
      float h(vec2 q){ q = fract(q * vec2(123.34, 345.45)); q += dot(q, q + 34.345); return fract(q.x * q.y); }
      float n(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
      float fbm(vec2 q){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * n(q); q = q * 2.03 + 17.; a *= .5; } return s; }
      void main(){
        if (p.y > .36) discard;
        vec2 q = vec2(p.x * asp, p.y) * 4.;
        float a = fbm(q + vec2(t * .12, -t * .03)), b = fbm(q * 1.4 + a * 2. - vec2(t * .09, 0.));
        float alt = .14 + .13 * a;
        float d = (1. - smoothstep(alt * .2, alt, p.y)) * smoothstep(.12, .7, b + (.2 - p.y) * 1.2);
        gl_FragColor = vec4(mix(vec3(.5, .56, .74), vec3(.95, .96, 1.), b * 1.25), d * .92);
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = 10; m.userData = u;
  return m;
}
