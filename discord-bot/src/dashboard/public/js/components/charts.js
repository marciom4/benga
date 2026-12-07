// Chart.js helpers with the dashboard dark theme. Chart is loaded globally from /vendor/chart.js.
const PALETTE = ['#6d5cff', '#22c55e', '#f59e0b', '#ef4444', '#3b82f6', '#ec4899', '#14b8a6', '#a855f7'];

function setup() {
  const { Chart } = window;
  if (!Chart || Chart.__themed) return Chart;
  Chart.defaults.color = '#a5abbd';
  Chart.defaults.font.family = "'Inter', system-ui, sans-serif";
  Chart.defaults.borderColor = 'rgba(255,255,255,0.06)';
  Chart.defaults.plugins.legend.labels.usePointStyle = true;
  Chart.defaults.plugins.legend.labels.boxWidth = 8;
  Chart.defaults.plugins.tooltip.backgroundColor = '#1a1f2e';
  Chart.defaults.plugins.tooltip.borderColor = 'rgba(255,255,255,0.12)';
  Chart.defaults.plugins.tooltip.borderWidth = 1;
  Chart.defaults.plugins.tooltip.padding = 10;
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
      labels: series.map((r) => shortDate(r.date)),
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
      scales: { x: { grid: { display: false } }, y: { beginAtZero: true, stacked, ticks: { precision: 0 } } },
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
      labels: series.map((r) => shortDate(r.date)),
      datasets: datasets.map((d, i) => ({ label: d.label, data: series.map((r) => r[d.key] || 0), backgroundColor: d.color || PALETTE[i % PALETTE.length], borderRadius: 6, maxBarThickness: 22 })),
    },
    options: { responsive: true, maintainAspectRatio: false, scales: { x: { grid: { display: false }, stacked: true }, y: { beginAtZero: true, stacked: true, ticks: { precision: 0 } } }, plugins: { legend: { position: 'bottom' } } },
  });
}

export function doughnutChart(canvas, labels, values) {
  const Chart = setup();
  if (!Chart) return null;
  return new Chart(canvas.getContext('2d'), {
    type: 'doughnut',
    data: { labels, datasets: [{ data: values, backgroundColor: PALETTE, borderWidth: 0, hoverOffset: 6 }] },
    options: { responsive: true, maintainAspectRatio: false, cutout: '68%', plugins: { legend: { position: 'right' } } },
  });
}
