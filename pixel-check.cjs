const pw=require(process.env.PW_PATH||'playwright-core'),path=require('node:path'),{pathToFileURL}=require('node:url'),fs=require('node:fs'),assert=require('node:assert/strict')
const engine=process.argv[2]||'webkit'
if(!process.argv[3])throw Error('Usage: node pixel-check.cjs webkit older.html [newer.html]')
fs.mkdirSync('test-output/pixels',{recursive:true})
;(async()=>{
 const b=await pw[engine].launch(require('./launch-options.cjs')(engine))
 const set=['idle','dust','air','fan','fan2','closed','sash','window','heat','cold','still','reuse','again']
 set.push('combined','squall','desk','windowDetail','fanDetail','closedHeat','dim','reopen','settled')
 const results=[],errors=[]
 try{
  for(const [idx,file] of [process.argv[3],process.argv[4]||'dist/Invisible-Air-3D.html'].entries()){
   const p=await b.newPage({viewport:{width:1120,height:744},reducedMotion:'reduce'})
   await p.route(/^https?:/,r=>{errors.push(r.request().url());r.abort()})
   p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(Number(process.env.UI_TIMEOUT)||60000)
   await p.goto(pathToFileURL(path.resolve(file)).href+'#view-1');await p.waitForFunction(()=>window.ready)
   const snap=async name=>{
    const res=await p.evaluate(async(name)=>{
     const {state:s,ui,renderer:r}=air
     const w=s.w
     const go=n=>{for(let i=0;i<n;i++)air.advance()}
     switch(name){
      case 'dust':go(80);break
      case 'air':s.layers.wind=true;go(14);break
      case 'fan':w.fan=3;w.sweep=90;go(41);break
      case 'fan2':go(86);break
      case 'closed':w.curtain=0;w.lamp=0;go(22);break
      case 'sash':w.window=74;w.lamp=true;go(14);break
      case 'window':w.curtain=1;go(20);break
      case 'heat':s.layers.heat=true;w.heat=95;go(75);break
      case 'cold':w.outside=-5;w.window=100;go(70);break
      case 'still':w.fan=0;w.window=0;w.heat=0;s.layers.heat=false;go(152);break
      case 'reuse':go(30);break
      case 'again':go(13);break
      case 'combined':
       Object.assign(w,{fan:3,angle:5,sweep:90,period:7,window:75,lamp:true,heat:100,seated:true,bulbPower:100,cup:90,outside:14})
       s.layers.heat=true;s.look.trail=1.16;go(96);break
      case 'squall':
       w.sweep=120;w.period=4;w.outside=-5;w.window=100;s.look.trail=1.5;s.look.brightness=165;s.look.heat=120
       for(let i=0;i<4;i++){w.tap();air.fx.burst(w)}
       go(12);break
      case 'desk':air.setShot(2,false);go(43);break
      case 'windowDetail':air.setShot(4,false);go(26);break
      case 'fanDetail':air.setShot(3,false);go(30);break
      case 'closedHeat':w.curtain=0;air.setShot(0,false);go(31);break
      case 'dim':w.lamp=false;air.setShot(1,false);go(32);break
      case 'reopen':w.curtain=1;w.window=25;w.outside=36;go(45);break
      case 'settled':go(86);break
     }
     ui.sync()
     await new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(res))))
     return {src:r.domElement.toDataURL(),counts:{...air.fx.counts},traces:air.fx.root.getObjectByName('Air currents').geometry.drawRange.count,tick:w.tick,stats:air.backdrop?.stats,error:r.getContext().getError(),calls:r.info.render.calls}
    },name)
    assert.equal(res.error,0)
    if(!idx){results.push(res);return}
    const reference=results[set.indexOf(name)]
    assert.equal(reference.tick,res.tick)
    assert.deepEqual(reference.counts,res.counts)
    assert.equal(reference.traces,res.traces)
    const info=await p.evaluate(async ([old,now])=>{
     const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
     async function decode(src){
      const img=new Image();img.src=src;await img.decode()
      ctx.canvas.width=img.width;ctx.canvas.height=img.height
      ctx.drawImage(img,0,0)
      return ctx.getImageData(0,0,img.width,img.height).data
     }
     const a=await decode(old),b=await decode(now)
     let max=0,mean=0,delta=0,large=0,hit=0
     for(let i=0;i<a.length;i+=4){
      const q=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]),Math.abs(a[i+3]-b[i+3]))
      mean+=q;max=Math.max(max,q);if(q>0)hit++;if(q>3)delta++;if(q>20)large++
     }
     return {mean:+(mean*4/a.length).toFixed(4),hit,max,delta,large}
    },[reference.src,res.src])
    console.log(JSON.stringify({engine,name,tick:res.tick,counts:res.counts,traces:res.traces,calls:res.calls,original:reference.calls,...info}))
    if(process.env.STRICT==='1'?info.hit>0:info.mean>.12||info.large>1000){
     errors.push('Review '+name+' pixel differences')
     for(const [suffix,item] of [['ref',reference],['now',res]])fs.writeFileSync('test-output/pixels/'+engine+'-'+name+'-'+suffix+'.png',Buffer.from(item.src.split(',')[1],'base64'))
    }
   }
   for(const s of set)await snap(s)
   await p.close()
  }
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
