import * as T from 'three';
import {soft,glass,group,fit,decal,texture,lettering,copies,graphite,steel} from './precisionParts.js';
import {town,rain,river,inventories} from '../physics/fieldEvidence.js';
import {village,proposalDesk} from './g6TownSurvey.js';
import {riverside} from './g6Riverside.js';
import {rainStation} from './g6RainStation.js';

const flat=-Math.PI/2;
const sources={soil:'forest_ground_04',grass:'grass_path_2',rock:'rock_face_03',sand:'coast_sand_rocks_02',bark:'bark_brown_02'};
async function surfaces(bench,q){
  const maps={};
  const loader=new T.TextureLoader();
  const names=q===town?['grass','rock','bark']:q===rain?['soil','rock']:q===river?['sand','bark','rock']:[];
  await Promise.all(names.map(async key=>{
    const map=await loader.loadAsync('/art/field/'+sources[key]+'.webp').catch(()=>null);
    if(!map)return;
    map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;
    map.anisotropy=Math.min(8,bench.renderer.capabilities.getMaxAnisotropy());
    maps[key]=map;bench.ownedTex.push(map);
  }));
  return maps;
}
function table(ctx){
  const {bench,root}=ctx;
  const top=soft(root,0,-.064,0,3.32,.128,2.48,0x874921,.041);
  const map=texture(bench,1024,768,g=>{
    g.fillStyle='#ebb37c';g.fillRect(0,0,1024,768);
    for(let i=0;i<2600;i++){
      const j=Math.sin(i*943.1)*509;
      g.strokeStyle=i%3?'#5f341018':'#ffe7c646';
      g.beginPath();g.moveTo(0,i%768);
      g.bezierCurveTo(280+j,i%768-6,730-j,i%768,1024,i%768+j/52);g.stroke();
    }
  });
  top.material.map=map;top.material.color.setHex(0xffffff);
  const legs=[];
  for(const x of [-1.48,1.48])for(const z of [-1.06,1.06]){
    legs.push([x,-.33,z,graphite,.062,.65,.062]);
    legs.push([x,-.064,z,steel,.192,.144,.192]);
  }
  copies(root,new T.BoxGeometry(),legs,.43,.45);
  soft(root,0,-.012,0,3.215,.028,2.345,0x123842,.023,.03);
}
export async function surveyKit(bench,q){
  const {scene,owned,renderer}=bench;
  const field=scene.children.find(c=>c.name?.startsWith('Field:'));
  const root=group(scene,0,0,0,'TownSurvey');
  const maps=await surfaces(bench,q);
  owned[0].visible=owned[1].visible=false;
  if(field&&q!==town)field.position.y=q===river?-.48:-.64;
  if(scene.background?.isTexture){
    scene.environment=scene.background;
    scene.environmentIntensity=.27;
  }
  renderer.shadowMap.enabled=false;
  const key=scene.children.find(c=>c.isDirectionalLight);
  key.intensity=1.49;
  const material=(obj,name,scale=.005)=>{
    const map=maps[name];
    if(map)Object.assign(obj.material,{map,bumpMap:map,bumpScale:scale});
    obj.material.roughness=.86;return obj;
  };
  const parts=[],poses={},shadows={};
  const ctx={bench,root,maps,material,poses,make(id,w,h,d,y=0,parent=root){
    const obj=group(parent,0,0,0,id);
    parts.push({obj,id,w,h,d,y});
    return obj;
  },flag(x,z,w,name,color='#164759',y=.008){
    const label=lettering(bench,root,x,y,z,w,.106,name,flat,'#f3f5e7',color);
    label.name='Legend:'+name;return label;
  },shadow(x,z,w,d,y=.006){
    const mark=decal(bench,root,x,y,z,w,d,(g,W,H)=>{
      const grad=g.createRadialGradient(W/2,H/2,2,W/2,H/2,W/2);
      grad.addColorStop(0,'#06212bd0');grad.addColorStop(.52,'#09201f77');grad.addColorStop(1,'#09202b00');
      g.fillStyle=grad;g.fillRect(0,0,W,H);
    },flat,96,96);
    mark.renderOrder=2;return mark;
  }};
  for(const id of inventories[q]){
    poses[id]=ctx.make(id);
    const [w,d]=q===rain?[1.12,.935]:q===town?[.6,.38]:q===river?[.5,.375]:[.847,.48];
    if(id!=='Sprayer')shadows[id]=ctx.shadow(0,0,w,d);
  }
  if(q!==town&&q!==river)table(ctx);
  const init=q===town?village:q===rain?rainStation:q===river?riverside:proposalDesk;
  const show=init(ctx);
  const halo=fit(root,new T.RingGeometry(.937,1,64),0x33ebce);
  glass(halo,.81);halo.rotation.x=flat;
  halo.material.emissive.setHex(0x188871);
  function render(s){
    for(const [id,obj] of Object.entries(poses)){
      const p=s.pose[id],shade=shadows[id];
      obj.position.copy(p);
      if(shade){
        shade.position.set(p.x,.006,p.z);
        shade.material.opacity=1/(1+Math.max(0,p.y)*2);
        if(id==='Tester'&&s.probe.over)shade.position.y=-.031;
        if(q===rain&&Math.abs(p.x)<.398&&Math.abs(p.z+.32)<.31)shade.position.y=.32;
      }
    }
    const target=s.pose[s.selected];
    halo.visible=!!s.held&&q!==town;
    halo.position.set(target.x,.014,target.z);
    halo.scale.setScalar(q===rain?.286:.17);
    if(s.held==='Tester'&&s.probe.over)halo.position.y=-.029;
    if(q===rain)halo.position.y=s.held==='Sprayer'?.492:Math.abs(target.x)<.77&&target.z<.22?.398:.015;
    show(s);
  }
  return {root,parts,render};
}
