// node springcheck.cjs <glb> <outdir> <springs.bundle.js> <scenario.json> [extra,meshes]
// (extra meshes, comma-separated, are added to every dump, e.g. "A15 tail clumps")
// Runs a motion script through the game's SpringBones (springs.js) and writes shots and vertex dumps.
// scenario: {"scale": 1, "sharp": 1 (pictures this many times as large), "script": [{"reset": true}, {"play": "Walk"}, {"step": 2, "yaw": 0, "vx": 0, "springs": true},
//            {"shot": "name", "yaw": 0, "y": 0.5, "h": 0.55, "x": 0, "z": 0, "up": 0}, {"dump": "name", "meshes": ["A1 hair"]}, {"bones": "name"}]}
const {chromium}=require('playwright')
const fs=require('fs')
;(async()=>{const [glb,out,bundle,scen,extra]=process.argv.slice(2)
const S=JSON.parse(fs.readFileSync(scen,'utf8'))
fs.mkdirSync(out,{recursive:true})
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const page=await b.newPage({viewport:{width:640,height:720},deviceScaleFactor:S.sharp||1})
const errors=[];page.on('pageerror',e=>errors.push(String(e)))
await page.route('**/*',route=>{const u=route.request().url()
 if(u.endsWith('/'))return route.fulfill({contentType:'text/html',body:'<style>body{margin:0;background:#cbc4c6}</style><body><script src="b.js"></script>'})
 if(u.endsWith('.js'))return route.fulfill({path:bundle,contentType:'text/javascript'})
 return route.fulfill({path:glb,contentType:'model/gltf-binary'})})
await page.goto('http://local.test/')
const chains=await page.evaluate(s=>boot('/asset.glb',s),S.scale||1)
const res={chains,dumps:{},bones:{}}
for(const a of S.script){
 if(a.reset)await page.evaluate(()=>reset())
 if(a.play)await page.evaluate(c=>play(c),a.play)
 if(a.step)await page.evaluate(a=>step(a.step,a),a)
 if(a.shot){await page.evaluate(a=>draw(a.yaw||0,a.y??.5,a.h??.55,a.x||0,a.z||0,a.up||0),a);await page.screenshot({path:`${out}/${a.shot}.png`})}
 if(a.dump){res.dumps[a.dump]={};for(const m of a.meshes.concat(extra?extra.split(','):[]))res.dumps[a.dump][m]=await page.evaluate(([m,e])=>dump(m,e),[m,a.every||1])}
 if(a.bones)res.bones[a.bones]=await page.evaluate(()=>bones())}
fs.writeFileSync(`${out}/springcheck.json`,JSON.stringify(res))
await b.close();if(errors.length){console.error(errors);process.exit(1)}
console.log('springs',chains.length,'joints;',Object.keys(res.dumps).length,'dumps')})()
