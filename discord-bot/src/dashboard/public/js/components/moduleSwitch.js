import { html, $, notify, toggleRow } from '../ui.js';

/** Chave "ligado/desligado" no topo das páginas. Devolve uma função que redesenha a chave. */
export function moduleSwitch(root, ctx, feature, label, help) {
  const draw = () => {
    const on = ctx.guild.features?.[feature] === true;
    const box = $('#switch', root);
    box.innerHTML = String(html`<div class="card"><div class="card-body">${toggleRow(`module-${feature}`, on, `${label} ${on ? 'ligado' : 'desligado'}`, help)}</div></div>`);
    $(`[name=module-${feature}]`, box).addEventListener('change', async (e) => {
      try { await ctx.saveSettings('modules', { [feature]: e.target.checked }); await ctx.refreshGuild(); draw(); } catch (err) { notify.error('Não foi possível mudar', err.message); e.target.checked = !e.target.checked; }
    });
  };
  draw();
  return draw;
}
