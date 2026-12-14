// Sketchbook: a wire-bound cartridge sketchbook. HB construction lines left in, coloured pencil laid in loose over
// them, 2B block capitals on a patch lifted with a kneaded eraser, 6B walls, a trail circled letter to letter.
// Ported from mockups/media/graphite.html (approved). Follows media-src/CONTRACT.md.
defMedium((() => {
  const ID = 'graphite', P = 'm-graphite-';
  const GRAPHITE = '#2e2f34', PAPER = '#f2eee4', NOTE = '#55565c';
  const f1 = (v) => Math.round(v * 10) / 10;
  const PT = (p) => f1(p[0]) + ' ' + f1(p[1]);
  // a seeded random of our own (same xorshift as the game's H.rng), so previews work before build()
  const rng = (seed) => { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e6) / 1e6; }; };
  const hash = (...a) => { let h = 2166136261; for (const v of a) { const s = String(v); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); } return h >>> 0; };
  const at = (x, y, k) => rng(hash(ID, Math.round(x * 10), Math.round(y * 10), k));   // per position: stable across redraws, counts and puzzles
  const hexXY = (cx, cy, r) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 180 * (60 * i - 30); return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  const hexStr = (cx, cy, r) => hexXY(cx, cy, r).map((p) => f1(p[0]) + ',' + f1(p[1])).join(' ');
  const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const rgb2hex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const lumOf = (hex) => { const v = hex2rgb(hex).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return v[0] * 0.2126 + v[1] * 0.7152 + v[2] * 0.0722; };
  const mix = (a, b, t) => rgb2hex(hex2rgb(a).map((v, i) => v + (hex2rgb(b)[i] - v) * t));
  let normCtx = null;
  const norm = (c) => {   // any CSS colour -> #rrggbb
    c = String(c || '#888888').trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(c)) return c;
    if (/^#[0-9a-f]{3}$/.test(c)) return '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
    if (!normCtx) normCtx = document.createElement('canvas').getContext('2d');
    normCtx.fillStyle = '#888888'; normCtx.fillStyle = c; const s = normCtx.fillStyle;
    if (s[0] === '#') return s; const m = s.match(/[\d.]+/g); return m ? rgb2hex(m.slice(0, 3).map(Number)) : '#888888';
  };

  // ---------- marks (straight from the preview) ----------
  // hatch strokes clipped to a pointy-top hex (centre cx,cy radius r), at angle ang, spacing sp
  function hatch(cx, cy, r, ang, sp, rnd, o = {}) {
    const { over = 2.2, bow = 1.1, from = -1, to = 1, jit = .28, short = 0, hook = 0 } = o;
    const u = [Math.cos(ang), Math.sin(ang)], n = [-u[1], u[0]], V = hexXY(cx, cy, r);
    let d = '';
    for (let off = -r + sp * rnd(); off < r; off += sp * (1 + (rnd() - .5) * 2 * jit)) {
      if (off / r < from || off / r > to) continue;
      const bx = cx + n[0] * off, by = cy + n[1] * off; let t0 = -1e9, t1 = 1e9;
      for (let i = 0; i < 6; i++) {
        const a = V[i], b = V[(i + 1) % 6]; let m = [b[1] - a[1], a[0] - b[0]];
        if (m[0] * (cx - a[0]) + m[1] * (cy - a[1]) > 0) m = [-m[0], -m[1]];
        const k = m[0] * u[0] + m[1] * u[1], h = m[0] * (bx - a[0]) + m[1] * (by - a[1]);
        if (Math.abs(k) < 1e-9) { if (h > 0) { t0 = 1; t1 = 0; } continue; }
        const tt = -h / k; if (k > 0) t1 = Math.min(t1, tt); else t0 = Math.max(t0, tt);
      }
      if (t1 - t0 < 3) continue;
      t0 -= (rnd() - .4) * over * 2; t1 += (rnd() - .4) * over * 2;
      if (short && rnd() < short) { const cut = (t1 - t0) * (.25 + rnd() * .4); if (rnd() < .5) t0 += cut; else t1 -= cut; }
      const p0 = [bx + u[0] * t0, by + u[1] * t0], p1 = [bx + u[0] * t1, by + u[1] * t1];
      const b2 = (rnd() - .5) * 2 * bow, c = [(p0[0] + p1[0]) / 2 + n[0] * b2, (p0[1] + p1[1]) / 2 + n[1] * b2];
      d += `M${PT(p0)}Q${PT(c)} ${PT(p1)}`;
      if (hook && rnd() < hook) d += `l${f1(-u[0] * 2.5 + n[0] * 2.2)} ${f1(-u[1] * 2.5 + n[1] * 2.2)}`;   // the flick where the pencil turns back
    }
    return d;
  }
  // light construction lines: each hex edge ruled separately, overshooting its corners (Charlie's A+ outline)
  function construct(cx, cy, r, rnd, over = [3, 9]) {
    const V = hexXY(cx, cy, r); let d = '';
    for (let i = 0; i < 6; i++) {
      const a = V[i], b = V[(i + 1) % 6], ux = (b[0] - a[0]) / r, uy = (b[1] - a[1]) / r;
      const e0 = over[0] + rnd() * (over[1] - over[0]), e1 = over[0] + rnd() * (over[1] - over[0]), j = () => (rnd() - .5) * 1.1;
      d += `M${PT([a[0] - ux * e0 + j(), a[1] - uy * e0 + j()])}L${PT([b[0] + ux * e1 + j(), b[1] + uy * e1 + j()])}`;
    }
    return d;
  }
  // a run of connected points drawn as ONE pencil stroke, bends and all, with a little overshoot at the free ends
  function run(pts, rnd, j, over, bow) {
    const q = pts.map((p) => [p[0] + (rnd() - .5) * 2 * j, p[1] + (rnd() - .5) * 2 * j]), n = q.length;
    const ext = (p, o, l) => { const L = Math.hypot(p[0] - o[0], p[1] - o[1]) || 1; return [p[0] + (p[0] - o[0]) / L * l, p[1] + (p[1] - o[1]) / L * l]; };
    q[0] = ext(q[0], q[1], over * (.2 + rnd())); q[n - 1] = ext(q[n - 1], q[n - 2], over * (.2 + rnd()));
    let d = `M${PT(q[0])}`;
    for (let i = 1; i < n; i++) { const a = q[i - 1], b = q[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L, bw = (rnd() - .5) * 2 * bow; d += `Q${PT([(a[0] + b[0]) / 2 + nx * bw, (a[1] + b[1]) / 2 + ny * bw])} ${PT(b)}`; }
    return d;
  }
  function smooth(pts) {
    let d = `M${PT(pts[0])}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      d += `C${PT([p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6])} ${PT([p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6])} ${PT(p2)}`;
    }
    return d;
  }
  // the letter circled twice in one quick loop (selected tile, and every letter of the trail)
  const circles = new Map();
  function circleD(x, y) {
    const key = Math.round(x * 10) + ',' + Math.round(y * 10); let d = circles.get(key); if (d) return d;
    const rnd = at(x, y, 'circle'), cx = x, cy = y - 5, pts = [];
    const st = rnd() * 6.28, rx = 22 + rnd() * 2, ry = 21 + rnd() * 1.5, tilt = (rnd() - .5) * .5;
    for (let i = 0; i <= 32; i++) { const a = st + i / 27 * 6.283, w = 1 + (i / 32) * .12; const ex = Math.cos(a) * rx * w, ey = Math.sin(a) * ry * w; pts.push([cx + ex * Math.cos(tilt) - ey * Math.sin(tilt), cy + ex * Math.sin(tilt) + ey * Math.cos(tilt)]); }
    d = smooth(pts); if (circles.size > 600) circles.clear(); circles.set(key, d); return d;
  }
  function drawCircle(g, x, y, H) {
    const d = circleD(x, y);
    g.append(H.mk('path', { d, fill: 'none', stroke: `url(#${P}lift)`, 'stroke-width': 7, opacity: .9, 'stroke-linecap': 'round' }));
    g.append(H.mk('path', { d, fill: 'none', stroke: GRAPHITE, 'stroke-width': 2.1, 'stroke-linecap': 'round', opacity: .9 }));
  }
  // eraser ghost: the first go at the grid, ruled a little off and rubbed out; one edge per tile (half the tiles) survives
  function ghostD(x, y) {
    const rnd = at(x, y, 'ghost'); if (rnd() < .5) return '';
    const V = hexXY(x - 7, y + 5, 47), i = Math.floor(rnd() * 6), a = V[i], b = V[(i + 1) % 6];
    return `M${PT(a)}L${PT([a[0] + (b[0] - a[0]) * (.5 + rnd() * .6), a[1] + (b[1] - a[1]) * (.5 + rnd() * .6)])}`;
  }
  function drawGhost(g, d, H) {
    if (!d) return;
    g.append(H.mk('path', { d, fill: 'none', stroke: `url(#${P}lift)`, 'stroke-width': 6, opacity: .8, 'stroke-linecap': 'round' }));
    g.append(H.mk('path', { d, fill: 'none', stroke: '#686a70', 'stroke-width': .8, opacity: .45, 'stroke-linecap': 'round', 'stroke-dasharray': '9 3 14 4 6 5' }));
  }

  // ---------- textures (built once in build(); per-fill coloured pencil on a cache miss) ----------
  const TEX = {}, N = 256, U = 80;   // a 256 px grain tile spans 80 board units
  function toothField(n, seed) {   // tileable multi-octave value noise: the tooth of the cartridge paper
    const r = rng(seed), out = new Float32Array(n * n);
    const oct = [[n / 4, .07], [n / 16, .16], [n / 40, .42], [n / 80, .34]];
    for (const [cell, w] of oct) {
      const G = Math.max(2, Math.round(n / cell)), g = Array.from({ length: G * G }, r);
      for (let y = 0; y < n; y++) {
        const gy = y / n * G, y0 = Math.floor(gy), fy = gy - y0, sy = fy * fy * (3 - 2 * fy), r0 = (y0 % G) * G, r1 = ((y0 + 1) % G) * G;
        for (let x = 0; x < n; x++) {
          const gx = x / n * G, x0 = Math.floor(gx), fx = gx - x0, sx = fx * fx * (3 - 2 * fx), xa = x0 % G, xb = (x0 + 1) % G;
          out[y * n + x] += w * ((g[r0 + xa] * (1 - sx) + g[r0 + xb] * sx) * (1 - sy) + (g[r1 + xa] * (1 - sx) + g[r1 + xb] * sx) * sy);
        }
      }
    }
    for (let i = 0; i < n * n; i++) out[i] += .16 * r();
    let m = 0, s = 0; for (const v of out) m += v; m /= out.length; for (const v of out) s += (v - m) ** 2; s = Math.sqrt(s / out.length);
    for (let i = 0; i < out.length; i++) out[i] = (out[i] - m) / s;
    return out;
  }
  // pigment (or graphite) sits on the peaks of the tooth; the valleys stay paper. Colour-free part, computed once per pressure.
  function pressure(cover, sharp, dark, seed) {
    const z = TEX.tooth, r = rng(seed), A = new Uint8ClampedArray(N * N), K = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) { A[i] = 255 / (1 + Math.exp(-(z[i] + cover) * sharp)); K[i] = 1 - dark * (z[i] > 1.1 ? (z[i] - 1.1) * .5 : 0) + (r() - .5) * .08; }
    return { A, K };
  }
  function paintCanvas(pr, hex) {
    const cv = TEX.cv, cx = cv.getContext('2d'), im = cx.createImageData(N, N), d = im.data, [R, G, B] = hex2rgb(hex), { A, K } = pr;
    for (let i = 0, j = 0; i < N * N; i++, j += 4) { const k = K[i]; d[j] = R * k; d[j + 1] = G * k; d[j + 2] = B * k; d[j + 3] = A[i]; }
    cx.putImageData(im, 0, 0); return cv;
  }
  const paint = (pr, hex) => paintCanvas(pr, hex).toDataURL();
  // a cache miss mid-game: the pattern goes in at once as plain colour, and the grain is encoded off the main thread and swapped in
  function paintLater(pr, hex, id) {
    const cv = paintCanvas(pr, hex);
    if (!cv.toBlob || typeof FileReader === 'undefined') return pat(id, cv.toDataURL());
    cv.toBlob((b) => { const fr = new FileReader(); fr.onload = () => { const pt = TEX.defs.querySelector('#' + P + id); if (!pt) return; pt.querySelector('image').setAttribute('href', fr.result); const ph = pt.querySelector('rect'); if (ph) ph.remove(); }; if (b) fr.readAsDataURL(b); }, 'image/png');
    return `<pattern id="${P}${id}" patternUnits="userSpaceOnUse" width="${U}" height="${U}"><rect width="${U}" height="${U}" fill="${hex}" fill-opacity=".8"/><image width="${U}" height="${U}" preserveAspectRatio="none"/></pattern>`;
  }
  function paperURL(base, n, seed, relief, tone) {   // the paper itself, lit from the top left so the tooth throws tiny shadows
    const z = toothField(n, seed), cv = document.createElement('canvas'); cv.width = cv.height = n;
    const cx = cv.getContext('2d'), im = cx.createImageData(n, n), [R, G, B] = hex2rgb(base), r = rng(seed + 1);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, dx = z[y * n + (x + 1) % n] - z[y * n + (x + n - 1) % n], dy = z[((y + 1) % n) * n + x] - z[((y + n - 1) % n) * n + x];
      const k = 1 + relief * (dx * .7 + dy * .7) + tone * z[i] + (r() - .5) * .012;
      im.data[i * 4] = R * k; im.data[i * 4 + 1] = G * k; im.data[i * 4 + 2] = B * k * .995; im.data[i * 4 + 3] = 255;
    }
    cx.putImageData(im, 0, 0); return cv.toDataURL();
  }
  function streakCanvas() {   // graphite dragged by the side of the hand: grey streaks running one way, broken by the tooth
    const cv = document.createElement('canvas'); cv.width = cv.height = N;
    const cx = cv.getContext('2d'), im = cx.createImageData(N, N), r = rng(31), z = TEX.tooth, G = 120, row = Array.from({ length: G * 8 }, r);
    const s = (t) => t * t * (3 - 2 * t), v = (a, b) => row[(a % G) * 8 + (b % 3)];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const gy = y / N * G, y0 = Math.floor(gy), fy = gy - y0, gx = x / N * 3, x0 = Math.floor(gx), fx = gx - x0;
      const n = (v(y0, x0) * (1 - s(fx)) + v(y0, x0 + 1) * s(fx)) * (1 - s(fy)) + (v(y0 + 1, x0) * (1 - s(fx)) + v(y0 + 1, x0 + 1) * s(fx)) * s(fy);
      const band = .55 + .45 * Math.sin(y / N * 6.283 * 2 + 1.3);
      const a = Math.max(0, Math.min(1, (n - .2) * 1.1)) * band * .8 * (1 / (1 + Math.exp(-(z[y * N + x] + .6) * 1.6)));
      const i = (y * N + x) * 4; im.data[i] = 92; im.data[i + 1] = 94; im.data[i + 2] = 100; im.data[i + 3] = a * 255;
    }
    cx.putImageData(im, 0, 0); return cv;
  }
  const pat = (id, url, u = U, extra = '') => `<pattern id="${P}${id}" patternUnits="userSpaceOnUse" width="${u}" height="${u}"${extra}><image href="${url}" width="${u}" height="${u}" preserveAspectRatio="none"/></pattern>`;
  // coloured pencil in any fill: three pressures. Cached by fill colour; a miss adds three patterns to the shared defs, once.
  const pens = new Map();
  function pen(fill) {
    const key = norm(fill); let p = pens.get(key); if (p) return p;
    let c = key; const L = lumOf(c);
    if (L > .62) c = mix(c, '#7d8087', Math.min(.5, (L - .62) / .38 * .5));   // white or pale pencil on cream barely shows: let it catch a little graphite
    const id = key.slice(1);
    if (TEX.ready) {
      const mkp = TEX.sync ? (pr, hx, pid) => pat(pid, paint(pr, hx)) : paintLater;   // build() encodes its own ramp now; misses later go async
      TEX.defs.insertAdjacentHTML('beforeend', mkp(TEX.pN, c, 'cp' + id) + mkp(TEX.pD, mix(c, '#000000', .14), 'cpd' + id) + mkp(TEX.pB, c, 'cpb' + id));
      p = { n: `url(#${P}cp${id})`, d: `url(#${P}cpd${id})`, b: `url(#${P}cpb${id})`, L };
    } else p = { n: c, d: c, b: c, L };   // only if something draws before build(): plain colour
    pens.set(key, p); return p;
  }

  // ---------- canvas dressing for the page (thumbprint, palm smear) ----------
  function thumbprint() {
    const S = 2, W = 96, Hh = 118, cv = document.createElement('canvas'); cv.width = W * S; cv.height = Hh * S;
    const x = cv.getContext('2d'), tr = rng(808); x.scale(S, S); x.translate(W / 2, Hh / 2); x.rotate(-24 * Math.PI / 180); x.scale(1.3, 1.3);
    const wob = (v, k) => v + Math.sin(v * .3 + k) * .8; let td = '';
    for (let k = 0; k < 7; k++) {   // the loop: nested U-turns around the core
      const r = 2.5 + k * 2.3, L = 10 + k * 2.6; let pts = [];
      for (let i = 0; i <= 24; i++) { const a = Math.PI + i / 24 * Math.PI; pts.push([Math.cos(a) * r * 1.1, Math.sin(a) * r - 2]); }
      pts = [[-r * 1.1 - k * .9, L], ...pts, [r * 1.1 + k * .6, L * .55]];
      td += smooth(pts.map(([px, py]) => [wob(px, k), py]));
    }
    for (let k = 0; k < 9; k++) {   // the arches that sweep round it
      const h = 19 + k * 2.4, w = 20 + k * 2.6; const pts = [];
      for (let i = 0; i <= 20; i++) { const u = -1 + i / 10; pts.push([u * w * 1.05, -h * Math.cos(u * Math.PI / 2.4) + (k * .8) + u * 3]); }
      td += smooth(pts.map(([px, py]) => [px, wob(py, k)]));
    }
    x.globalAlpha = .35 * .55; x.fillStyle = '#6c6e74'; x.beginPath(); x.ellipse(0, -4, 27, 36, 0, 0, 6.283); x.fill();
    x.globalAlpha = .85 * .55; x.strokeStyle = '#2d2e33'; x.lineWidth = 1.35; x.lineCap = 'round'; x.setLineDash([14, 1.5, 22, 2, 9, 1.2]); x.stroke(new Path2D(td));
    // the press fades out at the edge of the thumb, and the graphite only takes on the peaks of the tooth
    x.globalAlpha = 1; x.setLineDash([]); x.globalCompositeOperation = 'destination-in';
    x.save(); x.translate(0, -4); x.scale(1, 36 / 27); const g = x.createRadialGradient(0, .45 * 0 - 2, 0, 0, 0, 27);
    [[0, 1], [.6, .9], [.85, .35], [1, 0]].forEach(([o, a]) => g.addColorStop(o, `rgba(0,0,0,${a})`)); x.fillStyle = g; x.fillRect(-40, -40, 80, 80); x.restore();
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = x.createPattern(TEX.grainCv, 'repeat'); x.fillRect(0, 0, cv.width, cv.height);
    return { url: cv.toDataURL(), w: W, h: Hh, r: tr };
  }
  function palmSmear() {
    const S = 2, W = 300, Hh = 80, cv = document.createElement('canvas'); cv.width = W * S; cv.height = Hh * S;
    const x = cv.getContext('2d'); x.scale(S, S); x.translate(-450, -700);
    const sp = x.createPattern(TEX.streakCv, 'repeat'); sp.setTransform(new DOMMatrix().rotate(28).scale(160 / N));
    x.filter = 'blur(1.3px)'; x.globalAlpha = .6; x.fillStyle = sp;
    x.fill(new Path2D('M470 742C520 722 610 716 700 712C722 714 736 724 732 738C700 752 610 764 520 770C486 770 462 756 470 742Z'));
    x.globalAlpha = .25; x.strokeStyle = '#6c6e74'; x.lineWidth = 5; x.lineCap = 'round'; x.stroke(new Path2D('M500 748C560 738 640 732 700 730'));
    return { url: cv.toDataURL(), w: W, h: Hh };
  }
  const svgURL = (w, h, body, extra = '') => `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"${extra}>${body}</svg>`)}")`;
  // the wire coil, the pencil tucked through it, the HB frame ruled round the page: all vector, sized to any tray
  const COIL = 40, PITCH = 17;   // px: the strip at the page's right edge (the gutter of the open book), one wire loop per PITCH
  function trayArt() {
    const A = {};
    const wire = `<defs><linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9ccd2"/><stop offset=".35" stop-color="#f4f5f7"/><stop offset=".6" stop-color="#8a8e96"/><stop offset="1" stop-color="#4a4d54"/></linearGradient></defs>`;
    const y = 11, loop = `M6.5 ${y + 1.8}C7.3 ${y - 10} 32.7 ${y - 10} 33.5 ${y + 1.8}`;
    A.coil = svgURL(COIL, PITCH, wire + `<ellipse cx="6.5" cy="${y}" rx="2.7" ry="2.3" fill="#3a352c" fill-opacity=".75"/><ellipse cx="33.5" cy="${y}" rx="2.7" ry="2.3" fill="#3a352c" fill-opacity=".75"/>`
      + `<path d="${loop}" fill="none" stroke="rgba(40,30,20,.25)" stroke-width="2.6" transform="translate(1.2 2)"/><path d="${loop}" fill="none" stroke="url(#w)" stroke-width="2.1" stroke-linecap="round"/>`);
    // a 2B pencil, about 10 px across: barrel (stretches with the page), knife-cut tip, ferrule and worn eraser, the stamp
    const bw = 10.5;
    A.barrel = svgURL(14, 100, `<defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="0">${[[0, '#1d3b2c'], [.32, '#2f5b44'], [.36, '#4a7a5f'], [.62, '#2c5440'], [.66, '#203f30'], [1, '#14281d']].map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient></defs><rect x="2.6" y="0" width="${bw}" height="100" fill="rgba(20,15,8,.28)"/><rect x="0" y="0" width="${bw}" height="100" fill="url(#b)"/>`, ' preserveAspectRatio="none"');
    const h = bw / 2;
    A.tip = svgURL(14, 27, `<path d="M0 0L${h - 1.9} 19.2L${h + 1.9} 19.2L${bw} 0l-1.6 2l-2 -1.6l-1.6 2.4l-2 -2.4l-1.6 2l-2 -2Z" fill="#dcb98a"/><path d="M2.4 2.4L${h - 1.1} 18.4M${h + 1.6} 3.2L${h + .8} 18.4" stroke="#b68e5e" stroke-width=".8"/><path d="M${h - 1.9} 19.2L${h} 26.4L${h + 1.9} 19.2Z" fill="#3a3b40"/><path d="M${h - .5} 20L${h - .1} 24.8" stroke="#8a8d95" stroke-width=".6"/>`);
    A.top = svgURL(14, 18, `<path d="M.4 7L.8 .6Q${h} -1.4 ${bw - 1.2} 1.4L${bw - .4} 7Z" fill="#d98f86"/><rect x="-.4" y="6.8" width="${bw + .8}" height="11.2" fill="#b5a46a"/>${[0, 1, 2, 3].map((i) => `<rect x="-.4" y="${8.4 + i * 2.7}" width="${bw + .8}" height=".8" fill="#7f7144"/>`).join('')}`);
    A.stamp = svgURL(14, 70, `<text x="0" y="0" transform="translate(${h - 2.4} 2) rotate(90)" font-family="Kalam,'Comic Sans MS','Chalkboard SE',sans-serif" font-weight="700" font-size="6.4" letter-spacing="1.2" fill="#c9b98a">GRAPHITE · 2B</text>`);
    A.bw = bw;
    // the frame ruled in HB round the drawing, corners overshooting (fixed stroke width at any size)
    const r = rng(77), j = () => (r() - .5) * 3, line = (x1, y1, x2, y2) => `<path vector-effect="non-scaling-stroke" d="M${f1(x1 + j())} ${f1(y1 + j())}L${f1(x2 + j())} ${f1(y2 + j())}"/>`;
    A.frame = svgURL(700, 640, `<g fill="none" stroke="#5a5c62" stroke-width="1.1" stroke-linecap="round" stroke-opacity=".5">${line(4, 14, 696, 12)}${line(2, 628, 694, 630)}${line(14, 2, 12, 638)}${line(686, 4, 689, 636)}</g><g fill="none" stroke="#5a5c62" stroke-width=".7" stroke-opacity=".28">${line(-8, 22, 704, 21)}${line(22, -8, 21, 648)}</g>`, ' preserveAspectRatio="none"');
    return A;
  }

  // is the board sitting on our own page? (the finish then draws straight onto it; on anyone else's tray it brings a paper card)
  const onPage = () => !!document.querySelector(`#board .${P}page`);
  const trayIsLight = () => { const t = document.querySelector('.tray'); return !!(t && t.classList.contains('lighttray')); };

  // ---------- per-position geometry caches (fill-free, so a count change only swaps patterns) ----------
  const tiles = new Map();
  function tileGeo(x, y, card) {
    const key = Math.round(x * 10) + ',' + Math.round(y * 10) + (card ? 'c' : ''); let G = tiles.get(key); if (G) return G;
    const rnd = at(x, y, 'tile');
    // the colour is laid in quickly and a little off the drawing: shifted, sometimes past the outline, sometimes short of it
    const sh = card ? 4 : 7, ox = x + (rnd() - .5) * sh, oy = y + (rnd() - .5) * sh, rr = card ? 41 + rnd() * 4 : 44 + rnd() * 5.5;
    const pick = rnd(), A = pick < .6 ? -1.05 + (rnd() - .5) * .35 : pick < .8 ? -.4 + (rnd() - .5) * .3 : -1.45 + (rnd() - .5) * .2;   // mostly a right-hander's diagonal; the hand turns now and then
    const B = A + (rnd() < .5 ? 1.25 : -1.0) + (rnd() - .5) * .3;
    G = { under: hexStr(ox, oy, rr - 1.5) };
    G.main = hatch(ox, oy, rr, A, 2.8, rnd, { over: card ? 2.5 : 4.5, bow: 1.6, hook: .3, jit: .4 });
    const side = rnd() < .5 ? { from: -1, to: -.05 + rnd() * .3 } : { from: .05 - rnd() * .3, to: 1 };
    G.second = hatch(ox, oy, rr - 3, B, 4.2, rnd, { ...side, short: .45, over: 2 });
    const side2 = rnd() < .5 ? { from: .3, to: 1 } : { from: -1, to: -.3 };
    G.dark = hatch(ox, oy, rr - 4, A + (rnd() - .5) * .25, 2.3, rnd, { ...side2, short: .5, over: 2.5, hook: .3 });
    // graphite construction: hex edges overshooting the corners, plus two lettering guidelines
    const ly = y - 5, gl = 18 + rnd() * 6;
    G.cons = construct(x, y, 47, rnd) + `M${f1(x - gl)} ${f1(ly - 14 + rnd() - .5)}l${f1(gl * 2)} ${f1(rnd() - .5)}M${f1(x - gl - 2)} ${f1(ly + 14 + rnd() - .5)}l${f1(gl * 2 + 3)} ${f1(rnd() - .5)}`;
    G.lift = liftD(x, ly, rnd);
    G.liftLong = liftD(x, ly, at(x, y, 'long'), 14, 1.05);   // near-black pencil: the eraser goes down over the count too
    G.ghost = ghostD(x, y);
    if (tiles.size > 1500) tiles.clear(); tiles.set(key, G); return G;
  }
  // a kneaded eraser rubbed back and forth behind the letter lifts the colour in streaks
  function liftD(x, ly, rnd, rows = 9, w = 1) {
    let z = ''; const zt = (rnd() - .5) * .7;
    for (let i = 0; i < rows; i++) { const sx = (i % 2 ? 1 : -1) * (10 + rnd() * 7) * w, sy = -17 + i * 4.3 + (rnd() - .5) * 3; z += (i ? 'L' : 'M') + PT([x + sx * Math.cos(zt) - sy * Math.sin(zt), ly + 1 + sx * Math.sin(zt) + sy * Math.cos(zt)]); }
    return z;
  }
  const letters = new Map();
  function letterGeo(x, y, ch) {
    const key = Math.round(x * 10) + ',' + Math.round(y * 10) + ch; let G = letters.get(key); if (G) return G;
    const rnd = at(x, y, 'letter' + ch), ly = y - 5, rot = f1((rnd() - .5) * 5);
    G = { ly, rot, gx: f1(x + (rnd() - .5) * 1.6), gy: f1(ly + (rnd() - .5) * 1.6), grot: f1(rot + (rnd() - .5) * 3) };
    if (rnd() < .35) { const sx = x + 8 + rnd() * 6, sy = y + 2 + rnd() * 8, L = 14 + rnd() * 10; G.smear = `M${PT([sx, sy])}l${f1(L)} ${f1(L * .45)}l-4 6l${f1(-L + 2)} ${f1(-L * .4)}Z`; }
    G.lift = liftD(x, ly, at(x, y, 'lift'));
    if (letters.size > 1500) letters.clear(); letters.set(key, G); return G;
  }

  // ---------- the page dressing drawn in board units (margin notes and doodles need the web font, so they live in tray.under) ----------
  const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];
  const places = new Map();
  function layoutNotes(vb, cells) {
    const key = [vb.x, vb.y, vb.width, vb.height].map(Math.round).join(',') + '|' + cells.map((c) => Math.round(c.x) + ',' + Math.round(c.y)).join(';');
    let L = places.get(key); if (L) return L;
    const now = new Date();
    // what goes in the margins, most wanted first: [lines, font size] variants, the spot it would like (fractions of the box), its tilt
    const items = [
      { id: 'thumb', box: [64, 78], want: [.04, .96], rot: 0 },
      { id: 'key', v: [[['nº = words left', '0 → rub it out'], 17], [['nº = words left', '0 → rub it out'], 14]], want: [.96, .97], rot: -3 },
      { id: 'date', v: [[[`${now.getDate()} · ${ROMAN[now.getMonth()]} · ${String(now.getFullYear()).slice(2)}`], 20], [[`${now.getDate()} · ${ROMAN[now.getMonth()]} · ${String(now.getFullYear()).slice(2)}`], 16]], want: [.7, .02], rot: -2, spiral: true },
      { id: 'walls', v: [[['walls: press HARD (6B)'], 16], [['walls:', 'press HARD (6B)'], 15], [['walls:', 'press HARD (6B)'], 13]], want: [.97, .15], rot: 3, arrow: true },
      { id: 'try', v: [[['grid try 1 —', 'too tight'], 16], [['grid try 1 —', 'too tight'], 13]], want: [.03, .1], rot: -4, doodle: true },
      { id: 'page', v: [[['mid-trace, p.37'], 17], [['p.37'], 16]], want: [.3, .98], rot: -1 },
    ];
    const A = .866 * (47 + 5);
    const free = (x0, y0, x1, y1, taken) => {
      if (x0 < vb.x + 3 || y0 < vb.y + 3 || x1 > vb.x + vb.width - 3 || y1 > vb.y + vb.height - 3) return false;
      const btn = 56;   // the rotate buttons sit in the top corners
      if (y0 < vb.y + btn && (x0 < vb.x + btn || x1 > vb.x + vb.width - btn)) return false;
      for (const c of cells) { const dx = Math.max(x0 - c.x, 0, c.x - x1), dy = Math.max(y0 - c.y, 0, c.y - y1); if (dx < A && dx / 2 + .866 * dy < A) return false; }   // the hex (plus its loose hatching), not a circle
      for (const t of taken) if (x0 < t[2] && x1 > t[0] && y0 < t[3] && y1 > t[1]) return false;
      return true;
    };
    const out = [], taken = [], far = Math.max(vb.width, vb.height) * .5;
    for (const it of items) {
      for (const [lines, fs] of it.v || [[null, 0]]) {
        const w = it.box ? it.box[0] : Math.max(...lines.map((s) => s.length)) * fs * .36 + (it.spiral ? 24 : 0), h = it.box ? it.box[1] : lines.length * fs * 1.02 + (it.doodle ? 50 : 0) + (it.arrow ? 6 : 0);
        const wx = vb.x + it.want[0] * vb.width, wy = vb.y + it.want[1] * vb.height; let best = null;
        for (let y0 = vb.y + 3; y0 + h < vb.y + vb.height - 3; y0 += 4) for (let x0 = vb.x + 3; x0 + w < vb.x + vb.width - 3; x0 += 4) {
          const d = Math.hypot(x0 + w / 2 - wx, y0 + h / 2 - wy); if (best && d >= best.d) continue;
          if (free(x0, y0, x0 + w, y0 + h, taken)) best = { x: x0, y: y0, d };
        }
        if (!best || best.d > far) continue;
        taken.push([best.x - 5, best.y - 5, best.x + w + 5, best.y + h + 5]);
        out.push(Object.assign({}, it, { lines, fs, x: best.x, y: best.y, w, h })); break;
      }
    }
    if (places.size > 60) places.clear(); places.set(key, out); return out;
  }
  function drawNotes(g, H, vb, cells) {
    const NSV = H.NS, cx = cells.reduce((s, c) => s + c.x, 0) / cells.length, cy = cells.reduce((s, c) => s + c.y, 0) / cells.length;
    for (const n of layoutNotes(vb, cells)) {
      if (n.id === 'thumb') { g.append(H.mk('image', { href: TEX.thumb.url, x: f1(n.x - 8), y: f1(n.y - 10), width: 80, height: f1(80 * TEX.thumb.h / TEX.thumb.w), preserveAspectRatio: 'none' })); continue; }
      const r = rng(hash(ID, n.id)), ng = H.mk('g', { transform: `rotate(${n.rot} ${f1(n.x + n.w / 2)} ${f1(n.y + n.h / 2)})` });
      let ty = n.y + (n.doodle ? 50 : 0);
      for (const s of n.lines) { ty += n.fs * .95; const t = H.mk('text', { x: f1(n.x), y: f1(ty), 'font-family': "'Nanum Pen Script',Kalam,cursive", 'font-size': n.fs, fill: NOTE }); t.textContent = s; ng.append(t); ty += n.fs * .1; }
      if (n.doodle) {   // the crossed-out first try: a little cluster of hexes, scribbled through
        const ox = n.x + 22, oy = n.y + 14; let cd = '';
        for (const [hx, hy] of [[0, 0], [21, 0], [10.5, 18], [31.5, 18], [-10.5, 18]]) cd += construct(ox + hx, oy + hy, 11.5, r, [1, 3]);
        ng.append(H.mk('path', { d: hatch(ox + 8, oy + 9, 14, -.5, 3.5, r, { over: 2 }), fill: 'none', stroke: `url(#${P}cp${'2f7fc6'})`, 'stroke-width': 1.4, opacity: .7 }));
        ng.append(H.mk('path', { d: cd, fill: 'none', stroke: '#4a4c52', 'stroke-width': .9, opacity: .7 }));
        let z = ''; for (let i = 0; i < 9; i++) z += `${i ? 'L' : 'M'}${f1(ox - 22 + i * 7 + r() * 2)} ${f1(oy + (i % 2 ? 36 : -12 + r() * 4))}`;
        ng.append(H.mk('path', { d: z, fill: 'none', stroke: GRAPHITE, 'stroke-width': 1.6, 'stroke-linejoin': 'round', opacity: .85 }));
      }
      if (n.arrow) {   // a quick arrow from the note toward the board
        const sx = n.x + n.w * .5, sy = n.y + n.h - 2, dx = cx - sx, dy = cy - sy, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, len = 30;
        const ex = sx + ux * len, ey = sy + uy * len, mx = (sx + ex) / 2 - uy * 8, my = (sy + ey) / 2 + ux * 8, a1 = Math.atan2(ey - my, ex - mx);
        const hd = (s) => `${f1(ex - Math.cos(a1 + s) * 9)} ${f1(ey - Math.sin(a1 + s) * 9)}`;
        g.append(H.mk('path', { d: `M${f1(sx)} ${f1(sy)}Q${f1(mx)} ${f1(my)} ${f1(ex)} ${f1(ey)}M${hd(.5)}L${f1(ex)} ${f1(ey)}L${hd(-.5)}`, fill: 'none', stroke: NOTE, 'stroke-width': 1.3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
      }
      if (n.spiral) {   // a doodled spiral beside the date
        let sp = ''; const sx = n.x + n.w - 9, sy = n.y + n.h * .5; for (let i = 0; i <= 60; i++) { const a = i / 60 * 6.283 * 2.6, rr = 1.5 + i * .17; sp += (i ? 'L' : 'M') + PT([sx + Math.cos(a) * rr, sy + Math.sin(a) * rr * .85]); }
        ng.append(H.mk('path', { d: sp, fill: 'none', stroke: NOTE, 'stroke-width': 1, opacity: .6 }));
      }
      g.append(ng);
    }
  }

  // ---------- celebration: pencil shavings and eraser crumbs flutter down the page ----------
  function shavingSprite(col, rad, seed) {
    const r = rng(seed), S = 2, pad = 6, sz = Math.ceil((rad * 1.25 + pad) * 2), cv = document.createElement('canvas'); cv.width = cv.height = sz * S;
    const x = cv.getContext('2d'); x.scale(S, S); x.translate(sz / 2, sz / 2);
    const n = 40, sweep = 5.2 + r() * .6, pt = (a, rr) => [Math.cos(a) * rr, Math.sin(a) * rr];
    const rim = new Path2D(), pleat = new Path2D(), body = new Path2D(); const rimPts = [];
    for (let i = 0; i <= n; i++) { const a = i / n * sweep, rr = rad * (1 + .09 * Math.sin(a * 11) + .04 * Math.sin(a * 23)); rimPts.push(pt(a, rr)); if (i % 2 === 0 && i < n) { pleat.moveTo(...pt(a + .05, rad * .3)); pleat.lineTo(...pt(a + .02, rr * .97)); } }
    rimPts.forEach((p, i) => (i ? rim.lineTo(...p) : rim.moveTo(...p)));
    rimPts.forEach((p, i) => (i ? body.lineTo(...p) : body.moveTo(...p))); for (let i = n; i >= 0; i--) body.lineTo(...pt(i / n * sweep, rad * .22)); body.closePath();
    x.fillStyle = '#e6cba2'; x.fill(body); x.strokeStyle = '#9c7748'; x.lineWidth = .5; x.stroke(body);
    x.strokeStyle = '#b38c5a'; x.lineWidth = .55; x.globalAlpha = .8; x.stroke(pleat); x.globalAlpha = 1;
    x.lineJoin = 'round'; x.strokeStyle = mix(col, '#000000', .12); x.lineWidth = 3.6; x.stroke(rim);
    x.strokeStyle = mix(col, '#ffffff', .18); x.lineWidth = 1.2; x.globalAlpha = .6; x.stroke(rim); x.globalAlpha = 1;
    x.strokeStyle = GRAPHITE; x.lineWidth = .45; x.globalAlpha = .6; x.stroke(rim); x.globalAlpha = 1;
    x.fillStyle = col; x.beginPath(); x.moveTo(-rad * .2, 0); x.lineTo(rad * .05, -rad * .14); x.lineTo(rad * .05, rad * .14); x.closePath(); x.fill();
    return { cv, sz };
  }

  // ---------- small vector previews (no build needed) ----------
  const pvPaper = '#f2eee4';
  const pv = (body, vb = '-28 -21 56 42') => { const [x, y, w, h] = vb.split(' '); return `<svg viewBox="${vb}"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#f3efe5"/>${body}</svg>`; };
  const pvHatch = (cx, cy, r, col, seed, sw = 1.3) => { const rnd = rng(seed); return `<path d="${hatch(cx, cy, r, -1.05, 2.6, rnd, { over: 2.5, bow: 1, jit: .3 })}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" opacity=".85"/><path d="${hatch(cx, cy, r - 3, -1.1, 2.3, rnd, { from: .2, to: 1, short: .4, over: 2 })}" fill="none" stroke="${mix(col, '#000000', .15)}" stroke-width="${sw * 1.2}" stroke-linecap="round" opacity=".8"/>`; };

  return {
    id: ID,
    name: 'Sketchbook',
    blurb: 'A wire-bound cartridge sketchbook: HB construction lines left in, coloured pencil laid in loose over them.',
    fonts: ['Architects Daughter', 'Kalam:wght@300;400;700', 'Nanum Pen Script'],
    // a tin of nine artists' coloured pencils: scarlet lake, orange, cadmium yellow, olive yellow, sap green, turquoise, cobalt, ultramarine, violet
    ramp: ['#b5483a', '#d98a4e', '#e2c27a', '#9fb07a', '#5d8a6a', '#6f9bb0', '#5b6a9a', '#8f7aa3', '#7a5c4a'],
    names: { palette: 'Pencil Tin', tray: 'Cartridge Pad', finish: 'Loose Hatching', font: '2B Capitals', counts: 'Pencilled Numbers', walls: '6B Rule', trail: 'Circled Letters', party: 'Shavings' },

    build(H) {
      TEX.N = N; TEX.tooth = toothField(N, 90210);
      TEX.cv = document.createElement('canvas'); TEX.cv.width = TEX.cv.height = N;
      TEX.pN = pressure(.55, 2.3, .25, 11);     // ordinary pressure: tooth shows through
      TEX.pD = pressure(1.5, 2.6, .3, 12);      // bearing down: fills the tooth, a shade deeper
      TEX.pB = pressure(-.55, 2.0, 0, 13);      // side of the pencil: only the tips of the tooth
      TEX.lead = paint(pressure(1.0, 2.2, 0, 14), '#2d2e33');   // 6B, pressed hard
      TEX.smear = paint(pressure(-.3, 1.2, 0, 15), '#6c6e74');  // graphite dragged by a hand
      TEX.lift = paint(pressure(.15, 1.7, 0, 16), PAPER);       // kneaded eraser: lifts pigment off the peaks, not evenly
      const sc = streakCanvas(); TEX.streakCv = sc; TEX.streak = sc.toDataURL();
      { const g = document.createElement('canvas'); g.width = g.height = N; const x = g.getContext('2d'), im = x.createImageData(N, N), pr = pressure(.9, 1.6, 0, 17); for (let i = 0; i < N * N; i++) im.data[i * 4 + 3] = pr.A[i]; x.putImageData(im, 0, 0); TEX.grainCv = g; }
      TEX.paper = paperURL('#f3efe5', 320, 4711, .022, .006);
      TEX.thumb = thumbprint(); TEX.palm = palmSmear(); TEX.art = trayArt();
      TEX.ready = true;
    },
    defs(defs) {
      TEX.defs = defs;
      TEX.sync = true; for (const c of this.ramp) pen(c); TEX.sync = false;   // the medium's own pencils, ready before the first draw
      defs.insertAdjacentHTML('beforeend',
        pat('lead', TEX.lead) + pat('smear', TEX.smear) + pat('lift', TEX.lift) + pat('paper', TEX.paper, 137)
        + pat('streak', TEX.streak, 160, ' patternTransform="rotate(28)"')
        + `<linearGradient id="${P}sheen" x1="0" y1="0" x2="1" y2="1">${[[0, '#26272b'], [.42, '#36383e'], [.5, '#5d6068'], [.58, '#36383e'], [1, '#232428']].map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`
        + `<filter id="${P}rub" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.4"/></filter>`);
    },

    // ---------- Tray: the page of the sketchbook, the coil and the pencil at its gutter ----------
    tray: {
      // the empty slot a used-up tile leaves: it belongs to the tray, so any tiles on this tray leave this
      gone(g, t, H) {
        // rubbed out: coloured pencil never erases clean, so a pale stain and the ghost of the outline stay behind
        const rnd = at(t.x, t.y, 'gone'), { x, y } = t, mk = H.mk, page = onPage(), ink = page || trayIsLight() ? '#6a6c72' : '#c9ccd2';
        const stain = pen('#e0462f');
        g.append(mk('path', { d: hatch(x + 2, y + 1, 44, -1.05, 3.2, rnd, { short: .4 }), fill: 'none', stroke: stain.n, 'stroke-width': 1.6, opacity: page ? .16 : .22 }));
        g.append(mk('path', { d: construct(x, y, 47, rnd, [2, 7]), fill: 'none', stroke: ink, 'stroke-width': .8, opacity: page ? .32 : .45 }));
        let e = ''; for (let i = 0; i < 6; i++) { const a = -.5 + (rnd() - .5) * .4, cy = y - 30 + i * 12 + (rnd() - .5) * 4, L = 26 + rnd() * 14; e += `M${PT([x - L * Math.cos(a), cy - L * Math.sin(a)])}L${PT([x + L * Math.cos(a), cy + L * Math.sin(a)])}`; }
        g.append(mk('path', { d: e, fill: 'none', stroke: '#9a9ca2', 'stroke-width': 7, 'stroke-linecap': 'round', opacity: .07, filter: `url(#${P}rub)` }));   // grey drag from a dirty eraser
        let d = ''; for (let i = 0; i < 7; i++) { const px = x + (rnd() - .5) * 64, py = y + (rnd() - .5) * 54, l = 1.5 + rnd() * 3.5, a = rnd() * 3; d += `M${PT([px, py])}l${f1(Math.cos(a) * l)} ${f1(Math.sin(a) * l)}`; }
        g.append(mk('path', { d, stroke: '#cbb8b2', 'stroke-width': 2.4, 'stroke-linecap': 'round', opacity: .9 }));   // eraser crumbs
        g.append(mk('path', { d, stroke: '#8d8f95', 'stroke-width': .7, 'stroke-linecap': 'round', opacity: .5, transform: 'translate(.4 .5)' }));
      },
      light: true,
      apply(el) {
        const A = TEX.art, bw = A.bw, px = f1(COIL / 2 - (14 - bw / 2)), a = .27, L = .41;   // pencil: barrel from 27% to 68% of the height
        const lay = [
          [A.coil, `${COIL}px ${PITCH}px`, `right 0 top 3px`, 'repeat-y', 'border-box'],
          [A.top, `14px 18px`, `right ${px}px top calc(${a * 100}% - ${f1((1 - a) * 18)}px)`, 'no-repeat', 'border-box'],
          [A.stamp, `14px 70px`, `right ${px}px top calc(${a * 100}% + ${f1(46 + a * 70)}px)`, 'no-repeat', 'border-box'],
          [A.tip, `14px 27px`, `right ${px}px top calc(${(a + L) * 100}% + ${f1((a + L) * 27)}px)`, 'no-repeat', 'border-box'],
          [A.barrel, `14px ${L * 100}%`, `right ${px}px top ${f1(a / (1 - L) * 100)}%`, 'no-repeat', 'border-box'],
          // the gutter: the page curves down into the binding, the facing page rises out of it
          [`linear-gradient(90deg,rgba(60,48,30,0) 0,rgba(60,48,30,.07) 26px,rgba(60,48,30,.2) 44px,rgba(52,40,24,.36) 55.5px,rgba(30,22,12,.55) 56px,rgba(60,48,30,.38) 57px,rgba(60,48,30,.16) 64px,rgba(60,48,30,.05) 72px,rgba(60,48,30,0) 76px)`, `${36 + COIL}px 100%`, 'right 0 top 0', 'no-repeat', 'border-box'],
          [A.frame, '100% 100%', '0 0', 'no-repeat', 'padding-box'],
          [`url(${TEX.palm.url})`, `${TEX.palm.w}px ${TEX.palm.h}px`, 'right 8% bottom 0', 'no-repeat', 'padding-box'],
          // light from a window at the top left; the camera's own falloff toward the corners
          ['radial-gradient(105% 105% at 22% 10%,rgba(255,250,235,.10),rgba(255,250,235,0) 50%,rgba(50,40,25,.07) 85%,rgba(40,30,20,.16))', '100% 100%', '0 0', 'no-repeat', 'border-box'],
          [`url(${TEX.paper})`, '160px 160px', '0 0', 'repeat', 'border-box'],
        ];
        el.style.backgroundImage = lay.map((l) => l[0]).join(',');
        el.style.backgroundSize = lay.map((l) => l[1]).join(',');
        el.style.backgroundPosition = lay.map((l) => l[2]).join(',');
        el.style.backgroundRepeat = lay.map((l) => l[3]).join(',');
        el.style.backgroundOrigin = lay.map((l) => l[4]).join(',');
        el.style.backgroundClip = 'border-box';
        el.style.backgroundColor = '#f3efe5';
        el.style.borderRight = `${COIL}px solid transparent`;   // room for the coil: the board and the rotate buttons stay left of it
        el.style.borderRadius = '4px';
        el.style.color = '#3a3f4a';
        // the stack of pages under this one, the book's shadow on the desk, the paper's cut edge
        el.style.boxShadow = 'inset 0 0 0 .5px rgba(90,80,60,.28), -.6px 1.6px 0 #ebe6da, -.6px 2.1px 0 rgba(80,70,55,.25), -1.2px 3.2px 0 #e2ddd0, -1.2px 3.7px 0 rgba(80,70,55,.25), -1.8px 4.8px 0 #ebe6da, -1.8px 5.3px 0 rgba(80,70,55,.3), 0 9px 18px -4px rgba(20,16,10,.38), 0 2px 5px rgba(20,16,10,.18)';
      },
      under(g, H, info) {
        const cells = info.cells, svg = g.ownerSVGElement;
        g.append(H.mk('g', { class: P + 'page' }));   // the marker the finish looks for
        let vb = svg && svg.viewBox && svg.viewBox.baseVal;
        if (!vb || !vb.width) { const xs = cells.map((c) => c.x), ys = cells.map((c) => c.y); vb = { x: Math.min(...xs) - 58, y: Math.min(...ys) - 58, width: Math.max(...xs) - Math.min(...xs) + 116, height: Math.max(...ys) - Math.min(...ys) + 116 }; }
        // eraser ghosts of the first try at the grid (the same ones the finish draws over its tiles)
        let gd = ''; for (const c of cells) gd += ghostD(c.x, c.y); drawGhost(g, gd, H);
        drawNotes(g, H, vb, cells);
      },
    },

    // ---------- Finish: coloured pencil laid in loose over HB construction lines ----------
    finish: {
      tile(g, t, H) {
        const card = !onPage(), G = tileGeo(t.x, t.y, card), p = pen(t.fill), mk = H.mk;
        const body = mk('g', { class: P + 'body' });
        if (card) {   // on someone else's tray: a hex of cartridge paper to draw on, lying a little proud of the surface
          body.append(mk('polygon', { points: hexStr(t.x + 1.2, t.y + 2.2, 48), fill: 'rgba(20,16,10,.28)' }));
          body.append(mk('polygon', { points: hexStr(t.x, t.y, 48), fill: `url(#${P}paper)`, stroke: 'rgba(90,80,60,.35)', 'stroke-width': .6 }));
        }
        body.append(mk('polygon', { points: G.under, fill: p.b, opacity: .6 }));   // side-of-the-pencil underlayer
        body.append(mk('path', { d: G.main, fill: 'none', stroke: p.n, 'stroke-width': 1.55, 'stroke-linecap': 'round' }));   // the main pass
        body.append(mk('path', { d: G.second, fill: 'none', stroke: p.n, 'stroke-width': 1.25, 'stroke-linecap': 'round', opacity: .7 }));   // a second pass, a new direction, one side only
        body.append(mk('path', { d: G.dark, fill: 'none', stroke: p.d, 'stroke-width': 1.9, 'stroke-linecap': 'round' }));   // bearing down on the shadow side
        body.append(mk('path', { d: G.cons, fill: 'none', stroke: '#45474d', 'stroke-width': .75, 'stroke-linecap': 'round', opacity: .6 }));
        // the kneaded eraser behind the letter; on near-black pencil it works harder and further down, so graphite still reads
        const dk = Math.max(0, Math.min(1, (.1 - p.L) / .06)), ld = dk > 0 ? G.liftLong : G.lift, lw = { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
        if (dk > 0) body.append(mk('path', Object.assign({ d: ld, stroke: PAPER, 'stroke-width': 8, opacity: f1(dk * 55) / 100 }, lw)));
        body.append(mk('path', Object.assign({ d: ld, stroke: `url(#${P}lift)`, 'stroke-width': 9, opacity: f1(50 + dk * 42) / 100 }, lw)));
        drawGhost(body, G.ghost, H);
        if (t.sel) drawCircle(body, t.x, t.y, H);
        g.append(body);
      },
      ink() { return '#2a2b30'; },   // the colour is loose hatching on cream paper with a lifted patch behind the letter: dark ink reads on all of it
    },

    // ---------- Letters: 2B block capitals, gone over twice ----------
    font: {
      letter(g, t, H) {
        const ch = t.letter || '?', G = letterGeo(t.x, t.y, ch), mk = H.mk, ours = !!g.querySelector('.' + P + 'body');
        if (!ours) {   // on someone else's tile: lift a patch with the eraser first, stronger the darker the tile
          const L = H.lum(norm(t.bg));
          if (L < .5) { const dk = Math.min(1, (.5 - L) / .35), lw = { d: G.lift, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
            g.append(mk('path', Object.assign({ stroke: PAPER, 'stroke-width': 9, opacity: f1(30 + 45 * dk) / 100 }, lw)), mk('path', Object.assign({ stroke: `url(#${P}lift)`, 'stroke-width': 10.5, opacity: .6 }, lw))); }
        }
        const base = { 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': "'Architects Daughter',Kalam,cursive", 'font-size': 37 };
        const a = mk('text', Object.assign({ x: G.gx, y: G.gy, fill: 'none', stroke: '#4a4c52', 'stroke-width': 1.1, opacity: .55, transform: `rotate(${G.grot} ${f1(t.x)} ${f1(G.ly)})` }, base)); a.textContent = ch;
        const b = mk('text', Object.assign({ x: f1(t.x), y: f1(G.ly), fill: `url(#${P}sheen)`, stroke: GRAPHITE, 'stroke-width': 1.6, 'stroke-linejoin': 'round', transform: `rotate(${G.rot} ${f1(t.x)} ${f1(G.ly)})` }, base)); b.textContent = ch;
        g.append(a, b);
        if (G.smear) g.append(mk('path', { d: G.smear, fill: `url(#${P}streak)`, opacity: .85 }));   // the side of the hand drags a little graphite off the letter
      },
    },

    // ---------- Counts: a pencilled numeral, like a note to self ----------
    counts: {
      count(g, t, H) {
        const mk = H.mk, ours = !!g.querySelector('.' + P + 'body'), y = t.y + 35;
        if (!ours) {
          const L = H.lum(norm(t.bg));
          if (L < .5) { const r = at(t.x, t.y, 'cnt'); let z = ''; for (let i = 0; i < 5; i++) z += (i ? 'L' : 'M') + PT([t.x + (i % 2 ? 1 : -1) * (7 + r() * 3) + (t.n > 9 ? (i % 2 ? 4 : -4) : 0), y - 15 + i * 3.6 + (r() - .5) * 2]); const dk = Math.min(1, (.5 - L) / .35), lw = { d: z, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }; g.append(mk('path', Object.assign({ stroke: PAPER, 'stroke-width': 7.5, opacity: f1(35 + 45 * dk) / 100 }, lw)), mk('path', Object.assign({ stroke: `url(#${P}lift)`, 'stroke-width': 9, opacity: .6 }, lw))); }
        }
        const e = mk('text', { x: f1(t.x + 1), y: f1(y), 'text-anchor': 'middle', 'font-family': 'Kalam,cursive', 'font-weight': 700, 'font-size': 19, fill: GRAPHITE, stroke: GRAPHITE, 'stroke-width': .35 });
        e.textContent = t.n; g.append(e);
      },
    },

    // ---------- Walls: one 6B stroke round every bend, gone over till it shines ----------
    walls: {
      wall(g, w, H) {
        const pts = []; for (let i = 0; i + 1 < w.length; i += 2) pts.push([w[i], w[i + 1]]);
        if (pts.length < 2) return;
        const rnd = rng(hash(ID, 'wall', w.map((v) => Math.round(v * 10)).join(','))), mk = H.mk;
        // the side of the hand drags a grey smear off the graphite, down and to the right
        { const i = Math.floor(rnd() * (pts.length - 1)), a = pts[i], b = pts[i + 1], t0 = .05 + rnd() * .3, t1 = .6 + rnd() * .4, L = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
          const dl = 11 + rnd() * 9, da = .62 + (rnd() - .5) * .3, D = [Math.cos(da) * dl, Math.sin(da) * dl], p0 = L(t0), p1 = L(t1);
          g.append(mk('path', { d: `M${PT(p0)}L${PT(p1)}Q${PT([p1[0] + D[0] * .9, p1[1] + D[1] * 1.1])} ${PT([p1[0] + D[0] * 1.2, p1[1] + D[1]])}L${PT([p0[0] + D[0] * .6, p0[1] + D[1] * .7])}Z`, fill: `url(#${P}streak)` })); }
        // an earlier try at this wall, rubbed out: the eraser lifted the colour as well
        if (rnd() < .45) {
          const off = (rnd() < .5 ? -1 : 1) * (5 + rnd() * 3), a = pts[0], b = pts[1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L * off, ny = (b[0] - a[0]) / L * off;
          const gp = [[a[0] + nx, a[1] + ny], [a[0] + (b[0] - a[0]) * .8 + nx, a[1] + (b[1] - a[1]) * .8 + ny]];
          g.append(mk('path', { d: run(gp, rnd, .8, 2, 1), fill: 'none', stroke: PAPER, 'stroke-width': 8, 'stroke-linecap': 'round', opacity: .5 }));
          g.append(mk('path', { d: run(gp, rnd, .8, 2, 1), fill: 'none', stroke: `url(#${P}smear)`, 'stroke-width': 2.4, 'stroke-linecap': 'round', opacity: .55 }));
        }
        // the eraser cleaned along the line before it was pressed in, so it stands off any colour
        const core = run(pts, rnd, .4, 0, .5);
        const page = onPage();
        if (!page) g.append(mk('path', { d: core, fill: 'none', stroke: PAPER, 'stroke-width': 7.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: .45 }));
        g.append(mk('path', { d: core, fill: 'none', stroke: `url(#${P}lift)`, 'stroke-width': page ? 8.5 : 10, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: page ? .5 : .85 }));
        // the wall itself: one 6B run through every bend, gone over four times
        let d = ''; for (let i = 0; i < 4; i++) d += run(pts, rnd, 1.3, 4.5, 1.2);
        g.append(mk('path', { d, fill: 'none', stroke: `url(#${P}lead)`, 'stroke-width': 4.3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
        g.append(mk('path', { d: core, fill: 'none', stroke: '#a3a6ae', 'stroke-width': 1.1, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: .5 }));   // burnished to a shine
      },
    },

    // ---------- Trail: each letter circled twice, joined up circle to circle ----------
    trail: {
      trail(g, pts, H) {
        if (!pts || pts.length < 2) return;
        // joined circle to circle, so the line never crosses a letter; an eraser-lifted lane under it keeps it clear over any colour
        const rnd = rng(4242), R0 = 24.5, mk = H.mk; let d = '', lane = '';
        for (let i = 0; i < pts.length - 1; i++) {
          const a = [pts[i][0], pts[i][1] - 5], b = [pts[i + 1][0], pts[i + 1][1] - 5], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
          const p0 = [a[0] + u[0] * R0, a[1] + u[1] * R0], p1 = [b[0] - u[0] * R0, b[1] - u[1] * R0];
          lane += `M${PT(p0)}L${PT(p1)}`;
          for (let k = 0; k < 2; k++) { const s = (rnd() - .5) * 1.6, q0 = [p0[0] - u[0] * (rnd() * 2) - u[1] * s, p0[1] - u[1] * (rnd() * 2) + u[0] * s], q1 = [p1[0] + u[0] * (rnd() * 3) - u[1] * s, p1[1] + u[1] * (rnd() * 3) + u[0] * s]; const bw = (rnd() - .5) * 2.4; d += `M${PT(q0)}Q${PT([(q0[0] + q1[0]) / 2 - u[1] * bw, (q0[1] + q1[1]) / 2 + u[0] * bw])} ${PT(q1)}`; }
          if (i === pts.length - 2) { const h = [p1[0] - u[0], p1[1] - u[1]], c = Math.cos(.5), sn = Math.sin(.5); d += `M${PT([h[0] - (u[0] * c - u[1] * sn) * 8, h[1] - (u[1] * c + u[0] * sn) * 8])}L${PT(h)}L${PT([h[0] - (u[0] * c + u[1] * sn) * 8, h[1] - (u[1] * c - u[0] * sn) * 8])}`; }   // a quick arrowhead
        }
        g.append(mk('path', { d: lane, fill: 'none', stroke: `url(#${P}lift)`, 'stroke-width': 9, 'stroke-linecap': 'round', opacity: .95 }));
        for (const p of pts) drawCircle(g, p[0], p[1], H);   // the same loop the finish draws round a chosen tile, so on our tiles they coincide
        g.append(mk('path', { d, fill: 'none', stroke: GRAPHITE, 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: .92 }));
      },
    },

    // ---------- Celebration: pencil shavings and eraser crumbs flutter down the page ----------
    party: {
      start(ctx, W, Ht, cx, cy, H, info) {
        const ramp = (info && info.ramp && info.ramp.length ? info.ramp : ['#e0462f', '#ee7a22', '#f0ad1e', '#c2bf37', '#6cb45a', '#1f9e8f', '#2f7fc6', '#3f52c0', '#7b3fa8']).map(norm);
        const b = info && info.board, bx = b ? b.left : cx - 260, bw = b ? b.width : 520, by = b ? b.top : cy - 240, bh = b ? b.height : 480, r = rng(hash(ID, 'party', Math.round(W), Math.round(Ht)));
        const scale = Math.max(.7, Math.min(1.25, bw / 520));
        const spr = ramp.map((c, i) => shavingSprite(c, (19 + (i % 3) * 3.5) * scale, 31337 + i)), STILL = 1.45;
        const drop = (s) => s - .35 * (1 - Math.exp(-s / .35));   // eases from rest to a steady flutter
        // each bit is placed where it should be in the still frame (spread over the page), then run back to where it starts
        const fall = (n, mult, mkp) => Array.from({ length: n }, (_, i) => { const v = bh * (.34 + r() * .3) * mult, yS = by - bh * .08 + r() * bh * 1.08; return Object.assign({
          x0: bx - bw * .1 + r() * bw * 1.2, y0: yS - v * drop(STILL), v, sw: 10 + r() * 26, sf: .5 + r() * .9, ph: r() * 6.28,
          a0: r() * 6.28, spin: (r() - .5) * 3.2, fl: 1.4 + r() * 2.6, fph: r() * 6.28,
        }, mkp(i)); });
        const shav = fall(24, .85, () => ({ s: spr[Math.floor(r() * spr.length)], k: .75 + r() * .45 }));
        const crumbs = fall(70, 1.2, () => ({ l: (1.6 + r() * 3.4) * scale, w: (2.2 + r() * 1.4) * scale, c: r() < .25 ? '#b9a29b' : '#cdb3ab' }));
        const dust = fall(46, 1.1, () => ({ l: (2 + r() * 6) * scale, c: r() < .5 ? '#6a6c72' : '#8a8c92' }));
        const pos = (p, s) => [p.x0 + Math.sin(s * p.sf * 6.283 * .5 + p.ph) * p.sw + s * 8, p.y0 + p.v * drop(s)];
        return {
          dur: 3800, stillT: STILL * 1000,
          frame(t) {
            const s = t / 1000;
            ctx.lineCap = 'round';
            for (const p of dust) { const [x, y] = pos(p, s); if (y < -20 || y > Ht + 20) continue; const a = p.a0 + p.spin * s; ctx.strokeStyle = p.c; ctx.lineWidth = .9; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * p.l, y + Math.sin(a) * p.l); ctx.stroke(); }
            for (const p of crumbs) {
              const [x, y] = pos(p, s); if (y < -20 || y > Ht + 20) continue; const a = p.a0 + p.spin * 2 * s, dx = Math.cos(a) * p.l, dy = Math.sin(a) * p.l;
              ctx.strokeStyle = '#8d8f95'; ctx.lineWidth = p.w * .5; ctx.beginPath(); ctx.moveTo(x + .5, y + .7); ctx.lineTo(x + dx + .5, y + dy + .7); ctx.stroke();   // the dirty underside
              ctx.strokeStyle = p.c; ctx.lineWidth = p.w; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx, y + dy); ctx.stroke();
            }
            for (const p of shav) {
              const [x, y] = pos(p, s); const sz = p.s.sz * p.k; if (y < -sz || y > Ht + sz) continue;
              const a = p.a0 + p.spin * s, flip = .3 + .7 * Math.abs(Math.cos(p.fl * s + p.fph));   // tumbling as it flutters
              ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(1, flip); ctx.drawImage(p.s.cv, -sz / 2, -sz / 2, sz, sz); ctx.restore();
            }
          },
        };
      },
    },

    // ---------- small previews for the Style panel and capsules (cheap vector, no build) ----------
    preview: {
      tray() {
        let coil = ''; for (let y = -19; y < 22; y += 6) coil += `<ellipse cx="19" cy="${y + 2}" rx="1.1" ry=".9" fill="#3a352c" opacity=".7"/><path d="M19 ${y + 2.6}C19.3 ${y - 2} 28 ${y - 2} 28.4 ${y + 2.6}" fill="none" stroke="#b9bcc2" stroke-width=".9" stroke-linecap="round"/>`;
        return `<svg viewBox="-28 -21 56 42"><rect x="-28" y="-21" width="56" height="42" fill="#f3efe5"/><rect x="14" y="-21" width="14" height="42" fill="rgba(60,48,30,.12)"/><path d="M-24 -17L16 -17.4M-24.5 17L15 17.3M-23.6 -19.5L-23.9 19.6" stroke="#5a5c62" stroke-width=".5" opacity=".5" fill="none"/>`
          + `<rect x="21.2" y="-12" width="4.4" height="24" fill="#2c5440"/><path d="M21.2 12L23.4 18L25.6 12Z" fill="#dcb98a"/><path d="M22.8 16.4L23.4 18L24 16.4Z" fill="#3a3b40"/><rect x="21" y="-15.6" width="4.8" height="3.6" fill="#b5a46a"/><path d="M21.2 -15.6L21.4 -18Q23.4 -19 25.4 -18L25.6 -15.6Z" fill="#d98f86"/>`
          + coil + `<g transform="translate(-14 10) rotate(-24)" fill="none" stroke="#2d2e33" stroke-width=".45" opacity=".4"><path d="M-3 3Q-3 -3 0 -3Q3 -3 3 2M-5 4Q-5 -5 0 -5Q5 -5 5 2M-7 3Q-7 -7 0 -7Q7 -7 7 1"/></g>`
          + `<text x="-3" y="16" font-family="'Nanum Pen Script',cursive" font-size="7" fill="#55565c">p.37</text></svg>`;
      },
      finish() {
        return pv(`<g transform="scale(.4)">${pvHatch(0, 0, 47, '#e0462f', 7, 2.2)}<path d="${construct(0, 0, 47, rng(3))}" fill="none" stroke="#45474d" stroke-width="1.6" opacity=".7"/></g>`);
      },
      font() {
        const t = (ch, x, r) => `<text x="${x + .6}" y="7.4" font-family="'Architects Daughter',cursive" font-size="26" text-anchor="middle" fill="none" stroke="#4a4c52" stroke-width=".7" opacity=".5" transform="rotate(${r + 2} ${x} 0)">${ch}</text><text x="${x}" y="7" font-family="'Architects Daughter',cursive" font-size="26" text-anchor="middle" fill="${GRAPHITE}" stroke="${GRAPHITE}" stroke-width="1" transform="rotate(${r} ${x} 0)">${ch}</text>`;
        return pv(`<path d="M-24 -9.5L24 -9.8M-25 10.2L24 10" stroke="#686a70" stroke-width=".5" opacity=".5"/>${t('G', -10, -3)}${t('H', 10, 2)}`);
      },
      counts() {
        return pv(`<g transform="translate(0 -14) scale(.62)">${pvHatch(0, 0, 47, '#f0ad1e', 9, 1.6)}<path d="${construct(0, 0, 47, rng(5))}" fill="none" stroke="#45474d" stroke-width="1" opacity=".7"/><text x="1" y="35" text-anchor="middle" font-family="Kalam,cursive" font-weight="700" font-size="22" fill="${GRAPHITE}">7</text></g>`);
      },
      walls() {
        const r = rng(21); let d = ''; for (let i = 0; i < 3; i++) d += run([[-18, -14], [-2, -5], [-2, 14], [16, 18]], r, .7, 2.5, .8);
        return pv(`<path d="M-7 -3Q0 0 7 4Q9 8 5 9Q-2 6 -9 2Q-10 -2 -7 -3Z" fill="#8a8c92" opacity=".22"/><path d="${d}" fill="none" stroke="#2d2e33" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M-18 -14L-2 -5L-2 14L16 18" fill="none" stroke="#a3a6ae" stroke-width=".7" opacity=".6"/>`);
      },
      trail() {
        const c = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="9.5" ry="9" fill="none" stroke="${pvPaper}" stroke-width="3.2"/><path d="M${x + 9} ${y - 2}A9.5 9 0 1 0 ${x + 8} ${y + 4}" fill="none" stroke="${GRAPHITE}" stroke-width="1.2" stroke-linecap="round"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-family="'Architects Daughter',cursive" font-size="12" fill="${GRAPHITE}">${x < 0 ? 'H' : 'O'}</text>`;
        return pv(`${c(-14, 2)}${c(14, 2)}<path d="M-4.5 1.5L4.2 1.8M-4.5 2.6L4.6 2.3M1.6 -.6L4.6 2.1L1.4 4.6" fill="none" stroke="${GRAPHITE}" stroke-width="1" stroke-linecap="round"/>`);
      },
      party() {
        const sh = (x, y, rad, rot, col) => { let rim = ''; for (let i = 0; i <= 20; i++) { const a = i / 20 * 5.3 + rot, rr = rad * (1 + .1 * Math.sin(a * 11)); rim += (i ? 'L' : 'M') + f1(x + Math.cos(a) * rr) + ' ' + f1(y + Math.sin(a) * rr * .8); } return `<path d="${rim}L${x} ${y}Z" fill="#e6cba2" stroke="#9c7748" stroke-width=".3"/><path d="${rim}" fill="none" stroke="${col}" stroke-width="1.8" stroke-linejoin="round"/>`; };
        return pv(`${sh(-12, -6, 9, .3, '#e0462f')}${sh(11, 2, 8, 2.4, '#2f7fc6')}${sh(-3, 13, 6, 4.4, '#f0ad1e')}<path d="M-20 10l2 1M18 -14l1.5 1.4M4 -15l2 -.6M22 14l1.6 1M-24 -16l1.4 1.2" stroke="#cdb3ab" stroke-width="1.6" stroke-linecap="round"/>`);
      },
    },
  };
})());
