import {orientation} from './fan.js'
import {step} from './physics.js'

// Draw in the interval between two *completed* steps. The integration grid,
// instruments, random sequence and layer histories never see a partial step.
// The clock also serves as a continuity guard across pause, reset and undo.
export function presentation(){
 let source=null,tick=-1,hereYaw,hereTilt
 const sample=new Float64Array(4)
 const draft=w=>{
  w.sample(-2.21,1.106,-.345,sample)
  return Math.min(1,Math.hypot(sample[0],sample[1],sample[2]))
 }
 const prev={thermal:{}},frame={thermal:{}}
 let zones
 function before(w){
  source=w;tick=w.tick
  prev.yaw=w.yaw;prev.angle=w.angle;prev.phase=w.phase
  prev.cup=w.cup;prev.draft=draft(w)
  if(!zones){
   zones=Object.keys(w.thermal)
   for(const k of zones)frame.thermal[k]={temp:0}
  }
  for(const k of zones)prev.thermal[k]=w.thermal[k].temp
 }
 function after(w){hereYaw=w.yaw;hereTilt=w.angle}
 function blend(w,seconds){
  if(source!==w||tick+1!==w.tick)return 1
  return Math.max(0,Math.min(1,seconds/step))
 }
 function reset(){source=null}
 const lerp=(a,b,t)=>a+(b-a)*t
 function sampleAt(w,t){
  if(t===1||source!==w||tick+1!==w.tick)return w
  // A manual adjustment between steps is effective immediately. The blade
  // always rotates forward, including when the phase wraps from 2π to 0.
  frame.yaw=hereYaw===w.yaw?lerp(prev.yaw,w.yaw,t):w.yaw
  frame.angle=hereTilt===w.angle?lerp(prev.angle,w.angle,t):w.angle
  frame.phase=(prev.phase+w.speed*step*5.15*t)%(2*Math.PI)
  frame.time=(tick+t)*step
  frame.draft=lerp(prev.draft,draft(w),t)
  frame.pose=frame.yaw===w.yaw&&frame.angle===w.angle?w.pose:orientation(frame)
  frame.cup=lerp(prev.cup,w.cup,t)
  for(const k of zones)frame.thermal[k].temp=lerp(prev.thermal[k],w.thermal[k].temp,t)
  return frame
 }
 return {before,after,reset,blend,sampleAt,draft}
}
