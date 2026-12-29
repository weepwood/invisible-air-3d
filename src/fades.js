// Transitions run on the display clock, including while the experiment is
// paused. Only four small uniforms change. The solver, sample selection and
// history buffers are independent of these weights.
export function layerFades(){
 const names=['dust','steam','wind','heat']
 const alpha=Object.fromEntries(names.map(k=>[k,{value:0}]))
 const visible={},pending=new Map()
 const holder=(state,k)=>k==='steam'?state.look:state.layers
 function set(state,k,on,animate,now=performance.now()){
  const data=holder(state,k)
  if(on===data[k])return
  const from=pending.has(k)?alpha[k].value:+data[k]
  data[k]=on
  if(animate&&from!==+on)pending.set(k,{from,to:+on,now})
  else pending.delete(k)
 }
 function sample(state,now){
  for(const k of names){
   const to=+holder(state,k)[k],f=pending.get(k)
   let value=to
   if(f){
    const t=Math.max(0,(now-f.now)/210)
    if(t>=1||f.to!==to)pending.delete(k)
    else value=f.from+(to-f.from)*t*t*(3-2*t)
   }
   alpha[k].value=value
   visible[k]=!!to||value>0
  }
  return visible
 }
 return {alpha,set,sample,finish:()=>pending.clear(),get active(){return pending.size>0}}
}
