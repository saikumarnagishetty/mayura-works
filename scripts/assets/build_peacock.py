"""
Builds the MAYURA WORKS peacock and plinth from code, inside Blender.

    blender --background --factory-startup --python scripts/assets/build_peacock.py -- <project-root>

Every surface is generated here: the body is a swept anatomical profile, and each contour
feather is its own piece of curved geometry laid along that profile, so it follows the skin
exactly. Ambient occlusion is ray-cast and baked into the vertex colours.

Axes while modelling:  f = forward, u = up, s = the bird's left.
Blender object space:  x = s, y = -f, z = u   ->   glTF: +Z forward, +Y up.
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else os.getcwd()
TEX = os.path.join(ROOT, "assets", "source", "textures")
OUT = os.path.join(ROOT, "assets", "source")
LITE = "--lite" in sys.argv  # fewer rows per feather, for phones
NAME = "peacock-lite" if LITE else "peacock"
rand = np.random.default_rng(2026)


# ----------------------------------------------------------------- utilities
def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = np.asarray(t, float)
    if np.ndim(t) > 0:
        t = t[..., None]
    return np.asarray(a, float) * (1 - t) + np.asarray(b, float) * t


def lin(h):
    """sRGB hex to linear RGB."""
    c = np.array([int(h[i : i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def norm(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def to_blender(p):
    """(f, u, s) -> (x, y, z)"""
    p = np.asarray(p, float)
    return np.stack([p[..., 2], -p[..., 0], p[..., 1]], axis=-1)


# ----------------------------------------------------------------- anatomy
#   f, u, half-width, half-height
PROFILE = np.array([
    [-2.30, 2.98, 0.10, 0.08],
    [-2.05, 2.97, 0.34, 0.27],
    [-1.60, 2.92, 0.62, 0.54],
    [-1.00, 2.80, 0.84, 0.80],
    [-0.30, 2.70, 0.96, 0.98],
    [0.35, 2.74, 0.97, 1.04],
    [0.95, 3.00, 0.86, 0.95],
    [1.36, 3.46, 0.62, 0.71],
    [1.50, 4.02, 0.41, 0.475],
    [1.45, 4.60, 0.29, 0.33],
    [1.39, 5.14, 0.232, 0.255],
    [1.44, 5.62, 0.218, 0.232],
    [1.62, 5.99, 0.246, 0.262],
    [1.88, 6.17, 0.258, 0.266],
    [2.14, 6.175, 0.205, 0.212],
    [2.34, 6.12, 0.125, 0.128],
    [2.44, 6.085, 0.05, 0.05],
])


def catmull(P, x):
    """Centripetal-ish Catmull-Rom through rows of P, x in [0, len-1]."""
    n = len(P) - 1
    x = np.clip(np.asarray(x, float), 0, n - 1e-6)
    i = np.floor(x).astype(int)
    t = (x - i)[..., None]
    g = lambda k: P[np.clip(k, 0, n)]
    p0, p1, p2, p3 = g(i - 1), g(i), g(i + 1), g(i + 2)
    return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t**2
                  + (3 * p1 - p0 - 3 * p2 + p3) * t**3)


# arc-length table, so s in [0, 1] runs evenly from tail to beak
_x = np.linspace(0, len(PROFILE) - 1, 1200)
_c = catmull(PROFILE, _x)
_d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(_c[:, :2], axis=0), axis=1))])
LENGTH = _d[-1]
ARC = _d / LENGTH


def spine(s):
    c = catmull(PROFILE, np.interp(s, ARC, _x))
    e = 0.004
    a = catmull(PROFILE, np.interp(np.clip(s - e, 0, 1), ARC, _x))
    b = catmull(PROFILE, np.interp(np.clip(s + e, 0, 1), ARC, _x))
    T = norm(b[..., :2] - a[..., :2])
    return c, T


def s_at(f, u):
    k = np.argmin(np.hypot(_c[:, 0] - f, _c[:, 1] - u))
    return ARC[k]


S_NECK = s_at(1.15, 3.2)
S_MID = s_at(1.49, 4.6)
S_HEAD = s_at(1.55, 5.75)


def surface(s, th):
    """Point on the skin. th = 0 left side, pi/2 top (dorsal), -pi/2 underside."""
    s, th = np.broadcast_arrays(np.asarray(s, float), np.asarray(th, float))
    c, T = spine(s)
    N = np.stack([-T[..., 1], T[..., 0]], axis=-1)
    ct, st = np.cos(th), np.sin(th)
    rs, rv = c[..., 2], c[..., 3]
    # keel: the breast and belly are slightly narrower underneath
    keel = 1 - 0.13 * np.clip(-st, 0, 1) ** 2 * (1 - smooth(S_NECK, S_MID, s))
    # cheeks: widen the lower half of the head a little
    f = c[..., 0] + N[..., 0] * rv * st
    u = c[..., 1] + N[..., 1] * rv * st
    return np.stack([f, u, rs * ct * keel], axis=-1)


def surface_normal(s, th):
    e = 2e-3
    dS = surface(np.clip(s + e, 0, 1), th) - surface(np.clip(s - e, 0, 1), th)
    dT = surface(s, th + e) - surface(s, th - e)
    n = norm(np.cross(dS, dT))
    c, _ = spine(np.asarray(s, float))
    out = surface(s, th) - np.stack([c[..., 0], c[..., 1], np.zeros_like(c[..., 0])], -1)
    return np.where((np.sum(n * out, -1) < 0)[..., None], -n, n)


# ----------------------------------------------------------------- skeleton
BONES = {
    # name: (head f,u)  (tail f,u)  parent
    "root": ((0.0, 1.2), (0.0, 1.8), None),
    "body": ((-0.3, 2.6), (0.8, 2.8), "root"),
    "chest": ((0.5, 2.7), (0.9, 2.9), "body"),
    "neck1": ((1.2, 3.25), (1.50, 4.05), "body"),
    "neck2": ((1.50, 4.05), (1.47, 4.85), "neck1"),
    "neck3": ((1.47, 4.85), (1.50, 5.6), "neck2"),
    "head": ((1.50, 5.6), (1.9, 6.2), "neck3"),
    "crest": ((1.72, 6.42), (1.66, 6.9), "head"),
}
BONE_NAMES = list(BONES)
_centres = [("body", 0.0), ("body", s_at(0.6, 2.85)), ("neck1", s_at(1.44, 3.75)),
            ("neck2", s_at(1.49, 4.55)), ("neck3", s_at(1.47, 5.25)), ("head", s_at(1.62, 5.92)), ("head", 1.0)]


def weights_for(s):
    s = np.atleast_1d(np.asarray(s, float))
    W = np.zeros((len(s), len(BONE_NAMES)))
    for (na, a), (nb, b) in zip(_centres[:-1], _centres[1:]):
        m = (s >= a) & (s <= b)
        t = smooth(a, b, s[m])
        W[m, BONE_NAMES.index(na)] += 1 - t
        W[m, BONE_NAMES.index(nb)] += t
    # breathing: the breast and flanks swell with the chest bone
    ch = 0.75 * smooth(s_at(-1.3, 2.86), s_at(0.1, 2.7), s) * (1 - smooth(s_at(0.9, 2.98), S_NECK + 0.05, s))
    i, j = BONE_NAMES.index("body"), BONE_NAMES.index("chest")
    W[:, j] = W[:, i] * ch
    W[:, i] *= 1 - ch
    return W / W.sum(1, keepdims=True)


def rigid(name, n):
    W = np.zeros((n, len(BONE_NAMES)))
    W[:, BONE_NAMES.index(name)] = 1
    return W


# ----------------------------------------------------------------- mesh batches
class Batch:
    def __init__(self):
        self.v, self.f, self.uv, self.uv2, self.c, self.w, self.n = [], [], [], [], [], [], 0

    def add(self, v, f, uv, col, w, uv2=None):
        k = len(v)
        self.v.append(v)
        self.f.append(np.asarray(f) + self.n)
        self.uv.append(uv)
        self.uv2.append(uv2 if uv2 is not None else np.zeros((k, 2)))
        self.c.append(np.broadcast_to(col, (k, 3)).copy())
        self.w.append(w)
        self.n += k

    def arrays(self):
        return [np.concatenate(a) for a in (self.v, self.f, self.uv, self.uv2, self.c, self.w)]


def grid_faces(rows, cols, wrap=False):
    r, c = np.meshgrid(np.arange(rows - 1), np.arange(cols if wrap else cols - 1), indexing="ij")
    r, c = r.ravel(), c.ravel()
    d = (c + 1) % cols
    return np.stack([r * cols + c, r * cols + d, (r + 1) * cols + d, (r + 1) * cols + c], 1)


def tube(path, ra, rb=None, seg=16, up=(0, 1, 0)):
    """Sweep an ellipse (ra x rb) along a path of (f,u,s) points. Capped by zero radii."""
    path = np.asarray(path, float)
    ra = np.broadcast_to(np.asarray(ra, float), len(path))
    rb = ra if rb is None else np.broadcast_to(np.asarray(rb, float), len(path))
    T = norm(np.gradient(path, axis=0))
    side = norm(np.cross(T, np.asarray(up, float)))
    upv = np.cross(side, T)
    th = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    V = path[:, None] + side[:, None] * (ra[:, None] * np.cos(th))[..., None] + upv[:, None] * (rb[:, None] * np.sin(th))[..., None]
    uv = np.stack(np.meshgrid(np.linspace(0, 1, len(path)), th / (2 * np.pi), indexing="ij")[::-1], -1)
    return V.reshape(-1, 3), grid_faces(len(path), seg, True), uv.reshape(-1, 2)


# ----------------------------------------------------------------- colour of the bird
K = {k: lin(v) for k, v in dict(
    blue="#0c3fc0", deep="#0b1f86", teal="#0787a0", green="#0d7a52", belly="#0c1a18",
    white="#efeadd", black="#0a0a0c", horn="#6d665c", leg="#7b6f60", buff="#a58c62").items()}


def plumage(s, th):
    """Neck blue flowing into peacock teal on the breast and near-black green on the belly."""
    s = np.asarray(s, float)
    under = np.clip(-np.sin(th), 0, 1)
    c = mix(K["belly"], K["green"], smooth(s_at(-1.5, 2.9), s_at(-0.2, 2.7), s) * 0.55)
    c = mix(c, K["teal"], smooth(s_at(-0.3, 2.7), s_at(0.7, 2.86), s))
    c = mix(c, K["blue"], smooth(s_at(0.75, 2.9), s_at(1.45, 3.85), s))
    c = mix(c, K["deep"], smooth(s_at(1.47, 4.9), s_at(1.6, 5.9), s) * 0.45)
    c = mix(c, K["belly"], under**1.6 * 0.72 * (1 - smooth(s_at(0.9, 3.0), s_at(1.5, 4.0), s)))
    return c


EYE_S = s_at(1.97, 6.175)
EYE_TH = 0.26
EYE_POS = surface(EYE_S, EYE_TH)


def face_paint(s, th, base):
    """White skin above and below the eye, and the dark stripe that runs through it."""
    p = surface(s, th)
    d = p - np.where((np.cos(th) < 0)[..., None], EYE_POS * [1, 1, -1], EYE_POS)
    f, u = d[..., 0], d[..., 1]
    lower = np.exp(-(((f + 0.06) / 0.20) ** 2 + ((u + 0.130 + 0.10 * f) / 0.066) ** 2) ** 2)
    upper = np.exp(-(((f - 0.03) / 0.19) ** 2 + ((u - 0.094 - 0.08 * f) / 0.026) ** 2) ** 2)
    stripe = np.exp(-(((f - 0.02) / 0.33) ** 2 + ((u - 0.03 * f + 0.004) / 0.046) ** 2) ** 2)
    w = np.clip(lower + upper, 0, 1) * (np.abs(np.cos(th)) > 0.25)
    c = mix(base, K["black"], stripe * 0.95)
    return mix(c, K["white"], w), np.clip(w + stripe, 0, 1)


# ----------------------------------------------------------------- body skin
skin = Batch()
rows, cols = 220, 72
S, TH = np.meshgrid(np.linspace(0, 1, rows), np.linspace(-np.pi, np.pi, cols, endpoint=False), indexing="ij")
V = surface(S, TH).reshape(-1, 3)
base = plumage(S.ravel(), TH.ravel()) * 0.55
painted, _ = face_paint(S.ravel(), TH.ravel(), base)
skin.add(V, grid_faces(rows, cols, True)[:, ::-1], np.stack([TH.ravel() / 2 / np.pi, S.ravel() * 6], 1), painted, weights_for(S.ravel()))

# ----------------------------------------------------------------- feathers
feathers = Batch()
CELL = {"neck": (0, 1), "scale": (1, 1), "bar": (0, 0), "primary": (1, 0)}  # u, v cell (v up)


def feather_cards(s0, th0, L, Wd, kind, colour, lift0=0.012, lift=0.16, rows=5, cols=3, raise_fn=None,
                  yaw=None, curl=0.0, roll=0.0, tint=None):
    """
    Lays feathers on the skin. Every vertex is evaluated on the body surface and then lifted
    along the normal, which is why the plumage hugs the bird instead of floating over it.
    """
    if LITE:
        rows = max(3, rows // 2 + 1)
    m = len(s0)
    s0, th0 = np.asarray(s0, float), np.asarray(th0, float)
    L, Wd = np.broadcast_to(L, m), np.broadcast_to(Wd, m)
    lift0 = np.broadcast_to(np.asarray(lift0, float), m)[:, None]
    lift = np.broadcast_to(np.asarray(lift, float), m)[:, None]
    yaw = np.zeros(m) if yaw is None else yaw
    t = np.linspace(0, 1, rows)
    x = np.linspace(-1, 1, cols)
    c, _ = spine(s0)
    circ = np.maximum(np.sqrt((c[:, 2] * np.sin(th0)) ** 2 + (c[:, 3] * np.cos(th0)) ** 2), 0.045)
    tt, xx = np.meshgrid(t, x, indexing="ij")
    tt, xx = tt.ravel(), xx.ravel()
    along = tt[None] * L[:, None]
    across = xx[None] * Wd[:, None] * 0.5
    cy, sy = np.cos(yaw)[:, None], np.sin(yaw)[:, None]
    ds = -(along * cy - across * sy) / LENGTH
    dth = (along * sy + across * cy) / circ[:, None]
    s = np.clip(s0[:, None] + ds, 0.001, 0.999)
    th = th0[:, None] + dth
    P, N = surface(s, th), surface_normal(s, th)
    h = lift0 + lift * L[:, None] * tt[None] ** 1.15 * (1 - curl * tt[None] ** 2) + 0.10 * Wd[:, None] * (1 - xx[None] ** 2) * np.sin(np.pi * np.clip(tt[None], 0.05, 1) * 0.9)
    if raise_fn is not None:
        h = h + raise_fn(s, th)
    P = P + N * h[..., None]
    fc = grid_faces(rows, cols)
    k = rows * cols
    faces = (fc[None] + (np.arange(m) * k)[:, None, None]).reshape(-1, 4)
    cu, cv = CELL[kind]
    uv = np.stack([np.broadcast_to((cu + 0.5 + xx * 0.47) / 2, (m, k)), np.broadcast_to((cv + 0.015 + tt * 0.97) / 2, (m, k))], -1).reshape(-1, 2)
    rid = rand.random(m)
    uv2 = np.stack([np.repeat(rid, k), np.tile(tt, m)], 1)
    col = colour(s0, th0)
    jitter = 0.84 + 0.32 * rand.random((m, 1))
    col = np.repeat(col * jitter, k, 0)
    shade = np.tile(0.34 + 0.66 * smooth(0.12, 0.75, tt), m)[:, None]
    feathers.add(P.reshape(-1, 3), faces, uv, col * shade, weights_for(s.ravel()), uv2)
    return m


def rows_of(s_from, s_to, step, width_fn, overlap=1.5, th_range=(-np.pi, np.pi)):
    """Brick-pattern rows, tail to head, so nearer-the-head feathers overlap the ones behind."""
    out_s, out_t = [], []
    s = s_from
    i = 0
    while s < s_to:
        c, _ = spine(np.array([s]))
        peri = np.pi * (3 * (c[0, 2] + c[0, 3]) - np.sqrt((3 * c[0, 2] + c[0, 3]) * (c[0, 2] + 3 * c[0, 3])))
        span = (th_range[1] - th_range[0]) / (2 * np.pi)
        n = max(5, int(peri * span / (width_fn(s) / overlap)))
        th = th_range[0] + (np.arange(n) + 0.5 * (i % 2)) / n * (th_range[1] - th_range[0])
        out_t.append(th + (rand.random(n) - 0.5) * 0.22 * (th_range[1] - th_range[0]) / n)
        out_s.append(s + (rand.random(n) - 0.5) * step(s) * 0.4 / LENGTH)
        s += step(s) / LENGTH
        i += 1
    return np.concatenate(out_s), np.concatenate(out_t)


# size of a feather by position: broad on the body, tiny on the head
size = lambda s: np.interp(s, [0, s_at(-0.3, 2.7), S_NECK, S_MID, S_HEAD, s_at(1.95, 6.17), 1], [0.30, 0.30, 0.22, 0.135, 0.080, 0.046, 0.034])

# wing shield in (s, th): folded against the flank
W_FRONT, W_BACK = s_at(0.86, 2.95), s_at(-1.75, 2.93)


def wing_mask(s, th):
    a = (W_FRONT - s) / (W_FRONT - W_BACK)
    left = np.where(np.cos(th) >= 0, th, np.pi - th)
    left = (left + np.pi) % (2 * np.pi) - np.pi
    top = 0.98 - 0.12 * a
    bot = -0.66 + 0.75 * np.clip(a, 0, 1) ** 1.6
    b = (top - left) / np.maximum(top - bot, 0.05)
    return a, b


def wing_raise(s, th):
    a, b = wing_mask(s, th)
    e = smooth(-0.02, 0.16, a) * smooth(1.25, 0.9, a) * smooth(-0.04, 0.2, b) * smooth(1.08, 0.82, b)
    return 0.135 * e


s0, t0 = rows_of(0.035, s_at(2.41, 6.10), lambda s: size(s) * 0.40, lambda s: size(s) * 0.86)
a, b = wing_mask(s0, t0)
under_wing = (a > 0.10) & (a < 0.95) & (b > 0.12) & (b < 0.9)
back = (np.sin(t0) > 0.62) & (s0 < s_at(0.75, 2.88))
f_paint = face_paint(s0, t0, plumage(s0, t0))
# a feather is dropped if any part of it would lie across the bare skin of the face
bare = np.zeros(len(s0), bool)
for q in (0.0, 0.5, 0.95):
    p = np.clip(s0 - q * size(s0) * 1.4 / LENGTH, 0, 1)
    bare |= face_paint(p, t0, plumage(p, t0))[1] > 0.35
keep = ~(under_wing | back | bare)
ks, kt = s0[keep], t0[keep]
sz = size(ks)
flat = smooth(S_MID, s_at(1.95, 6.17), ks)  # plumage lies flatter towards the face, with no seam
feather_cards(ks, kt, sz * 1.42 * (0.9 + 0.2 * rand.random(len(ks))), sz * 0.94, "neck", plumage,
              lift0=0.012 - 0.008 * flat, lift=0.15 - 0.09 * flat, rows=5, yaw=(rand.random(len(ks)) - 0.5) * 0.24)

# back and rump: bronze-green scales with dark edges
bs, bt = rows_of(0.02, s_at(0.95, 3.0), lambda s: 0.105, lambda s: 0.25, th_range=(0.50, np.pi - 0.50))
white = lambda s, th: np.ones((len(s), 3)) * 0.92
feather_cards(bs, bt, 0.34, 0.26, "scale", white, lift=0.14, rows=4)

# wings
for side in (1, -1):
    def place(aa, bb):
        s = W_FRONT - aa * (W_FRONT - W_BACK)
        top = 0.98 - 0.12 * aa
        bot = -0.66 + 0.75 * np.clip(aa, 0, 1) ** 1.6
        th = top - bb * (top - bot)
        return s, (th if side > 0 else np.pi - th)

    # chestnut primaries first, they lie deepest and reach furthest back
    n = 9
    aa, bb = np.linspace(0.40, 0.66, n), np.linspace(0.97, 0.56, n)
    s, th = place(aa, bb)
    feather_cards(s, th, np.linspace(1.35, 1.75, n), 0.22, "primary", lambda s, t: np.ones((len(s), 3)) * 0.95,
                  lift0=0.02, lift=0.012, rows=10, raise_fn=wing_raise, yaw=np.full(n, side * 0.13))
    # blue-black secondary coverts
    n = 13
    aa, bb = np.linspace(0.28, 0.70, n), np.linspace(0.86, 0.36, n)
    s, th = place(aa, bb)
    feather_cards(s, th, np.linspace(0.8, 1.15, n), 0.23, "neck", lambda s, t: np.tile(lin("#0b2a5e") * 0.8, (len(s), 1)),
                  lift0=0.045, lift=0.02, rows=8, raise_fn=wing_raise, yaw=np.full(n, side * 0.09))
    # barred scapulars and lesser coverts, large at the back and small at the shoulder
    for a0 in np.arange(0.80, -0.03, -0.056):
        w = np.interp(a0, [0, 1], [0.17, 0.33])
        reach = np.interp(a0, [0, 0.35, 0.8], [0.90, 0.72, 0.46])
        n = int(np.interp(a0, [0, 0.8], [1.62, 1.0]) * reach * 2.0 / w) + 2
        bb = np.linspace(0.03, reach, n) + (rand.random(n) - 0.5) * 0.075
        # the leading edge is rounded like a shoulder, and breaks up into the breast feathers
        aa = np.full(n, a0) + 0.30 * np.abs(bb - 0.40) ** 1.6 * (1 - a0) + (rand.random(n) - 0.5) * (0.07 + 0.10 * smooth(0.3, 0.0, a0))
        stay = rand.random(n) < 0.25 + 0.75 * smooth(-0.02, 0.20, aa)
        aa, bb = aa[stay], bb[stay]
        if not len(aa):
            continue
        s, th = place(aa, bb)
        # shoulder feathers take on the teal of the breast; the rest vary from straw to brown
        blend = smooth(0.50, 0.15, aa + (rand.random(len(aa)) - 0.5) * 0.24)[:, None]
        tone = (0.26 + 0.44 * rand.random(len(aa)) ** 1.3)[:, None] * np.array([[1.0, 0.90, 0.74]])
        tint = tone * (1 - blend) + np.array([[0.03, 0.17, 0.23]]) * blend
        scale = 0.8 + 0.5 * rand.random(len(aa))
        feather_cards(s, th, w * 1.9 * scale, w * scale, "bar", lambda s, t: tint,
                      lift0=0.06 - 0.03 * blend[:, 0], lift=0.05, rows=5, raise_fn=wing_raise, yaw=side * 0.10 + (rand.random(len(aa)) - 0.5) * 0.62)

# ----------------------------------------------------------------- legs
legs = Batch()


def bez(p, n):
    return catmull(np.asarray(p, float), np.linspace(0, len(p) - 1, n))


for side in (1, -1):
    s = 0.40 * side
    # feathered thigh
    path = bez([[-0.18, 2.35, s * 0.9], [-0.02, 1.95, s], [0.10, 1.55, s], [0.04, 1.22, s], [0.0, 1.10, s]], 22)
    r = np.interp(np.linspace(0, 1, 22), [0, 0.3, 0.6, 0.85, 1], [0.42, 0.36, 0.23, 0.11, 0.07])
    v, f, uv = tube(path, r * 0.86, r, 20, up=(1, 0, 0))
    skin.add(v, f, uv, mix(K["belly"], K["buff"], 0.12), rigid("root", len(v)))
    T = norm(np.gradient(path, axis=0))
    for i in range(1, 21):
        n = max(7, int(r[i] * 2 * np.pi / 0.075))
        ang = (np.arange(n) + 0.5 * (i % 2) + (rand.random(n) - 0.5) * 0.9) / n * 2 * np.pi
        d = np.stack([np.cos(ang), np.zeros(n), np.sin(ang)], 1)
        d = norm(d - (d @ T[i])[:, None] * T[i])
        lat = np.cross(np.broadcast_to(T[i], d.shape), d)
        tt, xx = [q.ravel() for q in np.meshgrid(np.linspace(0, 1, 4), [-1, 0, 1], indexing="ij")]
        L, Wd = 0.36, 0.12
        P = (path[i] + d * r[i] * np.array([1, 1, 0.86]))[:, None] + T[i] * (tt * L)[None, :, None] + lat[:, None] * (xx * Wd / 2)[None, :, None] + d[:, None] * (0.01 + 0.035 * tt * (1 - 0.6 * tt))[None, :, None]
        k = len(tt)
        faces = (grid_faces(4, 3)[None] + (np.arange(n) * k)[:, None, None]).reshape(-1, 4)
        cu, cv = CELL["neck"]
        uvq = np.stack([np.broadcast_to((cu + 0.5 + xx * 0.47) / 2, (n, k)), np.broadcast_to((cv + 0.015 + tt * 0.97) / 2, (n, k))], -1).reshape(-1, 2)
        col = mix(K["belly"], K["buff"], np.clip(0.04 + 0.34 * (i / 21) + 0.16 * rand.random(n), 0, 1))
        col = np.repeat(col, k, 0) * np.tile(0.4 + 0.6 * tt, n)[:, None]
        feathers.add(P.reshape(-1, 3), faces, uvq, col, rigid("root", n * k), np.stack([np.repeat(rand.random(n), k), np.tile(tt, n)], 1))
    # tarsus with scutes: rings pressed into the radius
    m = 46
    path = bez([[0.0, 1.22, s], [0.03, 0.75, s], [0.10, 0.30, s], [0.14, 0.10, s]], m)
    q = np.linspace(0, 1, m)
    r = np.interp(q, [0, 0.12, 0.6, 0.9, 1], [0.088, 0.062, 0.056, 0.074, 0.07]) * (1 + 0.055 * np.sin(q * 2 * np.pi * 15))
    v, f, uv = tube(path, r, r * 1.12, 16, up=(1, 0, 0))
    legs.add(v, f, uv * [1, 6], K["leg"], rigid("root", len(v)))
    # spur
    v, f, uv = tube(bez([[0.03, 0.56, s], [-0.08, 0.54, s], [-0.17, 0.60, s]], 10), np.linspace(0.034, 0.001, 10), None, 10)
    legs.add(v, f, uv, K["horn"] * 0.8, rigid("root", len(v)))
    # toes and claws
    for ang, L in ((0.0, 0.62), (0.56, 0.52), (-0.56, 0.52), (math.pi - 0.15 * side, 0.27)):
        d = np.array([math.cos(ang), 0, math.sin(ang)])
        o = np.array([0.14, 0.075, s])
        pts = [o + [0, 0.03, 0], o + d * L * 0.3 + [0, 0.045, 0], o + d * L * 0.62 + [0, 0.0, 0], o + d * L + [0, -0.018, 0]]
        m = 28
        q = np.linspace(0, 1, m)
        r = np.interp(q, [0, 0.15, 0.9, 1], [0.05, 0.053, 0.036, 0.028]) * (1 + 0.09 * np.sin(q * 2 * np.pi * 7))
        v, f, uv = tube(bez(pts, m), r * 1.08, r, 12)
        legs.add(v, f, uv * [1, 5], K["leg"], rigid("root", len(v)))
        e = np.array(pts[-1])
        v, f, uv = tube(bez([e - d * 0.02, e + d * 0.07 + [0, 0.022, 0], e + d * 0.15 + [0, -0.035, 0]], 10), np.linspace(0.027, 0.001, 10), None, 10)
        legs.add(v, f, uv, K["black"] * 1.6, rigid("root", len(v)))

# ----------------------------------------------------------------- beak
beak = Batch()
m = 26
q = np.linspace(0, 1, m)
up_path = bez([[2.20, 6.145, 0], [2.36, 6.135, 0], [2.54, 6.085, 0], [2.665, 5.985, 0]], m)
rw = np.interp(q, [0, 0.25, 0.6, 0.9, 1], [0.098, 0.086, 0.054, 0.020, 0.002])
rh = np.interp(q, [0, 0.25, 0.6, 0.9, 1], [0.090, 0.082, 0.054, 0.024, 0.002])
v, f, uv = tube(up_path, rw, rh, 22)
beak.add(v, f, uv, mix(K["horn"], K["black"], np.repeat(q**2 * 0.45, 22)), rigid("head", len(v)))
lo_path = bez([[2.18, 6.075, 0], [2.36, 6.058, 0], [2.50, 6.024, 0], [2.60, 5.990, 0]], m)
v, f, uv = tube(lo_path, rw * 0.86, rh * 0.5, 22)
beak.add(v, f, uv, K["horn"] * 0.72, rigid("head", len(v)))
for side in (1, -1):  # nostrils
    v, f, uv = tube(bez([[2.355, 6.172, 0.071 * side], [2.40, 6.165, 0.069 * side], [2.445, 6.150, 0.060 * side]], 9),
                    0.012 * np.sin(np.linspace(0.05, np.pi - 0.05, 9)), None, 8)
    beak.add(v, f, uv, K["black"], rigid("head", len(v)))

# ----------------------------------------------------------------- eyes, lids
eyes = Batch()
R_EYE = 0.066


def ball(centre, axis, R, a0, a1, rows=18, cols=28):
    """Part of a sphere around `axis`, from polar angle a0 to a1."""
    axis = norm(np.asarray(axis, float))
    e1 = norm(np.cross(axis, [0, 1, 0]))
    e2 = np.cross(axis, e1)
    A, B = np.meshgrid(np.linspace(a0, a1, rows), np.linspace(0, 2 * np.pi, cols, endpoint=False), indexing="ij")
    d = axis * np.cos(A)[..., None] + e1 * (np.sin(A) * np.cos(B))[..., None] + e2 * (np.sin(A) * np.sin(B))[..., None]
    return centre + d.reshape(-1, 3) * R, grid_faces(rows, cols, True), A.ravel()


lids = {}
for side, tag in ((1, "L"), (-1, "R")):
    n = surface_normal(EYE_S, EYE_TH) * [1, 1, 1]
    axis = norm(n + np.array([0.30, 0.02, 0]))
    ctr = EYE_POS - n * 0.020
    flip = np.array([1, 1, side])
    v, f, A = ball(ctr, axis, R_EYE, 0.0, 2.1, 30, 36)
    col = mix(K["black"] * 0.15, lin("#4a2413"), smooth(0.44, 0.50, A))
    col = mix(col, lin("#1c0d07"), smooth(0.70, 0.95, A))
    f = f if side > 0 else f[:, ::-1]
    eyes.add(v * flip, f, np.zeros((len(v), 2)), col, rigid("head", len(v)))
    # pale skin rim around the eye
    B = np.linspace(0, 2 * np.pi, 40, endpoint=False)
    e1 = norm(np.cross(axis, [0, 1, 0])); e2 = np.cross(axis, e1)
    ring = ctr + axis * R_EYE * 0.50 + (e1 * np.cos(B)[:, None] * 1.10 + e2 * np.sin(B)[:, None] * 0.92) * R_EYE * 0.94
    out = norm(ring - ctr)
    C2 = np.linspace(0, 2 * np.pi, 10, endpoint=False)
    vv = ring[:, None] + (out[:, None] * np.cos(C2)[None, :, None] + axis * np.sin(C2)[None, :, None]) * 0.0125
    vv = vv.reshape(-1, 3) * flip
    ff = np.array([[i * 10 + j, i * 10 + (j + 1) % 10, ((i + 1) % 40) * 10 + (j + 1) % 10, ((i + 1) % 40) * 10 + j] for i in range(40) for j in range(10)])
    skin.add(vv, ff if side > 0 else ff[:, ::-1], np.zeros((len(vv), 2)), mix(K["black"], K["horn"], 0.30), rigid("head", len(vv)))
    # eyelid: a cap parked above the eye; the site rotates it down to blink
    up_axis = norm(axis * 0.06 + np.array([-0.05, 1.0, 0.0]))
    lv, lf, A = ball(np.zeros(3), up_axis, R_EYE * 1.055, 0.0, 1.32, 12, 28)
    lids[tag] = (lv * flip, lf if side > 0 else lf[:, ::-1], ctr * flip, axis * flip)

# ----------------------------------------------------------------- crest
crest = Batch()
N_CREST = 25
for i in range(N_CREST):
    k = i / (N_CREST - 1)
    ang = math.radians(np.interp(k, [0, 1], [134, 58]) + rand.normal(0, 1.0))
    lean = (rand.random() - 0.5) * 0.30
    root = np.array([np.interp(k, [0, 1], [1.60, 1.90]), 0.0, (rand.random() - 0.5) * 0.07])
    sc = np.argmin(np.abs(_c[:, 0] - root[0]) + (_c[:, 1] < 5.7) * 9)
    root[1] = _c[sc, 1] + _c[sc, 3] * 0.93
    L = 0.70 * (0.9 + 0.12 * rand.random()) * (1 - 0.16 * abs(k - 0.45) * 2)
    d = np.array([math.cos(ang), math.sin(ang), lean])
    bend = np.array([-0.10, 0, lean * 0.15])
    p = np.array([root + d * L * t + bend * L * t * t for t in np.linspace(0, 1, 9)])
    v, f, _ = tube(p, np.linspace(0.0095, 0.0045, 9), None, 5)
    crest.add(v, f, np.tile([0.25, 0.76], (len(v), 1)), mix(K["white"], K["buff"], 0.5) * 0.6, rigid("crest", len(v)), np.stack([np.full(len(v), rand.random()), np.repeat(np.linspace(0, 1, 9), 5)], 1))
    T = norm(p[-1] - p[-2])
    lat = norm(np.cross(T, [0.12 * rand.normal(), 0.0, 1.0]))
    nrm = np.cross(T, lat)
    tt, xx = [z.ravel() for z in np.meshgrid(np.linspace(0, 1, 5), np.linspace(-1, 1, 5), indexing="ij")]
    fl, fw = 0.255, 0.185
    P = p[-1] - T * 0.05 + T * (tt * fl)[:, None] + lat * (xx * fw / 2)[:, None] + nrm * (0.022 * (1 - xx**2) * np.sin(tt * np.pi))[:, None]
    cu, cv = CELL["neck"]
    uvq = np.stack([(cu + 0.5 + xx * 0.47) / 2, (cv + 0.015 + tt * 0.97) / 2], -1)
    col = mix(K["green"] * 0.9, lin("#0a56c4"), smooth(0.25, 0.8, tt)) * 1.25
    crest.add(P, grid_faces(5, 5), uvq, col, rigid("crest", 25), np.stack([np.full(25, rand.random()), np.ones(25)], 1))

# ----------------------------------------------------------------- baked occlusion
sv, sf, *_ = skin.arrays()
bvh = BVHTree.FromPolygons([Vector(p) for p in sv], [tuple(int(q) for q in r) for r in sf], all_triangles=False)


def occlusion(P, N, rays=28, dist=2.2):
    """Hemisphere ray-cast against the body, once per feather or vertex."""
    out = np.ones(len(P))
    d = rand.normal(size=(rays, 3))
    d = norm(d)
    for i in range(len(P)):
        n = N[i]
        hit, tot = 0.0, 0.0
        o = Vector(P[i] + n * 0.10)
        for r in d:
            c = r @ n
            r2 = r if c > 0 else -r
            c = abs(c)
            tot += c
            loc, _, _, dd = bvh.ray_cast(o, Vector(r2), dist)
            if loc is not None:
                hit += c * (1 - dd / dist)
        out[i] = 1 - hit / tot
    # sky light: undersides are darker even when nothing touches them
    sky = 0.60 + 0.40 * smooth(-0.9, 0.5, N[:, 1])
    return np.clip(out, 0, 1) ** 1.6 * sky


def bake(batch, group):
    v = np.concatenate(batch.v)
    g = v.reshape(-1, group, 3)
    ctr = g.mean(1)
    # outward direction from the nearest skin point
    N = np.empty_like(ctr)
    for i, p in enumerate(ctr):
        loc, nn, _, _ = bvh.find_nearest(Vector(p))
        dv = p - np.array(loc)
        N[i] = dv if np.linalg.norm(dv) > 5e-3 else np.array(nn)
    ao = np.repeat(occlusion(ctr, norm(N)), group)
    return ao


def bake_mixed(batch):
    k = 0
    cols = []
    for v, c in zip(batch.v, batch.c):
        ctr = v.reshape(-1, 3)
        cols.append(c)
        k += len(ctr)
    return cols


print("feather vertices", feathers.n, "crest", crest.n, "skin", skin.n)
parts, ao_parts = [], []
for v, uv2 in zip(feathers.v, feathers.uv2):
    # length of one feather card = run of equal random ids
    ids = uv2[:, 0]
    grp = int(np.argmax(ids != ids[0])) or len(ids)
    b = Batch(); b.v = [v]
    ao_parts.append(bake(b, grp))
feathers.c = [c * a[:, None] for c, a in zip(feathers.c, ao_parts)]


# ----------------------------------------------------------------- Blender scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def image(name, colour=True):
    im = bpy.data.images.load(os.path.join(TEX, name), check_existing=True)
    im.colorspace_settings.name = "sRGB" if colour else "Non-Color"
    return im


def material(name, base=None, normal=None, metallic=0.0, rough=0.5, alpha=False, color=(1, 1, 1, 1)):
    mt = bpy.data.materials.new(name)
    if hasattr(mt, "use_nodes"):
        mt.use_nodes = True
    nt = mt.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Base Color"].default_value = color
    if base:
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = image(base)
        nt.links.new(t.outputs["Color"], bsdf.inputs["Base Color"])
        if alpha:
            nt.links.new(t.outputs["Alpha"], bsdf.inputs["Alpha"])
    if normal:
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = image(normal, False)
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(t.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    mt.use_backface_culling = False
    return mt


M = {
    "feathers": material("Feathers", "contour-atlas.png", "contour-atlas-normal.png", 0.3, 0.42, True),
    "skin": material("Skin", None, None, 0.0, 0.62),
    "beak": material("Beak", None, None, 0.0, 0.38),
    "legs": material("Legs", None, None, 0.0, 0.55),
    "eyes": material("Eyes", None, None, 0.0, 0.05),
    "lids": material("Lids", None, None, 0.0, 0.5, color=(*mix(K["white"], K["horn"], 0.45), 1)),
}


def make_mesh(name, v, f, uv=None, uv2=None, col=None, mat=None, smooth_shade=True):
    me = bpy.data.meshes.new(name)
    co = to_blender(v)
    me.vertices.add(len(co)); me.vertices.foreach_set("co", co.ravel())
    f = np.asarray(f)
    me.loops.add(f.size); me.loops.foreach_set("vertex_index", f.ravel())
    me.polygons.add(len(f)); me.polygons.foreach_set("loop_start", np.arange(len(f)) * f.shape[1])
    me.update(calc_edges=True)
    idx = f.ravel()
    if uv is not None:
        l = me.uv_layers.new(name="UVMap"); l.data.foreach_set("uv", uv[idx].ravel())
    if uv2 is not None:
        l = me.uv_layers.new(name="Feather"); l.data.foreach_set("uv", uv2[idx].ravel())
    if col is not None:
        a = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
        a.data.foreach_set("color", np.concatenate([np.clip(col, 0, 1), np.ones((len(col), 1))], 1).ravel())
        me.color_attributes.active_color = a
    me.polygons.foreach_set("use_smooth", np.full(len(f), smooth_shade))
    if mat:
        me.materials.append(mat)
    me.validate(); me.update()
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    return ob


arm = bpy.data.armatures.new("Rig")
rig = bpy.data.objects.new("Peacock", arm)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")
for name, (h, t, parent) in BONES.items():
    e = arm.edit_bones.new(name)
    e.head = to_blender([h[0], h[1], 0]); e.tail = to_blender([t[0], t[1], 0])
    if parent:
        e.parent = arm.edit_bones[parent]
bpy.ops.object.mode_set(mode="OBJECT")


def skinned(name, batch, mat, second_uv=False):
    v, f, uv, uv2, c, w = batch.arrays()
    ob = make_mesh(name, v, f, uv, uv2 if second_uv else None, c, mat)
    for i, bn in enumerate(BONE_NAMES):
        g = ob.vertex_groups.new(name=bn)
        q = np.round(w[:, i], 2)
        for val in np.unique(q[q > 0]):
            g.add([int(k) for k in np.nonzero(q == val)[0]], float(val), "REPLACE")
    ob.modifiers.new("Rig", "ARMATURE").object = rig
    ob.parent = rig
    return ob


feathers_all = Batch()
for b in (feathers, crest):
    v, f, uv, uv2, c, w = b.arrays()
    feathers_all.add(v, f, uv, c, w, uv2)
skinned("BodyFeathers", feathers_all, M["feathers"], True)
skinned("BodySkin", skin, M["skin"])
skinned("Beak", beak, M["beak"])
skinned("Legs", legs, M["legs"])
skinned("Eyes", eyes, M["eyes"])
for tag, (v, f, pos, axis) in lids.items():
    ob = make_mesh(f"Lid{tag}", v, f, mat=M["lids"])
    ob.parent = rig; ob.parent_type = "BONE"; ob.parent_bone = "head"
    bpy.context.view_layer.update()
    from mathutils import Matrix
    ob.matrix_world = Matrix.Translation(Vector(to_blender(pos)))

bpy.context.view_layer.update()
if not LITE:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "peacock.blend"))


def export(path, objs, **extra):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    opts = dict(filepath=path, export_format="GLB", use_selection=True, export_yup=True, export_apply=False,
                export_normals=True, export_tangents=False, export_animations=False, export_skins=True,
                export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True,
                export_image_format="AUTO", export_extras=False)
    opts.update(extra)
    known = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
    bpy.ops.export_scene.gltf(**{k: v for k, v in opts.items() if k in known})
    print("exported", path, round(os.path.getsize(path) / 1e6, 2), "MB")


export(os.path.join(OUT, NAME + ".glb"), list(scene.objects))
if LITE:
    sys.exit(0)

# ----------------------------------------------------------------- plinth
for o in list(scene.objects):
    bpy.data.objects.remove(o, do_unlink=True)

STONE = material("Basalt", None, None, 0.0, 0.4, color=(0.012, 0.014, 0.015, 1))
GOLD = material("Gold", None, None, 1.0, 0.28, color=(*lin("#D4AF37"), 1))


def lathe(name, prof, mat, seg=128, flutes=0, depth=0.0, bevel=0.012):
    """Turn a (radius, height) outline, with optional petal fluting, then bevel hard edges."""
    prof = np.asarray(prof, float)
    th = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    fl = 1 + depth * (np.abs(np.cos(th * flutes / 2)) - 0.6) if flutes else np.ones(seg)
    R = prof[:, :1] * fl[None]
    v = np.stack([R * np.cos(th), np.repeat(prof[:, 1:2], seg, 1), R * np.sin(th)], -1).reshape(-1, 3)
    ob = make_mesh(name, v, grid_faces(len(prof), seg, True), np.stack(np.meshgrid(np.linspace(0, 1, len(prof)), th / 2 / np.pi * 6, indexing="ij")[::-1], -1).reshape(-1, 2), None, None, mat)
    md = ob.modifiers.new("Bevel", "BEVEL")
    md.width = bevel; md.segments = 3; md.limit_method = "ANGLE"; md.angle_limit = math.radians(32)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier="Bevel")
    return ob


lathe("PlinthTop", [[0.001, 0.0], [1.42, 0.0], [1.46, -0.05], [1.46, -0.17], [1.36, -0.23]], STONE)
lathe("PlinthInlay", [[1.36, -0.225], [1.395, -0.245], [1.395, -0.285], [1.36, -0.305]], GOLD, bevel=0.006)
lathe("PlinthPetals", [[1.34, -0.30], [1.30, -0.42], [1.14, -0.62], [0.94, -0.78]], STONE, seg=192, flutes=24, depth=0.09)
lathe("PlinthCollar", [[0.93, -0.77], [0.985, -0.80], [0.985, -0.86], [0.93, -0.89]], GOLD, bevel=0.006)
lathe("PlinthColumn", [[0.90, -0.88], [0.87, -1.4], [0.85, -3.2], [0.88, -5.2], [0.98, -5.8]], STONE, seg=192, flutes=24, depth=0.05)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "plinth.blend"))
export(os.path.join(OUT, "plinth.glb"), list(scene.objects), export_apply=True)
print("DONE")
