#!/usr/bin/env python3
# Garden Path celebration sprites: UK garden butterflies seen from above, and dandelion seeds.
#   python3 media-src/garden-bake/fly.py [--test] [peacock tort brim white otip blue seed]
# Each butterfly becomes one atlas, fly-<sp>.webp: [upperside wing | underside wing | body], all three in the same
# frame: x outward from the body axis, y toward the tail, the forewing root at (0, 0); 3 px per mm (1 board unit = 3 mm).
# The wing is the RIGHT pair (fore + hind) in its own material coordinates, so the game can flap it by scaling x by
# cos(angle) about the body axis, mirror it for the left side, and show the underside when cos < 0.
# The sun is upper left (as in the rest of the medium), and only shades relief (veins, hair, the round body); the game
# lights each wing as a whole from its angle. Shapes and patterns were measured off specimen photos (dorsal), in mm.
# Needs numpy and Pillow; cwebp for the shipped WebP. PNGs go to media-src/garden-bake/out/.
import sys, os, json, math, subprocess
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out'); ASSETS = os.path.join(HERE, '..', 'garden-assets')
RES = 12          # painting pixels per mm
DS = 4            # filtered down to 3 px per mm
LV = np.array([-0.5, -0.62, 0.6]); LV = LV / np.linalg.norm(LV)

# ---------------------------------------------------------------- helpers
def C(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32) / 255
def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def boxb(a, r, axis):
    if r < 1: return a
    pad = [(0, 0)] * a.ndim; pad[axis] = (r + 1, r)
    c = np.cumsum(np.pad(a, pad, mode='edge'), axis=axis, dtype=np.float64)
    n = a.shape[axis]
    hi = np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), axis=axis); lo = np.take(c, np.arange(0, n), axis=axis)
    return ((hi - lo) / (2 * r + 1)).astype(np.float32)
def blur(a, sigma):
    if sigma <= 0.3: return a.astype(np.float32)
    w = math.sqrt(4 * sigma * sigma + 1); r = max(1, int(round((w - 1) / 2)))
    for _ in range(3): a = boxb(boxb(a, r, 0), r, 1)
    return a
def noise(h, w, cell, seed, octaves=1, gain=0.5):
    rs = np.random.default_rng(seed); out = np.zeros((h, w), np.float32); amp = 1; tot = 0
    for _ in range(octaves):
        gh, gw = int(h / cell) + 4, int(w / cell) + 4
        g = (rs.random((gh, gw)) * 2 - 1).astype(np.float32)
        im = Image.fromarray(g).resize((max(1, int(gw * cell)), max(1, int(gh * cell))), Image.BICUBIC)
        a = np.asarray(im); oy, ox = int(rs.random() * cell), int(rs.random() * cell)
        out += a[oy:oy + h, ox:ox + w] * amp; tot += amp; amp *= gain; cell = max(1.0, cell / 2)
    return out / tot
def catmull(pts, n=10, closed=True):
    P = np.array(pts, np.float64); m = len(P); out = []
    rng_ = range(m) if closed else range(m - 1)
    for i in rng_:
        p0, p1, p2, p3 = P[(i - 1) % m], P[i], P[(i + 1) % m], P[(i + 2) % m]
        if not closed: p0 = P[max(i - 1, 0)]; p3 = P[min(i + 2, m - 1)]
        for k in range(n):
            t = k / n; t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    if not closed: out.append(P[-1])
    return np.array(out)
def seg_dist(X, Y, poly):
    """distance (mm) from every pixel to an open polyline"""
    d = np.full(X.shape, 1e9, np.float32)
    for (ax, ay), (bx, by) in zip(poly[:-1], poly[1:]):
        vx, vy = bx - ax, by - ay; L2 = vx * vx + vy * vy + 1e-9
        t = np.clip(((X - ax) * vx + (Y - ay) * vy) / L2, 0, 1)
        d = np.minimum(d, np.hypot(X - ax - t * vx, Y - ay - t * vy))
    return d

class Frame:
    """a painting canvas in mm: x in [x0, x1], y in [y0, y1]"""
    def __init__(s, x0, x1, y0, y1):
        s.x0, s.y0 = x0, y0
        s.W, s.H = int(round((x1 - x0) * RES / DS)) * DS, int(round((y1 - y0) * RES / DS)) * DS
        xs = x0 + (np.arange(s.W) + 0.5) / RES; ys = y0 + (np.arange(s.H) + 0.5) / RES
        s.X, s.Y = np.meshgrid(xs.astype(np.float32), ys.astype(np.float32))
    def px(s, p): return ((p[0] - s.x0) * RES, (p[1] - s.y0) * RES)
    def poly(s, pts, val=1.0):
        im = Image.new('L', (s.W, s.H), 0); ImageDraw.Draw(im).polygon([s.px(p) for p in pts], fill=255)
        return np.asarray(im, np.float32) / 255 * val
    def lines(s, polys, width_mm, img=None):
        im = img or Image.new('L', (s.W, s.H), 0); d = ImageDraw.Draw(im)
        for pl in polys: d.line([s.px(p) for p in pl], fill=255, width=max(1, int(round(width_mm * RES))), joint='curve')
        return np.asarray(im, np.float32) / 255

def lay(rgb, m, col, a=1.0):
    col = C(col) if isinstance(col, str) else np.asarray(col, np.float32)
    rgb += (col - rgb) * (np.clip(m, 0, 1) * a)[..., None]

# ---------------------------------------------------------------- wings
class Wing:
    """one wing (fore or hind): outline, venation and the fields its pattern is painted with"""
    def __init__(s, fr, pts, ia, it, cell, kind, scallop=0.0, seed=1, outer_from=None, outer_to=None):
        s.fr, s.kind = fr, kind
        n = 10; dense = catmull(pts, n)
        s.ia, s.it, s.N = ia * n, it * n, len(dense)          # apex / tornus (or the hindwing's corners), in dense indices
        s.veins_end = s.vein_targets()
        if scallop:                                          # hollows between the vein ends (Aglais and friends)
            ends = sorted(set(int(round(e)) for e in s.veins_end if s.ia - n <= e <= s.it + n))
            d = dense.copy(); c = dense.mean(0)
            for a, b in zip(ends[:-1], ends[1:]):
                for i in range(a + 1, b):
                    f = (i - a) / (b - a); amp = scallop * math.sin(math.pi * f) ** 1.2
                    v = c - dense[i]; v /= np.linalg.norm(v); d[i] = dense[i] + v * amp
            dense = d
        s.out = dense
        s.mask = fr.poly(dense)
        a0 = int(outer_from * n) if outer_from is not None else int(s.ia)
        a1 = int(outer_to * n) if outer_to is not None else int(s.it)
        s.margin = dense[a0:a1 + 1]
        s.dm = seg_dist(fr.X, fr.Y, s.margin)                  # distance to the outer margin
        s.cell = cell
        s.vpolys = s.make_veins()
        rs = np.random.default_rng(seed)
        s.seed = seed
    def at(s, u):                                            # a point on the outline at a dense (fractional) index
        i = int(math.floor(u)) % s.N; f = u - math.floor(u); j = (i + 1) % s.N
        return (1 - f) * s.out[i] + f * s.out[j] if hasattr(s, 'out') else None
    def vein_targets(s):
        ia, it = s.ia, s.it
        if s.kind == 'fw':
            return [ia * 0.5, ia * 0.66, ia * 0.79, ia * 0.9, ia, ia + (it - ia) * 0.1, ia + (it - ia) * 0.3, ia + (it - ia) * 0.48,
                    ia + (it - ia) * 0.65, ia + (it - ia) * 0.8, it, it + 0.25 * (s.N - it) if False else it + 6]
        return [ia * 0.55, ia, ia + (it - ia) * 0.17, ia + (it - ia) * 0.34, ia + (it - ia) * 0.5, ia + (it - ia) * 0.66,
                ia + (it - ia) * 0.83, it, it + 0.3 * (s.N - it)]
    def make_veins(s):
        B, c1, c2 = [np.array(p, float) for p in s.cell]
        def cellpt(t):                                       # along base -> c1 -> c2 -> base
            if t <= 1: return B + (c1 - B) * t
            if t <= 2: return c1 + (c2 - c1) * (t - 1)
            return c2 + (B - c2) * min(1, t - 2)
        starts = ([0.25, 0.72, 0.86, 0.97, 1.0, 1.03, 1.15, 1.55, 2.0, 2.3, 2.62, 3.0] if s.kind == 'fw'
                  else [0.2, 0.75, 1.0, 1.3, 1.65, 2.0, 2.3, 3.0, 3.0])
        polys = []
        for st, en in zip(starts, s.veins_end):
            a = cellpt(st); b = s.at(en); m = (a + b) / 2
            # bow the vein a little toward the wing's centre line
            ctr = s.out.mean(0); bend = (ctr - m) * 0.06
            pts = [(1 - t) ** 2 * a + 2 * t * (1 - t) * (m + bend) + t * t * b for t in np.linspace(0, 1, 16)]
            polys.append(pts)
        polys.append([B, c1, c2, B])                         # the discal cell
        return polys

def fields(fr, w, seed):
    """noise fields shared by pattern code"""
    H, W = fr.H, fr.W
    F = type('F', (), {})()
    F.X, F.Y, F.dm, F.mask = fr.X, fr.Y, w.dm, w.mask
    F.n1 = noise(H, W, 3.0 * RES, seed + 1, 3)               # broad mottling
    F.n2 = noise(H, W, 0.6 * RES, seed + 2, 2)               # pattern edges
    F.gr = noise(H, W, 1.1, seed + 3, 1)                     # single scales
    # rows of scales: fine streaks running out from the root
    ang = np.arctan2(fr.Y, np.maximum(fr.X, 0.1)); rad = np.hypot(fr.X, fr.Y)
    st = noise(H, W, 1.0, seed + 4, 1)
    F.st = blur(st, 0.6) * 0.5 + noise(H, W, 2.0, seed + 5, 1) * 0.5
    F.ang, F.rad = ang, rad
    return F

def polyblob(fr, F, pts, soft=0.25, rag=0.35, smooth_pts=True):
    """an irregular patch: a (smoothed) polygon, softened, with a ragged scale-made edge"""
    P = catmull(pts, 8) if smooth_pts and len(pts) > 2 else pts
    m = blur(fr.poly(P), soft * RES)
    return smooth(0.5 - 0.22, 0.5 + 0.22, m + rag * 0.22 * F.n2 + 0.06 * F.gr)
def ell(F, cx, cy, rx, ry, ang=0.0, soft=0.15, rag=0.25):
    ca, sa = math.cos(ang), math.sin(ang); dx, dy = F.X - cx, F.Y - cy
    d = np.hypot((dx * ca + dy * sa) / rx, (-dx * sa + dy * ca) / ry) + rag * 0.25 * F.n2 + 0.05 * F.gr
    return smooth(1 + soft, 1 - soft, d)
def band(F, d0, d1, soft=0.2, rag=0.3):
    d = F.dm + rag * 0.4 * F.n2 + 0.04 * F.gr
    return smooth(d0 - soft, d0 + soft, d) * smooth(d1 + soft, d1 - soft, d)

def hairs(fr, rgb, alpha, segs, col_fn, rs, width=1):
    """draw hair strokes (list of (x0,y0,x1,y1) mm) into colour + alpha, blended"""
    im = Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(im, 'RGBA')
    am = Image.fromarray((np.clip(alpha, 0, 1) * 255).astype(np.uint8)); da = ImageDraw.Draw(am)
    for (x0, y0, x1, y1) in segs:
        c, a = col_fn(rs)
        p0, p1 = fr.px((x0, y0)), fr.px((x1, y1))
        d.line([p0, p1], fill=(int(c[0] * 255), int(c[1] * 255), int(c[2] * 255), int(a * 255)), width=width)
        # alpha: a hair adds coverage where it lies outside the wing
        da.line([p0, p1], fill=int(min(1, a * 1.3) * 255), width=width)
    rgb[:] = np.asarray(im, np.float32) / 255
    alpha[:] = np.maximum(alpha, np.asarray(am, np.float32) / 255 * 0.9)

def paint_wing(fr, w, pattern, sp, side, seed):
    F = fields(fr, w, seed)
    rgb = np.zeros((fr.H, fr.W, 3), np.float32) + 0.5
    pattern(F, rgb, fr, w)
    # veins: thin, a little darker (or paler), slightly raised
    vm = fr.lines(w.vpolys, sp.get('vein_w', 0.14))
    vm = blur(vm, 0.5) * w.mask
    vcol, va = sp['vein_' + side]
    if va: lay(rgb, vm * smooth(0.0, 1.2, F.dm + 0.3), vcol, va)
    if sp.get('dust_' + side):
        col, amt = sp['dust_' + side]
        lum = rgb.mean(-1); dark = smooth(0.45, 0.15, lum)
        lay(rgb, dark * smooth(0.55, 0.95, F.gr + 0.15 * F.n2) * w.mask, col, amt)
    # scale texture: per-scale grain + streaks
    tex = 1 + sp.get('grain', 0.07) * F.gr + sp.get('streak', 0.06) * F.st + 0.05 * F.n1
    rgb *= tex[..., None]
    # relief: vein ridges, and a slight sag of the membrane between them, lit from the upper left
    h = blur(vm, 1.2) * 0.6 + 0.05 * blur(F.n1, 3)
    gy, gx = np.gradient(h * 0.8 * RES / 12)
    nz = 1 / np.sqrt(gx * gx + gy * gy + 1); dif = (-gx * LV[0] - gy * LV[1] + LV[2]) * nz / LV[2]
    rgb *= (0.82 + 0.18 * dif)[..., None]
    alpha = w.mask.copy()
    return rgb, alpha, F

def fringe(fr, w, rgb, alpha, rs, col_fn, length=(0.15, 0.38), dens=40, from_to=None, chequer=None):
    """cilia: short hairs standing out from the margin"""
    pts = w.out; segs = []
    a, b = from_to if from_to else (int(w.ia), int(w.it))
    ctr = pts.mean(0)
    cols = []
    for i in range(a, b):
        p, q = pts[i % w.N], pts[(i + 1) % w.N]; L = np.hypot(*(q - p))
        k = max(1, int(L * dens))
        tx, ty = (q - p) / (L + 1e-9); nx, ny = ty, -tx
        if (p[0] - ctr[0]) * nx + (p[1] - ctr[1]) * ny < 0: nx, ny = -nx, -ny
        for j in range(k):
            f = rs.random(); x, y = p + (q - p) * f; ln = rs.uniform(*length); sk = rs.normal(0, 0.25)
            segs.append((x - nx * 0.15, y - ny * 0.15, x + (nx + tx * sk) * ln, y + (ny + ty * sk) * ln)); cols.append(i)
    it = iter(cols)
    def cf(r):
        i = next(it); c, a = col_fn(r, i); return c, a * 0.6
    hairs(fr, rgb, alpha, segs, cf, rs)

def base_hairs(fr, rgb, alpha, rs, n, root, spread, length, col_fn, mask=None):
    segs = []
    for _ in range(n):
        a = rs.uniform(*spread); r0 = rs.uniform(0, length[0])
        x0, y0 = root[0] + math.cos(a) * r0 + rs.normal(0, 0.4), root[1] + math.sin(a) * r0 + rs.normal(0, 0.6)
        ln = rs.uniform(*length[1:]); a2 = a + rs.normal(0, 0.15)
        segs.append((x0, y0, x0 + math.cos(a2) * ln, y0 + math.sin(a2) * ln))
    hairs(fr, rgb, alpha, segs, col_fn, rs)

def finish(fr, layers, lift=1.0):
    """composite (rgb, alpha) layers bottom-to-top, premultiply, filter down by DS"""
    acc = np.zeros((fr.H, fr.W, 3), np.float32); A = np.zeros((fr.H, fr.W), np.float32)
    for rgb, a in layers:
        acc = rgb * a[..., None] + acc * (1 - a[..., None]); A = a + A * (1 - a)
    h, w = fr.H // DS, fr.W // DS
    acc = acc.reshape(h, DS, w, DS, 3).mean((1, 3)); A = A.reshape(h, DS, w, DS).mean((1, 3))
    col = np.where(A[..., None] > 1e-4, acc / np.maximum(A[..., None], 1e-4), 0) * lift
    return np.dstack([np.clip(col, 0, 1), np.clip(A, 0, 1)])

# ---------------------------------------------------------------- species
SP = {}

# Peacock, Aglais io (55 mm)
def peacock_fw_up(F, rgb, fr, w):
    X, Y = F.X, F.Y
    rgb[:] = C('#b44a1d')
    lay(rgb, smooth(-0.6, 0.8, F.n1), '#c35a22', 0.5)                       # the red is uneven
    lay(rgb, smooth(9, 3, X + 0.6 * Y + 2 * F.n2), '#6d4a2c', 0.75)         # dusky, hairy base
    lay(rgb, band(F, -1, 1.6, 0.35, 0.4), '#5f5246', 0.9)                     # grey-brown outer border
    lay(rgb, band(F, -1, 0.5, 0.2), '#4a4038', 0.5)
    # costa: black and cream bars from the base out to the black patch
    cost = seg_dist(X, Y, catmull([(2.2, -1.2), (4, -3.4), (7, -6.4), (10, -9.3), (12.5, -10.6)], 6, False))
    near = smooth(1.8, 1.0, cost + 0.3 * F.n2) * smooth(1.5, 3.5, X) * smooth(13.5, 11.5, X)
    bars = 0.5 + 0.5 * np.sin((X * 0.62 - Y * 0.78) * 2 * math.pi / 0.75 + 1.3 * F.n2)
    lay(rgb, near, '#e8dcb4', 0.95); lay(rgb, near * smooth(0.35, 0.65, bars), '#18110d', 0.95)
    # black costal patch, and the cream wedge and black dash in front of it
    lay(rgb, polyblob(fr, F, [(10.2, -9.6), (13.6, -11.2), (15.0, -9.8), (14.6, -7.0), (13.2, -5.6), (11.2, -6.2), (10.0, -7.8)], 0.3), '#120c0a')
    lay(rgb, polyblob(fr, F, [(8.2, -7.0), (10.0, -7.6), (10.8, -6.0), (10.6, -4.6), (9.2, -4.4), (8.0, -5.6)], 0.3), '#efd28a')
    lay(rgb, polyblob(fr, F, [(9.6, -4.4), (10.4, -4.6), (10.2, -2.4), (9.6, -2.3)], 0.2), '#1c120d', 0.9)
    # the eye: yellow crescent, maroon centre, black rim, blue-lilac arcs toward the apex
    cx, cy = 19.7, -9.7
    r = (np.hypot((X - cx) / 1.0, (Y - cy) / 0.82) + 0.25 * F.n2) / 1.13
    eye = smooth(4.6, 4.0, r) * w.mask
    lay(rgb, eye * smooth(0.5, -0.5, X - cx + 1.6), '#f1d27e', 1.0)            # cream-yellow inner crescent
    lay(rgb, eye * smooth(-1.2, -0.3, X - cx) * smooth(1.6, 0.6, r - 2.2), '#f6e7b4', 0.5)
    lay(rgb, smooth(3.2, 2.6, r), '#5a1712', 1.0)                             # maroon centre
    lay(rgb, smooth(2.2, 0.6, r) * smooth(-2.5, 0.5, cx - X), '#7d2516', 0.6)
    arc = smooth(2.4, 3.0, r) * smooth(4.4, 3.8, r) * smooth(-1.0, 0.5, X - cx + 0.4 * (Y - cy))
    lay(rgb, arc, '#2d3d8c', 1.0)
    lay(rgb, arc * smooth(0.1, 0.6, F.gr * 0.5 + 0.5 * F.n2 + 0.2), '#6d8ff0', 0.9)
    for (sx, sy, rr) in [(22.0, -12.6, 0.55), (23.0, -10.8, 0.6), (21.8, -7.8, 0.6), (19.8, -6.2, 0.6)]:
        lay(rgb, ell(F, sx, sy, rr, rr * 0.7, 0.4, 0.5, 0.3), '#e7e2fb', 0.85)
    lay(rgb, smooth(4.6, 4.1, r) * smooth(3.7, 4.3, r) * smooth(-0.5, 0.5, X - cx - 0.5), '#130d0c', 0.95)   # dark outer rim
    for (sx, sy, rr) in [(19.4, -4.6, 0.55), (18.9, -2.0, 0.4)]:                                          # lilac dots below
        lay(rgb, ell(F, sx, sy, rr, rr * 0.75, 0.3, 0.5, 0.4), '#dcd5f5', 0.8)
def peacock_hw_up(F, rgb, fr, w):
    X, Y = F.X, F.Y
    rgb[:] = C('#86472a')
    lay(rgb, smooth(-0.6, 0.8, F.n1), '#9a5630', 0.4)
    lay(rgb, smooth(9, 3, X - 0.15 * Y + 1.5 * F.n2), '#4e3a2c', 0.85)
    lay(rgb, smooth(4.5, 8, Y) * smooth(6.5, 2.5, X + 0.3 * F.n2 * 3), '#c4baa4', 0.7)    # pale inner fold
    lay(rgb, band(F, -1, 3.4, 0.6, 0.7), '#5e5246', 0.8)
    lay(rgb, band(F, -1, 3.4, 0.6, 0.7) * smooth(0.3, 0.8, F.gr), '#8a7e6c', 0.5)
    cx, cy = 15.6, 9.8
    r = np.hypot((X - cx) / 1.0, (Y - cy) / 1.22) + 0.22 * F.n2
    lay(rgb, smooth(4.9, 4.3, r) * w.mask, '#ddd2ad', 1.0)                   # cream ring
    lay(rgb, smooth(4.9, 4.1, r) * smooth(3.6, 4.5, r), '#a89a7c', 0.5)
    lay(rgb, smooth(2.75, 2.45, r), '#0c0909', 1.0)                           # black pupil
    blue = smooth(2.3, 1.6, r) * smooth(-0.4, 0.6, (X - cx) * 0.7 - (Y - cy) * 0.5 + 0.3) + smooth(2.4, 2.0, r) * smooth(1.8, 2.3, r) * smooth(0.6, 1.4, -(X - cx) + (Y - cy))
    lay(rgb, blue * smooth(-0.1, 0.5, 0.6 * F.gr + 0.6 * F.n2 + 0.25), '#4f7be0', 0.95)
    lay(rgb, blue * smooth(0.5, 0.9, F.gr), '#9fc0ff', 0.6)
def peacock_fw_dn(F, rgb, fr, w):
    X, Y = F.X, F.Y
    rgb[:] = C('#1d1612')
    st = np.sin((X * 0.3 + Y) * 7 + 4 * F.n2 + 2 * F.n1)
    lay(rgb, smooth(0.3, 0.9, st), '#3a2b20', 0.8)                          # bark-like striations
    lay(rgb, smooth(14, 20, X + Y * 0.3 + F.n1 * 2), '#4b3c30', 0.55)
    lay(rgb, band(F, -1, 1.2, 0.3), '#5a4a3c', 0.5)
def peacock_hw_dn(F, rgb, fr, w):
    X, Y = F.X, F.Y
    rgb[:] = C('#191310')
    st = np.sin((X - Y * 0.4) * 6 + 4 * F.n2 + 2 * F.n1)
    lay(rgb, smooth(0.3, 0.9, st), '#33261c', 0.8)
    lay(rgb, smooth(11, 16, X + F.n1 * 2), '#463a30', 0.5)
    lay(rgb, band(F, -1, 1.2, 0.3), '#55463a', 0.5)

SP['peacock'] = dict(
    span=55,
    fw=dict(pts=[(2.0, -0.4), (3.8, -2.6), (6.9, -5.8), (10.0, -8.9), (13.1, -10.8), (16.2, -12.3), (19.4, -13.4), (22.5, -14.0), (24.1, -14.0), (25.0, -13.2), (24.7, -11.7), (25.5, -10.1), (26.4, -8.5), (25.3, -7.6), (24.1, -6.1), (24.2, -2.6), (24.2, 0.2), (23.8, 1.8), (20.9, 3.6), (17.8, 3.9), (11.6, 3.6), (6.9, 3.0), (3.8, 1.8), (2.0, 0.5)],
            ia=8, it=17, cell=[(2.4, 0), (12.5, -5.6), (13.0, -1.6)], scallop=0.25),
    hw=dict(pts=[(2.3, 2.0), (11.0, 2.3), (18.6, 3.0), (20.6, 6.8), (20.9, 9.9), (20.6, 13.0), (19.7, 14.9), (18.8, 16.1), (17.8, 18.0), (17.5, 19.2), (16.6, 19.9), (13.1, 21.8), (9.4, 22.2), (6.9, 22.1), (4.7, 19.2), (2.5, 16.1), (1.9, 11.4), (2.0, 7.4)],
            ia=2, it=13, cell=[(2.4, 2.4), (11.0, 6.8), (10.0, 10.5)], scallop=0.3),
    up=(peacock_fw_up, peacock_hw_up), dn=(peacock_fw_dn, peacock_hw_dn),
    vein_up=('#2a1a12', 0.35), vein_dn=('#0e0a08', 0.4), dust_up=('#d8c08a', 0.55), dust_dn=('#8a7a68', 0.4),
    fringe_up=lambda r, i: ((C('#6c6157') if (i // 9) % 2 else C('#3c3430')), 0.75),
    fringe_dn=lambda r, i: (C('#2a221d'), 0.7),
    hair=lambda r: (C('#7d6448') * r.uniform(0.7, 1.25), r.uniform(0.25, 0.6)),
    hair_hw=lambda r: (C('#b8a88a') * r.uniform(0.7, 1.15), r.uniform(0.2, 0.5)),
    body=dict(thorax=(2.81, 3.29), abd=(1.89, 15.5), head=1.25, col='#3e3226', hair='#8a6e48', hair2='#5d6a3c', abdcol='#3a2e24', ant=12.5, antcol='#2a221c', club='#d8cdb4', ringed=True),
)

# Small tortoiseshell, Aglais urticae (50 mm)
def tort_fw_up(F, rgb, fr, w):
    X, Y = F.X, F.Y
    rgb[:] = C('#e48c1c')
    lay(rgb, smooth(-0.5, 0.9, F.n1), '#ee9f2a', 0.6)
    lay(rgb, smooth(8.5, 3, X + 0.5 * Y + 2 * F.n2), '#5a4a30', 0.85)                     # dusky olive base, golden hairs on it
    lay(rgb, smooth(8.5, 3, X + 0.5 * Y + 2 * F.n2) * smooth(0.55, 0.85, F.gr), '#c9a24a', 0.5)
    # pale yellow costal fields between the black blocks
    for pts in ([(7.0, -6.2), (9.6, -8.4), (10.2, -6.6), (8.4, -5.0)], [(13.0, -10.6), (14.4, -11.4), (14.6, -9.8), (13.4, -9.2)]):
        lay(rgb, polyblob(fr, F, pts, 0.4, 0.5), '#f4cd60', 0.8)
    blk = '#1e1410'
    lay(rgb, polyblob(fr, F, [(6.3, -4.8), (8.9, -5.4), (9.6, -3.6), (9.1, -2.2), (7.6, -2.4), (6.0, -3.0)], 0.25), blk)          # block 1 (cell)
    lay(rgb, polyblob(fr, F, [(9.4, -8.7), (12.0, -10.3), (14.0, -8.6), (13.4, -6.6), (11.8, -5.5), (10.2, -6.4)], 0.25), blk)      # block 2
    lay(rgb, polyblob(fr, F, [(13.6, -11.0), (16.3, -12.4), (19.2, -12.8), (18.8, -10.4), (17.0, -8.8), (15.0, -9.4)], 0.25), blk)  # block 3
    lay(rgb, polyblob(fr, F, [(16.1, -12.4), (18.6, -13.2), (19.2, -12.1), (17.0, -11.4)], 0.2), '#f6f1e4', 0.95)                    # white apical spot
    for (cx, cy, rx, ry) in [(14.7, -5.2, 0.85, 0.75), (14.6, -2.7, 1.0, 0.8), (11.9, -0.2, 1.7, 1.15)]:
        lay(rgb, ell(F, cx, cy, rx, ry, 0.3, 0.2, 0.5), blk)
    lay(rgb, band(F, -1, 2.0, 0.3, 0.5), '#2a1d16')                                                                          # black border
    lay(rgb, band(F, -1, 0.65, 0.12, 0.2), '#6b5a48', 0.7)                                                                   # paler edge line
    lay(rgb, band(F, -1, 0.35, 0.1, 0.1), '#1e1612', 0.8)
    for (cx, cy) in [(20.6, -11.9), (20.9, -10.3), (21.2, -8.6), (20.3, -7.2), (19.9, -5.1), (19.8, -3.0), (19.4, -0.8)]:
        lay(rgb, ell(F, cx, cy, 0.42, 0.6, 0.2, 0.35, 0.6) * smooth(0.6, 0.9, F.dm), '#78c4e8', 0.95)
def tort_hw_up(F, rgb, fr, w):
    X, Y = F.X, F.Y
    rgb[:] = C('#e48c1c')
    lay(rgb, smooth(-0.5, 0.9, F.n1), '#ee9a26', 0.5)
    dark = smooth(4.2, 5.4, F.dm + 0.8 * F.n2 + 0.25 * F.n1 - 0.9 * smooth(6, 2, Y))   # the orange band follows the margin, narrower at the costa
    lay(rgb, dark, '#2e231b')
    lay(rgb, dark * smooth(6, 2, X) , '#4a4234', 0.7)
    lay(rgb, dark * smooth(0.6, 0.9, F.gr) * smooth(12, 4, X), '#c0a45a', 0.45)                  # golden hairs scattered on the dark
    lay(rgb, smooth(5.5, 8, Y) * smooth(7.5, 3.0, X + 0.6 * F.n2), '#8c8070', 0.85)                 # grey inner fold
    lay(rgb, polyblob(fr, F, [(14.2, 2.6), (16.6, 3.0), (17.2, 4.2), (15.2, 4.4)], 0.3), '#e9dcb8', 0.9)   # pale costal spot
    lay(rgb, band(F, -1, 2.1, 0.3, 0.5), '#271b15')
    lay(rgb, band(F, -1, 0.65, 0.12, 0.2), '#6b5a48', 0.7)
    lay(rgb, band(F, -1, 0.35, 0.1, 0.1), '#1e1612', 0.8)
    for (cx, cy) in [(17.1, 7.9), (17.1, 10.4), (16.4, 12.6), (15.2, 14.8), (13.3, 16.4), (11.2, 17.3), (9.3, 17.9)]:
        lay(rgb, ell(F, cx, cy, 0.55, 0.7, math.atan2(cy - 10, cx - 10), 0.35, 0.6) * smooth(0.6, 0.95, F.dm), '#7cc8ec', 0.95)
def tort_fw_dn(F, rgb, fr, w):
    X, Y = F.X, F.Y
    rgb[:] = C('#c8a466')
    lay(rgb, smooth(-0.5, 0.9, F.n1), '#d8b878', 0.5)
    lay(rgb, smooth(9, 4, X + 0.5 * Y + 2 * F.n2), '#3a2c22', 0.9)
    blk = '#2a1e18'
    lay(rgb, polyblob(fr, F, [(9.4, -8.7), (12.0, -10.3), (14.0, -8.6), (13.4, -6.6), (11.8, -5.5), (10.2, -6.4)], 0.3), blk, 0.9)
    lay(rgb, polyblob(fr, F, [(13.6, -11.0), (16.3, -12.4), (19.2, -12.8), (18.8, -10.4), (17.0, -8.8), (15.0, -9.4)], 0.3), blk, 0.85)
    lay(rgb, band(F, -1, 2.0, 0.4, 0.6), '#4a3a2c', 0.9)
def tort_hw_dn(F, rgb, fr, w):
    X, Y = F.X, F.Y
    rgb[:] = C('#3a2c22')
    lay(rgb, smooth(-0.3, 0.9, F.n1), '#4a382a', 0.6)
    pb = smooth(9.5, 10.5, X + 0.15 * Y + F.n2) * smooth(13.5, 12.5, X + 0.15 * Y + F.n2)
    lay(rgb, pb, '#b8a074', 0.8)
    lay(rgb, band(F, -1, 3.0, 0.5, 0.8), '#2a2018', 0.7)
SP['tort'] = dict(
    span=50,
    fw=dict(pts=[(2.0, -0.5), (3.9, -3.3), (6.1, -5.7), (8.6, -7.9), (11.3, -9.8), (14.0, -11.5), (16.8, -12.8), (19.2, -13.7), (20.9, -13.8), (21.7, -13.1), (22.2, -11.2), (22.9, -9.0), (22.0, -7.9), (21.3, -6.6), (21.4, -5.2), (21.1, -3.3), (20.9, -1.6), (20.3, 0.5), (19.8, 1.6), (18.1, 2.5), (15.4, 2.7), (12.1, 2.5), (8.6, 1.9), (5.3, 1.1), (3.1, 0.3)],
            ia=8, it=18, cell=[(2.4, 0), (11.0, -4.6), (11.6, -1.2)], scallop=0.3),
    hw=dict(pts=[(3.5, 1.6), (9.9, 1.8), (14.3, 2.2), (17.0, 3.8), (17.9, 4.9), (18.1, 7.1), (18.7, 8.7), (19.0, 11.2), (18.4, 12.8), (18.1, 14.2), (17.6, 15.3), (17.0, 16.7), (16.5, 17.5), (14.3, 18.0), (12.1, 18.6), (9.9, 18.9), (8.0, 19.7), (7.2, 18.6), (5.8, 16.7), (4.2, 13.9), (2.8, 11.2), (2.0, 8.7), (2.3, 6.0), (3.1, 3.8)],
            ia=3, it=16, cell=[(2.6, 2.4), (10.0, 5.8), (9.0, 9.0)], scallop=0.35),
    up=(tort_fw_up, tort_hw_up), dn=(tort_fw_dn, tort_hw_dn),
    vein_up=('#3a2414', 0.3), vein_dn=('#1a120c', 0.3), dust_up=('#c8b070', 0.5),
    fringe_up=lambda r, i: ((C('#d8cdb8') if (i // 8) % 2 else C('#2e2620')), 0.8),
    fringe_dn=lambda r, i: (C('#4a3c30'), 0.7),
    hair=lambda r: (C('#9a8a5a') * r.uniform(0.7, 1.3), r.uniform(0.25, 0.6)),
    hair_hw=lambda r: (C('#9c8c6c') * r.uniform(0.7, 1.2), r.uniform(0.2, 0.5)),
    body=dict(thorax=(2.56, 2.97), abd=(1.76, 14.0), head=1.15, col='#2c2a22', hair='#8a7a4a', hair2='#55663e', abdcol='#2a2620', ant=11, antcol='#241e1a', club='#e2c46a', ringed=True),
)

# Brimstone, Gonepteryx rhamni, male (60 mm)
def brim_fw_up(F, rgb, fr, w):
    X, Y = F.X, F.Y
    rgb[:] = C('#ecdf4e')
    lay(rgb, smooth(-0.8, 1.0, F.n1), '#f2e668', 0.25)
    lay(rgb, smooth(6, 2, X + 0.4 * Y + F.n2), '#d8d08a', 0.6)
    lay(rgb, ell(F, 14.0, -4.4, 0.6, 0.5, 0.3, 0.3, 0.3), '#e2891e', 0.95)
    cst = seg_dist(X, Y, catmull([(3, -2), (7, -7), (11, -10.5), (15, -13.2), (19, -15.2), (23, -16.6), (26.5, -17.4)], 6, False))
    lay(rgb, smooth(0.35, 0.1, cst) * w.mask, '#c47a62', 0.5)
def brim_hw_up(F, rgb, fr, w):
    X, Y = F.X, F.Y
    rgb[:] = C('#e8dc4c')
    lay(rgb, smooth(-0.8, 1.0, F.n1), '#f0e466', 0.25)
    lay(rgb, smooth(6, 2, X + F.n2), '#d6cf96', 0.6)
    lay(rgb, ell(F, 14.2, 10.0, 0.95, 0.8, 0.3, 0.3, 0.3), '#e88a1a', 0.95)
def brim_fw_dn(F, rgb, fr, w):
    rgb[:] = C('#d6dc96'); lay(rgb, smooth(-0.6, 0.9, F.n1), '#e2e2a6', 0.5)
    lay(rgb, ell(F, 14.0, -4.4, 0.55, 0.5, 0.3, 0.3, 0.3), '#a8705a', 0.8)
def brim_hw_dn(F, rgb, fr, w):
    rgb[:] = C('#cdd88c'); lay(rgb, smooth(-0.6, 0.9, F.n1), '#dbe0a0', 0.5)
    lay(rgb, ell(F, 14.2, 10.0, 0.8, 0.7, 0.3, 0.3, 0.3), '#a8705a', 0.8)
def brim_dots(F, rgb, w, col):
    for e in w.veins_end:
        p = w.at(e); lay(rgb, ell(F, p[0], p[1], 0.32, 0.32, 0, 0.3, 0.2) * smooth(0, 0.25, F.dm), col, 0.9)
def _wrap(f, col):
    def g(F, rgb, fr, w): f(F, rgb, fr, w); brim_dots(F, rgb, w, col)
    return g
SP['brim'] = dict(
    span=60,
    fw=dict(pts=[(2.0, -0.5), (4.0, -3.5), (7.0, -7.0), (11.0, -10.5), (15.0, -13.2), (19.0, -15.2), (23.0, -16.6), (26.4, -17.5), (28.3, -17.6), (27.5, -15.8), (26.9, -13.0), (26.6, -9.5), (26.1, -5.5), (25.0, -1.8), (23.4, 1.4), (19.0, 2.6), (13.0, 2.6), (7.0, 2.0), (3.2, 0.9)],
            ia=8, it=14, cell=[(2.4, 0), (13.6, -6.2), (14.4, -2.6)]),
    hw=dict(pts=[(2.5, 0.6), (12.0, 1.0), (19.0, 2.2), (22.4, 5.0), (24.0, 8.5), (24.2, 12.0), (23.0, 15.2), (22.6, 17.6), (20.4, 19.2), (17.0, 21.0), (13.0, 22.2), (9.5, 22.0), (6.4, 20.4), (4.0, 17.0), (2.6, 12.5), (2.0, 8.0), (2.0, 4.0)],
            ia=3, it=11, cell=[(2.6, 1.6), (13.0, 7.6), (12.4, 11.6)]),
    up=(_wrap(brim_fw_up, '#a85a3a'), _wrap(brim_hw_up, '#a85a3a')), dn=(_wrap(brim_fw_dn, '#9a5040'), _wrap(brim_hw_dn, '#9a5040')),
    vein_up=('#cfc246', 0.35), vein_dn=('#b8c47a', 0.6), vein_w=0.16, grain=0.04,
    fringe_up=lambda r, i: (C('#d8b050') if (i // 9) % 2 else C('#c4785a'), 0.6),
    fringe_dn=lambda r, i: (C('#c49070'), 0.6),
    hair=lambda r: (C('#e6e0b0') * r.uniform(0.8, 1.1), r.uniform(0.2, 0.5)),
    hair_hw=lambda r: (C('#e8e2b4') * r.uniform(0.8, 1.1), r.uniform(0.2, 0.45)),
    body=dict(thorax=(2.68, 3.18), abd=(1.69, 15.0), head=1.2, col='#9a9470', hair='#e2dcae', hair2='#c8c49a', abdcol='#a8a07a', abdhair='#e4dfb8', ant=11, antcol='#8c3c3c', club='#b05050', eye='#3a2826', palp='#d6c8a0'),
)

# Small white, Pieris rapae, female (48 mm)
def white_fw_up(F, rgb, fr, w):
    X, Y = F.X, F.Y
    rgb[:] = C('#f3f0e6')
    lay(rgb, smooth(-0.6, 0.9, F.n1), '#faf8f0', 0.5)
    lay(rgb, smooth(7, 2, X + 0.3 * Y + 2 * F.n2) * smooth(0.0, 0.8, F.gr + 0.6), '#8c8a84', 0.55)    # grey dusting at the base
    cst = seg_dist(X, Y, catmull([(3, -2), (7, -6.5), (10, -8.8), (14, -10.5)], 6, False))
    lay(rgb, smooth(0.9, 0.2, cst + 0.3 * F.n2) * smooth(0.2, 0.9, F.gr + 0.5), '#9a9890', 0.5)
    ap = polyblob(fr, F, [(14.2, -10.9), (17.5, -11.9), (20.6, -11.4), (21.4, -9.0), (21.2, -7.0), (19.4, -7.6), (17.4, -9.0), (15.2, -9.8)], 0.45, 0.9)
    lay(rgb, ap * smooth(-0.6, 0.6, F.gr * 0.7 + F.n2 * 0.6 + 0.35), '#55524e', 0.9)
    lay(rgb, ell(F, 14.8, -4.6, 1.05, 0.85, 0.2, 0.3, 0.7), '#3c3834', 0.95)
    lay(rgb, ell(F, 14.2, -0.2, 1.0, 0.9, 0.2, 0.3, 0.7), '#3c3834', 0.95)
    lay(rgb, ell(F, 10.5, 1.35, 3.2, 0.35, 0.05, 0.5, 0.8) * smooth(0.0, 0.8, F.gr + 0.4), '#7a7670', 0.6)
def white_hw_up(F, rgb, fr, w):
    X, Y = F.X, F.Y
    rgb[:] = C('#f2efe4')
    lay(rgb, smooth(-0.6, 0.9, F.n1), '#f8f6ee', 0.5)
    lay(rgb, smooth(7, 2, X + 2 * F.n2) * smooth(0.0, 0.8, F.gr + 0.6), '#9a9890', 0.5)
    lay(rgb, ell(F, 13.6, 2.3, 0.75, 0.55, 0.2, 0.3, 0.8), '#4a4642', 0.9)
def white_fw_dn(F, rgb, fr, w):
    X, Y = F.X, F.Y
    rgb[:] = C('#f2f0e6')
    lay(rgb, smooth(14, 19, X - 0.6 * Y + 2 * F.n2), '#ece4b0', 0.9)
    lay(rgb, ell(F, 14.8, -4.6, 1.0, 0.8, 0.2, 0.3, 0.7), '#4a4640', 0.9)
    lay(rgb, ell(F, 14.2, -0.2, 0.95, 0.85, 0.2, 0.3, 0.7), '#4a4640', 0.9)
def white_hw_dn(F, rgb, fr, w):
    X, Y = F.X, F.Y
    rgb[:] = C('#ebe3b0'); lay(rgb, smooth(-0.6, 0.9, F.n1), '#f0eac0', 0.5)
    lay(rgb, smooth(6, 2, X + 2 * F.n2) * smooth(0.0, 0.8, F.gr + 0.6), '#9a9a88', 0.45)
SP['white'] = dict(
    span=48,
    fw=dict(pts=[(2.0, -0.3), (4.0, -3.0), (7.0, -6.5), (10.0, -8.8), (14.0, -10.5), (17.0, -11.5), (19.6, -11.8), (20.8, -10.8), (21.2, -8.0), (20.9, -4.5), (20.2, -1.3), (19.2, 1.2), (15.0, 1.9), (10.0, 1.7), (5.0, 1.2), (2.6, 0.6)],
            ia=7, it=11, cell=[(2.4, 0), (11.6, -4.4), (12.0, -1.2)]),
    hw=dict(pts=[(2.0, 0.4), (10.0, 0.6), (15.0, 1.2), (17.4, 3.6), (18.4, 6.0), (18.4, 9.0), (17.5, 12.0), (15.5, 14.0), (12.0, 15.0), (8.0, 14.5), (5.0, 12.5), (2.7, 9.2), (1.6, 6.0), (1.6, 3.0)],
            ia=3, it=9, cell=[(2.4, 1.4), (10.0, 5.2), (9.4, 8.2)]),
    up=(white_fw_up, white_hw_up), dn=(white_fw_dn, white_hw_dn),
    vein_up=('#c8c4b8', 0.35), vein_dn=('#b8b494', 0.45), grain=0.05, streak=0.05,
    fringe_up=lambda r, i: (C('#f4f1e8'), 0.6), fringe_dn=lambda r, i: (C('#efe8c4'), 0.6),
    hair=lambda r: (C('#b8b4aa') * r.uniform(0.7, 1.15), r.uniform(0.2, 0.5)),
    hair_hw=lambda r: (C('#d8d4ca') * r.uniform(0.8, 1.1), r.uniform(0.2, 0.45)),
    body=dict(thorax=(2.20, 2.76), abd=(1.43, 12.5), head=1.0, col='#2a2826', hair='#cfcac0', hair2='#8a8680', abdcol='#34312e', abdhair='#d8d4ca', ant=9, antcol='#2a2826', antpale='#ece8de', club='#f0ece0', ringed=True, palp='#d8d4c8'),
)

# Orange-tip, Anthocharis cardamines, male (45 mm)
DY_OT = 1.5
def otip_fw_up(F, rgb, fr, w):
    X, Y = F.X, F.Y - DY_OT
    rgb[:] = C('#f4f2ea')
    lay(rgb, smooth(-0.6, 0.9, F.n1), '#fbfaf4', 0.5)
    P = [(x, y + DY_OT) for x, y in [(7.6, -13.5), (8.0, -10.0), (8.4, -8.0), (9.5, -5.4), (11.2, -3.4), (13.6, -1.8), (16.5, -0.8), (18.6, -0.2), (24, -1), (24, -15)]]
    m = blur(fr.poly(P), 0.55 * RES) + 0.18 * F.n2 + 0.05 * F.gr
    lay(rgb, smooth(0.12, 0.35, m) * w.mask, '#f4c23c', 0.9)                                # a yellow seam where the orange starts
    lay(rgb, smooth(0.4, 0.75, m) * w.mask, '#e9771b', 1.0)
    lay(rgb, smooth(-0.5, 0.9, F.n1) * smooth(0.4, 0.75, m), '#f08a28', 0.3)
    lay(rgb, ell(F, 10.8, -6.8 + DY_OT, 0.5, 0.42, 0.3, 0.3, 0.6), '#1e1814', 0.95)
    tip = smooth(2.6, 0.4, F.dm + 0.8 * F.n2) * smooth(-14, -7.5, -(Y)) * smooth(15.5, 18.5, X)
    lay(rgb, tip * smooth(-0.6, 0.5, F.gr * 0.8 + F.n2 * 0.7 + 0.2), '#3a3430', 0.85)
    lay(rgb, smooth(6.5, 2, X + 0.3 * Y + 2 * F.n2) * smooth(-0.1, 0.8, F.gr + 0.5), '#3a3a3a', 0.7)            # dark-dusted base
    cst = seg_dist(F.X, F.Y, catmull([(3, -4 + DY_OT), (6.4, -7.1 + DY_OT), (11.2, -10 + DY_OT), (16, -11.9 + DY_OT)], 6, False))
    lay(rgb, smooth(0.6, 0.15, cst) * smooth(0.4, 0.9, F.gr + 0.3), '#3a3632', 0.6)
def otip_hw_up(F, rgb, fr, w):
    X, Y = F.X, F.Y
    rgb[:] = C('#f2f1ea')
    mot = smooth(0.05, 0.35, F.n1 * 0.6 + F.n2 * 0.5 + 0.1)
    lay(rgb, mot, '#d7dbcc', 0.75)                                                         # the green marbling below, seen through
    lay(rgb, smooth(6, 2, X + 2 * F.n2) * smooth(-0.1, 0.8, F.gr + 0.5), '#3e3e3e', 0.6)
    for (cx, cy) in [(11.0, 1.6), (14.8, 3.2)]:
        lay(rgb, ell(F, cx, cy, 0.6, 0.35, 0.2, 0.4, 0.9) * smooth(-0.2, 0.6, F.gr + 0.3), '#3a3632', 0.7)
def otip_fw_dn(F, rgb, fr, w):
    X, Y = F.X, F.Y - DY_OT
    rgb[:] = C('#f4f2ea')
    lay(rgb, smooth(9.5, 12.0, X - 0.8 * (Y + 4) + F.n2) * smooth(17.5, 15.5, X + F.n2), '#f2a050', 0.75)
    mot = smooth(0.0, 0.3, F.n2 * 0.8 + F.n1 * 0.4) * smooth(15.0, 18, X) * smooth(-14, -6.5, -Y)
    lay(rgb, mot, '#7e8c3c', 0.85)
    lay(rgb, ell(F, 10.8, -6.8 + DY_OT, 0.45, 0.4, 0.3, 0.3, 0.6), '#2a2420', 0.9)
def otip_hw_dn(F, rgb, fr, w):
    X, Y = F.X, F.Y
    rgb[:] = C('#f2f2e8')
    v = blur(w.vm_raw, 4) if hasattr(w, 'vm_raw') else 0
    mot = smooth(-0.05, 0.25, F.n2 * 0.9 + F.n1 * 0.5 + 0.15)
    lay(rgb, mot, '#76863a', 0.92)
    lay(rgb, mot * smooth(0.3, 0.8, F.gr), '#4e5a2a', 0.5)
SP['otip'] = dict(
    span=45,
    fw=dict(pts=[(x, y + DY_OT) for x, y in [(2.1, -2.7), (4.0, -5.1), (6.4, -7.1), (8.8, -8.5), (11.2, -10.0), (13.6, -11.0), (16.0, -11.9), (17.9, -12.2), (19.9, -11.8), (20.8, -10.7), (21.2, -9.2), (20.9, -7.3), (20.3, -5.1), (19.4, -3.0), (18.2, -1.3), (16.5, -0.6), (13.6, -0.1), (10.0, 0.1), (6.4, 0.0), (4.0, -0.3), (2.3, -1.1)]],
            ia=8, it=14, cell=[(2.6, 0), (11.0, -4.6 + DY_OT), (11.4, -1.8 + DY_OT)]),
    hw=dict(pts=[(x, y + DY_OT) for x, y in [(2.3, -0.8), (10.0, -0.6), (13.6, 0.3), (15.5, 2.3), (17.0, 3.8), (17.7, 5.7), (17.7, 8.1), (17.2, 10.0), (16.5, 11.7), (15.3, 12.9), (13.6, 13.8), (10.7, 14.3), (8.1, 14.3), (6.2, 13.8), (4.5, 12.9), (2.8, 11.2), (1.8, 9.0), (1.6, 6.2), (1.8, 3.3)]],
            ia=3, it=13, cell=[(2.4, 1.6), (9.6, 5.6), (9.0, 8.4)]),
    up=(otip_fw_up, otip_hw_up), dn=(otip_fw_dn, otip_hw_dn),
    vein_up=('#c8c6ba', 0.3), vein_dn=('#d8dcc8', 0.0), grain=0.05, dust_up=('#9a9a90', 0.3),
    fringe_up=lambda r, i: (C('#f2f0e6') if (i // 7) % 3 else C('#5a5450'), 0.65), fringe_dn=lambda r, i: (C('#eeeedc'), 0.6),
    hair=lambda r: (C('#c8c8c0') * r.uniform(0.5, 1.15), r.uniform(0.25, 0.55)),
    hair_hw=lambda r: (C('#dcdcd4') * r.uniform(0.6, 1.1), r.uniform(0.25, 0.55)),
    body=dict(thorax=(2.20, 2.86), abd=(1.43, 13.0), head=1.0, col='#2a2a2a', hair='#d4d4cc', hair2='#a4aa6e', abdcol='#2e2e2e', abdhair='#c8c8c0', ant=9, antcol='#2a2826', antpale='#e8e4da', club='#ece6d6', ringed=True, palp='#d8d8d0'),
)

# Common blue, Polyommatus icarus, male (33 mm)
def blue_fw_up(F, rgb, fr, w):
    X, Y = F.X, F.Y
    rgb[:] = C('#7f8ce8')
    lay(rgb, smooth(-0.6, 0.9, F.n1), '#8f9cf2', 0.6)
    lay(rgb, smooth(0.2, 0.9, F.st + 0.3), '#a8b4ff', 0.25)
    lay(rgb, smooth(6, 2, X + 0.3 * Y + F.n2), '#6c78b8', 0.6)
    lay(rgb, band(F, -1, 0.32, 0.08, 0.1), '#1c1c2e', 0.95)
def blue_hw_up(F, rgb, fr, w):
    X, Y = F.X, F.Y
    rgb[:] = C('#7c8ae6')
    lay(rgb, smooth(-0.6, 0.9, F.n1), '#8c9af0', 0.6)
    lay(rgb, smooth(5, 2, X + F.n2), '#6c78b8', 0.6)
    lay(rgb, band(F, -1, 0.3, 0.08, 0.1), '#1c1c2e', 0.95)
    for k, e in enumerate(w.veins_end[2:8]):
        p = w.at(e); q = w.at(e + 4)
        m = (p + q) / 2
        lay(rgb, ell(F, m[0] * 0.95 + 0.4, m[1] * 0.95 + 0.4, 0.3, 0.3, 0, 0.4, 0.4), '#2a2a48', 0.5)
def blue_fw_dn(F, rgb, fr, w):
    X, Y = F.X, F.Y
    rgb[:] = C('#c4bab0'); lay(rgb, smooth(-0.6, 0.9, F.n1), '#cfc6bc', 0.5)
    lay(rgb, smooth(6, 2, X + F.n2), '#9aa4b8', 0.6)
    for (cx, cy) in [(8.0, -4.0), (10.6, -7.6), (11.6, -5.8), (12.2, -3.8), (12.0, -1.8), (11.2, -0.2)]:
        lay(rgb, ell(F, cx, cy, 0.6, 0.55, 0, 0.3, 0.3), '#f6f2ea', 0.95); lay(rgb, ell(F, cx, cy, 0.38, 0.34, 0, 0.3, 0.3), '#1e1a18', 0.95)
    lay(rgb, band(F, 0.6, 1.5, 0.15, 0.3), '#e8a060', 0.5)
def blue_hw_dn(F, rgb, fr, w):
    X, Y = F.X, F.Y
    rgb[:] = C('#c2b8ae'); lay(rgb, smooth(-0.6, 0.9, F.n1), '#cdc4ba', 0.5)
    lay(rgb, smooth(5, 2, X + F.n2), '#8c9cb4', 0.6)
    for (cx, cy) in [(4.2, 3.4), (6.6, 2.4), (8.4, 5.6), (7.2, 8.4), (10.4, 4.0), (11.0, 7.4), (10.0, 10.0), (5.4, 10.4)]:
        lay(rgb, ell(F, cx, cy, 0.55, 0.5, 0, 0.3, 0.3), '#f6f2ea', 0.95); lay(rgb, ell(F, cx, cy, 0.33, 0.3, 0, 0.3, 0.3), '#1e1a18', 0.95)
    lay(rgb, band(F, 0.5, 1.6, 0.15, 0.4), '#ea8a2a', 0.9)
    lay(rgb, band(F, 1.6, 2.2, 0.12, 0.3), '#f6f2ea', 0.8)
SP['blue'] = dict(
    span=33,
    fw=dict(pts=[(1.5, -0.5), (3.0, -3.5), (6.0, -6.8), (10.0, -9.5), (13.0, -10.8), (15.0, -11.0), (15.8, -9.5), (15.6, -6.0), (14.8, -2.5), (13.8, 0.0), (13.0, 1.2), (9.0, 1.6), (5.0, 1.3), (2.2, 0.6)],
            ia=5, it=10, cell=[(2.0, 0), (8.2, -4.2), (8.6, -1.6)]),
    hw=dict(pts=[(2.0, 0.2), (9.0, 0.4), (12.5, 1.8), (14.2, 5.0), (14.6, 8.0), (13.8, 10.8), (12.0, 12.6), (9.0, 13.6), (6.0, 13.2), (3.8, 11.4), (2.2, 8.5), (1.6, 4.5)],
            ia=2, it=8, cell=[(2.2, 1.2), (7.4, 4.6), (6.8, 6.8)]),
    up=(blue_fw_up, blue_hw_up), dn=(blue_fw_dn, blue_hw_dn),
    vein_up=('#3a3c74', 0.35), vein_dn=('#a89c90', 0.2), vein_w=0.1, streak=0.09,
    fringe_up=lambda r, i: (C('#f4f2ee'), 0.85), fringe_dn=lambda r, i: (C('#e8e2da'), 0.75),
    hair=lambda r: (C('#9aa6d8') * r.uniform(0.7, 1.2), r.uniform(0.25, 0.55)),
    hair_hw=lambda r: (C('#a4b0dc') * r.uniform(0.7, 1.2), r.uniform(0.25, 0.55)),
    body=dict(thorax=(1.71, 2.12), abd=(1.10, 9.2), head=0.85, col='#282a38', hair='#8a9ac8', hair2='#c4cae0', abdcol='#2c2e3e', abdhair='#9aa4cc', ant=7, ant_ang=24, antcol='#1e1e26', antpale='#e8e8ee', club='#d8b880', ringed=True, eye='#141416', palp='#c8cce0'),
)

# ---------------------------------------------------------------- body
def paint_body(sp, seed):
    b = sp['body']; rs = np.random.default_rng(seed)
    al = b['ant']; ang = math.radians(b.get('ant_ang', 22))
    hy0 = -0.4 - b['thorax'][1] - b['head'] * 0.5
    fr = Frame(-math.sin(ang) * al - 1.5, math.sin(ang) * al + 1.5, hy0 - b['head'] * 0.7 - math.cos(ang) * al - 1.0, b['abd'][1] + 1.0)
    X, Y = fr.X, fr.Y
    rgb = np.zeros((fr.H, fr.W, 3), np.float32); A = np.zeros((fr.H, fr.W), np.float32)
    def solid(m, col, shade=True, rough=0.0):
        nonlocal rgb, A
        c = C(col) if isinstance(col, str) else col
        s = 1.0
        rgb[:] = rgb * (1 - m[..., None]) + c * m[..., None]; A[:] = np.maximum(A, m)
    tw, tl = b['thorax']; aw, ae = b['abd']; hr = b['head']
    ty = -0.4; hy = ty - tl - hr * 0.5; a0 = ty + tl * 0.55
    # abdomen: tapered, segmented
    t = np.clip((Y - a0) / (ae - a0), 0, 1)
    wid = aw * (0.75 + 0.35 * np.sin(np.clip(t, 0, 1) * math.pi * 0.85 + 0.25)) * smooth(1.02, 0.82, t)
    abd = smooth(1.0, 0.86, np.abs(X) / np.maximum(wid, 0.05)) * smooth(a0 - 0.6, a0 + 0.6, Y) * smooth(ae + 0.1, ae - 0.5, Y)
    solid(abd, b['abdcol'])
    seg = 0.5 + 0.5 * np.cos((Y - a0) / (0.1 * (ae - a0)) * 2 * math.pi)
    rgb *= (1 - 0.2 * abd * seg)[..., None]
    # thorax and head
    th = smooth(1.0, 0.85, np.hypot(X / tw, (Y - ty) / tl)); solid(th, b['col'])
    hd = smooth(1.0, 0.8, np.hypot(X / (hr * 1.05), (Y - hy) / (hr * 0.9))); solid(hd, b['col'])
    # round shading of the whole body (cylinder lit from the upper left)
    nx = np.clip(X / np.maximum(np.where(Y > a0, wid, np.where(Y > hy + hr * 0.6, tw, hr)), 0.3), -1, 1)
    lit = 0.62 + 0.5 * np.clip(-nx * 0.7 + 0.55 * np.sqrt(1 - nx * nx) * 1.0, -0.5, 1)
    rgb *= lit[..., None]
    # eyes
    for sx in (-1, 1):
        ex, ey = sx * hr * 0.78, hy - hr * 0.15
        e = smooth(hr * 0.52, hr * 0.4, np.hypot(X - ex, Y - ey)); solid(e, C(b.get('eye', '#2a1f18')))
        hl = smooth(hr * 0.2, hr * 0.04, np.hypot(X - ex + hr * 0.18, Y - ey + hr * 0.16)); rgb[:] += (hl * 0.55)[..., None] * (A[..., None] > 0)
    # palps
    pm = smooth(0.45, 0.2, np.hypot(np.abs(X) - hr * 0.25, (Y - hy + hr + 0.35) / 1.6)) * hr
    lay(rgb, pm, b.get('palp', b['hair']), 0.9); A[:] = np.maximum(A, pm)
    # hair: thorax fur, abdomen fuzz
    segs = []
    for _ in range(int(900 * tw * tl / 7)):
        a = rs.uniform(0, 2 * math.pi); rr = math.sqrt(rs.random()); x0, y0 = math.cos(a) * rr * tw * 0.9, math.sin(a) * rr * tl * 0.9 + ty
        d = math.atan2(y0 - ty + tl * 0.8, x0) + rs.normal(0, 0.5); ln = rs.uniform(0.4, 1.3) * tw / 2.2
        segs.append((x0, y0, x0 + math.cos(d) * ln, y0 + math.sin(d) * ln))
    def hc(r):
        c = C(b['hair']) if r.random() < 0.7 else C(b.get('hair2', b['hair']))
        return c * r.uniform(0.6, 1.35), r.uniform(0.3, 0.75)
    hairs(fr, rgb, A, segs, hc, rs)
    segs = []
    for _ in range(int(220 * ae / 12)):
        y0 = rs.uniform(a0, ae - 0.4); tt = (y0 - a0) / (ae - a0); wd = aw * (0.75 + 0.35 * math.sin(tt * math.pi * 0.85 + 0.25))
        x0 = rs.uniform(-1, 1) * wd * 0.95; d = math.pi / 2 + math.copysign(rs.uniform(0.3, 1.2), x0); ln = rs.uniform(0.25, 0.7)
        segs.append((x0, y0, x0 + math.cos(d) * ln, y0 + math.sin(d) * ln))
    hairs(fr, rgb, A, segs, lambda r: (C(b.get('abdhair', b['hair'])) * r.uniform(0.6, 1.3), r.uniform(0.2, 0.5)), rs)
    # antennae: thin, ringed, clubbed
    for sx in (-1, 1):
        x0, y0 = sx * hr * 0.3, hy - hr * 0.7
        x1, y1 = x0 + sx * math.sin(ang) * al, y0 - math.cos(ang) * al
        pts = [(x0 + (x1 - x0) * k / 60 + sx * 0.25 * math.sin(k / 60 * math.pi), y0 + (y1 - y0) * k / 60) for k in range(61)]
        sh = fr.lines([pts], 0.11)
        if b.get('ringed'):
            along = np.hypot(X - x0, Y - y0); ring = 0.5 + 0.5 * np.sign(np.sin(along / 0.35 * math.pi))
            col = C(b['antcol']) * (1 - ring[..., None]) + C(b.get('antpale', '#d9d2c2')) * ring[..., None]
            rgb[:] = rgb * (1 - sh[..., None]) + col * sh[..., None]
        else:
            rgb[:] = rgb * (1 - sh[..., None]) + C(b['antcol']) * sh[..., None]
        A[:] = np.maximum(A, sh)
        cx, cy = x0 + (x1 - x0) * 0.94, y0 + (y1 - y0) * 0.94
        ca, sa = math.cos(ang), math.sin(ang)
        u = ((X - cx) * sx * sa - (Y - cy) * ca); v = ((X - cx) * ca + (Y - cy) * sx * sa)
        club = smooth(1.0, 0.75, np.hypot(u / 0.85, v / 0.26)); solid(club, b['antcol'])
        tip = smooth(1.0, 0.7, np.hypot((u - 0.55) / 0.45, v / 0.24)) * club; lay(rgb, tip, b['club'], 0.9)
    return fr, rgb, A

# ---------------------------------------------------------------- assemble one species
def wing_frame(sp):
    pts = sp['fw']['pts'] + sp['hw']['pts']
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    return Frame(-0.5, max(xs) + 1.2, min(ys) - 1.2, max(ys) + 1.2)

def build(name, sp, seed=1):
    fr = wing_frame(sp)
    out = {}
    fw = Wing(fr, sp['fw']['pts'], sp['fw']['ia'], sp['fw']['it'], sp['fw']['cell'], 'fw', sp['fw'].get('scallop', 0), seed)
    hw = Wing(fr, sp['hw']['pts'], sp['hw']['ia'], sp['hw']['it'], sp['hw']['cell'], 'hw', sp['hw'].get('scallop', 0), seed + 7)
    for side in ('up', 'dn'):
        rs = np.random.default_rng(seed + (0 if side == 'up' else 50))
        pf, ph = sp[side]
        hr, ha, _ = paint_wing(fr, hw, ph, sp, side, seed + 11)
        frgb, fa, _ = paint_wing(fr, fw, pf, sp, side, seed + 23)
        fcol = sp['fringe_' + side]
        fringe(fr, hw, hr, ha, rs, fcol, from_to=(int(hw.ia), int(hw.N * 0.97)))
        fringe(fr, fw, frgb, fa, rs, fcol)
        if side == 'up':
            base_hairs(fr, hr, ha, rs, 700, (2.0, 4.0), (-0.2, 1.4), (5.0, 1.5, 4.5), sp['hair_hw'])
            base_hairs(fr, frgb, fa, rs, 400, (2.0, 0.0), (-0.9, 0.3), (3.0, 1.0, 3.0), sp['hair'])
            fa *= 1; ha *= 1
        layers = [(hr, ha), (frgb, fa)] if side == 'up' else [(frgb, fa), (hr, ha)]   # from below, the hindwing lies over the forewing
        out[side] = finish(fr, layers)
    bfr, brgb, bA = paint_body(sp, seed + 99)
    out['body'] = finish(bfr, [(brgb, bA)])
    meta = dict(wing=dict(w=fr.W // DS, h=fr.H // DS, ox=-fr.x0 * RES / DS, oy=-fr.y0 * RES / DS),
                body=dict(w=bfr.W // DS, h=bfr.H // DS, ox=-bfr.x0 * RES / DS, oy=-bfr.y0 * RES / DS))
    return out, meta

def to_png(a, path):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(path)

def atlas(name, out, meta):
    ww, wh = meta['wing']['w'], meta['wing']['h']; bw, bh = meta['body']['w'], meta['body']['h']
    H = max(wh, bh); W = ww * 2 + bw
    A = np.zeros((H, W, 4), np.float32)
    A[:wh, :ww] = out['up']; A[:wh, ww:2 * ww] = out['dn']; A[:bh, 2 * ww:2 * ww + bw] = out['body']
    meta['atlas'] = dict(w=W, h=H, up=[0, 0], dn=[ww, 0], body=[2 * ww, 0])
    return A

def preview(name, out, meta, scale=3):
    """a full butterfly, wings open, on a stone-coloured ground: for checking"""
    ww, wh = meta['wing']['w'], meta['wing']['h']; ox, oy = meta['wing']['ox'], meta['wing']['oy']
    W = int(2 * ww + 20); H = wh + 20
    bg = np.zeros((H, W, 4), np.float32); bg[..., :3] = C('#c27a4e'); bg[..., 3] = 1
    cx = W / 2
    def comp(img, x0, y0):
        h, w = img.shape[:2]; a = img[..., 3:4]
        bg[y0:y0 + h, x0:x0 + w, :3] = img[..., :3] * a + bg[y0:y0 + h, x0:x0 + w, :3] * (1 - a)
    up = out['up']
    comp(up, int(round(cx - ox)), 10)
    comp(up[:, ::-1], int(round(cx - (ww - ox))), 10)
    b = out['body']; comp(b, int(round(cx - meta['body']['ox'])), int(round(10 + oy - meta['body']['oy'])))
    im = Image.fromarray((bg * 255).astype(np.uint8)).resize((W * scale, H * scale), Image.LANCZOS)
    return im

# ---------------------------------------------------------------- dandelion seeds
SEED_PX = 5          # shipped px per mm
SEED_W, SEED_H, SEED_OY = 16, 22, 7.5   # cell in mm; the pappus centre at (SEED_W / 2, SEED_OY)
SEED_VIEWS = [(0, 0), (22, 0), (42, 0), (62, 0), (84, 0), (30, 1.3), (60, 1.6)]   # (tilt deg, defocus blur mm)
def seed_sprite(tilt, defocus, seed):
    """one Taraxacum seed: a ribbed achene, a long thin beak, a parachute of ~100 bristles; tilted, seen from above"""
    rs = np.random.default_rng(seed); SS = 4; R = SEED_PX * SS; NW, NH = SEED_W * R, SEED_H * R
    col = Image.new('RGBA', (NW, NH), (0, 0, 0, 0)); d = ImageDraw.Draw(col, 'RGBA')
    tl = math.radians(tilt)
    def proj(p):                                     # tilt about the x axis, then look straight down (y down the screen)
        x, y, z = p; y2 = y * math.cos(tl) - z * math.sin(tl); z2 = y * math.sin(tl) + z * math.cos(tl)
        return (NW / 2 + x * R, SEED_OY * R + y2 * R), z2
    Ls = np.array([-0.5, -0.62, 0.6]); Ls /= np.linalg.norm(Ls)
    items = []
    # achene and beak hang below the parachute (-z)
    beak = [(0, 0, -k * 0.9) for k in range(11)]
    items.append(('beak', beak))
    # bristles
    nb = 110
    for i in range(nb):
        az = (i + rs.uniform(-0.35, 0.35)) / nb * 2 * math.pi; pol = math.radians(rs.uniform(52, 76)); ln = rs.uniform(5.2, 6.6)
        pts = []
        for k in range(13):
            t = k / 12; r = ln * t; up = 0.9 * t * t                              # bristles curl up a little toward the tips
            a = pol - 0.25 * t
            pts.append((math.cos(az) * math.sin(a) * r, math.sin(az) * math.sin(a) * r, math.cos(a) * r * 0.55 + up))
        items.append(('bristle', pts))
    # painter's order: lowest first
    def depth(it): return np.mean([proj(p)[1] for p in it[1]])
    items.sort(key=depth)
    for kind, pts in items:
        P = [proj(p)[0] for p in pts]
        if kind == 'beak':
            d.line(P, fill=(214, 204, 176, 255), width=max(1, int(0.09 * R)))
            # the achene: ribbed, olive-brown, with tiny spines at its top
            top = proj((0, 0, -9.2))[0]; bot = proj((0, 0, -12.6))[0]
            for k in range(24):
                t = k / 23; cx, cy = top[0] + (bot[0] - top[0]) * t, top[1] + (bot[1] - top[1]) * t
                w = (0.26 + 0.12 * math.sin(t * math.pi)) * R * (1 - 0.5 * t * t)
                sh = 0.85 + 0.15 * math.sin(k * 2.1)
                d.ellipse([cx - w, cy - w * 0.9, cx + w, cy + w * 0.9], fill=(int(128 * sh), int(96 * sh), int(58 * sh), 255))
            for k in range(10):
                t = k / 9; cx, cy = top[0] + (bot[0] - top[0]) * t, top[1] + (bot[1] - top[1]) * t
                d.line([(cx - 0.18 * R, cy), (cx - 0.05 * R, cy)], fill=(176, 146, 100, 200), width=max(1, int(0.05 * R)))
                d.line([(cx + 0.06 * R, cy), (cx + 0.18 * R, cy)], fill=(70, 50, 30, 200), width=max(1, int(0.05 * R)))
        else:
            for a, b, pa, pb in zip(P[:-1], P[1:], pts[:-1], pts[1:]):
                v = np.array(pb) - np.array(pa); v /= np.linalg.norm(v) + 1e-9
                glint = np.linalg.norm(np.cross(v, Ls))                              # a fibre across the sun shines
                br = 0.72 + 0.28 * glint ** 3 + rs.uniform(-0.06, 0.06)
                c = (int(min(255, 255 * br)), int(min(255, 250 * br)), int(min(255, 236 * br)), int(rs.uniform(170, 245)))
                d.line([a, b], fill=c, width=2)
            for k in range(4):                                                       # fine barbs toward the tip
                j = rs.integers(7, 12); a, b = np.array(P[j]), np.array(P[j + 1]); v = b - a; nrm = np.array([-v[1], v[0]]) / (np.linalg.norm(v) + 1e-9)
                q = a + v * rs.random(); sd = 1 if rs.random() < 0.5 else -1
                d.line([tuple(q), tuple(q + (v / (np.linalg.norm(v) + 1e-9) * 0.25 + nrm * sd * 0.22) * R)], fill=(250, 246, 232, int(rs.uniform(90, 170))), width=1)
    # the small white disk where the bristles meet
    c0 = proj((0, 0, 0))[0]; rr = 0.22 * R; d.ellipse([c0[0] - rr, c0[1] - rr, c0[0] + rr, c0[1] + rr], fill=(246, 242, 228, 255))
    a = np.asarray(col, np.float32) / 255
    # premultiply, (defocus), filter down
    pm = a[..., :3] * a[..., 3:4]; al = a[..., 3]
    if defocus:
        sg = defocus * R
        pm = np.dstack([blur(pm[..., i], sg) for i in range(3)]); al = blur(al, sg)
        boost = 2.2; pm *= boost; al = np.clip(al * boost, 0, 1); pm = np.minimum(pm, al[..., None])
    h, w = NH // SS, NW // SS
    pm = pm.reshape(h, SS, w, SS, 3).mean((1, 3)); al = al.reshape(h, SS, w, SS).mean((1, 3))
    rgb = np.where(al[..., None] > 1e-4, pm / np.maximum(al[..., None], 1e-4), 0)
    return np.dstack([np.clip(rgb, 0, 1), np.clip(al, 0, 1)])

def build_seeds():
    cells = [seed_sprite(t, b, 500 + i) for i, (t, b) in enumerate(SEED_VIEWS)]
    h, w = cells[0].shape[:2]
    A = np.zeros((h, w * len(cells), 4), np.float32)
    for i, c in enumerate(cells): A[:, i * w:(i + 1) * w] = c
    return A, dict(w=w, h=h, ox=w / 2, oy=SEED_OY * SEED_PX, n=len(cells), pxmm=SEED_PX, views=SEED_VIEWS)

if __name__ == '__main__':
    args = sys.argv[1:]; test = '--test' in args; which = [a for a in args if not a.startswith('--')] or list(SP) + ['seed']
    os.makedirs(OUT, exist_ok=True)
    allmeta = {}
    for i, name in enumerate(which):
        if name not in SP: continue
        out, meta = build(name, SP[name], seed=100 + 37 * i)
        A = atlas(name, out, meta)
        png = os.path.join(OUT, 'fly-' + name + '.png'); to_png(A, png)
        preview(name, out, meta).save(os.path.join(OUT, 'fly-' + name + '-pv.png'))
        if not test:
            webp = os.path.join(ASSETS, 'fly-' + name + '.webp')
            subprocess.run(['cwebp', '-quiet', '-q', '88', '-alpha_q', '90', '-m', '6', png, '-o', webp], check=True)
            meta['bytes'] = os.path.getsize(webp)
        allmeta[name] = meta
        print(name, json.dumps(meta))
    if 'seed' in which or not [a for a in args if not a.startswith('--')]:
        A, meta = build_seeds(); png = os.path.join(OUT, 'seed-pappus.png'); to_png(A, png)
        if not test:
            webp = os.path.join(ASSETS, 'seed-pappus.webp')
            subprocess.run(['cwebp', '-quiet', '-q', '86', '-alpha_q', '92', '-m', '6', png, '-o', webp], check=True)
            meta['bytes'] = os.path.getsize(webp)
        print('seed', json.dumps(meta)); allmeta['seed'] = meta
    # the numbers garden.js needs (paste into FLYM): per species [wing w, h, ox, oy, body w, h, ox, oy]; seeds [w, h, ox, oy, n]
    js = {k: [m['wing']['w'], m['wing']['h'], round(m['wing']['ox'], 1), round(m['wing']['oy'], 1), m['body']['w'], m['body']['h'], round(m['body']['ox'], 1), round(m['body']['oy'], 1)] for k, m in allmeta.items() if k != 'seed'}
    if 'seed' in allmeta: m = allmeta['seed']; js['seed'] = [m['w'], m['h'], m['ox'], m['oy'], m['n']]
    print('FLYM =', json.dumps(js, separators=(',', ':')))
    tot = sum(m.get('bytes', 0) for m in allmeta.values()); print('total', tot, 'B')
