// Small linear colour maps for the offline solve. All repeating room textures
// use mirrored repeats. The other samplers stay within the unit square.
vector<V> mapsLinear;
int side;
void readMaps(ifstream& input,int count,int size){
 side=size;
 if(count<1||count>128||side!=256)throw runtime_error("Unexpected texture layout");
 mapsLinear.resize(count*side*side);
 vector<unsigned char> bytes(mapsLinear.size()*4);
 input.read((char*)bytes.data(),bytes.size());
 if(!input)throw runtime_error("Truncated reflectance data");
 float lut[256];
 for(int j=0;j<256;j++){
  float q=j/255.f;
  lut[j]=q<.04045f?q/12.92f:powf((q+.055f)/1.055f,2.4f);
 }
 for(size_t j=0;j<mapsLinear.size();j++){
  auto p=&bytes[4*j];mapsLinear[j]={lut[p[0]],lut[p[1]],lut[p[2]]};
 }
}
V pigment(const Triangle& t,float u,float v){
 V diffuse=t.diffuse;
 if(t.texture>=0){
  auto coord=[](float x){
   float a=x-2.f*floorf(x*.5f);
   return min(side-1,int((1-abs(a-1.f))*side));
  };
  const int x=coord(t.a.s*(1-u-v)+t.b.s*u+t.c.s*v);
  const int y=coord(t.a.t*(1-u-v)+t.b.t*u+t.c.t*v);
  diffuse=diffuse*mapsLinear[side*(side*int(t.texture)+y)+x];
 }
 return low(diffuse+V(.016f),V(.975f));
}

// The two panels in their closed positions form a separate ray accelerator.
// Use geometric visibility to the actual pleats. A thin-surface approximation
// converts the light behind them into a broad warm emitter, with soft bars.
Accelerator curtainBVH;
vector<Triangle> drawn;
bool throughCloth(V origin,V dir,float limit,V& emitted,bool light){
 if(min(origin.x,origin.x+dir.x*limit)>-1.78f)return false;
 auto h=curtainBVH.trace(origin,dir,limit);
 if(h.id<0)return false;
 if(!light)return true;
 const auto& t=drawn[h.id];
 V n=unit(t.a.n*(1-h.u-h.v)+t.b.n*h.u+t.c.n*h.v);
 const V pos=origin+dir*h.t;
 const float x=pos.x+2.5f,y=pos.y+x*.675f,z=pos.z+.32f-x*.12f;
 const float pane=smooth(.76f,.95f,y)*(1.f-smooth(2.49f,2.67f,y))*(1.f-smooth(.95f,1.14f,abs(z)));
 const float glass=smooth(.84f,1.05f,pos.y)*(1.f-smooth(2.43f,2.67f,pos.y))*
                   (1.f-smooth(.86f,1.13f,abs(pos.z+.32f)));
 const float lattice=smooth(.015f,.063f,abs(remainderf(z,.517f)))*
                     smooth(.011f,.072f,abs(remainderf(y-1.32f,.415f)));
 const float facing=.35f+.65f*abs(dot(n,sun));
 const float yarn=sat(.41f+gray(pigment(t,h.u,h.v))*3.7f);
 emitted=V(.69f,.386f,.137f)*(yarn*(glass*.46f+pane*facing*(.6f+1.17f*lattice)));
 emitted+=V(.014f,.019f,.016f);
 return true;
}
