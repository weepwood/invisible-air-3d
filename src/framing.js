import {Vector3,MathUtils} from 'three'
import {$,icon} from './icons.js'

// Keep the selected object and measurement above or alongside the panel. An
// off-axis projection also moves the ray used by Raycaster and Vector3.project.
// Neither the canvas nor the particle layers need a CSS approximation.
export function framing(camera,invalidate){
 const portrait=matchMedia('(max-width:1024px) and (orientation:portrait)')
 const reduced=matchMedia('(prefers-reduced-motion:reduce)')
 const screen=new Vector3()
 let pending=true,focus=null,marker=null,fromX=0,desiredX=0,x=0,from=0,desired=0,y=0,started=0,moving=false
 function schedule(point=null,reading=null){
  focus=point;marker=reading;pending=true;invalidate()
 }
 function apply(now){
  if(pending){
   pending=false
   const h=innerHeight
   desired=desiredX=0
   if(portrait.matches&&!document.body.classList.contains('immersive')){
    const top=$('topbar').offsetHeight+4
    const panel=document.querySelector('#editor:not([hidden]),#task:not([hidden])')
    const bottom=panel?panel.offsetTop-5:$('deck').offsetTop
    let center=h*.5
    if(panel&&focus){
     screen.copy(focus).project(camera)
     if(Math.abs(screen.y)<1.5&&Math.abs(screen.x)<1&&Math.abs(screen.z)<1)center=(1-screen.y)*h*.5-y
    }
    desired=Math.round(MathUtils.clamp((top+bottom)/2-center,-.37*h,.36*h))
   }else if(marker&&!$('task').hidden&&!document.body.classList.contains('immersive')){
    // A short landscape screen needs space beside the probe for its label.
    screen.copy(marker).project(camera)
    if(Math.abs(screen.z)<1&&Math.abs(screen.x)<1.3){
     const px=(screen.x+1)*innerWidth*.5-x
     const gap=innerWidth<756?40:89
     desiredX=Math.round(MathUtils.clamp($('task').offsetLeft-gap-px,-.27*innerWidth,0))
    }
   }
   moving=Math.max(Math.abs(y-desired),Math.abs(x-desiredX))>1&&started>0&&!reduced.matches&&!document.body.classList.contains('keyboard')
   from=y;fromX=x;started=now
  }
  if(!moving&&x===desiredX&&y===desired)return false
  const t=moving?MathUtils.clamp((now-started)/210,0,1):1
  x=desiredX+(fromX-desiredX)*(1-t)**3
  y=desired+(from-desired)*(1-t)**3
  if(t===1)moving=false
  if(Math.abs(x)+Math.abs(y)<.01)camera.clearViewOffset()
  else camera.setViewOffset(innerWidth,innerHeight,-x,-y,innerWidth,innerHeight)
  return moving
 }
 return {schedule,apply}
}
export function folding(panel,reframe){
 panel.classList.remove('folded')
 const title=panel.querySelector('.panelHead')
 const b=document.createElement('button')
 b.className='fold';b.innerHTML=icon('down')
 title.querySelector('h2').after(b)
 function fold(on){
  panel.classList.toggle('folded',on)
  panel.scrollTop=0
  b.title=on?'展开面板':'收起面板'
  b.setAttribute('aria-label',b.title);b.setAttribute('aria-expanded',!on)
  reframe()
 }
 b.onclick=()=>fold(!panel.classList.contains('folded'))
 let start
 title.onpointerdown=e=>{
  if(e.target.closest('button'))return
  start=e.clientY;title.setPointerCapture(e.pointerId)
 }
 title.onpointercancel=()=>{start=null}
 title.onpointerup=e=>{
  if(start!=null&&Math.abs(e.clientY-start)>24)fold(e.clientY>start)
  start=null
 }
 fold(false)
}
