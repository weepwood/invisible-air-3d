// A short history in simulated time. Only fixed probes and the two explicitly
// moving instruments keep a history before the user opens the inspector.
export const stations={
 fan:['风扇前',-.49,1.07,.34],
 axis:['随扇头',0,0,0],
 motor:['电机上方',0,0,0],
 lamp:['灯罩上方',.731,1.55,-1.356],
 heat:['暖气上方',-2.218,1.27,-.32],
 window:['窗边',-2.205,1.062,-.32],
 cup:['杯口',-.43,1.07,-1.085],
 seat:['座位上方',.705,1.38,-.36],
 floor:['日晒区',-.24,.228,-.3]
}
const locations=Object.fromEntries(Object.entries(stations).map(([k,a])=>[k,a.slice(1)]))
export const mobileStation=k=>k==='axis'||k==='motor'
export function coordinates(w,k){
 if(k==='axis')return w.pose.at(.736)
 if(k==='motor')return w.pose.at(-.117,0,.215)
 return locations[k]
}
const span=12,capacity=span*24+1
function series(){return {speed:new Float32Array(capacity),temp:new Float32Array(capacity),count:0,last:-1}}
function write(line,w,xyz,reuse){
 const [x,y,z]=xyz
 const [u,v,k,t]=w.sample(x,y,z,reuse),i=w.tick%capacity
 line.speed[i]=Math.hypot(u,v,k)
 line.temp[i]=t
 if(line.last!==w.tick)line.count=line.last===w.tick-1?Math.min(capacity,line.count+1):1
 line.last=w.tick
}
export function measurements(){
 const names=Object.keys(stations)
 const records=Object.fromEntries(names.map(key=>[key,series()]))
 const sample=[0,0,0,0]
 let custom=null
 return {
  capture(w){
   for(const name of names)write(records[name],w,coordinates(w,name),sample)
   if(custom)write(records.point,w,custom,sample)
  },
  at(w,name,pos){
   if(stations[name])return records[name]
   const {x,y,z}=pos
   // Moving the depth slider is a new experiment. Do not connect measurements
   // made on two distinct rays or depths with a false segment.
   if(!custom||x!==custom[0]||y!==custom[1]||z!==custom[2]){
    custom=[x,y,z];records.point=series()
   }
   write(records.point,w,custom,sample)
   return records.point
  }
 }
}
export function readings(line,field){
 const n=line.count,data=line[field]
 const series=[]
 for(let t=line.last-n+1;t<=line.last;t++)series.push(data[t%capacity])
 return series
}
