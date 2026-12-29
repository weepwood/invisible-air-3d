import {layout} from './charts.js'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import patinaUrl from '../assets/patina.webp'
import atelier from '../assets/atelier.webp'
import garden from '../assets/garden.webp'
import atlas from '../assets/study.webp'
const pi=Math.PI, tau=2*pi, {sin,cos}=Math, v=(...a)=>new T.Vector3(...a)
let seed=103
function rnd(){seed=seed*16807%2147483647;return seed/2147483647}
const pick=a=>a[Math.floor(rnd()*a.length)]
const mats=new Map()
function mat(color,roughness=.62,metalness=0,fields={}){
  return new T.MeshStandardMaterial({color,roughness,metalness,...fields})
}
const paint=c=>{
  if(c.isMaterial)return c
  if(!mats.has(c))mats.set(c,mat(c))
  return mats.get(c)
}
function group(p,name,x=0,y=0,z=0){
 const g=new T.Group();g.name=name;g.position.set(x,y,z);p?.add(g);return g
}
function mesh(g,geo,m,x=0,y=0,z=0){
 const o=new T.Mesh(geo,paint(m));o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;g.add(o);return o
}
// Orient long grain along the board. Use local metre coordinates even around the bevel.
function box(g,m,x,y,z,w,h,d,r=0){
 const geo=r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d)
 if(m.map?.name==='French walnut'){
   const {position:P,normal:N,uv}=geo.attributes
   const offset=.49+.23*sin(x*48+z*17+y*39)
   for(let k=0;k<P.count;k++){
    const a=P.getX(k),b=P.getY(k),c=P.getZ(k)
    const cap=Math.abs(N.getY(k))>.65,side=Math.abs(N.getX(k))>.65
    let u,v
    if(h>w&&h>d){u=b;v=side?c:a}
    else if(d>w){u=c;v=cap?a:b}
    else {u=a;v=cap?c:b}
    uv.setXY(k,.5+u/Math.max(1.44,w,h,d),offset+v/1.68)
   }
 }
 return mesh(g,geo,m,x,y,z)
}
const cyl=(g,m,x,y,z,r,h,t=r,n=24)=>mesh(g,new T.CylinderGeometry(t,r,h,n),m,x,y,z)
const oval=(g,m,x,y,z,a,b=a,c=a,n=12)=>{
 const o=mesh(g,new T.SphereGeometry(1,n,8),m,x,y,z);o.scale.set(a,b,c);return o
}
function rod(g,m,a,b,r,t=r,n=10){
 const A=v(...a),B=v(...b),c=A.clone().lerp(B,.5)
 const o=cyl(g,m,c.x,c.y,c.z,r,A.distanceTo(B),t,n)
 o.quaternion.setFromUnitVectors(v(0,1,0),B.sub(A).normalize());return o
}
function tube(g,m,pts,r,n=16,s=6){
 return mesh(g,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>v(...p))),n,r,s),m)
}
const hoop=(g,m,x,y,z,r,d,n=48)=>mesh(g,new T.TorusGeometry(r,d,6,n),m,x,y,z)
function lathe(g,m,x,y,z,points,n=24){
 return mesh(g,new T.LatheGeometry(points.map(([x,y])=>new T.Vector2(x,y)),n),m,x,y,z)
}
function imageMap(im,name,x,y,w,h){
 const c=document.createElement('canvas');c.width=Math.round(w*im.width);c.height=Math.round(h*im.height)
 c.getContext('2d').drawImage(im,x*im.width,y*im.height,w*im.width,h*im.height,0,0,c.width,c.height)
 const t=new T.CanvasTexture(c);t.name=name;t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t
}
function brocade(im){
 const t=imageMap(im,'Silk damask',.003,.003,.494,.494)
 const c=t.image,ctx=c.getContext('2d')
 // A narrow woven selvage follows the free edge on the same UVs as the fabric.
 ctx.fillStyle='#123634';ctx.fillRect(0,0,19,c.height)
 for(const x of [1,4,15,18]){
  ctx.fillStyle='#bd8d42';ctx.fillRect(x,0,1.5,c.height)
 }
 for(let j=0;j<c.height;j+=10){
  ctx.save();ctx.translate(10,j);ctx.rotate(pi/4);ctx.fillRect(-2,-2,4,4);ctx.restore()
 }
 return t
}
function gardenBackdrop(img){
 const m=new T.MeshBasicMaterial({map:imageMap(img,'Birch grove',0,0,1,1)})
 // Reproject into a more distant virtual garden, limiting travel at grazing angles.
 m.onBeforeCompile=sh=>{
  sh.vertexShader=sh.vertexShader.replace('#include <uv_vertex>',`
    #include <uv_vertex>
    vec3 eye=(cameraPosition-(modelMatrix*vec4(position,1.)).xyz)*mat3(modelMatrix);
    vec2 parallax=eye.xy/max(.1,eye.z);
    vMapUv=vec2(.507,.51)+(uv-.5)*vec2(.55,.76)-vec2(.204,.098)*parallax/sqrt(1.+parallax*parallax);
  `)
 }
 return m
}
function patina(){
 const c=document.createElement('canvas');c.width=c.height=512;const ctx=c.getContext('2d')
 ctx.fillStyle='#dae3dd';ctx.fillRect(0,0,512,512)
 for(let i=0;i<26000;i++){
   let x=rnd()*512,y=rnd()*512
   ctx.fillStyle='rgba(40,66,58,'+rnd()*.058+')';ctx.fillRect(x,y,rnd()*4,1+rnd()*3)
 }
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex
}
// Static pieces share one draw call per material within each articulated part.
// Keep the source indices while merging. Write directly into the finished
// buffers, transforming only the new slice. The source geometry can be
// shared across objects with different transforms or atlas coordinates.
function mergeParts(parts){
 const merged=new T.BufferGeometry(),normal=new T.Matrix3()
 const keys=Object.keys(parts[0].geometry.attributes)
 let vertices=0,indices=0
 for(const {geometry:g} of parts){
  vertices+=g.attributes.position.count
  indices+=g.index?.count??g.attributes.position.count
 }
 for(const key of keys){
  const a=parts[0].geometry.attributes[key]
  const buffer=new a.array.constructor(vertices*a.itemSize)
  merged.setAttribute(key,new T.BufferAttribute(buffer,a.itemSize,a.normalized))
 }
 const order=vertices>=65535?new Uint32Array(indices):new Uint16Array(indices)
 let base=0,cursor=0
 for(const o of parts){
  const g=o.geometry,n=g.attributes.position.count,index=g.index?.array
  o.updateMatrix()
  for(const key of keys){
   const src=g.attributes[key],dest=merged.attributes[key],d=dest.itemSize
   if(!src||src.itemSize!==d||src.count!==n||src.isInterleavedBufferAttribute)throw Error('Incompatible batch attribute '+key)
   const begin=base*d
   dest.array.set(src.array,begin)
   if(key!=='position'&&key!=='normal'&&key!=='tangent')continue
   const view=new T.BufferAttribute(dest.array.subarray(begin,begin+n*d),d,src.normalized)
   if(key==='position')view.applyMatrix4(o.matrix)
   else if(key==='normal')view.applyNormalMatrix(normal.getNormalMatrix(o.matrix))
   else view.transformDirection(o.matrix)
  }
  if(index)for(let i=0;i<index.length;i++)order[cursor++]=base+index[i]
  else for(let i=0;i<n;i++)order[cursor++]=base+i
  base+=n
 }
 merged.setIndex(new T.BufferAttribute(order,1))
 return merged
}
function batch(g){
 const buckets=new Map()
 for(const ob of [...g.children]){
  if(ob.isGroup)batch(ob)
  if(!ob.isMesh||ob.name)continue
  const a=buckets.get(ob.material)||[];a.push(ob);buckets.set(ob.material,a)
 }
 for(const [m,parts] of buckets){
  const geo=mergeParts(parts)
  for(const o of parts)g.remove(o)
  const ob=mesh(g,geo,m);ob.name=g.name+' · '+(m.name||m.color.getHexString())
 }
}
let bindings,porcelain,patinatedIron,wood,patinated,folio,bronze,dark,oak,light,plaster,cloth,leafView,prints,rug
const spineLayout=[[1,86],[91,165],[173,243],[249,321],[329,393],[399,474],[483,545],[555,622]].map(pair=>pair.map(v=>v/627))
const gold=mat(0xd09846,.3,.76),brass=mat(0xad7134,.37,.7),iron=mat(0x252b2b,.43,.64),ivory=mat(0xe5cdad,.34),
  jade=mat(0x087561,.22,.25),black=mat(0x171a1a,.5),paper=mat(0xe6c694),hot=mat(0xffe1a0,.65,0,{emissive:0xffb337,emissiveIntensity:2}),
  leather=[0x783927,0x235153,0x3a2931,0xa3552d,0x343f46,0x743227,0x6c552e,0x53512e].map(c=>mat(c))
export async function createRoom(){
 const [im,art,trees,finish]=await Promise.all([atlas,atelier,garden,patinaUrl].map(async url=>{
  const i=new Image();i.src=url;await i.decode();return i
 }))
 const grain=imageMap(art,'French walnut',.504,.004,.492,.492)
 grain.wrapS=grain.wrapT=T.MirroredRepeatWrapping
 const polished=imageMap(finish,'French walnut',.503,.003,.494,.494)
 polished.wrapS=polished.wrapT=T.MirroredRepeatWrapping
 const timber=(c,gloss,map=grain)=>mat(c,gloss,0,{map,bumpMap:map,bumpScale:.042})
 wood=timber(0xc3ced8,.465,polished);dark=timber(0x928d8d,.54);oak=timber(0xfff5e7,.402,polished);light=timber(0xd5e0e3,.58)
 const bindingMap=imageMap(finish,'Hand tooled spines',0,.003,.5,.494)
 bindings=mat(0xf8f0e6,.56,.075,{map:bindingMap,bumpMap:bindingMap,bumpScale:.103})
 bindings.finish='embossed'
 const glazeMap=imageMap(finish,'Wildflower glaze',.003,.503,.494,.494)
 porcelain=mat(0xfffef5,.28,.02,{map:glazeMap,bumpMap:glazeMap,bumpScale:.013})
 const casting=imageMap(finish,'Burnished iron',.503,.503,.494,.494)
 patinatedIron=mat(0xcad1d4,.431,.705,{map:casting,bumpMap:casting,bumpScale:.049})
 for(const m of [wood,oak,dark,light])m.finish='walnut'
 for(const m of leather)m.finish='binding'
 const alloy=imageMap(art,'Aged metal',.504,.504,.492,.492)
 patinated=mat(0xffdfae,.364,.725,{map:alloy,bumpMap:alloy,bumpScale:.064})
 bronze=mat(0x785139,.339,.73)
 folio=[.003,.253].map(x=>mat(0xfffbf1,.79,0,{map:imageMap(art,'Flora',x,.504,.244,.492),side:T.DoubleSide}))
 const wallMap=patina()
 plaster=mat(0x145457,.93,0,{map:wallMap,bumpMap:wallMap,bumpScale:.006})
 plaster.finish='plaster'
 const silk=brocade(art)
 cloth=mat(0xa3eaff,.78,0,{map:silk,side:T.DoubleSide,vertexColors:true,bumpMap:silk,bumpScale:.072})
 cloth.finish='damask'
 leafView=gardenBackdrop(trees)
 prints=[0,1,2].map(i=>mat(0xfffbec,.96,0,{map:imageMap(im,'Botanical '+i,i*.16665+.003,.508,.16,.482)}))
 const wool=imageMap(im,'Tabriz',.002,.002,.494,.494)
 rug=mat(0xe0c3a5,.99,0,{map:wool,bumpMap:wool,bumpScale:.006})
 rug.finish='rug'
 const root=group(null,'Afternoon Study'), parts={}
 const asset=(name,x,y,z)=>parts[name]=group(root,name,x,y,z)
 const shell=asset('Room',0,0,0)
 architecture(shell)
 const window=asset('Window',-2.5,0,-.32);window.rotation.y=pi/2
 const sash=windowUnit(window)
 const curtain=asset('Curtains',-2.5,0,-.32);curtain.rotation.y=pi/2
 const drapes=curtains(curtain)
 const heat=asset('Radiator',-2.34,0,-.32);heat.rotation.y=pi/2
 radiator(heat)
 const carpet=asset('Carpet',.08,.011,.961)
 box(carpet,0x582f24,0,0,0,3.18,.018,1.54,.007)
 mesh(carpet,new T.PlaneGeometry(3.18,1.54),rug,0,.0105,0).rotation.x=-pi/2
 for(let j=0;j<118;j++)for(const side of [-1,1])box(carpet,0xc7a576,side*1.62,-.002,-.766+j*.013,.07+.022*rnd(),.009,.007)
 const fan=asset('Fan',-1.12,0,-.04);fan.rotation.y=1.13
 const rotor=buildFan(fan)
 desk(asset('Desk',.31,0,-1.31))
 const seat=asset('Chair',.705,0,-.359);seat.rotation.y=.694;chair(seat)
 const lamp=asset('Lamp',1.01,.825,-1.44);buildLamp(lamp)
 const cup=asset('Coffee',-.43,.825,-1.085);coffee(cup)
 shelving(asset('Bookcase',1.925,0,-1.64))
 decorate(asset('Decor',0,0,0))
 const mapping=layout(root)
 // Grain on turned legs runs with the spindle rather than around it.
 root.traverse(o=>{
  if(!o.isMesh||o.material.finish!=='walnut')return
  const geo=o.geometry,{position:P,uv}=geo.attributes
  if(geo.type==='LatheGeometry'||geo.type==='CylinderGeometry'){
   for(let i=0;i<P.count;i++)uv.setXY(i,.33+P.getY(i)*1.35,.17+uv.getX(i)*.326)
  }
 })
 batch(root);root.updateMatrixWorld(true)
 return {root,mapping,parts,rotor,sash,drapes,hot,leafView}
}
function architecture(g){
 box(g,dark,0,-.175,0,5.34,.21,4.32,.07)
 box(g,gold,0,-.085,0,5.315,.021,4.29,.008)
 box(g,wood,0,-.052,0,5.39,.078,4.36,.033)
 for(const x of [-2.29,2.29])for(const z of [-1.86,1.86])lathe(g,dark,x,-.389,z,[[0,0],[.098,0],[.111,.02],[.13,.05],[.136,.086],[.108,.118],[.11,.13],[0,.13]])
 const boards=[wood,light,wood,light]
 for(let j=0;j<22;j++){
  let a=-2.505
  while(a<2.49){
    let w=Math.min(2.505-a,.95+rnd()*1.94)
    if(2.505-a-w<.35)w=2.505-a
    box(g,pick(boards),a+w/2,-.02,-2+(j+.5)*4/22,w-.003,.04,4/22-.003,.003)
    a+=w
  }
 }
 box(g,plaster,0,1.5,-2.055,5.2,3,.11)
 for(const s of [-1,1]){
   if(s===1)box(g,plaster,2.555,1.5,0,.11,3,4)
   else{
     for(const [z,d] of [[-1.70,.60],[1.38,1.24]])box(g,plaster,-2.555,1.5,z,.11,3,d)
     box(g,plaster,-2.555,.425,-.32,.11,.85,2.16)
     box(g,plaster,-2.555,2.81,-.32,.11,.38,2.16)
   }
   box(g,wood,s*2.555,1.5,2,.14,3.05,.085,.012)
   box(g,brass,s*2.555,1.5,2.044,.025,3,.004)
   box(g,wood,s*2.554,3,0,.15,.085,4.12,.014)
   box(g,dark,s*2.48,1.5,-1.98,.075,3,.09,.012)
 }
 box(g,wood,0,3,-2.055,5.26,.085,.162,.013)
 for(const [y,d,h,m] of [[.09,.07,.18,dark],[.206,.078,.046,wood],[.239,.054,.016,brass],[2.937,.062,.048,dark],[2.9,.042,.022,gold]]){
   box(g,m,0,y,-2+d/2,5,h,d,.005)
   for(const s of [-1,1])box(g,m,s*(2.5-d/2),y,0,d,h,4,.005)
 }
}
function windowUnit(g){
 for(const y of [.84,2.63])box(g,wood,0,y,0,2.34,.115,.19,.009)
 for(const x of [-1.08,1.08])box(g,wood,x,1.73,0,.103,1.81,.18,.009)
 box(g,oak,0,.818,.065,2.49,.061,.4,.012)
 box(g,dark,0,.767,.022,2.31,.05,.246,.008)
 const outside=mesh(g,new T.PlaneGeometry(2.26,1.91),leafView,0,1.73,-.116);outside.name='Foliage';outside.castShadow=false
 const bough=group(g,'Foliage branches')
 const foliage=[0x9a9b25,0xf5bb34,0xf6dd5c,0x718729].map(c=>new T.MeshBasicMaterial({color:c,side:T.DoubleSide}))
 const bark=new T.MeshBasicMaterial({color:0x644223})
 for(let j=0;j<6;j++){
  const sign=j%2?1:-1
  const point=t=>[sign*(1.055-t*(.49+.33*sin(j*42))),1.03+.254*j+.17*sin(j*6+t*3.4)+.09*t,-.102+.006*sin(j+t)]
  tube(bough,bark,[0,.18,.42,.65,.84,1].map(point),.006,15,5)
  for(let i=0;i<11;i++){
    const [x,y,z]=point((i+1)/11),f=i%2?1:-1
    const dx=-sign*.083,dy=f*(.076+.043*cos(i))
    rod(bough,bark,[x,y,z],[x+dx,y+dy,z],.003,.001,4)
    for(let k=0;k<4;k++){
     const t=.38+.21*k
     const o=mesh(bough,new T.CircleGeometry(.035,7),foliage[(j+i+k)%4],x+dx*t+.025*cos(k*3),y+t*dy+.017*f,z+.002*k)
     o.scale.x=.55;o.rotation.z=sin(k*3.6+i)*1.24
    }
  }
 }
 batch(bough);for(const o of bough.children)o.castShadow=false
 for(const y of [.86,2.595])box(g,oak,0,y,.101,2.25,.024,.034,.006)
 for(const x of [-1.055,1.055])box(g,oak,x,1.737,.102,.025,1.74,.034,.006)
 const frame=group(g,'Sliding Sash',0,1.32,.03)
 for(let j=0;j<2;j++){
   const f=j?group(g,'Upper Sash',0,2.155,-.043):frame
   for(let i=-2;i<=2;i++)box(f,oak,i*.517,0,0,i===0?.058:.031,.858,.052,.003)
   for(const y of [-.415,0,.415])box(f,oak,0,y,0,2.08,y?.049:.025,.057,.004)
   if(!j)for(const x of [-.52,.52]){
    box(f,patinated,x,-.397,.032,.17,.04,.009,.004)
    tube(f,gold,[[x-.062,-.397,.032],[x-.05,-.395,.074],[x,-.392,.078],[x+.05,-.395,.074],[x+.062,-.397,.032]],.007)
   }
 }
 return frame
}
function curtains(g){
 const out=[],N=96,M=58
 rod(g,patinated,[-1.46,2.786,.32],[1.46,2.786,.32],.022)
 for(const s of [-1,1]){
  for(const [x,r] of [[1.45,.04],[1.498,.055],[1.544,.027]])oval(g,gold,s*x,2.786,.32,r,r*.85,r*.85,20)
  rod(g,brass,[s*1.354,2.78,0],[s*1.354,2.78,.32],.016)
  const f=group(g,s<0?'Left Drape':'Right Drape',s*1.305,0,.32)
  const clothGeo=new T.PlaneGeometry(1,1,N,M),{position:pos,uv}=clothGeo.attributes
  const closed=new Float32Array(pos.count*3),tint=[],relaxed=[]
  // One continuous panel returns to the wall. Pair vertices on the drawn and tied shapes.
  for(let j=0;j<pos.count;j++){
   const u=(j%(N+1))/N,t=Math.floor(j/(N+1))/M
   const r=Math.min(1,u/.19),q=Math.max(0,(u-.19)/.81)
   const tie=Math.exp(-(((t-.599)*6.8)**2)),flare=Math.max(0,t-.62)/.38
   const width=.699-.11*t-.423*tie+.058*sin(t*9)+.092*flare
   const phase=tau*((u<.19?(u-.19)*9:q*6.5)+.11*sin(t*5.1+q*4)+.049*sin(17*q+2*t))+.44*s
   const fold=cos(phase)+.255*sin(phase*2)+.18*sin(phase*.46)
   const edge=.021*sin(phase*1.1)*t**7+.007*sin(phase)*((1-t)**18)
   const y=2.752-2.723*t+edge+.019*flare*q
   const returnX=-.063*cos(pi*r/2)+(.032*sin(15*r+.7*sin(t*6))+.022*sin(8*t))*(1-r)*(.72+.36*flare)
   const returnZ=-.304*(1-r)
   const a=r**3
   const puff=.053*sin(t*5.1+q*.75)+.073*flare
   pos.setXYZ(j,-s*(returnX+q*width+.031*tie),y,returnZ+a*(fold*(.044+.021*flare)*(1-.57*tie)+puff+.026*sin(q*5+t*7)))
   // The cloth falls in front of the trailing sill plant and clears the pot.
   const sillX=s*(1.305-returnX-q*1.318)
   const clearance=.238*Math.exp(-(((sillX+.398)/.43)**4)-(((y-.94)/.494)**4))
   closed.set([-s*(returnX+q*1.318),y,returnZ+a*(fold*.035+.026*sin(t*5+q)+clearance)],j*3)
   const shade=.731+.247*fold-.26*tie+.055*sin(q*32)
   relaxed.push(.72+.236*fold+.028*sin(q*32))
   tint.push(shade,shade,shade);uv.setXY(j,(1-u)*.57,1-t)
  }
  clothGeo.setAttribute('color',new T.Float32BufferAttribute(tint,3));clothGeo.computeVertexNormals()
  const fabric=mesh(f,clothGeo,cloth);fabric.name='Pleated velvet';fabric.frustumCulled=false
  const rings=[]
  for(let j=0;j<=7;j++){
   const ring=group(f,'Runner',-s*j*.099,2.772,0)
   hoop(ring,gold,0,0,0,.041,.0055,20).rotation.y=pi/2
   oval(ring,brass,0,-.036,0,.012,.021,.011)
   rings.push(ring)
  }
  const cord=group(f,'Tieback')
  const rope=new T.CatmullRomCurve3([[s*.08,1.29,-.303],[s*.085,1.193,-.019],[s*.037,1.148,.074],[-s*.098,1.117,.076],[-s*.198,1.129,.04],[-s*.183,1.155,-.077],[-s*.013,1.19,-.15]].map(p=>v(...p)))
  for(let k=0;k<3;k++){
   const pts=[]
   for(let i=0;i<=96;i++){
    const p=rope.getPoint(i/96),n=rope.getTangent(i/96).cross(v(0,1,0)).normalize()
    const a=tau*(i/5+k/3)
    p.addScaledVector(n,.009*cos(a));p.y+=.009*sin(a);pts.push(p.toArray())
   }
   tube(cord,[gold,brass,0xd69b42][k],pts,.009,105,5)
  }
  const x=-s*.129,z=.116
  tube(cord,gold,[[-s*.067,1.121,.072],[x,1.097,.116],[x,1.026,z]],.009)
  lathe(cord,patinated,x,.8,z,[[0,0],[.052,0],[.039,.059],[.029,.134],[.035,.15],[.016,.162],[.025,.19],[.012,.217],[0,.226]])
  for(let i=0;i<28;i++){
   const a=tau*i/28
   rod(cord,i%3?0xda9f4d:brass,[x+.055*cos(a),.798+.006*sin(i*8),z+.055*sin(a)],[x+.025*cos(a),.929,z+.025*sin(a)],.0056,.003,5)
  }
  for(const y of [.942,.951,.987])hoop(cord,gold,x,y,z,y>.96?.024:.033,.004).rotation.x=pi/2
  out.push({f,cord,fabric,base:pos.array.slice(),s,closed,rings,N,tint,relaxed})
 }
 return out
}
function radiator(g){
 for(let i=-7;i<=7;i++){
   const x=i*.093
   box(g,patinatedIron,x,.385,0,.072,.58,.156,.032)
   box(g,0x33322e,x,.384,.075,.022,.51,.013,.006)
   for(const y of [.172,.593]){
    rod(g,bronze,[x,y,.076],[x,y,.089],.021,.019,12)
    rod(g,patinated,[x,y,.089],[x,y,.097],.011,.01,6)
   }
   if(i===-6||i===6)for(const z of [-.05,.05])cyl(g,iron,x,.065,z,.026,.13,.015)
 }
 for(const y of [.15,.615])rod(g,iron,[-.734,y,0],[.734,y,0],.031)
 for(const s of [-1,1]){
   rod(g,brass,[.73*s,.15,0],[.8*s,.15,0],.023)
   cyl(g,brass,.8*s,.083,0,.017,.165);oval(g,gold,.8*s,.154,0,.034)
   cyl(g,iron,.8*s,.205,0,.045,.036)
 }
}
function buildFan(g){
 lathe(g,patinatedIron,0,0,0,[[0,0],[.199,0],[.207,.027],[.202,.04],[.17,.057],[.143,.071],[.08,.084],[.052,.114],[.05,.146],[0,.15]],44)
 for(const [y,r,d] of [[.035,.204,.006],[.068,.145,.004],[.147,.045,.009],[.704,.032,.006],[.75,.039,.009],[.789,.033,.005]])hoop(g,gold,0,y,0,r,d).rotation.x=pi/2
 cyl(g,bronze,0,.43,0,.039,.59,.029)
 cyl(g,iron,0,.815,0,.028,.217)
 cyl(g,gold,0,.745,0,.042,.03)
 // Turn the entire yoke above the bearing, including both pitch screws.
 // Its local Y axis coincides with the stationary stem and base.
 const swivel=group(g,'Neck swivel',0,0,0)
 for(const s of [-1,1]){
   tube(swivel,brass,[[0,.86,0],[s*.078,.901,-.018],[s*.115,.94,-.031],[s*.115,1.069,-.031]],.017)
   rod(swivel,gold,[s*.09,1.069,-.031],[s*.139,1.069,-.031],.026)
 }
 const tilt=group(swivel,'Pitch joint',0,1.069,-.031)
 const motor=group(tilt,'Motor')
 rod(motor,patinatedIron,[0,0,-.193],[0,0,.075],.089,.106,32)
 oval(motor,iron,0,0,-.19,.089,.088,.046,24)
 for(const z of [-.187,-.159,.028,.05])hoop(motor,gold,0,0,z,z<0?.09:.104,.005)
 for(let j=0;j<26;j++){
   const a=tau*j/26
   rod(motor,bronze,[sin(a)*.093,cos(a)*.093,-.151],[sin(a)*.098,cos(a)*.098,-.069],.008,.008,6)
   rod(motor,black,[sin(a)*.097,cos(a)*.097,-.14],[sin(a)*.102,cos(a)*.102,-.076],.006,.006,6)
 }
 cyl(motor,gold,0,.112,-.125,.015,.056);cyl(motor,iron,0,.141,-.125,.023,.024)
 const cage=group(tilt,'Brass guard',0,0,.139)
 // Rolled double rim, retaining clips and a bowed spiral grille.
 for(const z of [-.013,.013])hoop(cage,bronze,0,0,z,.276,.0056,80)
 for(const [z,r] of [[-.066,.202],[.067,.203],[.089,.126]])hoop(cage,brass,0,0,z,r,.0028,72)
 for(let j=0;j<32;j++){
  const a=tau*j/32
  const arc=(r,z,k)=>[cos(a+k)*r,sin(a+k)*r,z]
  tube(cage,j%4?bronze:brass,[arc(.091,-.095,-.18),arc(.178,-.076,-.105),arc(.259,-.044,-.038),arc(.276,0,0),arc(.259,.044,.042),arc(.204,.067,.112),arc(.126,.089,.22),arc(.044,.1,.365)],.0023,17,5)
  if(j%4===0){
   const [x,y]=arc(.276,0,0)
   box(cage,patinated,x,y,0,.012,.022,.043,.004).rotation.z=a
   oval(cage,gold,x,y,.022,.0045)
  }
 }
 for(const [z,r,m] of [[.095,.054,bronze],[.102,.048,gold],[.108,.044,iron],[.112,.033,patinated]]){
  rod(cage,m,[0,0,z-.007],[0,0,z],r,r,44)
 }
 hoop(cage,gold,0,0,.112,.035,.0026)
 oval(cage,gold,0,0,.112,.016,.016,.006)
 for(let i=0;i<16;i++)oval(cage,brass,.025*sin(tau*i/16),.025*cos(tau*i/16),.112,.0016)
 const spin=group(tilt,'Rotor',0,0,.137)
 // Pressed, dished blade with a rounded trailing edge and varying pitch.
 const bladeMetal=mat(0xffeebd,.28,.578,{map:patinated.map,side:T.DoubleSide})
 // A closed oval section at each station avoids triangulating across the camber.
 for(let j=0;j<4;j++){
   const geo=new T.PlaneGeometry(1,1,32,28),{position:p,uv}=geo.attributes
   for(let i=0;i<p.count;i++){
    const t=.5-.5*cos(pi*(1-uv.getY(i))),angle=uv.getX(i)*tau
    const envelope=Math.sqrt(Math.max(0,1-(2*t-1)**2))
    const chord=.021*(1-t)+(.042+.091*t)*envelope
    const x=chord*cos(angle)+.017*sin(4.88*t),y=.014+.231*t
    uv.setXY(i,.48+3.48*x,3.73*y)
    p.setXYZ(i,x,y,.00165*sin(angle)+x*(.4-.81*y)+.012*sin(13*y)-.66*x*x)
   }
   geo.computeVertexNormals()
   mesh(spin,geo,bladeMetal).rotation.z=j*pi/2
   oval(spin,bronze,.058*sin(j*pi/2),.058*cos(j*pi/2),.016,.005)
 }
 rod(spin,brass,[0,0,-.07],[0,0,.047],.045,.043,22)
 for(const s of [-1,1]){
   rod(swivel,bronze,[s*.133,1.069,-.031],[s*.148,1.069,-.031],.034)
   rod(swivel,patinated,[s*.148,1.069,-.031],[s*.157,1.069,-.031],.023,.023,8)
   box(swivel,black,s*.157,1.069,-.031,.002,.03,.004).rotation.x=.74
 }
 for(let j=0;j<12;j++){
   const a=tau*j/12
   rod(g,patinated,[sin(a)*.039,.205,cos(a)*.039],[sin(a)*.03,.644,cos(a)*.03],.0022,.002,5)
 }
 lathe(g,patinated,0,0,0,[[.065,.09],[.057,.121],[.054,.153],[.067,.161],[.052,.174],[.043,.209],[.04,.233]])
 for(const [y,r] of [[.013,.205],[.107,.059],[.151,.059],[.187,.046],[.219,.041],[.654,.031],[.665,.031],[.826,.03],[.859,.033]])hoop(g,brass,0,y,0,r,.004).rotation.x=pi/2
 cyl(g,bronze,0,.082,.124,.032,.03)
 cyl(g,gold,0,.096,.124,.029,.009)
 box(g,iron,0,.107,.124,.015,.016,.051,.005).rotation.y=.32
 for(let j=-2;j<=2;j++)oval(g,gold,.048*sin(j*.64),.074,.124-.048*cos(j*.64),.004)
 return {swivel,tilt,spin}
}
function turned(g,x,z,h,r){
 const profile=[[0,0],[.7,0],[.76,.036],[.52,.095],[.66,.14],[.47,.174],[.55,.4],[.77,.68],[.55,.71],[.94,.78],[.97,.835],[.7,.9],[1,.93],[1,1],[0,1]]
 lathe(g,wood,x,0,z,profile.map(([a,b])=>[r*a,b*h]),16)
 cyl(g,brass,x,.042*h,z,r*.72,.014)
}
function desk(g){
 box(g,wood,0,.766,0,2.023,.068,.81,.015)
 box(g,oak,0,.811,0,2.06,.028,.84,.009)
 box(g,patinated,0,.795,0,2.042,.005,.825,.002)
 box(g,dark,0,.655,0,1.94,.164,.746,.009)
 box(g,oak,0,.737,0,2.038,.021,.82,.008)
 function drawer(x,y,w){
   box(g,wood,x,y,.38,w,.143,.034,.009)
   box(g,dark,x,y,.399,w-.042,.112,.011,.006)
   box(g,oak,x,y,.405,w-.058,.098,.016,.007)
   box(g,wood,x,y,.413,w-.083,.078,.005,.002)
   for(const side of [-1,1]){
    box(g,patinated,x,y+.052*side,.406,w-.051,.0025,.003)
    box(g,patinated,x+side*(w-.051)/2,y,.406,.0025,.104,.003)
   }
   for(const c of w>.5?[x-.26,x+.26]:[x]){
    box(g,bronze,c,y,.418,.15,.051,.009,.004)
    const pull=mesh(g,new T.SphereGeometry(1,24,10,0,pi,0,pi/2),patinated,c,y-.018,.423)
    pull.scale.set(.064,.052,.041)
    tube(g,gold,[[c-.064,y-.018,.425],[c-.044,y-.018,.453],[c,y-.018,.464],[c+.044,y-.018,.453],[c+.064,y-.018,.425]],.004)
    for(const side of [-1,1])oval(g,gold,c+side*.068,y,.425,.0045)
   }
 }
 drawer(0,.656,.924)
 oval(g,patinated,0,.656,.42,.024,.031,.004)
 oval(g,black,0,.662,.424,.006)
 box(g,black,0,.651,.425,.006,.015,.002)
 for(const s of [-1,1]){
   for(const z of [-.295,.295]){
    const x=s*.858
    lathe(g,wood,x,0,z,[[0,0],[.037,0],[.042,.014],[.041,.028],[.029,.042],[.024,.081],[.039,.19],[.044,.211],[.035,.224],[.051,.235],[.046,.246],[.037,.253],[.052,.268],[.054,.284],[.045,.307],[.036,.316],[.053,.332],[.055,.378],[0,.378]])
    for(const [y,r] of [[.013,.041],[.044,.029],[.228,.041],[.245,.044],[.339,.054]])hoop(g,patinated,x,y,z,r,.0038,24).rotation.x=pi/2
   }
   box(g,dark,s*.727,.557,0,.484,.36,.745,.015)
   box(g,oak,s*.727,.383,0,.504,.038,.765,.009)
   box(g,wood,s*.727,.361,0,.478,.022,.738,.009)
   for(const y of [.478,.64])drawer(s*.727,y,.448)
   for(const x of [.488,.965]){
    box(g,wood,s*x,.558,.377,.029,.33,.033,.006)
    box(g,brass,s*x,.558,.395,.003,.31,.003)
   }
   box(g,wood,s*.971,.554,0,.014,.24,.62,.005)
 }
}
// The cut edge is a continuous curved strip, with individual paper fibres
// printed across it. It follows the same arch as the illustrated page.
const pageLift=(q,t)=>q*.014+.038*sin(pi*q)*Math.exp(-1.7*q)+.009*(1-Math.exp(-10*q))+.005*(1-t)**5*q**5/1.06
function edgeMaterial(){
 const c=document.createElement('canvas');c.width=256;c.height=128
 const ctx=c.getContext('2d')
 ctx.fillStyle='#e9d1a3';ctx.fillRect(0,0,256,128)
 for(let j=0;j<128;j++){
  const f=sin(j*37)*.5+.5
  ctx.fillStyle='rgba(102,55,22,'+(.035+f*f*.32)+')'
  ctx.fillRect(0,j,256,1)
 }
 const map=new T.CanvasTexture(c);map.name='Laid paper';map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 return mat(0xfff8ed,.87,0,{map})
}
function pageBlock(g,s,m){
 for(let panel=0;panel<3;panel++){
  const geo=new T.PlaneGeometry(1,1,28,1),{position:p,uv}=geo.attributes
  for(let i=0;i<p.count;i++){
   const f=uv.getX(i),h=uv.getY(i)
   const q=panel===2?1:f,t=panel===2?f:panel
   p.setXYZ(i,s*q*.238,.008+h*(.0225+1.06*pageLift(q,t)),(.5-t)*.317)
  }
  geo.computeVertexNormals()
  const flip=panel===2?s<0:(panel===0?s<0:s>0)
  if(flip){
   const index=geo.index.array
   for(let j=0;j<index.length;j+=3){const k=index[j];index[j]=index[j+1];index[j+1]=k}
   geo.computeVertexNormals()
  }
  mesh(g,geo,m)
 }
}
function writingSet(g){
 const pad=mat(0x154442,.7,.03,{bumpMap:patinated.map,bumpScale:.0008})
 const blotter=group(g,'Leather writing pad',.139,.828,-1.211)
 box(blotter,pad,0,0,0,.812,.006,.577,.003)
 for(const s of [-1,1])for(const d of [0,.007]){
  box(blotter,brass,0,.0033,s*(.27-d),.775-d*2,.0006,.0016)
  box(blotter,brass,s*(.387-d),.0033,0,.0016,.0006,.54-d*2)
  for(const t of [-1,1])hoop(blotter,brass,s*(.364-d),.0034,t*(.246-d),.011,.001,20).rotation.x=pi/2
 }
 const opened=group(g,'Field notes',.125,.832,-1.186);opened.rotation.y=.155
 box(opened,leather[0],0,.004,0,.496,.008,.335,.004)
 const cutPaper=edgeMaterial()
 for(const s of [-1,1]){
  pageBlock(opened,s,cutPaper)
  // Bound signatures arch above the spine. Keep printed surface tangents smooth.
  for(let k=0;k<=6;k++){
   const geo=new T.PlaneGeometry(1,1,28,6),{position:p,uv}=geo.attributes
   for(let i=0;i<p.count;i++){
    const u=uv.getX(i),q=s>0?u:1-u,t=uv.getY(i)
    const arch=pageLift(q,t)
    p.setXYZ(i,s*q*(.237+.003*cos(k*2)),.008+.004*k+arch*(.28+.13*k),(.5-t)*(.316+.003*cos(k)))
   }
   geo.computeVertexNormals()
   mesh(opened,geo,k===6?folio[s>0?1:0]:paper)
  }
  box(opened,paper,.12*s,.018,0,.234,.02,.311,.003)
 }
 const silk=mat(0x9c2821,.66)
 tube(opened,silk,[[-.07,.046,.121],[-.076,.046,.153],[-.08,.019,.17],[-.076,.004,.198]],.004,15,5)
 const pen=group(g,'Fountain pen',.454,.84,-1.202)
 pen.rotation.y=.29
 rod(pen,iron,[0,0,-.083],[0,0,.058],.009,.008,16)
 for(const z of [-.076,-.049,.034,.055])rod(pen,gold,[0,0,z],[0,0,z+.003],.0096)
 rod(pen,gold,[0,0,.058],[0,0,.082],.006,.0006)
 box(pen,gold,0,.009,-.054,.003,.002,.052)
 const ink=group(g,'Inkwell',.64,.826,-1.139)
 box(ink,iron,0,.04,0,.093,.08,.093,.016)
 cyl(ink,patinated,0,.087,0,.032,.022)
 cyl(ink,gold,0,.099,0,.035,.006)
 oval(ink,bronze,0,.109,0,.015,.012,.015)
}
function chair(g){
 for(const x of [-1,1])for(const z of [-1,1]){
   const f=group(g,'Chair leg',x*.23,0,z*.2);f.rotation.z=x*.108;f.rotation.x=-z*.097
   turned(f,0,0,.45,.029)
 }
 for(const s of [-1,1]){
  rod(g,wood,[-.216,.162,s*.182],[.216,.162,s*.182],.015)
  rod(g,wood,[s*.213,.189,-.187],[s*.213,.189,.187],.016)
 }
 box(g,oak,0,.458,0,.527,.059,.464,.028)
 for(let i=-3;i<=3;i++){
  let t=i/3
  const lower=v(t*.224,.46,.18),upper=v(t*.265,1.023-.063*t*t,.269-.059*t*t)
  const span=upper.sub(lower),h=span.length(),r=i%3===0?.018:.011
  const profile=[[0,0],[1.23,0],[1.21,.085],[1.44,.112],[1.24,.134],[.79,.16],[.75,.38],[.86,.8],[1.02,.872],[1.29,.9],[1.03,.92],[1.16,1],[0,1]]
  const spindle=lathe(g,wood,...lower.toArray(),profile.map(([a,b])=>[a*r,b*h]),12)
  spindle.quaternion.setFromUnitVectors(v(0,1,0),span.normalize())
 }
 tube(g,wood,[[-.262,.946,.207],[-.244,1.009,.232],[0,1.054,.265],[.244,1.009,.232],[.262,.946,.207]],.036,30,12)
 tube(g,oak,[[-.249,.87,.206],[0,.908,.252],[.249,.87,.206]],.014)
}
function buildLamp(g){
 lathe(g,brass,0,0,0,[[0,0],[.132,0],[.134,.022],[.122,.036],[.08,.043],[.056,.059],[.024,.082],[.022,.369],[0,.369]])
 for(const y of [.084,.333])cyl(g,gold,0,y,0,.031,.041)
 for(const [r,y] of [[.133,.017],[.118,.036],[.067,.05],[.035,.085],[.025,.121],[.025,.298],[.031,.326]]){
  hoop(g,patinated,0,y,0,r,.0035).rotation.x=pi/2
 }
 cyl(g,patinated,0,.208,0,.023,.174,.022)
 for(const y of [.12,.296])hoop(g,gold,0,y,0,.025,.003).rotation.x=pi/2
 for(const x of [-.018,.018])rod(g,gold,[x,.374,0],[x-.252,.537,.077],.008)
 oval(g,gold,0,.374,0,.036);oval(g,brass,-.246,.531,.077,.029)
 for(const [x,y,z] of [[0,.374,0],[-.246,.531,.077]]){
  rod(g,bronze,[x,y,z+.014],[x,y,z+.04],.02,.018,16)
  rod(g,gold,[x,y,z+.04],[x,y,z+.043],.013,.013,8)
  box(g,black,x,y,z+.043,.014,.002,.001).rotation.z=.57
 }
 const f=group(g,'Enamel shade',-.26,.516,.077);f.rotation.z=-.34;f.rotation.x=-.22
 lathe(f,jade,0,0,0,[[.169,-.149],[.16,-.11],[.139,-.069],[.095,-.03],[.052,-.023],[.027,.012],[0,.025]],38)
 cyl(f,patinated,0,.014,0,.044,.042,.031,28)
 for(const [y,r] of [[.026,.036],[-.021,.063],[-.14,.168]])hoop(f,brass,0,y,0,r,.003).rotation.x=pi/2
 hoop(f,gold,0,-.148,0,.169,.006).rotation.x=pi/2
 cyl(f,hot,0,-.145,0,.164,.006,.163,32)
 oval(f,hot,0,-.158,0,.058,.036,.058)
}
function coffee(g){
 lathe(g,ivory,0,.001,0,[[0,0],[.067,0],[.079,.006],[.107,.013],[.116,.019],[.117,.022],[.114,.025],[.085,.018],[.069,.015],[0,.015]],54)
 hoop(g,patinated,0,.025,0,.114,.0017,64).rotation.x=pi/2
 hoop(g,gold,0,.042,0,.059,.0014,44).rotation.x=pi/2
 lathe(g,ivory,0,.016,0,[[0,0],[.048,0],[.055,.012],[.063,.045],[.066,.136],[.062,.138],[.058,.131],[.054,.052],[0,.039]],36)
 hoop(g,gold,0,.152,0,.064,.002).rotation.x=pi/2
 tube(g,ivory,[[-.06,.129,0],[-.096,.126,0],[-.099,.081,0],[-.053,.053,0]],.009,20,10)
 cyl(g,0x35180c,0,.14,0,.059,.001)
}
// Spines are mapped individually so each book still has depth and rounded
// shoulders. The same map is rotated for the desk's horizontal folios.
function volume(g,x,y,z,w,h,slot){
 const depth=.213
 box(g,paper,x,y+.5*h,z-depth*.51,w-.007,h-.009,depth-.019,.002)
 for(const side of [-1,1]){
  box(g,leather[slot],x+side*(w*.5-.002),y+h*.5,z-depth*.5,.004,h,depth,.001)
 }
 const back=box(g,bindings,x,y+h*.5,z-.002,w,h,.022,.01)
 const {position:P,uv}=back.geometry.attributes
 const [a,b]=spineLayout[slot]
 for(let i=0;i<P.count;i++){
  const t=.5+P.getX(i)/w
  uv.setXY(i,a+(b-a)*t,.014+.972*(.5+P.getY(i)/h))
 }
}
function pencils(g){
 const penbox=group(g,'Writing tools',.843,.825,-1.183)
 lathe(penbox,patinated,0,0,0,[[0,0],[.044,0],[.046,.004],[.043,.008],[.04,.018],[.043,.126],[.045,.13],[.041,.133],[.039,.124],[.036,.015],[0,.014]],28)
 for(const y of [.014,.121,.129])hoop(penbox,gold,0,y,0,.043,.0017,30).rotation.x=pi/2
 for(let j=0;j<20;j++){
  const a=j*tau/20
  rod(penbox,brass,[.04*cos(a),.018,.04*sin(a)],[.043*cos(a),.118,.043*sin(a)],.001,.001,5)
 }
 const sticks=[0xba5416,0xe4a337,0x18544b,0x9e3c20,0xbb874a,0x322b23,0xe6b967]
 for(let i=0;i<sticks.length;i++){
  const a=i*2.39996,h=.196+.065*(.5+.5*sin(i*1.79)),r=.045+.014*cos(i)
  const stem=y=>[y*r*cos(a),.02+(h-.02)*y,y*r*sin(a)]
  rod(penbox,sticks[i],stem(.36),stem(1),.0047,.0047,6)
  rod(penbox,0xe6c590,stem(1),stem(1.056),.0047,.001,6)
  rod(penbox,black,stem(1.056),stem(1.074),.0011,.0001,6)
 }
}
function shelving(g){
 for(const s of [-1,1])box(g,dark,s*.46,1.288,0,.062,2.576,.554,.008)
 box(g,dark,0,1.25,-.27,.96,2.5,.055)
 box(g,wood,0,2.554,0,1.027,.105,.63,.011)
 box(g,oak,0,2.492,0,1,.04,.589,.008)
 box(g,wood,0,.375,0,.92,.75,.51,.01)
 for(const s of [-1,1]){
  box(g,dark,s*.211,.385,.262,.394,.613,.028,.012)
  box(g,wood,s*.211,.385,.282,.324,.539,.016,.008)
  oval(g,gold,.081*s,.41,.311,.024)
 }
 for(let j=0;j<5;j++){
  let y=.75+j*.355
  box(g,wood,0,y,0,.95,.038,.56,.006)
  box(g,oak,0,y,.278,.96,.025,.026,.005)
  box(g,brass,0,y,.292,.96,.003,.003)
  for(let x=-.42;x<.375;){
   let w=.041+.049*rnd(),h=.194+.136*rnd(),z=.199+rnd()*.06
   const slot=Math.floor(rnd()*8)
   volume(g,x+w/2,y+.019,z,w-.002,h,slot)
   x+=w
  }
 }
}
const greens=[0x8a983c,0x556b25,0x345129,0x99a940].map(c=>{
 const m=mat(c,.56,0,{side:T.DoubleSide,vertexColors:true});m.finish='leaf';return m
})
function plant(g,x,y,z,size,hanging=false){
 lathe(g,porcelain,x,y,z,[[0,0],[.64*size,0],[size,1.41*size],[1.06*size,1.43*size],[1.06*size,1.62*size],[0,1.62*size]])
 for(const [r,h] of [[1.026,1.42],[1.058,1.56],[.696,.082]])hoop(g,patinated,x,y+h*size,z,r*size,size*.025).rotation.x=pi/2
 cyl(g,0x2f2016,x,y+1.625*size,z,.96*size,.008)
 for(let j=0;j<(hanging?14:9);j++){
   const angle=j*2.4,dx=sin(angle)*size,dz=cos(angle)*size
   const o=y+1.65*size,H=1.5+rnd(),drop=hanging&&j<5
   const point=t=>[x+dx*t*1.76,o+size*(H*Math.sin(t*2.54)-(drop?4.1:1.23)*t*t),z+(drop?2.38*size:dz*1.71)*Math.sin(t*1.68)]
   tube(g,0x4f632b,[point(0),point(.25),point(.5),point(.8),point(1)],.004,10,5)
   for(let i=1;i<6;i++){
    let [a,b,c]=point(i*.2)
    const geo=new T.PlaneGeometry(1,1,6,9),{position:P,uv}=geo.attributes,tones=[]
    for(let j=0;j<P.count;j++){
     const u=uv.getX(j)*2-1,t=uv.getY(j)
     const shape=Math.pow(Math.sin(t*pi),.68)*(.845-.49*t)
     const y=.21*sin(t*3.48)-.34*t*t+.19*Math.abs(u)*shape
     P.setXYZ(j,u*shape,y,t*1.24)
     const shade=(Math.abs(u)<.05?1.45:.79+.2*t)+.09*sin(t*22)
     tones.push(shade,shade,shade*.86)
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(tones,3))
    geo.computeVertexNormals()
    const l=mesh(g,geo,pick(greens),a,b,c)
    l.scale.setScalar(size*(.638+.25*rnd()))
    l.rotation.order='YXZ'
    l.rotation.set(.95*rnd()-.34,angle+(i%2?-1.15:1.15),rnd()-.5)
   }
 }
}
function book(g,x,y,z,w,h,d,col){
 box(g,paper,x,y+h*.5,z,w-.018,h-.007,d-.012)
 for(let f of [0,h])box(g,col,x,y+f,z,w,.006,d)
 box(g,col,x,y+.5*h,z+.5*d,w,h,.013,.004)
 for(let s of [-1,1]){
  for(const r of [.36,.402])box(g,patinated,x+w*r*s,y+.5*h,z+.51*d+.005,.004,h,.005)
  box(g,brass,x,y+h+.0032,z+s*d*.432,w*.91,.001,.0016)
  box(g,brass,x+w*.455*s,y+h+.0032,z,.0016,.001,d*.864)
 }
 box(g,bronze,x,y+.5*h,z+.5*d+.007,w*.436,h*.68,.001)
 box(g,brass,x,y+.5*h,z+.5*d+.008,w*.3,.002,.001)
}
function decorate(g){
 for(let j=0;j<3;j++){
   let x=-.36+j*.623,y=1.85,w=j===1?.657:.388,h=j===1?1.024:.626
   box(g,dark,x,y,-1.964,w+.041,h+.041,.076,.009)
   box(g,gold,x,y,-1.92,w,h,.019,.006)
   box(g,wood,x,y,-1.908,w-.019,h-.019,.017)
   mesh(g,new T.PlaneGeometry(w-.064,h-.066),prints[j],x,y,-1.896)
 }
 plant(g,2.1,2.61,-1.49,.117,true);plant(g,-2.359,.851,.078,.097,true)
 for(const [y,w,c] of [[.85,.32,leather[0]],[.904,.274,leather[4]]]){
  const b=group(g,'Window books',-2.352,y,-.716)
  b.rotation.y=pi/2+.075*sin(y*34)
  book(b,0,0,0,w,.054,.174,c)
 }
 book(g,.693,.826,-1.558,.33,.055,.208,leather[2])
 book(g,.704,.881,-1.555,.286,.039,.192,leather[3])
 book(g,.679,.92,-1.553,.308,.057,.205,leather[1])
 pencils(g)
 for(let j=0;j<5;j++){
   const book=group(g,'Desk reference',.04+j*.068,.826,-1.51)
   book.scale.z=.85
   volume(book,0,0,0,.066,.214+.03*sin(j*3.4),[5,3,0,1,2][j])
 }
 writingSet(g)
 const flowers=group(g,'Wildflowers',-.35,.825,-1.528)
 lathe(flowers,porcelain,0,0,0,[[0,0],[.055,0],[.059,.009],[.057,.017],[.072,.035],[.089,.073],[.092,.097],[.087,.129],[.069,.158],[.044,.172],[.035,.189],[.034,.208],[.048,.222],[.035,.228],[.029,.203],[.029,.157]],44)
 for(const [y,r] of [[.015,.057],[.022,.062],[.145,.08],[.186,.037],[.222,.047]])hoop(flowers,patinated,0,y,0,r,.0026).rotation.x=pi/2
 for(let j=0;j<19;j++){
  const phi=2.4*j,d=Math.sqrt(j/18),a=.225*d*sin(phi),b=.573-.158*d+.092*rnd(),c=.139*d*cos(phi)
  const stem=t=>[a*t*(.63+t*.37),.192+(b-.192)*(1.32*t-.32*t*t),c*t]
  tube(flowers,0x667032,[stem(0),stem(.3),stem(.66),stem(1)],.00165,9,4)
  for(let k=0;k<3;k++){
   const [x,y,z]=stem(.26+k*.19)
   const f=k%2?1:-1
   // Thin, ribbed leaves taper to the stem. The central vein lifts into the light.
   const leaf=new T.PlaneGeometry(1,1,4,7),{position:P,uv}=leaf.attributes,tone=[]
   for(let i=0;i<P.count;i++){
    const u=2*uv.getX(i)-1,t=uv.getY(i),width=Math.pow(Math.max(0,sin(t*pi)),.83)*(.57-.22*t)
    P.setXYZ(i,u*width,t,.51*width*(.7-Math.abs(u))+.27*sin(t*3.62+k))
    const q=(Math.abs(u)<.12?1.25:.71)+.19*t
    tone.push(q,q,q*.76)
   }
   leaf.setAttribute('color',new T.Float32BufferAttribute(tone,3));leaf.computeVertexNormals()
   const shoot=mesh(flowers,leaf,greens[(j+k)%4],x,y,z)
   shoot.scale.set(.021+.005*sin(phi),.059+.012*cos(k+phi),.027)
   shoot.rotation.order='YXZ'
   shoot.rotation.set(.49*cos(phi+k),phi*.57,-f*(.79+.29*sin(k+phi)))
  }
  const head=group(flowers,'Flower',a,b,c)
  head.rotation.set(-.35-rnd()*.73,.76*sin(phi),phi)
  const petal=j%4===0?0xffdf83:0xffba14
  for(let k=0;k<8;k++){
   const angle=k*tau/8
   const o=oval(head,petal,.013*sin(angle),.013*cos(angle),.002,.006,.013,.003,7)
   o.rotation.order='ZXY';o.rotation.z=-angle;o.rotation.x=.27+.19*cos(phi+angle);o.scale.multiplyScalar(.83+.216*sin(phi)+.062*cos(angle*3))
  }
  oval(head,0xbc620b,0,0,.004,.007,.007,.006,8)
  for(const o of [...head.children]){o.updateMatrix();o.applyMatrix4(new T.Matrix4().makeRotationFromEuler(head.rotation));o.position.add(head.position);flowers.add(o)}
  flowers.remove(head)
 }
 // Keep the braided lead tangent to the floor and finish it in a Bakelite plug.
 const outlet=group(g,'Bakelite socket',-1.58,.102,-1.929)
 box(outlet,patinated,0,0,0,.104,.115,.009,.004)
 box(outlet,iron,0,0,.006,.092,.103,.009,.004)
 for(const s of [-1,1]){
  oval(outlet,brass,s*.034,s*.039,.011,.005,.005,.002,10)
  box(outlet,black,s*.034,s*.039,.013,.006,.001,.0005).rotation.z=.64
 }
 rod(outlet,patinated,[0,0,.011],[0,0,.019],.037,.033,24)
 rod(outlet,black,[0,0,.018],[0,0,.047],.029,.025,24)
 for(const d of [.02,.024,.039,.043])hoop(outlet,bronze,0,0,d,.026,.0015,20)
 rod(outlet,iron,[0,0,.046],[0,0,.065],.014,.008,12)
 const lead=[[-1.16,.041,-.04],[-1.278,.018,-.221],[-1.34,.0075,-.32],
  [-1.23,.0075,-.68],[-1.48,.0075,-1.16],[-1.58,.0075,-1.65],
  [-1.616,.013,-1.74],[-1.59,.075,-1.805],[-1.58,.102,-1.84],[-1.58,.102,-1.866]]
 const power=tube(g,black,lead,.007,64,8)
 const pos=power.geometry.attributes.position
 for(let i=0;i<pos.count;i++)pos.setY(i,Math.max(.0002,pos.getY(i)))
}
