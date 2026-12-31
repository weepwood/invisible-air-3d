// Imported before the scene and physics modules. Keep the baked model and
// chart sources identical to the ones used to produce the shipped lightmaps.
function provide(target,name,value){
 if(typeof target[name]!=='function')Object.defineProperty(target,name,{value,writable:true,configurable:true})
}
provide(Array.prototype,'findLast',function(test,context){
 if(typeof test!=='function')throw new TypeError('Expected a predicate')
 for(let i=this.length-1;i>=0;i--){
  const value=this[i]
  if(test.call(context,value,i,this))return value
 }
})
// Measurements and thermal state use this during module evaluation.
provide(Object,'fromEntries',function(entries){
 const result={}
 for(const [key,value] of entries)Object.defineProperty(result,key,{value,enumerable:true,writable:true,configurable:true})
 return result
})
if(typeof HTMLImageElement!=='undefined')provide(HTMLImageElement.prototype,'decode',function(){
 // The model assigns src before calling decode. A cached or broken image
 // may already be complete by the time we get here.
 return new Promise((resolve,reject)=>{
  const done=()=>{
   this.removeEventListener('load',done)
   this.removeEventListener('error',done)
   if(this.naturalWidth)resolve()
   else reject(new Error('Image load failed'))
  }
  if(this.complete)done()
  else{
   this.addEventListener('load',done)
   this.addEventListener('error',done)
  }
 })
})
if(typeof window!=='undefined')provide(window,'matchMedia',()=>({matches:false}))

export function watchMotion(query,change){
 if(typeof query.addEventListener==='function')query.addEventListener('change',change)
 else if(typeof query.addListener==='function')query.addListener(change)
}
export function watchPanels(panels,change){
 if(typeof ResizeObserver==='function'){
  const observer=new ResizeObserver(change)
  for(const panel of panels)observer.observe(panel)
 }else{
  // Window resize, panel open/close and folding already reframe the camera.
  // Native details toggles don't bubble, so observe them during capture.
  for(const panel of panels)panel.addEventListener('toggle',change,true)
 }
}

export function startupFailure(load,stage,error){
 let hint='请更新浏览器后重试，或重新下载完整的离线文件。'
 if(stage==='graphics')hint='无法创建 WebGL 2 画面。请检查硬件加速设置，或换用支持 WebGL 2 的浏览器。'
 else if(/^Lightmap (overflow|layout mismatch)/.test(error?.message))hint='书房布局与光照贴图不匹配。请重新下载同一版本的完整文件。'
 else if(stage==='assets')hint='未能准备书房模型、贴图或环境光。请检查文件是否完整，并使用支持 WebP 的浏览器。'
 load.hidden=false
 load.querySelector('span').textContent='书房未能启动'
 load.querySelector('small').textContent=hint
 const retry=load.querySelector('button')
 retry.hidden=false
 retry.onclick=()=>location.reload()
}
