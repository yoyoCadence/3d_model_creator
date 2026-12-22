"""Read a GLB, view and append accessors, add skinned vertex-coloured or textured meshes, write it back (used by lace.py)."""
import json
import struct

import numpy as np
import trimesh
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components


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
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
        return np.lib.stride_tricks.as_strided(
            np.frombuffer(bytes(self.buf) + bytes(-len(self.buf) % 4) if mem is None else mem, dt,
                          offset=bv.get('byteOffset', 0) + a.get('byteOffset', 0)),
            (a['count'], n), (bv.get('byteStride', 0) or dt.itemsize * n, dt.itemsize))

    def add(self, arr, target, bounds=False):
        self.buf.extend(bytes(-len(self.buf) % 4))
        self.d['bufferViews'].append(dict(buffer=0, byteOffset=len(self.buf), byteLength=arr.nbytes, **({'target': target} if target else {})))
        self.buf.extend(arr.tobytes())
        ct = {np.dtype('<f4'): 5126, np.dtype('<u4'): 5125, np.dtype('<u2'): 5123, np.dtype('u1'): 5121}[arr.dtype]
        acc = dict(bufferView=len(self.d['bufferViews']) - 1, componentType=ct, count=len(arr),
                   type='SCALAR' if arr.ndim == 1 else 'MAT4' if arr.shape[1] == 16 else f'VEC{arr.shape[1]}')
        if bounds:
            acc['min'], acc['max'] = arr.min(0).tolist(), arr.max(0).tolist()
        self.d['accessors'].append(acc)
        return len(self.d['accessors']) - 1

    def add_mesh(self, name, P, F, C, J, W, beside, uv=None, image=None, instead=None):
        """skinned, unlit, vertex-coloured (sRGB in, linear out) mesh next to the node of the mesh `beside`;
        with uv and image (JPEG bytes) textured, C None; instead = name of a mesh that it replaces (then pack())"""
        d = self.d
        assert self.mesh(name) is None, 'the input already has ' + name
        N = np.array(trimesh.Trimesh(P, F, process=False).vertex_normals)
        bad = np.linalg.norm(N, axis=1) < 0.5  # only thin faces around it, which trimesh leaves out
        if bad.any():
            n = np.zeros_like(N)
            np.add.at(n, F.ravel(), np.repeat(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), 3, axis=0))
            size = np.linalg.norm(n, axis=1, keepdims=True)
            N[bad] = np.where(size > 0, n / np.maximum(size, 1e-30), [0, 1, 0])[bad]
        d['materials'].append({'name': name, 'doubleSided': True, 'extensions': {'KHR_materials_unlit': {}},
                               'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0, 'roughnessFactor': 1}})
        prim = dict(attributes=dict(POSITION=self.add(P.astype('<f4'), 34962, True), NORMAL=self.add(N.astype('<f4'), 34962),
                                    **({} if C is None else dict(COLOR_0=self.add(np.c_[linear(C), np.ones(len(P))].astype('<f4'), 34962))),
                                    JOINTS_0=self.add(J.astype('u1'), 34962), WEIGHTS_0=self.add(W.astype('<f4'), 34962)),
                    indices=self.add(F.astype('<u4').ravel(), 34963), material=len(d['materials']) - 1)
        if image is not None:
            d['materials'][-1]['pbrMetallicRoughness']['baseColorTexture'] = dict(index=self.add_texture(name, image))
            prim['attributes']['TEXCOORD_0'] = self.add(uv.astype('<f4'), 34962)
        if instead:
            i = next(i for i, m in enumerate(d['meshes']) if m['name'] == instead)
            prim['material'] = d['meshes'][i]['primitives'][0]['material']
            d['materials'][prim['material']] = d['materials'].pop()
            d['meshes'][i] = dict(name=name, primitives=[prim])
            next(n for n in d['nodes'] if n.get('mesh') == i)['name'] = name
            return
        d['meshes'].append(dict(name=name, primitives=[prim]))
        bn = next(i for i, n in enumerate(d['nodes']) if 'mesh' in n and d['meshes'][n['mesh']]['name'] == beside)
        d['nodes'].append(dict(name=name, mesh=len(d['meshes']) - 1, skin=d['nodes'][bn].get('skin', 0)))
        parent = next((n for n in d['nodes'] if bn in n.get('children', [])), None)
        (parent['children'] if parent else d['scenes'][d.get('scene', 0)]['nodes']).append(len(d['nodes']) - 1)

    def pieces(self, name):
        """per vertex, the loose piece of the mesh it belongs to, numbered in the order of their first vertex"""
        p = self.mesh(name)['primitives'][0]
        n = self.d['accessors'][p['attributes']['POSITION']]['count']
        F = np.array(self.view(p['indices'])).reshape(-1, 3).astype(int)
        E = np.r_[F[:, [0, 1]], F[:, [1, 2]]]
        return connected_components(coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (n, n)), directed=False)[1]

    def grow(self, name, gone, add, faces):
        """drop the vertices `gone` (mask, whole pieces) of a mesh and append others: add = {attribute: rows},
        faces numbered from the old vertices on (old count = first new one); then pack()"""
        p = self.mesh(name)['primitives'][0]
        old = {k: np.array(self.view(i)) for k, i in p['attributes'].items()}
        F = np.array(self.view(p['indices'])).reshape(-1, 3).astype(np.int64)
        n, m = len(gone), len(add['POSITION'])
        keep = np.r_[np.where(~gone)[0], np.arange(n, n + m)]
        new_at = np.full(n + m, -1)
        new_at[keep] = np.arange(len(keep))
        F = new_at[np.vstack([F[~gone[F[:, 0]]], faces])]
        for k, v in old.items():
            p['attributes'][k] = self.add(np.concatenate([v, add[k].astype(v.dtype)])[keep], 34962, k == 'POSITION')
        p['indices'] = self.add(F.astype('<u4').ravel(), 34963)

    def put(self, name, attrs, F):
        """other vertices {attribute: rows} and faces for a mesh; vertices that no face uses go. Then pack(). A mesh with
        morph targets keeps its vertices in their order (rows may go, none may come)"""
        p = self.mesh(name)['primitives'][0]
        use, F = np.unique(F, return_inverse=True)
        for k, v in attrs.items():
            if k == 'NORMAL':
                size = np.linalg.norm(v, axis=1, keepdims=True)
                v = np.where(size > 0, v / np.maximum(size, 1e-30), [0, 1, 0]).astype('<f4')
            assert v.dtype.itemsize * v.shape[1] % 4 == 0, 'rows of %s are not a multiple of 4 bytes' % k
            old = self.d['accessors'][p['attributes'][k]]
            p['attributes'][k] = self.add(np.ascontiguousarray(v[use]), 34962, k == 'POSITION')
            if old.get('normalized'):
                self.d['accessors'][-1]['normalized'] = True
        for t in p.get('targets', []):
            for k, i in list(t.items()):
                v = np.array(self.view(i))
                assert len(v) == len(attrs['POSITION'])
                t[k] = self.add(np.ascontiguousarray(v[use]), 34962, k == 'POSITION')
        p['indices'] = self.add(F.astype('<u4').ravel(), 34963)

    def drop(self, name):
        """take a mesh out, with its node (if it has one) and the materials that only it used; then pack()"""
        d = self.d
        m = next(i for i, x in enumerate(d['meshes']) if x['name'] == name)
        n = next((i for i, x in enumerate(d['nodes']) if x.get('mesh') == m), len(d['nodes']))
        assert not d['nodes'][n:n + 1] or not d['nodes'][n].get('children'), name + ' has nodes below it'
        del d['meshes'][m], d['nodes'][n:n + 1]
        less = lambda i, k: i - (i > k)
        for x in d['nodes']:
            if 'mesh' in x:
                x['mesh'] = less(x['mesh'], m)
            if 'children' in x:
                x['children'] = [less(i, n) for i in x['children'] if i != n]
                if not x['children']:
                    del x['children']
        for x in d['scenes']:
            x['nodes'] = [less(i, n) for i in x['nodes'] if i != n]
        for x in d.get('skins', []):
            x['joints'] = [less(i, n) for i in x['joints']]
            if 'skeleton' in x:
                x['skeleton'] = less(x['skeleton'], n)
        for x in d.get('animations', []):
            for c in x['channels']:
                c['target']['node'] = less(c['target']['node'], n)
        prims = [p for x in d['meshes'] for p in x['primitives'] if 'material' in p]
        keep = sorted({p['material'] for p in prims})
        d['materials'] = [d['materials'][i] for i in keep]
        for p in prims:
            p['material'] = keep.index(p['material'])

    def image(self, name):
        """bytes of the base colour picture of a mesh"""
        d = self.d
        t = d['materials'][self.mesh(name)['primitives'][0]['material']]['pbrMetallicRoughness']['baseColorTexture']['index']
        bv = d['bufferViews'][d['images'][d['textures'][t]['source']]['bufferView']]
        return bytes(self.buf[bv.get('byteOffset', 0):][:bv['byteLength']])

    def add_texture(self, name, jpeg):
        """repeats around (u), clamps at the ends (v)"""
        d = self.d
        self.buf.extend(bytes(-len(self.buf) % 4))
        d['bufferViews'].append(dict(buffer=0, byteOffset=len(self.buf), byteLength=len(jpeg)))
        self.buf.extend(jpeg)
        d.setdefault('images', []).append(dict(name=name, mimeType='image/jpeg', bufferView=len(d['bufferViews']) - 1))
        d.setdefault('samplers', []).append(dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=33071))
        d.setdefault('textures', []).append(dict(sampler=len(d['samplers']) - 1, source=len(d['images']) - 1))
        return len(d['textures']) - 1

    def pack(self, textures=False):
        """drop the accessors, buffer views and bytes that nothing refers to any more; textures=True (A55): textures,
        images and samplers too, which older steps left in the file"""
        d = self.d
        if textures:
            def refs(x):  # every {'index': texture} of the materials
                for k, v in x.items():
                    if isinstance(v, dict):
                        if k.endswith('Texture'):
                            yield v
                        yield from refs(v)
            self._keep('textures', [(r, 'index') for m in d['materials'] for r in refs(m)])
            self._keep('images', [(t, 'source') for t in d['textures']])
            self._keep('samplers', [(t, 'sampler') for t in d['textures'] if 'sampler' in t])
        spots = [(o, k) for m in d['meshes'] for p in m['primitives'] for o, k in
                 [(p, 'indices')] + [(q, k) for q in [p['attributes']] + p.get('targets', []) for k in q]]
        spots += [(s, k) for a in d.get('animations', []) for s in a['samplers'] for k in ('input', 'output')]
        spots += [(s, 'inverseBindMatrices') for s in d.get('skins', []) if 'inverseBindMatrices' in s]
        spots = [(o, k) for o, k in spots if k in o]
        assert not any('sparse' in a for a in d['accessors']), 'sparse accessors'
        keep = sorted({o[k] for o, k in spots})
        new = {i: n for n, i in enumerate(keep)}
        for o, k in spots:
            o[k] = new[o[k]]
        d['accessors'] = [d['accessors'][i] for i in keep]
        views = d['accessors'] + [i for i in d.get('images', []) if 'bufferView' in i]
        order = sorted({v['bufferView'] for v in views})
        buf, moved = bytearray(), []
        for i in order:
            bv = d['bufferViews'][i]
            buf.extend(bytes(-len(buf) % 4))
            a = bv.get('byteOffset', 0)
            moved.append(dict(bv, byteOffset=len(buf)))
            buf.extend(self.buf[a:a + bv['byteLength']])
        for v in views:
            v['bufferView'] = order.index(v['bufferView'])
        d['bufferViews'], self.buf = moved, buf

    def _keep(self, kind, spots):
        """only the entries of d[kind] that spots (object, key) refer to, renumbered"""
        keep = sorted({o[k] for o, k in spots})
        for o, k in spots:
            o[k] = keep.index(o[k])
        self.d[kind] = [self.d[kind][i] for i in keep]

    def save(self, path):
        self.buf.extend(bytes(-len(self.buf) % 4))
        self.d['buffers'] = [dict(byteLength=len(self.buf))]
        js = json.dumps(self.d, separators=(',', ':')).encode()
        js += b' ' * (-len(js) % 4)
        with open(path, 'wb') as fh:
            fh.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(self.buf)))
            fh.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
            fh.write(struct.pack('<II', len(self.buf), 0x004E4942) + bytes(self.buf))
