"""Replace one embedded image of a GLB by the first image of another GLB (A16: try a re-baked body texture on the
finished model; the bake.py output and the model share the mesh and UV when baked from the same inputs).

Usage: python swaptex.py target.glb source.glb out.glb "A3 body"
"""
import json
import struct
import sys


def load(p):
    b = open(p, 'rb').read()
    jl = struct.unpack('<I', b[12:16])[0]
    return json.loads(b[20:20 + jl]), b[20 + jl + 8:]


def image_bytes(g, bin_, i):
    bv = g['bufferViews'][g['images'][i]['bufferView']]
    o = bv.get('byteOffset', 0)
    return bin_[o:o + bv['byteLength']], g['images'][i]['mimeType']


target, source, out, name = sys.argv[1:5]
g, bin_ = load(target)
sg, sbin = load(source)
data, mime = image_bytes(sg, sbin, 0)
idx = [i for i, im in enumerate(g['images']) if im.get('name') == name]
if len(idx) != 1:
    sys.exit(f'{name!r}: {len(idx)} images with this name in {target}')
off = len(bin_) + (-len(bin_) % 4)  # appended; the old image bytes stay unreferenced in the buffer
bin_ = bin_ + bytes(off - len(bin_)) + data
bin_ += bytes(-len(bin_) % 4)
g['bufferViews'].append(dict(buffer=0, byteOffset=off, byteLength=len(data)))
g['images'][idx[0]] = dict(name=name, bufferView=len(g['bufferViews']) - 1, mimeType=mime)
g['buffers'][0]['byteLength'] = len(bin_)
js = json.dumps(g, separators=(',', ':')).encode()
js += b' ' * (-len(js) % 4)
with open(out, 'wb') as fh:
    fh.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bin_)))
    fh.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
    fh.write(struct.pack('<II', len(bin_), 0x004E4942) + bin_)
print(out, name, mime, len(data), 'bytes')
