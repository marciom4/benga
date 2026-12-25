// Todos os sons são sintetizados na hora com a Web Audio API.
import { G, clamp } from './estado.js';
let ac, mestre, ruidoB, eco;
export function ligarSom() {
  try {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; mestre = ac.createGain(); mestre.gain.value = G.opcoes.volume; mestre.connect(comp).connect(ac.destination);
    ruidoB = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = ruidoB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = ac.createBuffer(2, ac.sampleRate * 1.1, ac.sampleRate); for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / x.length) ** 4; }
    eco = ac.createConvolver(); eco.buffer = ir; const ge = ac.createGain(); ge.gain.value = 0.22; eco.connect(ge).connect(mestre);
    // mar ao fundo
    const s = ac.createBufferSource(); s.buffer = ruidoB; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; const g = ac.createGain(); g.gain.value = 0.05; const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 0.11; lg.gain.value = 0.03; l.connect(lg).connect(g.gain); s.connect(f).connect(g).connect(mestre); s.start(); l.start();
  } catch { ac = null; }
}
export function volume(v) { G.opcoes.volume = v; if (mestre) mestre.gain.value = v; }
function saida(vol, pos) {
  const g = ac.createGain(); let v = vol, p = 0;
  if (pos && G.camera) { const c = G.camera, dx = pos.x - c.position.x, dz = pos.z - c.position.z, d = Math.hypot(dx, dz); v *= 1 / (1 + d * 0.09); p = d > 0.5 ? clamp((dx * Math.cos(G.jogador.yaw) - dz * Math.sin(G.jogador.yaw)) / d, -1, 1) * 0.75 : 0; }
  g.gain.value = v; let u = g; if (ac.createStereoPanner) { u = ac.createStereoPanner(); u.pan.value = p; g.connect(u); } u.connect(mestre); u.connect(eco); return g;
}
function chiado(out, dur, tipo, f0, f1, vol = 1, q = 0.8, at = 0) {
  const t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = ruidoB; f.type = tipo; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur);
}
function nota(out, tipo, f0, f1, dur, vol = 1, at = 0) {
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = tipo; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
}
const tiro = (o, corpo, brilho, dur, grave) => { chiado(o, dur, 'lowpass', brilho, 260, 0.95); chiado(o, 0.05, 'highpass', 2800, 5000, 0.4); nota(o, 'triangle', corpo, grave, dur * 0.8, 0.95); };
const SONS = {
  pardal: (o) => tiro(o, 230, 4200, 0.17, 55), vespa: (o) => tiro(o, 270, 5200, 0.11, 80), carcara: (o) => tiro(o, 190, 4600, 0.2, 48), onca: (o) => tiro(o, 150, 3400, 0.2, 42),
  jiboia: (o) => { tiro(o, 130, 3000, 0.4, 34); chiado(o, 0.08, 'bandpass', 1700, 900, 0.3, 3, 0.42); chiado(o, 0.08, 'bandpass', 1200, 2200, 0.3, 3, 0.56); }, gaviao: (o) => { tiro(o, 160, 6500, 0.6, 30); chiado(o, 0.9, 'bandpass', 900, 200, 0.25, 0.7, 0.05); },
  inimigo: (o) => { nota(o, 'sawtooth', 920, 190, 0.12, 0.3); chiado(o, 0.08, 'bandpass', 2400, 900, 0.35); }, laser: (o) => nota(o, 'sine', 500, 1500, 1.1, 0.18),
  acerto: (o) => nota(o, 'triangle', 1500, 1100, 0.05, 0.3), critico: (o) => { nota(o, 'triangle', 2100, 1900, 0.12, 0.45); nota(o, 'sine', 3150, 3100, 0.18, 0.2); }, abate: (o) => { nota(o, 'triangle', 660, 660, 0.09, 0.35); nota(o, 'triangle', 990, 990, 0.2, 0.35, 0.07); },
  dano: (o) => { chiado(o, 0.18, 'lowpass', 900, 150, 0.7); nota(o, 'sine', 160, 60, 0.18, 0.7); }, seco: (o) => chiado(o, 0.04, 'bandpass', 2600, 2000, 0.4, 5),
  recarga1: (o) => { chiado(o, 0.06, 'bandpass', 1500, 800, 0.5, 4); nota(o, 'square', 190, 130, 0.04, 0.1); }, recarga2: (o) => { chiado(o, 0.05, 'bandpass', 2200, 1300, 0.6, 4); nota(o, 'square', 280, 210, 0.04, 0.12); chiado(o, 0.05, 'bandpass', 2900, 1800, 0.5, 4, 0.13); },
  explosao: (o) => { chiado(o, 1.1, 'lowpass', 2400, 60, 1.3); nota(o, 'sine', 110, 26, 0.8, 1.3); }, quebra: (o) => { chiado(o, 0.35, 'bandpass', 2200, 400, 0.6, 1.2); nota(o, 'square', 330, 60, 0.25, 0.16); },
  vento: (o) => { chiado(o, 0.5, 'bandpass', 500, 2600, 0.9, 1.6); chiado(o, 0.5, 'bandpass', 2200, 400, 0.5, 1.4, 0.18); }, fogo: (o) => { chiado(o, 0.8, 'lowpass', 300, 2200, 0.8); nota(o, 'sawtooth', 90, 45, 0.6, 0.2); },
  agua: (o) => { chiado(o, 1, 'lowpass', 2600, 300, 0.6); for (let i = 0; i < 5; i++) nota(o, 'sine', 420 + i * 130, 700 + i * 170, 0.22, 0.16, i * 0.07); }, choque: (o) => { for (let i = 0; i < 6; i++) chiado(o, 0.05, 'highpass', 2000 + Math.random() * 3000, 1500, 0.55, 1, i * 0.045); nota(o, 'sawtooth', 1300, 90, 0.32, 0.22); },
  suprema: (o) => { [220, 277, 330, 440].forEach((f, i) => nota(o, 'sawtooth', f, f * 1.01, 1.1, 0.11, i * 0.05)); nota(o, 'sine', 60, 130, 0.9, 0.8); }, pegar: (o) => { nota(o, 'sine', 620, 640, 0.1, 0.3); nota(o, 'sine', 930, 940, 0.16, 0.3, 0.07); },
  compra: (o) => { nota(o, 'triangle', 780, 780, 0.08, 0.3); nota(o, 'triangle', 1170, 1170, 0.18, 0.3, 0.08); }, negado: (o) => nota(o, 'square', 170, 130, 0.16, 0.14), clique: (o) => nota(o, 'sine', 700, 560, 0.05, 0.22), pulo: (o) => chiado(o, 0.12, 'lowpass', 600, 200, 0.2), passo: (o) => chiado(o, 0.07, 'lowpass', 700 + Math.random() * 300, 160, 0.16),
  rodada: (o) => [294, 370, 440, 587].forEach((f, i) => { nota(o, 'triangle', f, f, 0.5, 0.28, i * 0.11); nota(o, 'sawtooth', f / 2, f / 2, 0.4, 0.05, i * 0.11); }), vitoria: (o) => [294, 370, 440, 587, 740, 880].forEach((f, i) => nota(o, 'triangle', f, f, 0.9, 0.26, i * 0.13)), derrota: (o) => [392, 330, 262, 196].forEach((f, i) => nota(o, 'triangle', f, f * 0.98, 0.7, 0.26, i * 0.2)), pronto: (o) => { nota(o, 'sine', 880, 880, 0.12, 0.18); nota(o, 'sine', 1320, 1320, 0.2, 0.18, 0.08); },
};
export function som(nome, pos, vol = 1) { if (!ac || ac.state !== 'running') return; try { SONS[nome](saida(vol * 0.6, pos)); } catch { /* som nunca derruba o jogo */ } }
