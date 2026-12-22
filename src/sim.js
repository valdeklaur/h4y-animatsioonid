// Deterministic soft-body simulation of the sofa (metres, y up, sofa front +z).
// The sofa is a 8x5x5 cage of point masses; the mesh follows it through a smooth quadratic B-spline.
export const N=[6,3,3], D=[8,5,5], NP=200, HZ=240, DT=1/HZ;
export const LO=[-1.115,-.002,-.516], HI=[1.115,.854,.49];
const CELL=[0,1,2].map(a=>(HI[a]-LO[a])/N[a]);
export const id=(i,j,k)=>i+D[0]*(j+D[1]*k);
const grev=(i,n)=>i===0?0:i===n+1?n:i-.5;
export const REST=new Float64Array(NP*3);
for(let k=0;k<D[2];k++)for(let j=0;j<D[1];j++)for(let i=0;i<D[0];i++){const o=id(i,j,k)*3;REST[o]=LO[0]+CELL[0]*grev(i,N[0]);REST[o+1]=LO[1]+CELL[1]*grev(j,N[1]);REST[o+2]=LO[2]+CELL[2]*grev(k,N[2])}
export const MID=[(LO[0]+HI[0])/2,(LO[1]+HI[1])/2,(LO[2]+HI[2])/2];
/** 27 cage points and weights that carry a rest-pose point */
export function weights(p){
  const ax=[];
  for(let a=0;a<3;a++){const n=N[a],u=Math.min(n,Math.max(0,(p[a]-LO[a])/CELL[a])),c=Math.min(n-1,Math.floor(u)),t=u-c,w0=(1-t)*(1-t)*(c===0?1:.5),w2=t*t*(c===n-1?1:.5);ax.push([c,[w0,1-w0-w2,w2]])}
  const ix=[],w=[];
  for(let k=0;k<3;k++)for(let j=0;j<3;j++)for(let i=0;i<3;i++){ix.push(id(ax[0][0]+i,ax[1][0]+j,ax[2][0]+k));w.push(ax[0][1][i]*ax[1][1][j]*ax[2][1][k])}
  return{ix,w}
}
const Q=new Float64Array(NP*3);for(let i=0;i<NP;i++)for(let a=0;a<3;a++)Q[i*3+a]=REST[i*3+a]-MID[a];
const AQ=[0,0,0];for(let i=0;i<NP;i++)for(let a=0;a<3;a++)AQ[a]+=Q[i*3+a]**2;
const EDGE=[];for(let k=0;k<D[2];k++)for(let j=0;j<D[1];j++)for(let i=0;i<D[0];i++){if(i+1<D[0])EDGE.push(id(i,j,k),id(i+1,j,k));if(j+1<D[1])EDGE.push(id(i,j,k),id(i,j+1,k));if(k+1<D[2])EDGE.push(id(i,j,k),id(i,j,k+1))}
const ATT=new Float64Array(NP);{let s=0;for(let i=0;i<NP;i++){ATT[i]=.25+Math.exp(-(Q[i*3]**2/.35+Q[i*3+1]**2/.12+Q[i*3+2]**2/.15));s+=ATT[i]}for(let i=0;i<NP;i++)ATT[i]*=NP/s}
// ---- small maths ----
const qmul=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
const qn=q=>{const l=Math.hypot(...q);return q.map(v=>v/l)};
export const qrot=v=>{const a=Math.hypot(...v);if(a<1e-9)return[0,0,0,1];const s=Math.sin(a/2)/a;return[v[0]*s,v[1]*s,v[2]*s,Math.cos(a/2)]};
export const qmat=([x,y,z,w])=>[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l)};
const clamp=(x,a,b)=>x<a?a:x>b?b:x, mix=(a,b,t)=>a+(b-a)*t;
const mv=(M,v)=>[M[0]*v[0]+M[1]*v[1]+M[2]*v[2],M[3]*v[0]+M[4]*v[1]+M[5]*v[2],M[6]*v[0]+M[7]*v[1]+M[8]*v[2]];
const mtv=(M,v)=>[M[0]*v[0]+M[3]*v[1]+M[6]*v[2],M[1]*v[0]+M[4]*v[1]+M[7]*v[2],M[2]*v[0]+M[5]*v[1]+M[8]*v[2]];
function rng(s){s=(s*2654435761)>>>0||1;return()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296}}
const PIL=[{c:[-.817,.639,.194],out:-1},{c:[.795,.642,.179],out:1}];
for(const p of PIL)Object.assign(p,weights(p.c));

/** What one stored moment holds: cage(600) pillowL(7) pillowR(7) controller(7) */
export const REC=NP*3+21;
export class Sim{
  constructor(P,samples){this.P=P;this.S=samples;this.reset()}
  reset(){
    const P=this.P,r=rng(P.seed);this.n=0;
    const yaw=P.yaw*Math.PI/180;this.ln=[0,0,0];this.cq=[0,Math.sin(yaw/2),0,Math.cos(yaw/2)];this.q=[...this.cq];
    const jit=P.seed>1?1:0,az=(P.dirAz+(r()-.5)*70*jit)*Math.PI/180,el=(P.dirEl+(r()-.5)*40*jit)*Math.PI/180;
    this.c=[0,0,0];this.cv=P.mode==='auto'?[Math.cos(el)*Math.cos(az)*P.speed,Math.sin(el)*P.speed,-Math.cos(el)*Math.sin(az)*P.speed]:[0,0,0];
    this.ax=norm([r()-.5,.9,r()-.5]);
    const M=qmat(this.q);this.x=new Float64Array(NP*3);this.v=new Float64Array(NP*3);this.a=new Float64Array(NP*3);this.g=new Float64Array(NP*3);
    for(let i=0;i<NP;i++){const p=mv(M,[Q[i*3],Q[i*3+1],Q[i*3+2]]);for(let a=0;a<3;a++){this.x[i*3+a]=p[a];this.v[i*3+a]=this.cv[a]}}
    this.pil=PIL.map(()=>({d:null,v:[...this.cv],th:[0,0,0],w:[0,0,0],pa:null,va:[...this.cv]}));this.inp=null
  }
  begin(){this.pillows(qmat(this.q),[0,0,0])}
  record(o,at){this.write(o,at);o.set(this.pil[0].th,at+REC);o.set(this.pil[1].th,at+REC+3);return o}
  /** inp: null or {t:[x,y,z],on:bool} */
  controller(inp){
    const P=this.P,c=this.c,v=this.cv,H=P.cube/2,sq=P.squash/100;
    const M=qmat(this.cq),E=[1.11,.425,.5];
    if(P.mode==='drag'&&inp&&inp.on){for(let a=0;a<3;a++){const ac=900*(inp.t[a]-c[a])-60*v[a];v[a]+=ac*DT}}
    else{
      v[1]-=P.gravity*DT;
      if(P.mode==='magnet'&&inp&&inp.on){const d=[0,1,2].map(a=>inp.t[a]-c[a]),l=Math.hypot(...d),f=P.magnet*1.1*Math.min(1,l/.5)/(l+1e-6);for(let a=0;a<3;a++)v[a]+=(d[a]*f-1.1*v[a])*DT}
      else if(P.mode!=='auto')for(let a=0;a<3;a++)v[a]-=.35*v[a]*DT;
    }
    const s=Math.hypot(...v),mx=16;if(s>mx)for(let a=0;a<3;a++)v[a]*=mx/s;
    for(let a=0;a<3;a++){
      c[a]+=v[a]*DT;
      const h=Math.abs(M[a*3])*E[0]+Math.abs(M[a*3+1])*E[1]+Math.abs(M[a*3+2])*E[2],lim=Math.max(0,H-h*mix(1.02,.3,sq));
      if(Math.abs(c[a])>lim){const sg=Math.sign(c[a]);c[a]=sg*lim;if(v[a]*sg>0){const n=[0,0,0];n[a]=-sg;const k=cross(n,norm(v));if(Math.abs(v[a])>.4)this.ax=norm(this.ax.map((x,i)=>x*.55+k[i]));v[a]*=-P.bounce/100}}
    }
    const w=P.spin*2*Math.PI*DT;if(w)this.cq=qn(qmul(qrot(this.ax.map(x=>x*w)),this.cq));
    this.cw=this.ax.map(x=>x*P.spin*2*Math.PI);
    // lean into the direction of travel
    const k=P.lean/100*.17,m=.75,g=[v[2]*k*.8,0,-v[0]*k],l=Math.hypot(...g),f=l>m?m/l:1;for(let a=0;a<3;a++)this.ln[a]+=(g[a]*f-this.ln[a])*DT*7;
    this.tq=qmul(qrot(this.ln),this.cq)
  }
  step(inp){
    const P=this.P,x=this.x,v=this.v,A=this.a,G=this.g;this.controller(inp);
    // rigid part of the motion
    const c=[0,0,0],vc=[0,0,0];for(let i=0;i<NP*3;i++){c[i%3]+=x[i]/NP;vc[i%3]+=v[i]/NP}
    const F=new Float64Array(9),L=[0,0,0];let xx=0,yy=0,zz=0,xy=0,xz=0,yz=0;
    for(let i=0;i<NP;i++){const o=i*3,rx=x[o]-c[0],ry=x[o+1]-c[1],rz=x[o+2]-c[2],vx=v[o]-vc[0],vy=v[o+1]-vc[1],vz=v[o+2]-vc[2];
      for(let b=0;b<3;b++){const q=Q[o+b]/AQ[b];F[b]+=rx*q;F[3+b]+=ry*q;F[6+b]+=rz*q}
      L[0]+=ry*vz-rz*vy;L[1]+=rz*vx-rx*vz;L[2]+=rx*vy-ry*vx;xx+=rx*rx;yy+=ry*ry;zz+=rz*rz;xy+=rx*ry;xz+=rx*rz;yz+=ry*rz}
    const I=[yy+zz,-xy,-xz,-xy,xx+zz,-yz,-xz,-yz,xx+yy],w=solve3(I,L);
    // rotation (iterative polar decomposition, warm started)
    let R;for(let it=0;it<5;it++){R=qmat(this.q);const om=[0,0,0];let dn=0;for(let b=0;b<3;b++){const r=[R[b],R[3+b],R[6+b]],f=[F[b],F[3+b],F[6+b]],k=cross(r,f);om[0]+=k[0];om[1]+=k[1];om[2]+=k[2];dn+=r[0]*f[0]+r[1]*f[1]+r[2]*f[2]}
      const s=1/(Math.abs(dn)+1e-9);this.q=qn(qmul(qrot(om.map(o=>o*s)),this.q))}
    R=qmat(this.q);
    const J=clamp(F[0]*(F[4]*F[8]-F[5]*F[7])-F[1]*(F[3]*F[8]-F[5]*F[6])+F[2]*(F[3]*F[7]-F[4]*F[6]),.25,2.5);
    const soft=P.soft/100,spr=P.springy/100,dmp=P.damp/100;
    const ws=2*Math.PI*mix(6.5,1.25,Math.sqrt(soft)),ks=ws*ws,z=mix(.015,.75,dmp*dmp*.7+dmp*.3)*(1.25-.5*spr),cs=2*z*ws,kn=ks*mix(1.2,2.6,soft);
    const wf=2*Math.PI*mix(.8,3.4,spr),kf=wf*wf,cf=2*wf*mix(.28,.95,dmp);
    const gam=clamp(Math.pow(J,-.55),.8,1.45);
    // stretch along the direction of travel
    const sp=Math.hypot(...vc),st=1+P.stretch/100*.55*(1-Math.exp(-sp/5)),la=1/Math.sqrt(st),u=sp>1e-6?vc.map(k=>k/sp):[0,0,0],dS=st-la;
    const fol=[0,1,2].map(a=>kf*(this.c[a]-c[a])+cf*(this.cv[a]-vc[a]));
    // turn towards the controller
    let dq=qmul(this.tq,[-this.q[0],-this.q[1],-this.q[2],this.q[3]]);if(dq[3]<0)dq=dq.map(k=>-k);
    const sn=Math.hypot(dq[0],dq[1],dq[2]),an=2*Math.atan2(sn,dq[3])/(sn||1),wr=wf*1.15,al=[0,1,2].map(a=>clamp(wr*wr*dq[a]*an,-160,160)+2*wr*mix(.3,.95,dmp)*(this.cw[a]-w[a]));
    for(let i=0;i<NP;i++){const o=i*3,q0=Q[o],q1=Q[o+1],q2=Q[o+2];let p0=(R[0]*q0+R[1]*q1+R[2]*q2)*gam,p1=(R[3]*q0+R[4]*q1+R[5]*q2)*gam,p2=(R[6]*q0+R[7]*q1+R[8]*q2)*gam;
      const d=(p0*u[0]+p1*u[1]+p2*u[2])*dS;G[o]=p0*la+u[0]*d;G[o+1]=p1*la+u[1]*d;G[o+2]=p2*la+u[2]*d;
      const rx=x[o]-c[0],ry=x[o+1]-c[1],rz=x[o+2]-c[2],W=ATT[i];
      A[o]=ks*(G[o]-rx)-cs*(v[o]-vc[0]-(w[1]*rz-w[2]*ry))+W*fol[0]+al[1]*rz-al[2]*ry;
      A[o+1]=ks*(G[o+1]-ry)-cs*(v[o+1]-vc[1]-(w[2]*rx-w[0]*rz))+W*fol[1]+al[2]*rx-al[0]*rz;
      A[o+2]=ks*(G[o+2]-rz)-cs*(v[o+2]-vc[2]-(w[0]*ry-w[1]*rx))+W*fol[2]+al[0]*ry-al[1]*rx}
    const cn=cs*.35;
    for(let e=0;e<EDGE.length;e+=2){const a=EDGE[e]*3,b=EDGE[e+1]*3;for(let k=0;k<3;k++){const f=kn*((x[b+k]-x[a+k])-(G[b+k]-G[a+k]))+cn*(v[b+k]-v[a+k]);A[a+k]+=f;A[b+k]-=f}}
    // integrate, then keep real surface points inside the cube
    const H=P.cube/2,X0=this.X0||(this.X0=new Float64Array(NP*3));X0.set(x);
    for(let i=0;i<NP*3;i++){v[i]+=A[i]*DT;x[i]+=v[i]*DT}
    const S=this.S;let hit=0;
    for(let it=0;it<2;it++)for(let s=0;s<S.length;s++){const{ix,w:W,ww}=S[s];let p0=0,p1=0,p2=0;for(let k=0;k<27;k++){const o=ix[k]*3,g=W[k];p0+=x[o]*g;p1+=x[o+1]*g;p2+=x[o+2]*g}
      const e0=p0>H?H-p0:p0<-H?-H-p0:0,e1=p1>H?H-p1:p1<-H?-H-p1:0,e2=p2>H?H-p2:p2<-H?-H-p2:0;
      if(e0||e1||e2){hit++;const f=.85/ww;for(let k=0;k<27;k++){const o=ix[k]*3,g=W[k]*f;x[o]+=e0*g;x[o+1]+=e1*g;x[o+2]+=e2*g}}}
    if(hit)for(let i=0;i<NP*3;i++)v[i]=clamp((x[i]-X0[i])/DT,-30,30);
    this.hit=hit;this.pillows(R,w);this.n++
  }
  pillows(R,w){
    const P=this.P,x=this.x,H=P.cube/2-.16,am=P.pillow/100;
    this.pil.forEach((s,i)=>{const b=PIL[i],a=[0,0,0],va=[0,0,0];for(let k=0;k<27;k++){const o=b.ix[k]*3,g=b.w[k];for(let c=0;c<3;c++){a[c]+=x[o+c]*g;va[c]+=this.v[o+c]*g}}
      if(!s.d){s.d=[...a];s.pa=[...a];s.va=va}
      const f=2*Math.PI*mix(9,2.4,Math.sqrt(am)),zt=mix(.7,.16,am),lim=.21*am+.0005;
      const acc=[0,1,2].map(c=>clamp((va[c]-s.va[c])/DT,-90,90));s.va=va;
      const loc=[0,0,0];
      for(let c=0;c<3;c++){s.v[c]+=(f*f*(a[c]-s.d[c])+2*zt*f*(va[c]-s.v[c]))*DT;s.d[c]+=s.v[c]*DT}
      let e=mtv(R,[s.d[0]-a[0],s.d[1]-a[1],s.d[2]-a[2]]);const e0=[...e];
      // may hop off the seat and slide, never into the seat, the armrest or the back
      e[1]=Math.max(e[1],-.012);if(e[0]*b.out>.012)e[0]=.012*b.out;e[2]=Math.max(e[2],-.05);
      const l=Math.hypot(...e);if(l>lim)e=e.map(k=>k*lim/l);
      let d=mv(R,e).map((k,c)=>clamp(k+a[c],-H,H));
      if(e.some((k,c)=>Math.abs(k-e0[c])>1e-9))for(let c=0;c<3;c++){const rel=s.v[c]-va[c];s.v[c]=va[c]+rel*.75+(d[c]-s.d[c])*6}
      s.d=d;
      const up=[R[1],R[4],R[7]],tq=cross(up,acc.map(k=>-k)),fr=f*1.15;
      for(let c=0;c<3;c++){s.w[c]+=(-fr*fr*s.th[c]-2*zt*fr*s.w[c]+tq[c]*1.6*am-w[c]*6*am)*DT;s.th[c]+=s.w[c]*DT}
      const m=.55*am+.0005,t=Math.hypot(...s.th);if(t>m)for(let c=0;c<3;c++){s.th[c]*=m/t;s.w[c]*=.8}
      s.pa=a})
  }
  write(o,at){for(let i=0;i<NP*3;i++)o[at+i]=this.x[i];let p=at+NP*3;for(const s of this.pil){const a=s.pa||[0,0,0],d=s.d||a;o.set([a[0],a[1],a[2]],p);o.set([d[0]-a[0],d[1]-a[1],d[2]-a[2]],p+3);o[p+6]=0;p+=7}
    o.set(this.c,p);o.set(this.tq||this.cq,p+3);
    return o}
}
function solve3(m,b){const[a,d,e,f,g,h,i,j,k]=m,A=g*k-h*j,B=h*i-f*k,C=f*j-g*i,D_=a*A+d*B+e*C||1e-9;return[(A*b[0]+(e*j-d*k)*b[1]+(d*h-e*g)*b[2])/D_,(B*b[0]+(a*k-e*i)*b[1]+(e*f-a*h)*b[2])/D_,(C*b[0]+(d*i-a*j)*b[1]+(a*g-d*f)*b[2])/D_]}
/** pick evenly spread surface points (farthest point sampling) */
export function sample(points,n){const m=points.length/3,d=new Float64Array(m).fill(1e9),out=[];let cur=0;for(let s=0;s<n;s++){const p=[points[cur*3],points[cur*3+1],points[cur*3+2]],k=weights(p);k.ww=k.w.reduce((a,b)=>a+b*b,0);k.p=p;out.push(k);let bi=0,bd=-1;for(let i=0;i<m;i++){const q=(points[i*3]-p[0])**2+(points[i*3+1]-p[1])**2+(points[i*3+2]-p[2])**2;if(q<d[i])d[i]=q;if(d[i]>bd){bd=d[i];bi=i}}cur=bi}return out}
/** Three cages (sofa, left pillow, right pillow) for rendering: out = Float32Array(3*NP*4) */
export function cages(rec,at,out){
  for(let i=0;i<NP;i++){const x=rec[at+i*3],y=rec[at+i*3+1],z=rec[at+i*3+2];out[i*4]=x;out[i*4+1]=y;out[i*4+2]=z;
    for(let p=0;p<2;p++){const s=at+NP*3+14+7+p*3,o=(NP*(p+1)+i)*4,b=at+NP*3+p*7,M=out['m'+p]||(out['m'+p]=qmat(qrot([rec[s],rec[s+1],rec[s+2]])));
      const r=[x-rec[b],y-rec[b+1],z-rec[b+2]];for(let c=0;c<3;c++)out[o+c]=rec[b+c]+rec[b+3+c]+M[c*3]*r[0]+M[c*3+1]*r[1]+M[c*3+2]*r[2]}}
  delete out.m0;delete out.m1;return out
}
export const RECN=REC+6;
/** Full clip at 240 steps per second. Same P (and take) -> same numbers. */
export function bake(P,samples){
  const s=new Sim(P,samples),n=Math.round(P.len*HZ)+HZ/8,o=new Float32Array((n+1)*RECN),T=P.take&&P.take.mode===P.mode?P.take.d:null;
  const put=k=>s.record(o,k*RECN);
  s.begin();put(0);
  for(let k=0;k<n;k++){let inp=null;if(T){const j=Math.min(T.length/4-1,k>>2)*4;inp={t:[T[j]/1000,T[j+1]/1000,T[j+2]/1000],on:!!T[j+3]}}s.step(inp);put(k+1)}
  return{o,n}
}
export const DEFAULTS={mode:'auto',seed:1,speed:3.8,dirAz:32,dirEl:48,gravity:3,bounce:100,spin:0,lean:55,yaw:-14,magnet:22,
  soft:76,springy:62,damp:24,squash:68,stretch:60,pillow:50,cube:3.5,cubeVis:0};
