"""Rest pose of a spring chain whose settled shape is given (viewer.js SpringBones; used by bangs.py and headside.py).

The viewer lets each bone settle at normalize(stiffness * rest direction - gravity * up), the rest direction taken in the
settled frame of its parent. So the rest direction is the one from which gravity pulls the bone to where it is modelled,
and the mesh is bound to the settled frames.
"""
import numpy as np


def shortest(a, b):
    """the smallest rotation from the unit vector a to b"""
    v = np.cross(a, b)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + a @ b)


def settle(J, turn, origin, stiffness=2.4, gravity=0.5):
    """joints J (the last one is the end node) under a parent with the axes `turn` at `origin`
    -> translations of all nodes, inverse bind matrices of the bones"""
    Q, t = turn, turn.T @ (J[0] - origin)
    moves, binds = [], []
    for k in range(len(J) - 1):
        moves.append(t.tolist())
        u = J[k + 1] - J[k]
        size = np.linalg.norm(u)
        u = u / size
        lam = -gravity * u[1] + np.sqrt(stiffness ** 2 - gravity ** 2 * (1 - u[1] ** 2))
        rest = (lam * u + [0, gravity, 0]) / stiffness
        t = Q.T @ rest * size
        Q = shortest(rest, u) @ Q
        T = np.eye(4)
        T[:3, :3], T[:3, 3] = Q, J[k]
        binds.append(np.linalg.inv(T))
    return moves + [t.tolist()], binds
