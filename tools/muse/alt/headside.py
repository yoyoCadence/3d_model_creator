"""A49: what hangs at the sides of the head (hair bows, their ribbon tails, twin tails) goes to its true depth.

A30, A37 and A45 took the depth from the drawn side view as if the head were seen square from the side. It is turned
towards the viewer by about 20 degrees (A47), so a point x pixels beside the middle and at the column c is drawn at
shift + cos * c + sin * |x|. The twin tails, the back of the
head and the headdress are put back point by point, the bows with their ribbons as a whole by what
their knot moves. The spring chains move along; those of the twin tails get a new rest pose for the new curve.

Usage: python headside.py turnaround.png in.glb out.glb [--turn 20 --shift 54 --at 349]
"""
import argparse

import numpy as np

import refviews
from chains import settle
from glbedit import Glb

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--turn', type=float, default=20)
ap.add_argument('--shift', type=float, default=54)
ap.add_argument('--at', type=float, default=349)
args = ap.parse_args()
_, loaded = refviews.load(args.ref)
view = refviews.edges(loaded)
fv, sv = view['front'], view['side']
S, SS = fv['bot'] - fv['top'], sv['bot'] - sv['top']
g = Glb(args.src)
d = g.d
OFF = np.array([-0.0028, 0, -0.044])
body = np.array(g.view(g.mesh('A1 projected body')['primitives'][0]['attributes']['POSITION']), float) + OFF
fx = {k: refviews.feet_x(loaded, k, body) for k in ('front', 'side')}
cos, sin = np.cos(np.radians(args.turn)), np.sin(np.radians(args.turn))


def forward(X, round_=0):
    """how far (model units, +z) points of the mesh frame go; round_: no crease in the middle, over so many pixels"""
    X = X + OFF
    x = (X[:, 0] - fx['front']) * S + fv['cx'] - args.at
    c = sv['cx'] - (X[:, 2] + fx['side']) * SS
    return (c - (c - args.shift - sin * np.hypot(x, round_)) / cos) / SS


skin = d['skins'][0]
nodes, joints = d['nodes'], skin['joints']
names = [nodes[j]['name'] for j in joints]
ibm = np.array(g.view(skin['inverseBindMatrices']), float).reshape(-1, 4, 4).transpose(0, 2, 1)
bind = np.linalg.inv(ibm)
head = names.index('head')
turn, origin = bind[head][:3, :3], bind[head][:3, 3]


def positions(name):
    return np.array(g.view(g.mesh(name)['primitives'][0]['attributes']['POSITION']), float)


def write(name, X):
    p = g.mesh(name)['primitives'][0]['attributes']['POSITION']
    g.view(p, g.buf)[:] = X
    X = np.array(g.view(p))
    d['accessors'][p].update(min=X.min(0).tolist(), max=X.max(0).tolist())


# the bows: each side as a whole
bow, tails = positions('A30 bow'), positions('A28 face locks')
for side, letter in ((1, 'L'), (-1, 'R')):
    mine = np.sign(bow[:, 0] - 0.5 * (bow[:, 0].min() + bow[:, 0].max())) == side
    knot = np.median(bow[mine], 0)
    step = forward(knot[None])[0]
    bow[mine, 2] += step
    tails[np.sign(tails[:, 0]) == side, 2] += step
    for i, n in enumerate(names):
        if n.startswith('spring_hairBow' + letter):
            bind[i][2, 3] += step
            ibm[i] = np.linalg.inv(bind[i])
            if n.endswith('_0'):
                t = nodes[joints[i]]
                t['translation'] = (np.array(t['translation']) + turn.T @ [0, 0, step]).tolist()
    print('bow', letter, 'forward %.1f px' % (step * SS))
write('A30 bow', bow)
write('A28 face locks', tails)

# the back of the head and the headdress: point by point too
for name in ('A46 back hair', 'A44 headdress'):
    X = positions(name)
    move = forward(X, 14)
    X[:, 2] += move
    write(name, X)
    print('%s forward %.1f .. %.1f px' % (name, move.min() * SS, move.max() * SS))

# the head under them: only its back, which would come through
for name in ('Rounded scalp hair.001', 'Sculpted skull and jaw', 'Outer ear'):
    X = positions(name)
    c, row = sv['cx'] - (X[:, 2] + OFF[2] + fx['side']) * SS, fv['bot'] - (X[:, 1] + OFF[1]) * S
    start = 925 - 20 * np.clip((55 - row) / 15, 0, 1)  # further forward where the headdress covers it
    t = np.clip((c - start) / 25, 0, 1) * np.clip((125 - row) / 20, 0, 1)
    move = np.maximum(forward(X, 14) + 0.7 / SS, 0) * t
    X[:, 2] += move
    write(name, X)
    print('%s forward 0 .. %.1f px' % (name, move.max() * SS))

# the twin tails
X = positions('A45 tails')
move = forward(X)
X[:, 2] += move
write('A45 tails', X)
print('twin tails forward %.1f .. %.1f px' % (move.min() * SS, move.max() * SS))
for letter in 'LR':
    bones = [i for i, n in enumerate(names) if n.startswith('spring_hairTail%s_' % letter) and not n.endswith('end')]
    tip = next(n for n in nodes if n.get('name') == 'spring_hairTail%s_end' % letter)
    J = np.array([bind[i][:3, 3] for i in bones])
    J = np.vstack([J, bind[bones[-1]][:3, :3] @ np.array(tip['translation']) + J[-1]])
    J[:, 2] += forward(J)
    moves, binds = settle(J, turn, origin)
    for i, t, M in zip(bones, moves, binds):
        nodes[joints[i]]['translation'] = t
        ibm[i] = M
    tip['translation'] = moves[-1]
skin['inverseBindMatrices'] = g.add(ibm.transpose(0, 2, 1).reshape(-1, 16).astype('<f4'), None)
g.pack()
g.save(args.out)
print(args.out)
