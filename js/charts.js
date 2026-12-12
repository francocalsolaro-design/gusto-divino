/* Grafici SVG leggeri, senza librerie esterne. */
(function (root) {
  'use strict';
  const PAL = ['#C21C4D', '#212121', '#8E8E8E', '#3E6B8A', '#7A9A4A', '#8A5A9A', '#B8644A', '#4A8A7A', '#9A7A3A', '#5A5A8A', '#A84A6A', '#6A8A3A', '#3A6A9A', '#8A3A3A'];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmtK = (v) => { const a = Math.abs(v); if (a >= 1e6) return (v / 1e6).toFixed(1).replace('.', ',') + ' M'; if (a >= 1e4) return Math.round(v / 1e3) + 'k'; if (a >= 1e3) return (v / 1e3).toFixed(1).replace('.', ',') + 'k'; return Math.round(v * 10) / 10 + ''; };
  function niceMax(v) { if (v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; }

  function legend(series) {
    if (series.length < 2) return '';
    return '<div class="legend">' + series.map((s, i) => `<span><i style="background:${s.color || PAL[i % PAL.length]}"></i>${esc(s.name)}</span>`).join('') + '</div>';
  }

  // labels: ['Gen',...]; series: [{name, values:[...], color}]
  function bars(labels, series, opt) {
    opt = opt || {};
    const W = 340, H = opt.height || 170, padL = 34, padB = 20, padT = 8;
    const all = series.flatMap((s) => s.values.map((v) => (typeof v === 'number' && isFinite(v) ? v : 0)));
    const max = niceMax(Math.max(0, ...all)), min = Math.min(0, ...all);
    const lo = min < 0 ? -niceMax(-min) : 0;
    const y = (v) => padT + (H - padT - padB) * (1 - (v - lo) / (max - lo));
    const gw = (W - padL) / labels.length, bw = Math.max(2, (gw - 4) / series.length);
    let g = '';
    for (const t of [lo, (lo + max) / 2, max]) g += `<line x1="${padL}" x2="${W}" y1="${y(t)}" y2="${y(t)}" stroke="#E4E4E2"/><text x="${padL - 4}" y="${y(t) + 3}" text-anchor="end" class="ax">${fmtK(t)}</text>`;
    labels.forEach((lab, i) => {
      series.forEach((s, j) => {
        const v = typeof s.values[i] === 'number' && isFinite(s.values[i]) ? s.values[i] : 0;
        const x = padL + i * gw + 2 + j * bw, y0 = y(Math.max(0, v)), h = Math.abs(y(v) - y(0));
        g += `<rect x="${x.toFixed(1)}" y="${y0.toFixed(1)}" width="${(bw - 1).toFixed(1)}" height="${Math.max(0.5, h).toFixed(1)}" rx="1.5" fill="${s.color || PAL[j % PAL.length]}"><title>${esc(s.name)} · ${esc(lab)}: ${v.toLocaleString('it-IT', { maximumFractionDigits: 2 })}</title></rect>`;
      });
      g += `<text x="${padL + i * gw + gw / 2}" y="${H - 6}" text-anchor="middle" class="ax">${esc(lab)}</text>`;
    });
    return `<figure class="chart">${opt.title ? `<figcaption>${esc(opt.title)}</figcaption>` : ''}${legend(series)}<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.title || 'Grafico')}">${g}</svg></figure>`;
  }

  function lines(labels, series, opt) {
    opt = opt || {};
    const W = 340, H = opt.height || 170, padL = 34, padB = 20, padT = 8;
    const all = series.flatMap((s) => s.values.map((v) => (typeof v === 'number' && isFinite(v) ? v : 0)));
    const max = niceMax(Math.max(0, ...all));
    const y = (v) => padT + (H - padT - padB) * (1 - v / max);
    const x = (i) => padL + 6 + i * ((W - padL - 12) / Math.max(1, labels.length - 1));
    let g = '';
    for (const t of [0, max / 2, max]) g += `<line x1="${padL}" x2="${W}" y1="${y(t)}" y2="${y(t)}" stroke="#E4E4E2"/><text x="${padL - 4}" y="${y(t) + 3}" text-anchor="end" class="ax">${fmtK(t)}</text>`;
    labels.forEach((lab, i) => { g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle" class="ax">${esc(lab)}</text>`; });
    series.forEach((s, j) => {
      const c = s.color || PAL[j % PAL.length];
      const pts = s.values.map((v, i) => `${x(i).toFixed(1)},${y(typeof v === 'number' && isFinite(v) ? v : 0).toFixed(1)}`).join(' ');
      g += `<polyline points="${pts}" fill="none" stroke="${c}" stroke-width="2"/>`;
    });
    return `<figure class="chart">${opt.title ? `<figcaption>${esc(opt.title)}</figcaption>` : ''}${legend(series)}<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.title || 'Grafico')}">${g}</svg></figure>`;
  }

  // barre orizzontali: items [{label, value}]
  function hbars(items, opt) {
    opt = opt || {};
    const max = Math.max(0, ...items.map((i) => (isFinite(i.value) ? i.value : 0))) || 1;
    const fmt = opt.fmt || ((v) => v.toLocaleString('it-IT', { maximumFractionDigits: 2 }));
    return `<figure class="chart">${opt.title ? `<figcaption>${esc(opt.title)}</figcaption>` : ''}<div class="hbars">` + items.map((i) => {
      const v = isFinite(i.value) ? i.value : 0;
      return `<div class="hb"><span class="hb-l">${esc(i.label)}</span><span class="hb-t"><span style="width:${Math.max(0, v / max * 100).toFixed(1)}%"></span></span><span class="hb-v">${i.value === null || i.value === undefined ? '–' : fmt(v)}</span></div>`;
    }).join('') + '</div></figure>';
  }

  root.GDCharts = { bars, lines, hbars, PAL };
})(self);
