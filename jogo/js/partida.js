// Disputa 5v5: compra, ataque e defesa, Núcleo, economia, placar. Também o campo de treino.
import * as THREE from 'three';
import { G, V, clamp, suave, rnd, sorteio } from './estado.js';
import { AGENTES, ARMAS, REGRAS as R, APELIDOS } from './dados.js';
import { criarBot, campo, TIMES } from './bots.js';
import { ferir, centro } from './inimigos.js';
import { visao, raio } from './fisica.js';
import { chaoEm, cortina } from './poderes.js';
import * as fx from './efeitos.js';
import * as hud from './hud.js';
import { E, soltarTudo } from './entrada.js';
import { som } from './audio.js';

const $ = (i) => document.getElementById(i);
const P = { slots: [[], []], placar: [0, 0], rodada: 1, t: 0, prog: 0, tAtor: 0, ator: null, nucleo: { estado: 'fora' } };
export { P };
const espelho = (s, [x, z, a, b]) => (s === 'A' ? { x, z, olha: { x: a, z: b } } : { x: -x, z, olha: { x: -a, z: b } });
const eu = () => P.slots[0].find((s) => s.eu);
const noPonto = (p) => { for (const k in G.mapa.pontos) if (Math.abs(p.x - G.mapa.pontos[k].x) < 6.5 && Math.abs(p.z - G.mapa.pontos[k].z) < 6 && Math.abs(p.y - G.mapa.topo) < 1) return k; return null; };

// ---------------------------------------------------------------- objetos fixos
let malhaN, paredes = [], marcas = {};
function letra(t) { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.strokeStyle = x.fillStyle = '#fff'; x.lineWidth = 9; x.beginPath(); x.arc(128, 128, 116, 0, 7); x.stroke(); x.lineWidth = 3; x.beginPath(); x.arc(128, 128, 100, 0, 7); x.stroke(); x.font = '800 150px "Saira Condensed",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 128, 138); x.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 900; k++) { x.globalAlpha = 0.25 + Math.random() * 0.6; x.beginPath(); x.arc(Math.random() * 256, Math.random() * 256, Math.random() ** 3 * 9, 0, 7); x.fill(); } return new THREE.CanvasTexture(c); }
export function prepararMapa() {
  for (const k in G.mapa.pontos) { const m = new THREE.Mesh(new THREE.PlaneGeometry(7, 7).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: letra(k), transparent: true, opacity: 0.62, color: 0xd9cdb8, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })); m.rotation.y = Math.PI; m.position.set(G.mapa.pontos[k].x, G.mapa.topo + 0.035, G.mapa.pontos[k].z - 0.4); m.visible = false; G.cena.add(m); marcas[k] = m; }
  malhaN = new THREE.Group(); const a = new THREE.MeshStandardMaterial({ color: 0x23272d, metalness: 0.8, roughness: 0.3 }), l = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.9, 0.4) }); malhaN.add(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.16, 6), a)); const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.17), l); c.position.y = 0.42; malhaN.add(c); for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, 0.05), a); b.position.set(Math.sin(i * 2.094) * 0.22, 0.32, Math.cos(i * 2.094) * 0.22); malhaN.add(b); } malhaN.userData = { c, l }; malhaN.traverse((o) => (o.castShadow = true)); malhaN.visible = false; G.cena.add(malhaN);
  for (const [z, y] of [[-43, 0], [44, 2]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(120, 5), new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, c: { value: new THREE.Color(0x4c9ff2) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float t;uniform vec3 c;void main(){vec2 p=u*vec2(96.,4.);float l=smoothstep(.45,.5,max(abs(fract(p.x)-.5),abs(fract(p.y+t*.3)-.5)));float g=pow(1.-u.y,2.);gl_FragColor=vec4(c*(l*.7+g*.6),(l*.4+g*.5)*smoothstep(1.,.6,u.y));}' })); m.position.set(0, y + 2.5, z); m.visible = false; G.cena.add(m); paredes.push(m); }
}
const barreira = (v) => paredes.forEach((m, i) => { m.visible = v; m.material.uniforms.c.value.setHex(TIMES[(i === 0) === (G.atacante === 0) ? 0 : 1].cor); });

// ---------------------------------------------------------------- times
export function montarTimes(meuAgente, nome, aliados) {
  const nomes = [...APELIDOS].sort(() => Math.random() - 0.5), ids = Object.keys(AGENTES), rivais = [...ids].sort(() => Math.random() - 0.5).slice(0, 5), s = (n, a, extra) => ({ nome: n, agente: a, k: 0, m: 0, a: 0, creditos: R.inicio, arma: 'pardal', colete: 0, ...extra });
  P.slots = [[s(nome, meuAgente, { eu: true }), ...aliados.map((a) => s(a.nome, a.agente))], rivais.map((a) => s(nomes.filter((n) => !aliados.some((x) => x.nome === n))[rivais.indexOf(a)], a))]; G.atacante = Math.random() < 0.5 ? 0 : 1; return P;
}
export const apelido = (usados) => sorteio(APELIDOS.filter((n) => !usados.includes(n)));

export function iniciarDisputa() {
  G.modo = 'disputa'; Object.assign(P, { placar: [0, 0], rodada: 1 }); for (const k in marcas) marcas[k].position.set(G.mapa.pontos[k].x, G.mapa.topo + 0.06, G.mapa.pontos[k].z - 0.4); paredes[1].position.y = G.mapa.topo + 2.5; G.creditos = R.inicio; Object.assign(G.jogador, { arsenal: ['pardal'], primaria: null, arma: 'pardal', ult: 0, escudo: 0, sobrecarga: 0 }); for (const k in marcas) marcas[k].visible = true; $('topo').hidden = true; $('placar').hidden = false; $('creditos').hidden = false; novaRodada();
}
export function limparUnidades() { for (const l of [G.inimigos, G.aliados]) { for (const e of l) G.cena.remove(e.raiz); l.length = 0; } G.projeteis.length = 0; for (const e of G.efeitos.splice(0)) e.fim?.(); G.efeitos.length = 0; G.fumacas.length = G.barreiras.length = 0; malhaN.visible = false; }
export function encerrar() { limparUnidades(); barreira(false); for (const k in marcas) marcas[k].visible = false; $('placar').hidden = true; $('topo').hidden = false; $('marcos').replaceChildren(); $('acao').hidden = true; G.ordem = null; G.jogador.assistindo = null; G.noite = 0; }

function comprarBot(s) {
  if (s.arma === 'pardal') { const op = ['onca', 'gaviao', 'carcara', 'jiboia', 'vespa'].filter((w) => ARMAS[w].preco <= s.creditos), ec = P.placar[0] + P.placar[1] > 0 && s.creditos < 2000 && Math.random() < 0.5; if (op.length && !ec) { const w = op.includes('carcara') && Math.random() < 0.65 ? 'carcara' : sorteio(op); s.arma = w; s.creditos -= ARMAS[w].preco; } }
  if (s.colete < 30 && s.creditos >= 500) { s.colete = 50; s.creditos -= 500; }
}
function novaRodada() {
  limparUnidades(); const J = G.jogador, troca = P.rodada === R.metade + 1; if (troca) { G.atacante = 1 - G.atacante; for (const t of P.slots) for (const s of t) Object.assign(s, { creditos: R.inicio, arma: 'pardal', colete: 0 }); G.creditos = R.inicio; Object.assign(J, { arsenal: ['pardal'], primaria: null, escudo: 0, ult: Math.min(J.ult, 50) }); J.arma = 'pardal'; }
  const atq = G.atacante === 0; for (const t of [0, 1]) P.slots[t].forEach((s, i) => { s.un = null; s.danoMeu = 0; const x = (i - 2) * 1.9 + rnd(-0.2, 0.2), z = t === G.atacante ? -54 + (i % 2) * 1.3 : 55 - (i % 2) * 1.4; if (s.eu) { J.pos.set(t === G.atacante ? 0 : 0.2, t === G.atacante ? 0 : G.mapa.topo, t === G.atacante ? -50.5 : 51.5); J.vel.set(0, 0, 0); J.yaw = atq ? Math.PI : 0; J.pitch = 0; J.coice = 0; } else { comprarBot(s); criarBot(s, t, x || 0.5, z, t === G.atacante ? 0 : G.mapa.topo); } });
  Object.assign(J, { vida: J.max, recarregando: 0, impulso: null, assistindo: null, atravessa: 0, sobrecarga: 0, h: 1.75, mira: 0, primaria: J.primaria }); J.cd.q = J.cd.e = 0; J.encher(); G.dor = 0; G.noite = 0;
  taticas(); P.ator = null; P.prog = 0; P.nucleo = { estado: 'mao', dono: atq ? J : sorteio(G.inimigos), pos: V(), t: 0 };
  G.fase = 'preparo'; G.relogio = R.compra; soltarTudo(); barreira(true); hud.montarPlacar(P); hud.anunciar(troca ? 'Troca de lado' : `Rodada ${P.rodada}`, atq ? 'Ataque: plante o Núcleo em A ou B' : 'Defesa: não deixe plantar o Núcleo'); G.abrirLoja();
}
function taticas() {
  const alvo = (P.alvo = sorteio(['A', 'B'])), at = G.atacante ? G.inimigos : G.aliados, de = G.atacante ? G.aliados : G.inimigos, fl = alvo === 'A' ? 'l' : 'o'; P.executa = rnd(12, 22); P.alerta = null; P.plantio = { x: G.mapa.pontos[alvo].x + rnd(-2.5, 2.5), z: G.mapa.pontos[alvo].z + rnd(1.2, 3) };
  at.forEach((e, i) => { e.caminho = G.mapa.rotas[i < 3 ? fl : 'm'].map((q) => [q[0] + rnd(-0.9, 0.9), q[1]]); e.passoRota = 0; e.posto = espelho(alvo, G.mapa.postos[(i + 1) % 5]); e.atraso = rnd(0, 3); });
  const div = sorteio([['A', 'A', 'B', 'B', 'M'], ['A', 'B', 'M', 'A', 'B'], ['A', 'B', 'A', 'B', 'B']]); const n = { A: rnd(5) | 0, B: rnd(5) | 0 };
  de.forEach((e, i) => { const s = div[i % 5]; e.lugar = s; e.posto = s === 'M' ? { x: rnd(-5, 5), z: 18.6, olha: { x: 0, z: 6 } } : espelho(s, G.mapa.postos[n[s]++ % 5]); });
}

// ---------------------------------------------------------------- ordens dos bots
const dist2 = (e, q) => Math.hypot(e.pos.x - q.x, e.pos.z - q.z);
function agir(e, dt, tempo, feito) { if (P.ator && P.ator !== e && P.tAtor > 0) return false; if (P.ator !== e) { P.ator = e; P.prog = 0; } P.tAtor = 0.25; P.total = tempo; P.prog += dt; if (Math.random() < dt * 3) som('recarga1', e.pos, 0.35); if (P.prog >= tempo) { P.ator = null; P.prog = 0; feito(e); } return true; }
const segurar = (e, q) => (dist2(e, q) > 1.1 ? { campo: campo(q.x, q.z) } : { olha: q.olha, agacha: 0.4 });
G.ordem = null;
function ordem(e, dt) {
  const N = P.nucleo, ataca = e.time === G.atacante;
  if (ataca) {
    if (N.estado === 'chao' && perseguidor(G.atacante ? G.inimigos : G.aliados, N.pos) === e) { if (dist2(e, N.pos) < 1.1) { N.estado = 'mao'; N.dono = e; } else return { campo: campo(N.pos.x, N.pos.z) }; }
    if (N.estado === 'plantado') { const q = (e.guarda ??= (() => { const p = espelho(N.ponto, sorteio(G.mapa.postos)); return { x: p.x, z: p.z, olha: N.pos }; })()); return segurar(e, q); }
    if (N.dono === e && P.t > 70) e.passoRota = 9; // pouco tempo: vai direto
    if ((e.atraso -= dt) > 0) return { olha: { x: 0, z: 10 } };
    if (e.passoRota < e.caminho.length) { const [x, z] = e.caminho[e.passoRota]; if (dist2(e, { x, z }) < 2.4) { if (e.passoRota === 1 && P.t < P.executa) return { olha: { x: x * 0.8, z: z + 12 }, agacha: 0.3 }; e.passoRota++; } else return { campo: campo(x, z), devagar: e.passoRota === 1 }; }
    if (N.dono === e) { if (dist2(e, P.plantio) > 1 && !noPonto(e.pos)) return { campo: campo(P.plantio.x, P.plantio.z) }; agir(e, dt, R.plantar, () => plantar(e, P.alvo)); return { agindo: true, olha: e.posto.olha }; }
    return segurar(e, e.posto);
  }
  if (N.estado === 'plantado') {
    const del = perseguidor(G.atacante ? G.aliados : G.inimigos, N.pos); if (e === del) { if (dist2(e, N.pos) > 1.3) return { campo: campo(N.pos.x, N.pos.z) }; if (P.ator !== G.jogador) { agir(e, dt, R.desarmar, () => desarmar(e)); return { agindo: true, olha: { x: 0, z: 14 } }; } }
    if (dist2(e, N.pos) > 5 || !e.chegou) { if (dist2(e, N.pos) < 4.5) e.chegou = true; return { campo: campo(N.pos.x, N.pos.z) }; } return { olha: { x: e.pos.x * 2 - N.pos.x, z: e.pos.z * 2 - N.pos.z }, agacha: 0.4 };
  }
  if (e.alvo && !P.alerta) for (const k in G.mapa.pontos) if (dist2(e.alvo, G.mapa.pontos[k]) < 19) P.alerta = { ponto: k, t: 0 };
  if (P.alerta && e.lugar !== P.alerta.ponto && !e.rodou && P.alerta.t > 1.5) { e.rodou = true; if (e.lugar === 'M' || Math.random() < 0.6) { e.lugar = P.alerta.ponto; e.posto = espelho(e.lugar, sorteio(G.mapa.postos)); } }
  return segurar(e, e.posto);
}
const perseguidor = (l, p) => l.reduce((m, e) => (e.paralisa > 0 ? m : !m || dist2(e, p) < dist2(m, p) ? e : m), null);

function plantar(e, ponto) {
  const N = P.nucleo; Object.assign(N, { estado: 'plantado', dono: null, ponto, t: R.explode, bip: 0 }); N.pos.set(e.pos.x, G.mapa.topo, e.pos.z); if (e !== G.jogador) N.pos.addScaledVector(V(-Math.sin(e.yaw), 0, -Math.cos(e.yaw)), 0.5); malhaN.position.copy(N.pos); malhaN.visible = true; for (const s of P.slots[G.atacante]) s.creditos += R.planta; if (G.atacante === 0) G.creditos = Math.min(R.teto, G.creditos + R.planta); if (e === G.jogador) G.jogador.carga(15); fx.anel(N.pos, 0xff5a3a, 5, 0.8, 3); som('pronto'); hud.anunciar('Núcleo plantado', G.atacante === 0 ? `Proteja o ponto ${ponto}` : `Desarme no ponto ${ponto}`);
}
function desarmar(e) { P.nucleo.estado = 'fora'; malhaN.visible = false; fx.esferaLuz(P.nucleo.pos, 0x4c9ff2, 5, 0.6, 2, 0.6); fimRodada(1 - G.atacante, 'Núcleo desarmado'); }
function explodir() {
  const N = P.nucleo, p = N.pos.clone().setY(3); N.estado = 'fora'; malhaN.visible = false; fx.explosao(p, 13, 0xff6a2a); fx.esferaLuz(p, 0xffb060, 17, 0.9, 3, 0.8); fx.anel(N.pos, 0xffb060, 24, 1.1, 4); fx.tremer(1.6); som('explosao', null, 1.8); for (const e of [...G.inimigos, ...G.aliados]) if (dist2(e, N.pos) < 13) ferir(e, 999, { arma: 'nucleo', dono: { slot: null, pos: N.pos, time: G.atacante } }); if (dist2(G.jogador, N.pos) < 13) G.jogador.sofrer(999, N.pos, { arma: 'nucleo' }); fimRodada(G.atacante, 'Núcleo detonado');
}
function largar(quem) { const N = P.nucleo; if (N.estado !== 'mao' || N.dono !== quem) return; N.estado = 'chao'; N.dono = null; N.pos.set(quem.pos.x, chaoEm(quem.pos.x, quem.pos.z, quem.pos.y), quem.pos.z); malhaN.position.copy(N.pos); malhaN.visible = true; G.aviso('O Núcleo caiu'); }

// ---------------------------------------------------------------- mortes e placar
export function aoAbater(e, critico, info = {}) {
  if (G.modo === 'treino') { G.abates++; if (critico) G.criticos++; som('abate'); hud.feed('Alvo', critico, 0); P.renascer.push({ t: 1.4, p: e.casa }); return; }
  const J = G.jogador, d = info.dono, meu = d === J, s = meu ? eu() : d?.slot; e.slot.m++; e.slot.arma = 'pardal'; e.slot.colete = 0; if (s) { s.k++; s.creditos = Math.min(R.teto, s.creditos + R.abate); } largar(e);
  if (d?.slot && d.time === 0 && !meu && Math.random() < 0.5) falar(d, sorteio(['peguei um', 'menos um', 'um a menos'])); if (e.time === 0 && !J.assistindo) falar(e, noMeio(e.pos) ? 'morri no meio' : `caí perto do ${e.pos.x > 0 ? 'A' : 'B'}`, true);
  if (meu) { G.abates++; if (critico) G.criticos++; G.creditos = Math.min(R.teto, G.creditos + R.abate); J.carga(critico ? 20 : 16); som('abate'); if (G.agente === 'brasa' && J.vida > 0) J.vida = Math.min(J.max, J.vida + 12); hud.abateMeu(critico); } else if (e.slot.danoMeu > 0 && e.time === 1) eu().a++;
  hud.feedMorte(s, e.slot, info.arma, critico, s ? P.slots[0].includes(s) : e.time === 1); hud.montarPlacar(P);
}
export function aoMorrer(p) { const s = p?.dono?.slot; eu().m++; if (s) { s.k++; s.creditos = Math.min(R.teto, s.creditos + R.abate); } largar(G.jogador); hud.feedMorte(s, eu(), p?.arma, false, false); Object.assign(G.jogador, { arsenal: ['pardal'], primaria: null, escudo: 0 }); som('derrota', null, 0.5); soltarTudo(); P.assistir = 1.3; hud.montarPlacar(P); }

// recados do time no canto da tela
let tFala = 0; const noMeio = (p) => Math.abs(p.x) < 24; const falar = (e, t, ja) => { if (!e?.slot || (!ja && G.tempo - tFala < 2.5)) return; tFala = G.tempo; hud.chat(e.slot.nome, t); };
function recados() { // fumaça do time e aviso de contato
  const at = G.atacante ? G.inimigos : G.aliados; if (!P.fumou && P.t > P.executa - 1.5 && P.nucleo.estado !== 'plantado') { const e = at.filter((x) => !x.morto).sort((a, b) => dist2(a, P.plantio) - dist2(b, P.plantio))[0]; if (e && dist2(e, P.plantio) < 46) { P.fumou = true; const q = espelho(P.alvo, sorteio(G.mapa.postos)); cortina(V(q.x, G.mapa.topo, q.z), 12, 3.8); if (e.time === 0) falar(e, `smoke no ${P.alvo}`, true); } }
  const v = G.aliados.find((e) => !e.morto && e.alvo && !e.avisou); if (v) { v.avisou = true; falar(v, noMeio(v.alvo.pos) ? 'tem gente no meio' : `contato no ${v.alvo.pos.x > 0 ? 'A' : 'B'}`); }
}
export function fimRodada(venc, motivo) {
  if (G.fase !== 'combate') return; G.fase = 'intervalo'; P.t = 5; P.placar[venc]++; P.motivo = motivo; const g = venc === 0; for (const t of [0, 1]) for (const s of P.slots[t]) { s.creditos = Math.min(R.teto, s.creditos + (t === venc ? R.vitoria : R.derrota)); if (s.un && !s.un.morto) s.colete = Math.round(s.un.esc); } G.creditos = Math.min(R.teto, G.creditos + (g ? R.vitoria : R.derrota)); P.ator = null; som(g ? 'vitoria' : 'derrota'); hud.anunciar(g ? 'Rodada vencida' : 'Rodada perdida', motivo); hud.montarPlacar(P);
}
const camP = V(), camO = V(), dd = V(); let tVis = 0;
function assistir(dt) {
  const J = G.jogador; if (J.vida > 0 || !P.slots[0].length) { return; } if ((P.assistir -= dt) > 0) return; const l = G.aliados.filter((e) => !e.morto); if (!l.length) { J.assistindo = J.assistindo || null; return; } if (!J.assistindo || J.assistindo.morto) { J.assistindo = l[0]; P.camNova = true; }
  if (E.fogo && !E.fogoSegurado) { J.assistindo = l[(l.indexOf(J.assistindo) + 1) % l.length]; P.camNova = true; } E.fogoSegurado = E.fogo; const e = J.assistindo, s = Math.sin(e.yaw), c = Math.cos(e.yaw); camO.set(e.pos.x, e.pos.y + 1.75, e.pos.z); dd.set(s + c * 0.28, 0.2, c - s * 0.28).normalize(); const h = raio(camO, dd, 2.9), k = Math.max(0.3, (h ? h.t : 2.9) - 0.25); camO.addScaledVector(dd, k); if (P.camNova) { camP.copy(camO); P.yawC = e.yaw; P.camNova = false; } camP.lerp(camO, 1 - Math.exp(-12 * dt)); let y = e.yaw - P.yawC; y = Math.atan2(Math.sin(y), Math.cos(y)); P.yawC += y * Math.min(1, dt * 8); G.camera.position.copy(camP); G.camera.rotation.set(-0.08 + e.pitch * 0.6, P.yawC, 0, 'YXZ'); G.camera.fov = suave(G.camera.fov, 70, 8, dt); G.camera.updateProjectionMatrix(); G.camera.updateMatrixWorld();
}

export function passoDisputa(dt) {
  const J = G.jogador, N = P.nucleo; G.nucleoDe = N.dono; for (const m of paredes) m.material.uniforms.t.value += dt; G.noite = Math.max(0, (G.noite || 0) - dt);
  if (G.fase === 'preparo') { // ninguém sai da base durante a compra
    if (G.atacante === 0) { if (J.pos.z > -43.5) { J.pos.z = -43.5; J.vel.z = 0; } } else if (J.pos.z < 44.5) { J.pos.z = 44.5; J.vel.z = 0; } if ((G.relogio -= dt) <= 0) liberar();
  } else if (G.fase === 'combate') {
    P.t += dt; recados(); if (P.alerta) P.alerta.t += dt; if ((P.tAtor -= dt) <= 0) { P.ator = null; P.prog = 0; }
    if (N.estado === 'chao' && G.atacante === 0 && J.vida > 0 && dist2(J, N.pos) < 1.3) { N.estado = 'mao'; N.dono = J; malhaN.visible = false; som('pegar'); G.aviso('Você pegou o Núcleo'); } if (N.estado === 'mao') malhaN.visible = false;
    if (N.estado === 'plantado') { N.t -= dt; if ((N.bip -= dt) <= 0) { N.bip = clamp(N.t / 30, 0.13, 1); som('clique', N.pos, 2.4); fx.anel(N.pos, 0xff5a3a, 1.1, 0.35); } malhaN.userData.c.rotation.y += dt * (3 + (R.explode - N.t) * 0.3); if (N.t <= 0) explodir(); }
    // ação do jogador
    P.podeAgir = null; if (J.vida > 0 && J.noChao) { if (G.atacante === 0 && N.estado === 'mao' && N.dono === J && noPonto(J.pos)) P.podeAgir = 'plantar'; else if (G.atacante === 1 && N.estado === 'plantado' && dist2(J, N.pos) < 1.9) P.podeAgir = 'desarmar'; }
    if (P.podeAgir && E.usar && G.fase === 'combate') { if (P.ator !== J) P.tAtor = 0; J.vel.x *= 0.6; J.vel.z *= 0.6; P.podeAgir === 'plantar' ? agir(J, dt, R.plantar, () => plantar(J, noPonto(J.pos))) : agir(J, dt, R.desarmar, () => desarmar(J)); }
    if (G.fase === 'combate') { const va = G.aliados.length + (J.vida > 0 ? 1 : 0), vr = G.inimigos.length, pl = N.estado === 'plantado'; if (!vr && !(pl && G.atacante === 1)) fimRodada(0, 'Time rival eliminado'); else if (!va && !(pl && G.atacante === 0)) fimRodada(1, 'Seu time foi eliminado'); else if (!pl && P.t >= R.rodada && !P.ator) fimRodada(1 - G.atacante, 'O tempo acabou'); }
  } else if (G.fase === 'intervalo' && (P.t -= dt) <= 0) { if (Math.max(...P.placar) >= R.vencer) { G.fase = 'fim'; G.aoFimPartida(P.placar[0] > P.placar[1], P); return; } P.rodada++; novaRodada(); return; }
  if ((tVis -= dt) <= 0) { tVis = 0.2; if (J.vida > 0) { G.camera.getWorldDirection(dd); for (const e of G.inimigos) { centro(e, camO); const l = camO.clone().sub(G.camera.position); if (l.normalize().dot(dd) > 0.6 && visao(G.camera.position, camO)) e.visto = 1.2; } } }
  for (const e of G.aliados) if (!e.morto) e.raiz.visible = J.vida <= 0 || dist2(e, J) > 1.2; // aliado colado não tampa a câmera
  assistir(dt); hud.passoDisputaHud(P, dt);
}
export function liberar() { if (G.fase !== 'preparo') return; G.fecharLoja(); G.fase = 'combate'; P.t = 0; barreira(false); G.ordem = ordem; P.fumou = false; if (G.aliados[0]) falar(sorteio(G.aliados), G.atacante === 0 ? `vamos ${P.alvo}` : sorteio(['seguro o A', 'fico no meio', 'seguro o B']), true); som('rodada'); G.aviso(G.atacante === 0 ? 'Você está com o Núcleo' : 'Segure os pontos A e B'); }

// ---------------------------------------------------------------- treino
export function iniciarTreino() {
  G.modo = 'treino'; G.atacante = 0; G.ordem = null; P.renascer = G.mapa.alvos.map((p) => ({ t: 0, p })); P.slots = [[], []]; Object.assign(G.jogador, { arsenal: Object.keys(ARMAS), primaria: 'carcara', arma: 'carcara', ult: 100, escudo: 0, vida: 100 }); G.creditos = 9000; G.jogador.encher(); G.jogador.pos.set(0, 0, -24.6); G.jogador.vel.set(0, 0, 0); G.jogador.yaw = Math.PI; G.jogador.pitch = 0; G.fase = 'combate'; $('creditos').hidden = true; hud.anunciar('Campo de treino', 'Poderes recarregam rápido. Aperte B para trocar de arma');
}
export function passoTreino(dt) {
  const J = G.jogador; J.ult = Math.min(100, J.ult + dt * 25); for (const k in J.cd) J.cd[k] = Math.max(0, J.cd[k] - dt * 3); if (J.municao[J.arma].reserva < 999) J.municao[J.arma].reserva = Infinity; G.noite = Math.max(0, (G.noite || 0) - dt);
  for (let i = P.renascer.length - 1; i >= 0; i--) { const r = P.renascer[i]; if ((r.t -= dt) > 0) continue; P.renascer.splice(i, 1); const [x, z] = r.p, e = criarBot({ nome: 'Alvo', agente: sorteio(Object.keys(AGENTES)), arma: 'vespa', k: 0, m: 0 }, 1, x, z, chaoEm(x, z, G.mapa.topo + 0.8)); e.parado = true; e.casa = r.p; e.yaw = Math.atan2(x - J.pos.x, z - J.pos.z); fx.anel(e.pos, 0xff4a3a, 1.5, 0.5); }
}
