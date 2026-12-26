// Regras do treino: o que é permitido para cada pessoa, montagem da semana e das sessões.
const Dias = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const Objetivos = { emagrecer: 'Emagrecer', condicao: 'Ter mais fôlego', forca: 'Ganhar força', saude: 'Me sentir melhor' };
const Regioes = { joelho: 'Joelho', costas: 'Costas', ombro: 'Ombro', punho: 'Punho' };
const Focos = {
  corpo: { n: 'Corpo todo', s: ['pernas', 'empurra', 'puxa', 'core', 'cardio', 'pernas', 'empurra', 'puxa'] },
  cardio: { n: 'Cardio', s: ['cardio', 'pernas', 'cardio', 'core', 'cardio', 'cardio'] },
  inferior: { n: 'Pernas e abdômen', s: ['pernas', 'pernas', 'core', 'pernas', 'core', 'pernas'] },
  superior: { n: 'Braços, peito e costas', s: ['empurra', 'puxa', 'empurra', 'puxa', 'core', 'puxa', 'empurra'] },
  caminhada: { n: 'Caminhada', s: [] }
};
const Rodizio = {
  emagrecer: ['corpo', 'cardio', 'corpo', 'caminhada', 'corpo', 'cardio', 'caminhada'],
  condicao: ['cardio', 'corpo', 'caminhada', 'cardio', 'corpo', 'cardio', 'caminhada'],
  forca: ['corpo', 'superior', 'inferior', 'corpo', 'caminhada', 'superior', 'inferior'],
  saude: ['corpo', 'caminhada', 'corpo', 'cardio', 'caminhada', 'corpo', 'caminhada']
};

const Plano = (() => {
  const imc = (kg, cm) => kg / (cm / 100) ** 2;
  const nivelDe = p => p.risco ? 1 : p.nivel;
  // Impacto só para quem não tem risco, dor no joelho nem IMC de 30 ou mais.
  const semImpacto = p => !!(p.risco || p.leve || p.nivel < 2 || p.limites.includes('joelho') || imc(p.peso, p.altura) >= 30);

  function pode(id, p) {
    const e = Ex[id];
    return e.nv <= nivelDe(p) && !(e.imp && semImpacto(p)) && !(e.ch && p.semChao)
      && !e.ev.some(r => p.limites.includes(r))
      && (e.eq === 'nada' || p.equip.includes(e.eq));
  }
  function motivo(id, p) {
    const e = Ex[id], r = e.ev.filter(x => p.limites.includes(x));
    if (r.length) return 'Exige ' + r.map(x => Regioes[x].toLowerCase()).join(' e ') + ', que você marcou como sensível.';
    if (e.imp && semImpacto(p)) return 'Tem impacto, e seu plano está sem saltos.';
    if (e.ch && p.semChao) return 'É feito no chão, que você preferiu evitar.';
    if (e.nv > nivelDe(p)) return 'Está acima do seu nível atual.';
    if (e.eq !== 'nada' && !p.equip.includes(e.eq)) return 'Precisa de: ' + Equip[e.eq].toLowerCase() + '.';
    return '';
  }

  function sorteio(sem) { // mulberry32: mesmo dia, mesmo treino
    let a = sem >>> 0;
    return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  const semente = s => { let h = 7; for (const c of String(s)) h = Math.imul(h, 31) + c.charCodeAt(0) | 0; return h; };
  function embaralha(l, r) { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }

  const opcoes = (g, p) => Object.keys(Ex).filter(id => Ex[id].g === g && pode(id, p));
  const trocas = (id, p, fora = []) => opcoes(Ex[id].g, p).filter(x => x !== id && !fora.includes(x));
  // Troca o que a pessoa não pode fazer por algo do mesmo grupo; se não houver, retira.
  function adapta(ids, p) {
    const out = [];
    for (const id of ids) {
      if (!Ex[id]) continue;
      if (pode(id, p)) { out.push(id); continue; }
      const t = trocas(id, p, [...out, ...ids]);
      if (t.length) out.push(t.sort((a, b) => Ex[b].nv - Ex[a].nv)[0]);
    }
    return out;
  }

  // Quatro semanas por ciclo: três subindo, uma mais leve.
  function dose(p, semana = 0) {
    const n = nivelDe(p), c = semana % 4, aj = Math.max(-3, Math.min(6, p.ajuste || 0)), forca = p.objetivo === 'forca';
    const leve = c === 3, sobe = leve ? 0 : c;
    return {
      reps: Math.max(5, [8, 10, 12][n - 1] + sobe + aj),
      seg: Math.max(15, [25, 35, 40][n - 1] + sobe * 5 + aj * 3),
      desc: (forca ? [60, 60, 75] : [45, 35, 25])[n - 1],
      series: Math.max(2, (forca ? 3 : 2) + (n > 1 && !forca ? 1 : 0) - (leve ? 1 : 0)), leve
    };
  }
  const segDe = i => (i.reps ? i.reps * 3.5 : i.seg) * (i.lados ? 2 : 1) + (i.lados ? 5 : 0);

  const item = (id, d, bloco) => { const e = Ex[id]; return { id, bloco, lados: e.lados, ...(e.m === 'r' ? { reps: d.reps } : { seg: e.longo ? 180 : d.seg }) }; };

  // ids -> passos do player. circuito: uma volta por todos; senão, séries seguidas.
  function passos({ aquece = [], ids, alonga = [], d, series, circuito }) {
    const s = [];
    aquece.forEach(id => s.push({ ...item(id, d, 'Aquecimento'), reps: undefined, seg: 35, lados: 0, desc: 5 }));
    const fila = [];
    if (circuito) for (let r = 1; r <= series; r++) ids.forEach(id => fila.push([id, r]));
    else ids.forEach(id => { for (let r = 1; r <= series; r++) fila.push([id, r]); });
    fila.forEach(([id, r]) => {
      if (Ex[id].longo && r > 1) return;
      s.push({ ...item(id, d, circuito ? `Volta ${r} de ${series}` : `Série ${r} de ${series}`), desc: d.desc });
    });
    alonga.forEach(id => s.push({ ...item(id, d, 'Alongamento'), seg: 30, lados: Ex[id].lados, desc: 5 }));
    if (s.length) s[s.length - 1].desc = 0;
    return s;
  }
  const minutos = s => Math.max(1, Math.round(s.reduce((t, i) => t + segDe(i) + i.desc, 0) / 60));
  // MET × 3,5 × kg ÷ 200 por minuto; descanso conta como 1,8 MET.
  const kcalPasso = (met, seg, kg) => met * 3.5 * kg / 200 * seg / 60;
  const kcal = (s, kg) => Math.round(s.reduce((t, i) => t + kcalPasso(i.met || Ex[i.id].met, segDe(i), kg) + kcalPasso(1.8, i.desc, kg), 0));

  function sessao(p, foco, chave, semana = 0, min = p.minutos) {
    if (foco === 'caminhada') return caminhada(p, Math.min(semana, 7), min);
    const r = sorteio(semente(chave)), d = dose(p, semana);
    const n = min <= 12 ? 1 : 2;
    const aquece = embaralha(opcoes('aquece', p), r).slice(0, min <= 12 ? 2 : 3), alonga = embaralha(opcoes('alonga', p), r).slice(0, n);
    const forca = p.objetivo === 'forca', filas = {}, ids = [];
    const alvo = min * 60 - passos({ aquece, ids: [], alonga, d, series: 1 }).reduce((t, i) => t + segDe(i) + i.desc, 0);
    let series = min <= 12 ? 1 : d.series, tempo = 0;
    const slots = Focos[foco].s;
    for (let k = 0; k < 24 && ids.length < 9; k++) {
      // Se o foco tem poucas opções para a pessoa, completa com o resto do corpo.
      const g = k < slots.length * 2 ? slots[k % slots.length] : ['pernas', 'cardio', 'core'][k % 3];
      // Prefere os exercícios do nível da pessoa e o equipamento que ela tem.
      filas[g] ||= embaralha(opcoes(g, p), r).sort((a, b) => nota(b) - nota(a));
      const id = filas[g].find(x => !ids.includes(x));
      if (!id) continue;
      const c = (segDe(item(id, d)) + d.desc) * (Ex[id].longo ? 1 : series);
      if (ids.length >= 3 && tempo + c > alvo * 1.06) break;
      ids.push(id); tempo += c;
    }
    function nota(id) { const e = Ex[id]; return (e.nv === nivelDe(p) ? 1.2 : 0) + (e.eq !== 'nada' ? 1.3 : 0) + semente(id + chave) % 100 / 60; }
    while (series < 5 && tempo + tempo / series <= alvo * 1.06) { tempo += tempo / series; series++; }
    const s = passos({ aquece, ids, alonga, d, series, circuito: !forca });
    return { nome: Focos[foco].n, foco, ids, passos: s, min: minutos(s), series, leve: d.leve };
  }

  // Programa de 8 semanas: o trecho forte cresce e o leve encolhe.
  const Etapas = [[1, 2], [1, 1.5], [1.5, 1.5], [2, 1.5], [2, 1], [3, 1], [4, 1], [5, 1]];
  function caminhada(p, sem, min = 25) {
    const [f, l] = Etapas[sem], ini = min <= 12 ? 2 : 4, n = Math.max(2, Math.round((min - ini - 2) / (f + l))), s = [];
    const a = (nome, m, met, dica) => s.push({ id: 'marcha', nome, seg: Math.round(m * 60), met, bloco: 'Caminhada', desc: 0, dica });
    a('Caminhe devagar', ini, 2.8, 'Solte os ombros e ache um passo confortável.');
    for (let i = 0; i < n; i++) {
      a('Passo firme', f, p.risco ? 3.5 : 4.5, p.risco ? 'Respiração tranquila, conversa fácil.' : 'Dá para falar, mas não para cantar.');
      a('Passo leve', l, 3, 'Recupere o fôlego sem parar.');
    }
    a('Desacelere', 2, 2.5, 'Reduza até a respiração voltar ao normal.');
    return { nome: 'Caminhada', foco: 'caminhada', ids: [], passos: s, min: minutos(s), f, l, n };
  }

  function intervalado(ids, seg, desc, voltas) {
    const s = [];
    for (let r = 1; r <= voltas; r++) ids.forEach(id => s.push({ id, seg, desc, bloco: `Volta ${r} de ${voltas}` }));
    s[s.length - 1].desc = 0;
    return s;
  }

  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const deIso = s => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d, 12); };
  const soma = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
  const domingo = d => soma(d, -d.getDay());
  const semanaDe = (p, d) => Math.max(0, Math.round((domingo(d) - domingo(deIso(p.inicio))) / 6048e5));

  function doDia(p, d) {
    const i = [...p.dias].sort((a, b) => a - b).indexOf(d.getDay());
    if (i < 0) return null;
    const w = semanaDe(p, d), l = Rodizio[p.objetivo];
    const foco = l[i % l.length];
    return sessao(p, foco, `${foco}${d.getDay()}${w}${p.versao || 0}`, w);
  }
  return { imc, pode, motivo, trocas, adapta, dose, passos, sessao, caminhada, intervalado, minutos, kcal, kcalPasso, segDe, doDia, iso, deIso, soma, domingo, semanaDe, semImpacto, Etapas };
})();

const Prontos = [
  { id: 'cinco', n: 'Cinco minutos já contam', t: 'Para o dia sem vontade', ids: ['marcha', 'sentalevanta', 'polisem', 'flexparede'], s: 1, sem: 1, d: 10, seg: 40 },
  { id: 'cadeira', n: 'Treino na cadeira', t: 'Sentado ou com apoio', ids: ['sentamarcha', 'extjoelho', 'sentalevanta', 'joelhosent', 'puxaar', 'panturrilha'], s: 2 },
  { id: 'semimpacto', n: 'Queima sem impacto', t: 'Cardio que poupa os joelhos', ids: ['passolado', 'polisem', 'soco', 'joelhocot', 'marcha', 'chutefrente'], s: 3, d: 20 },
  { id: 'postura', n: 'Costas e postura', t: 'Para quem fica muito sentado', ids: ['puxaar', 'birddog', 'ponte', 'anjo', 'inseto', 'vacuo'], s: 2 },
  { id: 'halteres', n: 'Força com halteres', t: 'Corpo todo com carga', ids: ['terra', 'supinochao', 'remada', 'desenvolve', 'rosca', 'lateral'], s: 3, d: 60 },
  { id: 'gym', n: 'Primeiro dia de academia', t: 'Aparelhos básicos', ids: ['esteira', 'legpress', 'puxada', 'supino', 'remadab', 'bike'], s: 3, d: 60 },
  { id: 'intenso', n: 'Intenso de 15 minutos', t: 'Para quem já treina', ids: ['corrida', 'flexao', 'salto', 'escalador', 'polichinelo', 'prancha'], s: 3, d: 20 },
  { id: 'solta', n: 'Soltar o corpo', t: 'Alongamento para dias de descanso', ids: ['ombros', 'alpeito', 'alcoxa', 'alpant', 'alquad', 'crianca', 'respira'], s: 1, sem: 1, d: 8, seg: 40 }
];
