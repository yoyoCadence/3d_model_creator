"""A15: rebuild a twin tail of the A-series hair as clean, tapered hair clumps (used by springs.py --clumps).

The generated tail is a bundle of thin, lumpy noodles with gaps between them; the A7 carve cuts some of them into
loose bits, so in motion the tail looks ragged. Here the tail keeps its centreline and its outer envelope, but the
surface is rebuilt:
- where to start (top): the highest g band (geodesic distance from the tail tip, as in springs.py) up to which
  every band is still a ring around the tail, not wrapping the head;
- centreline: g-band centroids from top to tip, smoothed, resampled every `step` of arc length (equal g steps
  bunch the rings where the bands are oblique); frames by parallel transport;
- envelope: every tail vertex is projected onto that polyline, so a strand that joins the tail only near the
  root (long geodesic path) still lands at the station next to it (within `attach` of the centreline); per station
  the envelope radius r(theta) is the largest (`pct`) projected distance in each angle bin, filled and smoothed
  around and along the tail;
- clumps: K clumps at equal arc length around each station's envelope (a flat section gets its clumps spread along
  its width; the placement turns by `twist` radians from root to tip). Elliptic sections: radial semi-axis a * r,
  centre at r - a * r, tangential half-width at least b * r and enough to cover the spacing; plus a core tube.
  Neighbours overlap, so the union keeps the envelope and the creases between clumps read as locks. Each clump ends
  at its own g within `spread` of the tail length from the tip, keeps its width until `taper` of the length before
  its end and closes in a point that splays toward the envelope;
- colour: the median of the original texture colours per (station, angle) cell, so the projected light and dark
  areas stay where the turnaround put them while the speckle goes; a lock shading (darker toward the sides and
  back of each clump, mean 1 over the visible half) and fine streaks (`streak`) along the tail mark the strands in
  an unlit render. It is written as a small sRGB texture (one tile per clump), not as vertex colours, so every
  renderer treats it like the rest of the A-series textures;
- chain_param: the spring chain parameter for the clump vertices runs linearly in arc length between the joints.
"""
import numpy as np
from scipy.ndimage import gaussian_filter1d


def _smooth_circ(r, passes=2):
    for _ in range(passes):
        r = 0.25 * np.roll(r, 1, -1) + 0.5 * r + 0.25 * np.roll(r, -1, -1)
    return r


def _fill_circ(r):
    """fill NaN bins of each row by linear interpolation around the circle"""
    out = r.copy()
    nb = r.shape[1]
    for j in range(len(r)):
        ok = np.isfinite(r[j])
        if ok.all():
            continue
        if not ok.any():
            out[j] = np.nan
            continue
        idx = np.where(ok)[0]
        xs = np.r_[idx - nb, idx, idx + nb]
        out[j] = np.interp(np.arange(nb), xs, np.tile(r[j, idx], 3))
    return out


def _project(P, C):
    """nearest point on the polyline C for every point of P: (station float index, distance)"""
    best = np.full(len(P), np.inf)
    tj = np.zeros(len(P))
    for j in range(len(C) - 1):
        a, b = C[j], C[j + 1]
        ab = b - a
        t = np.clip((P - a) @ ab / max(ab @ ab, 1e-12), 0, 1)
        dist = np.linalg.norm(P - (a + t[:, None] * ab), axis=1)
        m = dist < best
        best[m], tj[m] = dist[m], j + t[m]
    return tj, best


def tail_stations(Hw, g, g_top, step=0.008, band=0.012):
    """stations every `step` of arc length along the smoothed g-band centroid curve (g_top .. tip): their g values,
    centres, tangents and parallel-transported normals. Equal g steps would bunch the rings where the band centroids
    barely move (oblique bands), which skins badly."""
    n0 = max(8, int(np.ceil(2 * g_top / step)) + 1)
    g0 = np.linspace(g_top, 0, n0)
    C = []
    for x in g0:
        s = np.abs(g - x) < band
        C.append(Hw[s].mean(0) if s.any() else Hw[np.argmin(np.abs(g - x))])
    C = np.array(C)
    C0 = gaussian_filter1d(C, 2.0, axis=0, mode='nearest')
    C0[-1] = C[-1]
    arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C0, axis=0), axis=1))]
    n = max(4, int(np.ceil(arc[-1] / step)) + 1)
    sa = np.linspace(0, arc[-1], n)
    Cs = np.array([np.interp(sa, arc, C0[:, c]) for c in range(3)]).T
    gs = np.interp(sa, arc, g0)
    T = np.gradient(Cs, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    N = np.zeros_like(T)
    ref = np.array([0, 0, 1.0]) if abs(T[0, 2]) < 0.9 else np.array([1.0, 0, 0])
    N[0] = np.cross(ref, T[0])
    N[0] /= np.linalg.norm(N[0])
    for j in range(1, n):
        v = N[j - 1] - (N[j - 1] @ T[j]) * T[j]
        N[j] = v / np.linalg.norm(v)
    B = np.cross(T, N)
    return gs, Cs, T, N, B


def top(Hw, g, g_root, rmax, width=0.02, margin=0.01):
    """highest g (toward the root) up to which every g band is still a tail ring: the 90th percentile of the
    distances to the band centroid, across the local direction of the tail, stays below rmax"""
    xs = np.arange(width / 2, g_root - margin, width / 2)
    cen = np.array([Hw[np.abs(g - x) < width / 2].mean(0) if (np.abs(g - x) < width / 2).any() else np.full(3, np.nan)
                    for x in xs])
    g_top = xs[0]
    for i, x in enumerate(xs):
        s = np.abs(g - x) < width / 2
        if not s.any() or not np.isfinite(cen[i]).all():
            continue
        Tv = cen[min(i + 1, len(xs) - 1)] - cen[max(i - 1, 0)]
        if not np.isfinite(Tv).all() or np.linalg.norm(Tv) < 1e-9:
            continue
        Tv /= np.linalg.norm(Tv)
        q = Hw[s] - cen[i]
        q -= np.outer(q @ Tv, Tv)
        if np.percentile(np.linalg.norm(q, axis=1), 90) > rmax:
            break
        g_top = x
    return float(g_top)


def envelope(Hw, g, g_top, colour, step=0.008, band=0.012, bins=16, pct=100, attach=0.05):
    """Stations, envelope radius R (stations x bins) and median colour field of one tail (see build)."""
    gs, C, T, N, B = tail_stations(Hw, g, g_top, step, band)
    nst = len(gs)
    tj_all, dist_all = _project(Hw, C)
    member = (g < g_top + band) | ((tj_all > 0.5) & (dist_all < attach))
    tail = np.where(member)[0]
    tj = tj_all[tail]
    j0 = np.clip(np.round(tj).astype(int), 0, nst - 1)
    q = Hw[tail] - C[j0]
    x, y = np.einsum('ij,ij->i', q, N[j0]), np.einsum('ij,ij->i', q, B[j0])
    th = np.arctan2(y, x) % (2 * np.pi)
    rho = np.hypot(x, y)
    tb = np.minimum((th / (2 * np.pi) * bins).astype(int), bins - 1)
    R = np.full((nst, bins), np.nan)
    col = np.full((nst, bins, 3), np.nan)
    for j in range(nst):
        mj = j0 == j
        for k in range(bins):
            m = mj & (tb == k)
            if m.sum() >= 2:
                R[j, k] = np.percentile(rho[m], pct)
            if m.any():
                col[j, k] = np.median(colour[tail[m]], axis=0)
    # rows without data take their neighbours'; clamp wrap-around outliers; smooth around and along
    R = _fill_circ(R)
    for j in range(nst):
        if not np.isfinite(R[j]).all():
            src = [i for i in range(nst) if np.isfinite(R[i]).all()]
            R[j] = R[min(src, key=lambda i: abs(i - j))]
    R = np.minimum(R, 2.5 * np.median(R, axis=1, keepdims=True))
    R = gaussian_filter1d(_smooth_circ(R), 1.5, axis=0, mode='nearest')
    R = np.maximum(R, 0.003)
    for c in range(3):
        cc = _fill_circ(col[:, :, c])
        for j in range(nst):
            if not np.isfinite(cc[j]).all():
                src = [i for i in range(nst) if np.isfinite(cc[i]).all()]
                cc[j] = cc[min(src, key=lambda i: abs(i - j))]
        col[:, :, c] = gaussian_filter1d(_smooth_circ(cc, 1), 1.0, axis=0, mode='nearest')
    return dict(gs=gs, C=C, T=T, N=N, B=B, R=R, col=col, bins=bins, nst=nst, member=member, tj_all=tj_all,
                g_top=g_top)


def colour_at(env, j, phi):
    """colour field of the envelope at (fractional) station j and angle phi around the centreline"""
    bins, nst, col = env['bins'], env['nst'], env['col']
    f = (phi % (2 * np.pi)) / (2 * np.pi) * bins - 0.5
    k0 = np.floor(f).astype(int)
    w = (f - k0)[..., None]
    jj = np.clip(j, 0, nst - 1)
    ja = np.floor(jj).astype(int)
    jb = np.minimum(ja + 1, nst - 1)
    wj = (jj - ja)[..., None]
    c_a = col[ja, k0 % bins] * (1 - w) + col[ja, (k0 + 1) % bins] * w
    c_b = col[jb, k0 % bins] * (1 - w) + col[jb, (k0 + 1) % bins] * w
    return c_a * (1 - wj) + c_b * wj


class Tubes:
    """Tapered tubes with one texture tile each (u across the ring, v along the tail)."""

    def __init__(self, nst, ntile, ring=8, tile=(32, 256)):
        self.nst, self.ntile, self.ring, self.tile = nst, ntile, ring, tile
        self.P, self.UV, self.F, self.G, self.JS = [], [], [], [], []
        self.alpha = np.linspace(0, 2 * np.pi, ring + 1)  # ring + 1 with the seam duplicated (UV)

    def tube(self, ti, centre, dir_r, dir_t, sa, sb, gv, jv, tip_point, tip_g, tip_j):
        P, UV, F, G, JS = self.P, self.UV, self.F, self.G, self.JS
        nst, ntile, ring, alpha = self.nst, self.ntile, self.ring, self.alpha
        tw = self.tile[0]
        base = len(P)
        per_vertex = np.ndim(sa) == 2  # semi-axes per station and ring vertex (stations x ring + 1)
        for s in range(len(centre)):
            for k, al in enumerate(alpha):
                if per_vertex:
                    p = centre[s] + sa[s, k] * np.cos(al) * dir_r[s] + sb[s, k] * np.sin(al) * dir_t[s]
                else:
                    p = centre[s] + sa[s] * np.cos(al) * dir_r[s] + sb[s] * np.sin(al) * dir_t[s]
                P.append(p)
                UV.append(((ti + (0.5 + (tw - 1) * k / ring) / tw) / ntile, jv[s] / (nst - 1)))
                G.append(gv[s])
                JS.append(jv[s])
        m = ring + 1
        for s in range(len(centre) - 1):
            for k in range(ring):
                v0, v1 = base + s * m + k, base + s * m + k + 1
                v2, v3 = v0 + m, v1 + m
                F.append((v0, v2, v1))
                F.append((v1, v2, v3))
        # root cap (inside the kept hair) and tip point
        c0 = len(P)
        P.append(centre[0])
        UV.append(((ti + 0.5) / ntile, jv[0] / (nst - 1)))
        G.append(gv[0])
        JS.append(jv[0])
        for k in range(ring):
            F.append((c0, base + k, base + k + 1))
        tp = len(P)
        P.append(tip_point)
        UV.append(((ti + 0.5) / ntile, tip_j / (nst - 1)))
        G.append(tip_g)
        JS.append(tip_j)
        last = base + (len(centre) - 1) * m
        for k in range(ring):
            F.append((last + k, tp, last + k + 1))

    def finish(self, env, psi_shade, rng, streak):
        """normals, texture and output. psi_shade(i, al, jy) -> (angle around the centreline, lock shade) of the
        texture column at ring angle al of tile i, for stations jy."""
        P, UV, F, G, JS = (np.array(self.P), np.array(self.UV), np.array(self.F, np.int64), np.array(self.G),
                           np.array(self.JS))
        nst, ntile = self.nst, self.ntile
        tw, th_ = self.tile
        # smooth normals per tube (tubes do not share vertices)
        fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
        Nv = np.zeros_like(P)
        for c in range(3):
            np.add.at(Nv, F[:, c], fn)
        # the duplicated seam vertex shares its normal with vertex 0 of the ring
        Nv /= np.maximum(np.linalg.norm(Nv, axis=1, keepdims=True), 1e-12)

        # texture: tile per tube, x across the ring (vertex k at column 0.5 + (tw - 1) k / ring), y along the tail
        tex = np.zeros((th_, tw * ntile, 3))
        jy = np.arange(th_) / (th_ - 1) * (nst - 1)
        yy = np.arange(th_) / (th_ - 1)
        for i in range(ntile):
            for xk in range(tw):
                al = (xk - 0.5) / (tw - 1) * 2 * np.pi
                psi, shade = psi_shade(i, al, jy)
                tex[:, i * tw + xk] = colour_at(env, jy, psi) * shade
        # strands: lighter and darker streaks along the tail (1-3 texels wide, drifting slowly across)
        if streak > 0:
            fine = gaussian_filter1d(rng.standard_normal((ntile, 4 * tw)), 1.5, axis=1, mode='wrap')
            fine /= np.abs(fine).max(axis=1, keepdims=True)
            for i in range(ntile):
                drift = 1.5 * np.sin(2 * np.pi * (1.3 * yy + rng.random()))
                for xk in range(tw):
                    xs = (4 * (xk + drift)) % (4 * tw)
                    x0 = np.floor(xs).astype(int)
                    w = xs - x0
                    n = fine[i, x0] * (1 - w) + fine[i, (x0 + 1) % (4 * tw)] * w
                    tex[:, i * tw + xk] *= (1 + streak * n)[:, None]
        tex = np.clip(tex * 255 + 0.5, 0, 255).astype(np.uint8)
        gs, C = env['gs'], env['C']
        jf = np.arange(nst, dtype=float)
        g_station = np.interp(env['tj_all'], np.arange(nst), gs)
        arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
        return dict(P=P, N=Nv, UV=UV, F=F, G=G, A=np.interp(JS, jf, arc), tex=tex, member=env['member'],
                    g_station=g_station, stations=dict(g=gs, C=C, R=env['R'], arc=arc))


def lock_shade(edge):
    """lock shading: darker toward the sides and the back of each clump, scaled so that its mean over the visible
    (outer) half is 1 and the projected colour is kept on average"""
    half = np.linspace(-np.pi / 2, np.pi / 2, 181)
    raw = lambda al: 1 - edge * np.sin(al) ** 2 - 0.5 * edge * (1 - np.cos(al)) / 2
    return lambda al: raw(al) / raw(half).mean()


def build(Hw, g, g_top, colour, K=7, step=0.008, band=0.012, bins=16, pct=100, a=0.5, b=0.36, twist=0.6,
          spread=0.12, taper=0.15, ring=8, tile=(32, 256), edge=0.22, attach=0.05, cover=1.0, point=1.0, streak=0.15,
          seed=0):
    """Clump mesh for one tail.

    Hw: welded hair vertices; g: geodesic distance from this tail's tip (inf / large elsewhere); g_top: where the
    clumps start (toward the root); colour: sRGB 0..1 per welded vertex (from the baked hair texture).
    Tail vertices: g below g_top, and any vertex within `attach` of the centreline below its first station (strands
    that join the tail only near the root have a long geodesic path but hang inside it).
    Returns dict(P, N, UV, F, G (g per vertex), A (arc length along the centreline per vertex), tex (H x W x 3
    uint8), member (tail vertex mask), g_station (station g of every vertex), stations).
    """
    env = envelope(Hw, g, g_top, colour, step, band, bins, pct, attach)
    gs, C, T, N, B, R, nst = env['gs'], env['C'], env['T'], env['N'], env['B'], env['R'], env['nst']
    rng = np.random.default_rng(seed)
    ends = spread * g_top * ((np.arange(K) * 0.618034 + 0.25) % 1.0)
    ends[rng.permutation(K)[:1]] = 0.0  # one clump reaches the tip
    tb = Tubes(nst, K + 1, ring, tile)

    jf = np.arange(nst, dtype=float)
    # clump placement: K points at equal arc length around each station's envelope (a flat section gets its clumps
    # spread along its width), twisting by `twist` from root to tip; tangential half-width covers the spacing
    thc = (np.arange(bins) + 0.5) / bins * 2 * np.pi
    PHI, RAD, BREL = np.zeros((K, nst)), np.zeros((K, nst)), np.zeros((K, nst))
    for j in range(nst):
        pts = R[j][:, None] * np.c_[np.cos(thc), np.sin(thc)]
        seg = np.linalg.norm(np.roll(pts, -1, 0) - pts, axis=1)
        cum = np.r_[0, np.cumsum(seg)]
        frac = (np.arange(K) / K + twist / (2 * np.pi) * (1 - gs[j] / g_top)) % 1.0
        sv = frac * cum[-1]
        k = np.clip(np.searchsorted(cum, sv, 'right') - 1, 0, bins - 1)
        t = (sv - cum[k]) / np.maximum(seg[k], 1e-12)
        p = pts[k] * (1 - t)[:, None] + pts[(k + 1) % bins] * t[:, None]
        PHI[:, j], RAD[:, j] = np.arctan2(p[:, 1], p[:, 0]), np.hypot(p[:, 0], p[:, 1])
        BREL[:, j] = np.maximum(b, cover * 0.62 * cum[-1] / K / RAD[:, j])
    PHI = np.unwrap(PHI, axis=1)
    for i in range(K):
        use = gs > ends[i] + 1e-9
        js = jf[use]
        gv = gs[use]
        ji = js.astype(int)
        phi, Rv = PHI[i, ji], RAD[i, ji]
        tau = np.clip((gv - ends[i]) / (taper * g_top), 0, 1) ** 0.6
        sa, sb = a * Rv * tau + 0.0008, BREL[i, ji] * Rv * tau + 0.0008
        dr = np.cos(phi)[:, None] * N[ji] + np.sin(phi)[:, None] * B[ji]
        dt = -np.sin(phi)[:, None] * N[ji] + np.cos(phi)[:, None] * B[ji]
        cen = C[ji] + (Rv - sa)[:, None] * dr
        # tip: toward the envelope at the clump's end g, a little past the last ring
        je = np.interp(ends[i], gs[::-1], jf[::-1])
        jn = min(int(round(je)), nst - 1)
        phe, Re = np.interp(je, jf, PHI[i]), np.interp(je, jf, RAD[i])
        Ce = np.array([np.interp(je, jf, C[:, c]) for c in range(3)])
        tip = Ce + 0.7 * Re * (np.cos(phe) * N[jn] + np.sin(phe) * B[jn]) + point * Re * T[jn]
        tb.tube(i, cen, dr, dt, sa, sb, gv, js, tip, ends[i], je)
    # core: fills the middle, ends at the latest clump end
    ce = ends.max() + 0.5 * spread * g_top
    use = gs > ce
    js = jf[use]
    rmin = R.min(axis=1)[js.astype(int)]
    tau = np.clip((gs[use] - ce) / (taper * g_top), 0, 1) ** 0.6
    rc = 0.55 * rmin * tau + 0.0008
    ji = js.astype(int)
    je = np.interp(ce, gs[::-1], jf[::-1])
    Ce = np.array([np.interp(je, jf, C[:, c]) for c in range(3)])
    tb.tube(K, C[ji], N[ji], B[ji], rc, rc, gs[use], js, Ce, ce, je)

    lock = lock_shade(edge)

    def psi_shade(i, al, jy):
        if i < K:  # angle of this ring point around the centreline
            phi_y, brel = np.interp(jy, jf, PHI[i]), np.interp(jy, jf, BREL[i])
            return phi_y + np.arctan2(brel * np.sin(al), (1 - a) + a * np.cos(al)), lock(al)
        return al + 0 * jy, lock(np.pi / 2)

    return tb.finish(env, psi_shade, rng, streak)


def chain_param(A, stations, joints):
    """chain parameter s (0 at joints[0] .. n at joints[n]) for arc positions A along the clump centreline: each
    joint is placed at the arc length of its nearest centreline point (before the first station / past the last one
    by its distance), and s runs linearly in arc length between joints, so the skin weights change evenly along
    the clumps (the geodesic g of the generated surface can jump between two close stations)."""
    C, arc = stations['C'], stations['arc']
    tj, dist = _project(np.asarray(joints), C)
    aj = np.interp(tj, np.arange(len(C)), arc)
    aj = np.where(tj <= 0, -dist, np.where(tj >= len(C) - 1, arc[-1] + dist, aj))
    if np.any(np.diff(aj) <= 0):
        return None
    return np.interp(A, aj, np.arange(len(aj)), left=None, right=None) + np.where(A < aj[0], (A - aj[0]) / (aj[1] - aj[0]), 0) \
        + np.where(A > aj[-1], (A - aj[-1]) / (aj[-1] - aj[-2]), 0)
