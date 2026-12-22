import { html, ic, $, $$, notify, withLoading, fmtDate, fmtRelative, fmtNumber, emptyState, toggleRow, confirmDialog } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount, editorFor } from '../components/common.js';

const ACTIONS = [['delete', 'Apagar a mensagem'], ['warn', 'Apagar e advertir'], ['timeout', 'Apagar e castigar'], ['kick', 'Apagar e expulsar'], ['ban', 'Apagar e banir']];
const PERMS = {
  ManageMessages: 'Gerenciar mensagens (automod)', ModerateMembers: 'Castigar membros', KickMembers: 'Expulsar membros', BanMembers: 'Banir membros',
  ManageRoles: 'Gerenciar cargos (verificação, anti-nuke)', ManageChannels: 'Gerenciar canais (trancar no raid)', ViewAuditLog: 'Ver registro de auditoria (anti-nuke)', ManageGuild: 'Gerenciar servidor (ver convites)',
};
const MODULES = { automod: 'Automod', antiraid: 'Anti-raid', antinuke: 'Anti-nuke', verification: 'Verificação' };

const select = (id, options, value) => html`<select class="select" id="${id}">${options.map(([v, l]) => html`<option value="${v}" ${String(v) === String(value) ? 'selected' : ''}>${l}</option>`)}</select>`;
const num = (id, value, min, max, step = 1) => html`<input class="input" type="number" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}">`;
const val = (root, id) => $(`#${id}`, root).value;
const int = (root, id) => Number($(`#${id}`, root).value);
const lines = (text) => text.split(/[\n,]/).map((x) => x.trim()).filter(Boolean);

export async function render(root, ctx) {
  root.innerHTML = String(html`${pageHead('Proteção', 'Automod, anti-raid, anti-nuke e verificação com captcha. Protege o servidor sozinho, 24 horas por dia.')}
    <div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);

  /** Card com o interruptor do módulo (salvo em Configurações → Módulos). */
  async function moduleSwitch(feature, description) {
    const on = ctx.guild.features?.[feature] === true;
    return html`<div class="card"><div class="card-body">${toggleRow(`module-${feature}`, on, `${MODULES[feature]} ${on ? 'ligado' : 'desligado'}`, description)}</div></div>`;
  }
  function wireSwitch(feature) {
    const input = $(`[name=module-${feature}]`, body);
    input?.addEventListener('change', async () => {
      try {
        await ctx.saveSettings('modules', { [feature]: input.checked });
        await ctx.refreshGuild();
        input.closest('.toggle-row').querySelector('.t')?.replaceChildren(`${MODULES[feature]} ${input.checked ? 'ligado' : 'desligado'}`);
        notify.success(`${MODULES[feature]} ${input.checked ? 'ligado' : 'desligado'}`);
      } catch (err) {
        input.checked = !input.checked;
        notify.error('Não foi possível mudar', err.message);
      }
    });
  }

  async function overviewView() {
    const [s, ev, am, ar, an] = await Promise.all([ctx.api.get(`${ctx.base}/protection/status`), ctx.api.get(`${ctx.base}/protection/events`), ctx.settings('automod'), ctx.settings('antiraid'), ctx.settings('antinuke')]);
    const missing = Object.entries(s.perms).filter(([, ok]) => !ok);
    // Nota de segurança (0 a 100) e o que falta para subir.
    const checks = [
      [s.modules.automod, 20, 'Ligar o automod'],
      [s.modules.antinuke, 20, 'Ligar o anti-nuke'],
      [s.modules.antiraid, 15, 'Ligar o anti-raid'],
      [s.modules.verification, 10, 'Ligar a verificação com captcha'],
      [am.scam?.enabled, 10, 'Ligar o filtro de golpes no automod'],
      [!!(ar.alertChannel || an.alertChannel), 10, 'Escolher um canal de alertas (anti-raid ou anti-nuke)'],
      [!missing.length, 15, 'Dar ao bot as permissões que faltam'],
    ];
    const score = checks.reduce((n, [ok, pts]) => n + (ok ? pts : 0), 0);
    const level = score >= 85 ? ['Excelente', 'success'] : score >= 60 ? ['Boa', 'success'] : score >= 35 ? ['Fraca', 'warning'] : ['Desprotegido', 'danger'];
    body.innerHTML = String(html`
      ${s.lockdown ? html`<div class="callout warning" style="margin-bottom:18px;display:flex;align-items:center;gap:12px;justify-content:space-between">
        <div>${ic('lock')} <strong>Servidor trancado</strong> por ${s.lockdown.by} ${fmtRelative(s.lockdown.at)}. ${s.lockdown.channels.length} canal(is) sem mensagens.</div>
        <button class="btn btn-primary btn-sm" id="unlock">Destrancar</button></div>` : ''}
      <div class="card sec-score"><div class="card-body sec-score-body">
        <div class="score-ring ${level[1]}" style="--p:${score}"><div><strong>${score}</strong><span>de 100</span></div></div>
        <div>
          <h3 style="margin:0 0 4px">Nível de segurança: ${level[0]}</h3>
          ${checks.some(([ok]) => !ok) ? html`<ul class="checklist" style="margin:6px 0 12px">${checks.filter(([ok]) => !ok).map(([, pts, label]) => html`<li class="bad">${ic('x')} ${label} <span class="muted small">(+${pts})</span></li>`)}</ul>` : html`<p class="muted" style="margin:6px 0 12px">Tudo ligado. Seu servidor está bem protegido.</p>`}
          <div style="display:flex;flex-wrap:wrap;gap:8px">
            <button class="btn btn-ghost btn-sm" data-preset="basico">${ic('shield')} Proteção básica</button>
            <button class="btn btn-primary btn-sm" data-preset="forte">${ic('shield')} Proteção forte</button>
            <button class="btn btn-danger btn-sm" data-preset="maximo">${ic('shield')} Proteção máxima</button>
            ${s.lockdown ? '' : html`<button class="btn btn-ghost btn-sm" id="lock">${ic('lock')} Trancar servidor agora</button>`}
          </div>
          <p class="help" style="margin-top:8px">Os botões de proteção ligam e ajustam automod, anti-raid e anti-nuke de uma vez. Depois dá para mudar cada detalhe nas abas. "Trancar servidor" deixa só a equipe mandar mensagem, para usar num ataque.</p>
        </div></div></div>
      
      ${s.raid.active ? html`<div class="callout danger" style="margin-bottom:18px;display:flex;align-items:center;gap:12px;justify-content:space-between">
        <div>${ic('shield')} <strong>Modo raid ligado</strong> até ${fmtDate(s.raid.until)}. ${s.raid.caught} pessoa(s) barradas.</div>
        <button class="btn btn-danger btn-sm" id="stopRaid">Desligar modo raid</button></div>` : ''}
      <div class="grid grid-4" style="margin-bottom:18px">
        ${Object.entries(MODULES).map(([k, label]) => html`<div class="card stat"><div class="stat-icon ${s.modules[k] ? 'success' : ''}">${ic(k === 'verification' ? 'check' : 'shield')}</div>
          <div class="label">${label}</div><div class="value" style="font-size:18px">${s.modules[k] ? 'Ligado' : 'Desligado'}</div></div>`)}
      </div>
      <div class="grid grid-2">
        <div class="card"><div class="card-head"><div><h3>Permissões do bot</h3><p>O que o bot precisa para proteger o servidor.</p></div></div><div class="card-body">
          ${missing.length ? html`<div class="callout warning" style="margin-bottom:12px">Faltam ${missing.length} permissão(ões). Dê a permissão ao cargo do bot e deixe esse cargo <strong>acima</strong> dos cargos dos membros.</div>` : html`<div class="callout success" style="margin-bottom:12px">${ic('check')} O bot tem todas as permissões necessárias.</div>`}
          <ul class="checklist">${Object.entries(s.perms).map(([k, ok]) => html`<li class="${ok ? 'ok' : 'bad'}">${ic(ok ? 'check' : 'x')} ${PERMS[k]}</li>`)}</ul>
        </div></div>
        <div class="card"><div class="card-head"><div><h3>Últimos 7 dias</h3></div></div><div class="card-body">
          <div class="stat"><div class="label">Mensagens barradas pelo automod</div><div class="value">${fmtNumber(s.automodWeek)}</div></div>
        </div></div>
      </div>
      <div class="card"><div class="card-head"><div><h3>Atividade recente</h3><p>Tudo o que a proteção fez. Para receber também num canal, escolha o canal de "Automod e proteção" em Logs.</p></div></div><div class="card-body">
        ${ev.rows.length ? html`<div class="table-wrap"><table class="table"><thead><tr><th>Evento</th><th>Detalhes</th><th>Quando</th></tr></thead><tbody>
          ${ev.rows.map((e) => html`<tr><td class="nowrap"><strong>${e.title}</strong></td>
            <td style="max-width:520px"><div class="small">${(e.summary || '').replace(/<@!?(\d+)>/g, '@$1').replace(/<#(\d+)>/g, '#$1')}</div>
              ${e.fields.filter((f) => f.name !== 'Mensagem').map((f) => html`<span class="muted small">${f.name}: ${f.value} · </span>`)}</td>
            <td class="nowrap" title="${fmtDate(e.created_at)}">${fmtRelative(e.created_at)}</td></tr>`)}</tbody></table></div>` : emptyState('Nada aconteceu ainda. Tudo tranquilo por aqui.', 'shield')}
      </div></div>`);
    const PRESET_TEXT = {
      basico: 'Liga o automod (spam, convites, menções e golpes) e o anti-nuke. Bom para servidores pequenos.',
      forte: 'Liga automod, anti-raid e anti-nuke com limites mais rígidos. Contas com menos de 3 dias ficam de castigo. Recomendado.',
      maximo: 'Tudo no mais rígido: contas com menos de 7 dias são expulsas, raid tranca os canais, golpes dão banimento. Bom durante ataques.',
    };
    $$('[data-preset]', body).forEach((b) => b.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const level = b.dataset.preset;
      if (!(await confirmDialog({ title: b.textContent.trim(), message: `${PRESET_TEXT[level]} As configurações atuais dessas abas serão trocadas.`, confirmLabel: 'Aplicar' }))) return;
      await withLoading(btn, async () => { await ctx.api.post(`${ctx.base}/protection/preset`, { level }); await ctx.refreshGuild(); await overviewView(); }, { success: 'Proteção aplicada' });
    }));
    $('#lock', body)?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      if (!(await confirmDialog({ title: 'Trancar o servidor?', message: 'Ninguém fora da equipe vai conseguir mandar mensagem nos canais até você destrancar. Use durante um ataque ou bagunça.', confirmLabel: 'Trancar', danger: true }))) return;
      await withLoading(btn, async () => { await ctx.api.post(`${ctx.base}/protection/lockdown`, { lock: true }); await overviewView(); }, { success: 'Servidor trancado' });
    });
    $('#unlock', body)?.addEventListener('click', (e) => withLoading(e.currentTarget, async () => { await ctx.api.post(`${ctx.base}/protection/lockdown`, { lock: false }); await overviewView(); }, { success: 'Servidor destrancado' }));
    $('#stopRaid', body)?.addEventListener('click', (e) => withLoading(e.currentTarget, async () => { await ctx.api.post(`${ctx.base}/protection/raid/stop`); await overviewView(); }, { success: 'Modo raid desligado' }));
  }

  const ruleCard = (key, title, help, s, extra = '') => html`<div class="rule ${s[key].enabled ? 'on' : ''}" data-rule="${key}">
    <div class="rule-head">${toggleRow(`rule-${key}`, s[key].enabled, title, help)}</div>
    <div class="form-grid rule-body">${extra}<div class="field"><label>Ação</label>${select(`${key}-action`, ACTIONS, s[key].action)}</div></div></div>`;

  async function automodView() {
    const s = await ctx.settings('automod');
    body.innerHTML = String(html`${await moduleSwitch('automod', 'Filtros instantâneos e gratuitos (não usam IA). A equipe (admins, moderadores e quem pode gerenciar mensagens) nunca é afetada.')}
      <div class="card"><div class="card-head"><div><h3>Filtros</h3><p>Ligue os filtros que quiser e escolha o que acontece com quem quebrar a regra. Toda ação apaga a mensagem.</p></div></div><div class="card-body rules">
        ${ruleCard('spam', 'Spam', 'Muitas mensagens seguidas em pouco tempo.', s, html`<div class="field"><label>Mensagens</label>${num('spam-messages', s.spam.messages, 3, 30)}</div><div class="field"><label>Em quantos segundos</label>${num('spam-seconds', s.spam.seconds, 2, 60)}</div>`)}
        ${ruleCard('duplicates', 'Mensagens repetidas', 'A mesma mensagem enviada várias vezes seguidas.', s, html`<div class="field"><label>Repetições</label>${num('duplicates-count', s.duplicates.count, 2, 20)}</div>`)}
        ${ruleCard('invites', 'Convites de outros servidores', 'Links discord.gg de outros servidores. Convites deste servidor são liberados.', s)}
        ${ruleCard('links', 'Links', 'Qualquer link fora da lista de sites liberados.', s, html`<div class="field" style="grid-column:1/-1"><label>Sites liberados (um por linha)</label><textarea class="textarea" id="links-allowed" rows="3" placeholder="youtube.com">${s.links.allowed.join('\n')}</textarea><span class="help">Subdomínios contam: "youtube.com" libera "m.youtube.com".</span></div>`)}
        ${ruleCard('words', 'Palavras proibidas', 'Palavrões, ofensas ou o que você quiser bloquear. Pega também com acentos, números no lugar de letras (p4l4vr4) e pontos no meio.', s, html`<div class="field" style="grid-column:1/-1"><label>Palavras (uma por linha)</label><textarea class="textarea" id="words-list" rows="4">${s.words.list.join('\n')}</textarea></div>`)}
        ${ruleCard('caps', 'Excesso de maiúsculas', 'MENSAGENS GRITANDO.', s, html`<div class="field"><label>% de maiúsculas</label>${num('caps-percent', s.caps.percent, 30, 100)}</div><div class="field"><label>Só em mensagens com pelo menos (letras)</label>${num('caps-minLength', s.caps.minLength, 4, 500)}</div>`)}
        ${ruleCard('mentions', 'Menções em massa', 'Marcar muita gente de uma vez.', s, html`<div class="field"><label>Máximo de menções</label>${num('mentions-max', s.mentions.max, 1, 50)}</div>`)}
        ${ruleCard('emojis', 'Excesso de emojis', 'Mensagens cheias de emojis.', s, html`<div class="field"><label>Máximo de emojis</label>${num('emojis-max', s.emojis.max, 1, 100)}</div>`)}
        ${ruleCard('scam', 'Golpes e links falsos', 'Links que imitam Discord, Steam ou Nitro (ex.: d1scord-gift.com) e mensagens com @everyone oferecendo prêmio com link. Recomendado: banir.', s)}
        ${ruleCard('newlines', 'Linhas demais', 'Mensagens enormes, com muitas quebras de linha, que sujam o chat.', s, html`<div class="field"><label>Máximo de linhas</label>${num('newlines-max', s.newlines.max, 3, 100)}</div>`)}
      </div></div>
      <div class="card"><div class="card-head"><div><h3>Geral</h3></div></div><div class="card-body"><div class="form-grid">
        <div class="field"><label>Tempo do castigo</label>${select('timeoutMinutes', [[1, '1 minuto'], [5, '5 minutos'], [10, '10 minutos'], [30, '30 minutos'], [60, '1 hora'], [360, '6 horas'], [1440, '1 dia'], [10080, '1 semana']], s.timeoutMinutes)}<span class="help">Usado quando a ação é "Apagar e castigar".</span></div>
        <div class="field"><label>Cargos ignorados</label><div id="ignoredRoles"></div></div>
        <div class="field"><label>Canais ignorados</label><div id="ignoredChannels"></div><span class="help">Escolher uma categoria vale para os canais dela.</span></div>
      </div>${toggleRow('notifyUser', s.notifyUser, 'Avisar no canal', 'Mostra por 6 segundos um aviso para a pessoa dizendo por que a mensagem sumiu.')}</div>
      <div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>
      <div class="card"><div class="card-head"><div><h3>Testar</h3><p>Veja se uma mensagem seria barrada pelos filtros <strong>salvos</strong>. Ninguém é punido no teste.</p></div></div><div class="card-body">
        <div style="display:flex;gap:10px"><input class="input" id="testText" placeholder="Digite uma mensagem de exemplo"><button class="btn btn-ghost" id="test">${ic('zap')} Testar</button></div>
        <div id="testResult" style="margin-top:12px"></div></div></div>`);
    wireSwitch('automod');
    const pick = {
      ignoredRoles: mount(body, '#ignoredRoles', await rolePicker(ctx, s.ignoredRoles)),
      ignoredChannels: mount(body, '#ignoredChannels', await channelPicker(ctx, s.ignoredChannels, { multiple: true, kind: 'any' })),
    };
    $$('[data-rule] .rule-head input', body).forEach((i) => i.addEventListener('change', () => i.closest('.rule').classList.toggle('on', i.checked)));
    const rule = (key, extra = {}) => ({ enabled: $(`[name=rule-${key}]`, body).checked, action: val(body, `${key}-action`), ...extra });
    $('#save', body).addEventListener('click', (e) => {
      const data = {
        ignoredRoles: pick.ignoredRoles.getValue(),
        ignoredChannels: pick.ignoredChannels.getValue(),
        timeoutMinutes: int(body, 'timeoutMinutes'),
        notifyUser: $('[name=notifyUser]', body).checked,
        spam: rule('spam', { messages: int(body, 'spam-messages'), seconds: int(body, 'spam-seconds') }),
        duplicates: rule('duplicates', { count: int(body, 'duplicates-count') }),
        invites: rule('invites'),
        links: rule('links', { allowed: lines(val(body, 'links-allowed')).map((d) => d.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '')) }),
        words: rule('words', { list: lines(val(body, 'words-list')) }),
        caps: rule('caps', { percent: int(body, 'caps-percent'), minLength: int(body, 'caps-minLength') }),
        mentions: rule('mentions', { max: int(body, 'mentions-max') }),
        emojis: rule('emojis', { max: int(body, 'emojis-max') }),
        scam: rule('scam'),
        newlines: rule('newlines', { max: int(body, 'newlines-max') }),
      };
      return withLoading(e.currentTarget, () => ctx.saveSettings('automod', data), { success: 'Automod salvo' });
    });
    $('#test', body).addEventListener('click', (e) => withLoading(e.currentTarget, async () => {
      const r = await ctx.api.post(`${ctx.base}/protection/automod/test`, { text: val(body, 'testText') });
      $('#testResult', body).innerHTML = String(r.blocked
        ? html`<div class="callout danger">${ic('x')} Seria barrada: <strong>${r.label}</strong> (${r.detail}). Ação: ${Object.fromEntries(ACTIONS)[r.action]}.</div>`
        : html`<div class="callout success">${ic('check')} Passaria normalmente.</div>`);
    }));
  }

  async function antiraidView() {
    const s = await ctx.settings('antiraid');
    body.innerHTML = String(html`${await moduleSwitch('antiraid', 'Detecta muita gente entrando de uma vez (raid) e barra contas novas ou sem foto.')}
      <div class="card"><div class="card-head"><div><h3>Raid</h3><p>Se muita gente entrar de uma vez, o bot liga o <strong>modo raid</strong> por alguns minutos e trata quem entrar.</p></div></div><div class="card-body"><div class="form-grid">
        <div class="field"><label>Entradas</label>${num('joinLimit', s.joinLimit, 3, 200)}<span class="help">Quantas pessoas entrando...</span></div>
        <div class="field"><label>Em quantos segundos</label>${num('joinSeconds', s.joinSeconds, 3, 600)}<span class="help">...dentro deste tempo liga o modo raid.</span></div>
        <div class="field"><label>Quem entrar no modo raid</label>${select('raidAction', [['timeout', 'Fica de castigo'], ['kick', 'É expulso'], ['ban', 'É banido'], ['none', 'Nada (só avisar)']], s.raidAction)}</div>
        <div class="field"><label>Duração do modo raid</label>${select('raidMinutes', [[5, '5 minutos'], [10, '10 minutos'], [15, '15 minutos'], [30, '30 minutos'], [60, '1 hora'], [180, '3 horas']], s.raidMinutes)}</div>
      </div>${toggleRow('lockChannels', s.lockChannels, 'Trancar os canais durante o raid', 'Ninguém (exceto a equipe) consegue mandar mensagem até o fim do modo raid. Os canais voltam ao normal sozinhos.')}</div></div>
      <div class="card"><div class="card-head"><div><h3>Contas suspeitas</h3><p>Valem sempre, mesmo sem raid.</p></div></div><div class="card-body"><div class="form-grid">
        <div class="field"><label>Idade mínima da conta</label>${select('minAccountAgeDays', [[0, 'Sem mínimo'], [1, '1 dia'], [3, '3 dias'], [7, '7 dias'], [14, '14 dias'], [30, '30 dias'], [90, '90 dias']], s.minAccountAgeDays)}</div>
        <div class="field"><label>Conta nova demais</label>${select('youngAccountAction', [['kick', 'Expulsar (pode voltar depois)'], ['timeout', 'Castigo de 1 hora'], ['ban', 'Banir']], s.youngAccountAction)}</div>
        <div class="field"><label>Conta sem foto de perfil</label>${select('noAvatarAction', [['none', 'Deixar entrar'], ['timeout', 'Castigo de 1 hora'], ['kick', 'Expulsar']], s.noAvatarAction)}</div>
      </div></div></div>
      <div class="card"><div class="card-head"><div><h3>Alertas</h3></div></div><div class="card-body"><div class="form-grid">
        <div class="field"><label>Canal de alertas</label><div id="alertChannel"></div><span class="help">Use um canal só da equipe.</span></div>
        <div class="field"><label>Cargos avisados quando um raid começa</label><div id="alertRoles"></div></div>
      </div></div><div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>`);
    wireSwitch('antiraid');
    const pick = { alertChannel: mount(body, '#alertChannel', await channelPicker(ctx, s.alertChannel)), alertRoles: mount(body, '#alertRoles', await rolePicker(ctx, s.alertRoles)) };
    $('#save', body).addEventListener('click', (e) => withLoading(e.currentTarget, () => ctx.saveSettings('antiraid', {
      alertChannel: pick.alertChannel.getValue(), alertRoles: pick.alertRoles.getValue(),
      joinLimit: int(body, 'joinLimit'), joinSeconds: int(body, 'joinSeconds'), raidAction: val(body, 'raidAction'), raidMinutes: int(body, 'raidMinutes'),
      lockChannels: $('[name=lockChannels]', body).checked, minAccountAgeDays: int(body, 'minAccountAgeDays'),
      youngAccountAction: val(body, 'youngAccountAction'), noAvatarAction: val(body, 'noAvatarAction'),
    }), { success: 'Anti-raid salvo' }));
  }

  async function antinukeView() {
    const s = await ctx.settings('antinuke');
    const watch = [['watchChannelDelete', 'Apagar canais'], ['watchRoleDelete', 'Apagar cargos'], ['watchBans', 'Banir membros'], ['watchKicks', 'Expulsar membros'], ['watchWebhooks', 'Criar webhooks'], ['watchChannelCreate', 'Criar canais']];
    body.innerHTML = String(html`${await moduleSwitch('antinuke', 'Protege contra admins ou bots que tentam destruir o servidor: se alguém fizer muitas ações perigosas em pouco tempo, o bot age na hora.')}
      <div class="callout" style="margin-bottom:18px">${ic('key')} O bot precisa da permissão <strong>Ver registro de auditoria</strong> e o cargo dele precisa estar <strong>no topo</strong> da lista de cargos, acima de todos os admins. O dono do servidor e a lista de confiança nunca são punidos.</div>
      <div class="card"><div class="card-head"><div><h3>Limite</h3></div></div><div class="card-body"><div class="form-grid">
        <div class="field"><label>Ações</label>${num('limit', s.limit, 1, 50)}<span class="help">Quantas ações perigosas...</span></div>
        <div class="field"><label>Em quantos segundos</label>${num('seconds', s.seconds, 3, 600)}<span class="help">...dentro deste tempo aciona o anti-nuke.</span></div>
        <div class="field"><label>Punição</label>${select('punishment', [['strip', 'Tirar todos os cargos'], ['kick', 'Expulsar'], ['ban', 'Banir']], s.punishment)}<span class="help">"Tirar os cargos" é o mais seguro: você revê depois.</span></div>
      </div><div class="divider"></div><label class="field-label">Ações vigiadas</label>
        <div class="grid grid-3">${watch.map(([k, l]) => toggleRow(k, s[k], l))}</div>
        <div class="divider"></div>
        ${toggleRow('blockBots', s.blockBots, 'Barrar bots adicionados por quem não é de confiança', 'Se alguém fora da lista de confiança adicionar um bot, o bot novo é expulso na hora.')}
        ${toggleRow('watchDangerousPerms', s.watchDangerousPerms !== false, 'Barrar permissões perigosas', 'Se alguém fora da lista de confiança der Administrador (ou banir, gerenciar cargos...) a um cargo ou a um membro, o bot desfaz na hora.')}
      </div></div>
      <div class="card"><div class="card-head"><div><h3>Confiança e alertas</h3></div></div><div class="card-body"><div class="form-grid">
        <div class="field"><label>Lista de confiança (IDs de usuários)</label><textarea class="textarea" id="whitelist" rows="3" placeholder="Um ID por linha">${s.whitelist.join('\n')}</textarea><span class="help">Admins que podem fazer essas ações sem limite e adicionar bots. O dono do servidor já está incluído.</span></div>
        <div class="field"><label>Canal de alertas</label><div id="alertChannel"></div></div>
      </div></div><div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>`);
    wireSwitch('antinuke');
    const pick = { alertChannel: mount(body, '#alertChannel', await channelPicker(ctx, s.alertChannel)) };
    $('#save', body).addEventListener('click', (e) => {
      const whitelist = lines(val(body, 'whitelist'));
      if (whitelist.some((id) => !/^\d{15,25}$/.test(id))) return notify.warning('Na lista de confiança, coloque só IDs de usuário (números).');
      return withLoading(e.currentTarget, () => ctx.saveSettings('antinuke', {
        alertChannel: pick.alertChannel.getValue(), whitelist, limit: int(body, 'limit'), seconds: int(body, 'seconds'), punishment: val(body, 'punishment'),
        ...Object.fromEntries([...watch.map(([k]) => k), 'blockBots', 'watchDangerousPerms'].map((k) => [k, $(`[name=${k}]`, body).checked])),
      }), { success: 'Anti-nuke salvo' });
    });
  }

  async function verificationView() {
    const s = await ctx.settings('verification');
    body.innerHTML = String(html`${await moduleSwitch('verification', 'Quem entra só ganha acesso depois de clicar em Verificar e digitar o código de uma imagem. Barra contas automáticas.')}
      <div class="card"><div class="card-head"><div><h3>Como funciona</h3><p>1) Faça o cargo <strong>@everyone</strong> não ver os canais. 2) Dê acesso aos canais para o cargo de verificado. 3) Deixe só o canal da verificação visível para todos. 4) Publique o painel.</p></div></div><div class="card-body"><div class="form-grid">
        <div class="field"><label>Cargo(s) ao se verificar</label><div id="verifiedRoles"></div></div>
        <div class="field"><label>Cargos removidos ao se verificar</label><div id="removeRoles"></div><span class="help">Opcional. Ex.: "Não verificado".</span></div>
        <div class="field"><label>Expulsar quem não se verificar em</label>${select('kickAfterMinutes', [[0, 'Nunca expulsar'], [10, '10 minutos'], [30, '30 minutos'], [60, '1 hora'], [360, '6 horas'], [1440, '1 dia']], s.kickAfterMinutes)}</div>
      </div>${toggleRow('captcha', s.captcha, 'Pedir captcha (código na imagem)', 'Desligado, basta clicar no botão para se verificar.')}</div></div>
      <div class="card"><div class="card-head"><div><h3>Painel de verificação</h3></div>
        <button class="btn btn-primary" id="publish">${ic('send')} ${s.panelMessageId ? 'Atualizar painel' : 'Publicar painel'}</button></div>
      <div class="card-body"><div class="form-grid" style="margin-bottom:18px">
        <div class="field"><label>Canal</label><div id="channel"></div></div>
        <div class="field"><label>Texto do botão</label><input class="input" id="buttonLabel" maxlength="80" value="${s.buttonLabel}"></div>
        <div class="field"><label>Emoji do botão</label><input class="input" id="buttonEmoji" maxlength="64" value="${s.buttonEmoji}"></div>
      </div><div id="editor"></div></div><div class="modal-foot"><button class="btn btn-ghost" id="save">${ic('save')} Salvar sem publicar</button></div></div>`);
    wireSwitch('verification');
    const pick = {
      verifiedRoles: mount(body, '#verifiedRoles', await rolePicker(ctx, s.verifiedRoles, { manageableOnly: true })),
      removeRoles: mount(body, '#removeRoles', await rolePicker(ctx, s.removeRoles, { manageableOnly: true })),
      channel: mount(body, '#channel', await channelPicker(ctx, s.channel)),
    };
    const editor = await editorFor(ctx, s.panel, {
      showButtons: false,
      extraPreview: () => html`<div class="dc-buttons"><span class="dc-btn success">${$('#buttonEmoji', body)?.value || ''} ${$('#buttonLabel', body)?.value || 'Verificar'}</span></div>`,
    });
    $('#editor', body).appendChild(editor.el);
    $$('#buttonLabel, #buttonEmoji', body).forEach((i) => i.addEventListener('input', () => editor.refreshPreview()));
    const collect = () => ({
      ...Object.fromEntries(Object.entries(pick).map(([k, p]) => [k, p.getValue()])),
      panel: editor.getValue(), buttonLabel: val(body, 'buttonLabel').trim() || 'Verificar', buttonEmoji: val(body, 'buttonEmoji').trim(),
      captcha: $('[name=captcha]', body).checked, kickAfterMinutes: int(body, 'kickAfterMinutes'),
    });
    $('#save', body).addEventListener('click', (e) => withLoading(e.currentTarget, () => ctx.saveSettings('verification', collect()), { success: 'Verificação salva' }));
    $('#publish', body).addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      if (!pick.channel.getValue()) return notify.warning('Escolha o canal da verificação');
      if (!pick.verifiedRoles.getValue().length && !pick.removeRoles.getValue().length) return notify.warning('Escolha o cargo que o membro ganha ao se verificar');
      if (!(await withLoading(btn, () => ctx.saveSettings('verification', collect())))) return;
      if (ctx.guild.features?.verification !== true && await confirmDialog({ title: 'Ligar a verificação?', message: 'A verificação está desligada. Quer ligar agora? Sem isso o botão não funciona.', confirmLabel: 'Ligar' })) {
        await ctx.saveSettings('modules', { verification: true }); await ctx.refreshGuild();
      }
      await withLoading(btn, () => ctx.api.post(`${ctx.base}/protection/verification/publish`), { success: 'Painel publicado no Discord' });
    });
  }

  const views = { overview: overviewView, automod: automodView, antiraid: antiraidView, antinuke: antinukeView, verification: verificationView };
  const show = (id) => views[id]().catch((err) => notify.error('Erro', err.message));
  $('#tabs', root).replaceWith(tabs([{ id: 'overview', label: 'Visão geral' }, { id: 'automod', label: 'Automod' }, { id: 'antiraid', label: 'Anti-raid' }, { id: 'antinuke', label: 'Anti-nuke' }, { id: 'verification', label: 'Verificação' }], 'overview', show));
  ctx.on('protection:event', () => { if ($('.tab.active', root)?.dataset.tab === 'overview') overviewView(); });
  await show('overview');
}
