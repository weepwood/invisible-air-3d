const $=id=>document.getElementById(id)
const icons={
 more:'<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></g>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>', 
 seat:'<path d="M5 12V6a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v6M8 12V7m4 5V7m4 0v5M5 16l-1 5m15-5 1 5"/><rect x="3" y="12" width="18" height="4" rx="1.4"/>',
 sweep:'<path d="M3 10q9-10 18 0m-18 0 .3-4M3 10l4-.4M21 10l-.3-4M21 10l-4-.4M12 19l4-6m-4 6-4-6"/><circle cx="12" cy="19" r="1"/>',
casement:'<rect x="4" y="3" width="16" height="17" rx="1"/><path d="M12 4v16M4 11h16M2 21h20"/>',
compass:'<circle cx="12" cy="12" r="9.3"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5Z"/>',
flask:'<path d="M9 3h6M10 3v6L4.3 18.1A2 2 0 0 0 6 21h12a2 2 0 0 0 1.7-2.9L14 9V3M8 13h8"/>',
book:'<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
camera:'<path d="M4 7h3l2-3h6l2 3h3q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2Z"/><circle cx="12" cy="13" r="4"/>',
settings:'<path d="m10 2-.6 2.4-2.5 1.4-2.3-.6-2 3.5 1.8 1.8v3L2.6 15.3l2 3.5 2.3-.6 2.5 1.4L10 22h4l.6-2.4 2.5-1.4 2.3.6 2-3.5-1.8-1.8v-3l1.8-1.8-2-3.5-2.3.6-2.5-1.4L14 2Z"/><circle cx="12" cy="12" r="3.4"/>',
expand:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5"/>',
shrink:'<path d="M9 4v5H4m16 0h-5V4M4 15h5v5m6 0v-5h5"/>',
layers:'<path d="m2 7 10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5"/>',
pulse:'<path d="M2 12h5l3-8 4 16 3-8h5"/>',
info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.4"/>',
dust:[[5,7,1.5],[11,4,1],[18,6,1.3],[10,11,2],[20,13,1.6],[4,15,1],[8,20,1.3],[15,17,1.6],[19,21,.7]].map(([x,y,r])=>'<circle fill="currentColor" stroke="none" cx="'+x+'" cy="'+y+'" r="'+r+'"/>').join(''),
wind:'<path d="M3 8h9a3 3 0 1 0-3-3M2 12h17a2.6 2.6 0 1 0-2.6-2.6M4 16h9a3 3 0 1 1-3 3"/>',
heat:'<path d="M8 20a4 4 0 0 1-.4-6V5a3 3 0 0 1 6 0v9a4 4 0 0 1-5.6 6Zm2.6-4V9m6-4H20m-3.4 4h2m-2 4H20"/><circle cx="10.6" cy="17" r="1" fill="currentColor"/>',
target:'<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.4"/><path d="M2 12h3m14 0h3M12 2v3m0 14v3"/>',
reset:'<path d="M4 10a8.3 8.3 0 1 1 1 7M4 4v6h6"/>',
pause:'<path stroke-width="3.8" d="M8.5 6v12m7-12v12"/>',
play:'<path fill="currentColor" d="m6 4 13 8-13 8Z"/>',
step:'<path fill="currentColor" d="M5 5v14l10-7Z"/><path d="M19 5v14" stroke-width="2.6"/>',
mouse:'<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 6v4"/>',
close:'<path d="m6 6 12 12M18 6 6 18"/>',right:'<path d="m9 6 6 6-6 6"/>',
check:'<path d="m4 12 5 5L20 6"/>',
sun:'<circle cx="12" cy="12" r="4"/><path d="M2 12h2m16 0h2M12 2v2m0 16v2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
fan:'<circle cx="12" cy="12" r="2"/><path d="M10 11Q4 7 9 4q9-4 4 6m1 1q7-3 7 3-1 8-8 0m-2 0q-1 8-6 4-6-6 5-6"/>',
cup:'<path d="M3 8h14v6q0 5-5 5H8q-5 0-5-5Zm14 1h2a3 3 0 0 1 0 6h-2M7 3v2m5-2v2"/>'
}
Object.assign(icons,{
cube:'<path d="m2 6 10-5 10 5v12l-10 5-10-5Zm0 0 10 6 10-6M12 12v11"/>',
view:'<path d="M2 12q10-15 20 0-10 15-20 0Z"/><circle cx="12" cy="12" r="3"/>',
home:'<path d="M3 10 12 2l9 8v11h-6v-7H9v7H3z"/>',
plus:'<path d="M5 12h14M12 5v14"/>',minus:'<path d="M5 12h14"/>'
})
Object.assign(icons,{
 objects:'<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
 pin:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.7" fill="currentColor"/>',
 tune:'<path d="M3 7h4m5 0h9M3 17h9m5 0h4"/><circle cx="9" cy="7" r="2.5"/><circle cx="15" cy="17" r="2.5"/>',
 curtain:'<path d="M2 3h20M4 4q0 7 3 9l-3 8h6l-2-8q3-4 3-9m9 0q0 7-3 9l3 8h-6l2-8q-3-4-3-9M4 13h5m6 0h5"/>',
 lamp:'<path d="M4 12h16L16 4H8L4 12Zm8 0v8m-4 1h8m1-9v4"/>',
 radiator:'<path d="M2 8h2m16 0h2M2 16h2m16 0h2M6 19v2m12-2v2"/><rect x="4" y="4" rx="2" width="4" height="15"/><rect x="10" y="4" rx="2" width="4" height="15"/><rect x="16" y="4" rx="2" width="4" height="15"/>',
 carpet:'<path d="M4 6h16v12H4zM7 9h10v6H7zM4 8H2m2 4H2m2 4H2m20-8h-2m2 4h-2m2 4h-2"/>',
 back:'<path d="m14 5-7 7 7 7"/>',
 focus:'<path d="M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5"/><circle cx="12" cy="12" r="3.2"/>',
 shuffle:'<path d="M3 6h2q2 0 4 3l5 7q2 2 4 2h3m-3-3 3 3-3 3M3 18h2q2 0 4-3m5-6q2-3 4-3h3m-3-3 3 3-3 3"/>',
 pointer:'<path d="m4 3 16 8-7 2-2 7L4 3Zm10 11 6 6"/>',
 checkmark:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
 down:'<path d="m5 9 7 7 7-7"/>'
})
function icon(key){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[key]+'</svg>'}
for(const el of document.querySelectorAll('[data-i]'))el.insertAdjacentHTML('afterbegin',icon(el.dataset.i))
for(let n=1;n<=4;n++)for(let i=0;i<6*n;i++){
 const a=i*Math.PI/(3*n)+n*.31,r=5.1*n
 $('mark').insertAdjacentHTML('beforeend','<circle fill="currentColor" cx="'+r*Math.cos(a)+'" cy="'+r*Math.sin(a)+'" r="'+(.55+(5-n)*.31+.31*Math.sin(a+n))+'"/>')
}
export {$,icon}
