// World-space direction from a lit point towards the tilted shade.
export const lampPosition=[.681,1.147,-1.318]
const axis=[.333,.92,-.206],outer=.12,inner=.84,fill=.096
const length=Math.hypot(...axis)
const [ax,ay,az]=axis.map(v=>v/length)

export function lampSpill({x,y,z}){
 const dx=lampPosition[0]-x,dy=lampPosition[1]-y,dz=lampPosition[2]-z
 const d2=dx*dx+dy*dy+dz*dz,falloff=1-1.43*d2
 if(falloff<=0)return 0
 // Soften the undefined direction at the source over the bulb's 36 mm half-height.
 const cone=(dx*ax+dy*ay+dz*az)/Math.sqrt(Math.max(d2,.036**2))
 const t=Math.max(0,Math.min(1,(cone-outer)/(inner-outer)))
 return .344*falloff*(fill+(1-fill)*t*t*(3-2*t))
}

export const lampMaskGLSL=`float cone=dot(directLight.direction,mat3(viewMatrix)*normalize(vec3(${axis})));
 directLight.color*=lampVisibility*(${fill}+${1-fill}*smoothstep(${outer},${inner},cone));`
