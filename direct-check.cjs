// Direct manipulation, popup focus, occlusion and retained frame regressions.
const pw=require(process.env.PW_PATH||'playwright-core'),path=require('node:path')
const fs=require('node:fs'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url')
const engine=process.argv[2]||'webkit',out='test-output/'+engine+'-direct'
const url=pathToFileURL(path.resolve(process.argv[3]||'dist/Invisible-Air-3D.html')).href
fs.mkdirSync(out,{recursive:true})
;(async()=>{
 const browser=await pw[engine].launch(require('./launch-options.cjs')(engine))
 try{
  const p=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,offline:engine!=='webkit',reducedMotion:'reduce'})
  const errors=[]
  p.setDefaultTimeout(+process.env.UI_TIMEOUT||60000)
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,380))})
  await p.route(/^https?:/,r=>{errors.push(r.request().url());r.abort()})
  await p.goto(url)
  await p.waitForFunction(()=>window.ready)
  const ev=s=>p.evaluate(s),ok=async s=>assert(await ev(s),s)
  const idle=()=>ev('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
  const save=async n=>{await idle();await p.screenshot({path:out+'/'+n+'.png'})}
  const step=async n=>{await ev('for(let j=0;j<'+n+';j++)air.advance();air.ui.sync()');await idle()}
  const key=k=>p.keyboard.press(k),mouse=require('./actions.cjs')(p),tap=require('./actions.cjs')(p,true)
  const checkTargets=async selectors=>{
   const issues=await p.evaluate(names=>names.map(s=>{
    const b=document.querySelector(s),r=b?.getBoundingClientRect()
    if(!r?.width||r.height<30)return s+' missing or too small'
    if(r.top<0||r.left<0||r.bottom>innerHeight+.1||r.right>innerWidth+.1)return s+' outside screen'
    if(!b.contains(document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2)))return s+' obstructed'
    if(b.scrollWidth>b.clientWidth+1)return s+' overflowing'
   }).filter(Boolean),selectors)
   assert.deepEqual(issues,[],JSON.stringify(p.viewportSize())+' '+issues.join(', '))
  }
  await ok('air.state.paused')
  await step(1)
  await ok('air.backdrop.stats.saved>0&&air.renderer.info.render.calls<=12')
  const saved=await ev('air.backdrop.stats.saved'),fc=await ev('air.renderer.info.render.frame')
  await idle()
  assert.equal(await ev('air.renderer.info.render.frame'),fc,'paused, unchanged frame')
  await mouse('#lampPower');await idle()
  await ok('!air.state.w.lamp&&air.backdrop.stats.captured>1')
  await step(1)
  assert(await ev('air.backdrop.stats.saved')>saved)
  await key('Escape');await p.locator('#viewButton').focus()
  await key('ArrowDown');await ok('document.activeElement.matches("#views button.active")')
  await key('End');await key('Enter');await idle()
  await ok('air.state.view===4&&document.activeElement.id==="viewButton"&&document.getElementById("views").hidden')
  await key('2');await p.locator('#more').focus();await key('Enter');await key('End')
  await ok('document.activeElement.id==="reset"')
  await key('Escape');await ok('document.activeElement.id==="more"')
  await mouse('#summary');await mouse('#readSources')
  await ok('document.querySelectorAll(".heatList button").length===12')
  await mouse('#editor .close')
  await mouse('#more');await p.mouse.click(730,470)
  await ok('!document.body.classList.contains("menuOpen")&&document.getElementById("editor").hidden')
  for(const [width,height] of [[1440,900],[768,1024],[390,844],[320,568],[844,390],[568,320]]){
   const act=width>1000?mouse:tap
   await p.setViewportSize({width,height});await idle()
   await act('#reset');await key('Escape');await idle()
   await save('room-'+width)
   await checkTargets(['#fanPower','#fanSwing','#lampPower','#play','#wind','#dust','#heat','#tune','#objects','#probeShortcut','#summary','#labs','#viewButton','#more'])
   await act('#fanSwing')
   await ok('air.state.w.fan===2&&air.state.w.sweep===90&&air.state.layers.wind&&air.state.paused')
   await step(27)
   const yaw=await ev('air.state.w.yaw')
   assert(yaw>10)
   await act('#fanSwing');await step(3);await ok('!air.state.w.sweep&&air.state.w.fan===2')
   assert.equal(yaw,await ev('air.state.w.yaw'))
   await act('#fanPower');await ok('!air.state.w.fan')
   await act('#fanPower');await ok('air.state.w.fan===2')
   await act('#lampPower');await ok('!air.state.w.lamp')
   await act('#lampPower');await ok('!!air.state.w.lamp')
   await act('#rates button:last-child');await ok('air.state.rate===2')
   await act('#step');await ok('air.state.w.tick===31&&air.state.paused')
   await act('#objects')
   await ok('document.querySelectorAll("[data-row][data-fast]").length===8')
   if(width===1440||width===390){
    for(const [k,condition] of [['Fan','!w.fan'],['Window','w.window===75'],['Curtains','!w.curtain'],['Radiator','w.heat===75'],['Coffee','w.cup===85'],['Lamp','!w.lamp'],['Chair','!!w.seated'],['Carpet','w.liftedIds.length===250']]){
     await act('[data-row][data-fast='+k+']')
     await ok('((w)=>'+condition+')(air.state.w)')
    }
    await act('[data-item=Fan]');await ok('!document.getElementById("fine").open')
    await act('#fine summary');await ok('document.getElementById("fine").open')
   }
   await act('#editor .close')
   await act('#labs');await act('#modal .lab:last-child');await idle();await save('lab-'+width)
   await checkTargets(['#task .close','#action'])
   await act('#action')
   await step(8);await key('Space')
   if(!await ev('air.state.paused'))await act('#action')
   await idle();await save('progress-'+width);await checkTargets(['#task .close','#action'])
   await ok(`['#markPoint','#markPoint span'].every(sel=>{
    const r=document.querySelector(sel).getBoundingClientRect(),b=document.getElementById('task').getBoundingClientRect()
    return r.width&&r.left>=0&&r.right<=innerWidth&&(r.right<b.left||r.bottom<b.top)
   })`)
   await ok('air.renderer.info.render.calls<251')
   await act('#explore')
   await ok('!air.state.experiment&&air.renderer.getContext().getError()===0')
   console.log('PASS',engine,width,height,'direct actions, physical response, menus, experiment layout')
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
