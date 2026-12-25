// Teclado, mouse e toque.
import { G, clamp } from './estado.js';
export const E = { mx: 0, mz: 0, olharX: 0, olharY: 0, fogo: false, mira: false, pulo: false, agacha: false, corre: false, fogoSegurado: false, usar: false, sobe: false };
const T = new Set(); export let travado = false, semTrava = false;
const ativo = () => ['preparo', 'combate', 'intervalo', 'morto'].includes(G.fase) && !G.pausado && !G.lojaAberta;
export function soltarTudo() { T.clear(); E.mx = E.mz = E.olharX = E.olharY = 0; E.fogo = E.mira = E.agacha = E.corre = E.pulo = E.usar = E.sobe = false; }
let saiu = 0;
export async function prender(tentativa = 0) {
  if (G.toque || travado) return; const el = document.getElementById('tela');
  try { if (!el.requestPointerLock) throw 0; await el.requestPointerLock(); }
  catch { // o navegador impõe ~1,3 s de espera depois do Esc
    if (tentativa < 1 && performance.now() - saiu < 2500) { setTimeout(() => ativo() && prender(1), 1350); return; } semTrava = true; document.body.classList.add('semtrava');
  }
}
export function soltar() { if (document.pointerLockElement) document.exitPointerLock(); }
function eixos() { const t = (a, b) => (T.has(a) || T.has(b) ? 1 : 0); E.mx = t('KeyD', 'ArrowRight') - t('KeyA', 'ArrowLeft'); E.mz = t('KeyS', 'ArrowDown') - t('KeyW', 'ArrowUp'); E.corre = T.has('ShiftLeft') || T.has('ShiftRight'); E.agacha = T.has('KeyC'); E.usar = T.has('KeyF'); E.sobe = T.has('Space'); }

export function iniciarEntrada(A) {
  addEventListener('keydown', (e) => { if (e.target.matches?.('input,select')) return; if (e.repeat) { if (ativo()) e.preventDefault(); return; } if (A.tecla(e.code)) { e.preventDefault(); return; } if (!ativo()) return; if (!e.ctrlKey && !e.metaKey) e.preventDefault(); T.add(e.code); if (e.code === 'Space') E.pulo = true; eixos(); });
  addEventListener('keyup', (e) => { if (e.code === 'Tab') A.placar(false); T.delete(e.code); if (ativo() && !G.toque) eixos(); }); addEventListener('blur', () => { soltarTudo(); if (ativo()) A.pausar(); });
  document.addEventListener('pointerlockchange', () => { const antes = travado; travado = !!document.pointerLockElement; if (travado) { semTrava = false; document.body.classList.remove('semtrava'); } if (antes && !travado) { saiu = performance.now(); if (ativo()) A.pausar(); } });
  const tela = document.getElementById('tela');
  addEventListener('mousemove', (e) => { if (!ativo() || G.toque || !(travado || semTrava)) return; if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return; E.olharX += e.movementX; E.olharY += e.movementY; });
  tela.addEventListener('mousedown', (e) => { if (!ativo() || G.toque) return; if (!travado && !semTrava) { prender(); return; } if (e.button === 0) E.fogo = true; if (e.button === 2) E.mira = true; });
  addEventListener('mouseup', (e) => { if (G.toque) return; if (e.button === 0) E.fogo = false; if (e.button === 2) E.mira = false; }); addEventListener('contextmenu', (e) => { if (G.fase !== 'menu') e.preventDefault(); });
  addEventListener('wheel', (e) => { if (ativo()) A.roda(e.deltaY); }, { passive: true });

  // toque: metade esquerda anda, metade direita olha
  const an = document.getElementById('analogico'), pino = an.firstElementChild, dedos = new Map();
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !G.toque) { G.toque = true; document.body.classList.add('toque'); } }, true);
  const ini = (e, papel) => { dedos.set(e.pointerId, { papel, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }); };
  tela.addEventListener('pointerdown', (e) => { if (!G.toque || !ativo()) return; e.preventDefault(); if (e.clientX < innerWidth * 0.42) { ini(e, 'anda'); an.style.left = e.clientX + 'px'; an.style.top = e.clientY + 'px'; an.classList.add('on'); } else ini(e, 'olha'); });
  addEventListener('pointermove', (e) => { const d = dedos.get(e.pointerId); if (!d) return; if (d.papel === 'anda') { const dx = e.clientX - d.x0, dy = e.clientY - d.y0, l = Math.hypot(dx, dy), k = Math.min(1, l / 52), n = l || 1; E.mx = (dx / n) * k; E.mz = (dy / n) * k; E.corre = l > 74 && dy < -40; pino.style.transform = `translate(${(dx / n) * k * 42}px,${(dy / n) * k * 42}px)`; } else { E.olharX += (e.clientX - d.x) * 2.6; E.olharY += (e.clientY - d.y) * 2.2; d.x = e.clientX; d.y = e.clientY; } });
  const fim = (e) => { const d = dedos.get(e.pointerId); if (!d) return; dedos.delete(e.pointerId); if (d.papel === 'anda') { E.mx = E.mz = 0; E.corre = false; an.classList.remove('on'); an.style.left = an.style.top = ''; pino.style.transform = ''; } if (d.papel === 'fogo') E.fogo = false; if (d.papel === 'usar') E.usar = false; if (d.papel === 'pulo') E.sobe = false; }; addEventListener('pointerup', fim); addEventListener('pointercancel', fim);
  const bt = (id, f) => document.getElementById(id).addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (ativo()) f(e); });
  bt('tFogo', (e) => { E.fogo = true; ini(e, 'fogo'); });  bt('tUsar', (e) => { E.usar = true; ini(e, 'usar'); }); bt('tPulo', (e) => { E.pulo = E.sobe = true; ini(e, 'pulo'); }); bt('tMira', () => (E.mira = !E.mira)); bt('tRec', () => A.tecla('KeyR')); bt('tTroca', () => A.roda(1)); bt('tLoja', () => A.tecla('KeyB')); bt('tPausa', () => A.pausar());
  document.getElementById('poderes').addEventListener('pointerdown', (e) => { const b = e.target.closest('.pod'); if (b && ativo()) { e.preventDefault(); A.poder(b.dataset.p); } });
}
