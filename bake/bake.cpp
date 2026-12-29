// Offline diffuse transport in UV space. Only the source of the light changes
// between layers. Reuse each visibility sample, plus a check for closed cloth.
#include "trace.hpp"
#include <string>
using namespace std;
static const auto started=chrono::steady_clock::now();
double elapsed(){return chrono::duration<double>(chrono::steady_clock::now()-started).count();}
void note(const char *what){printf("%7.2fs   %s\n",elapsed(),what);fflush(stdout);}
struct L {
 V sky;float bulb=0;V cloth;
 L operator+(L b)const{return {sky+b.sky,bulb+b.bulb,cloth+b.cloth};}
 L operator*(float w)const{return {sky*w,bulb*w,cloth*w};}
 L reflect(V color)const{return {sky*color,bulb*gray(color),cloth*color};}
};
struct Pixel {V p,n,colour;int id=-1;};
struct Record {
 L indirect;
 float ao=1,visibility=1;
};
int W,H;
vector<Triangle> triangles;
vector<Pixel> texel;
vector<L> incident;
vector<Record> result;
Accelerator accel;
V sun=unit(V(-1,.675f,-.12f)),lamp(.681f,1.147f,-1.318f),axis=unit(V(-.333f,-.92f,.206f));
#include "cloth.hpp"
float lampLaw(V p,V n,V toLight){
 float c=sat(dot(toLight,n)),cone=dot(axis,toLight*-1.f);
 return c*(.065f+.935f*smooth(.18f,.86f,cone))*.31f/(.014f+dot(lamp-p,lamp-p));
}
bool window(V p,V d,V& out){
 if(d.x>-.0001f||p.x< -2.615f)return false;
 out=p+d*((-2.602f-p.x)/d.x);
 return out.y>.85f&&out.y<2.62f&&abs(out.z+.32f)<1.08f;
}
V ambient(V p,V d){
 V q;
 if(window(p,d,q)){
  float sky=smooth(.8f,2.6f,q.y);
  return V(2.98f,2.50f,1.77f)+V(1.2f,1.48f,1.8f)*sky;
 }
 // Low, cool return through the open side of the cutaway.
 return (V(.105f,.151f,.171f)+V(.022f,.042f,.058f)*d.y)*(.73f+.27f*sat(d.z));
}
float sunVisibility(V p){
 V q;
 if(!window(p,sun,q)||accel.trace<true>(p,sun,6).id!=-1)return 0;
 float leaf=.88f+.105f*sinf(q.y*19.f+q.z*13.f)*cosf(q.z*17.f);
 if(q.y<1.73f){
  float a=abs(remainderf(q.z+.32f,.517f)),b=abs(remainderf(q.y-1.32f,.415f));
  if(a<.036f||b<.027f)leaf*=.06f;
 }
 return leaf;
}
int lookup(const Triangle& t,const Hit& h){
 const float w=1-h.u-h.v;
 return t.a.u<0?-1:int(.5f+t.a.u*w+t.b.u*h.u+t.c.u*h.v)+W*int(.5f+t.a.v*w+t.b.v*h.u+t.c.v*h.v);
}
void raster(){
 int count=0;
 for(int i=0;i<(int)triangles.size();i++){
  const auto& t=triangles[i];const auto& a=t.a;const auto& b=t.b;const auto& c=t.c;
  if(a.u<0||b.u<0||c.u<0)continue;
  float bx=b.u-a.u,by=b.v-a.v,cx=c.u-a.u,cy=c.v-a.v;
  float det=bx*cy-cx*by;
  if(fabsf(det)<1.e-7f)continue;
  V face=cross(b.p-a.p,c.p-a.p);
  if(len(face)<1.e-12f)continue;
  face=unit(face);
  int x1=int(min({a.u,b.u,c.u})),x2=int(max({a.u,b.u,c.u})+.002f);
  int y1=int(min({a.v,b.v,c.v})),y2=int(max({a.v,b.v,c.v})+.002f);
  if(x1<0||x2>=W||y1<0||y2>=H)throw runtime_error("Chart outside atlas");
  for(int y=y1;y<=y2;y++)for(int x=x1;x<=x2;x++){
   float u=((x-a.u)*cy-(y-a.v)*cx)/det,v=((y-a.v)*bx-(x-a.u)*by)/det,w=1-u-v;
   if(min({u,v,w})<-.0004f)continue;
   int k=y*W+x;
   if(texel[k].id>=0)continue;
   V n=unit(a.n*w+b.n*u+c.n*v);
   if(dot(n,n)<.9f)n=face;
   V p=a.p*w+b.p*u+c.p*v;
   texel[k]={p+n*.00026f,n,pigment(t,u,v),i};count++;
  }
 }
 printf("%d / %d mapped texels, %zu triangles, %zu BVH nodes, %d threads\n",count,W*H,triangles.size(),accel.nodes.size(),workers);
}
void direct(int n){
 auto disk=hemisphere(n);
 run(H,[&](int y){
  for(int k=y*W;k<(y+1)*W;k++){
   const Pixel& s=texel[k];if(s.id<0)continue;
   const auto& t=triangles[s.id];
   float c=dot(s.n,sun);
   if(c>0)incident[k].sky=V(7.4f,4.78f,2.32f)*(c*sunVisibility(s.p));
   V d=unit(lamp-s.p);
   float f=lampLaw(s.p,s.n,d);
   if(f>.0007f){
    int rays=f>.03f?n:3,clear=0;
    Basis base(axis,2*pi*noise(k));
    for(int i=0;i<rays;i++){
     V toward=lamp-s.p+(base.u*disk[i].x+base.v*disk[i].y)*.081f;
     Hit hit=accel.trace(s.p,unit(toward),len(toward)-.001f);
     if(hit.id<0||triangles[hit.id].kind==2)clear++;
    }
    result[k].visibility=float(clear)/rays;
    incident[k].bulb=f*result[k].visibility;
   }
   if(t.kind==2)incident[k].bulb=2.5f;
   incident[k]=incident[k].reflect(s.colour);
  }
 });
}
void bounce(int n,int step,vector<L>& received){
 const auto sample=hemisphere(n);
 run(H,[&](int y){
  for(int k=y*W;k<(y+1)*W;k++){
   const Pixel& p=texel[k];if(p.id<0)continue;
   const Basis basis(p.n,noise(k+5408769*step)*2*pi);
   L Li;float blocked=0;
   for(const auto& q:sample){
    V dir=basis.apply(q);
    const Hit h=accel.trace(p.p,dir);
    V emitted;
    const bool openFold=h.id>=0&&triangles[h.id].kind==1;
    bool filtered=throughCloth(p.p,dir,h.t+(openFold?.4f:0.f),emitted,step==1);
    if(filtered&&step==1)Li.cloth+=emitted;
    if(h.id<0){
     if(step==1)Li.sky+=ambient(p.p,dir);
     continue;
    }
    if(step==1&&h.t<2.8f)blocked+=.51f*expf(-h.t/.059f)+.49f*expf(-h.t/.439f);
    const auto& t=triangles[h.id];
    if(openFold){
     if(step==1)Li.sky+=V(.215f,.156f,.075f);
     continue;
    }
    int id=lookup(t,h);
    if(id>=0&&id<W*H&&texel[id].id>=0){
     L sample=incident[id];
     if(filtered)sample.cloth=V(0);
     Li=Li+sample;
    }else if(step==1)Li.sky+=pigment(t,h.u,h.v)*.112f;
   }
   received[k]=Li*(1.f/n);
   if(step==1)result[k].ao=sat(1.f-blocked/n);
  }
 });
}
void filterImage(vector<L>& buf,int radius,bool smoothAO){
 // Bilateral, chart-safe filter. Neighbours on another plane cannot bleed
 // through thin shelves, book covers and the seams between floorboards.
 vector<L> tmp(buf.size());
 vector<float> occlusion(buf.size());
 run(H,[&](int y){
  for(int x=0;x<W;x++){
   int k=y*W+x;const auto& p=texel[k];if(p.id<0)continue;
   L sum;float weight=0,ao=0,sumAO=0;
   for(int j=max(0,y-radius);j<=min(y+radius,H-1);j++)for(int i=max(0,x-radius);i<=min(x+radius,W-1);i++){
    int idx=j*W+i;const auto& s=texel[idx];
    if(s.id<0)continue;
    V d=s.p-p.p;
    float agreement=dot(s.n,p.n);
    if(agreement<.63f||dot(d,d)>.0064f||abs(dot(d,p.n))>.005f)continue;
    float dsq=(i-x)*(i-x)+(j-y)*(j-y);
    float spatial=expf(-dsq*(1.85f/(radius*radius)));
    float w=agreement*agreement*spatial*expf(-abs(result[idx].ao-result[k].ao)*7.3f);
    sum=sum+buf[idx]*w;weight+=w;
    if(dsq<=4){float wa=agreement*expf(-dsq*.84f);ao+=result[idx].ao*wa;sumAO+=wa;}
   }
   tmp[k]=sum*(1.f/max(weight,1e-6f));if(smoothAO)occlusion[k]=ao/max(sumAO,1e-6f);
  }
 });
 if(smoothAO)for(size_t k=0;k<buf.size();k++)if(texel[k].id>=0)result[k].ao=occlusion[k];
 buf.swap(tmp);
}
using RGB=vector<unsigned char>;
uint8_t code(float f){return uint8_t(sat(f)*255.f+.5f);}
void save(string path,int w,int h,const RGB& data){
 ofstream out(path,ios::binary);
 out<<"P6\n"<<w<<" "<<h<<"\n255\n";
 out.write(reinterpret_cast<const char*>(data.data()),data.size());
 if(!out)throw runtime_error("Cannot write "+path);
}
void maps(){
 vector<int> parent(W*H,-1);
 for(int k=0;k<W*H;k++)if(texel[k].id>=0)parent[k]=k;
 for(int s=0;s<2;s++){
  vector<int> previous=parent;
  run(H,[&](int y){
   for(int x=0;x<W;x++){
    int k=y*W+x;if(previous[k]>=0)continue;
    int best=100;
    for(int j=max(0,y-1);j<=min(y+1,H-1);j++)for(int i=max(0,x-1);i<=min(x+1,W-1);i++){
     int q=previous[j*W+i];if(q<0)continue;
     int d=(q%W-x)*(q%W-x)+(q/W-y)*(q/W-y);
     if(d<best){best=d;parent[k]=q;}
    }
   }
  });
 }
 RGB day(W*H*3),shade(W*H*3),filtered(W*H*3);
 double a=0,d=0,b=0,c=0,used=0;
 for(int i=0;i<W*H;i++){
  int id=parent[i];if(id<0)continue;
  Record r=result[id];
  for(int j=0;j<3;j++)day[3*i+j]=code(sqrtf(r.indirect.sky[j]*.25f));
  for(int j=0;j<3;j++)filtered[3*i+j]=code(sqrtf(r.indirect.cloth[j]*1.25f));
  shade[3*i]=code(r.ao);
  shade[3*i+1]=code(sqrtf(r.indirect.bulb*2.f));
  shade[3*i+2]=code(r.visibility);
  if(i==id){a+=r.ao;d+=gray(r.indirect.sky);b+=r.indirect.bulb;c+=gray(r.indirect.cloth);used++;}
 }
 printf("Mean visibility %.5f, daylight %.5f, lamp bounce %.6f, filtered %.6f\n",a/used,d/used,b/used,c/used);
 save("cache/filtered.ppm",W,H,filtered);save("cache/day.ppm",W,H,day);save("cache/shade.ppm",W,H,shade);
}
#include "probes.hpp"
int main(int argc,char** argv){
 int samples=argc>1?max(6,atoi(argv[1])):64;
 if(argc>2)workers=clamp(atoi(argv[2]),1,16);
 ifstream input("cache/scene.bin",ios::binary);
 float header[6]={};input.read((char*)header,sizeof(header));
 W=int(header[0]);H=int(header[1]);int count=int(header[2]);
 if(!input||W<4||H<4||W>4096||H>4096||count<1||count>1000000)throw runtime_error("Invalid geometry");
 triangles.resize(count);input.read((char*)triangles.data(),count*sizeof(Triangle));
 if(!input)throw runtime_error("Truncated geometry");
 int pleats=int(header[3]);
 if(pleats<2||pleats>100000)throw runtime_error("Invalid curtain mesh");
 drawn.resize(pleats);input.read((char*)drawn.data(),pleats*sizeof(Triangle));
 readMaps(input,int(header[4]),int(header[5]));
 for(const auto* mesh:{&triangles,&drawn})for(const Triangle& t:*mesh)
  if(!(t.texture>=-1&&t.texture<header[4]))throw runtime_error("Invalid albedo index");
 curtainBVH.init(drawn);
 accel.init(triangles);note("Built visibility acceleration");
 texel.resize(W*H);incident.resize(W*H);result.resize(W*H);
 raster();note("Rasterized surface charts");
 direct(clamp(samples/3,6,48));note("Direct sun and soft lamp visibility");
 vector<L> received(W*H);
 for(int i=1;i<=3;i++){
  bounce(i==1?samples:max(6,samples/(i==2?4:12)),i,received);
  note(i==1?"First diffuse bounce and occlusion":i==2?"Second diffuse bounce":"Third diffuse bounce");
  filterImage(received,i==1?3:4,i==1);
  for(int k=0;k<W*H;k++)if(texel[k].id>=0){
   result[k].indirect=result[k].indirect+received[k];
   incident[k]=received[k].reflect(texel[k].colour);
  }
  note("Geometry-aware denoise");
 }
 maps();note("Baked lightmaps");
 probes();note("Baked reflection probes");
}
