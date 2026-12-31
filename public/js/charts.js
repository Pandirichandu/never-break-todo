// Crisp responsive SVG charts & celebration confetti (zero external libraries)

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderProgressRing(percent, size = 112, stroke = 10) {
  const safe = Math.max(0, Math.min(100, Number(percent) || 0));
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (safe / 100) * circ;
  const color = safe >= 100 ? '#10b981' : safe >= 80 ? '#34d399' : safe >= 40 ? '#f59e0b' : '#38bdf8';
  return `
    <div class="progress-ring-wrap" style="width:${size}px;height:${size}px">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" class="progress-ring">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="var(--ring-track)" stroke-width="${stroke}" fill="none"/>
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="${color}" stroke-width="${stroke}" fill="none"
          stroke-linecap="round" stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"
          transform="rotate(-90 ${size / 2} ${size / 2})" class="ring-fill"/>
      </svg>
      <div class="progress-ring-label">
        <strong>${safe}%</strong>
        <span>done</span>
      </div>
    </div>`;
}

export function renderWeeklyBarChart(last7 = [], threshold = 80) {
  const w = 320;
  const h = 152;
  const padL = 24;
  const padR = 8;
  const padT = 16;
  const padB = 28;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const slot = innerW / Math.max(1, last7.length);
  const barW = Math.min(28, slot * 0.6);

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const thY = padT + innerH * (1 - threshold / 100);

  const bars = last7.map((d, i) => {
    const pct = d.total === 0 ? 0 : (d.percent || 0);
    const bh = Math.max(d.total === 0 ? 2 : 4, (pct / 100) * innerH);
    const x = padL + i * slot + (slot - barW) / 2;
    const y = padT + innerH - bh;
    const [yy, mm, dd] = d.date.split('-').map(Number);
    const dow = new Date(Date.UTC(yy, mm - 1, dd)).getUTCDay();
    const fill = d.frozen
      ? '#38bdf8'
      : d.total === 0
      ? 'var(--surface-3)'
      : pct >= threshold
      ? '#10b981'
      : pct >= 40
      ? '#f59e0b'
      : '#f43f5e';
    const label = dayNames[dow];
    const title = d.frozen ? `${d.date}: Frozen` : d.total ? `${d.date}: ${d.done}/${d.total} (${pct}%)` : `${d.date}: No tasks`;
    return `
      <g class="bar-group" data-day="${d.date}">
        <title>${escapeHtml(title)}</title>
        <rect x="${x.toFixed(1)}" y="${padT}" width="${barW.toFixed(1)}" height="${innerH}" rx="6" fill="var(--surface-3)" opacity="0.35"/>
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="6" fill="${fill}" class="chart-bar"/>
        <text x="${(x + barW / 2).toFixed(1)}" y="${h - 9}" text-anchor="middle" class="chart-axis">${label}</text>
      </g>`;
  }).join('');

  return `
    <svg viewBox="0 0 ${w} ${h}" class="nb-svg-chart" role="img" aria-label="Last 7 days completion bar chart">
      <line x1="${padL}" y1="${thY.toFixed(1)}" x2="${w - padR}" y2="${thY.toFixed(1)}" stroke="var(--amber)" stroke-dasharray="4 4" stroke-width="1.2" opacity="0.7"/>
      <text x="0" y="${(thY + 4).toFixed(1)}" class="chart-axis-sm">${threshold}%</text>
      ${bars}
    </svg>`;
}

export function renderTrendLineChart(last30 = [], threshold = 80) {
  if (!last30.length) return '';
  const w = 520;
  const h = 150;
  const padL = 28;
  const padR = 10;
  const padT = 14;
  const padB = 24;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  const pts = last30.map((d, i) => {
    const x = padL + (i / Math.max(1, last30.length - 1)) * innerW;
    const val = d.frozen ? 100 : (d.percent ?? 0);
    const y = padT + innerH * (1 - val / 100);
    return { x, y, val, d };
  });

  const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaD = `${lineD} L${pts[pts.length - 1].x.toFixed(1)},${(padT + innerH).toFixed(1)} L${pts[0].x.toFixed(1)},${(padT + innerH).toFixed(1)} Z`;
  const thY = padT + innerH * (1 - threshold / 100);

  const dots = pts
    .filter((_, i) => i === 0 || i === pts.length - 1 || i % 5 === 0)
    .map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.2" fill="#10b981" stroke="var(--surface-1)" stroke-width="1.5"><title>${escapeHtml(p.d.date)}: ${p.val}%</title></circle>`)
    .join('');

  return `
    <svg viewBox="0 0 ${w} ${h}" class="nb-svg-chart" role="img" aria-label="30-day completion trend">
      <defs>
        <linearGradient id="nbTrendGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#10b981" stop-opacity="0.32"/>
          <stop offset="100%" stop-color="#10b981" stop-opacity="0.01"/>
        </linearGradient>
      </defs>
      <text x="0" y="${padT + 4}" class="chart-axis-sm">100</text>
      ${threshold < 94 ? `<text x="4" y="${(thY + 4).toFixed(1)}" class="chart-axis-sm">${threshold}</text>` : ''}
      <text x="10" y="${padT + innerH + 4}" class="chart-axis-sm">0</text>
      <line x1="${padL}" y1="${thY.toFixed(1)}" x2="${w - padR}" y2="${thY.toFixed(1)}" stroke="var(--amber)" stroke-dasharray="4 4" stroke-width="1" opacity="0.6"/>
      <path d="${areaD}" fill="url(#nbTrendGrad)"/>
      <path d="${lineD}" fill="none" stroke="#10b981" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      ${dots}
      <text x="${padL}" y="${h - 6}" class="chart-axis-sm">${last30[0].date.slice(5)}</text>
      <text x="${w - padR}" y="${h - 6}" text-anchor="end" class="chart-axis-sm">Today</text>
    </svg>`;
}

export function renderHeatmapGrid(heatmap = [], compact = false) {
  const days = compact ? heatmap.slice(-84) : heatmap;
  if (!days.length) return '<p class="muted">Start completing habits to light up your chain!</p>';

  // Pad front so first column aligns to Sunday (0)
  const [yy, mm, dd] = days[0].date.split('-').map(Number);
  const startDow = new Date(Date.UTC(yy, mm - 1, dd)).getUTCDay();
  const padded = [...Array(startDow).fill(null), ...days];

  const cells = padded.map((d) => {
    if (!d) return '<span class="hm-cell hm-pad" aria-hidden="true"></span>';
    let lvl = 'hm-0';
    if (d.frozen) lvl = 'hm-frozen';
    else if (d.total === 0) lvl = 'hm-empty';
    else if (d.percent === 100) lvl = 'hm-4';
    else if (d.percent >= 80) lvl = 'hm-3';
    else if (d.percent >= 45) lvl = 'hm-2';
    else if (d.percent > 0) lvl = 'hm-1';
    else lvl = 'hm-miss';

    const tip = d.frozen
      ? `${d.date} · Streak Frozen ❄️`
      : d.total === 0
      ? `${d.date} · Rest day`
      : `${d.date} · ${d.done}/${d.total} (${d.percent}%)`;

    return `<button type="button" class="hm-cell ${lvl}" data-action="inspect-day" data-date="${d.date}" title="${escapeHtml(tip)}" aria-label="${escapeHtml(tip)}"></button>`;
  }).join('');

  return `
    <div class="hm-scroll">
      <div class="hm-grid ${compact ? 'hm-compact' : ''}">${cells}</div>
    </div>
    <div class="hm-legend">
      <span class="muted-xs">Less</span>
      <span class="hm-cell hm-miss"></span>
      <span class="hm-cell hm-1"></span>
      <span class="hm-cell hm-2"></span>
      <span class="hm-cell hm-3"></span>
      <span class="hm-cell hm-4"></span>
      <span class="hm-cell hm-frozen" title="Streak Freeze"></span>
      <span class="muted-xs">More / Freeze</span>
    </div>`;
}

// Lightweight canvas confetti burst on 100% day win
let confettiAnim = null;
export function launchConfetti() {
  const canvas = document.getElementById('confetti-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  ctx.scale(dpr, dpr);

  const colors = ['#10b981', '#34d399', '#f59e0b', '#38bdf8', '#a78bfa', '#fb7185'];
  const pieces = Array.from({ length: 70 }, () => ({
    x: window.innerWidth * (0.25 + Math.random() * 0.5),
    y: window.innerHeight * 0.25,
    vx: (Math.random() - 0.5) * 9,
    vy: -Math.random() * 9 - 3,
    size: 5 + Math.random() * 5,
    color: colors[Math.floor(Math.random() * colors.length)],
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.25,
    life: 1,
  }));

  if (confettiAnim) cancelAnimationFrame(confettiAnim);
  const tick = () => {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    let alive = 0;
    for (const p of pieces) {
      if (p.life <= 0) continue;
      alive++;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.26;
      p.rot += p.vrot;
      p.life -= 0.014;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
      ctx.restore();
    }
    if (alive > 0) confettiAnim = requestAnimationFrame(tick);
    else ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  };
  tick();
}
