// Two local HDR captures. Convolve three independent lighting layers by the
// same GGX kernel. Gutter pixels allow longitude wrapping within each layer.
namespace capture {
constexpr int w=512,h=256,levels=6,stride=w+2;
struct Layers {
 V day,curtain,lamp;
 void add(const Layers& b,float f){day+=b.day*f;curtain+=b.curtain*f;lamp+=b.lamp*f;}
};
V direction(int x,int y){
 const float a=((x+.5f)/w-.5f)*(2*pi),b=((y+.5f)/h-.5f)*pi;
 return V(cosf(a)*cosf(b),sinf(b),sinf(a)*cosf(b));
}
Layers ray(V eye,V dir){
 Hit hit=accel.trace(eye,dir);
 // Exclude the fan's own movable head from its local environment.
 float travel=0;
 for(int n=0;n<18 && eye.x<0 && hit.id>=0 && triangles[hit.id].kind==3;n++){
  travel+=hit.t+.00013f;
  hit=accel.trace(eye+dir*travel,dir);
 }
 hit.t+=travel;
 Layers light;
 bool fabric=throughCloth(eye,dir,hit.t,light.curtain,true);
 if(hit.id<0){
  V q;
  if(window(eye,dir,q)){
   float v=.78f+.18f*sinf(q.z*13.7f+q.y*31.f)+.15f*cosf(q.z*41.f-7.f*q.y);
   float disk=powf(sat(dot(dir,sun)),65);
   light.day=V(8.7f,7.91f,6.41f)*v+V(15,9,4)*disk;
   if(q.y<1.74f&&min(abs(remainderf(q.z+.32f,.517f)),abs(remainderf(q.y-1.32f,.415f)))<.023f)
    light.day=V(.36f,.163f,.046f);
  }else{
   // Soft return from the open side.
   light.day=V(.096f,.127f,.142f)+V(.34f,.37f,.41f)*powf(sat(dir.y*.9f+dir.z*.32f),5.f);
  }
  return light;
 }
 const auto& tri=triangles[hit.id];
 int id=lookup(tri,hit);
 V normal=unit(tri.a.n*(1-hit.u-hit.v)+tri.b.n*hit.u+tri.c.n*hit.v);
 if(dot(normal,dir)>0)normal=normal*-1.f;
 V p=eye+dir*hit.t+normal*.0005f;
 bool mapped=id>=0&&id<W*H&&texel[id].id>=0;
 const Record r=mapped?result[id]:Record{};
 const V pigmentAtHit=pigment(tri,hit.u,hit.v);
 float sunlight=max(dot(normal,sun),0.f)*sunVisibility(p);
 V indirect=mapped?r.indirect.sky:V(.22f);
 light.day=pigmentAtHit*(indirect*1.34f+V(6.3f,4.2f,2.6f)*sunlight+V(.066f,.081f,.093f));
 if(!fabric)light.curtain=pigmentAtHit*r.indirect.cloth*1.6f;
 const float glow=lampLaw(p,normal,unit(::lamp-p))*r.visibility;
 // The near-field bulb is reflected analytically at its actual position.
 // Limit its image in the distant probe to prevent a second displaced hotspot.
 light.lamp=tri.kind==2?V(.21f,.126f,.049f):
  pigmentAtHit*V(1,.56f,.22f)*(r.indirect.bulb*1.62f+min(1.7f,glow));
 return light;
}
const Layers& fetch(const vector<Layers>& source,V d){
 float u=atan2f(d.z,d.x)/(2*pi)+.5f,v=asinf(clamp(d.y,-1.f,1.f))/pi+.5f;
 return source[min(h-1,int(v*h))*w+max(0,int(u*w))%w];
}
}
void probes(){
 using namespace capture;
 const int width=stride*3,height=h*levels*2;
 RGB image(width*height*3);
 V positions[2]={V(-.84f,1.15f,.32f),V(.28f,1.29f,-.88f)};
 for(int probe=0;probe<2;probe++){
  vector<Layers> source(w*h);
  run(h,[&](int y){
   for(int x=0;x<w;x++)source[y*w+x]=ray(positions[probe],direction(x,y));
  });
  for(int l=0;l<levels;l++){
   const float roughness=.165f*l,r2=roughness*roughness;
   const int count=l?256:1;
   vector<V> samples;
   for(int i=0;i<count;i++){
    float t=(i+.5f)/count,phase=2.39996323f*i;
    float nh=sqrtf((1-t)/(1+(r2*r2-1)*t)),r=2*nh*sqrtf(max(0.f,1-nh*nh)),z=2*nh*nh-1;
    if(z>0)samples.push_back({r*cosf(phase),r*sinf(phase),z});
   }
   run(h,[&](int y){
    int row=(y+(levels*probe+l)*h)*width;
    for(int x=0;x<w;x++){
     Basis space(direction(x,y),noise(x+y*w)*pi*2);
     Layers c;float total=0;
     for(auto q:samples){c.add(fetch(source,space.apply(q)),q.z);total+=q.z;}
     V light[]={c.day/24.f,c.curtain/2.f,c.lamp/12.f};
     for(int k=0;k<3;k++)for(int ch=0;ch<3;ch++)
      image[3*(row+k*stride+1+x)+ch]=code(cbrtf(light[k][ch]/total));
    }
    for(int k=0;k<3;k++)for(int ch=0;ch<3;ch++){
     int index=3*(row+k*stride)+ch;
     image[index]=image[index+3*w];
     image[index+3*(w+1)]=image[index+3];
    }
   });
  }
 }
 save("cache/probes.ppm",width,height,image);
}
