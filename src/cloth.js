import {DynamicDrawUsage} from 'three'

// The two indexed panels deform along local Z when a draft blows. Cache
// everything tied to the curtain rail. Keep the original surface equation,
// 96 × 58 cells and every triangle, including the backlit fold at the edge.
export function curtainMotion(drapes){
 const panels=drapes.map(d=>{
  const g=d.fabric.geometry,{position,normal,color}=g.attributes
  for(const a of [position,normal,color])a.setUsage(DynamicDrawUsage)
  const n=position.count
  const u=new Float64Array(n),drop=new Float64Array(n),rest=new Float64Array(n)
  for(let i=0;i<n;i++){
   u[i]=(i%(d.N+1))/d.N;drop[i]=1-d.base[3*i+1]/2.76
  }
  return {d,u,drop,rest,position,normal,color,indices:g.index.array}
 })
 return (sun,force,time)=>{
  const phase=force>.0001?time:0
  let changed=false
  for(const {d,u,drop,rest,position,normal,color,indices} of panels){
   if(d.sun===sun&&d.force===force&&d.phase===phase)continue
   const {base,closed,relaxed,tint}=d,p=position.array
   if(d.tintSun!==sun){
    d.cord.visible=sun>.965
    d.rings.forEach((o,i)=>o.position.x=-d.s*i*(.099*sun+.188*(1-sun)))
    for(let i=0,j=0;i<position.count;i++,j+=3){
     p[j]=base[j]*sun+closed[j]*(1-sun);p[j+1]=base[j+1]
     rest[i]=base[j+2]*sun+closed[j+2]*(1-sun)
     const c=tint[j]*sun+relaxed[i]*(1-sun)
     color.setXYZ(i,c,c,c)
    }
    color.needsUpdate=true;d.tintSun=sun
   }
   for(let i=0,j=2;i<position.count;i++,j+=3){
    p[j]=rest[i]+.027*force*Math.sin(3*time+base[j-1]*2+u[i]*4)*u[i]*drop[i]
   }
   normals(indices,p,normal.array)
   position.needsUpdate=normal.needsUpdate=true
   d.sun=sun;d.phase=phase;d.force=force;changed=true
  }
  return changed
 }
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
