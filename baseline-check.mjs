// node baseline-check.mjs [HTML] [older/src/effects.js]   (ROUNDS=5)
// Only the size report uses the HTML. Time the working tree in Node, without
// a renderer. Use startup-check, smoothness-check and frame-cost for WebGL.
import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {cpus} from 'node:os'
import {pathToFileURL} from 'node:url'
import {World,thermalGrid} from './src/physics.js'
import {combined} from './src/examples.js'
import wasm from './src/field/grid-code.js'

const rounds=Number(process.env.ROUNDS??5),steps=96,redraws=120
assert(Number.isSafeInteger(rounds)&&rounds>0,'ROUNDS must be a positive integer')

function inventory(file){
 const html=read(file,'utf8'),bytes=Buffer.byteLength
 const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
 assert.equal(scripts.length,1,'Expected one inline application script')
 const js=scripts[0][1],css=html.match(/<style>([\s\S]*?)<\/style>/)[1]
 const groups={materials:['patina','atelier','garden','study'],lighting:['day','shade','filtered','probes']}
 const maps={},parts={}
 const urls=[...js.matchAll(/data:image\/webp;base64,([\w+/=]+)/g)]
 for(const [group,names] of Object.entries(groups)){
  parts[group]=0
  for(const name of names){
   const data=read('assets/'+name+'.webp'),body=data.toString('base64')
   const matches=urls.filter(m=>m[1]===body)
   assert.equal(matches.length,1,name+' must match one embedded WebP')
   maps[name]={raw:data.length,base64:body.length,url:matches[0][0].length}
   parts[group]+=maps[name].url
  }
 }
 assert.equal(urls.length,Object.keys(maps).length,'Unexpected WebP')
 assert.equal(js.split(wasm).length,2,'Expected one embedded grid kernel')
 parts.wasmBase64=wasm.length
 parts.javascript=bytes(js)-parts.materials-parts.lighting-parts.wasmBase64
 parts.css=bytes(css)
 parts.html=bytes(html)-bytes(js)-parts.css
 const webp=Object.values(maps)
 const total=k=>webp.reduce((n,m)=>n+m[k],0)
 return {file,bytes:bytes(html),gzip9:gzipSync(html,{level:9}).length,parts,
  webp:{raw:total('raw'),base64:total('base64'),url:total('url')},maps}
}

// Count newly marked components only. An unchanged version can still retain
// old ranges in Node. A changed version with no ranges requests the full array.
function monitor(fx){
 const buffers=fx.root.children.flatMap(({name,geometry:g})=>
  [...Object.values(g.attributes),g.index].filter(Boolean).map(a=>({name,a,version:a.version})))
 return ()=>{
  const layers={}
  let total=0
  for(const b of buffers){
   const {name,a}=b
   if(a.version===b.version)continue
   b.version=a.version
   const count=a.updateRanges.length?a.updateRanges.reduce((n,r)=>n+r.count,0):a.array.length
   const bytes=count*a.array.BYTES_PER_ELEMENT
   layers[name]=(layers[name]||0)+bytes
   total+=bytes
  }
  return {layers,total}
 }
}

const artifact=inventory(process.argv[2]||'docs/index.html')
let three
try{three=await import('three')}catch(e){
 if(e.code!=='ERR_MODULE_NOT_FOUND'||!e.message.includes("package 'three'"))throw e
}
const current=three&&await import('./src/effects.js')
const older=process.argv[3]
if(older)assert(three,'Comparing effects requires three')
const reference=older&&await import(pathToFileURL(older))
const now=()=>performance.now()
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length
const sorted=a=>a.slice().sort((x,y)=>x-y)
const p95=a=>sorted(a)[Math.ceil(.95*a.length)-1]
function series(a){
 const s=sorted(a),mid=s.length>>1
 const round=x=>+x.toFixed(3)
 return {median:round((s[mid]+s[(s.length-1)>>1])/2),min:round(s[0]),max:round(s.at(-1))}
}

function measure(visual){
 const start=now(),w=new World(),ms={worldInit:now()-start}
 const fx=visual?.effects(new three.Scene())
 const changes=fx&&monitor(fx)
 const state={w,layers:{...combined.layers},look:{...visual?.natural,...combined.look},tracked:null}
 const draw=mix=>fx.draw(state,w.curtain,1440,900,0,mix)
 Object.assign(w,combined.room)
 const t=now()
 for(let i=0;i<combined.ticks;i++){w.advance();fx?.advance(w)}
 ms.preRun=now()-t
 assert.equal(w.tick,combined.ticks)
 let heat=0
 thermalGrid(w,()=>heat++)
 const particles={tick:w.tick,slots:w.dust.length,dust:w.dust.filter(p=>p.state==='air').length,heat}
 let marked
 if(fx){
  draw(1)
  const geometry=name=>fx.root.getObjectByName(name).geometry
  assert.equal(fx.counts.dust,particles.dust)
  assert.equal(fx.counts.heat,heat)
  particles.steam=fx.counts.steam
  particles.tips=geometry('Current tips').drawRange.count
  particles.segments=geometry('Air currents').drawRange.count/6
  assert(particles.steam&&particles.tips&&particles.segments)
  marked={initial:changes()}
  // Alternate only the trail control on a frozen world to isolate ribbon work.
  const begin=now()
  for(let i=0;i<redraws;i++){
   state.look.trail=i%2?combined.look.trail:visual.natural.trail
   draw(1)
  }
  ms.trailRedraw=(now()-begin)/redraws
  assert(changes().layers['Air currents']>0,'Trail control did not update ribbons')
  draw(.5)
  marked.interpolation=changes().total
  assert.equal(marked.interpolation,0,'Same-tick interpolation updated geometry')
 }
 const physics=[],history=[],geometry=[],combinedCpu=[],updates=[]
 for(let i=0;i<steps;i++){
  const a=now()
  w.advance()
  const b=now()
  if(fx){
   fx.advance(w)
   const c=now()
   draw(.5)
   const d=now()
   history.push(c-b);geometry.push(d-c);combinedCpu.push(d-a)
   updates.push(changes().total)
  }
  physics.push(b-a)
 }
 ms.worldStep=mean(physics);ms.worldStepP95=p95(physics)
 if(fx){
  ms.history=mean(history);ms.geometry=mean(geometry)
  ms.stepAndGeometry=mean(combinedCpu);ms.stepAndGeometryP95=p95(combinedCpu)
  marked.meanPerStep=mean(updates)
 }
 return {kernel:w.kernel?'Wasm':'JS',particles,marked,ms}
}

// Warm each version once. Alternate order to reduce bias from background load.
const variants=reference?[current,reference]:[current]
const samples=variants.map(v=>measure(v)),times=variants.map(()=>[])
for(let i=0;i<rounds;i++){
 for(const j of i%2?[...variants.keys()].reverse():variants.keys()){
  const {ms,...sample}=measure(variants[j])
  const {kernel,particles,marked}=samples[j]
  assert.deepEqual(sample,{kernel,particles,marked},'Non-repeatable work across rounds')
  times[j].push(ms)
 }
}
function report(j){
 const runs=times[j]
 return {markedBytes:samples[j].marked??null,
  timingMs:Object.fromEntries(Object.keys(runs[0]).map(k=>[k,series(runs.map(t=>t[k]))]))}
}
const {kernel,particles}=samples[0]
if(reference)assert.deepEqual(samples[1].particles,particles,'Different particle populations')
console.log(JSON.stringify({artifact,node:{version:process.version,platform:process.platform,arch:process.arch,
 cpu:cpus()[0]?.model,kernel,three:three?.REVISION??null,scene:'combined',rounds,steps,preRunSteps:combined.ticks,
 trailRedraws:current?redraws:0,particles,...report(0)},
 reference:reference?{effects:older,...report(1)}:undefined,
 skipped:[...(!current?['three missing: effects, geometry and buffer updates']:[]),
 'Browser startup, moving FPS, frame intervals and GPU cost require WebGL']},null,2))
