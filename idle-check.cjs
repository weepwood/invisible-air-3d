// An event-driven render loop should stop scheduling animation callbacks
// when a frame is settled, and wake up on every kind of user action.
const pw=require(process.env.PW_PATH||'playwright-core'),path=require('node:path')
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict')
const [engine='chromium',file='dist/Invisible-Air-3D.html']=process.argv.slice(2)
;(async()=>{
 const browser=await pw[engine].launch(require('./launch-options.cjs')(engine))
 const errors=[]
 try{
  const p=await browser.newPage({viewport:{width:1120,height:740},deviceScaleFactor:1,reducedMotion:'reduce'})
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(45000)
  await p.addInitScript(()=>{
   const raf=window.requestAnimationFrame.bind(window)
   window.work={raf:0,draws:0}
   window.requestAnimationFrame=f=>raf(t=>{work.raf++;f(t)})
  })
  await p.goto(pathToFileURL(path.resolve(file)).href+'#view-1')
  await p.waitForFunction(()=>window.ready)
  await p.evaluate(()=>{
   const r=air.renderer,draw=r.render.bind(r)
   r.render=(...args)=>{work.draws++;return draw(...args)}
  })
  const click=id=>p.evaluate(id=>document.getElementById(id).click(),id)
  const snapshot=()=>p.evaluate(()=>[work.raf,work.draws,air.state.w.tick])
  const park=async name=>{
   await p.waitForTimeout(400)
   const a=await snapshot()
   await p.waitForTimeout(600)
   const b=await snapshot()
   console.log(name,'callbacks, draws, ticks',b.map((v,i)=>v-a[i]))
   assert.deepEqual(b,a)
   return b
  }
  const active=async animate=>{
   const a=await snapshot()
   await p.waitForFunction(a=>work.draws>a[1]+2,a,{polling:50})
   if(animate)await p.waitForFunction(a=>air.state.w.tick>a[2],a,{polling:50})
  }
  const a=await park('paused')
  await click('step')
  const b=await park('step')
  assert.equal(b[2],a[2]+1);assert(b[1]>a[1])
  await p.setViewportSize({width:934,height:705})
  const c=await park('resize');assert(c[1]>b[1])
  await click('play');await active(true)
  await click('labs');const m=await park('dialog')
  await p.evaluate(()=>document.querySelector('dialog[open]').close())
  await active(true)
  await click('models');const model=await park('gallery')
  assert(model[2]>m[2])
  await click('playModel');await active(false)
  await click('playModel');const demo=await park('still model')
  assert.equal(demo[2],model[2])
  await click('closeModel');await active(true)
  await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))})
  const hidden=await park('simulated hidden tab')
  await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))})
  await active(true);await click('play')
  const final=await park('resumed then paused');assert(final[2]>hidden[2])
  assert.equal(await p.evaluate(()=>air.renderer.getContext().getError()),0)
  assert.deepEqual(errors,[])
  console.log('PASS idle, resume, controls, dialog, gallery, visibility',engine)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
