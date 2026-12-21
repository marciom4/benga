// Chart.js helpers with the dashboard dark theme. Chart is loaded globally from /vendor/chart.js.
const PALETTE = ['#22c55e', '#38bdf8', '#f5a524', '#f05252', '#a78bfa', '#2dd4bf', '#f472b6', '#a3e635'];

function setup() {
  const { Chart } = window;
  if (!Chart || Chart.__themed) return Chart;
  Chart.defaults.color = '#8a9a90';
  Chart.defaults.font.family = "'Inter', system-ui, sans-serif";
  Chart.defaults.font.size = 11.5;
  Chart.defaults.borderColor = 'rgba(160,255,200,0.06)';
  Chart.defaults.plugins.legend.labels.usePointStyle = true;
  Chart.defaults.plugins.legend.labels.boxWidth = 7;
  Chart.defaults.plugins.legend.labels.boxHeight = 7;
  Chart.defaults.plugins.legend.labels.padding = 16;
  Chart.defaults.plugins.tooltip.backgroundColor = 'rgba(13,18,15,0.96)';
  Chart.defaults.plugins.tooltip.titleColor = '#ecf3ee';
  Chart.defaults.plugins.tooltip.bodyColor = '#c6d3cb';
  Chart.defaults.plugins.tooltip.borderColor = 'rgba(160,255,200,0.16)';
  Chart.defaults.plugins.tooltip.borderWidth = 1;
  Chart.defaults.plugins.tooltip.padding = 12;
  Chart.defaults.plugins.tooltip.cornerRadius = 10;
  Chart.defaults.plugins.tooltip.boxPadding = 5;
  Chart.defaults.plugins.tooltip.usePointStyle = true;
  Chart.__themed = true;
  return Chart;
}

function gradient(ctx, color) {
  const g = ctx.createLinearGradient(0, 0, 0, ctx.canvas.clientHeight || 280);
  g.addColorStop(0, `${color}55`);
  g.addColorStop(1, `${color}00`);
  return g;
}

const shortDate = (d) => { const [, m, day] = d.split('-'); return `${day}/${m}`; };

/** series: rows with a `date` key; datasets: [{ key, label, color? }] */
export function lineChart(canvas, series, datasets, { stacked = false } = {}) {
  const Chart = setup();
  if (!Chart) return null;
  const ctx = canvas.getContext('2d');
  return new Chart(ctx, {
    type: 'line',
    data: {
      labels: series.map((r) => r.label ?? shortDate(r.date)),
      datasets: datasets.map((d, i) => {
        const color = d.color || PALETTE[i % PALETTE.length];
        return {
          label: d.label, data: series.map((r) => r[d.key] || 0), borderColor: color, backgroundColor: gradient(ctx, color),
          fill: true, tension: 0.38, borderWidth: 2.2, pointRadius: 0, pointHoverRadius: 5, pointBackgroundColor: color,
        };
      }),
    },
    options: {
      responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
      scales: { x: { grid: { display: false }, border: { display: false } }, y: { beginAtZero: true, stacked, ticks: { precision: 0 }, border: { display: false } } },
      plugins: { legend: { position: 'bottom' } },
    },
  });
}

export function barChart(canvas, series, datasets) {
  const Chart = setup();
  if (!Chart) return null;
  return new Chart(canvas.getContext('2d'), {
    type: 'bar',
    data: {
      labels: series.map((r) => r.label ?? shortDate(r.date)),
      datasets: datasets.map((d, i) => ({ label: d.label, data: series.map((r) => r[d.key] || 0), backgroundColor: d.color || PALETTE[i % PALETTE.length], borderRadius: 5, borderSkipped: false, maxBarThickness: 22 })),
    },
    options: { responsive: true, maintainAspectRatio: false, scales: { x: { grid: { display: false }, border: { display: false }, stacked: true }, y: { beginAtZero: true, stacked: true, ticks: { precision: 0 }, border: { display: false } } }, plugins: { legend: { position: 'bottom' } } },
  });
}

/** Barras lado a lado (não empilhadas), com rótulos prontos e valores em reais. */
export function groupedBarChart(canvas, labels, datasets, { money = false } = {}) {
  const Chart = setup();
  if (!Chart) return null;
  const fmt = (v) => (money ? Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : v);
  return new Chart(canvas.getContext('2d'), {
    type: 'bar',
    data: { labels, datasets: datasets.map((d, i) => ({ label: d.label, data: d.data, backgroundColor: d.color || PALETTE[i % PALETTE.length], borderRadius: 4, borderSkipped: false, maxBarThickness: 26 })) },
    options: { responsive: true, maintainAspectRatio: false, scales: { x: { grid: { display: false }, border: { display: false } }, y: { beginAtZero: true, border: { display: false }, ticks: { callback: (v) => fmt(v) } } },
      plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt(c.parsed.y)}` } } } },
  });
}

export function doughnutChart(canvas, labels, values) {
  const Chart = setup();
  if (!Chart) return null;
  return new Chart(canvas.getContext('2d'), {
    type: 'doughnut',
    data: { labels, datasets: [{ data: values, backgroundColor: PALETTE, borderWidth: 2, borderColor: '#0c100e', hoverOffset: 6 }] },
    options: { responsive: true, maintainAspectRatio: false, cutout: '68%', plugins: { legend: { position: 'right' } } },
  });
}
