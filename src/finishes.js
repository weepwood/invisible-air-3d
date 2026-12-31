import * as T from 'three'

// Tileable stochastic masks. Red carries a layered field at several scales,
// green the fine marks along the grain, blue the fine pores. The surface shader
// evaluates these in the object UVs, including during rotation and draping.
export function detailMap(){
 const size=512,mask=document.createElement('canvas')
 mask.width=mask.height=size
 const ctx=mask.getContext('2d',{willReadFrequently:true})
 let seed=85336
 function rand(){seed=seed*16807%2147483647;return seed/2147483647}
 ctx.fillStyle='#000';ctx.fillRect(0,0,size,size)
 for(let i=0;i<1160;i++){
  const x=rand()*size,y=rand()*size,length=1+Math.pow(rand(),4)*87
  const dy=(rand()-.5)*length*(i%5?.056:.83)
  ctx.strokeStyle='rgba(0,255,0,'+(.16+rand()*.76)+')'
  ctx.lineWidth=.28+rand()*.94
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+length,y+dy);ctx.stroke()
 }
 const im=ctx.getImageData(0,0,size,size),data=im.data
 const field=new Float32Array(size*size)
 // The square texture uses the same interpolation lattice on both
 // axes. Compute each weight once per octave in double precision.
 const cell=new Uint16Array(size),fraction=new Float64Array(size)
 for(let n=4;n<=256;n*=2){
  const grid=Float32Array.from({length:n*n},()=>rand()-.5)
  const gain=Math.pow(4/n,.305)
  for(let x=0;x<size;x++){
   const u=x*n/size
   cell[x]=Math.floor(u)
   const f=u-cell[x]
   fraction[x]=f*f*(3-2*f)
  }
  for(let y=0;y<size;y++){
   const a=cell[y]*n,b=((cell[y]+1)%n)*n,fy=fraction[y]
   for(let x=0;x<size;x++){
    const i=cell[x],j=(i+1)%n,fx=fraction[x]
    const p=(1-fx)*grid[a+i]+fx*grid[a+j],q=(1-fx)*grid[b+i]+fx*grid[b+j]
    field[x+y*size]+=((1-fy)*p+fy*q)*gain
   }
  }
 }
 for(let i=0;i<size*size;i++){
  data[4*i]=126+field[i]*101
  data[4*i+2]=rand()*255
 }
 ctx.putImageData(im,0,0)
 const t=new T.CanvasTexture(mask);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4
 return t
}
export function finishType(m){return m.finish||(m.metalness>.35?'alloy':'other')}
// Fade fine gloss as a pixel spans more of the 512² mask, including at
// grazing angles. The broad variation and the colour map keep their mipmaps.
const detailFade=`
  vec2 footprint=fwidth(detailUV);
  float detailWeight=1.-smoothstep(1.,8.,512.*max(footprint.x,footprint.y));
`
export const layers={
 walnut:`
  vec2 detailUV=surfUV*vec2(2.26,3.03);
  ${detailFade}
  vec3 pores=texture2D(masks,detailUV).rgb;
  vec3 wear=texture2D(masks,(roomP.xz+roomP.y*vec2(.38,.81))*3.7).rgb;
  vec2 distEdge=max(vec2(0.),sides.zw-abs(sides.xy));
  float dist=min(distEdge.x,distEdge.y);
  float beveled=step(.0001,sides.z+sides.w);
  float abrasion=smoothstep(.26,.74,.24*pores.r+.71*wear.r+.12*wear.b);
  float rub=(1.-smoothstep(.0001,.0017+.012*abrasion,dist))*beveled;
  float scratch=smoothstep(.11,.87,pores.g+.11*(pores.b-.5));
  float faceGrain=smoothstep(.04,.37,diffuseColor.r);
  float damage=clamp(rub*(.13+.77*abrasion)+scratch*(.13+.37*abrasion),0.,.95);
  diffuseColor.rgb*=vec3(.95,.925,.97)*(.87+.27*pores.r);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.51,.272,.104)*(.73+.41*faceGrain),.63*damage);
  roughnessFactor=clamp(roughnessFactor-.055+.16*rub*abrasion+
                   detailWeight*(.14*(pores.r-.5)+.10*scratch),.26,.68);
 `,
 binding:`
  vec3 d=texture2D(masks,surfUV*vec2(.39,1.8)+roomP.xy*3.1).rgb;
  vec2 v=max(vec2(0.),sides.zw-abs(sides.xy));
  float wear=(1.-smoothstep(.001,.006,min(v.x,v.y)))*smoothstep(.29,.76,d.r);
  diffuseColor.rgb*=vec3(.85,.72,.57)*(.54+.85*d.r+.14*d.b);
  diffuseColor.rgb+=vec3(.158,.091,.045)*wear;
  roughnessFactor=.46+.26*d.r;
 `,
 plaster:`
  vec2 st=vec2(roomP.x+roomP.z,roomP.y);
  vec3 base=texture2D(masks,st*.395).rgb;
  vec3 grit=texture2D(masks,st*2.93).rgb;
  float buildup=clamp(.65*base.r+.35*grit.r,0.,1.);
  diffuseColor.rgb*=vec3(1.26,.92,.863)*(.51+1.03*buildup+.095*(grit.b-.5));
  diffuseColor.rgb+=vec3(.061,.047,.018)*smoothstep(.51,.97,buildup);
  roughnessFactor=.87+.11*base.r;
 `,
 alloy:`
  vec3 mottle=texture2D(masks,surfUV*vec2(2.,1.36)).rgb;
  vec3 dusting=texture2D(masks,surfUV*vec2(4.91,1.85)).rgb;
  float corrosion=smoothstep(.54,.87,.73*mottle.r+.27*dusting.r);
  float scratch=smoothstep(.09,.8,dusting.g);
  diffuseColor.rgb*=.91+.17*mottle.r;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.089,.112,.077),corrosion*.53);
  diffuseColor.rgb+=vec3(.126,.078,.049)*scratch;
  roughnessFactor=clamp(roughnessFactor-.091+.09*mottle.b+.24*corrosion+.11*scratch,.19,.64);
  metalnessFactor=clamp(metalnessFactor+.12-.3*corrosion,.28,.93);
 `,
 damask:`
  vec3 fiber=texture2D(masks,surfUV*vec2(9.,14.)).rgb;
  vec2 detailUV=surfUV.yx*vec2(.85,2.6);
  ${detailFade}
  vec3 warp=texture2D(masks,detailUV).rgb;
  diffuseColor.rgb*=vec3(.736,.852,1.17)*(.88+.226*fiber.b);
  roughnessFactor=.84+.08*(fiber.r-.5)+detailWeight*(.075*warp.g+.04*(warp.r-.5));
 `,
 rug:`
  vec3 pile=texture2D(masks,surfUV*vec2(7.7,3.75)).rgb;
  diffuseColor.rgb*=vec3(.783,.81,.84)*(.77+.31*pile.r+.15*pile.b);
 `,
 embossed:`
  vec2 detailUV=surfUV*vec2(2.,1.);
  ${detailFade}
  float gilt=smoothstep(.28,.58,diffuseColor.r)*smoothstep(.08,.18,diffuseColor.r-diffuseColor.g)
            *smoothstep(.08,.16,diffuseColor.g-diffuseColor.b);
  float foil=texture2D(masks,detailUV).r;
  metalnessFactor=mix(.03,.43,gilt);
  roughnessFactor=mix(.564,.398+detailWeight*(.08*(foil-.5)-.06),gilt);
  diffuseColor.rgb*=vec3(1.06,1.02,1.03);
 `,
 leaf:`
  float mainVein=1.-smoothstep(.0,.018+fwidth(surfUV.x),abs(surfUV.x-.5));
  float crossVein=pow(max(0.,cos(45.*surfUV.y-abs(surfUV.x-.5)*18.)),9.);
  float vein=max(mainVein*.67,crossVein*.42);
  diffuseColor.rgb*=vec3(.84,.96,.95)*(.87+.38*vein);
  roughnessFactor=.62-.12*vein;
 `,
 other:''
}
export const backlight=`
 if(study>.5){
  vec3 Nw=inverseTransformDirection(normal,viewMatrix);
  vec3 Vw=normalize(cameraPosition-roomP);
  float rim=pow(max(0.,1.-abs(dot(Nw,Vw))),3.);
  vec2 w=roomP.yz+vec2(.675,-.12)*(roomP.x+2.5);
  float inside=smoothstep(.78,.99,w.x)*(1.-smoothstep(2.46,2.7,w.x))*(1.-smoothstep(.9,1.2,abs(w.y+.32)));
  float side=abs(dot(normalize(vec3(-1.,.675,-.12)),Nw));
  float penumbra=.44+.56*windowLight(roomP);
  float fold=smoothstep(.24,.99,vColor.r);
  float sil=smoothstep(.895,1.02,roomP.y)*(1.-smoothstep(2.46,2.65,roomP.y))*(1.-smoothstep(.847,1.074,abs(roomP.z+.32)));
  float bleed=(.02+.19*diffuseColor.r)*sil*(.4+.6*fold);
  outgoingLight+=vec3(1.,.549,.248)*bleed*(1.-power);
  float border=1.-smoothstep(.0,.026,surfUV.x);
  float trans=inside*(.295+.705*power)*penumbra*(.58+.42*side);
  float thin=(.37+.72*fold+1.19*border)*(.84+.29*fiber.r);
  outgoingLight+=vec3(1.,.53,.183)*(.045+1.97*diffuseColor.rgb)*thin*trans;
  outgoingLight+=vec3(.29,.221,.13)*rim*(.07+.39*power)*(.15+inside);
 }
`

export const leafLight=`
 if(study>.5){
  float facing=abs(dot(inverseTransformDirection(normal,viewMatrix),normalize(vec3(1.,-.675,.12))));
  float light=exp(-max(roomP.x+2.4,0.)*.65);
  outgoingLight+=power*(.052+.72*light)*diffuseColor.rgb*vec3(1.15,1.,.38)*(.23+.77*facing);
 }
`
