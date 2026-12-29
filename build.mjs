import {sourceHash} from './src/field/grid-code.js'
import {createHash} from 'node:crypto'
import {fingerprint} from './bake/config.mjs'
import {build} from 'esbuild'
import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs'
if(sourceHash!==createHash('sha256').update(read('src/field/grid.c')).digest('hex'))throw Error('Run node build-grid.mjs after editing grid.c.')
const manifest=JSON.parse(read('assets/scene.json','utf8'))
if(manifest.inputs!==fingerprint())throw Error('Scene inputs changed. Run sh bake/run.sh before building.')
const code=(await build({entryPoints:['src/start.js'],write:false,bundle:true,minify:true,format:'iife',target:'es2021',loader:{'.webp':'dataurl'},legalComments:'inline'})).outputFiles[0].text
mkdirSync('dist',{recursive:true})
write('dist/Invisible-Air-3D.html',read('src/index.html','utf8').replace('/*STYLE*/',()=>['style','chrome'].map(name=>read('src/'+name+'.css','utf8')).join('\n')).replace('/*APP*/',()=>code.replace(/<\/script/gi,'<\\/script')))

// Pages publishes only the self-contained application and its dependency notice.
if(process.argv.includes('--pages')){
 mkdirSync('docs',{recursive:true})
 write('docs/index.html',read('dist/Invisible-Air-3D.html'))
 write('docs/THREE-LICENSE.txt',read('THREE-LICENSE.txt'))
 write('docs/.nojekyll','')
}
