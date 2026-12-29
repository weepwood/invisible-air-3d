import * as T from 'three'

// Build a second, non-overlapping UV set from the procedural primitives, before
// the static mesh batches are merged. Both the offline baker and web renderer
// use this code. A chart always has a two pixel gutter on each side.
export const width=2560
const pad=2
export function layout(root){
 const charts=[]
 let live=0
 for(const part of root.children)part.traverse(o=>{
  if(!o.isMesh||!o.material.isMeshStandardMaterial)return
  const geo=o.geometry,pa=geo.parameters,m=o.material
  const {position:P,uv}=geo.attributes
  const light=new T.BufferAttribute(new Float32Array(P.count*2).fill(-1),2)
  geo.setAttribute('atlasUv',light)
  const margins=m.finish==='walnut'||m.finish==='binding'?new T.BufferAttribute(new Float32Array(P.count*4),4):null
  if(margins)geo.setAttribute('margin',margins)
  let moving=false
  for(let a=o;a!==root;a=a.parent)if(['Neck swivel','Pitch joint','Sliding Sash','Left Drape','Right Drape'].includes(a.name))moving=true
  const add=(start,count,a,b,density,coord)=>{
   if(moving||a<.003||b<.003||a*b<.00016){live++;return}
   const w=Math.max(3,Math.round(density*a)+1),h=Math.max(3,Math.round(density*b)+1)
   const swap=h>w
   charts.push({w:(swap?h:w)+pad*2,h:(swap?w:h)+pad*2,stamp(x,y){
    for(let i=start;i<start+count;i++){
     const [u,v]=coord?coord(i):[uv.getX(i),uv.getY(i)]
     light.setXY(i,(x+pad+.5+(swap?v:u)*((swap?h:w)-1))/width,
                       (y+pad+.5+(swap?u:v)*((swap?w:h)-1))/width)
    }
   }})
  }
  const partName=part.name
  let density={Room:102,Decor:154,Carpet:112,Chair:168,Desk:162,Bookcase:91,Window:143,Coffee:316,Lamp:213}[partName]||115
  if(geo.isBoxGeometry||geo.type==='BoxGeometry'||geo.type==='RoundedBoxGeometry'){
   const W=pa.width,H=pa.height,D=pa.depth
   const count=P.count/6
   for(let k=0;k<6;k++){
    const a=k<2?D:W,b=k===2||k===3?D:H
    const coord=i=>[.5+(k<2?P.getZ(i):P.getX(i))/a,.5+(k===2||k===3?P.getZ(i):P.getY(i))/b]
    if(margins)for(let i=k*count;i<(k+1)*count;i++){
     const [u,v]=coord(i)
     margins.setXYZW(i,(u-.5)*a,(v-.5)*b,a*.5,b*.5)
    }
    let d=density
    if(partName==='Room'){
     if(m.finish==='plaster')d=k===4||k===0||k===1?125:16
     if(m.finish==='plaster'&&(k===5||k===0&&o.position.x>0||k===1&&o.position.x<0))d=16
     if(o.position.y<0)d=o.position.y>-.03&&k===2?161:26
     // There is no lighting detail on the hidden underside of the plinth.
     if(o.position.y<-.03&&k===3)d=9
    }
    if(partName==='Desk'&&k===2&&W>2&&o.position.y>.8)d=412
    if(partName==='Decor'&&k===2&&o.parent.name==='Leather writing pad')d=532
    if(partName==='Window'&&k===2&&D>.22)d=299
    if(partName==='Bookcase'&&k!==4&&D>.2)d=54
    if(Math.min(a,b)<.015)d=Math.min(d,101)
    add(k*count,count,a,b,d,coord)
   }
  }else if(geo.type==='CylinderGeometry'){
   const r=Math.max(pa.radiusBottom,pa.radiusTop),sz=(pa.radialSegments+1)*(pa.heightSegments+1)
   add(0,sz,2*Math.PI*r,pa.height,density)
   let offset=sz
   for(const cap of [pa.radiusTop,pa.radiusBottom])if(cap>0&&!pa.openEnded){
    add(offset,2*pa.radialSegments+1,2*cap,2*cap,density)
    offset+=2*pa.radialSegments+1
   }
  }else if(geo.type==='LatheGeometry'){
   let maxR=0,len=0
   for(let i=0;i<pa.points.length;i++){
    maxR=Math.max(maxR,pa.points[i].x)
    if(i)len+=pa.points[i].distanceTo(pa.points[i-1])
   }
   add(0,P.count,maxR*pa.phiLength,len,density)
  }else if(geo.type==='TorusGeometry'){
   add(0,P.count,pa.radius*pa.arc,pa.tube*2*Math.PI,77)
  }else if(geo.type==='TubeGeometry'){
   add(0,P.count,pa.path.getLength(),pa.radius*2*Math.PI,112)
  }else if(geo.type==='SphereGeometry'){
   add(0,P.count,pa.radius*o.scale.x*pa.phiLength,pa.radius*o.scale.y*pa.thetaLength,106)
  }else if(geo.type==='PlaneGeometry'&&!moving){
   if(m.map?.name==='Laid paper')add(0,P.count,.255,.04,180)
   else if(o.parent.name==='Field notes')add(0,P.count,.24,.315,m.map?290:51)
   else if(m.vertexColors)add(0,P.count,o.scale.x,o.scale.y,102)
   else add(0,P.count,pa.width,pa.height,density)
  }
 })
 const shelves=[]
 let height=0,area=0,signature=0
 charts.sort((a,b)=>b.h-a.h||b.w-a.w)
 for(const c of charts){
  let row=shelves.findLast(s=>s.w+c.w<=width&&s.h>=c.h)
  if(!row){
   row={x:0,w:0,y:height,h:c.h};height+=c.h;shelves.push(row)
  }
  if(c.w>width||height>width)throw new Error('Lightmap overflow '+height+' x '+c.w)
  signature=(Math.imul(signature,31)+row.w*509+row.y*31+c.w*7+c.h)>>>0
  c.stamp(row.w,row.y);row.w+=c.w
  area+=(c.w-2*pad)*(c.h-2*pad)
 }
 return {width,height:Math.ceil(height/4)*4,area,charts:charts.length,signature,live}
}
