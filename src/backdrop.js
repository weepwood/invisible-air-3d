import * as T from 'three'

// Static shots retain the last opaque depth buffer and the pre-particle colour
// on the GPU. All foreground effects use depth testing without depth writes.
// Never read pixels back into JS. The cache is dropped on camera, projection,
// scene or lighting changes, including every step of a curtain animation.
export function retainedRoom(renderer,scene,camera,fx){
 const canvas=renderer.domElement
 const material=new T.ShaderMaterial({
  uniforms:{plate:{value:null}},depthTest:false,depthWrite:false,toneMapped:false,
  vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:'varying vec2 st;uniform sampler2D plate;void main(){gl_FragColor=texture2D(plate,st);}'
 })
 const copy=new T.Mesh(new T.PlaneGeometry(2,2),material)
 copy.frustumCulled=false
 const screen=new T.OrthographicCamera(-1,1,1,-1,0,2)
 const lastView=new T.Matrix4(),lastProjection=new T.Matrix4()
 let plate=null,valid=false,previousLamp=null,previousSun=null
 const stats={saved:0,captured:0,dynamic:0}
 function invalidate(){valid=false}
 canvas.addEventListener('webglcontextrestored',invalidate)
 function draw(canKeep,sun,lamp,renderRoom){
  if(!canKeep){valid=false;stats.dynamic++;renderRoom();return}
  const {width,height}=canvas
  if(!plate||plate.image.width!==width||plate.image.height!==height){
   plate?.dispose()
   plate=new T.FramebufferTexture(width,height)
   plate.minFilter=plate.magFilter=T.NearestFilter
   material.uniforms.plate.value=plate;valid=false
  }
  const same=valid&&previousLamp===lamp&&previousSun===sun&&
    lastView.equals(camera.matrixWorld)&&lastProjection.equals(camera.projectionMatrix)
  if(!same){
   fx.root.visible=false
   try{renderRoom()}finally{fx.root.visible=true}
   renderer.copyFramebufferToTexture(plate)
   previousLamp=lamp;previousSun=sun;valid=true
   lastView.copy(camera.matrixWorld);lastProjection.copy(camera.projectionMatrix)
   stats.captured++
  }
  const clear=renderer.autoClear
  renderer.autoClear=false
  try{
   if(same){renderer.render(copy,screen);stats.saved++}
   renderer.render(fx.root,camera)
  }finally{renderer.autoClear=clear}
 }
 return {draw,stats,invalidate}
}
