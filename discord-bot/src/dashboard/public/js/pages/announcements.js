import { html, ic, $, notify, withLoading, modal, fmtDate, fmtRelative, pager, emptyState, statusBadge } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount, editorFor } from '../components/common.js';
import { qs } from '../api.js';

const REPEAT = { 0: 'Não repetir', 60: 'A cada hora', 360: 'A cada 6 horas', 720: 'A cada 12 horas', 1440: 'Diariamente', 10080: 'Semanalmente' };

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Anúncios', 'Publique comunicados em vários canais de uma vez, agora ou agendados.')}<div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);
  const general = { timezone: ctx.guild.timezone || 'UTC' };
  let preset = null;

  async function createView() {
    const templates = await ctx.api.get(`${ctx.base}/templates`).catch(() => []);
    const full = ctx.guild.access?.full;
    const soon = new Date(Date.now() + 60 * 60_000);
    const localSoon = new Date(soon.getTime() - soon.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Novo anúncio</h3><p>O mesmo conteúdo será enviado a todos os canais selecionados.</p></div>
        ${templates.length ? html`<select class="select" id="tpl" style="width:auto;min-width:200px"><option value="">Carregar modelo…</option>${templates.map((t) => html`<option value="${t.id}">${t.name}</option>`)}</select>` : ''}</div>
      <div class="card-body"><div class="form-grid" style="margin-bottom:18px">
        <div class="field"><label>Título interno</label><input class="input" id="title" maxlength="100" placeholder="Ex: Evento de sábado" value="${preset?.title || ''}"><span class="help">Usado no histórico; não aparece no Discord.</span></div>
        <div class="field"><label>Canais</label><div id="channels"></div></div>
        <div class="field"><label>Mencionar</label><select class="select" id="mention">
          <option value="">Ninguém</option>
          ${full ? html`<option value="everyone">@everyone</option><option value="here">@here</option>` : ''}
          <option value="role">Um cargo…</option></select>${full ? '' : html`<span class="help">Somente administradores podem mencionar @everyone/@here.</span>`}</div>
        <div class="field hidden" id="role-field"><label>Cargo a mencionar</label><div id="role"></div></div>
        <div class="field"><label>Quando enviar</label><select class="select" id="when"><option value="now">Agora</option><option value="later">Agendar</option></select></div>
        <div class="field hidden" id="at-field"><label>Data e hora</label><input class="input" type="datetime-local" id="at" value="${localSoon}"><span class="help">Fuso do servidor: ${general.timezone}</span></div>
        <div class="field hidden" id="repeat-field"><label>Repetição</label><select class="select" id="repeat">${Object.entries(REPEAT).map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select></div>
      </div><div id="editor"></div></div>
      <div class="modal-foot"><button class="btn btn-primary" id="publish">${ic('megaphone')} Publicar anúncio</button></div></div>`);
    const channels = mount(body, '#channels', await channelPicker(ctx, preset?.channel_ids || [], { multiple: true, placeholder: 'Selecione os canais' }));
    const role = mount(body, '#role', await rolePicker(ctx, null, { multiple: false, placeholder: 'Selecione um cargo' }));
    const editor = await editorFor(ctx, preset?.payload || { content: '', embeds: [{ title: '📢 Anúncio', description: '', color: '#6d5cff', fields: [] }], buttons: [] });
    $('#editor', body).appendChild(editor.el);

    if (preset?.mention) {
      const m = /^\d+$/.test(preset.mention) ? 'role' : preset.mention;
      if ($(`#mention option[value="${m}"]`, body)) $('#mention', body).value = m;
      if (m === 'role') role.setValue(preset.mention);
    }
    preset = null;

    const sync = () => {
      $('#role-field', body).classList.toggle('hidden', $('#mention', body).value !== 'role');
      const later = $('#when', body).value === 'later';
      $('#at-field', body).classList.toggle('hidden', !later);
      $('#repeat-field', body).classList.toggle('hidden', !later);
      $('#publish', body).lastChild.textContent = later ? ' Agendar anúncio' : ' Publicar anúncio';
    };
    $('#mention', body).addEventListener('change', sync);
    $('#when', body).addEventListener('change', sync);
    sync();

    $('#tpl', body)?.addEventListener('change', (e) => {
      const tpl = templates.find((t) => t.id === Number(e.target.value));
      if (tpl) { editor.setValue(tpl.payload); notify.info('Modelo carregado', tpl.name); }
    });

    $('#publish', body).addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      let mention = $('#mention', body).value || undefined;
      if (mention === 'role') {
        mention = role.getValue();
        if (!mention) return notify.warning('Selecione o cargo a mencionar');
      }
      const later = $('#when', body).value === 'later';
      const data = {
        title: $('#title', body).value.trim(), channel_ids: channels.getValue(), payload: editor.getValue(), mention,
        schedule_at: later ? $('#at', body).value : undefined, repeat_minutes: later ? Number($('#repeat', body).value) : 0,
      };
      if (!data.title) return notify.warning('Informe um título interno');
      if (!data.channel_ids.length) return notify.warning('Selecione pelo menos um canal');
      const res = await withLoading(btn, () => ctx.api.post(`${ctx.base}/announcements`, data));
      if (!res) return null;
      if (later) notify.success('Anúncio agendado', `Envio em ${fmtDate(res.scheduled_for)}`);
      else if (res.delivery?.status === 'sent') notify.success('Anúncio publicado', `Enviado para ${res.delivery.results.length} canal(is).`);
      else notify.warning('Anúncio enviado parcialmente', res.delivery?.results.filter((r) => !r.ok).map((r) => r.error).join(' · '));
      return switchTo('history');
    });
  }

  async function historyView() {
    const channels = await ctx.channels();
    const chName = (id) => `#${channels.find((c) => c.id === id)?.name || id}`;
    const load = async (page = 1) => {
      const data = await ctx.api.get(`${ctx.base}/announcements${qs({ page })}`);
      if (!data.rows.length) { body.innerHTML = String(html`<div class="card">${emptyState('Nenhum anúncio publicado ainda.', 'megaphone')}</div>`); return; }
      body.innerHTML = String(html`<div class="card"><div class="card-body"><div class="table-wrap"><table class="table"><thead><tr><th>Título</th><th>Canais</th><th>Status</th><th>Data</th><th></th></tr></thead><tbody>
        ${data.rows.map((a) => html`<tr><td><strong>${a.title}</strong></td><td class="small">${a.channel_ids.map(chName).join(', ')}</td><td>${statusBadge(a.status)}</td>
          <td class="nowrap">${a.status === 'scheduled' ? html`Agendado: ${fmtDate(a.scheduled_for)}` : fmtDate(a.sent_at || a.created_at)}<div class="subtle small">${fmtRelative(a.sent_at || a.scheduled_for || a.created_at)}</div></td>
          <td class="actions"><button class="btn btn-ghost btn-xs" data-view="${a.id}">${ic('eye')} Detalhes</button> <button class="btn btn-ghost btn-xs" data-reuse="${a.id}">${ic('copy')} Reutilizar</button></td></tr>`)}
      </tbody></table></div><div id="pg"></div></div></div>`);
      $('#pg', body).appendChild(pager(data, load));
      body.onclick = (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        const a = data.rows.find((r) => r.id === Number(b.dataset.view || b.dataset.reuse));
        if (!a) return;
        if (b.dataset.reuse) { preset = a; switchTo('create'); return; }
        modal({
          title: a.title,
          size: 'lg',
          body: html`<div class="kv" style="margin-bottom:16px"><div><span>Status</span>${statusBadge(a.status)}</div><div><span>Criado em</span>${fmtDate(a.created_at)}</div>
              ${a.scheduled_for ? html`<div><span>Agendado para</span>${fmtDate(a.scheduled_for)}</div>` : ''}${a.sent_at ? html`<div><span>Enviado em</span>${fmtDate(a.sent_at)}</div>` : ''}
              <div><span>Menção</span>${a.mention ? (/^\d+$/.test(a.mention) ? 'cargo' : `@${a.mention}`) : 'nenhuma'}</div></div>
            <h4 style="margin-bottom:8px">Resultado por canal</h4>
            ${(a.results || []).length ? html`<div class="list">${a.results.map((r) => html`<div class="list-item">${r.ok ? html`<span class="badge success">Enviado</span>` : html`<span class="badge danger">Falhou</span>`}
              <span>${chName(r.channel_id)}</span><span class="spacer"></span>${r.ok ? html`<a href="https://discord.com/channels/${ctx.guildId}/${r.channel_id}/${r.message_id}" target="_blank" rel="noopener">${ic('external')}</a>` : html`<span class="subtle small">${r.error}</span>`}</div>`)}</div>`
              : html`<div class="subtle">Ainda não enviado.</div>`}`,
          actions: [{ label: 'Fechar' }],
        });
      };
    };
    ctx.on('announcement:sent', () => { if ($('#pg', body)) load(); });
    await load();
  }

  const views = { create: createView, history: historyView };
  const list = [{ id: 'create', label: 'Criar anúncio' }, { id: 'history', label: 'Histórico' }];
  const show = (id) => { body.onclick = null; return views[id]().catch((err) => notify.error('Erro', err.message)); };
  let tabsEl = tabs(list, 'create', show);
  $('#tabs', root).replaceWith(tabsEl);
  function switchTo(id) {
    const fresh = tabs(list, id, show);
    tabsEl.replaceWith(fresh);
    tabsEl = fresh;
    return show(id);
  }
  await show('create');
}
