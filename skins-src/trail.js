// Trail skins: the classic trail items remade as physical trails (see skins-src/SKINS.md, media-src/CONTRACT.md).
//
// The trace always runs between adjacent tile centres (86.6 apart, in one of six directions), so most pieces are
// baked once per direction into small images and reused on every tap. Three ways of keeping the letters clear:
//  · gap: marks that would cover stop short of each picked letter (Ink, Pencil, the pearls);
//  · light: light falls on the board as two layers, one multiplying (tint) and one colour-dodging (brighten).
//    Black stays black and white stays white, so a letter is never lost (Laser Pointer, Comet, Rainbow, and the
//    fluorescent ink of the Highlighter);
//  · tucked: a thread runs under the picked letters, whose shapes are knocked out of it (Gold Thread, the pearls' silk).
// Translucent films (Snail Trail, Ghost) thin out over the letters and let them show through.
// One light everywhere: from the upper left.
defSkins((() => {
  const P = 'sk-trail-', NSV = 'http://www.w3.org/2000/svg';
  const PI = Math.PI, TAU = 2 * PI, LDY = -4;      // letters sit at (x, y - 4)
  let U = 3;                                        // canvas px per board unit (previews bake smaller)
  const cache = new Map(), PV = {};
  let UID = 0;

  // ---------- maths ----------
  const cl01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const sst = (a, b, x) => { const t = cl01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => a + (b - a) * t;
  const f2 = (v) => Math.round(v * 100) / 100;
  function n3(x, y, z) { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }
  const LV = n3(-0.52, -0.64, 0.56), HV = n3(LV[0], LV[1], LV[2] + 1);
  const L2 = n3(LV[0], LV[1], 0);                   // the light's direction on the board
  const dot3 = (a, x, y, z) => a[0] * x + a[1] * y + a[2] * z;
  function hs(...a) { let h = 2166136261; for (const v of a) { const s = String(v); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); } return h >>> 0; }
  function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }
  function h2(ix, iy, s) { let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(s, 2147483587)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
  function vn(x, y, s, per) {
    let ix = Math.floor(x), iy = Math.floor(y); const fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    let jx = ix + 1, jy = iy + 1;
    if (per) { ix = ((ix % per) + per) % per; iy = ((iy % per) + per) % per; jx = (ix + 1) % per; jy = (iy + 1) % per; }
    const a = h2(ix, iy, s), b = h2(jx, iy, s), c = h2(ix, jy, s), d = h2(jx, jy, s);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }
  function fbm(x, y, s, oct, per) { let v = 0, a = 0.5, t = 0, f = 1; for (let i = 0; i < oct; i++) { v += a * vn(x * f, y * f, s + i * 31, per ? per * f : 0); t += a; a *= 0.5; f *= 2; } return v / t; }

  // ---------- SVG + baking ----------
  const el = (tag, at, parent) => { const e = document.createElementNS(NSV, tag); for (const k in at) if (at[k] != null) e.setAttribute(k, at[k]); if (parent) parent.append(e); return e; };
  const bake = (key, fn) => { const k = key + '@' + U; let o = cache.get(k); if (!o) { o = fn(); cache.set(k, o); } return o; };
  // paint a piece: shade(X, Y, o, o2) writes straight rgba (0..1) for the board point (X, Y) relative to the anchor
  function raster(box, shade, two, u = U) {
    const W = Math.max(1, Math.ceil(box.w * u)), Hh = Math.max(1, Math.ceil(box.h * u));
    const cv = () => { const c = document.createElement('canvas'); c.width = W; c.height = Hh; return c; };
    const c1 = cv(), x1 = c1.getContext('2d'), d1 = x1.createImageData(W, Hh), a1 = d1.data;
    let c2, x2, d2, a2; if (two) { c2 = cv(); x2 = c2.getContext('2d'); d2 = x2.createImageData(W, Hh); a2 = d2.data; }
    const o = [0, 0, 0, 0], o2 = [0, 0, 0, 0];
    for (let j = 0; j < Hh; j++) {
      const Y = box.y + (j + 0.5) / u;
      for (let i = 0; i < W; i++) {
        o[3] = 0; o2[3] = 0; shade(box.x + (i + 0.5) / u, Y, o, o2);
        const k = (j * W + i) * 4;
        if (o[3] > 0.002) { a1[k] = o[0] * 255; a1[k + 1] = o[1] * 255; a1[k + 2] = o[2] * 255; a1[k + 3] = o[3] * 255; }
        if (two && o2[3] > 0.002) { a2[k] = o2[0] * 255; a2[k + 1] = o2[1] * 255; a2[k + 2] = o2[2] * 255; a2[k + 3] = o2[3] * 255; }
      }
    }
    x1.putImageData(d1, 0, 0);
    const r = { url: c1.toDataURL(), x: box.x, y: box.y, w: W / u, h: Hh / u };
    if (two) { x2.putImageData(d2, 0, 0); r.url2 = c2.toDataURL(); }
    return r;
  }
  const img = (g, o, dx, dy, url, at) => el('image', Object.assign({ href: url || o.url, x: f2(o.x + dx), y: f2(o.y + dy), width: f2(o.w), height: f2(o.h), preserveAspectRatio: 'none' }, at || {}), g);
  const MUL = 'mix-blend-mode:multiply', DOD = 'mix-blend-mode:color-dodge', SCR = 'mix-blend-mode:screen';
  // both layers of a light piece
  // Light that falls on the board: the tint (multiply) scales a letter and its tile alike, so it never costs contrast;
  // the brightening (dodge, screen) lifts a grey tile toward its white letter, so it is masked down over each picked
  // letter and count. Layers: g (per-image multiply), then a masked dodge group and a masked screen group.
  function lights(g, pts, H) {
    const gid = P + 'dim', defs = H.defs || document.getElementById('mdefsIn');
    if (defs && !defs.querySelector('#' + gid)) {
      const rg = el('radialGradient', { id: gid }, defs);
      for (const [o, c] of [[0, '#383838'], [0.55, '#4e4e4e'], [1, '#fff']]) el('stop', { offset: o, 'stop-color': c }, rg);
    }
    const id = P + 'dm' + (++UID), m = el('mask', { id, maskUnits: 'userSpaceOnUse', x: -3000, y: -3000, width: 6000, height: 6000 }, g);
    el('rect', { x: -3000, y: -3000, width: 6000, height: 6000, fill: '#fff' }, m);
    for (const [x, y] of pts) el('ellipse', { cx: x, cy: y + 3, rx: 22, ry: 31, fill: `url(#${gid})` }, m);
    const gm = el('g', {}, g);
    return { m: gm, d: el('g', { style: DOD, mask: `url(#${id})` }, g), s: el('g', { style: SCR, mask: `url(#${id})` }, g) };
  }
  const lit = (L, o, dx, dy, at) => { img(L.m, o, dx, dy, o.url, Object.assign({ style: MUL }, at)); img(L.d, o, dx, dy, o.url2, at); };
  // a segment's rectangle u0..u1 along, ±hw across, as a box relative to its start
  function sbox(cx, cy, u0, u1, hw) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const u of [u0, u1]) for (const v of [-hw, hw]) { const X = u * cx - v * cy, Y = u * cy + v * cx; x0 = Math.min(x0, X); y0 = Math.min(y0, Y); x1 = Math.max(x1, X); y1 = Math.max(y1, Y); }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  function segsOf(pts) {
    const S = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy);
      if (L < 1) continue;
      S.push({ i, ax, ay, bx, by, L, cx: dx / L, cy: dy / L, deg: Math.round(Math.atan2(dy, dx) * 180 / PI), key: Math.round(Math.atan2(dy, dx) * 180 / PI) + '/' + Math.round(L * 4) });
    }
    return S;
  }
  // how far along a segment the clear circle (radius R round the letter) reaches, from the start or from the end
  const gapS = (cy, R, end) => (end ? 4 : -4) * cy + Math.sqrt(16 * cy * cy - 16 + R * R);
  // Tighter: how far along a segment a mark of half-width m first clears the letter's box (±14 by ±12.5 round
  // (0, -4), a 34 px capital with room for wide ones), walking out from the start (or back from the end)
  const gapB = (cx, cy, end, m) => { const dx = end ? -cx : cx, dy = end ? -cy : cy;
    for (let s = 0; s < 40; s += 0.25) { const x = Math.abs(s * dx) - 14, y = Math.abs(s * dy - LDY) - 12.5; if (Math.hypot(Math.max(x, 0), Math.max(y, 0)) >= m) return s; }
    return 40; };
  // a per-segment variant that stays put while the trace grows
  const vrOf = (info, i, n) => (info && info.cells && info.cells.length > i + 1 ? hs(info.cells[i], info.cells[i + 1]) : i * 7 + 3) % n;
  // light falling on the board, for exposure I and light colour c: a multiply layer (tint) and a dodge layer (brighten)
  function lightPx(o, o2, I, c, km, kd) {
    if (I < 0.003) return;
    const e = 1 - Math.exp(-I), hot = sst(0.72, 0.98, e);
    const a = sst(0.003, 0.04, I);
    o[0] = 1 - km * e * (1 - c[0]); o[1] = 1 - km * e * (1 - c[1]); o[2] = 1 - km * e * (1 - c[2]); o[3] = a;
    o2[0] = cl01(kd * e * c[0] + 0.9 * hot * (1 - c[0])); o2[1] = cl01(kd * e * c[1] + 0.9 * hot * (1 - c[1])); o2[2] = cl01(kd * e * c[2] + 0.9 * hot * (1 - c[2])); o2[3] = a;
  }

  // ---------- tucking a thread under the picked letters ----------
  // The letters and counts are whatever the tile's font and counts pieces drew: the game keeps `text` and `.upright`
  // marks upright, so those are the marks. Their shapes (with a small margin) are knocked out of the thread.
  const SKIPT = new Set(['mask', 'defs', 'clipPath', 'pattern', 'filter', 'linearGradient', 'radialGradient', 'title', 'style', 'desc', 'symbol', 'animate', 'animateTransform', 'set']);
  const FONTP = ['font-family', 'font-size', 'font-weight', 'font-style', 'letter-spacing', 'text-anchor', 'dominant-baseline', 'font-stretch', 'font-variant'];
  function knockOf(node, pad) {
    const cl = node.cloneNode(true), src = [node, ...node.querySelectorAll('*')], dst = [cl, ...cl.querySelectorAll('*')];
    for (let i = 0; i < dst.length; i++) {
      const d = dst[i], s = src[i], tag = d.tagName;
      if (SKIPT.has(tag)) { d.remove(); continue; }
      if (tag === 'image' || tag === 'foreignObject') { let bb = null; try { bb = s.getBBox(); } catch (e) {} d.replaceWith(bb ? el('rect', { x: bb.x - pad, y: bb.y - pad, width: bb.width + 2 * pad, height: bb.height + 2 * pad, rx: pad, fill: '#000' }) : el('g', {})); continue; }
      const cs = getComputedStyle(s), hasS = cs.stroke && cs.stroke !== 'none', sw = hasS ? parseFloat(cs.strokeWidth) || 0 : 0;
      let css = `fill:${cs.fill === 'none' ? 'none' : '#000'};stroke:#000;opacity:1;fill-opacity:1;stroke-opacity:1;stroke-dasharray:none;stroke-linejoin:round;stroke-linecap:round;stroke-width:${sw + 2 * pad}px;mix-blend-mode:normal;`;
      if (tag === 'text' || tag === 'tspan') for (const p of FONTP) css += `${p}:${cs.getPropertyValue(p)};`;
      d.setAttribute('style', css); d.removeAttribute('class'); d.removeAttribute('filter'); d.removeAttribute('mask');
    }
    return cl;
  }
  function tuck(g, info, pad) {     // returns a mask id (or null) hiding the thread under the picked tiles' marks
    const board = document.getElementById('board');
    if (!board || !info || !info.cells || !info.cells.length) return null;
    const ko = [];
    for (const c of info.cells) {
      const tg = board.querySelector(`g.tile[data-i="${c}"]`); if (!tg) continue;
      for (const ch of tg.children) { if (SKIPT.has(ch.tagName)) continue; if (ch.matches('text, .upright') || ch.querySelector('text, .upright')) ko.push(knockOf(ch, pad)); }
    }
    if (!ko.length) return null;
    const id = P + 'k' + (++UID), m = el('mask', { id, maskUnits: 'userSpaceOnUse', x: -3000, y: -3000, width: 6000, height: 6000 }, g);
    el('rect', { x: -3000, y: -3000, width: 6000, height: 6000, fill: '#fff' }, m);
    for (const k of ko) m.append(k);
    return id;
  }

  // ================= INK: a fountain-pen line, still wet, letter to letter =================
  // Blue-black ink lies on the tile as a domed bead (a height field): thin edges let the tile tint through, the bead
  // takes a wet specular streak and Fresnel rim from the window, and it pools where the nib lands and lifts, where the
  // dried-down dye shows a bronze sheen. The newest stroke is still wet and glossy; older ones have dried to satin.
  function inkPiece(s, vr, wet) {
    return bake(`ink|${s.key}|${vr}|${wet}`, () => {
      const r = rng(hs('ink', s.key, vr)), a = gapB(s.cx, s.cy, false, 2.4), b = s.L - gapB(s.cx, s.cy, true, 2.4);
      const hw = 3.2, rs = 3.1, rp = 4.1, ps = a + rs, pe = b - rp * 1.05, len = pe - ps, bow = (r() - 0.5) * 2.2, ph = r() * TAU, H0 = 1.0;
      const box = sbox(s.cx, s.cy, a - 1.5, b + 1.5, 8.5), W = Math.ceil(box.w * U), Hh = Math.ceil(box.h * U), N = W * Hh;
      const hF = new Float32Array(N), cF = new Float32Array(N);
      const smax = (x, y, k) => { const d = Math.abs(x - y); return Math.max(x, y) + (d < k ? (k - d) * (k - d) / (4 * k) : 0); };
      for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
        const X = box.x + (i + 0.5) / U, Y = box.y + (j + 0.5) / U, u = X * s.cx + Y * s.cy, v = -X * s.cy + Y * s.cx;
        let h = 0, cov = 0;
        if (u > ps && u < pe) {
          const t = (u - ps) / len, dv = Math.abs(v - bow * Math.sin(PI * t)), w = hw * (0.8 + 0.08 * Math.sin(ph + u * 0.13) + 0.12 * t + 0.25 * sst(0.75, 1, t));
          if (dv < w) h = 0.62 * Math.sqrt(1 - (dv / w) ** 2);
          cov = cl01((w - dv) * U + 0.5);
        }
        const d0 = Math.hypot(u - ps, v);
        if (d0 < rs + 1) { h = smax(h, d0 < rs ? 0.8 * Math.sqrt(1 - (d0 / rs) ** 2) : 0, 0.45); cov = Math.max(cov, cl01((rs - d0) * U + 0.5)); }
        const du = (u - pe) / (u < pe ? 2.6 : 1.05), d1 = Math.hypot(du, v);
        if (d1 < rp + 1) { h = smax(h, d1 < rp ? Math.sqrt(1 - (d1 / rp) ** 2) : 0, 0.45); cov = Math.max(cov, cl01((rp - d1) * U + 0.5)); }
        hF[j * W + i] = h; cF[j * W + i] = cov;
      }
      const c = document.createElement('canvas'); c.width = W; c.height = Hh;
      const x = c.getContext('2d'), id = x.createImageData(W, Hh), d = id.data;
      const thin = [0.12, 0.17, 0.42], deep = [0.03, 0.04, 0.1], bronze = [0.42, 0.14, 0.3];
      for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
        const k = j * W + i, cov = cF[k]; if (cov <= 0) continue;
        const h = hF[k], hx = ((i + 1 < W ? hF[k + 1] : h) - (i > 0 ? hF[k - 1] : h)) * U * 0.5 * H0, hy = ((j + 1 < Hh ? hF[k + W] : h) - (j > 0 ? hF[k - W] : h)) * U * 0.5 * H0;
        const n = n3(-Math.max(-3, Math.min(3, hx)), -Math.max(-3, Math.min(3, hy)), 1), nz = n[2];
        const nh = Math.max(0, dot3(n, HV[0], HV[1], HV[2])), nl = dot3(n, LV[0], LV[1], LV[2]);
        const win = sst(0.94, 0.972, nh) * (0.75 + 0.25 * sst(0.975, 0.99, nh));   // the window, reflected in the wet surface
        const refl = wet ? win * 0.95 + nh ** 30 * 0.18 + 0.1 + 0.08 * (1 - nz) : win * 0.3 + nh ** 12 * 0.12 + 0.07;
        const th = sst(0, 0.35, h), sh = sst(0.7, 0.98, h) * (wet ? 0.22 : 0.45) * (0.35 + 0.65 * Math.max(0, nl));
        const rim = wet ? 0 : sst(0.22, 0.02, h) * 0.6;
        let ab = 0.8 + 0.2 * (1 - Math.exp(-9 * h)); ab = Math.min(1, ab + rim * 0.3);
        const col = [0, 1, 2].map((q) => mix(thin[q], deep[q], Math.max(th, rim)) + bronze[q] * sh);
        const A = cov * Math.min(1, ab + refl * (1 - ab));
        if (A < 0.004) continue;
        const o = k * 4;
        for (let q = 0; q < 3; q++) d[o + q] = Math.min(1, (cov * (col[q] * ab + refl)) / A) * 255;
        d[o + 3] = A * 255;
      }
      x.putImageData(id, 0, 0);
      return { url: c.toDataURL(), x: box.x, y: box.y, w: W / U, h: Hh / U };
    });
  }

  // ================= PENCIL: graphite strokes between the letters =================
  // Graphite shears off the lead onto the peaks of the surface's tooth: where the pressure is high more of the tooth
  // is filled. Two passes, as a hand draws: a firm one that lands soft and flicks off, then a lighter re-stroke.
  // Graphite flakes lie along the stroke and catch the window as a dull metallic sheen, which is what keeps it
  // visible as a lighter grey on near-black tiles.
  function pencilPiece(s, vr) {
    return bake(`pen|${s.key}|${vr}`, () => {
      const r = rng(hs('pencil', s.key, vr)), sd = hs('pt', vr) % 997, a = gapB(s.cx, s.cy, false, 2.6), b = s.L - gapB(s.cx, s.cy, true, 2.6), len = b - a;
      const passes = [
        { u0: a, u1: b, off: (r() - 0.5) * 0.6, bow: (r() - 0.5) * 1.8, p: 1.25, hw: 2.6, hook: (r() < 0.5 ? -1 : 1) * (0.6 + r() * 0.6) },
        { u0: a + len * (0.1 + 0.18 * r()), u1: b - len * (0.04 + 0.14 * r()), off: (r() < 0.5 ? -1 : 1) * (0.75 + 0.45 * r()), bow: (r() - 0.5) * 1.6, p: 0.8, hw: 2.0, hook: 0 },
      ];
      const dirK = 0.55 + 0.45 * Math.abs(s.cx * L2[1] - s.cy * L2[0]);
      const crumbs = Array.from({ length: 5 }, () => [a + r() * len, (r() - 0.5) * 7, 0.18 + r() * 0.22]);
      return raster(sbox(s.cx, s.cy, a - 2.5, b + 2.5, 7.5), (X, Y, o) => {
        const u = X * s.cx + Y * s.cy, v = -X * s.cy + Y * s.cx;
        let G = 0;
        const tooth = 0.62 * vn(X * 1.9, Y * 1.9, sd) + 0.38 * vn(X * 4.3, Y * 4.3, sd + 7);
        for (const q of passes) {
          if (u < q.u0 - 1 || u > q.u1 + 1) continue;
          const t = (u - q.u0) / (q.u1 - q.u0), c = q.off + q.bow * Math.sin(PI * cl01(t)) + q.hook * sst(0.86, 1.02, t) ** 2, dv = Math.abs(v - c);
          const press = q.p * sst(-0.03, 0.16, t) * (1 - 0.6 * sst(0.8, 1.03, t)) * (0.82 + 0.3 * vn(u * 0.14, q.off * 5, sd + 3));
          const w = q.hw * (0.7 + 0.3 * press), D = press * sst(w, w * 0.3, dv);
          if (D <= 0) continue;
          const streak = vn(u * 0.3, (v - c) * 3.4, sd + 5);
          const gr = sst(1 - D * 1.5, 1.22 - D * 1.5, tooth * 0.7 + streak * 0.3 + 0.08);
          G = 1 - (1 - G) * (1 - gr);
        }
        for (const [cu, cv, cr] of crumbs) { const dd = Math.hypot(u - cu, v - cv); if (dd < cr + 0.4) G = Math.max(G, 0.7 * cl01((cr - dd) * U + 0.5)); }
        if (G < 0.01) return;
        const fl = sst(0.5, 0.82, vn(X * 4.6, Y * 4.6, sd + 11)), sheen = cl01(G * (0.04 + 0.7 * fl) * dirK + 0.08 * G);
        o[0] = mix(0.06, 0.72, sheen); o[1] = mix(0.063, 0.73, sheen); o[2] = mix(0.075, 0.78, sheen); o[3] = Math.min(1, G * 1.05);
      });
    });
  }

  // ================= HIGHLIGHTER: chisel-tip fluorescent ink =================
  // The dye absorbs blue (a multiply layer) and re-emits it as yellow-green light (a colour-dodge layer, so it glows on
  // dark tiles yet never lifts a black letter). A felt nib lays it down in streaks, the ink dries to a darker rim, pools
  // where the nib rests, and runs dry at the lift. One stroke per hop: where strokes overlap the ink doubles up.
  function neonPiece(s, vr) {
    return bake(`hl|${s.key}|${vr}`, () => {
      const r = rng(hs('hl', s.key, vr)), sd = hs('hls', vr) % 991, ext = 6.5, hw = 7.3, sl = Math.tan((18 + r() * 10) * PI / 180), u0 = -ext, u1 = s.L + ext;
      const T = [0.93, 1.0, 0.16], E = [0.42, 0.5, 0.07];
      return raster(sbox(s.cx, s.cy, u0 - hw * sl - 1, u1 + hw * sl + 1, hw + 1.5), (X, Y, o, o2) => {
        const u = X * s.cx + Y * s.cy, v = -X * s.cy + Y * s.cx, av = Math.abs(v);
        const w = hw + 0.45 * (vn(u * 0.16, 1.5, sd) - 0.5) + (v > 0 ? 0.2 : -0.1) * (vn(u * 0.4, 3, sd) - 0.5), us = u0 + v * sl, ue = u1 + v * sl;
        const cov = cl01((w - av) * U + 0.5) * cl01((u - us) * U + 0.5) * cl01((ue - u) * U + 0.5);
        if (cov <= 0) return;
        const st1 = vn(v * 1.5, u * 0.05, sd + 1), st2 = vn(v * 4.4, u * 0.09, sd + 2);
        let Dn = 0.7 + 0.16 * (st1 - 0.5) + 0.08 * (st2 - 0.5);
        Dn += 0.22 * sst(w - 1.5, w - 0.15, av) + 0.14 * sst(4.5, 0, u - us);
        Dn *= 1 - 0.5 * sst(ue - 15, ue, u) * sst(0.3, 0.7, st2);
        Dn = cl01(Dn);
        o[0] = 1 - Dn * (1 - T[0]); o[1] = 1 - Dn * (1 - T[1]); o[2] = 1 - Dn * (1 - T[2]); o[3] = cov;
        o2[0] = E[0] * Dn; o2[1] = E[1] * Dn; o2[2] = E[2] * Dn; o2[3] = cov;
      }, true);
    });
  }

  // ================= STRING OF PEARLS: a knotted strand of nacre =================
  // Each pearl is a sphere of nacre: soft wrapped diffuse (light scatters through the aragonite layers), a crisp window
  // highlight over a broad lustre lobe, interference "orient" in rose and green toward the rim, the board reflected
  // darker in its lower half, a soft cast shadow. Knotted on silk between pearls, as a strand is; the silk runs on
  // under the picked letters, and the pearls stop short of them.
  const PEARL_D = 7.4, PEARL_K = 1.5;
  function pearlPiece(s, vr) {
    return bake(`pearl|${s.key}|${vr}`, () => {
      const r = rng(hs('pearl', s.key, vr)), a = gapS(s.cy, 16.5, false), b = s.L - gapS(s.cy, 16.5, true);
      const n = Math.max(1, Math.floor((b - a + PEARL_K) / (PEARL_D + PEARL_K))), tot = n * PEARL_D + (n - 1) * PEARL_K, st = a + (b - a - tot) / 2, step = PEARL_D + PEARL_K;
      const pr = Array.from({ length: n }, (_, i) => ({ u: st + PEARL_D / 2 + i * step, r: PEARL_D / 2 * (0.965 + 0.07 * r()), ph: r() * TAU, tint: r() }));
      const SX = 1.0, SY = 1.6, su = SX * s.cx + SY * s.cy, sv = -SX * s.cy + SY * s.cx;
      const near = (u) => Math.max(0, Math.min(n - 1, Math.round((u - st - PEARL_D / 2) / step)));
      return raster(sbox(s.cx, s.cy, st - 3, st + tot + 4, 7), (X, Y, o) => {
        const u = X * s.cx + Y * s.cy, v = -X * s.cy + Y * s.cx;
        let R = 0, G = 0, B = 0, A = 0;
        const over = (cr, cg, cb, ca) => { R = cr * ca + R * (1 - ca); G = cg * ca + G * (1 - ca); B = cb * ca + B * (1 - ca); A = ca + A * (1 - ca); };
        // cast shadow (pearls and thread)
        const us = u - su, vs = v - sv; let sh = 0;
        for (let jj = near(us) - 1; jj <= near(us) + 1; jj++) { const p = pr[jj]; if (!p) continue; sh = Math.max(sh, 0.46 * sst(p.r + 1.6, p.r - 1.3, Math.hypot(us - p.u, vs))); }
        if (us > a - 1 && us < b + 1) sh = Math.max(sh, 0.22 * sst(0.9, 0.15, Math.abs(vs)));
        if (sh > 0) over(0.05, 0.04, 0.06, sh);
        // the silk, between and through the pearls
        if (u > a - 1 && u < b + 1 && Math.abs(v) < 0.75) { const w = v / 0.42, cv = cl01((0.42 - Math.abs(v)) * U + 0.5); if (cv > 0) { const nz = Math.sqrt(1 - Math.min(1, w * w)), l = 0.45 + 0.55 * Math.max(0, -w * (s.cx * L2[1] - s.cy * L2[0]) * 0.8 + nz * 0.7); over(0.92 * l, 0.87 * l, 0.78 * l, cv); } }
        // knots
        for (let jj = near(u) - 1; jj <= near(u); jj++) { const p = pr[jj], q = pr[jj + 1]; if (!p || !q) continue;
          const ku = (p.u + p.r + q.u - q.r) / 2, dd = Math.hypot((u - ku) / 0.95, v / 0.8);
          if (dd < 1.3) { const cv = cl01((1 - dd) * 0.85 * U + 0.5); const l = 0.55 + 0.45 * Math.max(0, -(u - ku) * (L2[0] * s.cx + L2[1] * s.cy) - v * (-L2[0] * s.cy + L2[1] * s.cx)); over(0.88 * l, 0.82 * l, 0.72 * l, cv); } }
        // the pearl
        const p = pr[near(u)], lu = (u - p.u) / p.r, lv = v / p.r, rr = lu * lu + lv * lv;
        if (rr < 1.15) {
          const ox = lu * s.cx - lv * s.cy, oy = lu * s.cy + lv * s.cx, nz = Math.sqrt(Math.max(0, 1 - rr)), f = 1 - nz;
          const ndl = ox * LV[0] + oy * LV[1] + nz * LV[2], nh = Math.max(0, ox * HV[0] + oy * HV[1] + nz * HV[2]);
          const wrap = Math.max(0, (ndl + 0.42) / 1.42);
          const base = p.tint < 0.5 ? [0.955, 0.895, 0.875] : [0.945, 0.915, 0.845];
          const hue = p.ph + 6.5 * f, ir = [0.5 + 0.5 * Math.cos(hue), 0.5 + 0.5 * Math.cos(hue - 2.1), 0.5 + 0.5 * Math.cos(hue + 2.1)];
          const below = Math.max(0, ox * 0.55 + oy * 0.83) * f, io = 0.3 * f * f;
          let col = base.map((c, q) => {
            let x = c * (0.4 + 0.62 * wrap ** 0.8) + 0.06;
            x = x * (1 - io) + (0.55 + 0.5 * ir[q]) * x * io;
            return x * (1 - 0.22 * below);
          });
          const spec = nh ** 160 * 1.7 + nh ** 13 * 0.22, rim = 0.16 * f ** 3 * Math.max(0, ox * 0.7 + oy * 0.7);
          col = col.map((x) => x + spec + rim);
          const cv = cl01((1 - Math.sqrt(rr)) * p.r * U + 0.5);
          if (cv > 0) over(Math.min(1, col[0]), Math.min(1, col[1]), Math.min(1, col[2]), cv);
        }
        if (A > 0.003) { o[0] = R / A; o[1] = G / A; o[2] = B / A; o[3] = A; }
      });
    });
  }

  // ================= GOLD THREAD: two-ply gilt thread, laid along the path =================
  // Each ply is a silk core wrapped in gilt strip, the two twisted together: the twist shows as slanted ridges with
  // dark grooves between them. Gilt is a metal, so the light is almost all specular: a Kajiya-Kay highlight along each
  // ply's axis, gold-tinted, over a gold environment term, darker in the grooves (occlusion). The thread bends round
  // each turn on a fillet and runs under the picked letters; it casts a soft shadow down and right.
  const TH_R = 12, TH_HW = 2.05, TH_N = 22, TH_KAP = 0.45, TH_SX = 0.9, TH_SY = 1.4;
  function threadPx(o, ph, v, tx, ty, p) {
    const av = Math.abs(v); if (av > TH_HW + 0.6) return 0;
    const cov = cl01((TH_HW - av) * U + 0.5); if (cov <= 0) return 0;
    const wc = Math.max(-0.985, Math.min(0.985, v / TH_HW)), nzc = Math.sqrt(1 - wc * wc);
    const psi = ph + wc * TH_KAP, band = 2 * psi, tau = 2 * (band - Math.floor(band)) - 1, zp = Math.sqrt(Math.max(0, 1 - tau * tau));
    const gl = Math.hypot(1 / p, TH_KAP / TH_HW), bu = (1 / p) / gl, bv = (TH_KAP / TH_HW) / gl;
    const k = 0.9 * nzc, nL = n3(bu * tau * k, wc + bv * tau * k, nzc * (0.3 + 0.7 * zp) + 0.05);
    const nx = nL[0] * tx - nL[1] * ty, ny = nL[0] * ty + nL[1] * tx, nz = nL[2];
    const au = -bv, avv = bu, Tx = au * tx - avv * ty, Ty = au * ty + avv * tx, Tz = -0.55 * tau * nzc, tl = Math.hypot(Tx, Ty, Tz);
    const th = (Tx * HV[0] + Ty * HV[1] + Tz * HV[2]) / tl, kk = Math.sqrt(Math.max(0, 1 - th * th));
    const diff = Math.max(0, nx * LV[0] + ny * LV[1] + nz * LV[2]);
    const ao = (0.28 + 0.72 * zp ** 0.6) * (0.5 + 0.5 * nzc);
    const fw = 0.82 + 0.36 * (0.5 + 0.5 * Math.cos(TAU * (ph * 6 - wc * 1.6)));
    const spec = (kk ** 60 * 1.6 * fw + kk ** 8 * 0.3) * ao, env = (0.24 + 0.62 * diff + 0.2 * Math.max(0, -ny)) * ao;
    o[0] = Math.min(1, 1.0 * env + spec); o[1] = Math.min(1, 0.74 * env + spec * 0.92); o[2] = Math.min(1, 0.3 * env + spec * 0.68);
    return cov;
  }
  function threadShadow(v) { return 0.42 * sst(TH_HW + 1.3, TH_HW - 0.8, Math.abs(v)); }
  function overPx(o, sh, cov, t) {   // the thread (in t, coverage cov) over its shadow
    const A = cov + sh * (1 - cov); if (A < 0.003) return;
    o[0] = (t[0] * cov + 0.06 * sh * (1 - cov)) / A; o[1] = (t[1] * cov + 0.04 * sh * (1 - cov)) / A; o[2] = (t[2] * cov + 0.02 * sh * (1 - cov)) / A; o[3] = A;
  }
  function threadStraight(s, ts, te, capS, capE) {
    return bake(`th|${s.key}|${ts.toFixed(1)}|${te.toFixed(1)}|${capS}|${capE}`, () => {
      const p = s.L / TH_N, u0 = ts, u1 = s.L - te, t = [0, 0, 0];
      const vAt = (u, v, cap) => (cap && u < u0 ? Math.hypot(u - u0, v) : cap === 2 && u > u1 ? Math.hypot(u - u1, v) : v);
      return raster(sbox(s.cx, s.cy, u0 - 3, u1 + 3, TH_HW + 3), (X, Y, o) => {
        const u = X * s.cx + Y * s.cy, v = -X * s.cy + Y * s.cx;
        const sX = X - TH_SX, sY = Y - TH_SY, su = sX * s.cx + sY * s.cy, sv = -sX * s.cy + sY * s.cx;
        let sh = 0;
        if (su >= u0 - (capS ? TH_HW + 1 : 0) && su <= u1 + (capE ? TH_HW + 1 : 0)) sh = threadShadow(su < u0 && capS ? Math.hypot(su - u0, sv) : su > u1 && capE ? Math.hypot(su - u1, sv) : sv);
        let cov = 0;
        if (u >= u0 - (capS ? TH_HW : 0.6) && u <= u1 + (capE ? TH_HW : 0.6)) {
          const vv = capS && u < u0 ? Math.hypot(u - u0, v) * Math.sign(v || 1) : capE && u > u1 ? Math.hypot(u - u1, v) * Math.sign(v || 1) : v;
          cov = threadPx(t, Math.max(u0, Math.min(u1, u)) / p, vv, s.cx, s.cy, p);
        }
        overPx(o, sh, cov, t);
      });
    });
  }
  function threadArc(s1, s2) {   // the fillet round the vertex where s1 ends and s2 begins (anchored at the vertex)
    return bake(`tha|${s1.key}|${s2.key}`, () => {
      const cr = s1.cx * s2.cy - s1.cy * s2.cx, sg = cr >= 0 ? 1 : -1, th = Math.acos(Math.max(-1, Math.min(1, s1.cx * s2.cx + s1.cy * s2.cy))), tt = TH_R * Math.tan(th / 2), p = s1.L / TH_N;
      const T1x = -tt * s1.cx, T1y = -tt * s1.cy, Cx = T1x + TH_R * sg * -s1.cy, Cy = T1y + TH_R * sg * s1.cx, q0x = T1x - Cx, q0y = T1y - Cy, t = [0, 0, 0];
      const geo = (X, Y) => { const qx = X - Cx, qy = Y - Cy, rr = Math.hypot(qx, qy) || 1e-6; const al = Math.atan2(q0x * qy - q0y * qx, q0x * qx + q0y * qy) * sg; return [al, sg * (TH_R - rr), sg * -qy / rr, sg * qx / rr]; };
      const ext = 0.6 / TH_R, R = tt + TH_HW + 3;
      return raster({ x: -R, y: -R, w: 2 * R, h: 2 * R }, (X, Y, o) => {
        const g1 = geo(X - TH_SX, Y - TH_SY); let sh = 0;
        if (g1[0] >= 0 && g1[0] <= th) sh = threadShadow(g1[1]);
        const g0 = geo(X, Y); let cov = 0;
        if (g0[0] >= -ext && g0[0] <= th + ext) cov = threadPx(t, (-tt + 2 * tt * cl01(g0[0] / th)) / p, g0[1], g0[2], g0[3], p);
        overPx(o, sh, cov, t);
      });
    });
  }
  const trimOf = (a, b) => { const c = Math.max(-1, Math.min(1, a.cx * b.cx + a.cy * b.cy)), th = Math.acos(c); return th < 0.02 ? 0 : TH_R * Math.tan(th / 2); };

  // ================= LASER POINTER: a 650 nm dot, and the track it has painted =================
  // Seen as a long exposure: the dot leaves a thin red-hot track (brighter where it dwelt at each letter), and sits as a
  // hot spot on the last letter: a saturated core, laser speckle in the red disc, a soft bloom. Red light falls on the
  // board, so it tints light tiles red and lights dark ones, and a black letter stays black under it.
  const RED = [1, 0.05, 0.04];
  function laserSeg(s) {
    return bake(`lz|${s.key}`, () => raster(sbox(s.cx, s.cy, -9, s.L + 9, 9), (X, Y, o, o2) => {
      const u = X * s.cx + Y * s.cy, v = -X * s.cy + Y * s.cx, du = u < 0 ? -u : u > s.L ? u - s.L : 0, d = Math.hypot(du, v);
      lightPx(o, o2, 2.4 * Math.exp(-((d / 0.5) ** 2)) + 0.45 * Math.exp(-((d / 1.5) ** 2)) + 0.1 * Math.exp(-((d / 4) ** 2)), RED, 0.82, 0.9);
    }, true));
  }
  function laserDot(seed, part) {   // part 0: the dot with its speckle; 1: the bloom
    return bake(`lzd|${seed}|${part}`, () => { const R = part ? 22 : 7; return raster({ x: -R, y: -R, w: 2 * R, h: 2 * R }, (X, Y, o, o2) => {
      const d = Math.hypot(X, Y);
      if (part) { const I = 0.42 * Math.exp(-((d / 4.5) ** 2)) + 0.16 * Math.exp(-((d / 11) ** 2)); o[0] = cl01(I * 1.1); o[1] = cl01(I * 0.16); o[2] = cl01(I * 0.14); o[3] = 1; return; }
      const sp = vn(X * 2.6 + 40, Y * 2.6, seed), sp2 = vn(X * 5.1, Y * 5.1 + 9, seed + 1), speck = 0.35 + 1.5 * (sp * 0.7 + sp2 * 0.3) ** 2;
      lightPx(o, o2, 7 * Math.exp(-((d / 1.15) ** 2)) + 1.3 * Math.exp(-((d / 2.7) ** 4)) * speck + 0.2 * Math.exp(-((d / 4.5) ** 2)), RED, 0.85, 0.92);
    }, true); });
  }

  // ================= COMET: nucleus, coma, a curved dust tail along the path, a straight ion tail =================
  // The head is on the last letter: a tiny nucleus inside a green coma (C2 glows green), brighter on the sunward side.
  // The dust tail is sunlit dust left along the orbit, so it follows the path back, widening and fading, with faint
  // striae. The ion tail is blue CO+ blown straight away from the sun, so, with the light in the upper left, it always
  // points down and right. All of it is light falling on the board, so letters keep their ink.
  const DUST = [1, 0.72, 0.34], ION = [0.36, 0.58, 1], COMA = [0.5, 1, 0.78];
  function cometSeg(s, k, head) {
    return bake(`cm|${s.key}|${k}|${head}`, () => raster(sbox(s.cx, s.cy, -12, s.L + 12, 21), (X, Y, o, o2) => {
      const u = X * s.cx + Y * s.cy, v = -X * s.cy + Y * s.cx;
      const fu = sst(-12, 12, u) * (head ? (u <= s.L ? 1 : sst(s.L + 2, s.L, u)) : sst(s.L + 12, s.L - 12, u));
      if (fu <= 0) return;
      const z = Math.max(0, k * s.L + (s.L - u)), sig = Math.min(5.2, 1.7 + 0.03 * z), A = 0.95 + 1.5 * Math.exp(-z / 60);
      const striae = 0.78 + 0.22 * vn(v / sig * 2.2, z * 0.03, 17 + k);
      lightPx(o, o2, A * (Math.exp(-((v / sig) ** 2)) + 0.18 * Math.exp(-((v / (sig * 2.6)) ** 2))) * fu * striae, DUST, 0.92, 0.58);
    }, true, U * 0.6));
  }
  function cometHead() {
    return bake('cmh', () => { const R = 20; return raster({ x: -R, y: -R, w: 2 * R, h: 2 * R }, (X, Y, o, o2) => {
      const d = Math.hypot(X, Y), sun = (X * L2[0] + Y * L2[1]) / (d + 1.5), asym = 1 + 0.45 * sun;
      const Ic = 1.6 / (1 + (d / 1.7) ** 2) * Math.exp(-d / 8) * asym + 0.22 * Math.exp(-((d / 9) ** 2)), In = 3.2 * Math.exp(-((d / 0.75) ** 2));
      const w = sst(1.2, 6, d), c = [mix(1, COMA[0], w), mix(1, COMA[1], w), mix(1, COMA[2], w)];
      lightPx(o, o2, (Ic + In) * 1.4, c, 0.8, 0.9);
    }, true, U * 0.8); });
  }
  function cometGlow() {   // the coma's glow in the lens: it adds over everything, softly
    return bake('cmg', () => { const R = 18; return raster({ x: -R, y: -R, w: 2 * R, h: 2 * R }, (X, Y, o) => {
      const d = Math.hypot(X, Y), I = 0.5 * Math.exp(-((d / 3) ** 2)) + 0.16 * Math.exp(-((d / 9) ** 2));
      o[0] = I * 0.75; o[1] = I; o[2] = I * 0.9; o[3] = 1;
    }, false, U * 0.6); });
  }
  function cometIon() {
    return bake('cmi', () => { const ax = -L2[0], ay = -L2[1], Lt = 78, R = Lt + 4;
      return raster({ x: Math.min(0, ax * Lt) - 6, y: Math.min(0, ay * Lt) - 6, w: Math.abs(ax * Lt) + 12, h: Math.abs(ay * Lt) + 12 }, (X, Y, o, o2) => {
        const u = X * ax + Y * ay, v = -X * ay + Y * ax; if (u < 0 || u > R) return;
        let I = 0;
        for (const [ang, wgt] of [[0, 1], [0.07, 0.45], [-0.05, 0.5], [0.14, 0.2]]) { const vv = v - u * ang, w = 0.55 + u * 0.018; I += wgt * Math.exp(-((vv / w) ** 2)); }
        I = (I * 0.8 * Math.exp(-u / 36) + 0.22 * Math.exp(-((v / (2 + u * 0.06)) ** 2)) * Math.exp(-u / 45)) * sst(1, 8, u) * sst(Lt, Lt - 20, u);
        lightPx(o, o2, I, ION, 0.85, 0.85);
      }, true, U * 0.6); });
  }

  // ================= GHOST: cold translucent wisps =================
  // A volume of cold mist: density from domain-warped turbulence stretched along the path, lit from the upper left
  // with self-shadowing (density sampled toward the light), so each wisp has a pale lit side and a slate-blue shadow
  // side and reads on light and dark tiles alike. It thins over the letters. Two phases cross-fade slowly.
  function ghostPiece(s, vr, ph) {
    return bake(`gh|${s.key}|${vr}|${ph}`, () => {
      const ext = 16, sd = hs('ghost', vr, ph) % 977, L = s.L, Bx = L * s.cx, By = L * s.cy + LDY;
      const dens = (u, v) => {
        const fu = sst(-ext, ext * 0.6, u) * sst(L + ext, L - ext * 0.6, u); if (fu <= 0) return 0;
        const w1 = fbm(u * 0.035, v * 0.08, sd, 2), mv = v + 8 * (w1 - 0.5);
        const prof = Math.exp(-((mv / 6.8) ** 2)); if (prof < 0.02) return 0;
        const q = fbm(u * 0.055 + 1.9 * w1, mv * 0.19, sd + 5, 4);
        return prof * sst(0.36, 0.76, q) * fu;
      };
      return raster(sbox(s.cx, s.cy, -ext, L + ext, 17), (X, Y, o) => {
        const u = X * s.cx + Y * s.cy, v = -X * s.cy + Y * s.cx;
        let rho = dens(u, v); if (rho < 0.01) return;
        rho *= (0.42 + 0.58 * sst(8, 19, Math.hypot(X, Y - LDY))) * (0.42 + 0.58 * sst(8, 19, Math.hypot(X - Bx, Y - By)));
        const sx = X + L2[0] * 3.4, sy = Y + L2[1] * 3.4, lt = Math.exp(-2.6 * dens(sx * s.cx + sy * s.cy, -sx * s.cy + sy * s.cx));
        const k = 0.2 + 0.8 * lt;
        o[0] = mix(0.3, 0.9, k); o[1] = mix(0.37, 0.95, k); o[2] = mix(0.52, 1, k); o[3] = Math.min(0.78, (1 - Math.exp(-2.3 * rho)) * 0.95);
      }, false, Math.max(1, U * 0.5));
    });
  }

  // ================= SNAIL TRAIL: a film of mucus =================
  // A wet film darkens what it covers (less diffuse scatter), its meniscus edges refract as fine dark lines and catch the
  // window on the lit side, and as it dries it goes silvery and iridescent: thin-film interference colours from its
  // varying thickness, in a lacy net, with sparkles. The film is a world-anchored texture on an SVG band, so it is
  // seamless round any bend; the band wanders and swells like a real trail.
  function snailTex(H) {
    const id = P + 'snail';
    if (!cache.has(id)) {
      const o = raster({ x: 0, y: 0, w: 48, h: 48 }, (X, Y, out) => {
        const th = 0.24 + 0.6 * fbm(X / 12, Y / 12, 41, 4, 4), lace = 1 - Math.abs(2 * fbm(X / 3, Y / 3, 43, 3, 16) - 1);
        const film = [0.65, 0.54, 0.46].map((lam) => Math.sin(TAU * 1.36 * th / lam) ** 2);
        const sil = 0.78 + 0.1 * vn(X * 4 / 3, Y * 4 / 3, 45, 64);
        const sparkle = h2(Math.floor(X * 2) % 96, Math.floor(Y * 2) % 96, 47) > 0.988 ? 1 : 0;
        const k = 0.55, I = sparkle ? 0.9 : 0.05 + 0.38 * lace ** 2.4 + 0.06 * th;
        out[0] = I * mix(sil * 0.96, film[0], k); out[1] = I * mix(sil, film[1], k); out[2] = I * mix(sil * 0.94, film[2], k); out[3] = 1;
      }, false, 3);
      cache.set(id, o);
      const pat = el('pattern', { id, patternUnits: 'userSpaceOnUse', width: 48, height: 48 }, H.defs || document.getElementById('mdefsIn'));
      el('image', { href: o.url, width: 48, height: 48, preserveAspectRatio: 'none' }, pat);
    }
    return id;
  }
  function snailTrail(g, pts, H, info) {
    const pid = snailTex(H), sd = hs('snail', ...(info && info.cells && info.cells.length ? info.cells.slice(0, 2) : [pts.length]));
    // wander: each hop bows a little and wobbles; then a Catmull-Rom curve, sampled every 1.4 units
    const r = rng(sd), K = [];
    pts.forEach((p, i) => { K.push(p); const q = pts[i + 1]; if (q) { const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; for (const f of [0.33, 0.66]) { const w = (r() - 0.5) * 5; K.push([p[0] + dx * f - dy / l * w, p[1] + dy * f + dx / l * w]); } } });
    const smp = [];
    for (let i = 0; i + 1 < K.length; i++) {
      const p0 = K[i - 1] || K[i], p1 = K[i], p2 = K[i + 1], p3 = K[i + 2] || p2, l = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), n = Math.max(2, Math.ceil(l / 1.4));
      for (let j = 0; j < n; j++) { const t = j / n, t2 = t * t, t3 = t2 * t;
        smp.push([0, 1].map((c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3))); }
    }
    smp.push(K[K.length - 1]);
    let sacc = 0; const L = [], Rr = [], LT = [];
    smp.forEach((p, i) => {
      const a = smp[Math.max(0, i - 1)], b = smp[Math.min(smp.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
      if (i) sacc += Math.hypot(p[0] - smp[i - 1][0], p[1] - smp[i - 1][1]);
      const end = Math.min(sst(0, 9, sacc), 1), w = (6.3 + 1.3 * (vn(sacc * 0.07, 0, sd % 999) - 0.5) * 2) * (0.55 + 0.45 * end);
      const wl = w * (1 + 0.12 * (vn(sacc * 0.21, 5, sd % 999) - 0.5)), wr = w * (1 + 0.12 * (vn(sacc * 0.21, 9, sd % 999) - 0.5));
      L.push([p[0] - nx * wl, p[1] - ny * wl]); Rr.push([p[0] + nx * wr, p[1] + ny * wr]);
      LT.push(nx * L2[0] + ny * L2[1]);
    });
    const tail = L.length;     // taper the far end too
    for (let i = 0; i < Math.min(6, tail); i++) { const k = (i + 1) / 7, j = tail - 1 - i, m = [(L[j][0] + Rr[j][0]) / 2, (L[j][1] + Rr[j][1]) / 2]; L[j] = [mix(m[0], L[j][0], k), mix(m[1], L[j][1], k)]; Rr[j] = [mix(m[0], Rr[j][0], k), mix(m[1], Rr[j][1], k)]; }
    const pl = (A) => A.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
    const body = pl(L) + pl(Rr.slice().reverse()).replace('M', 'L') + 'Z';
    el('path', { d: body, fill: '#d9e3cd', style: MUL, stroke: '#ccd8bf', 'stroke-width': 1.2, 'stroke-linejoin': 'round' }, g);   // wet: darker, a little green
    el('path', { d: body, fill: `url(#${pid})`, style: SCR }, g);
    el('path', { d: pl(L), fill: 'none', stroke: 'rgba(22,36,18,.36)', 'stroke-width': 0.55 }, g);
    el('path', { d: pl(Rr), fill: 'none', stroke: 'rgba(22,36,18,.36)', 'stroke-width': 0.55 }, g);
    // the meniscus on the lit side catches the window: broken glints, strongest where the edge faces the light
    let dl = '', dh = '';
    const runs = (side, sgn) => { let cur = '', cur2 = ''; side.forEach((p, i) => { const f = sgn * LT[i]; const q = [p[0] + (sgn > 0 ? -1 : 1) * 0, p[1]]; if (f < -0.25) { cur += (cur ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1); if (f < -0.7) cur2 += (cur2 ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1); else if (cur2) { dh += cur2; cur2 = ''; } } else { if (cur) { dl += cur; cur = ''; } if (cur2) { dh += cur2; cur2 = ''; } } }); dl += cur; dh += cur2; };
    const inset = (side, other, k) => side.map((p, i) => [mix(p[0], other[i][0], k), mix(p[1], other[i][1], k)]);
    runs(inset(L, Rr, 0.1), 1); runs(inset(Rr, L, 0.1), -1);
    if (dl) el('path', { d: dl, fill: 'none', stroke: '#fff', 'stroke-opacity': 0.55, 'stroke-width': 0.8, 'stroke-linecap': 'round', 'stroke-dasharray': '6 2.5 2 3 9 2 1.5 4' }, g);
    if (dh) el('path', { d: dh, fill: 'none', stroke: '#fff', 'stroke-opacity': 0.85, 'stroke-width': 0.6, 'stroke-linecap': 'round', 'stroke-dasharray': '3 4 1.2 6 5 3' }, g);
  }

  // ================= RAINBOW: a projected spectrum =================
  // White light dispersed into a band (as from a prism or a sun-catcher onto the table): the CIE 1931 colour of each
  // wavelength from 690 to 410 nm, gamut-mapped by adding white (so narrow yellow and cyan, broad red, green and blue,
  // dim violet), softened a little as the sun's disc smears it. The band follows the path round filleted bends, red on
  // the left. It is light on the board, so letters keep their ink.
  let SPEC = null;
  function spectrum() {
    if (SPEC) return SPEC;
    const gss = (l, m, s1, s2) => { const t = (l - m) / (l < m ? s1 : s2); return Math.exp(-0.5 * t * t); };
    const enc = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
    SPEC = [];
    for (let i = 0; i <= 40; i++) {
      const l = 690 - i * 7;
      const X = 1.056 * gss(l, 599.8, 37.9, 31) + 0.362 * gss(l, 442, 16, 26.7) - 0.065 * gss(l, 501.1, 20.4, 26.2);
      const Y = 0.821 * gss(l, 568.8, 46.9, 40.5) + 0.286 * gss(l, 530.9, 16.3, 31.1);
      const Z = 1.217 * gss(l, 437, 11.8, 36) + 0.681 * gss(l, 459, 26, 13.8);
      let c = [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z];
      const m = Math.min(0, ...c); c = c.map((x) => x - m);
      const mx = Math.max(...c) || 1, br = Math.min(1, (Y / 0.9) ** 0.3 * 1.05);
      c = c.map((x) => cl01(enc(cl01(x / mx * br)) * 0.86 + 0.14 * br));
      SPEC.push(c);
    }
    return SPEC;
  }
  // a path through the points with each bend filleted at radius rho, offset by v (right of travel), as an SVG path
  function filletD(pts, rho, v, e0, e1) {
    const S = segsOf(pts); if (!S.length) return '';
    const P0 = [S[0].ax - S[0].cx * e0, S[0].ay - S[0].cy * e0], f = (x, y) => x.toFixed(2) + ' ' + y.toFixed(2);
    let d = 'M' + f(P0[0] - S[0].cy * v, P0[1] + S[0].cx * v);
    for (let i = 1; i < S.length; i++) {
      const a = S[i - 1], b = S[i], tr = trimOfR(a, b, rho), bx = a.bx, by = a.by;
      if (!tr) { d += 'L' + f(bx - a.cy * v, by + a.cx * v); continue; }
      const cr = a.cx * b.cy - a.cy * b.cx, sg = cr >= 0 ? 1 : -1, T1 = [bx - a.cx * tr, by - a.cy * tr], T2 = [bx + b.cx * tr, by + b.cy * tr];
      const C = [T1[0] + rho * sg * -a.cy, T1[1] + rho * sg * a.cx], rr = rho - sg * v, k = rr / rho;
      d += 'L' + f(T1[0] - a.cy * v, T1[1] + a.cx * v) + `A${rr.toFixed(2)} ${rr.toFixed(2)} 0 0 ${sg > 0 ? 1 : 0} ` + f(C[0] + (T2[0] - C[0]) * k, C[1] + (T2[1] - C[1]) * k);
    }
    const z = S[S.length - 1];
    return d + 'L' + f(z.bx + z.cx * e1 - z.cy * v, z.by + z.cy * e1 + z.cx * v);
  }
  const trimOfR = (a, b, rho) => { const c = Math.max(-1, Math.min(1, a.cx * b.cx + a.cy * b.cy)), th = Math.acos(c); return th < 0.02 ? 0 : rho * Math.tan(th / 2); };
  function rainbowTrail(g, pts, H) {
    const SP = spectrum(), N = 20, hw = 5.8, Lg = lights(g, pts, H), gm = el('g', { style: MUL }, Lg.m), gd = Lg.d, wdt = (2 * hw) / N + 0.35;
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N, v = -hw + t * 2 * hw, c = SP[Math.round(t * (SP.length - 1))];
      const I = 1.3 * sst(0, 0.12, t) * sst(1, 0.86, t) * (0.9 + 0.1 * Math.cos(t * 9));
      const o = [0, 0, 0, 0], o2 = [0, 0, 0, 0]; lightPx(o, o2, I, c, 0.7, 0.85);
      const d = filletD(pts, 15, v, 7, 7), col = (q) => `rgb(${(q[0] * 255) | 0},${(q[1] * 255) | 0},${(q[2] * 255) | 0})`;
      el('path', { d, fill: 'none', stroke: col(o), 'stroke-width': wdt.toFixed(2) }, gm);
      el('path', { d, fill: 'none', stroke: col(o2), 'stroke-width': wdt.toFixed(2) }, gd);
    }
  }

  // ---------- calm motion ----------
  const anim = (e, values, dur) => el('animate', { attributeName: 'opacity', values, dur: dur + 's', repeatCount: 'indefinite', calcMode: 'spline', keyTimes: values.split(';').map((_, i, a) => (i / (a.length - 1)).toFixed(3)).join(';'), keySplines: values.split(';').slice(1).map(() => '.45 0 .55 1').join(';') }, e);

  // ---------- the items ----------
  const items = {
    ink: { trail: { trail(g, pts, H, info) { const S = segsOf(pts); S.forEach((s, k) => img(g, inkPiece(s, vrOf(info, s.i, 3), k === S.length - 1 ? 1 : 0), s.ax, s.ay)); } } },
    pencil: { trail: { trail(g, pts, H, info) { for (const s of segsOf(pts)) img(g, pencilPiece(s, vrOf(info, s.i, 3)), s.ax, s.ay); } } },
    neon: { trail: { trail(g, pts, H, info) {
      const Lg = lights(g, pts, H);
      for (const s of segsOf(pts)) lit(Lg, neonPiece(s, vrOf(info, s.i, 3)), s.ax, s.ay);
    } } },
    pearls: { trail: { trail(g, pts, H, info) {
      const S = segsOf(pts); if (!S.length) return;
      const silk = el('g', {}, g), id = tuck(g, info, 1.3); if (id) silk.setAttribute('mask', `url(#${id})`);
      // the silk runs on from strand to strand, sagging a little through each picked tile, under its letter
      const ends = S.map((s) => { const a = gapS(s.cy, 16.5, false), b = s.L - gapS(s.cy, 16.5, true), n = Math.max(1, Math.floor((b - a + PEARL_K) / (PEARL_D + PEARL_K))), tot = n * PEARL_D + (n - 1) * PEARL_K, st = a + (b - a - tot) / 2;
        return [[s.ax + s.cx * (st + 1), s.ay + s.cy * (st + 1)], [s.ax + s.cx * (st + tot - 1), s.ay + s.cy * (st + tot - 1)]]; });
      let d = `M${pts[0][0]} ${pts[0][1]}L${ends[0][0][0].toFixed(1)} ${ends[0][0][1].toFixed(1)}`;
      for (let i = 1; i < S.length; i++) { const a = ends[i - 1][1], b = ends[i][0], v = [S[i].ax, S[i].ay], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], c = [mix(m[0], v[0], 0.8), mix(m[1], v[1], 0.8) + 1.2];
        d += `M${a[0].toFixed(1)} ${a[1].toFixed(1)}Q${c[0].toFixed(1)} ${c[1].toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`; }
      const z = ends[ends.length - 1][1], q = pts[pts.length - 1]; d += `M${z[0].toFixed(1)} ${z[1].toFixed(1)}L${q[0]} ${q[1]}`;
      el('path', { d, fill: 'none', stroke: 'rgba(10,8,12,.28)', 'stroke-width': 1.1, transform: 'translate(.7 1.1)', 'stroke-linecap': 'round' }, silk);
      el('path', { d, fill: 'none', stroke: '#d9cfbb', 'stroke-width': 0.85, 'stroke-linecap': 'round' }, silk);
      el('path', { d, fill: 'none', stroke: '#fbf6ea', 'stroke-width': 0.35, 'stroke-linecap': 'round', transform: 'translate(-.15 -.2)' }, silk);
      for (const s of S) img(g, pearlPiece(s, vrOf(info, s.i, 3)), s.ax, s.ay);
    } } },
    snail: { trail: { trail(g, pts, H, info) { snailTrail(g, pts, H, info); } } },
    laser: { trail: { trail(g, pts, H, info) {
      const S = segsOf(pts), Lg = lights(g, pts, H); for (const s of S) lit(Lg, laserSeg(s), s.ax, s.ay);
      const [x, y] = pts[pts.length - 1], still = H.still();
      const bl = laserDot(5, 1), bd = img(Lg.s, bl, x, y);
      anim(bd, still ? '.85;1;.85' : '.7;1;.7', still ? 6 : 3.4);
      lit(Lg, laserDot(11, 0), x, y);
      if (!still) { const d2 = laserDot(23, 0), e = img(Lg.d, d2, x, y, d2.url2, { opacity: 0 }); anim(e, '0;.8;0', 2.2); }   // the speckle shimmers as the hand trembles
    } } },
    comet: { trail: { trail(g, pts, H, info) {
      const S = segsOf(pts), n = S.length;
      const Lg = lights(g, pts, H);
      S.forEach((s, j) => { const k = n - 1 - j; lit(Lg, cometSeg(s, Math.min(k, 4), k === 0 ? 1 : 0), s.ax, s.ay); });
      const [x, y] = pts[pts.length - 1]; lit(Lg, cometIon(), x, y); lit(Lg, cometHead(), x, y);
      img(Lg.s, cometGlow(), x, y);
    } } },
    ghost: { trail: { trail(g, pts, H, info) {
      const S = segsOf(pts), still = H.still(), g0 = el('g', {}, g), g1 = el('g', { opacity: 0 }, g);
      for (const s of S) { const vr = vrOf(info, s.i, 3); img(g0, ghostPiece(s, vr, 0), s.ax, s.ay); img(g1, ghostPiece(s, vr, 1), s.ax, s.ay); }
      anim(g0, still ? '1;.8;1' : '1;.45;1', still ? 16 : 9); anim(g1, still ? '0;.35;0' : '0;.75;0', still ? 16 : 9);
    } } },
    thread: { trail: { trail(g, pts, H, info) {
      const S = segsOf(pts); if (!S.length) return;
      const tg = el('g', {}, g), id = tuck(g, info, 1.1); if (id) tg.setAttribute('mask', `url(#${id})`);
      const tr = S.map((s, i) => (i ? trimOf(S[i - 1], s) : 0)).concat([0]);
      S.forEach((s, i) => img(tg, threadStraight(s, tr[i], tr[i + 1], i === 0 ? 1 : 0, i === S.length - 1 ? 2 : 0), s.ax, s.ay));
      for (let i = 1; i < S.length; i++) if (tr[i]) img(tg, threadArc(S[i - 1], S[i]), S[i].ax, S[i].ay);
    } } },
    rainbow: { trail: { trail(g, pts, H) { rainbowTrail(g, pts, H); } } },
  };

  // ---------- panel previews: three tiles of a board with the trail across them ----------
  const PVT = [[-43.3, 75, '#f4b740', 'T', '#1d1c1a'], [0, 0, '#fff6dc', 'R', '#1d1c1a'], [86.6, 0, '#5f72c9', 'A', '#fff'], [-86.6, 0, '#4fae9f', '', ''], [43.3, -75, '#e8553f', '', ''], [-43.3, -75, '#8cc48a', '', ''], [43.3, 75, '#e98bb0', '', '']];
  function previewOf(id, H) {
    if (PV[id]) return PV[id];
    const keep = U; U = 1.3;
    try {
      const svg = el('svg', { viewBox: '-36 -38 136 100', xmlns: NSV }), tl = el('g', {}, svg);
      const hex = (x, y, r) => Array.from({ length: 6 }, (_, i) => { const a = PI / 180 * (60 * i - 30); return (x + r * Math.cos(a)).toFixed(1) + ',' + (y + r * Math.sin(a)).toFixed(1); }).join(' ');
      const letters = el('g', { 'font-family': 'Fredoka, system-ui, sans-serif', 'font-weight': 600, 'font-size': 34, 'text-anchor': 'middle', 'dominant-baseline': 'central' });
      for (const [x, y, c, ch, ink] of PVT) { el('polygon', { points: hex(x, y, 47), fill: c }, tl); if (ch) { const t = el('text', { x, y: y - 4, fill: ink }, letters); t.textContent = ch; } }
      const tuckd = id === 'thread' || id === 'pearls';
      if (!tuckd) svg.append(letters);
      items[id].trail.trail(el('g', {}, svg), PVT.slice(0, 3).map((p) => [p[0], p[1]]), H, { cells: [] });
      if (tuckd) svg.append(letters);
      PV[id] = svg.outerHTML;
    } finally { U = keep; }
    return PV[id];
  }
  for (const id in items) items[id].preview = (H) => previewOf(id, H);

  return {
    k: 'trail',
    build(H) { this.ready = true; },
    items,
  };
})());
