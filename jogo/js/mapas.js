// Os mapas: nome, pontos A e B, rotas e postos dos bots, luz e troca de mapa.
import * as THREE from 'three';
import { G } from './estado.js';
import { definirNav } from './bots.js';
import { iniciarNav } from './inimigos.js';
import { montarVila } from './vila.js';
import { montarFavela } from './favela.js';

const POSTOS = [[24.6, 19, 24, 11], [12, 25.6, 6, 17], [20, 26, 23, 16], [9.4, 18.3, 1, 13], [26, 25.8, 23, 15]]; // [x, z] e para onde olhar; em B é espelhado
export const MAPAS = {
  // topo: altura do nível onde ficam os pontos e a base da defesa
  favela: {
    nome: 'Cidade Alta', limpo: 'Morro limpo', topo: 4, montar: montarFavela, pontos: { A: { x: 17.5, z: 22.4 }, B: { x: -17.5, z: 22.4 } }, postos: POSTOS,
    rotas: { l: [[22, -16], [21.2, -9.4], [21, 1.5], [21, 11.6]], o: [[-19.4, -16], [-21.8, -9.4], [-21.8, 1.5], [-22, 11.6]], m: [[1, -14.5], [0.5, -5], [0.5, 7], [0.5, 17]] },
    ondas: [[-24, 21], [24, 21], [-10, 18.5], [10, 18.5], [-23, -28], [23, -28], [-21.5, 1], [21, 1], [0, -28], [-9, 12], [9.5, 12], [0.5, 18.5]],
    alvos: [[-3.5, -13], [2.4, -9], [0.5, -2], [-11, -20.5], [13, -13], [0.5, 19], [-3, 4], [4, 9], [21, -11], [-20, -10.5]],
    luz: { tarde: 1, nevoa: 0xdcb6a0, densidade: 0.0058, sol: 0xffcf9a, forca: 5, ceu: 0xb4b8ea, chao: 0xb58e78, hemi: 1.1 },
  },
  vila: {
    nome: 'Vila Maré Alta', limpo: 'Vila limpa', topo: 2, montar: montarVila, pontos: { A: { x: 17.5, z: 22.4 }, B: { x: -17.5, z: 22.4 } }, postos: POSTOS,
    rotas: { l: [[22, -16], [24.4, -9.4], [24, 3], [24, 11.5]], o: [[-21, -15], [-24, -4], [-24, 3], [-24, 11.5]], m: [[4.6, -13.2], [4.4, -3.5], [0, 8], [0, 18]] },
    ondas: [[-24, 21], [24, 21], [-10, 19], [10, 19], [-27, -28], [27, -28], [-24, 1], [24.8, 0], [0, -28.5], [-6, 14.2], [6.5, 14.2], [0, 18.5]],
    alvos: [[-4, -13], [3.5, -11.7], [0, -3.5], [-13, -14.5], [13, -13], [0, 19], [-6, 2], [6.5, 6], [24, -9], [-24, -3]],
    luz: { tarde: 0, nevoa: 0xbcd4de, densidade: 0.0062, sol: 0xffedd0, forca: 4.6, ceu: 0xa8c8f0, chao: 0xc0a890, hemi: 0.95 },
  },
};
const prontos = {};
export function usarMapa(id, mundo) { // monta na primeira vez e depois só alterna
  if (!MAPAS[id]) id = 'favela'; const m = MAPAS[id];
  if (!prontos[id]) { const grupo = new THREE.Group(); G.colisores = []; const r = m.montar(grupo); G.cena.add(grupo); G.mapa = m; prontos[id] = { grupo, ...r, colisores: G.colisores, navs: null }; }
  const p = prontos[id]; for (const k in prontos) prontos[k].grupo.visible = k === id;
  G.mapa = m; G.mapaId = id; G.colisores = p.colisores; mundo.fonte = p.fonte; mundo.ambiente(m.luz); p.navs = iniciarNav(p.navs); definirNav(p.navs[0]);
}
export const animarMapa = (t, dt) => prontos[G.mapaId]?.animar?.(t, dt);
export const navAtual = () => prontos[G.mapaId].navs[0];
