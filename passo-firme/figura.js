// Boneco articulado que demonstra os exercícios.
// Ângulos em graus: 0 = para baixo, 90 = para a frente (direita), 180 = para cima, -90 = para trás.
// P(tronco, braço, antebraço, coxa, canela, extras) — o lado de trás copia o da frente,
// salvo quando extras define ub/fb (braço) ou tb/sb (perna). ft = direção do pé.
const P = (T, ua, fa, th, sh, o = {}) => ({ T, ua, fa, th, sh, ub: o.ub ?? ua, fb: o.fb ?? fa, tb: o.tb ?? th, sb: o.sb ?? sh, l: o.l ?? 0, c: o.c ?? T, ft: o.ft ?? null });
const PE = P(180, 5, 14, 0, 0);

const Figura = (() => {
  const CHAO = 140, TR = 38, BR = 20, AB = 19, CX = 26, CN = 26;
  const vai = (p, a, d) => [p[0] + d * Math.sin(a * Math.PI / 180), p[1] + d * Math.cos(a * Math.PI / 180)];
  const mix = (a, b, k) => {
    const r = {};
    for (const c in a) r[c] = c === 'ft' ? (k < .5 ? a.ft : b.ft) : a[c] + (b[c] - a[c]) * k;
    return r;
  };

  function juntas(p, f) {
    const fr = f.v === 'f', s = fr ? -1 : 1, q = [0, 0];
    const oQ = fr ? 7 : 0, oO = fr ? 12 : 0;
    const om = vai(q, p.T, TR), topo = vai(om, p.c, 17);
    const lado = (u, a, t, c, m) => {
      const o = [om[0] + m * oO, om[1]], h = [q[0] + m * oQ, q[1]];
      const sg = m < 0 ? s : 1;
      const co = vai(o, sg * u, BR), ma = vai(co, sg * a, AB), jo = vai(h, sg * t, CX), to = vai(jo, sg * c, CN);
      return { o, co, ma, h, jo, to, c };
    };
    const F = lado(p.ua, p.fa, p.th, p.sh, 1), B = lado(p.ub, p.fb, p.tb, p.sb, -1);
    let baixo = Math.max(q[1] + 10, om[1] + 9);
    for (const L of [F, B]) baixo = Math.max(baixo, L.co[1] + 4, L.ma[1] + 4, L.jo[1] + 5, L.to[1] + (p.ft === 0 ? 9 : 5));
    const anc = { q, f: F.to, b: B.to, h: F.ma, o: om }[f.a || 'q'];
    const dx = (f.x ?? 100) - anc[0], dy = CHAO - (f.alt || 0) - baixo - p.l;
    const m = n => [n[0] + dx, n[1] + dy];
    for (const L of [F, B]) for (const k of ['o', 'co', 'ma', 'h', 'jo', 'to']) L[k] = m(L[k]);
    return { q: m(q), om: m(om), topo: m(topo), F, B, p };
  }

  const n = v => v.toFixed(1);
  const linha = (c, w, ...ps) => `<polyline points="${ps.map(p => n(p[0]) + ',' + n(p[1])).join(' ')}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

  function adereco(d, j) {
    const [t, x, y] = d, k = 'var(--obj)', k2 = 'var(--obj2)';
    if (t === 'cadeira') return linha(k, 5, [x - 14, 113], [x + 14, 113]) + linha(k2, 4, [x - 12, 115], [x - 12, 139]) + linha(k2, 4, [x + 12, 115], [x + 12, 139]) + (y === 0 ? '' : linha(k, 5, [x + (y || -1) * 14, 113], [x + (y || -1) * 17, 72]));
    if (t === 'apoio') return linha(k, 5, [x, 139], [x, 72]) + linha(k, 5, [x, 108], [x + 26, 108]) + linha(k2, 4, [x + 25, 110], [x + 25, 139]);
    if (t === 'encosto') return linha(k, 7, [x, 114], [x - 20, 74]);
    if (t === 'parede') return `<rect x="${x}" y="8" width="9" height="132" fill="${k2}"/>`;
    if (t === 'degrau') return `<rect x="${x}" y="${140 - y}" width="46" height="${y}" rx="2" fill="${k}"/>`;
    if (t === 'banco') return linha(k, 7, [x - 32, y], [x + 32, y]) + linha(k2, 5, [x - 24, y + 4], [x - 24, 139]) + linha(k2, 5, [x + 24, y + 4], [x + 24, 139]);
    if (t === 'cabo') return linha(k2, 1.5, [x, y], j.F.ma) + `<circle cx="${x}" cy="${y}" r="5" fill="${k}"/>`;
    if (t === 'torre') return linha(k, 5, [x, 139], [x, y], [x - 34, y]);
    if (t === 'placa') { const f = j.F.to; return linha(k, 6, [f[0] + 7, f[1] - 18], [f[0] + 7, f[1] + 12]) + linha(k2, 4, [f[0] + 9, f[1]], [190, f[1]]); }
    if (t === 'esteira') return linha(k, 7, [x - 44, 143], [x + 40, 143]) + linha(k2, 5, [x + 38, 141], [x + 46, 78]) + linha(k2, 5, [x + 46, 78], [x + 32, 78]);
    if (t === 'bike') return `<circle cx="${x + 34}" cy="122" r="17" fill="none" stroke="${k}" stroke-width="5"/>` + linha(k2, 5, [x - 16, 139], [x + 4, 122], [x + 34, 122], [x + 32, 72], [x + 24, 72]) + linha(k2, 5, [x + 4, 122], [x - 4, 98]) + linha(k, 7, [x - 13, 97], [x + 5, 97]);
    return '';
  }

  const halter = p => `<g transform="translate(${n(p[0])} ${n(p[1])})"><rect x="-9" y="-2" width="18" height="4" fill="var(--obj2)"/><rect x="-11" y="-6" width="5" height="12" rx="1.5" fill="var(--obj)"/><rect x="6" y="-6" width="5" height="12" rx="1.5" fill="var(--obj)"/></g>`;

  function desenha(f, k) {
    const ps = f.p, t = ((k % ps.length) + ps.length) % ps.length, i = Math.floor(t);
    const e = Math.min(1, (t - i) * 1.35), s = e * e * (3 - 2 * e);
    const j = juntas(mix(ps[i], ps[(i + 1) % ps.length], s), f);
    const fr = f.v === 'f', hal = (f.d || []).includes('halter');
    const pe = L => {
      if (fr) return linha('var(--tenis)', 8, L.to, [L.to[0], L.to[1] + 1]);
      const perto = L.to[1] > CHAO - (f.alt || 0) - 9;
      return linha('var(--tenis)', 8, L.to, vai(L.to, j.p.ft ?? (perto ? 90 : L.c + 90), 9));
    };
    const perna = (L, a) => linha(`var(--pele${a})`, 9, L.jo, L.to) + pe(L) + linha(`var(--calca${a})`, 14, L.h, L.jo);
    const braco = (L, a) => linha(`var(--pele${a})`, 7.5, L.o, L.co, L.ma) + linha(`var(--blusa${a})`, 10, L.o, [L.o[0] + (L.co[0] - L.o[0]) * .5, L.o[1] + (L.co[1] - L.o[1]) * .5]) + (hal ? halter(L.ma) : '');
    const cab = `<circle cx="${n(j.topo[0])}" cy="${n(j.topo[1])}" r="10" fill="var(--pele)"/>`;
    const u = [(j.topo[0] - j.om[0]) / 17, (j.topo[1] - j.om[1]) / 17], r = [-u[1], u[0]];
    // cabelo: calota atrás/acima da cabeça + coque
    const c1 = fr ? [j.topo[0] + u[0] * 4, j.topo[1] + u[1] * 4] : [j.topo[0] + u[0] * 3 - r[0] * 3, j.topo[1] + u[1] * 3 - r[1] * 3];
    const cq = fr ? [j.topo[0] + u[0] * 13, j.topo[1] + u[1] * 13] : [j.topo[0] + u[0] * 6 - r[0] * 11, j.topo[1] + u[1] * 6 - r[1] * 11];
    const cabelo = `<circle cx="${n(cq[0])}" cy="${n(cq[1])}" r="5" fill="var(--cabelo)"/><circle cx="${n(c1[0])}" cy="${n(c1[1])}" r="10" fill="var(--cabelo)"/>`;
    const rosto = fr ? `<ellipse cx="${n(j.topo[0] - u[0] * 2)}" cy="${n(j.topo[1] - u[1] * 2)}" rx="8.5" ry="8.5" fill="var(--pele)"/>` : `<circle cx="${n(j.topo[0] + r[0] * 2 - u[0] * 1.5)}" cy="${n(j.topo[1] + r[1] * 2 - u[1] * 1.5)}" r="8.7" fill="var(--pele)"/>`;
    const tr = fr
      ? `<path d="M${n(j.F.o[0] + 1)} ${n(j.om[1] - 1)}L${n(j.B.o[0] - 1)} ${n(j.om[1] - 1)}L${n(j.B.h[0] - 2)} ${n(j.q[1])}L${n(j.F.h[0] + 2)} ${n(j.q[1])}Z" fill="var(--blusa)" stroke="var(--blusa)" stroke-width="10" stroke-linejoin="round"/>` + linha('var(--calca)', 16, j.B.h, j.F.h)
      : linha('var(--calca)', 20, j.q, vai(j.q, j.p.T, 2)) + linha('var(--blusa)', 21, vai(j.q, j.p.T, 9), vai(j.q, j.p.T, TR - 5));
    const pesc = linha('var(--pele)', 8, j.om, j.topo);
    const ds = (f.d || []).filter(d => d !== 'halter').map(d => adereco(d, j)).join('');
    const som = `<ellipse cx="${n((j.q[0] + j.F.to[0] + j.om[0]) / 3)}" cy="143" rx="${n(26 + Math.abs(j.om[0] - j.F.to[0]) * .4)}" ry="4" fill="var(--sombra)"/>`;
    return som + ds + (fr ? '' : braco(j.B, 2)) + perna(j.B, fr ? '' : 2) + (fr ? perna(j.F, '') : '') + (fr ? '' : perna(j.F, '')) + pesc + tr + cabelo + cab + rosto + braco(j.F, '') + (fr ? braco(j.B, '') : '');
  }

  const calmo = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const svg = (id, vivo, cls = '') => {
    const f = Ex[id].f;
    return `<svg class="fig ${cls}" viewBox="0 -14 200 166" role="img" aria-label="Demonstração: ${Ex[id].n}" ${vivo ? `data-vivo="${id}"` : ''}>${desenha(f, f.p.length > 1 ? 1 : 0)}</svg>`;
  };
  function anima(ms) {
    for (const s of document.querySelectorAll('svg[data-vivo]')) {
      const f = Ex[s.dataset.vivo].f;
      if (f.p.length > 1) s.innerHTML = desenha(f, ms / (f.t || 1100));
    }
    requestAnimationFrame(anima);
  }
  if (typeof requestAnimationFrame !== 'undefined' && !calmo) requestAnimationFrame(anima);
  return { svg, desenha };
})();
