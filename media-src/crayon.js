// Wax crayon: colour-by-number on sketchbook paper. Ported from mockups/media/crayon.html (approved, round 2:
// more variation in the scribbles' line weight). Everything that is wax goes through one shared SVG filter
// (P + 'wax'): pressure (opacity) against the paper's tooth decides how much grain sparkles through.
defMedium((() => {
  const ID = 'crayon', P = 'm-crayon-';
  const PAPER = '#fbf6e9';      // the drawing paper
  const INK = '#2a211e';        // the "black" crayon (a warm, waxy black)
  const CHALK = '#fbf6e9';      // the "white" crayon, for letters on very dark tiles
  const NAVY = '#1f2f6b';       // the "midnight blue" crayon used for the trace
  const CRAYONS = ['#ed1c24', '#ff7f27', '#ffd400', '#7ac143', '#00a651', '#00aeef', '#2e3192', '#8e44ad', '#7b4a2a'];
  const WAX = `url(#${P}wax)`;
  let TEX = null;                       // { paper: dataURL, grain: canvas } made in build
  const geo = new Map();                // per-tile scribble geometry (pure geometry, fill-independent)
  const cols = new Map();               // per-fill derived colours

  // ---------- small helpers ----------
  const f1 = (v) => v.toFixed(1);
  let normCtx = null;
  const norm = (c) => {                 // any CSS colour -> '#rrggbb' (cached by the caller)
    if (/^#[0-9a-f]{6}$/i.test(c)) return c;
    if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + [...c.slice(1)].map((h) => h + h).join('');
    if (!normCtx) { const cv = document.createElement('canvas'); cv.width = cv.height = 1; normCtx = cv.getContext('2d'); }
    normCtx.fillStyle = '#000'; normCtx.fillStyle = c; const s = normCtx.fillStyle;
    if (s[0] === '#') return s;
    const m = s.match(/[\d.]+/g); return m ? '#' + m.slice(0, 3).map((v) => (+v | 0).toString(16).padStart(2, '0')).join('') : '#888888';
  };
  const hx = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const toHex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, k) => toHex(hx(a).map((v, i) => v + (hx(b)[i] - v) * k));
  const lumOf = (hex) => { const c = hx(hex).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  function colsOf(fill) {
    let c = cols.get(fill); if (c) return c;
    const h = norm(fill), L = lumOf(h);
    // the scribble lets about a third of the paper through, so judge the ink against that, not the bare crayon
    const Le = lumOf(mix(h, PAPER, 0.3)), cInk = (Le + 0.05) / (lumOf(INK) + 0.05), cChalk = (lumOf(CHALK) + 0.05) / (Le + 0.05);
    c = { h, L, pass2: mix(h, '#000000', 0.05), edge: mix(h, '#2a1410', 0.28), dark: cChalk > cInk };
    cols.set(fill, c); return c;
  }
  const hexXY = (cx, cy, r) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 180 * (60 * i - 30); return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  const rngOf = (seed) => { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e6) / 1e6; }; };
  const hashOf = (...a) => { let h = 2166136261; for (const v of a) { const s = String(v); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); } return h >>> 0; };
  const path = (H, g, attrs) => { const e = H.mk('path', attrs); g.append(e); return e; };

  // clip a line c + u*d (u free) against the convex hex of radius r: returns [u0,u1] or null
  function hexSpan(cx, cy, r, px, py, dx, dy) {
    const Q = hexXY(cx, cy, r); let lo = -1e9, hi = 1e9;
    for (let i = 0; i < 6; i++) {
      const [ax, ay] = Q[i], [bx, by] = Q[(i + 1) % 6];
      const nx = -(by - ay), ny = bx - ax;
      const sx = cx - ax, sy = cy - ay, sgn = Math.sign(nx * sx + ny * sy) || 1;
      const Nx = nx * sgn, Ny = ny * sgn;
      const num = Nx * (px - ax) + Ny * (py - ay), den = Nx * dx + Ny * dy;
      if (Math.abs(den) < 1e-9) { if (num < 0) return null; continue; }
      const u = -num / den; if (den > 0) lo = Math.max(lo, u); else hi = Math.min(hi, u);
    }
    return lo < hi ? [lo, hi] : null;
  }

  // a back-and-forth crayon scribble that (almost) fills a hex. With o.wr each stroke is dealt a pressure
  // (thin / medium / heavy, drifting as a random walk), and some strokes swell in the middle where the hand bore down.
  // Returns [thin, medium, heavy] path strings.
  function scribble(cx, cy, r, ang, gap, rnd, o = {}) {
    const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx;
    let flip = false, first = true, px0 = 0, py0 = 0, pq = -1;
    const W = o.wr, bins = ['', '', ''], wp = o.weights || [0.3, 0.75], sw = o.swell ?? 0.45;
    const v0 = o.from ?? -r, v1 = o.to ?? r;
    for (let v = v0 + gap * (0.3 + rnd() * 0.5); v < v1; v += gap * (0.8 + rnd() * 0.45)) {
      const px = cx + nx * v, py = cy + ny * v, s = hexSpan(cx, cy, r, px, py, dx, dy); if (!s) continue;
      const inA = (o.inset ?? 3) * (rnd() * 1.7 - 0.5), inB = (o.inset ?? 3) * (rnd() * 1.7 - 0.5);
      let u0 = s[0] + inA, u1 = s[1] - inB; if (u1 - u0 < 3) continue;
      if (flip) [u0, u1] = [u1, u0];
      const ax = px + dx * u0, ay = py + dy * u0, bx = px + dx * u1, by = py + dy * u1;
      const bow = (rnd() - 0.5) * 3;
      const mx = (ax + bx) / 2 + nx * bow, my = (ay + by) / 2 + ny * bow;
      pq = pq < 0 ? W() : pq + (W() - 0.5) * 0.75; if (pq < 0) pq = -pq; if (pq > 1) pq = 2 - pq;
      const b = pq < wp[0] ? 0 : pq < wp[1] ? 1 : 2;
      bins[b] += (first ? '' : `M${f1(px0)} ${f1(py0)}L${f1(ax)} ${f1(ay)}`) + `${first ? `M${f1(ax)} ${f1(ay)}` : ''}Q${f1(mx)} ${f1(my)} ${f1(bx)} ${f1(by)}`;
      if (b < 2 && W() < sw) {
        const t0 = 0.12 + W() * 0.25, t1 = 0.6 + W() * 0.28;
        const Pt = (t) => [(1 - t) ** 2 * ax + 2 * (1 - t) * t * mx + t * t * bx, (1 - t) ** 2 * ay + 2 * (1 - t) * t * my + t * t * by];
        const C = [(1 - t0) * (1 - t1) * ax + ((1 - t0) * t1 + t0 * (1 - t1)) * mx + t0 * t1 * bx, (1 - t0) * (1 - t1) * ay + ((1 - t0) * t1 + t0 * (1 - t1)) * my + t0 * t1 * by];
        const [sx, sy] = Pt(t0), [ex, ey] = Pt(t1);
        bins[2] += `M${f1(sx)} ${f1(sy)}Q${f1(C[0])} ${f1(C[1])} ${f1(ex)} ${f1(ey)}`;
      }
      first = false; px0 = bx; py0 = by;
      flip = !flip;
    }
    return bins;
  }
  function scribblePaths(H, g, bins, stroke, widths, ops) {
    bins.forEach((d, i) => { if (d) path(H, g, { d, fill: 'none', stroke, 'stroke-width': widths[i], 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-opacity': ops[i] }); });
  }
  // a wobbly, hand-drawn hex outline: each side its own slightly bowed stroke that overshoots the corners
  function wobblyHex(cx, cy, r, rnd, over = 2.4, wob = 1.6) {
    const Q = hexXY(cx, cy, r).map(([x, y]) => [x + (rnd() - 0.5) * wob * 1.4, y + (rnd() - 0.5) * wob * 1.4]);
    let d = '';
    for (let i = 0; i < 6; i++) {
      const [ax, ay] = Q[i], [bx, by] = Q[(i + 1) % 6], L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L;
      const o0 = rnd() * over, o1 = rnd() * over, bow = (rnd() - 0.5) * wob * 2;
      const sx = ax - ux * o0, sy = ay - uy * o0, ex = bx + ux * o1, ey = by + uy * o1;
      d += `M${f1(sx)} ${f1(sy)}Q${f1((sx + ex) / 2 - uy * bow)} ${f1((sy + ey) / 2 + ux * bow)} ${f1(ex)} ${f1(ey)}`;
    }
    return d;
  }
  // a hand-drawn loop (the circle a kid draws round an answer): a bit more than one turn, never quite closed
  function loop(cx, cy, rx, ry, rnd) {
    const a0 = rnd() * 6.28, turns = 1.12 + rnd() * 0.12, n = 26; let d = '';
    for (let k = 0; k <= n; k++) {
      const t = a0 + (k / n) * turns * 6.283, w = 1 + 0.06 * Math.sin(k * 0.9 + a0) + (k / n) * 0.07;
      d += (k ? 'L' : 'M') + f1(cx + Math.cos(t) * rx * w) + ' ' + f1(cy + Math.sin(t) * ry * w);
    }
    return d;
  }
  // an eraser lift: a small patch rubbed back towards bare paper, for the digit to sit on
  function liftD(x, y, chars, rnd, k = 1) {
    const rx = (7.5 + chars * 4.2) * k, ry = 9.5 * k, rot = (rnd() - 0.5) * 16;
    let d = '';
    for (let j = -2; j <= 2; j++) { const yy = y + j * ry * 0.36, w = rx * Math.sqrt(1 - (j / 2.6) ** 2); d += `M${f1(x - w)} ${f1(yy + (rnd() - 0.5) * 1.2 * k)}L${f1(x + w)} ${f1(yy + (rnd() - 0.5) * 1.2 * k)}`; }
    return { d, transform: `rotate(${f1(rot)} ${f1(x)} ${f1(y)})`, w: f1(5.2 * k) };
  }

  // the tile's scribble geometry, made once per tile position (seeded by the tile, so it never jitters)
  function tileGeo(t, R) {
    const key = t.i + ',' + f1(t.x) + ',' + f1(t.y); let G = geo.get(key); if (G) return G;
    const rnd = rngOf(hashOf(ID, 'tile', t.i, f1(t.x), f1(t.y))), wr = rngOf(hashOf(ID, 'press', t.i, f1(t.x), f1(t.y)));
    const ang = (0.62 + (rnd() - 0.5) * 0.7) + (rnd() < 0.25 ? 1.2 : 0);   // most kids colour on a diagonal, some go the other way
    const s1 = scribble(t.x, t.y, R - 2.5, ang, 4.6, rnd, { inset: 3.2, wr });
    const a2 = ang + 1.1 + (rnd() - 0.5) * 0.5, from = -R * (0.2 + rnd() * 0.8), to = from + R * (0.9 + rnd() * 0.6);
    const s2 = scribble(t.x, t.y, R - 5, a2, 5.6, rnd, { inset: 5, from, to, wr, weights: [0.45, 0.85], swell: 0.3 });
    const o1 = wobblyHex(t.x, t.y, R - 1.6, rnd), o2 = wobblyHex(t.x, t.y, R - 2.4, rnd, 1.5, 2.2);
    const sr = rngOf(hashOf(ID, 'sel', t.i, f1(t.x), f1(t.y))), selD = wobblyHex(t.x, t.y, R - 0.5, sr, 3, 2);
    const lr = rngOf(hashOf(ID, 'letter', t.i)), tilt = (lr() - 0.5) * 7, lift1 = liftD(t.x, t.y + 27, 1, lr), dx = (lr() - 0.5) * 2;
    const lr2 = rngOf(hashOf(ID, 'letter', t.i)); lr2(); const lift2 = liftD(t.x, t.y + 27, 2, lr2);
    G = { s1, s2, o1, o2, selD, tilt, lift1, lift2, dx };
    if (geo.size > 600) geo.clear();
    geo.set(key, G); return G;
  }

  // ---------- canvas textures (made once, in build) ----------
  function makeTextures() {
    const r = rngOf(1234);
    // cartridge / drawing paper: warm white with soft fibre and a faint mottle
    const S = 384, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
    g.fillStyle = PAPER; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 90; i++) { const x = r() * S, y = r() * S, rad = 20 + r() * 70; const gr = g.createRadialGradient(x, y, 0, x, y, rad); const a = 0.035 * r(); gr.addColorStop(0, r() < 0.5 ? `rgba(120,95,60,${a})` : `rgba(255,255,255,${a * 2})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); }
    g.lineCap = 'round';
    for (let i = 0; i < 1400; i++) {
      const x = r() * S, y = r() * S, L = 3 + r() * 14, a = r() * 6.28; g.strokeStyle = r() < 0.6 ? `rgba(110,90,60,${0.05 + r() * 0.09})` : `rgba(255,255,255,${0.2 + r() * 0.3})`;
      g.lineWidth = 0.5 + r() * 0.7; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * L * 0.5 + (r() - 0.5) * 4, y + Math.sin(a) * L * 0.5 + (r() - 0.5) * 4, x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke();
    }
    const im = g.getImageData(0, 0, S, S), d = im.data; for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 9; d[i] += n; d[i + 1] += n; d[i + 2] += n; } g.putImageData(im, 0, 0);
    // the paper tooth for the celebration canvas: soft-edged speckles, opaque where the wax skips the grain
    const GS = 192, lo = document.createElement('canvas'); lo.width = lo.height = GS / 2; const lg = lo.getContext('2d');
    const li = lg.createImageData(GS / 2, GS / 2); for (let i = 0; i < li.data.length; i += 4) { li.data[i] = li.data[i + 1] = li.data[i + 2] = 0; li.data[i + 3] = r() * 255; } lg.putImageData(li, 0, 0);
    const gc = document.createElement('canvas'); gc.width = gc.height = GS; const gg = gc.getContext('2d'); gg.imageSmoothingEnabled = true; gg.drawImage(lo, 0, 0, GS, GS);
    const gi = gg.getImageData(0, 0, GS, GS), gd = gi.data; for (let i = 0; i < gd.length; i += 4) { const a = gd[i + 3] / 255; gd[i + 3] = Math.max(0, Math.min(255, (a - 0.6) * 4.2 * 255)); } gg.putImageData(gi, 0, 0);
    return { paper: c.toDataURL('image/png'), grain: gc };
  }

  // the wax filter: crayon pressure (opacity) against the paper's tooth; then full colour back, plus a faint sheen
  function waxFilter(defs, H, id, freq, rough = 1.6) {
    const mk = (tag, a, parent) => { const e = H.mk(tag, a); parent.append(e); return e; };
    const f = mk('filter', { id, x: '-8%', y: '-8%', width: '116%', height: '116%', 'color-interpolation-filters': 'sRGB' }, defs);
    mk('feTurbulence', { type: 'fractalNoise', baseFrequency: freq * 0.55, numOctaves: 2, seed: 4, result: 'jit' }, f);
    mk('feDisplacementMap', { in: 'SourceGraphic', in2: 'jit', scale: rough, xChannelSelector: 'R', yChannelSelector: 'G', result: 'src' }, f);
    mk('feTurbulence', { type: 'fractalNoise', baseFrequency: `${freq} ${freq * 0.72}`, numOctaves: 3, seed: 11, result: 'n' }, f);
    mk('feColorMatrix', { in: 'n', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  2.8 0 0 0 -0.9', result: 'fine' }, f);
    mk('feTurbulence', { type: 'fractalNoise', baseFrequency: freq * 0.06, numOctaves: 2, seed: 23, result: 'hn' }, f);
    mk('feColorMatrix', { in: 'hn', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 2.2 0 0 -0.6', result: 'hand' }, f);
    mk('feComposite', { in: 'fine', in2: 'hand', operator: 'arithmetic', k2: 0.82, k3: 0.3, k4: -0.1, result: 'tooth' }, f);
    mk('feComposite', { in: 'src', in2: 'tooth', operator: 'arithmetic', k1: 0, k2: 4.6, k3: -2.4, k4: -0.75, result: 'm' }, f);
    const ct = mk('feComponentTransfer', { in: 'src', result: 'solid' }, f);
    mk('feFuncA', { type: 'table', tableValues: '0 0.8 1 1 1 1 1 1 1 1 1' }, ct);
    mk('feComposite', { in: 'solid', in2: 'm', operator: 'in', result: 'wax' }, f);
    mk('feGaussianBlur', { in: 'm', stdDeviation: 0.5, result: 'bump' }, f);
    const sp = mk('feSpecularLighting', { in: 'bump', surfaceScale: 1.8, specularConstant: 0.6, specularExponent: 18, 'lighting-color': '#fffaf0', result: 'spec' }, f);
    mk('feDistantLight', { azimuth: 225, elevation: 50 }, sp);
    mk('feComposite', { in: 'spec', in2: 'wax', operator: 'in', result: 'shine' }, f);
    mk('feComposite', { in: 'shine', in2: 'wax', operator: 'arithmetic', k2: 0.3, k3: 1, result: 'out' }, f);
  }
  // the same filter as markup, for the panel previews (they run without build, so they carry their own copy)
  const waxMarkup = (id, freq, rough = 1.1) => `<filter id="${id}" x="-8%" y="-8%" width="116%" height="116%" color-interpolation-filters="sRGB">`
    + `<feTurbulence type="fractalNoise" baseFrequency="${freq * 0.55}" numOctaves="2" seed="4" result="jit"/>`
    + `<feDisplacementMap in="SourceGraphic" in2="jit" scale="${rough}" xChannelSelector="R" yChannelSelector="G" result="src"/>`
    + `<feTurbulence type="fractalNoise" baseFrequency="${freq} ${freq * 0.72}" numOctaves="3" seed="11" result="n"/>`
    + `<feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  2.8 0 0 0 -0.9" result="fine"/>`
    + `<feTurbulence type="fractalNoise" baseFrequency="${freq * 0.06}" numOctaves="2" seed="23" result="hn"/>`
    + `<feColorMatrix in="hn" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 2.2 0 0 -0.6" result="hand"/>`
    + `<feComposite in="fine" in2="hand" operator="arithmetic" k2="0.82" k3="0.3" k4="-0.1" result="tooth"/>`
    + `<feComposite in="src" in2="tooth" operator="arithmetic" k1="0" k2="4.6" k3="-2.4" k4="-0.75" result="m"/>`
    + `<feComponentTransfer in="src" result="solid"><feFuncA type="table" tableValues="0 0.8 1 1 1 1 1 1 1 1 1"/></feComponentTransfer>`
    + `<feComposite in="solid" in2="m" operator="in"/></filter>`;

  // ---------- drawing pieces shared by the board and the previews ----------
  function drawTileBody(H, g, t, R) {
    const G = tileGeo(t, R), C = colsOf(t.fill);
    // 1. the main scribble: medium pressure on the whole, back and forth, not quite to the line
    scribblePaths(H, g, G.s1, C.h, [2.4, 4.1, 5.9], [0.5, 0.62, 0.72]);
    // 2. a second, lighter pass across it in another direction, over part of the tile
    scribblePaths(H, g, G.s2, C.pass2, [2.1, 3.6, 5], [0.38, 0.46, 0.55]);
    // 3. the outline, pressed hard: same crayon, a shade darker because heavy wax builds up
    path(H, g, { d: G.o1, fill: 'none', stroke: C.edge, 'stroke-width': 3.2, 'stroke-linecap': 'round', 'stroke-opacity': 0.78 });
    path(H, g, { d: G.o2, fill: 'none', stroke: C.edge, 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-opacity': 0.6 });
    // selected: the tile traced round again, hard, in midnight blue (scratched back to paper first on very dark tiles)
    if (t.sel) {
      if (C.dark) path(H, g, { d: G.selD, fill: 'none', stroke: PAPER, 'stroke-width': 7, 'stroke-linecap': 'round', 'stroke-opacity': 0.85 });
      path(H, g, { d: G.selD, fill: 'none', stroke: NAVY, 'stroke-width': 3.6, 'stroke-linecap': 'round' });
    }
  }
  const letterAttrs = (x, y, tilt, fill) => ({ x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central', transform: `rotate(${f1(tilt)} ${f1(x)} ${f1(y)})`, 'font-family': 'Mali, system-ui, sans-serif', 'font-weight': 700, 'font-size': 36, fill, stroke: fill, 'stroke-width': 1.3, 'stroke-linejoin': 'round' });
  const digitAttrs = (x, y, size = 18) => ({ x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': 'Mali, system-ui, sans-serif', 'font-weight': 700, 'font-size': size, fill: INK, stroke: INK, 'stroke-width': 0.7 });

  // celebration: rainbow + stars + loops, as plain geometry (board-free, scaled at draw time)
  const RAINBOW = ['#ec4f37', '#f6832a', '#f7b52a', '#76bf6a', '#358bd2', '#7c4fb5'];

  return {
    id: ID,
    name: 'Wax Crayon',
    blurb: 'Colour-by-number on sketchbook paper, the grain sparkling through every scribble.',
    fonts: ['Mali:wght@700'],
    ramp: CRAYONS.slice(),
    names: { palette: 'Crayon Box', tray: 'Sketchbook', finish: 'Scribbled', font: 'Crayon Caps', counts: 'Colour by Number', walls: 'Pressed Hard', trail: 'Word Search', party: 'Crayon Rainbow' },

    build(H) { TEX = makeTextures(); },
    defs(defs, H) {
      waxFilter(defs, H, P + 'wax', 0.78);
      // the sketchbook paper as a board-space pattern: the finish lays a sheet of it under each scribble,
      // so the grain shows through as paper even when the tiles sit on someone else's tray
      const pt = H.mk('pattern', { id: P + 'paper', width: 320, height: 320, patternUnits: 'userSpaceOnUse' });
      pt.append(H.mk('image', { href: TEX.paper, width: 320, height: 320 })); defs.append(pt);
    },

    tray: {
      // the empty slot a used-up tile leaves: it belongs to the tray, so any tiles on this tray leave this
      gone(g, t, H) {
        // left uncoloured: only a light grey outline the kid never filled in
        const rnd = rngOf(hashOf(ID, 'gone', t.i, f1(t.x), f1(t.y)));
        const w = H.mk('g', { filter: WAX });
        path(H, w, { d: wobblyHex(t.x, t.y, H.R - 3, rnd, 2, 2.2), fill: 'none', stroke: '#9a948a', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-opacity': 0.6 });
        g.append(w);
      },
      light: true,
      apply(el, H) {
        if (!TEX) TEX = makeTextures();
        // a sketchbook page torn off its spiral: the perforation holes run along the top
        const hole = H && H.dark && H.dark() ? '#3a3c42' : '#e9e4d8';
        el.style.background = `radial-gradient(circle at 6px 6px,${hole} 0 4.2px,rgba(0,0,0,.14) 4.6px,transparent 5.4px) 22px 9px/22px 12px repeat-x, url(${TEX.paper})`;
        el.style.backgroundClip = 'padding-box';
        el.style.borderRadius = '3px';
        el.style.boxShadow = '0 1px 0 rgba(0,0,0,.05), 0 14px 26px -12px rgba(30,50,70,.45), 0 2px 6px rgba(30,50,70,.18)';
        el.style.color = INK;
      },
    },

    finish: {
      tile(g, t, H) {
        g.append(H.mk('polygon', { points: H.hexPts(t.x, t.y, H.R - 0.6), fill: `url(#${P}paper)` }));
        const w = H.mk('g', { filter: WAX }); drawTileBody(H, w, t, H.R); g.append(w);
      },
      ink(t) { return colsOf(t.fill).dark ? CHALK : INK; },
    },

    font: {
      letter(g, t, H) {
        const G = tileGeo(t, H.R);
        // black crayon pressed hard; a white crayon on tiles that ask for light ink
        const light = H.lum(norm(t.tc || '#000')) > 0.45;
        const e = H.mk('text', letterAttrs(t.x, t.y - 5, G.tilt, light ? CHALK : INK)); e.textContent = t.letter;
        const w = H.mk('g', { filter: WAX }); w.append(e); g.append(w);
      },
    },

    counts: {
      count(g, t, H) {
        const G = tileGeo(t, H.R), s = String(t.n), L = s.length > 1 ? G.lift2 : G.lift1;
        const w = H.mk('g', { filter: WAX });
        path(H, w, { d: L.d, transform: L.transform, fill: 'none', stroke: PAPER, 'stroke-width': L.w, 'stroke-linecap': 'round', 'stroke-opacity': 0.8 });
        const e = H.mk('text', digitAttrs(t.x + G.dx, t.y + 27, s.length > 1 ? 17 : 18)); e.textContent = s; w.append(e);
        g.append(w);
      },
    },

    walls: {
      wall(g, w, H) {
        // a fence the kid pressed really hard on: a fat black bar scribbled back and forth along the edge,
        // every pass going the whole way through the bends without lifting
        const Q0 = []; for (let i = 0; i + 1 < w.length; i += 2) Q0.push([w[i], w[i + 1]]);
        const n = Q0.length; if (n < 2) return;
        const rnd = rngOf(hashOf(ID, 'wall', f1(Q0[0][0] + Q0[n - 1][0]), f1(Q0[0][1] + Q0[n - 1][1]), n));
        const U = Q0.slice(1).map(([x, y], i) => { const L = Math.hypot(x - Q0[i][0], y - Q0[i][1]) || 1; return [(x - Q0[i][0]) / L, (y - Q0[i][1]) / L]; });
        const N = Q0.map((_, i) => {
          const a = U[Math.max(i - 1, 0)], b = U[Math.min(i, n - 2)], m = [-(a[1] + b[1]) / 2, (a[0] + b[0]) / 2], k = (m[0] * -b[1] + m[1] * b[0]) || 1;
          return [m[0] / k, m[1] / k];
        });
        const pass = (rev, off) => {
          const ex = 3 + rnd() * 2, oEnd = off + (rnd() - 0.5) * 2;
          const Q = Q0.map(([x, y], i) => { const o = i === n - 1 ? oEnd : i === 0 ? off : off + (oEnd - off) * (i / (n - 1)); return [x + N[i][0] * o, y + N[i][1] * o]; });
          Q[0] = [Q[0][0] - U[0][0] * ex, Q[0][1] - U[0][1] * ex]; Q[n - 1] = [Q[n - 1][0] + U[n - 2][0] * ex, Q[n - 1][1] + U[n - 2][1] * ex];
          if (rev) Q.reverse();
          return Q.map(([x, y], i) => (i ? 'L' : 'M') + f1(x) + ' ' + f1(y)).join('');
        };
        let d = ''; for (let k = 0; k < 5; k++) d += pass(k % 2, -4.6 + k * 2.3 + (rnd() - 0.5));
        const mid = pass(0, (rnd() - 0.5) * 1.5);
        const wg = H.mk('g', { filter: WAX });
        // a faint rub of bare paper along both sides, where the hard strokes pushed the other wax aside:
        // it barely shows on bright crayon, and keeps the bar apart from near-black tiles
        // (its own group, so the bar's wax still sits on whatever is below at full strength)
        const hg = H.mk('g', { filter: WAX });
        path(H, hg, { d, fill: 'none', stroke: PAPER, 'stroke-width': 8.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-opacity': 0.4 });
        g.append(hg);
        path(H, wg, { d, fill: 'none', stroke: INK, 'stroke-width': 3.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-opacity': 0.8 });
        path(H, wg, { d: mid, fill: 'none', stroke: INK, 'stroke-width': 4.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-opacity': 0.9 });
        g.append(wg);
      },
    },

    trail: {
      trail(g, pts, H, info) {
        // circle the letters you've picked and join the circles: a word-search trace in midnight-blue crayon.
        // Each circle is seeded by its tile, so circles already drawn stay put as the word grows.
        const cells = (info && info.cells) || pts.map((_, i) => i), rad = 19.5;
        let d = '';
        pts.forEach((p, i) => { d += loop(p[0], p[1] - 4, rad, rad * 1.05, rngOf(hashOf(ID, 'loop', cells[i]))); });
        for (let i = 1; i < pts.length; i++) {
          const [ax, ay] = pts[i - 1], [bx, by] = pts[i], L = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / L, uy = (by - ay) / L;
          const k = rad + 1, rnd = rngOf(hashOf(ID, 'join', cells[i - 1], cells[i]));
          const sx = ax + ux * k, sy = ay - 4 + uy * k, ex = bx - ux * k, ey = by - 4 - uy * k, bow = (rnd() - 0.5) * 5;
          if (L > 2 * k + 1) d += `M${f1(sx)} ${f1(sy)}Q${f1((sx + ex) / 2 - uy * bow)} ${f1((sy + ey) / 2 + ux * bow)} ${f1(ex)} ${f1(ey)}`;
        }
        // sgraffito: scratched through the wax back to bare paper, then drawn in midnight blue inside the scratch
        const wg = H.mk('g', { filter: WAX });
        path(H, wg, { d, fill: 'none', stroke: PAPER, 'stroke-width': 9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-opacity': 0.82 });
        path(H, wg, { d, fill: 'none', stroke: NAVY, 'stroke-width': 3.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-opacity': 0.95 });
        g.append(wg);
      },
    },

    party: {
      start(ctx, W, Ht, cx, cy, H, info) {
        // a wobbly rainbow scribbled over the board, band by band, then crayon stars and loops burst out around it
        const bw = info && info.board ? Math.min(info.board.width, info.board.height * 1.15) : Math.min(W, Ht) * 0.7;
        const Rr = Math.max(90, bw * 0.4), k = Rr / 40, ocx = cx, ocy = cy + Rr * 0.42;
        const rnd = rngOf(hashOf(ID, 'party', (info && info.words) || ''));
        const dpr = (ctx.getTransform ? ctx.getTransform().a : 1) || 1;
        const oc = document.createElement('canvas'); oc.width = Math.ceil(W * dpr); oc.height = Math.ceil(Ht * dpr); const o = oc.getContext('2d');
        const grain = TEX ? o.createPattern(TEX.grain, 'repeat') : null;
        // the bands: several passes each, at their own pressure; one heavy pass bears down through the middle
        const bands = RAINBOW.map((c, i) => {
          const rr = Rr - i * 5.2 * k, passes = [];
          const np = 3 + Math.round(k);
          for (let p = 0; p < np; p++) {
            const off = (rnd() - 0.5) * 4.2 * k, pts = [];
            for (let s = 0; s <= 28; s++) { const a = Math.PI * (1 - s / 28); pts.push([ocx + Math.cos(a) * (rr + off) + (rnd() - 0.5) * 1.6 * k, ocy - Math.sin(a) * (rr + off) * 0.95 + (rnd() - 0.5) * 1.6 * k]); }
            passes.push({ pts, w: (2.4 + rnd() * 2.2) * Math.min(k, 2.6), a: 0.55 + rnd() * 0.3, heavy: p === 0, s0: 0.2 + rnd() * 0.15, s1: 0.65 + rnd() * 0.15 });
          }
          return { c, passes, t0: 120 + i * 120 };
        });
        // flying bits: stars and loops, thrown out from behind the rainbow
        const bits = [], far = Math.max(W, Ht) * 0.55;
        for (let i = 0; i < 26; i++) {
          const a = -Math.PI * (0.05 + rnd() * 0.9) + (i % 4 === 3 ? Math.PI * (0.25 + rnd() * 0.5) : 0), d = Rr * (0.9 + rnd() * 0.5) + rnd() * far * 0.45;
          bits.push({ kind: i % 3 === 2 ? 'loop' : 'star', c: CRAYONS[(rnd() * 9) | 0], a, d, size: (5 + rnd() * 5) * Math.min(k, 2.2), spin: (rnd() - 0.5) * 3, t0: 650 + rnd() * 450, seed: (rnd() * 1e6) | 0 });
        }
        const ease = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;
        const stroke = (pts, upto, c, w, a) => {
          const n = Math.floor(upto * (pts.length - 1)); if (n < 1) return;
          o.beginPath(); o.moveTo(pts[0][0], pts[0][1]); for (let s = 1; s <= n; s++) o.lineTo(pts[s][0], pts[s][1]);
          o.strokeStyle = c; o.lineWidth = w; o.globalAlpha = a; o.stroke();
        };
        return {
          dur: 3600, stillT: 1500,
          frame(t) {
            o.setTransform(1, 0, 0, 1, 0, 0); o.globalCompositeOperation = 'source-over'; o.globalAlpha = 1; o.clearRect(0, 0, oc.width, oc.height);
            o.setTransform(dpr, 0, 0, dpr, 0, 0); o.lineCap = 'round'; o.lineJoin = 'round';
            for (const b of bands) {
              const u = ease((t - b.t0) / 650); if (u <= 0) continue;
              for (const p of b.passes) {
                stroke(p.pts, u, b.c, p.w, p.a);
                if (p.heavy && u > p.s0) { const mid = p.pts.slice(Math.floor(p.s0 * 28), Math.floor(Math.min(u, p.s1) * 28) + 1); stroke(mid, 1, b.c, p.w * 1.5, 0.6); }
              }
            }
            for (const b of bits) {
              const u = ease((t - b.t0) / 900); if (u <= 0) continue;
              const x = ocx + Math.cos(b.a) * b.d * u, y = ocy - Rr * 0.45 + Math.sin(b.a) * b.d * u + (t - b.t0) * (t - b.t0) * 0.00002 * k;
              const r = b.size * (0.4 + 0.6 * u), rot = b.spin * u, R1 = rngOf(b.seed);
              o.save(); o.translate(x, y); o.rotate(rot); o.globalAlpha = 0.92; o.strokeStyle = b.c; o.lineWidth = Math.max(2.2, Math.min(5, r * 0.2));
              o.beginPath();
              if (b.kind === 'star') { for (let s = 0; s <= 5; s++) { const aa = -Math.PI / 2 + s * 4 * Math.PI / 5, px = Math.cos(aa) * r + (R1() - 0.5) * r * 0.12, py = Math.sin(aa) * r + (R1() - 0.5) * r * 0.12; s ? o.lineTo(px, py) : o.moveTo(px, py); } }
              else { const a0 = R1() * 6.28, n = 22; for (let s = 0; s <= n; s++) { const aa = a0 + (s / n) * 1.18 * 6.283, w = 1 + (s / n) * 0.1; const px = Math.cos(aa) * r * 0.6 * w, py = Math.sin(aa) * r * 0.6 * w; s ? o.lineTo(px, py) : o.moveTo(px, py); } }
              o.stroke(); o.restore();
            }
            // the paper's tooth: the grain shows through every stroke
            if (grain) { o.setTransform(1, 0, 0, 1, 0, 0); o.globalAlpha = 0.85; o.globalCompositeOperation = 'destination-out'; o.fillStyle = grain; o.fillRect(0, 0, oc.width, oc.height); }
            ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(oc, 0, 0); ctx.restore();
          },
        };
      },
    },

    preview: {
      tray() {
        let d = ''; const r = rngOf(7);
        for (let i = 0; i < 26; i++) { const x = -28 + r() * 56, y = -16 + r() * 37, a = r() * 6.28, L = 2 + r() * 5; d += `M${f1(x)} ${f1(y)}l${f1(Math.cos(a) * L)} ${f1(Math.sin(a) * L)}`; }
        let holes = ''; for (let x = -24; x <= 24; x += 8) holes += `<circle cx="${x}" cy="-16" r="2.1" fill="#e9e4d8" stroke="rgba(0,0,0,.18)" stroke-width=".5"/>`;
        return `<svg viewBox="-28 -21 56 42"><rect x="-28" y="-21" width="56" height="42" fill="${PAPER}"/><path d="${d}" stroke="#8a7a5c" stroke-opacity=".22" stroke-width=".5" stroke-linecap="round"/>${holes}</svg>`;
      },
      finish(H) {
        const id = P + 'pv' + Math.random().toString(36).slice(2);
        const t = { i: 4, x: 0, y: 0, fill: CRAYONS[2] }, Hm = { mk: (tag, a) => ({ tag, a }) };
        const out = []; const g = { append: (e) => out.push(e) };
        drawTileBody({ mk: Hm.mk }, g, t, 47);
        const svgEls = out.map(({ tag, a }) => `<${tag} ${Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('');
        return `<svg viewBox="-52 -44 104 88"><defs>${waxMarkup(id, 0.5, 1.2)}</defs><rect x="-80" y="-60" width="160" height="120" fill="${PAPER}"/><g filter="url(#${id})">${svgEls}</g></svg>`;
      },
      font() {
        const id = P + 'pv' + Math.random().toString(36).slice(2);
        const L = (ch, x, tilt) => `<text x="${x}" y="2" text-anchor="middle" dominant-baseline="central" transform="rotate(${tilt} ${x} 2)" font-family="Mali, system-ui, sans-serif" font-weight="700" font-size="30" fill="${INK}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round">${ch}</text>`;
        return `<svg viewBox="-28 -21 56 42"><defs>${waxMarkup(id, 0.9)}</defs><g filter="url(#${id})">${L('A', -11, -3)}${L('b', 12, 3)}</g></svg>`;
      },
      counts() {
        const id = P + 'pv' + Math.random().toString(36).slice(2), r = rngOf(3), Lf = liftD(2, 6, 1, r, 1.3);
        let sc = ''; for (let v = -40; v < 40; v += 4.2) sc += `M${f1(-30)} ${f1(v)}L${f1(40)} ${f1(v - 26)}`;
        return `<svg viewBox="-28 -21 56 42"><defs>${waxMarkup(id, 0.9)}<clipPath id="${id}c"><polygon points="${hexXY(10, 18, 44).map((p) => p.map(f1).join(',')).join(' ')}"/></clipPath></defs><rect x="-28" y="-21" width="56" height="42" fill="${PAPER}"/>`
          + `<g filter="url(#${id})"><g clip-path="url(#${id}c)"><path d="${sc}" stroke="${CRAYONS[5]}" stroke-width="3.6" stroke-opacity=".62" fill="none" stroke-linecap="round"/></g>`
          + `<path d="${Lf.d}" transform="${Lf.transform}" stroke="${PAPER}" stroke-width="${Lf.w}" stroke-opacity=".85" stroke-linecap="round" fill="none"/>`
          + `<text x="2" y="6" text-anchor="middle" dominant-baseline="central" font-family="Mali, system-ui, sans-serif" font-weight="700" font-size="22" fill="${INK}" stroke="${INK}" stroke-width=".8">6</text></g></svg>`;
      },
      walls() {
        const id = P + 'pv' + Math.random().toString(36).slice(2), r = rngOf(11);
        const pts = [[-19, -12], [-4, -4], [-4, 10], [12, 17]];
        const pass = (off) => pts.map(([x, y], i) => (i ? 'L' : 'M') + f1(x + off + (r() - 0.5)) + ' ' + f1(y + off * 0.3 + (r() - 0.5))).join('');
        let d = ''; for (let k = 0; k < 5; k++) d += pass(-3.6 + k * 1.8);
        return `<svg viewBox="-28 -21 56 42"><defs>${waxMarkup(id, 0.9)}</defs><rect x="-28" y="-21" width="56" height="42" fill="${PAPER}"/><g filter="url(#${id})"><path d="${d}" fill="none" stroke="${INK}" stroke-width="2.8" stroke-opacity=".8" stroke-linecap="round" stroke-linejoin="round"/><path d="${pass(0)}" fill="none" stroke="${INK}" stroke-width="3.4" stroke-opacity=".9" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;
      },
      trail() {
        const id = P + 'pv' + Math.random().toString(36).slice(2);
        const d = loop(-14, -2, 10, 10.5, rngOf(5)) + loop(14, 4, 10, 10.5, rngOf(9)) + 'M-3.6 0.4Q0 1 3.6 1.6';
        return `<svg viewBox="-28 -21 56 42"><defs>${waxMarkup(id, 0.9)}</defs><rect x="-28" y="-21" width="56" height="42" fill="${PAPER}"/>`
          + `<g filter="url(#${id})"><text x="-14" y="-2" text-anchor="middle" dominant-baseline="central" font-family="Mali, system-ui, sans-serif" font-weight="700" font-size="15" fill="${INK}">G</text><text x="14" y="4" text-anchor="middle" dominant-baseline="central" font-family="Mali, system-ui, sans-serif" font-weight="700" font-size="15" fill="${INK}">O</text>`
          + `<path d="${d}" fill="none" stroke="${PAPER}" stroke-width="4.6" stroke-opacity=".8" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${NAVY}" stroke-width="2" stroke-linecap="round"/></g></svg>`;
      },
      party() {
        const id = P + 'pv' + Math.random().toString(36).slice(2), r = rngOf(99);
        let arcs = '';
        RAINBOW.forEach((c, i) => {
          const rr = 18 - i * 2.4;
          for (let p = 0; p < 2; p++) { let d = ''; for (let s = 0; s <= 12; s++) { const a = Math.PI * (1 - s / 12); d += (s ? 'L' : 'M') + f1(Math.cos(a) * rr + (r() - 0.5) * 0.8) + ' ' + f1(14 - Math.sin(a) * rr * 0.95 + (r() - 0.5) * 0.8); } arcs += `<path d="${d}" fill="none" stroke="${c}" stroke-width="${f1(1.6 + r() * 0.8)}" stroke-opacity=".75" stroke-linecap="round" stroke-linejoin="round"/>`; }
        });
        const star = (cx, cy, rad, c) => { let d = ''; for (let s = 0; s <= 5; s++) { const a = -Math.PI / 2 + s * 4 * Math.PI / 5; d += (s ? 'L' : 'M') + f1(cx + Math.cos(a) * rad) + ' ' + f1(cy + Math.sin(a) * rad); } return `<path d="${d}" fill="none" stroke="${c}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>`; };
        return `<svg viewBox="-28 -21 56 42"><defs>${waxMarkup(id, 1.1)}</defs><g filter="url(#${id})">${arcs}${star(-21, -13, 4.5, '#f7b52a')}${star(21, -15, 3.8, '#ec4f37')}${star(23, 4, 3, '#5161c7')}${star(-23, 3, 3, '#25a493')}<path d="${loop(13, -6, 2.6, 2.6, rngOf(4))}" fill="none" stroke="#7c4fb5" stroke-width="1.3"/></g></svg>`;
      },
    },
  };
})());
