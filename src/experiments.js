import {drawChart} from './trend.js'
import {aim} from './fan.js'
import {station} from './probe.js'
import {examples} from './examples.js'
import {folding} from './framing.js'
import {World} from './physics.js'
import {$,icon} from './icons.js'
import {labs,lesson,line} from './controls.js'

export function experiments(state,{show,explore,prepare,sync,focusLamp,viewChanged,example}){
 const task=$('task')
 const markers=[null,station('fan').pos,station('heat').pos,station('lamp').pos,station('lamp').pos]
 const buttons=labs.map(([a,b,,,,,symbol],i)=>'<button class="lab"><b>'+icon(symbol)+'</b><span>'+a+'<small>'+b+'</small></span>'+icon('right')+'</button>').join('')
 function menu(){
  const cards=Object.entries(examples).map(([k,c])=>'<button data-example="'+k+'">'+icon(c.icon)+c.title+'</button>').join('')
  show('引导实验','<h3 class="quickTitle">快速观察</h3><div class="examples">'+cards+'</div>'+
   '<h3>对照实验</h3><p>选择一个问题，比较同样条件下两间书房的读数。</p>'+buttons)
  for(const b of $('modal').querySelectorAll('[data-example]'))b.onclick=()=>{$('modal').close();example(b.dataset.example)}
  $('modal').querySelectorAll('.lab').forEach((el,i)=>el.onclick=()=>{
   $('modal').close();begin(i)
  })
 }
 function begin(i){
  prepare()
  state.experiment={i,phase:0,control:new World(),duration:i>=3?10:5}
  if(i>=3){
   for(const room of [state.w,state.experiment.control])Object.assign(room,{lamp:0,bulbPower:100,curtain:0,cup:22})
   if(i===4){
    for(const room of [state.w,state.experiment.control]){
     aim(room,'lamp',true)
     room.meters.capture(room)
    }
   }
   focusLamp(i===4)
  }
  state.paused=true
  state.layers.wind=i===1||i===4;state.layers.heat=i>=2
  display()
 }
 function display(){
  const e=state.experiment,{i,phase}=e
  const moveFocus=task.contains(document.activeElement)||document.body.classList.contains('keyboard')
  task.dataset.lab=i+1;task.dataset.phase=phase
  task.innerHTML=lesson(i,phase);task.hidden=false;task.scrollTop=0
  task.querySelector('.close').onclick=explore
  $('action').onclick=()=>{
   if(phase===2)return explore()
   if(phase===1&&i){state.paused=!state.paused;sync();return}
   if(!i)state.w.curtain=phase
   else{
    state.paused=false
    if(i===1)state.w.fan=3
    else if(i===2)state.w.heat=100
    else if(i===4)state.w.lamp=e.control.lamp=1
    else state.w.lamp=1
   }
   e.phase++;display()
  }
  if(phase===2){
   $('repeat').onclick=()=>begin(i)
   $('nextLab').onclick=()=>begin((i+1)%labs.length)
  }
  folding(task,viewChanged)
  if(moveFocus)$('action').focus({preventScroll:true})
  sync()
 }
 function onStep(){
  const e=state.experiment
  if(!e||e.phase!==1||!e.i)return
  e.control.advance()
  if(e.i===4&&state.w.tick===120)state.w.fan=3
  if(e.i===3&&state.w.tick===120){
   e.whenOff=state.w.sample(...markers[3].toArray())[3]
   state.w.lamp=0
  }
  if(state.w.time>=e.duration){e.phase=2;state.paused=true;display()}
 }
 function update(){
  const {i,control,phase,duration,whenOff}=state.experiment,w=state.w
  $('progress').value=i?w.time/duration:phase/2
  if(!i)$('report').innerHTML=line('悬浮总数',w.count,'粒')+line('光束内',phase===2?control.lit+' → 0 → '+w.lit:w.lit,'粒')
  else{
   const point=markers[i].toArray(),m=w.sample(...point),c=control.sample(...point)
   const fmt=x=>Math.hypot(...x.slice(0,3)).toFixed(2)
   if(i>=3)drawChart(w.meters.at(w,'lamp'), 'temp',control.meters.at(control,'lamp'))
   $('report').innerHTML=i===1?line('测点风速',fmt(m),'m/s')+line('未开风扇',fmt(c),'m/s')+line('排出窗外',w.out,'粒'):
    i===4?line('风扇',w.fan?'三档 · 朝台灯':w.lamp?'预热中':'待启动')+
    line('灯罩上方',m[3].toFixed(1),'°C')+line('未开风扇',c[3].toFixed(1),'°C')+
    line('灯罩表面',w.thermal.bulb.temp.toFixed(1),'°C'):
    i===3?line('台灯',w.lamp?'点亮':whenOff?'已熄灭':'待点亮')+
    (whenOff?line('关灯时气温',whenOff.toFixed(1),'°C'):'')+line('当前气温',m[3].toFixed(1),'°C')+line('未开灯',c[3].toFixed(1),'°C'):
    line('测点气温',m[3].toFixed(1),'°C')+line('未开暖气',c[3].toFixed(1),'°C')+line('向上速度',m[1].toFixed(2),'m/s')
   if(phase===1)$('action').textContent=(state.paused?'继续观察':'暂停观察')+'　·　'+(duration-w.time).toFixed(1)+' s'
  }
 }
 return {menu,begin,onStep,update,get marker(){return markers[state.experiment?.i]}}
}
