// Integration pass for the new entry points, the warm-up simulation,
// object cameras and undo of exactly the same paused room.
const pw=require(process.env.PW_PATH||'playwright-core')
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url')
const engine=process.argv[2]||'webkit'
;(async()=>{
 const b=await pw[engine].launch(require('./launch-options.cjs')(engine)),errors=[]
 const out='test-output/'+engine+'-tour'
 fs.mkdirSync(out,{recursive:true})
 try{
  const p=await b.newPage({viewport:{width:engine==='webkit'?1280:960,height:engine==='webkit'?800:640},reducedMotion:'reduce',hasTouch:true,offline:engine!=='webkit'})
  p.setDefaultTimeout(Number(process.env.UI_TIMEOUT)||(120000))
  p.on('pageerror',e=>{console.error(e);errors.push(e.message)})
  p.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,700));console.log(errors.at(-1))}})
  await p.route(/^https?:/,r=>{errors.push(r.request().url());r.abort()})
  const source=pathToFileURL(path.resolve(process.argv[3]||'dist/Invisible-Air-3D.html')).href
  await p.goto(source+'#demo-fan')
  await p.waitForFunction(()=>window.ready||document.getElementById('load').innerText.includes('未能'))
  const ev=s=>p.evaluate(s)
  const idle=()=>ev('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
  const click=require('./actions.cjs')(p)
  const ok=async s=>assert(await ev(s),s)
  const snap=async n=>{await idle();await p.screenshot({path:out+'/'+n+'.png'})}
  await ok('window.ready&&air.state.paused&&air.state.w.tick===54&&air.state.layers.wind&&air.state.w.fan===3')
  await p.mouse.move(480,260);await p.mouse.down();await p.mouse.move(524,275,{steps:4});await p.mouse.up()
  await ok('document.getElementById("editor").hidden')
  await click('#follow')
  await ev('for(let i=0;i<10;i++)air.advance();air.ui.sync()')
  await snap('before')
  await p.evaluate(()=>{
   const {renderer}=air
   const c=renderer.domElement
   const copy=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
   copy.canvas.width=c.width;copy.canvas.height=c.height
   window.pixels=()=>{
    copy.clearRect(0,0,c.width,c.height)
    copy.drawImage(c,0,0)
    return copy.getImageData(0,0,c.width,c.height).data
   }
   window.prior=window.pixels()
   window.checkpoint=()=>{
    const {state,camera,fx}=air
    const series=['Air currents','Selected particle path'].map(name=>{
     const g=fx.root.getObjectByName(name).geometry
     let n=0
     for(let i=0;i<g.drawRange.count;i++)n=Math.max(n,g.index.array[i]+1)
     return Array.from(g.getAttribute('position').array.subarray(0,n*3))
    })
    return [state.w.tick,state.w.count,state.tracked?.id,state.rate,state.w.fan,state.layers,state.look,
      camera.position.toArray().map(t=>t.toFixed(8)),camera.quaternion.toArray().map(t=>t.toFixed(8)),series]
   }
   window.before=JSON.stringify(checkpoint())
  })
  await click('#labs');await click('[data-example=heat]')
  await p.waitForFunction(()=>!air.state.busy)
  await ok('air.state.w.tick===72&&air.state.w.heat===100')
  await click('#note button');await idle()
  await ok('JSON.stringify(checkpoint())===window.before')
  const diff=await ev(`(()=>{const a=pixels(),b=prior;let sum=0,n=0
   for(let i=0;i<a.length;i++){const x=Math.abs(a[i]-b[i]);sum+=x;if(x>2)n++}
   return {mean:sum/a.length,changed:n/a.length}
  })()`)
  console.log('Restored pause frame',diff)
  assert(diff.mean<.2&&diff.changed<.01)
  await snap('after')
  await click('#editor .close')
  for(const [key,expected] of [['sun',0],['fan',54],['heat',72],['rug',7],['cup',14],['sweep',78],['lamp',108],['seat',106],['storage',144]]){
   await click('#labs');await click('[data-example='+key+']')
   await p.waitForFunction(()=>!air.state.busy)
   await p.keyboard.press('Escape')
   await snap('quick-'+key)
   await ok('air.state.paused&&air.state.w.tick==='+expected+'&&air.renderer.getContext().getError()===0')
   if(key==='sun')await ok('air.fx.counts.dust===681&&air.state.look.beamOnly')
   if(key==='fan')await ok('air.fx.root.getObjectByName("Air currents").visible')
   if(key==='heat')await ok('air.fx.counts.heat>0&&air.room.sash.position.y>1.9')
   if(key==='rug'||key==='fan'){
    if(key==='rug')await ok('air.fx.counts.lifted===250&&air.state.rate===.5')
    await click('#follow');await idle()
    if(key==='rug')await ok('air.state.w.liftedIds.includes(air.state.tracked.id)')
    else await ok('air.state.tracked.vx>.3')
    await ok('air.fx.root.getObjectByName("Selected particle path").visible')
    await click('#editor .close')
   }
   if(key==='sweep')await ok('air.state.w.sweep===90&&air.state.w.yaw>0&&air.state.w.thermal.motor.temp>28&&air.state.layers.wind')
   if(key==='lamp')await ok('air.state.detail==="Lamp"&&air.state.w.thermal.bulb.temp>40&&air.state.w.thermal.page.temp>24&&air.state.layers.heat')
   if(key==='seat')await ok('air.state.detail==="Chair"&&air.state.w.seated&&air.state.w.thermal.seat.temp>24&&air.state.layers.heat')
   if(key==='storage')await ok('air.state.w.thermal.desk.temp>24&&air.state.w.thermal.floor.temp>24&&air.state.layers.heat')
   if(key==='cup')await ok('air.state.detail==="Coffee"&&air.fx.counts.steam===132')
  }
  await click('#reset');await p.keyboard.press('Escape')
  for(const id of ['Fan','Coffee','Lamp','Carpet','Radiator','Curtains','Window','Chair']){
   await click('#objects');await click('[data-item='+id+']')
   await click('#locate');await idle()
   assert.equal(await ev('air.state.detail'),id)
   assert.equal(await p.locator('#locate').innerText(),'返回场景')
   await snap('near-'+id)
   await click('#locate');await idle();await ok('air.state.detail===null')
   await click('#editor .close')
  }
  const dl=p.waitForEvent('download')
  await click('#snap')
  const download=await dl
  await download.saveAs(out+'/clean.png')
  const png=fs.readFileSync(out+'/clean.png')
  assert(png.length>30000&&png.readUInt32BE(16)===p.viewportSize().width)
  if(engine==='chromium'){
   await p.setViewportSize({width:390,height:844});await idle()
   const cdp=await p.context().newCDPSession(p)
   const before=await ev('air.camera.position.toArray()')
   const send=(type,x)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x:195-x,y:414,id:0},{x:195+x,y:414,id:1}]:[]})
   await send('touchStart',25)
   for(const x of [35,45,58,70])await send('touchMove',x)
   await send('touchEnd');await idle()
   assert.notDeepEqual(await ev('air.camera.position.toArray()'),before)
   await ok('document.getElementById("editor").hidden')
   console.log('PASS pinch with no accidental object activation')
  }
  assert.deepEqual(errors,[])
  console.log('PASS',engine,'nine examples, eight near views, undo, camera and clean PNG')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
