// Painel de administrador (ADM): trapaças e controles da partida. Só vale para este navegador; partidas com ele não contam XP.
import { G, V, sorteio } from './estado.js';
import { AGENTES, ORDEM_ARMAS } from './dados.js';
import { perfil, salvarPerfil, nivel, nomear, nomeOriginal } from './perfil.js';
import { ferir } from './inimigos.js';
import { criarBot } from './bots.js';
import * as partida from './partida.js';
import { chaoEm } from './poderes.js';
import { som, ligarSom } from './audio.js';
const $ = (i) => document.getElementById(i);
export const A = (G.adm = { deus: false, bala: false, poder: false, dinheiro: false, voar: false, ver: false, gelo: false, relogio: false, dano: 1, vel: 1, tempo: 1 });
const LIGA = [['deus', 'Vida infinita'], ['bala', 'Munição infinita'], ['poder', 'Poderes sem espera'], ['dinheiro', 'Dinheiro infinito e loja sempre aberta'], ['voar', 'Voar e atravessar paredes'], ['ver', 'Ver rivais pelas paredes'], ['gelo', 'Congelar rivais'], ['relogio', 'Parar o relógio']];
const FAIXA = [['dano', 'Dano', [1, 2, 5, 50]], ['vel', 'Velocidade', [1, 1.5, 2, 3]], ['tempo', 'Tempo do jogo', [0.3, 0.6, 1, 1.5]]];
const lutando = () => ['preparo', 'combate', 'intervalo'].includes(G.fase), usou = () => { if (G.fase !== 'menu') G.admUsado = true; };
const ACAO = [
  ['curar', 'Curar e dar colete', lutando, () => { const J = G.jogador; if (J.vida <= 0) return 'Você só volta na próxima rodada.'; J.vida = J.max; J.escudo = 50; J.ult = 100; }],
  ['armas', 'Pegar todas as armas', lutando, () => { const J = G.jogador; J.arsenal = [...ORDEM_ARMAS]; J.primaria ||= 'carcara'; J.encher(); J.trocar(J.primaria); }],
  ['matar', 'Eliminar rivais', () => G.fase === 'combate', () => { for (const e of [...G.inimigos]) { e.nasce = 0; ferir(e, 1e6, { mudo: true }); } }],
  ['bot', 'Criar rival à frente', () => G.fase === 'combate', () => { const J = G.jogador, x = J.pos.x - Math.sin(J.yaw) * 7, z = J.pos.z - Math.cos(J.yaw) * 7; if (G.inimigos.length >= 14) return 'Já há rivais demais no mapa.'; if (G.modo === 'sobrevivencia') ctx.nascer('soldado', [x, z]); else { const s = { nome: 'Teste', agente: sorteio(Object.keys(AGENTES)), arma: 'carcara', k: 0, m: 0, a: 0, creditos: 0, colete: 0 }, e = criarBot(s, 1, x, z, chaoEm(x, z, J.pos.y + 0.5)); e.parado = G.modo === 'treino'; e.casa = [x, z]; e.lugar = 'M'; e.posto = { x, z, olha: { x: J.pos.x, z: J.pos.z } }; } }],
  ['irA', 'Ir para o ponto A', lutando, () => ir('A')], ['irB', 'Ir para o ponto B', lutando, () => ir('B')],
  ['ganhar', 'Vencer a rodada', () => G.modo === 'disputa' && G.fase === 'combate', () => partida.fimRodada(0, 'Encerrada pelo ADM')],
  ['perder', 'Perder a rodada', () => G.modo === 'disputa' && G.fase === 'combate', () => partida.fimRodada(1, 'Encerrada pelo ADM')],
];
let ctx, abriuPausado = true;
function ir(k) { const J = G.jogador, p = G.mapa.pontos[k]; J.pos.set(p.x, G.mapa.topo + 0.05, p.z - 3.4); J.vel.set(0, 0, 0); }
export const textoLivre = () => (perfil.livre ? 'Bloquear por nível de novo' : 'Liberar todas as skins e trajes');
export function iniciarAdmin(c) {
  ctx = c; const d = $('adm');
  $('admLiga').innerHTML = LIGA.map(([k, n]) => `<label class="lig"><input type="checkbox" id="adm-${k}"><span>${n}</span></label>`).join('');
  $('admFaixa').innerHTML = FAIXA.map(([k, n, v]) => `<fieldset><legend>${n}</legend>${v.map((x) => `<label><input type="radio" name="adm-${k}" value="${x}" ${x === A[k] ? 'checked' : ''}><span>${String(x).replace('.', ',')}×</span></label>`).join('')}</fieldset>`).join('');
  $('admAcoes').innerHTML = ACAO.map(([k, n]) => `<button class="sec" id="admA-${k}">${n}</button>`).join('');
  for (const [k] of LIGA) $('adm-' + k).onchange = (e) => { A[k] = e.target.checked; usou(); som('clique'); if (k === 'voar' && !A.voar) pousar(); };
  for (const [k] of FAIXA) for (const r of document.getElementsByName('adm-' + k)) r.onchange = () => { A[k] = +r.value; usou(); som('clique'); };
  for (const [k, n, , f] of ACAO) $('admA-' + k).onclick = () => { usou(); const m = f(); som(m ? 'negado' : 'compra'); $('admAviso').textContent = m || `${n}: feito.`; estado(); };
  $('admLivre').onclick = () => { perfil.livre = !perfil.livre; salvarPerfil(); som('compra'); $('admAviso').textContent = perfil.livre ? 'Todas as skins e trajes estão liberados.' : 'As skins voltaram a depender do nível.'; estado(); ctx.mudou(); };
  $('admNivel').onclick = () => { perfil.xp += 5000; salvarPerfil(); som('compra'); $('admAviso').textContent = `Você está no nível ${nivel()}.`; ctx.mudou(); };
  $('admZera').onclick = () => { for (const [k] of LIGA) { A[k] = false; $('adm-' + k).checked = false; } for (const [k] of FAIXA) { A[k] = 1; for (const r of document.getElementsByName('adm-' + k)) r.checked = +r.value === 1; } pousar(); som('clique'); $('admAviso').textContent = 'Tudo desligado.'; };
  const campos = () => { for (const k in AGENTES) $('admN-' + k).value = AGENTES[k].nome; $('admNomesZera').disabled = !Object.keys(perfil.nomes).length; };
  $('admNomes').innerHTML = Object.keys(AGENTES).map((k) => `<label><span>${nomeOriginal(k)}</span><input id="admN-${k}" maxlength="14" autocomplete="off" spellcheck="false"></label>`).join(''); campos();
  for (const k in AGENTES) { const i = $('admN-' + k); i.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') i.blur(); }; i.onchange = () => { const n = nomear(k, i.value); salvarPerfil(); campos(); som('compra'); $('admAviso').textContent = n === nomeOriginal(k) ? `${n} está com o nome original.` : `${nomeOriginal(k)} agora se chama ${n}.`; ctx.mudou(); }; }
  $('admNomesZera').onclick = () => { for (const k in AGENTES) nomear(k, ''); salvarPerfil(); campos(); som('clique'); $('admAviso').textContent = 'Os agentes voltaram aos nomes originais.'; ctx.mudou(); };
  $('admFechar').onclick = () => d.close(); d.addEventListener('close', () => { if (!abriuPausado) ctx.retomar(); });
  for (const b of document.querySelectorAll('.abreAdm')) b.onclick = abrirAdmin;
}
function pousar() { const J = G.jogador; if (!lutando() || !J) return; J.vel.set(0, 0, 0); if (!ctx.livre(J.pos.x, J.pos.y, J.pos.z, J.r, J.h) || Math.abs(J.pos.x) > 59 || Math.abs(J.pos.z) > 59) J.pos.copy(G.atacante === 0 || G.modo !== 'disputa' ? V(0, 0, -50.5) : V(0.2, G.mapa.topo, 51.5)); }
function estado() { for (const [k, , pode] of ACAO) $('admA-' + k).disabled = !pode(); $('admLivre').textContent = textoLivre(); $('admFora').hidden = lutando(); $('admAcoes').hidden = !lutando(); }
export function abrirAdmin() { ligarSom(); const d = $('adm'); if (d.open) return; $('opcoes').close(); abriuPausado = G.fase === 'menu' || G.pausado; if (!abriuPausado) ctx.pausar(); $('admAviso').textContent = ''; estado(); d.showModal(); }
export function passoAdmin(dt) { // efeitos contínuos dos botões ligados
  const J = G.jogador; if (A.poder) { J.cd.q = J.cd.e = 0; J.ult = 100; } if (A.dinheiro) G.creditos = 9000; if (A.ver) for (const e of G.inimigos) e.revela = Math.max(e.revela || 0, 0.2); if (A.gelo) for (const e of G.inimigos) if (!e.bot) e.paralisa = Math.max(e.paralisa || 0, 0.15);
  if (A.relogio) { if (G.fase === 'preparo') G.relogio += dt; if (G.modo === 'disputa' && G.fase === 'combate') { partida.P.t -= dt; if (partida.P.nucleo.estado === 'plantado') partida.P.nucleo.t += dt; } }
  if (Object.values(A).some((v) => v !== false && v !== 1)) G.admUsado = true; const s = $('admSelo'); if (s.hidden === !!G.admUsado) s.hidden = !G.admUsado;
}
