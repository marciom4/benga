// Bots do 5v5: enxergam, se movem por rotas, trocam tiros e cumprem o objetivo.
import { G, V, clamp, suave, rnd, sorteio } from './estado.js';
import { AGENTES, ARMAS, IA } from './dados.js';
import { criarCombatente } from './modelos.js';
import { moverCorpo, visao } from './fisica.js';
import { cortina } from './poderes.js';
import * as fx from './efeitos.js';
import { som } from './audio.js';

export const TIMES = [{ nome: 'Aliados', cor: 0x35d6c0 }, { nome: 'Rivais', cor: 0xff4a3a }];
const campos = new Map(); let nav;
export const definirNav = (n) => (nav = n);
export function campo(x, z) { // campo de distâncias até um ponto, calculado uma vez
  const k = Math.round(x) + ',' + Math.round(z); if (!campos.has(k)) { const c = Object.create(nav); c.dist = new Float32Array(nav.dist.length); c.calcular({ x, z }); campos.set(k, c); } return campos.get(k);
}
const BOT = { nome: 'Rival', vida: 100, vel: 5, r: 0.34, h: 1.78, cab: 1.75, rc: 0.17, valor: 200 };

export function criarBot(slot, time, x, z, y) {
  const a = AGENTES[slot.agente], alt = a.forma.altura, m = criarCombatente(a, TIMES[time].cor), arma = slot.arma || 'pardal'; m.armar(arma);
  const e = { bot: true, slot, time, d: { ...BOT, nome: slot.nome, h: 1.78 * alt, cab: 1.75 * alt }, ...m, pos: V(x, y, z), vel: V(), r: 0.34, h: 1.78 * alt, noChao: true, vida: 100, max: 100, esc: slot.colete || 0, yaw: time === G.atacante ? Math.PI : 0, nasce: 0, arma, pente: ARMAS[arma].pente, rec: 0, t: 0, tiros: 0, reacao: 0, alvo: null, tVe: rnd(0.2), lado: 1, tLado: 0, lento: 0, paralisa: 0, queima: 0, tQueima: 0, revela: 0, cego: 0, visto: 0, empurra: V(), passo: rnd(6), flash: 0, coice: 0, pitch: 0, poder: 1, preso: 0, rota: [], agacha: 0, varre: rnd(6), vx: 0, vz: 0, tOuve: 0 };
  e.raiz.position.copy(e.pos); G.cena.add(e.raiz); (time ? G.inimigos : G.aliados).push(e); slot.un = e; return e;
}
export function matarBot(e, info) {
  if (e.morto) return; e.morto = true; const l = e.time ? G.inimigos : G.aliados; l.splice(l.indexOf(e), 1); for (const x of e.raiox) x.visible = false;
  const c = V(e.pos.x, e.pos.y + 1, e.pos.z), cr = TIMES[e.time].cor, q = Math.sign(rnd(-1, 1)) || 1; som('quebra', c, 0.7); fx.faisca(c, cr, 18, 6, 0.1, 0.6); let cai = 0;
  fx.anel(e.pos, cr, 1.6, 0.6); const M = [e.mats.fosco, e.mats.metal]; for (const m of M) { m.transparent = true; m.emissive.setHex(cr); m.emissiveIntensity = 0; }
  // o avatar tomba e se desfaz em luz
  G.efeitos.push({ t: 0, dur: 1.5, passo: (k, dt) => { cai = Math.min(1.45, cai + dt * 4.5); e.raiz.rotation.set(-cai * q, e.yaw + Math.PI, 0, 'YXZ'); for (const m of M) { m.emissiveIntensity = k * 1.6; m.opacity = clamp((1 - k) * 2, 0, 1); } if (Math.random() < 0.7) fx.brasa(e.pos.x + rnd(-0.6, 0.6), e.pos.y + rnd(0.6), e.pos.z + rnd(-0.6, 0.6), 0, rnd(1, 3), 0, 0.7, 0.13, 0, cr, 2.5); }, fim: () => G.cena.remove(e.raiz) });
  G.aoAbater?.(e, info.critico, info);
}
// quem ouve um tiro se vira para ele
G.barulho = (u) => { if (G.modo === 'sobrevivencia') return; for (const e of u.time ? G.aliados : G.inimigos) if (!e.alvo && e.pos.distanceTo(u.pos) < 24 && Math.random() < 0.5) { e.ouve = u.pos.clone(); e.tOuve = 1.4; } };

const olho = V(), al = V(), d3 = V(), rumo = { x: 0, z: 0 };
const vivos = (t) => (t ? [...G.aliados, ...(G.jogador.vida > 0 ? [G.jogador] : [])] : G.inimigos);
function procurar(e) {
  if (e.cego > 0) return null; let m = null, md = 1e9; olho.set(e.pos.x, e.pos.y + e.h * 0.88, e.pos.z); const fx_ = -Math.sin(e.yaw), fz = -Math.cos(e.yaw);
  for (const u of vivos(e.time)) {
    if (u.morto) continue; const dx = u.pos.x - e.pos.x, dz = u.pos.z - e.pos.z, d = Math.hypot(dx, dz) || 1; if (d > (e.arma === 'gaviao' ? 46 : u === e.alvo ? 36 : 30) || (d > 5 && (dx * fx_ + dz * fz) / d < 0.05 && u !== e.alvo)) continue;
    al.set(u.pos.x, u.pos.y + u.h * 0.8, u.pos.z); const p = d - (u === e.alvo ? 6 : 0); if (p < md && visao(olho, al)) { md = p; m = u; if (u.bot) u.visto = 1.2; }
  } return m;
}
function atirar(e, alvo) {
  const w = ARMAS[e.arma], I = IA[G.dificuldade], k = e.time ? 1 : 0.95, esc = e.arma === 'jiboia' ? 5 : 1; const lado = 0.1, s = Math.sin(e.yaw), c = Math.cos(e.yaw);
  olho.set(e.pos.x + c * lado - s * 0.7, e.pos.y + e.h * 0.73, e.pos.z - s * lado - c * 0.7); al.set(alvo.pos.x, alvo.pos.y + alvo.h * (Math.random() < 0.16 ? 0.93 : 0.62), alvo.pos.z); const dist = al.distanceTo(olho), mov = Math.hypot(alvo.vel.x, alvo.vel.z);
  const err = (I.disp * (e.arma === 'gaviao' ? 0.35 : e.arma === 'jiboia' ? 1.5 : 1) * (1 + mov * 0.07) * (1 + Math.hypot(e.vx, e.vz) * 0.1)) * k;
  for (let i = 0; i < esc; i++) { d3.copy(al).sub(olho).normalize(); d3.x += rnd(-err, err); d3.y += rnd(-err, err) * 0.6; d3.z += rnd(-err, err); d3.normalize(); G.projeteis.push({ pos: olho.clone(), dir: d3.clone(), vel: 130, dano: (w.dano * (esc > 1 ? 1.5 : 1) * (e.arma === 'gaviao' ? 0.6 : 1) * (dist > 30 ? 0.8 : 1)) * (e.time ? I.dano : 0.7), vida: 0.6, tam: 0.62, cor: TIMES[e.time].cor, origem: e.pos.clone(), time: e.time, dono: e, arma: e.arma }); }
  e.coice = 1; e.pente--; som(e.arma, olho, 0.55); fx.clarao(olho, 0xffa050, 7, 24, 7); fx.brasa(olho.x, olho.y, olho.z, 0, 0, 0, 0.05, 0.42, 0.15, 0xffb060, 4); G.barulho(e); e.visto = Math.max(e.visto, 1);
}
function usarPoder(e, alvo, dist) { // versão enxuta dos poderes: um uso por rodada
  e.poder = 0; const id = e.slot.agente;
  if (id === 'jaci') { if (e.vida > 60) { e.poder = 1; return; } e.vida = Math.min(100, e.vida + 45); fx.anel(e.pos, 0x5aa8ff, 2, 0.6); som('agua', e.pos, 0.6); }
  else if (id === 'brasa' && dist > 6 && dist < 26) { d3.set(alvo.pos.x, alvo.pos.y + 0.3, alvo.pos.z).sub(olho.set(e.pos.x, e.pos.y + 1.6, e.pos.z)).normalize(); G.projeteis.push({ pos: olho.clone(), dir: d3.clone(), vel: 24, dano: 38, vida: 3, tam: 1.8, cor: 0xff8a2a, origem: e.pos.clone(), time: e.time, dono: e, arma: 'poder', explode: 2.6 }); som('fogo', e.pos, 0.7); }
  else if (id === 'nevoa') cortina(V((e.pos.x + alvo.pos.x) / 2, Math.min(e.pos.y, alvo.pos.y), (e.pos.z + alvo.pos.z) / 2), 8, 3.4);
  else if (id === 'brisa' || id === 'lince') { const s = sorteio([-1, 1]); e.empurra.set(Math.cos(e.yaw) * s * 16, 0, -Math.sin(e.yaw) * s * 16); som('vento', e.pos, 0.5); for (let i = 0; i < 8; i++) fx.brasa(e.pos.x, e.pos.y + rnd(1.7), e.pos.z, rnd(-1, 1), 0, rnd(-1, 1), 0.5, 0.15, 0, AGENTES[id].corHex, 2.5); }
  else if (id === 'trovao') { alvo.lento = 1.5; if (alvo === G.jogador) G.aviso?.('Varredura inimiga: você foi marcado'); fx.anel(e.pos, 0xffd83a, 12, 0.7); }
}

export function passoBot(e, dt) {
  const I = IA[G.dificuldade], luta = G.fase === 'combate' && !e.parado; e.lento -= dt; e.paralisa -= dt * 2; e.revela -= dt; e.cego -= dt; e.visto -= dt; e.tOuve -= dt; e.t -= dt; e.flash = Math.max(0, e.flash - dt * 9); e.coice = Math.max(0, e.coice - dt * 10);
  if (e.queima > 0) { e.queima -= dt * 1.5; if (Math.random() < dt * 20) fx.brasa(e.pos.x + rnd(-0.3, 0.3), e.pos.y + rnd(1.7), e.pos.z + rnd(-0.3, 0.3), 0, 2, 0, 0.45, 0.4, 0.05, 0xff7a2a, 2.4); }
  let mx = 0, mz = 0, vel = ARMAS[e.arma].vel * 5.1 * (e.lento > 0 ? 0.5 : 1), virar = e.yaw, pitch = 0, agacha = 0;
  if (e.rec > 0 && (e.rec -= dt) <= 0) e.pente = ARMAS[e.arma].pente;
  if ((e.tVe -= dt) <= 0) { e.tVe = rnd(0.1, 0.2); const a = luta ? procurar(e) : null; if (a && a !== e.alvo) { e.reacao = I.reacao * rnd(0.75, 1.35) * (e.tOuve > 0 ? 0.7 : 1) * (a === G.jogador && G.agente === 'nevoa' ? 1.4 : 1); e.tiros = 0; } if (!a && e.alvo) { e.ouve = e.alvo.pos.clone(); e.tOuve = 1.8; } e.alvo = a; }
  const ativo = !(e.paralisa > 0), A = e.alvo && !e.alvo.morto && e.alvo.vida > 0 ? e.alvo : null, obj = luta && ativo ? G.ordem?.(e, dt) : null;
  if (ativo && A && !(obj?.agindo && A.pos.distanceTo(e.pos) > 25)) {
    const dx = A.pos.x - e.pos.x, dz = A.pos.z - e.pos.z, dist = Math.hypot(dx, dz) || 1; virar = Math.atan2(-dx, -dz); pitch = Math.atan2(A.pos.y + A.h * 0.7 - e.pos.y - e.h * 0.8, dist); e.reacao -= dt;
    if ((e.tLado -= dt) <= 0) { e.tLado = rnd(0.35, 1); e.lado = sorteio([-1, 1, 0]); } if (e.bateu) e.lado *= -1;
    mx = (-dz / dist) * e.lado; mz = (dx / dist) * e.lado; vel *= e.tiros ? 0.35 : 0.7; if (e.arma === 'jiboia' && dist > 9) { mx += dx / dist; mz += dz / dist; vel = 5; } if (e.tiros && dist > 18) agacha = 0.5;
    const avanca = e.time === G.atacante && dist > (G.nucleoDe === e ? 9 : 15); // atacantes seguem para o objetivo enquanto atiram
    if (avanca && obj?.campo && obj.campo.direcao(e.pos.x, e.pos.z, rumo)) { mx = rumo.x + mx * 0.35; mz = rumo.z + mz * 0.35; vel = ARMAS[e.arma].vel * (e.tiros ? 2.4 : 4.2); agacha = 0; }
    if (e.poder && e.reacao < -0.3 && Math.random() < dt * 0.55) usarPoder(e, A, dist);
    let dy = virar - e.yaw; dy = Math.abs(Math.atan2(Math.sin(dy), Math.cos(dy)));
    if (e.reacao <= 0 && e.t <= 0 && dy < 0.25 && e.rec <= 0) { const w = ARMAS[e.arma]; if (e.pente <= 0) { e.rec = w.recarga * 1.2; e.tiros = 0; } else { if (!e.tiros) e.tiros = w.cad > 0.5 ? 1 : (rnd(3, 7) | 0) + (w.cad < 0.09 ? 3 : 0); atirar(e, A); e.tiros--; e.t = e.tiros ? Math.max(w.cad, w.auto ? 0 : 0.24) * 1.15 : rnd(0.28, 0.6) + (w.cad > 0.5 ? w.cad : 0); } }
  } else if (ativo && luta && obj) {
    if (obj.agindo) { agacha = 1; if (obj.olha) virar = Math.atan2(e.pos.x - obj.olha.x, e.pos.z - obj.olha.z); }
    else if (obj.campo && obj.campo.direcao(e.pos.x, e.pos.z, rumo)) { mx = rumo.x; mz = rumo.z; virar = Math.atan2(-mx, -mz); if (obj.devagar) vel *= 0.6; }
    else if (obj.olha) { e.varre += dt * 0.7; virar = Math.atan2(e.pos.x - obj.olha.x, e.pos.z - obj.olha.z) + Math.sin(e.varre) * 0.5; agacha = obj.agacha || 0; }
    if (e.tOuve > 0 && e.ouve) { virar = Math.atan2(e.pos.x - e.ouve.x, e.pos.z - e.ouve.z); if (!obj.agindo) vel *= 0.6; }
    if (e.pente < ARMAS[e.arma].pente * 0.4 && e.rec <= 0) e.rec = ARMAS[e.arma].recarga * 1.2;
  }
  const quer = Math.hypot(mx, mz) > 0.3; for (const o of [...G.inimigos, ...G.aliados]) if (o !== e) { const ax = e.pos.x - o.pos.x, az = e.pos.z - o.pos.z, q = Math.hypot(ax, az); if (q < 1 && q > 0.01) { mx += (ax / q) * (1 - q) * 1.4; mz += (az / q) * (1 - q) * 1.4; } }
  const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } if (!ativo) mx = mz = 0;
  e.empurra.multiplyScalar(Math.exp(-4 * dt)); e.vx = suave(e.vx, mx * vel, 9, dt); e.vz = suave(e.vz, mz * vel, 9, dt); e.vel.x = e.vx + e.empurra.x; e.vel.z = e.vz + e.empurra.z; e.vel.y -= 19 * dt; const x0 = e.pos.x, z0 = e.pos.z; moverCorpo(e, dt);
  if (quer && !A && Math.hypot(e.pos.x - x0, e.pos.z - z0) < vel * dt * 0.25) { if ((e.preso += dt) > 0.6) { e.preso = 0; if (e.noChao) e.vel.y = 6.5; e.empurra.set(rnd(-5, 5), 0, rnd(-5, 5)); } } else e.preso = 0;
  let dy = virar - e.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); e.yaw += dy * Math.min(1, dt * (A ? 10 : 6));
  // aparência
  e.raiz.position.copy(e.pos); e.raiz.rotation.y = e.yaw + Math.PI; const f = e.flash * 0.8, zz = e.paralisa > 0 ? 0.3 : 0; e.mats.fosco.emissive.setRGB(f + zz, f * 0.7 + zz * 0.85, f * 0.55); e.mats.metal.emissive.copy(e.mats.fosco.emissive);
  const rx = e.revela > 0; if (rx !== e.rxAtivo) { e.rxAtivo = rx; for (const x of e.raiox) x.visible = rx; } if (e.cego > 0 && Math.random() < dt * 12) fx.brasa(e.pos.x + rnd(-0.15, 0.15), e.pos.y + e.h, e.pos.z + rnd(-0.15, 0.15), 0, 0.8, 0, 0.5, 0.12, 0, 0xffffff, 2.5);
  const v = Math.hypot(e.vx, e.vz); e.passo += v * dt * 2.1; e.anda = suave(e.anda || 0, Math.min(1, v / 3.5), 10, dt); e.frente = -Math.sin(e.yaw) * e.vx - Math.cos(e.yaw) * e.vz; e.pitch = suave(e.pitch, pitch, 9, dt); e.agacha = suave(e.agacha, agacha, 8, dt); e.pose(e);
  if (v > 3 && e.noChao && (e.tPasso = (e.tPasso || 0) + v * dt) > 2.2) { e.tPasso = 0; som('passo', e.pos, 1.5); }
}
