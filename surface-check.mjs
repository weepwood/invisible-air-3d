// Exact-time sanity checks. Browser playback tests separately verify that
// the drawing buffer, antialiasing, still captures and lane positions agree.
import {presentation} from './src/presentation.js'
import {displayPixelRatio} from './src/resolution.js'
import {penumbra} from './src/penumbra.js'
import {World,step} from './src/physics.js'
import assert from 'node:assert/strict'
const clock=presentation(),w=Object.assign(new World(),{fan:3,angle:5,phase:6.22,speed:3,sweep:120,period:4,window:75,heat:100,seated:true})
assert.equal(clock.blend(w,step/2),1)
assert.equal(displayPixelRatio(1440,1),1)
assert.equal(displayPixelRatio(1440,2),2050/1440)
assert.equal(displayPixelRatio(390,3),1.55)
assert.equal((penumbra.live.match(/float delta=/g)||[]).length,8)
assert.equal((penumbra.live.match(/sum\+=texture2DCompare/g)||[]).length,24)
assert(penumbra.fixed.includes('j<8')&&penumbra.fixed.includes('j<24'))
for(let i=0;i<126;i++){
 const prev={yaw:w.yaw,phase:w.phase,bulb:w.thermal.bulb.temp}
 clock.before(w);w.advance();clock.after(w)
 const lock=[w.time,w.yaw,w.phase,w.cup,w.thermal.bulb.temp,w.seed,w.dust[240].x]
 assert.equal(clock.sampleAt(w,1),w)
 for(const f of [0,.125,.25,.5,.75,.875,.99999]){
  const t=clock.blend(w,f*step)
  const p=clock.sampleAt(w,t)
  assert(Math.abs(p.yaw-(prev.yaw+(w.yaw-prev.yaw)*f))<1e-9)
  assert(Math.abs(p.phase-(prev.phase+step*w.speed*5.15*f)%(2*Math.PI))<1e-9)
  assert(Math.abs(p.time-(i+f)*step)<1e-9)
  assert(Math.abs(p.thermal.bulb.temp-(prev.bulb+(w.thermal.bulb.temp-prev.bulb)*f))<1e-9)
  assert(Math.abs(Math.hypot(p.pose.dx,p.pose.dy,p.pose.dz)-1)<1e-10)
 }
 assert.deepEqual([w.time,w.yaw,w.phase,w.cup,w.thermal.bulb.temp,w.seed,w.dust[240].x],lock)
}
w.yaw=-59;w.angle=-15
assert.equal(clock.sampleAt(w,.1).yaw,-59)
assert.equal(clock.sampleAt(w,.1).angle,-15)
assert.equal(clock.blend(new World(),.3*step),1)
w.advance();assert.equal(clock.blend(w,.5*step),1)
clock.reset();assert.equal(clock.blend(w,0),1)
console.log('PASS full-size display, 8 + 24 taps, phase wrap, yaw, heat, direct control and timeline isolation')
