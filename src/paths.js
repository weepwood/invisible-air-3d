import {blocked} from './obstacles.js'
import * as T from 'three'
import {gap,sill} from './thermal.js'
import {bounds,step,capacity as dustCount} from './physics.js'

// A fixed-size history for each tracer. No per-frame geometry or arrays of
// points. The shader expands each segment in screen space, retaining depth.
// Keep one extra predecessor so the oldest displayed vertex also moves
// continuously when the ring wraps. The visible tail still has 40 samples.
const capacity=40,historySize=capacity+1
// The width and fade depend on sample index and trail length only.
// Keep double precision until writing the same dynamic Float32 attributes.
const profiles=Array.from({length:capacity+1},(_,length)=>{
 const a=new Float64Array(length*3)
 for(let i=0;length>1&&i<length;i++){
  const s=i/(length-1),fade=s*s*(1.58-.58*s)
  a[3*i]=.79+.61*s
  a[3*i+1]=.81*fade+.36*Math.pow(s,18)
  a[3*i+2]=.15+.87*Math.sqrt(s)
 }
 return a
})
function strokeBatch(root,count,name,alpha,lag,tracked=false){
 // Only the selected dust trail can need an extra vertex pair at a corner.
 const segments=count*(capacity-1)*(tracked?2:1),vertices=(segments+count)*2
 const geo=new T.BufferGeometry()
 function attrib(key,n){
  const a=new T.BufferAttribute(new Float32Array(vertices*n),n).setUsage(T.DynamicDrawUsage)
  geo.setAttribute(key,a);return a
 }
 const prior=attrib('prior',3),priorTangent=attrib('priorTangent',3)
 const pos=attrib('position',3),tangent=attrib('tangent3',3),style=attrib('style',4)
 // Each line gets only its active segments. The base vertex never
 // crosses a tracer boundary, even when a history wraps or is reborn.
 const indices=new T.BufferAttribute(new Uint16Array(segments*6),1).setUsage(T.DynamicDrawUsage)
 geo.setIndex(indices);geo.setDrawRange(0,0)
 const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,depthTest:true,side:T.DoubleSide,toneMapped:false,
  uniforms:{lag,windFade:alpha.wind,heatFade:alpha.heat,screenSize:{value:new T.Vector2()},weight:{value:1}},
  vertexShader:`
   attribute vec4 style;
   attribute vec3 tangent3,prior,priorTangent;
   uniform vec2 screenSize;
   uniform float weight,windFade,heatFade,lag;
   varying vec3 ink;
   varying float edge,opacity;
   void main(){
    #ifdef FOLLOW_MOTION
     vec4 p=modelViewMatrix*vec4(mix(position,prior,lag),1.);
     vec4 clip=projectionMatrix*p;
     vec3 d=mat3(modelViewMatrix)*mix(tangent3,priorTangent,lag);
    #else
     vec4 p=modelViewMatrix*vec4(position,1.);
     vec4 clip=projectionMatrix*p;
     vec3 d=mat3(modelViewMatrix)*tangent3;
    #endif
    vec2 t=d.xy*max(.02,-p.z)+p.xy*d.z;
    vec2 n=vec2(-t.y,t.x)*inversesqrt(max(1.e-12,dot(t,t)));
    float width=style.z*weight*clamp(.93+1.5/max(1.,-p.z),1.,1.52);
    clip.xy+=2.*style.x*n*clip.w*width/screenSize;
    gl_Position=clip;
    edge=style.x;
    float fade=style.w>1.5?1.:(style.w==0.?windFade:heatFade);
    opacity=style.y*fade*smoothstep(.085,.45,-p.z);
    vec3 neutral=vec3(.382,.914,.90);
    // -2 is a neutral heat sample. Zero selects the wind layer.
    float tint=style.w< -1.5?0.:abs(style.w);
    ink=style.w>1.5?vec3(1.,.718,.208):
        mix(neutral,style.w<0.?vec3(.276,.664,1.):vec3(1.,.566,.19),tint);
   }`,
  fragmentShader:`
   varying vec3 ink;
   varying float edge,opacity;
   void main(){
    float v=edge*edge;
    float alpha=opacity*(.74*exp(-v*7.2)+.26*(1.-smoothstep(.04,1.,v)));
    gl_FragColor=vec4(mix(ink,vec3(1.),.52*exp(-v*11.)*opacity),min(.96,alpha));
   }`
 })
 material.forceSinglePass=true
 const mesh=new T.Mesh(geo,material)
 mesh.frustumCulled=false;mesh.name=name;mesh.renderOrder=tracked?8:4
 root.add(mesh)
 let cursor=0,index=0
 function begin(){cursor=index=0}
 // Both edges of a ribbon share the same centre and tangent. Write each
 // vec3 twice so the ring samples and differences are evaluated only once.
 function pair(attr,x,y,z){
  const a=attr.array,k=cursor*3
  a[k]=a[k+3]=x;a[k+1]=a[k+4]=y;a[k+2]=a[k+5]=z
 }
 function connect(){
  const ix=indices.array,b=cursor
  ix[index++]=b-2;ix[index++]=b-1;ix[index++]=b
  ix[index++]=b-1;ix[index++]=b+1;ix[index++]=b
 }
 function push(t,maxCount,gain,thermal){
  const length=Math.min(maxCount,t.length,capacity)
  if(length<2||gain<.002)return
  const profile=profiles[length],a=t.xyz,start=(t.next-length+historySize)%historySize
  for(let i=0;i<length;i++){
   const idx=(start+i)%historySize
   const p=idx*3,lo=i===0?p:((idx+historySize-1)%historySize)*3
   const hi=i===length-1?p:((idx+1)%historySize)*3
   // Walk the same ring one sample back. Never read through a birth or
   // beyond the oldest retained point, including when the buffer wraps.
   const prev=i||length<t.length?((idx+historySize-1)%historySize)*3:p
   const left=i&&(i>1||length<t.length)?((idx+historySize-2)%historySize)*3:prev
   const right=i===length-1?prev:i===0&&length===t.length?hi:p
   const width=tracked?2.85:profile[3*i]*t.scale*(thermal!==0?1.23:1)
   const intensity=gain*profile[3*i+(tracked?2:1)]
   // Interpolating two consecutive edges can cut through a fin. Keep their
   // shared point fixed between the moving ends, without changing history.
   if(tracked&&i&&blocked(a[left],a[left+1],a[left+2],a[p],a[p+1],a[p+2])){
    connect()
    pair(prior,a[lo],a[lo+1],a[lo+2])
    pair(pos,a[lo],a[lo+1],a[lo+2])
    pair(priorTangent,a[p]-a[left],a[p+1]-a[left+1],a[p+2]-a[left+2])
    pair(tangent,a[p]-a[left],a[p+1]-a[left+1],a[p+2]-a[left+2])
    style.setXYZW(cursor++,-1,intensity,width,thermal)
    style.setXYZW(cursor++,1,intensity,width,thermal)
   }
   if(i)connect()
   pair(prior,a[prev],a[prev+1],a[prev+2])
   pair(priorTangent,a[right]-a[left],a[right+1]-a[left+1],a[right+2]-a[left+2])
   pair(pos,a[p],a[p+1],a[p+2])
   pair(tangent,a[hi]-a[lo],a[hi+1]-a[lo+1],a[hi+2]-a[lo+2])
   const tint=t.tints?t.tints[idx]||-2:thermal
   style.setXYZW(cursor++,-1,intensity,width,tint)
   style.setXYZW(cursor++,1,intensity,width,tint)
  }
 }
 function finish(){
  geo.setDrawRange(0,index)
  if(index){
   indices.clearUpdateRanges()
   indices.addUpdateRange(0,index)
   indices.needsUpdate=true
  }
  for(const a of [pos,tangent,style,prior,priorTangent]){
   a.clearUpdateRanges()
   if(cursor){a.addUpdateRange(0,cursor*a.itemSize);a.needsUpdate=true}
  }
  mesh.visible=cursor>0
 }
 function resize(width,height){
  material.uniforms.screenSize.value.set(width,height)
  material.uniforms.weight.value=Math.max(.83,Math.min(1.95,height/770))
 }
 return {mesh,begin,push,finish,resize}
}
function path(thermal=false){return {xyz:new Float32Array(historySize*3),tints:thermal?new Float32Array(historySize):null,next:0,length:0,life:0,age:0,span:1,wait:0,x:0,y:0,z:0,scale:1,tint:0,speed:0}}
const heatTint=temp=>Math.tanh((temp-22)*.56)
function append(t,x,y,z){
 const k=t.next*3
 t.xyz[k]=t.x=x;t.xyz[k+1]=t.y=y;t.xyz[k+2]=t.z=z
 t.length=Math.min(historySize,t.length+1)
 t.next=(t.next+1)%historySize
}
// A frame-major ring gives sequential writes for every moving grain and
// only 40 reads for the selected one. Picking a new ID while paused reveals
// the actual recent trajectory. Tapping the rug starts a fresh segment.
function dustHistory(){
 const stride=(dustCount+1)*3
 const xyz=new Float32Array(stride*historySize)
 const valid=new Uint8Array(dustCount+1)
 let latest=-1,source,tick=-1
 function put(p){
  const at=latest*stride+p.id*3
  xyz[at]=p.x;xyz[at+1]=p.y;xyz[at+2]=p.z
 }
 function capture(w){
  if(source===w&&tick===w.tick)return
  if(source!==w||tick+1!==w.tick)valid.fill(0)
  source=w;tick=w.tick;latest=(latest+1)%historySize
  for(const p of w.dust){
   if(p.state!=='air'&&!valid[p.id])continue
   put(p)
   if(valid[p.id]<historySize)valid[p.id]++
  }
 }
 function lift(w){
  capture(w)
  for(const id of w.liftedIds){valid[id]=1;put(w.dust[id-1])}
 }
 function read(p,t){
  t.length=t.next=0
  for(let i=valid[p.id]-1;i>=0;i--){
   const at=(latest-i+historySize)%historySize*stride+p.id*3
   append(t,xyz[at],xyz[at+1],xyz[at+2])
  }
 }
 function previous(p,out){
  if(valid[p.id]<2)return out.copy(p)
  const at=((latest+historySize-1)%historySize)*stride+p.id*3
  return out.fromArray(xyz,at)
 }
 return {capture,lift,read,previous}
}
const inside=(x,y,z,px=x,py=y,pz=z)=>Math.abs(x)<2.395&&y>.04&&y<2.93&&Math.abs(z)<1.927&&
  !bounds(x,y,z)&&!(x>1.44&&z< -1.36&&y<2.61)&&!blocked(px,py,pz,x,y,z)
const windCount=320,heatCount=242
// A soft rounded glint at the moving end remains legible even when a
// streamline is almost parallel to the viewer, where a ribbon foreshortens.
function tips(root,alpha,lag){
 const interval=Math.round(.25/step)
 const n=windCount+heatCount+Math.floor((capacity-1)/interval)
 const g=new T.BufferGeometry()
 const position=new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage)
 const info=new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage)
 const prior=new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage)
 g.setAttribute('position',position);g.setAttribute('head',info);g.setAttribute('prior',prior)
 const factor={value:1}
 const m=new T.ShaderMaterial({
  transparent:true,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending,
  uniforms:{lag,factor,windFade:alpha.wind,heatFade:alpha.heat},
  vertexShader:`
   attribute vec3 head,prior;
   uniform float factor,windFade,heatFade,lag;
   varying vec4 light;
   void main(){
    #ifdef FOLLOW_MOTION
     vec4 p=modelViewMatrix*vec4(mix(position,prior,lag),1.);
    #else
     vec4 p=modelViewMatrix*vec4(position,1.);
    #endif
    gl_Position=projectionMatrix*p;
    gl_PointSize=clamp(factor*head.x*(6.+7./max(.95,-p.z)),2.2,22.);
    vec3 c=mix(vec3(.61,1.,.984),head.z<0.?vec3(.54,.83,1.):vec3(1.,.73,.43),abs(head.z));
    if(head.z>1.5)c=vec3(1.,.755,.286);
    float fade=head.z>1.5?1.:(head.z==0.?windFade:heatFade);
    light=vec4(c,head.y*fade*smoothstep(.11,.6,-p.z));
   }`,
  fragmentShader:`
   varying vec4 light;
   void main(){
    vec2 p=gl_PointCoord-.5;
    float r=dot(p,p);
    gl_FragColor=vec4(light.rgb,light.w*(.85*exp(-79.*r)+.172*exp(-19.*r)));
   }`
 })
 const points=new T.Points(g,m)
 points.name='Current tips';points.frustumCulled=false;points.renderOrder=5;root.add(points)
 let count=0
 return {
  mesh:points,
  add(t,a,tint){
   const k=(t.next-2+historySize)%historySize*3
   prior.setXYZ(count,t.xyz[k],t.xyz[k+1],t.xyz[k+2])
   position.setXYZ(count,t.x,t.y,t.z)
   info.setXYZ(count++,t.scale,a,tint)
  },
  // Each mark is a quarter second older than the preceding one. Suppress
  // almost stationary repeats to keep a settled mote from flaring white.
  marks(t){
   const a=t.xyz
   let prev=((t.next+historySize-1)%historySize)*3
   for(let back=interval;back<t.length;back+=interval){
    const k=((t.next-1-back+historySize)%historySize)*3
    if(Math.hypot(a[k]-a[prev],a[k+1]-a[prev+1],a[k+2]-a[prev+2])<.015)continue
    const j=back+1<t.length?(k+historySize*3-3)%(historySize*3):k
    prior.setXYZ(count,a[j],a[j+1],a[j+2])
    position.setXYZ(count,a[k],a[k+1],a[k+2])
    info.setXYZ(count++,1.9,1.38-.66*back/capacity,2)
    prev=k
   }
  },
  resize(height){factor.value=Math.max(.78,height/960)},
  finish(){
   points.visible=count>0;g.setDrawRange(0,count)
   if(count)for(const a of [position,info,prior]){
    a.clearUpdateRanges();a.addUpdateRange(0,count*3);a.needsUpdate=true
   }
   count=0
  }
 }
}
export function pathSystem(root,alpha,lag){
 const traces=Array.from({length:windCount+heatCount},(_,i)=>path(i>=windCount))
 const lines=strokeBatch(root,traces.length,'Air currents',alpha,lag),glints=tips(root,alpha,lag)
 const trajectory=strokeBatch(root,1,'Selected particle path',alpha,lag,true)
 const record=path(),v0=new Float32Array(4),v1=new Float32Array(4)
 let history=dustHistory(),seed=395421,fan=0,windowOpen=0,power=0,bulb=false,chair=false
 const random=()=>{seed=seed*16807%2147483647;return seed/2147483647}
 function birth(t,i,w){
  const thermal=i>=windCount,k=thermal?(i-windCount)/heatCount:i/windCount
  t.next=t.length=t.age=0;t.scale=.62+random()*.54;t.span=.48+random()*.52
  t.life=29+Math.floor(random()*66)
  let x,y,z
  const warm=w.thermal
  if(!thermal&&w.fan&&k<(w.sweep?.39:.264)){
   const theta=random()*Math.PI*2,r=.25*Math.sqrt(random())
   const point=w.pose.at(.257+.048*random(),r*Math.sin(theta),r*Math.cos(theta))
   x=point[0];y=point[1];z=point[2]
   t.life=w.sweep?16+Math.floor(30*random()):24+Math.floor(36*random())
  }else if(w.window&&(thermal?k>=.20&&k<.39:k>.68&&k<.884)){
   x=-2.302+random()*.16
   y=sill+gap(w)*((w.outside>w.indoorAtWindow?.54:.04)+random()*.43)
   z=-1.228+random()*1.81
  }else if((w.heat||warm.radiator.temp>23)&&(thermal?k<.20:k>.41&&k<.59)){
   x=-2.328+random()*.171;y=.665+.113*random();z=-.961+random()*1.31
  }else if((w.lamp||warm.bulb.temp>23)&&(thermal?k>=.39&&k<.55:k>.89&&k<.94)){
   x=.736+(random()-.5)*.275;y=1.393+.096*random();z=-1.36+(random()-.5)*.264
   t.scale*=1.05;t.life=19+Math.floor(40*random())
  }else if(thermal&&w.cup>27&&k>=.55&&k<.625){
   x=-.432+(random()-.5)*.13;y=.993+random()*.085;z=-1.085+(random()-.5)*.129
   t.scale*=.76
  }else if(thermal&&k>=.625&&k<.705&&(w.speed>.2||warm.motor.temp>23)){
   const motor=w.pose.at(-.156,(random()-.5)*.151,.10+.067*random())
   x=motor[0];y=motor[1];z=motor[2]
  }else if(thermal&&k>=.705&&k<.807&&(w.seated||warm.seat.temp>23)){
   x=.705+(random()-.5)*.398;y=w.seated?1.04+.35*random():.5+random()*.06;z=-.36+(random()-.5)*.33
  }else if(thermal&&k>=.807&&k<.917&&warm.floor.temp>22.4){
   x=-.948+random()*1.89;y=.191+.072*random();z=-.656+random()*1.499
  }else if(thermal&&k>=.917&&k<.95&&warm.page.temp>22.4){
   x=.586+random()*.217;y=.932+.04*random();z=-1.353+random()*.31
  }else{
   // Sample the room. Prefer moving air for wind and displaced isotherms
   // for thermal tracers, including residual motion after a source is off.
   for(let pass=0;pass<5;pass++){
    x=random()*4.65-2.325;y=.136+random()*2.68;z=random()*3.78-1.89
    if(!inside(x,y,z))continue
    w.sample(x,y,z,v0)
    if(thermal?Math.abs(v0[3]-22)>.48:Math.abs(v0[0])+Math.abs(v0[1])+Math.abs(v0[2])>.066)break
   }
  }
  if(inside(x,y,z))append(t,x,y,z)
 }
 function clear(){
  for(const t of traces)t.length=t.next=t.wait=0
  history=dustHistory();seed=395421;fan=windowOpen=power=0;bulb=chair=false;glints.finish()
  lines.mesh.visible=false;trajectory.mesh.visible=false
 }
 function advance(w){
  history.capture(w)
  // Maintain history with the layers hidden. A user can pause first and
  // turn on an existing flow without advancing the physical simulation.
  const startFan=!fan&&w.fan,startWindow=!windowOpen&&w.window,startHeat=!power&&w.heat
  const startLamp=!bulb&&w.lamp,startChair=!chair&&w.seated
  fan=w.fan;windowOpen=w.window;power=w.heat;bulb=w.lamp;chair=w.seated
  for(let i=0;i<traces.length;i++){
   const t=traces[i],thermal=i>=windCount
   if(startFan||startWindow||startHeat||startLamp||startChair){
    const k=thermal?(i-windCount)/heatCount:i/windCount
    if(startFan&&!thermal&&k<.39||startWindow&&(thermal?k>=.20&&k<.39:k>.68&&k<.884)||
       startHeat&&(thermal?k<.20:k>.41&&k<.59)||startLamp&&thermal&&k>=.39&&k<.55||
       startChair&&thermal&&k>=.705&&k<.807){
     t.length=0;t.wait=Math.floor(random()*15)
    }
   }
   if(t.wait>0){t.wait--;continue}
   if(!t.length||t.age>=t.life)birth(t,i,w)
   if(!t.length)continue
   // Midpoint integration is independent of the statistical dust samples.
   const {x,y,z}=t
   w.sample(x,y,z,v0)
   w.sample(x+v0[0]*step*.5,y+v0[1]*step*.5,z+v0[2]*step*.5,v1)
   const nx=x+v1[0]*step,ny=y+v1[1]*step,nz=z+v1[2]*step
   if(!inside(nx,ny,nz,x,y,z)){t.length=0;continue}
   t.speed=Math.hypot(v1[0],v1[1],v1[2])
   if(thermal){
    // The birth point precedes the first midpoint. Reuse both samples and
    // write the same ring slot as append(), including after wraparound.
    if(t.length===1)t.tints[0]=heatTint(v0[3])
    t.tints[t.next]=t.tint=heatTint(v1[3])
   }
   append(t,nx,ny,nz);t.age++
  }
 }
 let wind,heat,trail,selection
 function lift(w){
  history.lift(w)
  if(selection&&w.liftedIds.includes(selection.id))selection=undefined
 }
 function display(state,width,height,layers,stepChanged){
  lines.resize(width,height);trajectory.resize(width,height);glints.resize(height)
  const {look,tracked=null}=state,level=layers.heat?look.heat:null
  // Tracer tips share the flow intensity, but not the ribbon length.
  // Only the tips also contain time marks for the selected dust sample.
  const flowChanged=stepChanged||wind!==layers.wind||heat!==level
  const selectionChanged=stepChanged||selection!==tracked
  const updateLines=flowChanged||trail!==look.trail,updateTips=flowChanged||selectionChanged
  if(!updateLines&&!updateTips)return
  wind=layers.wind;heat=level;trail=look.trail;selection=tracked
  if(selectionChanged){
   trajectory.begin()
   if(tracked){history.read(tracked,record);trajectory.push(record,capacity,.91,2)}
   trajectory.finish()
  }
  if(updateLines)lines.begin()
  if(layers.heat||layers.wind)for(let i=0;i<traces.length;i++){
   const thermal=i>=windCount
   if(thermal?!layers.heat:!layers.wind)continue
   const t=traces[i]
   if(t.length<2)continue
   const age=Math.min(1,t.age/6,(t.life-t.age)/9)
   const tint=t.tint
   const bright=thermal?Math.abs(tint)*.95*look.heat/100:.42+.39*Math.min(1,t.speed*2.8)
   const alpha=age*bright*Math.min(1,t.speed*19)
   if(alpha<.012)continue
   if(updateTips)glints.add(t,alpha,tint)
   if(updateLines)lines.push(t,Math.max(2,1+Math.round(look.trail*t.span/step)),alpha,tint)
  }
  if(updateLines)lines.finish()
  if(updateTips){
   if(tracked)glints.marks(record)
   glints.finish()
  }
 }
 function checkpoint(){
  const saved=traces.map(t=>({...t,xyz:t.xyz.slice(),tints:t.tints&&t.tints.slice()}))
  // The next world receives a new ring via clear(). Keep the detached
  // ring for undo rather than copying the whole room history on the UI thread.
  const previous={seed,fan,power,windowOpen,history,bulb,chair}
  return ()=>{
   for(let i=0;i<traces.length;i++)Object.assign(traces[i],saved[i])
   history=previous.history
   seed=previous.seed;fan=previous.fan;power=previous.power
   windowOpen=previous.windowOpen;bulb=previous.bulb;chair=previous.chair
  }
 }
 // Use the original vertex program at the exact endpoints. Very short
 // segments amplify tiny rounding differences when expanding the ribbon.
 // The renderer caches both programs. Switching never changes the buffers.
 let interpolating=false
 function sample(){
  const active=lag.value>0
  if(active===interpolating)return
  interpolating=active
  for(const {mesh} of [lines,trajectory,glints]){
   mesh.material.defines=active?{FOLLOW_MOTION:1}:{}
   mesh.material.needsUpdate=true
  }
 }
 return {sample,advance,display,clear,checkpoint,lift,
  capture:w=>history.capture(w),previous:(p,out)=>history.previous(p,out)}
}
