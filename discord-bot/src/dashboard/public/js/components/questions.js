import { html, ic, el, $, $$ } from '../ui.js';

/** Editable list of form questions (Discord modal text inputs). */
export function createQuestionsEditor(initial = [], { max = 5 } = {}) {
  let list = initial.map((q) => ({ label: q.label || '', placeholder: q.placeholder || '', style: q.style || 'short', required: q.required !== false, min_length: q.min_length || 0, max_length: q.max_length || 400 }));
  const root = el('<div class="editor-panel" style="gap:10px"></div>');

  const sync = () => {
    $$('[data-q]', root).forEach((row) => {
      const i = Number(row.dataset.q);
      list[i] = {
        label: $('[name=label]', row).value,
        placeholder: $('[name=placeholder]', row).value,
        style: $('[name=style]', row).value,
        required: $('[name=required]', row).checked,
        min_length: Number($('[name=min]', row).value) || 0,
        max_length: Number($('[name=max]', row).value) || 400,
      };
    });
  };

  const render = () => {
    root.innerHTML = String(html`${list.map((q, i) => html`<div class="embed-block" data-q="${i}" style="padding:12px">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><span class="badge primary">${i + 1}</span><strong class="truncate" style="flex:1">${q.label || 'Nova pergunta'}</strong>
        <button type="button" class="btn btn-ghost btn-xs" data-act="up" data-i="${i}" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" class="btn btn-ghost btn-xs" data-act="down" data-i="${i}" ${i === list.length - 1 ? 'disabled' : ''}>↓</button>
        <button type="button" class="btn btn-danger btn-xs" data-act="del" data-i="${i}">${ic('trash')}</button></div>
      <div class="form-grid">
        <div class="field"><label>Pergunta (máx. 45)</label><input class="input" name="label" maxlength="45" value="${q.label}" placeholder="Ex: Qual é o seu nome?"></div>
        <div class="field"><label>Texto de exemplo</label><input class="input" name="placeholder" maxlength="100" value="${q.placeholder}" placeholder="Opcional"></div>
        <div class="field"><label>Tipo</label><select class="select" name="style"><option value="short" ${q.style === 'short' ? 'selected' : ''}>Resposta curta</option><option value="paragraph" ${q.style === 'paragraph' ? 'selected' : ''}>Parágrafo</option></select></div>
        <div class="field"><label>Tamanho (mín. / máx.)</label><div class="input-group"><input class="input" type="number" name="min" min="0" max="4000" value="${q.min_length}"><input class="input" type="number" name="max" min="1" max="4000" value="${q.max_length}"></div></div>
        <div class="field full"><label class="toggle"><input type="checkbox" name="required" ${q.required ? 'checked' : ''}><span class="track"></span><span>Resposta obrigatória</span></label></div>
      </div></div>`)}
      <div class="btn-group"><button type="button" class="btn btn-ghost btn-sm" data-act="add" ${list.length >= max ? 'disabled' : ''}>${ic('plus')} Adicionar pergunta</button><span class="subtle small">${list.length}/${max}</span></div>`);
  };

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    sync();
    const i = Number(b.dataset.i);
    if (b.dataset.act === 'add' && list.length < max) list.push({ label: '', placeholder: '', style: 'short', required: true, min_length: 0, max_length: 400 });
    if (b.dataset.act === 'del') list.splice(i, 1);
    if (b.dataset.act === 'up' && i > 0) [list[i - 1], list[i]] = [list[i], list[i - 1]];
    if (b.dataset.act === 'down' && i < list.length - 1) [list[i + 1], list[i]] = [list[i], list[i + 1]];
    render();
  });
  root.addEventListener('input', (e) => { if (e.target.name === 'label') e.target.closest('[data-q]').querySelector('strong').textContent = e.target.value || 'Nova pergunta'; });

  render();
  return {
    el: root,
    getValue: () => { sync(); return list.filter((q) => q.label.trim()).map((q) => ({ ...q, label: q.label.trim(), placeholder: q.placeholder.trim() || undefined })); },
  };
}
