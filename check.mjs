import {World} from './src/physics.js'
import assert from 'node:assert/strict'
function run(settings,n=120){
 const w=Object.assign(new World(),settings)
 for(let i=0;i<n;i++)w.advance()
 const m=w.sample(-.49,1.07,.34),h=w.sample(-2.218,1.27,-.32)
 console.log(settings,'t',w.time,'fan',Math.hypot(...m.slice(0,3)),'radiator',h,'mean',w.mean,'count',w.count,'lit',w.lit)
 assert(w.dust.every(q=>isFinite(q.x+q.y+q.z)))
 return w
}
const base=run({}),shade=run({curtain:0}),high=run({fan:3}),heat=run({heat:100}),window=run({window:100})
const fixed=new World(),original=structuredClone(fixed.dust)
fixed.curtain=0;fixed.measure()
assert.deepEqual(fixed.dust,original)
assert.equal(fixed.lit,0)
fixed.curtain=1;fixed.measure()
assert.equal(fixed.lit,681)
assert(base.thermal.floor.temp>shade.thermal.floor.temp+3)
assert(base.dust.filter((q,i)=>Math.abs(q.y-shade.dust[i].y)>.001).length>100)
assert(shade.lit===0&&base.lit>0)
assert(high.wind>base.wind&&heat.mean>base.mean&&window.mean<base.mean)
assert(!high.dust.some(p=>p.state==='out')&&window.dust.some(p=>p.state==='out'))
assert(new World().tap()===250)
for(const angle of [-35,35])run({angle,fan:3,heat:100,window:100,cup:95},720)
