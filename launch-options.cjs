// Capture and regression scripts only. Keep headless WebGL on Apple Metal
// where available. Browser launch switches never ship inside the HTML.
module.exports=function launchOptions(engine){
 if(engine!=='chromium')return {}
 if(process.platform==='darwin'&&process.env.STUDY_RENDERER!=='software'){
  return {args:['--enable-gpu','--use-gl=angle','--use-angle=metal']}
 }
 return {args:['--enable-unsafe-swiftshader']}
}
