// Compare actual slider input handlers within a *single* solver tick. This
// counts synchronous work, excluding GPU completion and frame scheduling.
const pw=require(process.env.PW_PATH||'playwright-core')
const path=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict')
const [engine='chromium',...files]=process.argv.slice(2)
if(!files.length)files.push('dist/Invisible-Air-3D.html')
;(async()=>{
 const b=await pw[engine].launch(require('./launch-options.cjs')(engine))
 const errors=[]
 try{
  for(const file of files){
   const record=[]
   for(const fallback of [false,true]){
    const page=await b.newPage({viewport:{width:1100,height:740},reducedMotion:'reduce'})
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,140))})
    await page.route(/^https?:/,r=>{errors.push(r.request().url());r.abort()})
    if(fallback)await page.addInitScript(()=>{Object.defineProperty(window,'WebAssembly',{value:undefined,configurable:true})})
    await page.goto(pathToFileURL(path.resolve(file)).href+'#view-1')
    await page.waitForFunction(()=>window.ready,null,{timeout:90000})
    const result=await page.evaluate(async()=>{
     const {renderer:r,state:s,fx,ui}=air,w=s.w
     const el=k=>document.getElementById(k),click=k=>el(k).click()
     const input=k=>document.querySelector('#editor input[data-key="'+k+'"]')
     const send=(k,n)=>{
      const a=input(k)
      a.value=n
      a.dispatchEvent(new Event('input',{bubbles:true}))
      if(!a.getAttribute('aria-valuetext'))throw Error(k+' accessibility')
     }
     const idle=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
     const setup={fan:3,angle:5,sweep:90,period:7,window:75,outside:14,cup:90,seated:true,heat:100,bulbPower:100,lamp:true}
     Object.assign(w,setup);s.layers.heat=true;s.layers.wind=true;s.look.trail=1.16
     for(let n=0;n<96;n++)air.advance()
     ui.sync();await idle()
     if(!s.paused||w.tick!==96)throw Error('Expected a paused preset')
     const base=w.measure
     let scans=0
     w.measure=function(){scans++;return base.call(this)}
     click('pin-Window');await idle()
     const row=document.querySelector('#deviceData .line')
     const groups=[]
     for(let n=0;n<6;n++){
      scans=0
      const begin=performance.now()
      for(let i=0;i<80;i++)send('window',Math.abs(20-(i%40))*5)
      const elapsed=performance.now()-begin
      if(n)groups.push({elapsed,scans})
      await idle()
     }
     if(w.window!==95||el('val-window').textContent!=='95%'||!el('deviceData').textContent.includes('76.3'))throw Error('Opening mismatch')
     const stable=row===document.querySelector('#deviceData .line')
     send('outside',-5);send('window',100)
     const readout=el('deviceData').textContent
     const close=()=>document.querySelector('#editor .close').click()
     for(const [panel,k,n] of [['Radiator','heat',65],['Lamp','bulbPower',80],['Coffee','cup',88],['Fan','period',4],['Fan','angle',10]]){
      close();click('pin-'+panel);send(k,n)
      if(w[k]!==n)throw Error('Unapplied slider '+k)
     }
     close();click('tune')
     for(const [k,value] of Object.entries({density:55,brightness:155,trail:1.4,heat:115})){
      send(k,value)
      if(Math.abs(s.look[k]-value)>1e-6)throw Error('Look '+k)
     }
     await idle()
     if(fx.counts.dust!==Math.round(w.count*.55))throw Error('Selection')
     document.querySelector('#editor [data-flag=steam]').click()
     await idle()
     if(fx.counts.steam!==0)throw Error('Steam switch')
     click('lookReset');close();await idle()
     if(fx.counts.dust!==w.count||fx.counts.steam!==132)throw Error('Reactivated layers')
     for(let i=0;i<49;i++)air.advance()
     ui.sync();await idle()
     const signature={readout,time:w.tick,sum:w.mean,wind:w.wind,temp:w.thermal.bulb.temp,cup:w.cup,seed:w.seed,
      sample:w.dust[31].x,yaw:w.yaw,dust:w.count,counts:fx.counts,point:w.sample(-2.1,1.05,-.3)}
     const gl=r.getContext()
     return {groups,stable,accelerated:!!w.kernel,version:fx.lag?'current':'previous',signature,gl:gl.getError()}
    })
    const {signature,...data}=result
    assert.equal(data.gl,0)
    if(data.version==='current'){
     assert.equal(data.accelerated,!fallback)
     assert(data.stable)
     for(const g of data.groups)assert.equal(g.scans,0)
    }
    record.push(signature)
    console.log(JSON.stringify({file,engine,fallback,...result}))
    await page.close()
   }
   assert.deepEqual(record[0],record[1])
  }
  assert.deepEqual(errors,[])
  console.log('PASS',engine,'linked sliders, full readouts and fallback without WebAssembly')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
