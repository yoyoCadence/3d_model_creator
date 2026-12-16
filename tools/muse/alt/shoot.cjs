// node shoot.cjs <glb> <outdir> <bundle.js> key=yaw,y,h[,x,z][@Clip:seconds] ...  (@ needs a bundle with pose(), e.g. plain.js)
const {chromium}=require('playwright')
const fs=require('fs');
;(async()=>{const [glb,out,bundle,...keys]=process.argv.slice(2)
fs.mkdirSync(out,{recursive:true})
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const page=await b.newPage({viewport:{width:640,height:720}})
const errors=[];page.on('pageerror',e=>errors.push(String(e)))
await page.route('**/*',route=>{const u=route.request().url()
 if(u.endsWith('/'))return route.fulfill({contentType:'text/html',body:'<style>body{margin:0;background:#cbc4c6}</style><body><script src="b.js"></script>'})
 if(u.endsWith('.js'))return route.fulfill({path:bundle,contentType:'text/javascript'})
 return route.fulfill({path:glb,contentType:'model/gltf-binary'})})
await page.goto('http://local.test/')
await page.evaluate(()=>boot('/asset.glb'))
await page.evaluate(()=>window.mode(4,-.58))
for(const kv of keys){const [k,spec]=kv.split('=');const [v,anim]=spec.split('@');const args=v.split(',').map(Number)
 if(anim){const [clip,t]=anim.split(':');await page.evaluate(([c,t])=>pose(c,t),[clip,Number(t)])}
 await page.evaluate(a=>draw(...a),args);await page.screenshot({path:`${out}/${k}.png`})}
await b.close();if(errors.length){console.error(errors);process.exit(1)}})()
