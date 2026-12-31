// Run in its own Node process, without WebGL, Three.js or a bundled page.
import assert from 'node:assert/strict'
import {nativeKey} from './src/keyboard.js'

const originalFind=Array.prototype.findLast,originalEntries=Object.fromEntries
const {watchMotion,watchPanels,startupFailure}=await import('./src/compat.js')
if(originalFind)assert.equal(Array.prototype.findLast,originalFind)
if(originalEntries)assert.equal(Object.fromEntries,originalEntries)

// Simulate the missing APIs before module evaluation, including the imports
// that create measurement locations and thermal reservoirs at startup.
globalThis.window={}
globalThis.HTMLImageElement=class extends EventTarget{
 complete=false
 naturalWidth=0
}
delete Array.prototype.findLast
delete Array.prototype.at
delete Object.fromEntries
await import('./src/compat.js?legacy')
const rows=[{w:2},{w:4},{w:8}]
assert.equal(rows.findLast(row=>row.w+3<=8),rows[1])
assert.equal(rows.findLast(row=>row.w>8),undefined)
assert(!Object.keys(Array.prototype).includes('findLast'))
assert.equal(Object.fromEntries([['__proto__',123]]).__proto__,123)
const {World}=await import('./src/physics.js')
const w=new World()
w.advance()
assert.equal(w.tick,1)
assert.equal(window.matchMedia('(prefers-reduced-motion:reduce)').matches,false)
let changes=0
const change=()=>changes++
watchMotion({},change)
watchMotion({addListener:fn=>fn()},change)
watchMotion({addEventListener(key,fn){assert.equal(key,'change');fn()},addListener:()=>assert.fail()},change)
assert.equal(changes,2)

const panel=new EventTarget()
watchPanels([panel],change)
panel.dispatchEvent(new Event('toggle'))
assert.equal(changes,3)
const watched=[]
globalThis.ResizeObserver=class{
 constructor(callback){assert.equal(callback,change)}
 observe(el){watched.push(el)}
}
watchPanels([panel,new EventTarget()],change)
assert.equal(watched.length,2)
assert.equal(watched[0],panel)

const cached=new HTMLImageElement()
cached.complete=true;cached.naturalWidth=64
await cached.decode()
cached.naturalWidth=0
await assert.rejects(cached.decode(),/Image load failed/)
for(const ok of [true,false]){
 const image=new HTMLImageElement()
 const result=image.decode()
 image.naturalWidth=ok?64:0
 image.dispatchEvent(new Event(ok?'load':'error'))
 if(ok)await result
 else await assert.rejects(result,/Image load failed/)
}
console.log('PASS missing runtime APIs, world initialization, panel and motion listeners, cached and pending images')

// Exercise the actual plot and the marker for the most recent sample.
const dot={},plot={dataset:{},querySelector:selector=>({setAttribute(k,v){if(selector==='circle')dot[k]=v}})}
globalThis.document={querySelectorAll:()=>[],getElementById:id=>id==='trend'?plot:{insertAdjacentHTML(){}}}
const {drawChart}=await import('./src/trend.js')
drawChart({count:2,last:1,temp:[21,23]},'temp')
assert.equal(dot.cy,'3.00')

let reloads=0
globalThis.location={reload:()=>reloads++}
for(const [stage,message,expected] of [
 ['graphics','context',/WebGL 2/],['assets','decode',/WebP/],
 ['assets','Lightmap overflow 2700 x 90',/布局/],['scene','Lightmap layout mismatch.',/布局/],
 ['scene','unexpected',/更新浏览器/]
]){
 const nodes={span:{},small:{},button:{hidden:true}}
 const load={hidden:true,querySelector:k=>nodes[k]}
 startupFailure(load,stage,new Error(message))
 assert.equal(load.hidden,false)
 assert.match(nodes.span.textContent,/未能/)
 assert.match(nodes.small.textContent,expected)
 assert.equal(nodes.button.hidden,false)
 nodes.button.onclick()
}
assert.equal(reloads,5)
console.log('PASS chart without Array.at, distinct startup messages and retry')

const key=(tagName,extra={})=>nativeKey({target:{tagName},key:' ',code:'Space',...extra})
for(const tag of ['BUTTON','SUMMARY','A','INPUT','SELECT','TEXTAREA'])assert(key(tag),tag)
for(const code of ['Period','KeyF','KeyP','Digit3','KeyW','ArrowRight','Home','End']){
 assert(key('INPUT',{code,key:''}))
 assert(!key('BODY',{code,key:''}))
}
for(const flag of ['defaultPrevented','isComposing','ctrlKey','altKey','metaKey','shiftKey'])assert(key('BODY',{[flag]:true}))
assert(key('DIV',{target:{isContentEditable:true}}))
assert(key('BODY',{keyCode:229}))
assert(!key('BODY'))
assert(!key('CANVAS'))
assert(!key('BUTTON',{key:'?',code:'Slash',shiftKey:true}))
assert(!key('INPUT',{target:{tagName:'INPUT',type:'range'},key:'Escape',code:'Escape'}))
console.log('PASS native controls, composition, modifiers, scene Space and help shortcut')
