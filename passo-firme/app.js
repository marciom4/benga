const App = (() => {
  const $ = s => document.querySelector(s), tela = $('#tela'), dlg = $('#dlg');
  const num = (v, c = 0) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
  const kg = v => num(v, v % 1 ? 1 : 0) + ' kg';
  const hoje = () => new Date(), Hj = () => Plano.iso(hoje());
  const perfil = () => Dados.pega('perfil');
  const dataTxt = (s, o = { day: 'numeric', month: 'short' }) => Plano.deIso(s).toLocaleDateString('pt-BR', o).replace('.', '');
  const Semana = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const Abas = { hoje: 'Hoje', treinos: 'Treinos', exercicios: 'Exercícios', progresso: 'Progresso', perfil: 'Perfil' };
  let filtro = { g: '', q: '', eu: true }, mes = null, etapa = 0, criando = null;
  let rasc; try { rasc = JSON.parse(Dados.ls.le('passofirme.rasc')) || {}; } catch { rasc = {}; }

  const Dicas = [
    ['Comece pequeno', 'Dez minutos feitos valem mais que uma hora planejada.'],
    ['Suba uma escada', 'Um lance por dia já soma na semana. Use o corrimão se precisar.'],
    ['Olhe além da balança', 'Fôlego, sono e roupa mais folgada também mostram progresso.'],
    ['Metade do prato', 'Encha metade do prato com verduras e legumes antes de servir o resto.'],
    ['Deixe a roupa à vista', 'Separar o tênis na noite anterior tira uma desculpa do caminho.'],
    ['Teste da conversa', 'Em ritmo moderado você consegue falar frases, mas não cantar.'],
    ['Durma bem', 'Dormir pouco costuma aumentar a fome no dia seguinte. Proteja seu horário.'],
    ['Pese-se na mesma hora', 'O peso oscila 1 a 2 kg por dia. Olhe a linha, não o número isolado.'],
    ['Dor não é meta', 'Músculo cansado é normal. Dor aguda ou na articulação é sinal de parar.'],
    ['Água por perto', 'Uma garrafa na mesa ajuda mais do que tentar lembrar.'],
    ['Levante a cada hora', 'Dois minutos em pé quebram o tempo parado.'],
    ['Falhou um dia?', 'Faça o próximo. Um treino perdido não apaga os outros.'],
    ['Força também emagrece', 'Exercício de força ajuda a manter o músculo enquanto você perde peso.'],
    ['Coma devagar', 'O corpo leva cerca de 20 minutos para avisar que está satisfeito.']
  ];

  // ---------- cálculos
  const sessoes = () => Dados.lista('s').sort((a, b) => b.id.localeCompare(a.id));
  const dias = () => Dados.lista('d').sort((a, b) => a.id.localeCompare(b.id));
  const dia = (d = Hj()) => Dados.pega('d-' + d) || { k: 'd' };
  const poeDia = (o, d = Hj()) => Dados.poe('d-' + d, { ...dia(d), ...o });
  const pesos = () => dias().filter(d => d.peso).map(d => ({ dia: d.id.slice(2), v: d.peso }));
  function resumo() {
    const s = sessoes(), sem = new Set(s.map(x => Plano.iso(Plano.domingo(Plano.deIso(x.dia)))));
    let seq = 0, d = Plano.domingo(hoje());
    if (!sem.has(Plano.iso(d))) d = Plano.soma(d, -7); // a semana atual ainda pode ser salva
    while (sem.has(Plano.iso(d))) { seq++; d = Plano.soma(d, -7); }
    const ps = pesos(), p = perfil();
    return { n: s.length, min: Math.round(s.reduce((t, x) => t + x.seg, 0) / 60), kcal: s.reduce((t, x) => t + x.kcal, 0), seq, perda: ps.length ? p.pesoIni - ps[ps.length - 1].v : 0, cam: s.filter(x => x.foco === 'caminhada').length, agua: dias().filter(x => x.agua >= 8).length, cedo: s.some(x => new Date(+x.id.slice(2)).getHours() < 8) };
  }
  const Conquistas = [
    ['Primeiro passo', 'Conclua 1 treino', r => r.n / 1], ['Pegou o jeito', 'Conclua 5 treinos', r => r.n / 5], ['Virou rotina', 'Conclua 20 treinos', r => r.n / 20], ['Cinquenta', 'Conclua 50 treinos', r => r.n / 50],
    ['Mês firme', '4 semanas seguidas com treino', r => r.seq / 4], ['Trimestre firme', '12 semanas seguidas', r => r.seq / 12],
    ['Duas horas', '120 minutos no total', r => r.min / 120], ['Dez horas', '600 minutos no total', r => r.min / 600],
    ['Pé na estrada', '8 caminhadas', r => r.cam / 8], ['Hidratado', '7 dias com 8 copos', r => r.agua / 7], ['Madrugou', 'Um treino antes das 8h', r => +r.cedo], ['Metade da semana', '3 treinos em uma semana', () => Math.max(0, ...Object.values(porSemana())) / 3]
  ];
  function porSemana() { const o = {}; for (const s of sessoes()) { const k = Plano.iso(Plano.domingo(Plano.deIso(s.dia))); o[k] = (o[k] || 0) + 1; } return o; }

  const sessaoDe = ref => {
    const p = perfil(), [t, v] = ref.split(':');
    if (t === 'dia') return { ...Plano.doDia(p, Plano.deIso(v)), ref };
    if (t === 'pronto') {
      const x = Prontos.find(y => y.id === v), ids = Plano.adapta(x.ids, p), d = { ...Plano.dose(p, 0) };
      if (x.d) d.desc = x.d; if (x.seg) d.seg = x.seg;
      const s = Plano.passos({ aquece: x.sem ? [] : ['marcha', 'bracos'], ids, alonga: x.sem ? [] : ['respira'], d, series: x.s, circuito: x.d !== 60 });
      return { nome: x.n, ids, passos: s, min: Plano.minutos(s), ref, foco: x.id };
    }
    if (t === 'meu') { const c = Dados.pega(v), ids = c.ids.filter(i => Ex[i]), s = Plano.intervalado(ids, c.seg, c.desc, c.voltas); return { nome: c.nome, ids, passos: s, min: Plano.minutos(s), ref, foco: 'meu' }; }
    if (t === 'cam') { const s = Plano.caminhada(p, +v, p.minutos); return { ...s, nome: `Caminhada, semana ${+v + 1}`, ref }; }
  };

  // ---------- telas
  const T = {};
  T.hoje = () => {
    const p = perfil(), d = hoje(), s = Plano.doDia(p, d), pend = Player.pendente(), h = Hj(), di = dia();
    const feito = sessoes().filter(x => x.dia === h), ok = feito.length > 0;
    const hora = d.getHours(), oi = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
    const dom = Plano.domingo(d), tr = new Set(sessoes().map(x => x.dia));
    const prox = [1, 2, 3, 4, 5, 6, 7].map(n => Plano.soma(d, n)).find(x => p.dias.includes(x.getDay()));
    const fig = ok ? 'respira' : s ? (s.ids[0] || 'esteira') : 'alpeito', dica = Dicas[(Math.floor(d / 864e5) + (filtro.dica || 0)) % Dicas.length];
    return `<section class="heroi"><div class="tx"><p>${oi}${p.nome ? ', ' + esc(p.nome) : ''}</p>
      ${pend ? `<h1>Seu treino ficou na metade</h1><p class="lead">${esc(pend.nome)}, passo ${pend.i + 1} de ${pend.passos.length}.</p><div class="acoes"><button class="bt gr" data-a="retoma">Continuar treino</button><button class="bt li" data-a="descarta">Descartar</button></div>`
        : ok ? `<h1>Feito por hoje</h1><p class="lead">${Math.round(feito.reduce((t, x) => t + x.seg, 0) / 60)} minutos de movimento. ${prox ? `O próximo treino é ${Semana[prox.getDay()]}.` : ''}</p><div class="acoes"><button class="bt gr" data-a="ver" data-v="pronto:solta">Soltar o corpo</button></div>`
          : s ? `<h1>${s.nome}</h1><p class="lead">${s.min} minutos${s.ids.length ? `, ${s.ids.length} exercícios` : `, ${s.n} trechos em passo firme`}. ${s.leve ? 'Semana mais leve, para o corpo se recuperar.' : `Semana ${Plano.semanaDe(p, d) + 1} do seu plano.`}</p><div class="acoes"><button class="bt gr" data-a="inicia" data-v="dia:${h}">Começar treino</button><button class="bt li" data-a="ver" data-v="dia:${h}">Ver exercícios</button></div>`
            : `<h1>Dia de descanso</h1><p class="lead">É no descanso que o corpo fica mais forte. ${prox ? `Você volta ${Semana[prox.getDay()]}.` : ''}</p><div class="acoes"><button class="bt gr" data-a="ver" data-v="pronto:solta">Alongar um pouco</button><button class="bt li" data-a="ver" data-v="cam:0">Caminhar leve</button></div>`}
      </div>${Figura.svg(fig, true)}</section>
    <section class="faixa"><div class="semana">${[0, 1, 2, 3, 4, 5, 6].map(i => { const x = Plano.soma(dom, i), k = Plano.iso(x), f = tr.has(k), pl = p.dias.includes(i); return `<button data-a="dia" data-v="${k}" class="${f ? 'ok' : pl ? 'pl' : ''} ${k === h ? 'hj' : ''}" aria-label="${Semana[i]}, ${f ? 'treino feito' : pl ? 'treino previsto' : 'descanso'}"><small>${Dias[i]}</small><b>${f ? ic('ok') : x.getDate()}</b></button>`; }).join('')}</div></section>
    ${!ok && !pend ? `<button class="curto" data-a="ver" data-v="pronto:cinco"><span><b>Dia difícil?</b> Faça só cinco minutos.</span>${ic('prox')}</button>` : ''}
    <section class="duas"><div><h2>Água</h2><div class="agua"><div class="copos" role="img" aria-label="${di.agua || 0} de 8 copos">${Array.from({ length: 8 }, (_, i) => `<i class="${i < (di.agua || 0) ? 'on' : ''}"></i>`).join('')}</div><div class="mm"><button class="ico" data-a="agua" data-v="-1" aria-label="Tirar um copo">${ic('menos')}</button><b>${di.agua || 0} ${di.agua === 1 ? 'copo' : 'copos'}</b><button class="ico" data-a="agua" data-v="1" aria-label="Somar um copo">${ic('mais')}</button></div></div></div>
      <div><h2>Registro do dia</h2><button class="reg" data-a="medida"><span>Peso</span><b>${di.peso ? kg(di.peso) : 'Anotar'}</b></button><button class="reg" data-a="passos"><span>Passos</span><b>${di.passos ? num(di.passos) : 'Anotar'}</b></button><button class="reg" data-a="energia"><span>Energia</span><b>${di.energia ? Energia[di.energia - 1] : 'Anotar'}</b></button></div></section>
    <section class="dica"><div><h2>${dica[0]}</h2><p>${dica[1]}</p></div><button class="bt se" data-a="dica">Outra dica</button></section>`;
  };
  const Energia = ['Sem gás', 'Mais ou menos', 'Bem', 'Com tudo'];

  T.treinos = () => {
    const p = perfil(), d = hoje(), dom = Plano.domingo(d), tr = new Set(sessoes().map(x => x.dia)), meus = Dados.lista('c');
    const cam = Math.min(7, Math.floor(sessoes().filter(x => /^cam:/.test(x.ref) && !x.parcial).length / 3));
    return `<section class="topo"><h1>Treinos</h1><p>${Objetivos[p.objetivo]}, ${p.dias.length} ${p.dias.length > 1 ? 'dias' : 'dia'} por semana, ${p.minutos} minutos.</p></section>
    <section><div class="cab"><h2>Sua semana</h2><button class="bt li" data-a="refaz">Variar exercícios</button></div>
      <div class="lista">${[0, 1, 2, 3, 4, 5, 6].filter(i => p.dias.includes(i)).map(i => { const x = Plano.soma(dom, i), k = Plano.iso(x), s = Plano.doDia(p, x); return `<button class="linha" data-a="ver" data-v="dia:${k}">${Figura.svg(s.ids[0] || 'esteira')}<span><small>${k === Hj() ? 'Hoje' : Semana[i]}</small><b>${s.nome}</b><small>${s.min} min${s.ids.length ? `, ${s.ids.length} exercícios` : ''}</small></span>${tr.has(k) ? `<em class="selo">Feito</em>` : ic('prox')}</button>`; }).join('')}</div></section>
    <section><h2>Prontos para fazer</h2><div class="grade">${Prontos.filter(x => x.ids.filter(i => Plano.pode(i, p)).length * 2 > x.ids.length).map(x => { const s = sessaoDe('pronto:' + x.id); return s.ids.length < 2 ? '' : `<button class="cartao" data-a="ver" data-v="pronto:${x.id}">${Figura.svg(s.ids[Math.min(1, s.ids.length - 1)])}<b>${x.n}</b><small>${x.t}, ${s.min} min</small></button>`; }).join('')}</div></section>
    <section class="campo"><div class="cab"><h2>Da caminhada ao passo firme</h2></div><p>Oito semanas alternando ritmo firme e leve. Faça três vezes por semana e avance quando se sentir bem.</p>
      <div class="etapas">${Plano.Etapas.map(([f, l], i) => `<button data-a="ver" data-v="cam:${i}" class="${i === cam ? 'eu' : i < cam ? 'ok' : ''}"><span>Semana ${i + 1}</span><i><u style="width:${100 * f / (f + l)}%"></u></i><small>${num(f, f % 1 ? 1 : 0)} min firme, ${num(l, l % 1 ? 1 : 0)} leve</small></button>`).join('')}</div></section>
    <section><div class="cab"><h2>Meus treinos</h2><button class="bt se" data-a="cria">Criar treino</button></div>
      ${meus.length ? `<div class="lista">${meus.map(c => `<div class="linha"><button data-a="ver" data-v="meu:${c.id}">${Figura.svg(Ex[c.ids[0]] ? c.ids[0] : 'marcha')}<span><b>${esc(c.nome)}</b><small>${c.ids.length} exercícios, ${c.voltas} ${c.voltas > 1 ? 'voltas' : 'volta'}, ${c.seg}s por ${c.desc}s</small></span></button><button class="ico" data-a="cria" data-v="${c.id}" aria-label="Editar ${esc(c.nome)}">${ic('lapis')}</button></div>`).join('')}</div>` : '<p>Monte o seu com os exercícios que mais gosta e escolha o tempo de cada um.</p>'}</section>`;
  };

  const tira = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const gradeEx = () => {
    const p = perfil(), l = Object.values(Ex).filter(e => (!filtro.g || e.g === filtro.g) && (!filtro.eu || Plano.pode(e.id, p)) && (!filtro.q || tira(e.n + ' ' + Grupos[e.g]).includes(tira(filtro.q))));
    return `<p class="qtd">${l.length} ${l.length === 1 ? 'exercício' : 'exercícios'}</p>` + (l.length ? `<div class="grade ex">${l.map(e => `<button class="cartao" data-a="ex" data-v="${e.id}">${Figura.svg(e.id)}<b>${e.n}</b><small>${Nivel[e.nv]}${e.eq !== 'nada' ? ', ' + Equip[e.eq].toLowerCase() : ''}</small></button>`).join('')}</div>` : `<p>Nada encontrado. ${filtro.eu ? 'Desmarque “Só os indicados para mim” para ver todos.' : 'Tente outra palavra.'}</p>`);
  };
  T.exercicios = () => `<section class="topo"><h1>Exercícios</h1><p>Toque para ver o movimento e o passo a passo.</p></section>
    <section><input id="busca" type="search" placeholder="Buscar exercício" aria-label="Buscar exercício" value="${esc(filtro.q)}">
    <div class="chips rola">${[['', 'Todos'], ...Object.entries(Grupos)].map(([k, n]) => `<button data-a="grupo" data-v="${k}" aria-pressed="${filtro.g === k}">${n}</button>`).join('')}</div>
    <label class="liga"><input type="checkbox" id="soeu" ${filtro.eu ? 'checked' : ''}><span>Só os indicados para mim</span></label><div id="lista-ex">${gradeEx()}</div></section>`;

  T.progresso = () => {
    const r = resumo(), p = perfil(), ps = pesos(), m = mes ||= new Date(hoje().getFullYear(), hoje().getMonth(), 1, 12);
    const s = sessoes(), tr = new Set(s.map(x => x.dia)), fim = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    const sem = Array.from({ length: 8 }, (_, i) => { const a = Plano.soma(Plano.domingo(hoje()), (i - 7) * 7), b = Plano.iso(Plano.soma(a, 6)), k = Plano.iso(a); return { a: k, v: Math.round(s.filter(x => x.dia >= k && x.dia <= b).reduce((t, x) => t + x.seg, 0) / 60) }; });
    const mx = Math.max(60, ...sem.map(x => x.v)), adulto = p.idade >= 18, at = p.peso;
    const cint = dias().filter(d => d.cintura), meta = adulto && p.meta;
    const falta = meta ? Math.max(0, Math.min(1, (p.pesoIni - at) / (p.pesoIni - meta || 1))) : 0;
    return `<section class="topo"><h1>Progresso</h1><p>${r.n ? `${r.n} ${r.n > 1 ? 'treinos' : 'treino'} e ${num(r.min)} minutos de movimento até aqui.` : 'Seu primeiro treino aparece aqui.'}</p></section>
    <section class="nums"><div><b>${r.seq}</b><span>${r.seq === 1 ? 'semana seguida' : 'semanas seguidas'}</span></div><div><b>${sem[7].v}</b><span>min nesta semana</span></div><div><b>${num(r.kcal)}</b><span>kcal gastas, estimativa</span></div></section>
    <section><div class="cab"><h2>Peso</h2><button class="bt se" data-a="medida">Anotar peso</button></div>
      <p class="peso"><b>${kg(at)}</b> ${Math.abs(p.pesoIni - at) >= .1 ? `<span>${kg(Math.abs(p.pesoIni - at))} ${p.pesoIni > at ? 'a menos' : 'a mais'} desde o começo</span>` : '<span>ponto de partida</span>'}</p>
      ${meta && meta < p.pesoIni ? `<div class="barra gde" role="img" aria-label="${Math.round(falta * 100)}% do caminho até a meta"><i style="width:${falta * 100}%"></i></div><p class="ext"><span>${kg(p.pesoIni)}</span><span>meta ${kg(meta)}</span></p>` : ''}
      ${ps.length > 1 ? '<svg id="gpeso" role="img" aria-label="Gráfico do peso ao longo do tempo"></svg>' : '<p>Anote o peso uma vez por semana para ver a linha se formar.</p>'}
      ${ps.length || cint.length ? `<details><summary>Ver anotações</summary><div class="tab">${dias().filter(d => d.peso || d.cintura).reverse().slice(0, 60).map(d => `<div><span>${dataTxt(d.id.slice(2), { day: 'numeric', month: 'short', year: 'numeric' })}</span><b>${d.peso ? kg(d.peso) : ''}</b><span>${d.cintura ? num(d.cintura, d.cintura % 1 ? 1 : 0) + ' cm de cintura' : ''}</span><button class="ico" data-a="tirapeso" data-v="${d.id.slice(2)}" aria-label="Apagar anotação">${ic('lixo')}</button></div>`).join('')}</div></details>` : ''}
      ${adulto ? (() => { const i = Plano.imc(at, p.altura); return `<p class="nota">IMC ${num(i, 1)} (${i < 18.5 ? 'abaixo do peso' : i < 25 ? 'peso adequado' : i < 30 ? 'sobrepeso' : 'obesidade'}, pela tabela da OMS). É só uma referência: não separa músculo de gordura.</p>`; })() : ''}</section>
    <section class="campo"><h2>Minutos por semana</h2><div class="cols">${sem.map((x, i) => `<div><b>${x.v || ''}</b><i style="height:${x.v ? Math.max(3, 100 * x.v / mx) : 1}%" class="${i === 7 ? 'eu' : ''}"></i><small>${dataTxt(x.a, { day: 'numeric', month: 'numeric' })}</small></div>`).join('')}</div><p>A OMS sugere de 150 a 300 minutos moderados por semana para adultos. Some aos poucos; qualquer quantidade ajuda.</p></section>
    <section><div class="cab"><h2>${m.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</h2><span class="mm"><button class="ico" data-a="mes" data-v="-1" aria-label="Mês anterior">${ic('ant')}</button><button class="ico" data-a="mes" data-v="1" aria-label="Próximo mês">${ic('prox')}</button></span></div>
      <div class="cal">${Dias.map(x => `<small>${x}</small>`).join('')}${'<i></i>'.repeat(m.getDay())}${Array.from({ length: fim }, (_, i) => { const k = Plano.iso(new Date(m.getFullYear(), m.getMonth(), i + 1)); return `<button data-a="dia" data-v="${k}" class="${tr.has(k) ? 'ok' : ''} ${k === Hj() ? 'hj' : ''}" aria-label="${i + 1}${tr.has(k) ? ', treinou' : ''}">${i + 1}</button>`; }).join('')}</div></section>
    <section><h2>Conquistas</h2><div class="conq">${Conquistas.map(([n, t, f]) => { const v = Math.max(0, Math.min(1, f(r))); return `<div class="${v >= 1 ? 'ok' : ''}">${ic(v >= 1 ? 'ok' : 'cad')}<b>${n}</b><small>${t}</small><div class="barra"><i style="width:${v * 100}%"></i></div></div>`; }).join('')}</div></section>
    <section><h2>Histórico</h2>${s.length ? `<div class="tab">${s.slice(0, 40).map(x => `<div><span>${dataTxt(x.dia)}</span><b>${esc(x.nome)}</b><span>${Math.max(1, Math.round(x.seg / 60))} min</span><button class="ico" data-a="tirases" data-v="${x.id}" aria-label="Apagar ${esc(x.nome)}">${ic('lixo')}</button></div>`).join('')}</div>` : '<p>Nenhum treino ainda.</p>'}</section>`;
  };
  function grafPeso() {
    const g = $('#gpeso'); if (!g) return;
    const ps = pesos().slice(-60), p = perfil(), W = g.clientWidth, H = 190, meta = p.idade >= 18 && p.meta, vs = ps.map(x => x.v);
    if (!W) return;
    // A meta só entra na escala quando está perto; longe, achataria a linha.
    const perto = meta && Math.abs(meta - vs[vs.length - 1]) <= 12; if (perto) vs.push(meta);
    const a = Math.min(...vs) - 1, b = Math.max(...vs) + 1.5, t0 = +Plano.deIso(ps[0].dia), t1 = +Plano.deIso(ps[ps.length - 1].dia);
    const X = d => 8 + (W - 60) * (Plano.deIso(d) - t0) / (t1 - t0 || 1), Y = v => 12 + (H - 44) * (b - v) / (b - a), u = ps[ps.length - 1];
    g.setAttribute('viewBox', `0 0 ${W} ${H}`); g.style.height = H + 'px';
    g.innerHTML = `${perto ? `<line x1="8" x2="${W - 8}" y1="${Y(meta)}" y2="${Y(meta)}" stroke="var(--fraco)" stroke-dasharray="4 5"/><text x="8" y="${Y(meta) - 6}">meta</text>` : ''}
      <polyline fill="none" stroke="var(--forte)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" points="${ps.map(x => `${X(x.dia)},${Y(x.v)}`).join(' ')}"/>
      ${ps.map(x => `<circle cx="${X(x.dia)}" cy="${Y(x.v)}" r="${x === u ? 6 : 3.5}" fill="var(--forte)"><title>${dataTxt(x.dia)}: ${kg(x.v)}</title></circle>`).join('')}
      <text x="${X(u.dia) + 11}" y="${Y(u.v) + 5}" class="f">${num(u.v, 1)}</text><text x="8" y="${H - 6}">${dataTxt(ps[0].dia)}</text><text x="${W - 52}" y="${H - 6}" text-anchor="middle">${dataTxt(u.dia)}</text>`;
  }

  T.perfil = () => {
    const p = perfil(), l = (n, v, k) => `<button class="reg" data-a="edita" data-v="${k}"><span>${n}</span><b>${esc(v)}</b></button>`;
    return `<section class="topo"><h1>${esc(p.nome || 'Perfil')}</h1><p>O plano se ajusta sozinho quando você muda algo aqui.</p></section>
    <section class="duas"><div><h2>Você</h2>${l('Dados', `${p.idade} anos, ${p.altura} cm`, 'voce')}${l('Objetivo', Objetivos[p.objetivo] + (p.meta && p.idade >= 18 ? `, ${kg(p.meta)}` : ''), 'objetivo')}${l('Saúde', p.risco ? 'Só treinos leves' : p.limites.length ? 'Poupar ' + p.limites.map(x => Regioes[x].toLowerCase()).join(', ') : 'Sem restrições', 'saude')}</div>
      <div><h2>Rotina</h2>${l('Nível', Nivel[p.nivel], 'rotina')}${l('Dias', [...p.dias].sort().map(i => Dias[i]).join(', '), 'rotina')}${l('Duração', p.minutos + ' min', 'rotina')}${l('Equipamento', p.equip.length ? p.equip.map(x => Equip[x]).join(', ') : 'Nenhum', 'rotina')}</div></section>
    <section><h2>Durante o treino</h2><label class="liga"><input type="checkbox" data-pref="som" ${p.pref?.som !== false ? 'checked' : ''}><span>Avisos sonoros</span></label><label class="liga"><input type="checkbox" data-pref="voz" ${p.pref?.voz ? 'checked' : ''}><span>Voz dizendo cada exercício</span></label>
      <div class="cab"><p>Carga do plano: ${p.ajuste > 0 ? `+${p.ajuste}` : p.ajuste || 'padrão'}. Muda conforme você diz se foi fácil ou pesado.</p>${p.ajuste ? '<button class="bt li" data-a="zera">Voltar ao padrão</button>' : ''}</div></section>
    <section class="campo"><h2>Treine com segurança</h2><p>Pare na hora se sentir dor no peito, falta de ar fora do normal, tontura ou palpitação. Se não passar em poucos minutos, ligue 192 (SAMU).</p><p>Este app orienta exercícios gerais e não substitui médico, nutricionista ou profissional de educação física.</p></section>
    <section><h2>Seus dados</h2><p>${Dados.conta ? 'Salvos na sua conta e neste aparelho. Só você vê.' : 'Salvos neste aparelho. Copie um backup antes de trocar de celular ou limpar o navegador.'}</p><div class="acoes"><button class="bt se" data-a="copia">Copiar backup</button><button class="bt se" data-a="restaura">Restaurar backup</button><button class="bt li" data-a="apaga">Apagar tudo</button></div></section>`;
  };

  // ---------- formulários (boas-vindas e edição)
  const op = (tipo, nome, v, txt, on) => `<label class="op"><input type="${tipo}" name="${nome}" value="${v}" ${on ? 'checked' : ''}><span>${txt}</span></label>`;
  const Partes = {
    voce: d => `<h2>Sobre você</h2><p>Usamos para calcular a intensidade certa.</p><label>Como quer ser chamado<input name="nome" id="f-nome" maxlength="30" autocomplete="given-name" value="${esc(d.nome || '')}"></label>
      <div class="tres"><label>Idade<input name="idade" id="f-idade" type="number" inputmode="numeric" min="13" max="100" required value="${d.idade || ''}"></label><label>Altura (cm)<input name="altura" id="f-altura" type="number" inputmode="numeric" min="120" max="230" required value="${d.altura || ''}"></label><label>Peso (kg)<input name="peso" id="f-peso" type="text" inputmode="decimal" required value="${d.peso ? String(d.peso).replace('.', ',') : ''}"></label></div>`,
    objetivo: d => { const min = Math.ceil(18.5 * (d.altura / 100) ** 2); return `<h2>O que você quer?</h2><div class="ops">${Object.entries(Objetivos).map(([k, n]) => op('radio', 'objetivo', k, n, (d.objetivo || 'emagrecer') === k)).join('')}</div>
      ${d.idade >= 18 ? `<label>Meta de peso em kg, se quiser<input name="meta" id="f-meta" type="text" inputmode="decimal" value="${d.meta ? String(d.meta).replace('.', ',') : ''}"></label><p class="nota">${Plano.imc(d.peso, d.altura) >= 25 ? `Um bom primeiro alvo é ${kg(Math.round(d.peso * .95))}: perder cerca de 5% já costuma melhorar pressão e glicose.` : `Para sua altura, a meta mínima é ${min} kg.`} Perder até 0,5 a 1 kg por semana é um ritmo seguro.</p>` : '<p class="nota">Enquanto o corpo está crescendo, o foco aqui é se movimentar, sem meta de peso. Mostre o plano a um responsável.</p>'}`; },
    saude: d => `<h2>Sua saúde</h2><p>Marque o que valer para você.</p><div class="ops um">${Object.entries(Sinais).map(([k, n]) => op('checkbox', 'sinais', k, n, d.sinais?.includes(k))).join('')}</div>
      <div id="alerta" class="alerta" ${d.sinais?.length ? '' : 'hidden'}><p>Converse com um médico antes de começar. Até lá, seu plano terá só exercícios leves.</p><label class="liga"><input type="checkbox" name="liberado" ${d.liberado ? 'checked' : ''}><span>Já tenho liberação médica</span></label></div>
      <h3>Alguma parte do corpo dói ou precisa ser poupada?</h3><div class="ops">${Object.entries(Regioes).map(([k, n]) => op('checkbox', 'limites', k, n, d.limites?.includes(k))).join('')}</div>
      <label class="liga"><input type="checkbox" name="semChao" ${d.semChao ? 'checked' : ''}><span>Prefiro não deitar nem ajoelhar no chão</span></label>`,
    rotina: d => `<h2>Sua rotina</h2><h3>Como está hoje</h3><div class="ops um">${op('radio', 'nivel', 1, 'Parado ou voltando agora', (d.nivel || 1) == 1)}${op('radio', 'nivel', 2, 'Me mexo de vez em quando', d.nivel == 2)}${op('radio', 'nivel', 3, 'Treino toda semana', d.nivel == 3)}</div>
      <h3>Dias de treino</h3><div class="ops sete">${Dias.map((n, i) => op('checkbox', 'dias', i, n, (d.dias || [1, 3, 5]).includes(i))).join('')}</div>
      <h3>Minutos por treino</h3><div class="ops sete">${[10, 20, 30, 45, 60].map(n => op('radio', 'minutos', n, n, (d.minutos || 20) == n)).join('')}</div>
      <h3>O que você tem</h3><div class="ops">${op('checkbox', 'equip', 'halter', 'Halteres', d.equip?.includes('halter'))}${op('checkbox', 'equip', 'academia', 'Academia', d.equip?.includes('academia'))}</div>`
  };
  const Sinais = { peito: 'Problema no coração ou dor no peito', tontura: 'Tontura ou desmaio com esforço', pressao: 'Pressão alta ou diabetes sem controle', gestante: 'Gravidez ou parto recente', cirurgia: 'Cirurgia ou lesão recente' };
  const Ordem = ['voce', 'objetivo', 'saude', 'rotina'];
  const dec = v => parseFloat(String(v).replace(',', '.'));
  function le(form, parte, d) {
    const f = new FormData(form), r = { ...d };
    if (parte === 'voce') { r.nome = (f.get('nome') || '').trim(); r.idade = +f.get('idade') || ''; r.altura = +f.get('altura') || ''; r.peso = dec(f.get('peso')) || ''; }
    if (parte === 'objetivo') { r.objetivo = f.get('objetivo'); r.meta = f.get('meta') ? dec(f.get('meta')) : null; }
    if (parte === 'saude') { r.sinais = f.getAll('sinais'); r.liberado = f.has('liberado') && r.sinais.length > 0; r.limites = f.getAll('limites'); r.semChao = f.has('semChao'); }
    if (parte === 'rotina') { r.nivel = +f.get('nivel'); r.dias = f.getAll('dias').map(Number); r.minutos = +f.get('minutos'); r.equip = f.getAll('equip'); }
    return r;
  }
  function erroDe(parte, d) {
    if (parte === 'voce') { if (!(d.idade >= 13 && d.idade <= 100)) return 'Informe uma idade entre 13 e 100 anos.'; if (!(d.altura >= 120 && d.altura <= 230)) return 'Informe a altura em centímetros, como 168.'; if (!(d.peso >= 30 && d.peso <= 350)) return 'Informe o peso em quilos, como 92,5.'; }
    if (parte === 'objetivo' && d.idade >= 18) {
      const min = 18.5 * (d.altura / 100) ** 2;
      if (d.meta != null && !(d.meta >= 30 && d.meta <= 350)) return 'Informe a meta em quilos ou deixe em branco.';
      if (d.meta && d.meta < min) return `Para sua altura, a meta saudável começa em ${Math.ceil(min)} kg.`;
      if (d.objetivo === 'emagrecer' && Plano.imc(d.peso, d.altura) < 18.5) return 'Seu peso já está abaixo do recomendado para a altura. Escolha outro objetivo e, se puder, fale com um profissional de saúde.';
    }
    if (parte === 'rotina' && !d.dias.length) return 'Escolha pelo menos um dia.';
    return '';
  }
  const fecho = d => ({ ...d, k: 'perfil', risco: !!(d.sinais?.length && !d.liberado), leve: !!d.sinais?.length, meta: d.idade >= 18 ? d.meta : null });

  function boasVindas() {
    if (Dados.buscando) return `<section class="heroi so"><div class="tx"><h1>Passo Firme</h1><p class="lead">Buscando seus treinos…</p></div>${Figura.svg('marcha', true)}</section>`;
    if (!etapa) return `<section class="heroi so"><div class="tx"><h1>Passo Firme</h1><p class="lead">Treinos do seu tamanho, para quem está começando, quer perder peso ou só quer treinar. Sem julgamento e no seu ritmo.</p><div class="acoes"><button class="bt gr" data-a="etapa" data-v="1">Montar meu plano</button><button class="bt li" data-a="restaura">Já tenho um backup</button></div></div>${Figura.svg('polisem', true)}</section>`;
    const k = Ordem[etapa - 1];
    return `<section class="wiz"><div class="trilha" role="img" aria-label="Etapa ${etapa} de 4">${Ordem.map((_, i) => `<i class="${i < etapa ? 'ok' : ''}"></i>`).join('')}</div><form id="wiz" novalidate>${Partes[k](rasc)}<p class="erro" role="alert"></p><div class="acoes"><button class="bt gr">${etapa === 4 ? 'Criar meu plano' : 'Continuar'}</button><button type="button" class="bt li" data-a="etapa" data-v="${etapa - 1}">Voltar</button></div></form></section>`;
  }

  // ---------- diálogos
  function dialogo(h) { dlg.innerHTML = `<button class="ico fx" data-a="fecha" aria-label="Fechar">${ic('x')}</button>${h}`; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
  const fechaDialogo = () => dlg.open && dlg.close();
  let tAviso; function aviso(t) { const a = $('#aviso'); a.textContent = t; a.className = 'on'; clearTimeout(tAviso); tAviso = setTimeout(() => a.className = '', 3200); }

  function ver(ref) {
    const p = perfil(), s = sessaoDe(ref), un = []; let b = '';
    // Resume as voltas repetidas em uma linha por exercício.
    const vis = new Set();
    for (const x of s.passos) { const g = /^(Volta|Série)/.test(x.bloco) ? 'Treino' : x.bloco, c = g + x.id + (x.nome || '') + (x.nome ? x.seg : ''); if (vis.has(c)) continue; vis.add(c); un.push([g, x]); }
    const v = Math.max(1, ...s.passos.map(x => +(x.bloco.match(/de (\d+)/)?.[1] || 1))), circ = s.passos.some(x => /^Volta/.test(x.bloco));
    dialogo(`<h2>${esc(s.nome)}</h2><p>${s.min} min, cerca de ${Plano.kcal(s.passos, p.peso)} kcal${s.n ? `, repita ${s.n} vezes o firme e o leve` : ''}</p>
      <button class="bt gr" data-a="inicia" data-v="${esc(ref)}">Começar</button>
      ${un.map(([g, x]) => `${g !== b ? `<h3>${b = g, g === 'Treino' && v > 1 ? `${v} ${circ ? 'voltas' : 'séries'}` : g}</h3>` : ''}<button class="linha" data-a="ex" data-v="${x.id}" data-de="${esc(ref)}">${Figura.svg(x.id)}<span><b>${esc(x.nome || Ex[x.id].n)}</b><small>${Player.quanto(x)}</small></span></button>`).join('')}`);
  }
  function verEx(id, de) {
    const e = Ex[id], p = perfil(), m = Plano.motivo(id, p), t = Plano.trocas(id, p).slice(0, 3);
    dialogo(`<div class="palco">${Figura.svg(id, true)}</div><h2>${e.n}</h2><p>${Grupos[e.g]}. ${Nivel[e.nv]}. ${e.eq === 'nada' ? 'Sem equipamento' : Equip[e.eq]}${e.lados ? '. Faça os dois lados' : ''}.</p>
      ${m ? `<p class="alerta">${m}</p>` : ''}<ol class="passos">${e.p.map(x => `<li>${x}</li>`).join('')}</ol><p class="cuida">${e.c}</p>
      ${m ? '' : `<button class="bt" data-a="so" data-v="${id}">Praticar agora</button>`}${de ? `<button class="bt li" data-a="ver" data-v="${esc(de)}">Voltar ao treino</button>` : ''}
      ${t.length ? `<h3>Parecidos</h3>${t.map(x => `<button class="linha" data-a="ex" data-v="${x}">${Figura.svg(x)}<span><b>${Ex[x].n}</b><small>${Nivel[Ex[x].nv]}</small></span></button>`).join('')}` : ''}`);
  }
  function fim(id) {
    const s = Dados.pega(id), r = resumo(); pinta();
    dialogo(`<div class="palco">${Figura.svg('polisem', true)}</div><h2>${s.parcial ? 'Valeu cada minuto' : 'Treino concluído'}</h2>
      <div class="nums"><div><b>${Math.max(1, Math.round(s.seg / 60))}</b><span>minutos</span></div><div><b>${s.kcal}</b><span>kcal, estimativa</span></div><div><b>${r.n}</b><span>${r.n > 1 ? 'treinos' : 'treino'} no total</span></div></div>
      <h3>Como foi?</h3><div class="ops">${[['facil', 'Fácil'], ['bom', 'Na medida'], ['pesado', 'Pesado'], ['dor', 'Senti dor']].map(([k, n]) => `<button class="bt se" data-a="foi" data-v="${k}" data-id="${id}">${n}</button>`).join('')}</div>`);
  }
  function editor(id) {
    if (!criando || (id && criando.id !== id)) criando = id ? { ...Dados.pega(id), id, ids: [...Dados.pega(id).ids] } : { k: 'c', nome: '', ids: [], seg: 40, desc: 20, voltas: 3 };
    const c = criando, p = perfil(), n = c.ids.length, tot = n ? Plano.minutos(Plano.intervalado(c.ids, c.seg, c.desc, c.voltas)) : 0;
    const topo = dlg.scrollTop;
    dialogo(`<h2>${c.id ? 'Editar treino' : 'Criar treino'}</h2><form id="fcria"><label>Nome<input id="c-nome" name="nome" maxlength="40" placeholder="Meu treino" value="${esc(c.nome)}"></label>
      ${[['seg', 'Exercício', 's', 5, 15, 180], ['desc', 'Descanso', 's', 5, 0, 120], ['voltas', 'Voltas', '', 1, 1, 10]].map(([k, t, u, q, a, b]) => `<div class="reg"><span>${t}</span><span class="mm"><button type="button" class="ico" data-a="cn" data-v="${k},${-q},${a},${b}" aria-label="Menos ${t.toLowerCase()}">${ic('menos')}</button><b>${c[k]}${u}</b><button type="button" class="ico" data-a="cn" data-v="${k},${q},${a},${b}" aria-label="Mais ${t.toLowerCase()}">${ic('mais')}</button></span></div>`).join('')}
      <h3>${n ? `${n} ${n > 1 ? 'exercícios' : 'exercício'}, ${tot} min` : 'Escolha os exercícios'}</h3>
      ${c.ids.map((x, i) => `<div class="linha">${Figura.svg(x)}<span><b>${Ex[x].n}</b></span><button type="button" class="ico" data-a="csobe" data-v="${i}" aria-label="Subir ${Ex[x].n}" ${i ? '' : 'disabled'}>${ic('sobe')}</button><button type="button" class="ico" data-a="ctira" data-v="${i}" aria-label="Tirar ${Ex[x].n}">${ic('x')}</button></div>`).join('')}
      <label>Adicionar<select id="c-add"><option value="">Escolher exercício…</option>${Object.entries(Grupos).map(([g, nn]) => `<optgroup label="${nn}">${Object.values(Ex).filter(e => e.g === g && Plano.pode(e.id, p)).map(e => `<option value="${e.id}">${e.n}</option>`).join('')}</optgroup>`).join('')}</select></label>
      <p class="erro" role="alert"></p><button class="bt gr">Salvar treino</button>${c.id ? `<button type="button" class="bt li" data-a="capaga" data-v="${c.id}">Apagar treino</button>` : ''}</form>`);
    dlg.scrollTop = topo;
  }
  const nomeCria = () => { const e = $('#c-nome'); if (e) criando.nome = e.value; };

  // ---------- ações
  const Ac = {
    ...Player.acoes,
    fecha: () => { if (Player.ativo) Player.acoes['p-segue'](); else fechaDialogo(); },
    aba: v => { location.hash = v; },
    inicia: v => { const s = sessaoDe(v); fechaDialogo(); Player.inicia(s); },
    retoma: () => Player.retoma(), descarta: () => { Player.larga(); pinta(); },
    ver, ex: (v, b) => verEx(v, b.dataset.de),
    so: v => { fechaDialogo(); const d = Plano.dose(perfil(), 0); Player.inicia({ nome: Ex[v].n, foco: 'avulso', passos: Plano.passos({ ids: [v], d, series: 2 }) }); },
    dica: () => { filtro.dica = (filtro.dica || 0) + 1; pinta(); },
    agua: v => { poeDia({ agua: Math.max(0, Math.min(20, (dia().agua || 0) + +v)) }); pinta(); },
    grupo: v => { filtro.g = v; tela.querySelectorAll('[data-a=grupo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); $('#lista-ex').innerHTML = gradeEx(); },
    mes: v => { mes = new Date(mes.getFullYear(), mes.getMonth() + +v, 1, 12); pinta(); },
    dia: v => {
      const s = sessoes().filter(x => x.dia === v), d = dia(v), pl = v >= Hj() && !s.length ? Plano.doDia(perfil(), Plano.deIso(v)) : null;
      if (pl) return ver('dia:' + v);
      const t = [s.map(x => `<div class="reg"><span>${esc(x.nome)}</span><b>${Math.max(1, Math.round(x.seg / 60))} min</b></div>`).join(''), d.agua ? `<div class="reg"><span>Água</span><b>${d.agua} copos</b></div>` : '', d.passos ? `<div class="reg"><span>Passos</span><b>${num(d.passos)}</b></div>` : '', d.peso ? `<div class="reg"><span>Peso</span><b>${kg(d.peso)}</b></div>` : '', d.energia ? `<div class="reg"><span>Energia</span><b>${Energia[d.energia - 1]}</b></div>` : ''].join('');
      dialogo(`<h2>${dataTxt(v, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>${t || `<p>${v > Hj() ? 'Dia de descanso.' : 'Nada anotado neste dia.'}</p>`}`);
    },
    medida: () => dialogo(`<h2>Anotar medidas</h2><form id="fmed"><label>Data<input type="date" id="m-dia" name="dia" value="${Hj()}" max="${Hj()}" required></label><label>Peso (kg)<input id="m-peso" name="peso" type="text" inputmode="decimal" placeholder="${String(perfil().peso).replace('.', ',')}"></label><label>Cintura (cm), se quiser<input id="m-cint" name="cintura" type="text" inputmode="decimal"></label><p class="erro" role="alert"></p><button class="bt gr">Salvar</button></form>`),
    passos: () => dialogo(`<h2>Passos de hoje</h2><form id="fpas"><label>Total no celular ou relógio<input id="p-n" name="n" type="number" inputmode="numeric" min="0" max="100000" value="${dia().passos || ''}" required></label><p class="erro" role="alert"></p><button class="bt gr">Salvar</button></form>`),
    energia: () => dialogo(`<h2>Como está sua energia?</h2><div class="ops">${Energia.map((n, i) => `<button class="bt se" data-a="poeenergia" data-v="${i + 1}">${n}</button>`).join('')}</div>`),
    poeenergia: v => { poeDia({ energia: +v }); fechaDialogo(); pinta(); if (v === '1') aviso('Tudo bem. Cinco minutos já contam hoje.'); },
    tirapeso: v => { const d = { ...dia(v) }; delete d.peso; delete d.cintura; Dados.poe('d-' + v, d); const ps = pesos(), p = perfil(); Dados.poe('perfil', { ...p, peso: ps.length ? ps[ps.length - 1].v : p.pesoIni }); pinta(); aviso('Anotação apagada.'); },
    tirases: v => dialogo(`<h2>Apagar este treino?</h2><p>Ele sai do histórico e das suas somas.</p><button class="bt" data-a="tirases2" data-v="${v}">Apagar treino</button><button class="bt li" data-a="fecha">Manter</button>`),
    tirases2: v => { Dados.tira(v); fechaDialogo(); pinta(); },
    refaz: () => { const p = perfil(); Dados.poe('perfil', { ...p, versao: (p.versao || 0) + 1 }); pinta(); aviso('Exercícios da semana renovados.'); },
    foi: (v, b) => {
      const p = perfil(), id = b.dataset.id, a = { facil: 1, bom: 0, pesado: -1, dor: -2 }[v];
      Dados.poe(id, { ...Dados.pega(id), foi: v });
      if (a) Dados.poe('perfil', { ...p, ajuste: Math.max(-3, Math.min(6, (p.ajuste || 0) + a)) });
      if (v === 'dor') return dialogo(`<h2>Onde doeu?</h2><p>Vamos tirar do plano os exercícios que forçam essa região. Dor forte, inchaço ou dor no peito pedem avaliação médica.</p><form id="fdor"><div class="ops">${Object.entries(Regioes).map(([k, n]) => op('checkbox', 'limites', k, n, p.limites.includes(k))).join('')}</div><button class="bt gr">Ajustar meu plano</button></form>`);
      fechaDialogo(); pinta(); aviso({ facil: 'Combinado: o próximo vem um pouco mais forte.', bom: 'Ótimo, seguimos nesse ritmo.', pesado: 'Entendido: o próximo vem mais leve.' }[v]);
    },
    cria: v => { criando = null; editor(v); },
    cn: v => { nomeCria(); const [k, q, a, b] = v.split(','); criando[k] = Math.max(+a, Math.min(+b, criando[k] + +q)); editor(criando.id); },
    ctira: v => { nomeCria(); criando.ids.splice(v, 1); editor(criando.id); },
    csobe: v => { nomeCria(); const l = criando.ids, i = +v;[l[i - 1], l[i]] = [l[i], l[i - 1]]; editor(criando.id); },
    capaga: v => { Dados.tira(v); criando = null; fechaDialogo(); pinta(); aviso('Treino apagado.'); },
    edita: v => dialogo(`<form id="fperf" data-parte="${v}" novalidate>${Partes[v](perfil())}<p class="erro" role="alert"></p><button class="bt gr">Salvar</button></form>`),
    zera: () => { Dados.poe('perfil', { ...perfil(), ajuste: 0 }); pinta(); },
    copia: async () => { const t = Dados.exporta(); try { await navigator.clipboard.writeText(t); aviso('Backup copiado. Cole numa nota ou mensagem para você.'); } catch { dialogo(`<h2>Seu backup</h2><p>Selecione e copie o texto.</p><textarea rows="7" readonly id="bk">${esc(t)}</textarea>`); $('#bk').select(); } },
    restaura: () => dialogo(`<h2>Restaurar backup</h2><form id="fbk"><label>Cole aqui o texto copiado<textarea id="bk-t" name="t" rows="6" required></textarea></label><p class="nota">Itens iguais são substituídos pelos do backup.</p><p class="erro" role="alert"></p><button class="bt gr">Restaurar</button></form>`),
    apaga: () => dialogo(`<h2>Apagar tudo?</h2><p>Perfil, treinos e medidas serão apagados. Não dá para desfazer sem um backup.</p><button class="bt" data-a="apaga2">Apagar tudo</button><button class="bt li" data-a="fecha">Cancelar</button>`),
    apaga2: () => { Player.larga(); Dados.apagaTudo(); rasc = {}; etapa = 0; fechaDialogo(); pinta(); },
    etapa: v => { etapa = +v; pinta(); scrollTo(0, 0); }
  };

  document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) Ac[b.dataset.a]?.(b.dataset.v, b); else if (e.target === dlg) Ac.fecha(); });
  dlg.addEventListener('cancel', e => { if (Player.ativo) { e.preventDefault(); Ac.fecha(); } });
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'busca') { filtro.q = t.value; $('#lista-ex').innerHTML = gradeEx(); }
    if (t.name === 'sinais') t.form.querySelector('#alerta').hidden = !t.form.querySelector('[name=sinais]:checked');
    if (t.form?.id === 'wiz') { rasc = le(t.form, Ordem[etapa - 1], rasc); Dados.ls.poe('passofirme.rasc', JSON.stringify(rasc)); }
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'soeu') { filtro.eu = t.checked; $('#lista-ex').innerHTML = gradeEx(); }
    if (t.dataset.pref) { const p = perfil(); Dados.poe('perfil', { ...p, pref: { ...p.pref, [t.dataset.pref]: t.checked } }); }
    if (t.id === 'c-add' && t.value) { nomeCria(); criando.ids.push(t.value); editor(criando.id); }
  });
  document.addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target, d = new FormData(f), erro = t => { const p = f.querySelector('.erro'); p.textContent = t; p.scrollIntoView({ block: 'center' }); };
    if (f.id === 'wiz') {
      const k = Ordem[etapa - 1]; rasc = le(f, k, rasc);
      const er = erroDe(k, rasc); if (er) return erro(er);
      if (etapa < 4) return Ac.etapa(etapa + 1);
      Dados.poe('perfil', { ...fecho(rasc), pesoIni: rasc.peso, inicio: Hj(), ajuste: 0, versao: 0, pref: { som: true, voz: false } });
      poeDia({ peso: rasc.peso }); Dados.ls.poe('passofirme.rasc', null); location.hash = 'hoje'; pinta(); scrollTo(0, 0);
    }
    if (f.id === 'fperf') {
      const a = perfil(), n = le(f, f.dataset.parte, a), er = erroDe(f.dataset.parte, n); if (er) return erro(er);
      Dados.poe('perfil', fecho(n)); if (n.peso !== a.peso) poeDia({ peso: n.peso });
      fechaDialogo(); pinta(); aviso('Plano atualizado.');
    }
    if (f.id === 'fmed') {
      const q = d.get('dia'), pe = d.get('peso') ? dec(d.get('peso')) : null, ci = d.get('cintura') ? dec(d.get('cintura')) : null;
      if (!q || q > Hj()) return erro('Escolha uma data até hoje.');
      if (pe == null && ci == null) return erro('Preencha o peso ou a cintura.');
      if (pe != null && !(pe >= 30 && pe <= 350)) return erro('Confira o peso: use quilos, como 92,5.');
      if (ci != null && !(ci >= 40 && ci <= 250)) return erro('Confira a cintura: use centímetros.');
      poeDia({ ...(pe && { peso: pe }), ...(ci && { cintura: ci }) }, q);
      const ps = pesos(); if (ps.length) Dados.poe('perfil', { ...perfil(), peso: ps[ps.length - 1].v });
      fechaDialogo(); pinta(); aviso('Anotado.');
    }
    if (f.id === 'fpas') { const n = Math.round(+d.get('n')); if (!(n >= 0 && n <= 100000)) return erro('Confira o número de passos.'); poeDia({ passos: n }); fechaDialogo(); pinta(); }
    if (f.id === 'fdor') { const p = perfil(); Dados.poe('perfil', { ...p, limites: d.getAll('limites') }); fechaDialogo(); pinta(); aviso('Plano ajustado. Descanse bem.'); }
    if (f.id === 'fcria') {
      nomeCria(); if (!criando.ids.length) return erro('Adicione pelo menos um exercício.');
      Dados.poe(criando.id || 'c-' + Date.now(), { ...criando, nome: criando.nome.trim() || 'Meu treino' }); criando = null; fechaDialogo(); pinta(); aviso('Treino salvo.');
    }
    if (f.id === 'fbk') { try { Dados.importa(d.get('t')); fechaDialogo(); pinta(); aviso('Backup restaurado.'); } catch { erro('Este texto não é um backup válido. Copie de novo, do começo ao fim.'); } }
  });

  function pinta() {
    const p = perfil(), h = Abas[location.hash.slice(1)] ? location.hash.slice(1) : 'hoje';
    document.body.classList.toggle('novo', !p);
    tela.innerHTML = p ? T[h]() : boasVindas();
    tela.className = p ? h : '';
    $('#nav').innerHTML = Object.entries(Abas).map(([k, n]) => `<a href="#${k}" ${k === h ? 'aria-current="page"' : ''}>${ic(k)}<span>${n}</span></a>`).join('');
    grafPeso();
  }
  let antes = Hj();
  addEventListener('hashchange', () => { pinta(); scrollTo(0, 0); });
  addEventListener('resize', grafPeso);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Hj() !== antes) { antes = Hj(); if (!Player.ativo && !dlg.open) pinta(); } });
  return { pinta, dialogo, fechaDialogo, fim, inicia() { pinta(); Dados.liga(() => { if (!Player.ativo && !dlg.open && !document.activeElement?.matches('input,textarea,select')) pinta(); }); } };
})();
App.inicia();
if (window === top && 'serviceWorker' in navigator && location.protocol.startsWith('http') && !window.claude) navigator.serviceWorker.register('sw.js').catch(() => {});
