// Check the actual fallback path, including a rejected bitmap decode, by
// comparing stills in the same browser. No network access is required.
const pw=require(process.env.PW_PATH||'playwright-core'),path=require('node:path')
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict')
const [engine='chromium',file='dist/Invisible-Air-3D.html']=process.argv.slice(2)
;(async()=>{
 const browser=await pw[engine].launch(require('./launch-options.cjs')(engine)),errors=[]
 try{
  let reference
  for(const mode of ['normal','missing','reject']){
   const p=await browser.newPage({viewport:{width:980,height:640},reducedMotion:'reduce'})
   p.on('pageerror',e=>errors.push(e.message))
   p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
   await p.route(/^https?:/,r=>{errors.push(r.request().url());r.abort()})
   await p.addInitScript(mode=>{
    window.attempts=0
    const bitmap=window.createImageBitmap?.bind(window)
    if(mode==='missing')Object.defineProperty(Uint8Array,'fromBase64',{value:undefined})
    if(bitmap)window.createImageBitmap=(...args)=>{
     attempts++
     if(mode==='reject')return Promise.reject(new Error('Simulated unsupported image format'))
     return bitmap(...args)
    }
   },mode)
   await p.goto(pathToFileURL(path.resolve(file)).href+'#view-1')
   await p.waitForFunction(()=>window.ready,null,{timeout:60000})
   const result=await p.evaluate(async()=>{
    const {renderer:r,room}=air
    await new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f)))
    return {data:r.domElement.toDataURL(),attempts,types:Object.values(room.transport).map(t=>t.image.constructor.name),
     gl:r.getContext().getError()}
   })
   const {data,...stats}=result
   console.log(engine,mode,JSON.stringify(stats))
   if(!reference)reference=data
   else{
    assert(data===reference,'Unexpected pixel changes in '+mode+' fallback')
    assert(result.types.every(x=>x==='HTMLImageElement'))
   }
   assert.equal(result.gl,0);assert.deepEqual(errors,[])
   await p.close()
  }
  console.log('PASS',engine,'identical bitmap and fallback map rendering')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
