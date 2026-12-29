// Compare real animation, not just rAF callbacks. A frame is counted once
// when Three actually submits the main camera and the displayed coordinates
// change. No forced GPU completion, synthetic timing or rate overrides here.
const pw=require(process.env.PW_PATH||'playwright-core')
const path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url')
const [engine='chromium',...files]=process.argv.slice(2)
if(!files.length)files.push('dist/Invisible-Air-3D.html')
const width=+process.env.W||1440,height=+process.env.H||900,dpr=+process.env.DPR||1
const duration=+process.env.DURATION||6500,warm=+process.env.WARM||2400,rounds=+process.env.ROUNDS||1
const scenes=(process.env.CASES||'sweep,window,combined,changes').split(',')
const native=process.env.NATIVE==='1'
;(async()=>{
 const browser=await pw[engine].launch(require('./launch-options.cjs')(engine))
 try{
  for(let i=0;i<rounds;i++)for(const file of i%2?files.slice().reverse():files){
   const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,offline:engine!=='webkit',reducedMotion:'no-preference'})
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,280))})
   await p.route(/^https?:/,r=>{errors.push(r.request().url());r.abort()})
   await p.addInitScript(({native})=>{
    // Freeze only the landing state so both files start at exactly tick 0.
    // The measured part runs the original, unmodified animation clock.
    let air
    Object.defineProperty(window,'air',{configurable:true,get:()=>air,set:v=>{air=v;v.state.paused=true}})
    if(native){
     // Diagnostic run for a common 4x MSAA path, including drivers with
     // timer support. No change to the selected AA or the renderer itself.
     const proto=WebGL2RenderingContext.prototype
     const ext=proto.getExtension
     proto.getExtension=function(name){
      return name.toLowerCase()==='ext_disjoint_timer_query_webgl2'?null:ext.call(this,name)
     }
    }
   },{native})
   const url=pathToFileURL(path.resolve(file)).href
   for(const name of scenes){
    await p.goto('about:blank')
    await p.goto(url+'#view-1')
    await p.waitForFunction(()=>window.ready&&window.air,null,{timeout:100000})
    const stats=await p.evaluate(async({name,warm,duration,native})=>{
     const {renderer:r,state:s,fx,room,ui,camera,motion}=air,w=s.w,gl=r.getContext(),canvas=r.domElement
     if(w.tick!==0)throw Error('Initial clock advanced')
     const refresh=()=>new Promise(requestAnimationFrame)
     const full=[canvas.width,canvas.height],aa=gl.getParameter(gl.SAMPLES)
     const mixed=['combined','changes','stress','close','scrub'].includes(name)
     const fan=mixed||name==='sweep'
     if(fan)Object.assign(w,{fan:3,angle:5,sweep:90,period:7})
     if(name==='window'||mixed)w.window=75
     if(mixed){Object.assign(w,{cup:90,seated:true,heat:100,bulbPower:100,lamp:true});s.layers.heat=true}
     s.layers.wind=fan||name==='window'
     if(s.layers.wind)s.look.trail=1.16
     if(name==='stress'){
      w.window=100;w.sweep=120;w.period=4;w.outside=-5
      s.look.trail=1.5;s.look.brightness=165;s.look.heat=120
      for(let j=0;j<4;j++){w.tap();fx.burst(w)}
     }
     if(name==='close')air.setShot(3,false)
     // The old build disabled scaling and its timer-based alternate target
     // with the same switch. New builds lock the pixel ratio unconditionally.
     if(native&&!fx.lag)s.autoScale=false
     for(let j=0;j<96;j++)air.advance()
     ui.sync()
     const render=r.render
     let serial=0
     r.render=function(o,c,...rest){
      if(c===camera)serial++
      return render.call(this,o,c,...rest)
     }
     await refresh();await refresh()
     const init={tick:w.tick,yaw:w.yaw,phase:w.phase,cup:w.cup,seat:w.thermal.seat.temp,motor:w.thermal.motor.temp,
      bulb:w.thermal.bulb.temp,heat:w.thermal.radiator.temp,window:w.window,dust:fx.counts.dust,steam:fx.counts.steam,
      heatCells:fx.counts.heat,tips:fx.root.getObjectByName('Current tips').geometry.drawRange.count,trail:s.look.trail,density:s.look.density}
     s.paused=false;ui.sync()
     const start=await refresh()
     while(await refresh()-start<warm){}
     const series=['Suspended dust','Current tips','Condensed droplets'].map(name=>fx.root.getObjectByName(name))
     const monitored=series.concat(['Temperature field','Air currents'].map(name=>fx.root.getObjectByName(name)))
     const buffers=monitored.flatMap(o=>[...Object.values(o.geometry.attributes),o.geometry.index].filter(Boolean))
     const cloth=room.drapes[0].fabric.geometry.attributes.position
     const read=()=>{
      const out=[room.rotor.swivel.rotation.y,room.rotor.spin.rotation.z,cloth.getZ(2854),room.sash.position.y]
      for(const o of series){
       if(!o.visible){out.push(0);continue}
       const a=o.geometry.attributes,j=Math.min(3,o.geometry.drawRange.count-1)*3
       const lag=o.material.uniforms.lag?.value||0
       const one=k=>lag?a.position.array[k]*(1-lag)+a.prior.array[k]*lag:a.position.array[k]
       out.push(one(j)+one(j+1)*3+one(j+2)*5)
      }
      return out
     }
     const labels=['yaw','rotor','cloth','sash','dust','tips','steam']
     const updates=labels.map(()=>0)
     const changes=[0,100,50,100,0,75,25,100,75]
     let index=0
     if(name==='changes'||name==='scrub')document.getElementById('pin-Window').click()
     const dims=new Set(),modes=new Set()
     const first=await refresh(),tick=w.tick,times=[]
     let lastPose=read(),prev=serial
     let at=first,end=first,previousFrame=first,presented=0,repeated=0,extra=0,priorTick=tick,unnecessary=0
     const frameVersions=()=>{let n=0;for(const a of buffers)n+=a.version;return n}
     let versions=frameVersions()
     const minSamples=full.slice()
     while(end-first<duration){
      if(name==='scrub'){
       const el=document.querySelector('input[data-key=window]')
       const next=5*Math.round(10+10*Math.sin(2*Math.PI*(end-first)/1850))
       if(+el.value!==next){
        el.value=next;el.dispatchEvent(new Event('input',{bubbles:true}));index++
       }
      }
      if(name==='changes'&&index<changes.length&&end-first>=index*duration/changes.length){
       const el=document.querySelector('input[data-key=window]')
       el.value=changes[index++];el.dispatchEvent(new Event('input',{bubbles:true}))
      }
      end=await refresh()
      if(end-at>4000)throw Error('No moving frames')
      if(serial===prev)continue
      prev=serial
      const pose=read(),changed=pose.map((value,k)=>value!==lastPose[k])
      for(let k=0;k<pose.length;k++)if(changed[k])updates[k]++
      const current=frameVersions()
      if(w.tick===priorTick){
       extra++
       if(current!==versions)unnecessary++
      }
      versions=current;priorTick=w.tick;lastPose=pose
      if(changed.some(Boolean)){times.push(end-previousFrame);previousFrame=end;presented++}else repeated++
      at=end
      dims.add(canvas.width+'×'+canvas.height);modes.add(motion.stats.mode)
      minSamples[0]=Math.min(minSamples[0],canvas.width);minSamples[1]=Math.min(minSamples[1],canvas.height)
     }
     const seconds=(end-first)/1000
     const rate=n=>+(n/seconds).toFixed(2)
     const sorted=times.slice().sort((a,b)=>a-b)
     const q=p=>+sorted[Math.floor((sorted.length-1)*p)].toFixed(2)
     const perLayer=Object.fromEntries(labels.map((k,i)=>[k,rate(updates[i])]))
     const result={name,full,aa,init,elapsed:+seconds.toFixed(3),fps:rate(presented),perLayer,
      frames:presented,repeated,extra,unnecessary,ticksPerSecond:rate(w.tick-tick),p50:q(.5),p95:q(.95),p99:q(.99),max:q(1),
      intervals:times.map(t=>+t.toFixed(2)),over40ms:times.filter(t=>t>40).length,over50ms:times.filter(t=>t>50.5).length,dimensions:[...dims],minSamples,
      final:{tick:w.tick,dust:fx.counts.dust,heatCells:fx.counts.heat,steam:fx.counts.steam,tips:fx.root.getObjectByName('Current tips').geometry.drawRange.count},
      modes:[...modes],ratio:motion.stats.ratio,draws:r.info.render.calls,triangles:r.info.render.triangles,
      gl:gl.getError(),accelerated:!!w.kernel,interpolation:!!fx.lag,changes:index}
     s.paused=true;ui.sync()
     return result
    },{name,warm,duration,native})
    console.log(JSON.stringify({engine,browser:browser.version(),file,round:i+1,native,width,height,dpr,warm,duration,...stats}))
    assert.equal(stats.gl,0)
    assert.deepEqual(errors,[])
    assert.equal(stats.init.density,100)
    if(stats.interpolation||native)assert.deepEqual(stats.minSamples,stats.full)
    if(stats.interpolation)assert.equal(stats.unnecessary,0,'Unneeded upload between steps')
    if(native)assert.equal(stats.ratio,1)
    if(['combined','stress','changes'].includes(name))assert(stats.init.heatCells>0&&stats.init.tips>0&&stats.init.steam===132)
    if(name==='changes')assert(stats.changes>=8&&stats.perLayer.sash>0)
    if(name==='scrub')assert(stats.changes>=40&&stats.perLayer.sash>0)
   }
   await p.close()
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
