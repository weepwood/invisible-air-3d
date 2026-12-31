// Hot loops for the 40 x 24 x 32 grid. Arithmetic in double precision, one
// rounding to Float32 at the same assignments as the JavaScript reference.
// Keep the sweep order and residual tests identical to World.solve().
enum { X=40, Y=24, Z=32, S=X*Y, N=S*Z, ROWS=4*3*Y*Z };
typedef struct {
 float u[N],v[N],w[N],t[N],p[N],d[N],A[N],B[N],C[N],D[N],weight[N];
 unsigned char solid[N];
 int rows[ROWS];
 double east[Y*Z],north[X];
} Grid;

static Grid grid;
Grid *getGrid(void){return &grid;}
int rowLimit(void){return ROWS;}

static inline double bound(double v,double limit){
 return v<.05?.05:v>limit?limit:v;
}
static inline double sample(const float *a,int i,double f,double g,double h){
 int j=i+X,k=i+S,m=k+X;
 return ((a[i]*(1-f)+a[i+1]*f)*(1-g)+(a[j]*(1-f)+a[j+1]*f)*g)*(1-h)+
        ((a[k]*(1-f)+a[k+1]*f)*(1-g)+(a[m]*(1-f)+a[m+1]*f)*g)*h;
}
void transport(int length,int swapped){
 Grid *r=&grid;
 const float *t=swapped?r->D:r->t;
 float *out=swapped?r->t:r->D;
 const double dt=(1./24.)/.125;
 for(int k=0;k<length;k+=3){
  int row=r->rows[k+2],iy=row%Y,iz=row/Y,lo=row*X;
  double drift=r->east[row];
  for(int i=r->rows[k],end=r->rows[k+1];i<end;i++){
   int ix=i-lo;
   double a=bound(ix-r->u[i]*dt,38.95),b=bound(iy-r->v[i]*dt,22.95),c=bound(iz-r->w[i]*dt,30.95);
   int j=(int)a+(int)b*X+(int)c*S;
   double f=a-(int)a,g=b-(int)b,h=c-(int)c;
   double temp=sample(t,j,f,g,h);
   r->A[i]=sample(r->u,j,f,g,h)*.988+drift;
   r->B[i]=sample(r->v,j,f,g,h)*.988+.0021*(temp-22.);
   r->C[i]=sample(r->w,j,f,g,h)*.988+r->north[ix];
   // Mix the backtraced parcel with its six neighbours using positive weights.
   out[i]=temp+.012*((double)t[i-1]+t[i+1]+t[i-X]+t[i+X]+t[i-S]+t[i+S]-6.*temp)+.00038*(22.-temp);
  }
 }
}

int project(int length){
 Grid *r=&grid;
 const int *rows=r->rows;
 const float *a=r->A,*b=r->B,*c=r->C;
 float *p=r->p,*d=r->d;
 const unsigned char *s=r->solid;
 // Apply the wall condition before taking the divergence, too.
 for(int k=0;k<length;k+=3){
  for(int i=rows[k],end=rows[k+1];i<end;i++){
   r->u[i]=s[i+1]||s[i-1]?0:a[i];
   r->v[i]=s[i+X]||s[i-X]?0:b[i];
   r->w[i]=s[i+S]||s[i-S]?0:c[i];
  }
 }
 double rhs=0;
 for(int k=0;k<length;k+=3){
  for(int i=rows[k],end=rows[k+1];i<end;i++){
   d[i]=-.5*((double)r->u[i+1]-r->u[i-1]+r->v[i+X]-r->v[i-X]+r->w[i+S]-r->w[i-S]);
   rhs+=(double)d[i]*d[i];
   p[i]*=.95;
  }
 }
 int q=0;
 while(q<10){
  q++;
  for(int k=0;k<length;k+=3){
   for(int i=rows[k],end=rows[k+1];i<end;i++){
    double target=((double)d[i]+p[i+1]+p[i-1]+p[i+X]+p[i-X]+p[i+S]+p[i-S])*r->weight[i];
    p[i]+=1.25*(target-p[i]);
   }
  }
  if(q==4||q==7){
   double error=0;
   for(int k=0;k<length;k+=3){
    for(int i=rows[k],end=rows[k+1];i<end;i++){
     double residual=(double)d[i]+p[i+1]+p[i-1]+p[i+X]+p[i-X]+p[i+S]+p[i-S]-(double)p[i]/r->weight[i];
     error+=residual*residual;
    }
   }
   if(error<=.07*.07*rhs)break;
  }
 }
 for(int k=0;k<length;k+=3){
  for(int i=rows[k],end=rows[k+1];i<end;i++){
   r->u[i]=s[i+1]||s[i-1]?0:a[i]-.5*((double)p[i+1]-p[i-1]);
   r->v[i]=s[i+X]||s[i-X]?0:b[i]-.5*((double)p[i+X]-p[i-X]);
   r->w[i]=s[i+S]||s[i-S]?0:c[i]-.5*((double)p[i+S]-p[i-S]);
  }
 }
 return q;
}
