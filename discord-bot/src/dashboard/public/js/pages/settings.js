import { html, ic, $, $$, notify, withLoading, toggleRow } from '../ui.js';
import { pageHead, tabs, channelPicker, rolePicker, mount, editorFor } from '../components/common.js';

const FEATURE_DESC = {
  tickets: 'Painéis de atendimento com canais privados, transcript e avaliação.',
  registration: 'Formulário de registro com aprovação pela equipe.',
  forms: 'Formulários personalizados com botão, com aprovação ou só aviso para a equipe, e o Set (cargo e apelido ao aprovar).',
  suggestions: 'Envio e votação de sugestões.',
  moderation: 'Comandos de moderação, advertências e punições automáticas.',
  logs: 'Envio de eventos do servidor para canais de log.',
  welcome: 'Mensagens de entrada, saída e boas-vindas por DM.',
  autoroles: 'Cargos atribuídos automaticamente na entrada.',
  rolePanels: 'Cargos por botão, menu de seleção ou reação.',
  tempRoles: 'Cargos com prazo de expiração.',
  prefixCommands: 'Permite usar os comandos também com prefixo (ex: !ban). Requer a intent Message Content.',
};

export async function render(root, ctx) {
  const all = await ctx.api.get(`${ctx.base}/settings`);
  const meta = ctx.guild.meta;
  root.innerHTML = String(html`${pageHead('Configurações do servidor', 'Cada servidor possui configurações independentes. As alterações são aplicadas ao bot imediatamente.')}<div id="tabs"></div><div id="tab-body"></div>`);
  const body = $('#tab-body', root);

  const views = {
    async general() {
      const s = all.general;
      const st = { enabled: true, header: true, footerText: '', timestamp: true, thumbnail: true, banner: true, ...(s.embedStyle || {}) };
      const zones = (Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : [s.timezone]);
      body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Geral</h3><p>Idioma das respostas do bot, fuso horário usado em logs e agendamentos, e cargos administrativos.</p></div></div>
        <div class="card-body"><div class="form-grid">
          <div class="field"><label>Prefixo</label><input class="input" id="prefix" maxlength="5" value="${s.prefix}"><span class="help">Usado quando "Comandos por prefixo" está ativo.</span></div>
          <div class="field"><label>Idioma do bot</label><select class="select" id="language">${Object.entries(meta.languages).map(([k, v]) => html`<option value="${k}" ${k === s.language ? 'selected' : ''}>${v}</option>`)}</select></div>
          <div class="field"><label>Fuso horário</label><select class="select" id="timezone">${zones.map((z) => html`<option ${z === s.timezone ? 'selected' : ''}>${z}</option>`)}</select></div>
          <div class="field"><label>Cor padrão</label><div class="input-color"><input type="color" id="color-picker" value="${s.color}"><input class="input" id="color" value="${s.color}" maxlength="7"></div></div>
          <div class="field"><label>Canal principal</label><div id="mainChannel"></div></div>
          <div class="field"><label>Canal de regras</label><div id="rulesChannel"></div></div>
          <div class="field full"><label>Cargos administrativos</label><div id="adminRoles"></div><span class="help">Acesso total ao painel e a todos os comandos. ${ctx.guild.access.full ? '' : 'Somente administradores podem alterar.'}</span></div>
          <div class="field full"><label>Cargos de moderação</label><div id="modRoles"></div><span class="help">Podem usar comandos de moderação mesmo sem a permissão do Discord correspondente.</span></div>
        </div></div>
        <div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar alterações</button></div></div>
        <div class="card"><div class="card-head"><div><h3>Aparência das mensagens</h3><p>Vale para todas as mensagens com título que o bot manda: painéis, tickets, avisos, logs e o resto. Ao lado, como fica no Discord.</p></div></div>
        <div class="card-body"><div class="grid grid-2" style="align-items:start"><div>
          ${toggleRow('es-box', st.layout !== 'classic', 'Painéis no formato novo (caixa)', 'Painéis com botões saem numa caixa só: texto, linha separando e os botões dentro. Desligado, voltam a ser embed.')}
          ${toggleRow('es-clean', st.boxStyle !== 'full', 'Caixa simples', 'Só título, texto, linha e botões, sem o nome e a foto do servidor nem rodapé. Desligado, a caixa ganha esses enfeites.')}
          ${toggleRow('es-enabled', st.enabled, 'Deixar as mensagens mais completas', 'Desligado, as mensagens saem só com o que você escreveu.')}
          ${toggleRow('es-header', st.header, 'Nome e ícone do servidor no topo', '')}
          ${toggleRow('es-timestamp', st.timestamp, 'Horário no rodapé', '')}
          ${toggleRow('es-thumbnail', st.thumbnail, 'Foto do servidor à direita', 'Em todas as mensagens. Se a mensagem já tiver uma foto, a dela fica.')}
          ${toggleRow('es-banner', st.banner, 'Banner do servidor nos painéis', 'Só nos painéis com botões, e só se o servidor tiver banner (nível 2 de impulso).')}
          <div class="field" style="margin-top:12px"><label>Texto do rodapé</label><input class="input" id="es-footer" maxlength="80" value="${st.footerText}" placeholder="Vazio = nome do bot"><span class="help">Aparece embaixo, ao lado da foto do bot.</span></div>
        </div><div id="es-preview"></div></div></div>
        <div class="modal-foot"><button class="btn btn-primary" id="save-style">${ic('save')} Salvar aparência</button></div></div>`);
      const p = {
        mainChannel: mount(body, '#mainChannel', await channelPicker(ctx, s.mainChannel)),
        rulesChannel: mount(body, '#rulesChannel', await channelPicker(ctx, s.rulesChannel)),
        adminRoles: mount(body, '#adminRoles', await rolePicker(ctx, s.adminRoles)),
        modRoles: mount(body, '#modRoles', await rolePicker(ctx, s.modRoles)),
      };
      const readStyle = () => ({ enabled: $('[name=es-enabled]', body).checked, header: $('[name=es-header]', body).checked, timestamp: $('[name=es-timestamp]', body).checked,
        thumbnail: $('[name=es-thumbnail]', body).checked, banner: $('[name=es-banner]', body).checked, footerText: $('#es-footer', body).value.trim(), layout: $('[name=es-box]', body).checked ? 'box' : 'classic', boxStyle: $('[name=es-clean]', body).checked ? 'clean' : 'full' });
      const drawPreview = () => {
        const v = readStyle(); const g = ctx.guild; const on = v.enabled;
        window.__classicLayout = v.layout === 'classic'; window.__boxFull = v.boxStyle === 'full';
        const icon = g.icon ? html`<img src="${g.icon}" alt="">` : '';
        const time = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        const accent = $('#color', body).value || '#22c55e';
        if (v.layout === 'box' && v.boxStyle === 'clean') {
          $('#es-preview', body).innerHTML = String(html`<div class="dc-preview" style="background:#313338;padding:14px 16px;border-radius:8px">
            <div style="background:#2b2d31;border:1px solid #3f4147;border-left:4px solid ${accent};border-radius:8px;padding:14px 16px;display:grid;gap:10px;color:#dbdee1;font-size:14px">
              <div style="font-size:16px;font-weight:700;color:#f2f3f5">📄 Sistema de Ticket - ${g.name}</div>
              <div>▶️ <span style="background:#1e1f22;border-radius:4px;padding:1px 5px;font-family:monospace;font-size:12px">ATENÇÃO!</span><br>Não abra um <b>ATENDIMENTO</b> sem ter algo relevante. Leia as regras do servidor: abrir apenas por abrir irá gerar punições.</div>
              <div style="height:1px;background:#3f4147"></div>
              <div><span style="background:#4e5058;color:#fff;border-radius:6px;padding:6px 14px;font-weight:600;display:inline-block">➕ Iniciar Atendimento</span></div>
            </div></div>`);
          return;
        }
        if (v.layout === 'box') {
          const q = 'border-left:4px solid #4e5058;padding-left:10px;margin-top:4px';
          $('#es-preview', body).innerHTML = String(html`<div class="dc-preview" style="background:#313338;padding:14px 16px;border-radius:8px">
            <div style="background:#2b2d31;border:1px solid #3f4147;border-left:4px solid ${accent};border-radius:8px;padding:14px 16px;display:grid;gap:10px;color:#dbdee1;font-size:14px">
              <div style="display:flex;gap:12px;align-items:flex-start"><div style="flex:1;display:grid;gap:4px">
                ${on && v.header ? html`<div style="font-size:12px;color:#949ba4">${g.name}</div>` : ''}
                <div style="font-size:20px;font-weight:700;color:#f2f3f5">⏱️ Bate-ponto</div>
                <div>Controle de horas da equipe.</div>
                <div style="${q}">🟢 <b>Entrar em serviço</b> · começa a contar</div><div style="${q}">🔴 <b>Sair de serviço</b> · para de contar</div>
              </div>${on && v.thumbnail && g.icon ? html`<img src="${g.icon}" alt="" style="width:72px;height:72px;border-radius:8px">` : ''}</div>
              <div style="height:1px;background:#3f4147"></div>
              <div style="display:flex;gap:8px;flex-wrap:wrap"><span style="background:#248046;color:#fff;border-radius:6px;padding:6px 14px;font-weight:600">🟢 Entrar</span><span style="background:#da373c;color:#fff;border-radius:6px;padding:6px 14px;font-weight:600">🔴 Sair</span><span style="background:#4e5058;color:#fff;border-radius:6px;padding:6px 14px;font-weight:600">⏱️ Minhas horas</span></div>
              ${on ? html`<div style="font-size:12px;color:#949ba4">${v.footerText || 'Nome do bot'}${v.timestamp ? ` • Hoje às ${time}` : ''}</div>` : ''}
            </div></div>`);
          return;
        }
        $('#es-preview', body).innerHTML = String(html`<div class="dc-preview" style="background:#313338;padding:14px 16px;border-radius:8px">
          <div class="dc-embed ${on && v.thumbnail && g.icon ? 'has-thumb' : ''}" style="border-left-color:${$('#color', body).value || '#22c55e'}">
            ${on && v.header ? html`<div class="dc-author">${icon}<span>${g.name}</span></div>` : ''}
            <div class="dc-title" style="font-weight:700;color:#f2f3f5">⏱️ Bate-ponto</div>
            <div class="dc-desc" style="color:#dbdee1;font-size:14px;display:grid;gap:4px">Controle de horas da equipe.
              <span class="dc-quote" style="margin-top:6px">🟢 <b>Entrar em serviço</b> · começa a contar</span><span class="dc-quote">🔴 <b>Sair de serviço</b> · para de contar</span><span class="dc-quote">⏱️ <b>Minhas horas</b> · veja o seu total</span></div>
            ${on && v.thumbnail && g.icon ? html`<img src="${g.icon}" alt="" style="position:absolute;top:12px;right:14px;width:72px;height:72px;border-radius:6px">` : ''}
            ${on ? html`<div class="dc-footer"><span style="width:20px;height:20px;border-radius:50%;background:#22c55e;display:inline-block"></span><span>${v.footerText || 'Nome do bot'}${v.timestamp ? ` • Hoje às ${time}` : ''}</span></div>` : ''}
          </div></div>`);
      };
      body.addEventListener('change', (e) => { if (e.target.closest('[name^=es-]')) drawPreview(); });
      $('#es-footer', body).addEventListener('input', drawPreview);
      drawPreview();
      $('#save-style', body).addEventListener('click', (e) => withLoading(e.currentTarget, async () => {
        const { data } = await ctx.saveSettings('general', { embedStyle: readStyle() });
        all.general = data;
      }, { success: 'Aparência salva. Os painéis mudam quando forem atualizados ou publicados de novo.' }));
      $('#color-picker', body).addEventListener('input', (e) => { $('#color', body).value = e.target.value; });
      $('#color', body).addEventListener('input', (e) => { if (/^#[0-9a-f]{6}$/i.test(e.target.value)) $('#color-picker', body).value = e.target.value; });
      $('#save', body).addEventListener('click', (e) => withLoading(e.currentTarget, async () => {
        const { data } = await ctx.saveSettings('general', {
          prefix: $('#prefix', body).value.trim(), language: $('#language', body).value, timezone: $('#timezone', body).value, color: $('#color', body).value.trim(),
          mainChannel: p.mainChannel.getValue(), rulesChannel: p.rulesChannel.getValue(), adminRoles: p.adminRoles.getValue(), modRoles: p.modRoles.getValue(),
        });
        all.general = data;
      }, { success: 'Configurações salvas' }));
    },

    async modules() {
      const s = all.modules;
      body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Módulos</h3><p>Ative ou desative cada funcionalidade do bot neste servidor.</p></div></div>
        <div class="card-body">${Object.entries(meta.featureModules).map(([k, label]) => toggleRow(k, s[k], label, FEATURE_DESC[k]))}</div>
        <div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar módulos</button></div></div>`);
      $('#save', body).addEventListener('click', (e) => withLoading(e.currentTarget, async () => {
        const payload = Object.fromEntries($$('input[type=checkbox]', body).map((i) => [i.name, i.checked]));
        const { data } = await ctx.saveSettings('modules', payload);
        all.modules = data;
        ctx.guild.features = data;
      }, { success: 'Módulos atualizados' }));
    },

    async welcome() {
      const s = all.welcome;
      body.innerHTML = String(html`<div class="callout" style="margin-bottom:16px">Variáveis disponíveis: <span class="kbd">{user}</span> <span class="kbd">{user.name}</span> <span class="kbd">{user.tag}</span> <span class="kbd">{user.avatar}</span> <span class="kbd">{server}</span> <span class="kbd">{memberCount}</span>. Na entrada também: <span class="kbd">{inviter}</span> (quem convidou), <span class="kbd">{inviter.name}</span> e <span class="kbd">{invites}</span> (convites dessa pessoa). O módulo "Boas-vindas e saída" precisa estar ativo.</div>
        <div class="card"><div class="card-head"><div><h3>Mensagem de entrada</h3><p>Enviada quando alguém entra no servidor.</p></div><div style="min-width:260px" id="joinChannel"></div></div><div class="card-body" id="join-editor"></div></div>
        <div class="card"><div class="card-head"><div><h3>Mensagem de saída</h3><p>Enviada quando alguém sai do servidor.</p></div><div style="min-width:260px" id="leaveChannel"></div></div><div class="card-body" id="leave-editor"></div></div>
        <div class="card"><div class="card-head"><div><h3>Mensagem privada de boas-vindas</h3><p>Enviada por DM ao novo membro (apenas se ele permitir mensagens diretas).</p></div>${toggleRow('dmEnabled', s.dmEnabled, 'Ativar DM')}</div><div class="card-body" id="dm-editor"></div></div>
        <div class="card"><div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar boas-vindas</button></div></div>`);
      const joinChannel = mount(body, '#joinChannel', await channelPicker(ctx, s.joinChannel, { placeholder: 'Canal de entrada' }));
      const leaveChannel = mount(body, '#leaveChannel', await channelPicker(ctx, s.leaveChannel, { placeholder: 'Canal de saída' }));
      const join = await editorFor(ctx, s.joinMessage);
      const leave = await editorFor(ctx, s.leaveMessage);
      const dm = await editorFor(ctx, s.dmMessage);
      $('#join-editor', body).appendChild(join.el);
      $('#leave-editor', body).appendChild(leave.el);
      $('#dm-editor', body).appendChild(dm.el);
      $('#save', body).addEventListener('click', (e) => withLoading(e.currentTarget, async () => {
        const { data } = await ctx.saveSettings('welcome', {
          joinChannel: joinChannel.getValue(), leaveChannel: leaveChannel.getValue(), dmEnabled: $('input[name=dmEnabled]', body).checked,
          joinMessage: join.getValue(), leaveMessage: leave.getValue(), dmMessage: dm.getValue(),
        });
        all.welcome = data;
      }, { success: 'Boas-vindas salvas' }));
    },

    async privacy() {
      const s = all.messages;
      body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Mensagens privadas</h3><p>Controle sobre o envio de DMs pelo painel.</p></div></div>
        <div class="card-body">${toggleRow('allowDirectMessages', s.allowDirectMessages, 'Permitir mensagens privadas pelo painel', 'Quando ativo, membros da equipe com acesso à Central de mensagens podem enviar DMs para membros deste servidor. Toda mensagem é identificada com o nome do servidor e registrada na auditoria. Use apenas para comunicações apropriadas.')}</div>
        <div class="modal-foot"><button class="btn btn-primary" id="save">${ic('save')} Salvar</button></div></div>`);
      $('#save', body).addEventListener('click', (e) => withLoading(e.currentTarget, async () => {
        const { data } = await ctx.saveSettings('messages', { allowDirectMessages: $('input[name=allowDirectMessages]', body).checked });
        all.messages = data;
      }, { success: 'Configuração salva' }));
    },
  };

  const list = [{ id: 'general', label: 'Geral' }, { id: 'modules', label: 'Módulos' }, { id: 'welcome', label: 'Boas-vindas e saída' }, { id: 'privacy', label: 'Mensagens privadas' }];
  const show = async (id) => {
    try { await views[id](); } catch (err) { notify.error('Erro', err.message); }
  };
  $('#tabs', root).replaceWith(tabs(list, 'general', show));
  await show('general');
}
