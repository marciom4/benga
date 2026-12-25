// Interface: vida, munição, poderes, minimapa, loja, avisos.
import * as THREE from 'three';
import { G, clamp } from './estado.js';
const pv = new THREE.Vector3();
import { ARMAS, AGENTES, ORDEM_ARMAS, RODADAS, REGRAS as R } from './dados.js';
const $ = (i) => document.getElementById(i);
const txt = (e, t) => { if (e._t !== t) { e._t = t; e.textContent = t; } };

export const ICONES = {
  brisa: { q: 'M3 12h13M11 6l7 6-7 6M3 7h4M3 17h4', e: 'M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8a2.5 2.5 0 1 1-2 4', x: 'M4 4h16M6 8h13M8 12h9M10 16h5M12 20h2' },
  brasa: { q: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-6 1 2 2 2 3 3 1-3 0-5 0-8z', e: 'M4 21V11c2 1 2-3 2-6 3 3 3 6 3 8M9 21V9c2-1 3-4 3-7 3 4 3 8 3 11M15 21V11c2 0 3-3 3-5 2 3 2 6 2 15z', x: 'M14 14m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0M9 9L3 3M13 7l-3-4M7 13l-4-3' },
  jaci: { q: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11zM12 11v6M9 14h6', e: 'M3 18a9 9 0 0 1 18 0zM8 14a5 5 0 0 1 4-4', x: 'M2 19c4 0 4-13 11-13 5 0 6 6 2 6-2 0-2-2-1-3M2 21h20M13 15c1 3 4 4 8 4' },
  nevoa: { q: 'M6 18a4 4 0 0 1 0-8 6 6 0 0 1 11-2 5 5 0 0 1 1 10zM8 21h9', e: 'M5 20l6-8-3-1 7-8M13 20l6-8-3-1 3-4', x: 'M20 14A8.5 8.5 0 1 1 10 4a7 7 0 0 0 10 10zM17 3v4M15 5h4' },
  lince: { q: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2', e: 'M6 5h9v6H6zM15 8h6M10 11v4M10 15l-5 6M10 15l5 6', x: 'M2 12c4-6 16-6 20 0-4 6-16 6-20 0zM12 8v8' },
  trovao: { q: 'M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M7 7a7 7 0 0 0 0 10M17 7a7 7 0 0 1 0 10M4 4a11 11 0 0 0 0 16M20 4a11 11 0 0 1 0 16', e: 'M3 12l4-5 3 8 4-10 3 9 4-4', x: 'M13 2L5 14h6l-1 8 9-13h-6z' },
};
export const icone = (a, k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONES[a][k]}"/></svg>`;

export const retrato = (a) => (G.retrato?.[a] ? `<img src="${G.retrato[a]}" alt="">` : icone(a, 'x'));
let mapa, mx, base; const El = {};
export function iniciarHud() {
  for (const i of ['hud', 'vida', 'vidaN', 'escudoN', 'escudo', 'pente', 'reserva', 'armaNome', 'armaSil', 'rodada', 'relogio', 'creditos', 'mira', 'acerto', 'dor', 'avisos', 'grito', 'setas', 'feed', 'chefe', 'chefeB', 'luneta', 'recarga', 'placar', 'marcos', 'acao']) El[i] = $(i);
  for (const i of ['s1', 's2', 's3', 'slots', 'chat', 'poderes', 'escBar']) El[i] = $(i); mapa = $('mapa'); mx = mapa.getContext('2d'); desenharMapa();
}
export function desenharMapa() { // planta do mapa atual, usada no minimapa
  base = document.createElement('canvas'); base.width = base.height = 512; const b = base.getContext('2d'); b.fillStyle = '#0f1011'; b.fillRect(0, 0, 512, 512); b.fillStyle = '#5b5d5c'; b.fillRect(16, 22, 480, 468);
  for (const c of [...G.colisores].sort((a, d) => a.y1 - d.y1)) { if (c.fantasma) continue; b.fillStyle = c.x1 - c.x0 > 40 && c.z1 - c.z0 > 10 ? (c.y1 > 3 ? '#8b9092' : '#727879') : c.y1 - c.y0 > 2.9 ? '#0f1011' : c.degrau ? '#6b6e6d' : '#3b3d3d'; b.fillRect((c.x0 + 64) * 4, (c.z0 + 64) * 4, (c.x1 - c.x0) * 4, (c.z1 - c.z0) * 4); }
}
export function montarPoderes() {
  const a = AGENTES[G.agente]; document.documentElement.style.setProperty('--ag', a.css);
  $('poderes').innerHTML = ['q', 'e', 'x'].map((k) => `<button class="pod ${k === 'x' ? 'ult' : ''}" data-p="${k}" id="pod-${k}" aria-label="${a.poderes[k].nome}"><i></i>${icone(a.id, k)}<kbd>${k.toUpperCase()}</kbd><b></b></button>`).join(''); for (const k of 'qex') { const e = $('pod-' + k); El['p' + k] = e; El['i' + k] = e.querySelector('i'); El['b' + k] = e.querySelector('b'); }
}
const setas = [];
G.indicarDano = (o) => { const e = document.createElement('div'); El.setas.append(e); setas.push({ e, o: o.clone(), t: 1 }); };
G.marcarAcerto = (c) => { El.acerto.className = ''; void El.acerto.offsetWidth; El.acerto.className = c ? 'on crit' : 'on'; };
G.aviso = (t) => { const e = document.createElement('p'); e.textContent = t; El.avisos.replaceChildren(e); };
G.grito = (t) => { El.grito.textContent = t; El.grito.className = ''; void El.grito.offsetWidth; El.grito.className = 'on'; };
export function anunciar(t, s) { const e = $('anuncio'); e.innerHTML = '<h2></h2><p></p>'; e.children[0].textContent = t; e.children[1].textContent = s; e.className = ''; void e.offsetWidth; e.className = 'on'; }
export function feed(nome, critico, valor) { const e = document.createElement('p'); e.textContent = `${nome}${critico ? ' na cabeça' : ''}  +${valor}`; if (critico) e.className = 'crit'; El.feed.prepend(e); while (El.feed.children.length > 5) El.feed.lastChild.remove(); setTimeout(() => e.remove(), 3200); }

// armas à direita, poderes só quando interessam
const slot = (e, img, nome, n, on) => { const k = img + nome + on; if (e._k === k) return; e._k = k; e.hidden = !img; e.className = on ? 'on' : ''; e.innerHTML = img ? `<sup>${n}</sup>${img[0] === '<' ? img : `<img src="${img}" alt="">`}${on ? `<span>${nome}</span>` : ''}` : ''; };
const NUC = '<svg viewBox="0 0 64 26" fill="currentColor" aria-label="Núcleo"><path d="M6 9h10V5h32v4h10v10H48v3H16v-3H6zM22 9v8h20V9zM27 1h10v3H27z"/><path d="M25 11h14v4H25z"/></svg>';
let tPod = 0, ultCheia = false;
function passoSlots(J, dt) {
  const S = G.silhueta || {}, p = J.primaria && J.primaria !== 'pardal' ? J.primaria : null; slot(El.s1, p ? S[p] : '', p ? ARMAS[p].nome : '', 1, J.arma === p); slot(El.s2, S.pardal || '', ARMAS.pardal.nome, 2, J.arma === 'pardal'); slot(El.s3, G.modo === 'disputa' && G.nucleoDe === J ? NUC : '', 'Núcleo', 3, false);
  const cheia = J.ult >= 100; if (cheia && !ultCheia || J.gesto > 0 || G.fase === 'preparo' || G.modo === 'treino') tPod = 3; ultCheia = cheia; tPod -= dt; El.poderes.classList.toggle('some', tPod <= 0 && !G.toque);
}
export function chat(nome, texto) { const e = document.createElement('p'); e.innerHTML = `<b>${esc(nome)}</b> : ${esc(texto)}`; El.chat.append(e); while (El.chat.children.length > 4) El.chat.firstChild.remove(); setTimeout(() => e.remove(), 7000); }

export function passoHud(dt, restam) {
  const J = G.jogador, a = ARMAS[J.arma], m = J.municao[J.arma];
  El.vida.style.transform = `scaleX(${J.vida / J.max})`; El.escudo.style.transform = `scaleX(${J.escudo / 100})`; txt(El.vidaN, String(Math.ceil(J.vida))); txt(El.escudoN, String(Math.ceil(J.escudo))); El.vida.classList.toggle('baixa', J.vida < 30);
  txt(El.pente, J.sobrecarga > 0 ? '∞' : String(m.pente)); txt(El.reserva, '/ ' + (m.reserva === Infinity ? '∞' : m.reserva)); passoSlots(J, dt); txt(El.armaNome, a.nome); if (El.armaSil._a !== J.arma && G.silhueta) { El.armaSil._a = J.arma; El.armaSil.src = G.silhueta[J.arma]; } El.pente.classList.toggle('baixa', m.pente <= a.pente * 0.25 && J.sobrecarga <= 0);
  if (G.modo === 'sobrevivencia') txt(El.rodada, G.rodada > RODADAS.length ? `Rodada ${G.rodada} · infinito` : `Rodada ${G.rodada} de ${RODADAS.length}`); if (G.modo === 'treino') { txt(El.rodada, 'Treino'); txt(El.relogio, `${G.abates} abates`); } else if (G.modo === 'sobrevivencia') txt(El.relogio, G.fase === 'preparo' ? `Começa em ${Math.ceil(G.relogio)} s` : `${restam} ${restam === 1 ? 'invasor' : 'invasores'}`); txt(El.creditos, `$${G.creditos}`);
  for (const k of 'qe') { const t = J.cd[k], T = AGENTES[G.agente].poderes[k].cd; El['i' + k].style.transform = `scaleY(${t / T})`; txt(El['b' + k], t > 0 ? String(Math.ceil(t)) : ''); El['p' + k].classList.toggle('ok', t <= 0); } El.ix.style.transform = `scaleY(${1 - J.ult / 100})`; txt(El.bx, J.ult < 100 ? `${Math.floor(J.ult)}%` : ''); El.px.classList.toggle('ok', J.ult >= 100);
  // mira dinâmica
  const v = Math.hypot(J.vel.x, J.vel.z), esp = (a.disp * (1 + v * 0.09) * (J.noChao ? 1 : 1.9) + J.abertura) * (innerHeight / 2) / Math.tan((G.camera.fov * Math.PI) / 360); El.mira.style.setProperty('--g', `${clamp(esp, 4, 80)}px`); El.mira.style.opacity = J.vida > 0 && !J.assistindo ? 1 - Math.min(1, J.mira * 1.6) * (a.luneta ? 1 : 0.85) : 0; El.mira.classList.toggle('alvo', !!G.alvoMira);
  El.luneta.hidden = !(a.luneta && J.mira > 0.8); El.recarga.hidden = J.recarregando <= 0; if (J.recarregando > 0) El.recarga.firstElementChild.style.transform = `scaleX(${1 - J.recarregando / J.tRec})`;
  G.dor = Math.max(0, (G.dor || 0) - dt * 1.6); El.dor.style.opacity = clamp(G.dor * 0.8 + (J.vida < 30 ? 0.35 + Math.sin(G.tempo * 5) * 0.12 : 0), 0, 0.95);
  for (let i = setas.length - 1; i >= 0; i--) { const s = setas[i]; if ((s.t -= dt) <= 0) { s.e.remove(); setas.splice(i, 1); continue; } const an = Math.atan2(s.o.x - J.pos.x, -(s.o.z - J.pos.z)) + J.yaw; s.e.style.transform = `rotate(${an}rad) translateY(-${Math.min(innerWidth, innerHeight) * 0.2}px)`; s.e.style.opacity = s.t; }
  const ch = G.inimigos.find((e) => e.d.chefe); El.chefe.hidden = !ch; if (ch) El.chefeB.style.transform = `scaleX(${ch.vida / ch.max})`;
  // minimapa: gira com o jogador
  const S = mapa.width, z = S / 400; mx.setTransform(1, 0, 0, 1, 0, 0); mx.fillStyle = '#0f1011'; mx.fillRect(0, 0, S, S); mx.translate(S / 2, S / 2); mx.rotate(J.yaw); mx.scale(z, z); mx.translate(-(J.pos.x + 64) * 4, -(J.pos.z + 64) * 4); mx.drawImage(base, 0, 0);
  for (const it of G.itens) { mx.fillStyle = it.tipo === 'vida' ? '#2f9e5a' : '#2c6fb0'; mx.fillRect((it.pos.x + 64) * 4 - 3, (it.pos.z + 64) * 4 - 3, 6, 6); }
  if (G.modo === 'disputa') { mx.font = '700 40px Rajdhani,"Barlow Condensed",sans-serif'; mx.textAlign = 'center'; mx.textBaseline = 'middle'; for (const [k, x, z] of Object.entries(G.mapa.pontos).map(([k, p]) => [k, p.x, p.z])) { const dx = (x - J.pos.x) * 4, dz = (z - J.pos.z) * 4, l = Math.hypot(dx, dz), f = Math.min(1, 168 / l); mx.save(); mx.translate((J.pos.x + 64) * 4 + dx * f, (J.pos.z + 64) * 4 + dz * f); mx.rotate(-J.yaw); mx.fillStyle = '#f2c230'; mx.fillText(k, 0, 1); mx.restore(); } for (const e of G.aliados) { mx.fillStyle = '#4c9ff2'; mx.beginPath(); mx.arc((e.pos.x + 64) * 4, (e.pos.z + 64) * 4, 7, 0, 7); mx.fill(); } }
  for (const e of G.inimigos) if (e.bot ? e.visto > 0 || e.revela > 0 : e.ve || e.revela > 0 || e.alerta || restam <= 3) { mx.fillStyle = '#fff'; mx.beginPath(); mx.arc((e.pos.x + 64) * 4, (e.pos.z + 64) * 4, e.d.chefe ? 9 : 5.4, 0, 7); mx.fill(); mx.fillStyle = '#e0261c'; mx.beginPath(); mx.arc((e.pos.x + 64) * 4, (e.pos.z + 64) * 4, e.d.chefe ? 7 : 4, 0, 7); mx.fill(); }
  mx.setTransform(1, 0, 0, 1, S / 2, S / 2); mx.fillStyle = '#ffffff'; mx.beginPath(); mx.moveTo(0, -13); mx.lineTo(10, 10); mx.lineTo(0, 5); mx.lineTo(-10, 10); mx.fill();
}

// ---------- loja ----------
const barra = (n, v) => `<span>${n}<i><b style="width:${Math.round(clamp(v, 0.05, 1) * 100)}%"></b></i></span>`;
export function montarLoja(fotos, comprar) {
  $('grade').innerHTML = ORDEM_ARMAS.map((id, i) => { const a = ARMAS[id]; return `<button class="arma" data-id="${id}" id="arma-${id}"><canvas width="360" height="150"></canvas><h3>${a.nome} <small>${a.tipo}</small></h3><div class="st">${barra('Dano', (a.dano * (a.balins || 1)) / 170)}${barra('Cadência', 0.075 / a.cad)}${barra('Precisão', 1 - a.disp / 0.075)}</div><p><kbd>${i + 1}</kbd><strong></strong></p></button>`; }).join('');
  for (const b of $('grade').children) { b.querySelector('canvas').getContext('2d').drawImage(fotos[b.dataset.id], 0, 0); b.onclick = () => comprar(b.dataset.id); } $('colete').onclick = () => comprar('colete');
}
export function atualizarLoja() {
  const J = G.jogador; txt($('lojaCred'), `$${G.creditos}`);
  for (const id of ORDEM_ARMAS) { const b = $('arma-' + id), tem = J.arsenal.includes(id), eq = J.primaria === id || (id === 'pardal'); b.classList.toggle('tem', tem && eq); b.classList.toggle('caro', !tem && G.creditos < ARMAS[id].preco); b.querySelector('strong').textContent = tem ? (eq ? 'Equipada' : 'Equipar') : `${ARMAS[id].preco}`; }
  $('colete').classList.toggle('caro', G.creditos < 500 || J.escudo >= 50); $('colete').querySelector('strong').textContent = J.escudo >= 50 ? 'Colete cheio' : 'Colete +50 · 500';
}

// ---------- disputa 5v5 ----------
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export function montarPlacar(P) {
  const J = G.jogador, l = (s, t) => `<i class="${(s.eu ? J.vida > 0 : s.un && !s.un.morto) ? '' : 'morto'} ${s.eu ? 'eu' : ''}" style="--c:${AGENTES[s.agente].css}">${retrato(s.agente)}</i>`; $('pNos').innerHTML = P.slots[0].map(l).join(''); $('pEles').innerHTML = P.slots[1].map(l).join(''); $('sNos').textContent = P.placar[0]; $('sEles').textContent = P.placar[1];
}
export function feedMorte(s, v, arma, critico, bom) { const e = document.createElement('p'), n = ARMAS[arma]?.nome || (arma === 'nucleo' ? 'Núcleo' : 'poder'); e.className = 'morte ' + (bom ? 'bom' : 'ruim'); e.innerHTML = `<b>${s ? esc(s.nome) : 'Núcleo'}</b><em>${G.silhueta?.[arma] ? `<img src="${G.silhueta[arma]}" alt="${n}">` : n}${critico ? '<svg viewBox="0 0 16 16" role="img" aria-label="na cabeça" fill="none" stroke="#e9e8e3" stroke-width="1.6"><circle cx="8" cy="8" r="4.6"/><path d="M8 0v5M8 11v5M0 8h5M11 8h5"/></svg>' : ''}</em><b>${esc(v.nome)}</b>`; El.feed.prepend(e); while (El.feed.children.length > 5) El.feed.lastChild.remove(); setTimeout(() => e.remove(), 3200); }
let seq = 0, tSeq = 0; export function abateMeu(critico) { const t = performance.now(); seq = t - tSeq < 9000 ? seq + 1 : 1; tSeq = t; const nomes = ['', 'Abate', 'Duplo', 'Triplo', 'Quádruplo', 'Limpou o time']; const e = $('selo'); e.innerHTML = `<b></b>${'<i></i>'.repeat(Math.min(5, seq))}`; e.firstChild.textContent = (nomes[Math.min(5, seq)]) + (critico ? ' na cabeça' : ''); e.className = ''; void e.offsetWidth; e.className = 'on'; }
const marcos = new Map();
function marco(id, x, y, z, texto, classe) {
  let m = marcos.get(id); if (!m || !m.isConnected) { m = document.createElement('span'); El.marcos.append(m); marcos.set(id, m); } m._v = true; pv.set(x, y, z).project(G.camera); const tras = pv.z > 1; let sx = (pv.x * 0.5 + 0.5) * innerWidth, sy = (-pv.y * 0.5 + 0.5) * innerHeight; if (classe.includes('fixo')) { if (tras) { sx = innerWidth - sx; sy = innerHeight * 0.82; } sx = clamp(sx, 34, innerWidth - 34); sy = clamp(sy, 78, innerHeight * 0.8); } else if (tras) { m._v = false; return; } m.style.transform = `translate(${sx}px,${sy}px) translate(-50%,-50%)`; if (m.className !== classe) m.className = classe; txt(m, texto);
}
export function passoDisputaHud(P, dt) {
  const J = G.jogador, N = P.nucleo, plantado = N.estado === 'plantado', seg = Math.ceil(G.fase === 'preparo' ? G.relogio : plantado ? N.t : Math.max(0, 100 - P.t)); txt($('tempo'), G.fase === 'intervalo' ? '–' : `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}`); $('tempo').classList.toggle('alerta', plantado); txt($('fase'), G.fase === 'preparo' ? 'COMPRA' : plantado ? `NÚCLEO EM ${N.ponto}` : P.rodada > R.metade * 2 ? 'DESEMPATE' : `RODADA ${P.rodada}/${R.metade * 2}`);
  for (const m of marcos.values()) m._v = false; const dist = (p) => `${Math.round(Math.hypot(p.x - J.pos.x, p.z - J.pos.z))} m`; if (plantado) marco('n', N.pos.x, N.pos.y + 1.3, N.pos.z, 'Núcleo ' + dist(N.pos), 'fixo nucleo'); else if (N.estado === 'chao' && (G.atacante === 0)) marco('n', N.pos.x, N.pos.y + 1, N.pos.z, 'Pegue o Núcleo ' + dist(N.pos), 'fixo nucleo');
  for (const e of G.aliados) if (!e.morto && e !== J.assistindo) marco(e.slot.nome, e.pos.x, e.pos.y + e.h + 0.35, e.pos.z, e.slot.nome + (N.dono === e ? ' ◆' : ''), 'aliado'); for (const [k, m] of marcos) if (!m._v) { m.remove(); marcos.delete(k); }
  const at = P.ator === J, a = El.acao; let t = ''; if (at) t = P.podeAgir === 'plantar' ? 'Plantando' : 'Desarmando'; else if (P.podeAgir) t = G.toque ? `Segure Usar para ${P.podeAgir}` : `Segure F para ${P.podeAgir}`; else if (P.ator && G.fase === 'combate' && P.ator.time === 1) t = G.atacante === 1 ? '' : 'Alguém está desarmando'; else if (J.assistindo) t = `Assistindo ${J.assistindo.slot.nome}. Clique para trocar`; else if (G.fase === 'preparo' && !G.lojaAberta) t = G.toque ? 'Fase de compra' : 'B abre o arsenal, G começa já'; a.hidden = !t; txt($('acaoT'), t); $('acaoB').style.transform = `scaleX(${at ? P.prog / P.total : 0})`; $('tUsar').hidden = !P.podeAgir;
}
