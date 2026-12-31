// Node 22.15+ or 24 with three. Inspect the assembled shader sources and
// compare the shared mask with the actual window meshes, without WebGL.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {World,beam} from './src/physics.js'
import {travel} from './src/thermal.js'
import {curtainMotion} from './src/cloth.js'
import {lens} from './src/lens.js'
import {windowLight,windowLightGLSL} from './src/sash.js'

// Model layout and ray tests require geometry, not decoded texture pixels.
const assets=registerHooks({
 load(url,ctx,next){
  if(url.endsWith('.webp'))return {format:'module',shortCircuit:true,source:'export default ""'}
  if(url.endsWith('/assets/scene.json'))return {format:'module',shortCircuit:true,source:'export default '+readFileSync(new URL(url),'utf8')}
  return next(url,ctx)
 }
})
globalThis.Image=class {width=1024;height=1024;async decode(){}}
const ctx={drawImage(){},fillRect(){},save(){},translate(){},rotate(){},restore(){},
 beginPath(){},ellipse(){},fill(){},createRadialGradient(){return {addColorStop(){}}}}
globalThis.document={createElement:()=>({getContext:()=>ctx})}
const {createRoom}=await import('./src/model.js')
const {light}=await import('./src/lighting.js')
assets.deregister()
const room=await createRoom(),scene=new T.Scene()
const map={image:room.mapping},probes={image:{width:1542,height:3072}}
const renderer={}
const adjust=light(scene,renderer,room,[map,map,map,probes,{}])
const shafts=scene.children.flatMap(o=>o.children).find(o=>o.material?.uniforms?.stepZ)
const haze=shafts.material
function assemble(material){
 const shader={uniforms:{},vertexShader:T.ShaderChunk.meshphysical_vert,fragmentShader:T.ShaderChunk.meshphysical_frag}
 material.onBeforeCompile(shader)
 return shader
}
const fabric=room.drapes[0].fabric.material
const curtain=assemble(fabric)
const height=haze.uniforms.sashY
assert(height&&height===curtain.uniforms.sashY)
for(const [shader,point] of [[haze,'v'],[curtain,'roomP']]){
 assert.equal(shader.fragmentShader.split(windowLightGLSL).length,2)
 assert.equal(shader.fragmentShader.split('windowLight('+point+')').length,2)
}
const wood=assemble(room.sash.children[0].material)
assert(!wood.fragmentShader.includes('windowLight(')&&!wood.uniforms.sashY)

// The gallery clones share the room's materials. Check both shadow programs
// and the standard material properties that survive a glTF export.
const materials=new Set()
room.root.clone().traverse(o=>{if(o.isMesh)materials.add(o.material)})
const surfaces={walnut:'French walnut',damask:'Silk damask',embossed:'Hand tooled spines'}
function checkFinishes(){
 const seen=new Set()
 for(const m of materials){
  if(!m.isMeshStandardMaterial)continue
  const sh=assemble(m),type=m.finish
  if(!surfaces[type]){
   assert(!sh.fragmentShader.includes('detailWeight'))
   if(m.map?.name==='Flora')assert.equal(m.bumpMap,null)
   if(m.map?.name==='Wildflower glaze')assert.equal(m.bumpMap,m.map)
   continue
  }
  seen.add(type)
  assert.equal(m.map.name,surfaces[type])
  assert.equal(m.bumpMap,null,type+' colour must not drive relief')
  assert.equal(m.bumpScale,1)
  assert(sh.fragmentShader.includes('fwidth(detailUV)'))
  const roughness=sh.fragmentShader.match(/roughnessFactor=([^;]+);/)[1]
  assert(roughness.includes('detailWeight'))
  assert(!/diffuseColor|faceGrain/.test(roughness))
  assert.equal(sh.uniforms.heatGain,curtain.uniforms.heatGain)
  assert.equal(sh.fragmentShader.includes('float gilt='),type==='embossed')
  assert.equal(sh.fragmentShader.includes('vec3 warp='),type==='damask')
  assert(m.customProgramCacheKey().includes('_'+type+'_'))
 }
 assert.deepEqual(seen,new Set(Object.keys(surfaces)))
}
checkFinishes()
room.shadowMode('live')
checkFinishes()
const live=assemble(fabric)
assert.equal(live.uniforms.sashY,height)
assert(live.fragmentShader.includes(windowLightGLSL))
console.log('PASS • separate colour and relief • filtered gloss • gallery and thermal uniforms')

// Choose samples once. Scatter points over the actual slice triangles so
// a row of samples cannot repeatedly land along the same rail edge.
const dust=new World().dust.filter(p=>p.state==='air'&&beam(p.x,p.y,p.z)>.5)
const volume=[],folds=[],points=shafts.geometry.attributes.position
let seed=1741
const random=()=>{seed=seed*16807%2147483647;return seed/2147483647}
for(let i=0;i<points.count;i+=3){
 const a=new T.Vector3().fromBufferAttribute(points,i)
 const b=new T.Vector3().fromBufferAttribute(points,i+1).sub(a)
 const c=new T.Vector3().fromBufferAttribute(points,i+2).sub(a)
 for(let j=0;j<128;j++){
  let u=random(),v=random()
  if(u+v>1){u=1-u;v=1-v}
  const p=a.clone().addScaledVector(b,u).addScaledVector(c,v)
  if(beam(p.x,p.y,p.z)>.5)volume.push(p)
 }
}
// Closed cloth covers the aperture. Skip the return behind the frame.
curtainMotion(room.drapes)(0,0,0)
room.root.updateMatrixWorld(true)
for(const {fabric} of room.drapes){
 const pos=fabric.geometry.attributes.position
 for(let i=0;i<pos.count;i++){
  const p=new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(fabric.matrixWorld)
  if(p.x> -2.44&&beam(p.x,p.y,p.z)>.5)folds.push(p)
 }
}
assert.deepEqual([dust.length,volume.length,folds.length],[681,3052,3706])

// Cast against both real meshes, including their rounded edges and handles.
const sashes=[room.sash,room.root.getObjectByName('Upper Sash')]
const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(-1,.675,-.12).normalize())
function mismatches(samples){
 let errors=0
 for(const p of samples){
  ray.ray.origin.copy(p)
  const hit=ray.intersectObjects(sashes,true).length>0
  const transmission=windowLight(p.x,p.y,p.z,height.value)
  assert(transmission>=0&&transmission<=1)
  if(hit!==(transmission<.5))errors++
 }
 return errors
}
const version=fabric.version
for(const [opening,maxDust,maxVolume,maxFolds] of [
 [0,2,34,47],[25,7,47,62],[50,6,43,34],[75,7,56,76],[100,5,33,35]
]){
 room.sash.position.y=1.32+travel*opening/100
 room.root.updateMatrixWorld(true)
 adjust(1)
 assert.equal(height.value,room.sash.position.y)
 assert.equal(fabric.version,version)
 const errors=[dust,volume,folds].map(mismatches)
 console.log(opening+'% mismatches (dust, volume, cloth)',errors)
 assert(errors[0]<=maxDust&&errors[1]<=maxVolume&&errors[2]<=maxFolds,'Window mask drift at '+opening+'%')
}
adjust(0)
assert.equal(renderer.toneMappingExposure,1.373)
assert(!shafts.visible&&haze.uniforms.power.value===0)
adjust(1,false)
assert.equal(renderer.toneMappingExposure,1.05)
assert(!shafts.parent.visible&&curtain.uniforms.study.value===0)
room.sash.position.y=1.32
adjust(1)
assert.equal(renderer.toneMappingExposure,1.078)
assert(shafts.visible&&shafts.parent.visible&&height.value===1.32)
console.log('PASS • shared sash height and shader mask • five mesh ray comparisons • closed curtains and gallery')

// Inspect the actual four passes. A uniform neutral patch survives both
// normalized blurs, so its highlight response needs no spatial sampling.
const passes=[]
const screen={
 domElement:{width:960,height:600},autoClear:true,
 copyFramebufferToTexture(){},setRenderTarget(target){this.target=target},
 render(scene){
  const m=scene.children[0].material
  assert(!m.toneMapped&&!m.depthWrite&&!m.depthTest)
  if(this.target)assert.deepEqual([this.target.width,this.target.height],[240,150])
  else assert(!this.autoClear)
  passes.push({shader:m.fragmentShader,d:m.uniforms.d.value.clone(),target:this.target})
 }
}
lens(screen)(1,true)
assert(screen.autoClear&&screen.target===null)
assert.equal(passes.length,4)
const [high,horizontal,vertical,grade]=passes.map(p=>p.shader)
assert(horizontal===vertical&&passes[0].target===passes[2].target)
assert.equal(passes[1].d.x,600/210/960)
assert.equal(passes[2].d.y,600/210/600)
const [start,end]=high.match(/smoothstep\(([\d.]+),([\d.]+),level\)/).slice(1).map(Number)
assert(start>=.65&&start<end&&end<=1,'Only highlights should seed the halo')
const floor=grade.match(/low=vec3\(([^)]+)\)/)[1].split(',').map(Number)
assert(floor.every(x=>x>=0&&255*x<4),'Excessive black lift')
assert(grade.includes('headroom=max(vec3(frame.a)-color,vec3(0.))'))
assert(grade.includes('grain*min(headroom,')&&grade.includes('vec4(color,frame.a)'))
const gain=grade.match(/\(low\+glow\*vec3\(([^)]+)\)\)\*headroom/)[1].split(',').map(Number)
for(const k of gain){
 const response=x=>x+k*x*T.MathUtils.smoothstep(x,start,end)*(1-x)
 assert.equal(response(.6),.6)
 assert(response(.9)>.9&&response(.9)<.95)
 assert(response(.95)<response(.99)&&response(.99)<response(1))
}
console.log('PASS • room and gallery exposure • highlight roll-off • retained depth and alpha')
