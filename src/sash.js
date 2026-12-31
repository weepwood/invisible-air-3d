// windowUnit() in model.js, in metres. The two sashes are on different
// planes. Project the half-depth of each member along the sunlight as well
// as its half-width. Keep the same dimensions for dust and both shaders.
const lowerOffset=2.47,upperOffset=2.543,upperY=2.155,offsetZ=.32
const rise=.675,drift=.12
const railPitch=.415,midRail=.0125,endRail=.0245,railDepth=rise*.0285
const barPitch=.517,midBar=.029,sideBar=.0155,barDepth=drift*.026
const halfHeight=.429,barEnd=rise*.026
const extent=railPitch+endRail+railDepth
const spread=.011*1.212,minBlur=.0035,maxBlur=.036

function sashLight(dx,y,z,center){
 const h=Math.abs(y+rise*dx-center)
 const blur=Math.max(minBlur,Math.min(maxBlur,spread*dx))
 if(h>extent+blur)return 1
 const u=Math.abs(z+offsetZ-drift*dx)
 const rail=Math.min(h-midRail,Math.abs(h-railPitch)-endRail)-railDepth
 const bar=Math.min(u-midBar,Math.abs(u-barPitch)-sideBar,Math.abs(u-2*barPitch)-sideBar)-barDepth
 const distance=Math.min(rail,Math.max(bar,h-halfHeight-barEnd))
 const t=Math.max(0,Math.min(1,.5+.5*distance/blur))
 return t*t*(3-2*t)
}
export function windowLight(x,y,z,sashY){
 return Math.min(sashLight(x+lowerOffset,y,z,sashY),sashLight(x+upperOffset,y,z,upperY))
}

export const windowLightGLSL=`
uniform float sashY;
float sashLight(float dx, float y, float z, float center){
 float h=abs(y+${rise}*dx-center);
 float blur=clamp(${spread}*dx,${minBlur},${maxBlur});
 if(h>${extent}+blur)return 1.;
 float u=abs(z+${offsetZ}-${drift}*dx);
 float rail=min(h-${midRail},abs(h-${railPitch})-${endRail})-${railDepth};
 float bar=min(u-${midBar},min(abs(u-${barPitch}),abs(u-${2*barPitch}))-${sideBar})-${barDepth};
 float edge=min(rail,max(bar,h-${halfHeight}-${barEnd}));
 return smoothstep(-blur,blur,edge);
}
float windowLight(vec3 p){
 return min(sashLight(p.x+${lowerOffset},p.y,p.z,sashY),sashLight(p.x+${upperOffset},p.y,p.z,${upperY}));
}
`
