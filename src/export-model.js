import * as T from 'three'
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'

// A standard glTF v2 occlusion texture travels with the complete room. The
// standalone gallery assets should not carry shadows of neighbouring props.
function occlusion(room){
 const image=room.transport.shade.image
 const canvas=document.createElement('canvas')
 canvas.width=image.width;canvas.height=image.height+2
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)
 ctx.drawImage(image,0,0)
 const pixels=ctx.getImageData(0,0,image.width,image.height),data=pixels.data
 for(let i=0;i<data.length;i+=4)data[i+2]=data[i+1]=data[i]
 ctx.putImageData(pixels,0,0)
 const map=new T.CanvasTexture(canvas)
 map.channel=1;map.flipY=false;map.name='Static room visibility'
 map.minFilter=map.magFilter=T.LinearFilter
 return map
}
export function interchange(root,room,inRoom){
 const ao=inRoom?occlusion(room):null
 const mats=new Map()
 root.traverse(o=>{
  if(!o.isMesh)return
  const geo=new T.BufferGeometry(),attrs=o.geometry.attributes
  for(const a of ['position','normal','uv','color'])if(attrs[a])geo.setAttribute(a,attrs[a])
  if(o.geometry.index)geo.setIndex(o.geometry.index)
  // The geometry snapshot and the live view share materials. Keep animated
  // tints and switched emission out of an export, even after closing the drapes.
  if(o.material===room.leafView||o.material===room.hot){
   const original=o.material
   o.material=original.clone()
   if(original===room.leafView)o.material.color.setScalar(.818)
   if(original===room.hot)o.material.emissiveIntensity=1.89
  }
  if(ao&&attrs.atlasUv){
   const lm=attrs.atlasUv.clone()
   for(let i=0;i<lm.count;i++){
    if(lm.getX(i)<0)lm.setXY(i,.5,1-.5/ao.image.height)
    else lm.setY(i,lm.getY(i)*ao.image.width/ao.image.height)
   }
   geo.setAttribute('uv1',lm)
   if(!mats.has(o.material)){
    const m=o.material.clone()
    m.name=(o.material.finish||o.material.map?.name||(m.metalness>.32?'metal':'surface'))+' '+m.color.getHexString()
    m.aoMap=ao;m.aoMapIntensity=.81
    mats.set(o.material,m)
   }
   o.material=mats.get(o.material)
  }
  // Preserve normal and UV seams. Only identical vertex tuples are shared.
  o.geometry=geo.index?geo:mergeVertices(geo,.000001)
 })
 return root
}
