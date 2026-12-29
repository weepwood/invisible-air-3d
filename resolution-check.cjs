// Regression coverage for playback resolution. Change animation timestamps
// deterministically. WebGL, projection, screenshots and hit testing are real.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {pathToFileURL}=require('node:url')
const pw=require(process.env.PW_PATH||'playwright-core')
const engine=process.argv[2]||'webkit'
;(async()=>{
 const {displayPixelRatio}=await import('./src/resolution.js')
 assert.equal(displayPixelRatio(1440,1),1)
 assert.equal(displayPixelRatio(320,1),1)
 assert.equal(displayPixelRatio(1440,2),2050/1440)
 assert.equal(displayPixelRatio(900,2),1.55)
 console.log('PASS',engine,'original pixel ratio and high-density display limits')
 const b=await pw[engine].launch(require('./launch-options.cjs')(engine)),errors=[]
 const out='test-output/'+engine+'-resolution'
 fs.mkdirSync(out,{recursive:true})
 try{
  const p=await b.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1,hasTouch:true,offline:engine!=='webkit',reducedMotion:'reduce'})
  p.setDefaultTimeout(Number(process.env.UI_TIMEOUT)||(60000))
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,180))})
  await p.route(/^https?:/,r=>{errors.push(r.request().url());r.abort()})
  await p.addInitScript(()=>{
   const raf=window.requestAnimationFrame.bind(window)
   let previous=-1,now=4000
   window.delaySteps=0
   window.requestAnimationFrame=fn=>raf(t=>{
    if(t!==previous){
     previous=t
     if(window.delaySteps>0){now+=85;window.delaySteps--}
    }
    fn(now)
   })
  })
  await p.goto(pathToFileURL(path.resolve(process.argv[3]||'dist/Invisible-Air-3D.html')).href+'#demo-sweep')
  await p.waitForFunction(()=>window.ready)
  const ev=s=>p.evaluate(s)
  const idle=()=>ev('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
  const hit=require('./actions.cjs')(p,true),tap=async s=>{await hit(s);await idle()}
  const ok=async s=>assert(await ev(s),s)
  const slow=async()=>{await ev('window.delaySteps=58');await p.waitForFunction(()=>window.delaySteps===0);await idle()}
  const dimensions=()=>ev('(()=>{let c=air.renderer.domElement;return [c.width,c.height,c.clientWidth,c.clientHeight]})()')
  const record=()=>ev('(()=>{const w=air.state.w;return [w.tick,w.count,w.seed,w.yaw,w.thermal.motor.temp,w.dust[120].x,w.dust[103].distance]})()')
  const full=[1440,900,1440,900]
  await ev(`window.sizes=[];const draw=air.renderer.render.bind(air.renderer)
   air.renderer.render=(o,c,...args)=>{
    if(c===air.camera){
     const r=air.renderer,t=r.getRenderTarget()
     sizes.push([r.domElement.width,r.domElement.height,t?.width||r.domElement.width,t?.height||r.domElement.height])
    }
    return draw(o,c,...args)
   }`)
  assert.deepEqual(await dimensions(),full)
  await tap('#play');await slow()
  assert.deepEqual(await dimensions(),full)
  const first=await record()
  await tap('#pin-Fan')
  await ok('document.querySelector("[data-key=sweep][data-val=\'90\']").classList.contains("active")')
  await tap('#editor .close')
  await tap('#tune');await ok('document.getElementById("scaleValue").textContent==="100%"')
  await p.screenshot({path:out+'/full-size.png'})
  const receive=p.waitForEvent('download')
  await tap('#snap')
  const file=await receive
  const dest=out+'/still.png';await file.saveAs(dest)
  const png=fs.readFileSync(dest)
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],full.slice(0,2))
  await idle();assert.deepEqual(await dimensions(),full)
  await tap('#autoScale')
  assert.deepEqual(await dimensions(),full)
  await ok('!air.state.autoScale&&document.getElementById("scaleValue").textContent==="100%"')
  assert.deepEqual(await record(),first)
  await tap('#editor .close')
  await tap('#reset');await tap('#note button')
  await ok('!air.state.autoScale')
  await tap('#tune');await tap('#lookReset');await tap('#editor .close')
  await ok('air.state.autoScale')
  await slow()
  assert.deepEqual(await dimensions(),full)
  await p.keyboard.press('p');await idle();await tap('[data-station=axis]')
  await ok('air.ui.probe.name==="axis"')
  const projected=await p.evaluate(()=>{
   const q=air.ui.probe.pos.clone().project(air.camera)
   const at=document.querySelector('#markPoint')
   return [at.hidden,Math.abs(parseFloat(at.style.left)-(1+q.x)*innerWidth*.5),Math.abs(parseFloat(at.style.top)-(1-q.y)*innerHeight*.5)]
  })
  console.log('probe offsets',projected)
  assert(!projected[0]&&projected[1]<1&&projected[2]<1)
  await tap('#editor .close')
  const before=await record()
  await tap('#play')
  assert.deepEqual(await record(),before)
  assert.deepEqual(await dimensions(),full)
  await ok('air.state.paused&&air.renderer.getContext().getError()===0')
  await tap('#play');await slow()
  await tap('#models')
  assert.deepEqual(await dimensions(),full)
  await tap('#closeModel')
  const frames=await ev('sizes')
  assert(frames.length>=150)
  assert(frames.every(([w,h,rw,rh])=>w===1440&&h===900&&rw>=w&&rh>=h),'No temporary undersampling')
  console.log('All',frames.length,'frames at or above the still pixel count during sustained 85 ms steps')
  await p.setViewportSize({width:390,height:844})
  await idle();await tap('#tune');await tap('#autoScale')
  await ok('!air.state.autoScale')
  await p.screenshot({path:out+'/phone.png'})
  await tap('#lookReset')
  await ok('air.state.autoScale')
  assert.deepEqual(errors,[])
  console.log('PASS',engine,'full-size rendering, CSS projection, physical state, full PNG, pause, gallery and mobile switch')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
