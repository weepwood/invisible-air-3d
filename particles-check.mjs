// Exercise every particle layer without a renderer. The scientific state and
// the layer-independent flow histories must be invariant under UI changes.
import * as T from 'three'
import {World} from './src/physics.js'
import {effects,natural} from './src/effects.js'
import {combined} from './src/examples.js'
import {travel} from './src/thermal.js'
import assert from 'node:assert/strict'
const w=new World(),reference=new World(),fx=effects(new T.Scene())
const state={w,look:{...natural},tracked:null,layers:{dust:true,wind:false,heat:false}}
const render=()=>fx.draw(state,w.curtain,1440,900)
const layer=name=>fx.root.getObjectByName(name)
function compare(){
 for(const key of ['u','v','w','t','dust','seed','time','mean','count','lit','wind'])assert.deepEqual(w[key],reference[key],key)
}
function drawCheck(){
 render()
 for(const obj of fx.root.children){
  if(!obj.visible)continue
  const g=obj.geometry,active=g.drawRange.count
  let entries=active
  const index=g.getIndex()
  if(index){
   assert(active%6===0&&active<=index.count)
   let m=-1
   for(let i=0;i<active;i++)if(index.array[i]>m)m=index.array[i]
   entries=m+1
   for(let i=0;i<active;i+=6){
    const a=index.array[i]
    const p=g.getAttribute('position')
    const dist=Math.hypot(p.getX(a+2)-p.getX(a),p.getY(a+2)-p.getY(a),p.getZ(a+2)-p.getZ(a))
    assert(dist<.3,'Unexpected jump in '+obj.name+' '+dist)
   }
  }
  for(const attr of Object.values(g.attributes)){
   assert(entries<=attr.count)
   assert(attr.array.subarray(0,entries*attr.itemSize).every(Number.isFinite))
  }
 }
}
render()
assert.deepEqual(fx.counts,{dust:5100,steam:132,heat:0,lifted:0})
state.look.beamOnly=true;render()
assert.equal(fx.counts.dust,681)
w.curtain=0;render();assert.equal(fx.counts.dust,0)
w.curtain=1;state.look.beamOnly=false;state.look.density=10;render()
const subset=fx.counts.dust
assert.equal(subset,510)
state.look.beamOnly=true;render()
assert.equal(fx.counts.dust,68)
const v=layer('Suspended dust').geometry.getAttribute('position').version
render()
assert.equal(layer('Suspended dust').geometry.getAttribute('position').version,v,'camera-only frame')

state.look={...natural}
for(let i=0;i<4;i++){
 assert.equal(w.tap(),250);reference.tap();fx.burst(w)
}
w.measure();reference.measure();drawCheck()
assert.equal(fx.counts.dust,6100);assert.equal(fx.counts.lifted,1000)
assert.equal(w.dust.at(-1).id,6100)
compare()
state.tracked=w.dust.at(-1)
for(let i=0;i<192;i++){
 if(i===0||i===95)for(const x of [w,reference])Object.assign(x,i?{fan:0,window:100,heat:0,cup:22}:{fan:3,angle:20,heat:100})
 reference.advance();w.advance();fx.advance(w,state.layers,state.tracked)
 if(i===48){
  state.layers.wind=false
  render()
  assert(!layer('Air currents').visible)
  state.layers.wind=true;render()
  const g=layer('Air currents').geometry
  assert(g.drawRange.count>0)
  state.look.trail=.25;render();const short=g.drawRange.count
  state.look.trail=1.5;render();assert(g.drawRange.count>short)
  assert.equal(fx.counts.lifted,0)
  assert(layer('Selected particle path').visible)
  state.layers.heat=true;drawCheck();assert(fx.counts.heat>0)
 }
 if(i%11===0){
  state.look.brightness=i%2?200:20
  state.layers.wind=!state.layers.wind;state.look.steam=!state.look.steam
  drawCheck();compare()
 }
}
w.measure();reference.measure();state.look={...natural};state.layers.heat=true
drawCheck();compare();assert.equal(fx.counts.steam,0)
state.layers.wind=state.layers.heat=false;state.tracked=null;fx.clear();drawCheck()
assert(!layer('Air currents').visible&&!layer('Selected particle path').visible)
console.log('PASS •',subset,'of 5100 at 10% • 6100 allocated samples • 192 matched steps • valid thermal grid and path bounds')

// Fade the UI on a paused world. A reversal must start at the last drawn
// opacity. Intermediate frames must not re-upload a single position.
const still=new World()
const stillState={w:still,look:{...natural},tracked:null,layers:{wind:true,dust:true,heat:true}}
const all=['dust','steam','wind','heat']
const alpha=k=>fx.fades.alpha[k].value
const paint=t=>fx.draw(stillState,1,1400,900,t)
const fades=(to,t,animate=true)=>all.forEach(k=>fx.fades.set(stillState,k,to,animate,t))
fx.clear();paint(0)
const versions=()=>fx.root.children.map(c=>c.geometry.attributes.position.version)
const prior=versions()
fades(false,0);paint(105)
for(const k of all)assert.equal(alpha(k),.5)
assert.deepEqual(versions(),prior)
fades(true,105);paint(105)
for(const k of all)assert.equal(alpha(k),.5)
paint(210)
for(const k of all)assert.equal(alpha(k),.75)
assert(fx.fades.active)
paint(315)
assert(!fx.fades.active)
for(const k of all)assert.equal(alpha(k),1)
assert.deepEqual(versions(),prior)
fades(false,315);paint(525)
for(const k of all)assert.equal(alpha(k),0)
assert.equal(fx.counts.steam+fx.counts.dust+fx.counts.heat,0)
fades(true,530,false);paint(530)
assert(!fx.fades.active)
for(const k of all)assert.equal(alpha(k),1)
assert.equal(still.tick,0)
console.log('PASS • paused fades • instant motion opt-out • smooth reversal • no geometry uploads')

// One fluid cell crosses the display threshold in both directions. The
// signed endpoints drive the existing lag uniform, even for the last exit.
{
 const room=new World(),engine=effects(new T.Scene())
 const view={w:room,look:{...natural,steam:false},layers:{dust:false,wind:false,heat:true}}
 const field=engine.root.getObjectByName('Temperature field')
 const {effect,position}=field.geometry.attributes
 const cell=20+40*12+960*16
 room.t.fill(22);room.D.fill(22)
 for(const sign of [-1,1])for(const [old,current] of [[.38,.4],[.4,.38],[.38,.38],[.8,.9]]){
  room.tick++
  room.D[cell]=22+sign*old;room.t[cell]=22+sign*current
  const drawn=old>.39||current>.39
  let versions
  for(const mix of [0,.25,.5,.75,1]){
   engine.draw(view,0,1440,900,0,mix)
   assert.equal(field.visible,drawn)
   assert.equal(field.geometry.drawRange.count,+drawn)
   assert.equal(engine.counts.heat,+(current>.39))
   versions??=[position.version,effect.version]
   assert.deepEqual([position.version,effect.version],versions)
   if(!drawn)continue
   const lag=engine.lag.value
   const value=effect.getY(0)*(1-lag)+effect.getW(0)*lag
   const mapped=d=>d>.39?Math.tanh(.164*sign*d):0
   assert(Math.abs(value-((1-mix)*mapped(old)+mix*mapped(current)))<2e-7,'Thermal threshold interpolation')
  }
 }
 console.log('PASS • warm and cold threshold entry and exit • stable interpolation buffers')
}

// A uniform moving stream alternates warm, cold and neutral. Its head is
// warm on the inspected ticks. Use the ribbon indices to isolate births.
{
 const room=Object.assign(new World(),{lamp:false,cup:22}),engine=effects(new T.Scene())
 const view={w:room,look:{...natural,steam:false,trail:1.5},layers:{dust:false,wind:false,heat:true}}
 const lines=engine.root.getObjectByName('Air currents').geometry
 const {style,position,prior}=lines.attributes
 const temp=tick=>[24,20,22][tick%3]
 room.sample=(x,y,z,out=[])=>{
  out[0]=.12;out[1]=out[2]=0;out[3]=temp(room.tick);return out
 }
 const step=()=>{room.tick++;room.time=room.tick/24;engine.advance(room)}
 const draw=()=>engine.draw(view,0,1440,900,0)
 function check(){
  draw()
  let long=0,born=0
  const ix=lines.index.array
  for(let k=0;k<lines.drawRange.count;){
   const start=ix[k]
   let last=start
   do{last+=2;k+=6}while(k<lines.drawRange.count&&ix[k]===last)
   const fresh=prior.getX(start)===position.getX(start)
   if(fresh&&last===start+2)born++
   if(last-start===72&&!fresh)long++
   for(let j=start;j<=last;j+=2){
    const tick=room.tick-(last-j)/2+(fresh&&j===start?1:0)
    const tint=Math.fround(Math.tanh((temp(tick)-22)*.56))
    // Zero is reserved for wind. A neutral heat sample still uses heatFade.
    for(const edge of [j,j+1])assert.equal(style.getW(edge),tint||-2,'Thermal history at tick '+tick)
   }
  }
  assert(long>0&&born>0,'Expected wrapped and newborn ribbons')
 }
 for(let i=0;i<120;i++)step()
 check()
 const size=style.updateRanges[0].count,saved=style.array.slice(0,size)
 const restore=engine.checkpoint(),tick=room.tick
 engine.clear()
 for(let i=0;i<48;i++)step()
 room.tick=tick;room.time=tick/24;restore();draw()
 assert.deepEqual(style.array.slice(0,size),saved)
 engine.clear();room.tick=0
 for(let i=0;i<120;i++)step()
 check()
 assert.deepEqual(style.array.slice(0,size),saved)
 console.log('PASS • per-sample thermal colours • hidden history, wrap, rebirth, undo and reset')
}

// A selected sample's ticks stay on the ring-buffer path through wraparound.
const point=still.dust[0]
// Keep this straight trajectory above the chair so no corner guards are inserted.
Object.assign(point,{x:0,y:1.2,z:0})
stillState.layers.wind=stillState.layers.heat=false
paint(535)
for(let i=1;i<=53;i++){
 point.x=i*.02;still.tick++
 fx.advance(still)
}
// No particle was being tracked during those steps.
stillState.tracked=point
paint(550)
// After wrapping, both edges must use the same centre and tangent, including
// the previous step for interpolation. Only their expansion signs differ.
const ribbon=layer('Selected particle path').geometry.attributes
for(let i=0;i<40;i++)for(let edge=0;edge<2;edge++){
 const j=2*i+edge,delta=i===0||i===39?.02:.04
 assert.equal(ribbon.style.getX(j),edge?1:-1)
 assert(Math.abs(ribbon.position.getX(j)-(14+i)*.02)<1e-6)
 assert(Math.abs(ribbon.prior.getX(j)-(13+i)*.02)<1e-6)
 assert(Math.abs(ribbon.tangent3.getX(j)-delta)<1e-6)
 assert(Math.abs(ribbon.priorTangent.getX(j)-delta)<1e-6)
}
const tips=layer('Current tips').geometry
assert.equal(tips.drawRange.count,6)
for(let i=0;i<6;i++){
 assert.equal(tips.attributes.head.getZ(i),2)
 assert(Math.abs(tips.attributes.position.getX(i)-(53-(i+1)*6)*.02)<1e-6)
}
for(let i=0;i<50;i++){still.tick++;fx.advance(still)}
paint(560)
assert.equal(tips.drawRange.count,0)
console.log('PASS • six time marks at 250 ms intervals • no stationary flare')

assert.equal(layer('Selected particle path').geometry.drawRange.count,39*6)
Object.assign(point,{state:'floor',x:0,z:1})
assert.equal(still.tap(),250)
assert(still.liftedIds.includes(point.id))
fx.burst(still);paint(570)
assert.equal(layer('Selected particle path').geometry.drawRange.count,0)
assert.equal(tips.drawRange.count,0)
console.log('PASS • retrospective selection while paused • fresh segment after a second lift')

// Hold a single simulation tick while the lower sash travels to its target.
// Put rays through known rails, vertical bars and clear panes in windowUnit().
{
 const room=new World(),sash={position:{y:1.32}}
 const engine=effects(new T.Scene(),sash)
 const view={w:room,look:{...natural},layers:{dust:true,wind:false,heat:false}}
 const {effect,position,prior,motion}=engine.root.getObjectByName('Suspended dust').geometry.attributes
 const rays=[
  [-2.47,1.32,.24],[-2.47,1.32+travel/4,.24],[-2.47,1.12,0],
  [-2.543,2.155,.24],[-2.543,2.35,-.517],[-2.47,1.12,.24]
 ]
 rays.forEach(([plane,h,u],i)=>{
  const x=-1.47,d=x-plane
  Object.assign(room.dust[i],{x,y:h-.675*d,z:u-.32+.12*d})
 })
 const draw=(sun=1)=>{
  engine.draw(view,sun,1440,900)
  return rays.map((_,i)=>effect.getY(i))
 }
 const closed=draw(),versions=()=>[position,prior,motion].map(a=>a.version)
 const initial=versions(),version=effect.version
 room.window=100
 assert.deepEqual(draw(),closed)
 assert.equal(effect.version,version)
 sash.position.y=1.32+travel/4
 const lifting=draw()
 assert(lifting[0]>2*closed[0]&&lifting[1]<closed[1]/2)
 sash.position.y=1.32+travel
 const open=draw()
 assert(open[1]===closed[1]&&open[2]>2*closed[2])
 assert.deepEqual(open.slice(3),closed.slice(3))
 assert.deepEqual(versions(),initial)
 assert.equal(effect.version,version+2)
 assert.equal(engine.counts.dust,5100)
 // The centre rail is 25 mm high and 57 mm deep. At its projected
 // edge the soft mask should be halfway between full shadow and sun.
 sash.position.y=1.32+.0125+.675*.0285
 const edge=draw()
 assert(Math.abs(edge[0]-(closed[0]+open[0])/2)<1e-6)
 const dark=draw(0),darkVersion=effect.version
 sash.position.y=1.32
 assert.deepEqual(draw(0),dark)
 assert.equal(effect.version,darkVersion)
 assert.deepEqual(draw(),closed)
 assert.equal(room.tick,0)
 console.log('PASS • dust follows the displayed sash • fixed upper bars • no motion uploads while paused')
}

// Closed curtains, no lifted dust. The same ID's on/off ratio cancels its
// flicker and texture seed, leaving only the lamp term above the .042 base.
{
 const room=Object.assign(new World(),{curtain:0,lamp:false,bulbPower:0})
 const engine=effects(new T.Scene())
 const view={w:room,look:{...natural},layers:{dust:true,wind:false,heat:false}}
 const {effect}=engine.root.getObjectByName('Suspended dust').geometry.attributes
 const draw=(mix=1)=>engine.draw(view,0,1440,900,0,mix)
 const lamp=new T.Vector3(.681,1.147,-1.318),axis=new T.Vector3(.333,.92,-.206).normalize()
 // Vertical cuts at the shade radius, 1 mm apart, across the old 1.244 m cutoff.
 const rows=451
 let n=0
 for(const [dx,dz] of [[-.169,0],[.169,0],[0,-.169],[0,.169]]){
  for(let j=0;j<rows;j++)Object.assign(room.dust[n++],{x:lamp.x+dx,y:(900+j)/1000,z:lamp.z+dz})
 }
 Object.assign(room.dust[n],lamp)
 draw()
 const dark=effect.array.slice()
 room.lamp=true;draw()
 const lit=effect.array.slice(),version=effect.version
 let jump=0,previous
 for(let i=0;i<=n;i++){
  const p=room.dust[i],toLamp=new T.Vector3().subVectors(lamp,p)
  const falloff=1-1.43*toLamp.lengthSq()
  const cosine=toLamp.normalize().dot(axis)
  const t=Math.min(1,Math.max(0,(cosine-.12)/.72))
  const expected=.344*falloff*(.096+.904*t*t*(3-2*t))
  const spill=.042*(effect.getY(i)/dark[4*i+1]-1)
  assert.equal(dark[4*i+3],0)
  assert(Math.abs(spill-expected)<1e-6&&Math.abs(effect.getW(i)-2*expected)<1e-6,'Lamp cone at sample '+i)
  if(i%rows)jump=Math.max(jump,Math.abs(spill-previous))
  previous=spill
 }
 assert(jump<.005)
 draw(.5)
 assert.equal(effect.version,version)
 room.bulbPower=100;draw()
 assert.equal(effect.version,version)
 engine.clear();draw()
 assert.deepEqual(effect.array,lit)
 room.lamp=false;draw()
 assert.deepEqual(effect.array,dark)
 assert.equal(room.tick,0)
 console.log('PASS • lamp cone • max spill change per mm',jump,'• paused heat, interpolation and switch off')
}

// Keep the cup and surrounding air fixed under the lamp, with the curtains
// closed. Sample the plume at one second and follow the first droplet from
// birth until it falls below 10% of its own peak on the descending side.
{
 const engine=effects(new T.Scene()),room=Object.assign(new World(),{curtain:0,lamp:true})
 const view={w:room,look:{...natural},layers:{dust:false,wind:false,heat:false}}
 const mist=engine.root.getObjectByName('Condensed droplets')
 const {position,effect}=mist.geometry.attributes
 function measure(cup,ambient=24,wind=0){
  engine.clear();room.cup=cup
  room.sample=(x,y,z,out=[])=>{
   out[0]=wind;out[1]=out[2]=0;out[3]=ambient;return out
  }
  let peak=0,fade=0,total=0,x=0,y=0,z=0
  for(let tick=0;tick<=72;tick++){
   room.tick=tick;room.time=tick/24
   engine.draw(view,0,1440,900)
   assert.equal(mist.geometry.drawRange.count,cup>34?132:0)
   if(cup<=34)break
   const alpha=effect.getY(0)
   peak=Math.max(peak,alpha)
   if(!fade&&alpha<.1*peak)fade=room.time
   if(tick===24)for(let i=0;i<132;i++){
    const a=effect.getY(i)
    assert(a>=0&&a<=1)
    total+=a;x+=a*position.getX(i);y+=a*position.getY(i);z+=a*position.getZ(i)
   }
   if(fade&&tick>=24)break
  }
  return {total,center:total?[x/total,y/total,z/total]:null,fade}
 }
 const samples=[33,34,35,68,90].map(t=>measure(t))
 const [cold,threshold,weak,warm,hot]=samples
 assert.deepEqual(cold,{total:0,center:null,fade:0})
 assert.deepEqual(threshold,cold)
 for(const [a,b] of [[weak,warm],[warm,hot]]){
  assert(a.total>0&&a.total<b.total&&a.center[1]>.965&&a.center[1]<b.center[1])
  assert(a.fade>0&&a.fade<b.fade,'Hotter droplets should remain visible longer')
 }
 const blown=measure(68,24,.8),mild=measure(68,32)
 for(const p of [blown,mild])assert(p.total<warm.total&&p.fade<warm.fade)
 assert(blown.center[0]>warm.center[0]+.05)
 assert.deepEqual(measure(68),warm,'Reset after wind and temperature changes')
 assert.equal(mist.material.blending,T.NormalBlending)
 console.log('PASS • closed-curtain mist • 33/34/35/68/90 °C • alpha sum, centroid and fade (s)',samples)
}

// A gust should keep moving old droplets without displacing every point on
// the next frame. The history must be independent of visible-layer switches.
{
 const engine=effects(new T.Scene()),mock=new World()
 const object=engine.root.getObjectByName('Condensed droplets')
 const visible={w:mock,look:{...natural},layers:{dust:false,wind:false,heat:false}}
 mock.sample=(x,y,z,out=[])=>{
  out[0]=mock.tick>25&&mock.tick<42?.8:0;out[1]=out[2]=0;out[3]=24;return out
 }
 const step=()=>{
  mock.tick++;mock.time=mock.tick/24
  engine.advance(mock)
  engine.draw(visible,1,1440,900)
 }
 const position=()=>object.geometry.getAttribute('position').array.slice(0,396)
 const offset=()=>{let s=0;const p=position();for(let i=0;i<132;i++)s+=p[i*3];return s/132+.43}
 // Compare the plume head across the gust, perpendicular to the wind.
 const spread=()=>{
  const {effect,position}=object.geometry.attributes
  let z2=0,n=0
  for(let i=0;i<132;i++)if(effect.getX(i)>150){
   z2+=(position.getZ(i)+1.085)**2;n++
  }
  return Math.sqrt(z2/n)
 }
 while(mock.tick<25)step()
 const base=offset(),width=spread()
 while(mock.tick<41)step()
 const blown=offset()
 step();const passed=offset()
 assert(blown>base+.055&&passed>blown-.02)
 assert(spread()>width*1.3)
 const style=()=>object.geometry.getAttribute('effect').array.slice()
 const restore=engine.checkpoint(),expected=position(),appearance=style()
 engine.clear();engine.draw({...visible,w:new World()},1,1440,900)
 restore();engine.draw(visible,1,1440,900)
 assert.deepEqual(position(),expected)
 assert.deepEqual(style(),appearance)
 while(mock.tick<120)step()
 assert(Math.abs(offset())<.01)
 const before=position()
 mock.cup=86;engine.draw(visible,1,1440,900)
 assert.deepEqual(position(),before)
 console.log('PASS • history of a passing gust, undo, steady pause when refilling')
}

// Isolate each control on the paused combined preset. Include every attribute
// and the ribbon indices, since setting needsUpdate increments their versions.
{
 const room=Object.assign(new World(),combined.room)
 const view={w:room,look:{...natural,...combined.look},layers:{...combined.layers},tracked:null}
 fx.clear()
 for(let i=0;i<combined.ticks;i++){room.advance();fx.advance(room)}
 const draw=(width=1440,height=900)=>fx.draw(view,room.curtain,width,height)
 const dust='Suspended dust',mist='Condensed droplets',heat='Temperature field'
 const lines='Air currents',tips='Current tips',track='Selected particle path'
 const active=[dust,mist,heat,lines,tips]
 const versions=name=>{
  const g=layer(name).geometry
  return [...Object.values(g.attributes),g.index].map(a=>a?.version).join(',')
 }
 function updates(expected,...size){
  const names=[...active,track],before=names.map(versions)
  draw(...size)
  assert.deepEqual(names.filter((name,i)=>versions(name)!==before[i]),expected)
 }
 draw()
 for(const name of active)assert(layer(name).visible&&layer(name).geometry.drawRange.count>0,name)
 updates([])
 const effect=layer(dust).geometry.attributes.effect,brightness=effect.getY(0),version=effect.version
 view.look.brightness=110
 fx.fades.set(view,'dust',true,false)
 updates([dust])
 assert.equal(effect.version,version+1)
 assert(Math.abs(effect.getY(0)/brightness-1.1)<1e-6)
 view.look.trail=.25;updates([lines])
 view.look.heat=115;updates([heat,lines,tips])
 room.cup=78;updates([mist])
 room.lamp=false;updates([dust,mist])
 view.tracked=room.dust.find(p=>p.state==='air');updates([tips,track])
 view.look.brightness=100;updates([dust])
 updates([],960,600)
 for(const name of [dust,mist,heat])assert.equal(layer(name).material.uniforms.size.value,600/900)
 for(const name of [lines,track])assert.deepEqual(layer(name).material.uniforms.screenSize.value.toArray(),[960,600])
 assert.equal(layer(tips).material.uniforms.factor.value,.78)
 room.advance();fx.advance(room);updates([...active,track])
 view.layers.heat=false;draw()
 assert(!layer(heat).visible&&fx.counts.heat===0)
 room.advance();fx.advance(room);draw()
 view.layers.heat=true;updates([heat,lines,tips])
 assert(layer(heat).visible&&fx.counts.heat>0)
 console.log('PASS • paused brightness changes only dust • independent trails, tips, mist, heat and resize')
}
