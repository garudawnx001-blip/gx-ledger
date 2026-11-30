// Chart.js wrappers that match the theme and clean up on page change.
import { moneyShort, money } from './util.js';

const live = new Set();
export function destroyCharts() { live.forEach((c) => c.destroy()); live.clear(); }

const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
export const PALETTE = ['#1f7bff', '#19d3e6', '#22d68a', '#8f73ff', '#ffb547', '#ff5a6e', '#d4a537', '#5b8def', '#f472b6', '#34d399'];

function base() {
  const Chart = window.Chart;
  Chart.defaults.font.family = 'Inter, system-ui, sans-serif';
  Chart.defaults.color = css('--muted');
  Chart.defaults.borderColor = css('--line');
}

function make(canvas, cfg) {
  if (!canvas || !window.Chart) return null;
  base();
  const ch = new window.Chart(canvas, cfg);
  live.add(ch);
  return ch;
}

const tooltip = {
  backgroundColor: '#0f1d3d', borderColor: '#223566', borderWidth: 1, padding: 10, titleColor: '#e8eefc', bodyColor: '#e8eefc',
  callbacks: { label: (c) => ` ${c.dataset.label || c.label}: ${money(c.parsed.y ?? c.parsed)}` },
};

export function lineChart(canvas, labels, sets) {
  return make(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: sets.map((s, i) => ({
        label: s.label, data: s.data, borderColor: s.color || PALETTE[i], backgroundColor: (ctx) => {
          if (!s.fill) return 'transparent';
          const g = ctx.chart.ctx.createLinearGradient(0, 0, 0, ctx.chart.height);
          g.addColorStop(0, (s.color || PALETTE[i]) + '55'); g.addColorStop(1, (s.color || PALETTE[i]) + '00');
          return g;
        },
        fill: !!s.fill, tension: 0.35, borderWidth: 2.5, pointRadius: 3.5, pointHoverRadius: 6,
        pointBackgroundColor: '#fff', pointBorderColor: s.color || PALETTE[i], pointBorderWidth: 2,
      })),
    },
    options: {
      responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
      plugins: { legend: { position: 'top', align: 'start', labels: { usePointStyle: true, boxWidth: 8, padding: 16 } }, tooltip },
      scales: {
        x: { grid: { display: false } },
        y: { beginAtZero: true, ticks: { callback: (v) => moneyShort(v).replace('₹', '') }, grid: { color: css('--line') } },
      },
    },
  });
}

export function barChart(canvas, labels, sets, { stacked = false, horizontal = false } = {}) {
  return make(canvas, {
    type: 'bar',
    data: { labels, datasets: sets.map((s, i) => ({ label: s.label, data: s.data, backgroundColor: s.color || PALETTE[i], borderRadius: 6, maxBarThickness: 34 })) },
    options: {
      indexAxis: horizontal ? 'y' : 'x', responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: sets.length > 1, labels: { usePointStyle: true, boxWidth: 8 } }, tooltip: { ...tooltip, callbacks: { label: (c) => ` ${c.dataset.label}: ${money(horizontal ? c.parsed.x : c.parsed.y)}` } } },
      scales: {
        x: { stacked, grid: { display: horizontal }, ticks: horizontal ? { callback: (v) => moneyShort(v).replace('₹', '') } : {} },
        y: { stacked, beginAtZero: true, grid: { display: !horizontal, color: css('--line') }, ticks: horizontal ? {} : { callback: (v) => moneyShort(v).replace('₹', '') } },
      },
    },
  });
}

export function donut(canvas, labels, data, colors = PALETTE) {
  return make(canvas, {
    type: 'doughnut',
    data: { labels, datasets: [{ data, backgroundColor: colors, borderWidth: 0, hoverOffset: 6 }] },
    options: {
      cutout: '72%', responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: { ...tooltip, callbacks: { label: (c) => ` ${c.label}: ${money(c.parsed)}` } } },
    },
  });
}

export function sparkline(canvas, data, color = '#1f7bff') {
  return make(canvas, {
    type: 'line',
    data: { labels: data.map((_, i) => i), datasets: [{ data, borderColor: color, borderWidth: 2, tension: 0.4, pointRadius: 0, fill: true,
      backgroundColor: (ctx) => { const g = ctx.chart.ctx.createLinearGradient(0, 0, 0, ctx.chart.height || 34); g.addColorStop(0, color + '55'); g.addColorStop(1, color + '00'); return g; } }] },
    options: { responsive: false, maintainAspectRatio: false, animation: false, plugins: { legend: { display: false }, tooltip: { enabled: false } },
      scales: { x: { display: false }, y: { display: false } }, events: [] },
  });
}
