import { html, ic, $, notify, withLoading, fmtRelative, emptyState, toggleRow, modal, confirmDialog } from '../ui.js';
import { pageHead, channelPicker, rolePicker, mount, moduleDisabledNotice } from '../components/common.js';

const PLATFORM = { youtube: ['YouTube', 'Vídeo novo'], twitch: ['Twitch', 'Entrou ao vivo'] };
const VARS = { youtube: ['{name}', '{title}', '{url}'], twitch: ['{name}', '{title}', '{game}', '{url}', '{viewers}'] };

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Notificações', 'Avisa no Discord quando sai vídeo novo num canal do YouTube ou quando alguém entra ao vivo na Twitch.')}
    ${moduleDisabledNotice(ctx, 'notifications', 'Notificações (YouTube/Twitch)')}<div id="warn"></div>
    <div class="card"><div class="card-head"><div><h3>Avisos</h3><p class="muted small">O YouTube é verificado a cada 5 minutos e a Twitch a cada 2.</p></div><button class="btn btn-primary" id="new">${ic('plus')} Nova notificação</button></div><div class="card-body" id="list"></div></div>`);
  let data = { rows: [], twitchReady: false, defaults: {} };

  async function load() {
    const [d, chans] = await Promise.all([ctx.api.get(`${ctx.base}/feeds`), ctx.channels()]);
    data = d;
    const chanName = (id) => chans.find((c) => c.id === id)?.name || 'canal apagado';
    $('#warn', root).innerHTML = String(data.twitchReady ? '' : html`<div class="callout" style="margin-bottom:16px">Para a <strong>Twitch</strong>, o dono do bot precisa colocar <span class="kbd">TWITCH_CLIENT_ID</span> e <span class="kbd">TWITCH_CLIENT_SECRET</span> no .env do bot (app criado em dev.twitch.tv/console). O YouTube funciona sem chave.</div>`);
    const list = $('#list', root);
    if (!data.rows.length) { list.innerHTML = String(emptyState('Nenhuma notificação ainda.', 'megaphone')); return; }
    list.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>Canal</th><th>Avisa em</th><th>Última verificação</th><th>Situação</th><th></th></tr></thead><tbody>
      ${data.rows.map((f) => html`<tr><td><strong>${f.name || f.target}</strong><div class="muted small">${PLATFORM[f.platform][0]} · ${PLATFORM[f.platform][1]}${f.platform === 'twitch' && f.live ? html` <span class="badge danger">AO VIVO</span>` : ''}</div></td>
        <td>#${chanName(f.channel_id)}</td>
        <td class="nowrap">${f.last_check_at ? fmtRelative(f.last_check_at) : html`<span class="muted">ainda não</span>`}</td>
        <td>${f.last_error ? html`<span class="badge danger" title="${f.last_error}">Erro</span><div class="muted small">${f.last_error.slice(0, 80)}</div>` : f.enabled ? html`<span class="badge success">Ativo</span>` : html`<span class="badge">Pausado</span>`}</td>
        <td class="nowrap"><div class="btn-group"><button class="btn btn-ghost btn-sm" data-test="${f.id}">Testar</button><button class="btn btn-ghost btn-sm" data-edit="${f.id}">${ic('edit')}</button><button class="btn btn-ghost btn-sm" data-del="${f.id}">${ic('trash')}</button></div></td></tr>`)}</tbody></table></div>`);
  }

  async function editor(item) {
    const f = item ? { ...item } : { platform: 'youtube', target: '', channel_id: null, mention_role: null, message: '', enabled: true };
    const m = modal({
      title: item ? `Editar: ${item.name || item.target}` : 'Nova notificação',
      body: html`<div class="field"><label>Plataforma</label><div class="seg" id="platform">
          <button type="button" class="seg-btn ${f.platform === 'youtube' ? 'active' : ''}" data-p="youtube">YouTube</button>
          <button type="button" class="seg-btn ${f.platform === 'twitch' ? 'active' : ''}" data-p="twitch">Twitch</button></div></div>
        <div class="field"><label id="targetLabel">Canal</label><input class="input" id="target" value="${f.target}" maxlength="200"><span class="help" id="targetHelp"></span></div>
        <div class="field"><label>Avisar no canal</label><div id="channel"></div></div>
        <div class="field"><label>Marcar cargo (opcional)</label><div id="role"></div></div>
        <div class="field"><label>Mensagem (opcional)</label><textarea class="textarea" id="message" rows="3" maxlength="1000">${f.message}</textarea><span class="help" id="msgHelp"></span></div>
        ${toggleRow('enabled', f.enabled, 'Ativa', 'Desligue para pausar.')}`,
      actions: [{ label: 'Cancelar' }, { label: 'Salvar', class: 'btn-primary', onClick: async ({ button, close }) => {
        const body = { id: item?.id, platform, target: $('#target', m.root).value.trim(), channel_id: pick.channel.getValue(), mention_role: pick.role.getValue() || null, message: $('#message', m.root).value.trim(), enabled: $('[name=enabled]', m.root).checked };
        if (!body.target) return notify.warning(platform === 'youtube' ? 'Cole o link ou o @ do canal' : 'Escreva o nome do canal da Twitch');
        if (!body.channel_id) return notify.warning('Escolha o canal do aviso');
        const saved = await withLoading(button, () => ctx.api.post(`${ctx.base}/feeds`, body), { success: 'Notificação salva' });
        if (saved) { close(); load(); }
        return null;
      } }],
    });
    let platform = f.platform;
    const pick = {
      channel: mount(m.root, '#channel', await channelPicker(ctx, f.channel_id)),
      role: mount(m.root, '#role', await rolePicker(ctx, f.mention_role, { multiple: false, placeholder: 'Ninguém' })),
    };
    const sync = () => {
      $$seg(m.root).forEach((b) => b.classList.toggle('active', b.dataset.p === platform));
      $('#targetLabel', m.root).textContent = platform === 'youtube' ? 'Canal do YouTube' : 'Canal da Twitch';
      $('#target', m.root).placeholder = platform === 'youtube' ? 'https://youtube.com/@canal ou @canal' : 'gaules ou https://twitch.tv/gaules';
      $('#targetHelp', m.root).textContent = platform === 'youtube' ? 'Pode ser o link, o @ ou o ID que começa com UC.' : 'O nome que aparece no link twitch.tv/nome.';
      $('#msgHelp', m.root).textContent = `Vazio usa: "${data.defaults[platform] || ''}". Variáveis: ${VARS[platform].join(' ')}`;
    };
    const $$seg = (r) => [...r.querySelectorAll('#platform .seg-btn')];
    $('#platform', m.root).addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (b) { platform = b.dataset.p; sync(); } });
    sync();
  }

  $('#new', root).addEventListener('click', () => editor(null));
  $('#list', root).addEventListener('click', async (e) => {
    const b = e.target.closest('[data-edit],[data-del],[data-test]');
    if (!b) return;
    const f = data.rows.find((r) => r.id === Number(b.dataset.edit || b.dataset.del || b.dataset.test));
    if (b.dataset.edit) return editor(f);
    if (b.dataset.test) { const r = await withLoading(b, () => ctx.api.post(`${ctx.base}/feeds/${f.id}/test`, {})); if (r) notify.success('Mensagem de teste enviada'); return; }
    if (!(await confirmDialog({ title: 'Apagar notificação', message: `Parar de avisar sobre ${f.name || f.target}?`, confirmLabel: 'Apagar', danger: true }))) return;
    const r = await withLoading(b, () => ctx.api.del(`${ctx.base}/feeds/${f.id}`));
    if (r) { notify.success('Notificação apagada'); load(); }
  });
  await load();
}
