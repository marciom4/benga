// Carrega o que vem de arquivo: texturas do mapa, modelo do operador e animações.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const base = new URL('../', import.meta.url), TL = new THREE.TextureLoader();
let aniso = 8; export const definirAniso = (a) => (aniso = Math.min(a, 16));
const uma = async (arq, srgb, inverte = true) => { const t = await TL.loadAsync(new URL(arq, base).href); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.flipY = inverte; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
export const TEX = {}, OPER = {};
const NOMES = ['reboco', 'tijolo', 'pedra', 'calcada', 'telha', 'madeira', 'cantaria', 'concreto', 'chapa', 'arma', 'tecido'];
export async function carregar(aviso) {
  let feito = 0; const total = NOMES.length + 1, conta = (p) => p.then((r) => { aviso?.(++feito / total); return r; });
  const jogo = (n) => conta(Promise.all([uma(`texturas/${n}_cor.jpg`, true), uma(`texturas/${n}_normal.jpg`), uma(`texturas/${n}_rug.jpg`)]).then(([map, normalMap, roughnessMap]) => { TEX[n] = { map, normalMap, roughnessMap }; }));
  await Promise.all([...NOMES.map(jogo), conta(Promise.all([import('../modelos/operador.js').then((m) => new GLTFLoader().parseAsync(Uint8Array.from(atob(m.default), (c) => c.charCodeAt(0)).buffer, '')), uma('modelos/operador_cor.jpg', true, false), uma('modelos/operador_normal.jpg', false, false)]).then(([g, map, normalMap]) => Object.assign(OPER, { cena: g.scene, clipes: g.animations, map, normalMap })))]);
}
