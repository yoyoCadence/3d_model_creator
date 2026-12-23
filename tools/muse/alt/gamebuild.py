"""A56: what the game's own packer (tools/pack/pack_game.mjs) needs from an A-series model, as one GLB.

Usage: python gamebuild.py in.glb game_v21.glb out.glb [--clips Run,Jump,Hit,Pistol] [--root 0,0,0] [--atlas 4096,2048]
       [--tone 1.0,0.85] [--apart 0.0004] [--gun flintlock.json]

1. Clips and flintlock. game_v21.glb (the game file as of v21, without its meshes) has the same rig, bone for bone, so its clips are copied
   as they are, without a trip through Blender. Two things differ. The arms of the A-series hang a little further back
   (armpose.py, A18): each key of the upper arms gets that turn too, less of it the further the arm is raised, so that a
   pistol is still aimed straight. And the whole rig stands 4.4 cm back, where the drawing had it; --root puts it back
   over the feet, since the game turns and collides a body about its origin. Tracks that never leave the rest pose are
   left out. Clips that in.glb has stay.
   --gun flintlock.json (A60): the flintlock of flintlock.py takes the place of the old one, with its materials, in the
   closed right hand of handshape.py.
2. One texture. The hair and clothes have a texture each, thus a draw call each. They go into one atlas (face and eyes
   keep theirs); each piece is framed by its own edge, wrapped where it goes round the body.
3. Colours. The materials are unlit, but the game still puts every pixel through its ACES tone curve, which turns the skin
   to chalk and crushes the dark cloth. --tone exposure,brightness: each colour becomes the one that the curve turns into
   the drawn colour (times brightness, linear: the curve cannot show the lightest skin as light as it is drawn).
4. One side. Cloth has an outer and an inner sheet of its own, less than a pixel apart. Drawn from both sides, the dark
   inner sheet comes through the thinned outer one in spots; drawn from the front only, it cannot.
5. Sheets apart. Some of it (headdress, boot ruffle) has its two sheets at exactly the same points. A simplifier takes
   those for one surface folded on itself and tears it. --apart: each sheet moves that far to its own side, in heights.
The packer then thins the meshes and joins those that look alike.
"""
import argparse
import copy
import io

import numpy as np
from PIL import Image

import flintlock
from glbedit import Glb, linear

ap = argparse.ArgumentParser()
ap.add_argument('src')
ap.add_argument('game')
ap.add_argument('out')
ap.add_argument('--gun', help='flintlock.json: this flintlock instead of the one of the game file')
ap.add_argument('--clips', default='Run,Jump,Hit,Pistol')
ap.add_argument('--root', default='0,0,0')
ap.add_argument('--atlas', default='4096,2048')
ap.add_argument('--tone', default='1.0,0.85', help="'' = leave the colours")
ap.add_argument('--apart', type=float, default=0.0004)
args = ap.parse_args()
g, h = Glb(args.src), Glb(args.game)


def times(a, b):
    """quaternion product, x y z w"""
    (x, y, z, w), (p, q, r, s) = np.moveaxis(np.asarray(a, float), -1, 0), np.moveaxis(np.asarray(b, float), -1, 0)
    return np.stack([w * p + x * s + y * r - z * q, w * q - x * r + y * s + z * p, w * r + x * q - y * p + z * s, w * s - x * p - y * q - z * r], -1)


def part(q, f):
    """the rotation q done to the fraction f"""
    q = q * np.where(q[..., 3:] < 0, -1, 1)
    v = np.linalg.norm(q[..., :3], axis=-1, keepdims=True)
    a = np.arctan2(v, q[..., 3:]) * f
    return np.concatenate([q[..., :3] / np.maximum(v, 1e-12) * np.sin(a), np.cos(a)], -1)


back = lambda q: np.asarray(q) * [-1, -1, -1, 1]
REST = dict(translation=[0, 0, 0], rotation=[0, 0, 0, 1], scale=[1, 1, 1])
at = {n['name']: i for i, n in enumerate(g.d['nodes'])}
have = {a['name'] for a in g.d['animations']}
for name in args.clips.split(','):
    assert name not in have, name + ' is there already'
    clip = next(a for a in h.d['animations'] if a['name'] == name)
    new, seen = dict(name=name, channels=[], samplers=[]), {}
    for c in clip['channels']:
        node, path = h.d['nodes'][c['target']['node']], c['target']['path']
        if path == 'weights':
            continue
        s = clip['samplers'][c['sampler']]
        assert s.get('interpolation') != 'CUBICSPLINE'
        t, v = np.array(h.view(s['input'])).ravel(), np.array(h.view(s['output'])).astype(float)
        old, now = (np.array(n.get(path, REST[path]), float) for n in (node, g.d['nodes'][at[node['name']]]))
        if path == 'rotation' and np.abs(old - now).max() > 1e-4:
            raised = 2 * np.arccos(np.abs((v * old).sum(1)).clip(0, 1))
            v = times(part(np.tile(times(now, back(old)), (len(v), 1)), (1 - raised[:, None] / np.radians(75)).clip(0, 1)), v)
            print(name, node['name'], 'turned with the arms; raised up to %.0f deg' % np.degrees(raised.max()))
        same = lambda a: np.abs(a - now).max() < 2e-5
        if same(v) or path == 'rotation' and same(-v):
            continue
        if t.tobytes() not in seen:
            seen[t.tobytes()] = g.add(t.astype('<f4'), None)
            g.d['accessors'][-1].update(min=[float(t.min())], max=[float(t.max())])
        new['samplers'].append(dict(input=seen[t.tobytes()], output=g.add(v.astype('<f4'), None), interpolation=s.get('interpolation', 'LINEAR')))
        new['channels'].append(dict(sampler=len(new['samplers']) - 1, target=dict(node=at[node['name']], path=path)))
    if 'extras' in clip:
        new['extras'] = clip['extras']  # the moment that a move hits
    g.d['animations'].append(new)
    print(name, len(clip['channels']), '->', len(new['channels']), 'tracks')

gun = next(n for n in h.d['nodes'] if n['name'] == 'Flintlock')
hand = next(n for n in h.d['nodes'] if h.d['nodes'].index(gun) in n.get('children', []))
mesh = dict(name='Flintlock', primitives=[])
new = flintlock.parts(args.gun) if args.gun else {}
for p in h.mesh('Flintlock')['primitives']:
    g.d['materials'].append(copy.deepcopy(h.d['materials'][p['material']]))
    at_, F = {k: np.array(h.view(i)) for k, i in p['attributes'].items()}, np.array(h.view(p['indices'])).ravel()
    if args.gun:  # px along the hand, to the palm, down the grip -> the bone's y, x, z
        P, N, F = new[g.d['materials'][-1]['name'].split()[-1]]
        at_ = dict(POSITION=(P[:, [1, 0, 2]] / 801).astype('<f4'), NORMAL=N[:, [1, 0, 2]].astype('<f4'))
        F = F[:, ::-1].ravel()
    mesh['primitives'].append(dict(
        attributes={k: g.add(np.ascontiguousarray(v), 34962, k == 'POSITION') for k, v in at_.items()},
        indices=g.add(F.astype('<u4'), 34963), material=len(g.d['materials']) - 1))
if args.gun:
    gun = {k: v for k, v in gun.items() if k not in ('translation', 'rotation', 'scale')}
g.d['meshes'].append(mesh)
g.d['nodes'].append(dict(gun, mesh=len(g.d['meshes']) - 1))
g.d['nodes'][at[hand['name']]].setdefault('children', []).append(len(g.d['nodes']) - 1)
if args.root:
    rig = g.d['nodes'][at['Kurumi Rig']]
    print('rig from', rig.get('translation'), 'to', args.root)
    rig['translation'] = [float(v) for v in args.root.split(',')]

# --- sheets apart ---------------------------------------------------------------------------------------------------
for m in g.d['meshes']:
    for p in m['primitives']:
        if not args.apart or 'targets' in p or 'KHR_materials_unlit' not in g.d['materials'][p['material']].get('extensions', {}):
            continue
        v, n = (np.array(g.view(p['attributes'][k])).astype(float) for k in ('POSITION', 'NORMAL'))
        _, spot, count = np.unique(np.round(v * 1e6).astype(np.int64), axis=0, return_inverse=True, return_counts=True)
        spot = spot.ravel()
        # a sheet's point: another normal at the same place looks the other way. Every point along a seam moves the same way
        order = np.argsort(spot, kind='stable')
        first, move = np.r_[0, np.cumsum(count)], np.zeros_like(v)
        for k in np.nonzero(count > 1)[0]:
            i = order[first[k]:first[k + 1]]
            with_, against = (n[i] @ n[i[0]] > 0), (n[i] @ n[i[0]] < -0.5)
            if against.any():
                way = n[i[with_]].sum(0) - n[i[~with_]].sum(0)
                way /= np.linalg.norm(way)
                move[i[with_]], move[i[~with_]] = way * args.apart, -way * args.apart
        moved = np.abs(move).max(1) > 0
        if moved.sum() > 100:
            p['attributes']['POSITION'] = g.add((v + move).astype('<f4'), 34962, True)
            print(m['name'], moved.sum(), 'points of', len(v), 'in two sheets: moved apart')

# --- one texture ---------------------------------------------------------------------------------------------------------
PAD = 8


def cloth():
    """(mesh, primitive, material, image) of the parts whose texture lies within 0..1 and that no face morph moves"""
    for m in g.d['meshes']:
        for p in m['primitives']:
            mat = g.d['materials'][p['material']]
            t = mat.get('pbrMetallicRoughness', {}).get('baseColorTexture')
            if t and 'targets' not in p:
                bv = g.d['bufferViews'][g.d['images'][g.d['textures'][t['index']]['source']]['bufferView']]
                yield m, p, mat, Image.open(io.BytesIO(bytes(g.buf[bv['byteOffset']:bv['byteOffset'] + bv['byteLength']]))).convert('RGB')


def skyline(sizes, width):
    """where rectangles go: widest first, each as low as it can, on the outline of those before it; and the height"""
    line, spot = [(0, 0, width)], {}  # pieces of the outline: x, y, length
    for i in sorted(range(len(sizes)), key=lambda i: (-sizes[i][0], -sizes[i][1], i)):
        w, h = sizes[i]
        y, x = min((max(b for a, b, n in line if a < x + w and a + n > x), x) for x, _, _ in line if x + w <= width)
        spot[i] = (x, y)
        rest = [(a, b, n) for a, b, n in line if a + n <= x or a >= x + w]
        rest += [(x + w, b, a + n - x - w) for a, b, n in line if a < x + w < a + n] + [(x, y + h, w)]
        line = sorted(rest)
    return spot, max(b for _, b, _ in line)


parts = []
for m, p, mat, im in cloth():
    uv = np.array(g.view(p['attributes']['TEXCOORD_0'])).astype(float)
    assert uv.min() > -1e-4 and uv.max() < 1 + 1e-4, m['name']
    if (np.ptp(uv, axis=0) * im.size < 1).all():  # one colour (the shorts)
        c = im.getpixel(tuple((uv[0] * im.size).astype(int).clip(0, np.array(im.size) - 1)))
        im, uv = Image.new('RGB', (16, 16), c), np.full_like(uv, 0.5)
    parts.append((m, p, mat, im, uv))
W, H = (int(v) for v in args.atlas.split(','))
lo, hi = 0.05, 1.0
for _ in range(20):  # the largest scale that fits
    k = (lo + hi) / 2
    size = [(round(im.size[0] * k) + 2 * PAD, round(im.size[1] * k) + 2 * PAD) for *_, im, _ in parts]
    lo, hi = (k, hi) if max(w for w, _ in size) <= W and skyline(size, W)[1] <= H else (lo, k)
size = [(round(im.size[0] * lo) + 2 * PAD, round(im.size[1] * lo) + 2 * PAD) for *_, im, _ in parts]
spot, _ = skyline(size, W)
sheet = Image.new('RGB', (W, H), (48, 40, 46))
for i, (m, p, mat, im, uv) in enumerate(parts):
    w, h = size[i][0] - 2 * PAD, size[i][1] - 2 * PAD
    a = np.asarray(im.resize((w, h), Image.LANCZOS))
    a = np.pad(np.pad(a, ((0, 0), (PAD, PAD), (0, 0)), mode='wrap'), ((PAD, PAD), (0, 0), (0, 0)), mode='edge')
    sheet.paste(Image.fromarray(a), spot[i])
    at_px = uv * [w, h] + np.array(spot[i]) + PAD
    p['attributes']['TEXCOORD_0'] = g.add((at_px / [W, H]).astype('<f4'), 34962)
png = io.BytesIO()
sheet.save(png, 'JPEG', quality=95, subsampling=0)
tex = g.add_texture('A56 atlas', png.getvalue())
for _, _, mat, _, _ in parts:
    mat['pbrMetallicRoughness']['baseColorTexture'] = dict(index=tex)
print('%d textures in one of %d x %d, at %.2f of their size' % (len(parts), W, H, lo))

# --- colours ---------------------------------------------------------------------------------------------------------------
INTO = np.array([[0.59719, 0.35458, 0.04823], [0.07600, 0.90834, 0.01566], [0.02840, 0.13383, 0.83777]])
OUT = np.array([[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]])


def before(c):
    """the linear colour that three.js's ACESFilmicToneMapping turns into c x brightness"""
    exposure, bright = (float(v) for v in args.tone.split(','))
    y = (c * bright @ np.linalg.inv(OUT).T).clip(0, 0.98)
    A, B, C = 1 - 0.983729 * y, 0.0245786 - 0.4329510 * y, -(0.000090537 + 0.238081 * y)
    return ((-B + np.sqrt(B * B - 4 * A * C)) / (2 * A) @ np.linalg.inv(INTO).T * 0.6 / exposure).clip(0, 1)


def srgb(c):
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055)


def picture(i):
    bv = g.d['bufferViews'][g.d['images'][i]['bufferView']]
    return np.asarray(Image.open(io.BytesIO(bytes(g.buf[bv['byteOffset']:bv['byteOffset'] + bv['byteLength']]))).convert('RGB')) / 255.


if args.tone:
    g.pack(textures=True)
    unlit = [(m, p, g.d['materials'][p['material']]) for m in g.d['meshes'] for p in m['primitives']
             if 'KHR_materials_unlit' in g.d['materials'][p['material']].get('extensions', {})]
    source = lambda mat: g.d['textures'][mat['pbrMetallicRoughness']['baseColorTexture']['index']]['source'] if 'baseColorTexture' in mat['pbrMetallicRoughness'] else None
    images = {i: linear(picture(i)) for i in sorted({source(mat) for _, _, mat in unlit} - {None})}
    for m, p, mat in unlit:
        assert np.allclose(mat['pbrMetallicRoughness'].get('baseColorFactor', 1), 1)
        if 'COLOR_0' not in p['attributes']:
            continue
        acc = g.d['accessors'][p['attributes']['COLOR_0']]
        v = np.array(g.view(p['attributes']['COLOR_0']))
        full = 1 if v.dtype.kind == 'f' else np.iinfo(v.dtype).max
        c = v[:, :3] / full
        if source(mat) is None:
            c = before(c)
        else:  # colour times texture, and the texture changes too
            im = images[source(mat)]
            uv = np.array(g.view(p['attributes']['TEXCOORD_0'])) % 1
            t = im[(uv[:, 1] * len(im)).astype(int).clip(0, len(im) - 1), (uv[:, 0] * im.shape[1]).astype(int).clip(0, im.shape[1] - 1)]
            c = (before(t * c) / before(t)).clip(0, 1)
        out = v.copy()
        out[:, :3] = c if full == 1 else np.round(c * full)
        p['attributes']['COLOR_0'] = g.add(out, 34962)
        if acc.get('normalized'):
            g.d['accessors'][-1]['normalized'] = True
    for i, im in images.items():
        jpeg = io.BytesIO()
        Image.fromarray(np.round(srgb(before(im)) * 255).astype('u1')).save(jpeg, 'JPEG', quality=95, subsampling=0)
        g.buf.extend(bytes(-len(g.buf) % 4))
        g.d['bufferViews'].append(dict(buffer=0, byteOffset=len(g.buf), byteLength=len(jpeg.getvalue())))
        g.buf.extend(jpeg.getvalue())
        g.d['images'][i].update(bufferView=len(g.d['bufferViews']) - 1, mimeType='image/jpeg')
for mat in g.d['materials']:
    if 'KHR_materials_unlit' in mat.get('extensions', {}):
        mat.pop('doubleSided', None)
g.pack(textures=True)
g.save(args.out)
