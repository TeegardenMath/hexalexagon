// Comic Halftone: four-colour newsprint, Lichtenstein-style. Flat primaries and fat Ben-Day dots, CMY plates a touch
// off register under heavy black keylines; Luckiest Guy capitals, white count balloons, a KA-POW! finish.
// Port of mockups/media/halftone.html. Tiles are cached per-fill sprites (paper + plates + keyline baked in canvas);
// a foreign fill is matched to the nearest flat + Ben-Day recipe, so any palette prints in the same four inks.
defMedium((() => {
  const ID = 'halftone', P = 'm-halftone-';
  const KEY = '#1e1a18', WHITE = '#fffdf6', CREAM = '#f4eacf';   // the mockup's white printed on newsprint
  const INK = { C: [0, 150, 214], M: [228, 22, 120], Y: [255, 218, 26], K: [30, 26, 24] };
  const PAPER = [240, 228, 196];
  // Ben-Day lattice per plate, [a, b, n]: periodic over T units, cells about 6.4 units like the mockup
  const T = 128, RES = 3, PX = T * RES;
  const SCR = { C: [2, 1, 9], M: [1, 1, 14], Y: [1, 0, 20], K: [1, 1, 14] };
  const REG = { C: [1.6, -0.9], M: [-1.2, 1.3], Y: [1.0, 1.7], K: [0, 0] };       // colour plates vs the keyline
  const RECIPE = [                        // the medium's own ramp: [flat plates], [dot plate, dot %]
    { flat: ['M', 'Y'], dots: null },     // 1 comic red
    { flat: ['Y'], dots: ['M', 48] },     // 2 orange
    { flat: ['Y'], dots: ['M', 20] },     // 3 gold
    { flat: ['Y'], dots: ['C', 24] },     // 4 olive
    { flat: ['Y'], dots: ['C', 58] },     // 5 sage
    { flat: ['C'], dots: ['Y', 40] },     // 6 teal
    { flat: ['C'], dots: ['M', 28] },     // 7 blue
    { flat: ['C'], dots: ['M', 66] },     // 8 indigo
    { flat: ['M'], dots: ['C', 74] },     // 9 violet
  ];
  const mix = (rc) => {
    const c = PAPER.map((v) => v / 255);
    const hit = (k, d) => { for (let j = 0; j < 3; j++) c[j] *= 1 - d * (1 - INK[k][j] / 255); };
    rc.flat.forEach((k) => hit(k, 0.95));
    if (rc.dots && rc.dots.length) for (const d of Array.isArray(rc.dots[0]) ? rc.dots : [rc.dots]) hit(d[0], d[1] / 100);
    return c;
  };
  const toHex = (c) => '#' + c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('');
  const RAMP = RECIPE.map((rc) => toHex(mix(rc)));

  // ---- noise (tileable value noise, as in the mockup) ----
  const hash = (x, y, s) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const vn = (x, y, nx, ny, s) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const X0 = ((xi % nx) + nx) % nx, X1 = (X0 + 1) % nx, Y0 = ((yi % ny) + ny) % ny, Y1 = (Y0 + 1) % ny;
    const a = hash(X0, Y0, s), b = hash(X1, Y0, s), c = hash(X0, Y1, s), d = hash(X1, Y1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  // one ink plate, tileable over T units at RES px/unit: dens 100 = flat with newsprint mottle, else fat Ben-Day dots
  const plates = new Map();
  function plate(k, dens) {
    const key = k + dens; if (plates.has(key)) return plates.get(key);
    const cv = mkCanvas(PX, PX), cx = cv.getContext('2d'), img = cx.createImageData(PX, PX), D = img.data;
    const [a, b, n] = SCR[k], [r, g, bl] = INK[k], d = dens / 100, sd = k.charCodeAt(0) * 131, flatK = k === 'K' && d === 1;
    const L = Math.hypot(a, b), cell = T / (n * L), rad = cell * Math.sqrt(Math.min(d, 0.9) / Math.PI);
    for (let py = 0, i = 0; py < PX; py++) for (let px = 0; px < PX; px++, i += 4) {
      const X = px / RES, Y = py / RES, fx = X / T, fy = Y / T;
      let cov = 1;
      if (d < 1) {
        const u = n * (a * X + b * Y) / T, v = n * (-b * X + a * Y) / T, iu = Math.round(u), iv = Math.round(v);
        const dist = Math.hypot(u - iu, v - iv) * cell;
        const rr = rad * (1 + (hash(((iu % n) + n) % n, ((iv % n) + n) % n, sd + 5) - 0.5) * 0.12 + (vn(fx * 6, fy * 6, 6, 6, sd) - 0.5) * 0.14) + (hash(px, py, sd + 7) - 0.5) * 0.28;
        cov = Math.min(1, Math.max(0, (rr - dist) * RES * 0.9 + 0.5));
        if (cov <= 0) continue;
      }
      let dn = (flatK ? 0.97 : 0.88) + (flatK ? 0.03 : 0.12) * (0.6 * vn(fx * 8, fy * 8, 8, 8, sd + 1) + 0.4 * vn(fx * 20, fy * 20, 20, 20, sd + 2));
      dn *= (k === 'K' ? 0.96 : 0.9) + (k === 'K' ? 0.04 : 0.1) * hash(px, py, sd + 3);   // newsprint grain
      if (vn(fx * 72, fy * 72, 72, 72, sd + 4) > 0.86) dn *= 0.55;                          // fibre pick-outs
      D[i] = r; D[i + 1] = g; D[i + 2] = bl; D[i + 3] = Math.round(255 * Math.min(1, cov * dn));
    }
    cx.putImageData(img, 0, 0);
    plates.set(key, cv);
    return cv;
  }
  // yellowed newsprint, tileable; CSS px drawn at 2x
  function newsprint(sizeCss, seed) {
    const S = 2, W = sizeCss * S, cv = mkCanvas(W, W), c = cv.getContext('2d'), img = c.createImageData(W, W), D = img.data;
    for (let y = 0, i = 0; y < W; y++) for (let x = 0; x < W; x++, i += 4) {
      const f = x / W, g = y / W;
      const n = (vn(f * 7, g * 7, 7, 7, seed) - 0.5) * 12 + (vn(f * 40, g * 90, 40, 90, seed + 1) - 0.5) * 6 + (hash(x, y, seed + 2) - 0.5) * 12;
      const yel = (vn(f * 3, g * 3, 3, 3, seed + 9) - 0.5) * 10;
      D[i] = 238 + n; D[i + 1] = 226 + n - yel * 0.4; D[i + 2] = 192 + n - yel * 1.2; D[i + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    let s = (seed * 104729 + 1) >>> 0 || 1; const R = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e6) / 1e6; };
    c.lineCap = 'round';
    for (let k = 0; k < 900; k++) {   // short grey-brown groundwood fibres
      const x = R() * W, y = R() * W, l = (1.5 + R() * 6) * S, an = R() * 7;
      c.strokeStyle = R() < 0.75 ? `rgba(120,98,60,${0.07 + R() * 0.1})` : 'rgba(255,250,232,.5)'; c.lineWidth = (0.3 + R() * 0.45) * S;
      for (const ox of [-W, 0, W]) for (const oy of [-W, 0, W]) { c.beginPath(); c.moveTo(x + ox, y + oy); c.lineTo(x + ox + Math.cos(an) * l, y + oy + Math.sin(an) * l); c.stroke(); }
    }
    return cv;
  }

  // ---- any fill colour -> the nearest four-colour recipe (flat plate(s) + one Ben-Day screen) ----
  const oklab = (c) => {
    const [r, g, b] = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  };
  const FLATS = [[], ['C'], ['M'], ['Y'], ['K'], ['M', 'Y'], ['C', 'Y'], ['C', 'M']], DENS = [14, 20, 28, 40, 48, 58, 66, 74], KDENS = [8, 14, 20, 28, 34, 40, 48, 58, 66, 74, 82, 90];
  const CLASSIC = ['#e8553f', '#f08a3c', '#f4b740', '#d9cf6a', '#8cc48a', '#4fae9f', '#4b8fc7', '#5f72c9', '#7a5cb8'];   // what the own ramp stands in for
  const rgbOf = (f) => { const v = parseInt(String(f).slice(1, 7), 16) || 0; return [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => x / 255); };
  const err = (o, t) => { const c1 = Math.hypot(o[1], o[2]), c2 = Math.hypot(t[1], t[2]), dh2 = Math.max(0, (o[1] - t[1]) ** 2 + (o[2] - t[2]) ** 2 - (c1 - c2) ** 2); return (o[0] - t[0]) ** 2 * 1.4 + (c1 - c2) ** 2 * 0.8 + dh2 * 1.5; };
  const norm = (rc) => ({ flat: rc.flat, dots: rc.dots ? (Array.isArray(rc.dots[0]) ? rc.dots : [rc.dots]) : [] });
  const rkey = (rc) => rc.flat.join('') + '/' + rc.dots.map((d) => d.join('')).join('+');
  const ranks = new Map();
  function rank(f) {   // candidate recipes for one colour, best first
    if (ranks.has(f)) return ranks.get(f);
    const tg = oklab(rgbOf(f)), neutral = Math.hypot(tg[1], tg[2]) < 0.035, out = [];
    const add = (rc, e) => out.push({ rc, e });
    for (const fl of neutral ? [[], ['K']] : FLATS) for (const k of neutral ? [null, 'K'] : [null, 'C', 'M', 'Y', 'K']) for (const d of k ? (k === 'K' ? KDENS : DENS) : [0]) {
      if (k && fl.includes(k)) continue;
      const rc = { flat: fl, dots: k ? [[k, d]] : [] };
      add(rc, err(oklab(mix(rc)), tg) + (fl.length + (k ? 1 : 0)) * 1e-5);
    }
    if (!neutral) {
      for (const [k1, k2] of [['C', 'M'], ['C', 'Y'], ['M', 'Y']]) for (const d1 of [14, 20, 28, 40]) for (const d2 of [14, 20, 28, 40]) { const rc = { flat: [], dots: [[k1, d1], [k2, d2]] }; add(rc, err(oklab(mix(rc)), tg) + 0.001); }
      CLASSIC.forEach((c, i) => add(norm(RECIPE[i]), err(oklab(rgbOf(c)), tg) * 0.8));
    }
    out.sort((a, b) => a.e - b.e);
    const seen = new Set(), top = [];
    for (const c of out) { const k = rkey(c.rc); if (!seen.has(k)) { seen.add(k); top.push(c); if (top.length >= 10) break; } }
    ranks.set(f, top);
    return top;
  }
  const done = (rc) => ({ flat: rc.flat, dots: rc.dots, col: toHex(mix(rc)), key: rkey(rc) });
  const recipes = new Map(), ramps = new Map();
  // a ramp is matched as a whole, so its steps stay distinct where the four inks allow it
  function recipeFor(fill, H) {
    const f = String(fill || '#888888').toLowerCase();
    const own = RAMP.indexOf(f); if (own >= 0) return recipes.get(f) || (recipes.set(f, done(norm(RECIPE[own]))), recipes.get(f));
    const rp = H && H.ramp ? (H.ramp() || []).map((c) => String(c).toLowerCase()) : [];
    if (rp.includes(f)) {
      const rk = rp.join(',');
      if (!ramps.has(rk)) {
        const m = new Map(), used = new Set();
        for (const c of rp) {
          if (m.has(c)) continue;
          const cs = rank(c), b = cs[0].e; let pick = cs[0];
          for (const x of cs) { if (x.e > b * 2.5 + 0.004) break; if (!used.has(rkey(x.rc))) { pick = x; break; } }
          used.add(rkey(pick.rc)); m.set(c, done(pick.rc));
        }
        ramps.set(rk, m);
      }
      return ramps.get(rk).get(f);
    }
    if (!recipes.has(f)) recipes.set(f, done(rank(f)[0].rc));
    return recipes.get(f);
  }
  const lumOf = (hex) => { const v = parseInt(hex.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255].map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0); };

  // ---- tile sprites: paper, overprinted plates (each a touch off register) and the black keyline, one image per recipe ----
  const SPR = 52, SPX = SPR * 2 * RES;   // the sprite covers +-52 units around the tile centre
  let news = null, newsURL = '', ready = false;
  const sprites = new Map();   // recipe key -> { url, cv }
  const hexPath = (c, cx, cy, r) => { c.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 180 * (60 * i - 30); c.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); } c.closePath(); };
  function sprite(rc) {
    if (sprites.has(rc.key)) return sprites.get(rc.key);
    const cv = mkCanvas(SPX, SPX), c = cv.getContext('2d'), o = SPX / 2, R = 47 * RES;
    c.save(); hexPath(c, o, o, R); c.clip();                                   // the sheet of newsprint the tile is printed on
    const sc = 1.25 * 2 / RES; c.drawImage(news, 37, 53, SPX * sc, SPX * sc, 0, 0, SPX, SPX); c.restore();
    const lay = (k, d) => {
      c.save(); c.globalCompositeOperation = 'multiply';
      const [dx, dy] = REG[k]; c.translate(dx * RES, dy * RES); hexPath(c, o, o, R); c.clip();
      c.fillStyle = c.createPattern(plate(k, d), 'repeat'); c.fillRect(-RES * 4, -RES * 4, SPX + RES * 8, SPX + RES * 8); c.restore();
    };
    for (const k of rc.flat) lay(k, 100);
    for (const [k, d] of rc.dots) lay(k, d);
    c.strokeStyle = c.createPattern(plate('K', 100), 'repeat'); c.lineWidth = 4.5 * RES; c.lineJoin = 'round';
    hexPath(c, o, o, (47 - 1) * RES); c.stroke();
    const s = { cv, url: cv.toDataURL('image/png') };
    sprites.set(rc.key, s);
    return s;
  }

  const fmt = (v) => (Math.round(v * 10) / 10).toString();
  const burstPts = (rng, cx, cy, rx, ry, n, jag) => { const p = []; for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n + rng() * 0.12, f = i % 2 ? jag : 1 - rng() * 0.18; p.push(fmt(cx + Math.cos(a) * rx * f) + ',' + fmt(cy + Math.sin(a) * ry * f)); } return p.join(' '); };
  const LF = "'Luckiest Guy','Arial Black',Impact,sans-serif", BF = "Bangers,Impact,'Arial Narrow',sans-serif";
  const url = (k) => `url(#${P}${k})`;

  // the tray's overlay: Ben-Day field fading in from the corners, and faint show-through from the back of the page
  const traySVG = () => {
    const cyan = `rgb(${INK.C.join(',')})`;
    const st = [['WHAT IN BLAZES', '25.7%', '93.6%'], ['IS THAT A HEX?!', '22.9%', '18.8%'], ['MEANWHILE', '78.6%', '95.3%']]
      .map(([s, x, y]) => `<svg x="${x}" y="${y}" overflow="visible"><text transform="scale(-1 1)" font-family="Impact,'Arial Narrow',sans-serif" font-size="20" text-anchor="middle">${s}</text></svg>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><defs>` +
      `<pattern id="d" width="6.39" height="6.39" patternUnits="userSpaceOnUse" patternTransform="rotate(-26.57)"><circle cx="3.2" cy="3.2" r="1.78" fill="${cyan}" fill-opacity=".85"/><circle cx="3.5" cy="3" r="1.5" fill="${cyan}" fill-opacity=".1"/></pattern>` +
      `<radialGradient id="f" cx=".5" cy=".5" r=".72"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".72" stop-color="#fff" stop-opacity="0"/><stop offset=".9" stop-color="#fff" stop-opacity="1"/></radialGradient>` +
      `<mask id="m"><rect width="100%" height="100%" fill="url(#f)"/></mask></defs>` +
      `<rect width="100%" height="100%" fill="url(#d)" mask="url(#m)"/>` +
      `<g opacity=".05" fill="${KEY}">${st}<rect x="61.4%" y="6.25%" width="35.7%" height="45.3%" fill="none" stroke="${KEY}" stroke-width="4"/></g></svg>`;
  };
  let trayBg = '';

  // ---- party helpers ----
  const burstPath = (x, cx, cy, rx, ry, n, jag, seed) => { let s = seed >>> 0 || 1; const R = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e6) / 1e6; }; x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n + R() * 0.12, f = i % 2 ? jag : 1 - R() * 0.18; x.lineTo(cx + Math.cos(a) * rx * f, cy + Math.sin(a) * ry * f); } x.closePath(); };

  // ---- small vector previews (no build needed) ----
  const pvId = () => P + 'pv' + Math.random().toString(36).slice(2, 8);
  const dotPat = (id, col, cell, r, ang) => `<pattern id="${id}" width="${cell}" height="${cell}" patternUnits="userSpaceOnUse" patternTransform="rotate(${ang})"><circle cx="${cell / 2}" cy="${cell / 2}" r="${r}" fill="${col}"/></pattern>`;
  const hexS = (cx, cy, r) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 180 * (60 * i - 30); return fmt(cx + r * Math.cos(a)) + ',' + fmt(cy + r * Math.sin(a)); }).join(' ');
  const rgb = (k) => `rgb(${INK[k].join(',')})`;

  return {
    id: ID,
    name: 'Comic Halftone',
    blurb: 'Four-colour newsprint: flat primaries, fat Ben-Day dots and heavy black keylines.',
    fonts: ['Luckiest Guy', 'Bangers'],
    ramp: RAMP,
    names: { palette: 'Newsprint Inks', tray: 'Comic Panel', finish: 'Ben-Day Dots', font: 'Comic Caps', counts: 'Word Balloons', walls: 'Keyline Bar', trail: 'Motion Arrows', party: 'KA-POW!' },

    build(H) {
      news = newsprint(360, 3);
      newsURL = news.toDataURL('image/jpeg', 0.86);
      trayBg = `url("data:image/svg+xml,${encodeURIComponent(traySVG())}")`;
      for (const k of ['C', 'M', 'Y', 'K']) plate(k, 100);
      plate('K', 14);
      for (const f of RAMP) sprite(recipeFor(f));
      ready = true;
    },
    defs(defs, H) {
      let s = '';
      for (const [k, d] of [['K', 100], ['M', 100], ['Y', 100], ['K', 14]]) s += `<pattern id="${P}${k}${d}" patternUnits="userSpaceOnUse" width="${T}" height="${T}"><image href="${plate(k, d).toDataURL('image/png')}" width="${T}" height="${T}" preserveAspectRatio="none"/></pattern>`;
      defs.insertAdjacentHTML('beforeend', s);
    },

    tray: {
      light: true,
      apply(el, H) {
        el.style.background = `radial-gradient(ellipse at 50% 48%, rgba(255,250,230,0) 55%, rgba(150,110,40,.22) 100%), ${trayBg} 0 0/100% 100% no-repeat, url(${newsURL}) 0 0/360px 360px`;
        el.style.backgroundBlendMode = 'normal, multiply, normal';
        el.style.borderRadius = '0';
        el.style.boxShadow = `inset 0 0 0 5px ${KEY}, inset 0 0 0 9px #f4ead0, 0 1px 0 rgba(60,40,10,.2), 0 16px 28px -16px rgba(60,40,10,.6)`;
        el.style.color = KEY;
      },
      // the narration box and the price box: comic-page furniture, set in the board's free corners
      under(g, H, info) {
        const sv = g.ownerSVGElement, vb = sv && sv.viewBox && sv.viewBox.baseVal;
        let x0, y0, w, h;
        if (vb && vb.width) { x0 = vb.x; y0 = vb.y; w = vb.width; h = vb.height; }
        else { const xs = info.cells.map((c) => c.x), ys = info.cells.map((c) => c.y); x0 = Math.min(...xs) - 58; y0 = Math.min(...ys) - 58; w = Math.max(...xs) + 58 - x0; h = Math.max(...ys) + 58 - y0; }
        const q = 0.866, hits = (rx, ry, rw, rh) => {   // does a box cover any tile (allowing it to tuck a few units under a keyline)?
          for (const c of info.cells) for (let i = 0; i <= 8; i++) for (let j = 0; j <= 3; j++) {
            const dx = Math.abs(rx + rw * i / 8 - c.x), dy = Math.abs(ry + rh * j / 3 - c.y), r = 42;
            if (dx <= r * q && dx / Math.sqrt(3) + dy <= r) return true;
          }
          return false;
        };
        const CW = 105, CH = 35, PW = 57, PH = 38, used = [];
        const spots = (bw, bh) => [[x0 + 2, y0 + h - bh - 2], [x0 + w - bw - 2, y0 + h - bh - 2], [x0 + 48, y0 + 2], [x0 + w - bw - 48, y0 + 2]];
        const free = (bw, bh, pref) => { for (const [x, y] of pref.map((i) => spots(bw, bh)[i])) if (!hits(x, y, bw, bh) && !used.some((u) => x < u[0] + u[2] && u[0] < x + bw && y < u[1] + u[3] && u[1] < y + bh)) { used.push([x, y, bw, bh]); return [x, y]; } return null; };
        const cp = free(CW, CH, [0, 2, 1, 3]);
        if (cp) {
          const cap = H.mk('g', { transform: `translate(${fmt(cp[0])} ${fmt(cp[1])}) rotate(-1.5)` });
          cap.append(H.mk('rect', { width: CW, height: CH, fill: url('Y100') }), H.mk('rect', { width: CW, height: CH, fill: 'none', stroke: KEY, 'stroke-width': 1.8 }));
          for (const [s, y] of [['MEANWHILE, DEEP', 14.7], ['IN THE HEX GRID...', 28]]) { const t = H.mk('text', { x: 7, y, 'font-family': BF, 'font-size': 11.6, 'letter-spacing': 0.4, fill: KEY }); t.textContent = s; cap.append(t); }
          g.append(cap);
        }
        const pp = free(PW, PH, [1, 0, 3, 2]);
        if (pp) {
          const pb = H.mk('g', { transform: `translate(${fmt(pp[0])} ${fmt(pp[1])})` });
          pb.append(H.mk('rect', { width: PW, height: PH, fill: '#fff', stroke: KEY, 'stroke-width': 1.7 }));
          const no = (String(location.hash || '').slice(1).split('-').pop() || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || '1';
          const a = H.mk('text', { x: PW / 2, y: 18.2, 'text-anchor': 'middle', 'font-family': BF, 'font-size': 16.8, fill: url('M100') }); a.textContent = '10¢';
          const b = H.mk('text', { x: PW / 2, y: 31.5, 'text-anchor': 'middle', 'font-family': BF, 'font-size': 8.4, 'letter-spacing': 0.7, fill: KEY }); b.textContent = 'No. ' + no;
          pb.append(a, b); g.append(pb);
        }
      },
    },

    finish: {
      tile(g, t, H) {
        const rc = recipeFor(t.fill, H), s = sprite(rc);
        g.append(H.mk('image', { href: s.url, x: t.x - SPR, y: t.y - SPR, width: SPR * 2, height: SPR * 2 }));
        if (t.sel) {   // a comic impact flash behind the letter
          g.append(H.mk('polygon', { points: burstPts(H.rng(t.i * 31 + 7), t.x, t.y - 7, 31, 25, 11, 0.74), fill: CREAM, stroke: KEY, 'stroke-width': 2.6, 'stroke-linejoin': 'round' }));
        }
      },
      gone(g, t, H) {
        const pts = H.hexPts(t.x, t.y, H.R - 1);
        g.append(
          H.mk('polygon', { points: pts, fill: '#efe3c0', opacity: 0.3 }),
          H.mk('polygon', { points: pts, fill: url('K14'), opacity: 0.7 }),
          H.mk('polygon', { points: pts, fill: 'none', stroke: KEY, 'stroke-width': 2.4, 'stroke-dasharray': '7 5', 'stroke-linejoin': 'round' }));
      },
      ink(t, H) {
        if (t.sel) return KEY;
        return lumOf(recipeFor(t.fill, H).col) > 0.2 ? KEY : WHITE;
      },
    },

    font: {
      // chunky comic capitals: paper face, fat black keyline, offset black drop
      letter(g, t, H) {
        const at = { x: t.x, y: t.y - 6, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': LF, 'font-size': 40, 'stroke-linejoin': 'round' };
        const a = H.mk('text', { ...at, x: t.x + 2.6, y: t.y - 3, fill: KEY, stroke: KEY, 'stroke-width': 6.5 }); a.textContent = t.letter;
        const b = H.mk('text', { ...at, fill: CREAM, stroke: ready ? url('K100') : KEY, 'stroke-width': 6.5, 'paint-order': 'stroke' }); b.textContent = t.letter;
        g.append(a, b);
      },
    },

    counts: {
      // a tiny white balloon with the number hand-lettered in black
      count(g, t, H) {
        const s = String(t.n), two = s.length > 1;
        g.append(H.mk('ellipse', { cx: t.x, cy: t.y + 27, rx: two ? 13.5 : 10.5, ry: 10.5, fill: CREAM, stroke: KEY, 'stroke-width': 2.4 }));
        const e = H.mk('text', { x: t.x, y: t.y + 29, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': LF, 'font-size': two ? 14 : 15.5, fill: KEY }); e.textContent = s;
        g.append(e);
      },
    },

    walls: {
      // a heavy black-plate bar with a white comic shine, cased in white: one stroke per run
      wall(g, pts, H) {
        const P2 = []; for (let i = 0; i + 1 < pts.length; i += 2) P2.push([pts[i], pts[i + 1]]);
        const n = P2.length; if (n < 2) return;
        const unit = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; return [dx / L, dy / L, L]; };
        const closed = n > 2 && Math.hypot(P2[0][0] - P2[n - 1][0], P2[0][1] - P2[n - 1][1]) < 0.5;
        const ext = (q, e) => { const a = unit(q[1], q[0]), b = unit(q[q.length - 2], q[q.length - 1]); const r = q.map((p) => p.slice()); r[0] = [q[0][0] + a[0] * e, q[0][1] + a[1] * e]; r[r.length - 1] = [q[q.length - 1][0] + b[0] * e, q[q.length - 1][1] + b[1] * e]; return r; };
        const d = (q) => 'M' + q.map((p) => fmt(p[0]) + ' ' + fmt(p[1])).join('L') + (closed ? 'Z' : '');
        const body = closed ? P2 : ext(P2, 2);
        g.append(H.mk('path', { d: d(body), fill: 'none', stroke: CREAM, 'stroke-width': 17, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
        g.append(H.mk('path', { d: d(body), fill: 'none', stroke: KEY, 'stroke-width': 12, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
        // the shine: offset 2.2 toward the upper-left light, inset 7 from the bar's ends
        let sx = 0; const segs = [];
        for (let i = 0; i + 1 < n; i++) { const [ux, uy, L] = unit(P2[i], P2[i + 1]); segs.push([-uy, ux]); sx += (-uy * -1 + ux * -1) * L; }
        const o = sx >= 0 ? 2.2 : -2.2;
        const off = P2.map((p, i) => {
          const na = segs[Math.max(0, i - 1)], nb = segs[Math.min(segs.length - 1, i)];
          let mx = na[0] + nb[0], my = na[1] + nb[1]; const ml = Math.hypot(mx, my) || 1; mx /= ml; my /= ml;
          const k = o / Math.max(0.5, mx * na[0] + my * na[1]); return [p[0] + mx * k, p[1] + my * k];
        });
        const sh = closed ? off : ext(off, -7);
        g.append(H.mk('path', { d: d(sh), fill: 'none', stroke: CREAM, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': '14 4 3 40' }));
      },
    },

    trail: {
      // red motion arrows between letters, keylined black; every hop is its own arrow, so the reading order is plain
      trail(g, pts, H) {
        const GAP = 30, segs = [];
        for (let i = 0; i + 1 < pts.length; i++) {
          const [ax, ay] = pts[i], [bx, by] = pts[i + 1], L = Math.hypot(bx - ax, by - ay); if (!L) continue;
          const ux = (bx - ax) / L, uy = (by - ay) / L;
          if (L > 2 * GAP + 4) segs.push([ax + ux * GAP, ay + uy * GAP, bx - ux * GAP, by - uy * GAP, ux, uy]);
        }
        const poly = (p) => p.map((q) => fmt(q[0]) + ',' + fmt(q[1])).join(' ');
        segs.forEach(([a, b, c, d, ux, uy], i) => {
          const last = true, nx = -uy, ny = ux, hl = last ? 9 : 0;
          const body = `M${fmt(a)} ${fmt(b)}L${fmt(c - ux * hl)} ${fmt(d - uy * hl)}`;
          const head = poly([[c - ux * 1, d - uy * 1], [c - ux * 11.5 + nx * 7, d - uy * 11.5 + ny * 7], [c - ux * 11.5 - nx * 7, d - uy * 11.5 - ny * 7]]);
          g.append(H.mk('path', { d: body, stroke: KEY, 'stroke-width': 12, 'stroke-linecap': 'round', fill: 'none' }));
          if (last) g.append(H.mk('polygon', { points: poly([[c + ux * 3, d + uy * 3], [c - ux * 13 + nx * 11, d - uy * 13 + ny * 11], [c - ux * 13 - nx * 11, d - uy * 13 - ny * 11]]), fill: KEY, stroke: KEY, 'stroke-width': 4, 'stroke-linejoin': 'round' }));
          g.append(H.mk('path', { d: body, stroke: CREAM, 'stroke-width': 6, 'stroke-linecap': 'round', fill: 'none' }));
          if (last) g.append(H.mk('polygon', { points: head, fill: CREAM }));
          const red = H.mk('g', {}); g.append(red);
          for (const k of ['M', 'Y']) {   // magenta and yellow plates overprinted into comic red, each a touch off register
            const tr = `translate(${REG[k][0]} ${REG[k][1]})`;
            red.append(H.mk('path', { d: body, transform: tr, stroke: url(k + '100'), 'stroke-width': 6, 'stroke-linecap': 'round', fill: 'none', style: 'mix-blend-mode:multiply' }));
            if (last) red.append(H.mk('polygon', { points: head, transform: tr, fill: url(k + '100'), style: 'mix-blend-mode:multiply' }));
          }
        });
      },
    },

    party: {
      // a jagged KA-POW! starburst with action lines and a spray of Ben-Day-dotted hex shards
      start(x, W, Ht, cx, cy, H, info) {
        const bw = info && info.board && info.board.width ? info.board.width : Math.min(W, 560);
        const rx = Math.min(bw * 0.42, W * 0.44, 280), ry = rx * 0.69, u = rx / 84;
        const pat = (k, d) => { const p = x.createPattern(plate(k, d), 'repeat'); if (p.setTransform) p.setTransform(new DOMMatrix().scale(u / RES)); return p; };
        const M = pat('M', 100), Y = pat('Y', 100), M20 = pat('M', 20);
        let seed = 0x5eed; const R = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return ((seed >>> 0) % 1e6) / 1e6; };
        const lines = Array.from({ length: 30 }, (_, i) => ({ a: i * Math.PI * 2 / 30 + R() * 0.1, r0: 0.86 + R() * 0.07, r1: 1.04 + R() * 0.19, w: 1.6 + R() * 1.6 }));
        const sh = RAMP.map((f) => sprite(recipeFor(f)).cv);
        const shards = Array.from({ length: 26 }, (_, i) => { const a = (i + R() * 0.8) * Math.PI * 2 / 26; return { a, v: (1.12 + R() * 0.75) * rx, r: (0.075 + R() * 0.06) * rx, rot0: R() * 6, vr: (R() - 0.5) * 5, cv: sh[i % sh.length], dl: R() * 90 }; });
        // the burst and its lettering are printed once on their own card, so the fade-out stays one flat sheet
        const bx = rx * 2 + 24 * u, by = ry * 2 + 24 * u; let cardCv = null;
        const card = () => {
          if (cardCv) return cardCv;
          const tf = x.getTransform ? x.getTransform() : { a: 1 }, sc = Math.max(1, Math.abs(tf.a) || 1);
          cardCv = mkCanvas(Math.ceil(bx * sc), Math.ceil(by * sc)); const c = cardCv.getContext('2d');
          c.setTransform(sc, 0, 0, sc, bx * sc / 2, by * sc / 2);
          // outer burst: magenta plate, yellow overprinted a touch off register = comic red
          c.lineJoin = 'round';
          burstPath(c, 0, 0, rx, ry, 14, 0.68, 3); c.fillStyle = CREAM; c.fill();
          c.globalCompositeOperation = 'multiply'; c.fillStyle = M; c.fill();
          c.save(); c.translate(1.2 * u, 1.6 * u); burstPath(c, 0, 0, rx, ry, 14, 0.68, 3); c.fillStyle = Y; c.fill(); c.restore();
          c.globalCompositeOperation = 'source-over';
          burstPath(c, 0, 0, rx, ry, 14, 0.68, 3); c.strokeStyle = KEY; c.lineWidth = 3 * u; c.stroke();
          // inner burst: yellow with a 20% magenta screen
          burstPath(c, 0, 0, rx * 0.81, ry * 0.8, 14, 0.72, 4); c.fillStyle = CREAM; c.fill();
          c.globalCompositeOperation = 'multiply'; c.fillStyle = Y; c.fill(); c.fillStyle = M20; c.fill();
          c.globalCompositeOperation = 'source-over'; c.strokeStyle = KEY; c.lineWidth = 2.4 * u; c.stroke();
          // KA-POW!
          c.rotate(-8 * Math.PI / 180);
          const fs = 40 * u; c.font = `400 ${fs}px Bangers, Impact, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
          try { c.letterSpacing = `${u}px`; } catch (e) {}
          c.lineJoin = 'round'; c.lineWidth = 2.6 * u * 2; c.strokeStyle = KEY;
          c.fillStyle = KEY; c.strokeText('KA-POW!', 3.5 * u, 3.5 * u); c.fillText('KA-POW!', 3.5 * u, 3.5 * u);
          c.strokeText('KA-POW!', 0, 0); c.fillStyle = '#fff'; c.fillText('KA-POW!', 0, 0);
          return cardCv;
        };
        const ease = (p) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * (p - 1) ** 3 + c1 * (p - 1) ** 2; };
        return {
          dur: 3300, stillT: 950,
          frame(t) {
            // hex shards flying out
            for (const s of shards) {
              const lt = Math.max(0, t - s.dl) / 1000; if (t < s.dl) continue;
              const d = s.v * (1 - Math.exp(-lt * 3.2)), px = cx + Math.cos(s.a) * d, py = cy + Math.sin(s.a) * d * 0.78 + 26 * u * lt * lt;
              x.save(); x.translate(px, py); x.rotate(s.rot0 + s.vr * lt * 0.4);
              x.drawImage(s.cv, -s.r * SPR / 47, -s.r * SPR / 47, s.r * 2 * SPR / 47, s.r * 2 * SPR / 47);
              x.strokeStyle = KEY; x.lineWidth = Math.max(1.6, s.r * 0.16); x.lineJoin = 'round'; hexPath(x, 0, 0, s.r * 0.98); x.stroke(); x.restore();
            }
            const p = Math.min(1, t / 260), s = p < 1 ? ease(p) : 1;
            if (s <= 0) return;
            x.save(); x.translate(cx, cy); x.scale(s, s);
            // action lines
            const grow = Math.min(1, t / 420), drift = 1 + Math.min(t, 1600) / 1600 * 0.05;
            x.strokeStyle = KEY; x.lineCap = 'round';
            for (const l of lines) { const r0 = rx * l.r0 * drift, r1 = rx * (l.r0 + (l.r1 - l.r0) * grow) * drift; x.lineWidth = l.w * u * 0.8; x.beginPath(); x.moveTo(Math.cos(l.a) * r0, Math.sin(l.a) * r0 * 0.72); x.lineTo(Math.cos(l.a) * r1, Math.sin(l.a) * r1 * 0.72); x.stroke(); }
            x.drawImage(card(), -bx / 2, -by / 2, bx, by);
            x.restore();
          },
        };
      },
    },

    preview: {
      tray() {
        const id = pvId();
        return `<svg viewBox="-28 -21 56 42"><defs>${dotPat(id, rgb('C'), 3.2, 0.95, -26.6)}<radialGradient id="${id}g" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="1"/></radialGradient><mask id="${id}m"><rect x="-28" y="-21" width="56" height="42" fill="url(#${id}g)"/></mask></defs>` +
          `<rect x="-28" y="-21" width="56" height="42" fill="#eee2c2"/><rect x="-28" y="-21" width="56" height="42" fill="url(#${id})" mask="url(#${id}m)" opacity=".8"/>` +
          `<rect x="-26.5" y="-19.5" width="53" height="39" fill="none" stroke="${KEY}" stroke-width="2.4"/>` +
          `<g transform="rotate(-2 -14 -11)"><rect x="-23" y="-16" width="25" height="10" fill="#ffda1a" stroke="${KEY}" stroke-width="1"/><path d="M-20.5 -12.5h18M-20.5 -9h13" stroke="${KEY}" stroke-width="1.4"/></g>` +
          `<rect x="10" y="5" width="13" height="10" fill="#fff" stroke="${KEY}" stroke-width="1"/><path d="M13 9h7" stroke="#e4167a" stroke-width="2"/><path d="M13.5 12.4h6" stroke="${KEY}" stroke-width=".9"/></svg>`;
      },
      finish() {
        const id = pvId();
        return `<svg viewBox="-28 -21 56 42"><defs>${dotPat(id, 'rgb(220,40,110)', 3.4, 1.15, 45)}</defs><polygon points="${hexS(0, 0, 19)}" fill="#f4cf36"/><polygon points="${hexS(0, 0, 19)}" fill="url(#${id})" opacity=".9"/>` +
          `<polygon points="${hexS(0, 0, 18.4)}" fill="none" stroke="${KEY}" stroke-width="2.6" stroke-linejoin="round"/></svg>`;
      },
      font() {
        const t = (dx, dy, f, s) => `<text x="${dx}" y="${dy}" text-anchor="middle" dominant-baseline="central" font-family="${LF.replace(/'/g, '&#39;')}" font-size="25" fill="${f}" stroke="${KEY}" stroke-width="${s}" stroke-linejoin="round" paint-order="stroke">KA</text>`;
        return `<svg viewBox="-28 -21 56 42">${t(1.6, 3.8, KEY, 4)}${t(0, 2, '#fff', 4)}</svg>`;
      },
      counts() {
        const id = pvId();
        return `<svg viewBox="-28 -21 56 42"><defs>${dotPat(id, rgb('M'), 3.2, 0.9, 45)}</defs><polygon points="${hexS(4, -14, 34)}" fill="#f6d33a"/><polygon points="${hexS(4, -14, 34)}" fill="url(#${id})" opacity=".55"/><polygon points="${hexS(4, -14, 33)}" fill="none" stroke="${KEY}" stroke-width="2.4"/>` +
          `<ellipse cx="4" cy="6" rx="11" ry="9.5" fill="#fff" stroke="${KEY}" stroke-width="2"/><text x="4" y="7.5" text-anchor="middle" dominant-baseline="central" font-family="${LF.replace(/'/g, '&#39;')}" font-size="13" fill="${KEY}">7</text></svg>`;
      },
      walls() {
        const d = 'M-19 12L-19 -3L4 -14L20 -6';
        return `<svg viewBox="-28 -21 56 42"><path d="${d}" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${KEY}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>` +
          `<path d="M-20.2 7L-20.2 -3.8L3.6 -15.2L14 -10" fill="none" stroke="#fff" stroke-width="1.1" stroke-linecap="round" stroke-dasharray="8 2.5 2 30"/></svg>`;
      },
      trail() {
        const b = 'M-21 8L6 -4';
        return `<svg viewBox="-28 -21 56 42"><path d="${b}" stroke="${KEY}" stroke-width="8" stroke-linecap="round" fill="none"/><polygon points="22,-11 3,-11 11,3" fill="${KEY}" stroke="${KEY}" stroke-width="3" stroke-linejoin="round"/>` +
          `<path d="${b}" stroke="#e23a2c" stroke-width="3.6" stroke-linecap="round" fill="none"/><polygon points="17.5,-8.6 6.5,-8.4 11,-1" fill="#e23a2c"/><path d="M-20 6.2L-2 -1.8" stroke="#ff7a50" stroke-width="1" stroke-linecap="round" opacity=".6"/></svg>`;
      },
      party() {
        let s = 7; const R = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e6) / 1e6; };
        const burst = (rx, ry, n, jag) => { const p = []; for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n + R() * 0.12, f = i % 2 ? jag : 1 - R() * 0.15; p.push(fmt(Math.cos(a) * rx * f) + ',' + fmt(Math.sin(a) * ry * f)); } return p.join(' '); };
        const shards = [[-24, -15, '#0aa0c8'], [23, -14, '#f29a2e'], [-23, 14, '#7a46a8'], [24, 13, '#e0312a'], [-26, 0, '#8cbf3a']].map(([x, y, c], i) => `<polygon points="${hexS(x, y, 3.2)}" fill="${c}" stroke="${KEY}" stroke-width="1" transform="rotate(${i * 23} ${x} ${y})"/>`).join('');
        return `<svg viewBox="-28 -21 56 42">${shards}<polygon points="${burst(21, 15, 12, 0.66)}" fill="#e23a2c" stroke="${KEY}" stroke-width="1.4" stroke-linejoin="round"/><polygon points="${burst(16.5, 11.5, 12, 0.72)}" fill="#ffd31f" stroke="${KEY}" stroke-width="1.1" stroke-linejoin="round"/>` +
          `<text x="0" y="1.5" transform="rotate(-8)" text-anchor="middle" dominant-baseline="central" font-family="Bangers,Impact,sans-serif" font-size="10" fill="#fff" stroke="${KEY}" stroke-width="1.6" paint-order="stroke">POW!</text></svg>`;
      },
    },
  };
})());
