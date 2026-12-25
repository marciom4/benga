// Estado compartilhado do jogo e pequenas funções utilitárias.
import * as THREE from 'three';

export const G = {
  fase: 'menu',            // menu | preparo | combate | morto | venceu
  pausado: false, lojaAberta: false,
  tempo: 0, relogio: 0, rodada: 1, creditos: 0, abates: 0, criticos: 0, tiros: 0, acertos: 0,
  agente: 'brisa', dificuldade: 'normal',
  toque: matchMedia('(pointer:coarse)').matches && !matchMedia('(pointer:fine)').matches,
  colisores: [], inimigos: [], efeitos: [], projeteis: [], itens: [], aliados: [], fumacas: [], barreiras: [], modo: 'sobrevivencia',
  mapa: { topo: 2 }, cena: null, camera: null, jogador: null,
  opcoes: { sens: 1, volume: 0.7, qualidade: 'auto', autoTiro: true },
};

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const suave = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt)); // independente do FPS
export const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const sorteio = (l) => l[(Math.random() * l.length) | 0];
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const cor = (c) => new THREE.Color(c);

// Efeito com duração: passo(progresso 0..1, dt) a cada quadro; fim() no final.
export function efeito(dur, passo, fim) {
  const e = { t: 0, dur, passo, fim };
  G.efeitos.push(e);
  return e;
}
