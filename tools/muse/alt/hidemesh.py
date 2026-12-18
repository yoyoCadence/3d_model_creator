"""Copy a GLB with the nodes of the named meshes detached, so they stop rendering (evaluate.py --mirror: the
mprofile_nohair shot). The buffers are copied unchanged.

Usage: python hidemesh.py in.glb out.glb "A1 hair,A20 tail strands"
"""
import json
import struct
import sys

src, dst, names = sys.argv[1], sys.argv[2], sys.argv[3].split(',')
raw = open(src, 'rb').read()
jl = struct.unpack('<I', raw[12:16])[0]
d = json.loads(raw[20:20 + jl])
rest = raw[20 + jl:]
ids = [i for i, m in enumerate(d['meshes']) if m['name'] in names]
assert ids, 'no such mesh'
for n in d['nodes']:
    if n.get('mesh') in ids:
        del n['mesh']
        n.pop('skin', None)
j = json.dumps(d).encode()
j += b' ' * (-len(j) % 4)
out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + len(rest)) + struct.pack('<II', len(j), 0x4E4F534A) + j + rest
open(dst, 'wb').write(out)
print(dst, 'hid', len(ids), 'meshes')
