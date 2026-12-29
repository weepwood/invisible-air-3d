import {fanClip} from './fan-clip.js'
import {interchange} from './export-model.js'
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {$,icon} from './icons.js'
export const galleryList={Fan:'落地风扇',Desk:'书桌',Chair:'木椅',Lamp:'黄铜台灯',Coffee:'咖啡杯',Radiator:'暖气片',Window:'木窗',Curtains:'窗帘',Bookcase:'书架',Carpet:'地毯'}
export function download(url,name){
 const a=document.createElement('a');a.href=url;a.download=name;a.click()
}
export function gallery(scene,renderer,room,exit,invalidate){
 let current,kind,size,view=0,mixer=null,playing=false
 const ref=room.root.clone(),catalog=$('catalog')
 ref.traverse(o=>{if(o.name==='Pleated velvet')o.geometry=o.geometry.clone()})
 const camera=new T.OrthographicCamera(-1,1,1,-1,.001,80)
 const controls=new OrbitControls(camera,renderer.domElement);controls.enabled=false;controls.enablePan=false;controls.minZoom=.45;controls.maxZoom=7
 const vectors=[[.57,.34,1],[0,0,1],[1,0,0],[0,1,.000001]]
 function resize(){
  if(!current)return
  const portrait=innerWidth<innerHeight&&innerWidth<=735
  const width=innerWidth,height=innerHeight
  const top=document.querySelector('header').offsetHeight
  const bottom=portrait?catalog.offsetTop:height
  const columns=portrait?width:Math.max(65,catalog.offsetLeft)
  const unit=portrait?Math.min(width*.87,(bottom-top)*.86):
   width<900?Math.min((height-top)*.78,columns*.81):Math.min(height*.69,(width-300)*.78)
  const scale=size/Math.max(1,unit)
  const shiftX=portrait?0:width<900?(width-columns)/2:Math.min(115,width*.15)
  const shiftY=portrait?(height-bottom-top)/2:width<900?-top/2:0
  camera.left=(-width/2+shiftX)*scale;camera.right=(width/2+shiftX)*scale
  camera.top=(height/2-shiftY)*scale;camera.bottom=(-height/2-shiftY)*scale
  camera.updateProjectionMatrix();invalidate()
 }
 function indicate(b,pressed){
  b.classList.toggle('active',pressed)
  b.setAttribute('aria-pressed',pressed)
 }
 function stop(){
  if(!mixer)return
  mixer.stopAllAction();mixer.uncacheRoot(current)
  mixer=null;playing=false
  if($('playModel')){
   indicate($('playModel'),false)
   $('playModel').innerHTML=icon('sweep')+'摇头演示'
  }
 }
 function sample(dt){
  if(!playing||!mixer)return false
  mixer.update(dt)
  return true
 }
 function pose(i){
  stop()
  view=i;camera.zoom=1;camera.position.set(...vectors[i]).normalize().multiplyScalar(9)
  camera.lookAt(0,0,0);controls.update();resize()
  for(const [j,b] of [...$('poses').children].entries())indicate(b,j===view)
 }
 controls.addEventListener('change',invalidate)
 controls.addEventListener('start',()=>{if(current)for(const b of $('poses').children)indicate(b,false)})
 function show(key='Fan'){
   stop()
   if(current)scene.remove(current)
   kind=key;current=ref.children.find(g=>g.name===key).clone();current.position.set(0,0,0);current.rotation.set(0,0,0)
   const bounds=new T.Box3().setFromObject(current,true),dim=bounds.getSize(new T.Vector3())
   current.position.copy(bounds.getCenter(new T.Vector3())).negate()
   size=Math.max(...dim.toArray())*1.07
   scene.add(current);controls.enabled=true
   let tris=0;current.traverse(o=>{if(o.isMesh)tris+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3})
   catalog.hidden=false
   catalog.innerHTML='<div class="eyebrow">OBJECT　'+String(Object.keys(galleryList).indexOf(key)+1).padStart(2,'0')+'</div><h2>'+galleryList[key]+'<button id="closeModel" aria-label="返回书房">'+icon('close')+'</button></h2><div class="line">宽 × 高 × 深（厘米）</div><b>'+dim.toArray().map(d=>(d*100).toFixed(1)).join(' × ')+'</b><p>'+tris.toLocaleString()+' 个三角面 · 拖动旋转，滚轮缩放</p><div class="flex" id="poses" role="group" aria-label="模型朝向">'+['轴测','正视','侧视','俯视'].map(t=>'<button>'+t+'</button>').join('')+'</div><div class="flex" id="choices" role="group" aria-label="选择模型">'+Object.entries(galleryList).map(([k,t])=>'<button data-m="'+k+'" class="'+(key===k?'active':'')+'">'+t+'</button>').join('')+'</div><button class="primary" id="download">导出当前模型 · GLB</button>'
   if(key==='Fan'){
    const button=document.createElement('button')
    button.id='playModel'
    button.innerHTML=icon('sweep')+'摇头演示'
    button.title='十秒循环，切换视图将复位。导出的风扇包含摇头动画。'
    indicate(button,false)
    $('poses').after(button)
    button.onclick=()=>{
     if(!mixer){
      mixer=new T.AnimationMixer(current)
      mixer.clipAction(fanClip(current)).play()
     }
     playing=!playing
     button.innerHTML=playing?icon('pause')+'暂停演示':icon('play')+'继续演示'
     indicate(button,playing);invalidate()
    }
   }
   $('closeModel').onclick=exit
   for(const b of $('choices').children){
    indicate(b,b.dataset.m===key)
    b.onclick=e=>{
     show(b.dataset.m)
     if(!e.detail)$('choices').querySelector('.active').focus()
    }
   }
   for(const [j,b] of [...$('poses').children].entries())b.onclick=()=>pose(j)
   $('download').onclick=()=>save(kind)
   pose(0)
 }
 function close(){
   stop()
   if(current)scene.remove(current)
   controls.enabled=false;current=null;catalog.hidden=true
 }
 async function save(name='Room'){
  const original=name==='Room'?ref:ref.children.find(g=>g.name===name)
  const o=original.clone();o.position.set(0,0,0);o.rotation.set(0,0,0)
  interchange(o,room,name==='Room')
  const animations=name==='Fan'?[fanClip(o)]:[]
  const data=await new GLTFExporter().parseAsync(o,{binary:true,onlyVisible:false,animations})
  const url=URL.createObjectURL(new Blob([data],{type:'model/gltf-binary'}))
  download(url,name+'.glb');setTimeout(()=>URL.revokeObjectURL(url),10000)
 }
 return {resize,show,close,camera,save,pose,sample,stop,get playing(){return playing},get active(){return !!current}}
}
