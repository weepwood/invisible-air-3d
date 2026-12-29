// Smoke test the camera links, static lighting, colour buffers and both lamp
// states without a web server or external requests.
const pw=require(process.env.PW_PATH||'playwright-core'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
;(async()=>{
 const name=process.argv[2]||'chromium',out='test-output'
 fs.mkdirSync(out,{recursive:true})
 const b=await pw[name].launch(require('./launch-options.cjs')(name))
 try{
  const p=await b.newPage({viewport:{width:960,height:600},offline:name!=='webkit',reducedMotion:'reduce'})
  // Playwright WebKit's offline switch also stops file:// main-frame
  // navigation on macOS. Reject HTTP(S) explicitly in both engines.
  await p.route(/^https?:/,route=>route.abort('internetdisconnected'))
  p.setDefaultTimeout(Number(process.env.UI_TIMEOUT)||(100000))
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.message);console.log(e)})
  p.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,1200));errors.push(m.text().slice(0,290))}})
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  const supported=await p.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')))
  console.log(name,'WebGL2 available',supported)
  assert(supported)
  const url='file://'+path.resolve(process.argv[3]||'dist/Invisible-Air-3D.html')
  await p.goto(url+'#view-2-lamp')
  await p.waitForFunction(()=>window.ready||document.querySelector('#load')?.textContent.includes('未能'))
  assert(await p.evaluate(()=>Boolean(window.ready)))
  await p.waitForTimeout(250)
  const inspect=()=>p.evaluate(()=>{
   const {state,renderer,room}=air,el=renderer.domElement,ctx=document.createElement('canvas').getContext('2d')
   ctx.canvas.width=200;ctx.canvas.height=125
   ctx.drawImage(el,0,0,200,125)
   const d=ctx.getImageData(0,0,200,125).data
   let sum=0,lit=0,opaque=0
   for(let i=0;i<d.length;i+=4){
    const y=.212*d[i]+.715*d[i+1]+.073*d[i+2]
    sum+=y;lit+=y>=134;opaque+=d[i+3]===255
   }
   return {luma:sum/25000,lit,opaque,gl:renderer.getContext().getError(),shot:document.querySelector('#views .active').textContent,
           curtain:state.w.curtain,lamp:state.w.lamp,dust:state.w.lit,signature:room.mapping.signature}
  })
  const shot=async label=>{const q=await inspect();console.log(name,label,q);assert.equal(q.gl,0);return q}
  const lamp=await shot('lamp');assert.equal(lamp.shot,'桌面');assert.equal(lamp.curtain,0);assert.equal(lamp.dust,0)
  const toggle=async (key,value)=>{
   await p.locator('#pin-'+key).dispatchEvent('click')
   await p.locator('#editor [data-val="'+value+'"]').dispatchEvent('click')
   await p.locator('#editor .close').dispatchEvent('click')
   await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))))
  }
  await toggle('Lamp',0);const off=await shot('dark')
  await toggle('Curtains',1);const day=await shot('daylight')
  await toggle('Lamp',1);const both=await shot('both')
  assert(lamp.luma>off.luma+1&&day.luma>off.luma+2&&both.luma>day.luma+.8)
  assert.equal(day.dust,681);assert.equal(both.dust,day.dust)
  assert(both.opaque>20000)
  await p.screenshot({path:out+'/'+name+'-desk.png'})
  assert.deepEqual(errors,[])
  console.log('PASS',name)
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
