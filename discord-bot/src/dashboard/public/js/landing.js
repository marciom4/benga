// Landing page: fills real statistics from the public API (no fake numbers).
const fmt = (n) => new Intl.NumberFormat('pt-BR', { notation: n >= 10000 ? 'compact' : 'standard' }).format(Number(n) || 0);

document.getElementById('year').textContent = new Date().getFullYear();

async function loadStats() {
  try {
    const res = await fetch('/api/public/stats', { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(String(res.status));
    const s = await res.json();
    for (const el of document.querySelectorAll('[data-stat]')) el.textContent = fmt(s[el.dataset.stat]);
    const dot = document.getElementById('status-dot');
    dot.className = `status-dot ${s.online ? 'on' : 'off'}`;
    document.getElementById('status-text').textContent = s.online ? 'Bot online' : 'Bot offline no momento';
    if (s.brandName) {
      document.getElementById('brand-name').textContent = s.brandName;
      document.querySelectorAll('.brand-text').forEach((el) => { el.textContent = s.brandName; });
      document.title = `${s.brandName} — Tickets, registro, moderação e painel web`;
    }
    if (s.avatar) {
      const img = document.getElementById('brand-avatar');
      img.src = s.avatar;
      img.style.borderRadius = '10px';
    }
  } catch {
    document.getElementById('status-text').textContent = 'Status indisponível';
  }
}

loadStats();
setInterval(loadStats, 60_000);
