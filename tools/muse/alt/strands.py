"""A20: twin-tail strands fitted to the turnaround silhouettes (used by springs.py --strands).

The A15 clumps keep the generated tail's envelope: seven overlapping clumps whose union is the envelope, so the long
tail reads as one thick rope. The turnaround has a fan of thin locks with background between them, and pointed ends
at different heights. Here the tail keeps the A15 centreline, frames and colour field (clumps.envelope), but its
surface is a set of thin tapered strands whose layout is fitted to the turnaround:
- zone: per view, the pixels within `dilate` px of the A15 clumps' projection, minus the pixels covered by any other
  part of the model (body, head, the kept hair): only there does a reference pixel tell tail from background. Both
  tails are fitted together, since they overlap in the side view;
- strand i of a tail: centre C(j) + U_i(j) N(j) + V_i(j) B(j) at station j (offsets linear between knots every 4
  stations), radius r_i(j) (between rmin and rmax), end station E_i; the radius tapers to 0 over the last 15 % of the
  tail's stations before E_i, as the mesh does. Plus a core on the centreline, radius 0.1-0.9 of the mean envelope
  radius and its own end: the turnaround's tail is one solid bundle under the tie and splits into locks lower down,
  and strands alone leave gaps there;
- loss per view: binary cross-entropy plus Dice between the soft silhouette of all strands (union of their discs,
  each with a logistic edge of width tau px; tau anneals from tau0) and the reference figure mask, on a grid of every
  `stride` px in the zone (target = figure fraction of the cell). Regularisers: second differences of U, V along
  the knots; the first three stations within 0.8 of the mean envelope radius (the strands start inside the kept root
  hair); ends not above half the tail;
- Adam, seeded, on the CPU (torch). The silhouettes alone fix x (front/back) and z (side) of every strand; which x
  goes with which z is left to the initial layout (strands spread through the envelope).
Colour: the A15 colour field at the strand's angle around the centreline, the same lock shading and streaks.
Tried and not used by default (no gain in the scores, see the A20 README):
- prior (fit(prior=...)): where the A15 tail lies in front of the rest of the model the reference shows figure with
  or without gaps between locks, so the A15 coverage is kept there by an extra cross-entropy term;
- recolour(): the turnaround projected onto every texel of the strands as the body bake does (refviews.gather),
  over the colour field;
- root > 0: over the first `root` stations the core blends from the envelope's bounding ellipse to the fitted
  radius (solid like the A15 clumps under the tie) and ends no higher than that. Meant to hide the light frill
  under the tie; the ellipse is wider than the turnaround's tail there (upper outline 3.57 -> 4.00 px front,
  3.40 -> 3.94 back) and the frill stays light: it was the texture sampler (A21, springs.py --clamp-tex);
- fill > 0 (build only, A21): the same blend from the envelope R(theta) itself, no refit; no gain.
"""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.ndimage import gaussian_filter1d

import clumps
import refviews

VIEWS = ('front', 'side', 'back')


def figure_mask(ref):
    """reference figure (carve.py): background distance > 36, opened, components over 2000 px; not hole-filled"""
    dist = np.abs(ref - np.median(ref[:, :20], 1)[:, None, :]).sum(2) * 255
    fg = ndi.binary_opening(dist > 36, iterations=1)
    lab, n = ndi.label(fg)
    return np.isin(lab, 1 + np.where(ndi.sum(fg, lab, range(1, n + 1)) > 2000)[0])


def raster(views, k, fx, parts, shape):
    """union of the projected triangles of parts [(P world, F)] in view k"""
    img = Image.new('L', (shape[1], shape[0]), 0)
    dr = ImageDraw.Draw(img)
    for P, F in parts:
        px, py, _ = refviews.to_px(views, k, P, fx)
        for f in F:
            dr.polygon([(px[i], py[i]) for i in f], fill=255)
    return np.asarray(img) > 0


def discs(views, k, fx, layouts, shape):
    """union of the strand discs (sample points and radii, world) in view k"""
    img = Image.new('L', (shape[1], shape[0]), 0)
    dr = ImageDraw.Draw(img)
    s = views[k]['bot'] - views[k]['top']
    for lay in layouts:
        px, py, _ = refviews.to_px(views, k, lay['Pq'].reshape(-1, 3), fx)
        for x, y, rr in zip(px, py, lay['rq'].reshape(-1) * s):
            if rr > 0.3:
                dr.ellipse([x - rr, y - rr, x + rr, y + rr], fill=255)
    return np.asarray(img) > 0


class _M:
    def __init__(self, P, F):
        self.vertices, self.faces = P, F


def zones(views, fxs, tails, others, shape, dilate=18, with_prior=False):
    """per view: zone = pixels near the current tails and not covered by the rest of the model (there the reference
    tells tail from background); prior = pixels where the current tails lie in front of the rest of the model (the
    reference shows figure there with or without a gap between locks, so the current coverage is kept)"""
    zone, prior = {}, {}
    for k in VIEWS:
        cur = raster(views, k, fxs[k], tails, shape)
        occ = ndi.binary_dilation(raster(views, k, fxs[k], others, shape), iterations=1)
        zone[k] = ndi.binary_dilation(cur, iterations=dilate) & ~occ
        if not with_prior:
            continue
        zt = refviews.zbuffer(views, k, fxs[k], [_M(*t) for t in tails], shape, ss=1)
        zo = refviews.zbuffer(views, k, fxs[k], [_M(*o) for o in others], shape, ss=1)
        prior[k] = cur & occ & (zt > zo)
    return zone, prior


def dice(a, b, zone):
    a, b = a & zone, b & zone
    return round(float(2 * (a & b).sum() / max(1, a.sum() + b.sum())), 4)


def root_ellipse(env, root=6):
    """semi-axes along N and B of the ellipse around the envelope R(theta) at each station, and the blend weight
    toward it (1 at the first station, easing to 0 at station `root`)"""
    R = env['R']
    th = (np.arange(R.shape[1]) + 0.5) / R.shape[1] * 2 * np.pi
    sa = (R * np.abs(np.cos(th))[None]).max(1)
    sb = (R * np.abs(np.sin(th))[None]).max(1)
    w = 0.5 + 0.5 * np.cos(np.pi * np.clip(np.arange(env['nst']) / max(root, 1e-9), 0, 1))
    return sa, sb, w


def _interp_matrix(nst, K):
    jk = np.linspace(0, nst - 1, K)
    A = np.zeros((nst, K))
    for j in range(nst):
        k0 = min(int(np.searchsorted(jk, j, 'right') - 1), K - 2)
        w = (j - jk[k0]) / (jk[k0 + 1] - jk[k0])
        A[j, k0], A[j, k0 + 1] = 1 - w, w
    return A


def _upsample_matrix(nst):
    up = np.zeros((2 * nst - 1, nst))
    for q in range(2 * nst - 1):
        up[q, q // 2] += 1 - (q % 2) * 0.5
        if q % 2:
            up[q, q // 2 + 1] += 0.5
    return up


def fit(envs, counts, views, fxs, zone, fg, to_world, prior=None, w_prior=0.5, iters=500, tau0=4.0, tau=0.8,
        stride=2, rmin=0.0025, rmax=0.012, lr=4e-4, taper=0.15, root=0, seed=0, log=None):
    """Fit the strand layouts of all tails together. envs: clumps.envelope() per tail (mesh space); counts: strands
    per tail; to_world: (A 3x3, t 3) mesh -> world; prior: zones()' prior masks, pulled toward covered with weight
    w_prior (cross-entropy). Returns per tail dict(U, V, r, E (end station), rc, Ec (core
    radius and end), Pq, rq (world sample points every half station and their radii, core last))."""
    import torch
    torch.manual_seed(seed)
    Aw, tw = (torch.tensor(x, dtype=torch.float64) for x in to_world)
    pix, pm = {}, {}
    for k in VIEWS:
        zn = zone[k]
        H, W = zn.shape
        hh, ww = H // stride, W // stride
        zc = zn[:hh * stride, :ww * stride].reshape(hh, stride, ww, stride).mean((1, 3))
        tc = (fg & zn)[:hh * stride, :ww * stride].reshape(hh, stride, ww, stride).mean((1, 3))
        ys, xs = np.nonzero(zc > 0.5)
        pix[k] = (torch.tensor(np.c_[xs * stride + (stride - 1) / 2, ys * stride + (stride - 1) / 2]),
                  torch.tensor(tc[ys, xs] / zc[ys, xs]).clamp(0, 1))
        if prior is not None:
            pc = prior[k][:hh * stride, :ww * stride].reshape(hh, stride, ww, stride).mean((1, 3))
            ys, xs = np.nonzero(pc > 0.5)
            pix[k] += (torch.tensor(np.c_[xs * stride + (stride - 1) / 2, ys * stride + (stride - 1) / 2]),)
        v = views[k]
        a = np.radians(refviews.YAW[k])
        pm[k] = (torch.tensor([np.cos(a), 0, -np.sin(a)], dtype=torch.float64), float(v['bot'] - v['top']),
                 float(v['cx']), float(v['bot']), float(fxs[k]))
    meta = []
    for env, M in zip(envs, counts):
        nst, R = env['nst'], env['R']
        K = max(4, nst // 4 + 1)
        A = _interp_matrix(nst, K)
        nb = R.shape[1]
        thc = (np.arange(nb) + 0.5) / nb * 2 * np.pi
        # initial layout: strand i at angle phi_i (golden steps) and a fraction q_i of the envelope radius
        phi = (np.arange(M) * 2 * np.pi * 0.618034) % (2 * np.pi)
        q = 0.35 + 0.5 * ((np.arange(M) * 0.381966) % 1.0)
        Rphi = np.stack([np.interp(phi, thc, R[j], period=2 * np.pi) for j in range(nst)], 1)
        pinv = np.linalg.pinv(A)
        m = dict(nst=nst, M=M, A=torch.tensor(A), up=torch.tensor(_upsample_matrix(nst)),
                 jq=torch.arange(2 * nst - 1, dtype=torch.float64) / 2, C=torch.tensor(env['C']),
                 N=torch.tensor(env['N']), B=torch.tensor(env['B']), Rmean=torch.tensor(R.mean(1)),
                 U=torch.tensor((q[:, None] * Rphi * np.cos(phi)[:, None]) @ pinv.T, requires_grad=True),
                 V=torch.tensor((q[:, None] * Rphi * np.sin(phi)[:, None]) @ pinv.T, requires_grad=True),
                 L=torch.full((M, K), -1.0, dtype=torch.float64, requires_grad=True),
                 E=torch.tensor((nst - 1) * (1 - 0.3 * ((np.arange(M) * 0.618034 + 0.25) % 1.0)), requires_grad=True),
                 Lc=torch.zeros(1, K, dtype=torch.float64, requires_grad=True),
                 Ec=torch.tensor([0.5 * (nst - 1)], dtype=torch.float64, requires_grad=True))
        if root > 0:
            sa, sb, w = root_ellipse(env, root)
            m['Rroot'], m['wroot'] = torch.tensor(np.maximum(sa, sb)), torch.tensor(w)
        meta.append(m)

    def strands(m):
        U, V = m['U'] @ m['A'].T, m['V'] @ m['A'].T
        r = rmin + (rmax - rmin) * torch.sigmoid(m['L'] @ m['A'].T)
        P = m['C'][None] + U[..., None] * m['N'][None] + V[..., None] * m['B'][None]
        P = P @ Aw.T + tw
        Pq = torch.einsum('qn,mnc->mqc', m['up'], P)
        cut = ((m['E'][:, None] - m['jq'][None]) / (taper * (m['nst'] - 1))).clamp(0, 1) ** 0.6
        # core: on the centreline
        rc = m['Rmean'][None] * (0.1 + 0.8 * torch.sigmoid(m['Lc'] @ m['A'].T))
        Pc = (m['up'] @ (m['C'] @ Aw.T + tw))[None]
        cutc = ((m['Ec'][:, None] - m['jq'][None]) / (taper * (m['nst'] - 1))).clamp(0, 1) ** 0.6
        rce = (rc @ m['up'].T) * cutc
        if root > 0:  # solid at the root (the mesh uses the ellipse), the fitted radius tapering below
            wq = m['wroot'] @ m['up'].T
            rce = wq * (m['Rroot'] @ m['up'].T) + (1 - wq) * rce
        return torch.cat([Pq, Pc]), torch.cat([(r @ m['up'].T) * cut, rce]), U, V, r, rc

    def occupancy(k, Ps, rs, t, X=None):
        right, s, cx, bot, fx = pm[k]
        X = pix[k][0] if X is None else X
        L = 0
        for P, r in zip(Ps, rs):
            P, r = P.reshape(-1, 3), r.reshape(-1)
            keep = r > 1e-5
            P, r = P[keep], r[keep]
            d = torch.cdist(X, torch.stack([(P @ right - fx) * s + cx, bot - P[:, 1] * s], 1))
            L = L + torch.nn.functional.softplus((r[None] * s - d) / t).sum(1)
        return 1 - torch.exp(-L)

    opt = torch.optim.Adam([{'params': [m['U'] for m in meta] + [m['V'] for m in meta], 'lr': lr},
                            {'params': [m['L'] for m in meta] + [m['Lc'] for m in meta], 'lr': 0.05},
                            {'params': [m['E'] for m in meta] + [m['Ec'] for m in meta], 'lr': 0.3}])
    hist = []
    for it in range(iters + 1):
        opt.zero_grad()
        Ps, rs, reg = [], [], 0
        for m in meta:
            P, r, U, V, _, _ = strands(m)
            Ps.append(P)
            rs.append(r)
            for X_ in (m['U'], m['V']):
                reg = reg + 1e3 * ((X_[:, 2:] - 2 * X_[:, 1:-1] + X_[:, :-2]) ** 2).sum()
            rho = torch.sqrt(U[:, :3] ** 2 + V[:, :3] ** 2 + 1e-12)
            reg = reg + 1e4 * torch.relu(rho - 0.8 * m['Rmean'][:3]).pow(2).sum()
            reg = reg + 0.1 * torch.relu(0.5 * (m['nst'] - 1) - m['E']).pow(2).sum()
        t = tau + (tau0 - tau) * max(0.0, 1 - it / (0.7 * iters))
        loss, dices = reg, {}
        for k in VIEWS:
            o = occupancy(k, Ps, rs, t).clamp(1e-5, 1 - 1e-5)
            tg = pix[k][1]
            dc = 2 * (o * tg).sum() / (o.sum() + tg.sum())
            loss = loss - (tg * torch.log(o) + (1 - tg) * torch.log(1 - o)).mean() + 1 - dc
            dices[k] = round(float(dc.detach()), 4)
            if len(pix[k]) > 2 and len(pix[k][2]):
                op = occupancy(k, Ps, rs, t, pix[k][2]).clamp(1e-5, 1 - 1e-5)
                loss = loss - w_prior * torch.log(op).mean()
        if it == iters:  # last pass: scores only
            break
        loss.backward()
        opt.step()
        with torch.no_grad():
            for m in meta:
                m['E'].clamp_(0.3 * (m['nst'] - 1), m['nst'] - 1)
                m['Ec'].clamp_(max(1, min(root, m['nst'] - 1)), m['nst'] - 1)
        if it % 50 == 0:
            hist.append(dict(it=it, loss=round(float(loss.detach()), 4), soft_dice=dices))
            if log:
                log(hist[-1])
    hist.append(dict(it=iters, loss=round(float(loss.detach()), 4), soft_dice=dices))
    out = []
    with torch.no_grad():
        for m in meta:
            Pq, rq, U, V, r, rc = strands(m)
            out.append(dict(U=U.numpy(), V=V.numpy(), r=r.numpy(), E=m['E'].numpy().copy(), rc=rc.numpy()[0],
                            Ec=m['Ec'].numpy().copy(), Pq=Pq.numpy(), rq=rq.numpy()))
    return out, hist


def build(env, lay, ring=6, tile=(32, 256), edge=0.22, taper=0.15, point=1.0, streak=0.15, root=0, fill=0, seed=0):
    """Mesh of one tail's strands (clumps.Tubes; same output dict as clumps.build). fill > 0 (A21): over the first
    `fill` stations the core's cross-section blends from the envelope R(theta) itself (what the A15 clumps cover)
    to the fitted radius, closing the gaps between the strands under the tie; the layout is not refitted."""
    nst, C, T, N, B, gs = env['nst'], env['C'], env['T'], env['N'], env['B'], env['gs']
    U, V, r, E = lay['U'], lay['V'], lay['r'], lay['E']
    M = len(E)
    rng = np.random.default_rng(seed)
    tb = clumps.Tubes(nst, M + 1, ring, tile)
    jf = np.arange(nst, dtype=float)
    geo = []  # per tube: centre, radius, radial and tangential directions per station (for recolour)
    PHI = np.zeros((M, nst))
    for i in range(M):
        # outward direction of the strand from the centreline, smoothed (unstable near the centre)
        PHI[i] = gaussian_filter1d(np.unwrap(np.arctan2(V[i], U[i])), 2.0, mode='nearest')
        n = int(np.floor(E[i])) + 1
        js = jf[:n]
        cut = np.clip((E[i] - js) / (taper * (nst - 1)), 0, 1) ** 0.6
        rad = r[i, :n] * cut + 0.0005
        phi = PHI[i, :n]
        dr = np.cos(phi)[:, None] * N[:n] + np.sin(phi)[:, None] * B[:n]
        dt = -np.sin(phi)[:, None] * N[:n] + np.cos(phi)[:, None] * B[:n]
        cen = C[:n] + U[i, :n, None] * N[:n] + V[i, :n, None] * B[:n]
        # tip: the centre at the end station, a little further along the tail
        ce = np.array([np.interp(E[i], jf, (C + U[i, :, None] * N + V[i, :, None] * B)[:, c]) for c in range(3)])
        jn = min(int(round(E[i])), nst - 1)
        tip = ce + point * r[i, jn] * T[jn]
        g_end = float(np.interp(E[i], jf, gs))
        tb.tube(i, cen, dr, dt, rad, rad, gs[:n], js, tip, g_end, float(E[i]))
        geo.append((cen, rad, dr, dt))
    # core on the centreline, closed at its end
    Ec, rc = float(lay['Ec'][0]), lay['rc']
    n = int(np.floor(Ec)) + 1
    js = jf[:n]
    cut = np.clip((Ec - js) / (taper * (nst - 1)), 0, 1) ** 0.6
    ce = np.array([np.interp(Ec, jf, C[:, c]) for c in range(3)])
    if fill > 0:
        _, _, w = root_ellipse(env, fill)
        nb = env['R'].shape[1]
        thc = (np.arange(nb) + 0.5) / nb * 2 * np.pi
        ring2 = 2 * nb
        tb.ring, tb.alpha = ring2, np.linspace(0, 2 * np.pi, ring2 + 1)
        Ra = np.stack([np.interp(tb.alpha, thc, env['R'][j], period=2 * np.pi) for j in range(n)])
        ra = rb = w[:n, None] * Ra + ((1 - w[:n]) * rc[:n] * cut)[:, None] + 0.0005
        rg = np.sqrt((ra * rb).mean(1))
    elif root > 0:
        ea, eb, w = root_ellipse(env, root)
        ra = w[:n] * ea[:n] + (1 - w[:n]) * rc[:n] * cut + 0.0005
        rb = w[:n] * eb[:n] + (1 - w[:n]) * rc[:n] * cut + 0.0005
        tb.ring, tb.alpha = 2 * ring, np.linspace(0, 2 * np.pi, 2 * ring + 1)  # the root part is as wide as the tail
        rg = np.sqrt(ra * rb)
    else:
        ra = rb = rg = rc[:n] * cut + 0.0005
    tb.tube(M, C[:n], N[:n], B[:n], ra, rb, gs[:n], js, ce, float(np.interp(Ec, jf, gs)), Ec)
    geo.append((C[:n], rg, N[:n], B[:n]))
    lock = clumps.lock_shade(edge)
    rho = np.hypot(U, V)

    def psi_shade(i, al, jy):
        if i == M:  # core
            return al + 0 * jy, lock(np.pi / 2)
        phi_y, rh, rr = np.interp(jy, jf, PHI[i]), np.interp(jy, jf, rho[i]), np.interp(jy, jf, r[i])
        return phi_y + np.arctan2(rr * np.sin(al), rh + rr * np.cos(al)), lock(al)

    out = tb.finish(env, psi_shade, rng, streak)
    out['geo'] = geo
    return out


def texels(cl, nst, tile=(32, 256)):
    """surface point and normal (mesh space) of every used texel of a strand texture: (rows, cols, P, N)"""
    tw, th = tile
    R_, C_, P_, N_ = [], [], [], []
    for i, (cen, rad, dr, dt) in enumerate(cl['geo']):
        n = len(cen)
        jy = np.arange(th) / (th - 1) * (nst - 1)
        rows = np.where(jy <= n - 1)[0]
        j = jy[rows]
        f = lambda a: np.stack([np.interp(j, np.arange(n), a[:, c]) for c in range(a.shape[1])], 1)
        ce, rr, a_, b_ = f(cen), np.interp(j, np.arange(n), rad), f(dr), f(dt)
        for xk in range(tw):
            al = (xk - 0.5) / (tw - 1) * 2 * np.pi
            nv = np.cos(al) * a_ + np.sin(al) * b_
            nv /= np.maximum(np.linalg.norm(nv, axis=1, keepdims=True), 1e-12)
            R_.append(rows)
            C_.append(np.full(len(rows), i * tw + xk))
            P_.append(ce + rr[:, None] * nv)
            N_.append(nv)
    return np.concatenate(R_), np.concatenate(C_), np.concatenate(P_), np.concatenate(N_)


def recolour(cls, nsts, project, w0=0.05, tile=(32, 256)):
    """blend the projected turnaround over the strand textures of all tails with one project(P, N) -> (colour
    sum, weight sum) call (mesh-space points); returns the share of used texels that got a projected colour"""
    parts = [texels(cl, nst, tile) for cl, nst in zip(cls, nsts)]
    csum, wsum = project(np.concatenate([p[2] for p in parts]), np.concatenate([p[3] for p in parts]))
    o, seen = 0, []
    for cl, (rows, cols, P, _) in zip(cls, parts):
        c, w = csum[o:o + len(P)], wsum[o:o + len(P)]
        o += len(P)
        old = cl['tex'][rows, cols].astype(np.float64) / 255
        new = (c + w0 * old) / (w + w0)[:, None]
        cl['tex'][rows, cols] = np.clip(new * 255 + 0.5, 0, 255).astype(np.uint8)
        seen.append(round(float((w > 0).mean()), 3))
    return seen
