// node teste.js — confere as regras do treino em todas as combinações de perfil.
const fs = require('fs'), assert = require('assert');
const { Ex, Plano, Prontos, Rodizio, Focos, Figura } = new Function(['figura', 'exercicios', 'plano'].map(f => fs.readFileSync(__dirname + '/' + f + '.js', 'utf8')).join('\n') + ';return{Ex,Plano,Prontos,Rodizio,Focos,Figura}')();
let n = 0, pior = 0;
const lim = ['joelho', 'costas', 'ombro', 'punho'];
for (const objetivo of Object.keys(Rodizio)) for (const nivel of [1, 2, 3]) for (const minutos of [10, 20, 30, 45, 60]) for (let m = 0; m < 16; m++)
  for (const semChao of [false, true]) for (const risco of [false, true]) for (const equip of [[], ['halter'], ['halter', 'academia']]) for (const peso of [65, 120]) {
    const p = { objetivo, nivel, minutos, limites: lim.filter((_, i) => m >> i & 1), semChao, risco, equip, peso, altura: 168, dias: [1, 3, 5], inicio: '2026-12-01', ajuste: 0 };
    for (const foco in Focos) for (const w of [0, 3]) {
      const s = Plano.sessao(p, foco, foco + w, w); n++;
      assert(s.passos.length >= 3, JSON.stringify(p));
      for (const i of s.passos) { assert(Plano.pode(i.id, p), i.id); assert(i.seg > 0 || i.reps > 0); }
      const dif = s.min / minutos; pior = Math.max(pior, dif);
      assert(dif > .6 && dif < 1.45, `${foco} ${s.min}/${minutos} ${JSON.stringify(p)}`);
      if (peso === 120 || risco) assert(s.passos.every(i => !Ex[i.id].imp));
    }
    for (const t of Prontos) assert(Plano.adapta(t.ids, p).every(i => Plano.pode(i, p)));
  }
for (const id in Ex) for (let k = 0; k < 4; k += .25) assert(!/NaN|undefined/.test(Figura.desenha(Ex[id].f, k)), id);
for (const t of Prontos) for (const i of t.ids) assert(Ex[i], i);
assert.equal(Plano.semanaDe({ inicio: '2026-12-30' }, Plano.deIso('2027-01-03')), 1);
assert.equal(Plano.sessao({ objetivo: 'saude', nivel: 1, minutos: 20, limites: [], equip: [], peso: 80, altura: 170 }, 'corpo', 'x').passos[0].id, Plano.sessao({ objetivo: 'saude', nivel: 1, minutos: 20, limites: [], equip: [], peso: 80, altura: 170 }, 'corpo', 'x').passos[0].id);
console.log(`ok: ${n} sessões, ${Object.keys(Ex).length} exercícios, maior estouro de tempo ${pior.toFixed(2)}x`);
