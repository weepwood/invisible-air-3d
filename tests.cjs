// Run browser checks in sequence to avoid timing races on a single GPU.
const {spawnSync}=require('node:child_process')
const path=require('node:path')
const entry=path.resolve(process.argv[3]||'dist/Invisible-Air-3D.html')
const engines=process.argv[2]?[process.argv[2]]:['webkit','chromium']
const tasks=['test','browser-check','motion-check','interact-check','probe-check','journey-check','coupling-check','resolution-check','direct-check','idle-check','playback-check','cadence-check','input-check','context-check','resources-check']
let bad=[]
for(const engine of engines){
 for(const name of tasks){
  console.log('---',engine,name,new Date().toISOString())
  const args=[name+'.cjs',...(name==='test'?[]:[engine]),entry]
  const result=spawnSync(process.execPath,args,{stdio:'inherit',env:{...process.env,TEST_BROWSER:engine}})
  if(result.status!==0)bad.push(engine+' '+name)
 }
}
if(bad.length){console.error('FAILED',bad);process.exitCode=1}
else console.log('PASS',engines.join(', '),tasks.length,'test suites per engine')
