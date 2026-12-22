"""Small mesh helpers shared by the scripts that model single parts of the costume (sleeve.py, cuff.py)."""
import numpy as np
import trimesh


def ring_faces(n, m):
    """quads between m rings of n points"""
    i, j = np.meshgrid(np.arange(m - 1), np.arange(n), indexing='ij')
    a, b = (i * n + j).ravel(), (i * n + (j + 1) % n).ravel()
    return np.concatenate([np.stack([a, b, b + n], 1), np.stack([a, b + n, a + n], 1)])


def solid(T, thick):
    """grid of rows x points (closed around) -> thin closed solid, thick in the units of T;
    returns vertices and faces (front sheet first)"""
    m, n = T.shape[:2]
    F0 = ring_faces(n, m)
    N = np.asarray(trimesh.Trimesh(T.reshape(-1, 3), F0, process=False).vertex_normals)
    P = np.vstack([T.reshape(-1, 3), T.reshape(-1, 3) - N * thick])
    k, j = n * m, np.arange(n)
    jn, top = (j + 1) % n, (m - 1) * n
    F = np.concatenate([F0, F0[:, ::-1] + k, np.stack([j, jn + k, jn], 1), np.stack([j, j + k, jn + k], 1),
                        np.stack([top + j, top + jn, top + jn + k], 1), np.stack([top + j, top + jn + k, top + j + k], 1)])
    return P, F


def rim(F, ok):
    """longest closed boundary of the faces F through the vertices ok, as vertex numbers"""
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    k = np.sort(e, 1) @ [1 << 32, 1]
    _, i, n = np.unique(k, return_index=True, return_counts=True)
    nxt = {}
    e = e[i[n == 1]]
    for p, q in e[ok[e].all(1)]:
        nxt.setdefault(p, []).append(q)
    best = []
    while nxt:
        p0 = p = next(iter(nxt))
        loop = []
        while p in nxt:
            loop.append(p)
            q = nxt[p].pop()
            if not nxt[p]:
                del nxt[p]
            p = q
        if p == p0 and len(loop) > len(best):
            best = loop
    return np.array(best)


def zipper(a, qa, b, qb):
    """triangles between two closed loops a and b (vertex numbers) with their positions qa, qb around the axis"""
    def turned(k, q):  # anticlockwise, from the point nearest to angle 0; angles made monotone
        if (q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1]).sum() < 0:
            k, q = k[::-1], q[::-1]
        i = int(np.argmin(np.abs(np.arctan2(q[:, 1], q[:, 0]))))
        q = np.roll(q, -i, axis=0)
        g_ = np.maximum.accumulate(np.unwrap(np.arctan2(q[:, 1], q[:, 0])))
        return np.r_[np.roll(k, -i), k[i]], np.r_[g_, max(g_[0] + 2 * np.pi, g_[-1])]

    (a, ga), (b, gb) = turned(a, qa), turned(b, qb)
    i = j = 0
    F = []
    while i < len(a) - 1 or j < len(b) - 1:
        if j == len(b) - 1 or (i < len(a) - 1 and ga[i + 1] < gb[j + 1]):
            F.append([a[i], a[i + 1], b[j]])
            i += 1
        else:
            F.append([a[i], b[j + 1], b[j]])
            j += 1
    return np.array(F)


def spread(c, known, edges):
    """colours c of the vertices `known`, carried over the edges to all the others"""
    kf, acc = known.astype(float), c * known[:, None]
    while (kf == 0).any() and kf.any():
        sm, cnt = np.zeros_like(acc), np.zeros(len(kf))
        for p, q in ((0, 1), (1, 0)):
            np.add.at(sm, edges[:, p], acc[edges[:, q]] * kf[edges[:, q], None])
            np.add.at(cnt, edges[:, p], kf[edges[:, q]])
        new = (kf == 0) & (cnt > 0)
        if not new.any():
            break
        acc[new] = sm[new] / cnt[new, None]
        kf[new] = 1
    return acc
