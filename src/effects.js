import {plume} from './mist.js'
import * as T from 'three'
import {thermalGrid,beam,capacity} from './physics.js'
import {gap} from './thermal.js'
import {windowLight} from './sash.js'
import {lampSpill} from './lamp.js'
import {layerFades} from './fades.js'
import {pathSystem} from './paths.js'

export const natural=Object.freeze({density:100,brightness:100,trail:.85,heat:85,steam:true,beamOnly:false})
const fraction=v=>v-Math.floor(v)
const textureSeed=Float32Array.from({length:capacity+1},(_,id)=>fraction(Math.sin(id*12.538+3.9)*43758.411))
// A display ratio selects an exact, stable prefix of a shuffled list.
// The sequence is independent of brightness, particle size and the solver.
// IDs are one-based. A particle remains in the subset as the camera moves.
function makeFilter(){
 const order=Uint16Array.from({length:capacity},(_,i)=>i)
 const eligible=new Uint16Array(capacity),mask=new Uint8Array(capacity+1)
 let seed=25879
 for(let i=capacity-1;i>0;i--){
  seed=seed*16807%2147483647
  const j=Math.floor((i+1)*seed/2147483647)
  const value=order[i];order[i]=order[j];order[j]=value
 }
 return function visible(w,look){
  let n=0
  for(let i=0;i<capacity;i++){
   const p=w.dust[order[i]]
   if(p.state!=='air'||look.beamOnly&&(!w.curtain||beam(p.x,p.y,p.z)<=.5))continue
   eligible[n++]=p.id
  }
  mask.fill(0)
  for(let i=0,limit=Math.round(n*look.density/100);i<limit;i++)mask[eligible[i]]=1
  return mask
 }
}
const vertex=`
attribute vec4 effect;
attribute vec3 motion;
#ifndef FIELD
 attribute vec3 prior;
#endif
uniform float size,lag;
varying vec4 fleck;
varying vec2 axis;
varying float stretch;
void main(){
 vec3 center=position;
 #ifndef FIELD
  if(lag>0.)center=mix(position,prior,lag);
 #endif
 vec4 p=modelViewMatrix*vec4(center,1.);
 gl_Position=projectionMatrix*p;
 float z=max(.38,-p.z);
 vec2 velocity=(mat3(modelViewMatrix)*motion).xy;
 float speed=length(velocity);
 axis=speed>.0001?vec2(velocity.x,-velocity.y)/speed:vec2(1.,0.);
 stretch=1.+min(2.8,speed*.91);
 float sizePx=effect.x*size/z;
 #if defined(MOTES)
  float blur=pow(1.-smoothstep(.28,1.78,z),2.)*effect.z;
  sizePx=min(52.,sizePx)+blur*34.*size;
  fleck=vec4(effect.y*mix(.22,1.,smoothstep(.3,1.2,z)),blur,effect.w,effect.z);
 #else
  fleck=effect;
  #if defined(FIELD)
   if(lag>0.)fleck.y=mix(effect.y,effect.w,lag);
   fleck.z*=clamp(sizePx/218.,1.,2.1);
  #endif
 #endif
 gl_PointSize=clamp(stretch*sizePx,1.25,215.);
 #if defined(FIELD)
  // Tighten the area of faint Gaussian heat splats. Preserve the original
  // falloff and radius in the fragment shader. Only drop the footprint
  // below a fraction of one display level, not physical grid samples.
  // Keep the active endpoint's footprint during a threshold fade. Otherwise
  // the small-splat cutoff removes the faint half of the transition.
  float amplitude=abs(fleck.y);
  if(amplitude>0.&&(effect.y==0.||effect.w==0.))amplitude=abs(effect.y+effect.w);
  float peak=amplitude*fleck.z*(.17+.83*smoothstep(.08,.83,amplitude));
  float edge=min(1.,.016+.00075/max(peak,.00001));
  float span=min(1.,2.*sqrt(max(0.,-log(edge)/17.)));
  if(span<.01)gl_Position=vec4(3.,3.,3.,1.);
  fleck.w=max(span,.01);
  gl_PointSize*=fleck.w;
 #endif
}`
const dustShader=`
 varying vec4 fleck;
 varying vec2 axis;
 varying float stretch;
 void main(){
  vec2 d=gl_PointCoord-.5;
  vec2 p=vec2(dot(d,axis),dot(d,vec2(-axis.y,axis.x))*stretch);
  float d2=dot(p,p),halo=exp(-22.*d2);
  float core=exp(-(122.-26.*fleck.w)*d2);
  float glow=mix(core+.218*halo,.135*halo+.061*exp(-64.*d2),fleck.y);
  vec3 gold=mix(vec3(.938,.864,.651),vec3(1.,.774,.358),fleck.z);
  vec3 color=mix(gold,vec3(1.,.96,.815),core*.55);
  gl_FragColor=vec4(color,opacity*glow*fleck.x/sqrt(stretch));
 }`
const mistShader=`
 varying vec4 fleck;
 void main(){
  vec2 q=(gl_PointCoord-.5)*2.;
  float a=fleck.z,c=cos(a),s=sin(a);
  vec2 p=mat2(c,-s,s,c)*q;
  p.x+=.075*sin(p.y*6.+fleck.w);
  p.x*=1.32;
  float body=max(0.,exp(-4.8*dot(p,p))-.012);
  float w=.91+.09*cos(p.y*8.-fleck.w)*sin(p.x*11.+2.*fleck.w);
  gl_FragColor=vec4(.83,.921,.963,opacity*body*fleck.y*w);
 }`
const thermalShader=`
 varying vec4 fleck;
 void main(){
  vec2 p=(gl_PointCoord-.5)*fleck.w;
  float r=dot(p,p);
  if(r>.238)discard;
  float weight=max(0.,exp(-17.*r)-.016);
  float t=abs(fleck.y);
  // Overlapping faint cells must not wash out a distant solid surface.
  // Keep concentrated plumes visible and attenuate a near-uniform room.
  weight*=.17+.83*smoothstep(.08,.83,t);
  vec3 cool=mix(vec3(.08,.357,.849),vec3(.34,.795,1.),t);
  vec3 warm=mix(vec3(1.,.27,.105),vec3(1.,.673,.151),t*t);
  gl_FragColor=vec4(fleck.y<0.?cool:warm,opacity*weight*t*fleck.z);
 }`
function cloud(root,name,capacity,shader,opacity,shared,order,motes=false,thermal=false){
 const geo=new T.BufferGeometry()
 const attr=(name,count)=>{
  const a=new T.BufferAttribute(new Float32Array(capacity*count),count)
  a.setUsage(T.DynamicDrawUsage);geo.setAttribute(name,a);return a
 }
 const where=attr('position',3),style=attr('effect',4),motion=attr('motion',3)
 const prior=thermal?null:attr('prior',3)
 const dynamic=[where,style]
 if(motes)dynamic.push(motion)
 if(prior)dynamic.push(prior)
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,toneMapped:false,
  // Overlapping droplets approach the mist colour without adding past it.
  blending:motes?T.AdditiveBlending:T.NormalBlending,
  uniforms:{...shared,opacity},defines:motes?{MOTES:1}:thermal?{FIELD:1}:{},vertexShader:vertex,fragmentShader:'uniform float opacity;\n'+shader})
 const object=new T.Points(geo,mat)
 object.name=name;object.renderOrder=order;object.frustumCulled=false;root.add(object)
 function done(count,styleOnly=false){
  geo.setDrawRange(0,count);object.visible=count>0
  if(count)for(const a of dynamic){
   if(styleOnly&&a!==style)continue
   a.clearUpdateRanges();a.addUpdateRange(0,count*a.itemSize);a.needsUpdate=true
  }
 }
 return {object,where,style,motion,prior,done}
}
export function effects(scene,sash){
 const root=new T.Group();root.name='Air observations';scene.add(root)
 const fades=layerFades(),{alpha}=fades,lag={value:0}
 const shared={lag,size:{value:1}}
 const dust=cloud(root,'Suspended dust',capacity,dustShader,alpha.dust,shared,5,true)
 const steam=plume()
 const mist=cloud(root,'Condensed droplets',140,mistShader,alpha.steam,shared,6)
 const heat=cloud(root,'Temperature field',30720,thermalShader,alpha.heat,shared,3,false,true)
 const paths=pathSystem(root,alpha,lag),births=new Float64Array(capacity+1).fill(-10)
 const counts={dust:0,lifted:0,steam:0,heat:0}
 const visible=makeFilter()
 let previousWorld,previousTick,dustKey,lastSashY,mistKey,heatTick,level,heatCount=0

 function burst(w){
  paths.lift(w);dustKey=null
  for(const id of w.liftedIds)births[id]=w.time
 }
 function clear(){
  previousWorld=null;fades.finish();paths.clear();steam.clear();births.fill(-10)
 }
 // Interpolation uses the same lag as the shaders and leaves history intact.
 const start=new T.Vector3()
 function displayPoint(q,out){
  if(!lag.value)return out.copy(q)
  paths.previous(q,start)
  return out.copy(q).lerp(start,lag.value)
 }
 function drawDust(w,look,lum,enabled,sashY,styleOnly){
  let count=0,lifted=0
  // At the natural 100% setting the shuffled subset contains every
  // suspended ID. Skip constructing it without changing drawing order.
  const mask=enabled&&(look.density<100||look.beamOnly)?visible(w,look):null
  if(enabled)for(const q of w.dust){
   if(mask?!mask[q.id]:q.state!=='air')continue
   const {x,y,z,id}=q,t=textureSeed[id]
   const sunlight=lum*beam(x,y,z)
   const age=w.time-births[id]
   const wake=age>=0&&age<1.85?(1-age/1.85)**2:0
   if(wake>0)lifted++
   const grid=sunlight?windowLight(x,y,z,sashY):1
   const flicker=.87+.13*Math.sin(1.1*x+6.8*y+9.1*z+t*34+w.time*(.66+t*.94))
   const spill=w.lamp?lampSpill(q):0
   const scatter=sunlight*(.34+.66*grid)
   const a=(.042+.034*lum+.844*scatter+.88*wake+spill)*flicker*(.78+.35*t)*(look.brightness*.01)
   if(!styleOnly){
    paths.previous(q,start)
    dust.prior.setXYZ(count,start.x,start.y,start.z)
    dust.where.setXYZ(count,x,y,z);dust.motion.setXYZ(count,q.vx,q.vy,q.vz)
   }
   dust.style.setXYZW(count++,q.size*(13+sunlight*11+wake*12),a,t,Math.min(1,sunlight+.54*wake+2*spill))
  }
  dust.done(count,styleOnly)
  counts.dust=count;counts.lifted=lifted
 }
 function draw(state,lum,width,height,now=performance.now(),mix=1){
  lag.value=1-mix;paths.sample()
  shared.size.value=height/900
  const {w,look}=state,layers=fades.sample(state,now)
  const stepChanged=previousWorld!==w||previousTick!==w.tick
  if(previousWorld!==w)heatTick=-1
  previousWorld=w;previousTick=w.tick
  if(stepChanged)paths.capture(w)
  const motes=[layers.dust,w.lamp,w.curtain,lum,look.density,look.brightness,look.beamOnly].join('|')
  // The displayed sash can still be travelling while the solver is paused.
  const sashY=sash?.position.y??1.32+gap(w)
  const refresh=stepChanged||dustKey!==motes
  if(refresh||layers.dust&&lum&&sashY!==lastSashY){
   dustKey=motes;lastSashY=sashY
   drawDust(w,look,lum,layers.dust,sashY,!refresh)
  }
  const droplets=[layers.steam,w.lamp,w.cup,lum].join('|')
  if(stepChanged||mistKey!==droplets){
   mistKey=droplets;counts.steam=steam.draw(mist,w,lum,layers.steam)
  }
  paths.display(state,width,height,layers,stepChanged)
  // The field may have been hidden for several ticks.
  if(layers.heat&&(heatTick!==w.tick||level!==look.heat)){
   heatCount=0;level=look.heat;heatTick=w.tick
   // Keep the active-cell readout independent of fading predecessors.
   let drawn=0
   thermalGrid(w,(x,y,z,d,old)=>{
    if(d)heatCount++
    heat.where.setXYZ(drawn,x,y,z)
    heat.style.setXYZW(drawn++,401,Math.tanh(d*.164),.00122*look.heat,Math.tanh(old*.164))
   },true)
   heat.done(drawn)
  }
  counts.heat=layers.heat?heatCount:0
  heat.object.visible=layers.heat&&heat.object.geometry.drawRange.count>0
 }
 function checkpoint(){
  const times=births.slice(),resume=paths.checkpoint(),restoreMist=steam.checkpoint()
  return ()=>{births.set(times);resume();restoreMist();previousWorld=null}
 }
 return {root,draw,fades,visible,displayPoint,lag,advance(w){paths.advance(w);steam.advance(w)},clear,burst,counts,checkpoint}
}
