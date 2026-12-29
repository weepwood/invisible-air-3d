import {$,icon} from './icons.js'
import {head} from './controls.js'
import {coordinates} from './measurements.js'
import {gap} from './thermal.js'

const locations=[
 ['bulb','灯罩','Lamp','lamp'],['page','灯下书页','Lamp','book'],
 ['motor','风扇电机','Fan','fan'],['radiator','暖气片','Radiator','radiator'],
 ['drink','咖啡','Coffee','cup'],['glass','窗玻璃','Window','casement'],
 ['desk','日晒桌面','Curtains','sun'],['floor','日晒地板','Curtains','sun'],
 ['rug','日晒地毯','Carpet','carpet'],['cloth','窗帘','Curtains','curtain'],
 ['person','人体','Chair','seat'],['seat','椅面','Chair','seat']
]
export function sources(){
 return head('热源与散热','editTitle','heat')+
  '<p>物体温度以 °C 表示。橙色向空气放热，蓝色从空气吸热。点选一项调节物件。</p>'+
  '<div class="heatList">'+locations.map(([k,name,item,sign])=>
   '<button id="src-'+k+'" data-source="'+item+'">'+icon(sign)+'<span>'+name+'<small></small></span><b></b></button>').join('')+'</div>'+
  '<div class="panelFoot"><button id="backList">'+icon('back')+'全部物件</button><button id="measureAir">'+icon('pulse')+'测量空气</button></div>'
}
export function updateSources(w){
 for(const [key] of locations){
  const el=$('src-'+key),v=w.thermal[key],active=key!=='person'||w.seated
  const heat=key==='drink'?w.cup:key==='person'&&active?33:v.temp
  // Compare nearby air to the surface, normalizing for area. A large floor
  // in mildly stratified room air should never read as stored sunlight.
  const diff=active?(key==='drink'?v.contrast+w.cup-v.temp:v.contrast):0
  const transfer=Math.abs(diff)<.22?'idle':diff>0?'hot':'cold'
  const value=active?heat.toFixed(1)+'°':'—'
  const power=({bulb:w.lamp&&w.bulbPower,page:w.lamp&&w.bulbPower,
   motor:w.fan,radiator:w.heat,seat:w.seated,desk:w.curtain,floor:w.curtain,rug:w.curtain})[key]
  const stored=power!==undefined&&!power&&heat>22.3
  let state=transfer==='hot'?stored?'余热':'放热':transfer==='cold'?'吸热':'近平衡'
  if(!active)state='空座'
  else if(key==='person'&&!v.input)state='就坐'
  else if(power&&!v.input&&transfer==='idle')state='待升温'
  if(!w.tick&&transfer==='idle'&&state==='近平衡')state='初始'
  if(el.dataset.transfer!==transfer)el.dataset.transfer=transfer
  const lbl=el.querySelector('small'),number=el.querySelector('b')
  if(lbl.textContent!==state)lbl.textContent=state
  if(number.textContent!==value)number.textContent=value
 }
}
// The panel structure is stable for its lifetime. Update the numbers in
// place instead of rebuilding the whole readout while a slider or fan moves.
export function readout(id,rows){
 const node=$(id)
 for(let i=0;i<rows.length;i++){
  const [label,value,unit='']=rows[i]
  const text=String(value)
  let row=node.children[i]
  if(!row){
   row=document.createElement('div');row.className='line'
   const name=document.createElement('span'),number=document.createElement('b')
   name.textContent=label
   const suffix=document.createElement('small');suffix.textContent=unit
   number.append(text,suffix);row.append(name,number);node.append(row)
  }else{
   const number=row.lastElementChild.firstChild
   if(number.nodeValue!==text)number.nodeValue=text
  }
 }
}
const degrees=(text,value)=>[text,value.toFixed(1),'°C']
export function deviceData(key,w){
 const t=w.thermal
 const temp=(name,point)=>degrees(name,w.sample(...point)[3])
 if(key==='Curtains')return [['光束内',w.lit,'粒'],['悬浮总数',w.count,'粒'],
   degrees('日晒地板',t.floor.temp),degrees('日晒桌面',t.desk.temp)]
 if(key==='Fan'){
  const [a,b,c]=w.sample(...coordinates(w,'axis'))
  return [['轴线风速',Math.hypot(a,b,c).toFixed(2),'m/s'],degrees('电机',t.motor.temp)]
 }
 if(key==='Window')return [['实际开口',(gap(w)*100).toFixed(1),'cm'],
   ['排出窗外',w.out,'粒'],degrees('窗玻璃',t.glass.temp),temp('窗边空气',[-2.205,1.062,-.32])]
 if(key==='Radiator')return [degrees('暖气片',t.radiator.temp),temp('上方气温',[-2.218,1.27,-.32])]
 if(key==='Coffee')return [temp('杯口空气',[-.43,1.07,-1.085]),['杯口白雾',w.cup>34?'可形成':'已消散']]
 if(key==='Lamp')return [degrees('灯罩',t.bulb.temp),temp('上方气温',[.731,1.55,-1.356]),
   degrees('灯下书页',t.page.temp),['照明',w.lamp?'点亮':'已关']]
 if(key==='Chair')return [degrees('椅面',t.seat.temp),temp('座位上方',[.705,1.38,-.36])]
 if(key==='Carpet')return [['悬浮样本',w.count,'粒'],['可扬起',w.available,'粒'],degrees('日晒地毯',t.rug.temp)]
 return []
}
