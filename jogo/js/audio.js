// Todos os sons são sintetizados na hora com a Web Audio API.
import { G, clamp } from './estado.js';
let ac, mestre, ruidoB, eco, mar;
export function ligarSom() {
  try {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; mestre = ac.createGain(); mestre.gain.value = G.opcoes.volume; mestre.connect(comp).connect(ac.destination);
    ruidoB = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = ruidoB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = ac.createBuffer(2, ac.sampleRate * 1.1, ac.sampleRate); for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / x.length) ** 4; }
    eco = ac.createConvolver(); eco.buffer = ir; const ge = ac.createGain(); ge.gain.value = 0.22; eco.connect(ge).connect(mestre);
    // mar ao fundo
    const s = ac.createBufferSource(); s.buffer = ruidoB; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; const g = ac.createGain(); g.gain.value = 0.05; mar = ac.createGain(); const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 0.11; lg.gain.value = 0.03; l.connect(lg).connect(g.gain); s.connect(f).connect(g).connect(mar).connect(mestre); s.start(); l.start(); ambienteSom();
    let n = 0; const ids = Object.keys(ARMA_SOM), prepara = () => { if (n >= ids.length * VAR) return; amostra(ids[(n / VAR) | 0], n % VAR); n++; setTimeout(prepara, 25); }; setTimeout(prepara, 60); // deixa os tiros prontos aos poucos
  } catch { ac = null; }
}
export function ambienteSom() { if (mar) mar.gain.value = G.mapaId === 'vila' ? 1 : 0.3; }
let tBicho = 3; export function passoAmbiente(dt) { // pássaros de vez em quando e, na favela, um cachorro longe
  if (!ac || ac.state !== 'running' || (tBicho -= dt) > 0) return; tBicho = 4 + Math.random() * 7; const a = Math.random() * 6.28, d = 14 + Math.random() * 12, J = G.jogador.pos, o = saida(0.3, { x: J.x + Math.cos(a) * d, z: J.z + Math.sin(a) * d });
  if (G.mapaId === 'favela' && Math.random() < 0.35) for (let k = 0; k < 2 + Math.random() * 2; k++) { nota(o, 'sawtooth', 520, 230, 0.11, 0.3, k * 0.32); chiado(o, 0.1, 'bandpass', 1100, 600, 0.5, 1.2, k * 0.32); }
  else { const f = 2400 + Math.random() * 1400; for (let k = 0; k < 3 + Math.random() * 4; k++) nota(o, 'sine', f * (1 + (k % 2) * 0.18), f * 1.3, 0.07, 0.2, k * 0.11); }
}
export function volume(v) { G.opcoes.volume = v; if (mestre) mestre.gain.value = v; }
function saida(vol, pos) {
  const g = ac.createGain(); let v = vol, p = 0, dist = 0;
  if (pos && G.camera) { const c = G.camera, dx = pos.x - c.position.x, dz = pos.z - c.position.z, d = (dist = Math.hypot(dx, dz)); v *= 1 / (1 + d * 0.09); p = d > 0.5 ? clamp((dx * Math.cos(G.jogador.yaw) - dz * Math.sin(G.jogador.yaw)) / d, -1, 1) * 0.75 : 0; }
  g.gain.value = v; let u = g; if (dist > 6) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(700, 15000 * Math.exp(-dist / 17)); g.connect(f); u = f; } if (ac.createStereoPanner) { const s = ac.createStereoPanner(); s.pan.value = p; u.connect(s); u = s; } u.connect(mestre); u.connect(eco); return g;
}
function chiado(out, dur, tipo, f0, f1, vol = 1, q = 0.8, at = 0) {
  const t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = ruidoB; f.type = tipo; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur);
}
function nota(out, tipo, f0, f1, dur, vol = 1, at = 0) {
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = tipo; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
}
// ---- tiros: cada arma tem estalo, corpo, pancada grave, mecanismo e cauda, calculados amostra a amostra
const ARMA_SOM = {
  pardal: { dur: 0.62, crack: 1.0, tc: 0.0022, blast: 1.0, f0: 7200, f1: 900, tf: 0.016, tb: 0.03, thump: 0.8, g0: 260, g1: 92, tg: 0.045, mec: 0.24, tm: 0.045, m1: 2850, m2: 4300, cauda: 0.13, tt: 0.12, sat: 2.4, vol: 0.8 },
  vespa: { dur: 0.42, crack: 0.75, tc: 0.0016, blast: 0.9, f0: 6200, f1: 1300, tf: 0.012, tb: 0.022, thump: 0.62, g0: 300, g1: 120, tg: 0.03, mec: 0.34, tm: 0.028, m1: 3400, m2: 5200, cauda: 0.09, tt: 0.08, sat: 2.1, vol: 0.66 },
  carcara: { dur: 0.95, crack: 1.25, tc: 0.0032, blast: 1.15, f0: 9000, f1: 720, tf: 0.02, tb: 0.046, thump: 1.0, g0: 210, g1: 62, tg: 0.075, mec: 0.2, tm: 0.052, m1: 2300, m2: 3900, cauda: 0.2, tt: 0.2, sat: 3.2, vol: 0.88 },
  onca: { dur: 0.8, crack: 0.95, tc: 0.003, blast: 1.2, f0: 5600, f1: 520, tf: 0.024, tb: 0.05, thump: 1.25, g0: 165, g1: 50, tg: 0.085, mec: 0.36, tm: 0.036, m1: 1500, m2: 2700, cauda: 0.15, tt: 0.15, sat: 3.0, vol: 0.82 },
  jiboia: { dur: 1.35, crack: 0.8, tc: 0.004, blast: 1.5, f0: 4600, f1: 300, tf: 0.045, tb: 0.1, thump: 1.5, g0: 140, g1: 36, tg: 0.15, mec: 0, tm: 0, m1: 1, m2: 1, cauda: 0.28, tt: 0.3, sat: 3.4, vol: 1 },
  gaviao: { dur: 2.1, crack: 1.7, tc: 0.0045, blast: 1.4, f0: 11000, f1: 420, tf: 0.034, tb: 0.085, thump: 1.4, g0: 180, g1: 34, tg: 0.16, mec: 0, tm: 0, m1: 1, m2: 1, cauda: 0.42, tt: 0.55, sat: 3.8, vol: 1.1 },
};
const VAR = 3, prontos = {};
export function sintetizar(p, sr, seme = 1) { // devolve as amostras de um disparo
  const N = (p.dur * sr) | 0, x = new Float32Array(N); let r = seme * 7919 + 13; const rd = () => ((r = (r * 16807) % 2147483647) / 1073741823.5 - 1), al = (f) => 1 - Math.exp((-2 * Math.PI * Math.min(f, sr * 0.45)) / sr);
  const j = 1 + rd() * 0.05, aH = al(2600), aT = al(1100), aT2 = al(240); let hp = 0, l1 = 0, l2 = 0, fa = 0, t1 = 0, t2 = 0, dc = 0, k = 0;
  for (let i = 0; i < N; i++) {
    const t = i / sr, n = rd(); if (!(i & 15)) k = al((p.f1 + (p.f0 - p.f1) * Math.exp(-t / p.tf)) * j); hp += aH * (n - hp); l1 += k * (n - l1); l2 += k * (l1 - l2); fa += (2 * Math.PI * (p.g1 + (p.g0 - p.g1) * Math.exp(-t / 0.02)) * j) / sr;
    let v = (n - hp) * Math.exp(-t / p.tc) * p.crack * 1.6 + l2 * Math.exp(-t / p.tb) * p.blast * 2.2 + Math.sin(fa) * Math.exp(-t / p.tg) * Math.min(1, t / 0.0012) * p.thump;
    if (p.mec && t > p.tm) { const q = t - p.tm; v += p.mec * (Math.sin(6.283 * p.m1 * j * q) * Math.exp(-q / 0.009) + Math.sin(6.283 * p.m2 * q) * 0.6 * Math.exp(-q / 0.006) + n * 0.7 * Math.exp(-q / 0.004)); }
    t1 += aT * (rd() - t1); t2 += aT2 * (t1 - t2); v += (t1 - t2) * p.cauda * 3.2 * (1 - Math.exp(-t / 0.018)) * Math.exp(-t / p.tt); x[i] = Math.tanh(v * p.sat) / p.sat;
  }
  // rebatidas nas paredes
  let e = 0; const y = new Float32Array(x), aE = al(1500); for (const [d, g] of [[0.071, 0.2], [0.118, 0.14], [0.193, 0.1], [0.31, 0.06]]) { const D = (d * (1 + seme * 0.04) * sr) | 0; e = 0; for (let i = D; i < N; i++) { e += aE * (x[i - D] - e); y[i] += e * g * (0.6 + p.cauda * 2); } }
  let m = 0; for (let i = 0; i < N; i++) { dc += 0.0008 * (y[i] - dc); y[i] = (y[i] - dc) * Math.min(1, ((N - i) / N) * 5); m = Math.max(m, Math.abs(y[i])); } for (let i = 0; i < N; i++) y[i] *= 0.94 / m; return y;
}
export { ARMA_SOM };
function amostra(id, v) { const k = id + v; if (!prontos[k]) { const d = sintetizar(ARMA_SOM[id], ac.sampleRate, v + 1), b = ac.createBuffer(1, d.length, ac.sampleRate); b.copyToChannel(d, 0); prontos[k] = b; } return prontos[k]; }
let ultV = 0; function tiro(o, id) { const s = ac.createBufferSource(), g = ac.createGain(); ultV = (ultV + 1 + ((Math.random() * (VAR - 1)) | 0)) % VAR; s.buffer = amostra(id, ultV); s.playbackRate.value = 0.97 + Math.random() * 0.06; g.gain.value = ARMA_SOM[id].vol * 1.35; s.connect(g).connect(o); s.start(); }
// metal: cliques com ressonância para recarga, ferrolho e bomba
function metal(o, f, vol, at = 0, dur = 0.05) { chiado(o, dur * 0.5, 'bandpass', f * 1.4, f * 0.8, vol * 1.6, 1.6, at); for (const [q, a] of [[1, 0.5], [1.52, 0.32], [2.37, 0.2]]) nota(o, 'sine', f * q, f * q * 0.985, dur * (1.3 - q * 0.25), vol * a, at); }
const peso = () => ({ pardal: 1.25, vespa: 1.15, carcara: 1, jiboia: 0.8, gaviao: 0.88, onca: 0.68 })[G.jogador?.arma] || 1;
const ECO = { // camada extra das skins especiais
  eletrico: (o) => { nota(o, 'sawtooth', 1900, 320, 0.11, 0.14); chiado(o, 0.09, 'bandpass', 5200, 2600, 0.3, 6); }, fogo: (o) => { chiado(o, 0.34, 'bandpass', 900, 260, 0.42, 0.9, 0.02); nota(o, 'sine', 95, 44, 0.24, 0.35); }, cristal: (o) => { for (const [i, f] of [1318, 1976, 2637].entries()) nota(o, 'sine', f, f * 1.004, 0.3 - i * 0.05, 0.085, i * 0.018); },
};
export const somSkin = (eco) => { if (!ac || ac.state !== 'running' || !ECO[eco]) return; try { ECO[eco](saida(0.55)); } catch { /* som nunca derruba o jogo */ } };
const SONS = {
  pardal: (o) => tiro(o, 'pardal'), vespa: (o) => tiro(o, 'vespa'), carcara: (o) => tiro(o, 'carcara'), onca: (o) => tiro(o, 'onca'),
  jiboia: (o) => { tiro(o, 'jiboia'); metal(o, 620, 0.2, 0.4, 0.07); chiado(o, 0.07, 'bandpass', 1500, 800, 0.24, 2, 0.41); metal(o, 760, 0.24, 0.55, 0.07); }, gaviao: (o) => { tiro(o, 'gaviao'); metal(o, 1050, 0.13, 0.55, 0.05); chiado(o, 0.09, 'bandpass', 1900, 900, 0.14, 2, 0.62); metal(o, 900, 0.17, 0.8, 0.06); },
  inimigo: (o) => { nota(o, 'sawtooth', 920, 190, 0.12, 0.3); chiado(o, 0.08, 'bandpass', 2400, 900, 0.35); }, laser: (o) => nota(o, 'sine', 500, 1500, 1.1, 0.18),
  acerto: (o) => { chiado(o, 0.03, 'bandpass', 3200, 1800, 0.45, 1.5); nota(o, 'triangle', 1250, 900, 0.045, 0.24); }, critico: (o) => { metal(o, 2350, 0.42, 0, 0.16); chiado(o, 0.03, 'highpass', 5000, 4000, 0.35); }, abate: (o) => { nota(o, 'triangle', 660, 660, 0.09, 0.35); nota(o, 'triangle', 990, 990, 0.2, 0.35, 0.07); },
  dano: (o) => { chiado(o, 0.18, 'lowpass', 900, 150, 0.7); nota(o, 'sine', 160, 60, 0.18, 0.7); }, seco: (o) => chiado(o, 0.04, 'bandpass', 2600, 2000, 0.4, 5),
  recarga1: (o) => { const p = peso(); metal(o, 880 * p, 0.2, 0, 0.04); chiado(o, 0.12, 'bandpass', 1300 * p, 700, 0.26, 1.4, 0.05); }, recarga2: (o) => { const p = peso(); chiado(o, 0.06, 'bandpass', 900 * p, 1500, 0.24, 1.5); metal(o, 560 * p, 0.34, 0.06, 0.06); metal(o, 1250 * p, 0.22, 0.26, 0.05); chiado(o, 0.05, 'bandpass', 2600, 1500, 0.3, 2, 0.27); metal(o, 940 * p, 0.32, 0.36, 0.06); },
  trocar: (o) => { const p = peso(); chiado(o, 0.12, 'bandpass', 700, 1700, 0.16, 1); metal(o, 1100 * p, 0.14, 0.12, 0.04); },
  explosao: (o) => { chiado(o, 1.1, 'lowpass', 2400, 60, 1.3); nota(o, 'sine', 110, 26, 0.8, 1.3); }, quebra: (o) => { chiado(o, 0.35, 'bandpass', 2200, 400, 0.6, 1.2); nota(o, 'square', 330, 60, 0.25, 0.16); },
  vento: (o) => { chiado(o, 0.5, 'bandpass', 500, 2600, 0.9, 1.6); chiado(o, 0.5, 'bandpass', 2200, 400, 0.5, 1.4, 0.18); }, fogo: (o) => { chiado(o, 0.8, 'lowpass', 300, 2200, 0.8); nota(o, 'sawtooth', 90, 45, 0.6, 0.2); },
  agua: (o) => { chiado(o, 1, 'lowpass', 2600, 300, 0.6); for (let i = 0; i < 5; i++) nota(o, 'sine', 420 + i * 130, 700 + i * 170, 0.22, 0.16, i * 0.07); }, choque: (o) => { for (let i = 0; i < 6; i++) chiado(o, 0.05, 'highpass', 2000 + Math.random() * 3000, 1500, 0.55, 1, i * 0.045); nota(o, 'sawtooth', 1300, 90, 0.32, 0.22); },
  suprema: (o) => { [220, 277, 330, 440].forEach((f, i) => nota(o, 'sawtooth', f, f * 1.01, 1.1, 0.11, i * 0.05)); nota(o, 'sine', 60, 130, 0.9, 0.8); }, pegar: (o) => { nota(o, 'sine', 620, 640, 0.1, 0.3); nota(o, 'sine', 930, 940, 0.16, 0.3, 0.07); },
  compra: (o) => { nota(o, 'triangle', 780, 780, 0.08, 0.3); nota(o, 'triangle', 1170, 1170, 0.18, 0.3, 0.08); }, negado: (o) => nota(o, 'square', 170, 130, 0.16, 0.14), clique: (o) => nota(o, 'sine', 700, 560, 0.05, 0.22), pulo: (o) => chiado(o, 0.12, 'lowpass', 600, 200, 0.2), passo: (o) => { chiado(o, 0.05, 'lowpass', 520 + Math.random() * 200, 120, 0.34); chiado(o, 0.06, 'bandpass', 2300 + Math.random() * 900, 1500, 0.05, 1, 0.018); nota(o, 'sine', 95, 55, 0.05, 0.14); },
  rodada: (o) => [294, 370, 440, 587].forEach((f, i) => { nota(o, 'triangle', f, f, 0.5, 0.28, i * 0.11); nota(o, 'sawtooth', f / 2, f / 2, 0.4, 0.05, i * 0.11); }), vitoria: (o) => [294, 370, 440, 587, 740, 880].forEach((f, i) => nota(o, 'triangle', f, f, 0.9, 0.26, i * 0.13)), derrota: (o) => [392, 330, 262, 196].forEach((f, i) => nota(o, 'triangle', f, f * 0.98, 0.7, 0.26, i * 0.2)), pronto: (o) => { nota(o, 'sine', 880, 880, 0.12, 0.18); nota(o, 'sine', 1320, 1320, 0.2, 0.18, 0.08); },
};
export function som(nome, pos, vol = 1) { if (!ac || ac.state !== 'running') return; try { SONS[nome](saida(vol * 0.6, pos)); } catch { /* som nunca derruba o jogo */ } }
