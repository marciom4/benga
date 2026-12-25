// Tudo que é balanceamento fica aqui: armas, agentes, robôs e rodadas.
export const ARMAS = {
  pardal: { nome: 'Pardal', tipo: 'Pistola', preco: 0, dano: 30, cabeca: 2.2, cad: 0.17, pente: 12, reserva: Infinity, recarga: 1.2, disp: 0.011, mira: 0.003, coice: 0.018, zoom: 1.25, auto: false, vel: 1.05, alt: 0.0745 },
  vespa: { nome: 'Vespa', tipo: 'Submetralhadora', preco: 1100, dano: 19, cabeca: 1.8, cad: 0.07, pente: 32, reserva: 192, recarga: 1.7, disp: 0.024, mira: 0.012, coice: 0.0085, zoom: 1.3, auto: true, vel: 1.03, alt: 0.14 },
  jiboia: { nome: 'Jiboia', tipo: 'Escopeta', preco: 1400, dano: 15, balins: 10, cabeca: 1.6, cad: 0.78, pente: 7, reserva: 42, recarga: 2.1, disp: 0.055, mira: 0.038, coice: 0.05, zoom: 1.2, auto: true, vel: 1, alt: 0.0925, queda: 14 },
  carcara: { nome: 'Carcará', tipo: 'Fuzil', preco: 2600, dano: 36, cabeca: 2.4, cad: 0.102, pente: 30, reserva: 150, recarga: 2, disp: 0.017, mira: 0.003, coice: 0.0125, zoom: 1.5, auto: true, vel: 0.98, alt: 0.162 },
  gaviao: { nome: 'Gavião', tipo: 'Precisão', preco: 3400, dano: 170, cabeca: 2.5, cad: 1.25, pente: 5, reserva: 30, recarga: 2.6, disp: 0.06, mira: 0.0002, coice: 0.06, zoom: 4.2, auto: false, vel: 0.93, alt: 0.125, luneta: true, perfura: true },
  onca: { nome: 'Onça', tipo: 'Metralhadora', preco: 4200, dano: 34, cabeca: 1.9, cad: 0.078, pente: 90, reserva: 270, recarga: 3.6, disp: 0.03, mira: 0.011, coice: 0.0115, zoom: 1.35, auto: true, vel: 0.86, alt: 0.16 },
};
export const ORDEM_ARMAS = ['pardal', 'vespa', 'jiboia', 'carcara', 'gaviao', 'onca'];

export const AGENTES = {
  brisa: {
    id: 'brisa', uni: { placa: 0x5d6462, pano: 0x3f494a, escuro: 0x121517 }, nome: 'Brisa', papel: 'Duelista', corHex: 0x37e0c8, css: '#6ac8b9', frase: 'Entra rápido, sai antes do eco.', passiva: ['Pé leve', 'Corre 10% mais rápido e pula duas vezes.'], fase: 0,
    pele: 0xb9805a, cabelo: 0x2d2320, roupa: 0xf4ead6, manga: 0x1f8c86, calca: 0x2f4858, bota: 0xf0603f, luva: 0x274049, metal: 0xd9dde0, detalhe: 0x37c9b6, forma: { largo: 0.93, altura: 0.955, tronco: -0.07, braco: -0.1, perna: -0.05, olho: 0x2d5b46, bracoNu: true },
    poderes: { q: { nome: 'Arrancada', desc: 'Dispara na direção em que você anda.', cd: 6 }, e: { nome: 'Rajada', desc: 'Empurra e fere quem está à frente. Mire no chão para se lançar para cima.', cd: 11 }, x: { nome: 'Vendaval', desc: 'Um tornado avança, suga e tritura os rivais.' } },
  },
  brasa: {
    id: 'brasa', uni: { placa: 0x46302a, pano: 0x38302b, escuro: 0x100f0f }, nome: 'Brasa', papel: 'Incendiário', corHex: 0xff7a2a, css: '#d8986c', frase: 'Se está frio, é porque ainda não cheguei.', passiva: ['Combustão', 'Cada abate devolve 12 de vida.'], fase: 1.7,
    pele: 0x70452f, cabelo: 0x1d1514, roupa: 0xa8322a, manga: 0x7c231f, calca: 0x2e2a30, bota: 0x4a3128, luva: 0x2a2224, metal: 0xd99a45, detalhe: 0xf2b23e, forma: { largo: 1.05, altura: 1.03, tronco: 0.13, braco: 0.14, perna: 0.07, olho: 0x5a2c12 },
    poderes: { q: { nome: 'Coquetel', desc: 'Granada que deixa uma poça de fogo.', cd: 11 }, e: { nome: 'Muralha', desc: 'Parede de chamas que queima e barra disparos.', cd: 18 }, x: { nome: 'Meteoro', desc: 'Um meteoro cai exatamente onde você mira.' } },
  },
  jaci: {
    id: 'jaci', uni: { placa: 0x3b4653, pano: 0x4a5359, escuro: 0x13161a }, nome: 'Jaci', papel: 'Sentinela', corHex: 0x5aa8ff, css: '#90b4d7', frase: 'A maré sempre volta. Eu também.', passiva: ['Lua cheia', 'Recupera vida devagar depois de 4 s sem levar dano.'], fase: 3.1,
    pele: 0x96603f, cabelo: 0x15151d, roupa: 0xe9edf2, manga: 0x2e5f9e, calca: 0x24385c, bota: 0xd8c9ae, luva: 0x2a4470, metal: 0xe3c67c, detalhe: 0x3568b0, forma: { largo: 0.95, altura: 0.985, tronco: -0.02, braco: -0.03, perna: 0, olho: 0x2a1c16, bracoNu: true },
    poderes: { q: { nome: 'Maré mansa', desc: 'Cura 60 de vida e dá 25 de escudo.', cd: 16 }, e: { nome: 'Domo', desc: 'Bolha d’água que bloqueia os disparos inimigos.', cd: 18 }, x: { nome: 'Ressaca', desc: 'Uma onda gigante varre tudo à sua frente.' } },
  },
  trovao: {
    id: 'trovao', uni: { placa: 0x5a4e36, pano: 0x45433a, escuro: 0x141416 }, nome: 'Trovão', papel: 'Iniciador', corHex: 0xffd83a, css: '#d8c676', frase: 'Conte até três depois do clarão.', passiva: ['Mão firme', 'Recarrega 30% mais rápido.'], fase: 4.6,
    pele: 0xd9a27c, cabelo: 0x6b3a22, roupa: 0x3b4a5e, manga: 0x2d3a4b, calca: 0x4b4238, bota: 0x2b2622, luva: 0x33383f, metal: 0xc9a04c, detalhe: 0xffd83a, forma: { largo: 1.16, altura: 1.065, tronco: 0.24, braco: 0.27, perna: 0.14, olho: 0x33506b },
    poderes: { q: { nome: 'Varredura', desc: 'Pulso que revela os inimigos através das paredes e os deixa lentos.', cd: 13 }, e: { nome: 'Corrente', desc: 'Raio que salta entre até 5 inimigos e os paralisa.', cd: 10 }, x: { nome: 'Sobrecarga', desc: 'Por 9 s: munição infinita, cadência maior e tiros que soltam faíscas.' } },
  },
  nevoa: {
    id: 'nevoa', uni: { placa: 0x28262d, pano: 0x24232a, escuro: 0x0b0b0d }, nome: 'Névoa', papel: 'Controladora', corHex: 0xb08cff, css: '#b5a6d7', frase: 'Você só vê o que eu deixo.', passiva: ['Passo mudo', 'Invasores e rivais demoram mais para reagir a ela.'], fase: 2.4,
    pele: 0xe3b795, cabelo: 0xe9e4f2, roupa: 0x3a3154, manga: 0x4d4070, calca: 0x292438, bota: 0x1f1c2b, luva: 0x6d5a9c, metal: 0xc9c3dc, detalhe: 0x7a5fc0, forma: { largo: 0.94, altura: 1.0, tronco: -0.1, braco: -0.12, perna: -0.09, olho: 0x5a3f8c },
    poderes: { q: { nome: 'Cortina', desc: 'Esfera de fumaça onde você mira. Ninguém enxerga através dela.', cd: 15 }, e: { nome: 'Passo sombrio', desc: 'Teleporta até 14 m na direção da mira.', cd: 12 }, x: { nome: 'Noite', desc: 'Escurece o mapa: todos os rivais ficam cegos e marcados por 6 s.' } },
  },
  lince: {
    id: 'lince', uni: { placa: 0x434a30, pano: 0x544d39, escuro: 0x181914 }, nome: 'Lince', papel: 'Rastreador', corHex: 0x9be04a, css: '#a9cc7d', frase: 'Já te vi. Pode continuar se escondendo.', passiva: ['Caçador', 'Rivais feridos aparecem marcados por 2 s.'], fase: 5.4,
    pele: 0x86573a, cabelo: 0x2a1b14, roupa: 0x5e7a3a, manga: 0x4a6130, calca: 0x6b5a3e, bota: 0x3b2c22, luva: 0x3b3a30, metal: 0xb8a878, detalhe: 0xe08a3a, forma: { largo: 1.03, altura: 1.035, tronco: 0.03, braco: 0.05, perna: 0, olho: 0x3f6a22, bracoNu: true },
    poderes: { q: { nome: 'Clarão', desc: 'Granada de luz que cega quem estiver olhando.', cd: 12 }, e: { nome: 'Torreta', desc: 'Planta uma torreta que atira sozinha por 14 s.', cd: 22 }, x: { nome: 'Olho do Lince', desc: 'Por 8 s você vê todos os rivais e seus tiros atravessam paredes.' } },
  },
};

export const TIPOS = {
  soldado: { nome: 'Soldado', vida: 100, vel: 3.1, dano: 8, dist: [7, 17], rajada: 4, cad: 0.15, pausa: [1.1, 2], disp: 0.045, bala: 40, valor: 200, r: 0.38, h: 1.85, cab: 1.8, rc: 0.2 },
  corredor: { nome: 'Corredor', vida: 70, vel: 6, dano: 20, corpo: true, valor: 150, r: 0.34, h: 1.65, cab: 1.62, rc: 0.19 },
  drone: { nome: 'Drone', vida: 60, vel: 5, dano: 6, dist: [6, 13], rajada: 3, cad: 0.12, pausa: [1, 1.9], disp: 0.05, bala: 42, valor: 180, r: 0.45, h: 0.6, voa: true, cab: 0.3, rc: 0.16 },
  atirador: { nome: 'Atirador', vida: 85, vel: 2.8, dano: 42, dist: [18, 44], laser: 1.35, pausa: [1.8, 2.8], disp: 0.004, bala: 110, valor: 300, r: 0.36, h: 1.95, cab: 1.91, rc: 0.21 },
  pesado: { nome: 'Pesado', vida: 420, vel: 1.9, dano: 7, dist: [5, 15], rajada: 22, cad: 0.085, pausa: [1.7, 2.4], disp: 0.075, bala: 38, valor: 450, r: 0.48, h: 2.4, cab: 2.38, rc: 0.25 },
  colosso: { nome: 'Colosso', vida: 5200, vel: 2.1, dano: 9, dist: [8, 20], rajada: 26, cad: 0.08, pausa: [1.6, 2.4], disp: 0.06, bala: 40, valor: 3000, r: 0.85, h: 4.2, cab: 4.15, rc: 0.42, chefe: true },
};
export const RODADAS = [
  { soldado: 5 }, { soldado: 5, corredor: 4 }, { soldado: 6, drone: 5 }, { soldado: 6, corredor: 5, atirador: 2 },
  { soldado: 7, drone: 4, pesado: 2 }, { soldado: 6, corredor: 8, atirador: 3, drone: 3 }, { soldado: 8, pesado: 4, atirador: 3, drone: 5 }, { colosso: 1, soldado: 7, corredor: 6, drone: 4 },
];
export const DIFIC = { facil: { nome: 'Fácil', dano: 0.55, vida: 0.85 }, normal: { nome: 'Normal', dano: 1, vida: 1 }, dificil: { nome: 'Difícil', dano: 1.45, vida: 1.25 } };

// ---- partida 5v5 ----
export const REGRAS = { vencer: 5, metade: 4, compra: 22, rodada: 125, explode: 40, plantar: 3.2, desarmar: 5.5, inicio: 800, vitoria: 3000, derrota: 2000, abate: 200, planta: 300, teto: 9000 };
export const IA = { facil: { reacao: 0.62, disp: 0.062, dano: 0.5 }, normal: { reacao: 0.38, disp: 0.042, dano: 0.75 }, dificil: { reacao: 0.22, disp: 0.028, dano: 1 } };
export const APELIDOS = ['Corvo', 'Falcão', 'Sombra', 'Navalha', 'Dante', 'Kaique', 'Raposa', 'Tainá', 'Vulto', 'Ferro', 'Cobra', 'Moreno', 'Iara', 'Pólvora', 'Zulu', 'Farpa', 'Nômade', 'Cicatriz'];
// skins de arma. c: cores das peças lisas; tipo e "e": estampa animada e suas cores; luz: traçante e clarão; eco: camada extra no som do tiro
export const SKINS = {
  padrao: { nome: 'Padrão', nivel: 1 },
  azulejo: { nome: 'Cobalto', nivel: 2, c: [0x2c4a6e, 0x23384f, 0x15191e, 0x9aa4ad], luz: 0x7dbcff },
  poente: { nome: 'Deserto', nivel: 3, c: [0x9a8159, 0x7d6a4c, 0x2a2620, 0xb5a68a], luz: 0xffa03a },
  selva: { nome: 'Mata fechada', nivel: 4, c: [0x4d5a38, 0x39432c, 0x1c2018, 0x8d9184], tipo: 'camuflagem', e: [0x55663a, 0x2c3822, 0x8d7f55], luz: 0xffc27a },
  bandeirinha: { nome: 'Rubra', nivel: 5, c: [0x7a1d1a, 0x26282b, 0x121314, 0x9a9ea2], luz: 0xff5f6a },
  pintada: { nome: 'Pintada', nivel: 6, c: [0xc98a34, 0x2a221a, 0x15120e, 0xd9b36a], tipo: 'pintada', e: [0x9a6c30, 0x17100a, 0x5e3a14], luz: 0xffb03a },
  calcadao: { nome: 'Calçadão', nivel: 7, c: [0xe8e6de, 0x24262a, 0x141517, 0xc9ccd0], tipo: 'calcadao', e: [0xa9a498, 0x17181b, 0], luz: 0xffffff },
  ouro: { nome: 'Ouro velho', nivel: 8, c: [0xa9803a, 0x2a2622, 0x17140f, 0xd6b566], luz: 0xffe9a0 },
  grafite: { nome: 'Grafite', nivel: 9, c: [0x2b2c33, 0x2b2c33, 0x141417, 0xd0d2d6], tipo: 'grafite', e: [0x34475f, 0x6f3140, 0x3a5a47], luz: 0xff6ad0 },
  neon: { nome: 'Neon DRN', nivel: 10, c: [0x111814, 0x0c110e, 0x090b0a, 0x36e566], tipo: 'circuito', e: [0x101a14, 0x1c3324, 0x36e566], luz: 0x4dff80, eco: 'eletrico' },
  chama: { nome: 'Queimada', nivel: 12, c: [0x2a1512, 0x1c1210, 0x100c0b, 0xe08a3a], tipo: 'chama', e: [0x1d1110, 0xc2301a, 0xffa22e], luz: 0xff7a2a, eco: 'fogo' },
  magma: { nome: 'Magma', nivel: 14, c: [0x241c1c, 0x1a1516, 0x0d0b0b, 0x8a6a5c], tipo: 'magma', e: [0x1b1414, 0x3a2824, 0xff4a12], luz: 0xff5a1a, eco: 'fogo' },
  aurora: { nome: 'Aurora', nivel: 16, c: [0xc9d6e8, 0x8fa2c4, 0x2a2f42, 0xf0f4ff], tipo: 'aurora', e: [0xdfe8ff, 0, 0], luz: 0x9ae0ff, eco: 'cristal' },
  cosmo: { nome: 'Cosmo', nivel: 20, c: [0x15122c, 0x0e0c1f, 0x08070f, 0xb9a6ff], tipo: 'cosmo', e: [0x0a0820, 0x4a1f9a, 0x3fc4ff], luz: 0xb48cff, eco: 'cristal' },
};
// trajes dos agentes: sem "uni", vale a cor original de cada um
export const TRAJES = {
  padrao: { nome: 'Original', nivel: 1 },
  noturno: { nome: 'Noturno', nivel: 2, uni: { placa: 0x59636e, pano: 0x20252c, escuro: 0x101317 } },
  mata: { nome: 'Mata', nivel: 4, uni: { placa: 0x7d8558, pano: 0x4d5636, escuro: 0x1d2118 }, tipo: 'camuflagem', e: [0x66753f, 0x333f26, 0xa39365] },
  deserto: { nome: 'Deserto', nivel: 5, uni: { placa: 0x8d7c5c, pano: 0x665a45, escuro: 0x221e18 }, tipo: 'camuflagem', e: [0x8c7a58, 0x5e503a, 0xa89a7c] },
  urbano: { nome: 'Urbano', nivel: 6, uni: { placa: 0x6a6f72, pano: 0x3f4447, escuro: 0x151719 }, tipo: 'camuflagem', e: [0x63686b, 0x2e3234, 0x8b9092] },
  calcadao: { nome: 'Calçadão', nivel: 7, uni: { placa: 0xe6e3da, pano: 0x2a2c30, escuro: 0x141518 }, tipo: 'calcadao', e: [0xe9e6dc, 0x1b1c20, 0] },
  drn: { nome: 'DRN', nivel: 8, uni: { placa: 0x26332b, pano: 0x18211b, escuro: 0x0a0d0b }, tipo: 'circuito', e: [0x141d17, 0x22402c, 0x36e566] },
  magma: { nome: 'Magma', nivel: 12, uni: { placa: 0x3a2c2a, pano: 0x241a1a, escuro: 0x100c0c }, tipo: 'magma', e: [0x221817, 0x4a312b, 0xff4a12] },
  cosmo: { nome: 'Cosmo', nivel: 16, uni: { placa: 0x3a2f78, pano: 0x1a1638, escuro: 0x0b0a16 }, tipo: 'cosmo', e: [0x120e33, 0x5a28b0, 0x4fd0ff] },
};
export const comTraje = (a, id) => { const t = TRAJES[id]; return t?.uni ? { ...a, uni: t.uni, traje: t } : a; };
export const PATENTES = [['Areia', 0], ['Concha', 100], ['Coral', 220], ['Pérola', 360], ['Farol', 520], ['Lenda', 720]];
