// A minimal medium that exercises every hook. Not shipped; it shows the shape of a module.
defMedium((() => {
  const ID = '_stub', P = 'm-_stub-';
  return {
    id: ID, name: 'Stub', fonts: ['Fredoka'],
    ramp: ['#e8553f', '#f08a3c', '#f4b740', '#d9cf6a', '#8cc48a', '#4fae9f', '#4b8fc7', '#5f72c9', '#7a5cb8'],
    names: { palette: 'Stub Inks', tray: 'Stub Paper', finish: 'Stub Print', font: 'Stub Type', counts: 'Stub Numbers', walls: 'Stub Rule', trail: 'Stub Line', party: 'Stub Party' },
    build(H) { const c = H.canvas(64, 64), x = c.getContext('2d'); x.fillStyle = '#f4efe2'; x.fillRect(0, 0, 64, 64); x.fillStyle = 'rgba(0,0,0,.08)'; for (let i = 0; i < 200; i++) x.fillRect(Math.random() * 64, Math.random() * 64, 1, 1); this.paper = c.toDataURL(); },
    defs(defs, H) { defs.insertAdjacentHTML('beforeend', `<pattern id="${P}grain" width="64" height="64" patternUnits="userSpaceOnUse"><image href="${this.paper}" width="64" height="64"/></pattern>`); },
    tray: {
      light: true, apply(el) { el.style.background = `url(${this.paper})`; }, under(g, H, b) {},
      gone(g, t, H) { g.append(H.mk('polygon', { points: H.hexPts(t.x, t.y, H.R - 2), fill: 'none', stroke: 'rgba(0,0,0,.25)', 'stroke-dasharray': '4 5' })); },
    },
    finish: {
      tile(g, t, H) { H.mk && g.append(H.mk('polygon', { points: H.hexPts(t.x, t.y, H.R), fill: t.sel ? '#fff6dc' : t.fill, stroke: '#1d1c1a', 'stroke-width': 2 })); },
      ink(t) { return t.sel ? '#1d1c1a' : null; },
    },
    font: { letter(g, t, H) { const e = H.mk('text', { x: t.x, y: t.y - 4, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': 'Fredoka', 'font-weight': 700, 'font-size': 34, fill: t.tc }); e.textContent = t.letter; g.append(e); } },
    counts: { count(g, t, H) { const e = H.mk('text', { x: t.x, y: t.y + 30, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: t.tc }); e.textContent = t.n; g.append(e); } },
    walls: { wall(g, pts, H) { const p = []; for (let i = 0; i < pts.length; i += 2) p.push(pts[i] + ',' + pts[i + 1]); g.append(H.mk('polyline', { points: p.join(' '), fill: 'none', stroke: '#1d1c1a', 'stroke-width': 9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })); } },
    trail: { trail(g, pts, H) { g.append(H.mk('polyline', { points: pts.map((p) => p.join(',')).join(' '), fill: 'none', stroke: '#c4568a', 'stroke-width': 8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })); } },
    party: { start(x, W, Ht, cx, cy, H) { const ps = Array.from({ length: 60 }, () => ({ x: Math.random() * W, y: -20 - Math.random() * 200, v: 2 + Math.random() * 3 })); return { dur: 3000, frame(t, k) { x.fillStyle = '#c4568a'; for (const p of ps) { p.y += p.v * k; x.fillRect(p.x, p.y, 6, 6); } } }; } },
    preview: { tray: () => '<svg viewBox="0 0 56 42"><rect width="56" height="42" fill="#f4efe2"/></svg>', finish: () => '<svg viewBox="-30 -30 60 60"><polygon points="0,-24 21,-12 21,12 0,24 -21,12 -21,-12" fill="#4b8fc7" stroke="#1d1c1a" stroke-width="2"/></svg>' },
  };
})());
