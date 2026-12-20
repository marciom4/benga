import { html, ic, $, notify, withLoading, fmtNumber, fmtDate, toggleRow } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount } from '../components/common.js';
import { moduleSwitch } from '../components/moduleSwitch.js';
import { qs } from '../api.js';

const hrs = (ms) => `${Math.round((ms || 0) / 360_000) / 10}h`;
const money = (v) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const card = (label, value, iconName, hint = '') => html`<div class="card stat"><div class="stat-icon">${ic(iconName)}</div><div class="label">${label}</div><div class="value">${value}</div>${hint ? html`<div class="hint">${hint}</div>` : ''}</div>`;
const DAYS = { 1: 'Últimas 24 horas', 7: 'Últimos 7 dias', 30: 'Últimos 30 dias', 90: 'Últimos 90 dias' };
const WEEKDAYS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Relatórios', 'Um resumo de tudo o que aconteceu no servidor. O bot também pode mandar o relatório sozinho num canal, todo dia, toda semana ou todo mês.')}
    <div id="switch"></div><div id="tabs"></div><div id="tab-body"></div>`);
  moduleSwitch(root, ctx, 'reports', 'Relatório automático', 'Ligado, o bot manda o relatório no canal escolhido na hora marcada.');
  const body = $('#tab-body', root);
  let days = 7;

  async function viewReport() {
    body.innerHTML = String(html`<div class="toolbar" style="margin-bottom:16px;display:flex;gap:10px;flex-wrap:wrap">
      <select class="select" id="days" style="max-width:220px">${Object.entries(DAYS).map(([k, v]) => html`<option value="${k}" ${Number(k) === days ? 'selected' : ''}>${v}</option>`)}</select>
      <button class="btn btn-ghost" id="csv">${ic('download')} Baixar planilha</button><button class="btn btn-primary" id="send">${ic('send')} Enviar no Discord agora</button></div><div id="rep"></div>`);
    const load = async () => {
      const r = await ctx.api.get(`${ctx.base}/reports${qs({ days })}`);
      $('#rep', body).innerHTML = String(html`<p class="muted small" style="margin:-4px 0 14px">De ${fmtDate(r.period.since)} até agora.</p>
        <div class="grid grid-4">
          ${card('Membros', fmtNumber(r.members), 'users', `${r.growth >= 0 ? '+' : ''}${fmtNumber(r.growth)} no período`)}
          ${card('Entraram / saíram', `${fmtNumber(r.joins)} / ${fmtNumber(r.leaves)}`, 'activity')}
          ${card('Mensagens', fmtNumber(r.messages), 'message')}
          ${card('Tempo em call', hrs((r.voice_minutes || 0) * 60_000), 'mic')}
          ${card('Tickets abertos', fmtNumber(r.tickets_opened), 'ticket', `${fmtNumber(r.tickets_closed)} fechados`)}
          ${card('Avaliações', r.reviews.total ? r.reviews.avg.toFixed(1) : '—', 'star', `${fmtNumber(r.reviews.total)} no período`)}
          ${card('Loja', r.store?.count ? money(r.store.revenue) : '—', 'cart', r.store ? `${fmtNumber(r.store.count)} compra(s) paga(s)` : '')}
          ${card('Vendas da facção', r.sales?.count ? money(r.sales.revenue) : '—', 'dollar', r.sales ? `${fmtNumber(r.sales.count)} venda(s)` : '')}
          ${card('Farm aprovado', fmtNumber(r.farm?.approved || 0), 'sprout', `${fmtNumber(r.farm?.pending || 0)} aguardando`)}
          ${card('Horas em serviço', hrs(r.dutyMs), 'clock')}
          ${card('Eventos / enquetes', `${fmtNumber(r.events)} / ${fmtNumber(r.polls)}`, 'calendar')}
          ${card('Moderação', fmtNumber(r.mod_actions), 'hammer', `${fmtNumber(r.automod)} bloqueios automáticos`)}</div>`);
    };
    $('#days', body).addEventListener('change', (e) => { days = Number(e.target.value); load(); });
    $('#csv', body).addEventListener('click', async (e) => {
      const d = await withLoading(e.currentTarget, () => ctx.api.get(`${ctx.base}/reports/csv${qs({ days })}`));
      if (!d) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([d.csv], { type: 'text/csv;charset=utf-8' }));
      a.download = d.filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
    $('#send', body).addEventListener('click', (e) => withLoading(e.currentTarget, () => ctx.api.post(`${ctx.base}/reports/send`, { days }), { success: 'Relatório enviado no canal' }));
    await load();
  }

  async function setupView() {
    const s = await ctx.settings('reports');
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Relatório automático</h3><p class="muted small">Ligue a chave lá em cima para o bot mandar sozinho.</p></div></div><div class="card-body"><div class="form-grid">
      <div class="field"><label>Canal do relatório</label><div id="channel"></div><span class="help">De preferência um canal só da equipe.</span></div>
      <div class="field"><label>Com que frequência</label><select class="select" id="frequency">
        ${[['daily', 'Todo dia'], ['weekly', 'Toda semana'], ['monthly', 'Todo mês (dia 1)'], ['off', 'Não mandar']].map(([k, v]) => html`<option value="${k}" ${s.frequency === k ? 'selected' : ''}>${v}</option>`)}</select></div>
      <div class="field"><label>Dia da semana</label><select class="select" id="weekday">${WEEKDAYS.map((d, i) => html`<option value="${i + 1}" ${s.weekday === i + 1 ? 'selected' : ''}>${d}</option>`)}</select><span class="help">Só para o relatório semanal.</span></div>
      <div class="field"><label>Horário</label><select class="select" id="hour">${Array.from({ length: 24 }, (_, h) => html`<option value="${h}" ${s.hour === h ? 'selected' : ''}>${String(h).padStart(2, '0')}:00</option>`)}</select><span class="help">No fuso das Configurações.</span></div>
      <div class="field"><label>Marcar um cargo (opcional)</label><div id="mentionRole"></div></div></div>
      ${toggleRow('attachCsv', s.attachCsv, 'Anexar a planilha', 'O relatório vai com um arquivo que abre no Excel.')}
      <div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div></div>`);
    const pick = { channel: mount(body, '#channel', await channelPicker(ctx, s.channel)), mentionRole: mount(body, '#mentionRole', await rolePicker(ctx, s.mentionRole, { multiple: false, placeholder: 'Ninguém' })) };
    $('#save', body).addEventListener('click', (e) => withLoading(e.currentTarget, () => ctx.saveSettings('reports', {
      channel: pick.channel.getValue() || null, mentionRole: pick.mentionRole.getValue() || null, frequency: $('#frequency', body).value,
      weekday: Number($('#weekday', body).value), hour: Number($('#hour', body).value), attachCsv: $('[name=attachCsv]', body).checked,
    }), { success: 'Relatório salvo' }));
  }

  const views = { view: viewReport, setup: setupView };
  const run = (id) => views[id]().catch((err) => notify.error('Erro', err.message));
  $('#tabs', root).replaceWith(tabs([{ id: 'view', label: 'Ver relatório' }, { id: 'setup', label: 'Envio automático' }], 'view', run));
  await run('view');
}
