// Apoio da Central DRN: dinheiro, datas, listas de projetos e clientes e formulários.
import { html, $, $$, modal, notify } from '../ui.js';

export const brl = (cents) => (Number(cents || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const reais = (cents) => (cents ? (Number(cents) / 100).toFixed(2).replace('.', ',') : '');
export const toDateInput = (ms) => (ms ? new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 10) : '');
export const fromDateInput = (v) => (v ? new Date(`${v}T12:00:00`).getTime() : null);
export const dayLabel = (ms) => (ms ? new Date(ms).toLocaleDateString('pt-BR') : '—');
export const parseMoney = (v) => { const s = String(v || '').trim().replace(/\s|R\$/g, ''); if (!s) return 0; return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s) || 0; };

export const KIND_LABEL = { bot: 'Bot', site: 'Site', fivem: 'Cidade FiveM', servico: 'Serviço', outro: 'Outro' };
export const DEAL_STATUS = { proposta: ['', 'Proposta'], andamento: ['warning', 'Em andamento'], entregue: ['success', 'Entregue'], cancelado: ['danger', 'Cancelado'] };
export const dealBadge = (s) => { const [c, l] = DEAL_STATUS[s] || ['', s]; return html`<span class="badge ${c}">${l}</span>`; };

export function projectChip(projects, id) {
  const p = projects.find((x) => x.id === id);
  return p ? html`<span class="chip" style="--c:${p.color}"><i style="background:${p.color}"></i>${p.name}</span>` : html`<span class="subtle">—</span>`;
}
export const clientName = (clients, id) => clients.find((x) => x.id === id)?.name || '';

export const options = (list, value, empty = 'Nenhum') => html`<option value="">${empty}</option>${list.map((x) => html`<option value="${x.id}" ${x.id === value ? 'selected' : ''}>${x.name || x.title}</option>`)}`;

/**
 * Formulário num modal. fields: [{ name, label, type: text|textarea|money|date|select|color, options, value, full, placeholder, help }]
 * onSave(values) → promise. Fecha só se der certo.
 */
export function formDialog({ title, fields, onSave, saveLabel = 'Salvar', extra }) {
  const field = (f) => {
    const v = f.value ?? '';
    let input;
    if (f.type === 'textarea') input = html`<textarea class="textarea" name="${f.name}" rows="3" maxlength="${f.max || 2000}" placeholder="${f.placeholder || ''}">${v}</textarea>`;
    else if (f.type === 'select') input = html`<select class="select" name="${f.name}">${f.options}</select>`;
    else if (f.type === 'money') input = html`<div class="input-prefix"><span>R$</span><input class="input" name="${f.name}" inputmode="decimal" value="${v}" placeholder="0,00"></div>`;
    else if (f.type === 'date') input = html`<input class="input" type="date" name="${f.name}" value="${v}">`;
    else if (f.type === 'color') input = html`<input class="input" type="color" name="${f.name}" value="${v || '#39ff88'}" style="height:42px;padding:4px">`;
    else input = html`<input class="input" name="${f.name}" value="${v}" maxlength="${f.max || 200}" placeholder="${f.placeholder || ''}">`;
    return html`<div class="field ${f.full ? 'full' : ''}"><label>${f.label}</label>${input}${f.help ? html`<span class="help">${f.help}</span>` : ''}</div>`;
  };
  const m = modal({
    title,
    size: 'lg',
    body: html`<div class="form-grid">${fields.map(field)}</div>${extra || ''}`,
    actions: [
      { label: 'Cancelar' },
      {
        label: saveLabel, class: 'btn-primary',
        onClick: async ({ close, button, root }) => {
          const values = {};
          for (const f of fields) {
            const input = $(`[name="${f.name}"]`, root);
            let v = input.value;
            if (f.type === 'money') v = parseMoney(v);
            else if (f.type === 'date') v = fromDateInput(v);
            else if (f.type === 'select') v = v === '' ? null : (f.numeric === false ? v : Number(v));
            else v = v.trim();
            values[f.name] = v;
          }
          button.disabled = true; button.classList.add('loading');
          try { await onSave(values); close(); } catch (err) { notify.error('Não foi possível salvar', err.message); } finally { button.disabled = false; button.classList.remove('loading'); }
        },
      },
    ],
  });
  return m;
}

export function downloadText(filename, text, type = 'text/csv;charset=utf-8') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export const stat = (label, value, hint = '', tone = '') => html`<div class="card stat ${tone}"><div class="label">${label}</div><div class="value">${value}</div>${hint ? html`<div class="hint">${hint}</div>` : ''}</div>`;
export { $$ };
