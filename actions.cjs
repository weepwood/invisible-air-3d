// Real pointer paths to controls that only appear after a menu is opened.
module.exports=(p,touch=false)=>{
 const act=s=>touch?p.locator(s).tap():p.locator(s).click()
 async function more(){
  if(!await p.isVisible('#moreMenu'))await act('#more')
 }
 return async selector=>{
  if(/^#(models|reset|help|snap|full|follow|hotspots|allHeat)$/.test(selector))await more()
  if(selector.startsWith('#views ')&&!await p.isVisible('#views'))await act('#viewButton')
  if(selector==='#step'||selector.startsWith('#rates ')){
   if(!await p.isVisible('#timeMenu')){
    if(await p.isVisible('#timeButton'))await act('#timeButton')
    else{await more();await act('#mobileTime')}
   }
   await act(selector)
   if(await p.isVisible('#timeMenu'))await p.keyboard.press('Escape')
   return
  }
  return act(selector)
 }
}
