import * as T from 'three'

// Soft highlight diffusion in display space, after the antialiased 3D draw.
// The depth buffer, physical lighting and science layers are not fed back.
// Keep alpha on the open side, and never include the HTML controls in the pass.
const vertexShader=`
varying vec2 st;
void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`
const highPass=`
varying vec2 st;
uniform sampler2D source;
uniform vec2 d;
vec3 radiance(vec2 uv){
 vec3 c=texture2D(source,uv).rgb;
 float level=dot(c,vec3(.28,.63,.09));
 return c*smoothstep(.68,1.,level);
}
void main(){
 vec3 v=radiance(st+vec2(-d.x,-d.y))+radiance(st+vec2(d.x,-d.y));
 v+=radiance(st+vec2(-d.x,d.y))+radiance(st+d);
 gl_FragColor=vec4(v*.25,1.);
}`
const blur=`
varying vec2 st;
uniform sampler2D source;
uniform vec2 d;
void main(){
 vec3 b=texture2D(source,st).rgb*.16;
 b+=(texture2D(source,st+1.42*d).rgb+texture2D(source,st-1.42*d).rgb)*.212;
 b+=(texture2D(source,st+3.3*d).rgb+texture2D(source,st-3.3*d).rgb)*.139;
 b+=(texture2D(source,st+5.28*d).rgb+texture2D(source,st-5.28*d).rgb)*.069;
 gl_FragColor=vec4(b,1.);
}`
// In premultiplied colour, white is frame.a. Fade each channel's
// gain towards white without spreading light into transparent pixels.
const develop=`
varying vec2 st;
uniform sampler2D source;
uniform sampler2D halo;
uniform float daylight;
uniform float indoors;
void main(){
 vec4 frame=texture2D(source,st);
 vec3 glow=texture2D(halo,st).rgb;
 vec3 color=frame.rgb;
 float luma=dot(color,vec3(.275,.639,.086));
 float vignette=smoothstep(.076,.54,dot(st-.5,st-.5));
 vec3 low=vec3(.01,.012,.014)*(1.-smoothstep(.015,.51,luma));
 color=mix(vec3(luma),color,.931);
 vec3 headroom=max(vec3(frame.a)-color,vec3(0.));
 color+=(low+glow*vec3(.30,.22,.13))*headroom;
 color*=1.-vignette*mix(.065,.218,indoors);
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
 color+=grain*min(headroom,vec3(frame.a*(.008+.007*daylight)));
 gl_FragColor=vec4(color,frame.a);
}`
export function lens(renderer){
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,2)
 function pass(fragmentShader){
  return new T.ShaderMaterial({vertexShader,fragmentShader,toneMapped:false,depthTest:false,depthWrite:false,
   uniforms:{source:{value:null},d:{value:new T.Vector2()},halo:{value:null},daylight:{value:1},indoors:{value:1}}})
 }
 const threshold=pass(highPass),spread=pass(blur),grade=pass(develop)
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),threshold)
 quad.frustumCulled=false;scene.add(quad)
 const a=new T.WebGLRenderTarget(1,1,{depthBuffer:false}),b=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
 let w,h,frame
 function draw(material,source,target,x,y){
  material.uniforms.source.value=source
  material.uniforms.d.value.set(x,y)
  quad.material=material
  renderer.setRenderTarget(target)
  renderer.render(scene,camera)
 }
 return (light,near)=>{
  const canvas=renderer.domElement
  if(w!==canvas.width||h!==canvas.height){
   w=canvas.width;h=canvas.height
   frame?.dispose();frame=new T.FramebufferTexture(w,h)
   frame.minFilter=frame.magFilter=T.LinearFilter
   const u=Math.ceil(w/4),v=Math.ceil(h/4)
   a.setSize(u,v);b.setSize(u,v)
  }
  renderer.copyFramebufferToTexture(frame)
  draw(threshold,frame,a,1/w,1/h)
  const extent=Math.max(2,h/210)
  draw(spread,a.texture,b,extent/w,0)
  draw(spread,b.texture,a,0,extent/h)
  grade.uniforms.halo.value=a.texture
  grade.uniforms.daylight.value=light
  grade.uniforms.indoors.value=near?1:0
  // The full-screen grade overwrites colour. Retain opaque depth for air
  // particles on the next frame if the viewer and furniture are stationary.
  const clear=renderer.autoClear
  renderer.autoClear=false
  try{draw(grade,frame,null,0,0)}finally{renderer.autoClear=clear}
 }
}
