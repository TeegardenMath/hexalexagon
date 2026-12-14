// Engraved Stamp: the Vowel Islands, 1938. A recess-printed definitive set in the Crown Colony manner, hinged into a
// quadrille album. Each count is a value with its own ink; walls are the album's thick-and-thin rules; the trail is a
// wavy-line machine cancel, and every traced stamp takes a PORT SERIF date-stamp. Ported from mockups/media/engraving.html.
defMedium((() => {
  const ID = 'engraving', P = 'm-engraving-';
  const NS = 'http://www.w3.org/2000/svg';
  const PAPER = '#f6f1e3', BLACK = '#1b1a1e', CANCEL = '#17161a', RULE = '#24252b';
  const VC = -2;                                   // the vignette's centre sits a touch above the stamp's centre
  const RAMP = ['#c9342a', '#dc661c', '#c3901d', '#86872a', '#2f8a4a', '#0f7570', '#2459ad', '#323b92', '#6b2f8c'];
  const WORDS = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE'];
  const NPERF = 8;                                 // comb-perforation variants, shared by every stamp
  const BODONI = "'Bodoni Moda','Bodoni 72',Didot,serif";
  const f1 = (v) => Math.round(v * 100) / 100;
  const PT = (p) => f1(p[0]) + ' ' + f1(p[1]);
  const mk = (tag, a, parent) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (parent) parent.append(e); return e; };
  const rngOf = (seed) => { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e6) / 1e6; }; };
  const hashOf = (...a) => { let h = 2166136261; for (const v of a) { const s = String(v); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); } return h >>> 0; };
  // a stamp's randomness follows its tile, and survives a rotation (the distance from the centre doesn't change)
  const seedOf = (t, k) => rngOf(hashOf(ID, k, t.i, Math.round(Math.hypot(t.x, t.y))));
  const hexV = (cx, cy, r) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 180 * (60 * i - 30); return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  const hexS = (cx, cy, r) => hexV(cx, cy, r).map((p) => f1(p[0]) + ',' + f1(p[1])).join(' ');
  const arc = (cx, cy, r, a0, a1, n = 40) => { let d = ''; for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; d += (i ? 'L' : 'M') + PT([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return d; };

  // ---------- colour ----------
  const rgbOf = (c) => {
    if (typeof c !== 'string') return null; c = c.trim();
    if (/^#[0-9a-f]{3}$/i.test(c)) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
    if (/^#[0-9a-f]{6}/i.test(c)) return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    const m = c.match(/rgba?\(([^)]+)\)/); if (m) return m[1].split(',').slice(0, 3).map((v) => +v);
    return null;
  };
  const hexOf = (rgb) => '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  const lumOf = (rgb) => rgb.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
  const shade = (hex, k) => { const c = rgbOf(hex); if (!c) return hex; return hexOf(c.map((v) => (k > 0 ? v + (255 - v) * k : v * (1 + k)))); };
  // printing ink can't be pale: a light fill (pastel, the white end of a pencil ramp, neon) is deepened until it holds on
  // paper. The squeeze is gentle above the knee, so a ramp's order survives (this medium's own inks are all below it)
  const inkCache = new Map();
  const inkOf = (fill) => {
    if (inkCache.has(fill)) return inkCache.get(fill);
    let c = rgbOf(fill), out = fill;
    if (c) { const L = lumOf(c), goal = L > 0.33 ? 0.33 + (L - 0.33) * 0.28 : L; let k = 0; while (lumOf(c.map((v) => v * (1 - k))) > goal + 0.002 && k < 0.9) k += 0.01; out = hexOf(c.map((v) => v * (1 - k))); }
    else out = '#5a5a5a';
    inkCache.set(fill, out); return out;
  };

  // ---------- engraved geometry (path data, made once and shared by the SVG symbols and the celebration's canvas) ----------
  const G = {};
  function hexWalk(R, s) { const per = 6 * R; s = ((s % per) + per) % per; const i = Math.floor(s / R), u = (s - i * R) / R, V = hexV(0, 0, R), a = V[i], b = V[(i + 1) % 6]; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; }
  function geometry() {
    if (G.lattice) return G;
    // engine-turned ground: two families of wavy rings crossing
    let d = '';
    for (const sg of [1, -1]) for (let r0 = 25.4; r0 < 38.5; r0 += 0.82) {
      for (let i = 0; i <= 200; i++) { const a = i / 200 * Math.PI * 2, r = r0 + 0.62 * Math.sin(30 * a + sg * r0 * 2.1); d += (i ? 'L' : 'M') + PT([Math.cos(a) * r, VC + Math.sin(a) * r]); }
    }
    G.lattice = d;
    // rope border: three interlaced strands walked round the hex
    let b = ''; const Rm = 34.1, per = 6 * Rm;
    for (let k = 0; k < 3; k++) for (let i = 0; i <= 720; i++) { const t = i / 720 * per, off = 1.55 * Math.sin(t / per * 64 * Math.PI * 2 + k * 2.094), p = hexWalk(Rm, t), f = (Rm + off) / Rm; b += (i ? 'L' : 'M') + PT([p[0] * f, p[1] * f]); }
    G.rope = b;
    G.garter = `M${-26.2} ${VC}a26.2 26.2 0 1 0 52.4 0a26.2 26.2 0 1 0 -52.4 0ZM${-20.7} ${VC}a20.7 20.7 0 1 1 41.4 0a20.7 20.7 0 1 1 -41.4 0Z`;
    let h = ''; for (let x = -34; x < 34; x += 0.82) h += `M${f1(x)} ${VC - 28}l18 56`;
    G.garHatch = h;
    G.stars = [-1, 1].map((sx) => { const cx = sx * 25.3, cy = -16.1; let st = ''; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = i % 2 ? 0.75 : 2.05; st += (i ? 'L' : 'M') + PT([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return { cx, cy, d: st + 'Z' }; });
    G.sky = [[], [], [], []];
    for (let y = VC - 20.6; y <= VC + 20.6; y += 1.04) { const k = Math.min(3, Math.floor((y - VC + 20.7) / 10.4)); G.sky[k].push(`M-21 ${f1(y)}H21`); }
    G.sky = G.sky.map((a) => a.join(''));
    // comb perforations: straight cut through the holes, ragged tooth tips, now and then a short perf
    const rnd = rngOf(hashOf(ID, 'perf'));
    G.perf = Array.from({ length: NPERF }, () => perfStamp(rnd));
    return G;
  }
  function perfStamp(rnd, Rp = 44.6, n = 10, h = 1.32) {
    const V = hexV(0, 0, Rp), short = rnd() < 0.5 ? Math.floor(rnd() * 60) : -1; let d = '';
    for (let i = 0; i < 6; i++) {
      const a = V[i], b = V[(i + 1) % 6], L = Rp, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ml = Math.hypot(m[0], m[1]), nn = [-m[0] / ml, -m[1] / ml];
      const at = (t, o) => [a[0] + u[0] * t + nn[0] * o, a[1] + u[1] * t + nn[1] * o];
      d += (i ? 'L' : 'M') + PT(a);
      for (let j = 0; j < n; j++) {
        const c = (j + 0.5) / n * L, cut = (i * n + j === short) ? 1.1 : 0;
        const tp = c - L / n / 2; if (j) d += 'L' + PT(at(tp - 0.5, cut + (rnd() - 0.5) * 0.3)) + 'L' + PT(at(tp + 0.5, cut + (rnd() - 0.5) * 0.3));
        for (let q = 0; q <= 6; q++) { const ph = q / 6 * Math.PI, hr = h * (1 + (rnd() - 0.5) * 0.16); d += 'L' + PT(at(c - Math.cos(ph) * hr, Math.sin(ph) * hr)); }
      }
    }
    return d + 'Z';
  }
  function sampleSmooth(pts, step) {
    const cr = [], seg = (p0, p1, p2, p3, t) => { const t2 = t * t, t3 = t2 * t; return [0, 1].map((k) => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)); };
    for (let i = 0; i < pts.length - 1; i++) { const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2; for (let s = 0; s < 40; s++) cr.push(seg(p0, p1, p2, p3, s / 40)); }
    cr.push(pts[pts.length - 1]);
    const out = [[...cr[0], 0]]; let acc = 0, last = cr[0];
    for (let i = 1; i < cr.length; i++) { acc += Math.hypot(cr[i][0] - last[0], cr[i][1] - last[1]); last = cr[i]; if (acc - out[out.length - 1][2] >= step) out.push([...cr[i], acc]); }
    return out;
  }
  function offsetLine(pts, o) {
    return pts.map((p, i) => {
      const a = pts[i - 1], b = pts[i + 1], nrm = (q, r) => { const L = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1; return [-(r[1] - q[1]) / L, (r[0] - q[0]) / L]; };
      if (!a) { const n = nrm(p, b); return [p[0] + n[0] * o, p[1] + n[1] * o]; }
      if (!b) { const n = nrm(a, p); return [p[0] + n[0] * o, p[1] + n[1] * o]; }
      const n1 = nrm(a, p), n2 = nrm(p, b), m = [n1[0] + n2[0], n1[1] + n2[1]], ml = Math.hypot(m[0], m[1]) || 1, cs = (m[0] * n1[0] + m[1] * n1[1]) / ml, k = o / Math.max(0.3, cs);
      return [p[0] + m[0] / ml * k, p[1] + m[1] / ml * k];
    });
  }

  // ---------- canvas textures ----------
  function paperURL(N, base, amp, fibres, seed) {
    const cv = document.createElement('canvas'); cv.width = cv.height = N; const cx = cv.getContext('2d'), r = rngOf(seed);
    cx.fillStyle = base; cx.fillRect(0, 0, N, N);
    const im = cx.getImageData(0, 0, N, N);
    for (let i = 0; i < N * N; i++) { const k = 1 + (r() - 0.5) * amp; im.data[i * 4] *= k; im.data[i * 4 + 1] *= k; im.data[i * 4 + 2] *= k; }
    cx.putImageData(im, 0, 0);
    for (let i = 0; i < fibres; i++) { const x = r() * N, y = r() * N, a = r() * 6.28, l = 2 + r() * 9; cx.strokeStyle = r() < 0.55 ? 'rgba(255,255,255,.16)' : 'rgba(90,70,40,.07)'; cx.lineWidth = 0.5 + r() * 0.5; cx.beginPath(); cx.moveTo(x, y); cx.quadraticCurveTo(x + Math.cos(a + 1) * l * 0.5, y + Math.sin(a + 1) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); cx.stroke(); }
    return cv.toDataURL();
  }
  // the leaf's grain, as a transparent tile over the card's tone (so it tiles at any tray size)
  function grainURL(N, seed) {
    const cv = document.createElement('canvas'); cv.width = cv.height = N; const cx = cv.getContext('2d'), r = rngOf(seed);
    const im = cx.createImageData(N, N);
    for (let i = 0; i < N * N; i++) { const v = r(); const lt = v > 0.5; im.data[i * 4] = lt ? 255 : 70; im.data[i * 4 + 1] = lt ? 252 : 56; im.data[i * 4 + 2] = lt ? 240 : 30; im.data[i * 4 + 3] = Math.round(Math.abs(v - 0.5) * 2 * 22); }
    cx.putImageData(im, 0, 0);
    for (let i = 0; i < N / 2; i++) { const x = r() * N, y = r() * N, a = r() * 6.28, l = 2 + r() * 9; cx.strokeStyle = r() < 0.55 ? 'rgba(255,255,255,.22)' : 'rgba(90,70,40,.08)'; cx.lineWidth = 0.5 + r() * 0.5; cx.beginPath(); cx.moveTo(x, y); cx.quadraticCurveTo(x + Math.cos(a + 1) * l * 0.5, y + Math.sin(a + 1) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); cx.stroke(); }
    return cv.toDataURL();
  }
  // foxing: a few pale brown age spots, stretched over the whole leaf
  function foxURL(W, Hh, seed) {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = Hh; const cx = cv.getContext('2d'), r = rngOf(seed);
    for (let i = 0; i < 10; i++) { const x = 30 + r() * (W - 50), y = r() * Hh, s = 1 + r() * 3.5; const fg = cx.createRadialGradient(x, y, 0, x, y, s * 2.4); fg.addColorStop(0, 'rgba(150,105,50,.28)'); fg.addColorStop(1, 'rgba(150,105,50,0)'); cx.fillStyle = fg; cx.fillRect(x - s * 3, y - s * 3, s * 6, s * 6); }
    return cv.toDataURL();
  }
  // the linen hinge stub down the left edge, with three punched holes
  function stubURL() {
    const k = 2, W = 34, Hh = 712, cv = document.createElement('canvas'); cv.width = (W + 3) * k; cv.height = Hh * k; const cx = cv.getContext('2d'), r = rngOf(77);
    cx.scale(k, k);
    cx.fillStyle = '#d8cfb8'; cx.fillRect(0, 0, W, Hh);
    for (let y = 0; y < Hh; y += 1.6) { cx.fillStyle = `rgba(80,66,40,${0.05 + r() * 0.06})`; cx.fillRect(0, y, W, 0.7); }
    for (let x = 0; x < W; x += 1.6) { cx.fillStyle = `rgba(255,255,255,${0.04 + r() * 0.06})`; cx.fillRect(x, 0, 0.7, Hh); }
    cx.fillStyle = 'rgba(70,55,30,.25)'; cx.fillRect(W - 1, 0, 1.2, Hh); cx.fillStyle = 'rgba(255,255,255,.35)'; cx.fillRect(W + 0.2, 0, 1, Hh);
    for (const y of [96, 356, 616]) {
      cx.fillStyle = '#2a2b27'; cx.beginPath(); cx.arc(17, y, 6.5, 0, 7); cx.fill();
      const hg = cx.createRadialGradient(18, y + 1.5, 2, 17, y, 6.5); hg.addColorStop(0, 'rgba(60,62,56,1)'); hg.addColorStop(1, 'rgba(20,20,18,1)'); cx.fillStyle = hg; cx.beginPath(); cx.arc(17, y, 6.5, 0, 7); cx.fill();
      cx.strokeStyle = 'rgba(0,0,0,.35)'; cx.lineWidth = 1.5; cx.beginPath(); cx.arc(17, y, 6.5, 0, 7); cx.stroke();
      cx.strokeStyle = 'rgba(255,255,255,.35)'; cx.lineWidth = 0.7; cx.beginPath(); cx.arc(17, y, 7.4, 0.2, 2.2); cx.stroke();
    }
    return cv.toDataURL();
  }
  // printed heading and footer of the leaf (text, so drawn when its fonts are in; redrawn once they arrive)
  const fontsIn = () => { try { return document.fonts.check('24px "IM Fell English SC"') && document.fonts.check('italic 12px "IM Fell English"') && document.fonts.check('12px "Caveat"'); } catch (e) { return true; } };
  const bandCache = {};
  function bandsURL(ready) {
    const key = ready ? 'y' : 'n'; if (bandCache[key]) return bandCache[key];
    const k = 2, W = 736, X = 386;
    const top = document.createElement('canvas'); top.width = W * k; top.height = 64 * k; let cx = top.getContext('2d'); cx.scale(k, k); cx.textAlign = 'center';
    cx.fillStyle = '#2a2824'; cx.font = `24px "IM Fell English SC", Georgia, serif`; try { cx.letterSpacing = '7px'; } catch (e) {}
    cx.fillText(ready ? 'Vowel Islands' : 'VOWEL ISLANDS', X + 3.5, 36);
    try { cx.letterSpacing = '0px'; } catch (e) {}
    cx.fillStyle = '#4a463e'; cx.font = `italic 12.5px "IM Fell English", Georgia, serif`;
    cx.fillText('1938–52.  Lettered Pictorials.  Recess.  Perf. 13½.  Wmk. Mult. Hexagon.', X, 54);
    const bot = document.createElement('canvas'); bot.width = W * k; bot.height = 30 * k; cx = bot.getContext('2d'); cx.scale(k, k); cx.textAlign = 'center';
    cx.fillStyle = '#6b665a'; cx.font = `10px "IM Fell English SC", Georgia, serif`; try { cx.letterSpacing = '2.5px'; } catch (e) {}
    cx.fillText('— 47 —', X, 19);
    try { cx.letterSpacing = '0px'; } catch (e) {}
    cx.textAlign = 'end'; cx.fillStyle = '#857f72'; cx.font = `500 12px Caveat, cursive`; cx.fillText('Pl. 1A — hinged, lightly toned', W - 36, 19);
    return (bandCache[key] = [top.toDataURL(), bot.toDataURL()]);
  }

  // ---------- one stamp drawn on a canvas (for the celebration) ----------
  function stampSprite(fill, letter, n, px) {
    geometry();
    const s = px / 50, size = Math.ceil(px * 2.3), cv = document.createElement('canvas'); cv.width = cv.height = size;
    const x = cv.getContext('2d'), ink = inkOf(fill), deep = shade(ink, -0.42), perf = new Path2D(G.perf[n % NPERF]);
    x.translate(size / 2, size / 2); x.scale(s, s);
    x.save(); x.translate(1.2, 2.6); x.filter = `blur(${f1(2.2 * s)}px)`; x.fillStyle = 'rgba(50,35,15,.38)'; x.fill(perf); x.restore();
    x.fillStyle = '#f5efdf'; x.fill(perf);
    x.save(); x.clip(perf);
    x.strokeStyle = ink; x.fillStyle = ink;
    x.globalAlpha = 0.1; x.beginPath(); hexV(0, 0, 38.4).forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); x.fill(); x.globalAlpha = 1;
    const hx = (r, w) => { x.lineWidth = w; x.beginPath(); hexV(0, 0, r).forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); x.stroke(); };
    x.save(); x.beginPath(); hexV(0, 0, 31.4).forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); x.clip(); x.lineWidth = 0.4; x.stroke(new Path2D(G.lattice)); x.restore();
    x.lineWidth = 0.46; x.stroke(new Path2D(G.rope)); hx(38, 1.15); hx(36.55, 0.35); hx(31.6, 0.8);
    x.fill(new Path2D(G.garter), 'evenodd');
    for (const st of G.stars) { x.fillStyle = ink; x.beginPath(); x.arc(st.cx, st.cy, 2.7, 0, 7); x.fill(); x.fillStyle = PAPER; x.fill(new Path2D(st.d)); }
    x.fillStyle = ink; x.beginPath(); x.arc(0, 28.4, 10.1, 0, 7); x.fill(); x.fillStyle = PAPER; x.beginPath(); x.arc(0, 28.4, 8.6, 0, 7); x.fill();
    x.fillStyle = deep; x.font = `900 ${n > 9 ? 13 : 16}px ${BODONI}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), 0, 29.4);
    x.fillStyle = PAPER; x.beginPath(); x.arc(0, VC, 20.75, 0, 7); x.fill();
    x.save(); x.beginPath(); x.arc(0, VC, 20.75, 0, 7); x.clip(); x.strokeStyle = BLACK; G.sky.forEach((d, k) => { x.lineWidth = [0.15, 0.19, 0.24, 0.32][k]; x.stroke(new Path2D(d)); }); x.restore();
    x.strokeStyle = BLACK; x.lineWidth = 0.55; x.beginPath(); x.arc(0, VC, 20.5, 0, 7); x.stroke();
    x.font = `900 32px ${BODONI}`; x.lineJoin = 'round'; x.lineWidth = 2.8; x.strokeStyle = PAPER; x.strokeText(letter, 0, VC + 1.6); x.fillStyle = BLACK; x.fillText(letter, 0, VC + 1.6);
    const cg = x.createLinearGradient(-45, -45, 45, 45); cg.addColorStop(0, 'rgba(255,255,255,.1)'); cg.addColorStop(0.35, 'rgba(255,255,255,0)'); cg.addColorStop(0.85, 'rgba(90,64,32,0)'); cg.addColorStop(1, 'rgba(90,64,32,.07)');
    x.fillStyle = cg; x.fill(perf);
    x.restore();
    return cv;
  }

  // the gummed back of a stamp, for when one turns over in the air
  function gumSprite(px) {
    geometry();
    const s = px / 50, size = Math.ceil(px * 2.3), cv = document.createElement('canvas'); cv.width = cv.height = size;
    const x = cv.getContext('2d'), perf = new Path2D(G.perf[3]);
    x.translate(size / 2, size / 2); x.scale(-s, s);
    x.save(); x.translate(-1.2, 2.6); x.filter = `blur(${f1(2.2 * s)}px)`; x.fillStyle = 'rgba(50,35,15,.38)'; x.fill(perf); x.restore();
    x.fillStyle = '#e9dcbc'; x.fill(perf);
    const gg = x.createLinearGradient(-40, -40, 40, 40); gg.addColorStop(0, 'rgba(255,250,225,.55)'); gg.addColorStop(0.5, 'rgba(220,200,150,.18)'); gg.addColorStop(1, 'rgba(255,250,225,.4)');
    x.fillStyle = gg; x.fill(perf);
    x.save(); x.clip(perf); x.strokeStyle = 'rgba(150,120,70,.12)'; x.lineWidth = 0.5; for (let y = -46; y < 46; y += 3.2) { x.beginPath(); x.moveTo(-46, y); x.lineTo(46, y + 6); x.stroke(); } x.restore();
    x.fillStyle = 'rgba(255,253,244,.6)'; x.strokeStyle = 'rgba(190,176,140,.8)'; x.lineWidth = 0.5; x.fillRect(-11, -36, 22, 11); x.strokeRect(-11, -36, 22, 11);   // the hinge still on it
    return cv;
  }

  // the stamp body's pieces, kept on the tile object so this medium's letter and count land on the same (askew) stamp
  const KEY = '__' + ID;

  const M = {
    id: ID,
    name: 'Engraved Stamp',
    blurb: 'The Vowel Islands, 1938: recess-printed stamps, each value its own ink, hinged into an album.',
    fonts: ['Bodoni Moda:opsz,wght@6..96,900', 'Old Standard TT:wght@700', 'IM Fell English SC', 'IM Fell English:ital@1', 'Barlow Condensed:wght@700', 'Caveat:wght@500'],
    ramp: RAMP,
    names: { palette: 'Colony Inks', tray: 'Album Leaf', finish: 'Hinged Stamp', font: 'Centre Plate', counts: 'Duty Tablet', walls: 'Album Rule', trail: 'Wavy Cancel', party: 'Loose Stamps' },

    build(H) {
      geometry();
      this.papers = ['#f7f3e6', '#f3ead2', '#eeebe0'].map((c, i) => paperURL(128, c, 0.07, 70, 9 + i));
      this.grain = grainURL(192, 31);
      this.fox = foxURL(512, 496, 77);
      this.stub = stubURL();
    },

    defs(defs, H) {
      if (defs.querySelector('#' + P + 'frm')) return;
      const g0 = geometry();
      // the frame plate, in the value's ink (currentColor): engine-turned ground, rope border, garter, tablet, stars
      const s = mk('symbol', { id: P + 'frm', overflow: 'visible' }, defs);
      const g = mk('g', { fill: 'none', stroke: 'currentColor' }, s);
      mk('clipPath', { id: P + 'field' }, defs).append(mk('polygon', { points: hexS(0, 0, 31.4) }));
      mk('path', { d: g0.lattice, 'stroke-width': 0.4, 'clip-path': `url(#${P}field)` }, g);
      mk('path', { d: g0.rope, 'stroke-width': 0.46 }, g);
      mk('polygon', { points: hexS(0, 0, 38), 'stroke-width': 1.15 }, g);
      mk('polygon', { points: hexS(0, 0, 36.55), 'stroke-width': 0.35 }, g);
      mk('polygon', { points: hexS(0, 0, 31.6), 'stroke-width': 0.8 }, g);
      mk('path', { d: g0.garter, fill: 'currentColor', stroke: 'none', 'fill-rule': 'evenodd' }, s);
      mk('clipPath', { id: P + 'gar' }, defs).append(mk('path', { d: g0.garter, 'clip-rule': 'evenodd' }));
      mk('path', { d: g0.garHatch, stroke: PAPER, 'stroke-width': 0.16, opacity: 0.5, 'clip-path': `url(#${P}gar)` }, s);
      mk('circle', { cx: 0, cy: VC, r: 25.55, fill: 'none', stroke: PAPER, 'stroke-width': 0.32 }, s);
      mk('circle', { cx: 0, cy: VC, r: 21.35, fill: 'none', stroke: PAPER, 'stroke-width': 0.32 }, s);
      mk('path', { id: P + 'arcTop', d: arc(0, VC, 22.2, 198, 342), fill: 'none' }, defs);
      mk('path', { id: P + 'arcBL', d: arc(0, VC, 25.0, 172, 112), fill: 'none' }, defs);
      mk('path', { id: P + 'arcBR', d: arc(0, VC, 25.0, 68, 8), fill: 'none' }, defs);
      const tt = mk('text', { 'font-family': "'Old Standard TT',Georgia,serif", 'font-weight': 700, 'font-size': 4.3, fill: PAPER, 'letter-spacing': 0.62, 'text-anchor': 'middle' }, s);
      mk('textPath', { href: `#${P}arcTop`, startOffset: '50%' }, tt).textContent = 'VOWEL ISLANDS';
      mk('circle', { cx: 0, cy: 28.4, r: 10.1, fill: 'currentColor', stroke: 'none' }, s);
      mk('circle', { cx: 0, cy: 28.4, r: 8.6, fill: PAPER, stroke: 'none' }, s);
      mk('circle', { cx: 0, cy: 28.4, r: 7.95, fill: 'none', stroke: 'currentColor', 'stroke-width': 0.3 }, s);
      for (const st of g0.stars) { mk('circle', { cx: st.cx, cy: st.cy, r: 2.7, fill: 'currentColor', stroke: 'none' }, s); mk('path', { d: st.d, fill: PAPER, stroke: 'none' }, s); }
      // the duty tablet alone, for this medium's count on someone else's tile
      const tb = mk('symbol', { id: P + 'tab', overflow: 'visible' }, defs);
      mk('circle', { cx: 0, cy: 0, r: 10.1, fill: 'currentColor' }, tb);
      mk('circle', { cx: 0, cy: 0, r: 8.6, fill: PAPER }, tb);
      mk('circle', { cx: 0, cy: 0, r: 7.95, fill: 'none', stroke: 'currentColor', 'stroke-width': 0.3 }, tb);
      // the centre plate, printed separately in black: sky ruling behind the letter, heavier toward the foot
      const v = mk('symbol', { id: P + 'vig', overflow: 'visible' }, defs);
      mk('clipPath', { id: P + 'vigclip' }, defs).append(mk('circle', { cx: 0, cy: VC, r: 20.75 }));
      g0.sky.forEach((d, k) => mk('path', { d, stroke: 'currentColor', 'stroke-width': [0.15, 0.19, 0.24, 0.32][k], 'clip-path': `url(#${P}vigclip)` }, v));
      mk('circle', { cx: 0, cy: VC, r: 20.5, fill: 'none', stroke: 'currentColor', 'stroke-width': 0.55 }, v);
      mk('clipPath', { id: P + 'reentry' }, defs).append(mk('polygon', { points: '-40,-40 40,-40 40,-24 -40,-6' }));
      // perforated outlines, shared
      g0.perf.forEach((d, k) => mk('path', { id: P + 'perf' + k, d }, defs));
      // three papers: the set was printed over years, bright white to cream to a greyer wartime stock
      this.papers.forEach((u, i) => { const pp = mk('pattern', { id: P + 'paper' + i, patternUnits: 'userSpaceOnUse', width: 48, height: 48 }, defs); mk('image', { href: u, width: 48, height: 48 }, pp); });
      const cg = mk('linearGradient', { id: P + 'curl', x1: 0, y1: 0, x2: 1, y2: 1 }, defs);
      [[0, '#fff', 0.1], [0.35, '#fff', 0], [0.85, '#5a4020', 0], [1, '#5a4020', 0.07]].forEach(([o, c, a]) => mk('stop', { offset: o, 'stop-color': c, 'stop-opacity': a }, cg));
      const tg = mk('radialGradient', { id: P + 'tone' }, defs);
      [[0, '#a8743a', 0.45], [0.55, '#b58a4f', 0.18], [1, '#b58a4f', 0]].forEach(([o, c, a]) => mk('stop', { offset: o, 'stop-color': c, 'stop-opacity': a }, tg));
      // the print: a hair of wobble and ink-spread in every line, the ink standing proud of the paper; the stamp lies on the leaf
      const filt = (id, lift) => {
        const sh = mk('filter', { id: P + id, x: '-10%', y: '-10%', width: '120%', height: '120%', 'color-interpolation-filters': 'sRGB' }, defs);
        // (the preview also wobbled every line with turbulence at scale .42; it can't be seen at board size and doubled the paint cost)
        mk('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: 0.1, result: 'soft' }, sh);
        mk('feColorMatrix', { in: 'soft', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -.33 -.55 -.12 0 .96', result: 'h0' }, sh);
        mk('feComposite', { in: 'h0', in2: 'SourceAlpha', operator: 'in', result: 'h' }, sh);
        mk('feOffset', { in: 'h', dx: 0.26, dy: 0.32, result: 'hs' }, sh);
        mk('feFlood', { 'flood-color': '#2a1d0c', 'flood-opacity': 0.32, result: 'sc' }, sh);
        mk('feComposite', { in: 'sc', in2: 'hs', operator: 'in', result: 'is0' }, sh);
        mk('feComposite', { in: 'is0', in2: 'h', operator: 'out', result: 'inkshadow' }, sh);
        const mg = mk('feMerge', { result: 'lit' }, sh); mk('feMergeNode', { in: 'soft' }, mg); mk('feMergeNode', { in: 'inkshadow' }, mg);
        if (lift) mk('feDropShadow', { in: 'lit', dx: 0.5, dy: 1.1, stdDeviation: 0.9, 'flood-color': '#3a2c18', 'flood-opacity': 0.42 }, sh);
      };
      filt('lie', true); filt('ink', false);
      // postmark ink: patchy where the die met the perfs and the ink ran thin
      const pk = mk('filter', { id: P + 'pmark', x: '-5%', y: '-5%', width: '110%', height: '110%' }, defs);
      mk('feTurbulence', { type: 'fractalNoise', baseFrequency: 0.42, numOctaves: 2, seed: 11, result: 'n' }, pk);
      mk('feColorMatrix', { in: 'n', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -3.4 0 0 0 2.75', result: 'm' }, pk);
      mk('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: 0.9, xChannelSelector: 'R', yChannelSelector: 'G', result: 'd' }, pk);
      mk('feComposite', { in: 'd', in2: 'm', operator: 'in' }, pk);
      mk('path', { id: P + 'cdsTop', d: arc(0, 0, 27.3, 180, 360), fill: 'none' }, defs);
      // the album leaf's printed quadrille, in board units under the stamps
      const q = mk('pattern', { id: P + 'quad', patternUnits: 'userSpaceOnUse', width: 10.9, height: 10.9 }, defs);
      mk('path', { d: 'M0 .2H10.9M.2 0V10.9', stroke: 'rgb(120,138,128)', 'stroke-opacity': 0.34, 'stroke-width': 0.48, fill: 'none' }, q);
    },

    tray: {
      // the empty slot a used-up tile leaves: it belongs to the tray, so any tiles on this tray leave this
      gone(g, t, H) {
        // the stamp was lifted: a paler ghost where the leaf didn't tone, a torn hinge with a sliver of stamp, a pencilled note
        const rnd = seedOf(t, 2), { x, y } = t;
        mk('polygon', { points: hexS(x + 0.4, y + 0.5, 43.4), fill: '#fbf7ea', opacity: 0.42 }, g);
        mk('polygon', { points: hexS(x + 0.4, y + 0.5, 43.4), fill: 'none', stroke: '#a89770', 'stroke-width': 0.5, opacity: 0.45, 'stroke-dasharray': '1.6 1.1' }, g);
        const hg = mk('g', { transform: `translate(${f1(x)} ${f1(y - 22)}) rotate(${f1((rnd() - 0.5) * 10)})` }, g);
        mk('rect', { x: -10, y: -5, width: 20, height: 9.5, fill: '#fffdf4', opacity: 0.62, stroke: '#cbbf9f', 'stroke-width': 0.35 }, hg);
        mk('path', { d: 'M-10 -.3L10 -.3', stroke: '#b9ab86', 'stroke-width': 0.35 }, hg);
        mk('path', { d: 'M-8.6 4.5L-7.8 2.7L-5.4 3.5L-3.3 2.4L-1 3.6L1.6 2.5L4.2 3.3L6.5 2.4L8.3 3.6L8.6 4.5Z', fill: PAPER, stroke: '#b9ab86', 'stroke-width': 0.25 }, hg);
        let sl = RAMP[0]; try { sl = inkOf(H.fill(1)); } catch (e) {}
        mk('path', { d: 'M-7.4 4.4L-6.2 3.6L7.4 3.5L8 4.4Z', fill: sl, opacity: 0.7 }, hg);
        mk('text', { x: f1(x + 1), y: f1(y + 10), 'text-anchor': 'middle', 'font-family': 'Caveat,cursive', 'font-weight': 500, 'font-size': 11, fill: '#7c776c', opacity: 0.85, transform: `rotate(${f1((rnd() - 0.5) * 6 - 2)} ${f1(x)} ${f1(y)})` }, g).textContent = `No. ${t.i + 1}`;
        mk('text', { x: f1(x), y: f1(y + 22), 'text-anchor': 'middle', 'font-family': 'Caveat,cursive', 'font-weight': 500, 'font-size': 8, fill: '#8a857a', opacity: 0.75 }, g).textContent = 'used up';
      },
      light: true,
      apply(el, H) {
        const ready = fontsIn(), [top, bot] = bandsURL(ready);
        el.style.background = [
          `url(${top}) no-repeat 0 0 / 100% auto`,
          `url(${bot}) no-repeat 0 100% / 100% auto`,
          `url(${M.stub}) no-repeat 0 0 / auto 100%`,
          `url(${M.fox}) no-repeat 0 0 / 100% 100%`,
          `url(${M.grain}) repeat 0 0 / 192px 192px`,
          'radial-gradient(85% 80% at 55% 45%, #f1ead6, #e4d8bb)',
        ].join(', ');
        el.style.backgroundColor = '#ece3cb';
        el.style.borderRadius = '3px';
        el.style.border = '0';
        el.style.color = '#2a2824';
        // the leaf needs a band for its printed heading, a stub on the left and a foot for the page number
        el.style.padding = '8.4% 2.6% 4.2% 6%';
        el.style.boxShadow = H.dark()
          ? '0 1px 0 rgba(255,255,255,.25) inset, 0 2px 3px rgba(0,0,0,.45), 0 22px 40px rgba(0,0,0,.5)'
          : '0 1px 0 rgba(255,255,255,.4) inset, 0 2px 3px rgba(60,45,20,.3), 0 16px 32px rgba(60,45,20,.28)';
        if (!ready && !M.trayWait) {
          M.trayWait = true;
          try {
            Promise.all(['24px "IM Fell English SC"', 'italic 12px "IM Fell English"', '500 12px "Caveat"'].map((f) => document.fonts.load(f))).then(() => {
              if (el.classList.contains('mtray') && el.style.backgroundImage.indexOf(M.stub) >= 0 && fontsIn()) M.tray.apply(el, H);
            }).catch(() => {});
          } catch (e) {}
        }
      },
      under(g, H, info) {
        const cs = info.cells; if (!cs.length) return;
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
        for (const c of cs) { x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x); y0 = Math.min(y0, c.y); y1 = Math.max(y1, c.y); }
        const S = H.S || 50; x0 -= S; x1 += S; y0 -= S; y1 += S;
        mk('rect', { x: f1(x0 - 2.5), y: f1(y0 - 2.5), width: f1(x1 - x0 + 5), height: f1(y1 - y0 + 5), fill: `url(#${P}quad)` }, g);
        mk('rect', { x: f1(x0 - 4.6), y: f1(y0 - 4.6), width: f1(x1 - x0 + 9.2), height: f1(y1 - y0 + 9.2), fill: 'none', stroke: 'rgba(60,62,60,.75)', 'stroke-width': 0.8 }, g);
        mk('rect', { x: f1(x0 - 6.6), y: f1(y0 - 6.6), width: f1(x1 - x0 + 13.2), height: f1(y1 - y0 + 13.2), fill: 'none', stroke: 'rgba(60,62,60,.75)', 'stroke-width': 0.34 }, g);
      },
    },

    finish: {
      tile(g, t, H) {
        const rnd = seedOf(t, 0), { x, y } = t;
        const rot = (rnd() - 0.5) * 2.6, ox = (rnd() - 0.5) * 0.9, oy = (rnd() - 0.5) * 0.9;      // hinged by hand: never quite square
        const s = mk('g', { transform: `translate(${f1(x + ox)} ${f1(y + oy)}) rotate(${f1(rot)})`, filter: `url(#${P}lie)` }, g);
        const pv = Math.floor(rnd() * NPERF), pp = Math.floor(rnd() * 3);
        mk('use', { href: `#${P}perf${pv}`, fill: `url(#${P}paper${pp})` }, s);
        // centring: the design never sits dead centre inside the perfs; shade: every printing differs a little
        const base = inkOf(t.fill), cx = (rnd() - 0.5) * 3.4, cy = (rnd() - 0.5) * 3.0, ink = shade(base, (rnd() - 0.5) * 0.16), deep = shade(base, -0.42);
        const d = mk('g', { transform: `translate(${f1(cx)} ${f1(cy)})`, color: ink, opacity: f1(0.86 + rnd() * 0.14) }, s);
        mk('polygon', { points: hexS(0, 0, 38.4), fill: ink, opacity: f1(0.05 + rnd() * 0.09) }, d);
        mk('use', { href: `#${P}frm` }, d);
        if (rnd() < 0.2) mk('use', { href: `#${P}frm`, x: f1(0.35 + rnd() * 0.3), y: f1(-0.3 - rnd() * 0.3), opacity: 0.3, 'clip-path': `url(#${P}reentry)` }, d);   // a re-entry
        if (t.blind) {   // no value under the blind rule: the tablet carries a little ornament instead
          let st = ''; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 1.6 : 4.2; st += (i ? 'L' : 'M') + PT([Math.cos(a) * r, 28.4 + Math.sin(a) * r]); }
          mk('path', { d: st + 'Z', fill: deep }, d);
        }
        // the black centre plate, a second pass through the press: its register drifts against the frame
        const v = mk('g', { transform: `translate(${f1((rnd() - 0.5) * 1.3)} ${f1((rnd() - 0.5) * 1.3)})`, color: BLACK }, d);
        mk('use', { href: `#${P}vig` }, v);
        if (rnd() < 0.32) { const a = rnd() * 6.28, r = 26 + rnd() * 10; mk('ellipse', { cx: f1(Math.cos(a) * r), cy: f1(Math.sin(a) * r), rx: f1(3 + rnd() * 5), ry: f1(2.5 + rnd() * 4), fill: `url(#${P}tone)` }, s); }   // tropical toning
        mk('use', { href: `#${P}perf${pv}`, fill: `url(#${P}curl)` }, s);
        t[KEY] = { d, v, ink, deep };
        if (t.sel) {
          // a circular date-stamp struck on the nose of each traced stamp; the die rocked, so its foot barely printed
          const r2 = seedOf(t, 7), rr = (r2() - 0.5) * 40;
          const c = mk('g', { filter: `url(#${P}pmark)` }, g);
          const cds = mk('g', { transform: `translate(${f1(x + (r2() - 0.5) * 4)} ${f1(y - 1 + (r2() - 0.5) * 3)}) rotate(${f1(rr)})`, fill: 'none', stroke: CANCEL }, c);
          const foot = 90 - rr;
          mk('path', { d: arc(0, 0, 33, foot + 40, foot + 320, 60), 'stroke-width': 1.45, opacity: 0.85 }, cds);
          mk('path', { d: arc(0, 0, 25.3, foot + 34, foot + 326, 60), 'stroke-width': 0.75, opacity: 0.85 }, cds);
          const tx = mk('text', { 'font-family': "'Barlow Condensed',sans-serif", 'font-weight': 700, 'font-size': 5.3, fill: CANCEL, stroke: 'none', 'letter-spacing': 0.75, 'text-anchor': 'middle' }, cds);
          mk('textPath', { href: `#${P}cdsTop`, startOffset: '50%' }, tx).textContent = 'PORT SERIF · 6 DE 38';
        }
      },
      ink(t, H) { return BLACK; },   // classic letters sit on the paper vignette and counts on the paper tablet
    },

    font: {
      letter(g, t, H) {
        const e = t[KEY], L = t.letter || '?';
        const attrs = { x: 0, y: VC + 0.6, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': BODONI, 'font-weight': 900, 'font-size': 32.5, style: "font-variation-settings:'opsz' 6", fill: BLACK, stroke: PAPER, 'stroke-width': 2.8, 'stroke-linejoin': 'round', 'paint-order': 'stroke' };
        // Bodoni's hairlines vanish at small sizes (Safari draws them thinner still, so N and V read as slashes): the smallest
        // optical size plus a thin ink outline gives the uprights body. The paper halo goes first, the inked letter over it.
        const ink = Object.assign({}, attrs, { stroke: BLACK, 'stroke-width': 1, 'paint-order': 'normal' });
        const glyph = (parent) => { mk('text', attrs, parent).textContent = L; mk('text', ink, parent).textContent = L; };
        if (e) { glyph(e.v); return; }
        // on someone else's tile: bring the centre plate along, a paper roundel with its sky ruling
        const c = mk('g', { transform: `translate(${f1(t.x)} ${f1(t.y - 2)})`, color: BLACK, filter: `url(#${P}ink)` }, g);
        mk('circle', { cx: 0, cy: VC, r: 21.6, fill: PAPER, stroke: 'rgba(40,30,15,.28)', 'stroke-width': 0.6 }, c);
        mk('use', { href: `#${P}vig` }, c);
        glyph(c);
      },
    },

    counts: {
      count(g, t, H) {
        const e = t[KEY], n = t.n, two = n > 9;
        const num = (parent, fill) => mk('text', { x: 0, y: 28.9, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': BODONI, 'font-weight': 900, 'font-size': two ? 13.2 : 16.2, 'font-variation-settings': "'opsz' 14", fill, 'letter-spacing': two ? -0.4 : 0 }, parent);
        if (e) {
          // the value in words runs round the garter; the figure sits in the duty tablet
          const tw = mk('text', { 'font-family': "'Old Standard TT',Georgia,serif", 'font-weight': 700, 'font-size': 3.9, fill: PAPER, 'letter-spacing': 0.5, 'text-anchor': 'middle' }, e.d);
          mk('textPath', { href: `#${P}arcBL`, startOffset: '50%' }, tw).textContent = WORDS[n - 1] || String(n);
          const tr = mk('text', { 'font-family': "'Old Standard TT',Georgia,serif", 'font-weight': 700, 'font-size': 3.9, fill: PAPER, 'letter-spacing': 0.5, 'text-anchor': 'middle' }, e.d);
          mk('textPath', { href: `#${P}arcBR`, startOffset: '50%' }, tr).textContent = n === 1 ? 'WORD' : 'WORDS';
          num(e.d, e.deep).textContent = n;
          return;
        }
        // on someone else's tile: the duty tablet comes too, in this value's own ink
        const ink = RAMP[Math.min(Math.max(n, 1), 9) - 1];
        const c = mk('g', { transform: `translate(${f1(t.x)} ${f1(t.y - 2)})`, color: ink, filter: `url(#${P}ink)` }, g);
        mk('use', { href: `#${P}tab`, y: 28.4 }, c);
        num(c, shade(ink, -0.42)).textContent = n;
      },
    },

    walls: {
      wall(g, w, H) {
        // the album's printed thick-and-thin rule, run unbroken between the stamp spaces (on a strip of bare leaf, so it holds on dark tiles)
        const pts = []; for (let i = 0; i + 1 < w.length; i += 2) pts.push([w[i], w[i + 1]]);
        if (pts.length < 2) return;
        const ext = (p, q, l) => { const L = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; return [p[0] + (p[0] - q[0]) / L * l, p[1] + (p[1] - q[1]) / L * l]; };
        const E = [ext(pts[0], pts[1], 1.5), ...pts.slice(1, -1), ext(pts[pts.length - 1], pts[pts.length - 2], 1.5)];
        const line = (q) => q.map(PT).join(' ');
        mk('polyline', { points: line(E), fill: 'none', stroke: '#efe7d2', 'stroke-opacity': 0.8, 'stroke-width': 9.2, 'stroke-linejoin': 'miter', 'stroke-linecap': 'butt' }, g);
        mk('polyline', { points: line(E), fill: 'none', stroke: RULE, 'stroke-width': 3.4, 'stroke-linejoin': 'miter', 'stroke-linecap': 'butt' }, g);
        for (const o of [-3.15, 3.15]) mk('polyline', { points: line(offsetLine(E, o)), fill: 'none', stroke: RULE, 'stroke-width': 0.65, 'stroke-linejoin': 'miter' }, g);
      },
    },

    trail: {
      trail(g, pts, H, info) {
        if (!pts || pts.length < 2) return;
        // a wavy-line machine cancellation ties the traced stamps together
        g.setAttribute('filter', `url(#${P}pmark)`);
        const ext = (p, q, l) => { const L = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; return [p[0] + (p[0] - q[0]) / L * l, p[1] + (p[1] - q[1]) / L * l]; };
        const S = sampleSmooth([ext(pts[0], pts[1], 18), ...pts, ext(pts[pts.length - 1], pts[pts.length - 2], 22)], 1.1);
        const ds = [-7.4, -2.5, 2.5, 7.4].map((o) => {
          let d = '';
          for (let i = 0; i < S.length; i++) {
            const p = S[i], q = S[Math.min(i + 1, S.length - 1)], r = S[Math.max(i - 1, 0)], L = Math.hypot(q[0] - r[0], q[1] - r[1]) || 1, nx = -(q[1] - r[1]) / L, ny = (q[0] - r[0]) / L;
            const off = o + 1.5 * Math.sin(p[2] / 14 * Math.PI * 2);
            d += (i ? 'L' : 'M') + PT([p[0] + nx * off, p[1] + ny * off]);
          }
          return d;
        });
        // a pale hairline under each line keeps the cancel legible on dark ink and dark tiles
        mk('path', { d: ds.join(''), fill: 'none', stroke: '#f3ecd9', 'stroke-width': 2.1, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.34 }, g);
        for (const d of ds) mk('path', { d, fill: 'none', stroke: CANCEL, 'stroke-width': 0.95, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.74 }, g);
      },
    },

    party: {
      start(ctx, W, Ht, cx, cy, H, info) {
        // the leaf tips up: loose stamps, glassine hinges and perforation chads flutter down
        const R = Math.random, rp = (info && info.ramp && info.ramp.length ? info.ramp : RAMP), words = ((info && info.words) || 'VOWEL').replace(/[^A-Z]/gi, '').toUpperCase() || 'VOWEL';
        const bb = (info && info.board) || { left: cx - 250, top: cy - 230, width: 500, height: 460 };
        const unit = Math.max(16, Math.min(30, bb.width / 18));
        const sprites = [];
        for (let k = 0; k < 9; k++) sprites.push(stampSprite(rp[k % rp.length], words[k % words.length], k + 1, unit * 2));
        const back = gumSprite(unit * 2);
        const stamps = Array.from({ length: 24 }, (_, i) => ({
          x: bb.left - bb.width * 0.08 + R() * bb.width * 1.16, y: bb.top - bb.height * 0.55 + R() * bb.height * 1.25,
          vx: (R() - 0.5) * 1.6, vy: 1.6 + R() * 1.8, a: (R() - 0.5) * 1.2, va: (R() - 0.5) * 0.05, ph: R() * 6.28, fl: 0.6 + R() * 0.8,
          sp: sprites[i % sprites.length], sc: 0.62 + R() * 0.4, tum: R() < 0.35, sq: 0.55 + R() * 0.45, hinge: R() < 0.55, hr: (R() - 0.5) * 0.3,
        }));
        const hinges = Array.from({ length: 16 }, () => ({ x: bb.left - 40 + R() * (bb.width + 80), y: bb.top + R() * bb.height - R() * Ht * 0.5, vy: 0.9 + R() * 1.2, a: R() * 6.28, va: (R() - 0.5) * 0.06, ph: R() * 6.28, w: unit * (0.9 + R() * 0.4), h: unit * (0.42 + R() * 0.15) }));
        const chads = Array.from({ length: 150 }, () => ({ x: bb.left - 60 + R() * (bb.width + 120), y: bb.top - R() * Ht * 0.7 + R() * bb.height, vy: 2.4 + R() * 3, vx: (R() - 0.5) * 0.8, r: Math.max(1.2, unit * (0.06 + R() * 0.035)), ph: R() * 6.28 }));
        const S = sprites[0].width;
        return {
          dur: 3800, stillT: 1100,
          frame(t, k, fade) {
            for (const c of chads) {
              c.x += (c.vx + Math.sin(t / 260 + c.ph) * 0.4) * k; c.y += c.vy * k;
              ctx.fillStyle = '#f6f1e3'; ctx.strokeStyle = 'rgba(150,135,105,.9)'; ctx.lineWidth = 0.6;
              ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, 7); ctx.fill(); ctx.stroke();
            }
            for (const h of hinges) {
              h.y += h.vy * k; h.a += h.va * k; const sx = h.x + Math.sin(t / 520 + h.ph) * 26;
              ctx.save(); ctx.translate(sx, h.y); ctx.rotate(h.a + Math.sin(t / 400 + h.ph) * 0.5); ctx.scale(1, Math.cos(t / 330 + h.ph));
              ctx.fillStyle = 'rgba(255,253,244,.62)'; ctx.strokeStyle = 'rgba(190,176,140,.9)'; ctx.lineWidth = 0.7;
              ctx.fillRect(-h.w / 2, -h.h / 2, h.w, h.h); ctx.strokeRect(-h.w / 2, -h.h / 2, h.w, h.h);
              ctx.beginPath(); ctx.moveTo(-h.w / 2, -h.h * 0.05); ctx.lineTo(h.w / 2, -h.h * 0.05); ctx.stroke();
              ctx.restore();
            }
            for (const s of stamps) {
              s.x += (s.vx + Math.sin(t / 600 + s.ph) * 1.1 * s.fl) * k; s.y += s.vy * k; s.a += (s.va + Math.cos(t / 600 + s.ph) * 0.012) * k;
              const z = unit * 2 * 2.3 / S * s.sc;
              // most flutter face-up like leaves (foreshortened a little); a few tumble over and show their gummed backs
              const fc = s.tum ? Math.cos(t / 650 + s.ph) : 1, fx = s.tum ? Math.max(0.3, Math.abs(fc)) : s.sq + (1 - s.sq) * (0.5 + 0.5 * Math.cos(t / 800 + s.ph));
              ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a); ctx.scale(fx, 1);
              ctx.drawImage(fc >= 0 ? s.sp : back, -S * z / 2, -S * z / 2, S * z, S * z);
              if (s.hinge) { ctx.rotate(s.hr); const hw = unit * 1.05 * s.sc, hh = unit * 0.5 * s.sc, hy = -unit * 1.25 * s.sc; ctx.fillStyle = 'rgba(255,253,244,.7)'; ctx.strokeStyle = 'rgba(203,191,159,.95)'; ctx.lineWidth = 0.7; ctx.fillRect(-hw / 2, hy - hh / 2, hw, hh); ctx.strokeRect(-hw / 2, hy - hh / 2, hw, hh); }
              ctx.restore();
            }
          },
        };
      },
    },

    preview: {
      tray() {
        let grid = ''; for (let x = -16; x <= 28; x += 5) grid += `M${x} -21V21`; for (let y = -18; y <= 21; y += 5) grid += `M-18 ${y}H28`;
        return `<svg viewBox="-28 -21 56 42"><rect x="-28" y="-21" width="56" height="42" fill="#ece3cb"/><path d="${grid}" stroke="#788a80" stroke-opacity=".35" stroke-width=".4"/>`
          + `<rect x="-28" y="-21" width="8" height="42" fill="#d8cfb8"/><path d="M-20.2 -21V21" stroke="rgba(70,55,30,.35)" stroke-width=".5"/><circle cx="-24" cy="0" r="2.2" fill="#2a2b27"/>`
          + `<rect x="-16.5" y="-15" width="42" height="33" fill="none" stroke="#3c3e3c" stroke-width=".6"/><rect x="-17.6" y="-16.1" width="44.2" height="35.2" fill="none" stroke="#3c3e3c" stroke-width=".25"/>`
          + `<text x="4.5" y="-17.4" text-anchor="middle" font-family="'IM Fell English SC',Georgia,serif" font-size="3.6" letter-spacing=".9" fill="#2a2824">VOWEL ISLANDS</text></svg>`;
      },
      finish() { return previewStamp('#2459ad', 'A', 0, true, false); },
      font() {
        return `<svg viewBox="-28 -21 56 42">${skyDisc(-10, 0, 12)}${skyDisc(11, 0, 12)}`
          + `<text x="-10" y="1" text-anchor="middle" dominant-baseline="central" font-family="${BODONI.replace(/"/g, '')}" font-weight="900" font-size="18" fill="${BLACK}" stroke="${PAPER}" stroke-width="1.6" paint-order="stroke">A</text>`
          + `<text x="11" y="1" text-anchor="middle" dominant-baseline="central" font-family="${BODONI.replace(/"/g, '')}" font-weight="900" font-size="18" fill="${BLACK}" stroke="${PAPER}" stroke-width="1.6" paint-order="stroke">Q</text></svg>`;
      },
      counts() {
        return `<svg viewBox="-28 -21 56 42"><g transform="translate(-13 0)"><circle r="12" fill="${RAMP[0]}"/><circle r="10.2" fill="${PAPER}"/><circle r="9.4" fill="none" stroke="${RAMP[0]}" stroke-width=".4"/><text y="1" text-anchor="middle" dominant-baseline="central" font-family="${BODONI}" font-weight="900" font-size="17" fill="${shade(RAMP[0], -0.42)}">1</text></g>`
          + `<g transform="translate(13 0)"><circle r="12" fill="${RAMP[6]}"/><circle r="10.2" fill="${PAPER}"/><circle r="9.4" fill="none" stroke="${RAMP[6]}" stroke-width=".4"/><text y="1" text-anchor="middle" dominant-baseline="central" font-family="${BODONI}" font-weight="900" font-size="17" fill="${shade(RAMP[6], -0.42)}">7</text></g></svg>`;
      },
      walls() {
        const E = [[-20, -16], [-2, -6], [-2, 16]], line = (q) => q.map(PT).join(' ');
        return `<svg viewBox="-28 -21 56 42"><rect x="-28" y="-21" width="56" height="42" fill="#ece3cb"/><polyline points="${line(E)}" fill="none" stroke="${RULE}" stroke-width="3.4" stroke-linejoin="miter"/>`
          + [-3.15, 3.15].map((o) => `<polyline points="${line(offsetLine(E, o))}" fill="none" stroke="${RULE}" stroke-width=".65" stroke-linejoin="miter"/>`).join('') + '</svg>';
      },
      trail() {
        const ls = [-6, -2, 2, 6].map((o) => { let d = ''; for (let x = -28; x <= 28; x += 1) d += (x > -28 ? 'L' : 'M') + f1(x) + ' ' + f1(o + 1.6 * Math.sin(x / 9 * Math.PI * 2) + x * 0.12); return `<path d="${d}" fill="none" stroke="${CANCEL}" stroke-width=".9" opacity=".8"/>`; }).join('');
        return `<svg viewBox="-28 -21 56 42"><rect x="-28" y="-21" width="56" height="42" fill="#ece3cb"/>${ls}</svg>`;
      },
      party() {
        let ch = ''; const r = rngOf(1840); for (let i = 0; i < 16; i++) ch += `<circle cx="${f1((r() - 0.5) * 54)}" cy="${f1((r() - 0.5) * 40)}" r=".9" fill="${PAPER}" stroke="#b9ab8c" stroke-width=".3"/>`;
        return `<svg viewBox="-28 -21 56 42">${ch}<g transform="translate(-12 -6) rotate(-20) scale(.3)">${stampInner(RAMP[0], 'G', 1)}</g><g transform="translate(13 2) rotate(16) scale(.28)">${stampInner(RAMP[6], 'U', 7)}</g><g transform="translate(-2 13) rotate(32) scale(.24)">${stampInner(RAMP[4], 'L', 5)}</g></svg>`;
      },
    },
  };
  return M;

  // ---------- small vector stamps for the panel previews (no defs, no build) ----------
  function skyDisc(cx, cy, r) {
    let d = ''; for (let y = -r + 1; y < r; y += 1.6) { const w = Math.sqrt(r * r - y * y); d += `M${f1(cx - w)} ${f1(cy + y)}H${f1(cx + w)}`; }
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${PAPER}"/><path d="${d}" stroke="${BLACK}" stroke-width=".3"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${BLACK}" stroke-width=".7"/>`;
  }
  function stampInner(ink, L, n) {
    const V = hexV(0, 0, 44.6); let perf = '';
    for (let i = 0; i < 6; i++) { const a = V[i], b = V[(i + 1) % 6]; for (let j = 0; j < 7; j++) { const u = (j + 0.5) / 7; perf += `<circle cx="${f1(a[0] + (b[0] - a[0]) * u)}" cy="${f1(a[1] + (b[1] - a[1]) * u)}" r="2" fill="#ece3cb"/>`; } }
    return `<polygon points="${hexS(0, 0, 44.6)}" fill="#f5efdf" stroke="rgba(120,100,60,.25)" stroke-width=".6"/>${perf}`
      + `<polygon points="${hexS(0, 0, 38.4)}" fill="${ink}" fill-opacity=".14" stroke="${ink}" stroke-width="1.6"/><polygon points="${hexS(0, 0, 31.6)}" fill="none" stroke="${ink}" stroke-width="1"/>`
      + `<polygon points="${hexS(0, 0, 34.1)}" fill="none" stroke="${ink}" stroke-width="1.6" stroke-dasharray="1.2 1"/>`
      + `<circle cy="${VC}" r="23.45" fill="none" stroke="${ink}" stroke-width="5.5"/><circle cy="28.4" r="10.1" fill="${ink}"/><circle cy="28.4" r="8.6" fill="${PAPER}"/>`
      + skyDisc(0, VC, 20.7)
      + `<text y="${VC + 1}" text-anchor="middle" dominant-baseline="central" font-family="${BODONI}" font-weight="900" font-size="32" fill="${BLACK}" stroke="${PAPER}" stroke-width="2.6" paint-order="stroke">${L}</text>`
      + `<text y="29" text-anchor="middle" dominant-baseline="central" font-family="${BODONI}" font-weight="900" font-size="15" fill="${shade(ink, -0.42)}">${n}</text>`;
  }
  function previewStamp(ink, L, n) { return `<svg viewBox="-50 -50 100 100">${stampInner(ink, L, n || 7)}</svg>`; }
})());
