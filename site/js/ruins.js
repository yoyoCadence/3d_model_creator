// The comparison page's stage: the game's own ruins (blender/build_level.py) with their fires, without the game round them.
import { loadGLTF } from './viewer.js';
import { Flames } from './game/flames.js';

export const RUINS = 'assets/game/level/level.glb';

// once the viewer has the ruins as its scene: the four braziers, the torches, and all their fire
export async function lightRuins(viewer) {
  const [J, kit] = await Promise.all([fetch('assets/game/level/level.json').then((r) => r.json()), loadGLTF('assets/game/level/props.glb')]);
  const ground = (x, z) => {  // the height map, between its four nearest points
    const k = (J.res - 1) / J.size, at = (v) => Math.min(J.res - 1.001, Math.max(0, (v + J.size / 2) * k)), H = (i, j) => J.heightmap[j * J.res + i];
    const u = at(x), w = at(z), i = Math.floor(u), j = Math.floor(w), f = u - i, g = w - j;
    return (H(i, j) * (1 - f) + H(i + 1, j) * f) * (1 - g) + (H(i, j + 1) * (1 - f) + H(i + 1, j + 1) * f) * g;
  };
  const flames = new Flames(viewer.scene);
  for (const [x, y, z, h] of J.flames) flames.add({ x, y, z, h, ground: ground(x, z) });
  const model = kit.scene.getObjectByName('brazier');
  model.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  for (let k = 0; k < 4; k++) {
    const a = (Math.PI / 2) * k + Math.PI / 4, b = model.clone();
    b.position.set(6.2 * Math.cos(a), 0, -6.2 * Math.sin(a));
    viewer.scene.add(b);
    flames.add({ x: b.position.x, y: 1.0, z: b.position.z, h: 0.92, w: 0.46, ground: 0.06 });
  }
  viewer.ticks.push((dt) => flames.update(dt));
}
