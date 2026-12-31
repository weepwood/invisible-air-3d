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
 const type=material.isMeshBasicMaterial?'meshbasic':'meshphysical'
 const shader={uniforms:{},vertexShader:T.ShaderChunk[type+'_vert'],fragmentShader:T.ShaderChunk[type+'_frag']}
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

// Move the visible sash between ticks. The gain modifies the daylight
// layer before the curtain blend, independently of the lamp and shadows.
const sill=wood.uniforms.sillBounce
assert(sill&&sill.value===0,'Missing sill bounce or changed closed-window baseline')
for(const [lift,gain] of [[.05,-1.5],[.1,-.75],[.2,0],[.35,.125],[travel/2,.25],[travel,.9]]){
 room.sash.position.y=1.32+lift
 for(const power of [0,.5,1])for(const lit of [false,true]){
  adjust(power,true,lit)
  assert(Math.abs(sill.value-(power?gain:0))<1e-12)
 }
}
adjust(1,false)
assert.equal(sill.value,0)
room.sash.position.y=1.32
adjust(1)
assert.equal(sill.value,0)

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
  const source=sh.fragmentShader
  assert.equal(sh.uniforms.sillBounce,sill)
  assert(source.includes('if(sillBounce!=0.&&bakedWeight>.5&&roomP.x< -2.)'))
  const normal=source.indexOf('vec3 geometryNormal ='),bounce=source.indexOf('bounceDay+=min(')
  assert(normal>=0&&normal<bounce&&bounce<source.indexOf('power*bounceDay'))
  assert(source.includes('directLight.color*=lampVisibility*'))
  assert.equal(source.match(/directLight\.color\*=.*fillContact/g)?.length,2)
  assert(!/reflectedLight\.direct(Diffuse|Specular)\s*\*=/.test(source))
  assert(source.includes('reflectedLight.indirectDiffuse*=.3+occluding*(.5+.2*occluding)'))
  assert(source.includes('reflectedLight.indirectSpecular*=mix(.075,1.,occluding)'))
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
console.log('PASS • sill bounce follows the visible sash • contact AO spares sun and lamp')
assert.equal(live.uniforms.sashY,height)
assert(live.fragmentShader.includes(windowLightGLSL))
console.log('PASS • separate colour and relief • filtered gloss • gallery and thermal uniforms')

// Check the visible liquid against the actual lathed interior, including
// the middle of each wall facet. Coordinates below are local to Coffee.
const cup=room.parts.Coffee,drink=cup.getObjectByName('Coffee · 35180c')
const porcelain=cup.getObjectByName('Coffee · e5cdad')
const {position,normal,atlasUv,thermalZone}=drink.geometry.attributes
assert.equal(drink.material.roughness,.22,'Coffee surface gloss')
assert(!drink.material.transparent&&drink.material.metalness===0)
assert(atlasUv.array.every(x=>x===-1)&&thermalZone.array.every(x=>x===4))
assert(assemble(drink.material).fragmentShader.includes('radiance=roomReflection('))
assert.equal(cup.clone().getObjectByName(drink.name).geometry,drink.geometry)
const probe=new T.Raycaster()
let rim=0
for(let i=0;i<position.count;i++){
 const y=position.getY(i)
 if(Math.abs(y-.1415)>1e-7||normal.getY(i)<0)continue
 assert(Math.abs(normal.getY(i)-Math.SQRT1_2)<1e-6)
 rim++
}
assert.equal(rim,36)
for(let i=0;i<360;i++){
 const a=i*Math.PI/180
 probe.ray.direction.set(Math.sin(a),0,Math.cos(a))
 probe.ray.origin.copy(cup.position).y+=.1415
 const wall=probe.intersectObject(porcelain)[0].distance
 const point=probe.ray.at(wall-.000025,new T.Vector3())
 probe.ray.origin.copy(point)
 probe.ray.origin.y+=.01
 probe.ray.direction.set(0,-1,0)
 const edge=probe.intersectObject(drink)[0]
 assert(edge&&Math.abs(edge.distance-.01)<.00001,'Meniscus misses cup at '+i+'°')
}
probe.ray.origin.copy(cup.position).y+=.2
assert(Math.abs(probe.intersectObject(drink)[0].point.y-.965)<1e-7)
console.log('PASS • coffee meniscus, inner wall, mist origin, live reflection and gallery')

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
const cloth=curtainMotion(room.drapes),drawnFolds=[]
checkDrapes()
cloth.draw(0)
room.root.updateMatrixWorld(true)
for(const {fabric,closed} of room.drapes){
 const pos=fabric.geometry.attributes.position
 for(let i=0;i<pos.count;i++){
  const p=new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(fabric.matrixWorld)
  if(p.x> -2.44&&beam(p.x,p.y,p.z)>.5)drawnFolds.push(p)
  // Keep the original 02 mask samples independent of the clearance offsets.
  const rest=new T.Vector3().fromArray(closed,3*i).applyMatrix4(fabric.matrixWorld)
  if(rest.x> -2.44&&beam(rest.x,rest.y,rest.z)>.5)folds.push(rest)
 }
}
assert.deepEqual([dust.length,volume.length,folds.length,drawnFolds.length],[681,3052,3706,3714])

// Cast against both real meshes, including their rounded edges and handles.
const sashes=[room.sash,room.root.getObjectByName('Upper Sash')]
const panes=sashes.map(frame=>frame.getObjectByName('Window glass'))
assert(panes.every((p,i)=>p?.parent===sashes[i]&&!p.castShadow),'Missing glass on a sash')
const glass=panes[0].material
assert.equal(panes[1].material,glass)
assert(glass.transparent&&glass.depthTest&&!glass.depthWrite&&glass.forceSinglePass&&glass.side===T.DoubleSide)
assert(panes[1].renderOrder<panes[0].renderOrder&&panes[0].renderOrder<0)
const reflection=assemble(glass)
for(const key of ['probes','power','bulb','study'])assert.equal(reflection.uniforms[key],curtain.uniforms[key])
assert(reflection.fragmentShader.includes('if(study>.5)outgoingLight=roomReflection(paneP,reflect(-V,paneN)'))
assert(reflection.fragmentShader.includes('diffuseColor.a=min(.18,opacity+(1.-opacity)*pow(grazing,5.))'))
assert.equal(glass.opacity,.04)
// Both panes and the glossy materials use one projection in both programs.
// Check the desktop proxy against the mesh, independently of its baked UVs.
const kernel=reflection.fragmentShader.match(/vec3 probeTexel\([\s\S]*?vec3 roomReflection\([\s\S]*?\n\}/)?.[0]
assert(kernel,'Missing seam-safe room probes')
for(const mode of ['fixed','live']){
 room.shadowMode(mode)
 for(const material of [drink.material,room.parts.Fan.getObjectByName('Brass guard · 785139').material]){
  const shader=assemble(material)
  assert(shader.fragmentShader.includes(kernel))
  assert(shader.fragmentShader.includes('if(study>.5)'))
  for(const key of ['probes','power','bulb','study'])assert.equal(shader.uniforms[key],reflection.uniforms[key])
 }
}
const deskBounds=new T.Box3().setFromObject(room.parts.Desk.getObjectByName('Desk · fff5e7'))
const [hx,cx,hz,back]=kernel.match(/edge=min\(([.\d]+)-abs\(top.x-([.\d]+)\),([.\d]+)-abs\(top.z\+([.\d]+)\)\)/).slice(1).map(Number)
const topY=Number(kernel.match(/top=p\+R\*\(\(p.y-([.\d]+)\)/)[1])
for(const [side,corner] of [[-1,deskBounds.min],[1,deskBounds.max]]){
 assert(Math.abs(cx+side*hx-corner.x)<1e-6&&Math.abs(-back+side*hz-corner.z)<1e-6)
}
assert(Math.abs(topY-deskBounds.max.y)<1e-6)
assert(kernel.includes('smoothstep(0.,.055,edge)')&&kernel.includes('localSpec(top,vec3(0.),gain,alpha,1.)'))
assert(kernel.includes('smoothstep(-1.09,-.084,pos.x)')&&kernel.includes('.102*pane'))
assert(kernel.includes('probeTexel(dayUV,level,0.)')&&kernel.includes('probeTexel(uv,level,1./3.)'))
assert(kernel.includes('tile+512.5/1542.')&&kernel.includes('tile+1.5/1542.'))
assert(kernel.includes('mix(last,first,x<.5?x+.5:x-511.5)'))
for(const sun of [0,.5,1])for(const lit of [false,true]){
 adjust(sun,true,lit)
 assert.equal(reflection.uniforms.power.value,sun)
 assert.equal(reflection.uniforms.bulb.value,+lit)
}
console.log('PASS • shared reflection probes, desk bounds, window daylight and longitude wrap')
const grove=assemble(room.leafView).vertexShader
assert(grove.includes('if(!isOrthographic)')&&grove.includes('shift/sqrt(1.+limit*limit)'))

// Test the sheet triangles directly. Ordinary picking should still reach
// the branches or backdrop under Window, including through an open gap.
const sight=new T.Raycaster(new T.Vector3(0,0,-.57),new T.Vector3(-1,0,0))
const coverage={0:[1,1,1,1],50:[0,1,2,1],100:[0,0,2,2]}
function checkPanes(opening){
 for(const [i,y] of [1.1,1.5,1.9,2.35].entries()){
  sight.ray.origin.y=y
  const hits=[]
  for(const p of panes)T.Mesh.prototype.raycast.call(p,sight,hits)
  assert.equal(hits.length,coverage[opening][i],opening+'% glass at y='+y)
  const picked=sight.intersectObject(room.parts.Window,true)[0]
  assert(picked.object.name.startsWith('Foliage'))
 }
}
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
for(const [opening,maxDust,maxVolume,maxFolds,maxDrawn] of [
 [0,2,34,47,51],[25,7,47,62,62],[50,6,43,34,34],[75,7,56,76,76],[100,5,33,35,35]
]){
 room.sash.position.y=1.32+travel*opening/100
 room.root.updateMatrixWorld(true)
 if(coverage[opening])checkPanes(opening)
 adjust(1)
 assert.equal(height.value,room.sash.position.y)
 assert.equal(fabric.version,version)
 const errors=[dust,volume,folds,drawnFolds].map(mismatches)
 console.log(opening+'% mismatches (dust, volume, reference cloth, drawn cloth)',errors)
 assert(errors[3]<=maxDrawn,'Drawn curtain mask drift at '+opening+'%')
 assert(errors[0]<=maxDust&&errors[1]<=maxVolume&&errors[2]<=maxFolds,'Window mask drift at '+opening+'%')
}
adjust(0)
assert.equal(renderer.toneMappingExposure,1.373)
assert(!shafts.visible&&haze.uniforms.power.value===0)
adjust(1,false)
assert.equal(renderer.toneMappingExposure,1.05)
assert(!shafts.parent.visible&&curtain.uniforms.study.value===0)
assert.equal(reflection.uniforms.study.value,0)
console.log('PASS • sliding glass, overlap, clear opening, picking, garden and gallery')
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

// A signed cross-draft arrives at the left panel first. Use the same
// displayed opening for both directions, so the window alone cannot drive it.
function checkDrapes(){
 const [left,right]=room.drapes.map(d=>d.fabric.geometry)
 const positions=g=>g.attributes.position.array
 const tip=g=>positions(g).at(-1)
 let l=.6,r=0
 const wind={window:100,curtain:1,sample(x,y,z,out){
  out[0]=(z>-.32?l:r)*(y<1.3?1:-1)
  return out
 }}
 cloth.draw(1)
 const rest=[left,right].map(g=>positions(g).slice())
 const dz=i=>tip(i?right:left)-rest[i].at(-1)
 const run=n=>{for(let i=0;i<n;i++)cloth.advance(wind);cloth.draw(1)}
 const version=right.attributes.position.version
 run(1)
 const first=dz(0)
 assert(first>0&&first<.01&&dz(1)===0)
 assert.equal(right.attributes.position.version,version)
 cloth.draw(1,.5)
 assert(Math.abs(dz(0)-first/2)<1e-7)
 assert(!cloth.draw(1,.5),'Redraw integrated the draft twice')
 run(11)
 assert(dz(0)>.03&&dz(1)===0)
 r=.6;run(60)
 for(const [i,g] of [left,right].entries()){
  const p=positions(g),copy=g.clone()
  copy.computeVertexNormals()
  assert.deepEqual(copy.attributes.normal.array,g.attributes.normal.array)
  for(let j=0;j<p.length;j+=3){
   const y=p[j+1],z=p[j+2]
   if(y>2.74||y>=.8&&y<=1.31)assert.equal(z,rest[i][j+2],'Anchor drift')
   if(y>1.9&&y<2.1&&j/3%97===96)assert(z<rest[i][j+2]-.01,'Upper panel direction')
  }
 }
 const restore=cloth.checkpoint()
 l=r=-.6;run(1)
 assert(dz(0)>0&&dz(1)>0,'Instant wind reversal')
 run(11)
 const reversed=[left,right].map(g=>positions(g).slice())
 assert(dz(0)<-.03&&dz(1)<-.03)
 cloth.reset();cloth.draw(1)
 assert(dz(0)===0&&dz(1)===0)
 restore();run(12)
 for(const [i,g] of [left,right].entries())assert.deepEqual(positions(g),reversed[i])
 run(60)
 l=r=0;run(1)
 assert(dz(0)<-.02&&dz(1)<-.02,'Instant stop')
 run(71)
 assert(!cloth.moving&&!cloth.draw(1))
 for(const [i,g] of [left,right].entries())assert.deepEqual(positions(g),rest[i])
 // Worst inward load. Check the front of the sill and trailing leaves
 // while sliding, including intermediate shapes between the two endpoints.
 l=r=-2;run(10)
 for(let k=0;k<=20;k++){
  cloth.draw(k/20)
  for(const d of room.drapes){
   const p=positions(d.fabric.geometry)
   for(let j=0;j<p.length;j+=3){
    const x=d.f.position.x+p[j],y=p[j+1],z=p[j+2]
    if(Math.abs(x)<1.245&&y>.76&&y<.88)assert(z>-.055,'Sill collision')
    if(Math.abs(x+.62)<.06&&y>.69&&y<.89)assert(z>.022,'Trailing leaf collision')
    if(Math.abs(x+.4)<.19&&y>.94&&y<1.13)assert(z>.042,'Plant collision')
   }
  }
 }
 cloth.reset()
 console.log('PASS • directional drapes, damping, anchors, clearance, interpolation and undo')
}
