// Jogador: movimento, câmera, armas em primeira pessoa e poderes.
import * as THREE from 'three';
import { G, V, clamp, lerp, suave, rnd, efeito } from './estado.js';
import { ARMAS, AGENTES, DIFIC, SKINS, comTraje } from './dados.js';
import { criarArma } from './armas.js';
import { criarBracos } from './operador.js';
import { moverCorpo, raio } from './fisica.js';
import { raioInimigos, ferir, centro } from './inimigos.js';
import { SOL } from './cenario.js';
import { uLum, iluminar } from './luminarias.js';
import { PODERES } from './poderes.js';
import * as fx from './efeitos.js';
import { som, somSkin } from './audio.js';

const vm = { cena: new THREE.Scene(), cam: new THREE.PerspectiveCamera(52, 1, 0.01, 10), raiz: new THREE.Group(), armas: {}, sol: new THREE.DirectionalLight(0xffe3c2, 4), amb: new THREE.HemisphereLight(0xaec4d8, 0x8a7a68, 1.15), luzTiro: new THREE.PointLight(0xffa050, 0, 3) };
vm.cena.onBeforeRender = () => uLum.lOff.value.copy(G.camera.position); vm.cena.onAfterRender = () => uLum.lOff.value.set(0, 0, 0);
vm.cena.add(vm.cam, vm.sol, vm.sol.target, vm.amb); vm.cam.add(vm.raiz, vm.luzTiro); vm.sol.position.copy(SOL); vm.luzTiro.position.set(0.1, 0, -0.8);
export { vm }; const BRANCO = new THREE.Color(0xffffff);

function texClarao() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.translate(64, 64);
  const g = x.createRadialGradient(0, 0, 0, 0, 0, 62); g.addColorStop(0, '#fff'); g.addColorStop(0.2, '#ffe2a0'); g.addColorStop(0.55, 'rgba(255,130,40,.55)'); g.addColorStop(1, 'rgba(255,70,10,0)'); x.fillStyle = g;
  for (let i = 0; i < 7; i++) { x.rotate(0.9); x.beginPath(); x.moveTo(-9, 0); x.quadraticCurveTo(-3, -30, 0, -62 + (i % 3) * 14); x.quadraticCurveTo(3, -30, 9, 0); x.fill(); } x.beginPath(); x.arc(0, 0, 24, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const clarao = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ map: texClarao(), color: new THREE.Color(4, 3, 2.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); clarao.visible = false;

export function criarJogador() {
  const J = (G.jogador = {
    pos: V(0, 0, -24), vel: V(), r: 0.34, h: 1.75, noChao: true, yaw: Math.PI, pitch: 0, desejo: V(),
    vida: 100, max: 100, escudo: 0, ult: 0, cd: { q: 0, e: 0 }, sobrecarga: 0, tDano: 9,
    arsenal: ['pardal'], arma: 'pardal', municao: {}, prox: 0, recarregando: 0, mira: 0, abertura: 0, coice: 0, coiceX: 0, troca: 0, impulso: null, pulos: 0,
    bal: { fase: 0, x: 0, y: 0, rx: 0, ry: 0 }, alturaOlho: 1.62, empurrao: 0, clarT: 0,
  });

  J.vestir = () => { // monta armas e braços nas cores do agente
    const ag = comTraje(AGENTES[G.agente], G.trajes?.[G.agente]); vm.raiz.clear(); vm.armas = {}; if (vm.bracos) vm.cam.remove(vm.bracos.g); vm.bracos = criarBracos(ag); vm.cam.add(vm.bracos.g);
    for (const id in ARMAS) {
      const g = criarArma(id, ag.corHex, SKINS[G.skins?.[id]]); g.visible = false; g.traverse((o) => { o.castShadow = o.receiveShadow = false; }); vm.raiz.add(g); vm.armas[id] = g;
    }
  };
  J.encher = () => { for (const id in ARMAS) J.municao[id] = { pente: ARMAS[id].pente, reserva: ARMAS[id].reserva }; };
  J.carga = (v) => { if (J.sobrecarga > 0) return; const a = J.ult; J.ult = Math.min(100, J.ult + v); if (a < 100 && J.ult >= 100) { som('pronto'); G.aviso?.(`${AGENTES[G.agente].poderes.x.nome} pronto`); } };
  J.reabastecer = (tudo) => { const a = ARMAS[J.arma], m = J.municao[J.arma]; if (tudo) { m.pente = a.pente; J.recarregando = 0; } };
  J.recarregar = () => { const a = ARMAS[J.arma], m = J.municao[J.arma]; if (J.recarregando > 0 || m.pente >= a.pente || m.reserva <= 0 || J.troca > 0) return; J.tRec = a.recarga * (G.agente === 'trovao' ? 0.7 : 1); J.recarregando = J.tRec; J.recSom = false; som('recarga1'); };
  J.trocar = (id) => { if (!id || id === J.arma || !J.arsenal.includes(id)) return; J.arma = id; J.troca = 0.35; J.recarregando = 0; J.prox = Math.max(J.prox, 0.3); som('trocar'); };
  J.time = 0; J.mortos = 0;
  J.sofrer = (d, origem, por = null) => {
    if (G.adm.deus || G.fase !== 'combate' || J.vida <= 0 || G.modo === 'treino') return; if (G.modo === 'sobrevivencia') d *= DIFIC[G.dificuldade].dano; const ab = Math.min(J.escudo, d * 0.66); J.escudo -= ab; J.vida -= d - ab; J.tDano = 0; G.dor = Math.min(1, (G.dor || 0) + d / 30); fx.tremer(0.2 + d * 0.012); som('dano'); G.indicarDano?.(origem);
    if (J.vida <= 0) { J.vida = 0; G.aoMorrer?.(por); }
  };
  J.poder = (k) => {
    if (G.pausado || (G.fase !== 'combate' && (G.fase !== 'preparo' || G.modo === 'disputa')) || J.vida <= 0) return; const p = AGENTES[G.agente].poderes[k];
    if (k === 'x') { if (J.ult < 100) { som('negado'); G.aviso?.(`${p.nome}: ${Math.floor(J.ult)}% carregado`); return; } } else if (J.cd[k] > 0) { som('negado'); return; }
    if (PODERES[G.agente][k]() === false) return; J.gesto = 0.45; if (k === 'x') { J.ult = 0; G.grito?.(p.nome); } else J.cd[k] = p.cd;
  };

  const dir = V(), o = V(), fim = V(), ini = V(), dd = V(), cima = V(), lado = V();
  function disparar() {
    const a = ARMAS[J.arma], m = J.municao[J.arma], c = G.camera, sob = J.sobrecarga > 0;
    const sk = SKINS[G.skins?.[J.arma]]; if (!sob && !G.adm.bala) m.pente--; J.prox = a.cad / (sob ? 1.4 : 1); G.tiros++; som(J.arma); if (sk?.eco) somSkin(sk.eco); c.getWorldDirection(dir); c.getWorldPosition(o); lado.set(1, 0, 0).applyQuaternion(c.quaternion); cima.set(0, 1, 0).applyQuaternion(c.quaternion);
    const v = Math.hypot(J.vel.x, J.vel.z), esp = lerp(a.disp, a.mira, J.mira) * (1 + v * 0.09 * (1 - J.mira * 0.6)) * (J.noChao ? 1 : 1.9) * (J.h < 1.5 ? 0.75 : 1) + J.abertura * lerp(1, 0.45, J.mira);
    ini.copy(o).addScaledVector(dir, 0.9).addScaledVector(lado, 0.2 * (1 - J.mira)).addScaledVector(cima, -0.13); const corT = sob ? 0xffe45a : sk?.luz || 0xffc27a; let acertou = false, critico = false; const soma = new Map();
    for (let i = 0; i < (a.balins || 1); i++) {
      const an = rnd(6.283), q = Math.sqrt(Math.random()) * esp; dd.copy(dir).addScaledVector(lado, Math.cos(an) * q).addScaledVector(cima, Math.sin(an) * q).normalize();
      const h = raio(o, dd, 160), t = h ? h.t : 160, nx = h?.nx, ny = h?.ny, nz = h?.nz; let ate = t;
      for (const x of raioInimigos(o, dd, J.atravessa > 0 ? 160 : t)) {
        const dano = a.dano * (x.critico ? a.cabeca : 1) * (a.queda ? clamp(1.25 - x.t / a.queda * 0.5, 0.25, 1) : clamp(1.15 - x.t / 130, 0.6, 1)); fim.copy(o).addScaledVector(dd, x.t); acertou = true; critico ||= x.critico;
        const s = soma.get(x.e) || { d: 0, c: false, p: fim.clone() }; s.d += dano; s.c ||= x.critico; soma.set(x.e, s); fx.faisca(fim, x.critico ? 0xffe08a : 0xffa050, x.critico ? 10 : 5, 6, 0.07, 0.3);
        if (!a.perfura) { ate = Math.min(t, x.t); if (J.atravessa > 0) ate = x.t; break; }
      }
      fim.copy(o).addScaledVector(dd, ate); if (i < 6) fx.rastro(ini, fim, corT, a.luneta ? 0.05 : 0.018, a.luneta ? 0.35 : 0.07, 3); if (h && ate === t) fx.impacto(fim, nx, ny, nz);
    }
    for (const [e, s] of soma) {
      ferir(e, s.d * G.adm.dano, { critico: s.c, p: s.p, dir: dir.clone(), arma: J.arma });
      if (e.morto && sk?.tipo) { const q = centro(e).clone(); fx.anel(e.pos, sk.luz, 2.2, 0.6); fx.esferaLuz(q, sk.luz, 1.1, 0.3, 1.6, 0.35); fx.faisca(q, sk.luz, 22, 6, 0.09, 0.7); } // abate com skin estampada
      if (sob) { const c0 = centro(e), v2 = G.inimigos.filter((x) => x !== e && centro(x).distanceTo(c0) < 8).slice(0, 2); for (const x of v2) { fx.raioEletrico(c0, centro(x), 0xffe45a, 0.14); ferir(x, s.d * 0.4, { mudo: false }); } }
    }
    if (acertou) { G.acertos++; som(critico ? 'critico' : 'acerto'); G.marcarAcerto?.(critico); }
    const k = a.coice * lerp(1, 0.72, J.mira); J.coice += k; J.coiceX += rnd(-0.45, 0.45) * k; J.abertura = Math.min(0.05, J.abertura + a.coice * 0.32); J.empurrao = Math.min(1.4, J.empurrao + (a.coice > 0.03 ? 1.2 : 0.55)); J.clarT = 0.045; G.barulho?.(J); fx.tremer(a.coice * 5);
    clarao.material.color.set(sk?.tipo ? sk.luz : 0xffe0b0).multiplyScalar(3.6); fx.clarao(ini, sk?.tipo ? sk.luz : 0xffa050, 22, 24, 11); clarao.rotation.z = rnd(6); clarao.scale.setScalar(rnd(0.7, 1.15) * (a.coice > 0.03 ? 1.6 : 1) * (J.mira > 0.7 ? 0.6 : 1)); vm.armas[J.arma].add(clarao); clarao.position.set(0, 0.052, vm.armas[J.arma].userData.boca - 0.04);
    if (J.arma === 'jiboia') setTimeout(() => (J.bombeia = 0.3), 360); if (m.pente <= 0) setTimeout(() => m.pente <= 0 && J.recarregar(), 260);
  }

  J.passo = (dt, E) => {
    const a = ARMAS[J.arma], ag = G.agente, m = J.municao[J.arma], jogando = J.vida > 0;
    // olhar
    const zoom = lerp(1, a.zoom, J.mira); J.yaw -= (E.olharX * 0.0023 * G.opcoes.sens) / zoom; J.pitch = clamp(J.pitch - (E.olharY * 0.0023 * G.opcoes.sens) / zoom, -1.5, 1.5); J.bal.rx = clamp(suave(J.bal.rx, E.olharX * 0.0011, 12, dt), -0.09, 0.09); J.bal.ry = clamp(suave(J.bal.ry, E.olharY * 0.0011, 12, dt), -0.09, 0.09); E.olharX = E.olharY = 0;
    // andar
    const s = Math.sin(J.yaw), c = Math.cos(J.yaw), l = Math.hypot(E.mx, E.mz), n = l > 1 ? 1 / l : 1; J.desejo.set((E.mx * c + E.mz * s) * n, 0, (-E.mx * s + E.mz * c) * n); if (!jogando) J.desejo.set(0, 0, 0);
    const correndo = E.corre && E.mz < -0.2 && !E.mira && !E.fogo && J.noChao; const alvoH = E.agacha ? 1.15 : 1.75;
    if (alvoH !== J.h) { if (alvoH > J.h) { o.set(J.pos.x, J.pos.y + 1.1, J.pos.z); const h = raio(o, V(0, 1, 0), 0.7); if (!h) J.h = alvoH; } else J.h = alvoH; }
    let vel = 5.6 * a.vel * (ag === 'brisa' ? 1.1 : 1); if (correndo) vel *= 1.38; if (J.h < 1.5) vel *= 0.5; vel *= lerp(1, 0.62, J.mira) * G.adm.vel;
    const ac = J.noChao ? 13 : 3.2; J.vel.x = suave(J.vel.x, J.desejo.x * vel, ac, dt); J.vel.z = suave(J.vel.z, J.desejo.z * vel, ac, dt); if (J.impulso) { J.vel.x = J.impulso.x; J.vel.z = J.impulso.z; if ((J.impulso.t -= dt) <= 0) { J.impulso = null; J.vel.x *= 0.35; J.vel.z *= 0.35; } }
    if (J.noChao) J.pulos = 0; if (E.pulo && jogando) { if (J.noChao || (ag === 'brisa' && J.pulos < 1)) { if (!J.noChao) { J.pulos++; fx.anel(J.pos, 0x37e0c8, 1.2, 0.3); som('vento', null, 0.4); } J.vel.y = 7.2; J.noChao = false; som('pulo'); } } E.pulo = false;
    const voa = G.adm.voar && jogando; if (voa) { J.vel.y = suave(J.vel.y, ((E.sobe ? 1 : 0) - (E.agacha ? 1 : 0)) * 6 * G.adm.vel, 12, dt); J.pos.addScaledVector(J.vel, dt * 1.4); J.pos.y = clamp(J.pos.y, 0, 40); J.pos.x = clamp(J.pos.x, -60, 60); J.pos.z = clamp(J.pos.z, -60, 60); J.noChao = false; }
    else J.vel.y -= 19 * dt; const y0 = J.pos.y, vy = J.vel.y, ar = !J.noChao; if (!voa) moverCorpo(J, dt); if (J.noChao && ar && vy < -6) { J.bal.y -= 0.05; som('passo', null, 1.6); } const dy = J.pos.y - y0; if (J.noChao && Math.abs(dy) > 0.1 && Math.abs(dy) < 0.6) J.degrau = (J.degrau || 0) - dy; J.degrau = suave(J.degrau || 0, 0, 14, dt);
    const v = Math.hypot(J.vel.x, J.vel.z); if (J.noChao && v > 1) { const f0 = J.bal.fase; J.bal.fase += dt * v * 1.55; if (Math.floor(f0 / Math.PI) !== Math.floor(J.bal.fase / Math.PI) && J.h > 1.5) som('passo'); }
    // estado
    J.prox -= dt; J.troca = Math.max(0, J.troca - dt); J.sobrecarga = Math.max(0, J.sobrecarga - dt); J.atravessa = Math.max(0, (J.atravessa || 0) - dt); J.gesto = Math.max(0, (J.gesto || 0) - dt); J.tDano += dt; for (const k in J.cd) J.cd[k] = Math.max(0, J.cd[k] - dt); if (G.fase === 'combate') J.carga(dt * 0.55); if (ag === 'jaci' && J.tDano > 4 && jogando) J.vida = Math.min(J.max, J.vida + 5 * dt);
    J.mira = suave(J.mira, E.mira && J.recarregando <= 0 && J.troca <= 0 && jogando ? 1 : 0, a.luneta ? 11 : 16, dt); if (J.mira < 0.002) J.mira = 0; J.abertura = suave(J.abertura, 0, 6, dt); J.empurrao = suave(J.empurrao, 0, 13, dt); J.bombeia = Math.max(0, (J.bombeia || 0) - dt);
    if (J.recarregando > 0) { J.recarregando -= dt; if (!J.recSom && J.recarregando < J.tRec * 0.35) { J.recSom = true; som('recarga2'); } if (J.recarregando <= 0) { const f = Math.min(a.pente - m.pente, m.reserva); m.pente += f; m.reserva -= f; } }
    if (E.fogo && jogando && J.prox <= 0 && J.troca <= 0 && J.recarregando <= 0 && !G.lojaAberta) { if (m.pente > 0 || J.sobrecarga > 0) { if (a.auto || !E.fogoSegurado || J.sobrecarga > 0) disparar(); } else if (!E.fogoSegurado) { som('seco'); J.recarregar(); } } E.fogoSegurado = E.fogo;
    J.coice = suave(J.coice, 0, E.fogo ? 3.5 : 8, dt); J.coiceX = suave(J.coiceX, 0, 5, dt);
    // câmera
    const C = G.camera; if (J.assistindo) { for (const id in vm.armas) vm.armas[id].visible = false; vm.bracos.g.visible = false; return; } J.alturaOlho = suave(J.alturaOlho, jogando ? J.h - 0.13 : 0.4, jogando ? 14 : 4, dt); G.tremor = Math.max(0, (G.tremor || 0) - dt * 2.6); const T = G.tremor ** 2 * 0.035, tt = G.tempo * 38, b = J.noChao ? Math.min(1, v / 6) * (1 - J.mira * 0.8) : 0;
    C.position.set(J.pos.x, J.pos.y + J.alturaOlho + J.degrau + Math.sin(J.bal.fase * 2) * 0.022 * b, J.pos.z); C.rotation.set(J.pitch + J.coice + Math.sin(tt) * T, J.yaw + J.coiceX + Math.cos(tt * 1.3) * T, Math.sin(tt * 0.9) * T - E.mx * 0.008 + (jogando ? 0 : 0.5), 'YXZ');
    G.fovExtra = suave(G.fovExtra || 0, correndo ? 5 : 0, 7, dt); const base = C.aspect < 1 ? 88 : 74; C.fov = (Math.atan(Math.tan((base * Math.PI) / 360) / zoom) * 360) / Math.PI + G.fovExtra; C.updateProjectionMatrix(); C.updateMatrixWorld();
    animarArma(dt, a, b, correndo);
  };

  const p3 = V(), solta = V(), sombra = V(); let tS = 0, luz = 1, alvoLuz = 1;
  function animarArma(dt, a, b, correndo) {
    for (const id in vm.armas) vm.armas[id].visible = id === J.arma && !(a.luneta && J.mira > 0.8) && J.vida > 0; const g = vm.armas[J.arma]; if (!g) return;
    const k = J.mira, B = J.bal, q = 1 - k * 0.92, estreito = vm.cam.aspect < 1 ? 0.55 : 1; const fz = J.arma === 'carcara'; p3.set((fz ? 0.155 : 0.17) * estreito * (1 - k), lerp(fz ? -0.213 : -0.215, -a.alt, k), lerp(fz ? -0.40 : -0.56, J.arma === 'pardal' ? -0.6 : -0.26, k)); p3.x += Math.cos(B.fase) * 0.011 * b * q; p3.y += -Math.abs(Math.sin(B.fase)) * 0.013 * b * q + Math.sin(G.tempo * 1.5) * 0.0018 * q; p3.x -= B.rx * 0.28 * q; p3.y += B.ry * 0.28 * q; p3.y += clamp(-J.vel.y * 0.004, -0.04, 0.05) * q; B.y = suave(B.y, 0, 9, dt); p3.y += B.y;
    p3.z += J.empurrao * 0.045 - (J.arma === 'onca' || J.arma === 'vespa' ? 0.09 : 0.05) * (1 - k); p3.x += 0.03 * (1 - k) * estreito; let rx = J.empurrao * 0.055 * (1 - k * 0.7) - B.ry * 0.7 * q, ry = B.rx * 1.1 * q + 0.02 * (1 - k), rz = B.rx * 0.8 * q; B.c = suave(B.c || 0, correndo ? 1 : 0, 10, dt); rx -= B.c * 0.35; ry += B.c * 0.55; p3.y -= B.c * 0.035; p3.x -= B.c * 0.03;
    if (J.troca > 0) { const t = J.troca / 0.35; p3.y -= t * 0.28; rx -= t * 0.9; } const ge = Math.sin(Math.min(1, (J.gesto || 0) / 0.45) * Math.PI); p3.y -= ge * 0.12; rx -= ge * 0.5; rz += ge * 0.3;
    const u = g.userData; let pe = 0; if (J.recarregando > 0) { const t = 1 - J.recarregando / J.tRec, e = Math.sin(Math.min(1, t * 1.05) * Math.PI) ** 0.6; rx += e * 0.32; rz += e * 0.42; p3.y -= e * 0.035; pe = t < 0.2 ? t / 0.2 : t < 0.5 ? 1 : t < 0.68 ? 1 - (t - 0.5) / 0.18 : 0; }
    u.pente.position.set(0, -pe * 0.3, pe * 0.05); u.pente.visible = pe < 0.97; solta.set(-pe * 0.06, -pe * 0.2, pe * (J.arma === 'pardal' ? 0.05 : 0.2));
    u.ferrolho.position.z = J.arma === 'jiboia' ? Math.sin(((J.bombeia || 0) / 0.3) * Math.PI) * 0.12 : Math.min(1, J.empurrao) * 0.045; if (J.arma === 'jiboia') solta.z += u.ferrolho.position.z;
    p3.x += 0.02 * (1 - k) * estreito; vm.raiz.position.copy(p3); vm.raiz.rotation.set(rx, ry, rz); J.clarT -= dt; clarao.visible = J.clarT > 0; vm.luzTiro.intensity = J.clarT > 0 ? 3 : 0;
    vm.cam.quaternion.copy(G.camera.quaternion); vm.cam.updateMatrixWorld(); const br = vm.bracos; br.g.visible = g.visible; if (g.visible) { br.g.position.set(-0.02 + p3.x * 0.25, (J.arma === 'pardal' ? -0.55 : -0.27) + p3.y * 0.35 + 0.06, 0.06); br.segurar(g, J.arma, solta); } if ((tS -= dt) < 0) { tS = 0.12; sombra.copy(G.camera.position); alvoLuz = raio(sombra, SOL, 90) ? 0.12 : 1; } luz = suave(luz, alvoLuz, 7, dt); const lz = G.mapa.luz; vm.sol.intensity = 0.77 * lz.forca * luz; vm.sol.color.set(lz.sol).lerp(BRANCO, 0.6); vm.amb.intensity = lz.hemi * 1.05; vm.amb.color.set(lz.ceu); vm.amb.groundColor.set(0x646b78); vm.cena.environment = G.cena.environment; vm.cena.environmentIntensity = lz.reflexo * 0.7;
  }
  J.encher(); return J;
}
