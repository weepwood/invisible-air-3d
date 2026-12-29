// Compare live and reference shadow programs at one frozen solver step.
// All draws must use the same native framebuffer and multisampling.
const pw=require(process.env.PW_PATH||'playwright-core'),path=require('node:path'),fs=require('node:fs')
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict')
const [engine='chromium',file='dist/Invisible-Air-3D.html']=process.argv.slice(2)
const out='test-output/'+engine+'-playback'
fs.mkdirSync(out,{recursive:true})
;(async()=>{
 const browser=await pw[engine].launch(require('./launch-options.cjs')(engine))
 try{
  const p=await browser.newPage({viewport:{width:+process.env.W||1440,height:+process.env.H||900},deviceScaleFactor:+process.env.DPR||1,reducedMotion:'reduce'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,180))})
  p.setDefaultTimeout(60000)
  await p.goto(pathToFileURL(path.resolve(file)).href+'#view-1')
  await p.waitForFunction(()=>window.ready)
  for(const scene of ['fan','grille','heat','lamp','combined','window','close']){
   const result=await p.evaluate(async scene=>{
    const {state:s,renderer:r,motion,ui}=air,w=s.w
    const raf=()=>new Promise(requestAnimationFrame)
    const gl=r.getContext(),canvas=r.domElement
    if(scene==='fan'){w.fan=3;w.sweep=90;s.layers.wind=true}
    if(scene==='heat'){w.window=75;w.heat=100;s.layers.heat=true;w.seated=true}
    if(scene==='lamp'){w.curtain=0;w.lamp=true}
    if(scene==='combined'){
     Object.assign(w,{lamp:true,bulbPower:100,heat:100,seated:true,cup:90,curtain:1,fan:3,sweep:120,period:4,window:100,outside:-5})
     Object.assign(s.look,{trail:1.5,brightness:165,heat:120})
     for(let i=0;i<4;i++){w.tap();air.fx.burst(w)}
    }
    air.setShot(scene==='grille'||scene==='close'?3:scene==='lamp'?2:scene==='window'?4:1,false)
    for(let i=0;i<84;i++)air.advance()
    ui.sync();await raf();await raf();await raf()
    const tick=w.tick,ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
    ctx.canvas.width=canvas.width;ctx.canvas.height=canvas.height
    function data(){
     ctx.clearRect(0,0,canvas.width,canvas.height)
     ctx.drawImage(canvas,0,0)
     return ctx.getImageData(0,0,canvas.width,canvas.height).data
    }
    function draw(playing,auto=true,snapshot=false){
     s.paused=!playing;s.autoScale=auto
     try{r.shadowMap.needsUpdate=true;air.render(snapshot)}finally{s.paused=true;s.autoScale=true}
    }
    const samples=gl.getParameter(gl.SAMPLES)
    for(let i=0;i<5;i++){draw(true);await raf()}
    draw(true)
    const a=data(),stats={...motion.stats},now=canvas.toDataURL()
    draw(false)
    const b=data(),ref=canvas.toDataURL()
    draw(true,false)
    const off=data()
    draw(true,true,true)
    const still=data()
    let sum=0,large=0,unchanged=0,exposure=0,peak=0,hit=0,last=-1
    for(let i=0;i<a.length;i++){
     const d=Math.abs(a[i]-b[i])
     peak=Math.max(peak,d)
     if(d>0&&(i>>2)!==last){hit++;last=i>>2}
     sum+=d
     exposure+=a[i]-b[i]
     if(Math.abs(a[i]-b[i])>24)large++
     if(b[i]!==off[i]||b[i]!==still[i])unchanged++
    }
    if(tick!==w.tick)throw Error('Unexpected progress')
    return {scene,tick,stats,samples,width:canvas.width,height:canvas.height,ref,now,
     hit,peak,mean:+(sum/a.length).toFixed(7),over24:+(large/a.length).toFixed(6),bias:+(exposure/a.length).toFixed(4),unchanged,gl:gl.getError()}
   },scene)
   const {now,ref,...info}=result
   console.log(JSON.stringify({engine,...info}))
   if(process.env.SAVE_FRAMES)for(const [key,url] of Object.entries({now,ref}))fs.writeFileSync(path.join(out,scene+'-'+key+'.png'),Buffer.from(url.split(',')[1],'base64'))
   assert.equal(info.unchanged,0,'Pausing, stepping and snapshotting must agree')
   assert.equal(info.gl,0)
   assert(info.mean<.015&&Math.abs(info.bias)<.01&&info.over24<.00035)
   assert.equal(info.stats.mode,'native')
   assert.equal(info.stats.ratio,1)
   assert.equal(info.stats.samples,info.samples)
   assert.equal(info.stats.program,'live')
  }
  assert.deepEqual(errors,[])
  console.log('PASS',engine,'native framebuffer, MSAA, live, reference and PNG fidelity')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
