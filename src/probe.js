import {stations} from './measurements.js'
import {chart} from './trend.js'
import {Vector3,Box3,Ray,MathUtils} from 'three'
import {bounds} from './physics.js'
import {head,range} from './controls.js'
import {icon} from './icons.js'

const v=(...a)=>new Vector3(...a)
export function station(name){
 return {name,pos:v(...stations[name].slice(1)),field:name==='fan'||name==='axis'?'speed':'temp'}
}
export function probePanel(){
 return head('空气探针','editTitle','pulse')+
  '<div class="preset stations">'+Object.entries(stations).map(([name,[label]])=>'<button data-station="'+name+'">'+label+'</button>').join('')+'</div>'+
  '<div id="probeData" class="readout"></div>'+chart()+
  '<div id="depthRange" hidden>'+range('depth','沿点选时的视线 · 近到远',0,100,1,'%')+'</div>'+
  '<div class="flex"><button id="pick">'+icon('pointer')+'在画面中点选</button><button id="targetProbe">'+icon('focus')+'定位</button></div>'+
  '<div id="statusLine"></div>'
}
// Only the air before the first opaque object can be picked. The camera can
// start inside or outside the room. Exclude the boundary cells of the solver.
const domain=new Box3(v(-2.35,.15,-1.85),v(2.35,2.85,1.85))
function freeSpace(ray,distance){
 const r=new Ray(ray.at(ray.origin.length()+8,v()),ray.direction.clone().negate())
 const a=domain.containsPoint(ray.origin)?ray.origin.clone():ray.intersectBox(domain,v())
 const b=r.intersectBox(domain,v())
 if(!a||!b)return null
 const start=a.distanceTo(ray.origin)+.02
 const end=Math.min(distance,b.distanceTo(ray.origin))-.02
 const q=v()
 let last=0
 for(let i=start;i<=end;i+=.025){
  ray.at(i,q)
  if(bounds(q.x,q.y,q.z)||q.x>1.44&&q.z< -1.36&&q.y<2.61)break
  last=i
 }
 if(last<=start+.01)return null
 return {near:ray.at(start,v()),far:ray.at(last,v())}
}
// Search exactly the segments the GPU draws, never empty portions of the
// ring buffer. Interpolate in perspective to recover a 3D point between
// two samples. This is done only for an explicit pick, never on each frame.
function nearestLine(x,y,camera,lines,limit){
 if(!lines.visible)return
 const geo=lines.geometry,indices=geo.index.array,pos=geo.attributes.position
 const p=v(),q=v(),snap=v(),prior=v(),lag=lines.material.uniforms.lag.value
 function projected(out,i){
  out.fromBufferAttribute(pos,i)
  if(lag)out.lerp(prior.fromBufferAttribute(geo.attributes.prior,i),lag)
  return out.project(camera)
 }
 let best=limit*limit,answer
 for(let i=0;i<geo.drawRange.count;i+=6){
  const k=indices[i]
  if(geo.attributes.style.getY(k+2)<.06)continue
  projected(p,k);projected(q,k+2)
  if(Math.max(Math.abs(p.z),Math.abs(q.z))>=1)continue
  const u=(p.x+1)*innerWidth*.5,w=(1-p.y)*innerHeight*.5
  const dx=(q.x-p.x)*innerWidth*.5,dy=(p.y-q.y)*innerHeight*.5
  const f=MathUtils.clamp(((x-u)*dx+(y-w)*dy)/(dx*dx+dy*dy+1e-9),0,1)
  const sx=u+dx*f,sy=w+dy*f,d=(x-sx)**2+(y-sy)**2
  if(d>=best)continue
  best=d
  answer={x:sx,y:sy,pos:snap.copy(p).lerp(q,f).unproject(camera)}
 }
 return answer
}
export function sampleRay(x,y,camera,lines,cast,coarse){
 const snap=nearestLine(x,y,camera,lines,coarse?20:11)
 if(snap){
  const {ray,distance}=cast(snap.x,snap.y)
  const segment=freeSpace(ray,distance)
  if(segment){
   const {near,far}=segment
   const len=near.distanceTo(far),d=near.distanceTo(snap.pos)
   if(Math.abs(d+snap.pos.distanceTo(far)-len)<.001){
    return {...segment,depth:Math.round(d/len*100),pos:snap.pos,name:'flow'}
   }
  }
 }
 const {ray,distance}=cast(x,y),segment=freeSpace(ray,distance)
 if(segment)return {...segment,pos:segment.near.clone().lerp(segment.far,.5),name:'room',depth:50}
 return null
}
