import encoded from './grid-code.js'
// Each World owns a separate, fixed, non-shared WebAssembly memory.
// Only the compiled code is shared. A disabled or unavailable WebAssembly
// implementation must leave the ordinary JS solver fully operational.
let program
function compile(){
 try{
  const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))
  return new WebAssembly.Module(bytes)
 }catch{return null}
}
export function bindGrid(w,rows,solid,weights){
 if(program===undefined)program=compile()
 if(!program)return null
 try{
  const kernel=new WebAssembly.Instance(program).exports
  const size=solid.length
  if(rows.length>kernel.rowLimit()||size!==30720)return null
  let addr=kernel.getGrid()
  const buf=kernel.memory.buffer
  const alloc=(type,n)=>{
   const view=new type(buf,addr,n);addr+=view.byteLength;return view
  }
  // Match the layout of Grid in grid.c, with no per-step copies.
  const fields={}
  for(const k of ['u','v','w','t','p','d','A','B','C','D'])fields[k]=alloc(Float32Array,size)
  alloc(Float32Array,size).set(weights)
  alloc(Uint8Array,size).set(solid)
  alloc(Int32Array,kernel.rowLimit()).set(rows)
  const east=alloc(Float64Array,24*32),north=alloc(Float64Array,40)
  Object.assign(w,fields)
  const t=w.t
  return {east,north,transport:()=>kernel.transport(rows.length,+(w.t!==t)),project:()=>kernel.project(rows.length)}
 }catch{return null}
}
