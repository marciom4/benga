// Laço principal: renderização, menus, rodadas e economia.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Oclusao, passoPulso } from './oclusao.js';
import { G, V, clamp, lerp, suave, rnd, efeito } from './estado.js';
import { ARMAS, AGENTES, ORDEM_ARMAS, RODADAS, SKINS, comTraje } from './dados.js';
import { criarMundo } from './cenario.js';
import { usarMapa, navAtual, animarMapa } from './mapas.js';
import { carregar, definirAniso } from './recursos.js';
import { criarAgente, ARMA_AG } from './operador.js';
import { criarArma } from './armas.js';
import { iniciarTelaCheia, alternarTelaCheia } from './telacheia.js';
import { criarJogador, vm } from './jogador.js';
import * as partida from './partida.js';
import { iniciarLobby, passoLobby, ver, girar, tabela } from './lobby.js';
import { perfil, salvarPerfil, nivel as nivelP, patente, progresso, guarda } from './perfil.js';
import { chaoEm } from './poderes.js';
import { ferir, nascer, passoInimigos, passoProjeteis, raioInimigos } from './inimigos.js';
import { raio, livre } from './fisica.js';
import * as fx from './efeitos.js';
import * as hud from './hud.js';
import { E, iniciarEntrada, prender, soltar, soltarTudo } from './entrada.js';
import { ligarSom, som, volume, passoAmbiente, ambienteSom } from './audio.js';
import { iniciarAdmin, abrirAdmin, passoAdmin } from './admin.js';
import { tempoEst } from './estampas.js';

const $ = (i) => document.getElementById(i);
Object.assign(G.opcoes, guarda.ler('opcoes') || {});
const QUAL = { baixa: { pr: 1, ms: 0, sombra: 1024, bloom: false, ao: false }, media: { pr: 1.25, ms: 4, sombra: 2048, bloom: true, ao: true }, alta: { pr: 2, ms: 4, sombra: 4096, bloom: true, ao: true } };
let q = QUAL[G.opcoes.qualidade] || (G.toque ? { ...QUAL.media, pr: 1.75, ao: false } : { ...QUAL.alta, pr: 1.75 });
let quadroN = 0; const quadro = () => new Promise((r) => setTimeout(r, 30));

const fotosMapa = {}; let renderer, comp, oclusao, bloom, grade, mundo, agentes = [], nivel = 1, fila = [], tFila = 0, camMenu = { x: 0, pronto: false };

function erroFatal(m) { $('carrega').innerHTML = '<p></p>'; $('carrega').firstChild.textContent = m; }

async function iniciar() {
  $('carregaT').textContent = 'Preparando o mapa…'; await quadro();
  try { renderer = new THREE.WebGLRenderer({ canvas: $('tela'), antialias: false, powerPreference: 'high-performance' }); } catch { erroFatal('Este navegador não conseguiu abrir o WebGL 2, que o jogo usa para desenhar em 3D. Tente outro navegador ou ative a aceleração de hardware.'); return; }
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false;
  definirAniso(renderer.capabilities.getMaxAnisotropy());
  await carregar((k) => { $('carregaT').textContent = `Carregando texturas e agentes… ${Math.round(k * 100)}%`; $('carregaB').style.width = k * 100 + '%'; });
  await Promise.race([Promise.all(['800 60px "Saira Condensed"', '700 60px "Barlow Condensed"'].map((f) => document.fonts.load(f))).catch(() => {}), new Promise((r) => setTimeout(r, 2500))]); // os grafites e placas usam essas fontes
  mundo = criarMundo(renderer, q); G.cena = mundo.cena; usarMapa(guarda.ler('mapa2') || 'distrito', mundo); G.camera = new THREE.PerspectiveCamera(74, 1, 0.08, 900); vm.cena.environment = G.cena.environment; vm.cena.environmentIntensity = 1.05;
  $('carregaT').textContent = 'Equipando os agentes…'; await quadro();
  criarJogador(); fx.iniciarEfeitos(G.cena); hud.iniciarHud(); partida.prepararMapa();
  Object.values(AGENTES).forEach((a) => { const m = agenteVestido(a); m.rotation.y = Math.PI; G.cena.add(m); agentes.push(m); });
  $('carregaT').textContent = 'Preparando as armas…'; await quadro();
  retratos(); silhuetas(); loja();
  const alvoR = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q.ms, depthTexture: new THREE.DepthTexture(4, 4) }); comp = new EffectComposer(renderer, alvoR);
  comp.addPass(new RenderPass(G.cena, G.camera)); oclusao = new Oclusao(G.camera); oclusao.ao = q.ao; comp.addPass(oclusao); const pv = new RenderPass(vm.cena, vm.cam); pv.clear = false; pv.clearDepth = true; comp.addPass(pv); comp.passoArma = pv;
  bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.2, 0.5, 1.6); bloom.enabled = q.bloom; comp.addPass(bloom); comp.addPass(new OutputPass()); comp.addPass(new SMAAPass());
  grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, noite: { value: 0 }, vida: { value: 1 }, vel: { value: 0 }, t: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `uniform sampler2D tDiffuse;uniform float vida,vel,noite,t;varying vec2 u;void main(){vec2 d=u-.5;float r=dot(d,d);vec3 c=texture2D(tDiffuse,u).rgb;if(vel>.01){c.r=texture2D(tDiffuse,u-d*r*vel*.05).r;c.b=texture2D(tDiffuse,u+d*r*vel*.05).b;}float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,mix(.1,.96,vida));c=mix(c,c*c*(3.-2.*c),.12);c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.004;c=mix(c,vec3(l*.42,l*.32,l*.75)+c*.12,noite*.8);c*=1.-smoothstep(.2,.7,r)*(.12+noite*.6);gl_FragColor=vec4(c,1.);}` }); comp.addPass(grade);
  addEventListener('resize', tamanho); tamanho();
  menus(); iniciarEntrada({ tecla, pausar, roda, poder: (k) => G.jogador.poder(k), placar });
  G.camera.position.set(0, 1.5, -23.5);
  await renderer.compileAsync(G.cena, G.camera).catch(() => {}); $('carrega').hidden = true; $('menu').hidden = false; document.body.classList.toggle('toque', G.toque);
  let ant = performance.now(); renderer.setAnimationLoop(() => { const t = performance.now(), dt = Math.min(0.05, (t - ant) / 1000); medir((t - ant) / 1000); ant = t; passo(dt); });
}

const fotos = new Map(); let estudio;
function foto(id, skin, grande) { // retrato de uma arma, usado na loja e no arsenal
  const ch = id + skin + !!grande; if (fotos.has(ch)) return fotos.get(ch); if (!estudio) { const c = new THREE.Scene(); c.background = new THREE.Color(0x1b1f22); c.environment = G.cena.environment; c.environmentIntensity = 1.5; const l = new THREE.DirectionalLight(0xfff4e6, 9); l.position.set(-2, 3, 1.5); c.add(l); const r = new THREE.DirectionalLight(0xbcd6ff, 5); r.position.set(2.5, 2, -2); c.add(r, new THREE.HemisphereLight(0xffffff, 0x445048, 1.6)); estudio = c; }
  const w = grande ? 960 : 360, h = grande ? 400 : 150, cam = new THREE.PerspectiveCamera(22, 2.4, 0.1, 10); renderer.setPixelRatio(1); renderer.setSize(w, h, false); const g = criarArma(id, 0xff6a3a, SKINS[skin]), b = new THREE.Box3().setFromObject(g), s = b.getSize(V()), m = b.getCenter(V()); estudio.add(g); cam.position.set(-1, 0.22, 0.12).normalize().multiplyScalar(Math.max(s.z * 1.22, 0.5) / (2 * Math.tan(0.192) * 2.4) + 0.12).add(m); cam.lookAt(m); renderer.setRenderTarget(null); renderer.render(estudio, cam); const k = document.createElement('canvas'); k.width = w; k.height = h; k.getContext('2d').drawImage(renderer.domElement, 0, 0); estudio.remove(g); fotos.set(ch, k); if (comp) tamanho(); return k;
}
const agenteVestido = (a) => criarAgente(comTraje(a, perfil.trajes[a.id]), (arma) => SKINS[perfil.skins[arma]]);
function vestirAgente(id) { // troca o traje de um agente no lobby
  const i = Object.keys(AGENTES).indexOf(id), v = agentes[i], m = agenteVestido(AGENTES[id]); m.position.copy(v.position); m.rotation.copy(v.rotation); m.visible = v.visible; G.cena.remove(v); G.cena.add(m); agentes[i] = m; retratos(id); tamanho();
}
// retrato de cada agente, usado na seleção, no placar e no confronto
function retratos(so) {
  const N = 320, cam = new THREE.PerspectiveCamera(20, 1, 0.1, 10); renderer.setPixelRatio(1); renderer.setSize(N, N, false); G.retrato ??= {}; G.cartaz ??= {}; foto('pardal', 'padrao'); const bg = estudio.background; renderer.setSize(N, N, false);
  Object.values(AGENTES).forEach((a, i) => { if (so && a.id !== so) return; const m = agentes[i], vis = m.visible, p = m.position.clone(), y = m.rotation.y; estudio.background = new THREE.Color(0x24292c); estudio.add(m); m.visible = true; m.position.set(0, 0, 0); m.rotation.y = -0.35; m.updateMatrixWorld(true); const h = 1.6 * a.forma.altura; cam.position.set(-0.25, h + 0.06, 1.95); cam.lookAt(0.02, h - 0.03, 0); renderer.render(estudio, cam); G.retrato[a.id] = renderer.domElement.toDataURL('image/jpeg', 0.88); estudio.background = new THREE.Color(0x14171a); renderer.setSize(600, 960, false); cam.aspect = 300 / 480; cam.updateProjectionMatrix(); cam.position.set(-0.5, 1.45, 4.1); cam.lookAt(0, 1.22, 0); renderer.render(estudio, cam); G.cartaz[a.id] = renderer.domElement.toDataURL('image/jpeg', 0.86); renderer.setSize(N, N, false); cam.aspect = 1; cam.updateProjectionMatrix(); G.cena.add(m); m.visible = vis; m.position.copy(p); m.rotation.y = y; });
  estudio.background = bg; if (!so) fotoMapa();
}
function fotoMapa() { // imagem do mapa em destaque no lobby
  if (fotosMapa[G.mapaId]) { G.mapaFoto = fotosMapa[G.mapaId]; return; } renderer.setPixelRatio(1); for (const m of agentes) m.visible = false; renderer.setSize(960, 540, false); const c2 = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 900); c2.position.set(6, 4.4, -25); c2.lookAt(-1, 4, 0); renderer.render(G.cena, c2); G.mapaFoto = fotosMapa[G.mapaId] = renderer.domElement.toDataURL('image/jpeg', 0.85); for (const m of agentes) m.visible = true;
}
const loja = () => hud.montarLoja(Object.fromEntries(ORDEM_ARMAS.map((id) => [id, foto(id, perfil.skins[id] || 'padrao')])), comprar);
function tamanho() {
  const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, q.pr) * nivel; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); comp.setPixelRatio(pr); comp.setSize(w, h);
  for (const c of [G.camera, vm.cam]) { c.aspect = w / h; c.updateProjectionMatrix(); }
}
// Quando o FPS cai, primeiro saem os efeitos caros; a resolução só baixa depois e nunca fica quadriculada.
let sm = 0, nm = 0, degrau = 0, quedas = 0; const DEGRAUS = [[1, 1, 1], [0.88, 1, 1], [0.88, 0, 1], [0.78, 0, 1], [0.78, 0, 0], [0.7, 0, 0]];
function medir(dt) {
  if (dt > 0.5 || G.semAdaptar) return; sm += dt; if (++nm < 80) return; const f = nm / sm; sm = nm = 0; const a = degrau;
  if (f < 45 && degrau < DEGRAUS.length - 1) { degrau++; quedas++; } else if (f > 58 && degrau > 0 && quedas < 4) degrau--; if (a !== degrau) aplicarDegrau();
}
function aplicarDegrau() { const [r, ao, bl] = DEGRAUS[degrau], base = Math.min(devicePixelRatio || 1, q.pr); nivel = Math.min(1, Math.max(r, 0.8 / base)); oclusao.ao = q.ao && !!ao; bloom.enabled = q.bloom && !!bl; tamanho(); }

// ------------------------------------------------------------------ quadro
const o = V(), d = V(), olho = V(), mira = V();
function passo(dt) {
  if (G.fase !== 'menu' && !G.pausado) { passoAdmin(dt); dt *= G.adm.tempo; }
  G.tempo += dt; tempoEst.value = G.tempo % 1000; mundo.atualizar(G.tempo, G.fase === 'menu' ? null : G.camera.position); if (G.fase === 'menu') mundo.atualizar(G.tempo, FOCO); animarMapa(G.tempo, dt); passoAmbiente(dt); const J = G.jogador, jogo = G.fase !== 'menu';
  if (!jogo) { cameraMenu(dt); passoLobby(dt); } else if (G.cena.environmentIntensity !== G.cena.userData.reflexo) G.cena.environmentIntensity = G.cena.userData.reflexo;
  else if (!G.pausado) {
    if (G.toque && G.opcoes.autoTiro && J.vida > 0) { if (G.alvoMira) { E.fogo = true; E.auto = true; if (!ARMAS[J.arma].auto) E.fogoSegurado = false; } else if (E.auto) { E.fogo = E.auto = false; } }
    J.passo(dt, E); passoInimigos(dt); passoProjeteis(dt); if (G.modo === 'disputa') partida.passoDisputa(dt); else if (G.modo === 'treino') partida.passoTreino(dt); else rodadas(dt); itens(dt); if (G.fase === 'menu' || G.fase === 'fim') return;
    G.camera.getWorldPosition(o); G.camera.getWorldDirection(d); const h = raio(o, d, 90); G.alvoMira = J.vida <= 0 ? null : raioInimigos(o, d, h ? h.t : 90)[0]?.e;
    hud.passoHud(dt, G.inimigos.length + fila.length);
  }
  if (!G.pausado) {
    passoPulso(dt); fx.passoEfeitos(dt); fx.passoNumeros(dt); fx.desenharBalas(); const f = mundo.fonte;
    if (f && Math.random() < dt * 60) { const a = rnd(6.28); for (const [y, r, v] of [[f.y, 0, 1.6], [2.1, 1.35, 0.5]]) fx.nevoa(f.x + Math.cos(a) * r, y, f.z + Math.sin(a) * r, Math.cos(a) * 0.9, v, Math.sin(a) * 0.9, 0.9, 0.09, 0.3, 0xeaf6f4, 0.5); }
  }
  grade.uniforms.t.value = (G.tempo * 60) % 997 | 0; grade.uniforms.vida.value = suave(grade.uniforms.vida.value, jogo && J.vida <= 0 ? 0 : jogo && J.vida < 30 ? 0.55 : 1, 4, dt); grade.uniforms.noite.value = suave(grade.uniforms.noite.value, jogo && G.noite > 0.4 ? 1 : 0, 4, dt); grade.uniforms.vel.value = jogo ? clamp((G.fovExtra || 0) / 10 + (G.dor || 0), 0, 2) : 0;
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = (quadroN++ & 1) === 0 || G.semAdaptar; comp.passoArma.enabled = jogo; renderer.info.reset(); comp.render(dt);
}
const FOCO = V(0, 0, -8), posA = V(), RECUO = [1.15, 0.5, 0, 0.5, 1.15]; let placas;
function cameraMenu(dt) {
  const ids = Object.keys(AGENTES), i = ids.indexOf(G.agente), alto = innerWidth / innerHeight < 0.95, baixo = innerHeight < 521, t = G.tempo, C = G.camera; G.cena.environmentIntensity = 1.6;
  if (G.vista === 'jogar') { // esquadrão em pé no mapa; cada plaqueta segue os pés do agente
    const E = G.esquadrao || [], passo = alto ? 0.47 : Math.min(1, 0.52 * innerWidth / innerHeight); C.fov = 28; C.position.set(Math.sin(t * 0.2) * 0.07, 1.12, -19 - (alto ? 11.6 : 8.9)); C.lookAt(0, alto ? 0.5 : baixo ? 0.66 : 0.86, -19); C.updateProjectionMatrix(); C.updateMatrixWorld(); camMenu.pronto = false;
    agentes.forEach((m, k) => { const s = E.indexOf(ids[k]); m.visible = s >= 0; if (s < 0) return; m.position.set((2 - s) * passo, 0.02, -19 + RECUO[s]); m.rotation.y = Math.PI - m.position.x * 0.1; m.userData.animar(t + k * 1.7, s === 2, dt); });
    placas ??= $('cartazes').children; const yb = (-posA.set(0, 0, -19).project(C).y * 0.5 + 0.5) * innerHeight + (alto ? 12 : 18); for (let s = 0; s < 5; s++) { posA.set((2 - s) * passo, 0, -19 + RECUO[s]).project(C); const l = Math.min(150, passo * innerHeight / (alto ? 6.2 : 5.3)); placas[s].style.cssText = `--larg:${l | 0}px;transform:translate(${((posA.x * 0.5 + 0.5) * innerWidth - l / 2) | 0}px,${(yb + (s === 2 ? -6 : 0)) | 0}px)`; } return;
  }
  agentes.forEach((m, k) => { m.visible = true; posA.set((i - k) * 1.9, 0.02, -18.6 + Math.abs(k - i) * 0.5); if (camMenu.pronto) m.position.lerp(posA, 1 - Math.exp(-7 * dt)); else m.position.copy(posA); m.rotation.y = Math.PI; m.userData.animar(t, k === i, dt); });
  const fx0 = 0, desl = alto ? 0 : 0.95; camMenu.x = camMenu.pronto ? suave(camMenu.x, fx0, 5, dt) : fx0; camMenu.pronto = true;
  C.position.set(camMenu.x + desl + Math.sin(t * 0.25) * 0.08, 1.42, -18.8 - (alto ? 3.6 : 4.6)); C.lookAt(camMenu.x + desl * 0.9, alto ? 0.55 : 1.0, -18.6); C.fov = alto ? 54 : 30; C.updateProjectionMatrix();
}
function silhuetas() { // recorte branco de cada arma, para o placar de abates e a munição
  const c = new THREE.Scene(), W = 420, H = 150, br = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }); c.background = new THREE.Color(0); c.overrideMaterial = br; G.silhueta = {}; renderer.setPixelRatio(1); renderer.setSize(W, H, false);
  for (const id of ORDEM_ARMAS) { const g = criarArma(id, 0xffffff, SKINS.padrao), b = new THREE.Box3().setFromObject(g), s = b.getSize(V()), m = b.getCenter(V()), k = Math.max(s.z / W, s.y / H) * 1.03, cam = new THREE.OrthographicCamera(-s.z * 0.515, s.z * 0.515, s.y * 0.515, -s.y * 0.515, 0.01, 10), w = Math.round(s.z / k), h = Math.round(s.y / k); renderer.setSize(w, h, false); cam.position.set(m.x + 3, m.y, m.z); cam.lookAt(m); c.add(g); renderer.setRenderTarget(null); renderer.render(c, cam); c.remove(g);
    const t = document.createElement('canvas'); t.width = w; t.height = h; const x = t.getContext('2d'); x.drawImage(renderer.domElement, 0, 0); const d = x.getImageData(0, 0, w, h); for (let i = 0; i < d.data.length; i += 4) { d.data[i + 3] = d.data[i]; d.data[i] = d.data[i + 1] = 233; d.data[i + 2] = 227; } x.putImageData(d, 0, 0); G.silhueta[id] = t.toDataURL(); }
}

// ------------------------------------------------------------------ rodadas
function limpar() { G.fase = 'menu'; G.admUsado = false; partida.limparUnidades(); for (const e of G.inimigos) { G.cena.remove(e.raiz); } G.inimigos.length = 0; G.projeteis.length = 0; for (const e of G.efeitos.splice(0)) e.fim?.(); G.efeitos.length = 0; for (const i of G.itens) G.cena.remove(i.m); G.itens.length = 0; fila = []; }
function comecar(salvo) {
  ligarSom(); limpar(); const J = G.jogador; for (const a of agentes) a.visible = false;
  Object.assign(G, { rodada: 1, creditos: 1500, abates: 0, criticos: 0, tiros: 0, acertos: 0, pausado: false }); Object.assign(J, { arsenal: ['pardal'], primaria: null, arma: 'pardal', ult: 0, escudo: 0, sobrecarga: 0 });
  if (salvo) { Object.assign(G, salvo.g); Object.assign(J, { arsenal: salvo.arsenal, primaria: salvo.primaria, arma: salvo.primaria || 'pardal', ult: salvo.ult, escudo: salvo.escudo }); }
  G.modo = 'sobrevivencia'; entrar(); preparar(true);
}
function entrar() { const J = G.jogador; J.vestir(); hud.montarPoderes(); J.assistindo = null; for (const a of agentes) a.visible = false; for (const i of ['menu', 'fim', 'loja', 'pausa']) $(i).hidden = true; $('hud').hidden = false; $('selo').className = ''; document.body.classList.add('jogando'); }
function novoJogo() { ligarSom(); limpar(); Object.assign(G, { abates: 0, criticos: 0, tiros: 0, acertos: 0, pausado: false }); entrar(); }
function disputa() { novoJogo(); partida.iniciarDisputa(); }
function treino() { novoJogo(); partida.iniciarTreino(); prender(); }
G.aoFimPartida = (venceu, P) => { // resultado, XP e patente
  soltarTudo(); soltar(); G.pausado = true; const s = P.slots[0].find((x) => x.eu), a = nivelP(), pa = patente().nome, adm = G.admUsado, xm = adm ? 0 : progresso({ abates: s.k, cabeca: G.criticos, vitoria: venceu ? 1 : 0, rodadas: P.placar[0], partidas: 1 }), xp = adm ? 0 : 200 + P.placar[0] * 60 + s.k * 20 + (venceu ? 250 : 0) + xm, dp = adm ? 0 : venceu ? 20 + Math.min(15, s.k) : -Math.max(4, 16 - s.k);
  perfil.xp += xp; perfil.pr = Math.max(0, perfil.pr + dp); if (!adm) { perfil[venceu ? 'v' : 'd']++; perfil.ab += s.k; perfil.mo += s.m; perfil.cab += G.criticos; } if (!adm) perfil.hist = [{ v: venceu, a: P.placar.join(' a '), ag: s.agente, k: s.k, m: s.m, as: s.a }, ...perfil.hist].slice(0, 6); salvarPerfil(); som(venceu ? 'vitoria' : 'derrota');
  $('hud').hidden = true; $('fimT').textContent = venceu ? 'Vitória' : 'Derrota'; $('fimS').textContent = adm ? `${P.placar.join(' a ')}. O painel ADM foi usado: esta partida não conta XP nem patente.` : `${P.placar.join(' a ')}. +${xp} XP${xm ? ' com missões' : ''}, ${dp >= 0 ? '+' : ''}${dp} pontos de patente (${patente().nome}).${nivelP() > a ? ` Você subiu para o nível ${nivelP()}!` : ''}${patente().nome !== pa ? ` Nova patente: ${patente().nome}.` : ''}`; $('fimN').className = 'tabs'; $('fimN').innerHTML = tabela(P); $('fimGo').hidden = true; $('fimSair').textContent = 'Voltar ao lobby'; $('fim').hidden = false; $('fimSair').focus();
};
function placar(v) { if (G.modo === 'disputa' && G.fase !== 'menu') { $('tabela').hidden = !v; if (v) $('tabela').innerHTML = tabela(partida.P); } }
function salvar() { const J = G.jogador; guarda.gravar('partida', { g: { rodada: G.rodada, creditos: G.creditos, abates: G.abates, criticos: G.criticos, tiros: G.tiros, acertos: G.acertos, agente: G.agente, dificuldade: G.dificuldade }, arsenal: J.arsenal, primaria: J.primaria, ult: J.ult, escudo: J.escudo }); }
function preparar(reposicionar) {
  const J = G.jogador; G.fase = 'preparo'; G.relogio = 30; J.vida = J.max; J.encher(); J.recarregando = 0; J.cd.q = J.cd.e = 0; if (reposicionar) { J.pos.set(0, 0, -24); J.vel.set(0, 0, 0); J.yaw = Math.PI; J.pitch = 0.04; J.coice = 0; J.impulso = null; } salvar(); soltarTudo(); abrirLoja();
}
function combater() {
  if (G.modo === 'disputa') return partida.liberar();
  if (G.fase !== 'preparo') return; if (G.lojaAberta) fecharLoja(); G.fase = 'combate'; const n = G.rodada, b = RODADAS[(n - 1) % RODADAS.length], k = 1 + Math.floor((n - 1) / RODADAS.length) * 0.5; fila = []; for (const t in b) for (let i = 0; i < Math.round(b[t] * (t === 'colosso' ? 1 : k)); i++) fila.push(t); fila.sort(() => Math.random() - 0.5); if (b.colosso) { fila = ['colosso', ...fila.filter((t) => t !== 'colosso')]; }
  tFila = 1.2; som('rodada'); hud.anunciar(b.colosso ? 'O Colosso chegou' : `Rodada ${n}`, b.colosso ? 'Mire na cabeça e saia de perto quando ele pisar' : `${fila.length} invasores no mapa`);
}
function rodadas(dt) {
  if (G.fase === 'preparo') { if ((G.relogio -= dt) <= 0) combater(); return; } if (G.fase !== 'combate') return;
  if (fila.length && (tFila -= dt) <= 0) { const max = 6 + Math.min(5, G.rodada); if (G.inimigos.length < max) { nascer(fila.shift()); tFila = rnd(0.35, 0.9); } else tFila = 0.4; }
  if (!fila.length && !G.inimigos.length) {
    G.projeteis.length = 0; const bonus = 1200 + G.rodada * 200; G.creditos += bonus; const venceu = G.rodada === RODADAS.length; G.rodada++; G.fase = 'intervalo'; som(venceu ? 'vitoria' : 'rodada');
    if (venceu) { salvar(); efeito(1.8, null, () => G.fase === 'intervalo' && G.modo === 'sobrevivencia' && fim(true)); } else { hud.anunciar(G.mapa.limpo, `Bônus de ${bonus} créditos`); efeito(2.6, null, () => G.fase === 'intervalo' && G.modo === 'sobrevivencia' && preparar(false)); }
  }
}
G.aoAbater = (e, critico, info) => { if (G.modo !== 'sobrevivencia') return partida.aoAbater(e, critico, info); const J = G.jogador; G.abates++; if (critico) G.criticos++; G.creditos += e.d.valor; J.carga(critico ? 11 : 8); som('abate'); hud.feed(e.d.nome, critico, e.d.valor); if (G.agente === 'brasa' && J.vida > 0) J.vida = Math.min(J.max, J.vida + 12); const s = Math.random(); if (s < 0.2) item('vida', e.pos); else if (s < 0.45) item('municao', e.pos); };
G.aoMorrer = (por) => { if (G.modo === 'disputa') return partida.aoMorrer(por); G.fase = 'morto'; som('derrota'); soltarTudo(); efeito(1.7, null, () => G.fase === 'morto' && fim(false)); };
function fim(venceu) {
  soltarTudo(); soltar(); G.pausado = true; const p = G.tiros ? Math.round((G.acertos / G.tiros) * 100) : 0; $('fimT').textContent = venceu ? 'Setor limpo' : 'Você caiu'; $('fimS').textContent = venceu ? 'O Colosso caiu e o mapa está seguro.' : `Você caiu na rodada ${G.rodada}. Dá para tentar a mesma rodada de novo.`;
  const xp = G.admUsado ? 0 : G.abates * 10 + G.rodada * 40 + progresso({ planta: G.rodada, abates: G.abates, cabeca: G.criticos }); perfil.xp += xp; salvarPerfil(); $('fimS').textContent += ` +${xp} XP.`; $('fimGo').hidden = false; $('fimSair').textContent = 'Voltar ao lobby'; $('fimN').className = ''; $('fimN').innerHTML = [['Invasores abatidos', G.abates], ['Tiros na cabeça', G.criticos], ['Precisão', p + '%']].map(([a, b]) => `<div><dd>${b}</dd><dt>${a}</dt></div>`).join(''); $('fimGo').textContent = venceu ? 'Continuar no infinito' : 'Tentar de novo'; $('fim').hidden = false; $('fimGo').focus();
}
// itens largados pelos robôs
function item(tipo, p) { const c = tipo === 'vida' ? 0x3fd07a : 0x4aa8ff, m = new THREE.Group(), t = new THREE.MeshStandardMaterial({ color: 0xfaf3e4, roughness: 0.4 }), l = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.2) }), cx = (a, b, e, z, mt) => { const k = new THREE.Mesh(new THREE.BoxGeometry(a, b, e), mt); k.position.z = z; m.add(k); }; cx(0.36, 0.28, 0.2, 0, t); if (tipo === 'vida') { cx(0.18, 0.055, 0.23, 0, l); cx(0.055, 0.18, 0.23, 0, l); } else for (const x of [-0.08, 0, 0.08]) { const k = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.11, 4, 8), l); k.scale.z = 4.5; k.position.x = x; m.add(k); } const pos = V(p.x, chaoEm(p.x, p.z, p.y), p.z); m.position.copy(pos); G.cena.add(m); G.itens.push({ tipo, pos, m, t: 25, c }); }
function itens(dt) {
  const J = G.jogador; for (let i = G.itens.length - 1; i >= 0; i--) { const k = G.itens[i]; k.t -= dt; k.m.rotation.y += dt * 1.8; k.m.position.y = k.pos.y + 0.55 + Math.sin(G.tempo * 3 + i) * 0.08; k.m.visible = k.t > 4 || Math.sin(k.t * 14) > 0; if (Math.random() < dt * 7) fx.brasa(k.pos.x + rnd(-0.2, 0.2), k.pos.y + 0.2, k.pos.z + rnd(-0.2, 0.2), 0, 0.8, 0, 0.8, 0.07, 0, k.c, 3);
    const perto = Math.hypot(J.pos.x - k.pos.x, J.pos.z - k.pos.z) < 1.3 && Math.abs(J.pos.y - k.pos.y) < 1.6 && J.vida > 0; if (perto && k.tipo === 'vida' && J.vida >= J.max) continue;
    if (perto) { if (k.tipo === 'vida') J.vida = Math.min(J.max, J.vida + 30); else for (const id of J.arsenal) if (id !== 'pardal') J.municao[id].reserva += ARMAS[id].pente; som('pegar'); G.aviso(k.tipo === 'vida' ? '+30 de vida' : '+1 pente de munição'); } if (perto || k.t <= 0) { G.cena.remove(k.m); G.itens.splice(i, 1); } }
}

// ------------------------------------------------------------------ loja, pausa e teclas
function abrirLoja() { if (G.fase !== 'preparo' && G.modo !== 'treino' && !(G.adm.dinheiro && ['combate', 'intervalo'].includes(G.fase))) { G.aviso('O arsenal só abre na fase de compra'); return; } $('pronto').hidden = G.fase !== 'preparo'; G.lojaAberta = true; soltarTudo(); soltar(); hud.atualizarLoja(); $('loja').hidden = false; }
function fecharLoja() { G.lojaAberta = false; $('loja').hidden = true; if (!G.pausado) prender(); }
G.abrirLoja = abrirLoja; G.fecharLoja = () => G.lojaAberta && fecharLoja();
function comprar(id) {
  const J = G.jogador; if (id === 'colete') { if (J.escudo >= 50 || G.creditos < 500) return som('negado'); G.creditos -= 500; J.escudo = 50; }
  else { if (!J.arsenal.includes(id)) { if (G.creditos < ARMAS[id].preco) return som('negado'); G.creditos -= ARMAS[id].preco; J.arsenal.push(id); } if (id !== 'pardal') J.primaria = id; J.trocar(id); }
  som('compra'); hud.atualizarLoja(); if (G.modo === 'sobrevivencia') salvar();
}
function pausar() { if (G.pausado || !['preparo', 'combate', 'intervalo'].includes(G.fase)) return; G.pausado = true; soltarTudo(); soltar(); $('pausa').hidden = false; }
function retomar() { G.pausado = false; $('pausa').hidden = true; if (!G.lojaAberta) prender(); }
function sair() { G.fase = 'menu'; G.pausado = G.lojaAberta = false; limpar(); soltarTudo(); soltar(); for (const i of ['pausa', 'fim', 'loja', 'hud']) $(i).hidden = true; for (const a of agentes) a.visible = true; document.body.classList.remove('jogando'); $('menu').hidden = false; $('tabela').hidden = true; camMenu.pronto = false; $('admSelo').hidden = true; partida.encerrar(); G.modo = 'sobrevivencia'; ver('jogar'); }
function roda(dy) { const J = G.jogador; J.trocar(J.arma === 'pardal' ? J.primaria : 'pardal'); }
function tecla(c) {
  if (document.querySelector('dialog[open]')) return false; if (c === 'F2' || c === 'KeyO') { abrirAdmin(); return true; }
  if (c === 'KeyL' && !document.activeElement?.closest?.('input')) { alternarTelaCheia(); return true; }
  if (G.fase === 'menu') { if ((c === 'ArrowRight' || c === 'ArrowLeft') && !document.activeElement?.closest?.('#dific,#modos,dialog,input')) { girar(c === 'ArrowRight' ? 1 : -1); return true; } return false; }
  if (c === 'Tab' && !G.pausado && !G.lojaAberta) { placar(true); return true; }
  if (c === 'Escape' || c === 'KeyP') { if (G.lojaAberta && !G.pausado) fecharLoja(); else if (G.pausado) { if (!$('pausa').hidden) retomar(); } else pausar(); return true; }
  if (G.pausado) return false;
  if (c === 'KeyB') { G.lojaAberta ? fecharLoja() : abrirLoja(); return true; } if (c === 'KeyG') { combater(); return true; }
  if (G.lojaAberta) { const n = +c.replace(/Digit|Numpad/, ''); if (n >= 1 && n <= 6) { comprar(ORDEM_ARMAS[n - 1]); return true; } if (n === 7) { comprar('colete'); return true; } return false; }
  const J = G.jogador; if (c === 'KeyR') { J.recarregar(); return true; } if (c === 'KeyQ' || c === 'KeyE' || c === 'KeyX') { J.poder(c[3].toLowerCase()); return true; } if (c === 'Digit1') { J.trocar(J.primaria); return true; } if (c === 'Digit2') { J.trocar('pardal'); return true; } return false;
}
async function trocarMapa(id) {
  usarMapa(id, mundo); guarda.gravar('mapa2', G.mapaId); vm.cena.environment = G.cena.environment; if (estudio) estudio.environment = G.cena.environment; hud.desenharMapa(); renderer.shadowMap.needsUpdate = true; fotoMapa(); tamanho(); ambienteSom();
}
function menus() {
  iniciarTelaCheia(); iniciarLobby({ trocarMapa, disputa, treino, sobrevivencia: (v) => { if (v) { G.agente = v.g.agente; G.dificuldade = v.g.dificuldade; } comecar(v); }, foto, skinMudou: (arma) => { loja(); const i = Object.values(AGENTES).findIndex((a) => agentes[0] && ARMA_AG[a.id] === arma); if (i >= 0) vestirAgente(Object.keys(AGENTES)[i]); }, vestirAgente });
  iniciarAdmin({ nascer, livre, pausar, retomar, mudou: () => ver(G.vista) });
  $('retomar').onclick = retomar; $('sair').onclick = $('fimSair').onclick = sair; $('pronto').onclick = combater; $('andar').onclick = fecharLoja;
  $('fimGo').onclick = () => { const s = guarda.ler('partida') || null; if (s) comecar(s); else { const J = G.jogador; $('fim').hidden = true; G.pausado = false; limpar(); J.vida = J.max; preparar(true); } };
  const op = $('opcoes'); for (const b of document.querySelectorAll('.abreOp')) b.onclick = () => { ligarSom(); op.showModal(); }; $('opFechar').onclick = () => op.close();
  const O = G.opcoes, sv = () => guarda.gravar('opcoes', O); $('opSens').value = O.sens; $('opVol').value = O.volume; $('opQual').value = O.qualidade; $('opAuto').checked = O.autoTiro; $('opSens').oninput = (e) => { O.sens = +e.target.value; sv(); }; $('opVol').oninput = (e) => { volume(+e.target.value); sv(); }; $('opAuto').onchange = (e) => { O.autoTiro = e.target.checked; sv(); };
  $('opQual').onchange = (e) => { O.qualidade = e.target.value; sv(); q = QUAL[O.qualidade] || q; degrau = quedas = 0; aplicarDegrau(); mundo.sol.shadow.mapSize.setScalar(q.sombra); mundo.sol.shadow.map?.dispose(); mundo.sol.shadow.map = null; tamanho(); };
}
window.jogo = { abrirAdmin, vestirAgente, nav: () => navAtual(), ferir, partida, disputa, treino, comecar, ver, G, E, nascer, combater, comprar, fecharLoja, passo, comp: () => comp, renderer: () => renderer };
iniciar().catch((e) => { console.error(e); erroFatal('O jogo não conseguiu carregar. Recarregue a página para tentar de novo.'); });
