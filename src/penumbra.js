// Contact-hardening shadow filter for receivers below the window. A blocker
// close to the floor (a foot) should stay sharp. The distant sash softens.
// The sun's orthographic shadow camera covers 7.4 x 6.3 m, depth 15.5 m.
// Explicitly emit the taps at shader construction time. On some ANGLE
// drivers texture reads under a loop in an MSAA shader are very expensive.
// Blend with PCF only within 5 cm of either boundary. At contact, limit
// the extra tap bias to about half a texel. Restore it over 28–80 mm of
// blocker separation to protect sloping receivers under wider filters.
// A few drivers round some metal highlights differently after expansion.
// A single template generates both programs, including a reference version
// for exact comparisons, single steps and exported PNGs.
function kernel(expand){
 const taps=(n,body)=>expand?Array.from({length:n},(_,i)=>'{'+body(i+'.0')+'\n  }').join('\n  '):
  'for(int j=0;j<'+n+';j++){'+body('float(j)')+'\n  }'
 return `
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
 float apertureShadow(sampler2D depthMap,vec2 size,float strength,float bias,float radius,vec4 sc){
  float soft=study*smoothstep(-.05,.05,.885-roomP.y)*smoothstep(-.05,.05,roomP.x+2.26);
  float pcf=1.;
  if(soft<1.){
   pcf=getShadow(depthMap,size,strength,bias,radius,sc);
   if(soft<=0.)return pcf;
  }
  vec3 coord=sc.xyz/sc.w;
  vec2 uv=coord.xy;
  float z=coord.z+bias;
  if(any(lessThan(coord,vec3(0.)))||any(greaterThan(coord,vec3(1.))))return 1.;
  vec2 texelM=vec2(1./7.4,1./6.3);
  float angle=6.283*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec2 ray=vec2(cos(angle),sin(angle));
  mat2 golden=mat2(-.737369,.67549,-.67549,-.737369);
  float weight=0.,blocker=0.;
  ${taps(8,j=>`
   vec2 offset=ray*texelM*(.0045*${j});
   float delta=(z-unpackRGBAToDepth(texture2D(depthMap,uv+offset)))*15.5;
   float test=smoothstep(.003,.041,delta);
   blocker+=test*delta;weight+=test;
   ray=golden*ray;`)}
  if(weight<.01)return mix(pcf,texture2DCompare(depthMap,uv,z),soft);
  float blur=clamp(.011*blocker/weight,.0035,.036);
  float slope=mix(.03,.058,smoothstep(.028,.08,blocker/weight));
  float sum=0.;
  ${taps(24,j=>`
   float d=blur*sqrt((${j}+.5)/24.);
   vec2 offset=ray*texelM*d;
   sum+=texture2DCompare(depthMap,uv+offset,z-slope*d);
   ray=golden*ray;`)}
  return mix(pcf,mix(1.,sum/24.,strength),soft);
 }
#endif
`
}
export const penumbra={live:kernel(true),fixed:kernel(false)}
