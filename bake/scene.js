import {createRoom} from '../src/model.js'
import * as T from 'three'

// Export linear material factors and small colour maps. The solver samples
// wood, book covers, botanical plates and textiles where a bounce actually
// lands. Full resolution textures are kept for the visible surface shaders.
const size=256
const textures=new Map()
function textureIndex(t){
 if(!t)return -1
 if(!textures.has(t)){
  const ctx=document.createElement('canvas').getContext('2d')
  ctx.canvas.width=ctx.canvas.height=size
  ctx.drawImage(t.image,0,0,size,size)
  const image=ctx.getImageData(0,0,size,size)
  textures.set(t,{index:textures.size,pixels:image.data})
 }
 return textures.get(t).index
}
window.dump=async()=>{
 const {root,mapping,drapes}=await createRoom()
 const list=[];let count=0,clothCount=0
 root.traverse(o=>{
  if(!o.isMesh||o.material.isMeshBasicMaterial)return
  let type=o.material.finish==='damask'?1:o.material.emissive.getHex()?2:0
  for(let a=o;a!==root;a=a.parent){
    if(['Sliding Sash','Rotor','Runner','Tieback'].includes(a.name))return
    if(a.name==='Neck swivel'||a.name==='Pitch joint')type=3
  }
  const geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry
  list.push([geo,o,type]);count+=geo.attributes.position.count/3
 })
 // Secondary visibility structure for transport through the *drawn* drape.
 for(const {fabric,closed} of drapes){
  const g=fabric.geometry.clone()
  g.setAttribute('position',new T.BufferAttribute(closed.slice(),3))
  g.computeVertexNormals()
  const geo=g.index?g.toNonIndexed():g
  list.push([geo,fabric,4]);clothCount+=geo.attributes.position.count/3
 }
 const data=new Float32Array((count+clothCount)*35)
 const v=new T.Vector3()
 let k=0
 for(const [geo,o,type] of list){
  const {position,normal,atlasUv,uv}=geo.attributes
  const normalMat=new T.Matrix3().getNormalMatrix(o.matrixWorld)
  const color=o.material.color.clone().multiplyScalar(1-.52*o.material.metalness)
  const tex=textureIndex(o.material.map)
  for(let i=0;i<position.count;i++){
   v.fromBufferAttribute(position,i).applyMatrix4(o.matrixWorld).toArray(data,k);k+=3
   v.fromBufferAttribute(normal,i).applyMatrix3(normalMat).normalize().toArray(data,k);k+=3
   data[k++]=atlasUv.getX(i)*mapping.width-.5
   data[k++]=atlasUv.getY(i)*mapping.width-.5
   data[k++]=uv.getX(i);data[k++]=1-uv.getY(i)
   if(i%3===2){color.toArray(data,k);k+=3;data[k++]=type;data[k++]=tex}
  }
 }
 if(data.some(x=>!Number.isFinite(x))||k!==data.length)throw Error('Invalid bake geometry')
 const header=new Float32Array([mapping.width,mapping.height,count,clothCount,textures.size,size])
 const chunks=[header,data,...Array.from(textures.values(),q=>q.pixels)]
 const a=document.createElement('a')
 a.download='geometry.bin';a.href=URL.createObjectURL(new Blob(chunks));a.click()
 return {...mapping,triangles:count,curtainTriangles:clothCount,maps:textures.size}
}
