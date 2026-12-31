import {markPart,tintBinding,tintFragment,temperatureShader} from './thermal-view.js'
import {penumbra} from './penumbra.js'
import {windowOptics} from './glazing.js'
import {coffeeSurface} from './coffee.js'
import {windowLightGLSL} from './sash.js'
import {lampPosition,lampMaskGLSL} from './lamp.js'
import * as T from 'three'
import dayUrl from '../assets/day.webp'
import shadeUrl from '../assets/shade.webp'
import filteredUrl from '../assets/filtered.webp'
import probeUrl from '../assets/probes.webp'
import baked from '../assets/scene.json'
import {detailMap,finishType,layers,backlight,leafLight} from './finishes.js'

// These packed channels hold linear lighting data. A bitmap upload can
// avoid a full-resolution image conversion during the first render. Only
// use it for the non-flipped maps, never for colour textures on canvas.
const prefix='data:image/webp;base64,'
async function decodeMap(url,bitmap){
 if(bitmap&&typeof createImageBitmap==='function'&&typeof Uint8Array.fromBase64==='function'&&url.startsWith(prefix)){
  try{
   const bytes=Uint8Array.fromBase64(url.slice(prefix.length))
   return await createImageBitmap(new Blob([bytes],{type:'image/webp'}),{premultiplyAlpha:'none',colorSpaceConversion:'none'})
  }catch{
   // Browsers without a WebP bitmap decoder still support regular images.
  }
 }
 const img=new Image()
 img.src=url
 await img.decode()
 return img
}
async function raw(url,bitmap=false){
 const img=await decodeMap(url,bitmap)
 const t=new T.Texture(img)
 t.flipY=false;t.generateMipmaps=false;t.minFilter=t.magFilter=T.LinearFilter
 t.needsUpdate=true
 return t
}

const inputs=`
varying vec3 roomP;
varying float zone;
varying vec2 lightCoord;
varying vec2 surfUV;
`
const globals=`
uniform sampler2D daylight;
uniform sampler2D shading;
uniform sampler2D filteredLight;
uniform sampler2D probes;
uniform sampler2D masks;
uniform sampler2D dapples;
uniform float power;
uniform float study;
uniform float bulb;
uniform float sillBounce;
`

// The roughness levels are prefiltered in linear radiance, then stored with a
// cube root transfer. Reconstruct linear values before doing the final blend.
const sampling=`
vec3 probeTexel(vec2 uv,float level,float tile){
 float x=uv.x*512.;
 float y=(level+uv.y)/12.;
 // WebP can change the wrap guards independently. Across the seam,
 // interpolate the two real edge columns before decoding radiance.
 if(x<.5||x>511.5){
  vec3 last=texture2D(probes,vec2(tile+512.5/1542.,y)).rgb;
  vec3 first=texture2D(probes,vec2(tile+1.5/1542.,y)).rgb;
  return mix(last,first,x<.5?x+.5:x-511.5);
 }
 return texture2D(probes,vec2(tile+(x+1.)/1542.,y)).rgb;
}
vec3 captureLevel(vec2 uv,vec2 dayUV,float lampGain,float level){
 vec3 light=vec3(0.);
 if(power>.0001){
  vec3 p=probeTexel(dayUV,level,0.);
  light+=p*p*p*(24.*power*1.025);
 }
 if(power<.9999){
  vec3 d=probeTexel(uv,level,1./3.);
  light+=d*d*d*(2.*(1.-power)*1.32);
 }
 if(bulb>.0001){
  vec3 b=probeTexel(uv,level,2./3.);
  light+=b*b*b*(12.*bulb*.83*lampGain);
 }
 return light;
}
vec2 probeUV(vec3 ray){
 vec3 v=normalize(ray);
 return vec2(atan(v.z,v.x)*.159154943+.5,clamp(asin(clamp(v.y,-1.,1.))*.318309886+.5,.002,.998));
}
vec3 localSpec(vec3 hit,vec3 dayShift,float lampGain,float alpha,float choice){
 vec3 probe=mix(vec3(-.84,1.15,.32),vec3(.28,1.29,-.88),choice);
 vec2 uv=probeUV(hit-probe);
 vec2 dayUV=dayShift.x<0.?probeUV(hit+dayShift-probe):uv;
 float l=clamp(alpha/.165,.03,4.999)+choice*6.;
 return mix(captureLevel(uv,dayUV,lampGain,floor(l)),captureLevel(uv,dayUV,lampGain,floor(l)+1.),fract(l));
}
vec3 roomReflection(vec3 pos,vec3 R, float alpha){
 vec3 p=clamp(pos,vec3(-2.48,.01,-1.98),vec3(2.48,2.98,1.98));
 vec3 nearLamp=vec3(${lampPosition})-pos;
 float lampDistance2=dot(nearLamp,nearLamp);
 // desk() in model.js. Fade radiance at the rim and for grazing or
 // self hits, without sliding the lookup through unrelated objects.
 float desk=0.;
 vec3 top=p;
 if(p.y>.825&&R.y<0.){
  top=p+R*((p.y-.825)/max(-R.y,.0001));
  float edge=min(1.03-abs(top.x-.31),.42-abs(top.z+1.31));
  desk=smoothstep(0.,.055,edge)*smoothstep(0.,.03,p.y-.825)*smoothstep(0.,.065,-R.y);
 }
 vec3 captured=vec3(0.);
 if(desk<1.){
  vec3 wall=mix(vec3(-2.5,0.,-2.),vec3(2.5,3.,2.),step(vec3(0.),R));
  vec3 d=abs(wall-p)/max(abs(R),vec3(.0001));
  vec3 hit=p+R*min(min(d.x,d.y),d.z);
  // Only the lower daylight lattice is baked on the virtual window
  // at x=-2.602. The upper sash is geometry (bake/probes.hpp).
  vec3 shift=vec3(0.);
  if(power>.0001&&R.x<0.&&hit.x< -2.49){
   float pane=smoothstep(.85,.93,hit.y)*(1.-smoothstep(1.63,1.74,hit.y))
             *(1.-smoothstep(1.,1.08,abs(hit.z+.32)));
   shift=R*(.102*pane*smoothstep(.05,.25,-R.x)/max(.05,-R.x));
  }
  float choice=smoothstep(-1.09,-.084,pos.x);
  if(choice<1.)captured+=(1.-choice)*localSpec(hit,shift,1.,alpha,0.);
  if(choice>0.)captured+=choice*localSpec(hit,shift,1.,alpha,1.);
 }
 if(desk>0.){
  // The nearby desk probe resolves the lamp pool. Reduce just that
  // layer at a distance so it doesn't rival the analytical bulb.
  float gain=1./(1.+3.*lampDistance2);
  captured=mix(captured,localSpec(top,vec3(0.),gain,alpha,1.),desk);
 }
 // The tiny bulb uses an analytical lobe to sharpen the local reflection.
 float spec=pow(max(0.,dot(R,normalize(nearLamp))),mix(116.,6.,alpha))/(.16+lampDistance2);
 vec3 night=vec3(.014,.027,.041)*(.74+.25*R.y);
 return captured+night+bulb*vec3(1.,.56,.2)*.55*spec;
}
`
const readMaps=`
 float bakedWeight=study*step(0.,lightCoord.x);
 vec3 dataSample=texture2D(shading,lightCoord).rgb;
 vec3 daySample=texture2D(daylight,lightCoord).rgb;
 vec3 bounceDay=daySample*daySample*4.;
 vec3 clothLight=vec3(0.);
 if(power<.9999){
  vec3 behind=texture2D(filteredLight,lightCoord).rgb;
  clothLight=behind*behind*(.8*(1.-power));
 }
 float localAO=mix(1.,dataSample.r,bakedWeight);
 float occluding=localAO*(1.56-.56*localAO);
 // Only the fill lights lack their own visibility test.
 float fillContact=mix(.54,1.,occluding);
 float lampVisibility=mix(1.,dataSample.b,bakedWeight);
 float bulbBounce=dataSample.g*dataSample.g*.5;
`
const sunMask=`
 #if UNROLLED_LOOP_INDEX == 0
 vec2 apertureUV=roomP.yz+(roomP.x+2.5)*vec2(.675,-.12);
 float aperture=smoothstep(.8,.89,apertureUV.x)*(1.-smoothstep(2.54,2.66,apertureUV.x))*(1.-smoothstep(.94,1.09,abs(apertureUV.y+.32)));
 // The colour mask is exactly zero beyond the aperture. Let Three skip
 // the 8 blocker tests and up to 24 soft-shadow reads for those fragments.
 // Keep the same mask and shader math for all light that reaches the room.
 directLight.visible=directLight.visible&&(study<.5||(aperture>0.&&power>0.));
 float penumbra=texture2D(dapples,vec2((apertureUV.x-.69)/2.,(apertureUV.y+1.38)/2.15),.6).r;
 directLight.color*=mix(.35,aperture*(.965-.74*penumbra)*(1.-.42*smoothstep(.03,.69,apertureUV.y)),study);
 #else
 directLight.color*=mix(1.,(localAO*.82+.09)*fillContact,study);
 #endif`
const pointMask=`
 #if UNROLLED_LOOP_INDEX == 0
 ${lampMaskGLSL}
 #else
 directLight.color*=mix(1.,(.25+.75*localAO)*(1.-bakedWeight*.73)*fillContact,study);
 #endif`
const diffuseLighting=`
 // Broad return from the sill, strongest on downward-facing surfaces.
 // Bound each channel by the existing daylight, including in deep shade.
 if(sillBounce!=0.&&bakedWeight>.5&&roomP.x< -2.){
  vec3 d=abs(roomP-vec3(-2.33,1.13,-.32))/vec3(.33,.43,1.25);
  float weight=1.-smoothstep(.42,1.,max(d.x,max(d.y,d.z)));
  float up=dot(geometryNormal,viewMatrix[1].xyz);
  bounceDay+=min(.03*bounceDay,vec3(.0044,.0024,.001))*(sillBounce*weight*(1.-.8*up));
 }
 vec3 nightFill=mix(vec3(.087,.112,.147),vec3(.024,.042,.06),power)*(.42+.58*localAO);
 vec3 relit=power*bounceDay*vec3(1.53,1.453,1.4)+1.53*clothLight+
   vec3(1.,.553,.24)*bulb*bulbBounce*2.17+nightFill;
 float highLight=smoothstep(-1.,1.,roomP.x);
 vec3 lampDelta=roomP-vec3(.67,1.12,-1.36);
 float pool=exp(-2.27*dot(lampDelta,lampDelta));
 relit+=vec3(.154,.077,.032)*bulb*pool*localAO;
 relit+=power*vec3(.076,.054,.039)*(.44+.85*highLight)*localAO;
 irradiance=mix(irradiance,PI*relit,bakedWeight);
 iblIrradiance*=1.-bakedWeight*.97;
`
const specularLighting=`
 if(study>.5){
  vec3 R=inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix);
  radiance=roomReflection(roomP,R,material.roughness);
  float grazing=1.-abs(dot(geometryNormal,geometryViewDir));
  float metalGlint=pow(max(dot(R,normalize(vec3(-1.,.54,.28))),0.),12.);
  radiance*=mix(.61,1.,smoothstep(.012,.076,roomP.y));
  radiance+=power*metalnessFactor*vec3(1.,.81,.51)*(.057+.29*grazing+1.04*metalGlint);
 }
`
const contacts=`
 // Baked paths already include visibility. Ease the darkest contacts by
 // .2 * (1 - occluding)^2, retaining the original slope on open surfaces.
 reflectedLight.indirectDiffuse*=.3+occluding*(.5+.2*occluding);
 reflectedLight.indirectSpecular*=mix(.075,1.,occluding);
`

export function loadLightingMaps(){
 // Split the two largest encoded maps from the HTML image queue.
 return Promise.all([raw(dayUrl),raw(shadeUrl,true),raw(filteredUrl),raw(probeUrl,true),detailMap()])
}
export function installTransport(room,{power,study,bulb,dapples,sashY,sillBounce},[day,shade,filtered,probe,details]){
 const {mapping}=room
 if(baked.signature!==mapping.signature||probe.image.width!==1542||probe.image.height!==3072||[day,shade,filtered].some(t=>t.image.width!==mapping.width||t.image.height!==mapping.height)){
  throw new Error('Lightmap layout mismatch. Rebuild the baked maps before packaging.')
 }
 coffeeSurface(room)
 const uniforms={...tintBinding(room),power,study,bulb,sillBounce,dapples:{value:dapples},daylight:{value:day},shading:{value:shade},filteredLight:{value:filtered},probes:{value:probe},masks:{value:details}}
 const seen=new Set()
 let mode='fixed'
 room.shadowMode=next=>{
  if(next===mode)return false
  mode=next
  for(const material of seen)material.needsUpdate=true
  return true
 }
 room.root.traverse(o=>{
  if(!o.isMesh||!o.material.isMeshStandardMaterial)return
  markPart(o)
  if(seen.has(o.material))return
  const m=o.material;seen.add(m)
  const type=finishType(m),edge=type==='walnut'||type==='binding'
  // These finishes use the grain mask for gloss. Do not interpret their
  // printed colour as a height field in the room, gallery or glTF fallback.
  if((type==='walnut'||type==='damask'||type==='embossed')&&m.bumpMap===m.map){
   m.bumpMap=null;m.bumpScale=1
  }
  const glossy=m.metalness>.12||type==='walnut'||m.roughness<.49
  m.customProgramCacheKey=()=>mode+'_'+type+(glossy?'_gloss':'_matt')
  m.onBeforeCompile=sh=>{
   Object.assign(sh.uniforms,uniforms)
   if(type==='damask')sh.uniforms.sashY=sashY
   sh.vertexShader=inputs+'attribute float thermalZone; attribute vec2 atlasUv;\n'+(edge?'attribute vec4 margin; varying vec4 sides;\n':'')+
    sh.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
    roomP=(modelMatrix*vec4(transformed,1.)).xyz;zone=thermalZone;
    lightCoord=atlasUv*vec2(1.,${(baked.width/baked.height).toFixed(9)});
    surfUV=uv;
    ${edge?'sides=margin;':''}`)
   const lighting=T.ShaderChunk.lights_fragment_begin
     .replace('getShadow( directionalShadowMap','apertureShadow( directionalShadowMap')
     .replace('getDirectionalLightInfo( directionalLight, directLight );','$&\n'+sunMask+'\n')
     .replace('getPointLightInfo( pointLight, geometryPosition, directLight );','$&\n'+pointMask+'\n')
   sh.fragmentShader=inputs+globals+temperatureShader+(edge?'varying vec4 sides;\n':'')+(glossy?sampling:'')+(type==='damask'?windowLightGLSL:'')+
    sh.fragmentShader.replace('#include <shadowmap_pars_fragment>','$&\n'+penumbra[mode])
     .replace('#include <lights_physical_fragment>',layers[type]+readMaps+'\n$&')
     .replace('#include <lights_fragment_begin>',lighting)
     .replace('#include <lights_fragment_maps>','$&\n'+diffuseLighting+(glossy?specularLighting:''))
     .replace('#include <aomap_fragment>','$&\n'+contacts)
     .replace('#include <opaque_fragment>',(type==='damask'?backlight:type==='leaf'?leafLight:'')+`
     if(roomP.z< -1.986 && roomP.y>.2 && roomP.x<1.45){
       vec2 q=roomP.xy+vec2(1.27,-2.02);
       float stripe=exp(-pow(abs(q.y+q.x*.675)*1.55,2.)-q.x*q.x*.98);
       float leaf=texture2D(dapples,vec2((roomP.x+2.6)/4.,roomP.y/3.),2.63).r;
       outgoingLight+=vec3(.61,.377,.102)*power*study*stripe*localAO*(.008+.29*leaf);
     }
     ${tintFragment}
     #include <opaque_fragment>`)
  }
 })
 windowOptics(room,uniforms,sampling)
 room.transport={day,shade,filtered,probe}
}
