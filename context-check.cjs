// Simulate the browser reclaiming the WebGL context. No forced resets are
// used by the app itself. Exercise a moving mesh in a frozen, reproducible pose.
const pw=require(process.env.PW_PATH||'playwright-core'),path=require('node:path')
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict')
const [engine='chromium',file='dist/Invisible-Air-3D.html']=process.argv.slice(2)
;(async()=>{
 const b=await pw[engine].launch(require('./launch-options.cjs')(engine))
 const errors=[]
 try{
  const p=await b.newPage({viewport:{width:980,height:630},reducedMotion:'reduce'})
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(60000)
  p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,220))})
  await p.goto(pathToFileURL(path.resolve(file)).href+'#demo-sweep');await p.waitForFunction(()=>window.ready)
  const result=await p.evaluate(async()=>{
   const {state:s,ui,renderer:r}=air,gl=r.getContext(),c=r.domElement
   const ext=gl.getExtension('WEBGL_lose_context')
   if(!ext)return null
   const event=name=>new Promise(resolve=>c.addEventListener(name,resolve,{once:true}))
   const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
   const settle=()=>new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(res)))
   const read=()=>{
    const bytes=new Uint8Array(c.width*c.height*4)
    gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes)
    return bytes
   }
   await settle()
   r.shadowMap.needsUpdate=true;air.render()
   const before=read(),a={draws:r.info.render.calls,tick:s.w.tick}
   const lost=event('webglcontextlost')
   ext.loseContext();await lost;await wait(180)
   const restored=event('webglcontextrestored')
   ext.restoreContext();await Promise.race([restored,wait(9000)])
   await settle()
   const after=read(),b={draws:r.info.render.calls,tick:s.w.tick}
   let diff=0,max=0
   for(let i=0;i<before.length;i++){
    const d=Math.abs(before[i]-after[i]);diff+=d;max=Math.max(max,d)
   }
   for(let i=0;i<5;i++)air.advance()
   ui.sync();await settle()
   return {a,b,diff:diff/before.length,max,lost:gl.isContextLost(),gl:gl.getError(),after:r.info.render.calls}
  })
  if(!result){console.log('SKIP',engine,'WEBGL_lose_context unavailable');return}
  console.log(engine,JSON.stringify(result),errors.slice(0,2))
  assert(!result.lost);assert.equal(result.gl,0)
  assert.equal(result.a.tick,result.b.tick)
  assert.equal(result.a.draws,result.b.draws)
  assert(result.diff<.12)
  assert(result.after<300)
  assert.deepEqual(errors,[])
  console.log('PASS',engine,'restored framebuffer, shadows and simulation')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
