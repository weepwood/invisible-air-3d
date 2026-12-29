// Reproducible display-clock test with real WebGL. It verifies motion at
// 60/120 Hz and several play rates, never the speed of the host hardware.
// See smoothness-check.cjs for unmodified-clock performance measurements.
const pw=require(process.env.PW_PATH||'playwright-core')
const path=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict')
const [engine='chromium',file='dist/Invisible-Air-3D.html']=process.argv.slice(2)
;(async()=>{
 const b=await pw[engine].launch(require('./launch-options.cjs')(engine))
 const errors=[]
 try{
  const p=await b.newPage({viewport:{width:832,height:552},deviceScaleFactor:1,reducedMotion:'no-preference'})
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,200))})
  await p.route(/^https?:/,r=>{errors.push(r.request().url());r.abort()})
  await p.addInitScript(()=>{
   const original=requestAnimationFrame.bind(window),cancel=cancelAnimationFrame.bind(window)
   let time=1000,serial=0
   const pending=new Map()
   window.requestAnimationFrame=cb=>{
    if(!window.ready)return original(cb)
    pending.set(--serial,cb);return serial
   }
   window.cancelAnimationFrame=id=>id<0?pending.delete(id):cancel(id)
   window.stepClock=ms=>{
    time+=ms
    const tasks=[...pending.values()];pending.clear()
    for(const f of tasks)f(time)
    return tasks.length
   }
  })
  await p.goto(pathToFileURL(path.resolve(file)).href+'#demo-combined')
  await p.waitForFunction(()=>window.ready&&window.air,null,{timeout:90000,polling:40})
  const results=await p.evaluate(()=>{
   const {state:s,fx,room,ui,renderer:r,camera,motion}=air,w=s.w
   const ok=(b,label)=>{if(!b)throw Error(label)}
   const eq=(a,b,where)=>ok(Math.abs(a-b)<1e-6,where+' '+a+' != '+b)
   const press=id=>document.getElementById(id).click()
   const g=name=>fx.root.getObjectByName(name).geometry
   const cloud=g('Suspended dust'),trace=g('Air currents'),trail=g('Selected particle path')
   const attrs=fx.root.children.flatMap(o=>Object.values(o.geometry.attributes))
   const versions=()=>attrs.map(a=>a.version).join(',')
   const uniform=fx.lag,gl=r.getContext()
   ok(w.tick===96&&w.window===75&&w.fan===3&&w.sweep===90&&w.heat===100&&w.lamp&&w.seated,'stress preset')
   ok(w.kernel&&s.layers.wind&&s.layers.dust&&s.layers.heat&&s.look.density===100,'layers and grid')
   ok(fx.counts.dust===w.count&&fx.counts.steam===132&&fx.counts.heat>2000,'complete particle population')
   ok(fx.root.children.every(o=>o.material.uniforms.lag===uniform),'common interval')
   ok(trace.drawRange.count>1000,'wind and heat traces')
   const t0=w.tick,zero=room.rotor.spin.rotation.z
   stepClock(0)
   eq(w.tick,t0,'no jump at launch')
   const poses=[],status=[]
   const displayed=q=>fx.displayPoint(q,camera.position.clone())
   const grain=w.dust.find(d=>d.state==='air'&&d.y>1&&Math.abs(d.x)<.6&&Math.abs(d.z)<.65)
   s.tracked=grain;ui.sync();stepClock(0)
   const checkDust=()=>{
    if(grain.state!=='air')return
    const expected=displayed(grain),i=2*(trail.drawRange.count/6),a=trail.attributes
    const v=camera.position.clone().fromBufferAttribute(a.position,i)
    v.lerp(camera.position.clone().fromBufferAttribute(a.prior,i),uniform.value)
    ok(v.distanceTo(expected)<1e-6,'tracked plume and trail head separated')
    const mark=document.getElementById('markPoint')
    if(!mark.hidden){
     expected.project(camera)
     ok(Math.abs(parseFloat(mark.style.left)-(expected.x+1)*innerWidth*.5)<.11,'tracked x')
     ok(Math.abs(parseFloat(mark.style.top)-(1-expected.y)*innerHeight*.5)<.11,'tracked y')
    }
   }
   let sim=w.tick,lastAngle=-zero,lastYaw=w.yaw,lastZ=room.drapes[0].fabric.geometry.attributes.position.getZ(2854)
   let ver=versions(),tick=w.tick,wraps=0
   for(const [hz,rate] of [[60,1],[120,.5],[60,2]]){
    s.rate=rate
    let changes=0,drapes=0,sweep=0,shared=0
    const start=w.tick
    for(let i=0;i<hz;i++){
     stepClock(1000/hz)
     const alpha=uniform.value,clock=w.tick-alpha,angle=-room.rotor.spin.rotation.z
     const z=room.drapes[0].fabric.geometry.attributes.position.getZ(2854)
     const yaw=room.rotor.swivel.rotation.y
     const dt=clock-sim
     ok(dt>=-1e-8&&dt<=24*rate/hz+1e-7,'clock jump')
     ok(alpha>=0&&alpha<=1,'interval bounds')
     const turn=(angle-lastAngle+3*Math.PI)%(2*Math.PI)-Math.PI
     if(angle<lastAngle-3)wraps++
     ok(turn>=-1e-8&&turn<=3*5.15*rate/hz+1e-6,'reverse or discontinuous rotation')
     if(turn>1e-9)changes++
     if(z!==lastZ)drapes++
     if(yaw!==lastYaw)sweep++
     lastZ=z;lastYaw=yaw;lastAngle=angle;sim=clock
     const v=versions()
     if(w.tick===tick){ok(v===ver,'geometry resubmitted between solver steps');shared++}
     tick=w.tick;ver=v
     ok(r.domElement.width===832&&r.domElement.height===552&&r.getPixelRatio()===1,'display density changed')
     if(i%7===0)checkDust()
    }
    ok(Math.abs(w.tick-start-24*rate)<=1,'fixed step frequency')
    ok(changes>=hz-3&&sweep>=hz-3&&drapes>=hz-3,'too few distinct poses')
    ok(shared>=hz-24*rate-1,'unexpected upload count')
    status.push({hz,rate,ticks:w.tick-start,changes,sweep,drapes,shared})
   }
   ok(wraps>2,'rotation boundary not exercised')
   press('play');stepClock(16)
   eq(uniform.value,0,'paused')
   eq(-room.rotor.spin.rotation.z,w.phase,'exact impeller')
   eq(room.rotor.swivel.rotation.y,w.yaw*Math.PI/180,'exact yaw')
   const saved=w.tick
   press('step');stepClock(16)
   eq(w.tick,saved+1,'single step');eq(uniform.value,0,'single-step endpoint')
   const retained=w.tick
   s.tracked=null;w.tap();fx.burst(w);ui.sync();stepClock(16)
   const a=cloud.attributes,firstNew=w.liftedIds[0]
   const index=w.dust.slice(0,firstNew-1).filter(p=>p.state==='air').length
   for(let k=0;k<3;k++)eq(a.position.array[index*3+k],a.prior.array[index*3+k],'freshly lifted sample')
   ok(w.liftedIds.length===250&&fx.counts.lifted===250,'lift count')
   w.window=0;ui.sync()
   for(let i=0;i<40;i++){stepClock(1000/60);poses.push(room.sash.position.y)}
   ok(new Set(poses).size>=24&&Math.abs(poses.at(-1)-1.32)<1e-6,'sash motion')
   eq(w.tick,retained,'paused window cannot advance time')
   s.rate=1;press('play');stepClock(0)
   for(let i=0;i<10;i++)stepClock(1000/60)
   const snapshot=w.tick
   air.render(true)
   eq(uniform.value,0,'capture endpoint');eq(w.tick,snapshot,'snapshot')
   press('play');stepClock(1000/60)
   press('reset');stepClock(16)
   document.querySelector('#note button').click();stepClock(16)
   ok(s.w===w&&w.tick===snapshot&&uniform.value===0,'undo')
   return {status,wraps,sash:new Set(poses).size,programs:r.info.programs.length,stats:motion.stats,gl:gl.getError()}
  })
  assert.equal(results.gl,0)
  assert.deepEqual(errors,[])
  console.log('PASS',engine,'controlled timestamps, real geometry and WebGL',JSON.stringify(results))
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
