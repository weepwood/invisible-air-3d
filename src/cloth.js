import {DynamicDrawUsage} from 'three'
import {step} from './physics.js'
import {gap,sill,travel} from './thermal.js'

// Local Z points into the room (+world X). Keep a little space around
// the sill, radiator and trailing plant, including between mesh rows.
// x runs along the rail, relative to the window centre.
function clearance(x,y){
 const side=Math.abs(x)
 return Math.max(
  -.050-Math.max(0,y-1.02,.73-y,4*(side-1.26)),
  -.055-Math.max(0,Math.min(.025,.1-y),y-.75,side-.92),
  .046-Math.max(0,Math.abs(x+.40)-.20,.94-y,y-1.13),
  .026-Math.max(0,Math.abs(x+.62)-.070,.68-y,y-.905))
}

export function curtainMotion(drapes){
 const air=new Float64Array(4)
 const panels=drapes.map(d=>{
  const g=d.fabric.geometry,{position,normal,color}=g.attributes
  for(const a of [position,normal,color])a.setUsage(DynamicDrawUsage)
  const array=()=>new Float64Array(position.count)
  return {d,position,normal,color,indices:g.index.array,rest:array(),limit:array(),
   lower:array(),upper:array(),zones:[0,1].map(()=>({previous:0,offset:0,speed:0}))}
 })
 // Advance once per solved step. Opposite flows above and below the
 // opening midpoint can pull the two parts of a panel in opposite ways.
 function advance(w){
  const opening=gap(w)||travel
  for(const {d,zones} of panels){
   const z=-.32-d.s*(.5+.37*w.curtain)
   for(let i=0;i<2;i++){
    const v=w.sample(-2.21,sill+opening*(.25+.5*i),z,air)[0]
    const target=.055*Math.tanh(1.7*Math.sign(v)*Math.max(0,Math.abs(v)-.03))
    const a=zones[i]
    a.previous=a.offset
    a.speed+=step*(64*(target-a.offset)-9*a.speed)
    a.offset+=step*a.speed
    if(!target&&Math.abs(a.offset)<.00001&&Math.abs(a.speed)<.0001)a.offset=a.speed=0
   }
  }
 }
 function reset(){
  for(const {zones} of panels)for(const a of zones)a.previous=a.offset=a.speed=0
 }
 function checkpoint(){
  const saved=panels.map(p=>p.zones.map(a=>({...a})))
  return ()=>panels.forEach((p,i)=>p.zones.forEach((a,j)=>Object.assign(a,saved[i][j])))
 }
 function layout(panel,sun){
  const {d,position,color,rest,limit,lower,upper}=panel
  const {base,closed,relaxed,tint}=d,p=position.array
  const tied=Math.min(1,sun/.965)
  d.sun=sun;d.cord.visible=sun>.965
  d.rings.forEach((o,i)=>o.position.x=-d.s*i*(.099*sun+.188*(1-sun)))
  for(let i=0,j=0;i<position.count;i++,j+=3){
   const y=base[j+1]
   p[j]=base[j]*sun+closed[j]*(1-sun);p[j+1]=y
   rest[i]=base[j+2]*sun+closed[j+2]*(1-sun)
   limit[i]=clearance(d.f.position.x+p[j],y)
   // Pin the rail and wall return. Release the waist as the cord comes off.
   const u=Math.max(0,((i%(d.N+1))/d.N-.19)/.81)
   const free=i<=d.N?0:u*(2-u)
   const waist=Math.min(1,Math.max(0,(1.46-y)/.55))
   lower[i]=free*((1-tied)*waist+tied*Math.max(0,1-y/.8))
   upper[i]=free*Math.max(0,2.76-y)*((1-tied)*(1-waist)+tied*Math.max(0,y-1.31))
   const c=tint[j]*sun+relaxed[i]*(1-sun)
   color.setXYZ(i,c,c,c)
  }
  color.needsUpdate=true
 }
 const sample=(a,t)=>a.previous+(a.offset-a.previous)*t
 function draw(sun,mix=1){
  let changed=false
  for(const panel of panels){
   const {position,normal,indices,rest,limit,lower,upper,zones}=panel
   const low=sample(zones[0],mix),high=sample(zones[1],mix)
   if(panel.d.sun===sun&&panel.low===low&&panel.high===high)continue
   if(panel.low===undefined||panel.d.sun!==sun)layout(panel,sun)
   const p=position.array
   for(let i=0,j=2;i<position.count;i++,j+=3){
    const z=rest[i]+lower[i]*low+upper[i]*high
    // Compress the last 20 mm smoothly instead of clipping the folds flat.
    const distance=z-limit[i]
    p[j]=distance>=.02?z:limit[i]+.02/(2-distance/.02)
   }
   normals(indices,p,normal.array)
   position.needsUpdate=normal.needsUpdate=true
   panel.low=low;panel.high=high;changed=true
  }
  return changed
 }
 return {advance,draw,checkpoint,reset,get moving(){
  return panels.some(p=>p.zones.some(a=>a.previous!==a.offset))
 }}
}

// Same order and Float32 rounding as BufferGeometry.computeVertexNormals,
// specialized to the indexed, tightly packed fabric. No temporary vectors.
function normals(indices,p,n){
 n.fill(0)
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3
  const u=p[c]-p[b],v=p[c+1]-p[b+1],w=p[c+2]-p[b+2]
  const r=p[a]-p[b],s=p[a+1]-p[b+1],t=p[a+2]-p[b+2]
  const x=v*t-w*s,y=w*r-u*t,z=u*s-v*r
  n[a]+=x;n[a+1]+=y;n[a+2]+=z
  n[b]+=x;n[b+1]+=y;n[b+2]+=z
  n[c]+=x;n[c+1]+=y;n[c+2]+=z
 }
 for(let i=0;i<n.length;i+=3){
  const x=n[i],y=n[i+1],z=n[i+2]
  const inv=1/(Math.sqrt(x*x+y*y+z*z)||1)
  n[i]=x*inv;n[i+1]=y*inv;n[i+2]=z*inv
 }
}
