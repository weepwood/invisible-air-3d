import {$} from './icons.js'
import {arc} from './fan.js'

// A room, its defaults and its remembered non-zero settings travel together
// when a quick example or a reset is undone.
const saved=new WeakMap()
const config={
 Window:['window',75],Radiator:['heat',75],Chair:['seated',1],Curtains:['curtain',1],
 Lamp:['lamp',1],Fan:['fan',2]
}
const swap={
 Fan:['开风扇','关风扇'],swing:['摇头','停摇'],Lamp:['开台灯','关台灯'],
 Window:['开窗','关窗'],Radiator:['开启','关闭'],Curtains:['拉开','拉上'],
 Coffee:['续杯','续杯'],Chair:['就坐','离座'],Carpet:['拍打','拍打']
}
function active(key,w){
 if(key==='swing')return !!(w.fan&&w.sweep)
 return !!(config[key]&&w[config[key][0]])
}
export function shortcuts(state,{layer,note,sync,open,lift}){
 function refresh(){
  const w=state.w
  for(const b of document.querySelectorAll('[data-fast]')){
   const key=b.dataset.fast,on=active(key,w),small=b.hasAttribute('data-row')
   const label=swap[key][+on]
   const el=b.querySelector('span')
   const text=small&&['Fan','Lamp'].includes(key)?(on?'关闭':'开启'):label
   if(el.textContent!==text)el.textContent=text
   if(!['Coffee','Carpet'].includes(key)){
    b.classList.toggle('isOn',on)
    b.setAttribute('aria-label',small?b.dataset.row+'，'+text:text)
   }
  }
 }
 function change(b){
  const key=b.dataset.fast,w=state.w
  if(state.experiment||state.busy)return
  const values=saved.get(w)||{}
  saved.set(w,values)
  if(key==='Carpet'){lift();return}
  if(key==='Coffee'){w.cup=85;state.look.steam=true}
  else if(key==='swing'){
   const stop=active(key,w)
   if(stop){values.sweep=w.sweep;arc(w,0)}
   else{if(!w.fan)w.fan=values.fan||2;arc(w,w.sweep||values.sweep||90)}
  }else{
   const [field,start]=config[key]
   if(w[field]){values[field]=w[field];w[field]=0}
   else w[field]=values[field]||start
   if(key==='Fan'&&!w.fan)w.aim=null
  }
  if((key==='swing'||key==='Fan')&&w.fan||key==='Window'&&w.window)layer('wind',true,true)
  if(key==='Radiator'||key==='Chair')layer('heat',true,true)
  sync()
  if(!b.hasAttribute('data-row')){
   const lamp=key==='Lamp'
   const status=lamp?(w.lamp?'台灯已亮':w.thermal.bulb.temp>23?'灯灭了，灯罩还有余温':'台灯已关'):
    !w.fan?'已关风扇':['','一档','二档','三档'][w.fan]+(w.sweep?' · '+w.sweep+'° 摇头':' · 定向送风')
   note(status+(state.paused?' · 已暂停':''),()=>open(lamp?'Lamp':'Fan'),'调节')
  }
 }
 for(const root of [$('editor'),$('pins')]){
  root.addEventListener('click',event=>{
   const b=event.target.closest('[data-fast]')
   if(b)change(b)
  })
 }
 return {refresh}
}
