import {$} from './icons.js'
import {nativeKey} from './keyboard.js'

// One transient menu at a time. Keep all canvas targets in CSS coordinates.
export function popups(){
 const root=document.body
 let panel=null,source=null
 function close(restore=false){
  if(!panel)return false
  const anchor=source
  anchor.setAttribute('aria-expanded','false')
  panel.hidden=true;panel=null;source=null
  root.classList.remove('menuOpen')
  if(restore)(anchor.offsetWidth?anchor:$('more')).focus({preventScroll:true})
  return true
 }
 function position(){
  if(!panel)return
  const anchor=source.id==='mobileTime'?$('more'):source
  const box=anchor.getBoundingClientRect()
  const up=anchor.id==='timeButton'
  const edge=Math.min(22,Math.max(9,innerWidth*.019))
  const inset=up?innerHeight-box.top:box.bottom
  const top=Math.max(8,Math.round(inset+11))
  panel.style.maxHeight=Math.max(96,innerHeight-top-15)+'px'
  const target=up?(box.left+box.right-panel.offsetWidth)/2:
   anchor.id==='summary'?box.left:box.right-panel.offsetWidth
  panel.style.left=Math.round(Math.max(edge,Math.min(target,innerWidth-edge-panel.offsetWidth)))+'px'
  panel.style.top=up?'auto':top+'px';panel.style.bottom=up?top+'px':'auto'
 }
 function choices(){
  return [...panel.querySelectorAll('button:not(:disabled)')].filter(b=>b.offsetWidth)
 }
 function show(b,focus){
  const same=source===b
  close()
  if(same)return
  source=b;panel=$(b.dataset.popup)
  source.setAttribute('aria-expanded','true')
  root.classList.add('menuOpen')
  panel.hidden=false;panel.scrollTop=0;position()
  if(focus){
   const rows=choices()
   ;(rows.find(el=>el.matches('.active'))||rows[0])?.focus({preventScroll:true})
  }
 }
 for(const b of document.querySelectorAll('[data-popup]')){
  b.setAttribute('aria-controls',b.dataset.popup);b.setAttribute('aria-expanded','false')
  b.onclick=e=>show(b,!e.detail)
 }
 for(const el of document.querySelectorAll('.popup')){
  el.addEventListener('click',e=>{
   const b=e.target.closest('button')
   if(!b||panel!==el||b.dataset.popup||panel.id==='timeMenu'||b.id==='hotspots')return
   close(!e.detail)
  },true)
 }
 document.addEventListener('pointerdown',e=>{
  if(!panel||panel.contains(e.target)||source.contains(e.target))return
  close()
  if(e.target.closest('#stage'))e.stopPropagation()
 },true)
 document.addEventListener('focusin',e=>{
  if(panel&&!panel.contains(e.target)&&!source.contains(e.target)&&!e.target.closest('[data-popup]'))close()
 })
 document.addEventListener('keydown',e=>{
  if(nativeKey(e))return
  const k=e.key
  if(!panel){
   if(k==='ArrowDown'&&e.target.dataset.popup){e.preventDefault();show(e.target,true)}
   return
  }
  if(k==='Escape'){e.preventDefault();e.stopImmediatePropagation();close(true);return}
  if(k==='Tab'&&source.contains(e.target)&&!e.shiftKey){e.preventDefault();choices()[0]?.focus();return}
  if(['ArrowDown','ArrowUp','Home','End'].includes(k)){
   const list=choices()
   if(!list.length)return
   e.preventDefault()
   const i=list.indexOf(e.target)
   list[k==='Home'?0:k==='End'?list.length-1:(i+(k==='ArrowDown'?1:-1)+list.length)%list.length].focus()
  }else if(/^(Key[FPHDWT]|Digit[1-5]|Slash)$/.test(e.code))close()
 },true)
 window.addEventListener('resize',()=>{if(panel){if(source.id!=='mobileTime'&&!source.offsetWidth)close();else position()}})
 return {close}
}
