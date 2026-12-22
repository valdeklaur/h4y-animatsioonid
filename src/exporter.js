import {Muxer,ArrayBufferTarget} from 'mp4-muxer';
import {Zip,ZipPassThrough,strToU8} from 'fflate';
import {NP,REST,RECN,weights} from './sim.js';
const tick=()=>new Promise(r=>{const c=new MessageChannel;c.port1.onmessage=()=>{c.port1.close();r()};c.port2.postMessage(0)});
export async function mp4({canvas,w,h,fps,frames,draw,progress,cancelled}){
  if(!('VideoEncoder'in self))throw Error('This browser cannot encode video. Use Chrome or Edge, or export a PNG sequence.');
  const base={width:w,height:h,framerate:fps,bitrate:Math.round(Math.min(9e7,w*h*fps*.22)),latencyMode:'quality',avc:{format:'avc'}};let cfg;
  for(const codec of['avc1.640034','avc1.640033','avc1.64002a','avc1.4d0033','avc1.42003e']){const c={...base,codec};try{if((await VideoEncoder.isConfigSupported(c)).supported){cfg=c;break}}catch{}}
  if(!cfg)throw Error('This browser cannot encode MP4 at this size. Choose a smaller size or export a PNG sequence.');
  const mux=new Muxer({target:new ArrayBufferTarget,video:{codec:'avc',width:w,height:h,frameRate:fps},fastStart:'in-memory'});let err;
  const enc=new VideoEncoder({output:(c,m)=>mux.addVideoChunk(c,m),error:e=>err=e});enc.configure(cfg);
  for(let i=0;i<frames;i++){if(cancelled()){enc.close();return null}if(err)throw err;draw(i);const f=new VideoFrame(canvas,{timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps),alpha:'discard'});enc.encode(f,{keyFrame:i%fps===0});f.close();progress(i+1);await tick();while(enc.encodeQueueSize>3)await new Promise(r=>setTimeout(r,4))}
  await enc.flush();enc.close();mux.finalize();return new Blob([mux.target.buffer],{type:'video/mp4'})
}
function zipper(){const parts=[];let hold=[],size=0,err;const z=new Zip((e,d)=>{if(e)err=e;else{hold.push(d);size+=d.length;if(size>2e7){parts.push(new Blob(hold));hold=[];size=0}}});return{add(name,u8){const f=new ZipPassThrough(name);f.mtime=new Date(2026,0,1);z.add(f);f.push(u8,true);if(err)throw err},end(){z.end();parts.push(new Blob(hold));return new Blob(parts,{type:'application/zip'})}}}
export async function png({canvas,frames,draw,progress,cancelled,name,settings}){
  const z=zipper();for(let i=0;i<frames;i++){if(cancelled())return null;draw(i);const b=await new Promise(r=>canvas.toBlob(r,'image/png'));if(!b)throw Error('Saving a frame failed. Try a smaller size.');z.add(`${name}/${name}_${String(i+1).padStart(4,'0')}.png`,new Uint8Array(await b.arrayBuffer()));progress(i+1)}
  z.add(`${name}/settings.json`,strToU8(settings));return z.end()
}
/** Animated GLB: the cage points become translation-only bones, so Blender gets exactly the same shape. */
export function animatedGlb(src,clip,pose,P,fps,frames,camAt){
  const dv=new DataView(src),jl=dv.getUint32(12,true),J=JSON.parse(new TextDecoder().decode(new Uint8Array(src,20,jl))),bin=new Uint8Array(src,28+jl,dv.getUint32(20+jl,true));
  const chunks=[bin];let len=bin.length;const push=(arr,type,ct,o={})=>{const p=(4-len%4)%4;if(p){chunks.push(new Uint8Array(p));len+=p}const u=new Uint8Array(arr.buffer,arr.byteOffset,arr.byteLength);J.bufferViews.push({buffer:0,byteOffset:len,byteLength:u.length,...(o.target?{target:o.target}:{}),...(o.stride?{byteStride:o.stride}:{})});delete o.target;delete o.stride;chunks.push(u);len+=u.length;J.accessors.push({bufferView:J.bufferViews.length-1,componentType:ct,type,...o});return J.accessors.length-1};
  const rowOf=n=>/^(Kant_padi|Padi)_L/.test(n)?1:/^(Kant_padi|Padi)_R/.test(n)?2:0;
  const meshNodes=J.nodes.map((n,i)=>n.mesh!==undefined?i:-1).filter(i=>i>=0),used=[new Set,new Set,new Set],data=[];
  const read=ai=>{const a=J.accessors[ai],v=J.bufferViews[a.bufferView],s=(v.byteOffset||0)+(a.byteOffset||0);return new Float32Array(bin.slice(s,s+a.count*12).buffer)};
  for(const ni of meshNodes){const m=J.meshes[J.nodes[ni].mesh],r=rowOf(J.nodes[ni].name);for(const pr of m.primitives){const pos=read(pr.attributes.POSITION),W=[];for(let i=0;i<pos.length;i+=3){const k=weights([pos[i],pos[i+1],pos[i+2]]);k.ix.forEach((x,q)=>{if(k.w[q]>1e-7)used[r].add(x)});W.push(k)}data.push({pr,W,r})}}
  const map=used.map(s=>{const a=[...s].sort((x,y)=>x-y),m=new Map;a.forEach((v,i)=>m.set(v,i));return{a,m}});
  for(const{pr,W,r}of data)for(let s=0;s<7;s++){const j=new Uint8Array(W.length*4),w=new Float32Array(W.length*4);W.forEach((k,i)=>{for(let q=0;q<4;q++){const e=s*4+q;if(e<27&&k.w[e]>1e-7){j[i*4+q]=map[r].m.get(k.ix[e]);w[i*4+q]=k.w[e]}}});pr.attributes['JOINTS_'+s]=push(j,'VEC4',5121,{count:W.length,target:34962});pr.attributes['WEIGHTS_'+s]=push(w,'VEC4',5126,{count:W.length,target:34962})}
  // bones
  const scene=J.scenes[J.scene||0],rig=['Sofa_rig','Pillow_L_rig','Pillow_R_rig'],joints=[];J.skins=[];
  map.forEach(({a},r)=>{const js=[],ib=new Float32Array(a.length*16);a.forEach((v,i)=>{const p=[REST[v*3],REST[v*3+1],REST[v*3+2]];J.nodes.push({name:`${['D','PL','PR'][r]}_${String(v).padStart(3,'0')}`,translation:p});js.push(J.nodes.length-1);ib.set([1,0,0,0,0,1,0,0,0,0,1,0,-p[0],-p[1],-p[2],1],i*16)});J.nodes.push({name:rig[r],children:js});const root=J.nodes.length-1;scene.nodes.push(root);joints.push(js);J.skins.push({name:rig[r],joints:js,skeleton:root,inverseBindMatrices:push(ib,'MAT4',5126,{count:a.length})})});
  // skinned meshes must sit at the scene root
  for(const n of J.nodes)if(n.children)n.children=n.children.filter(c=>!meshNodes.includes(c));for(const n of J.nodes)if(n.children&&!n.children.length)delete n.children;
  scene.nodes=scene.nodes.filter(n=>!meshNodes.includes(n));for(const ni of meshNodes){J.nodes[ni].skin=rowOf(J.nodes[ni].name);scene.nodes.push(ni)}
  // animation
  const times=new Float32Array(frames),tr=joints.map(j=>j.map(()=>new Float32Array(frames*3))),ct=new Float32Array(frames*3),cq=new Float32Array(frames*4),kt=new Float32Array(frames*3),kq=new Float32Array(frames*4),buf=new Float32Array(3*NP*4);
  for(let f=0;f<frames;f++){times[f]=f/fps;const s=pose(f/fps,buf);map.forEach(({a},r)=>a.forEach((v,i)=>{const o=(r*NP+v)*4;tr[r][i].set([buf[o],buf[o+1],buf[o+2]],f*3)}));ct.set(s.c,f*3);cq.set(s.q,f*4);const k=camAt(s);kt.set(k.p,f*3);kq.set(k.q,f*4)}
  J.nodes.push({name:'Controller',translation:[0,0,0]},{name:'Camera',camera:0});const cn=J.nodes.length-2;scene.nodes.push(cn,cn+1);J.cameras=[{type:'perspective',name:'Camera',perspective:{yfov:P.fov*Math.PI/180,aspectRatio:camAt.aspect,znear:.1,zfar:80}}];
  const tm=push(times,'SCALAR',5126,{count:frames,min:[0],max:[times[frames-1]]}),A={name:'Sofa',channels:[],samplers:[]},ch=(node,path,arr,type)=>{A.samplers.push({input:tm,output:push(arr,type,5126,{count:frames}),interpolation:'LINEAR'});A.channels.push({sampler:A.samplers.length-1,target:{node,path}})};
  tr.forEach((l,r)=>l.forEach((a,i)=>ch(joints[r][i],'translation',a,'VEC3')));ch(cn,'translation',ct,'VEC3');ch(cn,'rotation',cq,'VEC4');ch(cn+1,'translation',kt,'VEC3');ch(cn+1,'rotation',kq,'VEC4');J.animations=[A];
  const EN=[['Kant_kasitugi','Piping_arm'],['Kasitoe_padi','Arm_pad'],['Kasitugi','Arm'],['Esipaneel','Front_panel'],['Iste','Seat'],['Kant_selg','Piping_back'],['Seljapadi','Back_cushion'],['Seljatugi','Back_support'],['Tagapaneel','Rear_panel'],['Tombeaas','Pull_strap'],['Kant_padi','Piping_pillow'],['Padi','Pillow'],['Jalg','Leg'],['Diivan','Sofa']];
  for(const n of [...J.nodes,...J.meshes])for(const[a,b]of EN)if(n.name?.startsWith(a)){n.name=n.name.replace(a,b);break}
  const pad=(4-len%4)%4;if(pad){chunks.push(new Uint8Array(pad));len+=pad}J.buffers=[{byteLength:len}];let js=new TextEncoder().encode(JSON.stringify(J));const jp=(4-js.length%4)%4;const jj=new Uint8Array(js.length+jp).fill(32);jj.set(js);
  const hd=new Uint32Array([0x46546C67,2,28+jj.length+len,jj.length,0x4E4F534A]),h2=new Uint32Array([len,0x004E4942]);
  const out=new Uint8Array(28+jj.length+len);out.set(new Uint8Array(hd.buffer),0);out.set(jj,20);out.set(new Uint8Array(h2.buffer),20+jj.length);let o=28+jj.length;for(const c of chunks){out.set(c,o);o+=c.length}return out
}
export function blenderZip(glb,P,fps,w,h,frames,settings){const z=zipper();z.add('sofa_animation.glb',glb);z.add('open_in_blender.py',strToU8(`# Blender: Scripting > Open > this file > Run Script (keep the .glb in the same folder)
import bpy, os
here = os.path.dirname(bpy.context.space_data.text.filepath) if getattr(bpy.context, "space_data", None) and getattr(bpy.context.space_data, "text", None) else os.path.dirname(os.path.abspath(__file__))
s = bpy.context.scene
s.render.fps = ${fps}
s.render.fps_base = 1.0
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete()
bpy.ops.import_scene.gltf(filepath=os.path.join(here, 'sofa_animation.glb'))
s.frame_start, s.frame_end = 0, ${frames-1}
s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = ${w}, ${h}, 100
s.render.film_transparent = True
for o in s.objects:
    if o.type == 'CAMERA': s.camera = o
    if o.type == 'ARMATURE': o.hide_viewport = False; o.hide_set(True)
import math
w = bpy.data.worlds.new('Background'); s.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (1, .95, .94, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .7
l = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN')); s.collection.objects.link(l)
l.data.energy = 3; l.data.angle = math.radians(12); l.rotation_euler = (math.radians(${90-P.lightEl}), 0, math.radians(${P.lightAz}))
s.view_settings.view_transform = 'Standard'
s.frame_set(0)
`));z.add('settings.json',strToU8(settings));return z.end()}
