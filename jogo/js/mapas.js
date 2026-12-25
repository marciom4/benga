// Os mapas: nome, pontos A e B, rotas e postos dos bots, luz e troca de mapa.
import * as THREE from 'three';
import { G } from './estado.js';
import { definirNav } from './bots.js';
import { iniciarNav } from './inimigos.js';
import { montarVila } from './vila.js';
import { montarFavela } from './favela.js';

// [x, z] e para onde olhar, em volta do ponto A; em B é espelhado
const PONTOS = { A: { x: 46, z: 24 }, B: { x: -46, z: 24 } };
export const MAPAS = {
  // topo: altura do nível onde ficam os pontos e a base da defesa
  favela: {
    nome: 'Cidade Alta', limpo: 'Morro limpo', topo: 4, montar: montarFavela, pontos: PONTOS, postos: [[51, 30, 47, 12], [41, 29.8, 46, 14], [56, 20.2, 47, 11], [35.4, 22, 18, 20], [45.4, 35.6, 46, 18]],
    rotas: { l: [[29, -37], [45.5, -24], [46.5, -3], [46.5, 11]], o: [[-29, -34.6], [-45.5, -24], [-46.5, -3], [-46.5, 11]], m: [[0.6, -29], [0.5, -10], [0.5, 7], [0.5, 17]] },
    ondas: [[-24, 21], [24, 21], [-10, 18.5], [10, 18.5], [-26, -26], [26, -26], [-21.5, 1], [21, 1], [0, -38], [-9, 12], [9.5, 12], [0.5, 18.5], [46, -24], [-46, -24], [47, 1.6], [-47, 1.6]],
    alvos: [[-3.5, -13], [2.4, -9], [0.5, -2], [-11, -20.5], [13, -13], [0.5, 19], [-3, 4], [4, 9], [21, -11], [-20, -10.5], [46, -22], [-46, -22]],
    luz: { tarde: 1, nevoa: 0xa39d98, densidade: 0.007, sol: 0xffdab6, forca: 5.2, ceu: 0x8d9ab8, chao: 0x6a5c50, hemi: 1.05, reflexo: 0.5 },
  },
  vila: {
    nome: 'Vila Maré Alta', limpo: 'Vila limpa', topo: 2, montar: montarVila, pontos: PONTOS, postos: [[52.4, 30.8, 47, 12], [43.6, 26, 46, 14], [56.4, 21, 47, 11], [34, 24.4, 18, 20], [46.6, 35, 46, 18]],
    rotas: { l: [[24.4, -36], [44, -24], [46.4, -3], [46, 11.4]], o: [[-24.4, -36], [-44, -23.4], [-46.4, -3], [-46, 11.4]], m: [[0, -30], [4.6, -13.2], [0, 8], [0, 18]] },
    ondas: [[-24, 21], [24, 21], [-10, 19], [10, 19], [-27, -28], [27, -28], [-24, 1], [24.8, 0], [0, -34], [-6, 14.2], [6.5, 14.2], [0, 18.5], [46, -20], [-46, -20], [47, 6], [-47, 6]],
    alvos: [[-4, -13], [3.5, -11.7], [0, -3.5], [-13, -14.5], [13, -13], [0, 19], [-6, 2], [6.5, 6], [24, -9], [-24, -3], [46, -20], [-46, -20]],
    luz: { tarde: 0.25, nevoa: 0xa3acae, densidade: 0.0068, sol: 0xffe2bd, forca: 4.8, ceu: 0x93a2b2, chao: 0x6f675c, hemi: 1.05, reflexo: 0.5 },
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
