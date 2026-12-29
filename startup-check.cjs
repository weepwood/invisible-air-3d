// Alternate the navigation order in a single browser. Times run from
// document initialization to the app finishing the first render submission.
// They exclude browser launch, link download and waiting for the next present.
const pw=require(process.env.PW_PATH||"playwright-core"),path=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict')
const files=process.argv.slice(3),engine=process.argv[2]||"chromium",runs=Number(process.env.RUNS||4)
if(!files.length)files.push('dist/Invisible-Air-3D.html')
;(async()=>{
 const browser=await pw[engine].launch(require('./launch-options.cjs')(engine))
 try{
 const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
 p.on('pageerror',e=>console.error(e.message.slice(0,180)));p.setDefaultTimeout(45000)
 await p.addInitScript(()=>{
  const start=performance.now()
  let ready=false
  Object.defineProperty(window,'ready',{get:()=>ready,set:v=>{window.duration=performance.now()-start;ready=v}})
 })
 const results=files.map(()=>[])
 for(let i=0;i<runs;i++){
  for(const f of i%2?[...files.keys()].reverse():files.keys()){
   const file=files[f]
   await p.goto('about:blank')
   await p.goto(pathToFileURL(path.resolve(file)).href+'#view-1')
   await p.waitForFunction(()=>window.ready)
   const stats=await p.evaluate(()=>({duration:Number(duration.toFixed(2)),error:air.renderer.getContext().getError()}))
   assert.equal(stats.error,0)
   console.log(JSON.stringify({i,file,engine,...stats}))
   results[f].push(stats.duration)
  }
 }
 for(const [i,a] of results.entries()){
  a.sort((a,b)=>a-b)
  console.log('Median',files[i],((a[a.length>>1]+a[(a.length-1)>>1])/2).toFixed(1),a.join(','))
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
