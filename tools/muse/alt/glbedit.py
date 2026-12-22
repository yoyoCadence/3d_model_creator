"""Read a GLB, view and append accessors, add skinned vertex-coloured meshes, write it back (used by lace.py)."""
import json
import struct

import numpy as np
import trimesh


def linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


class Glb:
    def __init__(self, path):
        raw = open(path, 'rb').read()
        n = struct.unpack('<I', raw[12:16])[0]
        self.d = json.loads(raw[20:20 + n])
        self.buf = bytearray(raw[28 + n:28 + n + struct.unpack('<I', raw[20 + n:24 + n])[0]])

    def mesh(self, name):
        return next((m for m in self.d['meshes'] if m['name'] == name), None)

    def view(self, i, mem=None):
        """strided view of an accessor, on a copy of the buffer or on mem"""
        a = self.d['accessors'][i]
        bv = self.d['bufferViews'][a['bufferView']]
        dt = np.dtype({5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']])
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        return np.lib.stride_tricks.as_strided(
            np.frombuffer(bytes(self.buf) if mem is None else mem, dt,
                          offset=bv.get('byteOffset', 0) + a.get('byteOffset', 0)),
            (a['count'], n), (bv.get('byteStride', 0) or dt.itemsize * n, dt.itemsize))

    def add(self, arr, target, bounds=False):
        self.buf.extend(bytes(-len(self.buf) % 4))
        self.d['bufferViews'].append(dict(buffer=0, byteOffset=len(self.buf), byteLength=arr.nbytes, target=target))
        self.buf.extend(arr.tobytes())
        ct = {np.dtype('<f4'): 5126, np.dtype('<u4'): 5125, np.dtype('u1'): 5121}[arr.dtype]
        acc = dict(bufferView=len(self.d['bufferViews']) - 1, componentType=ct, count=len(arr),
                   type='SCALAR' if arr.ndim == 1 else f'VEC{arr.shape[1]}')
        if bounds:
            acc['min'], acc['max'] = arr.min(0).tolist(), arr.max(0).tolist()
        self.d['accessors'].append(acc)
        return len(self.d['accessors']) - 1

    def add_mesh(self, name, P, F, C, J, W, beside):
        """skinned, unlit, vertex-coloured (sRGB in, linear out) mesh next to the node of the mesh `beside`"""
        d = self.d
        assert self.mesh(name) is None, 'the input already has ' + name
        N = np.asarray(trimesh.Trimesh(P, F, process=False).vertex_normals)
        d['materials'].append({'name': name, 'doubleSided': True, 'extensions': {'KHR_materials_unlit': {}},
                               'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0, 'roughnessFactor': 1}})
        prim = dict(attributes=dict(POSITION=self.add(P.astype('<f4'), 34962, True), NORMAL=self.add(N.astype('<f4'), 34962),
                                    COLOR_0=self.add(np.c_[linear(C), np.ones(len(P))].astype('<f4'), 34962),
                                    JOINTS_0=self.add(J.astype('u1'), 34962), WEIGHTS_0=self.add(W.astype('<f4'), 34962)),
                    indices=self.add(F.astype('<u4').ravel(), 34963), material=len(d['materials']) - 1)
        d['meshes'].append(dict(name=name, primitives=[prim]))
        bn = next(i for i, n in enumerate(d['nodes']) if 'mesh' in n and d['meshes'][n['mesh']]['name'] == beside)
        d['nodes'].append(dict(name=name, mesh=len(d['meshes']) - 1, skin=d['nodes'][bn].get('skin', 0)))
        parent = next((n for n in d['nodes'] if bn in n.get('children', [])), None)
        (parent['children'] if parent else d['scenes'][d.get('scene', 0)]['nodes']).append(len(d['nodes']) - 1)

    def save(self, path):
        self.buf.extend(bytes(-len(self.buf) % 4))
        self.d['buffers'] = [dict(byteLength=len(self.buf))]
        js = json.dumps(self.d, separators=(',', ':')).encode()
        js += b' ' * (-len(js) % 4)
        with open(path, 'wb') as fh:
            fh.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(self.buf)))
            fh.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
            fh.write(struct.pack('<II', len(self.buf), 0x004E4942) + bytes(self.buf))
