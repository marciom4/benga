// Perfil salvo neste navegador: nível, patente, histórico, missões e skins.
import { G } from './estado.js';
import { PATENTES, AGENTES } from './dados.js';
export const guarda = { ler(k) { try { return JSON.parse(localStorage.getItem('marealta-' + k)); } catch { return null; } }, gravar(k, v) { try { localStorage.setItem('marealta-' + k, JSON.stringify(v)); } catch { /* sem armazenamento */ } } };
export const perfil = Object.assign({ nome: 'Você', xp: 0, pr: 0, v: 0, d: 0, ab: 0, mo: 0, cab: 0, hist: [], skins: {}, trajes: {}, nomes: {}, livre: false, missoes: null }, guarda.ler('perfil') || {});
G.skins = perfil.skins; G.trajes = perfil.trajes;
// nomes dos agentes trocados no painel ADM; vazio volta ao original
const NOMES = Object.fromEntries(Object.entries(AGENTES).map(([k, a]) => [k, a.nome])); export const nomeOriginal = (k) => NOMES[k];
export function nomear(k, t) { const n = String(t ?? '').replace(/[<>&"'`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14); if (!n || n === NOMES[k]) { delete perfil.nomes[k]; AGENTES[k].nome = NOMES[k]; } else { perfil.nomes[k] = n; AGENTES[k].nome = n; } return AGENTES[k].nome; }
for (const k in NOMES) if (perfil.nomes[k]) nomear(k, perfil.nomes[k]);
export const salvarPerfil = () => guarda.gravar('perfil', perfil);
export const nivel = () => 1 + Math.floor(perfil.xp / 1000);
export const liberado = (s) => perfil.livre || nivel() >= s.nivel;
export const patente = (p = perfil.pr) => { let i = 0; while (i < PATENTES.length - 1 && p >= PATENTES[i + 1][1]) i++; const a = PATENTES[i], b = PATENTES[i + 1]; return { nome: a[0], prox: b?.[0], k: b ? (p - a[1]) / (b[1] - a[1]) : 1, falta: b ? b[1] - p : 0 }; };
const LISTA = [['abates', 'Abata 12 rivais', 12, 400], ['cabeca', 'Acerte 5 abates na cabeça', 5, 400], ['vitoria', 'Vença uma Disputa', 1, 600], ['rodadas', 'Vença 6 rodadas', 6, 500], ['partidas', 'Jogue 2 Disputas', 2, 400], ['planta', 'Sobreviva até a rodada 4 na Sobrevivência', 4, 500]];
export function missoes() {
  const h = new Date(), dia = `${h.getFullYear()}-${h.getMonth() + 1}-${h.getDate()}`; if (perfil.missoes?.dia !== dia) { const n = h.getDate(); perfil.missoes = { dia, l: [0, 1, 2].map((i) => ({ i: (n + i * 2 + (i === 2 && n % 2 ? 1 : 0)) % LISTA.length, p: 0 })) }; const v = new Set(); for (const m of perfil.missoes.l) { while (v.has(m.i)) m.i = (m.i + 1) % LISTA.length; v.add(m.i); } }
  return perfil.missoes.l.map((m) => { const [id, nome, alvo, xp] = LISTA[m.i]; return { m, id, nome, alvo, xp, p: Math.min(alvo, m.p) }; });
}
export function progresso(d) { let xp = 0; for (const q of missoes()) { const a = q.m.p; if (a >= q.alvo || !d[q.id]) continue; q.m.p = q.id === 'planta' ? Math.max(a, d[q.id]) : a + d[q.id]; if (q.m.p >= q.alvo) xp += q.xp; } return xp; }
