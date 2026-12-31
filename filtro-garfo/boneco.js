// O garfo, a peruca, o terno e o microfone. 1 unidade ≈ metade da largura do garfo.
import * as THREE from './vendor/three.module.min.js';

const FRENTE = 0.2; // z da face da frente do garfo

function sorteio(semente) { // aleatório repetível, pra peruca sair sempre igual
  return () => {
    semente = (semente + 0x6d2b79f5) | 0;
    let t = Math.imul(semente ^ (semente >>> 15), 1 | semente);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function criarGarfo() {
  const s = new THREE.Shape();
  s.moveTo(-0.24, -2.6);
  s.lineTo(-0.24, -1.7);
  s.bezierCurveTo(-0.26, -1.05, -0.98, -0.75, -0.98, 0.25);
  s.lineTo(-0.98, 0.95);
  const dentes = [-0.8, -0.27, 0.27, 0.8];
  dentes.forEach((x, i) => {
    const ponta = x * 0.86;
    s.lineTo(ponta - 0.045, 2.8);
    s.quadraticCurveTo(ponta, 2.9, ponta + 0.045, 2.8);
    if (i < 3) {
      const meio = (x + dentes[i + 1]) / 2;
      s.lineTo(meio - 0.1, 0.7);
      s.absarc(meio, 0.62, 0.1, Math.PI, 0, false);
      s.lineTo(meio + 0.1, 0.7);
    }
  });
  s.lineTo(0.98, 0.95);
  s.lineTo(0.98, 0.25);
  s.bezierCurveTo(0.98, -0.75, 0.26, -1.05, 0.24, -1.7);
  s.lineTo(0.24, -2.6);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelThickness: 0.06, bevelSize: 0.045, bevelSegments: 5, curveSegments: 28 });
  geo.translate(0, 0, FRENTE - 0.18);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42 });
  // A malha é plana; inclinar as normais dá a barriguinha de garfo sem mais triângulos.
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(normal + vec3(position.x * .55, position.y * .12, 0.) * step(.5, abs(normal.z)));');
  };
  return new THREE.Mesh(geo, mat);
}

const CABELOS = { castanho: [0x8a7564, 0x17120f], loiro: [0xf0cf82, 0x9a6a2c], rosa: [0xff8cc0, 0x9c2467], preto: [0x3b3a42, 0x08080a] };

function criarPeruca() {
  const rnd = sorteio(7), pos = [], nor = [], tom = [], idx = [];
  const N = 4200, SEG = 13, R = new THREE.Vector3(1.2, 1.12, 0.74), cy = 0.72, cz = -0.12;
  const p = new THREE.Vector3(), n = new THREE.Vector3(), lado = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    const a = rnd() * Math.PI * 2; // 0 = frente
    const frente = Math.cos(a) > 0.52;
    const raio = 0.93 + rnd() * 0.1, larg = 0.012 + rnd() * 0.018, clar = 0.65 + rnd() * 0.5;
    const comeco = 0.02 + rnd() * 0.5;
    const fim = frente ? 1.12 - 0.22 * Math.abs(Math.sin(a)) - rnd() * 0.16 - (rnd() < 0.08 ? 0.1 : 0) : -1.75 - rnd() * 0.3;
    const torto = (rnd() - 0.5) * 0.1, base = pos.length / 3;
    lado.set(Math.cos(a), 0, -Math.sin(a));
    for (let k = 0; k <= SEG; k++) {
      const t = k / SEG;
      const volta = Math.min(1, t / (frente ? 0.85 : 0.45));
      const th = comeco + (Math.PI / 2 - comeco) * volta;
      n.set(Math.sin(a) * Math.sin(th), Math.cos(th), Math.cos(a) * Math.sin(th));
      p.copy(n).multiply(R).multiplyScalar(raio);
      p.y += cy; p.z += cz;
      if (frente) {
        const topo = cy + Math.cos(comeco) * R.y * raio;
        p.y = topo + (fim - topo) * (1 - Math.cos(t * Math.PI / 2)) ;
        p.z = Math.max(p.z, FRENTE + 0.06 + rnd() * 0.02 * t);
      } else if (volta === 1) {
        const q = (t - 0.45) / 0.55;
        p.y = cy + (fim - cy) * q;
        const fecha = 1 + 0.07 * Math.sin(q * Math.PI) - 0.1 * q * q;
        p.x *= fecha;
        if (p.z > 0) p.z *= 1 - q * 0.5;
      }
      p.x += torto * t * t;
      const l = larg * (1 - 0.75 * t * t);
      // normal com ruído por fio: é o que dá brilho de cabelo
      const nx = n.x + (clar - 0.9) * 0.9;
      for (const sinal of [-1, 1]) {
        pos.push(p.x + lado.x * l * sinal, p.y, p.z + lado.z * l * sinal);
        nor.push(nx, n.y * 0.6 + 0.2, n.z);
        tom.push(clar, frente ? t * 0.35 : t);
      }
      if (k < SEG) { const b = base + k * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('tom', new THREE.Float32BufferAttribute(tom, 2));
  geo.setIndex(idx);
  const u = { raiz: { value: new THREE.Color() }, ponta: { value: new THREE.Color() }, vento: { value: new THREE.Vector2() } };
  const balanco = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'uniform vec2 vento;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float solto = max(0., .7 - position.y); transformed.xz += vento * solto * solto * .16;`);
  };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.5, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    balanco(sh);
    sh.vertexShader = 'attribute vec2 tom; varying vec2 vTom;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvTom = tom;');
    sh.fragmentShader = 'uniform vec3 raiz, ponta; varying vec2 vTom;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', 'diffuseColor.rgb = mix(raiz, ponta, smoothstep(.1, .8, vTom.y)) * vTom.x;')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, mat));
  // Forro escuro atrás do garfo: tapa os vãos entre os dentes
  const forroMat = new THREE.MeshBasicMaterial({ color: 0x0b0908 });
  forroMat.onBeforeCompile = balanco;
  const casco = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), forroMat);
  casco.geometry.scale(1.08, 1.0, 0.3); casco.geometry.translate(0, 0.7, -0.4);
  const costas = new THREE.Mesh(new THREE.BoxGeometry(2.05, 2.6, 0.1, 1, 12), forroMat);
  costas.geometry.translate(0, -0.55, -0.5);
  g.add(casco, costas);
  g.userData = { vento: u.vento.value, cor(nome) {
    g.visible = nome in CABELOS;
    if (g.visible) { u.raiz.value.set(CABELOS[nome][0]); u.ponta.value.set(CABELOS[nome][1]); }
  } };
  return g;
}

const TERNOS = {
  branco: { pano: '#f3efe4', dobra: '#cfc9ba', camisa: '#a9d0ea', gravata: '#2c3550', rosa: 0x9c1f2c },
  preto: { pano: '#23252e', dobra: '#0d0e13', camisa: '#f4f4f6', gravata: '#0e0f14', rosa: 0xd42a3c },
  pink: { pano: '#ef5aa0', dobra: '#b52d6d', camisa: '#fff1c9', gravata: '#5a1f86', rosa: 0xffd23c },
};

function pintarTerno(c, cor) { // tela 1024² = x de -1.3 a 1.3, y de -1.9 a -5.9
  const g = c.getContext('2d');
  const X = (x) => (x + 1.3) / 2.6 * 1024, Y = (y) => (-1.9 - y) / 4 * 1024;
  const forma = (pts, cor2, traco) => {
    g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](X(x), Y(y))); g.closePath();
    g.fillStyle = cor2; g.fill();
    if (traco) { g.strokeStyle = traco; g.lineWidth = 3; g.stroke(); }
  };
  g.fillStyle = cor.pano; g.fillRect(0, 0, 1024, 1024);
  forma([[-0.5, -1.8], [0.5, -1.8], [0.04, -4.1], [-0.04, -4.1]], cor.camisa);
  forma([[-0.09, -2.12], [0.09, -2.12], [0.06, -2.3], [0.17, -3.75], [0, -4.0], [-0.17, -3.75], [-0.06, -2.3]], cor.gravata);
  forma([[-0.12, -2.08], [0.12, -2.08], [0.07, -2.32], [-0.07, -2.32]], cor.gravata, cor.dobra);
  for (const s of [-1, 1]) {
    forma([[0.05 * s, -2.12], [0.34 * s, -1.85], [0.44 * s, -2.2], [0.22 * s, -2.42]], cor.camisa, '#00000030');
    g.save(); g.shadowColor = '#0007'; g.shadowBlur = 22;
    forma([[0.4 * s, -1.8], [0.62 * s, -1.95], [0.78 * s, -2.62], [0.58 * s, -2.72], [0.68 * s, -2.86], [0.02 * s, -4.15], [0.2 * s, -3.1]], cor.pano, cor.dobra);
    g.restore();
  }
  g.strokeStyle = cor.dobra; g.lineWidth = 4;
  g.beginPath(); g.moveTo(X(0.02), Y(-4.15)); g.lineTo(X(0.05), Y(-5.9)); g.stroke();
  g.fillStyle = cor.dobra; g.beginPath(); g.arc(X(-0.08), Y(-4.4), 13, 0, 7); g.fill();
}

function criarCorpo() {
  const g = new THREE.Group();
  const tela = Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 });
  const tex = new THREE.CanvasTexture(tela);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  // [y, meia largura, meia profundidade]
  const cortes = [[-1.92, 0.34, 0.26], [-2.02, 0.5, 0.32], [-2.14, 0.78, 0.38], [-2.28, 1.02, 0.44], [-2.5, 1.12, 0.5], [-3, 1.1, 0.55], [-3.8, 1.0, 0.54], [-4.6, 1.04, 0.55], [-6.5, 1.2, 0.6]];
  const pos = [], uv = [], idx = [], M = 64;
  cortes.forEach(([y, rx, rz], i) => {
    for (let j = 0; j <= M; j++) {
      const a = j / M * Math.PI * 2, x = Math.sin(a) * rx;
      pos.push(x, y, Math.cos(a) * rz);
      uv.push((x + 1.3) / 2.6, 1 - (-1.9 - y) / 4);
      if (i && j < M) { const b = i * (M + 1) + j, c = b - M - 1; idx.push(c, b, c + 1, b, b + 1, c + 1); }
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, side: THREE.DoubleSide })));
  const pano = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  for (const s of [-1, 1]) {
    const curva = new THREE.CatmullRomCurve3([[0.55, -2.36], [0.86, -2.5], [1.1, -2.85], [1.24, -3.6], [1.38, -4.6], [1.42, -6.5]].map(([x, y]) => new THREE.Vector3(x * s, y, 0)));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curva, 40, 0.31, 20), pano));
  }
  const flor = new THREE.Group(), petala = new THREE.MeshStandardMaterial({ roughness: 0.7, side: THREE.DoubleSide });
  const folha = new THREE.SphereGeometry(0.095, 16, 12).scale(1, 1.05, 0.4);
  [[7, 0.12, 0.25], [5, 0.075, 0.6], [3, 0.03, 0.9]].forEach(([n, r, inc], camada) => {
    for (let i = 0; i < n; i++) {
      const eixo = new THREE.Group(), m = new THREE.Mesh(folha, petala);
      eixo.rotation.z = i / n * Math.PI * 2 + camada;
      m.position.set(r, 0, camada * 0.04); m.rotation.set(0.25, -inc, 0); m.scale.setScalar(1 - camada * 0.15);
      eixo.add(m); flor.add(eixo);
    }
  });
  flor.position.set(0.6, -2.78, 0.5); flor.rotation.set(-0.05, 0.35, 0);
  g.add(flor);
  g.userData.cor = (nome) => {
    const c = TERNOS[nome] ?? TERNOS.branco;
    pintarTerno(tela, c); tex.needsUpdate = true;
    pano.color.set(c.pano); petala.color.set(c.rosa);
  };
  return g;
}

function criarMicrofone() {
  const g = new THREE.Group();
  const t = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), x = t.getContext('2d');
  x.fillStyle = '#1c1c20'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#d6d8de'; x.lineWidth = 11;
  x.beginPath(); x.moveTo(0, 0); x.lineTo(64, 64); x.moveTo(64, 0); x.lineTo(0, 64); x.stroke();
  const tela = new THREE.CanvasTexture(t);
  tela.colorSpace = THREE.SRGBColorSpace; tela.wrapS = tela.wrapT = THREE.RepeatWrapping; tela.repeat.set(26, 13);
  const metal = new THREE.MeshStandardMaterial({ map: tela, roughness: 0.4 });
  const preto = new THREE.MeshStandardMaterial({ color: 0x3a3b42, roughness: 0.45 });
  const cabeca = new THREE.Mesh(new THREE.SphereGeometry(0.43, 40, 28), metal); cabeca.scale.y = 1.05;
  const anel = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.11, 40), new THREE.MeshStandardMaterial({ color: 0x9a9ca6, roughness: 0.35 }));
  const gola = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.31, 0.45, 40), preto); gola.position.y = -0.4;
  const cabo = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.2, 3, 40), preto); cabo.position.y = -2.1;
  g.add(cabeca, anel, gola, cabo);
  g.rotation.set(0.25, 0, -0.2);
  return g;
}

// Pedaço da imagem da câmera (olho ou boca) colado no garfo com borda esfumada
function criarRecorte(textura) {
  const u = { tex: { value: textura }, c: { value: new THREE.Vector2(0.5, 0.5) }, u: { value: new THREE.Vector2(0.1, 0) }, v: { value: new THREE.Vector2(0, 0.1) } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 p; void main(){ p = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    // c, u e v em coordenadas da imagem (0..1, y pra baixo)
    fragmentShader: `uniform sampler2D tex; uniform vec2 c, u, v; varying vec2 p;
      void main(){
        vec2 q = c + u * p.x - v * p.y;
        vec3 cor = texture2D(tex, vec2(q.x, 1. - q.y)).rgb;
        cor = mix(vec3(dot(cor, vec3(.3, .59, .11))), cor, 1.15);
        cor = clamp((cor - .5) * 1.12 + .54, 0., 1.);
        gl_FragColor = vec4(cor, 1. - smoothstep(.45, 1., length(p)));
      }`,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
}

export function criarBoneco() {
  const raiz = new THREE.Group(), cabeca = new THREE.Group(), dentro = new THREE.Group();
  const PESCOCO = -1.9;
  cabeca.position.y = PESCOCO; dentro.position.y = -PESCOCO;
  const garfo = criarGarfo(), peruca = criarPeruca(), corpo = criarCorpo(), mic = criarMicrofone();
  const recortes = { esq: criarRecorte(null), dir: criarRecorte(null), boca: criarRecorte(null) };
  Object.values(recortes).forEach((r, i) => { r.position.z = FRENTE + 0.012 + i * 0.002; dentro.add(r); });
  dentro.add(garfo, peruca); cabeca.add(dentro);
  raiz.add(cabeca, corpo);
  return { raiz, cabeca, corpo, mic, peruca, recortes };
}
export const NOMES = { cabelos: Object.keys(CABELOS), ternos: Object.keys(TERNOS) };
