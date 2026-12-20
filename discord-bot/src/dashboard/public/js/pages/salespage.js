import { html, ic, $, $$, notify, withLoading, toggleRow, confirmDialog } from '../ui.js';
import { pageHead } from '../components/common.js';

const lines = (v) => String(v || '').split('\n').map((s) => s.trim()).filter(Boolean);

export async function render(root, ctx) {
  ctx.setTitle('Página de vendas', 'Donos do bot');
  let { content: c, defaults } = await ctx.api.get('/system/sales-page');
  c = structuredClone(c);

  const draw = () => {
    root.innerHTML = String(html`${pageHead('Página de vendas', 'A página pública /vendas do seu site, para vender o bot. Mude os textos, os planos, os preços e os contatos aqui. Só você vê esta tela.',
      html`<a class="btn btn-ghost" href="/vendas" target="_blank" rel="noopener">${ic('external')} Abrir a página</a>`)}
      <div class="card"><div class="card-body">${toggleRow('enabled', c.enabled, 'Página no ar', 'Desligada, quem abrir /vendas vê "vendas fechadas".')}</div></div>

      <div class="card"><div class="card-head"><div><h3>Topo da página</h3></div></div><div class="card-body"><div class="form-grid">
        <div class="field"><label>Selo acima do título</label><input class="input" id="badge" maxlength="60" value="${c.badge}"></div>
        <div class="field"><label>Texto do botão principal</label><input class="input" id="ctaText" maxlength="40" value="${c.ctaText}"></div>
        <div class="field" style="grid-column:1/-1"><label>Título</label><input class="input" id="headline" maxlength="120" value="${c.headline}"></div>
        <div class="field" style="grid-column:1/-1"><label>Texto abaixo do título</label><textarea class="textarea" id="subtitle" rows="3" maxlength="400">${c.subtitle}</textarea></div>
        <div class="field"><label>Link do botão principal</label><input class="input" id="ctaUrl" maxlength="300" value="${c.ctaUrl}" placeholder="Vazio = o link do Discord dos contatos"></div>
        <div class="field"><label>Destaques (um por linha, até 8)</label><textarea class="textarea" id="highlights" rows="4">${c.highlights.join('\n')}</textarea></div>
      </div></div></div>

      <div class="card"><div class="card-head"><div><h3>Planos</h3><p class="muted small">Até 6. Pode ter até 15 itens em cada plano. Marque "Destaque" no plano que você quer empurrar.</p></div><button class="btn btn-ghost" id="addPlan">${ic('plus')} Plano</button></div>
        <div class="card-body" id="plans">${c.plans.map((p, i) => html`<div class="card" data-plan="${i}" style="margin-bottom:12px"><div class="card-body"><div class="form-grid">
          <div class="field"><label>Nome</label><input class="input" data-k="name" maxlength="40" value="${p.name}"></div>
          <div class="field"><label>Preço</label><input class="input" data-k="price" maxlength="30" value="${p.price}" placeholder="Ex.: R$ 49,90"></div>
          <div class="field"><label>Período</label><input class="input" data-k="period" maxlength="30" value="${p.period}" placeholder="Ex.: por mês"></div>
          <div class="field"><label>Frase curta</label><input class="input" data-k="description" maxlength="160" value="${p.description}"></div>
          <div class="field"><label>O que inclui (um por linha)</label><textarea class="textarea" data-k="features" rows="4">${p.features.join('\n')}</textarea></div>
          <div class="field"><label>Botão</label><input class="input" data-k="buttonText" maxlength="40" value="${p.buttonText}"><input class="input" data-k="buttonUrl" maxlength="300" value="${p.buttonUrl}" placeholder="Link (vazio = botão principal)" style="margin-top:8px"></div>
        </div><div class="row-item" style="justify-content:space-between">${toggleRow(`hot-${i}`, p.highlight, 'Destaque', 'Aparece como "Mais escolhido".')}<button class="btn btn-ghost btn-sm" data-delplan="${i}">${ic('trash')} Remover plano</button></div></div></div>`)}</div></div>

      <div class="card"><div class="card-head"><div><h3>Serviços adicionais</h3><p class="muted small">Aparecem abaixo dos planos. Até 20.</p></div><button class="btn btn-ghost" id="addExtra">${ic('plus')} Serviço</button></div>
        <div class="card-body" id="extras">${c.extras.map((x, i) => html`<div class="row-item" data-extra="${i}"><input class="input" data-k="name" style="flex:1" maxlength="60" value="${x.name}" placeholder="Serviço">
          <input class="input" data-k="price" style="width:240px" maxlength="40" value="${x.price}" placeholder="Ex.: R$ 9,90/mês"><button class="btn btn-ghost btn-sm" data-delextra="${i}">${ic('trash')}</button></div>`)}</div></div>

      <div class="card"><div class="card-head"><div><h3>Condições de pagamento</h3><p class="muted small">Uma por linha, até 10. Aparecem ao lado dos serviços adicionais.</p></div></div>
        <div class="card-body"><textarea class="textarea" id="terms" rows="6">${c.terms.join('\n')}</textarea></div></div>

      <div class="card"><div class="card-head"><div><h3>Recursos</h3><p class="muted small">Os cartões da seção "Tudo num bot só". Até 24.</p></div><button class="btn btn-ghost" id="addFeat">${ic('plus')} Recurso</button></div>
        <div class="card-body" id="feats">${c.features.map((f, i) => html`<div class="row-item" data-feat="${i}">
          <input class="input" data-k="icon" style="width:70px" maxlength="8" value="${f.icon}"><input class="input" data-k="title" style="width:220px" maxlength="60" value="${f.title}" placeholder="Título">
          <input class="input" data-k="text" style="flex:1" maxlength="240" value="${f.text}" placeholder="Descrição"><button class="btn btn-ghost btn-sm" data-delfeat="${i}">${ic('trash')}</button></div>`)}</div></div>

      <div class="card"><div class="card-head"><div><h3>Como funciona</h3><p class="muted small">Passos para comprar. Até 6.</p></div><button class="btn btn-ghost" id="addStep">${ic('plus')} Passo</button></div>
        <div class="card-body" id="steps">${c.steps.map((s, i) => html`<div class="row-item" data-step="${i}"><input class="input" data-k="title" style="width:240px" maxlength="60" value="${s.title}">
          <input class="input" data-k="text" style="flex:1" maxlength="200" value="${s.text}"><button class="btn btn-ghost btn-sm" data-delstep="${i}">${ic('trash')}</button></div>`)}</div></div>

      <div class="card"><div class="card-head"><div><h3>Perguntas frequentes</h3><p class="muted small">Até 20.</p></div><button class="btn btn-ghost" id="addFaq">${ic('plus')} Pergunta</button></div>
        <div class="card-body" id="faq">${c.faq.map((f, i) => html`<div data-faq="${i}" style="margin-bottom:12px"><div class="row-item"><input class="input" data-k="q" style="flex:1" maxlength="160" value="${f.q}" placeholder="Pergunta"><button class="btn btn-ghost btn-sm" data-delfaq="${i}">${ic('trash')}</button></div>
          <textarea class="textarea" data-k="a" rows="2" maxlength="800" placeholder="Resposta">${f.a}</textarea></div>`)}</div></div>

      <div class="card"><div class="card-head"><div><h3>Contatos</h3><p class="muted small">Aparecem no fim da página. Os botões sem link usam o primeiro contato.</p></div></div><div class="card-body"><div class="form-grid">
        <div class="field"><label>Convite do Discord</label><input class="input" id="c-discord" maxlength="300" value="${c.contact.discord}" placeholder="https://discord.gg/..."></div>
        <div class="field"><label>WhatsApp (com DDD)</label><input class="input" id="c-whatsapp" maxlength="30" value="${c.contact.whatsapp}" placeholder="Ex.: 55 11 99999-9999"></div>
        <div class="field"><label>Instagram</label><input class="input" id="c-instagram" maxlength="60" value="${c.contact.instagram}" placeholder="@seuperfil"></div>
        <div class="field"><label>E-mail</label><input class="input" id="c-email" maxlength="120" value="${c.contact.email}"></div>
        <div class="field" style="grid-column:1/-1"><label>Aviso no rodapé (opcional)</label><input class="input" id="footerNote" maxlength="300" value="${c.footerNote}" placeholder="Ex.: Pagamento por Pix. Reembolso em até 7 dias."></div>
      </div></div>
      <div class="modal-foot"><button class="btn btn-ghost" id="reset">${ic('refresh')} Voltar ao texto padrão</button><button class="btn btn-primary" id="save">${ic('save')} Salvar e publicar</button></div></div>`);
  };

  const collect = (keep = false) => {
    const val = (id) => $(`#${id}`, root).value.trim();
    const rows = (sel, fn, test) => $$(sel, root).map(fn).filter((x) => keep || test(x));
    const k = (row, key) => $(`[data-k=${key}]`, row).value.trim();
    return {
      enabled: $('[name=enabled]', root).checked,
      badge: val('badge'), ctaText: val('ctaText'), headline: val('headline'), subtitle: val('subtitle'), ctaUrl: val('ctaUrl'),
      highlights: lines($('#highlights', root).value).slice(0, 8),
      plans: rows('[data-plan]', (r) => ({ name: k(r, 'name'), price: k(r, 'price'), period: k(r, 'period'), description: k(r, 'description'), features: lines($('[data-k=features]', r).value).slice(0, 15),
        buttonText: k(r, 'buttonText'), buttonUrl: k(r, 'buttonUrl'), highlight: $(`[name=hot-${r.dataset.plan}]`, r).checked }), (p) => p.name),
      features: rows('[data-feat]', (r) => ({ icon: k(r, 'icon'), title: k(r, 'title'), text: k(r, 'text') }), (f) => f.title),
      extras: rows('[data-extra]', (r) => ({ name: k(r, 'name'), price: k(r, 'price') }), (x) => x.name),
      terms: lines($('#terms', root).value).slice(0, 10),
      steps: rows('[data-step]', (r) => ({ title: k(r, 'title'), text: k(r, 'text') }), (x) => x.title),
      faq: rows('[data-faq]', (r) => ({ q: k(r, 'q'), a: $('[data-k=a]', r).value.trim() }), (f) => f.q),
      contact: { discord: val('c-discord'), whatsapp: val('c-whatsapp'), instagram: val('c-instagram'), email: val('c-email') },
      footerNote: val('footerNote'),
    };
  };
  const add = { addPlan: [(x) => x.plans, 6, { name: 'Novo plano', price: '', period: '', description: '', features: [], highlight: false, buttonText: 'Falar com a gente', buttonUrl: '' }],
    addFeat: [(x) => x.features, 24, { icon: '✨', title: '', text: '' }], addExtra: [(x) => x.extras, 20, { name: '', price: '' }], addStep: [(x) => x.steps, 6, { title: '', text: '' }], addFaq: [(x) => x.faq, 20, { q: '', a: '' }] };
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (add[b.id]) {
      const [list, max, blank] = add[b.id];
      c = { ...c, ...collect(true) };
      if (list(c).length >= max) return notify.warning(`Máximo de ${max}.`);
      list(c).push(structuredClone(blank));
      draw();
      return;
    }
    for (const [attr, key] of [['delplan', 'plans'], ['delfeat', 'features'], ['delstep', 'steps'], ['delextra', 'extras'], ['delfaq', 'faq']]) {
      if (b.dataset[attr] !== undefined) {
        c = { ...c, ...collect(true) };
        c[key].splice(Number(b.dataset[attr]), 1);
        draw();
        return;
      }
    }
    if (b.id === 'save') {
      const r = await withLoading(b, () => ctx.api.put('/system/sales-page', collect()), { success: 'Página de vendas salva' });
      if (r) { c = structuredClone(r.content); draw(); }
    }
    if (b.id === 'reset' && await confirmDialog({ title: 'Voltar ao texto padrão?', message: 'Os textos, planos e perguntas voltam ao modelo. Os contatos que você colocou são mantidos. Nada é salvo até clicar em "Salvar e publicar".', confirmLabel: 'Voltar ao padrão' })) {
      const contact = collect().contact;
      c = { ...structuredClone(defaults), contact };
      draw();
    }
  });
  draw();
}
