// What a lifted stone leaves. Under a real paver the soil is the same crumbly loam as everywhere else, only pressed:
// years of weight have squashed its crumbs together into a dense, faintly glossy skin, flat where the stone bore on it,
// with the crumbs' old boundaries still showing as a network of fine cracks and pits. It is moister and darker than
// the open ground, printed with the stone's sandy underside, and scored by the tunnels and galleries of whatever lived
// there. Where the skin stuck to the stone it tore away as the stone came up, leaving rough crumbly patches; crumbs
// fell in from the edge; the walls are a section through the soil, crumbly, with root ends and pebbles in them; fine
// pale roots lie pressed flat; water beads in the low spots. Each hollow has its own soil (sodden, clayey, sandy, dry
// and cracked, gleyed grey, leafy humus) and tells one story: an ants' nest, a worm's burrows, a tree root, a huddle
// of woodlice, a fan of fungus, a slug's eggs, seedlings grown pale in the dark, soil dried and cracked, springtails.
'use strict';
const { Scene, rng, clamp, mix, smooth, hex, fbm, vnoise, norm3 } = require('./core');
const { shapeOf } = require('./paver');
const { soil, crumb } = require('./soil');
const F = require('./flora');
const { setPieces } = require('./stories');
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const polar = (x, y, a, d) => [x + Math.cos(a) * d, y + Math.sin(a) * d];
const lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
const sat = (c, k) => { const l = lum(c); return [Math.max(0, mix(l, c[0], k)), Math.max(0, mix(l, c[1], k)), Math.max(0, mix(l, c[2], k))]; };

function inPoly(pts, x, y) { let c = false; for (let k = 0, m = pts.length - 1; k < pts.length; m = k++) { const [ax, ay] = pts[m], [bx, by] = pts[k]; if ((ay > y) !== (by > y) && x < ax + (y - ay) / (by - ay) * (bx - ax)) c = !c; } return c; }
function edgeDist(pts, x, y) { let d = 1e9; for (let k = 0, m = pts.length - 1; k < pts.length; m = k++) { const [ax, ay] = pts[m], [bx, by] = pts[k], ex = bx - ax, ey = by - ay, t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)); d = Math.min(d, Math.hypot(x - ax - ex * t, y - ay - ey * t)); } return d; }

// cellular noise: the crumbs. For a point (in cell units) it finds the nearest and second-nearest jittered seed
// points; e is the distance to the boundary between their cells (a crack runs there), f1 the distance to the nearest
// seed (a crumb's middle is its highest point), id a hash naming that crumb.
const CN = { e: 0, f1: 0, id: 0, pair: 0 };
function cells(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y); let d1 = 9, d2 = 9, ax = 0, ay = 0, bx = 0, by = 0, id = 0, id2 = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    let h = Math.imul(((xi + i) * 374761393) ^ ((yi + j) * 668265263) ^ seed, 1274126177); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13;
    const px = xi + i + 0.08 + 0.84 * (h & 1023) / 1023, py = yi + j + 0.08 + 0.84 * ((h >>> 10) & 1023) / 1023, d = (px - x) * (px - x) + (py - y) * (py - y);
    if (d < d1) { d2 = d1; bx = ax; by = ay; id2 = id; d1 = d; ax = px; ay = py; id = h >>> 0; } else if (d < d2) { d2 = d; bx = px; by = py; id2 = h >>> 0; }
  }
  const lx = bx - ax, ly = by - ay, l = Math.hypot(lx, ly) || 1;
  CN.e = ((x - (ax + bx) / 2) * -lx + (y - (ay + by) / 2) * -ly) / l; CN.f1 = Math.sqrt(d1); CN.id = id; CN.pair = Math.imul((id ^ id2) >>> 0, 2654435761) >>> 0;
}
const u01 = (h, k) => (((h >>> k) & 255) + 0.5) / 256;

// the soils. pal: the crumbs' colours and how common each is (dry albedo; water darkens them). cell: crumb sizes in
// units, biggest first. press: how flat the stone squashed them (1 = a smooth skin, 0 = loose crumbs). crack: how
// open the boundaries between crumbs are. tear: how much of the skin came away with the stone. gloss: the wet skin's
// sheen. bead: water drops in the low spots. plates: shrinkage cracks as it dried. sand: glinting grains.
const P = (h, w) => [hex(h), w];
const SOILS = {
  loam: { pal: [P('#3a2a1e', 3), P('#4a3626', 3), P('#2c2018', 2), P('#5c3a26', 1), P('#56504a', 0.4)], cell: [2.6, 1.25, 0.6], press: 0.72, crack: 0.5, tear: 0.16, gloss: 0.5, bead: 0, plates: 0, sand: 0.002 },
  sodden: { pal: [P('#2a1e16', 3), P('#34261c', 3), P('#1e1610', 2), P('#44301f', 0.8)], cell: [2.8, 1.3, 0.62], press: 0.9, crack: 0.28, tear: 0.08, gloss: 1, bead: 1, plates: 0, sand: 0.001 },
  clay: { pal: [P('#46342a', 3), P('#4e3a2c', 2), P('#3a2c24', 2), P('#583e2c', 0.8), P('#322820', 1)], cell: [3.4, 1.6, 0.75], press: 0.92, crack: 0.35, tear: 0.1, gloss: 0.75, bead: 0.4, plates: 0, sand: 0 },
  gley: { pal: [P('#3e3a32', 3), P('#34302a', 2), P('#48443a', 2), P('#2a2620', 1), P('#423226', 1)], cell: [3.2, 1.5, 0.7], press: 0.9, crack: 0.32, tear: 0.08, gloss: 0.7, bead: 0.5, plates: 0, sand: 0, rust: 1 },
  sandy: { pal: [P('#4a3c2a', 3), P('#403224', 3), P('#564630', 2), P('#2e2218', 1.2), P('#625644', 0.5)], cell: [1.8, 0.85, 0.42], press: 0.84, crack: 0.45, tear: 0.18, gloss: 0.2, bead: 0, plates: 0, sand: 0.03 },
  humus: { pal: [P('#231a13', 3), P('#2e2218', 3), P('#1c150f', 2), P('#3c2c1e', 1)], cell: [2.4, 1.15, 0.55], press: 0.7, crack: 0.5, tear: 0.16, gloss: 0.6, bead: 0.4, plates: 0, sand: 0.002, litter: 1 },
  dry: { pal: [P('#5a4b3a', 3), P('#4e4135', 3), P('#665644', 2), P('#40352a', 1), P('#6a5e52', 0.6)], cell: [2.4, 1.15, 0.55], press: 0.78, crack: 0.7, tear: 0.2, gloss: 0, bead: 0, plates: 1, sand: 0.01 },
  crumbly: { pal: [P('#40322a', 3), P('#4a3a2c', 3), P('#30261e', 2), P('#56402c', 1), P('#5c5650', 0.6)], cell: [2.3, 1.1, 0.55], press: 0.55, crack: 0.65, tear: 0.34, gloss: 0.3, bead: 0, plates: 0, sand: 0.006 },
  silt: { pal: [P('#3e342a', 3), P('#483c30', 3), P('#302820', 2), P('#524436', 1)], cell: [2.0, 0.95, 0.45], press: 0.95, crack: 0.22, tear: 0.06, gloss: 1, bead: 1, plates: 0, sand: 0.001 },
  leafmould: { pal: [P('#3a2a1e', 3), P('#44301f', 3), P('#2e221a', 2), P('#523a26', 1)], cell: [2.4, 1.15, 0.55], press: 0.66, crack: 0.55, tear: 0.2, gloss: 0.5, bead: 0.2, plates: 0, sand: 0.002, litter: 1.6 },
};
const STORIES = ['ants', 'worms', 'root', 'woodlice', 'fungus', 'eggs', 'pale', 'dry', 'springtails', 'ants2', 'rootworm', 'beetle'];
const WET = { ants: 0.45, worms: 0.9, root: 0.6, woodlice: 0.8, fungus: 0.72, eggs: 0.92, pale: 0.7, dry: 0.05, springtails: 0.95, ants2: 0.3, rootworm: 0.78, beetle: 0.32 };
// a story's own shade of its soil, so two hollows on the same soil still differ at a glance
const TONE = { eggs: [0.72, 0.7, 0.72], worms: [1.06, 1.02, 1], ants2: [0.86, 0.88, 0.9], rootworm: [0.9, 0.88, 0.88], fungus: [0.92, 0.92, 0.95] };
const SOIL = { ants: 'sandy', worms: 'sodden', root: 'clay', woodlice: 'leafmould', fungus: 'humus', eggs: 'sodden', pale: 'gley', dry: 'dry', springtails: 'silt', ants2: 'sandy', rootworm: 'clay', beetle: 'crumbly' };

function hollow(seed, opt = {}) {
  const r = rng(seed), ppu = opt.ppu ?? 6, B = 48, sc = new Scene(2 * B, 2 * B, ppu, -B, -B), pts = shapeOf(seed), W = sc.W, H = sc.H;
  const story = opt.story || STORIES[seed % STORIES.length], wet = WET[story] ?? 0.6, has = (...k) => k.includes(story);
  const S = SOILS[opt.soil || SOIL[story] || 'loam'], cs = seed * 7919 | 0;
  const n1 = fbm(seed + 1, 4), n2 = vnoise(seed + 2), n3 = fbm(seed + 3, 3), n5 = fbm(seed + 5, 3), n6 = fbm(seed + 6, 3), nW = fbm(seed + 9, 3), nT = fbm(seed + 10, 4), nM = fbm(seed + 12, 4), nP = fbm(seed + 13, 2);

  // the outline as a distance grid (positive inside), so every lookup is cheap
  const gx = (x) => (x + B) * ppu - 0.5, gy = (y) => (y + B) * ppu - 0.5;
  const ED = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = sc.ux(i), y = sc.uy(j); ED[j * W + i] = inPoly(pts, x, y) ? edgeDist(pts, x, y) : -edgeDist(pts, x, y); }
  const samp = (G, x, y, out = -9) => { const fx = gx(x), fy = gy(y), i = Math.floor(fx), j = Math.floor(fy); if (i < 0 || j < 0 || i >= W - 1 || j >= H - 1) return out; const u = fx - i, v = fy - j, p = j * W + i; return mix(mix(G[p], G[p + 1], u), mix(G[p + W], G[p + W + 1], u), v); };
  const ed = (x, y) => samp(ED, x, y), inside = (m = 3) => { for (let t = 0; t < 80; t++) { const x = (r() - 0.5) * 72, y = (r() - 0.5) * 72; if (ed(x, y) > m) return [x, y]; } return [0, 0]; };

  // tunnels and galleries: open channels, each from somewhere to somewhere, never a star. A groove grid holds the
  // distance to the nearest channel's centre line and that channel's half-width, so the floor can cut them as true
  // U-section channels with crumbly sides.
  const grooves = [], pits = [];
  const tunnel = (x, y, a, n, w, turn = 0.45) => { for (let m = 0; m < n; m++) { const [nx, ny] = polar(x, y, a, 1.2); if (ed(nx, ny) < 1.5) break; grooves.push([x, y, nx, ny, w]); x = nx; y = ny; a += (r() - 0.5) * turn; } return [x, y]; };
  const worms = has('worms', 'rootworm'), antsS = has('ants', 'ants2');
  // worms' burrows run a little way and end in a mouth; other stories have a stray tunnel or two
  const nTun = antsS ? 0 : worms ? 5 : has('dry') ? 0 : 2 + Math.floor(r() * 3);
  for (let k = 0; k < nTun; k++) { const [x, y] = inside(4); const [ex, ey] = tunnel(x, y, r() * 6.283, 6 + r() * 16, worms ? 1.1 + r() * 0.3 : 0.7); if (worms && r() < 0.5) pits.push([ex, ey, 0.9 + r() * 0.6]); }
  if (worms) for (let k = 0; k < 5 + r() * 4; k++) { const [x, y] = inside(4); pits.push([x, y, 0.8 + r() * 0.7]); }
  // ants: the nest's mouth, and galleries that leave it, wander, fork and widen into flat chambers here and there
  const rooms = [], nest = antsS ? [...inside(15), 4.2 + r()] : null;
  if (nest) {
    pits.push(nest); for (let k = 0; k < 3; k++) { const [sx, sy] = polar(nest[0], nest[1], r() * 6.283, Math.sqrt(r()) * nest[2] * 0.6); pits.push([sx, sy, 0.45 + r() * 0.25]); }   // shafts down from the chamber
    const grow = (x, y, a, n, w, depth) => { for (let m = 0; m < n; m++) { const [nx, ny] = polar(x, y, a, 1.1); if (ed(nx, ny) < 2.5) return; grooves.push([x, y, nx, ny, w]); x = nx; y = ny; a += (r() - 0.5) * 0.55;
      if (depth < 2 && m > 3 && r() < 0.08) grow(x, y, a + (r() < 0.5 ? 1 : -1) * (0.7 + r() * 0.6), n * 0.55, w * 0.85, depth + 1);
      if (m > 5 && r() < 0.03) rooms.push([x, y, 1.3 + r() * 1.3, a, 0.5 + r() * 0.3]); } };
    const nG = has('ants') ? 4 : 6, a0 = r() * 6.283;
    // two or three leave the nest; the rest are older runs elsewhere under the stone, so the whole is a maze, not a star
    for (let k = 0; k < nG; k++) { const a = a0 + k * 2.4 + (r() - 0.5) * 0.9, [sx, sy] = k < 3 ? polar(nest[0], nest[1], a, nest[2] * 0.85) : inside(6); grow(sx, sy, k < 3 ? a + (r() - 0.5) * 1.2 : r() * 6.283, 12 + r() * 20, 0.9 + r() * 0.3, 0); }
  }
  // where roots lay: a few channels the roots were pulled out of with the stone, and a few pale roots still lying
  // pressed in theirs
  const roots = [];
  const nRoot = has('dry') ? 1 : has('root', 'rootworm', 'pale') ? 3 : 1 + Math.floor(r() * 3);
  for (let k = 0; k < nRoot; k++) {
    let [x, y] = inside(2), a = r() * 6.283; const p = [], w = 0.18 + r() * 0.22;
    for (let m = 0; m < 10 + r() * 26; m++) { p.push([x, y]); a += (r() - 0.5) * 0.32; [x, y] = polar(x, y, a, 1.1); if (ed(x, y) < 0.5) break; }
    if (p.length > 3) roots.push({ p, w, gone: r() < 0.45 });
  }
  const G = new Float32Array(W * H).fill(9), GW = new Float32Array(W * H), RD = new Float32Array(W * H).fill(9), RW = new Float32Array(W * H);
  const raster = (D, Wd, ax, ay, bx, by, w, reach) => {
    const i0 = Math.max(0, Math.floor(gx(Math.min(ax, bx) - reach))), i1 = Math.min(W - 1, Math.ceil(gx(Math.max(ax, bx) + reach))), j0 = Math.max(0, Math.floor(gy(Math.min(ay, by) - reach))), j1 = Math.min(H - 1, Math.ceil(gy(Math.max(ay, by) + reach)));
    const ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey || 1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = sc.ux(i), y = sc.uy(j), t = clamp(((x - ax) * ex + (y - ay) * ey) / l2), d = Math.hypot(x - ax - ex * t, y - ay - ey * t), p = j * W + i; if (d / w < D[p] / (Wd[p] || 1)) { D[p] = d; Wd[p] = w; } }
  };
  // a channel's half-width wanders a little, so its sides are not ruled lines
  for (const [ax, ay, bx, by, w] of grooves) raster(G, GW, ax, ay, bx, by, w * (0.85 + 0.3 * (0.5 + 0.5 * n3(ax * 0.7, ay * 0.7))), w * 2 + 1);
  for (const { p, w } of roots) for (let k = 1; k < p.length; k++) raster(RD, RW, p[k - 1][0], p[k - 1][1], p[k][0], p[k][1], w, w * 5 + 0.6);

  // the pressed floor. Its parts, from broad to fine:
  //   the stone's print: the underside's gentle bow and the mould-sand stipple it pressed in, and where the stone was
  //     cracked, a thin ridge of soil squeezed up into the crack;
  //   contact: where the stone bore hard the crumbs are flattened into one skin; where its underside lifted away a
  //     little they stayed rounder and their boundaries more open;
  //   crumbs at three sizes, each a slight pad with a crack round it: the fractal of the loose soil, squashed;
  //   torn patches where the skin stuck to the stone and came away with it, a step down into rough crumbs;
  //   in drying soils, shrinkage plates; tunnels, burrows and chambers cut in; the wall rising round the edge.
  const ridges = []; for (let k = 0; k < (r() < 0.6 ? 1 : 2); k++) { let [x, y] = inside(6), a = r() * 6.283; const p = []; for (let m = 0; m < 12 + r() * 20; m++) { p.push([x, y]); a += (r() - 0.5) * 0.5; [x, y] = polar(x, y, a, 1.3); if (ed(x, y) < 2) break; } ridges.push(p); }
  const RG = new Float32Array(W * H).fill(9), RGW = new Float32Array(W * H);
  for (const p of ridges) for (let k = 1; k < p.length; k++) raster(RG, RGW, p[k - 1][0], p[k - 1][1], p[k][0], p[k][1], 0.22, 1.2);
  const plates = []; if (S.plates) for (let k = 0; k < Math.round(30 * S.plates); k++) plates.push([(r() - 0.5) * 96, (r() - 0.5) * 96]);
  const plateEdge = (x, y) => { if (!plates.length) return 9; const jx = x + n3(x * 0.3, y * 0.3) * 2.2, jy = y + n3(x * 0.3 + 7, y * 0.3) * 2.2; let a = 1e9, b = 1e9; for (const [cx, cy] of plates) { const d = (jx - cx) * (jx - cx) + (jy - cy) * (jy - cy); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return (Math.sqrt(b) - Math.sqrt(a)) / 2; };
  const cell = S.cell, info = { o: 0, g: 0, tear: 0, wall: 0, chan: 0, pit: 0, id0: 0, id1: 0, id2: 0, e0: 9, plate: 9, ridge: 0, root: 0, rootIn: 0 };
  const chD = antsS ? 1.0 : 1.05, chC = antsS ? 0.42 : 0.38;   // channel depth (per unit of half-width) and how much darker its floor is
  const sxA = r() * 3.1416, SX = [Math.cos(sxA), Math.sin(sxA)];
  const WALL = 3.4;   // how far the wall rises above the floor at the stone's edge
  const surf = (x, y, I) => {
    const d = ed(x, y), wb = 2.2 + 1.3 * (0.5 + 0.5 * nW(x * 0.15, y * 0.15));
    let z = -5 + n1(x * 0.07, y * 0.07) * 0.6 + n6(x * 0.25, y * 0.25) * 0.16;
    z += n5(x * 2.2, y * 2.2) * 0.012;                                                      // mould-sand stipple
    { const u = x * SX[0] + y * SX[1] + n3(x * 0.05, y * 0.05) * 6; z += 0.015 * Math.sin(u * 1.6) * smooth(-0.1, 0.5, n2(x * 0.06 + 2, y * 0.06 - 7)); }   // strike-off marks
    const rg = samp(RG, x, y, 9); if (rg < 0.5) z += 0.12 * (1 - smooth(0, 0.5, rg));         // soil squeezed up into the stone's crack
    // contact with the stone, 1 where it bore hard
    const contact = smooth(-0.35, 0.25, n6(x * 0.11 + 4, y * 0.11) + 0.2 * (S.press - 0.7));
    let o = clamp((1 - S.press) * 0.7 + (1 - contact) * 0.45);
    const tearN = nT(x * 0.09, y * 0.09) + n5(x * 0.5, y * 0.5) * 0.12, tearAt = 0.62 - S.tear * 1.4, tear = smooth(tearAt - 0.015, tearAt + 0.015, tearN);
    const wall = 1 - smooth(0, wb, d); o = Math.max(o, tear, smooth(0.2, 0.8, wall));
    // crumbs: big, middling, fine. Each is a low pad (rounder where open) inside a crack (wider where open)
    const ow = mix(0.28, 1, o), od = mix(0.22 + 0.5 * S.crack, 1.2, o), fx = n5(x * 1.4 + 3, y * 1.4) * 0.22, fy = n5(x * 1.4, y * 1.4 + 3) * 0.22, wx = x + n3(x * 0.45, y * 0.45) * 0.9 + fx, wy = y + n3(x * 0.45 + 9, y * 0.45) * 0.9 + fy;   // warped twice, so old crumb boundaries wander and kink instead of running straight
    let crumbs = 0, e0 = 9; const poreN = smooth(-0.2, 0.5, n2(x * 0.12 + 11, y * 0.12)) * 1.6 + 0.15; if (I) I.pore = 0;
    // first the clods the crumbs had gathered into, squashed into soft low mounds with soft dips between: the
    // relief you see in the skin from a step away, and the patchiness of its colour
    { const RL = cell[0] * 2.4, lx = x + n6(x * 0.13, y * 0.13) * 2.2, ly = y + n6(x * 0.13 + 5, y * 0.13) * 2.2; cells(lx / RL + 41.7, ly / RL, cs + 977);
      const e = CN.e * RL, show = smooth(0, 0.3, 0.55 + 0.4 * o - u01(CN.pair, 4));
      crumbs += -0.22 * mix(0.6, 1.3, o) * show * (1 - smooth(0, 1.4, e)) + 0.12 * mix(0.5, 1.4, o) * (1 - smooth(0, 0.9, CN.f1)) ** 1.5; if (I) I.idL = CN.id; }
    for (let s = 0; s < 3; s++) {
      const R = cell[s], k = s === 2 ? 2.2 : 1; cells((wx + fx * k) / R + s * 17.3, (wy + fy * k) / R, cs + s * 131);
      // not every old boundary still shows: in the pressed skin most have closed, the rest run a little way and stop
      const show = smooth(0, 0.25, mix(S.crack * [0.9, 0.6, 0.4][s], 1, o * o) - u01(CN.pair, 4));
      const e = CN.e * R, cw = (0.16 + 0.1 * (2 - s)) * ow * (0.6 + 0.8 * S.crack), dep = [0.42, 0.24, 0.12][s] * od * show * mix(0.45, 1, o);
      crumbs += -dep * Math.pow(1 - smooth(0, cw, e), 1.6) + [0.16, 0.09, 0.05][s] * mix([0.08, 0.2, 0.5][s], 1.4, o * o) * (1 - smooth(0.1, 0.75, CN.f1));
      if (s === 0) { I && (I.id0 = CN.id); e0 = show > 0.3 ? e / cw : 9; } else if (s === 1) { I && (I.id1 = CN.id); if (show > 0.3) e0 = Math.min(e0, e / cw * 1.6); } else if (I) I.id2 = CN.id;
      // a crumb that came away: a pit where it was
      if (s > 0 && u01(CN.id, 3) < 0.03 * poreN * (0.4 + o) * (s === 2 ? 1.6 : 1)) { crumbs -= [0, 0.45, 0.3][s] * (1 - smooth(0.2, 0.7, CN.f1)); if (I) I.pore = Math.max(I.pore, 1 - smooth(0.2, 0.7, CN.f1)); }
    }
    z += crumbs - tear * 0.55;
    // shrinkage plates: cracks open between them and the plates' rims curl up a little
    const pe = plateEdge(x, y); if (pe < 1.6) { const cw = 0.28 + 0.25 * (0.5 + 0.5 * n2(x * 0.4, y * 0.4)); z += pe < cw ? -1.4 * Math.sqrt(1 - (pe / cw) ** 2) : 0.18 * (1 - smooth(cw, 1.6, pe)); }
    // tunnels: U-section channels with a lip of pushed-out soil; burrow mouths; chambers
    const gd = samp(G, x, y, 9), gw = Math.max(0.3, samp(GW, x, y, 1));
    let chan = 0; if (gd < gw * 1.6) { const q = gd / gw; chan = 1 - smooth(0.5, 1.12, q); z += -gw * chD * Math.pow(chan, 0.7) + (q > 1 ? 0.05 * gw * Math.sin(Math.PI * (q - 1) / 0.6) : 0); }
    let pit = 0;
    for (const [px, py, pr] of pits) { const dd = Math.hypot(x - px, y - py) / pr; if (dd < 1) { if (pr > 3) { const k = smooth(1, 0.7, dd + n3(x * 0.4, y * 0.4) * 0.15); chan = Math.max(chan, k); z -= 1.0 * k; } else { const k = Math.sqrt(1 - dd * dd); pit = Math.max(pit, k); z -= 2.6 * k; } } }   // the nest's brood chamber is wide and flat-floored; burrows and shafts drop away
    for (const [rx, ry, rr, ra, rh] of rooms) { const u = ((x - rx) * Math.cos(ra) + (y - ry) * Math.sin(ra)) / rr, v = (-(x - rx) * Math.sin(ra) + (y - ry) * Math.cos(ra)) / (rr * rh), dd = Math.hypot(u, v); if (dd < 1) { const k = smooth(1, 0.6, dd); chan = Math.max(chan, k); z -= 0.8 * k; } }
    // roots: the channel a root lay in (empty if it went up with the stone)
    const rd = samp(RD, x, y, 9), rw = Math.max(0.12, samp(RW, x, y, 0.2)); let root = 0; if (I) I.rootHalo = 1 - smooth(0, rw * 5, rd); if (rd < rw * 1.3) { root = 1 - smooth(0, rw * 1.3, rd); z -= rw * 0.9 * Math.sqrt(clamp(1 - (rd / (rw * 1.3)) ** 2)); }
    // the wall: the soil rising to the surrounding ground, a section through it
    z += WALL * Math.pow(wall, 0.85);
    if (I) { I.o = o; I.tear = tear; I.wall = wall; I.chan = chan; I.pit = pit; I.e0 = e0; I.plate = pe; I.ridge = rg; I.root = root; I.d = d; I.contact = contact; }
    return z;
  };
  const floorZ = (x, y) => surf(x, y, null);

  // moisture: wetter in the middle and in the low spots, drying toward the open edge; in the soil's own colours
  const pal = S.pal, palW = pal.reduce((s, p) => s + p[1], 0);
  const pick = (u) => { let t = u * palW; for (const [c, w] of pal) { if (t < w) return c; t -= w; } return pal[0][0]; };
  const moist = (x, y, d, z) => clamp(wet + nM(x * 0.05, y * 0.05) * 0.45 - (1 - smooth(1, 12, d)) * 0.35 + clamp((-5.2 - z) * 0.5) * 0.4);
  const nG = vnoise(seed + 21), GRIT = hex('#8a8070'), CLAYC = hex('#6a3a22');
  const RUST = hex('#8a4a1c'), DARK = hex('#120c08'), ROOTC = [hex('#cbb48c'), hex('#a88a62'), hex('#6a4c34')];
  const FL = new Uint8Array(W * H), WA = new Float32Array(W * H), Z = new Float32Array(W * H), COL = new Float32Array(W * H * 3), SP = new Float32Array(W * H), SH = new Float32Array(W * H), MO = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = j * W + i; if (ED[p] <= 0) { Z[p] = -1e9; continue; }
    const x = sc.ux(i), y = sc.uy(j), I = info, z = surf(x, y, I); Z[p] = z;
    // the crumb's own colour: the big crumb chooses, a middling crumb inside it is now and then another kind,
    // fine ones vary its tone
    // pressed, the crumbs smear into one another and their differences soften
    const vv = mix(0.5, 1, I.o); let c = pick(u01(I.idL, 5)); if (u01(I.id0, 7) < 0.35) c = lerp3(c, pick(u01(I.id0, 15)), 0.7); if (u01(I.id1, 7) < 0.2) c = lerp3(c, pick(u01(I.id1, 15)), 0.6);
    c = lerp3(lerp3(pal[0][0], pal[1][0], 0.5), c, vv);
    c = mul(c, 1 + mix(0.7, 1, vv) * (0.4 * u01(I.id2, 9) - 0.2)); c = mul(c, 1 + vv * (0.16 * u01(I.id1, 21) - 0.08));
    // the grain of the soil still shows in the skin: specks of humus, mineral grit, a reddish crumb of clay
    c = mul(c, 1 + 0.14 * nG(x * 3.1, y * 3.1)); { const g = u01(I.id2, 17); if (g < 0.05) c = mul(c, 0.55); else if (g < 0.075) c = lerp3(c, GRIT, 0.45); else if (g < 0.085) c = lerp3(c, CLAYC, 0.5); }
    // gleyed clay: grey where water stood, with soft rusty mottles, rust lining the old root channels
    if (S.rust) { const rm = n2(x * 0.35 + 3, y * 0.35) * 0.7 + n5(x * 0.9, y * 0.9) * 0.5; c = lerp3(c, RUST, smooth(0.25, 0.85, rm) * 0.32 + I.rootHalo * 0.4); }
    if (S.sand && u01(I.id2, 1) < S.sand * 1.5) c = lerp3(c, hex('#a89c84'), 0.35);
    const tn = TONE[story]; if (tn) c = [c[0] * tn[0], c[1] * tn[1], c[2] * tn[2]];
    const m = moist(x, y, I.d, z); MO[p] = m; FL[p] = I.chan > 0.05 || I.pit > 0 || I.root > 0.05 || I.wall > 0.3 ? 1 : 0;
    // in the cracks, the dark of the voids; a channel's floor and a burrow's throat darker still
    const crack = 1 - smooth(0.2, 1.1, I.e0);
    c = mul(c, mix(1, 0.55, crack * (1 - I.o * 0.4))); if (I.pore > 0) c = mul(c, 1 - 0.55 * I.pore);
    if (I.plate < 0.5) c = mul(c, mix(0.35, 1, smooth(0.05, 0.5, I.plate)));
    c = mul(c, 1 - chC * I.chan); if (I.pit > 0) c = lerp3(c, DARK, Math.pow(I.pit, 0.6) * 0.85);
    // the wall: the soil's profile seen from above, dark humus at the top, browner below; the torn patches paler
    if (I.wall > 0) c = lerp3(c, mul(c, I.wall > 0.6 ? 0.78 : 1.12), smooth(0.25, 0.9, I.wall) * 0.6);
    // a root's empty channel keeps a pale lining; water darkens and deepens the colour
    if (I.root > 0) c = lerp3(c, mul(c, 1.25), I.root * 0.4);
    c = sat(mul(c, mix(1, 0.5, m)), mix(1, 1.1, m));
    // the pressed skin shines faintly where it is wet; the loose and torn parts are matte
    const skin = (1 - I.o) * (1 - crack * 0.8) * (1 - I.chan * 0.5);
    SP[p] = S.gloss * (0.03 + 0.32 * m * m) * (0.3 + 0.7 * skin); SH[p] = mix(24, 50, m * skin);   // a tight lobe: wet facets glint, the flat doesn't haze over
    COL[p * 3] = c[0]; COL[p * 3 + 1] = c[1]; COL[p * 3 + 2] = c[2];
  }
  // water: in the sodden soils it stands as a thin film in the lowest spots of the stone's print, filling the cracks
  // and dips between the crumbs so only their tops break through; flat, darker, with the sky faint in it
  if (S.bead) {
    const bs = []; for (let p = 0; p < W * H; p += 97) if (Z[p] > -1e8) { const x = sc.ux(p % W), y = sc.uy((p / W) | 0); bs.push(n1(x * 0.07, y * 0.07)); }
    bs.sort((a, b) => a - b); const thr = bs[Math.floor(bs.length * 0.07 * S.bead)] ?? -1;
    for (let p = 0; p < W * H; p++) {
      if (Z[p] < -1e8 || MO[p] < 0.8 || FL[p]) continue; const x = sc.ux(p % W), y = sc.uy((p / W) | 0), b = n1(x * 0.07, y * 0.07) + nP(x * 0.4, y * 0.4) * 0.03; if (b > thr) continue;
      const L = -5 + b * 0.6 + n6(x * 0.25, y * 0.25) * 0.16 + 0.03 * smooth(0, 0.03, thr - b); if (Z[p] >= L) continue;
      const k = clamp((L - Z[p]) * 6); Z[p] = L; WA[p] = k; COL[p * 3] *= mix(1, 0.6, k); COL[p * 3 + 1] *= mix(1, 0.62, k); COL[p * 3 + 2] *= mix(1, 0.68, k); SP[p] = mix(SP[p], 0.6, k); SH[p] = mix(SH[p], 140, k);
    }
  }
  // the surrounding ground only casts shade into the hollow
  sc.curOcc = 1; sc.ground((x, y) => (ed(x, y) > 0 ? null : -0.6), () => [0.2, 0.15, 0.1]); sc.curOcc = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = j * W + i; if (Z[p] < -1e8) continue;
    const zl = Z[i > 0 && Z[p - 1] > -1e8 ? p - 1 : p], zr = Z[i < W - 1 && Z[p + 1] > -1e8 ? p + 1 : p], zu = Z[j > 0 && Z[p - W] > -1e8 ? p - W : p], zd = Z[j < H - 1 && Z[p + W] > -1e8 ? p + W : p];
    const gx = -(zr - zl) * ppu / 2, gy = -(zd - zu) * ppu / 2, n = norm3([gx, gy, 1]);
    // a wet skin's gloss sits on the gentle tops; the steep little walls of cracks and pits are matte (else every
    // crack shoulder would flash as a bright streak)
    sc.put(p, Z[p], [COL[p * 3], COL[p * 3 + 1], COL[p * 3 + 2]], n, 0, SP[p] * (1 - smooth(0.1, 0.3, Math.hypot(gx, gy))), SH[p]);
    if (WA[p] > 0) { const k3 = p * 3; sc.em[k3] = 0.006 * WA[p]; sc.em[k3 + 1] = 0.0065 * WA[p]; sc.em[k3 + 2] = 0.0075 * WA[p]; }
  }
  const at = (m) => { const [x, y] = inside(m); return [x, y, floorZ(x, y)]; };
  const wetAt = (x, y) => moist(x, y, ed(x, y), floorZ(x, y));

  // the rest of the dirt, loose: the crumbling wall; the torn patches, rough with crumbs; crumbs that fell in from
  // the edge when the stone came up, most at the foot of the wall, a few rolled further; a clod or two broken off
  const wetS = S.plates ? -0.55 : (wet - 0.55) * 0.9;
  soil(sc, r, seed + 7, (x, y) => { const d = ed(x, y); if (d <= 0) return null; return d < 2.6 + n3(x * 0.3, y * 0.3) * 1.6 ? floorZ(x, y) + 0.3 : null; }, { wet: wetS - 0.15, organic: 0.01, casts: 0, clods: 0.004, density: 0.9 });
  soil(sc, r, seed + 8, (x, y) => { const d = ed(x, y); if (d < 2) return null; const I = {}; const z = surf(x, y, I); return I.tear > 0.7 && I.chan < 0.2 ? z - 0.15 : null; }, { wet: wetS + 0.1, organic: 0, casts: 0, clods: 0, density: 0.75, layers: [[0.5, 0.9, 0.25], [0.28, 0.5, 1.1]] });
  soil(sc, r, seed + 9, (x, y) => { const d = ed(x, y); if (d < 1.5) return null; const fall = Math.exp(-(d - 2) / 3.5) + 0.06 * (n2(x * 0.2, y * 0.2) > 0.4 ? 1 : 0); return n5(x * 0.7 + 30, y * 0.7) * 0.5 + 0.5 < fall * 0.55 ? floorZ(x, y) : null; }, { wet: wetS - 0.2, organic: 0, casts: 0, clods: 0, density: 0.55, layers: [[0.7, 1.3, 0.06], [0.4, 0.7, 0.3], [0.28, 0.4, 0.6]] });
  // root ends sticking out of the wall: cut and torn ends of roots that crossed under the stone's edge
  for (let k = 0; k < 3 + Math.floor(r() * 4); k++) {
    const q = pts[Math.floor(r() * pts.length)], l = Math.hypot(q[0], q[1]), ux = -q[0] / l, uy = -q[1] / l, a = Math.atan2(uy, ux) + (r() - 0.5) * 0.9, L = 1.4 + r() * 3, rad = 0.12 + r() * 0.2 + (r() < 0.25 ? 0.25 : 0);
    const x0 = q[0] + ux * 0.5, y0 = q[1] + uy * 0.5, z0 = floorZ(x0, y0) - 0.2 - r() * 0.8, [x1, y1] = polar(x0, y0, a, L), droop = Math.max(0, z0 - floorZ(x1, y1) - rad) * (0.2 + r() * 0.5);
    const col = lerp3(ROOTC[0], ROOTC[2], r() < 0.6 ? r() * 0.5 : 0.6 + r() * 0.4), [xm, ym] = polar(x0, y0, a + (r() - 0.5) * 0.3, L * 0.55);
    sc.stalk([[x0, y0, z0], [xm, ym, z0 - droop * 0.35], [x1, y1, z0 - droop]], (s) => rad * (1 - 0.25 * s), (s) => mul(col, 0.92 + 0.1 * Math.sin(s * 31 + k)), { tr: 0.15, sp: 0.12 });
    sc.blob([x1, y1, z0 - droop - rad * 0.55], rad * 0.95, rad * 0.95, rad * 0.85, [Math.cos(a), Math.sin(a)], () => lerp3(col, hex('#efe2c4'), 0.55), { sp: 0.2 });   // the broken end, paler
    if (r() < 0.5) { let [hx, hy] = polar(x0, y0, a, L * 0.4), b = a + (r() < 0.5 ? 1 : -1) * (0.5 + r() * 0.5); const hp = []; for (let m = 0; m < 4 + r() * 4; m++) { hp.push([hx, hy, z0 - droop * 0.2 - m * 0.06]); [hx, hy] = polar(hx, hy, b, 0.45); b += (r() - 0.5) * 0.8; } sc.stalk(hp, () => 0.05, () => mul(col, 1.15), { tr: 0.3 }); }   // a root hair or two
  }
  // pebbles: some set in the wall, some pressed flush into the floor by the stone
  const pebble = (x, y, z, a, pressed) => { const b = a * (0.6 + r() * 0.35), c = mul([hex('#6e6458'), hex('#8a7a64'), hex('#5a5048'), hex('#9a6a4a'), hex('#7a7468'), hex('#a09684')][Math.floor(r() * 6)], 0.75 + r() * 0.3), ax = r() * 6.283;
    sc.blob([x, y, z - (pressed ? b * 0.65 : 0.25)], a, b, b * 0.75, [Math.cos(ax), Math.sin(ax)], (u, v) => mul(c, 0.9 + 0.1 * Math.sin(u * 9 + v * 7) + (pressed ? 0.06 : 0)), { sp: pressed ? 0.25 : 0.12, sh: pressed ? 30 : 18 }); };
  for (let k = 0; k < 2 + Math.floor(r() * 3); k++) { const q = pts[Math.floor(r() * pts.length)], l = Math.hypot(q[0], q[1]), t = 0.9 + r() * 1.8, x = q[0] * (1 - t / l), y = q[1] * (1 - t / l); pebble(x, y, floorZ(x, y) + 0.7, 0.5 + r() * 0.9, false); }
  for (let k = 0; k < Math.floor(r() * 2.5); k++) { const q = pts[Math.floor(r() * pts.length)], l = Math.hypot(q[0], q[1]), t = 3.5 + r() * 2.5, x = q[0] * (1 - t / l), y = q[1] * (1 - t / l); pebble(x, y, floorZ(x, y) + 0.45, 0.4 + r() * 0.6, false); }
  for (let k = 0; k < Math.floor(r() * 3) + (S === SOILS.sandy || S === SOILS.crumbly ? 2 : 0); k++) { const [x, y] = inside(5); pebble(x, y, floorZ(x, y), 0.35 + r() * 0.7, true); }
  // the soil's own bits, pressed flat into it: fine pale rootlets, scraps of leaf and fibre, a glint of sand
  for (const rt of roots) if (!rt.gone) {
    const col = lerp3(ROOTC[0], ROOTC[1], r() * 0.8), p3 = rt.p.map(([x, y]) => [x, y, floorZ(x, y) - rt.w * 0.15]);
    sc.stalk(p3, (s) => rt.w * (1 - 0.35 * s), (s) => mul(col, 0.9 + 0.12 * Math.sin(s * 37)), { tr: 0.25, sp: 0.18, sh: 30 });
    for (let k = 0; k < rt.p.length / 5; k++) { const q = rt.p[Math.floor(r() * rt.p.length)]; let a = r() * 6.283, [x, y] = q; const pp = []; for (let m = 0; m < 4 + r() * 6; m++) { pp.push([x, y, floorZ(x, y) + 0.02]); a += (r() - 0.5) * 0.6; [x, y] = polar(x, y, a, 0.7); } sc.stalk(pp, () => 0.05 + r() * 0.03, () => mul(col, 1.1), { tr: 0.3, sp: 0.1 }); }
  }
  const nLit = Math.round(3 + 8 * (S.litter || 0));
  for (let k = 0; k < nLit; k++) { const [x, y] = inside(4), z = floorZ(x, y), a = r() * 6.283, L = 1.2 + r() * 3, [tx, ty] = polar(x, y, a, L), base = lerp3(hex('#2a180c'), hex('#5a3c22'), r()), m = wetAt(x, y);
    sc.leaf([x, y, z + 0.05], [tx, ty, z + 0.08], L * (0.25 + r() * 0.2), (s, q) => mul(base, (Math.abs(q) < 0.06 || Math.abs(Math.sin((s * 4 + Math.abs(q) * 1.5) * 5)) < 0.1 ? 0.7 : 1) * mix(1, 0.6, m)), { cup: 0, tr: 0.1, sp: 0.05 + m * 0.2, sh: 20, cut: (s, q) => Math.sin(s * 23 + q * 7 + a) * Math.sin(q * 11 - s * 5) > 0.45 }); }
  for (let k = 0; k < 400 * S.sand; k++) { const [x, y] = inside(2); crumb(sc, r, x, y, floorZ(x, y) - 0.12, 0.16 + r() * 0.12, hex('#d8d2c2'), 0.5, 0.6); }
  // water beading in the low wet spots
  if (S.bead) { const edge = []; for (let p = 0; p < W * H; p++) if (WA[p] > 0.05 && WA[p] < 0.8) edge.push(p);
    for (let k = 0; edge.length && k < Math.round((5 + r() * 8) * S.bead); k++) { const p = edge[Math.floor(r() * edge.length)]; F.dew(sc, r, sc.ux(p % W), sc.uy((p / W) | 0), 0.18 + r() * 0.3); } }

  // the story's set-pieces (stories.js)
  setPieces({ sc, r, pts, floorZ, inside, at, grooves, pits, nest, has, wet, wetAt, soil: opt.soil || SOIL[story], rooms, roots, inPoly: (x, y) => ed(x, y) > 0, edgeDist: (x, y) => Math.max(0, ed(x, y)) });
  // side characters: rarely more than two
  const extra = ['woodlouse', 'woodlouse', 'springtails', 'centipede', 'beetle', 'worm'].filter((k) => !(k === 'worm' && has('dry')));
  for (let k = 0; k < (has('dry') ? 1 : 1 + Math.floor(r() * 2)); k++) { const [x, y, z] = at(5); F[extra[Math.floor(r() * extra.length)]](sc, r, x, y, z); }
  // nothing shows past the stone's outline (the joint's own soil is there in the game); what reached over it stays
  // as an occluder, the overhanging edge casting its shade in
  for (let p = 0; p < W * H; p++) if (ED[p] <= 0 && sc.h[p] > -1e8) sc.occ[p] = 1;
  return { sc, bw: 2 * B, bh: 2 * B, pts, story };
}
module.exports = { hollow, STORIES, SOILS };
