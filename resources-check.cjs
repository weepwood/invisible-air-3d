const pw=require(process.env.PW_PATH||"playwright-core"),path=require('node:path')
const assert=require('node:assert/strict'),{pathToFileURL}=require('node:url')
const engine=process.argv[2]||'chromium'
;(async()=>{
 const b=await pw[engine].launch(require('./launch-options.cjs')(engine))
 try{
  const p=await b.newPage({viewport:{width:920,height:600},reducedMotion:'reduce',offline:engine!=='webkit'})
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
  await p.route(/^https?:/,r=>{errors.push(r.request().url());r.abort()})
  await p.goto(pathToFileURL(path.resolve(process.argv[3]||'dist/Invisible-Air-3D.html')).href)
  await p.waitForFunction(()=>window.ready)
  const reports=[]
  for(let n=0;n<12;n++){
   await p.setViewportSize(n%2?{width:920,height:600}:{width:390,height:844})
   const result=await p.evaluate(async n=>{
    const {state,renderer,ui,backdrop}=air
    const act=s=>document.querySelector(s).click()
    const idle=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    await idle()
    act('#more');act('#models')
    await idle()
    for(const key of ['Curtains','Desk','Fan']){
     act('[data-m="'+key+'"]');await idle()
    }
    act('#closeModel');await idle()
    act('#fanSwing')
    for(let i=0;i<5;i++)air.advance()
    ui.sync();await idle()
    act('#lampPower');act('#heat');await idle()
    act('#more');act('#reset');await idle()
    for(let i=0;i<2;i++)air.advance()
    ui.sync();await idle()
    return {n,mem:{...renderer.info.memory,programs:renderer.info.programs.length},calls:renderer.info.render.calls,
     gl:renderer.getContext().getError(),cache:{...backdrop.stats},nodes:document.querySelectorAll('*').length}
   },n)
   reports.push(result)
   console.log(JSON.stringify(result))
   assert.equal(result.gl,0)
   assert(result.calls<=10)
   if(n>=4){
    assert.deepEqual(result.mem,reports[n-2].mem)
    assert.equal(result.nodes,reports[n-2].nodes)
   }
  }
  assert.deepEqual(errors,[])
  console.log('PASS',engine,'12 repetitions and stable GPU resource and DOM counts after warmup')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
