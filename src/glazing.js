import * as T from 'three'

// Keep the real branches and the depth of the garden card. Project its
// texture another 3 m out, limiting magnification near the window and
// easing the centre into the remaining UV margin at oblique angles.
function garden(sh){
 sh.vertexShader=sh.vertexShader.replace('#include <uv_vertex>',`
   #include <uv_vertex>
   if(!isOrthographic){
    vec3 eye=(cameraPosition-modelMatrix[3].xyz)*mat3(modelMatrix);
    float reach=min(1.15,3./max(.1,eye.z));
    vec2 crop=vec2(.348,.422);
    vec2 span=crop*(1.+reach);
    vec2 shift=vec2(-.08,.025)-reach*crop*eye.xy/vec2(2.26,1.91);
    vec2 limit=shift/(.495-.5*span);
    vMapUv=.5+(uv-.5)*span+shift/sqrt(1.+limit*limit);
   }`)
}

// Install after atlas layout and batching. The panes share a glTF fallback,
// while the room uses the same box-projected reflections as its glossy props.
export function windowOptics(room,{power,bulb,study,probes},sampling){
 room.leafView.onBeforeCompile=garden
 const glass=new T.MeshBasicMaterial({color:0xc2e2ed,transparent:true,opacity:.04,depthWrite:false,side:T.DoubleSide})
 glass.forceSinglePass=true
 glass.onBeforeCompile=sh=>{
  Object.assign(sh.uniforms,{power,bulb,study,probes})
  const varyings='varying vec3 paneP, paneN;\n'
  sh.vertexShader=varyings+sh.vertexShader.replace('#include <project_vertex>',`
    #include <project_vertex>
    paneP=(modelMatrix*vec4(transformed,1.)).xyz;
    paneN=modelMatrix[2].xyz;`)
  sh.fragmentShader=varyings+'uniform float power,bulb,study; uniform sampler2D probes;\n'+sampling+
   sh.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 V=isOrthographic?vec3(0.,0.,1.)*mat3(viewMatrix):normalize(cameraPosition-paneP);
    float grazing=1.-min(1.,abs(dot(V,paneN)));
    diffuseColor.a=min(.18,opacity+(1.-opacity)*pow(grazing,5.));
    if(study>.5)outgoingLight=roomReflection(paneP,reflect(-V,paneN),.1);
    #include <opaque_fragment>`)
 }
 // End the sheet inside the outer rails. Draw far to near, before the
 // room's transparent effects. Picking continues through to the Window.
 const sheet=new T.PlaneGeometry(2.068,.83)
 for(const frame of [room.parts.Window.getObjectByName('Upper Sash'),room.sash]){
  const pane=new T.Mesh(sheet,glass)
  pane.name='Window glass'
  pane.renderOrder=frame===room.sash?-1:-2
  pane.raycast=()=>{}
  frame.add(pane)
 }
}
