// Torn Paper (id collage): Eric Carle-style picture-book collage. White tissue painted with acrylic in one hue
// (brushed, fork-combed, finger-swirled, sponged, burlap- or carpet-stamped, dotted), cut into hexagons and glued
// onto white illustration board, where overlaps deepen. Walls are twigs cut from brown painted paper; the trail is
// a white paper cut-out edged in black crayon. Ported from mockups/media/collage.html (the approved preview).
defMedium((() => {
  const ID = 'collage', P = 'm-collage-';
  const NSV = 'http://www.w3.org/2000/svg';

  /* ---------- small colour + random helpers (the preview's own, so the sheets paint the same) ---------- */
  const rng = (seed) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const hx = (h) => { let s = String(h).trim().replace('#', ''); if (s.length === 3) s = s.split('').map((c) => c + c).join(''); const n = parseInt(s.slice(0, 6), 16) || 0; return [n >> 16, (n >> 8) & 255, n & 255]; };
  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const mixc = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const lumC = (c) => c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
  const WH = [253, 250, 242];
  const toHsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; if (mx === mn) return [0, 0, l]; const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h / 6, s, l]; };
  const fromHsl = ([h, s, l]) => { const f = (n) => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }; return [f(0), f(8), f(4)]; };
  const shade = (c, dl, ds = 0) => { const [h, s2, l] = toHsl(c); return fromHsl([h, Math.max(0, Math.min(1, s2 + ds)), Math.max(0, Math.min(1, l + dl))]); };
  const hueTurn = (c, dh) => { const [h, s2, l] = toHsl(c); return fromHsl([((h + dh) % 1 + 1) % 1, s2, l]); };
  // any CSS colour to #rrggbb (palettes are hex, but be safe)
  let normCtx = null;
  const norm = (c) => { c = String(c || '#888').trim().toLowerCase(); if (/^#[0-9a-f]{6}$/.test(c)) return c; if (/^#[0-9a-f]{3}$/.test(c)) return '#' + c.slice(1).split('').map((d) => d + d).join(''); if (!normCtx) normCtx = document.createElement('canvas').getContext('2d'); normCtx.fillStyle = '#888'; normCtx.fillStyle = c; const v = normCtx.fillStyle; if (v[0] === '#') return v; const m = v.match(/[\d.]+/g) || [136, 136, 136]; return '#' + m.slice(0, 3).map((x) => (+x | 0).toString(16).padStart(2, '0')).join(''); };

  /* ---------- geometry helpers ---------- */
  const hexPts0 = (cx, cy, s) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 180 * (60 * i - 30); return [cx + s * Math.cos(a), cy + s * Math.sin(a)]; });
  function densify(poly, step = 3.5, closed = true) { const out = [], n = poly.length; for (let i = 0; i < (closed ? n : n - 1); i++) { const a = poly[i], b = poly[(i + 1) % n], k = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let j = 0; j < k; j++) out.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]); } if (!closed) out.push(poly[n - 1]); return out; }
  // displace a closed outline along its normal; amp may vary per point (cut vs torn)
  function tear(pts, ampF, seed) {
    const r = rng(seed), n = pts.length, ph = [r() * 9, r() * 9, r() * 9]; let s = 0;
    return pts.map((p, i) => { const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n]; let nx = b[1] - a[1], ny = -(b[0] - a[0]); const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; if (i) s += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); const amp = typeof ampF === 'function' ? ampF(i) : ampF; const d = amp * (0.55 * Math.sin(s / 19 + ph[0]) + 0.35 * Math.sin(s / 6.1 + ph[1]) + 0.22 * Math.sin(s / 2.1 + ph[2]) + (r() - 0.5) * 0.8); return [p[0] + nx * d, p[1] + ny * d]; });
  }
  const svgD = (pts, close = true) => 'M' + pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L') + (close ? 'Z' : '');
  const dashFor = (seed, a = 6, b = 40) => { const r = rng(seed); return Array.from({ length: 12 }, (_, i) => (i % 2 ? 3 + r() * 18 : a + r() * b).toFixed(0)).join(' '); };
  const el = (tag, attrs, parent) => { const e = document.createElementNS(NSV, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.append(e); return e; };

  /* ---------- the palette ---------- */
  // the colour Carle would actually have mixed for each step (saturated, a touch of white for body)
  const HUE = ['#e8452c', '#f08a3a', '#f2c230', '#8cc63f', '#2f9a5f', '#2aa6b5', '#1d3f9e', '#5a3a8a', '#e45c8f'];
  const EDGE = ['#d23a4a', '#8e4aa6'];   // the outer neighbours of coral and violet
  const INK = '#22232f', PAPER = '#fffdf6';
  const DARKTXT = (n) => n >= 2 && n <= 5;   // orange/gold/olive/sage take dark letters; the rest take white paper letters
  const palOwn = (i) => { const B = hx(HUE[i]), prev = hx(i === 0 ? EDGE[0] : HUE[i - 1]), next = hx(i === 8 ? EDGE[1] : HUE[i + 1]); return { base: B, light: shade(B, 0.2, -0.04), deep: shade(B, -0.19, 0.1), n1: mixc(B, prev, 0.45), n2: mixc(B, next, 0.45) }; };
  // any other fill: the same recipe, its neighbours a small turn either way round the hue wheel
  const palAny = (hex) => { const B = hx(hex); return { base: B, light: shade(B, 0.2, -0.04), deep: shade(B, -0.19, 0.1), n1: mixc(B, hueTurn(B, -0.07), 0.45), n2: mixc(B, hueTurn(B, 0.07), 0.45) }; };
  const P2 = (base, o = {}) => { const B = hx(base); return { base: B, light: mixc(B, WH, o.l ?? 0.42), deep: B.map((v) => v * (o.d ?? 0.68)), n1: hx(o.n1 || base), n2: hx(o.n2 || base) }; };
  const RECIPES = [['comb', 'spatter'], ['swirl'], ['sponge', 'spatter'], ['burlap', 'waves'], ['dots', 'spatter'], ['carpet', 'comb'], ['waves', 'dots']];
  const BASES = ['long', 'curly', 'cross'];
  const VARIANTS = 3;
  const SZ = 512;          // the frame each sheet is painted in (the preview's canvas size)
  const QUAL = 0.75;       // stored at 384 px: 1.9 px per board unit, ample for tissue texture and a third of the build time
  const PU = 200;          // pattern size in board units (2.56 px per unit: crisp at 2x)

  /* ---------- state built once ---------- */
  let GRAIN = null, BRUSHES = null, built = false;
  const URL_ = {};                 // non-ramp sheets: ink, white, trail, bark, leaf, board, kraft
  const fills = new Map();         // #rrggbb -> [pattern id per variant]
  const mini = new Map();          // #rrggbb -> [small canvases per variant] (for the celebration)
  let defsEl = null, trayBg = '';

  /* ================= hand-painted tissue papers =================
     Each sheet starts as white tissue, gets a brushed under-wash, a bristly layer of the main colour, then one or
     two "technique" layers in tones of the same hue. Fine tissue fibres go on last. */
  function makeShared() {
    GRAIN = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), im = g.createImageData(256, 256), d = im.data, r = rng(5); for (let i = 0; i < d.length; i += 4) { const v = 128 + (r() - 0.5) * 90 + (r() - 0.5) * 40; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; } g.putImageData(im, 0, 0); return c; })();
    const BW = 640, BH = 116;
    BRUSHES = Array.from({ length: 9 }, (_, k) => {
      const c = document.createElement('canvas'); c.width = BW; c.height = BH; const g = c.getContext('2d'), r = rng(300 + k * 7);
      const dry = k < 3 ? 0.35 : k < 6 ? 0.95 : 0.6, bend = k < 6 ? (r() - 0.5) * 34 : (k % 2 ? 1 : -1) * (36 + r() * 22), n = 46, m = 80; g.lineCap = 'round';
      for (let j = 0; j < n; j++) {
        const o = (j / (n - 1) - 0.5) * (BH - 22) + (r() - 0.5) * 1.6, a = 0.4 + r() * 0.6, d = dry * (0.4 + r() * 1.1), st = r() * 0.1, en = 1 - r() * 0.12;
        g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = 1.2 + r() * 2.4; g.beginPath(); let on = false;
        for (let q = 0; q <= m; q++) {
          const t = q / m, x = 6 + t * (BW - 12), y = BH / 2 + o * (1 - 0.18 * Math.pow(Math.abs(2 * t - 1), 6)) + Math.sin(t * Math.PI) * bend + Math.sin(t * 11 + o) * 0.6;
          const live = t >= st && t <= en && r() > d * t * t * 1.5;
          if (live) { on ? g.lineTo(x, y) : g.moveTo(x, y); on = true; } else on = false;
        }
        g.stroke();
      }
      return c;
    });
    BRUSHES.W = BW; BRUSHES.H = BH;
  }
  function paintTissue(pal, recipe, seed, o = {}) {
    const S = SZ, K = o.k ?? QUAL, c = document.createElement('canvas'); c.width = c.height = Math.round(S * K);
    const G = c.getContext('2d'), r = rng(seed); G.scale(K, K);   // painted in the preview's 512-px frame, stored smaller
    let g = G;
    const { base: B, light: L, deep: D, n1: N1, n2: N2 } = pal, BW = BRUSHES.W, BH = BRUSHES.H;
    // the sheet tiles seamlessly: anything near an edge is drawn again on the far side. A copy that the exact box
    // shows lands off the sheet is "drawn" on a dummy context, so the random sequence (and the sheet) stays the preview's
    const wrap = (x0, y0, x1, y1, fn, tb) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { if (x1 + ox < 0 || x0 + ox > S || y1 + oy < 0 || y0 + oy > S) continue; if (tb && (tb[2] + ox < 0 || tb[0] + ox > S || tb[3] + oy < 0 || tb[1] + oy > S)) { g = DUMMY; fn(); g = G; continue; } g.save(); g.translate(ox, oy); fn(); g.restore(); } };
    const boxOf = (pts, pad) => { const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]); return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad]; };
    g.lineCap = 'round'; g.lineJoin = 'round';
    // a bristle brush stroke: one of the shared hair sprites, tinted this colour, laid down rotated and stretched
    const tinted = o.tints || new Map();
    const tint = (col, k) => { const key = col.join() + k; if (!tinted.has(key)) { const sp = BRUSHES[k], t = document.createElement('canvas'); t.width = sp.width; t.height = sp.height; const tg = t.getContext('2d'); tg.drawImage(sp, 0, 0); tg.globalCompositeOperation = 'source-in'; tg.fillStyle = rgba(col, 1); tg.fillRect(0, 0, t.width, t.height); tinted.set(key, t); } return tinted.get(key); };
    function brush(x, y, ang, len, w, col, a, dry = 0.5, curved = false) {
      const k = curved ? 6 + (r() * 3 | 0) : (Math.min(0.999, dry / 1.1) * 2 | 0) * 3 + (r() * 3 | 0), sp = tint(col, k), ex = len + w;
      // the exact box the stroke covers, so copies that land off the sheet are skipped (their coin flip still taken)
      const hw = w * BH / 2 / (BH - 16), ca = Math.cos(ang), sa = Math.sin(ang), xs = [x - sa * hw, x + sa * hw, x + ca * len - sa * hw, x + ca * len + sa * hw], ys = [y + ca * hw, y - ca * hw, y + sa * len + ca * hw, y + sa * len - ca * hw];
      const bx0 = Math.min(...xs) - 1, bx1 = Math.max(...xs) + 1, by0 = Math.min(...ys) - 1, by1 = Math.max(...ys) + 1;
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
        if (x + ex + ox < 0 || x - ex + ox > S || y + ex + oy < 0 || y - ex + oy > S) continue;
        const flip = r() < 0.5;
        if (bx1 + ox < 0 || bx0 + ox > S || by1 + oy < 0 || by0 + oy > S) continue;
        g.save(); g.translate(x + ox, y + oy); g.rotate(ang); if (flip) g.scale(1, -1); g.scale(len / BW, w / (BH - 16)); g.globalAlpha = Math.min(1, a * 1.25); g.drawImage(sp, 0, -BH / 2); g.restore();
      }
    }
    const pick = (k) => k < 0.42 ? B : k < 0.62 ? D : k < 0.78 ? L : k < 0.89 ? N1 : N2;
    const ang = (o.ang ?? r() * Math.PI), base = o.base || 'long';
    // 1. white tissue, pale under-wash
    g.fillStyle = rgba(WH, 1); g.fillRect(0, 0, S, S);
    g.fillStyle = rgba(mixc(B, WH, o.wash ?? 0.5), 1); g.fillRect(0, 0, S, S);
    // 2. the main colour, brushed on: long parallel strokes, a basket of crossing strokes, or short curling sweeps
    const nb = o.strokes ?? (base === 'curly' ? 44 : 24);
    for (let i = 0; i < nb; i++) {
      const cross = base === 'cross' && i % 2, curly = base === 'curly';
      const a2 = curly ? r() * 6.283 : ang + (cross ? 1.45 : 0) + (r() - 0.5) * 0.35;
      const len = S * (curly ? 0.28 + r() * 0.3 : 0.5 + r() * 0.6), w = curly ? 40 + r() * 50 : 44 + r() * 80;
      brush(r() * S, r() * S, a2, len, w, i < nb * 0.5 ? B : pick(r()), 0.3 + r() * 0.4, 0.45 + r() * 0.55, curly && r() < 0.8);
    }
    // deeper / lighter / neighbouring-tone streaks over the top
    for (let i = 0; i < (o.streaks ?? 14); i++) { const k = r(); brush(r() * S, r() * S, (base === 'curly' ? r() * 6.283 : ang + (base === 'cross' && i % 2 ? 1.45 : 0)) + (r() - 0.5) * 0.3, S * (0.25 + r() * 0.45), 12 + r() * 34, k < 0.42 ? D : k < 0.68 ? L : k < 0.84 ? N1 : N2, 0.5 + r() * 0.35, 0.6 + r() * 0.5, base === 'curly'); }
    // 3. technique layers
    const T = {
      comb() {   // a fork dragged through wet paint: groups of fine pale lines with dark ridges
        for (let i = 0; i < 9; i++) {
          const y0 = r() * S, a2 = ang + (r() - 0.5) * 0.5, amp = 4 + r() * 14, fr = 0.008 + r() * 0.02, ph = r() * 7, n = 4 + (r() * 3 | 0), gap = 3.2 + r() * 1.6, len = S * (0.6 + r() * 0.6), x0 = r() * S;
          const ca = Math.cos(a2), sa = Math.sin(a2), tb = boxOf([[0, -amp], [0, n * gap + amp + 1.3], [len, -amp], [len, n * gap + amp + 1.3]].map(([q, off]) => [x0 + ca * q - sa * off, y0 + sa * q + ca * off]), 3);
          for (let j = 0; j < n; j++) for (const [col, al, lw, dd] of [[D, 0.42, 1.4, 1.3], [mixc(L, WH, 0.45), 0.7, 1.3, 0]]) {
            wrap(x0 - len, y0 - len, x0 + len, y0 + len, () => {
              g.strokeStyle = rgba(col, al * (0.7 + r() * 0.5)); g.lineWidth = lw; g.beginPath();
              for (let k = 0; k <= 60; k++) { const s = k / 60 * len, off = j * gap + dd + Math.sin(s * fr + ph) * amp; const px = x0 + ca * s - sa * off, py = y0 + sa * s + ca * off; k ? g.lineTo(px, py) : g.moveTo(px, py); }
              g.stroke();
            }, tb);
          }
        }
      },
      swirl() {  // finger-painting: loops pushed through the paint, ridged rims and fingerprint lines inside
        for (let i = 0; i < 8; i++) {
          const cx = r() * S, cy = r() * S, R0 = 20 + r() * 40, turns = 0.9 + r() * 0.9, w = 13 + r() * 8, rot = r() * 7, sq = 0.65 + r() * 0.35;
          const pts = []; for (let k = 0; k <= 48; k++) { const t = k / 48, th = rot + t * turns * 6.283, rr = R0 * (0.55 + t * 0.6); pts.push([cx + Math.cos(th) * rr, cy + Math.sin(th) * rr * sq]); }
          const path = () => { g.beginPath(); pts.forEach((p, k) => k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); };
          wrap(cx - 90, cy - 90, cx + 90, cy + 90, () => {
            g.strokeStyle = rgba(D, 0.4); g.lineWidth = w + 5; path(); g.stroke();
            g.strokeStyle = rgba(i % 2 ? L : mixc(B, WH, 0.25), 0.75); g.lineWidth = w; path(); g.stroke();
            g.lineWidth = 0.7; for (let q = -2; q <= 2; q++) { g.strokeStyle = rgba(D, 0.16); g.save(); g.translate(q * 2.2 * Math.cos(rot), q * 2.2 * Math.sin(rot)); path(); g.stroke(); g.restore(); }
          });
        }
      },
      sponge() { // a sea sponge dabbed on: porous clusters of tiny blots
        for (let i = 0; i < 24; i++) {
          const cx = r() * S, cy = r() * S, R0 = 14 + r() * 26, col = r() < 0.45 ? D : r() < 0.6 ? L : N1, a = 0.3 + r() * 0.35;
          wrap(cx - R0 * 1.3, cy - R0 * 1.3, cx + R0 * 1.3, cy + R0 * 1.3, () => {
            g.fillStyle = rgba(col, a);
            for (let k = 0; k < 90; k++) { const th = r() * 6.283, rr = R0 * Math.sqrt(r()) * (0.8 + 0.3 * Math.sin(th * 3 + i)); g.beginPath(); g.ellipse(cx + Math.cos(th) * rr, cy + Math.sin(th) * rr, 0.6 + r() * 2.6, 0.5 + r() * 1.8, r() * 3, 0, 6.283); g.fill(); }
          });
        }
      },
      burlap() { // paint on a scrap of burlap pressed down like a stamp: a woven grid that fades where it lifted
        for (let i = 0; i < 6; i++) {
          const cx = r() * S, cy = r() * S, W = 70 + r() * 80, Hh = 50 + r() * 60, a2 = r() * 3, col = r() < 0.65 ? D : N2, sp = 4.2 + r() * 1.2;
          const hd = Math.hypot(W, Hh) / 2 + 6;
          wrap(cx - 130, cy - 130, cx + 130, cy + 130, () => {
            g.save(); g.translate(cx, cy); g.rotate(a2);
            for (let y = -Hh / 2; y < Hh / 2; y += sp) for (let x = -W / 2; x < W / 2; x += sp) {
              const edge = Math.min(1, (W / 2 - Math.abs(x)) / 18, (Hh / 2 - Math.abs(y)) / 18), p = edge * (0.4 + r() * 0.8);
              if (r() > p) continue;
              g.fillStyle = rgba(col, 0.22 + r() * 0.3);
              if (((x / sp | 0) + (y / sp | 0)) & 1) g.fillRect(x, y + 0.6, sp * 0.9, sp * 0.42); else g.fillRect(x + 0.6, y, sp * 0.42, sp * 0.9);
            }
            g.restore();
          }, [cx - hd, cy - hd, cx + hd, cy + hd]);
        }
      },
      carpet() { // a carpet scrap: dense little hooked loops
        for (let i = 0; i < 9; i++) {
          const cx = r() * S, cy = r() * S, R0 = 26 + r() * 40, col = r() < 0.6 ? D : L;
          wrap(cx - R0, cy - R0, cx + R0, cy + R0, () => {
            g.strokeStyle = rgba(col, 0.3); g.lineWidth = 1.1;
            for (let k = 0; k < 150; k++) { const th = r() * 6.283, rr = R0 * Math.sqrt(r()); if (r() > 1.15 - rr / R0) { const x = cx + Math.cos(th) * rr, y = cy + Math.sin(th) * rr; g.beginPath(); g.arc(x, y, 1 + r() * 1.6, r() * 6, r() * 6 + 3.5); g.stroke(); } }
          });
        }
      },
      dots() {   // brushed dots, dabbed one by one with a round brush
        const col = r() < 0.5 ? L : N2;
        for (let i = 0; i < 54; i++) {
          const x = r() * S, y = r() * S, rr = 4 + r() * 6;
          wrap(x - 10, y - 10, x + 10, y + 10, () => { g.fillStyle = rgba(col, 0.6 + r() * 0.3); g.beginPath(); g.ellipse(x, y, rr, rr * (0.75 + r() * 0.25), r() * 3, 0, 6.283); g.fill(); g.strokeStyle = rgba(D, 0.18); g.lineWidth = 0.8; g.stroke(); });
        }
      },
      waves() {  // wavy brush lines in a second tone, laid over the dry first coat
        for (let i = 0; i < 9; i++) {
          const y0 = r() * S, col = r() < 0.5 ? D : r() < 0.5 ? N1 : L, w = 5 + r() * 9, amp = 8 + r() * 12, fr = 0.02 + r() * 0.02, ph = r() * 7, a2 = ang + 1.2 + (r() - 0.5) * 0.4, ca = Math.cos(a2), sa = Math.sin(a2), x0 = r() * S;
          const ex = S * 0.55 * Math.abs(ca) + (w / 2 + amp) * Math.abs(sa) + 3, ey = S * 0.55 * Math.abs(sa) + (w / 2 + amp) * Math.abs(ca) + 3;
          wrap(-S, -S, 2 * S, 2 * S, () => {
            const n = Math.max(3, w / 1.4 | 0);
            for (let j = 0; j < n; j++) {
              g.strokeStyle = rgba(col, 0.18 + r() * 0.25); g.lineWidth = 1 + r() * 1.4; g.beginPath(); let on = false;
              for (let k = 0; k <= 70; k++) { const s = (k / 70 - 0.5) * S * 1.1, off = (j / n - 0.5) * w + Math.sin(s * fr + ph) * amp; const px = x0 + ca * s - sa * off, py = y0 + sa * s + ca * off; if (r() < 0.93) { on ? g.lineTo(px, py) : g.moveTo(px, py); on = true; } else on = false; }
              g.stroke();
            }
          }, [x0 - ex, y0 - ey, x0 + ex, y0 + ey]);
        }
      },
      spatter() { // a toothbrush flicked over the sheet
        for (let i = 0; i < (o.spat ?? 260); i++) {
          const x = r() * S, y = r() * S, rr = 0.35 + r() * r() * 2.4, col = r() < 0.55 ? D : r() < 0.7 ? WH : N2;
          g.fillStyle = rgba(col, 0.35 + r() * 0.45); g.beginPath(); g.arc(x, y, rr, 0, 6.283); g.fill();
        }
      },
    };
    for (const k of recipe) T[k]();
    // 4. tissue: a few faint crinkles where the wet sheet buckled, then loose fibres
    for (let i = 0; i < (o.crinkle ?? 5); i++) {
      const x = r() * S, y = r() * S, a2 = r() * 3.1, len = 60 + r() * 160;
      wrap(x - len, y - len, x + len, y + len, () => {
        g.lineWidth = 1; g.beginPath(); let px = x, py = y, aa = a2; g.moveTo(px, py);
        for (let k = 0; k < 14; k++) { aa += (r() - 0.5) * 0.35; px += Math.cos(aa) * len / 14; py += Math.sin(aa) * len / 14; g.lineTo(px, py); }
        g.strokeStyle = rgba(WH, 0.32); g.stroke(); g.translate(0.9, 0.9); g.strokeStyle = rgba(D, 0.14); g.stroke();
      });
    }
    for (let i = 0; i < (o.fibres ?? 140); i++) {
      const x = r() * S, y = r() * S, a2 = r() * 6.3, len = 4 + r() * 16;
      g.strokeStyle = rgba(r() < 0.75 ? WH : D, 0.18 + r() * 0.2); g.lineWidth = 0.5 + r() * 0.5;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a2 + 0.6) * len * 0.6, y + Math.sin(a2 + 0.6) * len * 0.6, x + Math.cos(a2) * len, y + Math.sin(a2) * len); g.stroke();
    }
    // 5. a whisper of paper grain
    g.globalCompositeOperation = 'soft-light'; g.globalAlpha = Math.min(1, (o.grain ?? 7) / 14);
    g.fillStyle = g.createPattern(GRAIN, 'repeat'); g.save(); g.translate(r() * 256, r() * 256); g.fillRect(-256, -256, S + 256, S + 256); g.restore();
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    // 6. keep every sheet of a colour on the same average, however it was painted:
    //    measure the mean (a 1-px downsample) and nudge it to the target with a multiply and a screen pass
    if (o.target) {
      const m1 = document.createElement('canvas'); m1.width = m1.height = 1; const mg = m1.getContext('2d', { willReadFrequently: true });
      mg.drawImage(c, 0, 0, 1, 1); const M = mg.getImageData(0, 0, 1, 1).data, Tg = o.target;
      const mul = [0, 1, 2].map((k) => Tg[k] < M[k] ? 255 * Tg[k] / M[k] : 255), scr = [0, 1, 2].map((k) => Tg[k] > M[k] ? 255 * (1 - (255 - Tg[k]) / Math.max(1, 255 - M[k])) : 0);
      g.globalCompositeOperation = 'multiply'; g.fillStyle = rgba(mul, 1); g.fillRect(0, 0, S, S);
      g.globalCompositeOperation = 'screen'; g.fillStyle = rgba(scr, 1); g.fillRect(0, 0, S, S);
      g.globalCompositeOperation = 'source-over';
    }
    return c;
  }
  const NOOP = () => {};
  const DUMMY = new Proxy({}, { get: () => NOOP, set: () => true });
  const shrink = (c, n) => { const m = document.createElement('canvas'); m.width = m.height = n; m.getContext('2d').drawImage(c, 0, 0, n, n); return m; };
  const patternXML = (id, url) => `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${PU}" height="${PU}"><image href="${url}" width="${PU}" height="${PU}"/></pattern>`;
  // the three painted sheets for one fill colour (painted on first sight: a cache miss), as shared <pattern>s
  function paintFill(fill, addNow) {
    const own = HUE.indexOf(fill), ids = [], small = [], tints = new Map();
    let xml = '';
    for (let v = 0; v < (own >= 0 ? VARIANTS : 2); v++) {   // the medium's own hues get three sheets; any other fill two
      let c;
      if (own >= 0) c = paintTissue(palOwn(own), RECIPES[(own * 3 + v * 2) % RECIPES.length], 1000 + own * 97 + v * 13, { base: BASES[(own + v) % 3], target: hx(HUE[own]), tints });
      else { const h = (parseInt(fill.slice(1), 16) * 2654435761) >>> 0; c = paintTissue(palAny(fill), RECIPES[(h % 7 + v * 3) % RECIPES.length], (h % 100000) + v * 13, { base: BASES[(h + v) % 3], target: hx(fill), tints }); }
      const id = P + 's' + fill.slice(1) + v; ids.push(id); if (own >= 0) small.push(shrink(c, 160));   // the celebration's scraps use the own hues
      xml += patternXML(id, c.toDataURL('image/jpeg', 0.88));
    }
    fills.set(fill, ids); if (small.length) mini.set(fill, small);
    if (addNow && defsEl) defsEl.insertAdjacentHTML('beforeend', xml);
    return xml;
  }
  const sheetFor = (fill) => { fill = norm(fill); return fills.get(fill) || (paintFill(fill, true), fills.get(fill)); };

  /* ---------- cut shapes (cached per tile seed) ---------- */
  // a hexagon of tissue cut with scissors: each side is either a clean cut (tiny wobble, a little jog where the
  // blades closed) or torn (ragged, with a fringe of pale fibre). Already mapped into the sheet's frame.
  const pieceCache = new Map();
  function tileShape(seed, R) {
    let p = pieceCache.get(seed); if (p) return p;
    const r = rng(seed), corners = hexPts0(0, 0, R).map(([x, y]) => [x + (r() - 0.5) * 2.2, y + (r() - 0.5) * 2.2]);
    const torn = Array.from({ length: 6 }, () => r() < 0.5), pts = [], side = [];
    corners.forEach((a, i) => { const b = corners[(i + 1) % 6], k = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.6); const bow = (r() - 0.5) * 2.4, jog = r() < 0.5 ? 0.25 + r() * 0.5 : -1; for (let j = 0; j < k; j++) { const t = j / k, nx = -(b[1] - a[1]), ny = b[0] - a[0], l = Math.hypot(nx, ny); const off = Math.sin(t * Math.PI) * bow + (jog > 0 && t > jog ? 0.7 : 0); pts.push([a[0] + (b[0] - a[0]) * t + nx / l * off, a[1] + (b[1] - a[1]) * t + ny / l * off]); side.push(i); } });
    const out = tear(pts, (i) => torn[side[i]] ? 1.9 : 0.22, seed + 1);
    const runs = []; let cur = null;
    out.forEach((q, i) => { if (torn[side[i]]) { if (!cur) runs.push(cur = []); cur.push(q); } else cur = null; });
    if (torn[side[0]] && torn[side[out.length - 1]] && runs.length > 1) { const first = runs.shift(); runs[runs.length - 1].push(...first); }
    // pattern fill with a per-tile offset and angle: the path is drawn in a frame shifted into the sheet
    const r2 = rng(seed * 7 + 3), ox = r2() * PU, oy = r2() * PU, a = (r2() - 0.5) * 70, ca = Math.cos(-a * Math.PI / 180), sa = Math.sin(-a * Math.PI / 180);
    const map = ([x, y]) => [x * ca - y * sa - ox, x * sa + y * ca - oy];
    p = { tf: `rotate(${a.toFixed(1)}) translate(${ox.toFixed(1)} ${oy.toFixed(1)})`, d: svgD(out.map(map)), rim: runs.map((q) => svgD(q.map(map), false)).join(''), local: out, dash: dashFor(seed, 10, 34) };
    pieceCache.set(seed, p); return p;
  }
  // how a tile lies on the board: a small tilt, and lifted (tilted further, a touch bigger) when picked
  const look = (t) => { const seed = 100 + (t.i | 0) * 31, r = rng(seed), sel = !!t.sel; const rot = (r() - 0.5) * 4.4 + (sel ? -3 : 0), lrot = (r() - 0.5) * 7; return { seed, rot, sc: sel ? 1.06 : 1, lrot, sel }; };
  const looks = new WeakMap();   // tile group -> its look, when this finish drew it (so letters and counts ride along)
  // the tile's tilt and lift, as a transform about its centre. Text stays in board units with no transform of its
  // own, because the game counter-rotates every tile's <text> about the tile centre while the board turns.
  const frameOf = (g, t) => { const L = looks.get(g); return L ? `translate(${t.x} ${t.y}) rotate(${L.rot.toFixed(1)}) scale(${L.sc}) translate(${-t.x} ${-t.y})` : ''; };
  const tagCache = new Map();
  function countTag(g0, t, seed) {
    const two = t.n > 9, key = seed + ':' + two;
    let d = tagCache.get(key);
    if (!d) { const r = rng(seed + 5), rx = two ? 13 : 10.5, ry = 8.4, pts = []; for (let k = 0; k < 26; k++) { const th = k / 26 * 6.283; pts.push([Math.cos(th) * rx * (1 + (r() - 0.5) * 0.08), 27 + Math.sin(th) * ry * (1 + (r() - 0.5) * 0.08)]); } d = { d: svgD(tear(densify(pts, 2.2), 0.7, seed + 6)), dash: dashFor(seed, 4, 16) }; tagCache.set(key, d); }
    const g = el('g', { transform: `translate(${t.x} ${t.y})` }, g0);
    el('path', { d: d.d, fill: `url(#${P}white)`, filter: `url(#${P}sh)` }, g);
    el('path', { d: d.d, fill: 'none', stroke: PAPER, 'stroke-width': 0.9, 'stroke-dasharray': d.dash }, g);
    // the number sits at the tile centre in a frame shifted down onto the tag: when the game counter-rotates text
    // about the tile centre during a board turn, the number turns about the tag and stays on it
    el('text', { x: t.x, y: t.y, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': 'Fredoka, system-ui, sans-serif', 'font-weight': 600, 'font-size': 13.5, fill: '#2b2722' }, el('g', { transform: 'translate(0 27.6)' }, g0)).textContent = t.n;
  }

  /* ---------- the celebration's paper scraps (made once, on the first party) ---------- */
  const partyArt = new Map();
  function makePartyArt(sc) {
    const dpr = Math.min(2, window.devicePixelRatio || 1), U = 2.2 * sc * dpr, UB = U * 1.15;   // canvas px per preview unit (sun, scraps)
    const papers = HUE.map((h) => mini.get(h) || (paintFill(h, true), mini.get(h)));
    const pat = (g, c) => { const p = g.createPattern(c, 'repeat'); if (p.setTransform) p.setTransform(new DOMMatrix().scale(1.4 * sc * dpr)); return p; };
    const sprite = (w, h, draw) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); const g = c.getContext('2d'); draw(g, c.width / 2, c.height / 2); return c; };
    const shadowed = (g) => { g.shadowColor = 'rgba(59,40,18,.32)'; g.shadowBlur = 2.4 * dpr; g.shadowOffsetX = 1 * dpr; g.shadowOffsetY = 1.6 * dpr; };
    const fillPath = (g, pts, cx, cy, s) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo : g.moveTo).call(g, cx + p[0] * s, cy + p[1] * s)); g.closePath(); };
    // the sun: torn rays in orange, coral and gold behind a torn gold disc with a pale fibre rim
    const r = rng(31), SR = 62;
    const sun = sprite(SR * 2 * U + 20, SR * 2 * U + 20, (g, cx, cy) => {
      for (let k = 0; k < 14; k++) {
        const a = k / 14 * 6.283 + r() * 0.15, r0 = 24, r1 = 42 + r() * 16, w = 0.16 + r() * 0.06;
        const q = [[Math.cos(a - w) * r0, Math.sin(a - w) * r0], [Math.cos(a) * r1, Math.sin(a) * r1], [Math.cos(a + w) * r0, Math.sin(a + w) * r0]];
        g.save(); shadowed(g); g.fillStyle = pat(g, papers[[1, 0, 2][k % 3]][k % 3]); fillPath(g, tear(densify(q, 2.5), 0.6, 60 + k), cx, cy, U); g.fill(); g.restore();
      }
      const disc = tear(densify(Array.from({ length: 36 }, (_, k) => [Math.cos(k / 36 * 6.283) * 27, Math.sin(k / 36 * 6.283) * 27]), 2.5), 1.4, 9);
      g.save(); shadowed(g); g.fillStyle = pat(g, papers[2][1]); fillPath(g, disc, cx, cy, U); g.fill(); g.restore();
      g.save(); g.strokeStyle = '#fffaf0'; g.lineWidth = 1.1 * U * 0.8; g.setLineDash(dashFor(9, 10, 30).split(' ').map((v) => v * U)); fillPath(g, disc, cx, cy, U); g.stroke(); g.restore();
    });
    // dots and snippets in all nine hues
    const bits = [];
    for (let k = 0; k < 36; k++) {
      const dot = k % 2 === 0, q = dot ? Array.from({ length: 14 }, (_, j) => [Math.cos(j / 14 * 6.283) * 3.4, Math.sin(j / 14 * 6.283) * 3.4]) : [[-6, -1.6], [6, -2], [6.5, 1.6], [-6, 2]];
      const s = UB;
      bits.push(sprite(16 * s + 8, 16 * s + 8, (g, cx, cy) => { shadowed(g); g.fillStyle = pat(g, papers[k % 9][(k >> 1) % 3]); fillPath(g, tear(densify(q, 1.5), 0.35, 80 + k), cx, cy, s); g.fill(); }));
    }
    return { sun, bits, U, dpr };
  }

  /* ---------- the medium ---------- */
  return {
    id: ID,
    name: 'Torn Paper',
    blurb: 'Painted tissue cut into hexagons and glued onto white board, like a picture-book collage.',
    fonts: ['Fredoka'],
    ramp: HUE.slice(),
    names: { palette: 'Painted Tissue', tray: 'Illustration Board', finish: 'Glued Tissue', font: 'Cut-out Letters', counts: 'Snipped Tags', walls: 'Paper Twigs', trail: 'Crayon Cut-out', party: 'Paper Sun' },

    build(H) {
      makeShared();
      this._xml = '';
      // the sheets for the palette on now, so the first board draws without a miss (other fills paint on first sight)
      const want = [...new Set(((H.ramp && H.ramp()) || HUE).map(norm))];
      for (const f of want) this._xml += paintFill(f, false);
      const add = (k, pal, recipe, seed, o) => { URL_[k] = paintTissue(pal, recipe, seed, o).toDataURL('image/jpeg', 0.88); };
      add('ink', P2('#2a2b3c', { l: 0.12, d: 0.6, n1: '#30285a', n2: '#1f3a40' }), ['waves', 'spatter'], 71, { wash: 0, spat: 120 });
      add('white', P2('#fbf6ea', { l: 1, d: 0.95, n1: '#f8edd2', n2: '#eef2f4' }), ['waves'], 72, { wash: 0, crinkle: 3, fibres: 60, grain: 4 });
      add('trail', P2('#fffaf0', { l: 1, d: 0.93, n1: '#fff0c0', n2: '#f9e6c8' }), ['waves', 'spatter'], 75, { wash: 0, crinkle: 2, fibres: 50, grain: 3, spat: 90 });
      add('bark', P2('#6a4528', { l: 0.3, d: 0.55, n1: '#8a5a2c', n2: '#4a3a30' }), ['comb', 'sponge'], 73, { wash: 0.1, ang: 0 });
      add('leaf', P2('#3f8a45', { l: 0.35, d: 0.62, n1: '#6aa040', n2: '#2f7a6a' }), ['comb'], 74, { wash: 0.15, ang: 0 });
      add('board', P2('#fdfaf2', { l: 1, d: 0.96, n1: '#f7f1e2', n2: '#fbf7ee' }), [], 76, { wash: 0, strokes: 10, streaks: 4, crinkle: 0, fibres: 30, grain: 5, k: 0.5 });
      add('kraft', P2('#c4aa7e', { l: 0.1, d: 0.93, n1: '#bea372', n2: '#c9b086' }), ['spatter'], 77, { wash: 0, strokes: 14, streaks: 4, crinkle: 0, fibres: 420, grain: 16, spat: 160 });
      // the tray: a torn sheet of white illustration board with a pale fibre rim and a soft shadow, lying on kraft.
      // Drawn once as an SVG that stretches to the tray (the tear is shallow, so a little stretch never shows).
      const VW = 600, VH = 560, M = 9, d = svgD(tear(densify([[M, M], [VW - M, M], [VW - M, VH - M], [M, VH - M]], 3), 2.4, 4242));
      trayBg = `<svg xmlns="${NSV}" width="${VW}" height="${VH}" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="none">`
        + `<defs><filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.4"/></filter>`
        + `<pattern id="p" patternUnits="userSpaceOnUse" width="360" height="360"><image href="${URL_.board}" width="360" height="360"/></pattern>`
        + `<radialGradient id="l" gradientUnits="userSpaceOnUse" cx="${VW * 0.22}" cy="${VH * 0.12}" r="${VW * 0.95}"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#3b2812" stop-opacity=".07"/></radialGradient></defs>`
        + `<path d="${d}" fill="rgba(59,40,18,.36)" transform="translate(2.5 4.5)" filter="url(#b)"/>`
        + `<path d="${d}" fill="none" stroke="#fffaf0" stroke-width="3" stroke-linecap="round" stroke-dasharray="${dashFor(4242)}"/>`
        + `<path d="${d}" fill="url(#p)"/><path d="${d}" fill="url(#l)"/></svg>`;
      built = true;
    },

    defs(defs, H) {
      defsEl = defs;
      let x = this._xml; this._xml = '';
      for (const k of ['ink', 'white', 'trail', 'bark', 'leaf']) x += patternXML(P + k, URL_[k]);
      const sh = (id, dx, dy, sd, op, pad = 25) => `<filter id="${P + id}" x="-${pad}%" y="-${pad}%" width="${100 + 2 * pad}%" height="${100 + 2 * pad}%"><feDropShadow dx="${dx}" dy="${dy}" stdDeviation="${sd}" flood-color="#3b2812" flood-opacity="${op}"/></filter>`;
      x += sh('sh', 0.8, 1.3, 1.0, 0.3) + sh('tsh', 0.9, 1.5, 1.4, 0.26) + sh('liftsh', 2.6, 4.6, 3.6, 0.34, 35) + sh('wsh', 1.4, 2.4, 1.6, 0.42, 30);
      // letters: a scissor-cut wobble on the outline, then a crisp little shadow
      x += `<filter id="${P}letsh" x="-25%" y="-25%" width="150%" height="150%"><feTurbulence type="fractalNoise" baseFrequency="0.07" numOctaves="2" seed="11" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.8" xChannelSelector="R" yChannelSelector="G" result="d"/><feDropShadow in="d" dx="0.8" dy="1.3" stdDeviation="0.7" flood-color="#2a1c0c" flood-opacity="0.5"/></filter>`;
      // the trail: one white paper cut-out, outlined in black crayon (a rough, broken line) with a soft shadow
      x += `<filter id="${P}trailfx" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB"><feMorphology in="SourceAlpha" operator="dilate" radius="1.25" result="fat"/>`
        + `<feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="2" seed="3" result="n"/>`
        + `<feDisplacementMap in="fat" in2="n" scale="1.1" xChannelSelector="R" yChannelSelector="G" result="fatd"/>`
        + `<feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 6 -1.6" result="wax"/>`
        + `<feFlood flood-color="#1e1a22"/><feComposite in2="fatd" operator="in" result="ol0"/>`
        + `<feComposite in="ol0" in2="wax" operator="in" result="ol"/>`
        + `<feGaussianBlur in="SourceAlpha" stdDeviation="2.2" result="b"/><feOffset in="b" dx="1.6" dy="3" result="bo"/>`
        + `<feFlood flood-color="#3b2812" flood-opacity=".38"/><feComposite in2="bo" operator="in" result="shadow"/>`
        + `<feMerge><feMergeNode in="shadow"/><feMergeNode in="ol"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
      // daylight from the studio window, in board units: light upper left, a little shade lower right
      x += `<radialGradient id="${P}day" gradientUnits="userSpaceOnUse" cx="-152" cy="-188" r="495"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#3b2812" stop-opacity=".12"/></radialGradient>`;
      defs.insertAdjacentHTML('beforeend', x);
    },

    tray: {
      // the empty slot a used-up tile leaves: it belongs to the tray, so any tiles on this tray leave this
      gone(g, t) {
        // a tile not yet glued: the pencil outline of the template on the bare board, and a dried smear of paste
        const seed = 900 + t.i * 7, r = rng(seed), hex = hexPts0(t.x + (r() - 0.5) * 2, t.y + (r() - 0.5) * 2, 47 + 1);
        el('path', { d: svgD(tear(densify(hexPts0(t.x + 3, t.y + 4, 47 - 10), 3), 5, seed)), fill: '#f2ead2', 'fill-opacity': 0.55, style: 'mix-blend-mode:multiply' }, g);
        el('path', { d: svgD(hex), fill: 'none', stroke: '#8f8a80', 'stroke-opacity': 0.55, 'stroke-width': 0.8, 'stroke-linejoin': 'round', 'stroke-dasharray': '30 1.5 18 2 44 1' }, g);
        el('path', { d: svgD(hexPts0(t.x - 0.8, t.y + 0.6, 47 + 0.6)), fill: 'none', stroke: '#8f8a80', 'stroke-opacity': 0.25, 'stroke-width': 0.6 }, g);
      },
      light: true,
      apply(e) {
        e.style.backgroundColor = '#c9b48d';
        e.style.backgroundImage = `url("data:image/svg+xml,${encodeURIComponent(trayBg)}"), url(${URL_.kraft})`;
        e.style.backgroundSize = '100% 100%, 300px 300px';
        e.style.backgroundRepeat = 'no-repeat, repeat';
        e.style.borderRadius = '8px';
        e.style.boxShadow = '0 2px 10px rgba(59,40,18,.28), inset 0 0 0 1px rgba(59,40,18,.12)';
        e.style.color = '#3b2812';
      },
    },

    finish: {
      tile(g, t) {
        const L = look(t); looks.set(g, L);
        const ids = sheetFor(t.fill), v = (L.seed >> 3) % ids.length, sp = tileShape(L.seed, 47 + 3.4);
        const gg = el('g', { transform: `translate(${t.x} ${t.y}) rotate(${L.rot.toFixed(1)}) scale(${L.sc})` }, g);
        const body = el('g', { transform: sp.tf }, gg);
        // the hexagon is cut a little oversize so neighbours overlap a hair, and the tissue darkens there
        el('path', { d: sp.d, fill: `url(#${ids[v]})`, filter: `url(#${P}${L.sel ? 'liftsh' : 'tsh'})`, style: 'mix-blend-mode:multiply' }, body);
        if (sp.rim) el('path', { d: sp.rim, fill: 'none', stroke: '#fffaf0', 'stroke-opacity': 0.92, 'stroke-width': 1.35, 'stroke-linecap': 'round', 'stroke-dasharray': sp.dash }, body);
        // daylight across the board (in board units, so it stays upper-left on screen whatever the rotation)
        const a = L.rot * Math.PI / 180, c = Math.cos(a) * L.sc, s = Math.sin(a) * L.sc;
        el('path', { d: svgD(sp.local.filter((_, k) => k % 3 === 0).map(([x, y]) => [t.x + x * c - y * s, t.y + x * s + y * c])), fill: `url(#${P}day)`, 'pointer-events': 'none' }, g);
        // once the tile is on the board: keep the multiply among the tiles (so a dark tray never shows through
        // them), and lift a picked tile above its neighbours
        queueMicrotask(() => {
          const p = g.parentNode; if (!p) return;
          if (p.style.isolation !== 'isolate') p.style.isolation = 'isolate';
          if (L.sel && p.lastChild !== g && g.classList.contains('sel')) p.append(g);
        });
      },
      ink(t) {
        // classic letters on these tiles follow the preview: dark on orange, gold, olive and sage, white on the rest
        const i = HUE.indexOf(norm(t.fill));
        return i < 0 ? null : DARKTXT(i + 1) ? INK : PAPER;
      },
    },

    font: {
      letter(g, t) {
        // the letter is cut from a second painted sheet: deep blue-black where dark ink reads, white paper elsewhere
        const L = looks.get(g) || look(t), dark = lumC(hx(norm(t.tc))) < 0.3;
        const gg = el('g', { transform: `${frameOf(g, t)} rotate(${L.lrot.toFixed(1)} ${t.x} ${t.y - 5})` }, g);
        el('text', { x: t.x, y: t.y - 5, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': 'Fredoka, system-ui, sans-serif', 'font-weight': 700, 'font-size': 38, fill: `url(#${P}${dark ? 'ink' : 'white'})`, stroke: dark ? 'none' : PAPER, 'stroke-width': dark ? 0 : 0.5, filter: `url(#${P}letsh)` }, gg).textContent = t.letter;
      },
    },

    counts: {
      count(g, t) {
        // a snipped oval of white paper under the letter
        const L = looks.get(g) || look(t);
        countTag(el('g', { class: P + 'ct', transform: frameOf(g, t) }, g), t, L.seed);
      },
    },

    walls: {
      wall(g, w) {
        // a twig cut in one piece from brown painted paper, kinking where the run bends, with a leaf at its tip
        const Q = []; for (let i = 0; i + 1 < w.length; i += 2) Q.push([w[i], w[i + 1]]);
        if (Q.length < 2) return;
        const seed = Math.round(Math.abs(w[0] * 7 + w[1] * 3 + w[2] * 5 + w[3])) + 3, r = rng(seed);
        const m = Q.length - 1, u0 = [Q[0][0] - Q[1][0], Q[0][1] - Q[1][1]], l0 = Math.hypot(...u0) || 1, u1 = [Q[m][0] - Q[m - 1][0], Q[m][1] - Q[m - 1][1]], l1 = Math.hypot(...u1) || 1;
        Q[0] = [Q[0][0] + u0[0] / l0 * 5, Q[0][1] + u0[1] / l0 * 5]; Q[m] = [Q[m][0] + u1[0] / l1 * 6, Q[m][1] + u1[1] / l1 * 6];
        const line = densify(Q, 3, false), N = line.length;
        let total = 0; const acc = [0]; for (let i = 1; i < N; i++) acc.push(total += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
        const Lf = [], Rr = [], mid = [];
        for (let i = 0; i < N; i++) {
          const a = line[Math.max(0, i - 1)], b = line[Math.min(N - 1, i + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
          const s = acc[i] / total, wd = (12.5 - 4 * s) * (1 + 0.07 * Math.sin(acc[i] / 7 + seed) + (r() - 0.5) * 0.05) / 2;
          const wob = Math.sin(acc[i] / 23 + seed) * 0.7;
          const c = [line[i][0] - ty * wob, line[i][1] + tx * wob]; mid.push(c);
          Lf.push([c[0] - ty * wd, c[1] + tx * wd]); Rr.push([c[0] + ty * wd, c[1] - tx * wd]);
        }
        // round the thick end like a snipped stem, blunt-point the thin one
        const end = Rr.reverse(), a0 = Math.atan2(line[1][1] - line[0][1], line[1][0] - line[0][0]), w0 = Math.hypot(Lf[0][0] - end[end.length - 1][0], Lf[0][1] - end[end.length - 1][1]) / 2;
        const butt = []; for (let k = 1; k < 8; k++) { const th = a0 + Math.PI / 2 + k / 8 * Math.PI; butt.push([mid[0][0] + Math.cos(th) * w0 * 0.98, mid[0][1] + Math.sin(th) * w0 * 0.98]); }
        // knots: the outline bulges a little at two seeded spots
        const kn = [0.3 + r() * 0.2, 0.65 + r() * 0.2];
        const bump = (pts, side) => pts.map((p, i) => { const s2 = acc[side ? N - 1 - i : i] / total; let b = 0; for (const k of kn) b += Math.exp(-Math.pow((s2 - k) * total / 4.5, 2)) * 1.6; if (!b) return p; const c = mid[side ? N - 1 - i : i]; const dx = p[0] - c[0], dy = p[1] - c[1], l = Math.hypot(dx, dy) || 1; return [p[0] + dx / l * b, p[1] + dy / l * b]; });
        const d = svgD(tear([...bump(Lf, 0), ...bump(end, 1), ...butt], 0.25, seed));
        const gg = el('g', { filter: `url(#${P}wsh)` }, g);
        el('path', { d, fill: `url(#${P}bark)` }, gg);
        // black crayon bark lines drawn along the twig, broken where the wax skipped
        for (const off of [-2, 1.6]) el('path', { d: svgD(mid.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(N - 1, i + 1)]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - (b[1] - a[1]) / l * off * (1 - acc[i] / total * 0.4), p[1] + (b[0] - a[0]) / l * off * (1 - acc[i] / total * 0.4)]; }), false), fill: 'none', stroke: '#1d1612', 'stroke-opacity': 0.55, 'stroke-width': 0.8, 'stroke-linecap': 'round', 'stroke-dasharray': dashFor(seed + off * 10, 3, 14) }, gg);
        // a leaf at the thin end
        const tip = mid[N - 1], prev = mid[Math.max(0, N - 4)], ta = Math.atan2(tip[1] - prev[1], tip[0] - prev[0]) * 180 / Math.PI + (r() < 0.5 ? 38 : -38);
        const lg = el('g', { transform: `translate(${tip[0].toFixed(1)} ${tip[1].toFixed(1)}) rotate(${ta.toFixed(1)})` }, gg);
        const lf = []; for (let k = 0; k <= 16; k++) { const t2 = k / 16; lf.push([t2 * 15, Math.sin(t2 * Math.PI) * 4.4 * (1 - t2 * 0.25)]); } for (let k = 15; k > 0; k--) { const t2 = k / 16; lf.push([t2 * 15, -Math.sin(t2 * Math.PI) * 4.4 * (1 - t2 * 0.25)]); }
        el('path', { d: svgD(lf), fill: `url(#${P}leaf)` }, lg);
        el('path', { d: 'M1,0 Q8,-0.6 13.5,0', fill: 'none', stroke: '#1d2a18', 'stroke-opacity': 0.55, 'stroke-width': 0.7 }, lg);
      },
    },

    trail: {
      trail(g, pts, H, info) {
        // a white paper cut-out: a ring round each picked letter (cut with the letter's hole left open) and a strip
        // from ring to ring. It never crosses a letter, because the strips stop at the rings.
        const gg = el('g', { filter: `url(#${P}trailfx)` }, g), r = rng(77), RI = 20.5, RO = 26.5, cy = -4.5;
        const C = pts.map(([x, y]) => [x, y + cy]);
        const circ = (cx, cy2, rad, sd) => tear(densify(Array.from({ length: 40 }, (_, k) => [cx + Math.cos(k / 40 * 6.283) * rad, cy2 + Math.sin(k / 40 * 6.283) * rad]), 2.5), 0.45, sd);
        let d = '', ds = '';
        C.forEach(([x, y], i) => { d += svgD(circ(x, y, RO, 300 + i)) + svgD(circ(x, y, RI, 400 + i).reverse()); });
        for (let i = 1; i < C.length; i++) {
          const [ax, ay] = C[i - 1], [bx, by] = C[i], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, w = 4.2 + (r() - 0.5) * 0.6;
          if (l < 2 * RO - 4) continue;
          const s0 = [ax + ux * (RO - 3), ay + uy * (RO - 3)], s1 = [bx - ux * (RO - 3), by - uy * (RO - 3)];
          const q = [[s0[0] - uy * w, s0[1] + ux * w], [s1[0] - uy * w, s1[1] + ux * w], [s1[0] + uy * w, s1[1] - ux * w], [s0[0] + uy * w, s0[1] - ux * w]];
          ds += svgD(tear(densify(q, 3), 0.35, 500 + i));
        }
        if (ds) el('path', { d: ds, fill: `url(#${P}trail)` }, gg);
        el('path', { d, fill: `url(#${P}trail)`, 'fill-rule': 'evenodd' }, gg);
        // the picked tiles' counts ride on top of the cut-out, as in the preview: copies of this medium's paper tags,
        // or of the game's own number text, in a group carrying the tile's classes so the same CSS applies
        const board = document.getElementById('board');
        if (board && info && info.cells) for (const c of info.cells) {
          const tg = board.querySelector(`g.tile[data-i="${c}"]`), got = tg ? tg.querySelectorAll(`.${P}ct, text.cnt`) : [];
          if (!got.length) continue;
          const wrap = el('g', { class: tg.getAttribute('class') || 'tile', 'pointer-events': 'none' }, g);
          for (const e of got) wrap.append(e.cloneNode(true));
        }
      },
    },

    party: {
      start(ctx, W, Ht, cx, cy, H, info) {
        const sc = Math.round(Math.max(0.75, Math.min(1.5, Math.min(W, Ht) / 640)) * 10) / 10, dpr = Math.min(2, window.devicePixelRatio || 1), key = sc + ':' + dpr;
        if (!partyArt.has(key)) partyArt.set(key, makePartyArt(sc));
        const A = partyArt.get(key), R = Math.random;
        const sunS = 1 / A.dpr, sunY0 = Ht + A.sun.height * sunS * 0.6, sunY1 = cy - Math.min(Ht * 0.08, 60);
        const n = Math.round(Math.max(70, Math.min(150, W * Ht / 7000)));
        const ps = Array.from({ length: n }, (_, k) => {
          const top = k % 5 < 2;   // two in five drift in from above; the rest are tossed into view over the board
          const spread = Math.min(W, 1000);
          return { k, x: top ? R() * W : cx + (R() - 0.5) * spread, y: top ? -40 - R() * Ht * 0.6 : cy - Ht * 0.5 + R() * Ht * 0.65, vy: 0.9 + R() * 1.5, amp: 12 + R() * 34, f: 0.0012 + R() * 0.0018, ph: R() * 7, a: R() * 6.3, va: (R() - 0.5) * 0.006, ff: 0.003 + R() * 0.005, s: (0.7 + R() * 0.3) / A.dpr, t0: top ? 0 : R() * 500 };
        });
        return {
          dur: 3800, stillT: 1300,
          frame(t) {
            // the sun rises from below and comes to rest just above the board's centre, its rays turning slowly
            const e = Math.min(1, t / 1200), ease = 1 - Math.pow(1 - e, 3), sy = sunY0 + (sunY1 - sunY0) * ease;
            ctx.save(); ctx.translate(cx, sy); ctx.rotate(t * 0.00012); ctx.scale(sunS, sunS); ctx.drawImage(A.sun, -A.sun.width / 2, -A.sun.height / 2); ctx.restore();
            // scraps flutter down: a slow sway, a spin, and a tumble that flips them edge-on now and then
            for (const p of ps) {
              const tt = t - p.t0; if (tt < 0) continue;
              const al = Math.min(1, tt / 260), y = p.y + p.vy * t / 16.67, x = p.x + Math.sin(t * p.f + p.ph) * p.amp;
              if (y > Ht + 40) continue;
              const sp = A.bits[p.k % A.bits.length], fl = Math.cos(t * p.ff + p.ph);
              ctx.save(); ctx.globalAlpha *= al; ctx.translate(x, y); ctx.rotate(p.a + p.va * t); ctx.scale(p.s * (0.25 + 0.75 * Math.abs(fl)) * Math.sign(fl || 1), p.s); ctx.drawImage(sp, -sp.width / 2, -sp.height / 2); ctx.restore();
            }
          },
        };
      },
    },

    // small vector art for the Style panel (no build needed)
    preview: {
      tray() {
        return `<svg viewBox="-28 -21 56 42"><rect x="-28" y="-21" width="56" height="42" fill="#c9b48d"/><g fill="#a88a5c" opacity=".5"><circle cx="-20" cy="15" r=".7"/><circle cx="22" cy="-14" r=".6"/><circle cx="18" cy="16" r=".8"/><circle cx="-23" cy="-9" r=".5"/></g><path d="${svgD(tear(densify([[-21, -15], [22, -15], [22, 15], [-21, 15]], 2), 0.9, 7))}" fill="rgba(59,40,18,.3)" transform="translate(1 1.8)"/><path d="${svgD(tear(densify([[-21, -15], [22, -15], [22, 15], [-21, 15]], 2), 0.9, 7))}" fill="#fdfaf2" stroke="#fffaf0" stroke-width="1.2" stroke-dasharray="${dashFor(7, 4, 12)}"/><path d="M-14 -8 Q0 -11 15 -7 M-12 6 Q2 3 16 7" stroke="#efe6d2" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>`;
      },
      finish() {
        const f = HUE[5], B = hx(f), Lc = rgba(shade(B, 0.2, -0.04), 0.8), Dc = rgba(shade(B, -0.19, 0.1), 0.7), d = svgD(tear(densify(hexPts0(0, 0, 18.5), 2.2), 0.7, 21));
        return `<svg viewBox="-28 -21 56 42"><path d="${d}" fill="${f}" transform="translate(.8 1.4)" opacity=".35" style="filter:blur(.8px)"/><path d="${d}" fill="${f}"/><g fill="none" stroke-linecap="round"><path d="M-14 -7 Q-2 -10 12 -5" stroke="${Lc}" stroke-width="3"/><path d="M-15 2 Q0 -1 15 3" stroke="${Dc}" stroke-width="1" stroke-dasharray="6 2"/><path d="M-15 4 Q0 1 15 5" stroke="${Lc}" stroke-width="1"/><path d="M-12 10 Q0 7 11 11" stroke="${Lc}" stroke-width="2.4"/><circle cx="6" cy="-12" r="2" fill="${Dc}" stroke="none"/><circle cx="-6" cy="13" r="1.6" fill="${Lc}" stroke="none"/></g><path d="${d}" fill="none" stroke="#fffaf0" stroke-width=".9" stroke-dasharray="${dashFor(21, 6, 16)}"/></svg>`;
      },
      font() {
        const a = svgD(tear(densify(hexPts0(-11, 1, 17), 2.2), 0.7, 31)), b = svgD(tear(densify(hexPts0(12, -1, 17), 2.2), 0.7, 33));
        return `<svg viewBox="-28 -21 56 42"><g style="isolation:isolate"><path d="${a}" fill="${HUE[2]}" transform="rotate(-4 -11 1)"/><path d="${b}" fill="${HUE[6]}" transform="rotate(3 12 -1)" style="mix-blend-mode:multiply"/></g><g font-family="Fredoka, system-ui, sans-serif" font-weight="700" font-size="23" text-anchor="middle" dominant-baseline="central"><text x="-11" y="0" fill="#2a2b3c" transform="rotate(-6 -11 0)" style="filter:drop-shadow(.6px 1px .4px rgba(42,28,12,.5))">A</text><text x="12" y="-1" fill="#fbf6ea" transform="rotate(4 12 -1)" style="filter:drop-shadow(.6px 1px .4px rgba(42,28,12,.55))">b</text></g></svg>`;
      },
      counts() {
        const d = svgD(tear(densify(hexPts0(0, -14, 34), 2.4), 0.8, 41)), tag = svgD(tear(densify(Array.from({ length: 22 }, (_, k) => [Math.cos(k / 22 * 6.283) * 11, 7 + Math.sin(k / 22 * 6.283) * 8.6]), 2), 0.6, 43));
        return `<svg viewBox="-28 -21 56 42"><path d="${d}" fill="${HUE[2]}"/><path d="${tag}" fill="rgba(59,40,18,.3)" transform="translate(.8 1.3)"/><path d="${tag}" fill="#fbf6ea" stroke="#fffdf6" stroke-width=".8"/><text x="0" y="7.8" font-family="Fredoka, system-ui, sans-serif" font-weight="600" font-size="13" text-anchor="middle" dominant-baseline="central" fill="#2b2722">7</text></svg>`;
      },
      walls() {
        // a twig bending round a hex corner, with a leaf at its thin end
        const twig = 'M-24 12 L-5 1.5 L13 12', bark = 'M-23 9.8 L-5.5 -0.1 M-5 3.7 L12 13.6';
        return `<svg viewBox="-28 -21 56 42"><path d="${twig}" transform="translate(1 1.8)" stroke="#3b2812" stroke-opacity=".35" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="${twig}" stroke="#6a4528" stroke-width="6.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M-20 11.5 L-9 5.3 M-3 4.5 L9 11.4" stroke="#8a5a2c" stroke-width="2" fill="none" stroke-linecap="round"/><path d="${bark}" stroke="#1d1612" stroke-opacity=".6" stroke-width=".7" stroke-dasharray="5 2 8 3" fill="none"/><g transform="translate(13 12) rotate(-28)"><path d="M0 0 Q7 -4.5 13 0 Q7 4.5 0 0Z" fill="#3f8a45"/><path d="M1 0 L12 0" stroke="#1d2a18" stroke-opacity=".5" stroke-width=".6"/></g></svg>`;
      },
      trail() {
        const ring = (x, y) => `M${x + 12},${y}A12,12 0 1 0 ${x - 12},${y}A12,12 0 1 0 ${x + 12},${y}ZM${x + 8.6},${y}A8.6,8.6 0 1 1 ${x - 8.6},${y}A8.6,8.6 0 1 1 ${x + 8.6},${y}Z`;
        const shape = `${ring(-12, -4)}${ring(13, 6)}M-1.5 -1.6L2.5 0.2L1.5 2.6L-2.5 0.8Z`;
        return `<svg viewBox="-28 -21 56 42"><path d="${svgD(hexPts0(-12, -4, 17))}" fill="${HUE[0]}"/><path d="${svgD(hexPts0(13, 6, 17))}" fill="${HUE[7]}"/><path d="${shape}" fill-rule="evenodd" fill="rgba(59,40,18,.35)" transform="translate(.8 1.6)"/><path d="${shape}" fill-rule="evenodd" fill="#fffaf0" stroke="#1e1a22" stroke-width="1" stroke-dasharray="7 1.2 4 1"/><g font-family="Fredoka, system-ui, sans-serif" font-weight="700" font-size="11" text-anchor="middle" dominant-baseline="central" fill="#fbf6ea"><text x="-12" y="-4">H</text><text x="13" y="6">O</text></g></svg>`;
      },
      party() {
        const r = rng(5); let bits = '';
        for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283 + r(), d = 14 + r() * 9, x = Math.cos(a) * d * 1.25, y = Math.sin(a) * d * 0.85, c = HUE[k % 9]; bits += k % 2 ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.7" fill="${c}"/>` : `<rect x="${(x - 3).toFixed(1)}" y="${(y - 1).toFixed(1)}" width="6" height="2" fill="${c}" transform="rotate(${(r() * 180) | 0} ${x.toFixed(1)} ${y.toFixed(1)})"/>`; }
        let rays = ''; for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283, w = 0.2; rays += `<path d="M${(Math.cos(a - w) * 8).toFixed(1)},${(Math.sin(a - w) * 8).toFixed(1)}L${(Math.cos(a) * 15).toFixed(1)},${(Math.sin(a) * 15).toFixed(1)}L${(Math.cos(a + w) * 8).toFixed(1)},${(Math.sin(a + w) * 8).toFixed(1)}Z" fill="${[HUE[1], HUE[0], HUE[2]][k % 3]}"/>`; }
        return `<svg viewBox="-28 -21 56 42">${rays}<circle r="9" fill="${HUE[2]}" stroke="#fffaf0" stroke-width=".8" stroke-dasharray="5 2"/>${bits}</svg>`;
      },
    },
  };
})());
