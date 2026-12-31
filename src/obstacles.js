// The grid sees porous furniture. A particle can still pass between individual
// spindles or fins. Dimensions follow chair() and radiator() in model.js.
const sin=Math.sin(.694),cos=Math.cos(.694)
const spindles=[],rails=[]
// A sheared box along the local y axis. Exchange x and y for the cross rails.
function bar(list,x,y,z,a,b,c,r){
 list.push({x:(x+a)/2,y:(y+b)/2,z:(z+c)/2,h:(b-y)/2,r,s:(a-x)/(b-y),t:(c-z)/(b-y)})
}
for(let i=-3;i<=3;i++){
 const f=i/3
 bar(spindles,.224*f,.46,.18,.265*f,1.023-.063*f*f,.269-.059*f*f,i%3?.011:.018)
}
function rail(points,r){
 for(let i=1;i<points.length;i++){
  const [x,y,z]=points[i-1],[a,b,c]=points[i]
  bar(rails,y,x,z,b,a,c,r)
 }
}
rail([[-.262,.946,.207],[-.244,1.009,.232],[0,1.054,.265],[.244,1.009,.232],[.262,.946,.207]],.036)
rail([[-.249,.87,.206],[0,.908,.252],[.249,.87,.206]],.014)

// Segment vs box: test the three face normals and the three cross products
// with the segment. (x,y,z) is the midpoint, (u,v,w) the half displacement.
function hit(x,y,z,u,v,w,a,b,c){
 const i=Math.abs(u),j=Math.abs(v),k=Math.abs(w)
 return Math.abs(x)<=a+i&&Math.abs(y)<=b+j&&Math.abs(z)<=c+k&&
  Math.abs(y*w-z*v)<=b*k+c*j&&Math.abs(z*u-x*w)<=c*i+a*k&&Math.abs(x*v-y*u)<=a*j+b*i
}
function bars(list,x,y,z,u,v,w){
 for(const p of list){
  const h=y-p.y
  if(hit(x-p.x-p.s*h,h,z-p.z-p.t*h,u-p.s*v,v,w-p.t*v,p.r,p.h,p.r))return true
 }
 return false
}
function nearChair(x,y,z,a,b,c){
 return Math.abs(x-.855)<=.33+a&&Math.abs(y-.775)<=.315+b&&Math.abs(z+.179)<=.30+c
}
function nearRadiator(x,y,z,a,b,c){
 return Math.abs(x+2.34)<=.078+a&&Math.abs(y-.385)<=.29+b&&Math.abs(z+.32)<=.687+c
}
export function blocked(x,y,z,nx=x,ny=y,nz=z){
 if(y>1.09&&ny>1.09||y<.095&&ny<.095)return false
 const u=(nx-x)/2,v=(ny-y)/2,w=(nz-z)/2
 const dx=Math.abs(u),dy=Math.abs(v),dz=Math.abs(w)
 x+=u;y+=v;z+=w
 if(nearRadiator(x,y,z,dx,dy,dz)){
  for(let i=-7;i<=7;i++)if(hit(x+2.34,y-.385,z+.32-i*.093,u,v,w,.078,.29,.036))return true
 }
 if(!nearChair(x,y,z,dx,dy,dz))return false
 x-=.705;z+=.359
 const a=x*cos-z*sin,b=x*sin+z*cos,c=u*cos-w*sin,d=u*sin+w*cos
 return bars(spindles,a,y,b,c,v,d)||bars(rails,y,a,b,v,c,d)
}

// Sample the occupied volume once. Thin wood and iron stay permeable at
// grid scale; pressure projection redirects the displaced air each step.
export function resistance(fluid,cx,cy,cz,H){
 const cells=[],h=H/2,n=8
 for(const i of fluid){
  const x=cx[i],y=cy[i],z=cz[i]
  if(!nearChair(x,y,z,h,h,h)&&!nearRadiator(x,y,z,h,h,h))continue
  let count=0
  for(let a=.5;a<n;a++)for(let b=.5;b<n;b++)for(let c=.5;c<n;c++){
   if(blocked(x-h+a*H/n,y-h+b*H/n,z-h+c*H/n))count++
  }
  if(count)cells.push({i,keep:1/(1+4*count/(n*n*n))})
 }
 return ({A,B,C})=>{
  for(const {i,keep} of cells){
   A[i]*=keep;B[i]*=keep;C[i]*=keep
  }
 }
}
