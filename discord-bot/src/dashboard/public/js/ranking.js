const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('pt-BR');
const guildId = window.location.pathname.split('/').filter(Boolean)[1] || '';
const list = document.getElementById('list');
const head = document.getElementById('head');
const initials = (name) => esc(String(name || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase());

fetch('/api/public/stats').then((r) => r.json()).then((s) => { if (s.brandName) document.getElementById('brand-name').textContent = s.brandName; }).catch(() => null);

fetch(`/api/public/leaderboard/${encodeURIComponent(guildId)}`).then(async (r) => {
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Ranking indisponível.');
  document.title = `Ranking — ${data.guild.name}`;
  head.innerHTML = `${data.guild.icon ? `<img src="${esc(data.guild.icon)}" alt="" width="64" height="64">` : `<span class="avatar-fallback big">${initials(data.guild.name)}</span>`}
    <div><h1>${esc(data.guild.name)}</h1><p class="muted">Ranking de XP · ${nf.format(data.guild.memberCount)} membros</p></div>`;
  if (!data.rows.length) { list.innerHTML = '<li class="muted">Ninguém tem XP ainda.</li>'; return; }
  list.innerHTML = data.rows.map((m) => {
    const pct = Math.floor((m.current / m.needed) * 100);
    return `<li class="${m.position <= 3 ? `top top-${m.position}` : ''}">
      <span class="pos">${m.position}</span>
      ${m.avatar ? `<img class="av" src="${esc(m.avatar)}" alt="" width="40" height="40" loading="lazy">` : `<span class="avatar-fallback">${initials(m.name)}</span>`}
      <div class="who"><strong>${esc(m.name)}</strong><div class="bar"><span style="width:${pct}%"></span></div><span class="muted small">${nf.format(m.xp)} XP · ${nf.format(m.messages)} mensagens</span></div>
      <span class="lvl"><small>Nível</small>${m.level}</span></li>`;
  }).join('');
}).catch((err) => { list.innerHTML = `<li class="muted">${esc(err.message)}</li>`; });
