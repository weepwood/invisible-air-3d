import {blocked,resistance} from './obstacles.js'
import {bindGrid} from './field/grid.js'
import {measurements} from './measurements.js'
import {orientation,rotate,drive} from './fan.js'
import {heatMap,thermalState,exhaust} from './thermal.js'
// Metres, seconds. Cell centres in x [-2.5,2.5], y [0,3], z [-2,2].
// A coarse educational grid. Velocity and temperature are advected independently.
const X=40,Y=24,Z=32,S=X*Y,N=S*Z,H=.125,field=()=>new Float32Array(N)
export const step=1/24
export const suspended=5100,capacity=suspended+1000
const clamp=(a,l,h)=>a<l?l:a>h?h:a,solid=new Uint8Array(N),cx=field(),cy=field(),cz=field()
// The two ambient terms depend on (Y,Z) and X respectively.
// Reuse their values across each line but keep double precision until the
// final assignment, so the advection step remains bit-for-bit deterministic.
const ambient={east:new Float64Array(Y*Z),north:new Float64Array(X)}
const domain=[],blowers=[]
const sum=field()
const overDesk=(x,z)=>x>-.72&&x<1.34&&Math.abs(z+1.31)<.42
const overShelf=(x,z)=>x>1.44&&z< -1.36
export const bounds=(x,y,z)=>overDesk(x,z)&&(y>.59&&y<.825||y>.39&&y<.65&&Math.abs(x-.31)>.49||y<.46&&Math.abs(Math.abs(x-.31)-.86)<.054&&Math.abs(Math.abs(z+1.31)-.3)<.05)
for(let i=0;i<N;i++){
 const a=i%X,b=(i/X|0)%Y,c=i/S|0
 const x=cx[i]=(a+.5)*H-2.5,y=cy[i]=(b+.5)*H,z=cz[i]=(c+.5)*H-2
 solid[i]=+(a===0||a===X-1||!b||b===Y-1||!c||c===Z-1||bounds(x,y,z)||overShelf(x,z)&&y<2.61)
 if(solid[i])continue
 domain.push(i)
 if((x+1.12)**2+(z+.04)**2+(y-1.069)**2<1.15)blowers.push(i)
}
for(const i of domain)sum[i]=1/(6-solid[i-1]-solid[i+1]-solid[i-X]-solid[i+X]-solid[i-S]-solid[i+S])
const fluid=Int32Array.from(domain)
// Each triple encodes a contiguous, unobstructed run along X as
// [start, exclusive end, row]. Never cross a wall, a desk or a row end.
// Pressure relaxation must visit cells in the original increasing order.
function fluidRows(){
 const ranges=[]
 for(let k=0;k<fluid.length;){
  const first=fluid[k++],row=first/X|0,limit=(row+1)*X
  while(k<fluid.length&&fluid[k]<limit&&fluid[k]===fluid[k-1]+1)k++
  ranges.push(first,fluid[k-1]+1,row)
 }
 return Int32Array.from(ranges)
}
const rows=fluidRows()
// Queries stay in the small grid, so reuse truncated cell indices for
// the local fractions instead of three floating-point remainders.
function interp(A,i,f,g,h){
 const a=i+X,b=i+S,c=b+X
 return ((A[i]*(1-f)+A[i+1]*f)*(1-g)+(A[a]*(1-f)+A[a+1]*f)*g)*(1-h)+((A[b]*(1-f)+A[b+1]*f)*(1-g)+(A[c]*(1-f)+A[c+1]*f)*g)*h
}
export function beam(x,y,z){
 const a=y+(x+2.5)*.675-1.75,b=z-(x+2.5)*.12+.32
 return clamp((.87-Math.abs(a))*6,0,1)*clamp((.99-Math.abs(b))*6,0,1)
}
const available=p=>p.state==='reserve'||(p.state==='floor'&&Math.abs(p.x-.08)<1.58&&Math.abs(p.z-.96)<.75)
// Stretch the response to visible timescales at 24 Hz. Interpolate in d²
// across 2–26 µm without jumps at the measurement bands.
const inertia=d=>(d*d-4)/672
const responseTime=k=>.06+.09*k
const drag=resistance(fluid,cx,cy,cz,H)
const exchange=heatMap(fluid,cx,cy,cz,beam)
export class World{
 constructor({accelerated=true}={}){
  this.kernel=accelerated&&X===40&&Y===24&&Z===32&&H===.125&&step===1/24?bindGrid(this,rows,solid,sum):null
  if(!this.kernel){
   this.u=field();this.v=field();this.w=field();this.t=field()
   this.p=field();this.d=field();this.A=field();this.B=field();this.C=field();this.D=field()
  }
  this.t.fill(22);this.D.fill(22)
  this.seed=372;this.tick=0;this.time=0;this.fan=0;this.angle=0;this.speed=0;this.phase=0;this.heat=0
  this.cup=68;this.window=0;this.curtain=1;this.lamp=true;this.bulbPower=75
  this.yaw=0;this.sweep=0;this.swingPhase=0;this.period=8;this.pose=orientation(this)
  this.seated=false;this.outside=14;this.indoorAtWindow=22;this.thermal=thermalState()
  for(const i of fluid){
   this.u[i]=.027*Math.sin(3*cz[i]+cy[i]);this.w[i]=.025*Math.cos(3*cx[i]+cy[i])
   this.v[i]=.015*Math.cos(3*cz[i]+cx[i]);this.t[i]+=.18*(cy[i]-1.5)
  }
  this.dust=[]
  for(let i=0;i<capacity;i++){
   let x,y,z
   do{x=this.rand()*4.86-2.43;y=this.rand()*2.86+.08;z=this.rand()*3.86-1.93}while(bounds(x,y,z)||overShelf(x,z))
   // Shift out by one fin depth without changing IDs or the random stream.
   if(blocked(x,y,z))x+=.16
   const diameter=2+this.rand()**2*24,tau=responseTime(inertia(diameter))
   const response=1-Math.exp(-step/tau),travel=step-tau*response
   const size=(.42+this.rand()**2*1.6)*(1+.0075*(diameter-10))
   this.dust.push({x,y,z,id:i+1,vx:0,vy:0,vz:0,diameter,fall:.0000301*diameter*diameter,
    response,travel,size,state:i<suspended?'air':'reserve',distance:0})
  }
  this.measure()
  this.meters=measurements();this.meters.capture(this)
 }
 rand(){this.seed=this.seed*16807%2147483647;return this.seed/2147483647}
 sample(x,y,z,out=[]){
  const a=clamp((x+2.5)*8-.5,1,37.99),b=clamp(y*8-.5,1,21.99),c=clamp((z+2)*8-.5,1,29.99)
  const i=(a|0)+(b|0)*X+(c|0)*S
  const f=a-(a|0),g=b-(b|0),h=c-(c|0)
  out[0]=interp(this.u,i,f,g,h);out[1]=interp(this.v,i,f,g,h)
  out[2]=interp(this.w,i,f,g,h);out[3]=interp(this.t,i,f,g,h)
  return out
 }
 measure(){
  this.measuredTick=this.tick;this.measuredCurtain=this.curtain
  let t=0,s=0,n=0,l=0,remaining=0,out=0
  for(const i of fluid){t+=this.t[i];s+=Math.sqrt(this.u[i]**2+this.v[i]**2+this.w[i]**2)}
  for(const p of this.dust){
   if(p.state==='air'){n++;if(this.curtain&&beam(p.x,p.y,p.z)>.5)l++}
   else if(p.state==='out')out++
   else if(available(p))remaining++
  }
  this.available=remaining;this.out=out
  this.mean=t/fluid.length;this.wind=s/fluid.length;this.count=n;this.lit=l
 }
 tap(){
  this.liftedIds=[]
  let n=0
  for(const p of this.dust){
   if(!available(p))continue
   // Keep the five draws per lift, but only distribute new reserve grains.
   const x=this.rand()*2.92-1.4,z=this.rand()*1.35+.28
   if(p.state==='reserve'){p.x=x;p.z=z}
   // In still air the impulse contributes v0*tau to travel. Give heavy
   // grains a shorter throw even though they retain momentum longer.
   const k=inertia(p.diameter),kick=(.09-.045*k)/responseTime(k)
   p.state='air';p.y=.036;p.vy=(.78+this.rand()*1.8)*kick
   p.vx=(this.rand()-.5)*kick;p.vz=(this.rand()-.5)*kick
   this.liftedIds.push(p.id)
   if(++n===250)break
  }
  if(n)for(const i of fluid)if(cy[i]<.38&&Math.abs(cz[i]-.95)<.62&&Math.abs(cx[i]-.08)<1.46)this.v[i]+=.33*this.rand()
  this.measure();return n
 }
 solve(){
  const {u,v,w,t,p,d,A,B,C,D}=this,dt=step/H
  const {east,north}=this.kernel||ambient
  for(let j=0;j<east.length;j++){const i=j*X;east[j]=.00065*Math.sin(cz[i]*4+this.time*.31+cy[i])}
  for(let i=0;i<north.length;i++)north[i]=.00051*Math.cos(cx[i]*4-this.time*.22)
  // The field stays in place. Both implementations expose the same
  // Float32Arrays to the fan, reservoirs, dust, probes and tracer history.
  if(this.kernel)this.kernel.transport()
  else for(let k=0;k<rows.length;k+=3){
   const row=rows[k+2],iy=row%Y,iz=row/Y|0,lo=row*X,drift=east[row]
   for(let i=rows[k],end=rows[k+1];i<end;i++){
    const ix=i-lo,a=clamp(ix-u[i]*dt,.05,38.95),b=clamp(iy-v[i]*dt,.05,22.95),c=clamp(iz-w[i]*dt,.05,30.95)
    const j=(a|0)+(b|0)*X+(c|0)*S,f=a-(a|0),g=b-(b|0),h=c-(c|0)
    const temp=interp(t,j,f,g,h)
    A[i]=interp(u,j,f,g,h)*.988+drift
    B[i]=interp(v,j,f,g,h)*.988+.0021*(temp-22)
    C[i]=interp(w,j,f,g,h)*.988+north[ix]
    // Mix the backtraced parcel with its six neighbours using positive weights.
    D[i]=temp+.012*(t[i-1]+t[i+1]+t[i-X]+t[i+X]+t[i-S]+t[i+S]-6*temp)+.00038*(22-temp)
   }
  }
  drive(this,blowers,cx,cy,cz)
  this.indoorAtWindow=this.sample(-1.99,1.31,-.32)[3]
  exchange(this,step)
  drag(this)
  if(this.kernel)this.kernel.project()
  else{
   // Form the pressure RHS with the same no-through-flow condition as
   // the final velocity. Keep the unprojected sources in A/B/C.
   for(let k=0;k<rows.length;k+=3)for(let i=rows[k],end=rows[k+1];i<end;i++){
    u[i]=solid[i+1]||solid[i-1]?0:A[i]
    v[i]=solid[i+X]||solid[i-X]?0:B[i]
    w[i]=solid[i+S]||solid[i-S]?0:C[i]
   }
   let rhs=0
   for(let k=0;k<rows.length;k+=3)for(let i=rows[k],end=rows[k+1];i<end;i++){
    d[i]=-.5*(u[i+1]-u[i-1]+v[i+X]-v[i-X]+w[i+S]-w[i-S])
    rhs+=d[i]*d[i];p[i]*=.95
   }
   // Warm-started SOR. Test the whole field after sweeps 4 and 7,
   // never exceeding 10 even for a sudden change of forcing.
   for(let q=1;q<=10;q++){
    for(let k=0;k<rows.length;k+=3)for(let i=rows[k],end=rows[k+1];i<end;i++){
     const target=(d[i]+p[i+1]+p[i-1]+p[i+X]+p[i-X]+p[i+S]+p[i-S])*sum[i]
     p[i]+=1.25*(target-p[i])
    }
    if(q===4||q===7){
     let error=0
     for(let k=0;k<rows.length;k+=3)for(let i=rows[k],end=rows[k+1];i<end;i++){
      const r=d[i]+p[i+1]+p[i-1]+p[i+X]+p[i-X]+p[i+S]+p[i-S]-p[i]/sum[i]
      error+=r*r
     }
     if(error<=.07*.07*rhs)break
    }
   }
   for(let k=0;k<rows.length;k+=3)for(let i=rows[k],end=rows[k+1];i<end;i++){
    u[i]=solid[i+1]||solid[i-1]?0:A[i]-.5*(p[i+1]-p[i-1])
    v[i]=solid[i+X]||solid[i-X]?0:B[i]-.5*(p[i+X]-p[i-X])
    w[i]=solid[i+S]||solid[i-S]?0:C[i]-.5*(p[i+S]-p[i-S])
   }
  }
  this.t=D;this.D=t
 }
 advance(){
  this.tick++;this.time=this.tick*step
  rotate(this,step)
  this.solve()
  const {u,v,w}=this
  for(const q of this.dust)if(q.state==='air'){
   const x=q.x,y=q.y,z=q.z
   const a=(x+2.5)*8-.5,b=clamp(y*8-.5,0,22.99),c=(z+2)*8-.5,i=(a|0)+X*(b|0)+S*(c|0)
   const f=a-(a|0),g=b-(b|0),h=c-(c|0)
   // Integrate dv/dt=(air - settling - v)/tau with the local air held
   // constant for one step. Use the mean velocity for displacement.
   const dx=interp(u,i,f,g,h)-q.vx,dy=interp(v,i,f,g,h)-q.fall-q.vy,dz=interp(w,i,f,g,h)-q.vz
   let nx=clamp(x+step*q.vx+q.travel*dx,-2.42,2.42),ny=Math.min(y+step*q.vy+q.travel*dy,2.92)
   let nz=clamp(z+step*q.vz+q.travel*dz,-1.92,1.92)
   q.vx+=q.response*dx;q.vy+=q.response*dy;q.vz+=q.response*dz
   // Test the crossing point, so grazing a side cannot deposit on top.
   const top=ny<=.024 ? .024 : y>=.825&&ny<=.825 ? .825 : y>=2.61&&ny<=2.61 ? 2.61 : 0
   if(top&&ny<y){
    const t=(y-top)/(y-ny),a=x+t*(nx-x),b=z+t*(nz-z)
    if(top===.024||(top===.825?overDesk(a,b):overShelf(a,b))){
     nx=a;ny=top;nz=b;q.state=top===.024?'floor':top===.825?'desk':'shelf'
    }
   }
   if(bounds(nx,ny,nz)||overShelf(nx,nz)&&ny<2.61){
    nx=x;nz=z
    if(bounds(x,ny,z)||overShelf(x,z)&&ny<2.61)ny=y
   }
   if(blocked(x,y,z,nx,ny,nz)){
    // Keep tangential motion only if the whole new segment is clear.
    if(!blocked(x,y,z,x,ny,nz)){nx=x;q.vx=0}
    else if(!blocked(x,y,z,nx,ny,z)){nz=z;q.vz=0}
    else if(!blocked(x,y,z,nx,y,nz)){ny=y;q.vy=0}
    else{nx=x;ny=y;nz=z;q.vx=q.vy=q.vz=0}
   }
   q.distance+=Math.sqrt((x-nx)**2+(y-ny)**2+(z-nz)**2);q.x=nx;q.y=ny;q.z=nz
   if(q.state!=='air'){
    q.vx=q.vy=q.vz=0;this.count--
    if(available(q))this.available++
   }else if(exhaust(this,q)){q.state='out';this.out++;this.count--}
  }
  this.meters.capture(this)
  if(this.tick%6===0)this.measure()
 }
}
// Include a leaving cell for one interpolation interval. Zero denotes the
// invisible endpoint only in the display data, never in the solver fields.
export function thermalGrid(world,fn,interpolate=false){
 for(let k=0;k<fluid.length;k++){
  const i=fluid[k],delta=world.t[i]-22,old=world.D[i]-22
  const current=Math.abs(delta)>.39,previous=Math.abs(old)>.39
  if(current||interpolate&&previous)
   fn(cx[i],cy[i],cz[i],current?delta:0,previous||!interpolate?old:0)
 }
}
