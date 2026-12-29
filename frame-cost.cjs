// Cost of redrawing exactly the same scene. Force shadow refresh and a
// one-pixel readback after the grade so both CPU and GPU must have finished.
// This isolates drawing work; it is not a playback frame-rate benchmark.
const pw=require(process.env.PW_PATH||'playwright-core'),path=require('node:path')
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict')
const [engine='chromium',...files]=process.argv.slice(2)
if(!files.length)files.push('dist/Invisible-Air-3D.html')
const N=Number(process.env.N||21),paired=process.env.PAIRED==="1"
;(async()=>{
 const b=await pw[engine].launch(require('./launch-options.cjs')(engine))
 try{
  for(const file of files){
   const p=await b.newPage({viewport:{width:+process.env.W||1440,height:+process.env.H||900},deviceScaleFactor:1,reducedMotion:'reduce'})
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))})
   await p.route(/^https?:/,r=>{errors.push(r.request().url());r.abort()})
   await p.goto(pathToFileURL(path.resolve(file)).href+'#view-1')
   await p.waitForFunction(()=>window.ready,null,{timeout:90000})
   for(const scene of ['sweep','heat']){
    const stats=await p.evaluate(async({scene,N,paired})=>{
     const {renderer:r,state:s,ui}=air,w=s.w
     const gl=r.getContext(),pixel=new Uint8Array(4)
     const raf=()=>new Promise(requestAnimationFrame)
     if(!s.paused)throw Error('Expected a frozen initial scene')
     w.fan=3;w.sweep=90;s.layers.wind=true
     if(scene==='heat'){s.layers.heat=true;w.heat=100;w.window=75;w.seated=true}
     for(let i=0;i<96;i++)air.advance()
     ui.sync();await raf();await raf();await raf()
     const tick=w.tick
     function render(){
      // Exercise production playback quality but keep the physical clock
      // frozen between manual redraws. No change to the sampling decision.
      s.paused=false
      try{r.shadowMap.needsUpdate=true;air.render()}finally{s.paused=true}
     }
     for(let i=0;i<65;i++){
      render()
      await raf()
      if(i>=4&&!['checking','trial'].includes(air.motion?.stats.mode))break
     }
     const ratio=air.motion?.stats.ratio||1
     const ms=[],baseline=[],differences=[]
     function measure(auto){
      s.autoScale=auto
      const t=performance.now()
      render()
      gl.readPixels(4,4,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
      return performance.now()-t
     }
     for(let i=(paired?-4:-3);i<N;i++){
      // Alternate the order inside each pair so changing background load
      // and switching costs do not systematically favour one direction.
      let a,b
      if(paired&&i%2===0)a=measure(false)
      b=measure(true)
      if(paired&&i%2!==0)a=measure(false)
      if(i>=0){
       ms.push(b)
       if(paired){baseline.push(a);differences.push(a-b)}
      }
     }
     s.autoScale=true
     if(tick!==w.tick)throw Error('Clock advanced during timing')
     function get(list,q=.5){
      const values=list.slice().sort((a,b)=>a-b)
      return +values[Math.floor(q*(values.length-1))].toFixed(2)
     }
     const comparison=paired?{disabledMs:get(baseline),disabledP90:get(baseline,.9),
      medianSaving:get(differences),fasterPairs:differences.filter(d=>d>0).length}:undefined
     return {tick,width:r.domElement.width,height:r.domElement.height,mode:air.motion?.stats.mode||'native',
      ratio,medianMs:get(ms),p90Ms:get(ms,.9),comparison,draws:r.info.render.calls,triangles:r.info.render.triangles,gl:gl.getError()}
    },{scene,N,paired})
    console.log(JSON.stringify({engine,file,scene,N,...stats}))
    assert.equal(stats.gl,0);assert.deepEqual(errors,[])
   }
   await p.close()
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
