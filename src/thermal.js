// Local, deliberately accelerated heat exchange in the teaching model. Each
// reservoir has one temperature. Coupling is expressed in equivalent air cells,
// not in measured watts. All storage belongs to one World, never to the UI.
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n))
const bell=(x,y,z)=>Math.exp(-(x*x+y*y+z*z))
const sq=x=>x*x
export const sill=.88,travel=.803
export const gap=w=>travel*w.window*.01
export const flowFactor=w=>w.curtain?1:.38
const room=22
const strip=(n,p)=>clamp(Math.abs(n/p-Math.round(n/p))*9)
function solar(beam,x,y,z){
 const u=z+.32-(x+2.5)*.12,h=y+.675*(x+2.5)
 const pane=strip(u,.517)*strip(h-1.32,.415)
 return beam(x,y,z)*(.26+.74*pane)
}
// Off/on time constants, conduction rate, thermal capacity per weighted cell.
const config={
 radiator:[7,1.3,2.12,30],bulb:[4.4,1.55,1.03,18],motor:[6,2.6,.81,18],
 drink:[0,0,.28,132],floor:[11,5,.64,32],rug:[7,2.9,.75,21],
 desk:[10,4.5,.87,29],page:[6,3.35,.72,19],cloth:[6,3,.44,17],
 glass:[9,3.4,.17,45],person:[0,0,.36,48],seat:[9,5,.36,25]
}
export function thermalState(){
 return Object.fromEntries(Object.keys(config).map(k=>[k,{temp:room,input:0,flux:0,contrast:0}]))
}
export function heatMap(fluid,cx,cy,cz,beam){
 const bodies=Object.fromEntries(Object.keys(config).map(k=>[k,{points:[],sum:0}]))
 const windowCells=[]
 function add(k,i,f=1){
  if(f<.023)return
  const data=bodies[k];data.points.push({i,f});data.sum+=f
 }
 for(const i of fluid){
  const x=cx[i],y=cy[i],z=cz[i],dz=Math.abs(z+.32)
  if(x< -2.08&&y>.81&&y<2.62&&dz<1.047){
   const f=clamp((-x-2.06)/.21)
   windowCells.push({i,f})
   add('glass',i,f)
   add('cloth',i,f*(dz>.84?1:.55))
  }
  if(x< -2.04&&y<.837&&y>.16&&dz<.726){
   add('radiator',i,clamp((-x-2.02)/.195))
  }
  if(x>.22&&x<1.15&&z<-.8){
   add('bulb',i,bell((x-.724)/.184,(y-1.326)/.166,(z+1.356)/.179))
   if(y>.82&&y<1.02)add('page',i,bell((x-.439)/.364,(y-.905)/.14,(z+1.2)/.262))
  }
  if(x<0&&z<-.61)add('drink',i,bell((x+.43)/.12,(y-1.032)/.118,(z+1.085)/.12))
  if(sq(x+1.12)+sq(y-1.12)+sq(z+.04)<.282)add('motor',i)
  if(y<.242){
   const rug=Math.abs(x-.08)<1.59&&Math.abs(z-.961)<.77
   add(rug?'rug':'floor',i,solar(beam,x,rug?.021:0,z))
  }
  if(y>.825&&y<1&&x>-.72&&x<1.34&&Math.abs(z+1.31)<.42)add('desk',i,solar(beam,x,.825,z))
  if(x>.08&&x<1.25&&Math.abs(z+.36)<.65){
   const r=sq((x-.705)/.236)+sq((z+.36)/.201)
   if(y>.45&&y<1.44)add('person',i,Math.exp(-r-sq((y-.975)/.51)))
   if(y>.41&&y<.61)add('seat',i,Math.exp(-r))
  }
 }
 // The motor changes position as the fan oscillates. Its kernel is
 // evaluated around the instantaneous axle, not the initial location.
 bodies.motor.sum=8
 return function exchange(w,dt){
  const {A,B,C,D,thermal:t}=w
  const direct=w.curtain?1:0,load=w.lamp?w.bulbPower*.01:0
  const motor=w.pose.at(-.117)
  const opening=gap(w),motorLoad=(w.speed/3)**1.48
  function couple(k,input){
   const o=t[k],body=bodies[k],[off,on,rate,mass]=config[k]
   const active=!!input
   o.input=input
   if(k==='drink')o.temp=w.cup
   else if(k==='person'){
    o.temp=w.seated?33:room
    if(!w.seated){o.flux=0;o.contrast=0;return}
   }else{
    const target=room+input
    const tau=active?on:off
    o.temp+=(target-o.temp)*(1-Math.exp(-dt/tau))
   }
   let total=0,conductance=0
   for(const {i,f} of body.points){
    let weight=f
    if(k==='motor')weight=bell((cx[i]-motor[0])/.146,(cy[i]-motor[1]-.069)/.149,(cz[i]-motor[2])/.144)
    if(k==='cloth')weight*=direct?(Math.abs(cz[i]+.32)>.84?1:0):1
    if(k==='glass'){
     if(cy[i]<sill+opening)continue
     weight*=direct?1:.43
    }
    if(weight<.009)continue
    const speed=Math.sqrt(A[i]*A[i]+B[i]*B[i]+C[i]*C[i])
    const factor=Math.min(.24,dt*rate*weight*(1+.71*Math.min(2,speed)))
    conductance+=factor
    const transfer=(o.temp-D[i])*factor
    D[i]+=transfer;total+=transfer
   }
   o.flux=total/dt
   o.contrast=conductance?total/conductance:0
   // Remove exactly the energy passed to the air from the equivalent
   // reservoir, except for the optional maintained body temperature.
   if(k!=='person')o.temp-=total/(mass*Math.max(.1,body.sum))
   if(k==='drink'){
    o.temp+=(room-o.temp)*dt*.0014
    w.cup=clamp(o.temp,22,95)
   }
  }
  couple('radiator',w.heat*.247)
  couple('bulb',load*32)
  couple('motor',motorLoad*19)
  couple('drink',Math.max(0,w.cup-room))
  couple('floor',direct*8.5)
  couple('rug',direct*10.2)
  couple('desk',direct*7.5)
  couple('page',load*7.8)
  couple('glass',.56*(w.outside-room))
  couple('cloth',direct?.62:5.4)
  couple('person',w.seated?11:0)
  couple('seat',w.seated?6.3:0)
  if(!opening)return
  // Split the *uncovered* rectangle into opposing streams. A partial
  // grid cell only contributes its overlapping area. Closed fabric slows
  // both streams. The top sash remains glazing for all settings.
  const temperatureGap=w.outside-w.indoorAtWindow
  const warm=temperatureGap>0,curtain=flowFactor(w)
  const strength=.18+.49*Math.sqrt(Math.abs(temperatureGap)/8)
  const mid=sill+opening*.5
  for(const {i,f} of windowCells){
   const lo=cy[i]-.0625,hi=cy[i]+.0625
   const low=Math.max(0,Math.min(hi,mid)-Math.max(lo,sill))*8
   const high=Math.max(0,Math.min(hi,sill+opening)-Math.max(lo,mid))*8
   if(low+high<1e-5)continue
   const incoming=warm?high:low
   const direction=(warm?-1:1)*(low-high)/(low+high)
   const speed=direction*strength*(.35+.65*Math.sqrt(w.window*.01))*curtain
   const a=f*curtain
   D[i]+=(w.outside-D[i])*.16*incoming*a
   A[i]+=(speed-A[i])*.32*(low+high)*a
  }
 }
}

export function exhaust(w,q){
 if(!w.window||q.x>=-2.145||Math.abs(q.z+.32)>=1.022)return false
 const ratio=(q.y-sill)/gap(w)
 if(ratio<=0||ratio>=1)return false
 const outward=w.outside>w.indoorAtWindow?ratio<.5:ratio>.5
 return outward&&q.vx<0&&w.rand()<clamp(-q.vx*.42,.005,.28)*flowFactor(w)
}
