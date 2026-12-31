import {step} from './physics.js'
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(v,b))
const ratio=w=>clamp((w.cup-34)/35,0,1.52)
const strength=[.066,.038,.027]

// Three intertwined filaments. The droplets remember the air encountered
// on their way up: a puff near the top can be carried along by an earlier
// gust while the next one is just leaving the cup.
export function plume(){
 const samples=Array.from({length:132},(_,i)=>({
  arm:Math.floor(i/44),h:0,loss:0,dx:0,dy:0,dz:0,x:0,y:0,z:0,px:0,py:0,pz:0,phase:0
 }))
 const air=new Float32Array(4)
 let last=-1,world=null
 function clear(){world=null;last=-1}
 function advance(w){
  if(world===w&&last===w.tick)return
  const fresh=world!==w||last+1!==w.tick
  world=w;last=w.tick
  const intensity=ratio(w)
  for(let i=0;i<samples.length;i++){
   const p=samples[i],a=p.arm
   if(fresh)p.h=(i/44+.093*a)%1
   // Integrate the rise rate. Multiplying absolute time by the current cup
   // temperature would make a long-running plume run backwards while cooling.
   const rise=step*(.34+.058*a+.059*intensity)
   if(!fresh||w.tick)p.h+=rise
   const born=p.h>=1
   if(born)p.h-=1
   const h=p.h,reset=fresh||born
   let local
   if(reset||!intensity)p.dx=p.dy=p.dz=p.loss=0
   else{
    local=w.sample(p.x,p.y,p.z,air)
    const [u,v,d]=local
    const carry=step*(.105+.31*h)
    p.dx=clamp(p.dx*.992+carry*u,-.54,.54)
    p.dz=clamp(p.dz*.992+carry*d,-.54,.54)
    p.dy=clamp(p.dy*.99+step*.09*v,-.2*h,.18*h)
   }
   p.px=p.x;p.py=p.y;p.pz=p.z
   const phase=p.phase=(10.1+2*a)*h-(1.98+.36*a)*w.time+a*1.747
   const drift=Math.sqrt(p.dx*p.dx+p.dy*p.dy+p.dz*p.dz)
   const width=.005+.044*h*h+Math.min(.06,.25*drift)*h
   p.x=-.43+.015*(a-1)+width*Math.sin(phase)+.012*Math.sin(6.1*h-w.time*1.83)+p.dx
   p.z=-1.085+width*.85*Math.cos(phase*1.13)+p.dz
   p.y=.965+(.238+.124*intensity)*h*(1-.105*a)+.004*Math.sin(phase)*h+p.dy
   if(reset){
    p.px=p.x;p.py=p.y;p.pz=p.z
    if(intensity)local=w.sample(p.x,p.y,p.z,air)
   }
   if(local){
    // Integrate dilution over normalized age. Seed a fresh plume from the
    // local air and never carry a gust's losses into the next birth.
    const [u,v,d,temp]=local
    const speed=Math.sqrt(u*u+v*v+d*d)
    const cool=clamp(1-(w.cup-temp)/70)
    p.loss+=(reset?h:rise)*(1+20*cool*cool+8*speed)
   }
  }
 }
 function draw(mist,w,lum,enabled){
  advance(w)
  if(!enabled||w.cup<=34){mist.done(0);return 0}
  let i=0
  const light=(.103+.776*lum+(w.lamp?.145:0))*ratio(w)
  for(const {arm,h,x,y,z,px,py,pz,phase,loss} of samples){
   const alpha=light*Math.pow(Math.sin(h*Math.PI),.98)*(1-.52*h)*strength[arm]*Math.exp(-loss*h*h)
   mist.where.setXYZ(i,x,y,z);mist.prior.setXYZ(i,px,py,pz)
   mist.style.setXYZW(i++,31+151*h+arm*8,alpha,.47*Math.sin(phase+.45),phase)
  }
  mist.done(i);return i
 }
 function checkpoint(){
  const old=world,tick=last,saved=samples.map(p=>({...p}))
  return ()=>{
   world=old;last=tick
   samples.forEach((p,i)=>Object.assign(p,saved[i]))
  }
 }
 return {advance,clear,draw,checkpoint}
}
