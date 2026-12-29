const pw=require(process.env.PW_PATH||'playwright-core'),path=require('node:path'),assert=require('node:assert/strict'),fs=require('node:fs')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const engine=process.argv[2]||'webkit',fast=engine==='webkit'
 const out='test-output/'+engine+'-interaction'
 fs.mkdirSync(out,{recursive:true})
 const browser=await pw[engine].launch(require('./launch-options.cjs')(engine))
 try{
  const p=await browser.newPage({viewport:{width:fast?1440:1120,height:fast?900:750},hasTouch:true,reducedMotion:'reduce',offline:!fast})
  const errors=[]
  p.on('pageerror',e=>{errors.push(String(e));console.log(e)})
  p.on('console',e=>{if(e.type()==='error'){errors.push(e.text().slice(0,620));console.log(errors.at(-1))}})
  await p.route(/^https?:/,r=>{errors.push(r.request().url());r.abort()})
  p.setDefaultTimeout(Number(process.env.UI_TIMEOUT)||(fast?65000:115000))
  await p.goto(pathToFileURL(path.resolve(process.argv[3]||'dist/Invisible-Air-3D.html')).href)
  await p.waitForFunction(()=>window.ready||document.getElementById('load').innerText.includes('未能'))
  const ev=s=>p.evaluate(s)
  const ok=async s=>assert(await ev(s),s)
  const idle=()=>ev('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')
  const shot=async name=>{await idle();await p.screenshot({path:out+'/'+name+'.png'})}
  const click=require('./actions.cjs')(p),tap=require('./actions.cjs')(p,true),key=k=>p.keyboard.press(k)
  const checkLayout=async()=>{
   const reports=await ev(`(()=>{
    const bad=[]
    const groups=[['#layers','#tools','#dial'],['#summary','nav'],['#viewButton','#labs','#more']]
    for(const row of groups){
     const boxes=row.map(s=>document.querySelector(s).getBoundingClientRect())
     for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
      const a=boxes[i],b=boxes[j]
      if(!a.width||!b.width)continue
      if(Math.min(a.right,b.right)>Math.max(a.left,b.left)+.2&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+.2)bad.push([row[i],row[j]])
     }
    }
    for(const el of document.querySelectorAll('header button,#deck button,#views button,#editor:not([hidden]) button')){
     const r=el.getBoundingClientRect()
     if(!r.width)continue
     if(r.left<-.2||r.right>innerWidth+.2||el.scrollWidth>el.clientWidth+1)bad.push(el.id||el.className)
     if(el.closest('#editor'))continue
     const top=document.elementFromPoint(r.x+r.width*.5,r.y+r.height*.5)
     if(!el.contains(top))bad.push('unreachable '+el.id)
    }
    return bad
   })()`)
   assert.deepEqual(reports,[],JSON.stringify(p.viewportSize())+' controls '+JSON.stringify(reports))
  }
  await ok('window.ready&&air.state.view===1&&air.state.paused')
  await checkLayout();await shot('room')
  await click('#tune');await click('[data-preset=clear]')
  await ok('air.state.look.brightness===165&&air.state.w.count===5100')
  await click('[data-flag=beamOnly]');await idle()
  await ok('air.fx.counts.dust===681&&air.state.w.lit===681')
  await click('[data-flag=steam]');await idle();await ok('air.fx.counts.steam===0')
  const slider=p.locator('[data-key=density]')
  await slider.focus();await key('Home');await idle()
  await ok('air.state.look.density===10&&air.fx.counts.dust>40&&air.fx.counts.dust<100&&air.state.w.lit===681')
  await click('#lookReset');await idle()
  await ok('air.state.look.density===100&&air.fx.counts.dust===5100&&air.fx.counts.steam>0')
  await click('#editor .fold');await ok('document.querySelector("#editor").classList.contains("folded")')
  await click('#editor .fold');await click('#editor .close')
  await key('d');await idle();await ok('air.fx.counts.dust===0&&air.state.w.count===5100')
  await key('d');await key('w')
  await click('#legend [data-adjust=Fan]');await click('#editor [data-val="3"]')
  await click('#fine summary')
  const angle=p.locator('[data-key=angle]');await angle.focus();await key('ArrowRight');await key('ArrowRight')
  await ok('air.state.w.angle===10')
  await click('#editor .close')
  await key('w');await ok('!air.state.layers.wind')
  await ev('for(let i=0;i<52;i++)air.advance();air.ui.sync()')
  await key('w');await idle()
  await ok('air.fx.root.getObjectByName("Air currents").geometry.drawRange.count>0&&air.state.w.tick===52')
  await shot('fan')
  await key('4');await ok('air.state.view===3');await key('2')
  await click('#reset');await ok('air.state.w.tick===0&&air.state.w.fan===0')
  await click('#note button');await ok('air.state.w.tick===52&&air.state.w.fan===3&&air.state.w.angle===10')
  await click('#objects');await click('[data-item=Carpet]');await click('#tap')
  await idle();await ok('air.fx.counts.lifted===250')
  await click('#chase')
  await ok('air.state.w.liftedIds.includes(air.state.tracked.id)')
  await ev('for(let i=0;i<8;i++)air.advance();air.ui.sync()')
  await shot('chase')
  await ok('air.fx.root.getObjectByName("Selected particle path").visible')
  await ok('!document.getElementById("markPoint").hidden')
  await click('#follow');await click('#reset');await click('#follow');await idle()
  const id=await ev('air.state.tracked.id')
  await click('#another');await idle()
  assert.notEqual(await ev('air.state.tracked.id'),id)
  const next=await ev('air.state.tracked.id')
  const center=async()=>p.locator('#markPoint').evaluate(el=>{const b=el.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]})
  await click('#pick');await idle()
  const [x,y]=await center()
  await p.mouse.click(x,y)
  await ok('!document.body.classList.contains("picking")')
  assert.equal(await ev('air.state.tracked.id'),next)
  await key('1');await ok('air.state.view===0')
  assert.equal(await ev('air.state.tracked.id'),next)
  await click('#targetParticle');await idle();await ok('!document.getElementById("markPoint").hidden')
  await key('Escape');await ok('!air.state.tracked')
  await key('2');await key('h');await ok('!air.state.showPins')
  await key('h');await key('t');await key('t')
  await key('Shift+?');await ok('document.getElementById("modal").open');await key('Escape')
  await p.locator('#probeShortcut').focus();await key('Tab');await key('Enter')
  await ok('document.activeElement.id==="editor"');await key('Escape')
  await ok('document.activeElement.id==="tune"')
  await click('#objects');await click('[data-item=Window]');await click('[data-val="50"]')
  await click('#backList');await click('[data-item=Radiator]');await click('[data-val="100"]')
  await click('#editor .close')
  await ev('for(let i=0;i<72;i++)air.advance();air.ui.sync()')
  await idle();await ok('air.fx.counts.heat>0')
  await shot('convection')
  await click('#reset');await key('Escape')
  console.log('PASS',engine,'particle display, pause history, keyboard, focus, direct pick, undo, tracking and convection')
  for(const [width,height] of [[1440,900],[1280,720],[1024,768],[940,630],[768,1024],[844,390],[568,320],[390,844],[320,568]]){
   if(!fast&&width>1120)continue
   await p.setViewportSize({width,height});await idle();await checkLayout()
   if(width!==390&&width!==320)continue
   await tap('#views button:nth-child(2)');await shot('portrait-'+width)
   await tap('#tune');await tap('[data-preset=quiet]');await tap('[data-flag=beamOnly]')
   await ok('air.state.look.density===40&&air.state.look.beamOnly')
   await tap('#lookReset');await shot('tune-'+width)
   await tap('#editor .close')
   await tap('#objects');await tap('[data-item=Fan]');await tap('#editor [data-val="2"]')
   await ev('for(let i=0;i<36;i++)air.advance();air.ui.sync()')
   await shot('fan-'+width);await checkLayout()
   await tap('#editor .close');await tap('#follow');await idle()
   const marker=await center()
   assert(marker[1]>await ev('document.getElementById("topbar").getBoundingClientRect().bottom'))
   assert(marker[1]<await ev('document.getElementById("editor").offsetTop'))
   await tap('#pick');await idle()
   const target=await center()
   const before=await ev('air.state.tracked.id')
   await p.touchscreen.tap(...target);await idle()
   await ok('!document.body.classList.contains("picking")&&!!air.state.tracked')
   const after=await ev('air.state.tracked.id')
   assert.equal(after,before,'touch target under tracking ring')
   await shot('track-'+width)
   await tap('#editor .close');await tap('#reset');await key('Escape')
   if(width===320){await tap('#rates button:last-child');await ok('air.state.rate===2')}
  }
  await ok('air.renderer.getContext().getError()===0')
  assert.deepEqual(errors,[])
  console.log('PASS',engine,'responsive layout and touch targets')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
