import {windowLight} from './sash.js'
// Accelerated teaching model. One energy unit raises one air cell by 1 °C.
// Only geometry and projected illumination are shared between worlds.
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n))
const bell=(x,y,z=0)=>Math.exp(-(x*x+y*y+z*z))
const sq=x=>x*x
export const sill=.88,travel=.803
export const gap=w=>travel*w.window*.01
export const flowFactor=w=>w.curtain?1:.38
const room=22,halfWidth=1.022,cellSize=.125
// Off/on time constants, conduction rate, thermal capacity per weighted cell.
const config={
 radiator:[8,1.65,2.12,30],bulb:[3.8,1.45,1.03,18],motor:[6,2.6,.81,18],
 drink:[0,0,.38,116],floor:[12,5,.64,32],rug:[6,2.9,.75,21],
 desk:[10,4.5,.87,29],page:[6,3.35,.72,19],cloth:[6,3,.44,17],
 glass:[9,3.4,.17,45],person:[0,0,.36,48],seat:[11,4.5,.48,25]
}
export function thermalState(){
 return Object.fromEntries(Object.keys(config).map(k=>[k,{temp:room,input:0,flux:0,contrast:0,supply:0,loss:0,stored:0,capacity:0}]))
}
export function heatMap(fluid,cx,cy,cz,beam){
 const bodies=Object.fromEntries(Object.keys(config).map(k=>[k,{points:[],sum:0}]))
 const columns=[],patches=[]
 // Integrate the beam over horizontal faces, including partial cells at
 // the desk and rug edges. The desk intercepts rays headed for the floor.
 const desk=(x,z)=>x>-.72&&x<1.34&&Math.abs(z+1.31)<.42
 function surface(i,x,z,top){
  if(top&&(x<-.79||x>1.41||Math.abs(z+1.31)>.49))return
  // The desk catches only a narrow strip along one edge.
  const n=top?16:4,groups={}
  for(let a=.5;a<n;a++)for(let b=.5;b<n;b++){
   const u=x+(a/n-.5)*cellSize,v=z+(b/n-.5)*cellSize
   const rug=Math.abs(u-.08)<1.59&&Math.abs(v-.961)<.77
   const y=top?.825:rug?.021:0,d=(.825-y)/.675
   if(top ? !desk(u,v) : desk(u-d,v-.12*d))continue
   const f=beam(u,y,v)/(n*n)
   if(!f)continue
   const k=top?'desk':rug?'rug':'floor'
   const q=groups[k]??={i,f:0,rays:[]}
   q.rays.push({u,y,v,f});q.f+=f
  }
  for(const [k,q] of Object.entries(groups)){
   q.index=patches.length;patches.push(q)
   bodies[k].points.push(q);bodies[k].sum+=q.f
  }
 }
 let lastOpening
 function illuminate(opening){
  if(opening===lastOpening)return
  for(const q of patches){
   let area=0
   for(const {u,y,v,f} of q.rays)area+=f*windowLight(u,y,v,1.32+opening)
   q.light=area/q.f
  }
  lastOpening=opening
 }
 function add(k,i,f=1){
  if(f<.023)return
  const data=bodies[k];data.points.push({i,f});data.sum+=f
 }
 for(const i of fluid){
  const x=cx[i],y=cy[i],z=cz[i],dz=Math.abs(z+.32)
  if(x< -2.08&&y>.81&&y<2.62&&dz<1.047){
   const f=clamp((-x-2.06)/.21)
   // Clip the edge columns to the same clear width used for exhaust.
   const width=clamp(.5+(halfWidth-dz)/cellSize)
   if(width&&y+cellSize/2>sill&&y-cellSize/2<sill+travel){
    let column=columns.find(c=>c.x===x&&c.z===z)
    if(!column)columns.push(column={x,z,f:f*width,cells:[]})
    column.cells.push({i,row:Math.floor(y/cellSize),flow:0})
   }
   add('glass',i,f*width)
   add('cloth',i,f*(dz>.84?1:.55))
  }
  if(x< -2.03&&y<.86&&dz<.78){
   // Spread the fin faces into the adjacent fluid layer, including the top.
   const fin=.093*Math.min(7,Math.round(dz/.093))
   const edge=Math.max(0,x+2.262),end=Math.max(0,Math.abs(dz-fin)-.036)
   add('radiator',i,bell(edge/.132,Math.max(0,y-.675)/.094,end/.083))
  }
  if(x>.22&&x<1.15&&z<-.8){
   // Tilted enamel shade. Distance to the flared wall and top cap.
   const a=x-.75,b=y-1.341,c=z+1.363,h=.333*a+.92*b-.206*c
   const r=Math.sqrt(Math.max(0,a*a+b*b+c*c-h*h))
   const wall=bell((r-clamp(.062-.78*h,.052,.169))/.094,(h-clamp(h,-.149,.025))/.094)
   const cap=bell(Math.max(0,r-.052)/.094,(h-.025)/.094)
   add('bulb',i,Math.max(wall,cap))
  }
  if(y>.825&&y<1){
   surface(i,x,z,true)
   // Open notebook rotated on the writing pad.
   const a=x-.125,b=z+1.186
   const u=.988*a-.154*b,v=.154*a+.988*b
   add('page',i,clamp(.5+(.238-Math.abs(u))/cellSize)*clamp(.5+(.159-Math.abs(v))/cellSize))
  }
  if(x<0&&z<-.61&&y>.825){
   const edge=Math.max(0,Math.hypot(x+.43,z+1.085)-.058)
   add('drink',i,bell(edge/.072,(y-.965)/.09))
  }
  if(sq(x+1.12)+sq(y-1.12)+sq(z+.04)<.282)add('motor',i)
  if(y<.242)surface(i,x,z,false)
  if(x>.08&&x<1.25&&Math.abs(z+.36)<.65){
   const r=sq((x-.705)/.236)+sq((z+.36)/.201)
   if(y>.45&&y<1.44)add('person',i,Math.exp(-sq((Math.sqrt(r+sq((y-.975)/.51))-.92)/.42)))
   if(y>.49&&y<.61){
    const a=x-.705,b=z+.359
    add('seat',i,clamp(.5+(.2635-Math.abs(.769*a-.64*b))/cellSize)*clamp(.5+(.232-Math.abs(.64*a+.769*b))/cellSize))
   }
  }
 }
 // The motor changes position as the fan oscillates. Its kernel is
 // evaluated around the instantaneous axle, not the initial location.
 bodies.motor.sum=8
 return function exchange(w,dt){
  const {A,B,C,D,thermal:t}=w
  const direct=w.curtain?1:0,load=w.lamp?w.bulbPower*.01:0
  const p=w.pose
  const opening=gap(w),motorLoad=(w.speed/3)**1.48
  if(direct)illuminate(opening)
  const surfaceTemp=w.surfaceTemp??=new Float64Array(patches.length).fill(room)
  function couple(k,input){
   const o=t[k],body=bodies[k],[off,on,rate,mass]=config[k]
   const fixed=k==='person',drink=k==='drink',solar=body.points[0]?.rays
   const initial=drink&&!o.capacity?w.cup:o.temp
   const capacity=o.capacity=fixed?0:mass*body.sum
   const relax=fixed||drink?0:1-Math.exp(-dt/(input?on:off))
   if(fixed)o.temp=w.seated?33:room
   else if(drink)o.temp=w.cup
   else if(!solar)o.temp=initial+(room+input-initial)*relax
   let total=0,conductance=0,lit=0,weightedTemp=0
   for(const q of body.points){
    const {i,f}=q
    let weight=f
    if(k==='motor'){
     const x=cx[i]-p.x,y=cy[i]-p.y,z=cz[i]-p.z,h=x*p.dx+y*p.dy+z*p.dz
     const r=Math.sqrt(Math.max(0,x*x+y*y+z*z-h*h))
     weight=bell((r-.098)/.078,(h-clamp(h,-.193,.075))/.078)
    }
    if(k==='cloth')weight*=direct?(Math.abs(cz[i]+.32)>.84?1:0):1
    if(k==='glass')weight*=clamp((cy[i]+cellSize/2-sill-opening)/cellSize)*(direct?1:.43)
    if((fixed&&!w.seated)||(!solar&&weight<.009))continue
    let temp=o.temp
    if(solar){
     const light=direct?q.light:0
     lit+=f*light
     temp=surfaceTemp[q.index]
     temp+=(room+input*light-temp)*relax
    }
    const speed=Math.sqrt(A[i]*A[i]+B[i]*B[i]+C[i]*C[i])
    const factor=Math.min(.24,dt*rate*weight*(1+.71*Math.min(2,speed)))
    conductance+=factor
    // Debit the rounded increment actually received by the Float32 air field.
    const air=D[i]
    D[i]+=(temp-air)*factor
    const transfer=D[i]-air
    total+=transfer
    if(solar){
     surfaceTemp[q.index]=temp-transfer/(mass*f)
     weightedTemp+=f*surfaceTemp[q.index]
    }
   }
   if(solar){
    o.temp=weightedTemp/body.sum
    input*=lit/body.sum
    o.area=lit*cellSize*cellSize
   }else if(capacity)o.temp-=total/capacity
   o.input=input
   o.flux=total/dt
   o.contrast=conductance?total/conductance:0
   // Signed rates per second. A maintained occupant supplies exactly the
   // air transfer. Subsequent refills count as external energy.
   o.supply=fixed?o.flux:capacity*input*relax/dt
   o.loss=capacity*(initial-room)*relax/dt
   if(drink){
    o.loss=capacity*(o.temp-room)*.0014
    const cooled=o.temp+(room-o.temp)*dt*.0014
    o.temp=clamp(cooled,22,95)
    o.supply=capacity*(w.cup-initial+o.temp-cooled)/dt
    w.cup=o.temp
   }
   o.stored=capacity*(o.temp-initial)/dt
  }
  couple('radiator',w.heat*.247)
  couple('bulb',load*32)
  couple('motor',motorLoad*19)
  couple('drink',0)
  couple('floor',direct*9.8)
  couple('rug',direct*11.3)
  couple('desk',direct*9.2)
  couple('page',load*7.8)
  couple('glass',.56*(w.outside-room))
  couple('cloth',direct?.62:5.4)
  couple('person',w.seated?11:0)
  couple('seat',w.seated?6.3:0)
  w.ventFlux=0
  if(!opening)return
  const temperatureGap=w.outside-w.indoorAtWindow
  const warm=temperatureGap>0,curtain=flowFactor(w)
  // Fade the base breeze within one degree so reversal passes through zero.
  const delta=Math.abs(temperatureGap)
  const strength=.18*Math.min(1,delta)+.49*Math.sqrt(delta/8)
  const speed=(warm?-1:1)*strength*(.35+.65*Math.sqrt(w.window*.01))*curtain
  // Heights in cells. Move only the cancelling part of the middle row
  // to opposite neighbours, keeping the lower stream above the sill.
  const base=sill/cellSize,half=opening/(2*cellSize),mid=base+half,split=Math.floor(mid)
  const shared=Math.min(half,mid-split,split+1-mid)
  const lower=Math.max(Math.floor(base),split-1)
  for(const {cells,f} of columns){
   const a=f*curtain
   let flux=0,area=0
   for(const cell of cells){
    const {i,row}=cell
    const low=clamp(mid-row)-clamp(base-row)
    const high=clamp(mid+half-row)-clamp(mid-row)
    // Only momentum uses adjacent cells. Heat enters through the actual gap.
    const air=D[i]
    D[i]+=(w.outside-air)*.16*(warm?high:low)*a
    w.ventFlux+=(D[i]-air)/dt
    cell.flow=low-high+(row===lower?shared:row===split+1?-shared:0)
    const weight=Math.abs(cell.flow)
    flux+=A[i]*weight
    area+=weight
   }
   // Relax opposing speeds as before, but remove common flow at the
   // covered fraction. Both corrections vanish with the opening.
   const mean=area?flux/area:0
   for(const {i,flow} of cells){
    const coverage=Math.min(1,Math.abs(flow)*a)
    A[i]+=.32*speed*flow*a-coverage*(.32*(A[i]-mean)+mean)
   }
  }
 }
}

export function exhaust(w,q){
 if(!w.window||q.x>=-2.145||Math.abs(q.z+.32)>=halfWidth)return false
 const opening=gap(w),mid=sill+opening*.5
 if(q.y<=sill||q.y>=sill+opening)return false
 const outward=w.outside>w.indoorAtWindow?q.y<mid:q.y>mid
 return outward&&q.vx<0&&w.rand()<clamp(-q.vx*.42,.005,.28)*flowFactor(w)
}
