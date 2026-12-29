// Expand triangle indices in draw order and compare the bit patterns of
// every rendered attribute, including UV seams, light maps and thermal IDs.
const pw=require(process.env.PW_PATH||'playwright-core'),path=require('node:path')
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict')
const [engine='chromium',before,after='dist/Invisible-Air-3D.html']=process.argv.slice(2)
if(!before)throw Error('node geometry-check.cjs chromium before.html [after.html]')
;(async()=>{
 const b=await pw[engine].launch(require('./launch-options.cjs')(engine))
 try{
  let reference
  for(const file of [before,after]){
   const p=await b.newPage({viewport:{width:1024,height:768},reducedMotion:'reduce'})
   await p.goto(pathToFileURL(path.resolve(file)).href+'#view-1')
   await p.waitForFunction(()=>window.ready,null,{timeout:90000})
   const {meshes,stats}=await p.evaluate(async()=>{
    const data=[],stats={triangles:0,vertices:0,bytes:0,attributes:0,meshes:0}
    const unique=new Set()
    air.room.root.traverse(o=>{if(o.isMesh)data.push(o)})
    const meshes=[]
    for(const o of data){
     const g=o.geometry,ix=g.index?.array,n=ix?.length??g.attributes.position.count
     const checks={}
     for(const [name,a] of Object.entries(g.attributes)){
      const d=a.itemSize,step=a.array.BYTES_PER_ELEMENT*d
      const raw=new Uint8Array(a.array.buffer,a.array.byteOffset,a.array.byteLength)
      const bytes=ix?new Uint8Array(n*step):raw
      if(ix)for(let i=0;i<n;i++)for(let j=0;j<step;j++)bytes[i*step+j]=raw[ix[i]*step+j]
      const digest=await crypto.subtle.digest('SHA-256',bytes)
      checks[name]=[d,a.normalized,a.array.constructor.name,Array.from(new Uint8Array(digest)).map(b=>b.toString(16).padStart(2,'0')).join('')]
      if(!unique.has(g))stats.bytes+=raw.byteLength
      stats.attributes++
     }
     if(!unique.has(g))stats.bytes+=ix?.byteLength??0
     unique.add(g)
     stats.meshes++;stats.triangles+=n/3;stats.vertices+=g.attributes.position.count
     meshes.push([o.name,n,checks])
    }
    return {meshes,stats}
   })
   console.log(file,stats)
   if(!reference)reference=meshes
   else{
    assert.equal(meshes.length,reference.length)
    for(let i=0;i<meshes.length;i++)assert.deepEqual(meshes[i],reference[i])
    console.log('All expanded attributes in triangle order are byte-identical.')
   }
   await p.close()
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
