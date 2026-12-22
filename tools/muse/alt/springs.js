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
let model,clips=[],mixer,springs,action,root,rise=0
window.boot=async(url,scale=1)=>{const g=await new GLTFLoader().loadAsync(url);model=g.scene;clips=g.animations
 model.traverse(o=>{if(!o.isMesh)return;const map=o.material.map||null;if(map)map.colorSpace=T.SRGBColorSpace
  o.material=new T.MeshBasicMaterial({vertexColors:!!o.geometry.attributes.color,map});o.frustumCulled=false})
 root=new T.Group();root.add(model);model.scale.setScalar(scale);root.updateMatrixWorld(true)
 for(const n in MOVES)if(!clips.some(c=>c.name===n))clips.push(move(n))
 mixer=new T.AnimationMixer(model);springs=new SpringBones(model)
 return springs.joints.map(j=>j.bone.name)}
// The GLBs carry Idle, Walk and Wave only. The game adds its own clips (blender/build_character.py: run_keys, jump_keys);
// their turns about the sideways axis are repeated here, so that the legs can be tested against the skirt.
const D=Math.PI/180,{sin,cos,max,abs}=Math
const run=p=>{const s=sin(p),c=cos(p);return{'thigh.L':-15-40*s,'thigh.R':-15+40*s,'shin.L':25+70*max(0,c),'shin.R':25+70*max(0,-c),
 'upper_arm.L':38*s,'upper_arm.R':-38*s,'forearm.L':-75,'forearm.R':-75,spine:12,chest:6,head:-12,up:.06*abs(c)-.05}}
const leap=[[1,0,0,0,0,0,0,0],[9,-.22,-55,95,-35,22,45,-20],[13,.1,-5,5,20,-5,-120,-10],[19,.55,-55,95,0,8,-140,-30],[26,.05,-15,20,10,0,-40,-20],
 [30,-.18,-50,85,-30,18,20,-25],[40,0,0,0,0,0,0,0]].map(([f,up,t,s,ft,sp,a,e])=>[f,{up,'thigh.L':t,'thigh.R':t,'shin.L':s,'shin.R':s,'foot.L':ft,'foot.R':ft,
 spine:sp,head:-.6*sp,'upper_arm.L':a,'upper_arm.R':a,'forearm.L':e,'forearm.R':e}])
const MOVES={Run:[...Array(9)].map((_,i)=>[1+2*i,run(Math.PI*i/4)]),Jump:leap}
function move(name){const keys=MOVES[name],bone=n=>model.getObjectByName(T.PropertyBinding.sanitizeNodeName(n)),tracks=[]
 const t=keys.map(k=>k[0]/24),Q=()=>new T.Quaternion(),q0=root.getWorldQuaternion(Q()).invert(),hips=bone('hips')
 const at=n=>bone(n).getWorldPosition(new T.Vector3()),leg=(at('thigh.L').distanceTo(at('shin.L'))+at('shin.L').distanceTo(at('foot.L')))/model.scale.x
 for(const n of Object.keys(keys[0][1])){if(n==='up')continue
  const b=bone(n),w=q0.clone().multiply(b.getWorldQuaternion(Q())),l=b.quaternion.clone(),v=[]
  for(const[,k]of keys)v.push(...l.clone().multiply(w.clone().invert()).multiply(Q().setFromAxisAngle(new T.Vector3(1,0,0),(k[n]||0)*D)).multiply(w).toArray())
  tracks.push(new T.QuaternionKeyframeTrack(b.name+'.quaternion',t,v))}
 const u=new T.Vector3(0,1,0).applyQuaternion(q0.clone().multiply(hips.parent.getWorldQuaternion(Q())).invert())
 tracks.push(new T.VectorKeyframeTrack('hips.position',t,keys.flatMap(([,k])=>hips.position.clone().addScaledVector(u,k.up*leg).toArray())))
 return new T.AnimationClip(name,-1,tracks)}
window.play=name=>{const c=clips.find(c=>c.name===name);if(!c)throw new Error('no clip '+name)
 const a=mixer.clipAction(c);if(action&&action!==a){a.reset().play();action.crossFadeTo(a,.2,false)}else a.play();action=a}
// step(seconds, {yaw: deg/s, vx: units/s along the facing, vy: units/s up at the start (gravity 22, as in the game), springs: bool}) at 60 fps, like the game loop
window.step=(sec,o={})=>{const dt=1/60;if(o.vy)rise=o.vy;for(let i=0;i<Math.round(sec*60);i++){
  if(o.yaw)root.rotation.y+=o.yaw*Math.PI/180*dt
  if(o.vx){root.position.x+=Math.sin(root.rotation.y)*o.vx*dt;root.position.z+=Math.cos(root.rotation.y)*o.vx*dt}
  if(rise){root.position.y+=rise*dt;rise-=22*dt;if(root.position.y<=0)root.position.y=rise=0}
  mixer.update(dt);root.updateMatrixWorld(true);if(o.springs!==false)springs.update(dt)}
 root.updateMatrixWorld(true)}
window.reset=()=>{mixer.stopAllAction();action=null;rise=0;root.position.set(0,0,0);root.rotation.set(0,0,0);mixer.setTime(0)
 root.updateMatrixWorld(true);springs.reset()}
// camera relative to the character: yaw in degrees from its front, ortho half-height h, looking at height y and at
// (x, z) in the character frame: +X its left, +Z its front (0, 0 = the centre line); up = degrees that it looks down
window.draw=(a,y,h,x=0,z=0,up=0)=>{const cam=new T.OrthographicCamera(-h*8/9,h*8/9,h,-h,.01,10)
 const p=root.position,s=model.scale.x,oy=p.y,ry=root.rotation.y;a=a*Math.PI/180+ry
 const tx=p.x+(x*Math.cos(ry)+z*Math.sin(ry))*s,tz=p.z+(z*Math.cos(ry)-x*Math.sin(ry))*s
 const e=up*Math.PI/180;cam.position.set(tx+3*Math.sin(a)*Math.cos(e),oy+y*s+3*Math.sin(e),tz+3*Math.cos(a)*Math.cos(e));cam.lookAt(tx,oy+y*s,tz);r.render(root,cam)}
// skinned positions in the character frame (root transform removed, model scale divided out)
window.dump=(name,every=1)=>{let m;const ns=[name,T.PropertyBinding.sanitizeNodeName(name)]
 model.traverse(o=>{if(o.isSkinnedMesh&&(ns.includes(o.name)||ns.includes(o.parent?.name)))m=m||o})
 const inv=root.matrixWorld.clone().invert(),v=new T.Vector3(),out=[],n=m.geometry.attributes.position.count,s=model.scale.x
 for(let i=0;i<n;i+=every){m.getVertexPosition(i,v);v.applyMatrix4(m.matrixWorld).applyMatrix4(inv).divideScalar(s);out.push(+v.x.toFixed(5),+v.y.toFixed(5),+v.z.toFixed(5))}
 return out}
// a rig bone's place in the character frame
window.where=n=>{const b=model.getObjectByName(T.PropertyBinding.sanitizeNodeName(n)),v=b.getWorldPosition(new T.Vector3())
 return v.applyMatrix4(root.matrixWorld.clone().invert()).divideScalar(model.scale.x).toArray().map(x=>+x.toFixed(4))}
window.bones=()=>{const o={};const v=new T.Vector3(),inv=root.matrixWorld.clone().invert();for(const j of springs.joints){
 j.child.getWorldPosition(v).applyMatrix4(inv).divideScalar(model.scale.x);o[j.child.name]=v.toArray().map(x=>+x.toFixed(5))}
 for(const n of['hips','thigh.L','shin.L','foot.L','thigh.R','shin.R','foot.R'])o[n]=where(n);return o}
