"""A55: the bare skin of neck, shoulders, chest, back and upper arms as one smooth surface.

Usage: python bust.py turnaround.png shape.glb in.glb out.glb [--spec bust.json] [--corset corset.json]
       [--upper sleeve.json] [--skirt skirt.json]

The skin that was left of the generated body is creased, and neck and shoulders are pieces pushed into each other. Here
the body before the corset was cut out of it (shape.glb: a53_armpit.glb) becomes a volume, averaged with its mirror image
and smoothed; its outline is moved to the drawn one (top of the shoulders, outside of the arms), arm and trunk are parted.
Its surface replaces 'A1 projected body' and 'geometry_0' (the old neck). Colours: only skin pixels of the three views,
with what they do not show filled in from around them, blended by the direction the surface faces. Weights: solved over
the surface (see armweights.py).
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
from skimage.color import lab2rgb, rgb2lab
from skimage.measure import marching_cubes

import refviews
from glbedit import Glb

here = Path(__file__)
ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('shape')
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=str(here.with_name('bust.json')))
ap.add_argument('--corset', default=str(here.with_name('corset.json')))
ap.add_argument('--upper', default=str(here.with_name('sleeve.json')))
ap.add_argument('--skirt', default=str(here.with_name('skirt.json')))
args = ap.parse_args()
spec, corset, upper, base = (json.load(open(p)) for p in (args.spec, args.corset, args.upper, args.skirt))
_, loaded = refviews.load(args.ref)
views = refviews.edges(loaded)
fv, sv, bv = views['front'], views['side'], views['back']
S, SS = fv['bot'] - fv['top'], sv['bot'] - sv['top']
MID = base['mirror'] / 2
OFF = np.array([-0.0028, 0, -0.044])
BODY, NECK = 'A1 projected body', 'geometry_0'
g, old = Glb(args.src), Glb(args.shape)
some = np.array(old.view(old.mesh(BODY)['primitives'][0]['attributes']['POSITION'])).astype(float) + OFF
x0 = (MID - fv['cx']) / S + refviews.feet_x(loaded, 'front', some)
fs = refviews.feet_x(loaded, 'side', some)
CENTRE = np.array(upper['frame']['centre'], float)
AX = np.array(upper['frame']['axis'], float)
AX /= np.linalg.norm(AX)
at = lambda x, table: np.interp(x, *np.array(table, float).T)


def px(V):
    V = V.astype(float) + OFF
    return np.stack([(V[..., 0] - x0) * S, fv['bot'] - V[..., 1] * S, sv['cx'] - (V[..., 2] + fs) * SS], -1)


def model(P):
    return np.stack([x0 + P[..., 0] / S, (fv['bot'] - P[..., 1]) / S, (sv['cx'] - P[..., 2]) / SS - fs], -1) - OFF


# --- volume ---------------------------------------------------------------------------------------------------------------
h, step = spec['grid']
lo = np.array([b[0] for b in spec['box']], float)
N = np.array([round((b[1] - b[0]) / h) + 1 for b in spec['box']])
gx, gr, gc = (lo[i] + np.arange(N[i]) * h for i in range(3))


def filled(T):
    """inside of a mesh, by the windings along the columns of the side view; columns that do not close copy the nearest"""
    w = np.zeros(N, np.int16)
    for a, b, c in T:
        k0 = np.ceil((np.min([a, b, c], 0)[:2] - lo[:2]) / h).astype(int).clip(0)
        k1 = np.floor((np.max([a, b, c], 0)[:2] - lo[:2]) / h).astype(int).clip(None, N[:2] - 1)
        d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if (k1 < k0).any() or abs(d) < 1e-9:
            continue
        i, j = np.meshgrid(np.arange(k0[0], k1[0] + 1), np.arange(k0[1], k1[1] + 1), indexing='ij')
        x, y = gx[i] + 1.3e-4 - a[0], gr[j] + 2.1e-4 - a[1]
        u = (x * (c[1] - a[1]) - y * (c[0] - a[0])) / d
        v = ((b[0] - a[0]) * y - (b[1] - a[1]) * x) / d
        m = (u >= 0) & (v >= 0) & (u + v < 1)
        k = np.ceil((a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]) - lo[2]) / h)[m].astype(int).clip(0, N[2] - 1)
        np.add.at(w, (i[m], j[m], k), 1 if d > 0 else -1)
    total = w.sum(2)
    w = np.cumsum(w, 2)
    full = w * np.sign(w.sum()) > 0
    bad = total != 0
    near = ndi.distance_transform_edt(bad, return_distances=False, return_indices=True)
    full[bad] = full[near[0][bad], near[1][bad]]
    return full


def triangles(name):
    p = old.mesh(name)['primitives'][0]
    return px(np.array(old.view(p['attributes']['POSITION'])))[np.array(old.view(p['indices'])).reshape(-1, 3).astype(int)]


n = spec['neck']
full = filled(triangles(BODY)) | filled(triangles(NECK))
full[:, gr < 158] = False
ahead, behind = (at(gr, [[r[0], r[k]] for r in n['side']]) for k in (1, 2))
oval = (gx[:, None, None] / n['half']) ** 2 + ((gc[None, None] - (ahead + behind)[None, :, None] / 2) / ((behind - ahead)[None, :, None] / 2)) ** 2
full |= (oval < 1) & (gr[None, :, None] < n['ends'][1])
dist = (ndi.distance_transform_edt(~full) - ndi.distance_transform_edt(full)).astype(np.float32) * h
dist = ndi.gaussian_filter((dist + dist[::-1]) / 2, spec['smooth'] / h, mode='nearest')
# outline of the shoulders, then of the arms
inside = dist < 0
top = np.where(inside.any(2).any(1), gr[inside.any(2).argmax(1)], np.nan)
goal = at(np.abs(gx), spec['top'])
known = np.isfinite(top)
top = np.interp(gx, gx[known], top[known])
near = np.abs(gx) < n['half'] + 3
top[near] = np.interp(gx[near], gx[~near], top[~near])  # not the neck
lift = ndi.gaussian_filter1d((top - goal).clip(0, 9), 4 / h)[:, None]
X, Y = np.meshgrid(gx, gr, indexing='ij')
Y1 = Y + lift * np.exp(-(Y - goal[:, None]).clip(0) / spec['reach'])
dist = np.stack([ndi.map_coordinates(dist[..., k], [(X - lo[0]) / h, (Y1 - lo[1]) / h], order=1, mode='nearest') for k in range(N[2])], -1)
wide = np.array([gx[r].max() if r.any() else np.nan for r in (dist < 0).any(2).T])
wide[(gr < spec['arm'][0][0] + 4) | (gr > spec['arm'][-2][0])] = np.nan
more = np.interp(gr, gr[np.isfinite(wide)], (at(gr, spec['arm']) - wide)[np.isfinite(wide)])
more = ndi.gaussian_filter1d(more, 3 / h)
a, b = spec['from']
e = ((np.abs(X) - a) / (b - a)).clip(0, 1)
X1 = X - np.sign(X) * more[None] * e * e * (3 - 2 * e)
dist = np.stack([ndi.map_coordinates(dist[..., k], [(X1 - lo[0]) / h, (Y - lo[1]) / h], order=1, mode='nearest') for k in range(N[2])], -1)
pit = np.array(spec['pit'], float)
gap = at(gr, pit[:, [0, 2]]) - np.abs(np.abs(gx)[:, None] - at(gr, pit[:, :2]))
gap = np.where(gr > pit[0, 0], gap, -99)
dist = np.maximum(dist, gap[..., None])
dist = ndi.gaussian_filter(dist, 0.8 / h, mode='nearest')

for r in range(168, 244, 8):  # outline against the drawn one
    x = gx[(dist[:, round((r - lo[1]) / h)] < 0).any(1)]
    print('row', r, 'half width', x.max(), 'drawn', at(r, spec['arm']).round(1))
x = np.array([14, 20, 30, 40, 48, 54])
print('top of the shoulders at', x, ':', gr[(dist[np.round((x - lo[0]) / h).astype(int)] < 0).any(2).argmax(1)], 'drawn', at(x, spec['top']).round(1))


def field(P):
    return ndi.map_coordinates(dist, [(P[:, i] - lo[i]) / h for i in range(3)], order=1, mode='nearest')


def slope(P):
    G = np.stack([field(P + d) - field(P - d) for d in np.eye(3) * h], 1)
    return G / np.maximum(np.linalg.norm(G, axis=1, keepdims=True), 1e-9)


# --- mesh -----------------------------------------------------------------------------------------------------------------
q = round(step / h)
P, F, _, _ = marching_cubes(dist[::q, ::q, ::q], 0, allow_degenerate=False)
P = lo + P * q * h
if (np.einsum('ij,ij->i', np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), slope(P[F].mean(1))) < 0).mean() > 0.5:
    F = F[:, ::-1]
# where the skin ends: under the corset, in the sleeve, in the head
axis = lambda r: at(r, corset['axis'])


def front_col(x, row):
    c = np.linspace(880, 960, 400)
    v = field(np.stack([np.full(400, x), np.full(400, row), c], 1))
    return c[np.argmax(v < 0)]


line = []
for view, u, r in corset['neck']:
    if view == 'front':
        line.append([np.arctan2(u, axis(r) - front_col(u, r)), r])
    elif view == 'back':
        line.append([np.pi - np.arctan2(u, 30), r])
    else:
        line.append([np.arctan2(42, axis(r) - u), r])
line = np.array(sorted(line))


def below(P):
    """px below the neckline of the corset; the arms have none"""
    turn = np.abs(np.arctan2(P[:, 0], axis(P[:, 1]) - P[:, 2]))
    arm = np.abs(P[:, 0]) > at(P[:, 1], pit[:, :2])
    return np.where(arm, -99, P[:, 1] - np.interp(turn, line[:, 0], line[:, 1]))


def along(P):
    return np.stack([np.abs(P[:, 0]) + MID - CENTRE[0], P[:, 1] - CENTRE[1]], 1) @ AX


arm = np.abs(P[:, 0]) > at(P[:, 1], pit[:, :2])
keep = np.where(arm, along(P) < spec['sleeve'], below(P) < spec['hem']) & (P[:, 1] > n['ends'][0] + 2)
F = F[keep[F].all(1)]


def compact(F, *arrays):
    used, inv = np.unique(F, return_inverse=True)
    return (inv.reshape(-1, 3),) + tuple(a[used] for a in arrays)


def links(F, n):
    E = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0)
    return E, coo_matrix((np.ones(2 * len(E)), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), (n, n)).tocsr()


F, P = compact(F, P)
from scipy.sparse.csgraph import connected_components  # noqa: E402
_, A = links(F, len(P))
piece = connected_components(A, False)[1]
big = np.bincount(piece).argmax()
print('loose pieces dropped:', piece.max(), 'with', int((piece != big).sum()), 'points')
F, P = compact(F[piece[F[:, 0]] == big], P)
E, A = links(F, len(P))
side = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1)
u_, count = np.unique(side, axis=0, return_counts=True)
rim = np.zeros(len(P), bool)
rim[u_[count == 1]] = True
mean = diags(1 / np.asarray(A.sum(1)).ravel()) @ A
for _ in range(6):  # even triangles, on the surface
    d = np.where(rim[:, None], 0, mean @ P - P)
    P = P + 0.6 * d
    P = P - slope(P) * field(P)[:, None]
normal = slope(P)
# inside the corset and its lace, with some px to spare
polar = lambda Q: (np.arctan2(Q[:, 0], axis(Q[:, 1]) - Q[:, 2]), np.hypot(Q[:, 0], axis(Q[:, 1]) - Q[:, 2]))
Q = px(np.array(g.view(g.mesh('A53 corset')['primitives'][0]['attributes']['POSITION'])))
Q = Q[Q[:, 1] < line[:, 1].max() + spec['hem'] + 2]
turn, far = polar(Q)
round_ = np.r_[turn - 2 * np.pi, turn, turn + 2 * np.pi]
cover = cKDTree(np.stack([round_ * 40, np.tile(Q[:, 1], 3)], 1))
turn, now = polar(P)
for _ in range(2):
    near = cover.query_ball_point(np.stack([turn * 40, P[:, 1]], 1), 2.5)
    least = np.array([far[np.array(i) % len(far)].min() if i else np.inf for i in near])
    push = np.where(np.abs(P[:, 0]) > at(P[:, 1], pit[:, :2]), 0, (now - least + spec['sink'] * (0.4 + 0.6 * (below(P) / 4).clip(0, 1))).clip(0, 6))
    for _ in range(6):  # no step where the lace ends
        push = np.maximum(push * 0.999, 0.9 * (mean @ push))
    P = P - np.stack([np.sin(turn), 0 * turn, -np.cos(turn)], 1) * push[:, None]
    turn, now = polar(P)

# --- colour ---------------------------------------------------------------------------------------------------------------
img = np.array(Image.open(args.ref).convert('RGB')).astype(float) / 255
lab = rgb2lab(img)
c = spec['skin']
skin = (lab[..., 0] > c['light']) & (lab[..., 1] + lab[..., 2] > c['warm']) & (lab[..., 1] < 22) & (lab[..., 1] > 0.5)
skin[:int(spec['top'][0][1]) + 6] = False
for a0, b0, a1, b1 in c['neck']:
    skin[b0:b1, a0:a1] = lab[b0:b1, a0:a1, 0] > 45
skin[240:] = False


def sheet(col, cols, flip=None):
    """lab picture of one view over (u, row), u in half px, from its skin pixels; flip = column about which it is mirrored"""
    ok = ndi.distance_transform_edt(skin) > c['edge']
    u, r = np.meshgrid(np.arange(cols[0], cols[1], 0.5), np.arange(120, 246, 0.5), indexing='ij')
    val, wgt = np.zeros(u.shape + (3,)), np.zeros(u.shape)
    for way in ([1] if flip is None else [1, -1]):
        k = [r - 0.5, col(u, way) - 0.5]
        w = ndi.map_coordinates(ok.astype(float), k, order=1, cval=0) > 0.99
        val += np.stack([ndi.map_coordinates(lab[..., i], k, order=1, mode='nearest') for i in range(3)], -1) * w[..., None]
        wgt += w
    base_ = np.where(wgt[..., None] > 0, val / np.maximum(wgt, 1)[..., None], 0)
    known = (wgt > 0).astype(float)
    out, miss = base_ * known[..., None], known == 0
    for s in (1.5, 3, 6, 12, 24, 60):  # what is hidden comes from around it
        w = ndi.gaussian_filter(known, s / 0.5)
        soft = np.stack([ndi.gaussian_filter(base_[..., i] * known, s / 0.5) for i in range(3)], -1) / np.maximum(w, 1e-9)[..., None]
        now = miss & (w > 0.08)
        out[now] = soft[now]
        miss &= ~now
    assert not miss.any()
    blur = ndi.gaussian_filter(out, (c['blur'] / 0.5, c['blur'] / 0.5, 0))
    soft = ndi.gaussian_filter(out, (6, 6, 0))
    return np.where(known[..., None] > 0, blur, soft), cols[0]


def take(s, u, r):
    return np.stack([ndi.map_coordinates(s[0][..., i], [(u - s[1]) / 0.5, (r - 120) / 0.5], order=1, mode='nearest') for i in range(3)], -1)


BACK = bv['cx'] + fv['cx'] - MID
sheets = {'front': sheet(lambda u, w: MID + w * u, (0, 100), True), 'back': sheet(lambda u, w: BACK - w * u, (0, 100), True),
          'side': sheet(lambda u, w: u, (890, 985))}
ax = np.abs(P[:, 0])
nx = normal[:, 0] * np.sign(P[:, 0])
# the side view sees a point if nothing lies further out
free = np.ones(len(P), bool)
for d in np.arange(3, 60, 1.5):
    free &= field(np.stack([ax + d, P[:, 1], P[:, 2]], 1)) > 0
E_ = diags(1 / np.asarray(A.sum(1)).ravel()) @ A
free = free.astype(float)
for _ in range(4):
    free = E_ @ free
w = np.stack([(-normal[:, 2]).clip(0) ** 2, normal[:, 2].clip(0) ** 2, nx.clip(0) ** 2 * free * (P[:, 1] > 166)], 1) + [0.02, 0.02, 0]  # inner sides: front and back, not the arm of the side view
w /= w.sum(1, keepdims=True)
C = sum(w[:, [i]] * take(sheets[k], u, P[:, 1]) for i, (k, u) in enumerate((('front', ax), ('back', ax), ('side', P[:, 2]))))
hidden = ((nx * -1).clip(0) + nx.clip(0) * (1 - free)).clip(0, 1)
C[:, 0] -= 4 * hidden
for _ in range(2):
    C = 0.5 * C + 0.5 * (E_ @ C)
rgb = lab2rgb(C[None])[0].clip(0, 1)

# --- weights --------------------------------------------------------------------------------------------------------------
names = [g.d['nodes'][i].get('name', '') for i in g.d['skins'][0]['joints']]
bone = names.index
W = np.zeros((len(P), len(names)))
q = spec['weights']
part = (1 - (ax - q['wide'][0]) / (q['wide'][1] - q['wide'][0])).clip(0, 1)
part = part * part * (3 - 2 * part)
chest, head = (at(P[:, 1], [[r[0], r[k]] for r in q['neck']]) for k in (1, 2))
W[:, bone('chest')], W[:, bone('head')], W[:, bone('neck')] = 1 - part * (1 - chest), part * head, part * (1 - chest - head)
L = np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1).clip(0.05)
K = coo_matrix((np.r_[1 / L, 1 / L], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), (len(P), len(P))).tocsr()
K = (diags(np.asarray(K.sum(1)).ravel()) - K).tocsr()
trunk = (ax < q['strap']) | ((P[:, 1] > pit[0, 0]) & (ax < at(P[:, 1], pit[:, :2])))
sleeve = ~trunk & (along(P) > q['sleeve'])
free_ = ~trunk & ~sleeve
s = sleeve.astype(float)
i, j = np.where(free_)[0], np.where(~free_)[0]
s[i] = spsolve(K[i][:, i].tocsc(), -(K[i][:, j] @ s[j]))
for name, m in (('upper_arm.L', P[:, 0] > 0), ('upper_arm.R', P[:, 0] < 0)):
    W[m] *= (1 - s[m])[:, None]
    W[m, bone(name)] += s[m]
order = np.argsort(-W, 1, kind='stable')[:, :4]
w = np.take_along_axis(W, order, 1)
w = np.where(w < 1e-3, 0, w)
J = np.where(w > 0, order, 0)
g.add_mesh(spec['name'], model(P), F, rgb, J, w / w.sum(1, keepdims=True), BODY, instead=BODY)
g.drop(NECK)
g.pack()
g.save(args.out)
print(args.out, len(P), 'points', len(F), 'faces')
