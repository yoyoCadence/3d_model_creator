// Drawn outlines for cel-shaded and ink characters: a second pass with each mesh's inside-out hull behind it.
// Two things keep small figures clean (three's own OutlineEffect does neither):
// - a line is never thicker than `width` metres on the model, so it thins out with distance (down to about a pixel);
// - the hull stands a little behind the surface, by about its own thickness, so that pleats, trims and strands finer than
//   the line itself draw none, and silhouettes and parts that really stand off keep theirs.
// A material says how: material.userData.outlineParameters = { thickness, color: [r, g, b], width, visible: false, alpha }.
import * as THREE from 'three';

const LAYER = 7;      // what the second pass draws
const PARS = `
uniform float thickness, width, texel, behind;
void main() {
  #include <beginnormal_vertex>
  #include <morphinstance_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  float f = projectionMatrix[1][1];
  vec4 p = gl_Position;
  float t = max(min(thickness, width * f / p.w), min(texel, thickness));      // half heights of the screen
  // (transformedNormal points inward: this is the back side)
  p.xy -= normalize(transformedNormal).xy * vec2(projectionMatrix[0][0] / f, 1.0) * t * p.w;
  vec4 far = projectionMatrix * (mvPosition - vec4(0.0, 0.0, behind * t * p.w / f, 0.0));
  p.z = far.z / far.w * p.w;
  gl_Position = p;
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}`;

export class Outline {
  // thickness, color: for materials that say nothing (left out: those get no line)
  constructor(renderer, { thickness = 0, color = [0, 0, 0], width = 0.006, behind = 3.5 } = {}) {
    Object.assign(this, { renderer, enabled: true, thickness, color, width, behind });
    this.made = new WeakMap();
    this.size = new THREE.Vector2();
    this.lines = [];
  }

  _material(src) {
    let m = this.made.get(src);
    if (!m) {
      m = new THREE.ShaderMaterial({
        side: THREE.BackSide, fog: true,
        uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog,
          { thickness: { value: 0 }, width: { value: 0 }, texel: { value: 0 }, behind: { value: 0 }, tint: { value: new THREE.Color() }, alpha: { value: 1 } }]),
        vertexShader: `#include <common>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>${PARS}`,
        fragmentShader: `uniform vec3 tint; uniform float alpha;
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
void main() {
  #include <logdepthbuf_fragment>
  gl_FragColor = vec4(tint, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
      });
      this.made.set(src, m);
    }
    const o = src.userData.outlineParameters || {}, u = m.uniforms;
    u.thickness.value = o.thickness ?? this.thickness;
    u.width.value = o.width ?? this.width;
    u.behind.value = o.behind ?? this.behind;
    u.texel.value = 2.2 / Math.max(this.size.y, 1);
    u.tint.value.fromArray(o.color ?? this.color);
    u.alpha.value = o.alpha ?? src.opacity;
    m.transparent = u.alpha.value < 1;
    m.toneMapped = src.toneMapped;
    return m;
  }

  _drawn(m) {
    const o = m.userData.outlineParameters;
    return m.visible && !m.wireframe && m.depthTest && (o ? o.visible !== false && (o.thickness ?? this.thickness) > 0 : this.thickness > 0);
  }

  // The lines of solid things come right after all that is solid and before anything seen through (fire, smoke, water, clouds),
  // so that these cover them like the rest of the figure: MARK is the first see-through thing in the scene, and what three calls
  // before it draws it is the second pass. Figures that are themselves see-through (fading) get theirs at the end, over themselves.
  render(scene, camera) {
    const r = this.renderer;
    if (!this.enabled) return void r.render(scene, camera);
    r.getDrawingBufferSize(this.size);
    MARK.onBeforeRender = () => { MARK.onBeforeRender = NOTHING; this._pass(scene, camera, false); };
    scene.children.push(MARK);
    try { r.render(scene, camera); } finally { scene.children.splice(scene.children.indexOf(MARK), 1); MARK.onBeforeRender = NOTHING; }
    if (this.late) this._pass(scene, camera, true);
  }

  _pass(scene, camera, late) {
    const r = this.renderer, L = this.lines, mine = (m) => this._drawn(m) && m.transparent === late;
    if (!late) this.late = false;
    scene.traverseVisible((o) => {
      if (o.isLight) o.layers.enable(LAYER);            // (the same lights in both passes: no shader is looked up again)
      if (!o.isMesh || !o.geometry.attributes.normal) return;
      const many = Array.isArray(o.material), all = many ? o.material : [o.material];
      if (!late && !this.late) this.late = all.some((m) => m.transparent && this._drawn(m));
      if (!all.some(mine)) return;
      L.push([o, o.material]);
      o.layers.enable(LAYER);
      o.material = many ? all.map((m) => (mine(m) ? this._material(m) : HIDDEN)) : this._material(o.material);
    });
    if (L.length) {
      const was = [r.autoClear, r.shadowMap.enabled, scene.background, scene.matrixWorldAutoUpdate, camera.layers.mask];
      r.autoClear = r.shadowMap.enabled = scene.matrixWorldAutoUpdate = false;
      scene.background = null;
      camera.layers.set(LAYER);
      r.render(scene, camera);
      [r.autoClear, r.shadowMap.enabled, scene.background, scene.matrixWorldAutoUpdate, camera.layers.mask] = was;
    }
    for (const [o, m] of L) { o.material = m; o.layers.disable(LAYER); }
    L.length = 0;
  }
}

const NOTHING = () => {};
const HIDDEN = new THREE.MeshBasicMaterial({ visible: false });
const MARK = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)),
  new THREE.MeshBasicMaterial({ transparent: true, colorWrite: false, depthWrite: false, depthTest: false }));
Object.assign(MARK, { renderOrder: -1e9, frustumCulled: false, matrixAutoUpdate: false });
