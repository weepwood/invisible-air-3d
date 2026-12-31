// Fixed seed 372. Prescribe uniform air for the first three experiments,
// then exercise the ordinary coupled solver, picking history and counters.
import assert from 'node:assert/strict'
import * as T from 'three'
import {World,step} from './src/physics.js'
import {blocked} from './src/obstacles.js'
import {effects,natural} from './src/effects.js'

const groups=ps=>[0,1,2].map(i=>ps.filter(p=>(p.diameter<6?0:p.diameter<14?1:2)===i))
const means=(g,fn)=>g.map(a=>a.reduce((v,p)=>v+fn(p),0)/a.length)
const counts=(g,fn)=>g.map(a=>a.filter(fn).length)
const close=(a,b)=>assert(Math.abs(a-b)<1e-10,a+' vs '+b)
const tau=p=>.06+.09*(p.diameter**2-4)/(26**2-4)
const drop=(p,t)=>.0000301*p.diameter**2*(t-tau(p)*(1-Math.exp(-t/tau(p))))
const fx=effects(new T.Scene()),trail=fx.root.getObjectByName('Selected particle path').geometry
const look={...natural,steam:false},layers={dust:false,wind:false,heat:false}

function watch(w,tracked){
 const view={w,tracked,look,layers},history=[],gone=new Uint8Array(6101)
 function check(){
  const totals={air:0,reserve:0,desk:0,shelf:0,floor:0,out:0}
  let rug=0
  for(let i=0;i<w.dust.length;i++){
   const p=w.dust[i]
   assert(p.id===i+1&&Number.isFinite(p.x+p.y+p.z+p.distance))
   totals[p.state]++
   if(p.state==='floor'&&Math.abs(p.x-.08)<1.58&&Math.abs(p.z-.96)<.75)rug++
   if(p.state==='out')gone[p.id]=1
   else assert(!gone[p.id])
   if(p.state==='desk'||p.state==='floor'||p.state==='shelf')assert(p.vx===0&&p.vy===0&&p.vz===0)
   if(w.window)assert(!blocked(p.x,p.y,p.z))
  }
  assert.equal(Object.values(totals).reduce((a,b)=>a+b),6100)
  assert.equal(totals.air,w.count)
  assert.equal(totals.out,w.out)
  assert.equal(totals.reserve+rug,w.available)
  // Compare the selected ribbon with an independent list, including the
  // interpolation predecessor through ring wrap and the first frame of a lift.
  history.push([tracked.x,tracked.y,tracked.z].map(Math.fround))
  if(history.length>41)history.shift()
  fx.draw(view,w.curtain,1440,900)
  const start=Math.max(0,history.length-40)
  assert.equal(trail.drawRange.count,(history.length-start-1)*6)
  if(history.length<2)return
  const {position,prior}=trail.attributes
  for(let i=start;i<history.length;i++)for(let j=0;j<3;j++){
   const at=(i-start)*6+j
   assert.equal(position.array[at],history[i][j])
   assert.equal(prior.array[at],history[Math.max(0,i-1)][j])
  }
 }
 check()
 return {
  advance(n){for(let i=0;i<n;i++){w.advance();check()}},
  lift(){fx.burst(w);history.length=0;check()}
 }
}
function still(){
 const w=new World()
 w.solve=()=>{}
 w.u.fill(0);w.v.fill(0);w.w.fill(0)
 return w
}
{
 const w=still(),air=w.dust.filter(p=>p.state==='air'),g=groups(air)
 assert.equal(w.seed,2127131261)
 assert.deepEqual(g.map(a=>a.length),[2073,1494,1533])
 const mask=fx.visible(w,{...look,density:10}).slice()
 assert.equal(mask.reduce((a,b)=>a+b),510)
 const size=means(g,p=>p.size)
 assert(size[0]<size[1]&&size[1]<size[2]&&size[2]/size[0]<1.2)
 for(const p of air)Object.assign(p,{x:0,y:1.5,z:1})
 const run=watch(w,air[0])
 run.advance(240)
 for(const p of air){
  close(1.5-p.y,drop(p,10));close(p.vy,-p.fall)
  assert(p.vy<0&&p.x===0&&p.z===1)
 }
 console.log('PASS still, mean drop in mm',means(g,p=>1000*(1.5-p.y)),'size',size)
 for(const speed of [1,0]){
  w.u.fill(speed)
  for(const n of [1,5]){
   run.advance(n)
   const t=(n===1?1:6)*step
   for(const p of air){
    const decay=Math.exp(-t/tau(p)),peak=1-Math.exp(-6*step/tau(p))
    const vx=speed?1-decay:peak*decay
    close(p.vx,vx);close(p.x,(speed?t:6*step)-tau(p)*vx)
   }
   console.log('PASS gust',w.tick,means(g,p=>p.vx))
  }
 }
 assert.deepEqual(fx.visible(w,{...look,density:10,brightness:200}),mask)
}
{
 const w=still(),air=w.dust.filter(p=>p.state==='air'),g=groups(air)
 const height=air.map(p=>.12*(p.x+2.43)/4.86)
 for(const p of air)Object.assign(p,{x:0,y:.825+height[p.id-1],z:-1.31})
 const run=watch(w,air[0])
 for(const n of [24,96,120]){
  run.advance(n)
  for(const p of air){
   const remaining=height[p.id-1]-drop(p,w.time)
   assert.equal(p.state,remaining<=0?'desk':'air')
   close(p.y,.825+Math.max(remaining,0))
  }
  console.log('PASS desk',w.time,counts(g,p=>p.state==='desk'))
 }
}
{
 // End just inside the desk after missing the top, or just outside after
 // hitting it. Both cases must use the intersection, not the endpoint.
 const w=still(),[a,b,c]=w.dust
 Object.assign(a,{x:-.74,y:.828,z:-1.31,vx:1,vy:-1})
 Object.assign(b,{x:-.70,y:.828,z:-1.31,vx:-1,vy:-1})
 Object.assign(c,{x:1.9,y:2.613,z:-1.6,vy:-1})
 watch(w,b).advance(2)
 assert(a.state==='air'&&a.x<=-.72&&a.y<.825)
 assert(b.state==='desk'&&b.x>-.72&&b.y===.825)
 assert(c.state==='shelf'&&c.y===2.61)
 console.log('PASS desk edge and bookcase top')
}
{
 const w=new World(),lifted=w.dust.slice(5100),g=groups(lifted)
 for(let i=0;i<4;i++){
  assert.equal(w.tap(),250);fx.burst(w)
  assert.equal(w.count,5350+250*i);assert.equal(w.available,750-250*i)
 }
 assert.equal(w.seed,89677918)
 const p=lifted.find(p=>p.diameter>24),run=watch(w,p)
 for(const n of [24,96,120]){
  run.advance(n)
  const h=means(g,p=>p.y)
  assert(h[0]>h[1]&&h[1]>h[2])
  console.log('PASS rug',w.time,h,counts(g,p=>p.state==='floor'))
 }
 const {x,z}=p,n=w.available
 assert(p.state==='floor'&&n>0&&n<250)
 assert.equal(w.tap(),n);assert(w.liftedIds.includes(p.id))
 assert(p.x===x&&p.z===z&&p.state==='air')
 run.lift();run.advance(2)
 console.log('PASS renewed lift at contact point',n)
}
{
 const w=Object.assign(new World(),{fan:3,sweep:120,period:4,heat:100,cup:90,window:85,seated:true,lamp:1})
 const run=watch(w,w.dust.find(p=>p.y>1.5&&p.z>1)),out=[]
 for(let i=0;i<10;i++){
  w.curtain=i%2===0?0:1;w.outside=i%3===0?-5:36
  if(i%4===0){assert.equal(w.tap(),250);fx.burst(w)}
  run.advance(72);out.push(w.out)
 }
 assert(w.out>0)
 console.log('PASS 6100 IDs, history and cumulative exits',out)
}
