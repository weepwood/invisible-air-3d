import {fingerprint} from './config.mjs'
import {build} from 'esbuild'
import fs from 'node:fs'
import {createRequire} from 'node:module'
const pw=createRequire(import.meta.url)(process.env.PW_PATH||'playwright-core')
const samples=Number(process.env.SAMPLES||192)
if(!Number.isInteger(samples)||samples<6)throw Error('SAMPLES must be an integer >= 6')
fs.mkdirSync('cache',{recursive:true})
const code=(await build({entryPoints:['bake/scene.js'],bundle:true,write:false,format:'iife',loader:{'.webp':'dataurl'}})).outputFiles[0].text
const b=await pw.chromium.launch()
try{
 const page=await b.newPage({offline:true})
 page.on('pageerror',e=>console.error(e))
 page.on('console',m=>console.log(m.text().slice(0,300)))
 await page.addScriptTag({content:code})
 const [stats,dl]=await Promise.all([page.evaluate(()=>window.dump()),page.waitForEvent('download')])
 stats.inputs=fingerprint()
 stats.firstBounce=samples
 stats.secondBounce=Math.max(6,Math.floor(stats.firstBounce/4))
 stats.thirdBounce=Math.max(6,Math.floor(stats.firstBounce/12))
 stats.lampSamples=Math.min(48,Math.max(6,Math.floor(stats.firstBounce/3)))
 console.log(stats)
 await dl.saveAs('cache/scene.bin')
 fs.writeFileSync('cache/scene.json',JSON.stringify(stats,null,2)+'\n')
}finally{await b.close()}
