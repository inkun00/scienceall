import { fit,collar,rockLens } from './g5FieldKit.js';
import { sweepGrip } from './gripSweep.js';
import { detail as fluidDetail } from '../physics/fluidQuality.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {dockShape,instrumentFloor,workingHeight,contacts,deformation,readBoundary,sampleX,grainSamples,gasMicrolitres,rubThreshold} from '../physics/g5StrataGeology.js';

const clip=THREE.MathUtils.clamp;
const ids=[0,1,2,3];
const zero={x:0,y:0,z:0};
function makeMesh(geometry,color) {
  return new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color,roughness:.68}));
}
function addTool(ctx,id,mesh,x,y,z) {
  mesh.name=id;
  mesh.position.set(x,y,z);
  ctx.effects.add(mesh);
  ctx.register(id);
  return mesh;
}
export function createGeology(ctx) {
  return ctx.quest==='layers'?createLayers(ctx):createGrains(ctx);
}
function createLayers(ctx) {
  const {node}=ctx;
  const ruler=node('Ruler');
  for(const part of ruler.children) {
    if(part.material.name==='dark') part.position.y*=.01/.023;
    if(part.material.name==='red') {
      part.material.color.setHex(0xe12f26);
      part.position.set(-.14,0,-.035);
      part.scale.z=.09;
    }
  }
  const thumb=fit(ruler,new THREE.CylinderGeometry(.042,.043,.041,28),0xc99549,.031,0,.043);
  thumb.rotation.x=Math.PI/2;
  collar(thumb,.04,.019,0xffde93,.003);
  fit(thumb,new THREE.BoxGeometry(.042,.005,.008),0x633e26,0,.021);
  ctx.register('Ruler');
  const grip=(id,x,y,color)=>{
    const horizontal=id==='FoldGrip',z=horizontal?.276:-.17;
    fit(ctx.effects,new THREE.BoxGeometry(horizontal?.53:.077,horizontal?.084:.68,.054),0xb3beba,
      horizontal?-.918:x,horizontal?y:.416,z-.11);
    const slide=makeMesh(new THREE.BoxGeometry(.18,.265,.16),color);
    for(let j=0;j<5;j++){
      fit(slide,new THREE.BoxGeometry(.143,.012,.018),0x233e43,0,(j-2)*.04,.085,0);
    }
    const dial=fit(slide,new THREE.CylinderGeometry(.04,.04,.077,24),0xf2d6a3,0,0,.126);
    dial.rotation.x=Math.PI/2;
    collar(dial,.042,.035,0xa77c43);
    return addTool(ctx,id,slide,x,y,z);
  };
  const left=grip('FoldGrip',-1.08,.31,0x368880),right=grip('FaultGrip',1.08,.30,0xb26f39);
  ctx.plaque('밀기',-1.09,.14,.477,.30);
  ctx.plaque('들기',1.12,.14,.18,.30);
  const beds=[];
  for(let i=1;i<=4;i++) {
    const original=node('Detail'+i);
    original.visible=false;
    for(const side of [-1,1]) {
      const geometry=new THREE.BoxGeometry(.91,original.scale.y,.59,36,1,1);
      const mesh=new THREE.Mesh(geometry,original.material.clone());
      if(i===3) mesh.material.color.setHex(0xb66849);
      ctx.stone(mesh,[0,0x858789,0xe0b367,0xc97247,0x845745][i]);
      const uv=geometry.attributes.uv;
      for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)*.91+(side>0?.91:0),i*.2+uv.getY(j)*.21);
      mesh.position.set(side*.455,original.position.y,-.17);
      ctx.effects.add(mesh);
      beds.push({mesh,side,rest:geometry.attributes.position.array.slice()});
    }
  }
  let lastShape='',before;
  function view(s){
    ruler.position.set(s.rulerX,s.height,.18);
    left.position.x=-1.08+s.fold/.58;
    right.position.y=.30+s.fault;
    const shape=s.fold+','+s.fault;
    if(shape!==lastShape){
      lastShape=shape;
      for(const {mesh,side,rest} of beds){
        const position=mesh.geometry.attributes.position;
        for(let i=0;i<position.count;i++) {
          const x=mesh.position.x+rest[3*i];
          position.setY(i,rest[3*i+1]+deformation(x,s.fault,s.fold,side>0));
        }
        position.needsUpdate=true;
        mesh.geometry.computeVertexNormals();
        mesh.geometry.computeBoundingSphere();
      }
    }
    const x=ruler.position.x-.14;
    const depth=100*(.76+deformation(x,s.fault,s.fold)-s.height);
    const datumY=.76-depth/100;
    const order=1+contacts.filter(boundary=>datumY>=boundary).length;
    return (datumY>=.08 && datumY<=.76?'아래에서 '+order+'번째 층 · ':'')+'깊이 '+depth.toFixed(1)+' cm · 단층 '+(s.fault*100).toFixed(1)+' cm · 습곡 '+(s.fold*100).toFixed(1)+' cm';
  }
  function drag(s,id,p) {
    if(id==='Ruler'){
      s.rulerX=clip(p.x,-.77,1.05);
      s.height=clip(p.y,.08,1.18);
    }else if(id==='FaultGrip') s.fault=clip(p.y-.30,0,.22);
    else s.fold=clip((p.x+1.08)*.58,0,.18);
  }
  return {view,drag,reset(){lastShape='';before=null;},
    start(s,id){before={position:node(id).position.clone(),x:s.rulerX,height:s.height,fold:s.fold,fault:s.fault};return id==='FoldGrip'?'horizontal':'vertical';},
    release(s,id,p,cancelled) {
      if(cancelled){
        s.rulerX=before.x;s.height=before.height;s.fold=before.fold;s.fault=before.fault;
        node(id).position.copy(before.position);return;
      }
      if(id==='Ruler'){
        const hit=readBoundary(ruler.position,s.fault,s.fold);
        if(!hit) return '빨간 선을 지층 앞면의 색 경계에 맞추세요.';
        s.measured[hit.index]=hit.datumY;
        return '위에서 '+(hit.index+1)+'번째 경계 · 깊이 '+((.76-hit.datumY)*100).toFixed(1)+' cm';
      }
      if(id==='FoldGrip') s.peakFold=Math.max(s.peakFold,s.fold);
      else s.peakFault=Math.max(s.peakFault,s.fault);
      return id==='FoldGrip'?'층이 이어진 채 휘었어요.':'끊어진 경계의 양쪽 높이를 비교하세요.';
    }};
}

// The optical particles and the contact model share a rounded upper face.
// Fit the scan to that face while keeping the fractured lower edges and UVs.
function fitSpecimen(mesh,i) {
  const p=mesh.geometry.attributes.position;
  const size=new THREE.Vector3();
  new THREE.Box3().setFromBufferAttribute(p).getSize(size).multiplyScalar(.5);
  const v=new THREE.Vector3();
  for(let j=0;j<p.count;j++){
    v.fromBufferAttribute(p,j).divide(size);
    const radius=Math.max(.001,v.length());
    const relief=clip((radius-1)*.18,-.09,.09);
    v.divideScalar(radius);
    const edge=1+relief*(1-Math.max(0,v.y));
    p.setXYZ(j,v.x*edge*(i===3?.26:.30), v.y>0?v.y*.085:Math.max(-.083,v.y*.10),
      v.z*edge*(i===3?.16:.19));
  }
  p.needsUpdate=true;
  mesh.geometry.computeVertexNormals();
  mesh.geometry.computeBoundingBox();
  mesh.geometry.computeBoundingSphere();
  return mesh;
}
function createGrains(ctx) {
  const {node,vec,physics,bench,targets,highlights}=ctx;
  const limestone=ctx.specimens[3]?new THREE.Group():makeMesh(new THREE.IcosahedronGeometry(1,2),0xe2d8bb);
  if(ctx.specimens[3])limestone.add(fitSpecimen(ctx.specimens[3],3));
  else{
    ctx.stone(limestone,0xfcebc8,.001);
    limestone.scale.set(.26,.085,.16);
  }
  addTool(ctx,'Rock3',limestone,sampleX[3],.16,-.25);
  const tagLabels=[];
  for(let i=0;i<3;i++) {
    const rock=node('Rock'+i);
    rock.position.x=sampleX[i];
    if(ctx.specimens[i]){
      for(const part of rock.children.slice())if(part.isMesh && part.scale.x>.1)part.removeFromParent();
      rock.add(fitSpecimen(ctx.specimens[i],i));
    } else for(const part of rock.children)if(part.isMesh && part.scale.x>.1){
      part.material=part.material.clone();
      ctx.stone(part,[0x938779,0xc99f6b,0x957356][i],.0014);
    }
    node('Slot'+i).position.set(sampleX[i],.10,.08);
    ctx.register('Rock'+i);ctx.register('Tag'+i);
    const sign=ctx.plaque(grainSamples[i].name,0,0,0,.33);
    bench.preparePart(sign,'Tag'+i,targets,highlights);
    tagLabels.push(sign);
  }
  node('Lens').position.set(-1.24,.34,.26);
  const optics=rockLens(ctx);
  ctx.register('Lens');
  const pad=makeMesh(new THREE.BoxGeometry(.20,.055,.13),0xb47947);
  fit(pad,new THREE.BoxGeometry(.199,.008,.129),0x5c4840,0,-.024,0,0);
  fit(pad,new THREE.BoxGeometry(.081,.059,.064),0xa95c2d,0,.05,0,0);
  addTool(ctx,'RubPad',pad,-.43,.267,.48);
  const pipette=new THREE.Group();
  const bulb=makeMesh(new THREE.SphereGeometry(.068,16,12),0x35798c);
  bulb.scale.y=1.25;bulb.position.y=.10;
  const tube=makeMesh(new THREE.CylinderGeometry(.026,.012,.18,12),0xcdedf1);
  tube.material.transparent=true;tube.material.opacity=.4;
  fit(pipette,new THREE.CylinderGeometry(.019,.007,.139,16),0x4298ad,0,-.019,0,0);
  collar(pipette,.048,.046,0x245c69,.007);
  for(let j=0;j<4;j++)collar(pipette,.017+j*.002,-.047+j*.019,0x345055,.0016);
  pipette.add(bulb,tube);
  addTool(ctx,'Dropper',pipette,.43,.37,.48);
  ctx.plaque('문지르기',-.43,.10,.66,.36);
  ctx.plaque('산 한 방울',.43,.10,.66,.36);
  const signs=ids.slice(0,3),bodies=[];
  physics.addStaticBox(0,.045,0,1.49,.032,.75);
  for(const i of ids){
    const p=node('Rock'+i).position;
    const body=physics.addDynamicBody({x:p.x,y:p.y,z:p.z,shape:RAPIER.ColliderDesc.cuboid(i===3 ? .26 : .30,.083,i===3 ? .16 : .19),
      mass:.20,lockRotations:true,friction:.9,restitution:0});
    bodies.push(body.body);
  }
  const drop=makeMesh(new THREE.SphereGeometry(.022,fluidDetail(6,12,22),fluidDetail(5,10,16)),0x69bdd3);
  ctx.effects.add(drop);drop.visible=false;
  let dropSpeed=0;
  const bubbles=Array.from({length:12},(_,i)=>{
    const b=makeMesh(new THREE.SphereGeometry(.011+(i%3)*.004,8,8),0xd1f4fa);
    ctx.effects.add(b);
    b.visible=false;
    return b;
  });
  // GLB grains have different display magnifications so mud is visible too.
  // Read the modeled width of the particle nearest the lens centre.
  const magnification=[.008*1000/.012,.028*1000/.45,.092*1000/8];
  const grains=signs.map(i=>node('Rock'+i).children.filter(m=>m.scale.x<.1));
  const samples=ids.map(i=>({position:node('Rock'+i).position,particles:grains[i]??[],
    rx:i===3?.26:.30,rz:i===3?.16:.19}));
  const bar=makeMesh(new THREE.BoxGeometry(1,.006,.006),0xffe78e);
  ctx.effects.add(bar);
  let before,held=null,bubbleTime=0,blocked=null,reaction='';
  const tools=['Lens','Dropper','RubPad'];
  const docks=Object.fromEntries(tools.map(name=>[name,node(name).position.clone()]));
  const holders=tools.map(name=>dockShape(name,docks[name]));
  for(const holder of holders){
    const {top:support,radius}=holder,p=holder;
    const height=support-.079;
    fit(ctx.effects,new THREE.CylinderGeometry(.025,.043,height,18),0x8b9a97,p.x,.079+height/2,p.z);
    fit(ctx.effects,new THREE.CylinderGeometry(.10,.08,.018,32),0x526e75,p.x,.088,p.z);
    fit(ctx.effects,new THREE.CylinderGeometry(radius,.053,.025,32),0x315264,p.x,support-.0125,p.z);
    const disk=(y,h,r)=>physics.world.createCollider(RAPIER.ColliderDesc.cylinder(h/2,r).setTranslation(p.x,y,p.z));
    disk(.088,.018,.10);disk(.079+height/2,height,.043);disk(support-.0125,.025,radius);
  }
  function floorFor(id,p){
    const fixtures=holders.slice();
    for(const j of signs){
      const tag=node('Tag'+j).position,slot=node('Slot'+j).position;
      fixtures.push({id:'Tag'+j,x:tag.x,z:tag.z,hx:.21,hz:.085,top:tag.y+.03},
        {x:slot.x,z:slot.z,hx:.225,hz:.085,top:slot.y+.0175});
    }
    return instrumentFloor(id,p,samples,fixtures);
  }
  function clearance(id,p){
    return workingHeight(id,{x:p.x,y:Math.max(p.y,floorFor(id,p)),z:p.z},
      Object.fromEntries(tools.map(name=>[name,node(name).position])));
  }
  const warning=()=>({Lens:'돋보기',RubPad:'패드',Dropper:'스포이트'})[blocked]+'에 막혔어요. 가리는 도구를 옆으로 옮겨 보세요.';
  function caliper(i,p){
    const rock=node('Rock'+i).position;
    let closest,distance=Infinity;
    for(const grain of grains[i]){
      const d=Math.hypot(rock.x+grain.position.x-p.x,rock.z+grain.position.z-p.z);
      if(d<distance){closest=grain;distance=d;}
    }
    if(!closest.geometry.boundingBox) closest.geometry.computeBoundingBox();
    const bounds=closest.geometry.boundingBox;
    const width=(bounds.max.x-bounds.min.x)*closest.scale.x;
    bar.visible=true;
    bar.scale.x=width;
    bar.position.copy(rock).add(closest.position);
    bar.position.y+=closest.scale.y+.007;
    return Number((width*1000/magnification[i]).toPrecision(2));
  }
  function sampleAt(p,id){
    return ids.findIndex(i=>{
      const r=node('Rock'+i).position;
      const {rx,rz}=samples[i];
      const dist=((p.x-r.x)/rx)**2+((p.z-r.z)/rz)**2;
      if(dist>1) return false;
      const surface=r.y+.085*Math.sqrt(1-dist);
      const gap=p.y-surface;
      if(id==='RubPad')return Math.abs(p.y-floorFor(id,p))<.002;
      if(id==='Dropper') return gap>=.085 && gap<=.25;
      return gap>=.024 && gap<=.23;
    });
  }
  function protrusion(i,p){
    if(i===3)return 0;
    const rock=node('Rock'+i).position;
    // Scan the pad underside. Only particles beneath the rectangular footprint
    // contribute. Heights above the ellipsoidal matrix use the GLB length scale.
    let max=0;
    for(const grain of grains[i]){
      const g=grain.position, r=grain.scale;
      const dx=Math.max(0,Math.abs(p.x-rock.x-g.x)-.10)/r.x;
      const dz=Math.max(0,Math.abs(p.z-rock.z-g.z)-.065)/r.z;
      if(dx*dx+dz*dz>=1) continue;
      const matrix=.085*Math.sqrt(Math.max(0,1-(g.x/.30)**2-(g.z/.19)**2));
      const top=g.y+r.y*Math.sqrt(1-dx*dx-dz*dz);
      max=Math.max(max,top-matrix);
    }
    return max*1000/magnification[i];
  }
  function view(s,id){
    for(const i of signs){
      const tag=node('Tag'+i),slot=node('Slot'+i),rock=node('Rock'+i);
      slot.position.x=rock.position.x;slot.position.z=clip(rock.position.z+.33,-.44,.64);
      if(id!=='Tag'+i && (s.tags[i]===i || s.predicted[i]===i)) tag.position.set(slot.position.x,.15,slot.position.z);
      tagLabels[i].position.copy(tag.position);tagLabels[i].position.y+=.07;
    }
    optics.show(sampleAt(node('Lens').position,'Lens'));
    bar.visible=false;
    if(blocked)return warning();
    if(!id && reaction)return reaction;
    if(!id && s.ready)return '퇴적암 3종 감별 · 석회암 '+s.drops[3]+'방울 · 이산화 탄소 '+gasMicrolitres(3,s.drops[3])+' µL';
    if(id?.startsWith('Rock')) return '표본을 옮기고 놓아 보세요.';
    const tool=id??'Lens';
    if(!['Lens','Dropper','RubPad'].includes(tool)) return '표본 앞 홈에 이름표를 놓거나 밖으로 빼세요.';
    const i=sampleAt(node(tool).position,tool);
    if(i<0) return tool==='RubPad'?'패드를 표본에 대고 옆으로 문지르세요.':tool==='Dropper'?'스포이트 끝을 표본 위로 옮기세요.':'돋보기를 표본 위에 놓으세요.';
    if(tool==='RubPad') return grainSamples[i].texture+' · 돌출 '+s.relief[i].toFixed(3)+' mm · 접촉 이동 '+(s.rub[i]*100).toFixed(1)+' cm';
    if(tool==='Dropper') return '놓으면 산 50 µL 한 방울이 떨어져요.';
    return i===3?'미세한 방해석 결정':grainSamples[i].texture+' · 돋보기 눈금 '+caliper(i,node('Lens').position)+' mm';
  }
  function step(s,dt){
    let changed=false;
    ids.forEach(i=>{
      const p=bodies[i].translation(),rock=node('Rock'+i);
      if(rock.position.distanceToSquared(p)>1e-8) {
        rock.position.copy(p);
        if(!held?.startsWith('Rock')) {s.positions[i]=[p.x,p.y,p.z];changed=true;}
      }
    });
    if(held?.startsWith('Rock') || changed){
      // A lifted specimen also supports instruments already placed above it.
      for(const name of tools){
        const p=node(name).position;
        p.y=Math.max(p.y,floorFor(name,p));
      }
    }
    if(drop.visible){
      const dtFall=Math.min(dt,.1);
      drop.position.y-=dropSpeed*dtFall+.5*9.81*dtFall**2;
      dropSpeed+=9.81*dtFall;
      const stretch=1+Math.min(.3,dropSpeed*.08);
      drop.scale.set(1/Math.sqrt(stretch),stretch,1/Math.sqrt(stretch));
      for(const i of ids){
        const rock=node('Rock'+i).position;
        const {rx,rz}=samples[i];
        const radius=((drop.position.x-rock.x)/rx)**2+((drop.position.z-rock.z)/rz)**2;
        if(radius<=1 && drop.position.y<=rock.y+.085*Math.sqrt(1-radius)+.022){
          drop.visible=false;s.drops[i]=Math.min(100,s.drops[i]+1);
          if(i===3) bubbleTime=2;
          reaction=grainSamples[i].name+' · '+s.drops[i]+'방울 · 이산화 탄소 '+gasMicrolitres(i,s.drops[i])+' µL (모형값)';
          changed=true;break;
        }
      }
      if(drop.position.y<=.10) drop.visible=false;
    }
    if(bubbleTime>0) {
      bubbleTime=Math.max(0,bubbleTime-dt);
      const p=node('Rock3').position;
      bubbles.forEach((b,i)=>{
        b.visible=bubbleTime>0;
        b.position.set(p.x+.09*Math.cos(i*1.86),p.y+.08+((2-bubbleTime+i*.14)%.75)*.22,p.z+.06*Math.sin(i*1.86));
      });
    }
    return changed;
  }
  function drag(s,id,p) {
    const obj=node(id);
    if(id.startsWith('Rock')){
      const body=bodies[Number(id.at(-1))];
      sweepGrip(physics,body,p);
      physics.pullBodyToward(body,p);
      obj.position.copy(body.translation());
      return;
    }
    const previous=obj.position.clone();
    obj.position.copy(p);
    if(tools.includes(id) || id.startsWith('Tag')){
      const {y,obstacle}=clearance(id,p);
      blocked=obstacle;
      obj.position.y=y;
      if(blocked)return;
    }
    if(id==='RubPad'){
      const i=sampleAt(obj.position,id);
      if(i>=0&&i===sampleAt(previous,id)){
        s.rub[i]=Math.min(2,s.rub[i]+Math.hypot(p.x-previous.x,p.z-previous.z));
        s.relief[i]=Math.max(s.relief[i],protrusion(i,p));
      }
    }
  }
  function reset(s){
    held=blocked=null;reaction='';drop.visible=false;bubbleTime=0;bubbles.forEach(b=>b.visible=false);
    ids.forEach(i=>{
      const p=vec(...s.positions[i]),body=bodies[i];
      physics.pullBodyToward(body,null);body.setTranslation(p,true);body.setLinvel(zero,true);
      node('Rock'+i).position.copy(p);
    });
  }
  return {view,drag,step,reset,dispose:optics.dispose,busy:()=>drop.visible || bubbleTime>0,
    limitHeight:(id,p)=>Math.max(p.y,floorFor(id,p)),
    start(s,id){
      blocked=null;reaction='';
      before={rocks:bodies.map(b=>b.translation()),p:node(id).position.clone(),rub:s.rub.slice(),relief:s.relief.slice(),
        toolY:tools.map(name=>node(name).position.y)};
      held=id;
      return 'horizontal';
    },
    release(s,id,p,cancelled) {
      held=null;
      if(id.startsWith('Rock')){
        const i=Number(id.at(-1)),body=bodies[i];
        physics.pullBodyToward(body,null);
        // A dragged rock can push its neighbours. Commit or undo the whole contact chain.
        bodies.forEach((other,j)=>{
          if(cancelled){
            other.setTranslation(before.rocks[j],true);
            other.setLinvel(zero,true);
          }
          const at=other.translation();
          node('Rock'+j).position.copy(at);
          s.positions[j]=[at.x,at.y,at.z];
        });
        if(cancelled)tools.forEach((name,j)=>{node(name).position.y=before.toolY[j];});
        return;
      }
      if(!cancelled && tools.includes(id)){
        blocked ||= clearance(id,node(id).position).obstacle;
        if(blocked){
          const hint=warning();
          blocked=null;
          node(id).position.copy(before.p);
          return hint;
        }
      }
      blocked=null;
      if(cancelled){node(id).position.copy(before.p);s.rub=before.rub;s.relief=before.relief;return;}
      if(id.startsWith('Tag')){
        const j=Number(id.at(-1)),i=signs.find(index=>{
          const slot=node('Slot'+index).position;
          return Math.abs(p.x-slot.x)<=.24&&Math.abs(p.z-slot.z)<=.14&&Math.abs(p.y-.15)<.14;
        });
        ctx.home(id);
        s.tags[j]=s.predicted[j]=-1;
        if(i!==j)return i===undefined?'이름표를 거두었어요.':'알갱이의 크기를 다시 비교해 보세요.';
        if(!s.seen[i]){s.predicted[i]=j;return '이름을 예상했어요. 돋보기와 패드로 확인하세요.';}
        s.tags[i]=j;return grainSamples[i].name+' 이름표를 놓았어요.';
      }
      const dock=docks[id];
      if(dock && Math.hypot(p.x-dock.x,p.z-dock.z)<.084 && floorFor(id,dock)<=dock.y){
        ctx.home(id);
        return '도구를 받침대에 놓았어요.';
      }
      const tool=node(id).position;
      const stand=holders.find(h=>Math.hypot(tool.x-h.x,tool.z-h.z)<h.radius+.022);
      if(stand && id==='Dropper' && tool.y-.09>=stand.top)return '스포이트 아래에 받침대가 있어요. 암석 위로 옮겨요.';
      const i=sampleAt(tool,id);
      if(i<0)return '도구의 위치와 높이를 표본에 맞추세요.';
      if(id==='Lens'){
        s.seen[i]=true;
        if(i<3) s.diameters[i]=caliper(i,node(id).position);
        return view(s,id);
      }
      if(id==='RubPad')return view(s,id);
      if(drop.visible) return '먼저 떨어진 방울을 관찰하세요.';
      drop.position.copy(node(id).position);drop.position.y-=.09;
      dropSpeed=0;drop.scale.setScalar(1);drop.visible=true;
      return '산 50 µL 한 방울이 떨어져요.';
    }};
}
