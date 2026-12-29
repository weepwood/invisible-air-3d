// Compare the local readouts to the live solver at the exact picked point.
const pw=require(process.env.PW_PATH||'playwright-core'),path=require('node:path'),assert=require('node:assert/strict'),fs=require('node:fs')
const {pathToFileURL}=require('node:url')
const engine=process.argv[2]||'webkit'
const out='test-output/'+engine+'-probe'
fs.mkdirSync(out,{recursive:true})
;(async()=>{
 const b=await pw[engine].launch(require('./launch-options.cjs')(engine))
 const errors=[]
 try{
  for(const mobile of [false,true]){
   const p=await b.newPage({viewport:mobile?{width:390,height:844}:{width:1200,height:750},
    reducedMotion:'reduce',offline:engine!=='webkit',hasTouch:mobile})
   p.on('pageerror',e=>{errors.push(String(e));console.log(e)})
   p.on('console',c=>{if(c.type()==='error')errors.push(c.text().slice(0,400))})
   p.setDefaultTimeout(Number(process.env.UI_TIMEOUT)||(105000))
   await p.route(/^https?:/,r=>{errors.push(r.request().url());r.abort()})
   const ev=s=>p.evaluate(s)
   const ok=async s=>assert(await ev(s),s)
   const hit=require('./actions.cjs')(p,mobile)
   const idle=()=>ev('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
   const save=async name=>{await idle();await p.screenshot({path:out+'/'+(mobile?'phone-':'')+name+'.png'})}
   const verify=async()=>{
    await idle()
    const {actual,expected}=await p.evaluate(()=>{
     const {x,y,z}=air.ui.probe.pos
     const [u,v,w,t]=air.state.w.sample(x,y,z)
     const expected=[Math.hypot(u,v,w).toFixed(3),t.toFixed(1),v.toFixed(3),y.toFixed(2)]
     const actual=[...document.querySelectorAll('#probeData b')].map(e=>e.firstChild.textContent)
     return {actual,expected}
    })
    assert.deepEqual(actual,expected)
   }
   await p.goto(pathToFileURL(path.resolve(process.argv[3]||'dist/Invisible-Air-3D.html')).href+'#demo-fan')
   await p.waitForFunction(()=>window.ready)
   await save('arrival')
   if(mobile){
    await hit('#objects');await save('list');await hit('#probeEntry')
   }else{
    await hit('#probeShortcut')
   }
   await verify();await ok('air.ui.probe.name==="fan"');await save('fan')
   for(const name of ['heat','cup','fan']){
    await hit('[data-station='+name+']');await verify()
   }
   await hit('#pick');await idle();await save('picking')
   if(mobile){
    await ok('[...document.querySelectorAll("#editor>:not(.panelHead)")].every(e=>e.offsetHeight===0)')
    await ev('window.strayTaps=0;document.getElementById("editor").addEventListener("click",e=>{if(e.isTrusted||e.target.closest("[data-station]"))strayTaps++})')
   }
   const [x,y]=await p.evaluate(()=>{
    const g=air.fx.root.getObjectByName('Air currents').geometry
    const pos=g.attributes.position,t=air.camera.position.clone()
    let best=Infinity,point
    for(let i=0;i<g.drawRange.count;i+=6){
     const j=g.index.array[i]+2
     if(g.attributes.style.getY(j)<.36)continue
     t.fromBufferAttribute(pos,j)
     if(t.x<-.66||t.x>.38||t.z<0)continue
     t.project(air.camera)
     const d=Math.hypot(t.x,t.y)
     if(d<best){best=d;point=[(t.x+1)*innerWidth*.5,(1-t.y)*innerHeight*.5]}
    }
    return point
   })
   if(mobile)await p.touchscreen.tap(x,y)
   else await p.mouse.click(x,y)
   await save('snap')
   if(mobile)assert.equal(await ev('strayTaps'),0,'A canvas touch also clicked a panel control')
   await ok('air.ui.probe.name==="flow"');await verify()
   const loc=()=>ev('air.ui.probe.pos.toArray()')
   const pt=await loc()
   await hit('#step');await verify()
   assert.deepEqual(pt,await loc())
   await p.locator('input[data-key=depth]').press('Home')
   await verify()
   const start=await loc()
   await p.locator('input[data-key=depth]').press('End');await verify()
   assert.notDeepEqual(start,await loc())
   await p.locator('input[data-key=depth]').press('Home')
   await p.locator('input[data-key=depth]').press('PageUp')
   const held=await loc()
   await hit('#reset');await hit('#note button');await verify()
   assert.deepEqual(held,await loc())
   await hit('#targetProbe');await verify()
   await hit('#editor .close');await hit('#views button:nth-child(2)')
   if(!mobile){
    await p.keyboard.press('p')
    await verify()
    await p.keyboard.press('Escape')
    await p.mouse.dblclick(598,475)
    await save('double')
    await ok('air.ui.probe.name==="room"');await verify()
    await hit('#editor .close')
    await p.mouse.move(434,547)
    await p.waitForTimeout(210)
    await save('hover')
    if(await ev('matchMedia("(hover:hover) and (pointer:fine)").matches')){
     await ok('document.querySelector(".pin.aim")?.id==="pin-Fan"')
    }
   }
   await ok('air.renderer.getContext().getError()===0')
   assert.deepEqual(errors,[])
   await p.close()
   console.log('PASS',engine,mobile?'touch':'mouse','probe, readouts, trail snap, depth, fixed position, undo')
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
