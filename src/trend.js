import {readings} from './measurements.js'
import {$} from './icons.js'

// The chart occupies a fixed twelve-second window, with the present at right.
// Main and reference curves always share a single scale and time base.
export function chart(compare=false){
 const controls=compare?'<span class="activeLine">当前房间</span><span class="otherLine">对照房间</span>':
  '<button data-field="speed">风速</button><button data-field="temp">气温</button>'
 return '<div class="trend" id="trend"><div>'+controls+'<small id="plotTime"></small></div>'+
  '<div class="graph"><svg viewBox="0 0 240 52" preserveAspectRatio="none" aria-hidden="true">'+
  '<path class="grid" d="M0 1H240M0 26H240M0 51H240M60 1V51M120 1V51M180 1V51"/>'+
  '<path class="reference"/><path class="actual"/><circle r="2.2" cx="238"/></svg>'+
  '<span id="scaleHigh"></span><span id="scaleLow"></span></div></div>'
}
export function drawChart(line,field,other){
 const plot=$('trend')
 if(!plot)return
 const values=readings(line,field),control=other?readings(other,field):[]
 const warm=field==='temp',unit=warm?'°C':'m/s'
 // The small temperature range is intentional. Dampen rescaling by rounding
 // outwards and always include the 22 °C reference or a zero wind baseline.
 const low=warm?Math.min(21,Math.floor(Math.min(...values,...control))):0
 const max=Math.max(...values,...control)
 const high=warm?Math.max(23,Math.ceil(max)):Math.max(.1,Math.ceil(max*10)*.1)
 const y=v=>(49-(v-low)*46/(high-low)).toFixed(2)
 const point=(i,n)=>238-(n-1-i)*236/288
 const path=a=>a.map((v,i)=>(i?'L':'M')+point(i,a.length).toFixed(2)+' '+y(v)).join('')
 const fmt=v=>Number(v.toFixed(2))
 plot.dataset.field=field
 plot.querySelector('.actual').setAttribute('d',path(values))
 plot.querySelector('.reference').setAttribute('d',path(control))
 plot.querySelector('circle').setAttribute('cy',y(values[values.length-1]))
 $('scaleHigh').textContent=fmt(high)
 $('scaleLow').textContent=fmt(low)
 $('plotTime').textContent='近 12 s · '+unit
 const note=(warm?'气温':'风速')+'，已记录 '+((values.length-1)/24).toFixed(1)+' 秒，最低 '+fmt(Math.min(...values))+'，最高 '+fmt(Math.max(...values))+' '+unit
 const graph=plot.querySelector('.graph')
 graph.setAttribute('role','img');graph.setAttribute('aria-label',note);graph.title=note
}
