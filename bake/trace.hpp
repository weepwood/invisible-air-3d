#pragma once
#include <algorithm>
#include <atomic>
#include <cmath>
#include <chrono>
#include <cstdint>
#include <cstdlib>
#include <cstdio>
#include <fstream>
#include <stdexcept>
#include <thread>
#include <vector>

using namespace std;
constexpr float pi=3.141592653589793f, inf=1e12f;
float sat(float a){return max(0.f,min(1.f,a));}
float smooth(float lo,float hi,float a){float u=sat((a-lo)/(hi-lo));return u*u*(3-2*u);}
struct V {
 float x=0,y=0,z=0;
 V()=default;
 V(float v):x(v),y(v),z(v){}
 V(float x_,float y_,float z_):x(x_),y(y_),z(z_){}
 V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
 V operator-(V b)const{return {x-b.x,y-b.y,z-b.z};}
 V operator*(V b)const{return {x*b.x,y*b.y,z*b.z};}
 V operator*(float b)const{return {x*b,y*b,z*b};}
 V operator/(float b)const{return (*this)*(1.f/b);}
 V& operator+=(V b){return *this=*this+b;}
 float operator[](int axis)const{return axis==0?x:axis==1?y:z;}
};
inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
inline V cross(V a,V b){return V(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);}
inline float len(V a){return sqrtf(dot(a,a));}
inline V unit(V a){return a*(1.f/max(1e-15f,len(a)));}
inline float gray(V a){return dot(a,V(.48f,.39f,.13f));}
inline V low(V a,V b){return {min(a.x,b.x),min(a.y,b.y),min(a.z,b.z)};}
inline V high(V a,V b){return {max(a.x,b.x),max(a.y,b.y),max(a.z,b.z)};}
struct Vertex {V p,n;float u,v,s,t;};
struct Triangle {Vertex a,b,c; V diffuse;float kind,texture;};
static_assert(sizeof(Triangle)==140,"Expected packed triangles");
struct Hit {int id=-1; float t=inf,u=0,v=0;};
struct Box {
 V mn=V(inf),mx=V(-inf);
 void grow(V p){mn=low(mn,p);mx=high(mx,p);}
 void grow(const Box& b){mn=low(mn,b.mn);mx=high(mx,b.mx);}
 float area()const{V v=mx-mn;return max(0.f,v.x*(v.y+v.z)+v.y*v.z);}
 float entry(V p,V inv,float limit)const{
  V a=(mn-p)*inv,b=(mx-p)*inv,lo=low(a,b),hi=high(a,b);
  float near=max(max(lo.x,lo.y),max(lo.z,0.f)),far=min(min(hi.x,hi.y),min(hi.z,limit));
  return near<=far?near:inf;
 }
};
struct Node {Box box; int child=0,count=0;};
struct Facet {V p,e1,e2; int id;};
struct Builder {Box b; V mid; int id;};
struct Accelerator {
 vector<Node> nodes;vector<Facet> faces;
 vector<Builder> items;
 void build(int id,int l,int r,const vector<Triangle>& tris,int depth){
  Box bounds,centroids;
  for(int i=l;i<r;i++){bounds.grow(items[i].b);centroids.grow(items[i].mid);}
  nodes[id].box=bounds;
  const int N=16;
  float best=(r-l-.2f)*bounds.area();
  int axis=-1;float plane=0;
  if(r-l>4&&depth<56)for(int k=0;k<3;k++){
   const float span=centroids.mx[k]-centroids.mn[k];
   if(span<1e-6f)continue;
   struct Bin {Box b;int count=0;};
   Bin bins[N];
   float scale=N/span;
   for(int i=l;i<r;i++){
    auto& bin=bins[min(N-1,max(0,int((items[i].mid[k]-centroids.mn[k])*scale)))];
    bin.b.grow(items[i].b);bin.count++;
   }
   float leftCost[N]={};Box left,right;int nl=0,nr=0;
   for(int i=0;i<N-1;i++){
    if(bins[i].count)left.grow(bins[i].b);
    nl+=bins[i].count;leftCost[i]=nl?left.area()*nl:0;
   }
   for(int i=N-1;i>0;i--){
    if(bins[i].count)right.grow(bins[i].b);
    nr+=bins[i].count;
    if(nr==0||nr==r-l)continue;
    float cost=leftCost[i-1]+right.area()*nr;
    if(cost<best){best=cost;axis=k;plane=centroids.mn[k]+i/scale;}
   }
  }
  if(axis>=0){
   int mid=int(partition(items.begin()+l,items.begin()+r,[&](const auto& a){return a.mid[axis]<plane;})-items.begin());
   if(l<mid&&mid<r){
    int child=int(nodes.size());nodes[id].child=child;
    nodes.resize(child+2);
    build(child,l,mid,tris,depth+1);build(child+1,mid,r,tris,depth+1);return;
   }
  }
  nodes[id].child=int(faces.size());nodes[id].count=r-l;
  for(int i=l;i<r;i++){
   auto& t=tris[items[i].id];
   faces.push_back({t.a.p,t.b.p-t.a.p,t.c.p-t.a.p,items[i].id});
  }
 }
 void init(const vector<Triangle>& tris){
  for(int i=0;i<(int)tris.size();i++){
   auto& t=tris[i];
   if(len(cross(t.b.p-t.a.p,t.c.p-t.a.p))<1e-11f)continue;
   Box b;b.grow(t.a.p);b.grow(t.b.p);b.grow(t.c.p);
   b.mn=b.mn-V(.000001f);b.mx=b.mx+V(.000001f);
   items.push_back({b,(b.mn+b.mx)*.5f,i});
  }
  nodes.resize(1);build(0,0,int(items.size()),tris,0);
  vector<Builder>().swap(items);
 }
 // Iterative nearest/any-hit traversal of a binned surface area hierarchy.
 template<bool any=false> Hit trace(V p,V dir,float limit=20.f)const{
  auto inv=[](float x){return (fabsf(x)>1e-12f)?1.f/x:copysignf(1e12f,x);};
  V reciprocal(inv(dir.x),inv(dir.y),inv(dir.z));
  int stack[64]={0};float starts[64]={0};int sp=1;
  Hit hit;hit.t=limit;
  while(sp){
   --sp;
   if(starts[sp]>=hit.t)continue;
   const auto& node=nodes[stack[sp]];
   if(node.count){
    for(int i=node.child;i<node.child+node.count;i++){
     const auto& f=faces[i];
     V h=cross(dir,f.e2);float a=dot(f.e1,h);
     if(fabsf(a)<1e-11f)continue;
     V s=p-f.p;float u=dot(s,h)/a;
     if(u<0||u>1)continue;
     V q=cross(s,f.e1);float v=dot(dir,q)/a;
     if(v<0||u+v>1)continue;
     float t=dot(f.e2,q)/a;
     if(t>.000035f&&t<hit.t){
      hit={f.id,t,u,v};
      if(any)return hit;
     }
    }
   }else{
    int a=node.child,b=a+1;
    float x=nodes[a].box.entry(p,reciprocal,hit.t),y=nodes[b].box.entry(p,reciprocal,hit.t);
    if(x<y){swap(a,b);swap(x,y);}
    if(x<inf){stack[sp]=a;starts[sp++]=x;}
    if(y<inf){stack[sp]=b;starts[sp++]=y;}
   }
  }
  return hit;
 }
};
int workers=std::clamp(int(thread::hardware_concurrency())-2,1,8);
template<class F>void run(int count,F op){
 atomic<int> counter{0};vector<thread> pool;
 for(int i=0;i<workers;i++)pool.emplace_back([&](){
  for(;;){int n=counter.fetch_add(1);if(n>=count)return;op(n);}
 });
 for(auto& t:pool)t.join();
}
float noise(unsigned x){
 x^=x>>16;x*=0x7feb352du;x^=x>>15;x*=0x846ca68bu;x^=x>>16;
 return float(x>>8)*(1.f/16777216.f);
}
struct Basis {
 V u,v,n;
 explicit Basis(V dir,float phase=0){
  n=dir;
  u=unit(cross(fabs(n.y)<.96f?V(0,1,0):V(1,0,0),n));v=cross(n,u);
  if(phase!=0){
   u=u*cosf(phase)+v*sinf(phase);v=cross(n,u);
  }
 }
 V apply(V s)const{return u*s.x+v*s.y+n*s.z;}
};
vector<V> hemisphere(int count){
 vector<V> samples;
 for(int i=0;i<count;i++){
  float r=sqrtf((i+.5f)/count),a=2.39996323f*i;
  samples.emplace_back(r*cosf(a),r*sinf(a),sqrtf(max(0.f,1.f-r*r)));
 }
 return samples;
}
