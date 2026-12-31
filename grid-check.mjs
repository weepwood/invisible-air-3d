// Two independent worlds receive the same interventions. Compare every
// field byte, including pressure and scratch storage, plus physical outputs.
import assert from 'node:assert/strict'
import {World} from './src/physics.js'
import {combined} from './src/examples.js'
const a=new World({accelerated:false}),b=new World(),c=new World()
assert(!a.kernel&&b.kernel&&c.kernel)
assert.notEqual(b.u.buffer,c.u.buffer)
const keys=['u','v','w','t','p','d','A','B','C','D']
const values=['dust','thermal','surfaceTemp','ventFlux','tick','time','mean','wind','seed','lit','count','available','out','cup','yaw','phase','angle','speed']
const times=[[],[]]
function same(){
 for(const k of keys){
  const x=a[k],y=b[k]
  assert.equal(Buffer.compare(Buffer.from(x.buffer,x.byteOffset,x.byteLength),Buffer.from(y.buffer,y.byteOffset,y.byteLength)),0,k+' '+a.tick)
 }
 for(const k of values)assert.deepEqual(a[k],b[k],k+' '+a.tick)
 assert.equal(b.out,b.dust.filter(q=>q.state==='out').length)
 assert.equal(b.available,b.dust.filter(q=>q.state==='reserve'||q.state==='floor'&&Math.abs(q.x-.08)<1.58&&Math.abs(q.z-.96)<.75).length)
}
same()
const worlds=[a,b],runs=12,steps=80
for(let i=0;i<runs;i++){
 for(const j of i%2?[0,1]:[1,0]){
  const w=worlds[j]
  Object.assign(w,{fan:i===8?0:3,angle:i%2?5:-15,sweep:i%3?90:120,period:4+i%6,heat:i%4===1?0:100,cup:i%2?93:58,
   window:[75,100,5,0,65][i%5],seated:!!(i%3),lamp:!!(i%4),bulbPower:100,curtain:i%2,outside:i%3===0?-5:36})
  if(i%2===0)w.tap()
  const start=performance.now()
  for(let n=0;n<steps;n++)w.advance()
  if(i)times[j].push((performance.now()-start)/steps)
 }
 same()
}
assert.equal(c.tick,0)
const wasm=globalThis.WebAssembly
let fallback
try{
 globalThis.WebAssembly=undefined
 const {bindGrid}=await import('./src/field/grid.js?unsupported')
 fallback=bindGrid({},new Int32Array(),new Uint8Array(30720),new Float32Array(30720))
}finally{globalThis.WebAssembly=wasm}
assert.equal(fallback,null)
const median=a=>a.slice().sort((u,v)=>u-v)[a.length>>1]
console.log('PASS independent rooms,',a.tick,'steps,',runs,'checked states, JS fallback with WebAssembly disabled')
console.log(JSON.stringify({stepMs:times.map(median),samples:times}))

// On the initial cell-centred grid only solids are exactly 22 °C.
// Reconstruct the pressure stencil independently of the solver's row runs.
const fluid=c.t.map(t=>+(t!==22)),cells=[]
for(let i=0;i<fluid.length;i++)if(fluid[i])cells.push(i)
assert.equal(cells.length,24138)
const sweeps={4:0,7:0,10:0},project=c.kernel.project
let rounds
c.kernel.project=()=>{rounds=project()}
Object.assign(c,combined.room)
const {u,v,w,p,d,A,B,C}=c
const div=(a,b,c,i)=>4*(a[i+1]-a[i-1]+b[i+40]-b[i-40]+c[i+960]-c[i-960])
const offsets=[1,-1,40,-40,960,-960]
for(let n=1;n<=combined.ticks;n++){
 c.advance()
 assert(rounds in sweeps)
 sweeps[rounds]++
 let error=0,rhs=0
 for(const i of cells){
  let r=d[i]
  for(const k of offsets)if(fluid[i+k])r+=p[i+k]-p[i]
  error+=r*r;rhs+=d[i]*d[i]
 }
 // Use exact neighbour counts here, allowing for Float32 reciprocal weights.
 const relative=Math.sqrt(error/rhs)
 if(rounds<10)assert(relative<=.070001)
 if(n!==96)continue
 let raw=0,out=0,peak=0
 for(const i of cells){
  if(!fluid[i-1]||!fluid[i+1])assert.equal(u[i],0)
  if(!fluid[i-40]||!fluid[i+40])assert.equal(v[i],0)
  if(!fluid[i-960]||!fluid[i+960])assert.equal(w[i],0)
  const value=div(u,v,w,i)
  raw+=div(A,B,C,i)**2;out+=value**2;peak=Math.max(peak,Math.abs(value))
 }
 const rms=Math.sqrt(out/cells.length)
 assert(out<raw&&rms<.04&&peak<1&&relative<.07)
 console.log('PASS combined projection', {sweeps,input:Math.sqrt(raw/cells.length),rms,peak,relative})
}
assert(Object.values(sweeps).every(n=>n>0))

// A purely wall-normal source must not create a pressure gradient or
// drive any interior velocity. The unprojected source remains observable.
for(const field of [A,B,C,p])field.fill(0)
const wall=1+12*40+16*960
A[wall]=1
assert.equal(project(),4)
assert.equal(A[wall],1)
for(const field of [d,p,u,v,w])assert(field.every(value=>value===0))
console.log('PASS wall-normal input, zero RHS and early exit')
