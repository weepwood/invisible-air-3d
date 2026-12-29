// Deterministic observations. The readouts, histories and dust are produced
// by the same fixed-step solver as free exploration.
// A direct stress-scene link without adding controls to the experiment menu.
export const combined={
 title:'摇头、开窗与多热源',view:1,ticks:96,
 room:{fan:3,angle:5,sweep:90,period:7,window:75,outside:14,heat:100,
  lamp:true,bulbPower:100,cup:90,seated:true,curtain:1},
 layers:{dust:true,wind:true,heat:true},look:{trail:1.16}
}
export const examples={
 sweep:{title:'风扇摇头',icon:'sweep',view:1,ticks:78,room:{fan:3,angle:5,sweep:90,period:7},layers:{wind:true},look:{trail:1.16}},
 lamp:{title:'台灯散热',icon:'lamp',view:2,detail:'Lamp',ticks:108,room:{lamp:true,bulbPower:100,curtain:0,cup:22},layers:{heat:true},look:{heat:105}},
 seat:{title:'人体散热',icon:'seat',view:1,detail:'Chair',ticks:106,room:{seated:true,lamp:false,cup:22,curtain:0},layers:{heat:true},look:{heat:92}},
 sun:{title:'光束浮尘',icon:'dust',view:1,ticks:0,look:{brightness:160,beamOnly:true}},
 fan:{title:'风扇送风',icon:'wind',view:1,ticks:54,room:{fan:3,angle:10},layers:{wind:true},look:{trail:1.1}},
 heat:{title:'冷热对流',icon:'heat',view:1,ticks:72,room:{heat:100,window:75},layers:{heat:true},look:{heat:115}},
 rug:{title:'地毯扬尘',icon:'carpet',view:1,detail:'Carpet',ticks:7,look:{brightness:145},tap:true},
 storage:{title:'日照蓄热',icon:'sun',view:1,ticks:144,room:{lamp:false,cup:22},layers:{heat:true},look:{heat:98}},
 cup:{title:'杯口白雾',icon:'cup',view:2,detail:'Coffee',ticks:14,room:{cup:88}}
}
export async function populate(config,state,fx,report){
 const w=state.w
 Object.assign(w,config.room)
 Object.assign(state.look,config.look);Object.assign(state.layers,config.layers)
 if(config.tap){w.tap();fx.burst(w)}
 let last=performance.now()
 for(let i=0;i<config.ticks;i++){
  w.advance();fx.advance(w,state.layers,null)
  if(performance.now()-last>24&&i+1<config.ticks){
   report((i+1)/config.ticks)
   await new Promise(requestAnimationFrame)
   last=performance.now()
  }
 }
 w.measure()
}
