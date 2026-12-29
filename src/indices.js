import {BufferAttribute} from 'three'

// After batching, compact duplicate vertices in rigid geometry.
// Hash positions, then compare every attribute
// byte-for-byte so UV seams, normals and per-face colour survive untouched.
export function indexRigid(room){
 const dynamic=new Set(room.drapes.map(d=>d.fabric.geometry))
 const seen=new Set()
 let table=new Uint32Array(0),links=new Uint32Array(0)
 room.root.traverse(o=>{
  const g=o.geometry
  if(!o.isMesh||dynamic.has(g)||seen.has(g)||g.groups.length||
    Object.keys(g.morphAttributes).length||g.drawRange.start||Number.isFinite(g.drawRange.count))return
  seen.add(g)
  const attrs=Object.values(g.attributes),position=g.attributes.position
  const n=position?.count
  if(!n||n<48||attrs.some(a=>a.isInterleavedBufferAttribute||a.isInstancedBufferAttribute||a.count!==n||!(a.array instanceof Float32Array)))return
  const arrays=attrs.map(a=>new Uint32Array(a.array.buffer,a.array.byteOffset,a.array.length))
  const sizes=attrs.map(a=>a.itemSize),p=arrays[attrs.indexOf(position)]
  const size=1<<Math.ceil(Math.log2(2*n)),mask=size-1
  if(table.length<size)table=new Uint32Array(size)
  else table.fill(0,0,size)
  if(links.length<n)links=new Uint32Array(n)
  const old=g.index?.array
  if(old){
   links.fill(0xffffffff,0,n)
   for(let j=0;j<old.length;j++)links[old[j]]=0
  }
  let used=0
  for(let i=0;i<n;i++){
   if(old&&links[i]===0xffffffff)continue
   const k=i*3
   let h=Math.imul(p[k],73856093)^Math.imul(p[k+1],19349663)^Math.imul(p[k+2],83492791)
   h=(h^h>>>16)&mask
   next:while(table[h]){
    const j=table[h]-1
    for(let a=0;a<arrays.length;a++){
     const data=arrays[a],d=sizes[a]
     for(let c=0;c<d;c++){
      if(data[i*d+c]!==data[j*d+c]){h=(h+1)&mask;continue next}
     }
    }
    links[i]=j;break
   }
   if(table[h])continue
   table[h]=used+1;links[i]=used
   if(used!==i){
    for(let a=0;a<arrays.length;a++){
     const data=arrays[a],d=sizes[a]
     for(let c=0;c<d;c++)data[used*d+c]=data[i*d+c]
    }
   }
   used++
  }
  // Compact copies prevent the original triangle arrays from staying alive.
  if(used===n)return
  for(const attr of attrs){
   attr.array=attr.array.slice(0,used*attr.itemSize)
   attr.count=used
  }
  const Index=used>=65535?Uint32Array:Uint16Array
  const order=new Index(old?.length??n)
  if(old)for(let j=0;j<old.length;j++)order[j]=links[old[j]]
  else order.set(links.subarray(0,n))
  g.setIndex(new BufferAttribute(order,1))
 })
}
