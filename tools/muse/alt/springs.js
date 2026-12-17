// Spring-bone check for the A-series GLBs: unlit renderer plus the game's own SpringBones (site/js/viewer.js, copied
// next to this file as viewer.js before bundling). Driven by springcheck.cjs. Unlike plain.js (made for the A1 GLBs,
// whose COLOR_0 holds sRGB values), this one is colour-managed like the game and the v30 portrait renderer: the hybrid
// GLBs (A2 on) store linear COLOR_0 as glTF requires, which a raw pass-through draws too dark (A16).
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {SpringBones} from './viewer.js'
const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
document.body.append(r.domElement);r.setSize(640,720);r.setClearColor('#d7ced0')
r.outputColorSpace=T.SRGBColorSpace
let model,clips=[],mixer,springs,action,root
window.boot=async(url,scale=1)=>{const g=await new GLTFLoader().loadAsync(url);model=g.scene;clips=g.animations
 model.traverse(o=>{if(!o.isMesh)return;const map=o.material.map||null;if(map)map.colorSpace=T.SRGBColorSpace
  o.material=new T.MeshBasicMaterial({vertexColors:!!o.geometry.attributes.color,map});o.frustumCulled=false})
 root=new T.Group();root.add(model);model.scale.setScalar(scale)
 mixer=new T.AnimationMixer(model);springs=new SpringBones(model)
 return springs.joints.map(j=>j.bone.name)}
window.play=name=>{const c=clips.find(c=>c.name===name);if(!c)throw new Error('no clip '+name)
 const a=mixer.clipAction(c);if(action&&action!==a){a.reset().play();action.crossFadeTo(a,.2,false)}else a.play();action=a}
// step(seconds, {yaw: deg/s, vx: units/s along the facing, springs: bool}) at 60 fps, like the game loop
window.step=(sec,o={})=>{const dt=1/60;for(let i=0;i<Math.round(sec*60);i++){
  if(o.yaw)root.rotation.y+=o.yaw*Math.PI/180*dt
  if(o.vx){root.position.x+=Math.sin(root.rotation.y)*o.vx*dt;root.position.z+=Math.cos(root.rotation.y)*o.vx*dt}
  mixer.update(dt);root.updateMatrixWorld(true);if(o.springs!==false)springs.update(dt)}
 root.updateMatrixWorld(true)}
window.reset=()=>{mixer.stopAllAction();action=null;root.position.set(0,0,0);root.rotation.set(0,0,0);mixer.setTime(0)
 root.updateMatrixWorld(true);springs.reset()}
// camera relative to the character: yaw in degrees from its front, ortho half-height h, looking at height y and at
// (x, z) in the character frame: +X its left, +Z its front (0, 0 = the centre line)
window.draw=(a,y,h,x=0,z=0)=>{const cam=new T.OrthographicCamera(-h*8/9,h*8/9,h,-h,.01,10)
 const p=root.position,s=model.scale.x,ry=root.rotation.y;a=a*Math.PI/180+ry
 const tx=p.x+(x*Math.cos(ry)+z*Math.sin(ry))*s,tz=p.z+(z*Math.cos(ry)-x*Math.sin(ry))*s
 cam.position.set(tx+3*Math.sin(a),y*s,tz+3*Math.cos(a));cam.lookAt(tx,y*s,tz);r.render(root,cam)}
// skinned positions in the character frame (root transform removed, model scale divided out)
window.dump=(name,every=1)=>{let m;const ns=[name,T.PropertyBinding.sanitizeNodeName(name)]
 model.traverse(o=>{if(o.isSkinnedMesh&&(ns.includes(o.name)||ns.includes(o.parent?.name)))m=m||o})
 const inv=root.matrixWorld.clone().invert(),v=new T.Vector3(),out=[],n=m.geometry.attributes.position.count,s=model.scale.x
 for(let i=0;i<n;i+=every){m.getVertexPosition(i,v);v.applyMatrix4(m.matrixWorld).applyMatrix4(inv).divideScalar(s);out.push(+v.x.toFixed(5),+v.y.toFixed(5),+v.z.toFixed(5))}
 return out}
window.bones=()=>{const o={};const v=new T.Vector3(),inv=root.matrixWorld.clone().invert();for(const j of springs.joints){
 j.child.getWorldPosition(v).applyMatrix4(inv).divideScalar(model.scale.x);o[j.child.name]=v.toArray().map(x=>+x.toFixed(5))};return o}
