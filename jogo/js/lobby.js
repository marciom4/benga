// Lobby: abas, modos, missões, arsenal com skins, carreira, seleção de agente e tela de confronto.
import { G, rnd } from './estado.js';
import { AGENTES, ARMAS, ORDEM_ARMAS, DIFIC, SKINS, TRAJES } from './dados.js';
import { perfil, salvarPerfil, nivel, patente, missoes, guarda, liberado } from './perfil.js';
import { montarTimes, apelido } from './partida.js';
import { MAPAS } from './mapas.js';
import { icone, retrato } from './hud.js';
import { ligarSom, som } from './audio.js';
const $ = (i) => document.getElementById(i), IDS = Object.keys(AGENTES);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const MODOS = { disputa: ['Competitivo', '5v5: plante ou desarme o Núcleo. Vence quem fizer 5 rodadas.'], sobrevivencia: ['Sobrevivência', 'Você contra 8 ondas de invasores e o Colosso.'], treino: ['Treinamento', 'Alvos parados, todas as armas e poderes rápidos.'] };
let ctx, modo = 'disputa', S = null, armaSel = 'carcara', busca = 0;
G.vista = 'jogar';

export function iniciarLobby(c) {
  ctx = c; modo = MODOS[guarda.ler('modo')] ? guarda.ler('modo') : 'disputa';
  for (const b of document.querySelectorAll('#abas button[data-v]')) b.onclick = () => { ligarSom(); som('clique'); ver(b.dataset.v); };
  $('modos').innerHTML = Object.entries(MODOS).map(([k, [n, d]]) => `<label class="modo m-${k}"><input type="radio" name="modo" id="modo-${k}" value="${k}" ${k === modo ? 'checked' : ''}><span title="${d}">${n}</span></label>`).join(''); $('modos').onchange = (e) => { modo = e.target.value; guarda.gravar('modo', modo); som('clique'); botoes(); };
  const dif = guarda.ler('dific'); if (DIFIC[dif]) G.dificuldade = dif; $('dific').innerHTML = Object.entries(DIFIC).map(([k, v]) => `<label><input type="radio" name="dif" id="dif-${k}" value="${k}" ${k === G.dificuldade ? 'checked' : ''}><span>${v.nome}</span></label>`).join(''); $('dific').onchange = (e) => { G.dificuldade = e.target.value; guarda.gravar('dific', G.dificuldade); };
  $('lista').innerHTML = IDS.map((k) => `<button data-id="${k}" id="ag-${k}" style="--c:${AGENTES[k].css}" aria-pressed="false">${retrato(k)}<span>${AGENTES[k].nome}</span></button>`).join(''); for (const b of $('lista').children) b.onclick = () => escolher(b.dataset.id);
  $('nome').value = perfil.nome; $('nome').onchange = (e) => { perfil.nome = e.target.value.trim().slice(0, 14) || 'Você'; e.target.value = perfil.nome; salvarPerfil(); };
  $('jogar').onclick = jogar; $('trocarAg').onclick = () => ver('agentes'); $('confirmar').onclick = confirmar; $('desistir').onclick = () => { S = null; ver('jogar'); };
  for (const b of document.querySelectorAll('.vaga')) b.onclick = () => { // cada vaga: sorteio ou um agente fixo para o bot
    const i = +b.dataset.i, livre = IDS.filter((k) => k === vagas[i] || (k !== G.agente && !vagas.includes(k))); vagas[i] = livre[livre.indexOf(vagas[i]) + 1] || null; guarda.gravar('esquadrao', vagas); ligarSom(); som('clique'); cartazes(); };
  $('chipFoto').onclick = () => ver('carreira'); mostrarMapa(); $('destaque').onclick = async () => { const ids = Object.keys(MAPAS), id = ids[(ids.indexOf(G.mapaId) + 1) % ids.length]; ligarSom(); som('clique'); botoes(); $('mapaNome').textContent = 'Montando…'; await new Promise((r) => setTimeout(r, 40)); await ctx.trocarMapa(id); mostrarMapa(); };
  escolher(guarda.ler('agente') || 'brisa', true); ver('jogar');
}
const mostrarMapa = () => { $('mapaNome').textContent = G.mapa.nome; if (G.mapaFoto) $('destaque').style.backgroundImage = `url(${G.mapaFoto})`; };
let vagas = guarda.ler('esquadrao'); if (!Array.isArray(vagas) || vagas.length !== 4) vagas = ['trovao', 'nevoa', 'brasa', 'lince']; vagas = vagas.map((k) => (AGENTES[k] ? k : null));
function cartazes() {
  vagas = vagas.map((k) => (k === G.agente ? IDS.find((q) => q !== G.agente && !vagas.includes(q)) || null : k)); G.esquadrao = [vagas[0], vagas[1], G.agente, vagas[2], vagas[3]]; $('chipFoto').innerHTML = retrato(G.agente);
  document.querySelectorAll('.vaga').forEach((b, i) => { const k = vagas[i]; b.classList.toggle('cheia', !!k); b.innerHTML = k ? `<b>${AGENTES[k].nome}</b><small>Bot</small>` : '<i>+</i><small>sorteado</small>'; b.setAttribute('aria-label', k ? `Bot com ${AGENTES[k].nome}. Trocar` : 'Escolher o agente deste bot'); });
}
export function ver(v) {
  G.vista = v; $('menu').dataset.v = v; for (const b of document.querySelectorAll('#abas button[data-v]')) b.setAttribute('aria-current', b.dataset.v === v ? 'page' : 'false');
  for (const b of $('lista').children) b.querySelector('span').textContent = AGENTES[b.dataset.id].nome;
  $('chipNome').textContent = perfil.nome; $('chipNv').textContent = `${nivel()} · ${patente().nome}`; if (v === 'jogar') { escolher(guarda.ler('agente') || 'brisa', true); botoes(); cartazes(); $('missoes').innerHTML = missoes().map((q) => `<li class="${q.p >= q.alvo ? 'feita' : ''}"><span>${q.nome}</span><b>${q.p}/${q.alvo}</b><i style="--k:${q.p / q.alvo}"></i><small>${q.xp} XP</small></li>`).join(''); } if (v === 'arsenal') arsenal(); if (v === 'carreira') carreira();
}
function botoes() { busca = 0; $('jogar').textContent = 'Jogar'; $('jogar').classList.remove('busca'); const s = guarda.ler('partida'), b = $('continuar'); b.hidden = !(modo === 'sobrevivencia' && s && s.g.rodada > 1 && AGENTES[s.g.agente]); if (!b.hidden) { b.textContent = `Continuar da rodada ${s.g.rodada}`; b.onclick = () => ctx.sobrevivencia(s); }  }
export function escolher(id, mudo) {
  if (!AGENTES[id]) id = 'brisa'; if (S && (S.pronto || S.time.some((t) => t.agente === id && t.trancado))) return som('negado'); G.agente = id; const a = AGENTES[id]; document.documentElement.style.setProperty('--ag', a.css); if (!mudo) { ligarSom(); som('clique'); if (!S) guarda.gravar('agente', id); }
  for (const b of $('lista').children) b.setAttribute('aria-pressed', b.dataset.id === id); $('agNome').textContent = a.nome; $('agPapel').textContent = a.papel; $('agFrase').textContent = a.frase; $('lobAg').textContent = a.nome; $('lobPapel').textContent = a.papel;
  $('agPod').innerHTML = [...['q', 'e', 'x'].map((k) => `<li><span class="ic">${icone(id, k)}</span><div><h3>${a.poderes[k].nome}<kbd>${k.toUpperCase()}</kbd></h3><p>${a.poderes[k].desc}</p></div></li>`), `<li><span class="ic pas"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l2.6 5.8 6.4.7-4.8 4.3 1.4 6.2L12 16.8 6.4 20l1.4-6.2L3 9.5l6.4-.7z"/></svg></span><div><h3>${a.passiva[0]}<small>passiva</small></h3><p>${a.passiva[1]}</p></div></li>`].join('');; trajes(); if (S) desenharTime();
}
const css = (n) => '#' + n.toString(16).padStart(6, '0');
function trajes() { // trajes do agente escolhido
  const id = G.agente, at = perfil.trajes[id] || 'padrao'; $('trajes').innerHTML = Object.entries(TRAJES).map(([k, t]) => { const u = t.uni || AGENTES[id].uni, e = t.e || [u.placa, u.pano, AGENTES[id].corHex], ok = liberado(t); return `<button class="sec traje" id="traje-${k}" data-k="${k}" aria-pressed="${k === at}" ${ok ? '' : 'disabled'} aria-label="Traje ${t.nome}${ok ? '' : `, libera no nível ${t.nivel}`}"><i style="background:linear-gradient(135deg,${css(e[0])} 0 40%,${css(e[1])} 40% 70%,${css(e[2])} 70%)"></i><span>${t.nome}</span><small>${ok ? '' : `nível ${t.nivel}`}</small></button>`; }).join('');
  for (const b of $('trajes').children) b.onclick = () => { perfil.trajes[id] = b.dataset.k; salvarPerfil(); som('compra'); ctx.vestirAgente(id); refotos(); trajes(); };
}
function refotos() { for (const b of $('lista').children) { const i = b.querySelector('img'); if (i) i.src = G.retrato[b.dataset.id]; } if (S) desenharTime(); }
export const girar = (d) => { if (G.vista === 'agentes' || G.vista === 'selecao') escolher(IDS[(IDS.indexOf(G.agente) + d + IDS.length) % IDS.length]); };
function jogar() { ligarSom(); som('clique'); if (busca > 0) return botoes(); if (modo === 'treino') return ctx.treino(); if (modo === 'sobrevivencia') return ctx.sobrevivencia(); busca = 2.6; $('jogar').classList.add('busca'); $('jogar').innerHTML = 'Montando times de bots…<small>toque para cancelar</small>'; }

// ---------- seleção de agente ----------
function abrirSelecao() { botoes(); const nomes = [perfil.nome]; S = { t: 25, pronto: false, time: vagas.map((k) => { const n = apelido(nomes); nomes.push(n); return { nome: n, agente: k, trancado: !!k, em: rnd(2.5, 13) }; }) }; som('rodada'); ver('selecao'); escolher(guarda.ler('agente') || 'brisa', true); desenharTime(); }
function desenharTime() {
  const l = (n, a, tr, eu) => `<li class="${tr ? 'ok' : ''} ${eu ? 'eu' : ''}" style="--c:${a ? AGENTES[a].css : '#e9e6df55'}"><span class="ic">${a ? retrato(a) : ''}</span><div><b>${esc(n)}</b><small>${a ? AGENTES[a].nome : 'escolhendo…'}</small></div></li>`;
  $('time').innerHTML = l(perfil.nome, G.agente, S.pronto, true) + S.time.map((t) => l(t.nome, t.agente, t.trancado)).join(''); for (const b of $('lista').children) b.classList.toggle('ocupado', S.time.some((t) => t.agente === b.dataset.id)); $('confirmar').disabled = S.pronto; $('confirmar').textContent = S.pronto ? 'Confirmado' : `Confirmar ${AGENTES[G.agente].nome}`;
}
function confirmar() { if (!S || S.pronto) return; S.pronto = true; som('pronto'); for (const t of S.time) if (!t.trancado) t.em = Math.min(t.em, rnd(0.2, 1.4)); desenharTime(); }
export function passoLobby(dt) {
  if (busca > 0 && (busca -= dt) <= 0) abrirSelecao(); if (!S) { $('lista').querySelectorAll('.ocupado').forEach((b) => b.classList.remove('ocupado')); return; }
  S.t -= dt; const s = String(Math.max(0, Math.ceil(S.t))); if ($('selT').textContent !== s) $('selT').textContent = s; if (S.t <= 0) confirmar(); let mudou = false;
  for (const t of S.time) if (!t.trancado && (t.em -= dt) <= 0) { const u = [G.agente, ...S.time.map((x) => x.agente)], l = IDS.filter((k) => !u.includes(k)); t.agente = l[(Math.random() * l.length) | 0]; t.trancado = true; mudou = true; som('clique'); } if (mudou) desenharTime();
  if (S.pronto && S.time.every((t) => t.trancado)) { S.fim = (S.fim ?? 0.9) - dt; if (S.fim <= 0) { const t = S.time; S = null; confronto(montarTimes(G.agente, perfil.nome, t)); } }
}
function confronto(P) {
  const l = (s) => `<li style="--c:${AGENTES[s.agente].css}"><span class="ic">${retrato(s.agente)}</span><div><b>${esc(s.nome)}</b><small>${AGENTES[s.agente].nome}</small></div></li>`; $('vs').style.setProperty('--mapa', G.mapaFoto ? `url(${G.mapaFoto})` : 'none'); $('vs').innerHTML = `<ul class="nos">${P.slots[0].map(l).join('')}</ul><div><h2>${G.mapa.nome}</h2><p>Você começa ${G.atacante === 0 ? 'atacando' : 'defendendo'}</p></div><ul class="eles">${P.slots[1].map(l).join('')}</ul>`; $('vs').hidden = false; $('menu').hidden = true; som('suprema'); setTimeout(() => { ctx.disputa(); $('vs').hidden = true; }, 3200);
}
// ---------- arsenal ----------
function arsenal() {
  $('arsLista').innerHTML = ORDEM_ARMAS.map((k) => `<button class="sec" id="ars-${k}" data-id="${k}" aria-pressed="${k === armaSel}">${ARMAS[k].nome}<small>${ARMAS[k].tipo}</small></button>`).join(''); for (const b of $('arsLista').children) b.onclick = () => { armaSel = b.dataset.id; som('clique'); arsenal(); };
  const at = perfil.skins[armaSel] || 'padrao', w = ARMAS[armaSel]; $('arsNome').textContent = w.nome; $('arsInfo').textContent = `${w.tipo} · ${w.dano * (w.balins || 1)} de dano · pente de ${w.pente} · ${w.preco ? w.preco + ' créditos' : 'grátis'}`;
  $('skins').innerHTML = Object.entries(SKINS).map(([k, s]) => `<button id="skin-${k}" data-k="${k}" aria-pressed="${k === at}" ${liberado(s) ? '' : 'disabled'}><canvas width="360" height="150"></canvas><b>${s.nome}</b><small>${!liberado(s) ? `nível ${s.nivel}` : k === at ? 'em uso' : 'usar'}</small></button>`).join('');
  for (const b of $('skins').children) { b.querySelector('canvas').getContext('2d').drawImage(ctx.foto(armaSel, b.dataset.k), 0, 0); b.onclick = () => { perfil.skins[armaSel] = b.dataset.k; salvarPerfil(); som('compra'); ctx.skinMudou(armaSel); refotos(); arsenal(); }; } $('arsFoto').getContext('2d').drawImage(ctx.foto(armaSel, at, true), 0, 0);
}
// ---------- carreira ----------
function carreira() {
  const p = patente(), t = perfil.v + perfil.d; $('carreira').innerHTML = `<div class="pat"><small>Patente</small><h2>${p.nome}</h2><div class="barra"><i style="width:${p.k * 100}%"></i></div><p>${p.prox ? `Faltam ${p.falta} pontos para ${p.prox}` : 'Você chegou ao topo'}</p><small>Nível ${nivel()}</small><div class="barra"><i style="width:${(perfil.xp % 1000) / 10}%"></i></div><p>${perfil.xp % 1000} de 1000 XP</p></div>
  <dl>${[['Vitórias', perfil.v], ['Aproveitamento', t ? Math.round((perfil.v / t) * 100) + '%' : '–'], ['Abates', perfil.ab], ['Abates por morte', perfil.mo ? (perfil.ab / perfil.mo).toFixed(1).replace('.', ',') : '–'], ['Abates na cabeça', perfil.cab]].map(([a, b]) => `<div><dd>${b}</dd><dt>${a}</dt></div>`).join('')}</dl>
  <div class="hist"><h3>Últimas partidas</h3>${perfil.hist.length ? perfil.hist.map((h) => `<p class="${h.v ? 'v' : ''}"><b>${h.v ? 'Vitória' : 'Derrota'}</b><span>${h.a}</span><span>${AGENTES[h.ag]?.nome || ''}</span><span>${h.k} / ${h.m} / ${h.as}</span></p>`).join('') : '<p>Jogue uma Disputa 5v5 e ela aparece aqui.</p>'}</div>`;
}
export function tabela(P) { return [0, 1].map((t) => `<table class="t${t}"><thead><tr><th>${t ? 'Rivais' : 'Seu time'}</th><th>Abates</th><th>Mortes</th><th>Assist.</th></tr></thead><tbody>${[...P.slots[t]].sort((a, b) => b.k - a.k).map((s) => `<tr class="${s.eu ? 'eu' : ''}"><td>${esc(s.nome)} <small>${AGENTES[s.agente].nome}</small></td><td>${s.k}</td><td>${s.m}</td><td>${s.a}</td></tr>`).join('')}</tbody></table>`).join(''); }
