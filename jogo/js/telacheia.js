// Tela cheia: botões (lobby, pausa e opções) e tecla L.
import { G } from './estado.js';
const el = () => document.fullscreenElement || document.webkitFullscreenElement;
const AVISO = 'Este navegador não liberou a tela cheia. No iPhone, abra no Safari e use Compartilhar, Adicionar à Tela de Início.';
export async function alternarTelaCheia() {
  const r = document.documentElement, av = document.getElementById('tcAviso'); av.hidden = true;
  try {
    if (el()) { await (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
    const f = r.requestFullscreen || r.webkitRequestFullscreen; if (!f) throw 0; await f.call(r, { navigationUI: 'hide' });
    if (G.toque) screen.orientation?.lock?.('landscape').catch(() => {}); navigator.keyboard?.lock?.(['Escape', 'Tab']).catch(() => {}); // Esc abre a pausa em vez de sair
  } catch { av.textContent = AVISO; av.hidden = false; const d = document.getElementById('opcoes'); if (!d.open) d.showModal(); }
}
export function iniciarTelaCheia() {
  const bs = document.querySelectorAll('.telaCheia'), rot = () => { for (const b of bs) b.textContent = el() ? 'Sair da tela cheia' : 'Tela cheia'; if (!el()) navigator.keyboard?.unlock?.(); };
  for (const b of bs) b.addEventListener('click', alternarTelaCheia); document.addEventListener('fullscreenchange', rot); document.addEventListener('webkitfullscreenchange', rot); rot();
}
