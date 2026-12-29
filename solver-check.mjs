import {World as New} from './src/physics.js'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
if(!process.argv[2])throw Error('Usage: node solver-check.mjs ../older/src/physics.js')
const {World:Old}=await import(pathToFileURL(path.resolve(process.argv[2])).href)
import assert from 'node:assert/strict'
const config={fan:3,sweep:120,period:4,heat:100,cup:90,window:85,seated:true,lamp:1}
const rooms=[new Old(),new New()].map(w=>Object.assign(w,config))
const timings=[[],[]], med=a=>a.sort((x,y)=>x-y)[a.length>>1]
for(let i=0;i<10;i++){
 for(const k of i%2?[0,1]:[1,0]){
  const w=rooms[k]
  w.curtain=i%2===0?0:1
  w.outside=i%3===0?-5:36
  if(i%4===0)w.tap()
  const begin=performance.now()
  for(let n=0;n<72;n++)w.advance()
  const time=(performance.now()-begin)/72
  if(i>0)timings[k].push(time)
 }
 const [a,b]=rooms
 for(const key of ['u','v','w','t','thermal','dust','seed','count','wind','lit'])assert.deepEqual(a[key],b[key])
}
console.log('PASS 720 simulation steps, 10 bit-identical checkpoints')
console.log(JSON.stringify({medianStepMs:timings.map(med),measurements:timings}))
