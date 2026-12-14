import { html, ic, $, notify, withLoading, fmtDate, fmtRelative, fmtNumber, pager, emptyState, debounce, toggleRow, confirmDialog, copyText, avatar } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount } from '../components/common.js';
import { qs } from '../api.js';

const NICK_MAX = 32;
/** Mesmas regras do bot (src/systems/set.js), para a prévia. */
function buildNickname(format, { name, id }) {
  const fill = (n) => String(format || '{id} | {nome}').replace(/\{tag\}/gi, '').replace(/\{(nome|name)\}/gi, n).replace(/\{id\}/gi, id || '')
    .replace(/\[\s*\]|\(\s*\)/g, '').replace(/\s+/g, ' ').replace(/^[\s|•·:\-–—/]+|[\s|•·:\-–—/]+$/g, '').trim();
  let nick = fill(name);
  if (nick.length > NICK_MAX) nick = fill(name.slice(0, Math.max(1, name.length - (nick.length - NICK_MAX))).trim());
  return nick.slice(0, NICK_MAX);
}

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('FiveM (cidade)', 'Liga a cidade ao Discord: quando a pessoa entra na cidade, o bot descobre o ID e o nome dela e muda o apelido no Discord. Também mantém um painel com status, jogadores, connect e próximo RR.')}
    <div id="switch"></div><div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);
  const full = !!ctx.guild.access?.full;

  const drawSwitch = () => {
    const on = ctx.guild.features?.fivem === true;
    $('#switch', root).innerHTML = String(html`<div class="card"><div class="card-body">${toggleRow('module-fivem', on, `Integração FiveM ${on ? 'ligada' : 'desligada'}`, 'Desligada, o bot ignora o script da cidade e não atualiza o status.')}</div></div>`);
    $('[name=module-fivem]', root).addEventListener('change', async (e) => {
      try {
        await ctx.saveSettings('modules', { fivem: e.target.checked });
        await ctx.refreshGuild();
        drawSwitch();
      } catch (err) { notify.error('Não foi possível mudar', err.message); e.target.checked = !e.target.checked; }
    });
  };
  drawSwitch();

  // ───────────── Conexão ─────────────
  async function connectView() {
    const o = await ctx.api.get(`${ctx.base}/fivem`);
    const sc = o.script;
    const state = !sc ? html`<span class="badge">Script não instalado</span>`
      : sc.online ? html`<span class="badge success">Cidade conectada</span>` : html`<span class="badge danger">Sem sinal da cidade</span>`;
    body.innerHTML = String(html`<div class="grid grid-4" style="margin-bottom:18px">
        <div class="card stat"><div class="stat-icon ${o.live.online ? 'success' : 'danger'}">${ic('server')}</div><div class="label">Cidade</div><div class="value">${o.live.online ? 'Online' : 'Offline'}</div></div>
        <div class="card stat"><div class="stat-icon">${ic('users')}</div><div class="label">Jogadores agora</div><div class="value">${o.live.online ? `${fmtNumber(o.live.players)}${o.live.maxPlayers ? `/${o.live.maxPlayers}` : ''}` : '—'}</div></div>
        <div class="card stat"><div class="stat-icon">${ic('idcard')}</div><div class="label">Contas ligadas</div><div class="value">${fmtNumber(o.linked)}</div></div>
        <div class="card stat"><div class="stat-icon">${ic('clock')}</div><div class="label">Próximo RR</div><div class="value" style="font-size:1.2rem">${o.nextRestart ? new Date(o.nextRestart).toLocaleString('pt-BR', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : '—'}</div></div></div>
      <div class="card"><div class="card-head"><div><h3>Script da cidade</h3><p class="muted small">É o que faz a mágica: o script manda para o bot o ID e o nome de quem está na cidade e o número de jogadores.</p></div>${state}</div><div class="card-body">
        ${sc ? html`<div class="kv" style="margin-bottom:16px"><div><span>Último sinal</span>${sc.lastSeen ? `${fmtRelative(sc.lastSeen)} (${fmtDate(sc.lastSeen)})` : 'nunca'}</div>${sc.hostname ? html`<div><span>Servidor</span>${sc.hostname}</div>` : ''}${sc.version ? html`<div><span>Versão do script</span>${sc.version}</div>` : ''}</div>` : ''}
        ${full ? html`<ol style="margin:0 0 16px 18px;line-height:1.9">
          <li>Escolha o framework da sua cidade e clique em <strong>Baixar script</strong>.</li>
          <li>Extraia o zip na pasta <span class="kbd">resources</span> da cidade (fica <span class="kbd">resources/drn_bridge</span>).</li>
          <li>No <span class="kbd">server.cfg</span>, adicione <span class="kbd">ensure drn_bridge</span> depois do framework (vrp, qb-core ou es_extended).</li>
          <li>Reinicie a cidade. No console deve aparecer <span class="kbd">[DRN] Conectado ao bot!</span></li></ol>
        <div class="form-grid"><div class="field"><label>Framework da cidade</label><select class="select" id="framework">${Object.entries(o.frameworks).map(([k, l]) => html`<option value="${k}">${l}</option>`)}</select>
          <span class="help">O ID que vai para o apelido: Creative = passaporte · vRPex = user_id · QBCore = citizenid/cid · ESX e sem framework = ID do servidor.</span></div>
          <div class="field"><label>&nbsp;</label><div class="btn-group"><button class="btn btn-primary" id="download">${ic('download')} Baixar script</button></div></div></div>
        <div class="field" style="margin-top:8px"><label>Endereço do bot (já vem no script)</label><div class="row-item"><input class="input mono" style="flex:1;min-width:0" readonly value="${o.apiUrl}"><button class="btn btn-ghost btn-sm" id="copyUrl">${ic('copy')}</button></div></div>
        <div class="field"><label>Chave secreta (já vem no script)</label><div class="row-item"><input class="input mono" style="flex:1;min-width:0" id="token" readonly value="${o.connected ? '••••••••••••••••••••' : 'ainda não gerada'}">
          <button class="btn btn-ghost btn-sm" id="showToken">${ic('eye')} Mostrar</button><button class="btn btn-ghost btn-sm" id="newToken">${ic('refresh')} Gerar nova</button></div>
          <span class="help">Não mostre para ninguém: com ela dá para mudar apelidos no seu servidor. Gerou uma nova? Baixe o script de novo e troque o <span class="kbd">config.lua</span> na cidade.</span></div>`
        : html`<div class="callout">Só quem tem acesso total ao painel pode baixar o script e ver a chave.</div>`}
      </div></div>`);
    if (!full) return;
    $('#copyUrl', body).addEventListener('click', () => copyText(o.apiUrl));
    $('#showToken', body).addEventListener('click', async (e) => {
      const r = await withLoading(e.currentTarget, () => ctx.api.get(`${ctx.base}/fivem/token`));
      if (r) { $('#token', body).value = r.token; copyText(r.token); }
    });
    $('#newToken', body).addEventListener('click', async (e) => {
      if (o.connected && !(await confirmDialog({ title: 'Gerar chave nova?', message: 'A chave antiga para de funcionar na hora: a cidade só volta a conversar com o bot depois que você trocar o config.lua.', confirmLabel: 'Gerar nova', danger: true }))) return;
      const r = await withLoading(e.currentTarget, () => ctx.api.post(`${ctx.base}/fivem/token`, {}), { success: 'Chave nova gerada' });
      if (r) connectView();
    });
    $('#download', body).addEventListener('click', async (e) => {
      const r = await withLoading(e.currentTarget, () => ctx.api.get(`${ctx.base}/fivem/script${qs({ framework: $('#framework', body).value })}`));
      if (!r) return;
      const bytes = Uint8Array.from(atob(r.base64), (c) => c.charCodeAt(0));
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
      a.download = r.filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      if (!o.connected) setTimeout(() => connectView().catch(() => {}), 300);
    });
  }

  // ───────────── Apelido e whitelist ─────────────
  async function nickView() {
    const s = await ctx.settings('fivem');
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Apelido automático</h3><p class="muted small">Quando a pessoa entra na cidade, o bot troca o apelido dela no Discord.</p></div></div><div class="card-body">
        ${toggleRow('rename', s.rename, 'Mudar o apelido no Discord', 'O bot precisa de "Gerenciar apelidos" e o cargo dele tem que estar acima do cargo da pessoa.')}
        <div class="form-grid" style="margin-top:12px">
          <div class="field"><label>Formato</label><input class="input" id="nicknameFormat" maxlength="60" value="${s.nicknameFormat}"><span class="help"><span class="kbd">{id}</span> = ID na cidade · <span class="kbd">{nome}</span> = nome do personagem. Máximo 32 letras no Discord.</span></div>
          <div class="field"><label>Prévia</label><div class="input mono" id="preview" style="display:flex;align-items:center"></div></div>
          <div class="field"><label>Quando mudar</label><select class="select" id="renameMode"><option value="always" ${s.renameMode === 'always' ? 'selected' : ''}>Sempre que entrar (mantém atualizado)</option><option value="first" ${s.renameMode === 'first' ? 'selected' : ''}>Só na primeira vez</option></select></div>
          <div class="field"><label>Cargo(s) na primeira entrada</label><div id="linkedRoles"></div><span class="help">Opcional. Ex.: "Cidadão".</span></div>
        </div></div></div>
      <div class="card"><div class="card-head"><div><h3>Whitelist na cidade</h3></div></div><div class="card-body">
        ${toggleRow('whitelistSync', s.whitelistSync, 'Liberar a whitelist na cidade quando aprovar no Discord', 'Usa o ID que a pessoa informou na whitelist do Discord. O script grava no banco da cidade (Creative e vRPex já vêm prontos).')}
        ${toggleRow('requireWhitelist', s.requireWhitelist, 'Só deixar entrar quem tem o cargo de aprovado no Discord', 'O script confere o Discord da pessoa ao conectar. Precisa baixar o script de novo depois de mudar.')}
        <div class="form-grid" style="margin-top:12px">
          <div class="field"><label>Cargos que podem entrar</label><div id="allowedRoles"></div><span class="help">Vazio: usa o cargo de aprovado da página Whitelist.</span></div>
          <div class="field"><label>Mensagem para quem não pode entrar</label><input class="input" id="deniedMessage" maxlength="300" value="${s.deniedMessage}"></div>
        </div></div>
      <div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>`);
    const pick = {
      linkedRoles: mount(body, '#linkedRoles', await rolePicker(ctx, s.linkedRoles, { manageableOnly: true })),
      allowedRoles: mount(body, '#allowedRoles', await rolePicker(ctx, s.allowedRoles)),
    };
    const preview = () => { $('#preview', body).textContent = buildNickname($('#nicknameFormat', body).value, { name: 'Lucas Andrade', id: '1532' }) || '—'; };
    $('#nicknameFormat', body).addEventListener('input', preview);
    preview();
    $('#save', body).addEventListener('click', (e) => withLoading(e.currentTarget, () => ctx.saveSettings('fivem', {
      ...Object.fromEntries(Object.entries(pick).map(([k, p]) => [k, p.getValue()])),
      rename: $('[name=rename]', body).checked, nicknameFormat: $('#nicknameFormat', body).value.trim(), renameMode: $('#renameMode', body).value,
      whitelistSync: $('[name=whitelistSync]', body).checked, requireWhitelist: $('[name=requireWhitelist]', body).checked,
      deniedMessage: $('#deniedMessage', body).value.trim() || 'Você ainda não foi aprovado na whitelist.',
    }), { success: 'Salvo' }));
  }

  // ───────────── Embed de status ─────────────
  async function statusView() {
    const s = await ctx.settings('fivem');
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Painel de status da cidade</h3><p class="muted small">Uma mensagem fixa no canal que se atualiza sozinha a cada minuto: online/offline, jogadores, próximo RR e connect.</p></div>
        <button class="btn btn-primary" id="publish">${ic('send')} ${s.statusMessageId ? 'Atualizar agora' : 'Publicar'}</button></div><div class="card-body"><div class="form-grid">
        <div class="field"><label>Canal</label><div id="statusChannel"></div></div>
        <div class="field"><label>Nome da cidade</label><input class="input" id="serverName" maxlength="100" value="${s.serverName}"></div>
        <div class="field"><label>Connect</label><input class="input" id="connect" maxlength="120" value="${s.connect}" placeholder="cfx.re/join/abc123 ou 123.45.67.89:30120"><span class="help">Com cfx.re/join, aparece também o botão "Conectar".</span></div>
        <div class="field"><label>IP:porta da cidade (opcional)</label><input class="input" id="endpoint" maxlength="120" value="${s.endpoint}" placeholder="123.45.67.89:30120"><span class="help">Só para ler os jogadores quando o script não está instalado.</span></div>
        <div class="field"><label>Horários de RR</label><input class="input" id="restartTimes" value="${s.restartTimes.join(', ')}" placeholder="06:00, 14:00, 22:00"><span class="help">Separe por vírgula. Usa o fuso das Configurações.</span></div>
        <div class="field"><label>Cor</label><input class="input" type="color" id="color" value="${s.color}"></div>
        <div class="field" style="grid-column:1/-1"><label>Descrição (opcional)</label><textarea class="textarea" id="description" rows="3" maxlength="1000">${s.description}</textarea></div>
        <div class="field" style="grid-column:1/-1"><label>Imagem (opcional)</label><input class="input" id="image" maxlength="500" value="${s.image}" placeholder="https://..."></div>
      </div></div><div class="modal-foot"><button class="btn btn-ghost" id="save">${ic('save')} Salvar</button></div></div>`);
    const channel = mount(body, '#statusChannel', await channelPicker(ctx, s.statusChannel));
    const collect = () => ({
      statusChannel: channel.getValue() || null, serverName: $('#serverName', body).value.trim() || 'Minha Cidade',
      connect: $('#connect', body).value.trim(), endpoint: $('#endpoint', body).value.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''),
      restartTimes: $('#restartTimes', body).value.split(/[,;\s]+/).map((t) => t.trim()).filter(Boolean).map((t) => (/^\d:\d\d$/.test(t) ? `0${t}` : t)),
      color: $('#color', body).value, description: $('#description', body).value.trim(), image: $('#image', body).value.trim(),
    });
    $('#save', body).addEventListener('click', (e) => withLoading(e.currentTarget, () => ctx.saveSettings('fivem', collect()), { success: 'Salvo. O painel no Discord atualiza em instantes.' }));
    $('#publish', body).addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      if (!channel.getValue()) return notify.warning('Escolha o canal do painel de status.');
      if (!(await withLoading(btn, () => ctx.saveSettings('fivem', collect())))) return;
      if (ctx.guild.features?.fivem !== true) {
        if (!(await confirmDialog({ title: 'Ligar a integração?', message: 'A integração FiveM está desligada. Quer ligar agora?', confirmLabel: 'Ligar' }))) return;
        await ctx.saveSettings('modules', { fivem: true }); await ctx.refreshGuild(); drawSwitch();
      }
      const r = await withLoading(btn, () => ctx.api.post(`${ctx.base}/fivem/status/publish`, {}), { success: 'Painel de status publicado' });
      if (r) statusView();
    });
  }

  // ───────────── Jogadores ─────────────
  async function playersView() {
    let search = '';
    let online = false;
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div class="btn-group">
        <input class="input" id="search" placeholder="Buscar por nome, ID na cidade ou ID do Discord" style="width:320px">
        <label class="small" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="online"> Só quem está na cidade agora</label></div></div>
      <div class="card-body" id="table"></div></div>`);
    const table = $('#table', body);
    const load = async (page = 1) => {
      const data = await ctx.api.get(`${ctx.base}/fivem/links${qs({ page, search, online: online ? 1 : undefined })}`);
      if (!data.rows.length) { table.innerHTML = String(emptyState(search || online ? 'Ninguém encontrado.' : 'Ninguém ligado ainda. As contas aparecem aqui quando as pessoas entram na cidade com o script instalado.', 'users')); return; }
      table.innerHTML = String(html`<div class="table-wrap"><table class="table"><thead><tr><th>Discord</th><th>ID na cidade</th><th>Personagem</th><th>Apelido no Discord</th><th>Primeira vez</th><th>Última vez</th><th></th></tr></thead><tbody>
        ${data.rows.map((r) => html`<tr><td><div style="display:flex;gap:8px;align-items:center">${r.member ? avatar(r.member.avatar, r.member.name) : ''}<div><strong>${r.member?.name || 'Saiu do servidor'}</strong><div class="subtle small">${r.discord_id}</div></div></div></td>
          <td class="mono">${r.game_id}</td><td>${r.name || '—'}</td><td class="mono">${r.member?.nickname || '—'}</td>
          <td title="${fmtDate(r.first_seen)}">${fmtRelative(r.first_seen)}</td>
          <td>${r.online ? html`<span class="badge success">Na cidade</span>` : html`<span title="${fmtDate(r.last_seen)}">${fmtRelative(r.last_seen)}</span>`}</td>
          <td class="actions">${full ? html`<button class="btn btn-ghost btn-xs" data-del="${r.discord_id}" title="Desligar">${ic('trash')}</button>` : ''}</td></tr>`)}
      </tbody></table></div><div id="pg"></div>`);
      $('#pg', table).appendChild(pager(data, load));
      table.onclick = async (e) => {
        const b = e.target.closest('[data-del]');
        if (!b || !(await confirmDialog({ title: 'Desligar esta conta?', message: 'Na próxima vez que a pessoa entrar na cidade, ela é ligada de novo (e conta como primeira vez).', confirmLabel: 'Desligar', danger: true }))) return;
        if (await withLoading(b, () => ctx.api.del(`${ctx.base}/fivem/links/${b.dataset.del}`), { success: 'Conta desligada' })) load(data.page);
      };
    };
    $('#search', body).addEventListener('input', debounce((e) => { search = e.target.value.trim(); load(); }));
    $('#online', body).addEventListener('change', (e) => { online = e.target.checked; load(); });
    ctx.on('fivem:linked', () => load());
    await load();
  }

  const views = { connect: connectView, nick: nickView, status: statusView, players: playersView };
  const show = (id) => views[id]().catch((err) => notify.error('Erro', err.message));
  $('#tabs', root).replaceWith(tabs([{ id: 'connect', label: 'Conexão' }, { id: 'nick', label: 'Apelido e whitelist' }, { id: 'status', label: 'Painel de status' }, { id: 'players', label: 'Jogadores' }], 'connect', show));
  await show('connect');
}
