// Robôs: criação, comportamento, tiros e dano.
import { G, V, clamp, suave, rnd, sorteio } from './estado.js';
import { TIPOS, DIFIC } from './dados.js';
import { passoBot, matarBot } from './bots.js';
import { criarRobo } from './modelos.js';
import { criarOperador, tombar } from './operador.js';
// invasores da sobrevivência
const uni = (placa, pano, escuro, altura) => ({ id: 'inv', corHex: 0xff3a24, uni: { placa, pano, escuro }, forma: { altura } });
const INVASOR = { soldado: [uni(0x4a4a46, 0x33352f, 0x151515, 1.01), 'carcara'], corredor: [uni(0x5e4a3a, 0x3a2f28, 0x141313, 0.92), 'jiboia'], atirador: [uni(0x5c5a48, 0x4a4634, 0x171612, 1.06), 'gaviao'], pesado: [uni(0x3b3f44, 0x2a2c30, 0x101112, 1.31), 'onca'], colosso: [uni(0x5a2a22, 0x241f20, 0x0d0d0e, 2.3), 'onca'] };
const criarInimigo = (t) => { if (!INVASOR[t]) return criarRobo(t); const o = criarOperador(INVASOR[t][0], 0xff4a3a); o.armar(INVASOR[t][1]); return o; };
import { moverCorpo, visao, raio, Nav } from './fisica.js';
import * as fx from './efeitos.js';
import { som } from './audio.js';

let nav, navG, tNav = 0;
export const iniciarNav = () => { nav = new Nav(0.38); navG = new Nav(0.9); return nav; };
const LUGARES = [[-24, 21], [24, 21], [-10, 19], [10, 19], [-27, -28], [27, -28], [-24, 1], [24.8, 0], [0, -28.5], [-6, 14.2], [6.5, 14.2], [0, 18.5]];
const olhos = V(), alvo = V(), dirV = V(), tmp = V(), rumo = { x: 0, z: 0 };

export function nascer(tipo, lugar) {
  const d = TIPOS[tipo], p = G.jogador.pos, n = d.chefe ? navG : nav;
  if (!lugar) { const l = LUGARES.filter(([x, z]) => Math.hypot(x - p.x, z - p.z) > 15 && n.altura(x, z) < 2.5).sort(() => Math.random() - 0.5); lugar = l.find(([x, z]) => !visao(tmp.set(x, n.altura(x, z) + 1.5, z), G.camera.position)) || l[0]; }
  const [x, z] = [lugar[0] + rnd(-0.8, 0.8), lugar[1] + rnd(-0.8, 0.8)], y = Math.min(2, n.altura(x, z)), vida = d.vida * DIFIC[G.dificuldade].vida;
  const m = criarInimigo(tipo), e = {
    tipo, d, ...m, pos: V(x, y + (d.voa ? 3.6 : 0), z), vel: V(), r: d.r, h: d.h, noChao: true, vida, max: vida, yaw: rnd(6), nasce: 0.9, estado: 'anda', t: rnd(0.5, 1.4), tiros: 0, ve: false, tVe: rnd(0.2), lado: sorteio([-1, 1]), tLado: 1,
    lento: 0, paralisa: 0, queima: 0, tQueima: 0, revela: 0, empurra: V(), passo: rnd(6), flash: 0, coice: 0, especial: 6, mira: 0, altVoo: rnd(2.6, 4),
  };
  e.raiz.position.copy(e.pos); G.cena.add(e.raiz); G.inimigos.push(e);
  const pf = tmp.set(x, y, z).clone(); fx.anel(pf, 0xff6a3a, 1.8 * d.r * 2.4, 0.8); for (let i = 0; i < 18; i++) fx.brasa(x + rnd(-0.4, 0.4), y + rnd(0.2), z + rnd(-0.4, 0.4), 0, rnd(2, 6), 0, 0.7, 0.14, 0, 0xff7a3a, 4);
  return e;
}
export const centro = (e, out = V()) => out.set(e.pos.x, e.pos.y + (e.d.voa ? 0.1 : e.h * 0.6), e.pos.z);

// dono: quem causou o dano (o jogador, se omitido)
export function ferir(e, dano, { critico = false, p = null, dir = null, mudo = false, dono = null, arma = null } = {}) {
  if (e.morto || e.nasce > 0.5) return;
  const meu = !dono; dono ??= G.jogador; if (meu && e.time === 0) return;
  if (e.bot) { if (!arma) { dano *= 0.5; arma = 'poder'; } if (G.fase !== 'combate' && G.modo !== 'treino') return; const ab = Math.min(e.esc, dano * 0.66); e.esc -= ab; e.vida -= dano - ab; e.ouve = dono.pos; e.tOuve = 1.6; if (meu) { e.slot.danoMeu = 6; if (G.agente === 'lince') e.revela = Math.max(e.revela, 2); } } else e.vida -= dano;
  e.flash = 1; if (!e.ve) e.tVe = 0; e.alerta = 1;
  if (!meu) { if (e.vida <= 0) e.bot ? matarBot(e, { critico, dono, arma }) : matar(e, critico, dir); return; }
  if (!mudo) fx.numeroDano(p || centro(e, tmp).clone().setY(e.pos.y + e.h), dano, critico);
  G.jogador.carga(dano * 0.035);
  if (e.vida <= 0) e.bot ? matarBot(e, { critico, dono, arma }) : matar(e, critico, dir);
}
function matar(e, critico, dir) {
  e.morto = true; G.inimigos.splice(G.inimigos.indexOf(e), 1);
  const c = centro(e); fx.faisca(c, 0xffb060, 22, 8, 0.12, 0.7); fx.clarao(c, 0xff8a40, 40, 9); som('quebra', c, 1.2); if (e.d.chefe || e.d.voa || e.tipo === 'pesado') { fx.explosao(c, e.d.chefe ? 7 : 2.4); som('explosao', c, e.d.chefe ? 1.4 : 0.6); }
  for (let i = 0; i < 6; i++) fx.nevoa(c.x + rnd(-0.3, 0.3), c.y + rnd(-0.4, 0.4), c.z + rnd(-0.3, 0.3), rnd(-1, 1), rnd(0.6, 2), rnd(-1, 1), rnd(0.7, 1.4), 0.4, 1.5, 0x4a4042, 0.45);
  for (const x of e.raiox) x.visible = false;
  e.mats.fosco.emissive.setScalar(0); e.mats.metal.emissive.setScalar(0);
  if (e.pose) { tombar(e, dir); if (e.feixe) G.cena.remove(e.feixe); G.aoAbater?.(e, critico); return; }
  const base = Math.round(Math.min(2, Math.max(0, nav.piso(e.pos.x, e.pos.z))));
  for (const k in e.j) { const m = e.j[k]; m.userData.chao = base; fx.detrito(m, V(rnd(-2.5, 2.5) + (dir ? dir.x * 5 : 0), rnd(2, 6), rnd(-2.5, 2.5) + (dir ? dir.z * 5 : 0))); }
  G.cena.remove(e.raiz); if (e.feixe) G.cena.remove(e.feixe);
  G.aoAbater?.(e, critico);
}

function atirar(e, de, erro, extra = {}) {
  alvo.copy(G.jogador.pos); alvo.y += G.jogador.h * 0.62;
  dirV.copy(alvo).sub(de).normalize(); dirV.x += rnd(-erro, erro); dirV.y += rnd(-erro, erro) * 0.7; dirV.z += rnd(-erro, erro); dirV.normalize();
  G.projeteis.push({ pos: de.clone(), dir: dirV.clone(), vel: e.d.bala, dano: e.d.dano, vida: 2.2, tam: e.d.chefe ? 1.5 : 1, cor: 0xff5a26, origem: e.pos.clone(), ...extra });
  fx.clarao(de, 0xff6a30, 9, 22, 7); fx.brasa(de.x, de.y, de.z, 0, 0, 0, 0.06, 0.6, 0.2, 0xff8a4a, 4); som(extra.explode ? 'fogo' : 'inimigo', de, 0.8); e.coice = 1;
}
const boca = (e) => (e.d.voa ? V(0, -0.24, -0.4) : V(0.3 * e.raiz.scale.x, e.h * 0.72, -0.95 * e.raiz.scale.x)).applyAxisAngle(V(0, 1, 0), e.yaw).add(e.pos);

function pensar(e, dt) {
  const J = G.jogador, d = e.d, dx = J.pos.x - e.pos.x, dz = J.pos.z - e.pos.z, dist = Math.hypot(dx, dz), vivo = G.fase === 'combate';
  if ((e.tVe -= dt) <= 0) { e.tVe = rnd(0.12, 0.24); olhos.set(e.pos.x, e.pos.y + (d.voa ? 0 : e.h * 0.8), e.pos.z); alvo.copy(J.pos); alvo.y += J.h * 0.8; const antes = e.ve; e.ve = vivo && !(e.cego > 0) && visao(olhos, alvo); if (e.ve && !antes) e.t = Math.max(e.t, rnd(0.35, 0.7) + (G.agente === 'nevoa' ? 0.25 : 0)); }
  let mx = 0, mz = 0, vel = d.vel * (e.lento > 0 ? 0.45 : 1); const ux = dx / (dist || 1), uz = dz / (dist || 1);
  const temRumo = (d.chefe ? navG : nav).direcao(e.pos.x, e.pos.z, rumo); let virar = temRumo ? Math.atan2(-rumo.x, -rumo.z) : e.yaw;
  if (!vivo) return [0, 0, e.yaw, 0];
  if (d.corpo) {
    if (e.ve) virar = Math.atan2(-dx, -dz);
    if (e.estado === 'golpe') { e.t -= dt; if (e.t <= 0 && !e.bateuJa) { e.bateuJa = true; e.coice = 1; if (dist < 2.3 && Math.abs(J.pos.y - e.pos.y) < 1.6) J.sofrer(d.dano, e.pos); som('vento', e.pos, 0.4); } if (e.t < -0.45) e.estado = 'anda'; }
    else if (dist < 1.7 && Math.abs(J.pos.y - e.pos.y) < 1.6) { e.estado = 'golpe'; e.t = 0.32; e.bateuJa = false; }
    else if (temRumo) { mx = rumo.x; mz = rumo.z; }
    else if (dist > 1.2) { mx = ux; mz = uz; }
    if (e.noChao && dist > 2.5 && dist < 5 && Math.random() < dt * 0.6) e.vel.y = 5;
  } else {
    const [perto, longe] = d.dist;
    if ((e.tLado -= dt) <= 0) { e.tLado = rnd(0.8, 2.2); e.lado = sorteio([-1, 1, 0]); }
    if (e.ve) {
      virar = Math.atan2(-dx, -dz);
      if (dist > longe) { mx = temRumo ? rumo.x : ux; mz = temRumo ? rumo.z : uz; } else if (dist < perto) { mx = -ux + -uz * 0.5 * e.lado; mz = -uz + ux * 0.5 * e.lado; } else { mx = -uz * e.lado; mz = ux * e.lado; vel *= 0.62; }
      if (e.bateu) { e.lado *= -1; e.tLado = 1; }
    } else if (temRumo) { mx = rumo.x; mz = rumo.z; }
    // disparos
    e.t -= dt;
    if (d.laser) {
      if (e.estado === 'mira') {
        vel = 0; e.mira += dt; olhos.copy(boca(e)); alvo.copy(J.pos); alvo.y += J.h * 0.62;
        if (Math.random() < 0.7) fx.rastro(olhos, alvo, 0xff2040, 0.01 + e.mira * 0.012, 0.03, 2 + e.mira * 2);
        if (!e.ve && e.mira < d.laser * 0.8) { e.estado = 'anda'; e.t = 0.6; } else if (e.mira >= d.laser) { atirar(e, olhos, d.disp, { tam: 1.7, cor: 0xff2a55 }); e.estado = 'anda'; e.t = rnd(...d.pausa); }
      } else if (e.ve && e.t <= 0) { e.estado = 'mira'; e.mira = 0; som('laser', e.pos, 0.8); }
    } else if (e.t <= 0 && (e.ve || e.tiros > 0)) {
      if (!e.tiros) e.tiros = d.rajada;
      if (e.ve || d.rajada > 10) atirar(e, boca(e), d.disp + Math.hypot(J.vel.x, J.vel.z) * 0.0035); e.tiros--; e.t = e.tiros ? d.cad : rnd(...d.pausa);
    }
    if (e.tiros && d.rajada > 10) vel *= 0.4;
    if (d.chefe && (e.especial -= dt) <= 0) {
      e.especial = e.vida < e.max * 0.5 ? 4.5 : 7;
      if (dist < 7) { fx.anel(e.pos, 0xff6a2a, 9, 0.7, 4); fx.tremer(1.3); som('explosao', e.pos); fx.explosao(e.pos.clone(), 5); if (dist < 8 && J.noChao) { J.sofrer(30, e.pos); J.vel.set(ux * 11, 7, uz * 11); } }
      else for (let i = 0; i < 4; i++) setTimeout(() => { if (!e.morto && !G.pausado && G.fase === 'combate') atirar(e, V(-0.35 * 2.3, 2.6, -1.4).applyAxisAngle(V(0, 1, 0), e.yaw).add(e.pos), 0.07, { explode: 3, dano: 24, vel: 21, tam: 2.4, cor: 0xffa02a, vida: 4 }); }, i * 170);
    }
  }
  return [mx, mz, virar, vel];
}

export function passoInimigos(dt) {
  if (G.modo !== 'sobrevivencia') { for (const e of [...G.inimigos, ...G.aliados]) if (!e.morto) passoBot(e, dt); return; }
  if ((tNav -= dt) <= 0) { tNav = 0.3; nav.calcular(G.jogador.pos); if (G.inimigos.some((e) => e.d.chefe)) navG.calcular(G.jogador.pos); }
  for (const e of [...G.inimigos]) {
    if (e.morto) continue;
    const d = e.d, S = e.raiz.scale.x;
    if (e.nasce > 0) { e.nasce -= dt; e.raiz.scale.y = S * clamp(1 - e.nasce / 0.9, 0.02, 1); if (e.nasce <= 0) e.raiz.scale.y = S; }
    e.lento -= dt; e.paralisa -= dt; e.revela -= dt; e.cego = (e.cego || 0) - dt;
    if (e.queima > 0) { e.queima -= dt; if (Math.random() < dt * 26) fx.brasa(e.pos.x + rnd(-0.3, 0.3), e.pos.y + rnd(0.3, e.h), e.pos.z + rnd(-0.3, 0.3), 0, rnd(1, 2.4), 0, 0.45, 0.42, 0.05, 0xff7a2a, 3); if ((e.tQueima -= dt) <= 0) { e.tQueima = 0.25; ferir(e, 6); if (e.morto) continue; } }
    const parado = e.paralisa > 0 || e.nasce > 0; let [mx, mz, virar, vel] = parado ? [0, 0, e.yaw, 0] : pensar(e, dt);
    if (e.morto) continue;
    if (e.paralisa > 0 && Math.random() < dt * 14) fx.faisca(centro(e, tmp), 0xffe060, 2, 3, 0.07, 0.25, 2, 5);
    for (const o of G.inimigos) if (o !== e) { const ax = e.pos.x - o.pos.x, az = e.pos.z - o.pos.z, q = Math.hypot(ax, az), m = (e.r + o.r) * 1.7; if (q < m && q > 0.01 && Math.abs(e.pos.y - o.pos.y) < 2) { mx += (ax / q) * (1 - q / m) * 1.6; mz += (az / q) * (1 - q / m) * 1.6; } }
    const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    e.empurra.multiplyScalar(Math.exp(-3.2 * dt));
    e.vx = suave(e.vx || 0, mx * vel, 9, dt); e.vz = suave(e.vz || 0, mz * vel, 9, dt); e.vel.x = e.vx + e.empurra.x; e.vel.z = e.vz + e.empurra.z;
    if (d.voa) e.vel.y = suave(e.vel.y, clamp(((nav.piso(e.pos.x, e.pos.z) < 3 ? Math.min(2, nav.piso(e.pos.x, e.pos.z)) : 0) + e.altVoo + Math.sin(G.tempo * 2 + e.passo) * 0.3 - e.pos.y) * 2, -4, 4) * (e.paralisa > 0 ? 0 : 1) + e.empurra.y, 5, dt);
    else e.vel.y -= 20 * dt;
    moverCorpo(e, dt);
    // aparência
    let dy = virar - e.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); e.yaw += dy * Math.min(1, dt * (d.chefe ? 3.5 : 8));
    e.raiz.position.copy(e.pos); e.raiz.rotation.y = e.yaw + (e.pose ? Math.PI : 0); e.flash = Math.max(0, e.flash - dt * 9); e.coice = Math.max(0, e.coice - dt * 9);
    const em = e.flash * 0.9; e.mats.fosco.emissive.setRGB(em, em * 0.75, em * 0.6); if (e.paralisa > 0) e.mats.fosco.emissive.setRGB(0.35, 0.3, 0.05); e.mats.metal.emissive.copy(e.mats.fosco.emissive);
    const rx = e.revela > 0; if (rx !== e.rxAtivo) { e.rxAtivo = rx; for (const x of e.raiox) x.visible = rx; }
    const j = e.j, v = Math.hypot(e.vx, e.vz);
    if (e.pose) { const pi = Math.atan2(G.camera.position.y - (e.pos.y + e.h * 0.85), Math.hypot(G.jogador.pos.x - e.pos.x, G.jogador.pos.z - e.pos.z) || 1), gp = d.corpo && e.estado === 'golpe' ? 1 : 0; e.pitch = suave(e.pitch || 0, e.ve ? clamp(pi, -0.6, 0.6) + gp * 0.4 : 0, 9, dt); e.baixa = suave(e.baixa || 0, e.ve || e.alerta ? 0 : 0.8, 8, dt); const V0 = [e.vx, e.vz]; e.vx /= S; e.vz /= S; e.pose(e); [e.vx, e.vz] = V0; continue; }
    if (d.voa) { j['helice1'].rotation.y += dt * 40; j['helice-1'].rotation.y -= dt * 40; j.corpo.rotation.x = suave(j.corpo.rotation.x, -v * 0.05, 6, dt); j.corpo.rotation.z = Math.sin(G.tempo * 3 + e.passo) * 0.08; continue; }
    e.passo += (v * dt * 2.7) / S; const a = Math.min(1, v / 2.5), s = Math.sin(e.passo), c = Math.cos(e.passo);
    j.coxa1.rotation.x = s * 0.75 * a; j['coxa-1'].rotation.x = -s * 0.75 * a; j.perna1.rotation.x = -Math.max(0, c) * 1.1 * a - 0.06; j['perna-1'].rotation.x = -Math.max(0, -c) * 1.1 * a - 0.06;
    j.corpo.position.y = 0.98 + Math.abs(c) * 0.045 * a; j.corpo.rotation.set(-0.1 * a - (d.corpo ? 0.22 : 0), 0, s * 0.04 * a);
    const pitch = Math.atan2(G.camera.position.y - (e.pos.y + e.h * 0.8), Math.hypot(G.jogador.pos.x - e.pos.x, G.jogador.pos.z - e.pos.z) || 1), mirando = e.ve && !d.corpo;
    j.cabeca.rotation.x = suave(j.cabeca.rotation.x, mirando ? clamp(pitch, -0.5, 0.6) : 0, 8, dt);
    if (d.corpo) { const g = e.estado === 'golpe' ? (e.t > 0 ? 2.6 : 0.4) : 0; j.braco1.rotation.x = suave(j.braco1.rotation.x, g || -0.9 - s * 0.7 * a, 18, dt); j['braco-1'].rotation.x = suave(j['braco-1'].rotation.x, g || -0.9 + s * 0.7 * a, 18, dt); }
    else { j.braco1.rotation.x = suave(j.braco1.rotation.x, (mirando ? 1.5 + pitch : 0.75) + e.coice * 0.1, 10, dt); j['braco-1'].rotation.x = suave(j['braco-1'].rotation.x, d.chefe ? 1.3 : mirando ? 1.25 + pitch : -s * 0.6 * a, 10, dt); j['braco-1'].rotation.z = mirando && !d.chefe ? 0.55 : 0; }
  }
}

export function passoProjeteis(dt) {
  const J = G.jogador;
  for (let i = G.projeteis.length - 1; i >= 0; i--) {
    const p = G.projeteis[i], d = p.vel * dt; let fim = (p.vida -= dt) <= 0, t = d;
    const h = raio(p.pos, p.dir, d); if (h) { t = h.t; fim = true; }
    if (p.time !== 0) for (const b of G.barreiras) if (!fim || t > 0) { const tb = b(p.pos, p.dir, t); if (tb >= 0) { t = tb; fim = 'barreira'; } }
    // jogador: cápsula aproximada
    const cx = J.pos.x - p.pos.x, cz = J.pos.z - p.pos.z, k = clamp(cx * p.dir.x + cz * p.dir.z, 0, t), ex = p.dir.x * k - cx, ez = p.dir.z * k - cz, y = p.pos.y + p.dir.y * k;
    const r = 0.36 + (p.tam - 1) * 0.12; let bateu = false;
    if (p.time !== 0 && J.vida > 0 && ex * ex + ez * ez < r * r && y > J.pos.y - 0.05 && y < J.pos.y + J.h + 0.05) { fim = true; t = k; bateu = true; }
    if (p.time !== undefined) { // tiros de bots acertam o time adversário
      let mel = null; for (const u of p.time ? G.aliados : G.inimigos) { if (u.morto) continue; const ax = u.pos.x - p.pos.x, az = u.pos.z - p.pos.z, kk = clamp(ax * p.dir.x + az * p.dir.z, 0, t), bx = p.dir.x * kk - ax, bz = p.dir.z * kk - az, yy = p.pos.y + p.dir.y * kk - u.pos.y; if (kk <= t && bx * bx + bz * bz < 0.13 && yy > 0 && yy < u.h + 0.05) { mel = u; t = kk; } }
      if (mel) { const alto = p.pos.y + p.dir.y * t - mel.pos.y > mel.h - 0.3; p.pos.addScaledVector(p.dir, t); fx.faisca(p.pos, 0xffc080, 4, 4, 0.06, 0.25); ferir(mel, p.dano * 0.6 * (alto ? 1.8 : 1), { critico: alto, dono: p.dono, arma: p.arma, dir: p.dir }); G.projeteis.splice(i, 1); continue; }
    }
    p.pos.addScaledVector(p.dir, t);
    if (p.explode && Math.random() < 0.8) fx.nevoa(p.pos.x, p.pos.y, p.pos.z, 0, 0.4, 0, 0.6, 0.25, 0.8, 0x6a5550, 0.4);
    if (!fim) continue;
    if (p.explode && fim !== 'barreira') { fx.explosao(p.pos, p.explode); som('explosao', p.pos, 0.8); const q = J.pos.distanceTo(p.pos); if (q < p.explode + 0.6) J.sofrer(p.dano * (1 - q / (p.explode * 1.7)), p.origem); }
    else if (bateu) J.sofrer(p.dano, p.origem, p);
    else fx.faisca(p.pos, p.cor, 5, 4, 0.07, 0.25);
    G.projeteis.splice(i, 1);
  }
}
// raio do jogador contra robôs: lista ordenada [{e,t,critico}]
export function raioInimigos(o, d, max) {
  const r = [];
  for (const e of G.inimigos) {
    const cx = e.pos.x - o.x, cz = e.pos.z - o.z, hy = e.pos.y + e.d.cab;
    let vy = hy - o.y, k = cx * d.x + vy * d.y + cz * d.z, q = cx * cx + vy * vy + cz * cz - k * k;
    if (e.d.voa) { vy = e.pos.y - o.y; k = cx * d.x + vy * d.y + cz * d.z; q = cx * cx + vy * vy + cz * cz - k * k; if (k > 0 && k < max && q < 0.23) r.push({ e, t: k, critico: q < 0.03 }); continue; }
    if (k > 0 && k < max && q < e.d.rc * e.d.rc) { r.push({ e, t: k - e.d.rc, critico: true }); continue; }
    const hl = d.x * d.x + d.z * d.z; if (hl < 1e-6) continue; k = (cx * d.x + cz * d.z) / hl; const ex = cx - d.x * k, ez = cz - d.z * k, y = o.y + d.y * k;
    if (k > 0 && k < max && ex * ex + ez * ez < (e.r * 1.08) ** 2 && y > e.pos.y && y < e.pos.y + e.h) r.push({ e, t: k - e.r * 0.6, critico: false });
  }
  return r.sort((a, b) => a.t - b.t);
}
