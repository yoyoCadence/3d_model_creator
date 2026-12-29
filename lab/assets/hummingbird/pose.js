// The skeleton of the bird and every way it can be put: a state of a few numbers in, turned joints out.
import * as K from '../../kit/index.js';
import { D, axis, inFlower } from './size.js';
import { BEAT, solve, wingAt } from './flight.js';
const { THREE, RAD, clamp, lerp, smooth } = K, { sin, cos, max, min, PI } = Math, W = D.wing, Q = () => new THREE.Quaternion(), E = (x, y, z, o = 'XYZ') => Q().setFromEuler(new THREE.Euler(x * RAD, y * RAD, z * RAD, o));
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), turn = (a, d) => Q().setFromAxisAngle(a, d * RAD);
export const BEAT_FEED = solve(-22);                                                                  // at the flower the wings are carried further back, clear of the petals

// The way of the tongue, in the frame of the head: from the tip in the bill back to the throat, around behind the skull and over it to the forehead
const LINE = D.bill, tipX = LINE.base[0] - LINE.length + 0.5;
const ROAD = (() => { const p = K.even(K.spline([[tipX, 1.86], [-41, 1.86], [-35, 1.84], [-30.5, 1.7], [-27.4, 0.75], [-24.6, -0.7], [-22, -0.75], [-20.1, 0.7], [-19.35, 3.1], [-20.1, 5.6], [-22, 7.05], [-24.6, 7.15], [-27.2, 5.9], [-28.6, 4.7]]).points(400), 300), L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return { p, L, all: L.at(-1) }; })();
export const ROPE = ROAD.all;                                                                        // tongue and horns together, mm
/** Point and heading (degrees, 0 = lying along the bill) of the tongue's way, s mm behind the tip; before the tip it runs straight on. */
export function road(s) { const { p, L, all } = ROAD; if (s <= 0) return [p[0][0] + s, p[0][1], 0]; const x = min(s / all, 1) * (p.length - 1), i = min(p.length - 2, Math.floor(x)), t = x - i, a = p[max(0, i - 2)], b = p[min(p.length - 1, i + 3)]; return [lerp(p[i][0], p[i + 1][0], t), lerp(p[i][1], p[i + 1][1], t), Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD]; }
export const LINKS = [14, ...K.range(13, (i) => 17 + (ROPE - 17) * i / 12)];                        // one stiff piece in the bill, then short ones
/** Which links carry a point q mm behind the tip. */
export const links = (q) => { if (q <= LINKS[0]) return [['Tongue', 1]]; let i = 0; while (i < LINKS.length - 2 && q > LINKS[i + 1]) i++; const t = clamp((q - LINKS[i]) / (LINKS[i + 1] - LINKS[i])), n = (k) => (k ? `Horn${k}` : 'Tongue'); return [[n(i), 1 - t], [n(i + 1), t]].filter(([, w]) => w > 1e-4); };

/** Joints: name, parent, place in the bird frame. Wings are given for the left side and mirrored. */
export const JOINTS = (() => {
  const N = D.neck, B = D.bill, S = D.shoulder, L = [['Bird', null, [0, 0, 0]], ['Neck', 'Bird', [...N.base, 0]], ['Nape', 'Neck', [...N.mid, 0]], ['Head', 'Nape', [...N.head, 0]], ['Jaw', 'Head', [B.base[0] + 3, B.base[1] - 0.4, 0]], ['Tail', 'Bird', [...D.tail.root, 0]]];
  LINKS.forEach((q, i) => { const [x, y] = road(q); L.push([i ? `Horn${i}` : 'Tongue', 'Head', [x, y, 0]]); });
  for (const s of [1, -1]) { const [x, y] = road(D.tongue.fork); L.push([s > 0 ? 'ForkL' : 'ForkR', 'Tongue', [x, y, 0]]); }
  L.push(['Cover', 'Bird', [0, 0, 0]], ['NeckC', 'Cover', [...N.base, 0]], ['NapeC', 'NeckC', [...N.mid, 0]], ['HeadC', 'NapeC', [...N.head, 0]], ['PecL', 'Bird', [-3, -3, 3]], ['PecR', 'Bird', [-3, -3, -3]], ['SupL', 'Bird', [-3, -3, 1]], ['SupR', 'Bird', [-3, -3, -1]], ['Veil', 'Bird', [S[0], S[1], 0]]);
  for (const s of [1, -1]) {
    const t = s > 0 ? 'L' : 'R', p = ([r, c], h = 0) => [S[0] + c, S[1] + h, s * (S[2] + r)];
    L.push([`Arm${t}`, 'Bird', p([0, 0])], [`Fore${t}`, `Arm${t}`, p(W.elbow)], [`Hand${t}`, `Fore${t}`, p(W.wrist)]);
    L.push([`Scap${t}`, `Arm${t}`, p([0, 0])]); if (s > 0) L.push(['ForeC', 'ForeL', p(W.elbow)], ['HandC', 'HandL', p(W.wrist)]);
    W.primaries.forEach((q, i) => L.push([`P${10 - i}${t}`, `Hand${t}`, p(q)])); W.secondaries.forEach((q, i) => L.push([`S${i + 1}${t}`, `Fore${t}`, p(q)]));
    D.tail.feathers.forEach((_, i) => L.push([`T${i + 1}${t}`, 'Tail', [D.tail.root[0], D.tail.root[1], s * (0.25 + i * 0.42)]]));
    const h = D.leg.hip; L.push([`Leg${t}`, 'Bird', [h[0], h[1], s * h[2]]], [`Foot${t}`, `Leg${t}`, [h[0], h[1] - D.leg.shank, s * h[2]]]);
  }
  return L;
})();
export const isLeft = (name) => name.endsWith('L');

export class Rig {
  constructor(base = null) {
    this.base = base; this.at = {}; this.bones = {}; this.order = []; for (const [name, parent, p] of JOINTS) { const b = new THREE.Bone(); b.name = name; this.at[name] = p; this.bones[name] = b; this.order.push(b); const q = parent ? this.at[parent] : [0, 0, 0]; b.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); b.userData.home = b.position.toArray(); if (parent) this.bones[parent].add(b); }
    this.index = Object.fromEntries(JOINTS.map(([n], i) => [n, i])); this.root = this.bones.Bird;
    this.skeleton = new THREE.Skeleton(this.order, JOINTS.map(([, , p]) => new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2])));
  }
  /** One mesh out of many pieces [{ g, w }]: w is a joint's name or a function point => [[joint, weight], …]. The pieces stand where they are in the bird frame. */
  coat(material, pieces, name = '') {
    const list = pieces.filter((p) => p?.g), g = K.merge(...list.map((p) => p.g)), n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), P = g.attributes.position; let k = 0;
    for (const { g: one, w } of list) for (let j = 0, m = one.attributes.position.count; j < m; j++, k++) { const f = typeof w === 'string' ? [[w, 1]] : typeof w === 'function' ? w([P.getX(k), P.getY(k), P.getZ(k)]) : w; f.slice(0, 4).forEach(([b, v], i) => { si[k * 4 + i] = this.index[b]; sw[k * 4 + i] = v; }); }
    if (k !== n) throw new Error(`${name}: ${n} points, ${k} marks`);
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    const o = new THREE.SkinnedMesh(g, material); o.name = name; o.frustumCulled = false; o.bindMode = 'detached'; o.bind(this.skeleton, new THREE.Matrix4());
    if (this.base) { const up = o.updateMatrixWorld; o.updateMatrixWorld = (f) => { up.call(o, f); o.bindMatrixInverse.copy(this.base.matrixWorld).invert(); }; }      // the exploded view moves the coat, not the joints: only what lies above the joints is taken out
    return o;
  }
  /** Where a point of the bird frame, fixed to a joint, is now. */
  point(joint, p) { const b = this.bones[joint], o = this.at[joint]; this.root.updateWorldMatrix(true, true); const v = b.localToWorld(new THREE.Vector3(p[0] - o[0], p[1] - o[1], p[2] - o[2])); return this.base ? this.base.worldToLocal(v) : v; }
}
/** Weights along the neck; the half that can be taken off has joints of its own. */
export const cover = (p) => spine(p).map(([n, w]) => [n === 'Bird' ? 'Cover' : n + 'C', w]);
export const spine = ([x]) => { const N = D.neck, a = smooth(N.base[0] + 3, N.base[0] - 3, x), b = smooth(N.mid[0] + 2.4, N.mid[0] - 2.4, x), c = smooth(N.head[0] + 2.2, N.head[0] - 2.2, x); return [['Bird', 1 - a], ['Neck', a - b], ['Nape', b - c], ['Head', c]].filter(([, w]) => w > 1e-4); };

// angles in the flat wing, from "straight out" towards the tail: spread (as drawn) and folded
const ang = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD, A1 = ang([0, 0], W.elbow), A2 = ang(W.elbow, W.wrist), A3 = ang(W.wrist, W.finger), FA = [58, -48, 88];   // folded: upper arm back, forearm forward, hand back
const PA = W.primaries.map((q) => ang(q, q.slice(2))), SA = W.secondaries.map((q) => ang(q, q.slice(2)));
const SPREAD = D.tail.feathers.map((f) => f[1]);
/** The state at rest: hovering, waiting in front of the flower. */
export const still = () => ({ at: [0, 0, 0], yaw: 0, roll: 0, pitch: D.hover.pitch, bill: D.hover.bill, look: 0, nod: 0, tilt: 0, u: D.hover.start, K: BEAT, fold: [0, 0], blur: 0, tail: 0.5, lift: 0, tongue: 0, fork: 0, gape: 0, leg: 0, off: 0, bare: 0 });

const mirror = (q) => Q().set(-q.x, -q.y, q.z, q.w);
export function apply(rig, S) {
  const b = rig.bones, home = (n, dx = 0, dy = 0, dz = 0) => { const h = b[n].userData.home; b[n].position.set(h[0] + dx, h[1] + dy, h[2] + dz); };
  const course = turn(Y, S.yaw).multiply(turn(X, S.roll)), body = course.clone().multiply(turn(Z, -S.pitch)); b.Bird.position.set(...S.at); b.Bird.quaternion.copy(body);
  const bend = S.pitch - S.bill, w = D.hover.bend; ['Neck', 'Nape', 'Head'].forEach((n, i) => { const part = w[i]; b[n].quaternion.copy(turn(Y, S.look * [0.25, 0.3, 0.45][i]).multiply(turn(Z, bend * part + (i === 2 ? -S.nod : 0))).multiply(turn(X, i === 2 ? S.tilt : 0))); });
  b.Jaw.rotation.z = S.gape * 7 * RAD; const reach = D.tongue.reach * S.tongue, home0 = rig.at.Head;
  LINKS.forEach((q, i) => { const [x, y, a] = road(q - reach), j = b[i ? `Horn${i}` : 'Tongue']; j.position.set(x - home0[0], y - home0[1], 0); j.rotation.z = (a - road(q)[2]) * RAD; });
  for (const [t, s] of [['L', 1], ['R', -1]]) { b[`Fork${t}`].rotation.set(0, s * S.fork * 9 * RAD, 0); }
  b.Tail.rotation.z = S.lift * RAD;
  for (const n of ['Neck', 'Nape', 'Head']) b[n + 'C'].quaternion.copy(b[n].quaternion);
  const q = wingAt(((S.u % 1) + 1) % 1, S.K), free = body.clone().invert().multiply(course), twist = 1 - q.back * 2, drive = sin(2 * PI * S.u) * (1 - S.fold[0]);
  const away = free.clone().multiply(turn(Y, 0)); b.Cover.position.copy(new THREE.Vector3(26, -52, 30).applyQuaternion(away).multiplyScalar(smooth(0, 1, S.off))); b.PecL.position.copy(new THREE.Vector3(...rig.at.PecL)).add(new THREE.Vector3(-14, -58, 30).applyQuaternion(away).multiplyScalar(smooth(0, 1, S.bare)));
  for (const t of 'LR') { b[`Pec${t}`].scale.set(1 - 0.03 * drive, 1 + 0.03 * drive, 1 + 0.05 * drive); b[`Sup${t}`].scale.set(1 + 0.03 * drive, 1 - 0.04 * drive, 1 - 0.08 * drive); }
  const veil = S.blur ? 1 : 0.0001; b.Veil.scale.setScalar(veil); b.Veil.quaternion.copy(free).multiply(turn(Z, S.K.lean)).multiply(turn(Y, 0)); for (const t of 'LR') b[`Arm${t}`].scale.setScalar(S.blur ? 0.0001 : 1);
  for (const n of ['ForeC', 'HandC', 'ScapL']) b[n].scale.setScalar(1 - 0.999 * smooth(0.1, 0.6, S.off));
  for (const s of [0, 1]) {
    const t = 'LR'[s], f = S.fold[s], side = s ? mirror : (x) => x, P = q.pitch;
    // spread: stroke plane, swing, rise, then most of the pitch at the shoulder and the rest along the arm
    const fly = turn(Z, S.K.lean).multiply(turn(Y, -q.swing)).multiply(turn(X, -q.rise)).multiply(turn(Z, -P * 0.7)), rest = turn(Y, 6).multiply(turn(X, 82)).multiply(turn(Y, 3)), m = s ? mirror(fly) : fly, local = free.clone().multiply(m);
    b[`Arm${t}`].quaternion.copy(local.slerp(side(rest), smooth(0, 1, f))); home(`Arm${t}`, 0.6 * f, -0.2 * f, (s ? -1 : 1) * 2.2 * f);
    const e = smooth(0, 0.85, f), flat = (a, z = 0) => side(turn(Y, a).multiply(turn(Z, z)));
    const a1 = (FA[0] - A1) * e, a2 = (FA[1] - A2) * e, a3 = (FA[2] - A3) * e;
    b[`Arm${t}`].quaternion.multiply(flat(a1)); b[`Fore${t}`].quaternion.copy(flat(a2 - a1, -P * 0.15 * (1 - f))); b[`Hand${t}`].quaternion.copy(flat(a3 - a2, -P * 0.15 * (1 - f)));
    b[`Scap${t}`].quaternion.copy(flat(-14 * e - a1)); W.primaries.forEach((_, i) => { const to = FA[2] + (i - 3) * 0.55, out = (9 - i) / 9, a = (to - PA[i]) * e - max(0, -q.swing - 12) * (1 - out) ** 2 * 0.3 * (1 - f); b[`P${10 - i}${t}`].quaternion.copy(side(turn(Y, a - a3).multiply(turn(X, -5 * out * out * twist * (1 - f))).multiply(turn(Z, (6 * out * twist + 2.5) * (1 - f))))); });
    W.secondaries.forEach((_, i) => { const to = 80 + i * 2, a = (to - SA[i]) * e - max(0, -q.swing - 12) * lerp(0.58, 0.84, i / 5) * (1 - f);   /* swung back, the inner feathers slide under the outer ones instead of reaching across the back */ b[`S${i + 1}${t}`].quaternion.copy(side(turn(Y, a - a2).multiply(turn(Z, 2.5 * (1 - f))))); });
    SPREAD.forEach((a, i) => { const open = lerp(0.22, 1.9, S.tail); b[`T${i + 1}${t}`].quaternion.copy(side(turn(Y, -a * (open - 1)))); });
    b[`Leg${t}`].rotation.z = lerp(-56, S.pitch, S.leg) * RAD; b[`Foot${t}`].rotation.z = lerp(26, 0, S.leg) * RAD;
  }
  return rig;
}
/** Bird origin for a wished place of the bill's tip. */
export function placeTip(rig, S, tip) { S.at = [0, 0, 0]; apply(rig, S); const p = rig.point('Head', [D.bill.base[0] - D.bill.length, D.bill.base[1], 0]); S.at = [tip[0] - p.x, tip[1] - p.y, tip[2] - p.z]; return S; }
/** Tip of the bill, d outside the flower's mouth (negative: inside). */
export const before = (d) => inFlower(D.flower.corolla + d, -1.2);
export { axis };
