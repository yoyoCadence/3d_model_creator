import * as K from '../../kit/index.js';
import sheet, { D } from './sheet.js';
import * as S from './skin.js';
const { mat, mesh, group, at, xf, merge, range, TAU } = K;
export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail });
  const shell = mat.lacquer('#d9dadb', { roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.12 }), dark = mat.plastic('#22262b'), black = mat.plastic('#101215'), rubber = mat.rubber('#2b2f35', { roughness: 0.6 });
  const mouse = new K.THREE.Group(); mouse.position.set(...D.at); m.rig.add(mouse);
  const add = (...a) => { const inner = m.part(...a); mouse.add(inner.parent); return inner; };
  m.block(xf(K.box(D.mat.w, 3, D.mat.d), { p: [0, 1.5, 0] }), xf(K.box(60, 40, 120), { p: [0, 23, -20] }));
  const two = (p, a, b) => [mesh(p.outer, a), mesh(p.inner, b)];
  const T = (z, k) => S.thetaAt(z, k);
  const wE = S.spineW, splitA = (k) => { const e = S.edgeAt(T(-1.4, k)); return Math.atan2(e[0], e[1] - 11); };
  for (const [k, name] of [[1, 'Left'], [-1, 'Right']]) {
    const inner = range(60, (i) => { const u = K.lerp(D.split.z, S.NOSE, i / 59); return S.centre(k * wE(u), u); }), t0 = Math.atan2(k * 5, 62), t1 = T(-1.4, k), low = range(80, (i) => S.edgeAt(K.lerp(t0, t1, i / 79)));
    const aE = splitA(k), aI = Math.atan2(k * wE(-5), 28), cut = range(30, (i) => S.splitAt(K.lerp(aE, aI, i / 29)));
    add(name, { zh: name, step: 'form', tech: '放樣' }, ...two(S.ringPanel(S.loopOf([inner, low, cut]), [[k * 16, 24, 44], [k * 16, 31, 12]], { rowsN: 16 }), shell, dark));
  }
  const aL = splitA(1), aR = splitA(-1), cut = range(60, (i) => S.splitAt(K.lerp(aR, aL, i / 59))), low = range(140, (i) => S.edgeAt(K.lerp(T(-1.4, 1), TAU + T(-1.4, -1), i / 139)));
  add('PalmCover', { zh: '掌蓋', step: 'form', tech: '放樣' }, ...two(S.ringPanel(S.loopOf([cut, low]), [[-9, 36, -28], [11, 36, -28]], { rowsN: 22 }), shell, dark));
  add('Base', { zh: '底', tech: '擠出' }, mesh(S.band(range(200, (i) => TAU * i / 200), [[0.7, -2], [0.7, -1.3], [0.9, -0.7], [1.3, -0.4], [2, -0.3], [4.2, -0.3], [4.2, -2], [2.4, -2]]), dark));
  m.part('Mat', { zh: '桌墊', step: 'detail', tech: '擠出' }, mesh(K.mould(K.rrect(250, 200, 10), [[-1, 0], [0, 1], [0, 2], [-1, 3]]), mat.cloth('#3c4954')));
  return m;
}
