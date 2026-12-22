"""Add two clips to a copy of a model: TurnL and TurnR hold the rest pose with the head turned about the vertical axis.

The turnaround's side view shows the body from the side but the head turned towards the viewer by about 20 degrees
(A47). With TurnL the render at yaw 90 can be compared with that drawing as a whole; TurnR is for the mirrored side.

Usage: python headpose.py in.glb out.glb [degrees = 20]
"""
import sys

import numpy as np
from scipy.spatial.transform import Rotation as R

from glbedit import Glb

src, dst = sys.argv[1:3]
angle = float(sys.argv[3]) if len(sys.argv) > 3 else 20.0
g = Glb(src)
d = g.d
up = {c: i for i, n in enumerate(d['nodes']) for c in n.get('children', [])}
head = next(i for i, n in enumerate(d['nodes']) if n.get('name') == 'head')
Q, i = R.identity(), up[head]
while i is not None:  # world rotation of the parent
    Q = R.from_quat(d['nodes'][i].get('rotation', [0, 0, 0, 1])) * Q
    i = up.get(i)
own = R.from_quat(d['nodes'][head]['rotation'])
time = g.add(np.array([0, 1], '<f4'), None)
d['accessors'][time].update(min=[0.0], max=[1.0])
for name, sign in (('TurnL', 1), ('TurnR', -1)):
    q = (Q.inv() * R.from_euler('y', sign * angle, degrees=True) * Q * own).as_quat()
    key = g.add(np.array([q, q], '<f4'), None)
    d['animations'].append(dict(name=name, samplers=[dict(input=time, output=key, interpolation='LINEAR')],
                                channels=[dict(sampler=0, target=dict(node=head, path='rotation'))]))
g.save(dst)
print(dst, 'head turned by', angle)
