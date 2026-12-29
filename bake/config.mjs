import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
// File digest only: flag stale bakes when geometry, materials or the solver change.
export function fingerprint(){
 const digest=createHash('sha256')
 for(const name of ['src/model.js','src/charts.js','bake/scene.js','bake/trace.hpp','bake/cloth.hpp','bake/bake.cpp','bake/probes.hpp','assets/atelier.webp','assets/study.webp','assets/patina.webp','package-lock.json']){
  digest.update(readFileSync(name))
 }
 return digest.digest('hex')
}
