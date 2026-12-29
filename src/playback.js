import {Vector4} from 'three'

// One drawing buffer, one native antialiasing configuration. Nothing in
// this path estimates a lower resolution or switches AA when the GPU is busy.
// The two programs evaluate the same contact-shadow kernel. Pre-link them
// while the page is loading so the first pause does not compile the room.
export function playbackSurface(renderer,scene,camera,room){
 const stats={mode:'native',ratio:1,samples:0,frames:0,interpolated:0,program:'fixed',warmupDraws:0}
 let warmed=false
 function compile(live){
  const gl=renderer.getContext()
  stats.samples=gl.getParameter(gl.SAMPLES)
  room.shadowMode(live?'live':'fixed')
  renderer.compile(room.root,camera,scene)
  room.shadowMode(live?'fixed':'live')
  renderer.compile(room.root,camera,scene)
 }
 function prime(live){
  // Some drivers defer pipeline creation until a draw. Touch the other
  // program with the actual materials and framebuffer while loading. This
  // pass isn't presented. The next normal frame always clears the viewport.
  const area=renderer.getScissor(new Vector4()),test=renderer.getScissorTest()
  room.shadowMode(live?'fixed':'live')
  renderer.setScissor(0,0,1,1);renderer.setScissorTest(true)
  // Leave pending depth work for the first full-sized draw. In particular,
  // context recovery must rebuild the depth map outside this scissor.
  const shadows=renderer.shadowMap,depth=shadows.needsUpdate
  const calls=renderer.info.render.calls
  shadows.needsUpdate=false
  try{
   renderer.render(scene,camera);warmed=true
   stats.warmupDraws=renderer.info.render.calls-calls
  }finally{
   shadows.needsUpdate=depth;renderer.setScissor(area);renderer.setScissorTest(test)
  }
 }
 function prepare(live,mix){
  if(!warmed)prime(live)
  stats.frames++
  if(mix<1)stats.interpolated++
  stats.program=live?'live':'fixed'
  return room.shadowMode(stats.program)
 }
 function restore(){warmed=false}
 return {stats,compile,prepare,restore}
}
