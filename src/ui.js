import {popups} from './popups.js'
import {shortcuts} from './quick.js'
import {$,icon} from './icons.js'
import {World} from './physics.js'
import {arc,orientation,directions,aim} from './fan.js'
import {mobileStation,coordinates} from './measurements.js'
import {drawChart} from './trend.js'
import {sources,updateSources,deviceData,readout} from './sources.js'
import {natural} from './effects.js'
import {items,statusOf,head,list,device,styling,track,help} from './controls.js'
import {picking as createPicker} from './picking.js'
import {examples,populate,combined} from './examples.js'
import {station,probePanel,sampleRay} from './probe.js'
import {folding} from './framing.js'
import {experiments} from './experiments.js'

const presets={
 natural,clear:{...natural,brightness:165,trail:1.3,heat:120},
 quiet:{...natural,density:40,brightness:85,trail:.5,heat:55}
}
const time=t=>(t>=3600?[t/3600,t/60%60,t%60]:[t/60%60,t%60]).map(x=>String(x|0).padStart(2,'0')).join(':')
const press=(el,v)=>{
 el.classList.toggle('active',!!v)
 if(el.getAttribute('aria-pressed')!==String(!!v))el.setAttribute('aria-pressed',!!v)
}
const set=(id,value)=>{const el=$(id);if(el.textContent!==value)el.textContent=value}
const css=(key,value)=>document.body.classList.toggle(key,!!value)
export function interface3D(state,api){
 const editor=$('editor'),task=$('task'),modal=$('modal'),body=document.body
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let key=null,probe=null,probeLabel='',mode='explore',timer,lastUpdate=-Infinity,immersed=false,previous=null
 const lab=experiments(state,{show,explore,prepare,sync,viewChanged,example,
  focusLamp(both){api.shot(both?1:2,false,both?'Cross':'Lamp');api.settle()}
 })
 const picker=createPicker(state,api,select,open,measure,()=>!immersed&&!state.busy&&mode==='explore')
 const menus=popups()
 const direct=shortcuts(state,{layer,note,sync,open,lift})
 function lift(){
  const w=state.w,n=w.tap()
  if(n){api.fx.burst(w);state.layers.dust=true;state.look.beamOnly=false}
  if($('chase'))$('chase').hidden=!n
  sync();note(n?'扬起 '+n+' 粒灰尘'+(state.paused?' · 已暂停':''):'地毯暂无储备，等待沉降或重置')
 }
 function layer(k,on,animate){
  api.fx.fades.set(state,k,on,animate&&!reduced.matches)
 }
 function dismiss(){
  const n=$('note');clearTimeout(timer);n.hidden=true;n.lastElementChild.onclick=null
 }
 function note(text,undo,buttonText='撤销'){
  dismiss()
  const n=$('note'),b=n.lastElementChild
  n.firstElementChild.textContent=text
  b.hidden=!undo
  if(undo){b.textContent=buttonText;b.onclick=()=>{dismiss();undo()}}
  n.hidden=false;timer=setTimeout(dismiss,buttonText!=='撤销'?2600:undo?6500:2650)
 }
 function panel(){
  css('testing',mode==='labs');css('gallery',mode==='models')
  $('summary').disabled=mode==='models'
  css('inspect',!!key||mode==='labs')
  css('probing',key==='probe')
  $('pins').hidden=!state.showPins||mode!=='explore'||key==='follow'||key==='probe'
  press($('probeShortcut'),key==='probe')
  set('pinStatus',state.showPins?'已显示':'已隐藏')
  for(const k of ['explore','labs','models'])press($(k),k===mode)
  press($('hotspots'),!$('pins').hidden);press($('tune'),key==='tune')
  press($('objects'),key==='objects'||key==='sources'||!!items[key]);press($('follow'),!!state.tracked)
  for(const k of ['objects','tune','follow'])$(k).setAttribute('aria-expanded',$(k).classList.contains('active'))
  for(const {b,k} of picker.pins)b.setAttribute('aria-expanded',k===key)
 }
 function viewChanged(){
  const pos=state.tracked||probe?.pos||lab.marker||picker.pins.find(p=>p.k===key)?.pos
  body.dataset.side=key==='tune'?'left':picker.side(pos)
  if(items[key]&&$('locate')){
   const text=state.detail===key?'返回场景':'靠近'+items[key][0]
   const b=$('locate')
   if(b.textContent!==text)b.innerHTML=icon(state.detail===key?'back':'focus')+text
  }
  const lesson=state.experiment?.i
  const focus=lesson===4?lab.marker.clone().set(-.19,1.234,-.67):
   lesson===3?lab.marker.clone().set(.731,1.372,-1.356):
   pos||key&&picker.pins.find(p=>p.k===state.detail)?.pos
  legend();api.reframe(focus,lab.marker)
 }
 function close(restore=false){
  key=null;probe=null;state.tracked=null;css('picking',false);picker.clearHover()
  editor.hidden=true;editor.textContent=''
  const saved=previous
  previous=null;panel();legend();viewChanged();api.invalidate()
  if(restore){
   const origin=saved?.id&&saved.isConnected&&!saved.hidden?saved:$('objects')
   origin.focus({preventScroll:true})
  }
 }
 function explore(){
  if(mode==='models')api.toggleGallery(false)
  if(state.experiment)state.paused=reduced.matches
  const back=mode==='models'?'more':'labs'
  const keyboard=body.classList.contains('keyboard')&&mode!=='explore'
  state.experiment=null;mode='explore';task.hidden=true;task.textContent=''
  dismiss();close();sync()
  if(keyboard)$(back).focus()
 }
 function fresh(){
  state.w=new World();state.tracked=null;state.paused=reduced.matches;state.rate=1
  state.layers={dust:true,wind:false,heat:false};state.look={...natural};state.showPins=true
  api.reset()
 }
 function prepare(){
  explore();fresh();mode='labs';api.shot(1,false)
 }
 function restorePoint(){
  const {w,layers,paused,rate,look,showPins,view,detail,tracked}=state
  const savedKey=key,priorProbe=probe,fromSource=$('backList')?.textContent==='热源',collapsed=editor.classList.contains('folded')
  const resume=api.checkpoint()
  return ()=>{
   close();Object.assign(state,{w,layers,paused,rate,look,showPins})
   api.reset();api.shot(view,false,detail);resume()
   if(savedKey==='follow')select(undefined,undefined,tracked)
   else if(savedKey==='tune')stylePanel()
   else if(savedKey==='probe')showProbe(priorProbe)
   else if(savedKey)open(savedKey,fromSource?'sources':null)
   if(savedKey&&collapsed)editor.querySelector('.fold').click()
   sync();note('已恢复原来的书房')
  }
 }
 function reset(){
  if(state.experiment){lab.begin(state.experiment.i);return}
  const undo=restorePoint()
  close();fresh();api.shot(api.mainView(),false);sync()
  note('书房已重置',undo)
 }
 async function example(k,initial=false){
  const config=k==='combined'?combined:examples[k]
  if(state.busy||!config)return
  const undo=initial||state.experiment?null:restorePoint()
  const loading=$('load'),message=loading.querySelector('small')
  state.busy=true
  for(const el of body.children)if(el!==loading)el.inert=true
  if(!initial){explore();fresh();loading.classList.add('compact')}
  state.paused=true
  loading.hidden=false
  const progress=f=>message.textContent='正在准备'+config.title+'　'+Math.round(f*100)+'%'
  try{
   progress(0)
   await populate(config,state,api.fx,progress)
   api.shot(config.view,false,config.detail)
   api.settle()
   state.paused=reduced.matches
   if(config.tap)state.rate=.5
   sync()
   if(!initial){
    note('已进入「'+config.title+'」',undo)
   }
  }finally{
   for(const el of body.children)if(el!==loading)el.inert=false
   state.busy=false
   if(!initial){loading.hidden=true;loading.classList.remove('compact');if(body.classList.contains('keyboard'))$('labs').focus()}
  }
 }
 function form(){
  if(!key)return
  if(key==='Fan'){
   const w=state.w,sweep=w.sweep
   set('fineLabel',sweep?'周期与仰角':'朝向与仰角')
   for(const b of editor.querySelectorAll('[data-aim]')){
    const dir=directions[b.dataset.aim],target=w.aim||w
    press(b,!sweep&&target.yaw===dir[0]&&target.angle===dir[1])
   }
   editor.querySelector('[data-key=yaw]').closest('label').hidden=!!sweep
   editor.querySelector('[data-key=period]').closest('label').hidden=!sweep
   editor.querySelector('.swingRail i').style.width=sweep/1.2+'%'
  }
  if(items[key]){
   press($('deviceHeat'),state.layers.heat)
   $('deviceHeat').title=state.layers.heat?'隐藏热量图层':'观察热量图层'
  }
  const data=key==='tune'?state.look:key==='probe'?{depth:probe?.depth??50}:state.w
  for(const b of editor.querySelectorAll('[data-val]'))press(b,Number(data[b.dataset.key])===Number(b.dataset.val))
  if(key==='tune')press($('autoScale'),state.autoScale)
  for(const b of editor.querySelectorAll('[data-flag]'))press(b,data[b.dataset.flag])
  for(const b of editor.querySelectorAll('[data-preset]')){
   const preset=presets[b.dataset.preset]
   press(b,['density','brightness','trail','heat'].every(k=>data[k]===preset[k]))
  }
  for(const b of editor.querySelectorAll('input')){
   const k=b.dataset.key,v=data[k]
   if(b.valueAsNumber!==v)b.value=v
   b.style.setProperty('--fill',(v-b.min)/(b.max-b.min)*100+'%')
   const value=(k==='trail'?v.toFixed(2):k==='cup'?v.toFixed(1):k==='yaw'||k==='angle'?Math.round(v):v)+b.dataset.unit
   if(b.getAttribute('aria-valuetext')!==value)b.setAttribute('aria-valuetext',value)
   set('val-'+k,value)
  }
 }
 // A range input can fire several times before the next display refresh.
 // Its value, selected preset, indicators and linked layers update immediately.
 // None of these events changes the menus, playback rate or active panel.
 function sliderSync(){
  for(const k in state.layers)press($(k),state.layers[k])
  form();update(performance.now(),true)
  api.invalidate()
 }
 function sync(){
  panel()
  for(const k in state.layers)press($(k),state.layers[k])
  const e=state.experiment
  $('reset').setAttribute('aria-label',e?'重做实验':'重置书房')
  $('reset').title=e?'重做实验':'重置书房'
  for(const k of ['play','step'])$(k).disabled=!!e&&(!e.i||e.phase!==1)
  const action=state.paused?'继续':'暂停'
  if($('play').ariaLabel!==action){
   $('play').innerHTML=icon(state.paused?'play':'pause')
   $('play').title=action+'　空格';$('play').setAttribute('aria-label',action)
  }
  for(const b of $('rates').children)press(b,parseFloat(b.textContent)===state.rate)
  set('rate',state.rate+'×')
  set('mobileRate',state.rate+'×')
  $('rate').hidden=state.rate===1
  $('reset').lastChild.nodeValue=e?'重做实验':'重置书房'
  $('rate').setAttribute('aria-label','当前 '+state.rate+' 倍速，点击切换')
  set('running',state.paused?'已暂停':'模拟中')
  $('timeButton').setAttribute('aria-label','播放速度与单步，当前 '+state.rate+' 倍速')
  css('paused',state.paused)
  legend()
  form()
  direct.refresh();update(performance.now(),true)
  api.invalidate()
 }
 function legend(){
  const {wind,heat,dust}=state.layers
  const text=[]
  const w=state.w
  if(!state.experiment&&!key){
   if(heat)text.push('<button data-adjust="sources" id="sourceShortcut"><span>冷<i></i>暖</span> 热源一览'+icon('right')+'</button>')
   if(wind&&!w.window&&!w.heat&&!w.fan)text.push('<button data-adjust="Fan" id="fanShortcut">'+icon('fan')+'调节风扇</button>')
   if(dust&&state.look.beamOnly)text.push('<button id="dustTrack">'+icon('target')+'追踪浮尘</button>')
  }
  const value=text.join(''),el=$('legend')
  if(el.innerHTML!==value)el.innerHTML=value
  el.hidden=!text.length
 }
 function present(k,html){
  const prev=previous||document.activeElement
  close();dismiss()
  previous=prev;key=k;editor.innerHTML=html;editor.hidden=false;editor.scrollTop=0
  editor.querySelector('.close').onclick=()=>close(true)
  editor.dataset.device=items[k]?k:''
  editor.dataset.kind=items[k]?'device':k
  folding(editor,viewChanged);sync()
  if(body.classList.contains('keyboard'))editor.focus({preventScroll:true})
 }
 function open(k,from=null){
  if(mode!=='explore')return
  if(!k&&(key==='follow'||key==='probe'))return
  if(!k||k===key){close();return}
  if(k==='probe'){
   const w=state.w
   const site=state.detail==='Cross'||state.detail==='Lamp'?'lamp':state.detail==='Coffee'?'cup':state.detail==='Chair'?'seat':w.fan?'fan':w.heat?'heat':w.window?'window':w.seated?'seat':
    state.view===2?'cup':state.layers.heat?(w.lamp?'lamp':'floor'):'fan'
   return showProbe(station(site))
  }
  if(k==='sources'){
   layer('heat',true,!body.classList.contains('keyboard'))
   present(k,sources())
   $('backList').onclick=()=>open('objects')
   $('measureAir').onclick=()=>open('probe')
   for(const b of editor.querySelectorAll('[data-source]'))b.onclick=()=>open(b.dataset.source,'sources')
   return
  }
  if(k==='objects'){
   present(k,list())
   $('probeEntry').onclick=()=>open('probe')
   $('sourcesEntry').onclick=()=>open('sources')
   for(const b of editor.querySelectorAll('[data-item]'))b.onclick=()=>open(b.dataset.item)
   return
  }
  present(k,device(k))
  if(from==='sources')$('backList').innerHTML=icon('back')+'热源'
  $('backList').onclick=()=>open(from||'objects')
  $('deviceHeat').onclick=e=>{layer('heat',!state.layers.heat,e.detail!==0);sync()}
  $('locate').onclick=e=>api.shot(items[k][5],e.detail!==0,state.detail===k?null:k)
  const w=state.w
  function startFan(){
   if(w.fan)return
   w.fan=2
   note(state.paused?'已选二档，继续播放后开始送风':'已开启二档送风')
  }
  for(const b of editor.querySelectorAll('[data-aim]'))b.onclick=e=>{
   startFan()
   aim(w,b.dataset.aim,state.paused||reduced.matches)
   w.meters.capture(w)
   layer('wind',true,e.detail!==0)
   sync()
  }
  function adjust(el,val,animate){
   const field=el.dataset.key
   if(field==='sweep'){
    arc(w,val)
    if(val)startFan()
   }else{
    if(field==='yaw'||field==='fan'&&!val)w.aim=null
    if(field==='angle'&&w.aim)w.aim.angle=val
    w[field]=val
   }
   if(k==='Fan'){w.pose=orientation(w);w.meters.capture(w)}
   if(['fan','window','sweep'].includes(field)&&val)layer('wind',true,animate)
   if(field==='heat'&&val||['outside','bulbPower','seated'].includes(field))layer('heat',true,animate)
   if(el.type==='range')sliderSync()
   else sync()
  }
  for(const el of editor.querySelectorAll('[data-val]'))el.onclick=e=>adjust(el,+el.dataset.val,e.detail!==0)
  for(const el of editor.querySelectorAll('input'))el.oninput=()=>adjust(el,+el.value,!body.classList.contains('keyboard'))
  if(k==='Fan')$('fine').ontoggle=viewChanged
  if(k==='Carpet'){
   const chase=$('chase')
   chase.hidden=!w.liftedIds?.length
   $('tap').onclick=lift
   chase.onclick=e=>{
    const candidates=w.liftedIds.map(id=>w.dust[id-1]).filter(d=>d.state==='air')
    if(!candidates.length)return note('刚扬起的样本已落下或排出')
    state.look.beamOnly=false
    const d=picker.choose(undefined,undefined,candidates)||
     candidates.sort((a,b)=>b.vy-a.vy)[0]
    select(undefined,undefined,d)
    api.focus(d,e.detail!==0)
   }
  }
 }
 function stylePanel(){
  if(key==='tune')return close()
  present('tune',styling())
  const change=(k,v,animate)=>{
   if(k==='steam')layer(k,v,animate)
   else state.look[k]=v
   const target={brightness:'dust',density:'dust',beamOnly:'dust',heat:'heat',trail:'wind'}[k]
   if(target&&!(k==='trail'&&state.layers.heat))layer(target,true,animate)
   sliderSync()
  }
  for(const el of editor.querySelectorAll('input'))el.oninput=()=>change(el.dataset.key,+el.value,!body.classList.contains('keyboard'))
  for(const el of editor.querySelectorAll('[data-flag]'))el.onclick=e=>change(el.dataset.flag,!state.look[el.dataset.flag],e.detail!==0)
  for(const el of editor.querySelectorAll('[data-preset]'))el.onclick=()=>{
   const {beamOnly,steam}=state.look
   state.look={...presets[el.dataset.preset],beamOnly,steam}
   state.layers.dust=true;sync()
  }
  $('autoScale').onclick=()=>{state.autoScale=!state.autoScale;sync()}
  $('lookReset').onclick=()=>{state.look={...natural};state.autoScale=true;sync()}
 }
 function picking(active){
  css('picking',active)
  if(matchMedia('(max-width:735px) and (orientation:portrait)').matches&&editor.classList.contains('folded')!==active)editor.querySelector('.fold').click()
  const b=$('pick')
  press(b,active)
  b.innerHTML=icon('pointer')+(active?'取消点选':'在画面中点选')
  update(0,true)
 }
 function measure(x,y){
  const point=sampleRay(x,y,api.camera,api.fx.root.getObjectByName('Air currents'),picker.cast,
   matchMedia('(pointer:coarse)').matches)
  if(!point)return note('这里没有可见的空气，请在房间里重新点选')
  showProbe(point)
 }
 function showProbe(point){
  if(key!=='probe'){
   present('probe',probePanel())
   for(const b of editor.querySelectorAll('[data-field]'))b.onclick=()=>{
    probe.field=b.dataset.field;sync()
   }
   for(const b of editor.querySelectorAll('[data-station]'))b.onclick=()=>showProbe(station(b.dataset.station))
   $('pick').onclick=()=>picking(!body.classList.contains('picking'))
   $('targetProbe').onclick=e=>api.focus(probe.pos,e.detail!==0)
   editor.querySelector('input').oninput=e=>{
    probe.depth=+e.target.value
    probe.pos.lerpVectors(probe.near,probe.far,probe.depth/100)
    probe.name='depth';sync()
   }
  }
  probe=point
  if(mobileStation(probe.name))probe.pos.set(...coordinates(state.w,probe.name))
  if(!probe.field)probe.field=state.layers.heat&&!state.layers.wind?'temp':'speed'
  for(const b of editor.querySelectorAll('[data-station]'))press(b,b.dataset.station===point.name)
  $('depthRange').hidden=!point.near
  picking(false);viewChanged();sync()
 }
 function select(x,y,chosen){
  if(key==='probe'&&x!==undefined)return measure(x,y)
  const recent=x===undefined&&!chosen&&state.detail==='Carpet'&&state.w.liftedIds
  const d=chosen||(recent?.length&&picker.choose(x,y,recent.map(id=>state.w.dust[id-1])))||picker.choose(x,y)
  if(!d)return note(state.look.beamOnly&&!state.w.lit?'光束内没有样本，请拉开窗帘或关闭筛选':
   x===undefined?'未找到可见的悬浮样本，请切换视角':'附近没有可见的样本，试试光束附近')
  state.layers.dust=true
  if(key!=='follow'){
   present('follow',track())
   $('another').onclick=()=>select()
   $('targetParticle').onclick=e=>api.focus(state.tracked,e.detail!==0)
   $('pick').onclick=()=>picking(!body.classList.contains('picking'))
  }
  state.tracked=d;viewChanged();picking(false);sync()
 }
 function info(){
  const w=state.w
  if(key==='follow'&&state.tracked){
   const d=state.tracked
   const status={air:'悬浮',floor:'落地',desk:'落桌',out:'已排出'}[d.state]
   set('particleId','样本 #'+d.id+'　·　'+status)
   $('targetParticle').disabled=d.state==='out'
   readout('trackData',[
    ['直径',d.diameter.toFixed(1),'μm'],['离地高度',d.y.toFixed(2),'m'],
    ['当前速度',(d.state==='air'?Math.hypot(d.vx,d.vy,d.vz):0).toFixed(3),'m/s'],
    ['累计路程',d.distance.toFixed(2),'m']])
  }
  if(key==='probe'&&probe){
   for(const b of editor.querySelectorAll('[data-field]'))press(b,b.dataset.field===probe.field)
   drawChart(w.meters.at(w,probe.name,probe.pos),probe.field)
   const [x,y,z]=mobileStation(probe.name)?coordinates(w,probe.name):probe.pos.toArray()
   const [vx,vy,vz,t]=w.sample(x,y,z),speed=Math.hypot(vx,vy,vz)
   probeLabel=probe.field==='temp'?t.toFixed(1)+' °C':speed.toFixed(2)+' m/s'
   readout('probeData',[
    ['局部风速',speed.toFixed(3),'m/s'],['气温',t.toFixed(1),'°C'],
    ['向上速度',vy.toFixed(3),'m/s'],['离地高度',y.toFixed(2),'m']])
   const picking=body.classList.contains('picking')
   const status=picking?'点击尾迹或房间里的空气':probe.name==='axis'?'随扇头转动 · 距转轴约 74 cm':
    probe.name==='motor'?'跟随电机 · 测量其上方的空气':probe.name==='fan'?'固定在房间内，观察气流扫过时的风速':probe.name==='flow'?'已吸附尾迹 · 测点固定在此处':
    probe.name==='room'?'已取可见空气的中点，可调整深度':probe.name==='depth'?'沿原视线取样，转动视角查看位置':'点选尾迹或任意位置，测量局部空气'
   set('statusLine',status)
   return
  }
  if(key==='Coffee'&&document.activeElement!==editor.querySelector('input'))form()
  if(key==='sources')updateSources(w)
  if(items[key]){
   readout('deviceData',deviceData(key,w))
   if(key==='Fan'){
    set('swingRead',(Math.round(w.yaw)>0?'＋':'')+Math.round(w.yaw)+'°')
    if(!w.sweep&&!document.activeElement?.matches('#editor input'))form()
   }
  }
  if($('statusLine'))set('statusLine',body.classList.contains('picking')?'点选画面中的一粒浮尘':state.paused?'已暂停，可单步或继续播放':key==='follow'?'金色轨迹 · 每 0.25 秒标记一次':'')
 }
 function update(now,force=false){
  if(!force&&now-lastUpdate<150)return
  lastUpdate=now
  const w=state.w
  // All sliders except the curtain leave the current grid unchanged.
  // New steps and taps keep the same exact readouts as a full rescan.
  if(w.measuredTick!==w.tick||w.measuredCurtain!==w.curtain)w.measure()
  if(key==='tune'){
   const active=state.look.beamOnly?w.lit:w.count
   const n=Math.round(active*state.look.density/100)
   set('displayed',!state.layers.dust?'浮尘已隐藏':state.look.beamOnly&&!w.lit?'光束内无样本':'显示 '+n.toLocaleString('en-US')+' 粒')
  }
  set('briefTemp',w.mean.toFixed(1)+'°C')
  if(!$('timeMenu').hidden)set('simtime',time(w.time))
  set('clock',time(w.time));set('count',w.count.toLocaleString('en-US'));set('lit',w.lit.toLocaleString('en-US'))
  set('temp',w.mean.toFixed(1));set('meanSpeed',w.wind.toFixed(2))
  if(state.experiment)lab.update()
  if(key)info()
  for(const {b,k,label} of picker.pins){
   const status=statusOf(k,w)
   if(key==='objects')set('state-'+k,status)
   const s=b.querySelector('small')
   if(s.textContent!==status){s.textContent=status;b.setAttribute('aria-label',label+'，'+status)}
   if(k==='Chair')b.classList.toggle('occupied',!!w.seated&&state.layers.heat)
   b.classList.toggle('on',!!({Fan:w.fan,Window:w.window,Radiator:w.heat,Lamp:w.lamp,Curtains:!w.curtain,Chair:w.seated})[k])
  }
 }
 function place(pose=state.w){
  if(key==='tune')set('scaleValue',Math.round(100*state.displayScale)+'%')
  if(key==='Fan')editor.querySelector('.swingRail b').style.left=(50+pose.yaw/1.2)+'%'
  // The marker and focus target ride on the displayed head. The readout
  // and history above still use the solved position at the last full tick.
  if(probe&&mobileStation(probe.name))probe.pos.set(...coordinates(pose,probe.name))
  picker.place(lab.marker||probe?.pos,probe?probeLabel:null,pose.pose)
 }
 function show(name,html){
  menus.close()
  modal.innerHTML=head(name,'dialogTitle')+html
  modal.querySelector('.close').onclick=()=>modal.close()
  modal.showModal();modal.scrollTop=0
 }
 function immersive(on){
  menus.close();immersed=on;css('immersive',on);$('exit').hidden=!on
  if(on)document.documentElement.requestFullscreen?.().catch(()=>{})
  else if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
  viewChanged();api.invalidate()
 }
 function keys(e){
  if(e.key==='Tab')css('keyboard',true)
  if(state.busy||modal.open||e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return
  if(e.key==='Escape'){
   if(immersed)immersive(false)
   else if(mode!=='explore')explore()
   else if(body.classList.contains('picking'))picking(false)
   else if(key)close(true)
   else dismiss()
   return
  }
  if(e.target.tagName==='INPUT'&&e.code!=='Space')return
  if(e.code==='KeyF'&&!e.repeat)immersive(!immersed)
  if(!immersed&&e.key==='?'&&!e.repeat)$('help').click()
  if(mode==='models')return
  if(e.code==='Space'&&!(body.classList.contains('keyboard')&&e.target.tagName==='BUTTON')){
   e.preventDefault();if(!e.repeat)$('play').click()
  }
  if(e.code==='KeyP'&&!e.repeat&&mode==='explore'&&!immersed)$('probeShortcut').click()
  if(e.code==='Period'){$('step').click();return}
  if(e.repeat)return
  if(/^[1-5]$/.test(e.key))api.shot(Number(e.key)-1,false)
  const button={KeyD:'dust',KeyW:'wind',KeyT:'heat',KeyH:'hotspots'}[e.code]
  if(button&&!(button==='hotspots'&&mode==='labs'))$(button).click()
 }
 function init(){
  const resize=new ResizeObserver(()=>{if(mode!=='models')viewChanged()})
  for(const el of [editor,task])resize.observe(el)
  const dismissGuide=()=>{$('guide').hidden=true}
  if(location.hash)dismissGuide()
  else{
   document.addEventListener('pointerdown',dismissGuide,{once:true})
   document.addEventListener('keydown',dismissGuide,{once:true})
   setTimeout(dismissGuide,5700)
  }
  $('explore').onclick=explore
  $('probeShortcut').onclick=()=>key==='probe'?close(true):open('probe')
  $('allHeat').onclick=$('readSources').onclick=()=>open('sources')
  $('mobileTime').addEventListener('click',()=>set('simtime',time(state.w.time)))
  $('timeButton').addEventListener('click',()=>set('simtime',time(state.w.time)))
  $('models').onclick=()=>{
   if(mode==='models')return explore()
   explore();mode='models';api.toggleGallery(true);panel()
   if(body.classList.contains('keyboard'))$('closeModel').focus()
  }
  $('labs').onclick=lab.menu
  $('help').onclick=()=>{
   show('原理与操作',help)
   $('exportRoom').onclick=()=>api.save()
  }
  modal.addEventListener('click',e=>{
   if(e.target!==modal)return
   const r=modal.getBoundingClientRect()
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()
  })
  for(const k of ['tune','objects','follow'])$(k).setAttribute('aria-controls','editor')
  $('legend').onclick=e=>{
   if(e.target.closest('#dustTrack'))return select()
   const b=e.target.closest('[data-adjust]')
   if(b)open(b.dataset.adjust)
  }
  $('objects').onclick=()=>open('objects')
  $('hotspots').onclick=()=>{
   state.showPins=key==='follow'||key==='probe'||!state.showPins
   if(key==='follow'||key==='probe')close()
   panel();legend();api.invalidate()
  }
  $('play').onclick=()=>{state.paused=!state.paused;sync()}
  $('step').onclick=()=>{state.paused=true;api.advance();sync()}
  $('reset').onclick=reset
  for(const k in state.layers)$(k).onclick=e=>{
   layer(k,!state.layers[k],e.detail!==0)
   if(k==='dust'&&key==='follow')close()
   if(!$('note').hidden&&$('note').lastElementChild.textContent!=='撤销')dismiss()
   sync()
  }
  for(const b of $('rates').children)b.onclick=()=>{state.rate=parseFloat(b.textContent);sync()}

  $('follow').onclick=()=>state.tracked?close():select()
  $('tune').onclick=stylePanel
  $('full').onclick=()=>immersive(true);$('exit').onclick=()=>immersive(false)
  document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&immersed)immersive(false)})
  document.addEventListener('keydown',keys)
  document.addEventListener('pointerdown',()=>css('keyboard',false))
  sync()
 }
 return {get probe(){return probe},init,example,startLab:lab.begin,place,explore,onStep:lab.onStep,update,viewChanged,note,sync}
}
