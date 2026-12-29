// Measure the two paths in the shipping solver in the same browser process.
// GPU setup and rendering are excluded. Warm each once, then reverse order.
const pw=require(process.env.PW_PATH||'playwright-core'),esbuild=require('esbuild')
const runs=Number(process.env.RUNS||10),steps=Number(process.env.STEPS||82)
const engines=process.argv.length>2?process.argv.slice(2):['chromium','webkit']
;(async()=>{
 const bundle=await esbuild.build({entryPoints:['src/physics.js'],write:false,bundle:true,minify:true,globalName:'entry'})
 for(const engine of engines){
  const b=await pw[engine].launch(require('./launch-options.cjs')(engine))
  try{
   const p=await b.newPage()
   await p.addScriptTag({content:bundle.outputFiles[0].text})
   const results=await p.evaluate(async({runs,steps})=>{
    const variants=[new entry.World({accelerated:false}),new entry.World()]
    if(variants[0].kernel||!variants[1].kernel)throw Error('Expected both solver paths')
    const ms=variants.map(()=>[])
    const config={fan:3,sweep:120,period:4,heat:100,cup:90,window:85,seated:true,lamp:1,bulbPower:100}
    variants.forEach(w=>Object.assign(w,config))
    for(let n=0;n<=runs;n++){
     for(const k of n%2?[1,0]:[0,1]){
      const w=variants[k]
      w.curtain=n%2;w.outside=n%3===0?-5:36
      if(n%4===0)w.tap()
      await new Promise(r=>setTimeout(r,1))
      const start=performance.now()
      for(let i=0;i<steps;i++)w.advance()
      if(n)ms[k].push((performance.now()-start)/steps)
     }
     const [a,b]=variants
     for(const key of ['u','v','w','t','p','d','A','B','C','D']){
      const x=a[key],y=b[key]
      for(let i=0;i<x.length;i++)if(!Object.is(x[i],y[i]))throw Error('Changed '+key+' at '+i)
     }
     for(const key of ['thermal','dust','seed','count','wind','lit','out','available']){
      if(JSON.stringify(a[key])!==JSON.stringify(b[key]))throw Error('Changed '+key)
     }
    }
    return ms
   },{runs,steps})
   const median=values=>{
    const sorted=values.slice().sort((a,b)=>a-b)
    return (sorted[values.length>>1]+sorted[(values.length-1)>>1])*.5
   }
   console.log(JSON.stringify({engine,version:b.version(),runs,steps,identicalAt:runs+1,order:['JS','WASM'],medianMs:results.map(median),samples:results}))
  }finally{await b.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1})
