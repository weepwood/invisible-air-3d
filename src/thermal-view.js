import {BufferAttribute,Vector4} from 'three'

// A single byte per vertex identifies the relevant part. This keeps shared
// materials shared and uses the main mesh's own visibility and lighting.
// The optional temperature tint disappears completely in the neutral view.
const zones={'Enamel shade':1,Motor:2,Radiator:3,Coffee:4,
 'Field notes':5,Desk:6,Room:7,Carpet:8,Window:9,Curtains:10,Chair:11,'Leather writing pad':6}
export function markPart(object){
 const geo=object.geometry
 let k=0
 for(let parent=object.parent;parent&&!k;parent=parent.parent)k=zones[parent.name]||0
 geo.setAttribute('thermalZone',new BufferAttribute(new Uint8Array(geo.attributes.position.count).fill(k),1))
}
export function tintBinding(room){
 const hotA={value:new Vector4()},hotB={value:new Vector4()},hotC={value:new Vector4()},heatGain={value:0}
 room.colorHeat=(w,gain)=>{
  heatGain.value=gain
  if(!gain)return
  const t=w.thermal
  hotA.value.set(t.bulb.temp,t.motor.temp,t.radiator.temp,w.cup)
  hotB.value.set(t.page.temp,t.desk.temp,t.floor.temp,t.rug.temp)
  hotC.value.set(t.glass.temp,t.cloth.temp,t.seat.temp,0)
 }
 return {hotA,hotB,hotC,heatGain}
}
export const temperatureShader=`
uniform vec4 hotA,hotB,hotC;
uniform float heatGain;
float sunPatch(vec3 p){
 vec2 h=p.yz+vec2(.675,-.12)*(p.x+2.5)-vec2(1.75,-.32);
 vec2 a=clamp((vec2(.87,.99)-abs(h))*6.,vec2(0.),vec2(1.));
 return a.x*a.y;
}
float tintHeat(vec3 p){
 float k=zone;
 if(k<.5)return 0.;
 if(k<1.5)return (hotA.x-22.)*.7;
 if(k<2.5)return hotA.y-22.;
 if(k<3.5)return hotA.z-22.;
 if(k<4.5)return (hotA.w-22.)*smoothstep(.848,.942,p.y)*.57;
 vec2 lampFoot=(p.xz-vec2(.439,-1.2))/vec2(.364,.262);
 if(k<5.5)return (hotB.x-22.)*(.24+.76*exp(-dot(lampFoot,lampFoot)));
 if(k<6.5)return smoothstep(.787,.823,p.y)*((hotB.y-22.)*sunPatch(p)+(hotB.x-22.)*exp(-dot(lampFoot,lampFoot)));
 if(k<7.5)return abs(p.y)<.021?(hotB.z-22.)*sunPatch(p):0.;
 if(k<8.5)return (hotB.w-22.)*sunPatch(p);
 if(k<9.5)return (hotC.x-22.)*.36;
 if(k<10.5)return (hotC.y-22.)*.5;
 return (hotC.z-22.)*(1.-smoothstep(.051,.086,abs(p.y-.48)));
}
`
export const tintFragment=`
 if(heatGain>.001&&study>.5&&zone>.5){
  float delta=tintHeat(roomP);
  float amount=1.-exp(-max(0.,abs(delta)-.24)*.098);
  float edge=1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
  vec3 thermalColor=delta>0.?mix(vec3(.96,.105,.021),vec3(1.,.359,.064),amount):
     vec3(.064,.44,1.);
  float mask=clamp(heatGain,0.,1.4)*amount*(.167+.485*edge*edge);
  if(zone<1.5)mask*=.018+.60*edge*edge;
  if(zone>1.5&&zone<2.5)mask*=.32+.43*edge*edge;
  if(zone>2.5&&zone<3.5)mask*=.20+.32*edge*edge;
  if(zone>10.5)mask*=.66;
  outgoingLight=outgoingLight*(1.-mask*.29)+thermalColor*mask;
 }
`
