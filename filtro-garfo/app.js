import * as THREE from './vendor/three.module.min.js';
import { FaceLandmarker } from './vendor/vision_bundle.js';
import { criarBoneco } from './boneco.js';
import { pintarPalco, criarBrilhos, criarFumaca } from './palco.js';

const $ = (id) => document.getElementById(id);
const noOBS = 'obsstudio' in window;
const parametros = new URLSearchParams(location.search);

// ---------- Ajustes (salvos no navegador; a URL ganha, ex.: ?cenario=transparente&cabelo=rosa) ----------
const OPCOES = {
  cenario: { azul: 'Palco azul', rosa: 'Palco rosa', verde: 'Fundo verde', transparente: 'Transparente' },
  cabelo: { castanho: 'Castanho', loiro: 'Loiro', rosa: 'Rosa', preto: 'Preto', careca: 'Sem peruca' },
  terno: { branco: 'Branco', preto: 'Preto', pink: 'Pink' },
};
const ajustes = { cenario: 'azul', cabelo: 'castanho', terno: 'branco', cara: 1, espelho: true, microfone: true, camera: '' };
try { Object.assign(ajustes, JSON.parse(localStorage.getItem('garfo') || '{}')); } catch {}
for (const k in OPCOES) if (parametros.has(k)) ajustes[k] = parametros.get(k);
for (const k in OPCOES) if (!(ajustes[k] in OPCOES[k])) ajustes[k] = Object.keys(OPCOES[k])[0];
for (const k of ['espelho', 'microfone']) if (parametros.has(k)) ajustes[k] = parametros.get(k) !== '0';

// ---------- Cena ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('tela'), antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const cena = new THREE.Scene(), camera3d = new THREE.PerspectiveCamera(24, 1, 0.1, 100);
const boneco = criarBoneco(), brilhos = criarBrilhos(), fumaca = criarFumaca();
cena.add(boneco.raiz, boneco.mic, brilhos, fumaca);
cena.add(new THREE.HemisphereLight(0xffffff, 0x8a93b8, 2.1));
const luz = new THREE.DirectionalLight(0xfff4e6, 1.6); luz.position.set(3, 5, 7); cena.add(luz);
const contra = new THREE.DirectionalLight(0x7fa6ff, 1.6); contra.position.set(-6, 2, -1); cena.add(contra);

const telaFundo = document.createElement('canvas');
let texFundo = null, visivel = { w: 8, h: 7 };

function pintarFundo() {
  const c = ajustes.cenario, palco = c === 'azul' || c === 'rosa';
  brilhos.visible = fumaca.visible = palco;
  document.body.classList.toggle('transparente', c === 'transparente');
  texFundo?.dispose(); texFundo = null;
  if (palco) {
    pintarPalco(telaFundo, innerWidth, innerHeight, c);
    texFundo = new THREE.CanvasTexture(telaFundo); texFundo.colorSpace = THREE.SRGBColorSpace;
    cena.background = texFundo;
  } else cena.background = c === 'verde' ? new THREE.Color(0x00ff00) : null;
}
function redimensionar() {
  if (!innerWidth || !innerHeight) return;
  const asp = innerWidth / innerHeight;
  renderer.setSize(innerWidth, innerHeight, false);
  visivel.h = Math.max(7.3, 5 / asp); visivel.w = visivel.h * asp;
  camera3d.aspect = asp;
  camera3d.position.set(0, -0.1, visivel.h / 2 / Math.tan(THREE.MathUtils.degToRad(12)));
  camera3d.updateProjectionMatrix();
  boneco.mic.position.set(-Math.min(2.6, visivel.w / 2 - 0.55), -1.75, 0.9);
  fumaca.userData.asp.value = asp;
  brilhos.userData.tam.value = innerHeight / 130 * renderer.getPixelRatio();
  pintarFundo();
}
addEventListener('resize', redimensionar);

// ---------- Cara ----------
const quadro = document.createElement('canvas'), ctx = quadro.getContext('2d');
let texCara = null;
function novaTextura(tela) {
  texCara?.dispose();
  texCara = new THREE.CanvasTexture(tela); // sem conversão de cor: o recorte escreve direto em sRGB
  texCara.generateMipmaps = false; texCara.minFilter = THREE.LinearFilter;
  for (const r of Object.values(boneco.recortes)) r.material.uniforms.tex.value = texCara;
}
const POR_S = 1.55; // unidades da cena por distância entre os cantos de fora dos olhos
function recortar(malha, cx, cy, meiaL, meiaA, S, e, cos, w, h) {
  const u = malha.material.uniforms, sinal = ajustes.espelho ? -1 : 1;
  u.c.value.set(cx / w, cy / h);
  u.u.value.set(e.x * meiaL * S * cos * sinal / w, e.y * meiaL * S * cos * sinal / h);
  u.v.value.set(-e.y * meiaA * S / w, e.x * meiaA * S / h);
  malha.scale.set(meiaL * POR_S * ajustes.cara, meiaA * POR_S * ajustes.cara, 1);
}
function posicionarRecortes() {
  const k = ajustes.cara, { esq, dir, boca } = boneco.recortes;
  esq.position.x = -0.44 * (0.6 + 0.4 * k); dir.position.x = -esq.position.x;
  esq.position.y = dir.position.y = 0.2 + (k - 1) * 0.12;
  boca.position.y = -0.46 - (k - 1) * 0.12;
}
const alvo = { giro: new THREE.Quaternion(), x: 0, y: 0, zoom: 1 };
const euler = new THREE.Euler(), matriz = new THREE.Matrix4();
let vistoEm = -1e9;

function usarRosto(pontos, m, w, h) {
  const P = (i) => ({ x: pontos[i].x * w, y: pontos[i].y * h, z: pontos[i].z * w });
  const a = P(33), b = P(263), dx = b.x - a.x, dy = b.y - a.y;
  const plano = Math.hypot(dx, dy), S = Math.hypot(plano, b.z - a.z);
  if (S < 4) return;
  const e = { x: dx / plano, y: dy / plano }, cos = Math.max(0.35, plano / S);
  const meio = (i, j) => { const p = P(i), q = P(j); return [(p.x + q.x) / 2, (p.y + q.y) / 2]; };
  const olhoA = meio(33, 133), olhoB = meio(362, 263);
  const { esq, dir, boca } = boneco.recortes;
  recortar(ajustes.espelho ? dir : esq, ...olhoA, 0.28, 0.2, S, e, cos, w, h);
  recortar(ajustes.espelho ? esq : dir, ...olhoB, 0.28, 0.2, S, e, cos, w, h);
  const c1 = P(13), c2 = P(14), aberta = Math.hypot(c1.x - c2.x, c1.y - c2.y) / S;
  const cantos = meio(61, 291), labios = meio(0, 17);
  recortar(boca, (cantos[0] + labios[0]) / 2, labios[1], 0.45, 0.25 + aberta * 0.45, S, e, cos, w, h);

  const s = ajustes.espelho ? -1 : 1;
  euler.setFromRotationMatrix(matriz.fromArray(m), 'YXZ');
  euler.set(THREE.MathUtils.clamp(euler.x, -0.6, 0.6), THREE.MathUtils.clamp(euler.y, -0.95, 0.95) * s, euler.z * s);
  alvo.giro.setFromEuler(euler);
  const nariz = P(168);
  alvo.x = (nariz.x / w - 0.5) * s * Math.min(visivel.w, 9) * 0.6;
  alvo.y = THREE.MathUtils.clamp((0.42 - nariz.y / h) * 2, -0.7, 0.5);
  alvo.zoom = THREE.MathUtils.clamp(0.72 + S / h * 0.95, 0.8, 1.1);
}

// Cara desenhada, pro garfo não ficar sem rosto antes da câmera ligar
function caraDeEspera() {
  const t = Object.assign(document.createElement('canvas'), { width: 600, height: 600 }), g = t.getContext('2d');
  g.fillStyle = '#d3a58c'; g.fillRect(0, 0, 600, 600);
  const mancha = (x, y, r, cor) => { const d = g.createRadialGradient(x, y, 0, x, y, r); d.addColorStop(0, cor); d.addColorStop(1, 'transparent'); g.fillStyle = d; g.fillRect(0, 0, 600, 600); };
  for (const x of [170, 430]) {
    mancha(x, 185, 105, '#5b3527cc');
    g.save(); g.beginPath(); g.moveTo(x - 58, 206); g.quadraticCurveTo(x, 160, x + 58, 202); g.quadraticCurveTo(x, 234, x - 58, 206); g.clip();
    g.fillStyle = '#efe6e0'; g.fillRect(0, 0, 600, 600);
    g.fillStyle = '#2a170e'; g.beginPath(); g.arc(x + 20, 196, 25, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 28, 188, 5, 0, 7); g.fill(); g.restore();
    g.strokeStyle = '#1d0f0a'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 60, 206); g.quadraticCurveTo(x, 158, x + 60, 202); g.stroke();
  }
  mancha(300, 440, 150, '#8f3a3acc');
  g.fillStyle = '#c23a4a'; g.beginPath(); g.moveTo(185, 446); g.quadraticCurveTo(255, 385, 300, 412); g.quadraticCurveTo(345, 385, 415, 446); g.quadraticCurveTo(300, 525, 185, 446); g.fill();
  mancha(300, 475, 50, '#ee8d93aa');
  g.strokeStyle = '#5c1420'; g.lineWidth = 6; g.beginPath(); g.moveTo(190, 446); g.quadraticCurveTo(300, 432, 410, 446); g.stroke();
  novaTextura(t);
  const { esq, dir, boca } = boneco.recortes, espelho = ajustes.espelho, e = { x: 1, y: 0 };
  ajustes.espelho = false;
  recortar(esq, 170, 192, 0.28, 0.2, 330, e, 1, 600, 600);
  recortar(dir, 430, 192, 0.28, 0.2, 330, e, 1, 600, 600);
  recortar(boca, 300, 446, 0.45, 0.25, 330, e, 1, 600, 600);
  ajustes.espelho = espelho;
}

// ---------- Câmera e rastreio ----------
const video = Object.assign(document.createElement('video'), { playsInline: true, muted: true });
let rastreador = null, rodando = false, ultimoTempo = -1, erros = 0;

async function carregarRastreador() {
  const base = new URL('./vendor/', import.meta.url).href;
  const r = await fetch(base + 'face_landmarker.task');
  if (!r.ok) throw new Error('modelo ' + r.status);
  const modelo = new Uint8Array(await r.arrayBuffer());
  const arquivos = { wasmLoaderPath: base + 'vision_wasm_internal.js', wasmBinaryPath: base + 'vision_wasm_internal.wasm' };
  const criar = (delegate) => FaceLandmarker.createFromOptions(arquivos, {
    baseOptions: { modelAssetBuffer: modelo.slice(), delegate }, runningMode: 'VIDEO', numFaces: 1, outputFacialTransformationMatrixes: true,
  });
  try { return await criar('GPU'); } catch (e) { console.warn('Sem GPU no rastreio, usando CPU', e); return criar('CPU'); }
}
async function abrirCamera() {
  video.srcObject?.getTracks().forEach((t) => t.stop());
  const pedir = (id) => navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, ...(id ? { deviceId: { exact: id } } : { facingMode: 'user' }) } });
  let fluxo;
  try { fluxo = await pedir(ajustes.camera); }
  catch (e) { if (!ajustes.camera || e.name === 'NotAllowedError') throw e; ajustes.camera = ''; fluxo = await pedir(''); } // câmera salva sumiu
  video.srcObject = fluxo; await video.play(); ultimoTempo = -1;
  const atual = fluxo.getVideoTracks()[0].getSettings().deviceId;
  const lista = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
  $('camera').replaceChildren(...lista.map((d, i) => new Option(d.label || 'Câmera ' + (i + 1), d.deviceId, false, d.deviceId === atual)));
}
const MOTIVOS = {
  NotAllowedError: 'A câmera foi bloqueada. Libere o acesso no navegador e tente de novo.',
  NotFoundError: 'Não achei nenhuma câmera neste aparelho.',
  NotReadableError: 'Outro programa está usando a câmera. Se for o OBS, tire a webcam das fontes dele.',
};
async function ligar() {
  const b = $('ligar'); b.disabled = true; b.textContent = 'Preparando o garfo…';
  try {
    if (!navigator.mediaDevices) throw Object.assign(new Error(), { name: 'SemHttps' });
    await abrirCamera();
    rastreador ??= await carregarRastreador();
    rodando = true; vistoEm = performance.now();
    $('inicio').hidden = true; $('painel').hidden = false;
  } catch (e) {
    console.error(e);
    video.srcObject?.getTracks().forEach((t) => t.stop());
    $('texto').textContent = noOBS && e.name === 'NotAllowedError' ? 'O OBS bloqueou a câmera. Abra o OBS com --use-fake-ui-for-media-stream (veja o LEIA-ME) ou use Captura de janela.'
      : e.name === 'SemHttps' ? 'A câmera só funciona em https ou localhost. Abra pelo servidor.py.'
      : MOTIVOS[e.name] ?? 'Não consegui carregar o filtro. Confira a conexão e tente de novo.';
    b.disabled = false; b.textContent = 'Tentar de novo';
  }
}
function rastrear(agora) {
  if (!rodando || video.readyState < 2 || video.currentTime === ultimoTempo) return;
  ultimoTempo = video.currentTime;
  const w = video.videoWidth, h = video.videoHeight;
  if (quadro.width !== w || quadro.height !== h) { quadro.width = w; quadro.height = h; }
  // Congela o quadro: o rastreio e o recorte têm que usar a mesma imagem
  ctx.drawImage(video, 0, 0, w, h);
  let r;
  try { r = rastreador.detectForVideo(quadro, agora); erros = 0; }
  catch (e) { if (++erros === 30) { console.error(e); avisar('O rastreio travou. Recarregue a página.', 0); } return; }
  if (!r.faceLandmarks.length) return; // mantém a última cara
  if (texCara.image !== quadro || texCara.userData.w !== w || texCara.userData.h !== h) { novaTextura(quadro); texCara.userData = { w, h }; }
  texCara.needsUpdate = true; vistoEm = agora;
  usarRosto(r.faceLandmarks[0], r.facialTransformationMatrixes[0].data, w, h);
}

// ---------- Animação ----------
const suave = (atual, destino, vel, dt) => atual + (destino - atual) * (1 - Math.exp(-vel * dt));
const giroCorpo = new THREE.Euler();
let antes = performance.now(), ventoV = 0, ventoX = 0, yawAntes = 0;
function animar(agora) {
  requestAnimationFrame(animar);
  const dt = Math.min(0.05, Math.max(0.001, (agora - antes) / 1000)), t = agora / 1000; antes = agora;
  rastrear(agora);
  if (!rodando) { // parado na tela inicial, olhando em volta
    alvo.giro.setFromEuler(euler.set(0.04 * Math.sin(t * 0.9), 0.38 * Math.sin(t * 0.7), 0.05 * Math.sin(t * 1.1), 'YXZ'));
    alvo.x = innerWidth > 700 ? visivel.w * 0.06 : 0; alvo.y = innerWidth > 700 ? 0 : 0.6;
  }
  const { raiz, cabeca, corpo, peruca, mic } = boneco;
  cabeca.quaternion.slerp(alvo.giro, 1 - Math.exp(-22 * dt));
  const xAntes = raiz.position.x;
  raiz.position.x = suave(raiz.position.x, alvo.x, 12, dt);
  raiz.position.y = suave(raiz.position.y, alvo.y, 12, dt);
  raiz.scale.setScalar(suave(raiz.scale.x, alvo.zoom, 8, dt));
  giroCorpo.setFromQuaternion(cabeca.quaternion, 'YXZ');
  corpo.rotation.y = suave(corpo.rotation.y, giroCorpo.y * 0.3, 5, dt);
  // Mola: o cabelo atrasa em relação à cabeça
  const vel = (raiz.position.x - xAntes) / dt * 0.25 + (giroCorpo.y - yawAntes) / dt * 0.12; yawAntes = giroCorpo.y;
  ventoV += ((-vel - ventoX) * 60 - ventoV * 7) * dt; ventoX = THREE.MathUtils.clamp(ventoX + ventoV * dt, -0.6, 0.6);
  peruca.userData.vento.set(ventoX + Math.sin(t * 1.3) * 0.02, Math.abs(ventoX) * -0.3);
  mic.rotation.z = -0.2 + Math.sin(t * 0.8) * 0.015;
  brilhos.userData.t.value = fumaca.userData.t.value = t % 3600;
  if (rodando && !document.body.classList.contains('limpo') && avisoLivre) $('aviso').textContent = agora - vistoEm > 1500 ? 'Cadê você? Não estou achando seu rosto.' : '';
  renderer.render(cena, camera3d);
}

// ---------- Interface ----------
let avisoLivre = true, relogio;
function avisar(texto, ms = 2500) {
  avisoLivre = false; $('aviso').textContent = texto; clearTimeout(relogio);
  if (ms) relogio = setTimeout(() => { $('aviso').textContent = ''; avisoLivre = true; }, ms);
}
function aplicar() {
  boneco.peruca.userData.cor(ajustes.cabelo); boneco.corpo.userData.cor(ajustes.terno);
  boneco.mic.visible = ajustes.microfone;
  pintarFundo(); posicionarRecortes(); if (!rodando) caraDeEspera();
  document.querySelectorAll('[data-valor]').forEach((b) => b.setAttribute('aria-pressed', ajustes[b.parentNode.dataset.chave] === b.dataset.valor));
  $('espelho').setAttribute('aria-pressed', ajustes.espelho); $('microfone').setAttribute('aria-pressed', ajustes.microfone);
  $('cara').value = ajustes.cara;
  try { localStorage.setItem('garfo', JSON.stringify(ajustes)); } catch {}
}
document.querySelectorAll('[data-chave]').forEach((div) => {
  for (const [valor, nome] of Object.entries(OPCOES[div.dataset.chave])) {
    const b = Object.assign(document.createElement('button'), { textContent: nome }); b.dataset.valor = valor;
    b.onclick = () => { ajustes[div.dataset.chave] = valor; aplicar(); };
    div.append(b);
  }
});
for (const k of ['espelho', 'microfone']) $(k).onclick = () => { ajustes[k] = !ajustes[k]; aplicar(); };
$('cara').oninput = (e) => { ajustes.cara = +e.target.value; posicionarRecortes(); };
$('cara').onchange = aplicar;
$('camera').onchange = async (e) => {
  ajustes.camera = e.target.value; aplicar();
  try { await abrirCamera(); } catch (err) { avisar(MOTIVOS[err.name] ?? 'Não consegui abrir essa câmera.', 5000); }
};
function modoLimpo(liga) {
  document.body.classList.toggle('limpo', liga);
  if (liga) avisar('Aperte H ou dê dois cliques pra voltar os botões'); else avisar('', 1);
}
$('limpo').onclick = () => { modoLimpo(true); document.documentElement.requestFullscreen?.().catch(() => {}); };
addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'h' && !e.ctrlKey && !e.metaKey && rodando) modoLimpo(!document.body.classList.contains('limpo')); });
document.addEventListener('dblclick', () => { if (document.body.classList.contains('limpo')) modoLimpo(false); });
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) modoLimpo(false); });
$('ligar').onclick = ligar;

redimensionar(); aplicar();
requestAnimationFrame(animar);
// ?auto=1 (ou dentro do OBS): liga sozinho e já esconde os botões
if (noOBS || parametros.get('auto') === '1') ligar().then(() => { if (rodando) { document.body.classList.add('limpo'); } });
