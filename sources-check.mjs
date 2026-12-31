// Fixed-step comparisons. Tolerances concern this model, not real appliances.
import assert from 'node:assert/strict'
import {World,step} from './src/physics.js'
import {blocked} from './src/obstacles.js'
import {arc,orientation,rad} from './src/fan.js'
import {exhaust,gap,heatMap,sill,thermalState} from './src/thermal.js'
const run=(settings={},n=120)=>{
 const w=Object.assign(new World(),settings)
 return advance(w,n)
}
function advance(w,n){
 for(let i=0;i<n;i++)w.advance()
 w.measure()
 return w
}
const temp=(w,x=.731,y=1.55,z=-1.356)=>w.sample(x,y,z)[3]
const speed=(w,point)=>Math.hypot(...w.sample(...point).slice(0,3))
const show=(name,x)=>console.log(name,JSON.stringify(x,(_,v)=>typeof v==='number'?+v.toFixed(4):v))
const fixed={lamp:0,cup:22,curtain:0}
// Move a single hot or cold parcel exactly one cell. Read B before the
// pressure correction, and require mixing to stay inside the input range.
for(const delta of [-10,10]){
 const w=new World(),i=25*960+19*40+25
 w.u.fill(0);w.v.fill(0);w.w.fill(0);w.t.fill(22)
 w.u[i]=3;w.t[i-1]+=delta;w.solve()
 assert(Math.abs(w.B[i]-.0021*delta)<1e-8)
 const fraction=(w.t[i]-22)/delta
 assert(fraction>0&&fraction<1)
}
{
 // A rising rail uncovers one floor patch while shading another.
 function light(window){
  const w=Object.assign(new World(),{window,lamp:0,outside:22,cup:22})
  w.t.fill(22);w.solve()
  return w
 }
 const a=light(0),b=light(100),c=light(25)
 assert(b.thermal.floor.area>a.thermal.floor.area&&a.thermal.floor.area>c.thermal.floor.area)
 for(const k of ['desk','rug','floor']){
  const x=a.thermal[k],y=b.thermal[k]
  assert(Math.abs(x.supply/y.supply-x.area/y.area)<1e-9)
 }
 // Closed sash, reference area in m² from 32 × 32 samples per cell.
 for(const [k,area] of Object.entries({floor:1.823973,rug:1.232258,desk:.046710}))
  assert(Math.abs(a.thermal[k].area/area-1)<.01)
 const left=15*960+40+15,right=11*960+40+25
 assert(a.t[left]<b.t[left]&&a.t[right]>b.t[right])
 for(const w of [a,b]){
  w.t.fill(22);w.curtain=0;w.window=0;w.solve()
  assert.equal(w.thermal.floor.supply,0)
 }
 assert(a.t[left]<b.t[left]&&a.t[right]>b.t[right])
 show('PASS moving sash and local storage after shading',[a.t[left],b.t[left]])
}
{
 const w=Object.assign(new World(),{bulbPower:100,heat:100,cup:90,seated:true,fan:2,window:50})
 const sums={},previous={drink:w.cup}
 let residual=0,vent=0
 for(let i=1;i<=240;i++){
  if(i===121)Object.assign(w,{lamp:0,heat:0,seated:false,fan:0,curtain:0})
  w.advance()
  for(const [k,o] of Object.entries(w.thermal)){
   const row=sums[k]??=[0,0,0,0]
   row[0]+=o.supply*step;row[1]+=o.stored*step;row[2]+=o.flux*step;row[3]+=o.loss*step
   const delta=(o.temp-(previous[k]??22))*o.capacity
   previous[k]=o.temp
   residual=Math.max(residual,Math.abs(delta-o.stored*step),Math.abs(delta-(o.supply-o.flux-o.loss)*step))
  }
  vent+=w.ventFlux*step
 }
 assert(residual<1e-8&&vent<0)
 assert.equal(sums.person[0],sums.person[2])
 assert(sums.person[0]>0&&sums.drink[0]===0&&sums.drink[1]<0&&sums.glass[0]<0)
 show('PASS supply, storage, air and loss over 10 s',{sums,vent})
 // Uniform air isolates source terms from advection and mixing. Check a
 // refill and the net change of the actual air field including ventilation.
 const refill=95-w.cup
 w.cup=95;w.t.fill(22);w.solve()
 const drink=w.thermal.drink
 assert(Math.abs(drink.supply*step-refill*drink.capacity)<1e-8)
 const air=w.t.reduce((sum,v)=>sum+(v-22),0)
 const flux=Object.values(w.thermal).reduce((sum,o)=>sum+o.flux,w.ventFlux)
 assert(Math.abs(air-flux*step)<1e-8)
}
// Half-width in x at half of the local temperature excess over 22 °C.
function plume(w,x,y,z){
 return [0,.3].map(dy=>{
  const [,v,,t]=w.sample(x,y+dy,z)
  let width=0
  for(const side of [-1,1]){
   let r=0
   while(r<.45&&temp(w,x+side*r,y+dy,z)>(t+22)/2)r+=.002
   width+=r/2
  }
  assert(t>23&&v>.05&&width>.06&&width<.35)
  return {t,v,width}
 })
}
const low=run({...fixed,lamp:true,bulbPower:15}),lamp=run({...fixed,lamp:1,bulbPower:100}),dark=run(fixed)
const on=temp(lamp),plate=lamp.thermal.bulb.temp,paper=lamp.thermal.page.temp
assert(on>temp(low)+1&&temp(low)>temp(dark)+.2)
assert(plate>on&&paper>dark.thermal.page.temp+1)
const shadePlume=plume(lamp,.731,1.55,-1.356)
const drinkPlume=plume(run({...fixed,cup:90}),-.43,1.07,-1.085)
for(const pair of [shadePlume,drinkPlume]){
 assert(pair[1].t<pair[0].t&&pair[1].width>pair[0].width)
}
assert(drinkPlume[0].width<shadePlume[0].width)
show('PASS lamp and drink plumes at probe and 30 cm higher',{shadePlume,drinkPlume})
lamp.lamp=0
advance(lamp,120);advance(dark,120)
assert(on>temp(lamp)&&temp(lamp)>temp(dark)+.5)
assert(plate>lamp.thermal.bulb.temp&&lamp.thermal.bulb.temp>temp(lamp))
assert(lamp.thermal.page.temp<paper&&lamp.thermal.page.temp>22)
show('PASS lamp, page and residual heat',{plate,paper,on,off5:temp(lamp),control:temp(dark)})
// Probe the jet in head coordinates. Bracket the first half-speed crossing
// on both sides, and cancel background drift in the signed tangential pair.
function jet(w,d){
 const {dx,dy,dz,sin,cos,flat,at}=w.pose
 const axial=r=>{
  const [u,v,z]=w.sample(...at(d,r))
  return u*dx+v*dy+z*dz
 }
 const tangent=r=>{
  const [u,v,z]=w.sample(...at(d,r))
  return v*flat-dy*(u*sin+z*cos)
 }
 const center=axial(0)
 let width=0
 for(const side of [-1,1]){
  let r=0
  while(r<.6&&axial(side*r)>center/2)r+=.005
  width+=r/2
 }
 return {center,width,spin:(tangent(.15)-tangent(-.15))/2}
}
for(const angle of [-35,0,35])for(const fan of [1,2,3]){
 const w=run({angle,fan}),near=jet(w,.35),mid=jet(w,.736),far=jet(w,1.2)
 assert(near.center>.49*fan&&near.center<.57*fan&&near.center>mid.center&&mid.center>far.center&&far.center>0)
 assert(near.width>.24&&near.width<.32&&near.width<mid.width&&mid.width<far.width&&far.width<.43)
 assert(near.spin>.02*fan&&near.spin>mid.spin&&mid.spin>0)
}
show('PASS axial decay, spreading and swirl at both pitch limits and level',[1,2,3])

{
 const chair=(x,y,z)=>[.705+x*Math.cos(.694)+z*Math.sin(.694),y,-.359-x*Math.sin(.694)+z*Math.cos(.694)]
 // The segment can enter and leave a narrow spindle within a single tick.
 for(const x of [0,.04])assert.equal(blocked(...chair(x,.7,.185),...chair(x,.7,.25)),x===0)
 for(const z of [-.32,-.2735])assert.equal(blocked(-2.34,.38,z),z===-.32)
 const w=run({fan:3,yaw:29,angle:-5},0)
 assert(w.dust.every(p=>!blocked(p.x,p.y,p.z)))
 advance(w,192)
 assert(w.dust.every(p=>!blocked(p.x,p.y,p.z)))
 const wake=speed(w,chair(0,.89,.39)),edge=speed(w,chair(-.30,.89,.39))
 assert(wake<.35&&edge>2*wake&&edge>.5)
 const flow=new World()
 flow.u.fill(0);flow.v.fill(1);flow.w.fill(0);flow.t.fill(22);flow.solve()
 const above=speed(flow,[-2.3125,.8125,-.3125]),side=speed(flow,[-2.1875,.4375,-.3125])
 assert(above>.8&&above<.93&&side>.89)
 show('PASS chair and radiator gaps, wakes and bypass',{wake,edge,above,side})
}

const fan=run({fan:3,angle:10,sweep:90,period:6},0)
const fixedAt=orientation(fan).at(.736)
const sides=[]
for(let i=0;i<144;i++){
 fan.advance()
 const expected=45*Math.sin(2*Math.PI*fan.time/6)
 assert(Math.abs(fan.yaw-expected)<1e-9)
 const {dx,dy,dz}=fan.pose
 assert(Math.abs(Math.hypot(dx,dy,dz)-1)<1.e-10)
 if([35,107].includes(i)){
  const along=fan.pose.at(.66),air=fan.sample(...along)
  const dot=(dx*air[0]+dy*air[1]+dz*air[2])/Math.hypot(...air.slice(0,3))
  assert(dot>.95)
  assert(speed(fan,along)>speed(fan,fixedAt)+.6)
  sides.push({yaw:fan.yaw,along:speed(fan,along),fixed:speed(fan,fixedAt),dot})
 }
}
assert(sides.every(q=>q.along>1))
show('PASS jet alignment, fixed probe, both extremes',sides)
assert(fan.thermal.motor.temp>28)
advance(fan,36)
const heading=fan.yaw
arc(fan,0);advance(fan,23);assert.equal(fan.yaw,heading)
arc(fan,60);let oldYaw=fan.yaw
for(let i=0;i<48;i++){
 fan.advance();assert(Math.abs(fan.yaw-oldYaw)<=100*step+.001);oldYaw=fan.yaw
}
assert(Math.abs(fan.yaw)<=30.001)
const motor=fan.thermal.motor.temp
fan.fan=0;advance(fan,120)
assert.equal(fan.yaw,oldYaw);assert.equal(fan.speed,0)
assert(fan.thermal.motor.temp<motor&&fan.thermal.motor.temp>22.1)
show('PASS stop, narrow arc, motor after cooling',{motor,off5:fan.thermal.motor.temp})
const sun=run({lamp:false,cup:22}),surface=sun.thermal.floor.temp
assert(surface>24&&sun.thermal.desk.temp>24&&sun.thermal.rug.temp>24)
sun.curtain=0;sun.measure()
assert.equal(sun.lit,0)
assert.equal(sun.thermal.floor.temp,surface)
advance(sun,96)
assert(sun.thermal.floor.temp<surface&&sun.thermal.floor.temp>23)
assert(sun.thermal.cloth.temp>24)
show('PASS solar storage, shade and fabric',{floor:surface,after: sun.thermal.floor.temp,cloth:sun.thermal.cloth.temp})
const human=run({...fixed,seated:1})
const head=temp(human,.705,1.38,-.36),seat=human.thermal.seat.temp
assert(head>24&&seat>24)
human.seated=0;advance(human,96)
assert.equal(human.thermal.person.flux,0)
assert(human.thermal.seat.temp>22&&human.thermal.seat.temp<seat)
assert(temp(human,.705,1.38,-.36)<head)
show('PASS optional occupant and stored seat heat',{head,seat,after:human.thermal.seat.temp})
// Isolate the window source on the first x plane that survives projection.
// A already contains the covered fraction, so integrate full cell faces once.
{
 const plane=Array.from({length:32*24},(_,i)=>i),h=.125,x=-2.1875
 const exchange=heatMap(plane,plane.map(()=>x),plane.map(i=>(i%24+.5)*h),
  plane.map(i=>((i/24|0)+.5)*h-2),()=>0)
 const w=new World(),lower=13*24+7,upper=lower+1
 function source(window,outside,curtain,drift=0){
  Object.assign(w,{window,outside,curtain,thermal:thermalState()})
  w.A.fill(drift);w.D.fill(22)
  exchange(w,step)
  let incoming=0,outgoing=0
  for(const i of plane){
   incoming+=Math.max(0,w.A[i])*h*h
   outgoing-=Math.min(0,w.A[i])*h*h
  }
  return [incoming,outgoing]
 }
 for(const curtain of [0,1])for(const outside of [-5,14,22,36]){
  const sign=Math.sign(22-outside),curtainGain=curtain?1:.38
  const strength=sign ? .18+.49*Math.sqrt(Math.abs(outside-22)/8) : 0
  let closed
  for(const window of [0,5,10,15,25,100]){
   const [inside,out]=source(window,outside,curtain)
   const area=1.022*gap(w)
   const target=area*strength*(.35+.65*Math.sqrt(window/100))*.32*((-x-2.06)/.21)*curtainGain**2
   assert(Math.abs(inside-target)<1e-8&&Math.abs(out-target)<1e-8&&Math.abs(inside-out)<1e-8,
    'Window flux '+[window,outside,curtain,inside,out,target])
   if(!window)closed=w.D.slice(lower,upper+1)
   if(!sign||!window||window>10)continue
   assert(w.A[lower]*sign>0&&w.A[upper]*sign<0)
   assert((closed[0]-w.D[lower])*sign>0)
   assert.equal(w.D[upper],closed[1])
   const air=Object.assign(new World(),{window,outside,curtain})
   air.u.fill(0);air.v.fill(0);air.w.fill(0);air.t.fill(22)
   air.solve()
   const i=13*960+7*40+2
   assert(air.u[i]*sign>0&&air.u[i+40]*sign<0)
   const mid=sill+gap(w)/2
   air.rand=()=>0
   const exits=(y,z=-.32)=>exhaust(air,{x:-2.3,y,z,vx:-1})
   assert(exits(mid+sign*gap(w)/4))
   for(const y of [sill,mid,sill+gap(w),mid-sign*gap(w)/4,1.0625])assert(!exits(y))
   assert(!exits(mid+sign*gap(w)/4,.703))
  }
 }
 let last=0
 for(let p=1;p<=100;p++){
  const [inside,out]=source(p,14,1)
  assert(inside>last&&inside-last<.0015&&Math.abs(inside-out)<1e-8)
  last=inside
 }
 source(10,14,1,.1)
 const coverage=gap(w)/(2*h)*((-x-2.06)/.21)
 assert(Math.abs(w.A[lower]+w.A[upper]-.2*(1-coverage))<1e-7)
 show('PASS balanced half areas, small openings, reversal and exact exhaust bounds',{full:last})
}
const outside=[]
for(const air of [14,36]){
 for(const opening of [25,100]){
  const w=run({window:opening,outside:air})
  const ids=w.dust.filter(d=>d.state==='out')
  assert(ids.length>0)
  assert(ids.every(q=>q.x< -2.145&&q.y>sill&&q.y<sill+gap(w)&&Math.abs(q.z+.32)<1.022&&q.vx<0))
  const lo=temp(w,-2.21,1.03,-.32),hi=temp(w,-2.21,1.54,-.32)
  if(opening===100)assert(air>22?hi>lo+3:lo<hi-3)
  outside.push({air,opening,lo,hi,n:ids.length})
 }
}
show('PASS only the opened sash exchanges dust, and incoming height reverses',outside)
const cold=run({window:100,curtain:0}),normal=run({window:100})
assert(temp(cold,-2.21,1.03,-.32)>temp(normal,-2.21,1.03,-.32))
const cool=run({lamp:0,cup:22}),hot=run({lamp:0,cup:90})
assert(hot.cup<90&&hot.cup>22&&temp(hot,-.43,1.07,-1.085)>temp(cool,-.43,1.07,-1.085)+1)
const radiate=run({heat:100})
const r0=temp(radiate,-2.218,1.27,-.32)
assert(r0>25)
radiate.heat=0;advance(radiate,120)
assert(temp(radiate,-2.218,1.27,-.32)<r0&&radiate.thermal.radiator.temp>22)
show('PASS closed curtain, coffee and hot water radiator',{shield:temp(cold,-2.21,1.03,-.32),open:temp(normal,-2.21,1.03,-.32),water:hot.cup,r0,r1:temp(radiate,-2.218,1.27,-.32)})

const {aim}=await import('./src/fan.js')
const {readings,coordinates}=await import('./src/measurements.js')
const lampA=run({...fixed,lamp:1,bulbPower:100})
const lampB=run({...fixed,lamp:1,bulbPower:100})
aim(lampA,'lamp',true);aim(lampB,'lamp',true)
lampA.fan=3
advance(lampA,120);advance(lampB,120)
const series=(w,name,field='temp')=>readings(w.meters.at(w,name),field)
const sent=series(lampA,'lamp'),still=series(lampB,'lamp')
assert.deepEqual(sent.slice(0,121),still.slice(0,121))
assert.equal(sent.length,241)
assert(sent.at(-1)<still.at(-1)-4)
assert(lampA.thermal.bulb.temp>49)
assert(Math.abs(lampB.thermal.bulb.temp-lampA.thermal.bulb.temp)<1)
show('PASS paired lamp experiment, identical preheat, local air temperature diverges',{blown:sent.at(-1),still:still.at(-1),bulb:lampA.thermal.bulb.temp,otherBulb:lampB.thermal.bulb.temp})
const rotating=run({fan:3,sweep:120,angle:0,period:4},336)
const axial=series(rotating,'axis','speed'),room=series(rotating,'fan','speed')
assert.equal(axial.length,289)
assert.equal(room.length,289)
assert(Math.max(...room)-Math.min(...room)>.85)
for(const [k,curve] of [['axis',axial],['fan',room]]){
 const real=speed(rotating,coordinates(rotating,k))
 assert(Math.abs(curve.at(-1)-real)<1.e-5)
}
const pos={x:.33,y:1.55,z:.09}
const first=rotating.meters.at(rotating,'room',pos)
assert.equal(first.count,1)
advance(rotating,3)
assert.equal(first.count,4)
const changed=rotating.meters.at(rotating,'depth',{...pos,z:.12})
assert.equal(changed.count,1)
aim(rotating,'seat',false)
for(let i=0;i<48;i++){
 const yaw=rotating.yaw
 rotating.advance()
 assert(Math.abs(rotating.yaw-yaw)<=80/24+1.e-6)
}
assert.equal(rotating.yaw,35)
assert.equal(rotating.angle,10)
assert.equal(rotating.sweep,0)
show('PASS rolling history, fixed and moving, new measurement at new depth, slew to chair',{low:Math.min(...room),high:Math.max(...room)})
