// Three.js scene. Every frame goes through one pipeline: N sub-frames are averaged
// (motion blur, soft shadows, smooth edges), so preview and export look the same.
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {NP,N,LO,HI,cages,RECN,HZ} from './sim.js';
const GLSL=`
uniform highp sampler2D cage;uniform float row;
vec3 cg(int i,int j,int k){return texelFetch(cage,ivec2(i+8*(j+5*k),int(row)),0).xyz;}
void bs(float u,float n,out int c,out vec3 w,out vec3 d){u=clamp(u,0.,n);float f=min(n-1.,floor(u));c=int(f);float t=u-f,a=f<.5?1.:.5,b=f>n-1.5?1.:.5;
 w.x=(1.-t)*(1.-t)*a;w.z=t*t*b;w.y=1.-w.x-w.z;d.x=-2.*(1.-t)*a;d.z=2.*t*b;d.y=-d.x-d.z;}
vec3 ffd(vec3 p,out mat3 J){vec3 lo=vec3(${LO.map(v=>v.toFixed(5))}),cs=vec3(${HI.map((h,a)=>((h-LO[a])/N[a]).toFixed(8))});vec3 u=(p-lo)/cs;ivec3 c;vec3 wx,wy,wz,dx,dy,dz;
 bs(u.x,${N[0]}.,c.x,wx,dx);bs(u.y,${N[1]}.,c.y,wy,dy);bs(u.z,${N[2]}.,c.z,wz,dz);vec3 r=vec3(0.),a=r,b=r,e=r;
 for(int k=0;k<3;k++)for(int j=0;j<3;j++)for(int i=0;i<3;i++){vec3 q=cg(c.x+i,c.y+j,c.z+k);r+=q*wx[i]*wy[j]*wz[k];a+=q*dx[i]*wy[j]*wz[k];b+=q*wx[i]*dy[j]*wz[k];e+=q*wx[i]*wy[j]*dz[k];}
 J=mat3(a/cs.x,b/cs.y,e/cs.z);return r;}
`;
export class Stage{
  constructor(canvas){
    this.cv=canvas;const R=this.R=new T.WebGLRenderer({canvas,antialias:false,alpha:true,premultipliedAlpha:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});
    R.setPixelRatio(1);R.shadowMap.enabled=true;R.shadowMap.type=T.PCFShadowMap;R.shadowMap.autoUpdate=true;R.toneMapping=T.NoToneMapping;R.setClearColor(0,0);
    const S=this.S=new T.Scene();this.C=new T.PerspectiveCamera(30,16/9,.1,80);
    const pm=new T.PMREMGenerator(R);S.environment=pm.fromScene(new RoomEnvironment(),.04).texture;
    const k=this.key=new T.DirectionalLight(0xfff4ec,2.3);k.castShadow=true;k.shadow.mapSize.set(2048,2048);k.shadow.bias=-.0004;k.shadow.normalBias=.014;S.add(k,k.target);
    this.rim=new T.DirectionalLight(0xffe0e4,.7);S.add(this.rim);
    const pl=(rx)=>{const pg=new T.PlaneGeometry(60,30);pg.translate(0,rx?-15:15,0);const m=new T.Mesh(pg,new T.ShadowMaterial({color:0x2a0a12,opacity:.3}));m.rotation.x=rx;m.receiveShadow=true;S.add(m);return m};this.floor=pl(-Math.PI/2);this.wall=pl(0);
    this.box=new T.Group();const g=new T.BoxGeometry(1,1,1);this.boxL=new T.LineSegments(new T.EdgesGeometry(g),new T.LineBasicMaterial({color:0xffffff,transparent:true}));this.boxF=new T.Mesh(g,new T.MeshBasicMaterial({color:0xffffff,transparent:true,side:T.BackSide,depthWrite:false}));this.box.add(this.boxF,this.boxL);S.add(this.box);
    this.guide=new T.Group();this.guideBox=new T.LineSegments(new T.EdgesGeometry(g),new T.LineBasicMaterial({color:0x222222}));const nl=new T.Group();const pts=[];for(const a of[0,1,2])for(const s of[-1,1]){const v=[0,0,0];v[a]=s*.28;pts.push(new T.Vector3(...v))}
    nl.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:0x111111,depthTest:false,transparent:true})),new T.Mesh(new T.OctahedronGeometry(.07),new T.MeshBasicMaterial({color:0xffd21f,depthTest:false,transparent:true})));nl.traverse(o=>o.renderOrder=20);this.nul=nl;this.guide.add(this.guideBox,nl);S.add(this.guide);
    this.buf=new Float32Array(3*NP*4);this.tex=new T.DataTexture(this.buf,NP,3,T.RGBAFormat,T.FloatType);this.tex.needsUpdate=true;
    const q=new T.PlaneGeometry(2,2),vs='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';this.qc=new T.OrthographicCamera(-1,1,1,-1,0,1);
    this.add=new T.Mesh(q,new T.ShaderMaterial({uniforms:{t:{value:null},k:{value:1}},vertexShader:vs,fragmentShader:'varying vec2 v;uniform sampler2D t;uniform float k;void main(){gl_FragColor=texture2D(t,v)*k;}',blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneFactor,depthTest:false,depthWrite:false,transparent:true}));
    this.out=new T.Mesh(q,new T.ShaderMaterial({uniforms:{t:{value:null},a:{value:new T.Color},b:{value:new T.Color},bg:{value:1}},vertexShader:vs,fragmentShader:`varying vec2 v;uniform sampler2D t;uniform vec3 a,b;uniform float bg;
      vec3 s(vec3 c){c=clamp(c,0.,1.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
      float h(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
      void main(){vec4 c=texture2D(t,v);c.a=clamp(c.a,0.,1.);float n=(h(gl_FragCoord.xy)-.5)/255.;
       if(bg>.5){vec3 g=mix(b,a,smoothstep(0.,1.,v.y));gl_FragColor=vec4(s(c.rgb+g*(1.-c.a))+n,1.);}
       else gl_FragColor=c.a<.002?vec4(0.):vec4(s(c.rgb/c.a),c.a);}`,depthTest:false,depthWrite:false,blending:T.NoBlending}));
  }
  async load(buf){
    const cib=self.createImageBitmap;self.createImageBitmap=undefined;let g;try{g=await new GLTFLoader().parseAsync(buf,'')}finally{self.createImageBitmap=cib}
    const pts=[];const mats=new Map();
    const patch=(m,row)=>{m.onBeforeCompile=s=>{s.uniforms.cage={value:this.tex};s.uniforms.row={value:row};s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\n'+GLSL);
        s.vertexShader=m.isMeshDepthMaterial?s.vertexShader.replace('#include <begin_vertex>','mat3 fJ;vec3 transformed=ffd(position,fJ);'):
          s.vertexShader.replace('#include <beginnormal_vertex>','mat3 fJ;vec3 fP=ffd(position,fJ);vec3 objectNormal=normalize(cross(fJ[1],fJ[2])*normal.x+cross(fJ[2],fJ[0])*normal.y+cross(fJ[0],fJ[1])*normal.z);').replace('#include <begin_vertex>','vec3 transformed=fP;')};m.customProgramCacheKey=()=>'ffd';return m};
    const dep=[0,1,2].map(r=>patch(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide}),r));
    g.scene.traverse(o=>{if(!o.isMesh)return;const row=/^(Kant_padi|Padi)_L/.test(o.name)?1:/^(Kant_padi|Padi)_R/.test(o.name)?2:0;o.frustumCulled=false;o.castShadow=o.receiveShadow=true;const k=o.material.name+row;
      if(!mats.has(k)){const m=o.material.clone();if(m.map){m.map.anisotropy=8;if(m.normalMap)m.normalMap.anisotropy=8}m.shadowSide=T.DoubleSide;mats.set(k,patch(m,row))}o.material=mats.get(k);o.customDepthMaterial=dep[row];pts.push(...o.geometry.attributes.position.array)});
    this.S.add(g.scene);return new Float32Array(pts)
  }
  targets(w,h){if(this.w===w&&this.h===h)return;this.w=w;this.h=h;this.R.setSize(w,h,false);this.rt?.dispose();this.ac?.dispose();this.rt=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,samples:4});this.ac=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthBuffer:false})}
  camera(P,w,h,at){const c=this.C,H=P.cube/2;c.fov=P.fov;c.aspect=w/h;const t=Math.tan(P.fov*Math.PI/360),d=(H*.98/Math.min(t,t*c.aspect)+H*.55)*P.camDist/100,a=P.camAz*Math.PI/180,e=P.camEl*Math.PI/180,f=P.follow/100;
    const o=at?at.map(v=>v*f):[0,0,0];c.position.set(o[0]+d*Math.cos(e)*Math.sin(a),o[1]+d*Math.sin(e),o[2]+d*Math.cos(e)*Math.cos(a));c.lookAt(...o);c.updateProjectionMatrix();c.updateMatrixWorld()}
  /** rec/at(t): fills the cage for time t. opt:{w,h,n,shutter,transparent,guides} */
  render(P,pose,t,opt){
    const{w,h,n}=opt,R=this.R;this.targets(w,h);const H=P.cube/2;
    this.floor.position.set(0,-H-.003,-H-.003);this.wall.position.set(0,-H-.003,-H-.003);this.floor.material.opacity=this.wall.material.opacity=P.shadow/100;this.floor.visible=this.wall.visible=P.shadow>0;
    this.box.visible=P.cubeVis>0;this.box.scale.setScalar(P.cube);this.boxL.material.opacity=P.cubeVis/100;this.boxF.material.opacity=P.cubeVis/100*.14;
    this.guide.visible=!!opt.guides;this.guideBox.scale.setScalar(P.cube);
    this.S.environmentIntensity=.42*P.fill/50;this.key.intensity=2.3*P.light/50;this.rim.intensity=.7*P.light/50;
    const la=P.lightAz*Math.PI/180,le=P.lightEl*Math.PI/180,L=H*2.6+3,ld=[Math.cos(le)*Math.sin(la),Math.sin(le),Math.cos(le)*Math.cos(la)],sc=this.key.shadow.camera,ex=H*1.9+.4;if(sc.right!==ex){Object.assign(sc,{left:-ex,right:ex,top:ex,bottom:-ex,near:.3,far:L*2+H*3});sc.updateProjectionMatrix()}
    this.rim.position.set(-ld[0]*4,2.5,-ld[2]*4-1);this.key.shadow.radius=n>1?1.6:1+P.lightSoft/22;
    R.setRenderTarget(this.ac);R.clear();
    for(let i=0;i<n;i++){
      const f=(i+.5)/n,a=i*2.399963,r=Math.sqrt(f)*P.lightSoft/100*L*.13,ts=t+(n>1?(f-.5)*opt.shutter:0);
      const ctl=pose(ts,this.buf);this.tex.needsUpdate=true;this.nul.position.set(...ctl.c);this.nul.quaternion.set(...ctl.q);
      this.camera(P,w,h,ctl.com);
      if(n>1){const j=[(i*.754877666)%1-.5,(i*.569840291)%1-.5];this.C.setViewOffset(w,h,j[0],j[1],w,h)}else this.C.clearViewOffset();
      this.key.position.set(ld[0]*L+(n>1?Math.cos(a)*r:0),ld[1]*L,ld[2]*L+(n>1?Math.sin(a)*r:0));
      R.setRenderTarget(this.rt);R.clear();R.render(this.S,this.C);
      this.add.material.uniforms.t.value=this.rt.texture;this.add.material.uniforms.k.value=1/n;R.setRenderTarget(this.ac);const ac=R.autoClear;R.autoClear=false;const sh=R.shadowMap.autoUpdate;R.shadowMap.autoUpdate=false;R.render(this.add,this.qc);R.autoClear=ac;R.shadowMap.autoUpdate=sh}
    const u=this.out.material.uniforms;u.t.value=this.ac.texture;u.a.value.set(P.bg1);u.b.value.set(P.bg2);u.bg.value=opt.transparent?0:1;
    R.setRenderTarget(null);R.render(this.out,this.qc)
  }
}
/** pose from a baked clip, linear between 1/240 s steps */
export function poser(clip){const tmp=new Float32Array(RECN);return(t,out)=>{const k=Math.max(0,Math.min(clip.n-1e-6,t*HZ)),i=Math.floor(k),f=k-i,o=clip.o,a=i*RECN,b=a+RECN;for(let j=0;j<RECN;j++)tmp[j]=o[a+j]+(o[b+j]-o[a+j])*f;return poseOf(tmp,0,out)}}
export function poseOf(rec,at,out){if(out)cages(rec,at,out);const s=at+NP*3+14,com=[0,0,0];for(let i=0;i<NP*3;i++)com[i%3]+=rec[at+i]/NP;return{c:[rec[s],rec[s+1],rec[s+2]],q:[rec[s+3],rec[s+4],rec[s+5],rec[s+6]],com}}
