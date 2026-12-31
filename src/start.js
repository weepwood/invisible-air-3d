import {watchMotion,startupFailure} from './compat.js'
import {playbackSurface} from './playback.js'
import {indexRigid} from './indices.js'
import {retainedRoom} from './backdrop.js'
import {shadowCasters} from './shadows.js'
import {displayPixelRatio} from './resolution.js'
import {presentation} from './presentation.js'
import {curtainMotion} from './cloth.js'
import {rad} from './fan.js'
import {travel} from './thermal.js'
import {framing} from './framing.js'
import {lens} from './lens.js'
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {createRoom} from './model.js'
import {environment,light} from './lighting.js'
import {loadLightingMaps} from './transport.js'
import {World,step} from './physics.js'
import {effects,natural} from './effects.js'
import {gallery,download} from './gallery.js'
import {$,icon} from './icons.js'
import {interface3D} from './ui.js'
const V=(...a)=>new T.Vector3(...a)
const shots=[
 ['全景','home',[1.61,3.05,9.18],[-.17,1.072,0]],
 ['室内','view',[.61,1.328,4.36],[-.639,1.01,-.77]],
 ['桌面','cup',[-.27,1.67,.632],[.13,1.02,-1.28]],
 ['风扇','fan',[.81,1.28,1.71],[-1.115,.724,-.04]],
 ['窗边','casement',[.62,1.874,.68],[-2.28,1.66,-.307]]
]
const details={
 Cross:[[-.456,1.826,3.76],[.364,1.135,-.672]],
 Coffee:[[.126,1.326,.204],[-.391,1.037,-1.104]],
 Lamp:[[.092,1.69,.714],[.692,1.397,-1.33]],
 Carpet:[[.616,1.104,2.751],[.12,.202,.896]],
 Fan:[[.452,1.317,1.59],[-1.082,1.014,-.035]],
 Window:[[-.031,1.865,.323],[-2.334,1.669,-.328]],
 Curtains:[[-.464,1.628,1.647],[-2.17,1.362,.748]],
 Chair:[[1.521,1.572,2.656],[.727,.991,-.358]],
 Radiator:[[-.519,.93,-.176],[-2.247,.552,-.299]]
}
let stage='graphics'
async function boot(){
 $('load').querySelector('small').textContent='正在载入书房与光线…'
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true,powerPreference:'high-performance'})
 stage='scene'
 const develop=lens(renderer)
 renderer.info.autoReset=false
 const canvas=renderer.domElement
 $('stage').append(canvas);canvas.setAttribute('aria-label','三维书房，拖动旋转，双指缩放')
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,1,.025,90)
 // Decode the room textures and baked maps together. While they decode,
 // initialize the lighting environment, which has no dependency on either.
 stage='assets'
 const [room,maps]=await Promise.all([
  createRoom().then(room=>{indexRigid(room);return room}),
  Promise.resolve().then(loadLightingMaps),
  Promise.resolve().then(()=>environment(scene,renderer))
 ])
 stage='scene'
 scene.add(room.root)
 const adjust=light(scene,renderer,room,maps),fx=effects(scene,room.sash)
 const backdrop=retainedRoom(renderer,scene,camera,fx)
 shadowCasters(renderer,scene,room)
 const orbit=new OrbitControls(camera,canvas)
 orbit.maxPolarAngle=1.51;orbit.minPolarAngle=.062;orbit.enablePan=false;orbit.zoomSpeed=.91
 const preference=matchMedia('(prefers-reduced-motion:reduce)')
 let reduced=preference.matches
 const timeline=presentation(),cloth=curtainMotion(room.drapes)
 const motion=playbackSurface(renderer,scene,camera,room)
 motion.compile(!reduced)
 const state={autoScale:true,displayScale:1,busy:false,w:new World(),look:{...natural},view:0,layers:{dust:true,wind:false,heat:false},paused:reduced,rate:1,experiment:null,tracked:null,showPins:true}
 const landing=location.hash.match(/^#view-([0-4])(-lamp)?$/)
 if(landing?.[2]){state.w.curtain=0;state.w.measure()}
 const mainView=()=>+(innerWidth/innerHeight>=.34&&innerWidth/innerHeight<2.18)
 let navigating=false,lastGesture=-Infinity
 let last=null,balance=0,sun=state.w.curtain,opening=0,shot=landing?Number(landing[1]):mainView(),tween,active=false,dirty=true
 // Keep at most one pending callback. A settled still, hidden tab, open
 // dialog or static model can sleep until something actually changes.
 let started=false,pending=null,contextLost=false
 function wake(){
  if(started&&!contextLost&&pending===null&&!document.hidden)pending=requestAnimationFrame(frame)
 }
 function invalidate(){dirty=true;wake()}
 cloth.draw(1) // The gallery and GLB retain the stationary, open panels.
 const gallery3=gallery(scene,renderer,room,()=>ui.explore(),updateShadow)
 function updateShadow(){backdrop.invalidate();renderer.shadowMap.needsUpdate=true;invalidate()}
 function toggleGallery(on){
  active=on;room.root.visible=fx.root.visible=orbit.enabled=!on
  timeline.reset()
  if(on)gallery3.show()
  else gallery3.close()
  adjust(sun,!on,state.w.lamp);updateShadow()
 }

 function advance(){
  timeline.before(state.w)
  state.w.advance()
  timeline.after(state.w)
  cloth.advance(state.w)
  fx.advance(state.w,state.layers,state.tracked)
  ui.onStep();invalidate()
 }
 const composition=framing(camera,invalidate)
 function checkpoint(){
  const eye=camera.position.clone(),aim=orbit.target.clone()
  const fromWidth=innerWidth,fromHeight=innerHeight
  const illumination=sun,slide=opening
  const restore=fx.checkpoint(),restoreCloth=cloth.checkpoint()
  return ()=>{
   restore();restoreCloth()
   if(fromWidth===innerWidth&&fromHeight===innerHeight){
    camera.position.copy(eye);orbit.target.copy(aim)
    orbit.update();camera.updateMatrixWorld()
   }
   sun=illumination;opening=slide;objects(state.w,0);updateShadow()
   ui.viewChanged()
  }
 }
 const ui=interface3D(state,{room,mainView,checkpoint,reframe:composition.schedule,toggleGallery,camera,canvas,fx,advance,focus,shot:setShot,save:gallery3.save,settle(){
   timeline.reset();balance=0;sun=state.w.curtain;opening=state.w.window*.01
   objects(state.w,0);updateShadow()
 },reset(){
  timeline.reset();balance=0;fx.clear();cloth.reset();updateShadow()
 },invalidate})
 const views=$('views')
 shots.forEach(([label,key],i)=>{
  const b=document.createElement('button');b.innerHTML=icon(key)+'<span>'+label+'</span>';b.title=label+'　'+(i+1);b.setAttribute('aria-label',label);b.setAttribute('aria-keyshortcuts',i+1)
  b.onclick=e=>setShot(i,e.detail!==0);views.append(b)
 })
 function setShot(i,animate=true,detail=null){
  state.detail=detail
  $('currentView').textContent=shots[i][0]
  $('viewButton').setAttribute('aria-label','切换视角，当前'+shots[i][0])
  shot=state.view=i;document.body.classList.toggle('near',i!==0)
  document.body.dataset.view=i
  const [, ,a,b]=shots[i],eye=V(...a),aim=V(...b)
  const aspect=camera.aspect
  if(detail){
   const [from,to]=details[detail]
   aim.set(...to);eye.set(...from)
   if(detail==='Cross'&&aspect<1.26){
    aim.x=aspect<.85?-.213:.483
    if(aspect>=.85)eye.sub(aim).multiplyScalar(1.33/aspect).add(aim)
   }
   if(aspect<.85){
    const scale=detail==='Cross'?Math.max(1.28,.968/aspect):detail==='Coffee'?1.25:detail==='Carpet'?1.18:1.31
    eye.sub(aim).multiplyScalar(scale).add(aim)
   }
  }else if(i===0){
   const factor=Math.max(1.08,(aspect<.91?1.165:1.51)/aspect,innerHeight<590&&aspect>1?.99:1)
   eye.sub(aim).multiplyScalar(factor).add(aim)
  }else if(i===1&&aspect<1.29){
   // Keep both the fan and lamp on screen. A portrait view looks down
   // the length of the desk, avoiding a distant, letterboxed room.
   const tablet=1-T.MathUtils.smoothstep(aspect,.67,1.29)
   const phone=1-T.MathUtils.smoothstep(aspect,.54,.77)
   aim.lerp(V(-.42,1.047,-.588),tablet).lerp(V(-.33,1.06,-.68),phone)
   eye.lerp(V(1.08,1.64,6.78),tablet).lerp(V(-3.56,1.761,5.12),phone)
   if(aspect<.46)eye.sub(aim).multiplyScalar(.46/aspect).add(aim)
  }else if(i===2&&aspect<1.25){
   const scale=Math.min(2.98,1.25/aspect)
   eye.sub(aim).multiplyScalar(scale).add(aim)
  }else if(aspect<1){
   eye.sub(aim).multiplyScalar(Math.min(i===4?1.29:1.85,1/aspect)).add(aim)
  }
  orbit.minDistance=.38;orbit.maxDistance=i===4?4.44:Math.max(17,eye.distanceTo(aim)*1.65)
  orbit.minAzimuthAngle=i===0?-.43:i===1&&aspect<.75?-.8:-.72;orbit.maxAzimuthAngle=i===0?.62:i===4?1.65:.86
  for(const [j,btn] of [...views.children].entries()){
   btn.classList.toggle('active',i===j);btn.setAttribute('aria-pressed',i===j)
  }
  reposition(eye,aim,animate)
  if(!tween){camera.updateMatrixWorld();ui.viewChanged()}
 }
 function focus(point,animate){
  state.detail=null
  const aim=V(point.x,point.y,point.z)
  const delta=camera.position.clone().sub(orbit.target).normalize()
  if(aim.y<.38){delta.y=Math.max(.48,delta.y);delta.normalize()}
  const eye=aim.clone().addScaledVector(delta,Math.min(2.25,Math.max(1.25,camera.position.distanceTo(orbit.target)*.63)))
  orbit.maxDistance=18
  reposition(eye,aim,animate)
  if(!tween){camera.updateMatrixWorld();ui.viewChanged()}
 }
 function reposition(eye,aim,animate){
  if(animate&&!reduced)tween={eye,aim,from:camera.position.clone(),to:orbit.target.clone(),started:performance.now()}
  else{tween=null;camera.position.copy(eye);orbit.target.copy(aim);orbit.update()}
  invalidate()
 }
 let priorWidth=0,priorHeight=0
 function resize(){
  backdrop.invalidate()
  renderer.setDrawingBufferSize(innerWidth,innerHeight,displayPixelRatio(innerWidth,devicePixelRatio))
  canvas.style.width=innerWidth+'px';canvas.style.height=innerHeight+'px'
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
  const smallChange=Math.abs(innerWidth-priorWidth)<48&&Math.abs(innerHeight-priorHeight)<190
  if(!smallChange)setShot(shot,false,state.detail)
  else ui.viewChanged()
  priorWidth=innerWidth;priorHeight=innerHeight
  gallery3.resize();invalidate()
 }
 orbit.addEventListener('start',()=>{tween=null;navigating=true})
 orbit.addEventListener('end',()=>{
  navigating=false
  if(state.paused&&motion.stats.program==='live')invalidate()
 })
 orbit.addEventListener('change',()=>{
  if(navigating)lastGesture=performance.now()
  invalidate()
 })
 window.addEventListener('resize',resize)
 watchMotion(preference,ev=>{
  reduced=ev.matches
  if(reduced){
   fx.fades.finish();gallery3.stop();invalidate()
   if(tween){reposition(tween.eye,tween.aim,false);camera.updateMatrixWorld();ui.viewChanged()}
   state.paused=true;ui.sync()
  }
 })
 resize()
 function objects(w,elapsed,pose=w,mix=1){
  const oldSun=sun,oldWindow=opening
  const advance=(x,to)=>reduced?to:x+T.MathUtils.clamp(to-x,-elapsed*1.75,elapsed*1.75)
  sun=advance(sun,w.curtain);opening=advance(opening,w.window*.01)
  // Invalidate depth only when a caster actually changes. Power and other
  // control updates often change lighting or state without moving a mesh.
  const {swivel,tilt,spin}=room.rotor
  const changed=oldSun!==sun||oldWindow!==opening||
   swivel.rotation.y!==pose.yaw*rad||tilt.rotation.x!==-pose.angle*rad||spin.rotation.z!==-pose.phase
  room.sash.position.y=1.32+opening*travel
  swivel.rotation.y=pose.yaw*rad;tilt.rotation.x=-pose.angle*rad;spin.rotation.z=-pose.phase
  if(cloth.draw(sun,mix)||changed)updateShadow()
  if(!active)adjust(sun,true,w.lamp)
 }
 let reframing=false
 function roomDraw(){
  renderer.render(scene,camera)
 }
 function render(stillImage=false,pose=null,mix=1){
   if(contextLost)return
   if(!active){
    // Public renders, captures and single steps always use an exact state.
    if(!pose){pose=state.w;objects(state.w,0)}
    camera.updateMatrixWorld()
    reframing=composition.apply(performance.now())
    fx.draw(state,sun,canvas.width,canvas.height,performance.now(),mix)
    room.colorHeat(pose,fx.fades.alpha.heat.value*state.look.heat/100)
    ui.place(pose)
   }
   if(active){renderer.info.reset();backdrop.invalidate();renderer.render(scene,gallery3.camera)}
   else{
    const w=state.w
    const still=!w.speed&&!opening&&!w.heat&&!w.aim&&!tween&&!reframing&&!fx.fades.alpha.heat.value&&
     sun===w.curtain&&!navigating&&performance.now()-lastGesture>100
    const live=!stillImage&&state.autoScale&&(!state.paused||tween||reframing||navigating||
      sun!==w.curtain||opening!==w.window*.01||fx.fades.active)
    if(motion.prepare(live,mix))backdrop.invalidate()
    // Count just the displayed frame, including its depth and lens passes.
    renderer.info.reset()
    backdrop.draw(still,sun,w.lamp,roomDraw)
    develop(sun,shot!==0)
   }
 }
 const snapshot=()=>{
   // Stay on the captured pose until the next solved step, avoiding
   // a one-frame backwards movement on the first refresh after a PNG.
   timeline.reset()
   render(true)
   const c=document.createElement('canvas');c.width=canvas.width;c.height=canvas.height
   const g=c.getContext('2d'),grad=g.createRadialGradient(c.width*.5,c.height*.66,0,c.width*.5,c.height*.66,c.width*.64)
   grad.addColorStop(0,'#223a38');grad.addColorStop(1,'#080f12');g.fillStyle=grad;g.fillRect(0,0,c.width,c.height)
   g.drawImage(canvas,0,0)
   c.toBlob(blob=>{
    if(!blob){ui.note('保存失败，请重试');return}
    const url=URL.createObjectURL(blob)
    download(url,'Invisible-Air-3D.png')
    setTimeout(()=>URL.revokeObjectURL(url),10000)
    ui.note('已生成无界面截图')
   })
 }
 $('snap').onclick=snapshot
 
 function frame(now){

   const dt=last===null?0:T.MathUtils.clamp((now-last)/1000,0,.17);last=now
   if(!document.hidden&&!state.busy){
    if(!active){
     if(tween){
      const t=T.MathUtils.clamp((now-tween.started)/540,0,1),p=t*t*(3-2*t)
      orbit.target.lerpVectors(tween.to,tween.aim,p);camera.position.lerpVectors(tween.from,tween.eye,p)
      camera.lookAt(orbit.target);dirty=true;if(t===1)orbit.update()
      if(t===1){tween=null;camera.updateMatrixWorld();ui.viewChanged()}
     }
     if(!state.paused&&!$('modal').open){
      balance+=dt*state.rate
      while(balance>=step&&!state.paused){
       advance();balance-=step
      }
     }
     const w=state.w,playing=!state.paused&&!$('modal').open
     if(!playing)balance=0
     if(!playing||!state.autoScale)timeline.reset()
     // Only schedule intermediate frames when something visible can move.
     // Additional draws share all the buffers built on the last solver tick.
     const continuous=playing&&state.autoScale&&(
       cloth.moving||w.speed||w.aim||w.window||w.heat||state.layers.heat||state.layers.wind||
       state.layers.dust||state.tracked||state.look.steam&&w.cup>34)
     const mix=continuous?timeline.blend(w,balance):1
     const moving=mix!==1&&dt>0
     if(dirty||moving||sun!==w.curtain||opening!==w.window*.01){
      const pose=timeline.sampleAt(w,mix)
      objects(w,dt,pose,mix)
      if(dirty||moving){
       ui.update(now);render(false,pose,mix);dirty=reframing||fx.fades.active
      }
     }
    }else if(dirty||!$('modal').open&&gallery3.sample(dt)){render();dirty=false}
   }
   pending=null
   const playing=!$('modal').open&&(active?gallery3.playing:!state.paused)
   const moving=!active&&(tween||sun!==state.w.curtain||opening!==state.w.window*.01)
   if(!document.hidden&&!state.busy&&(dirty||moving||playing))wake()
   else last=null
 }
 $('modal').addEventListener('close',invalidate)
 function suspend(){
  if(pending!==null)cancelAnimationFrame(pending)
  last=pending=null;balance=0;timeline.reset()
 }
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden)suspend()
  else invalidate()
 })
 canvas.addEventListener('webglcontextlost',()=>{contextLost=true;suspend()})
 canvas.addEventListener('webglcontextrestored',()=>{
  // The prefiltered environment was generated on the GPU and has no
  // image source for Three to re-upload. Recreate it without resetting time.
  contextLost=false
  environment(scene,renderer)
  motion.restore();motion.compile(!state.paused&&state.autoScale)
  window.info=renderer.info.render
  updateShadow()
 })
 window.saveModel=gallery3.save
 window.info=renderer.info.render
 ui.init()
 async function arrive(initial=false){
  const demo=location.hash.match(/^#demo-(sun|fan|heat|rug|cup|sweep|lamp|seat|storage|combined)$/)
  const lesson=location.hash.match(/^#lab-([1-5])$/)
  if(!initial&&$('modal').open)$('modal').close()
  if(demo)await ui.example(demo[1],initial)
  else if(lesson)ui.startLab(Number(lesson[1])-1)
  else if(!initial){
   const view=location.hash.match(/^#view-([0-4])(-lamp)?$/)
   if(!view||state.busy)return
   ui.explore();state.w.curtain=view[2]?0:1;state.w.lamp=true
   setShot(Number(view[1]),false);ui.sync()
  }
 }
 await arrive(true)
 window.addEventListener('hashchange',()=>{if(!state.busy)arrive()})
 objects(state.w,0);updateShadow();render();$('load').hidden=true;window.ready=true
 window.air={motion,backdrop,camera,state,setShot,gallery3,render,renderer,room,fx,ui,advance}
 started=true;wake()
}
boot().catch(error=>{
 startupFailure($('load'),stage,error)
 console.error(error)
})
