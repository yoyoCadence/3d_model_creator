// Plain renderer for projected-colour meshes: unlit vertex colours or baked texture (values passed through raw), same ortho camera as the v30 portrait.js
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
T.ColorManagement.enabled=false
const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
document.body.append(r.domElement);r.setSize(640,720);r.setClearColor('#d7ced0')
r.outputColorSpace=T.LinearSRGBColorSpace
let model
window.boot=async url=>{model=(await new GLTFLoader().loadAsync(url)).scene;model.traverse(o=>{if(!o.isMesh)return;const map=o.material.map||null;if(map)map.colorSpace=T.NoColorSpace;o.material=new T.MeshBasicMaterial({vertexColors:!!o.geometry.attributes.color,map})})}
window.mode=()=>{}
window.draw=(a,y,h,x=0,z=0)=>{
 const cam=new T.OrthographicCamera(-h*8/9,h*8/9,h,-h,.01,10)
 a*=Math.PI/180;cam.position.set(x+3*Math.sin(a),y,z+3*Math.cos(a));cam.lookAt(x,y,z)
 r.render(model,cam);return [r.info.render.triangles,r.info.render.calls]
}
