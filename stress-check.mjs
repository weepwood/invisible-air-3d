// Two simulated minutes, changing appliances, occupancy and weather every ten seconds.
import {World,capacity} from './src/physics.js'
import {aim,arc} from './src/fan.js'
import {stations,readings} from './src/measurements.js'
import assert from 'node:assert/strict'
const w=new World()
let out=0, lifted=0, topV=0, topT=-100, bottomT=100
const finite=Number.isFinite
for(let i=0;i<120*24;i++){
 if(i%240===0){
  const n=i/240
  w.window=[100,0,50,100,1,0][n%6]
  w.fan=[3,1,2,3,3,0][n%6];w.seated=!!(n%2)
  w.angle=[35,-35,5][n%3];w.lamp=!(n%3); w.bulbPower=100
  w.cup=[22,95,45][n%3];w.curtain=n%2;w.outside=[36,-5,22][n%3];w.heat=[0,100,50,20][n%4]
  w.period=[4,12,6][n%3]
  if(n%6<3)arc(w,[60,90,120][n%6])
  else aim(w,['lamp','seat','front'][n%3],false)
  lifted+=w.tap()
 }
 w.advance()
 assert( Math.abs(w.yaw)<=60.00001 && Math.abs(w.angle)<=35.00001 )
 if(i%24===23){
  assert(w.dust.length===capacity&&w.dust.every(p=>finite(p.x)&&finite(p.y)&&finite(p.z)&&finite(p.distance)&&p.y>.023))
  let exited=w.dust.filter(p=>p.state==='out').length
  assert(exited>=out)
  if(!w.window)assert.equal(exited,out)
  out=exited
  for(const f of ['u','v','w','t'])assert(w[f].every(finite))
  for(const body of Object.values(w.thermal))assert(Object.values(body).every(finite))
  for(const s in stations){
   let trail=w.meters.at(w,s)
   assert.equal(trail.count,Math.min(i+2,289))
   for(let k of ['speed','temp'])assert(readings(trail,k).every(finite))
  }
  for(let j=0;j<w.t.length;j++){topT=Math.max(topT,w.t[j]);bottomT=Math.min(bottomT,w.t[j]);topV=Math.max(topV,Math.hypot(w.u[j],w.v[j],w.w[j]))}
 }
}
assert(out>0&&lifted>1000)
console.log('PASS 120 s with changing devices, air, 12 reservoirs and bounded probe history',{topV,bottomT,topT,out,lifted,particles:w.dust.length})
