// Dados da pessoa: um documento por item, guardado no aparelho e, quando o app roda
// como página do Claude, também na conta dela. Vence a versão mais recente (campo t).
const Dados = (() => {
  const CH = 'passofirme.v1';
  let D = {}, col = null, ouvir = () => {}, fila = {};
  const ls = { le: k => { try { return localStorage.getItem(k); } catch { return null; } }, poe: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch { return false; } } };
  try { D = JSON.parse(ls.le(CH)) || {}; } catch { D = {}; }
  const grava = () => ls.poe(CH, JSON.stringify(D));
  const envia = id => { if (col) fila[id] = (fila[id] || Promise.resolve()).then(() => col.db.doc(`${col.p}/${id}`).set(D[id])).catch(() => { api.erro = true; }); };
  const api = {
    erro: false, conta: false, buscando: typeof window !== 'undefined' && !!window.claude,
    pega: id => D[id] && !D[id].del ? D[id] : null,
    lista: k => Object.entries(D).filter(([, v]) => v.k === k && !v.del).map(([id, v]) => ({ id, ...v })),
    poe(id, v) { const { id: _, ...r } = v; D[id] = { ...r, t: Date.now() }; grava(); envia(id); },
    tira(id) { if (D[id]) { D[id] = { k: D[id].k, del: 1, t: Date.now() }; grava(); envia(id); } },
    apagaTudo() { for (const id in D) api.tira(id); if (!col) { D = {}; grava(); } },
    exporta: () => JSON.stringify({ app: 'passo-firme', v: 1, d: Object.fromEntries(Object.entries(D).filter(([, v]) => !v.del)) }),
    importa(txt) {
      const o = JSON.parse(txt);
      if (o?.app !== 'passo-firme' || !o.d?.perfil || !Array.isArray(o.d.perfil.dias)) throw 0;
      for (const [id, v] of Object.entries(o.d)) if (/^(perfil|[sdc]-[\w-]+)$/.test(id) && v && typeof v === 'object') api.poe(id, v);
    },
    ls,
    async liga(cb) {
      ouvir = cb;
      if (!window.claude?.use) { api.buscando = false; return; }
      const desiste = setTimeout(() => { api.buscando = false; ouvir(); }, 9000);
      try {
        const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
        const eu = user && await user.id();
        if (!db || !eu) throw 0;
        // Outra pessoa no mesmo navegador: não mistura os dados das duas.
        const dono = ls.le(CH + '.dono');
        if (dono && dono !== eu) { D = {}; grava(); ls.poe(CH + '.ativo', null); }
        ls.poe(CH + '.dono', eu);
        const p = `data/users/${eu}`;
        db.collection(p).onSnapshot(s => {
          let mudou = false; const la = {};
          for (const d of s.docs) { const v = d.data(); la[d.id] = v.t || 0; if (v.k && (!D[d.id] || (v.t || 0) > D[d.id].t)) { D[d.id] = { ...v }; mudou = true; } }
          if (!s.metadata?.fromCache) {
            const pri = !col; col = { db, p }; api.conta = true;
            if (pri) for (const id in D) if (!(id in la) || la[id] < D[id].t) envia(id);
          }
          clearTimeout(desiste);
          const era = api.buscando; api.buscando = false;
          if (mudou) grava();
          if (mudou || era) ouvir();
        }, () => { clearTimeout(desiste); api.buscando = false; ouvir(); });
      } catch { clearTimeout(desiste); api.buscando = false; ouvir(); }
    }
  };
  return api;
})();
