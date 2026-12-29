import * as T from 'three'
import {beam} from './physics.js'
import {items} from './controls.js'
import {$} from './icons.js'

// Share the camera and viewport for dust, local air and devices. Hover
// feedback waits for a stationary pointer. Drags and pinches never pick.
export function picking(state,api,select,open,measure,activate){
 const {room,camera,canvas}=api
 const caster=new T.Raycaster(),point=new T.Vector3(),pins=[]
 let pointer=null,touchPick=false
 function ray(x,y){
  caster.setFromCamera({x:x/innerWidth*2-1,y:1-y/innerHeight*2},camera)
  return caster.intersectObject(room.root,true).find(h=>h.object.visible&&h.object.material?.opacity!==0)
 }
 for(const [k,[label,x,y,z]] of Object.entries(items)){
  const b=document.createElement('button')
  b.className='pin';b.id='pin-'+k;b.innerHTML='<span>'+label+'<small></small></span>'
  b.setAttribute('aria-label',label);b.setAttribute('aria-controls','editor')
  b.onclick=()=>open(k)
  $('pins').append(b);pins.push({b,pos:new T.Vector3(x,y,z),k,label})
 }
 function limits(){
  return {top:$('topbar').offsetHeight+5,
   bottom:$('deck').getBoundingClientRect().top-8}
 }
 function project(p){
  point.copy(p).project(camera)
  if(point.z>1||point.z< -1)return false
  point.x=(point.x+1)*innerWidth*.5;point.y=(1-point.y)*innerHeight*.5
  return point.x>=15&&point.x<=innerWidth-15
 }
 function placeAt(el){
  const x=point.x.toFixed(1)+'px',y=point.y.toFixed(1)+'px'
  if(x!==el.style.left)el.style.left=x
  if(y!==el.style.top)el.style.top=y
  el.classList.toggle('flip',point.x>innerWidth-130||el.id==='pin-Fan'&&point.x>150)
 }
 const anchors=[
  {node:$('fanActions'),target:new T.Vector3(-1.12,.785,-.04),above:false},
  {node:$('lampActions'),target:new T.Vector3(.73,1.5,-1.36),above:true}
 ]
 function quickActions(top,bottom){
  const compact=innerWidth<600
  const available=!document.body.classList.contains('inspect')&&state.showPins
  let prior=null
  for(const a of anchors){
   const node=a.node
   const half=a.above?(compact?41:49):(compact?66:80)
   let visible=available&&project(a.target)
   if(visible){
    const x=Math.min(innerWidth-half-10,Math.max(half+10,point.x))
    const sign=a.above?-1:1
    const y=point.y+sign*(compact?31:38)
    visible=y>=top+21&&y<=bottom-24&&Math.abs(x-point.x)<half-5
    if(prior&&Math.abs(x-prior.x)<prior.half+half+8&&Math.abs(y-prior.y)<53)visible=false
    if(visible){
     prior={x,y,half}
     const left=Math.round(x)+'px',upper=Math.round(y)+'px',offset=Math.round(point.x-x)+'px'
     if(node.style.left!==left)node.style.left=left
     if(node.style.top!==upper)node.style.top=upper
     if(node.style.getPropertyValue('--stem')!==offset)node.style.setProperty('--stem',offset)
    }
   }
   if(node.hidden===visible)node.hidden=!visible
  }
 }
 const shown=new T.Vector3()
 function place(marker,labelText,pose){
  const p=$('markPoint'),d=state.tracked
  if(!marker&&!d&&!p.hidden)p.hidden=true
  if((!marker&&!d&&$('pins').hidden)||document.body.classList.contains('immersive'))return
  const {top,bottom}=limits()
  if(!$('pins').hidden){
   quickActions(top,bottom)
   const placed=[]
   for(const {b,pos,k} of pins){
    if(k==='Fan')pos.set(...pose.at(.25))
    const selected=state.detail===k&&b.getAttribute('aria-expanded')==='true'
    const ok=!selected&&project(pos)&&point.y>top+10&&point.y<bottom-10
    const hidden=!ok||placed.some(([x,y])=>(x-point.x)**2+(y-point.y)**2<961)
    if(b.hidden!==hidden)b.hidden=hidden
    if(!hidden){placeAt(b);placed.push([point.x,point.y])}
   }
  }
  if(marker||d){
   const visible=project(marker||api.fx.displayPoint(d,shown))&&point.y>top&&point.y<bottom&&d?.state!=='out'
   if(p.hidden===visible)p.hidden=!visible
   if(visible){
    placeAt(p)
    if(!d&&!$('task').hidden&&innerWidth<756&&innerWidth>innerHeight&&point.x>$('task').offsetLeft-85)p.classList.add('flip')
    const label=marker?(labelText||'测点'):'#'+d.id
    if(p.textContent!==label)p.innerHTML='<span>'+label+'</span>'
   }
  }
 }
 const recent=[]
 function choose(x,y,subset){
  const manual=x!==undefined,{w,look}=state
  const {top,bottom}=limits()
  const options=[],mask=api.fx.visible(w,look)
  if(!manual){
   const ed=$('editor')
   const lower=!ed.hidden&&ed.offsetWidth>innerWidth*.84?ed.offsetTop:bottom
   x=innerWidth*.48;y=(top+lower)*.5
  }
  const radius=manual?40:Math.min(innerWidth,innerHeight)*.46
  for(const d of subset||w.dust){
   if(!mask[d.id]||(!manual&&d===state.tracked))continue
   if(!project(api.fx.displayPoint(d,shown))||point.y<top+4||point.y>bottom-4)continue
   const dist=Math.hypot(x-point.x,y-point.y)
   if(dist>radius)continue
   const lit=w.curtain*beam(d.x,d.y,d.z)
   const speed=!manual&&state.layers.wind&&w.fan?Math.min(1,Math.hypot(d.vx,d.vy,d.vz)/1.15):0
   const score=dist+(!manual&&recent.includes(d)?radius:0)-radius*.46*speed-
     (manual?Math.min(6,dist*.42):radius*.67)*lit*Math.min(1,d.size)
   options.push({score,d,x:point.x,y:point.y})
  }
  options.sort((a,b)=>a.score-b.score)
  for(const candidate of options.slice(0,12)){
   const {d,x,y}=candidate
   const hit=ray(x,y)
   if(hit&&hit.distance+.007<camera.position.distanceTo(api.fx.displayPoint(d,shown)))continue
   recent.push(d);if(recent.length>12)recent.shift()
   return d
  }
  return null
 }
 function side(pos){
  if(pos&&project(pos)&&point.x>innerWidth*.56)return 'left'
  return 'right'
 }
 function cast(x,y){
  const hit=ray(x,y)
  return {ray:caster.ray,distance:hit?.distance??Infinity}
 }
 function device(x,y){
  let obj=ray(x,y)?.object
  while(obj&&obj.parent!==room.root)obj=obj.parent
  return obj&&items[obj.name]?obj.name:null
 }
 const fine=matchMedia('(hover:hover) and (pointer:fine)')
 let timer,over
 function clearHover(){
  clearTimeout(timer)
  if(over){
   over.classList.remove('aim')
   canvas.classList.remove('aim');over=null
  }
 }
 canvas.addEventListener('pointerleave',clearHover)
 canvas.addEventListener('wheel',clearHover,{passive:true})
 // On touch WebKit can dispatch the compatibility click to a newly
 // expanded panel instead of the canvas. Consume only the targeting tap.
 // Normal gestures and mouse double clicks are still handled separately.
 canvas.addEventListener('touchend',e=>{
  if(touchPick&&e.cancelable)e.preventDefault()
  touchPick=false
 },{passive:false})
 canvas.addEventListener('touchcancel',()=>touchPick=false)
 canvas.addEventListener('pointerdown',e=>{
  touchPick=e.pointerType==='touch'&&document.body.classList.contains('picking')
  clearHover()
  pointer=e.isPrimary&&e.button===0?e:null
 })
 canvas.addEventListener('pointercancel',()=>pointer=null)
 canvas.addEventListener('pointermove',e=>{
  if(pointer&&Math.hypot(pointer.clientX-e.clientX,pointer.clientY-e.clientY)>6)pointer=null
  if(!fine.matches||e.pointerType!=='mouse'||e.buttons)return
  clearHover()
  timer=setTimeout(()=>{
   if(!activate()||document.body.classList.contains('picking')||$('modal').open)return
   const k=device(e.clientX,e.clientY)
   if(!k)return
   over=$('pin-'+k)
   over.classList.add('aim');canvas.classList.add('aim')
  },72)
 })
 canvas.addEventListener('pointerup',e=>{
  const p=pointer;pointer=null
  if(!p||e.pointerId!==p.pointerId||!activate()||Math.hypot(p.clientX-e.clientX,p.clientY-e.clientY)>6)return
  if(document.body.classList.contains('picking'))return select(e.clientX,e.clientY)
  open(device(e.clientX,e.clientY))
 })
 canvas.addEventListener('dblclick',e=>{
  if(e.button===0&&activate()&&!document.body.classList.contains('picking'))measure(e.clientX,e.clientY)
 })
 return {pins,place,choose,side,cast,clearHover}
}
