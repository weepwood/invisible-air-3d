import * as T from 'three'

// coffee() in model.js supplies the bake proxy. Match the 36-sided inner
// wall from (r,y) = (54,68) to (58,147) mm, leaving 20 µm clearance.
export function coffeeSurface(room){
 const liquid=room.parts.Coffee.getObjectByName('Coffee · 35180c')
 const wallSlope=4/79,radius=y=>.054+(y-.068)*wallSlope-.00002
 const level=.14,rise=.0015,width=.003,bottom=.139
 const edge=radius(level+rise),segments=36,bands=4
 const positions=[],normals=[],uv=[],indices=[]
 function vertex(x,y,z,nx,ny,nz){
  const scale=1/Math.hypot(nx,ny,nz)
  normals.push(nx*scale,ny*scale,nz*scale)
  uv.push(.5+z/(2*edge),.5+x/(2*edge))
  return positions.push(x,y,z)/3-1
 }
 function ring(r,y,radial,up){
  const start=positions.length/3
  for(let i=0;i<segments;i++){
   const a=2*Math.PI*i/segments,x=Math.sin(a),z=Math.cos(a)
   vertex(r*x,y,r*z,radial*x,up,radial*z)
  }
  return start
 }
 function strip(a,b){
  for(let i=0;i<segments;i++){
   const j=(i+1)%segments
   indices.push(a+i,b+i,a+j,b+i,b+j,a+j)
  }
 }
 // Flat centre at the plume origin, then a quadratic rise with analytic normals.
 const centre=vertex(0,level,0,0,1,0),flat=ring(edge-width,level,0,1)
 let previous=flat
 for(let j=1;j<=bands;j++){
  const t=j/bands
  const next=ring(edge-width*(1-t),level+rise*t*t,-2*rise*t/width,1)
  strip(previous,next);previous=next
 }
 // Close the volume with separate side and base normals for the GLB.
 strip(ring(edge,level+rise,1,-wallSlope),ring(radius(bottom),bottom,1,-wallSlope))
 const base=ring(radius(bottom),bottom,0,-1),centreBelow=vertex(0,bottom,0,0,-1,0)
 for(let i=0;i<segments;i++){
  const j=(i+1)%segments
  indices.push(centre,flat+i,flat+j,centreBelow,base+j,base+i)
 }
 const g=new T.BufferGeometry()
 g.setIndex(indices)
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 // Use live lighting, never the original disk's baked UVs.
 g.setAttribute('atlasUv',new T.BufferAttribute(new Float32Array(uv.length).fill(-1),2))
 liquid.geometry=g
 liquid.material=liquid.material.clone()
 liquid.material.roughness=.22
}
