import * as T from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {installTransport} from './transport.js'
import {windowLightGLSL} from './sash.js'
import {lampPosition} from './lamp.js'
import {travel} from './thermal.js'

// First-bounce change near the sill, fitted against the sliding mesh.
// The bottom rail briefly shades the sill before the opening clears it.
function sillGain(lift){
 const {smoothstep}=T.MathUtils
 const rail=smoothstep(lift,0,.05)*(1-smoothstep(lift,.05,.15))
 return -1.5*rail+.25*smoothstep(lift,.3,.4)+.65*smoothstep(lift,.63,travel)
}

export function environment(scene,renderer){
 const pmrem=new T.PMREMGenerator(renderer),env=new RoomEnvironment()
 scene.environment=pmrem.fromScene(env,.04).texture;pmrem.dispose();env.dispose()
}
export function light(scene,renderer,room,maps){
 const hemi=new T.HemisphereLight(0xc1f6ff,0xffac73,.92)
 const sun=new T.DirectionalLight(0xffd799,6.4);sun.position.set(-6,4.05,-.72)
 sun.castShadow=true;sun.shadow.mapSize.set(2048,2048)
 Object.assign(sun.shadow.camera,{left:-3.7,right:3.7,top:4.3,bottom:-2,near:.5,far:16})
 sun.shadow.bias=-.00025;sun.shadow.normalBias=.0035;sun.shadow.radius=2.3
 scene.add(sun,sun.target,hemi)
 const bounce=new T.PointLight(0xffd293,4.3,5,1.7);bounce.position.set(-2.19,1.92,-.36)
 const lamp=new T.PointLight(0xffbe72,1.05,2.35,1.7);lamp.position.fromArray(lampPosition);scene.add(lamp,bounce)
 const glint=new T.PointLight(0xffcd77,1,4.3,1.65);glint.position.set(-1.72,2.32,.86);scene.add(glint)
 const fill=new T.DirectionalLight(0xffedd3,1.14);fill.position.set(2,5,5);scene.add(fill)
 const wallLight=new T.PointLight(0x80b9c9,2,4,1.7);wallLight.position.set(-.02,2.18,-.76);scene.add(wallLight)
 const blot=document.createElement('canvas');blot.width=blot.height=512
 const ctx=blot.getContext('2d')
 let sd=173
 const rand=()=>{sd=sd*16807%2147483647;return sd/2147483647}
 ctx.fillStyle='black';ctx.fillRect(0,0,512,512)
 for(let k=0;k<110;k++){
   const x=rand()*512,y=rand()*512
   for(let h=0;h<9;h++){
    ctx.fillStyle='rgba(255,251,218,'+(.1+rand()*.58)+')'
    ctx.beginPath();ctx.ellipse(x+rand()*41,y+rand()*36,2+rand()*8,1.1+rand()*2.5,.65+rand()*1.54-.75,0,6.29);ctx.fill()
   }
 }
 const dapples=new T.CanvasTexture(blot)
 const power={value:1},study={value:1},bulb={value:1}
 const sashY={value:room.sash.position.y},sillBounce={value:0}
 installTransport(room,{power,study,bulb,dapples,sashY,sillBounce},maps)
 const air=new T.Group();scene.add(air)
 // Slice the scattering volume in window space. Depth testing stops the
 // contribution of each slice at any intervening furniture or moving fabric.
 const slices=36
 const haze=new T.ShaderMaterial({transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,uniforms:{power,sashY,leaves:{value:dapples},stepZ:{value:2.07/slices}},
 vertexShader:`varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec3 v; uniform float power,stepZ;uniform sampler2D leaves;
 ${windowLightGLSL}
 float band(float h,float center,float width){float v=(h-center)/width;return exp(-v*v);}
 void main(){
 float d=v.x+2.48;vec2 st=v.yz+vec2(.675,-.12)*d;
 float h=st.x;
 float pane=smoothstep(-1.36,-1.05,st.y)*(1.-smoothstep(.52,.73,st.y));
 float pattern=.33+.67*windowLight(v);
 float streaks= .43*band(h,2.418,.102)+.84*band(h,2.337,.035)+.39*band(h,2.488,.033)
             +.395*band(h,2.151,.094)+.27*band(h,2.025,.022)+.102*band(h,1.77,.064)
             +.041*band(h,1.51,.16);
 float shade=texture2D(leaves,vec2((h-.69)/2.,(st.y+1.38)/2.15),1.8).r;
 float f=(.037*smoothstep(.87,1.22,h)*(1.-smoothstep(2.39,2.61,h))+streaks*(1.-.76*shade))*pane*pattern;
 f*=smoothstep(.0,.082,d)*exp(-.39*d)*smoothstep(.01,.27,v.y);
 vec3 dir=normalize(cameraPosition-v);
 float opticalDepth=stepZ/max(.54,abs(dir.z-.12*dir.x));
 gl_FragColor=vec4(1.,.746,.499,power*.819*opticalDepth*f);
 }`})
 haze.forceSinglePass=true
 const vertices=[]
 for(let i=0;i<slices;i++){
  const z=-1.365+(i+.5)*2.07/slices
  vertices.push(-2.476,0,z,1.56,0,z+.48432,-2.476,2.71,z)
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 const shafts=new T.Mesh(geo,haze);shafts.renderOrder=2;air.add(shafts)
 const soft=radial(['#fffcef','#ffc85457','#ffae2800'])
 const halo=new T.Sprite(new T.SpriteMaterial({map:soft,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.218}))
 halo.position.copy(lamp.position);halo.scale.set(.812,.637,1);air.add(halo)
 function adjust(lightOn,inRoom=true,lit=true){
   // Follow the rendered sash even between solver ticks and while paused.
   sashY.value=room.sash.position.y
   sillBounce.value=inRoom&&lightOn>0?sillGain(sashY.value-1.32):0
   renderer.toneMappingExposure=inRoom?1.078+.295*(1-lightOn):1.05
   study.value=inRoom?1:0;air.visible=inRoom;shafts.visible=lightOn>.001
   power.value=lightOn;bulb.value=lit&&inRoom?1:0;halo.visible=lit;lamp.intensity=lit&&inRoom?1.13:0
   room.hot.emissiveIntensity=!inRoom||lit?1.89:0
   room.leafView.color.setScalar(inRoom?.004+.814*lightOn:.818)
   sun.intensity=inRoom?14.2*lightOn:2.15
   bounce.intensity=inRoom?lightOn*.59:0
   wallLight.intensity=inRoom?.08+.63*lightOn:0
   hemi.intensity=inRoom?.15+.19*lightOn:1.36
   scene.environmentIntensity=inRoom?.125+.175*lightOn:.96
   glint.intensity=inRoom?lightOn*2.7:0
   fill.intensity=inRoom?.11+.55*lightOn:1.4
 }
 adjust(1);return adjust
}
export function radial(colors){
 const c=document.createElement('canvas');c.width=c.height=128
 const ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64)
 colors.forEach((s,i)=>g.addColorStop(i/(colors.length-1),s));ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
 return new T.CanvasTexture(c)
}
