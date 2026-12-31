// Exercise motion with the real rAF loop. No fake clock or reduced-motion jump.
const pw=require(process.env.PW_PATH||'playwright-core'),assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const engine=process.argv[2]||'chromium',out='test-output'
 fs.mkdirSync(out,{recursive:true})
 const b=await pw[engine].launch(require('./launch-options.cjs')(engine))
 try{
  const p=await b.newPage({viewport:{width:880,height:550},reducedMotion:'no-preference',offline:engine!=='webkit'})
  const errors=[]
  p.setDefaultTimeout(Number(process.env.UI_TIMEOUT)||(120000))
  await p.route(/^https?:/,route=>route.abort('internetdisconnected'))
  p.on('pageerror',e=>errors.push(String(e)))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,600))})
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  await p.goto(pathToFileURL(path.resolve(process.argv[3]||'dist/Invisible-Air-3D.html')).href+'#view-1')
  await p.waitForFunction(()=>window.ready&&air.state.w.tick>1)
  assert(await p.isVisible('#play svg'),'initial pause icon visible during normal playback')
  const frames=async n=>p.evaluate(async n=>{
   const series=[]
   for(let i=0;i<n;i++){
    await new Promise(done=>requestAnimationFrame(done))
    const w=air.state.w,cloth=air.room.drapes[0],rot=air.room.rotor.spin
    // Track the free edge of row 15. Column 5 is on the fixed wall return.
    series.push({tick:w.tick,spin:rot.rotation.z,shade:cloth.sun,cord:cloth.cord.visible,opening:air.room.sash.position.y,
                 y:cloth.fabric.geometry.attributes.position.getZ(16*(cloth.N+1)-1),gl:air.renderer.getContext().getError()})
   }
   return series
  },n)
  const btn=selector=>p.locator(selector).dispatchEvent('click')
  const edit=async (key,val)=>{
   await btn('#pin-'+key);await btn('#editor [data-val="'+val+'"]');await btn('#editor .close')
  }
  await btn('#play')
  const paused=await frames(2)
  assert.equal(paused[0].tick,paused[1].tick)
  // Pointer changes should animate on a paused world. The first click
  // event records that a transition was scheduled, even on a slow CPU GPU.
  await p.evaluate(()=>{
   window.layerTransitions=[]
   document.addEventListener('click',ev=>{
    if(ev.target.closest('#dust,#wind,#heat,[data-flag=steam]'))layerTransitions.push(air.fx.fades.active)
   })
  })
  async function toggle(selector,name,expected){
   await p.click(selector)
   await p.waitForFunction(()=>!air.fx.fades.active)
   assert.equal(await p.evaluate(k=>air.fx.fades.alpha[k].value,name),expected)
  }
  for(const name of ['dust','wind','heat']){
   const initial=+(name==='dust')
   await toggle('#'+name,name,1-initial);await toggle('#'+name,name,initial)
  }
  await p.click('#tune');await toggle('[data-flag=steam]','steam',0);await toggle('[data-flag=steam]','steam',1)
  await p.click('#editor .close')
  assert.deepEqual(await p.evaluate(()=>layerTransitions),Array(8).fill(true))
  await p.keyboard.press('d');await frames(2)
  assert.equal(await p.evaluate(()=>!air.fx.fades.active&&air.fx.counts.dust===0),true)
  await p.keyboard.press('d')
  assert.equal(await p.evaluate(()=>air.state.w.tick),paused[0].tick)
  console.log('PASS',engine,'pointer fades and keyboard toggles on a frozen world')
  await edit('Fan',3);await edit('Window',100)
  const scrolling=await p.evaluate(async()=>{
   const sample=[]
   document.getElementById('pin-Curtains').click()
   document.querySelector('#editor [data-val="0"]').click()
   document.querySelector('#editor .close').click()
   document.getElementById('play').click()
   for(let j=0;j<100;j++){
    await new Promise(done=>requestAnimationFrame(done))
    const d=air.room.drapes[0]
    sample.push([d.sun,d.cord.visible,air.state.w.tick])
    if(d.sun===0)break
   }
   return sample
  })
  assert(scrolling.some(([s])=>s>0&&s<1))
  assert.equal(scrolling.at(-1)[0],0)
  assert.equal(scrolling.at(-1)[1],false)
  const moving=await frames(7)
  assert(moving.at(-1).tick>moving[0].tick)
  assert(new Set(moving.map(m=>m.spin)).size>1)
  assert(new Set(moving.map(m=>m.y)).size>1)
  assert(moving.at(-1).opening>2.11)
  assert(moving.every(m=>m.gl===0))
  await btn('#play')
  await edit('Curtains',1)
  await p.waitForFunction(()=>air.room.drapes.every(d=>d.sun===1&&d.cord.visible))
  assert.equal(await p.evaluate(()=>air.state.paused),true)
  await btn('#views button:nth-child(4)')
  await p.waitForFunction(()=>Math.abs(air.camera.position.x-.81)<.0001)
  const start=await p.evaluate(()=>air.camera.position.toArray())
  await p.mouse.move(380,240);await p.mouse.down();await p.mouse.move(430,260,{steps:3});await p.mouse.up()
  const rotated=await p.evaluate(()=>air.camera.position.toArray())
  assert.notDeepEqual(rotated,start)
  await p.screenshot({path:out+'/'+engine+'-motion.png'})
  assert.deepEqual(errors,[])
  console.log('PASS',engine,{ticks:[moving[0].tick,moving.at(-1).tick],drapeFrames:scrolling.length,fanPhases:new Set(moving.map(m=>m.spin)).size})
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
