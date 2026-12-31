// Two independent worlds receive the same interventions. Compare every
// field byte, including pressure and scratch storage, plus physical outputs.
import assert from 'node:assert/strict'
import {World} from './src/physics.js'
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
