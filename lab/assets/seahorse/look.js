// Materials of the seahorse and its patch of sea grass. No files.
import * as K from '../../kit/index.js';
const { mat, THREE } = K;
export function makeLook() {
  const bump = (kind, strength, k = 1) => K.bump(kind, { size: 256, strength, repeat: [k, k] });
  return {
    hide: mat.paint('#ffffff', { vertexColors: true, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.35, normalMap: bump('leather', 0.18, 2) }), flesh: mat.paint('#ffffff', { vertexColors: true, roughness: 0.6 }), bone: mat.paint('#f3ead2', { roughness: 0.55 }), soft: mat.paint('#ffffff', { vertexColors: true, roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.3, normalMap: bump('leather', 0.12, 2) }),
    ball: mat.paint('#e2b03c', { roughness: 0.2, clearcoat: 0.9, clearcoatRoughness: 0.08 }), iris: mat.paint('#ffffff', { vertexColors: true, roughness: 0.22, metalness: 0.25, clearcoat: 1 }), pupil: mat.paint('#06080c', { roughness: 0.06, clearcoat: 1 }),
    web: mat.paint('#ffe9ae', { transparent: true, opacity: 0.42, roughness: 0.25, side: THREE.DoubleSide, depthWrite: false, iridescence: 0.35, emissive: '#d9a03a', emissiveIntensity: 0.12 }), ray: mat.paint('#e8a12c', { roughness: 0.4 }), blur: mat.paint('#ffe6a6', { transparent: true, opacity: 0.15, roughness: 0.6, side: THREE.DoubleSide, depthWrite: false, emissive: '#ffd27a', emissiveIntensity: 0.25 }),
    leaf: mat.paint('#ffffff', { vertexColors: true, roughness: 0.55, side: THREE.DoubleSide, normalMap: bump('grain', 0.35, 2) }), stem: mat.paint('#ffffff', { vertexColors: true, roughness: 0.75, normalMap: bump('rough', 0.6) }), sand: mat.paint('#ffffff', { vertexColors: true, roughness: 0.96, normalMap: bump('rough', 1.1, 2), envMapIntensity: 0.7 }), thing: mat.paint('#ffffff', { vertexColors: true, roughness: 0.6, normalMap: bump('rough', 0.5) }),
    baby: mat.paint('#ffffff', { vertexColors: true, roughness: 0.4, transparent: true, opacity: 0.92 }), prey: mat.paint('#ff9a78', { transparent: true, opacity: 0.85, roughness: 0.3, emissive: '#ff7a50', emissiveIntensity: 0.35 }), arrow: mat.paint('#7fe3ff', { emissive: '#3fc4ee', emissiveIntensity: 0.8, roughness: 0.4 }),
  };
}
