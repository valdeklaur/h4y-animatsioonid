import {Sim,bake,sample,DEFAULTS as SD,RECN,HZ} from './sim.js';
import {Stage,poser,poseOf} from './stage.js';
import * as X from './exporter.js';
const $=i=>document.getElementById(i),KEY='diivani-animaator-1';
const D={...SD,len:8,fps:30,format:'16:9',res:1080,quality:12,blur:30,camAz:0,camEl:6,camDist:100,fov:24,follow:0,light:50,lightAz:-40,lightEl:52,lightSoft:55,fill:50,shadow:26,bg1:'#fbd3cb',bg2:'#f0a49d',take:null};
const PRE={
 'Classic':{},
 'Jelly':{soft:88,springy:72,damp:10,stretch:60,squash:72,speed:3.6,pillow:65},
 'Rubber ball':{gravity:11,speed:6.4,dirEl:62,bounce:100,soft:55,springy:72,damp:22,squash:62,stretch:60},
 'Space':{gravity:0,speed:1.7,spin:.07,lean:30,soft:45,springy:35,damp:30,squash:40,pillow:55,dirEl:28},
 'Wild':{speed:6.6,spin:.32,lean:80,soft:52,springy:78,damp:26,squash:60,stretch:85,pillow:75}};
const F={'16:9':[16,9],'9:16':[9,16],'1:1':[1,1],'4:5':[4,5]};
const UI=[
 ['Motion',1,[['speed','Speed',0,12,.1,' m/s'],['dirAz','Direction sideways',-180,180,1,'°'],['dirEl','Direction up',-90,90,1,'°'],['gravity','Gravity',0,20,.1,''],['bounce','Bounce',0,120,1,'%'],['spin','Spin',0,1.5,.01,' rev/s'],['lean','Lean with speed',0,100,1,'%'],['yaw','Sofa start angle',-180,180,1,'°'],['magnet','Magnet strength',2,60,1,'','magnet'],['seed','Variation',1,999,1,'']]],
 ['Material',1,[['soft','Softness',0,100,1,'%'],['springy','Springiness',0,100,1,'%'],['damp','Damping',0,100,1,'%'],['squash','Squash',0,100,1,'%'],['stretch','Stretch with speed',0,100,1,'%'],['pillow','Cushion wobble',0,100,1,'%']]],
 ['Scene',0,['Cube',['cube','Cube size',2.4,8,.05,' m'],['cubeVis','Cube visibility',0,100,1,'%'],'Camera',['camAz','Orbit',-180,180,1,'°'],['camEl','Height',-20,85,1,'°'],['camDist','Distance',30,220,1,'%'],['fov','Field of view',12,75,1,'°'],['follow','Follow the sofa',0,100,1,'%'],'Light',['light','Intensity',0,100,1,'%'],['lightAz','Direction',-180,180,1,'°'],['lightEl','Height',5,88,1,'°'],['lightSoft','Softness',0,100,1,'%'],['fill','Fill light',0,100,1,'%'],['shadow','Shadow on floor and wall',0,80,1,'%'],'Background','bg']],
 ['Clip',0,['clip']]];
const BG=[['#fbd3cb','#f0a49d'],['#ffe39a','#f7bf4b'],['#fff8f1','#f1dfd2'],['#cfe6f2','#8fbfdc'],['#cfe3cc','#93bd97'],['#9b3a50','#5a1526']];
const SIMK=new Set([...Object.keys(SD).filter(k=>!['cubeVis'].includes(k)),'len','take']);
let P={...D},smp,clip=null,pose=null,stage,view='clip',playing=false,t=0,sim=null,rec=null,guides=false,alpha=false,busy=false,stop=false,dirty=true,idle=0,scale=1,undo=[],last='';
const clean=o=>{const r={...D};for(const k in D){const v=o?.[k];if(v===undefined)continue;if(typeof D[k]==='number'){if(Number.isFinite(+v))r[k]=+v}else if(k==='bg1'||k==='bg2'){if(/^#[0-9a-f]{6}$/i.test(v))r[k]=v}else if(k==='format'){if(F[v])r[k]=v}else if(k==='mode'){if(['auto','drag','magnet'].includes(v))r[k]=v}else if(k==='take')r[k]=v&&Array.isArray(v.d)&&v.d.length>3&&v.d.every(Number.isFinite)?{mode:v.mode,d:v.d}:null}
  const lim=(k,a,b)=>r[k]=Math.min(b,Math.max(a,r[k]));for(const g of UI)for(const s of g[2])if(Array.isArray(s))lim(s[0],s[2],s[3]);lim('len',5,10);if(![24,25,30,50,60].includes(r.fps))r.fps=30;if(![720,1080,1440,2160].includes(r.res))r.res=1080;if(![4,12,24].includes(r.quality))r.quality=12;lim('blur',0,100);return r};
const settings=()=>JSON.stringify(P,(k,v)=>k==='d'&&Array.isArray(v)?v:v,1).replace(/\[\s+([-\d,\s]+?)\s+\]/g,(m,a)=>'['+a.replace(/\s+/g,'')+']');
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(P))}catch{}};
const size=()=>{const[a,b]=F[P.format],s=P.res/Math.min(a,b),e=v=>Math.round(v*s/2)*2;return[e(a),e(b)]};
const frames=()=>Math.round(P.len*P.fps);
// ---------- controls ----------
const syncs=[];
function el(tag,o={},...k){const e=Object.assign(document.createElement(tag),o);e.append(...k);return e}
function set(k,v,commit){if(P[k]===v&&!commit)return;P[k]=v;changed(SIMK.has(k));if(commit)push()}
function push(){const s=JSON.stringify(P);if(s!==last){if(last)undo.push(last);if(undo.length>60)undo.shift();last=s;$('undo').disabled=!undo.length}save()}
function slider([k,label,a,b,st,u,mode]){const id='p-'+k,r=el('input',{type:'range',id,min:a,max:b,step:st}),n=el('input',{type:'number',id:id+'-n',min:a,max:b,step:st});n.setAttribute('aria-label',label);const l=el('label',{textContent:label+(u.trim()?` (${u.trim()})`:''),title:'Double-click to reset'});l.htmlFor=id;
 l.ondblclick=()=>{set(k,D[k],1);sync()};r.oninput=()=>{set(k,+r.value);n.value=r.value};r.onchange=()=>push();n.onchange=()=>{set(k,Math.min(b,Math.max(a,+n.value||0)),1);sync()};
 const d=el('div',{className:'s'},l,n,r);syncs.push(()=>{r.value=P[k];n.value=+(+P[k]).toFixed(2);if(mode)d.hidden=P.mode!==mode;if(k==='bounce'||k==='seed'||k==='dirAz'||k==='dirEl')d.hidden=k!=='bounce'&&P.mode!=='auto';if(k==='speed')d.hidden=P.mode!=='auto'});return d}
function select(k,label,opts){const s=el('select',{id:'p-'+k});for(const[v,t]of opts)s.append(el('option',{value:v,textContent:t}));s.onchange=()=>{set(k,typeof D[k]==='number'?+s.value:s.value,1);sync()};syncs.push(()=>s.value=P[k]);const l=el('label',{textContent:label});l.htmlFor=s.id;return el('div',{className:'sel'},l,s)}
function check(id,label,get,put){const c=el('input',{type:'checkbox',id});c.onchange=()=>{put(c.checked);dirty=true;idle=0};syncs.push(()=>c.checked=get());return el('label',{className:'chk'},c,label)}
function build(){const u=$('ui'),seg=el('div',{className:'seg'});for(const[m,l]of[['auto','Bounce'],['drag','Drag'],['magnet','Magnet']]){const b=el('button',{textContent:l});b.onclick=()=>{if(P.mode!==m){P.mode=m;if(m!=='auto'&&P.take?.mode!==m)goLive();else{view='clip';say('')}changed(true);push();sync()}};syncs.push(()=>b.setAttribute('aria-pressed',P.mode===m));seg.append(b)}u.append(seg);
 const hint=el('p',{className:'note'});syncs.push(()=>hint.textContent={auto:'The controller bounces off the cube walls and the sofa follows it.',drag:'Grab the sofa, fling it and let go. Right-drag to orbit the camera.',magnet:'The sofa is pulled towards the pointer. Right-drag to orbit the camera.'}[P.mode]);u.append(hint);
 const pr=el('div',{className:'row'});for(const n in PRE){const b=el('button',{textContent:n});b.onclick=()=>{const keep={};for(const k of['speed','dirAz','dirEl','gravity','bounce','spin','lean','soft','springy','damp','squash','stretch','pillow'])keep[k]=PRE[n][k]??D[k];Object.assign(P,keep);changed(true);push();sync();if(view==='clip'){t=0;setPlay(true)}};pr.append(b)}
 u.append(el('h3',{textContent:'Presets'}),pr,el('div',{style:'height:14px'}));
 for(const[name,open,items]of UI){const d=el('details',{open:!!open},el('summary',{textContent:name}));for(const s of items){
   if(Array.isArray(s))d.append(slider(s));
   else if(s==='bg'){const w=el('div',{className:'sw'});for(const[a,b]of BG){const x=el('button',{title:a});x.setAttribute('aria-label','Background '+a);x.style.background=`linear-gradient(${a},${b})`;x.onclick=()=>{P.bg1=a;P.bg2=b;changed(false);push();sync()};w.append(x)}d.append(w);for(const[k,l]of[['bg1','Top colour'],['bg2','Bottom colour']]){const c=el('input',{type:'color',id:'p-'+k});c.oninput=()=>set(k,c.value);c.onchange=()=>push();syncs.push(()=>c.value=P[k]);const lb=el('label',{textContent:l});lb.htmlFor=c.id;d.append(el('div',{className:'sel'},lb,c))}}
   else if(s==='clip')d.append(slider(['len','Length',5,10,.5,' s']),select('format','Format',Object.keys(F).map(f=>[f,f])),select('res','Size',[[720,'720p'],[1080,'1080p'],[1440,'1440p'],[2160,'4K']]),select('fps','Frames per second',[24,25,30,50,60].map(f=>[f,f])),select('quality','Quality',[[4,'Fast draft'],[12,'Good'],[24,'Best']]),slider(['blur','Motion blur',0,100,1,'%']));
   else d.append(el('h3',{textContent:s}))}
  if(name==='Scene')d.append(check('v-alpha','Show transparent background in preview',()=>alpha,v=>alpha=v),check('v-guides','Show cube and controller (never exported)',()=>guides,v=>guides=v));
  u.append(d)}
 const b1=el('button',{id:'undo',textContent:'Undo',disabled:true}),b2=el('button',{textContent:'Settings…'}),b3=el('button',{textContent:'Reset'});
 b1.onclick=()=>{if(!undo.length)return;P=clean(JSON.parse(undo.pop()));last=JSON.stringify(P);b1.disabled=!undo.length;if(P.mode!=='auto'&&P.take?.mode!==P.mode)goLive();else view='clip';changed(true);save();sync()};
 b2.onclick=()=>{$('cfg').value=settings();$('cerr').textContent='';$('dlg').showModal()};b3.onclick=()=>{P={...D};view='clip';changed(true);push();sync()};
 u.append(el('div',{className:'row',style:'border-top:1px solid var(--line);padding-top:14px'},b1,b2,b3))}
function sync(){for(const f of syncs)f();const live=view==='live';$('c').classList.toggle('live',live);$('rec').hidden=!live;$('live').hidden=live||P.mode==='auto';$('play').hidden=$('tl').hidden=live;$('rec').textContent=rec?(rec.on?'Cancel take':'Waiting…'):'Record take';
 for(const i of['xmp4','xpng','xglb'])$(i).disabled=live||!clip||busy;$('play').disabled=!clip||busy;const[w,h]=size();$('info').textContent=live?'Record a take first to export.':`${w} × ${h}, ${P.fps} fps, ${P.len} s, ${frames()} frames`;fit()}
let bt=0;
function changed(s){dirty=true;idle=0;if(s&&smp){if(view==='live'){if(sim){sim.P=P}}else{clearTimeout(bt);bt=setTimeout(rebake,16)}}const[w,h]=size();$('info').textContent=view==='live'?$('info').textContent:`${w} × ${h}, ${P.fps} fps, ${P.len} s, ${frames()} frames`}
function rebake(){clearTimeout(bt);bt=0;clip=bake(P,smp);pose=poser(clip);t=Math.min(t,P.len);dirty=true;idle=0}
// ---------- live modes ----------
const ptr={t:[0,0,0],on:false};
function goLive(){view='live';rec=null;ptr.on=false;ptr.t=[0,0,0];sim=new Sim(P,smp);sim.begin();sim.acc=0;setPlay(false);sync();say(P.mode==='drag'?'Grab the sofa and fling it.':'Move the pointer, the sofa follows.')}
function liveStep(dt){sim.acc=Math.min(sim.acc+dt,.05);let k=Math.floor(sim.acc*HZ);sim.acc-=k/HZ;
 while(k--){if(sim.n%4===0){sim.inp={t:ptr.t.map(v=>Math.round(v*1000)/1000),on:ptr.on};if(rec?.on)rec.d.push(...ptr.t.map(v=>Math.round(v*1000)),ptr.on?1:0)}sim.step(sim.inp);
  if(rec?.on&&sim.n>=P.len*HZ){P.take={mode:P.mode,d:rec.d};rec=null;view='clip';rebake();t=0;push();sync();setPlay(true);say('Take recorded. You can now adjust settings and export the clip.',4000);return}}
 dirty=true}
$('rec').onclick=()=>{if(rec){rec=null;goLive();return}rec={on:false,d:[]};say(P.mode==='drag'?'Recording starts when you grab the sofa.':'Recording starts when the pointer enters the picture.');sync()};
$('live').onclick=()=>goLive();
function startRec(){sim=new Sim(P,smp);sim.begin();sim.acc=0;rec.on=true;rec.d=[];sync()}
// ---------- pointer ----------
const cv=$('c');let drag=null,off=[0,0,0];
function hitPlane(e,p0){const r=cv.getBoundingClientRect(),C=stage.C,x=(e.clientX-r.left)/r.width*2-1,y=1-(e.clientY-r.top)/r.height*2,m=C.matrixWorld.elements,th=Math.tan(C.fov*Math.PI/360),dx=x*th*C.aspect,dy=y*th,d=[0,1,2].map(a=>m[a]*dx+m[4+a]*dy-m[8+a]),n=[m[8],m[9],m[10]],o=[m[12],m[13],m[14]];
 const k=((p0[0]-o[0])*n[0]+(p0[1]-o[1])*n[1]+(p0[2]-o[2])*n[2])/(d[0]*n[0]+d[1]*n[1]+d[2]*n[2]);return o.map((v,a)=>v+d[a]*k)}
const box=v=>v.map(x=>Math.min(P.cube/2,Math.max(-P.cube/2,x)));
cv.oncontextmenu=e=>e.preventDefault();
cv.onpointerdown=e=>{if(busy||!smp)return;cv.setPointerCapture(e.pointerId);if(view==='live'&&e.button===0){if(P.mode==='drag'){if(rec&&!rec.on)startRec();const h=hitPlane(e,sim.c),q=sim.c.map((v,a)=>v-h[a]);off=Math.hypot(...q)<1?q:[0,0,0];ptr.plane=[...sim.c];ptr.t=box(h.map((v,a)=>v+off[a]));ptr.on=true}else aim(e);say('');return}drag={x:e.clientX,y:e.clientY}};
function aim(e){ptr.t=box(hitPlane(e,[0,0,0]));ptr.on=true;if(rec&&!rec.on)startRec()}
cv.onpointermove=e=>{if(drag){P.camAz=((P.camAz-(e.clientX-drag.x)*.35+540)%360)-180;P.camEl=Math.min(85,Math.max(-20,P.camEl+(e.clientY-drag.y)*.3));P.camAz=Math.round(P.camAz*10)/10;P.camEl=Math.round(P.camEl*10)/10;drag={x:e.clientX,y:e.clientY};changed(false);for(const f of syncs)f();return}
 if(view!=='live')return;if(P.mode==='magnet')aim(e);else if(ptr.on)ptr.t=box(hitPlane(e,ptr.plane).map((v,a)=>v+off[a]))};
cv.onpointerup=cv.onpointercancel=()=>{if(drag){drag=null;push()}else if(P.mode==='drag')ptr.on=false};cv.onpointerleave=()=>{if(P.mode==='magnet')ptr.on=false};
cv.addEventListener('wheel',e=>{e.preventDefault();P.camDist=Math.round(Math.min(220,Math.max(30,P.camDist*Math.exp(e.deltaY*.001))));changed(false);for(const f of syncs)f();save()},{passive:false});
// ---------- playback ----------
let sayT;function say(m,ms){clearTimeout(sayT);$('msg').textContent=m;$('msg').hidden=!m;if(ms)sayT=setTimeout(()=>say(''),ms)}
function setPlay(v){playing=v;$('play').textContent=v?'Pause':'Play';idle=0;dirty=true}
$('play').onclick=()=>{if(t>=P.len-.01)t=0;setPlay(!playing)};
$('tl').oninput=()=>{t=+$('tl').value*P.len;setPlay(false)};
addEventListener('keydown',e=>{if(busy||$('dlg').open)return;const tag=e.target.tagName,f=tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT';if((e.ctrlKey||e.metaKey)&&e.key==='z'){e.preventDefault();$('undo').click();return}if(f||view!=='clip')return;if(e.code==='Space'&&tag!=='BUTTON'&&tag!=='SUMMARY'){e.preventDefault();$('play').click()}if(e.key==='ArrowRight'||e.key==='ArrowLeft'){t=Math.max(0,Math.min(P.len,Math.round(t*P.fps+(e.key==='ArrowRight'?1:-1))/P.fps));setPlay(false)}});
let vw=0,vh=0;function fit(){const s=$('stage'),c=getComputedStyle(s),w=s.clientWidth-2*parseFloat(c.paddingLeft),h=s.clientHeight-2*parseFloat(c.paddingTop),[a,b]=F[P.format],k=Math.min(w/a,h/b);cv.style.width=a*k+'px';cv.style.height=b*k+'px';vw=a*k;vh=b*k;dirty=true;idle=0}
const ro=new ResizeObserver(fit);ro.observe($('stage'));
const livebuf=new Float32Array(RECN);
function paint(n){const q=Math.min(devicePixelRatio||1,2)*(n>1?1:scale),w=Math.max(2,Math.round(vw*q)),h=Math.max(2,Math.round(vh*q));const ps=view==='live'?(_,out)=>poseOf(sim.record(livebuf,0),0,out):pose;stage.render(P,ps,t,{w,h,n,shutter:0,transparent:alpha,guides})}
let lt=0,slow=0;
function loop(now){requestAnimationFrame(loop);const raw=(now-lt)/1000;lt=now;if(busy||!smp||!vw)return;const dt=Math.min(raw,.1);
 if(view==='live')liveStep(dt);else if(playing&&pose){t+=dt;if(t>=P.len)t=0;dirty=true}
 if((view==='live'||playing)&&raw<.5){slow=slow*.95+raw*.05;if(slow>.03&&scale>.5){scale-=.1;slow=.016}}
 if(view==='clip'&&!pose)return;
 if(dirty){paint(1);dirty=false;idle=now}else if(idle&&now-idle>260&&view==='clip'&&!playing){paint(P.quality);idle=0}
 if(view==='clip'){$('tl').value=t/P.len;$('time').textContent=`${t.toFixed(2)} / ${P.len.toFixed(1)} s`}else $('time').textContent=rec?.on?`${(sim.n/HZ).toFixed(1)} / ${P.len} s`:'Live'}
// ---------- export ----------
let ready=null;
async function store(blob,name){if(self.claude?.use){const d=await Promise.race([claude.use('downloads'),new Promise(r=>setTimeout(()=>r(null),8000))]);if(d){await d.save({filename:name,data:blob});return}throw{code:'nosave'}}
 const a=el('a',{href:URL.createObjectURL(blob),download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)}
async function trySave(){if(!ready)return;try{await store(...ready);$('js').textContent=`${ready[1]} saved.`}catch(e){$('js').textContent=e?.code==='nosave'?'Files can’t be saved from a shared link. Ask the page owner for the HTML version of the tool.':e?.code==='declined'?'The file was not saved. You can try again.':'Saving failed. Try again or open the page in a browser.'}}
const mb=b=>(b.size/1048576).toFixed(1)+' MB';
async function job(title,fn,name){if(busy)return;if(bt)rebake();busy=true;stop=false;ready=null;playing=false;setPlay(false);sync();$('job').hidden=false;$('jt').textContent=title;$('jsave').hidden=true;$('jx').textContent='Cancel';$('jp').value=0;$('jp').hidden=false;$('js').textContent='Starting…';$('jx').focus();
 const[w,h]=size(),n=frames(),t0=performance.now();const o={canvas:cv,w,h,fps:P.fps,frames:n,name:'sofa',settings:settings(),cancelled:()=>stop,draw:i=>stage.render(P,pose,i/P.fps,{w,h,n:P.quality,shutter:P.blur/100/P.fps,transparent:o.transparent}),progress:i=>{$('jp').value=i/n;const s=(performance.now()-t0)/i*(n-i)/1000;$('js').textContent=`Frame ${i} / ${n}`+(i>4&&s>2?`, about ${s>90?Math.round(s/60)+' min':Math.round(s)+' s'} left`:'')}};
 try{const b=await fn(o);if(!b){close();return}ready=[b,name];$('jt').textContent='Done';$('jp').hidden=true;$('js').textContent=`${name}, ${mb(b)}`;$('jsave').hidden=false;$('jx').textContent='Close';$('jsave').focus();if(!self.claude)await trySave()}catch(e){console.error(e);$('jt').textContent='Export stopped';$('jp').hidden=true;$('js').textContent=e.message;$('jx').textContent='Close'}}
function close(){busy=false;ready=null;$('job').hidden=true;fit();sync()}
$('jx').onclick=()=>{if($('jx').textContent==='Close')close();else stop=true};$('jsave').onclick=trySave;
$('xmp4').onclick=()=>job('Rendering MP4',o=>X.mp4(o),'sofa.mp4');
$('xpng').onclick=()=>job('Rendering PNG sequence',o=>{o.transparent=true;return X.png(o)},'sofa_png.zip');
$('xglb').onclick=()=>job('Building the Blender file',async o=>{await new Promise(r=>setTimeout(r,30));const at=s=>{stage.camera(P,o.w,o.h,s.com);const c=stage.C;return{p:c.position.toArray(),q:c.quaternion.toArray()}};at.aspect=o.w/o.h;const g=X.animatedGlb(src,clip,pose,P,P.fps,o.frames,at);return X.blenderZip(g,P,P.fps,o.w,o.h,o.frames,o.settings)},'sofa_blender.zip');
$('ccopy').onclick=async()=>{try{await navigator.clipboard.writeText($('cfg').value);$('cerr').textContent='Copied.'}catch{$('cfg').select();$('cerr').textContent='Text selected, press Ctrl+C.'}};
$('capply').onclick=()=>{try{const o=JSON.parse($('cfg').value);if(!o||typeof o!=='object')throw 0;P=clean(o);if(P.mode!=='auto'&&P.take?.mode!==P.mode)goLive();else view='clip';changed(true);push();sync();$('dlg').close()}catch{$('cerr').textContent='This text is not a valid settings file.'}};
// ---------- start ----------
let src;
async function getModel(){if(self.DIIVAN_B64){const s=atob(self.DIIVAN_B64),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);self.DIIVAN_B64=null;return u.buffer}const r=await fetch('diivan.glb');if(!r.ok)throw Error(r.status);return r.arrayBuffer()}
build();try{const s=localStorage.getItem(KEY);if(s)P=clean(JSON.parse(s))}catch{}
sync();
(async()=>{try{stage=new Stage(cv);src=await getModel();smp=sample(await stage.load(src),240)}catch(e){console.error(e);say(stage?'The sofa failed to load. Reload the page.':'This browser cannot show 3D (WebGL 2 is missing).');return}
 say('');last=JSON.stringify(P);if(P.mode!=='auto'&&P.take?.mode!==P.mode)goLive();rebake();sync();const q=new URLSearchParams(location.search).has('test');if(!q){if(!matchMedia('(prefers-reduced-motion:reduce)').matches&&view==='clip')setPlay(true);requestAnimationFrame(loop)}
 self.tool={get P(){return P},set:o=>{P=clean({...P,...o});if(view==='clip')rebake();sync()},stage,get clip(){return clip},get pose(){return pose},paint,at:v=>{t=v},loop,job,X,size,get src(){return src}};})();
