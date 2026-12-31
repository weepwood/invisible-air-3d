// One pose for the neck, impeller, anemometer, motor and emitted streamlines.
// Lengths are in metres. The blade axis is local +Z and yaw is around Y.
export const fanMount={x:-1.12,y:1.069,z:-.04,heading:1.13}
export const rad=Math.PI/180
export function orientation(w){
 const h=fanMount.heading+w.yaw*rad,p=w.angle*rad
 const sin=Math.sin(h),cos=Math.cos(h),up=Math.sin(p),flat=Math.cos(p)
 const x=fanMount.x-.031*sin,y=fanMount.y,z=fanMount.z-.031*cos
 const dx=sin*flat,dy=up,dz=cos*flat
 return {x,y,z,dx,dy,dz,sin,cos,flat,
  at(distance,right=0,above=0){
   const along=distance*flat-above*up
   return [x+along*sin+right*cos,y+distance*up+above*flat,z+along*cos-right*sin]
  }}
}
export function arc(w,width){
 // Keep the current direction on release, and the current arm of the
 // sinusoid on a range change. A narrower setting returns at finite speed.
 w.aim=null
 const old=w.sweep
 w.sweep=width
 if(!width)return
 const fraction=Math.max(-1,Math.min(1,w.yaw/(width*.5)))
 let phase=Math.asin(fraction)
 if(old&&Math.cos(w.swingPhase)<0)phase=Math.PI-phase
 w.swingPhase=phase
}
// The mechanical stops bound the targets. Aim just above the table surface
// for the lamp, or at shoulder height for a person sitting at the desk.
export const directions={front:[0,0],seat:[35,10],lamp:[60,5]}
export function aim(w,key,snap){
 arc(w,0)
 const [yaw,angle]=directions[key]
 if(snap){
  w.yaw=yaw;w.angle=angle;w.pose=orientation(w)
 }else w.aim={yaw,angle}
}
export function rotate(w,dt){
 const t=w.fan>w.speed?.26:.4
 w.speed+=(w.fan-w.speed)*(1-Math.exp(-dt/t))
 if(w.speed<.002&&!w.fan)w.speed=0
 w.phase=(w.phase+w.speed*dt*5.15)%(2*Math.PI)
 if(w.aim){
  for(const k of ['yaw','angle']){
   const distance=w.aim[k]-w[k]
   w[k]=Math.abs(distance)<=dt*80?w.aim[k]:w[k]+Math.sign(distance)*dt*80
  }
  if(w.yaw===w.aim.yaw&&w.angle===w.aim.angle)w.aim=null
 }
 if(w.sweep&&w.speed&&w.fan){
  w.swingPhase=(w.swingPhase+2*Math.PI*dt/w.period)%(2*Math.PI)
  const target=w.sweep*.5*Math.sin(w.swingPhase)
  w.yaw+=Math.max(-dt*100,Math.min(dt*100,target-w.yaw))
 }
 w.pose=orientation(w)
}
export function drive(w,indices,x,y,z){
 if(!w.speed)return
 const p=w.pose,force=w.speed*.61
 const {A,B,C}=w
 for(const i of indices){
  const rx=x[i]-p.x,ry=y[i]-p.y,rz=z[i]-p.z
  const axial=rx*p.dx+ry*p.dy+rz*p.dz
  if(axial<-.47||axial>.76)continue
  const r2=Math.max(0,rx*rx+ry*ry+rz*rz-axial*axial)
  if(r2>.43)continue
  // The discharge follows the blade disk. The momentum field downstream
  // remains free to advect even after the fan has turned away.
  const behind=axial<0
  // Squared spread in m². Keep the near jet close to the blade radius,
  // let it broaden and shed axial speed and spin beyond the guard.
  const spread=behind?.106:.020+.055*axial
  const envelope=behind?.103*(1+axial/.47):.51*Math.min(1,(.76-axial)/.27)
  const strength=envelope*Math.exp(-r2/spread)*Math.min(1,w.speed*2)
  const velocity=behind?force*.32:force*(1-.06*axial)*(1-.29*Math.exp(-r2/.005-axial*5))
  const swirl=behind?0:.60*force*(1-axial/.76)
  A[i]+=(velocity*p.dx+swirl*(p.dy*rz-p.dz*ry)-A[i])*strength
  B[i]+=(velocity*p.dy+swirl*(p.dz*rx-p.dx*rz)-B[i])*strength
  C[i]+=(velocity*p.dz+swirl*(p.dx*ry-p.dy*rx)-C[i])*strength
 }
}
