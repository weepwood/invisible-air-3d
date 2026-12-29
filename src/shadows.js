import * as T from 'three'

// The sun needs positions, winding and sidedness, not a separate draw for
// every wood finish or book cover. Merge once in a rigid parent's coordinates.
// Do not mutate the meshes used for picking, colour, the gallery or GLB.
export function shadowCasters(renderer,scene,room){
 const light=scene.children.find(o=>o.isDirectionalLight&&o.castShadow)
 if(!light)return
 const root=new T.Group(),sets=new Map(),moves=[]
 const {swivel,tilt,spin}=room.rotor
 const frames=new Set([room.root,room.sash,swivel,tilt,spin])
 const cloth=new Set()
 for(const {fabric,cord,rings} of room.drapes){
  cloth.add(fabric);frames.add(cord)
  for(const ring of rings)frames.add(ring)
 }
 function proxy(geo,material,target){
  const mesh=new T.Mesh(geo,material)
  mesh.frustumCulled=false;mesh.castShadow=true;mesh.matrixAutoUpdate=false
  root.add(mesh);moves.push([target,mesh])
 }
 room.root.updateMatrixWorld(true)
 room.root.traverse(o=>{
  if(!o.isMesh||!o.castShadow)return
  const m=o.material
  if(cloth.has(o)||m.alphaTest||m.displacementMap||Array.isArray(m)||o.customDepthMaterial){
   proxy(o.geometry,m,o);return
  }
  let target=o
  while(!frames.has(target))target=target.parent
  let sides=sets.get(target)
  if(!sides){sides=new Map();sets.set(target,sides)}
  const key=m.side+':'+m.shadowSide
  let group=sides.get(key)
  if(!group){group={source:m,parts:[],length:0,indices:0};sides.set(key,group)}
  group.parts.push(o);group.length+=o.geometry.attributes.position.count
  group.indices+=o.geometry.index?.count??o.geometry.attributes.position.count
 })
 const v=new T.Vector3(),transform=new T.Matrix4(),inverse=new T.Matrix4()
 for(const [target,groups] of sets){
  inverse.copy(target.matrixWorld).invert()
  for(const {parts,length,source,indices} of groups.values()){
   const position=new T.BufferAttribute(new Float32Array(length*3),3)
   const order=new T.BufferAttribute(length>65535?new Uint32Array(indices):new Uint16Array(indices),1)
   let base=0,cursor=0
   for(const o of parts){
    transform.multiplyMatrices(inverse,o.matrixWorld)
    const {attributes:{position:p},index}=o.geometry
    for(let j=0;j<p.count;j++){
     v.fromBufferAttribute(p,j).applyMatrix4(transform)
     position.setXYZ(base+j,v.x,v.y,v.z)
    }
    const count=index?.count??p.count
    const flip=transform.determinant()<0
    for(let k=0;k<count;k++){
     const i=flip&&k%3!==2?k+(k%3? -1:1):k
     order.array[cursor++]=base+(index?index.getX(i):i)
    }
    base+=p.count
   }
   const g=new T.BufferGeometry()
   g.setAttribute('position',position);g.setIndex(order)
   proxy(g,source,target)
  }
 }
 // Only substitute this renderer’s shadow submission. Three must set up
 // the current camera and render state before it runs its depth pass.
 function bind(){
  const map=renderer.shadowMap
  const render=map.render.bind(map)
  map.render=(lights,source,camera)=>{
   if(!map.needsUpdate||source!==scene||!room.root.visible)return render(lights,source,camera)
   // Closed curtains fully extinguish the only shadow-casting light.
   // Keep the initialized map until the curtain/light moves again.
   if(light.intensity===0&&light.shadow.map){map.needsUpdate=false;return}
   for(const [target,mesh] of moves){
    mesh.matrixWorld.copy(target.matrixWorld);mesh.visible=target.visible
   }
   return render(lights,root,camera)
  }
 }
 bind()
 // Three creates a new WebGLShadowMap when the context is restored.
 // Rebind the existing caster batches without rebuilding the geometry.
 renderer.domElement.addEventListener('webglcontextrestored',bind)
}
