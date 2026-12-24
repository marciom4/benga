import { html, ic, $, $$, notify, withLoading, confirmDialog, fmtRelative } from '../ui.js';
import { pageHead, tabs } from '../components/common.js';

const ACCENTS = [
  ['#22e06b', 'Verde neon'], ['#3b82f6', 'Azul'], ['#8b5cf6', 'Roxo'], ['#ef4444', 'Vermelho'],
  ['#f97316', 'Laranja'], ['#eab308', 'Amarelo'], ['#06b6d4', 'Ciano'], ['#ec4899', 'Rosa'], ['#e5e7eb', 'Branco'],
];
const BGS = [
  ['padrao', 'Padrão', '#05070a'], ['preto', 'Preto total', '#000000'], ['meia-noite', 'Meia-noite', '#0b1020'],
  ['grafite', 'Grafite', '#181a1e'], ['vinho', 'Vinho', '#180c11'],
];
const DEFAULT = { accent: '#22e06b', background: 'padrao', effects: 'on', corners: 'cut', font: 'gamer', size: 'normal' };
const LOGO = { google: 'G', github: '', microsoft: '⊞', discord: '' };

export async function render(root, ctx) {
  const qs = new URLSearchParams(window.location.search);
  let tab = qs.get('ok') || qs.get('erro') || qs.get('tab') === 'contas' ? 'accounts' : 'look';
  if (qs.get('ok')) notify.success(qs.get('ok'));
  if (qs.get('erro')) notify.error('Não foi possível conectar', qs.get('erro'));
  if ([...qs.keys()].length) history.replaceState(null, '', window.location.pathname);

  root.innerHTML = String(html`${pageHead('Configurações', 'Deixe o painel do seu jeito e conecte contas para entrar sem senha.')}
    <div id="tabs"></div><div id="body" style="margin-top:16px"></div>`);
  const body = $('#body', root);
  $('#tabs', root).replaceWith(tabs([{ id: 'look', label: 'Aparência' }, { id: 'accounts', label: 'Contas conectadas' }], tab, (t) => { tab = t; show(); }));

  // ───────────── Aparência ─────────────
  function look() {
    let t = { ...DEFAULT, ...(window.drnTheme?.get() || {}) };
    const set = (k, v) => { t = { ...t, [k]: v }; window.drnTheme.set(t); look(); };
    const opt = (k, v, label, extra = '') => html`<button class="theme-opt ${t[k] === v ? 'active' : ''}" data-k="${k}" data-v="${v}">${extra}${label}</button>`;
    body.innerHTML = String(html`<div class="grid grid-2">
      <div class="card"><div class="card-head"><div><h3>Cor principal</h3><p class="muted small">Botões, destaques e brilhos do painel e do site.</p></div></div><div class="card-body">
        <div class="swatches">${ACCENTS.map(([c, n]) => html`<button class="swatch ${t.accent.toLowerCase() === c ? 'active' : ''}" data-accent="${c}" title="${n}" style="--c:${c}"><span></span><small>${n}</small></button>`)}</div>
        <div class="field" style="margin-top:14px"><label>Outra cor</label><div style="display:flex;gap:10px;align-items:center"><input type="color" class="input" id="custom" value="${t.accent}" style="width:70px;height:42px;padding:4px"><code class="mono">${t.accent}</code></div></div>
      </div></div>
      <div class="card"><div class="card-head"><div><h3>Fundo</h3><p class="muted small">A cor de fundo das páginas e dos cartões.</p></div></div><div class="card-body">
        <div class="swatches">${BGS.map(([v, n, c]) => html`<button class="swatch bg ${t.background === v ? 'active' : ''}" data-bg="${v}" style="--c:${c}"><span></span><small>${n}</small></button>`)}</div>
      </div></div>
      <div class="card"><div class="card-head"><div><h3>Estilo</h3></div></div><div class="card-body theme-rows">
        <div><label>Cantos</label><div class="theme-opts">${opt('corners', 'cut', 'Cortados (gamer)')}${opt('corners', 'round', 'Arredondados')}</div></div>
        <div><label>Letra dos títulos</label><div class="theme-opts">${opt('font', 'gamer', 'Gamer')}${opt('font', 'simple', 'Simples')}</div></div>
        <div><label>Animações e brilhos</label><div class="theme-opts">${opt('effects', 'on', 'Ligados')}${opt('effects', 'off', 'Desligados (mais leve)')}</div></div>
        <div><label>Tamanho</label><div class="theme-opts">${opt('size', 'small', 'Pequeno')}${opt('size', 'normal', 'Normal')}${opt('size', 'large', 'Grande')}</div></div>
      </div></div>
      <div class="card"><div class="card-head"><div><h3>Prévia</h3></div></div><div class="card-body">
        <div class="theme-preview"><h2 style="font-family:var(--display);margin:0 0 6px;letter-spacing:.02em">DRN PAINEL</h2><p class="muted small" style="margin:0 0 14px">Assim ficam os botões e os destaques.</p>
          <div class="btn-group"><button class="btn btn-primary">${ic('check')} Salvar</button><button class="btn btn-ghost">Cancelar</button></div>
          <div style="margin-top:14px"><span class="badge success">Ligado</span> <span class="badge">Normal</span></div></div>
        <p class="help" style="margin-top:14px">O tema fica salvo neste navegador e vale para o painel e o site. Em outro aparelho, escolha de novo.</p>
        <button class="btn btn-ghost" id="reset" style="margin-top:6px">${ic('refresh')} Voltar ao padrão</button>
      </div></div></div>`);
    $$('[data-accent]', body).forEach((b) => b.addEventListener('click', () => set('accent', b.dataset.accent)));
    $$('[data-bg]', body).forEach((b) => b.addEventListener('click', () => set('background', b.dataset.bg)));
    $$('[data-k]', body).forEach((b) => b.addEventListener('click', () => set(b.dataset.k, b.dataset.v)));
    $('#custom', body).addEventListener('change', (e) => set('accent', e.target.value));
    $('#reset', body).addEventListener('click', () => { window.drnTheme.set(null); look(); notify.success('Tema padrão de volta.'); });
  }

  // ───────────── Contas conectadas ─────────────
  async function accounts() {
    body.innerHTML = '<div class="center" style="padding:40px"><div class="spinner"></div></div>';
    const [{ rows }, prov] = await Promise.all([ctx.api.get('/me/connections'), fetch('/auth/oauth/providers').then((r) => r.json()).catch(() => ({ all: [] }))]);
    const linked = Object.fromEntries(rows.map((r) => [r.provider, r]));
    const from = ctx.me.isClient ? '/cliente' : '/dono';
    body.innerHTML = String(html`<div class="card"><div class="card-head"><div><h3>Entrar sem senha</h3><p class="muted small">Conecte uma conta e, na próxima vez, clique em "Entrar com..." na tela de login (${from}).</p></div></div><div class="card-body">
      <div class="conn-list">${prov.all.map((p) => {
        const l = linked[p.id];
        return html`<div class="conn"><div class="conn-logo ${p.id}">${LOGO[p.id] || p.label[0]}</div>
          <div class="conn-info"><strong>${p.label}</strong><span class="small muted">${l ? `Conectada${l.email ? ` • ${l.email}` : l.name ? ` • ${l.name}` : ''}${l.last_login_at ? ` • último login ${fmtRelative(l.last_login_at)}` : ''}` : p.configured ? 'Não conectada' : 'Ainda não configurado pelo dono do painel'}</span></div>
          ${l ? html`<button class="btn btn-ghost btn-sm" data-unlink="${p.id}">${ic('x')} Desconectar</button>`
            : html`<a class="btn ${p.configured ? 'btn-primary' : 'btn-ghost'} btn-sm ${p.configured ? '' : 'disabled'}" ${p.configured ? html`href="/auth/oauth/${p.id}/start?mode=link&from=${from}"` : 'aria-disabled="true"'}>${ic('plus')} Conectar</a>`}</div>`;
      })}</div>
      <p class="help" style="margin-top:14px">Sua senha continua valendo. Só você entra com a conta conectada: cada conta Google, GitHub ou Microsoft só pode estar ligada a um usuário.</p>
    </div></div>
    ${ctx.me.isOwner && prov.all.some((p) => !p.configured) ? html`<div class="card" style="margin-top:16px"><div class="card-head"><div><h3>${ic('key')} Como ativar (só o dono vê)</h3></div></div><div class="card-body">
      <ol class="steps-list">
        <li><strong>Google:</strong> console.cloud.google.com → APIs e serviços → Credenciais → Criar ID do cliente OAuth (Aplicativo da Web).</li>
        <li><strong>GitHub:</strong> github.com/settings/developers → New OAuth App.</li>
        <li><strong>Microsoft:</strong> portal.azure.com → Registros de aplicativo → Novo registro.</li>
        <li>Em cada um, coloque a URL de retorno: <code class="mono">${location.origin}/auth/oauth/SERVIÇO/callback</code> (troque SERVIÇO por google, github ou microsoft).</li>
        <li>No Render (Environment), adicione o ID e a chave secreta: <code class="mono">GOOGLE_CLIENT_ID</code> e <code class="mono">GOOGLE_CLIENT_SECRET</code> (igual para GITHUB_ e MICROSOFT_).</li>
        <li>Discord: adicione a mesma URL de retorno (com discord) no Developer Portal → OAuth2 → Redirects, e coloque <code class="mono">OAUTH_DISCORD=1</code> no Render.</li>
      </ol></div></div>` : ''}`);
    $$('[data-unlink]', body).forEach((b) => b.addEventListener('click', async () => {
      if (!await confirmDialog({ title: 'Desconectar conta?', message: 'Você vai precisar do usuário e senha para entrar.', confirmLabel: 'Desconectar', danger: true })) return;
      await withLoading(b, () => ctx.api.post(`/me/connections/${b.dataset.unlink}/remove`, {}), { success: 'Conta desconectada.' });
      accounts();
    }));
  }

  function show() { (tab === 'look' ? look : accounts)(); }
  show();
}
