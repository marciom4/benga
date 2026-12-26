// Execução do treino: contagem, descanso, voz, troca de exercício e retomada.
const Player = (() => {
  const CH = 'passofirme.v1.ativo', el = document.getElementById('player');
  let A = null, rel = null, trava = null, som = null, visto = -1;
  const pref = () => Dados.pega('perfil')?.pref || {};
  const passo = () => A.passos[A.i];
  const nome = s => s.nome || Ex[s.id].n;
  const quanto = s => s.reps ? `${s.reps} repetições${s.lados ? ' de cada lado' : ''}` : `${relogio(s.seg)}${s.lados ? ' de cada lado' : ''}`;
  const relogio = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  function bipe(f = 660, d = .12) {
    if (pref().som === false) return;
    try {
      som ||= new (window.AudioContext || window.webkitAudioContext)();
      const o = som.createOscillator(), g = som.createGain();
      o.frequency.value = f; g.gain.setValueAtTime(.18, som.currentTime); g.gain.exponentialRampToValueAtTime(.001, som.currentTime + d);
      o.connect(g).connect(som.destination); o.start(); o.stop(som.currentTime + d);
    } catch {}
  }
  function fala(t) {
    if (!pref().voz) return;
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'pt-BR'; speechSynthesis.speak(u); } catch {}
  }
  const guarda = () => Dados.ls.poe(CH, A ? JSON.stringify({ ...A, fim: null, resta: agora(), pausado: true }) : null);
  const agora = () => A.dur == null ? null : A.fim ? (A.fim - Date.now()) / 1000 : A.resta;
  const peso = () => Dados.pega('perfil')?.peso || 75;

  function fase(f, dur) {
    A.fase = f; A.dur = dur ?? null; A.resta = A.dur; A.desde = Date.now(); A.acum = 0; visto = -1;
    A.fim = A.pausado || dur == null ? null : Date.now() + dur * 1000;
    guarda(); pinta();
  }
  function comeca() {
    const s = passo(); A.lado = 0;
    fase('faz', s.reps ? null : s.seg); bipe(880, .3);
    fala(`${nome(s)}. ${quanto(s)}.`);
  }
  // Tempo realmente gasto nesta fase, sem contar pausas.
  const gasto = () => A.acum + (A.pausado ? 0 : (Date.now() - A.desde) / 1000);
  function soma(pulou) {
    const s = passo(), t = Math.max(0, gasto());
    if (A.fase === 'faz') {
      const alvo = s.reps ? s.reps * 3.5 * 2.5 : s.seg, v = Math.min(t, alvo);
      A.seg += v; A.kcal += Plano.kcalPasso(s.met || Ex[s.id].met, v, peso());
      if (!pulou) A.feitos++;
    } else if (A.fase !== 'prep') { const v = Math.min(t, A.dur || 0); A.seg += v; A.kcal += Plano.kcalPasso(1.8, v, peso()); }
  }
  function avanca(pulou) {
    const s = passo(); soma(pulou);
    if (A.fase === 'prep' || A.fase === 'desc') return comeca();
    if (A.fase === 'troca') { A.lado = 1; fase('faz', s.reps ? null : s.seg); bipe(880, .3); return fala('Outro lado'); }
    if (s.lados && !A.lado && !pulou) { fase('troca', 5); bipe(520, .3); return fala('Troque de lado'); }
    if (A.i >= A.passos.length - 1) return termina();
    A.i++;
    if (s.desc) { fase('desc', s.desc); bipe(520, .3); fala(`Descanse. Depois, ${nome(passo())}.`); } else comeca();
  }
  function tique() {
    if (!A || A.pausado) return;
    if (A.dur == null) return void (el.querySelector('#rel') && (el.querySelector('#rel').textContent = relogio(Math.floor(gasto()))));
    const r = agora(), c = Math.ceil(r);
    if (r <= 0) return avanca();
    if (c !== visto) { visto = c; if (c <= 3) bipe(); const e = el.querySelector('#rel'); if (e) e.textContent = relogio(r); }
    const b = el.querySelector('#anda'); if (b) b.style.width = 100 * (1 - r / A.dur) + '%';
  }
  function pausa(v = !A.pausado) {
    if (v === A.pausado) return;
    if (v) { A.resta = agora(); A.acum = gasto(); A.fim = null; }
    else { A.desde = Date.now(); if (A.dur != null) A.fim = Date.now() + A.resta * 1000; }
    A.pausado = v; guarda(); pinta(); acorda(!v);
  }
  async function acorda(v) { try { if (v) trava = await navigator.wakeLock.request('screen'); else { await trava?.release(); trava = null; } } catch {} }

  function pinta() {
    const s = passo(), e = Ex[s.id], fz = A.fase === 'faz', t = A.fase, n = A.passos.length;
    const titulo = { prep: 'Prepare-se', desc: 'Descanse', troca: 'Troque de lado' }[t] || nome(s);
    const sub = t === 'faz' ? `${s.bloco}${s.lados ? (A.lado ? ', segundo lado' : ', primeiro lado') : ''}` : t === 'troca' ? nome(s) : `A seguir: ${nome(s)}, ${quanto(s)}`;
    el.className = 'on ' + (fz ? 'faz' : 'pausa');
    el.innerHTML = `
      <header><button class="ico" data-a="p-sair" aria-label="Sair do treino">${ic('x')}</button>
        <div class="trilha" role="img" aria-label="Passo ${A.i + 1} de ${n}">${A.passos.map((_, i) => `<i class="${i < A.i ? 'ok' : i === A.i ? 'eu' : ''}"></i>`).join('')}</div>
        <b>${A.i + 1}/${n}</b></header>
      <div class="palco">${Figura.svg(s.id, !A.pausado, t === 'faz' && A.lado && e.f.v !== 'f' ? 'vira' : '')}</div>
      <div class="painel">
        <h1 aria-live="polite">${esc(titulo)}</h1><p class="sub">${esc(sub)}</p>
        <div class="conta">${s.reps && fz ? `<strong>${s.reps}<small> repetições</small></strong><span id="rel">0:00</span>` : `<strong id="rel">${relogio(agora())}</strong>`}</div>
        ${A.dur != null ? `<div class="barra"><i id="anda" style="width:${100 * (1 - agora() / A.dur)}%"></i></div>` : ''}
        <div class="ctrl">
          <button class="ico" data-a="p-volta" aria-label="Exercício anterior" ${A.i ? '' : 'disabled'}>${ic('ant')}</button>
          ${s.reps && fz && !A.pausado ? `<button class="bt gr" data-a="p-feito">Feito</button><button class="ico" data-a="p-pausa" aria-label="Pausar">${ic('pausa')}</button>` : `<button class="bt gr" data-a="p-pausa">${A.pausado ? 'Continuar' : 'Pausar'}</button>`}
          <button class="ico" data-a="p-pula" aria-label="${fz ? 'Pular exercício' : 'Começar já'}">${ic('prox')}</button>
        </div>
        ${t === 'desc' ? '<button class="bt li" data-a="p-mais">Mais 15 segundos de descanso</button>' : `<button class="bt li" data-a="p-troca">${s.nome ? 'Como fazer' : 'Não consigo fazer este'}</button>`}
        <ol class="passos">${(s.nome ? [s.dica] : e.p).map(x => `<li>${esc(x)}</li>`).join('')}</ol>${s.nome ? '' : `<p class="cuida">${esc(e.c)}</p>`}
      </div>`;
  }

  function inicia(s) {
    if (!s.passos.length) return;
    A = { nome: s.nome, foco: s.foco || '', ref: s.ref || '', dia: Plano.iso(new Date()), passos: s.passos, i: 0, seg: 0, kcal: 0, feitos: 0, lado: 0, pausado: false };
    abre(); fase('prep', 8); fala(`Prepare-se. ${nome(passo())}`); acorda(true);
  }
  function abre() { document.body.classList.add('treinando'); clearInterval(rel); rel = setInterval(tique, 200); }
  function retoma() { try { const x = JSON.parse(Dados.ls.le(CH)); if (!x?.passos?.length) return; A = x; A.desde = Date.now(); abre(); pinta(); pausa(false); } catch { Dados.ls.poe(CH, null); } }
  function fecha() { clearInterval(rel); acorda(false); try { speechSynthesis.cancel(); } catch {} A = null; Dados.ls.poe(CH, null); document.body.classList.remove('treinando'); el.className = ''; el.innerHTML = ''; }
  function registra(parcial) {
    const id = 's-' + Date.now();
    Dados.poe(id, { k: 's', dia: Plano.iso(new Date()), nome: A.nome, foco: A.foco, ref: A.ref, seg: Math.round(A.seg), kcal: Math.round(A.kcal), feitos: A.feitos, parcial: parcial ? 1 : 0 });
    return id;
  }
  function termina() { const id = registra(false); bipe(660, .2); setTimeout(() => bipe(990, .5), 200); fala('Treino concluído. Muito bem!'); fecha(); App.fim(id); }

  const acoes = {
    'p-feito': () => avanca(), 'p-pausa': () => pausa(),
    'p-pula': () => { if (A.pausado) pausa(false); avanca(A.fase === 'faz'); },
    'p-volta': () => { soma(true); A.i = Math.max(0, A.i - 1); if (A.pausado) { A.pausado = false; acorda(true); } comeca(); },
    'p-mais': () => { A.dur += 15; if (A.fim) A.fim += 15000; else A.resta += 15; pinta(); },
    'p-troca': () => {
      const s = passo(); pausa(true);
      if (s.nome) return App.dialogo(`<h2>${esc(s.nome)}</h2><p>${esc(s.dica)}</p><p>Ande na rua, no corredor ou marche no lugar. Os avisos sonoros marcam cada troca de ritmo.</p><button class="bt" data-a="p-segue">Voltar ao treino</button>`);
      const l = Plano.trocas(s.id, Dados.pega('perfil'), A.passos.map(x => x.id)), pool = l.length ? l : Plano.trocas(s.id, Dados.pega('perfil'));
      App.dialogo(`<h2>Trocar ${esc(Ex[s.id].n.toLowerCase())}</h2><p>Escolha outro do mesmo grupo. Se você sentiu dor, pare e descanse antes de continuar.</p>
        <div class="lista">${pool.sort((a, b) => Ex[a].nv - Ex[b].nv).slice(0, 6).map(id => `<button class="linha" data-a="p-poe" data-v="${id}">${Figura.svg(id)}<span><b>${Ex[id].n}</b><small>${Nivel[Ex[id].nv]}</small></span></button>`).join('')}</div>
        <button class="bt li" data-a="p-segue">Manter este</button>`);
    },
    'p-segue': () => { App.fechaDialogo(); if (A) pausa(false); },
    'p-poe': v => {
      const de = passo().id, fz = A.fase === 'faz';
      const d = Plano.dose(Dados.pega('perfil'), 0);
      A.passos = A.passos.map((s, i) => i < A.i || s.id !== de ? s : { ...s, id: v, lados: Ex[v].lados, ...(s.reps || s.seg ? Ex[v].m === 'r' && s.bloco !== 'Aquecimento' && !['meu', 'solta'].includes(A.foco) ? { reps: d.reps, seg: undefined } : { seg: s.seg || d.seg, reps: undefined } : {}) });
      App.fechaDialogo(); A.pausado = false; acorda(true); if (fz) fase('prep', 6); else pinta();
      if (!fz && A.dur != null) { A.fim = Date.now() + A.resta * 1000; A.desde = Date.now(); }
    },
    'p-sair': () => {
      pausa(true);
      App.dialogo(`<h2>Parar por aqui?</h2><p>${A.seg >= 60 ? `Você já fez ${Math.round(A.seg / 60)} min. Isso conta.` : 'Você pode voltar quando quiser.'}</p>
        <button class="bt" data-a="p-segue">Continuar treinando</button>${A.seg >= 60 ? '<button class="bt se" data-a="p-salva">Salvar o que fiz</button>' : ''}<button class="bt li" data-a="p-larga">Sair sem salvar</button>`);
    },
    'p-salva': () => { const id = registra(true); App.fechaDialogo(); fecha(); App.fim(id); },
    'p-larga': () => { App.fechaDialogo(); fecha(); App.pinta(); }
  };
  document.addEventListener('visibilitychange', () => { if (A && !A.pausado && !document.hidden) acorda(true); });
  return { inicia, retoma, acoes, relogio, quanto, larga: () => Dados.ls.poe(CH, null), pendente: () => { try { const x = JSON.parse(Dados.ls.le(CH)); return x && x.dia === Plano.iso(new Date()) ? x : null; } catch { return null; } }, get ativo() { return !!A; } };
})();
