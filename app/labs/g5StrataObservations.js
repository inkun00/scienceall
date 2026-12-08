import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {advancePlaster,castBase,cureSeconds,evidenceCards,fossilMatches,fossils,moldHeights,shellDepth} from '../physics/g5Fossil.js';
import {clamp} from '../physics/g5Term1AUnit3d.js';

const material=color=>new THREE.MeshStandardMaterial({color,roughness:.78});
const mesh=(geometry,color)=>new THREE.Mesh(geometry,material(color));
const coords=id=>[0,1,2].map(i=>(i-1)*.89).findIndex(x=>Math.abs(x-id)<.33);
const atClay=p=>Math.abs(p.x)<.17 && Math.abs(p.z+.12)<.15;
const {clay,align,press,lift}=moldHeights;

// Rebuild the upper clay face and the underside of the cast from the same shell profile.
function imprintSurface(slab,cast) {
  const {width,length,z,thickness}=castBase;
  slab.geometry=new THREE.BoxGeometry(1,1,1,150,1,100);
  const slabVertices=slab.geometry.attributes.position, castVertices=cast.geometry.attributes.position;
  const initial=castVertices.array.slice();
  let previous;
  return y=>{
    if(previous===y)return;
    previous=y;
    for(let i=0;i<slabVertices.count;i++) {
      if(slabVertices.getY(i)<0)continue;
      const x=slabVertices.getX(i)*slab.scale.x+slab.position.x;
      const dz=slabVertices.getZ(i)*slab.scale.z+slab.position.z+.12;
      slabVertices.setY(i,.5-shellDepth(x,dz,y)/slab.scale.y);
    }
    for(let i=0;i<castVertices.count;i++) {
      const x=initial[i*3],top=initial[i*3+1]>0,dz=initial[i*3+2];
      castVertices.setXYZ(i,x*width,top?thickness:-shellDepth(x*width,z+dz*length,y),dz*length);
    }
    for(const obj of [slab,cast]){
      obj.geometry.attributes.position.needsUpdate=true;
      obj.geometry.computeVertexNormals();
      obj.geometry.computeBoundingSphere();
      obj.geometry.computeBoundingBox();
    }
  };
}
function createMold({node,home,move,effects,vec,register,plaque,physics}) {
  const moldSurface=physics.addStaticBox(0,clay-.010,-.217,castBase.width/2,.010,castBase.length/2);
  node('Imprint').visible=false;
  const jug=node('Cover');
  jug.scale.set(1,1,1);
  jug.geometry=new THREE.CylinderGeometry(.13,.095,.20,36,1,true);
  jug.material=material(0x399baf);
  jug.material.side=THREE.DoubleSide;
  const contents=mesh(new THREE.CylinderGeometry(.118,.096,.13,36),0xf3eee2);
  jug.add(contents);
  const handle=mesh(new THREE.TorusGeometry(.071,.014,10,24),0x227385);
  handle.position.set(.129,0,0);
  jug.add(handle);
  plaque('석고 반죽',.94,.10,.56,.50);
  const cast=mesh(new THREE.BoxGeometry(1,1,1,72,1,72),0xf4f1dd);
  cast.name='Cast';
  cast.position.set(0,-3,-.12+castBase.z);
  effects.add(cast);
  register('Cast');
  const updateDent=imprintSurface(node('Clay'),cast);
  const stream=mesh(new THREE.CylinderGeometry(.014,.021,1,12),0xfff9e7);
  effects.add(stream);
  let angle=0,held=null,before,hit=false;
  function nozzle() {
    return jug.localToWorld(vec(0,.10,-.12));
  }
  function view(s,id) {
    if(id!=='Shell' && s.aligned)move('Shell',vec(0,s.pressedY || align,-.12));
    const y=node('Shell').position.y;
    updateDent(s.pressedY || (s.aligned?y:align));
    jug.rotation.x=-angle*Math.PI/180;
    const tip=nozzle();
    const impact=physics.world.castRay(new RAPIER.Ray(tip,{x:0,y:-1,z:0}),.9,true);
    hit=impact?.collider.handle===moldSurface.handle && tip.y>clay+.015;
    stream.visible=id==='Cover' && s.stage===2 && hit && angle>25;
    stream.scale.y=Math.max(.001,tip.y-clay);
    stream.position.set(tip.x,(tip.y+clay)/2,tip.z);
    const fraction=s.capacity?s.poured/s.capacity:0;
    contents.scale.y=1-.84*fraction;
    contents.position.y=-.025-.05*fraction;
    cast.visible=fraction>0;
    if(id!=='Cast') {
      cast.position.set(s.stage===5?.56:0, s.stage===5?.22:cast.visible?clay:-3,-.217);
      cast.rotation.z=s.stage===5?Math.PI:0;
    }
    cast.scale.set(Math.sqrt(fraction)||.001,1,Math.sqrt(fraction)||.001);
    if(id==='Cover' && s.stage<2)return '모형을 눌러 자국을 만들고 먼저 꺼내세요.';
    if(s.stage===0)return s.aligned?'압입 깊이 '+Math.max(0,(.285-y)*1000).toFixed(1)+' mm · 아래로 누른 뒤 놓으세요':'껍데기를 찰흙 가운데 위에 놓으세요.';
    if(s.stage===1)return '모형을 들어 올린 거리 '+Math.max(0,(y-s.pressedY)*100).toFixed(1)+' cm';
    if(s.stage===2)return '석고 '+Math.round(s.poured)+' / '+s.capacity+' mL · 컵 '+Math.round(angle)+'° · '+(hit?'자국 위':'자국 위로 컵을 밀어요');
    if(s.stage===3)return '석고 경화 '+Math.floor(s.cured/cureSeconds*100)+'% · 모형 시간 '+Math.floor(s.cured)+' / 1200초 (200배)';
    if(s.stage===4)return '경화 완료 · 흰 석고판을 잡고 위로 들어 분리하세요.';
    return '패인 찰흙과 돋아난 석고 무늬를 비교하세요.';
  }
  function drag(s,id,p){
    if(id==='Shell' && s.aligned)move(id,vec(0,clamp(p.y,s.pressedY || clay,.96),-.12));
    else if(id==='Shell')move(id,vec(p.x,align,p.z));
    else if(id==='Cast')move(id,vec(0,clamp(p.y,clay,.96),-.217));
    else {
      move(id,vec(p.x,clamp(p.y+.34,.34,.88),p.z));
      angle=clamp((.30-p.z)*170,0,82);
    }
  }
  function release(s,id,p,cancelled){
    held=null;angle=0;
    if(cancelled){move(id,before);return;}
    if(id==='Cover'){
      home(id);
      if(s.stage<2)return '아직 자국이 없어요. 먼저 모형을 눌렀다가 꺼내세요.';
      if(s.stage===2)return '자국 위에서 컵을 기울인 채 반죽이 찰 때까지 잡으세요.';
      return;
    }
    if(id==='Cast'){
      if(node(id).position.y<.40)return '석고판을 조금 더 높이 들어 올리세요.';
      s.separated=node(id).position.y;
      return '분리한 석고판을 뒤집어 놓았어요. 양각 무늬와 찰흙의 음각 무늬를 비교하세요.';
    }
    const y=node(id).position.y;
    if(!s.aligned) {
      home(id);
      if(!atClay(p))return '찰흙 가운데 위에 놓으세요.';
      s.aligned=1;return '껍데기를 다시 잡아 아래로 누르세요.';
    }
    if(s.stage===0){
      if(y>press)return '껍데기가 찰흙에 충분히 잠길 때까지 아래로 누르세요.';
      s.pressedY=y;s.stage=1;return '다시 잡아 모형을 위로 들어 올리세요.';
    }
    if(y<lift)return '껍데기를 찰흙에서 더 높이 들어 올리세요.';
    s.liftedY=y;s.stage=2;s.aligned=0;home(id);
    return '패인 자국을 보세요. 오른쪽 석고 컵을 자국 위로 밀어 채우세요.';
  }
  return {view,drag,release,
    start(s,id){
      if((id==='Shell' && s.stage>=2)||(id==='Cast' && s.stage!==4)||(id==='Cover' && s.stage>=3))return 'locked';
      held=id;before=node(id).position.clone();
      return id==='Cast' || (id==='Shell' && s.aligned)?'vertical':'horizontal';
    },
    step:(s,dt)=>advancePlaster(s,dt,held==='Cover'?angle:0,hit),
    reset(){angle=0;held=null;hit=false;}
  };
}

function ammonite(pattern){
  for(const child of pattern.children)child.visible=false;
  const points=[];
  for(let i=0;i<=160;i++){
    const t=i/160,a=4.8*Math.PI*t,r=.008+.145*t*t;
    points.push(new THREE.Vector3(r*Math.cos(a),.013,r*Math.sin(a)));
  }
  const coil=mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),160,.015,8,false),0xd7ac6a);
  pattern.add(coil);
  for(let i=72;i<160;i+=4){
    const rib=mesh(new THREE.SphereGeometry(1,8,6),0x9d693f);
    rib.position.copy(points[i]);rib.scale.set(.022,.018,.007);
    rib.rotation.y=-i/160*4.8*Math.PI;
    pattern.add(rib);
  }
}

function createClues({node,move,home,plaque,register,vec,effects,physics}){
  ammonite(node('Pattern0'));
  const cards=[];
  evidenceCards.forEach((label,i)=>{
    const x=(i-1)*.89;
    cards.push(physics.addStaticBox(x,.093,.46,.36,.018,.16));
    const ref=mesh(new THREE.BoxGeometry(.52,.055,.24),[0x3b3537,0xb47d5b,0xc1b29c][i]);
    ref.position.set(x,.108,.28);
    effects.add(ref);
    if(i===2){
      const refFossil=node('Pattern0').clone();
      refFossil.scale.setScalar(.62);
      refFossil.position.set(0,.032,0);
      ref.add(refFossil);
    }else {
      for(let j=0;j<7;j++){
        const line=mesh(new THREE.BoxGeometry(.006,.005,.095),i===0?0x978168:0x664532);
        line.rotation.y=(i===0?1:-1)*(.4+(j%3)*.53);
        line.position.set((j-3)*.060,.029,(j%2-.5)*.052);
        ref.add(line);
      }
    }
    register('Fossil'+i);
    plaque(label,(i-1)*.89,.11,.46,.78);
  });
  let before,dustBefore;
  return {
    start(s,id){
      if(id!=='Brush' && (s.dust[Number(id.at(-1))]!==1 || s.matches[Number(id.at(-1))]>=0))return 'locked';
      before=node(id).position.clone();dustBefore=[...s.dust];
      return 'horizontal';
    },
    drag(s,id,p,old){
      if(id==='Brush'){
        const i=coords(p.x),brushY=clamp(p.y+.23,.34,.90);
        if(i>=0 && i===coords(old.x) && Math.abs(p.z+.13)<.25 && Math.abs(old.z+.13)<.25 && brushY<=.39)
          s.dust[i]=Math.min(1,s.dust[i]+Math.abs(p.x-old.x)/1.05);
        move(id,vec(p.x,brushY,p.z));
      }else move(id,vec(p.x,clamp(p.y+.12,.28,.90),p.z));
    },
    release(s,id,p,cancelled){
      home(id);
      if(cancelled){s.dust=dustBefore;move(id,before);return;}
      if(id==='Brush')return '무늬가 드러난 표본을 앞줄의 알맞은 자료 위에 놓으세요.';
      const i=Number(id.at(-1));
      const hit=physics.world.castRay(new RAPIER.Ray({x:p.x,y:Math.max(.14,p.y),z:p.z},{x:0,y:-1,z:0}),1,true);
      const slot=cards.findIndex(card=>card.handle===hit?.collider.handle);
      if(Math.abs(p.z-.46)>.17 || p.y>.5 || slot<0)return '앞줄 자료 가까이에 표본을 내려놓으세요.';
      if(slot!==fossilMatches[i])return '표본과 자료의 단서가 맞지 않아요. 기록을 보고 다시 대조하세요.';
      s.matches[i]=slot;
      return fossils[i]+' · '+evidenceCards[slot];
    },
    view(s,id){
      s.dust.forEach((d,i)=>{
        const cover=node('Dust'+i);cover.visible=d<1;
        cover.scale.x=.67*Math.max(.001,1-d);
        cover.position.x=(i-1)*.89+.335*d;
      });
      if(id?.startsWith('Fossil'))return fossils[Number(id.at(-1))]+' · 앞줄 자료와 대조하세요.';
      const p=node('Brush').position,i=coords(p.x);
      return id==='Brush' && i>=0 && Math.abs(p.z+.13)<.25 ? '드러난 면적 '+Math.floor(s.dust[i]*100)+'%' :
        '표본 '+s.dust.filter(v=>v===1).length+' / 3 · 자료 대조 '+s.matches.filter(v=>v>=0).length+' / 3';
    },
    reset(){}
  };
}
export const createObservations=ctx=>ctx.quest==='mold'?createMold(ctx):createClues(ctx);
