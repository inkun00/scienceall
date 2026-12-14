import { detail as fluidDetail } from '../physics/fluidQuality.js';
import { fallingBead } from './waterFlow3d.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { coastalIceIds, coastalLevel, floatingCupLevel, ICE_GRAMS, TIME_ACCELERATION,
  placeCoastalIce, stepCoastal, canHeatCoast } from '../physics/g4CoastalBasin3d.js';

const v=(x,y,z)=>new THREE.Vector3(x,y,z);
const land=v(-1.03,.61,-.48), cup=v(1.18,.081,.46);
const onBench=[v(-1.32,.16,.53),v(-1.02,.16,.53),v(.35,.16,.39)];
const lampSwitch=v(-.30,.151,.26);
const size=.192;
// Rounded approximation to the ice/freshwater density ratio (0 °C, g/cm³).
const iceDensity=.917;
const waterSurface=(s,held)=>cup.y+.033+.052*floatingCupLevel(s,held);

export function createCoastalApparatus(bench, model, targets, highlights, getState, setState, tip) {
  model.getObjectByName('Slider').visible=false;
  model.getObjectByName('Glacier').visible=false;
  // Remove the unlabelled runner of the retired shortcut.
  for (const obj of model.children)
    if (Math.abs(obj.position.z-.283)<.002 && Math.abs(obj.position.y-.105)<.002) obj.visible=false;
  const water=model.getObjectByName('Water');
  const apparatus=new THREE.Group();
  apparatus.name='CoastalApparatus';
  bench.scene.add(apparatus);
  bench.owned.push(apparatus);
  const materials = {
    metal:new THREE.MeshStandardMaterial({color:0x536b77,roughness:.53}),
    rock:new THREE.MeshStandardMaterial({color:0xa17851,roughness:.9}),
    ice:new THREE.MeshStandardMaterial({color:0x8ad6ed,roughness:.17,metalness:.10,transparent:true,opacity:.74,side:THREE.DoubleSide,depthWrite:false}),
    glass:new THREE.MeshStandardMaterial({color:0xbfeeff,transparent:true,opacity:.23,roughness:.12,depthWrite:false,side:THREE.DoubleSide}),
    liquid:new THREE.MeshStandardMaterial({color:0x64b5e2,transparent:true,opacity:.64,depthWrite:false}),
    light:new THREE.MeshStandardMaterial({color:0xffe787,emissive:0xffab25,emissiveIntensity:0}),
    switch:new THREE.MeshStandardMaterial({color:0xe37b44,emissive:0xff761d,emissiveIntensity:0}),
  };
  function add(geometry,mat,p,parent=apparatus) {
    const mesh=new THREE.Mesh(geometry,materials[mat]);
    mesh.position.copy(p);
    parent.add(mesh);
    return mesh;
  }
  const box=(mat,p,x,y,z,parent)=>add(new THREE.BoxGeometry(x,y,z),mat,p,parent);
  const tube=(mat,p,r,h,open=false)=>add(new THREE.CylinderGeometry(r,r,h,24,1,open),mat,p);
  box('rock',v(land.x,.347,land.z),.27,.51,.25);
  box('metal',v(land.x,land.y-.012,land.z),.34,.024,.30);
  for(const x of [-.16,.16]) box('metal',v(land.x+x,land.y+.016,land.z),.02,.045,.30);
  box('metal',v(land.x,land.y+.016,land.z-.14),.32,.045,.02);
  const drain=box('metal',v(land.x,land.y-.064,land.z+.225),.09,.023,.22);
  drain.rotation.x=.46;
  box('metal',v(land.x-.28,.47,land.z-.18),.035,.78,.04);
  box('metal',v(land.x-.135,.855,land.z-.18),.31,.04,.036);
  tube('metal',v(land.x,.825,land.z-.08),.125,.07);
  const bulbLand=tube('light',v(land.x,.78,land.z-.08),.088,.026);

  tube('metal',v(cup.x,cup.y+.018,cup.z),.179,.036);
  tube('glass',v(cup.x,cup.y+.187,cup.z),.175,.305,true);
  const cupWater=tube('liquid',v(cup.x,0,cup.z),.166,1);
  box('metal',v(cup.x+.22,.38,cup.z-.13),.027,.61,.04);
  box('metal',v(cup.x+.11,.68,cup.z-.13),.23,.028,.03);
  tube('metal',v(cup.x,.656,cup.z-.055),.104,.062);
  const bulbCup=tube('light',v(cup.x,.611,cup.z-.055),.072,.022);
  bulbCup.material=bulbCup.material.clone();
  for (const [x,z,y,r] of [[cup.x,cup.z-.055,.654,.107],[land.x,land.z-.08,.825,.133]]) {
    add(new THREE.CylinderGeometry(r*.47,r*1.15,.082,36,1,true),'metal',v(x,y,z));
    for(let j=0;j<3;j++)tube('metal',v(x,y+.045+j*.012,z),r*(.48-.06*j),.007);
  }
  const rim=add(new THREE.TorusGeometry(.174,.006,10,48),'glass',v(cup.x,cup.y+.34,cup.z));
  rim.rotation.x=Math.PI/2;
  // Gauge ticks fixed to the cup and both water surfaces remain visible.
  const cupTickX=cup.x-.183;
  for(let i=0;i<=5;i++) box('metal',v(cupTickX,cup.y+.033+i*.052,cup.z+.085),.033,.008,.01);
  box('metal',v(lampSwitch.x,.11,lampSwitch.z),.22,.063,.16);
  const toggle=box('switch',lampSwitch,.157,.041,.113);
  toggle.name='LampSwitch';
  bench.preparePart(toggle,'LampSwitch',targets,highlights);
  bench.addGrabHitbox(toggle,.19,.066,.135,'LampSwitch',targets);

  const ice = coastalIceIds.map((id,i)=>{
    box('metal',v(onBench[i].x,.109,onBench[i].z),.24,.10,.25);
    const mesh=add(new RoundedBoxGeometry(size,size,size,3,.019),'ice',onBench[i].clone());
    mesh.name=id;
    mesh.scale.setScalar(1);
    bench.preparePart(mesh,id,targets,highlights);
    const bubbles=new THREE.InstancedMesh(new THREE.SphereGeometry(1,8,6),
      new THREE.MeshBasicMaterial({color:'#f3fcff',transparent:true,opacity:.76}),23);
    const m=new THREE.Matrix4();
    for(let k=0;k<bubbles.count;k++) {
      const r=.002+.003*(1+Math.sin(k*28));
      bubbles.setMatrixAt(k,m.makeScale(r,r*1.18,r).setPosition(.068*Math.sin(k*7),.078*Math.cos(k*9+i),.063*Math.sin(k*5)));
    }
    mesh.add(bubbles);
    return mesh;
  });
  const drops=Array.from({length:fluidDetail(4,7,12)},(_,i)=>{
    const drop=add(new THREE.SphereGeometry(1,12,8),'liquid',v(0,0,0));
    drop.name='Rain:Melt'+i;
    return drop;
  });
  const film=box('liquid',v(0,.014,0),.072,.006,.223,drain);
  for(const [label,x,y,z,width] of [
    ['육지 위 얼음 받침',land.x,.61,land.z-.149,.37],
    ['민물 얼음 비교 컵',cup.x,.133,cup.z+.17,.37],
    ['전등 스위치',lampSwitch.x,.119,lampSwitch.z+.13,.26],
    ['얼음 1 · 2 / 각 70 g',-1.17,.117,.70,.46],
    ['얼음 3 · 70 g',.35,.126,.54,.27]
  ]) bench.createPlaque(label,'#294f60',x,y,z,width,.077,-.68);

  const plane=new THREE.Plane(v(0,1,0)), hit=v(0,0,0);
  let drag=null,fall=null;
  const placeOf=(block,i,s,held) => {
    const factor=Math.cbrt(block.grams/ICE_GRAMS);
    if(block.at==='land') return land.clone().add(v(0,size*.5*factor,0));
    if(block.at==='floating') return v(cup.x,waterSurface(s,held)+size*(.5-iceDensity)*factor,cup.z);
    return onBench[i].clone().add(v(0,size*.5*factor,0));
  };
  function onDown(pick, pointerId) {
    const i=coastalIceIds.indexOf(pick.part);
    if(pick.part==='LampSwitch') {
      plane.constant=-pick.point.y;
      drag={i,pointerId,valid:true,at:pick.point.clone(),goal:pick.point.clone()};
    } else if(i>=0 && getState().ice[i].grams>0 && !fall) {
      const goal=ice[i].position.clone();
      plane.constant=-pick.point.y;
      drag={i,pointerId,valid:true,goal,offset:goal.clone().sub(pick.point)};
      goal.y=.74;
    } else return {mode:'orbit',cursor:'orbit'};
  }
  function onMove(ray) {
    if(!drag) return;
    drag.valid=Boolean(ray.ray.intersectPlane(plane,hit));
    if(!drag.valid) return;
    if(drag.i<0) drag.goal.copy(hit);
    else {
      drag.goal.x=THREE.MathUtils.clamp(hit.x+drag.offset.x,-1.43,1.43);
      drag.goal.z=THREE.MathUtils.clamp(hit.z+drag.offset.z,-.63,.68);
    }
  }
  const finalRay=new THREE.Raycaster(), ndc=new THREE.Vector2();
  const over=(goal,p)=>Math.abs(goal.x-p.x)<.16 && Math.abs(goal.z-p.z)<.14;
  function finalPointer(e,canvas) {
    if(!drag||e.pointerId!==drag.pointerId) return;
    const rect=canvas.getBoundingClientRect();
    ndc.set(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height);
    finalRay.setFromCamera(ndc,bench.camera);
    onMove(finalRay);
    // A finger over the raised tray can project behind it on the original
    // pickup plane. Also accept a release directly over the visible opening.
    if(drag.i>=0 && drag.valid && !over(drag.goal,land) && !over(drag.goal,cup)) {
      for(const opening of [cup,land]) {
        plane.constant=-(opening===cup?cup.y+.34:land.y);
        if(finalRay.ray.intersectPlane(plane,hit) && over(hit,opening)) {
          drag.goal.x=opening.x;
          drag.goal.z=opening.z;
          break;
        }
      }
    }
  }
  function onUp(cancelled) {
    if(!drag) {bench.showHand(null);return;}
    const {i,goal,at,valid}=drag;
    drag=null;
    bench.showHand(null);
    if(cancelled||!valid) return;
    const state=getState();
    if(i<0) {
      if(goal.distanceTo(at)>.13) return;
      setState({...state,lamp:!state.lamp});
      return;
    }
    const destination=over(goal,land)?'land':over(goal,cup)?'floating':'rack';
    const placed=placeCoastalIce(state,i,destination);
    if(placed===state) {
      tip(destination==='floating'?'민물 컵은 얼음 한 개와 녹은 물을 합쳐 70 g까지 담아요. 육지에서 더 녹일 수 있어요.':'받침에 있던 얼음을 먼저 꺼내요.');
      return;
    }
    if(destination==='rack' && Math.abs(goal.z-onBench[i].z)>.21) {
      tip('빈 받침이나 컵, 앞쪽 보관대에 놓아요. 이전 자리로 돌려두었어요.');
      return;
    }
    const end=placeOf(placed.ice[i],i,placed,-1);
    // Leave the stored pose alone until the block lands; a canceled page
    // navigation cannot turn a floating block into a bench placement.
    fall={i,at:destination,goal:goal.clone(),end,t:0};
  }
  function step(seconds) {
    let st=getState();
    if(fall) {
      fall.t+=seconds;
      if(fall.goal.y-4.905*fall.t**2<=fall.end.y) {
        st=placeCoastalIce(st,fall.i,fall.at);
        fall=null;
      }
    }
    return stepCoastal(st,seconds,fall?.i??drag?.i??-1);
  }
  function render(now) {
    const s=getState(), held=drag?.i??-1;
    const suspended=fall?.i??held;
    bulbLand.material.emissiveIntensity=canHeatCoast(s,{at:'land',grams:1})?s.watts*.10:0;
    bulbCup.material.emissiveIntensity=s.lamp?s.watts*.10:0;
    toggle.rotation.x=s.lamp?-.28:.28;
    toggle.material.emissiveIntensity=s.lamp?.7:0;
    const height=Math.max(.002,coastalLevel(s)*.025);
    water.scale.y=height;
    water.position.y=.08+height/2;
    const cupHeight=waterSurface(s,suspended)-cup.y-.032;
    cupWater.scale.y=cupHeight;cupWater.position.y=cup.y+.032+cupHeight/2;
    ice.forEach((mesh,i)=>{
      const b=s.ice[i];
      mesh.visible=b.grams>.00001;
      const targetIndex=targets.indexOf(mesh);
      if(!mesh.visible&&targetIndex>=0) targets.splice(targetIndex,1);
      if(mesh.visible&&targetIndex<0) targets.push(mesh);
      mesh.scale.setScalar(Math.max(.001,Math.cbrt(b.grams/ICE_GRAMS)));
      if(held===i) mesh.position.copy(drag.goal);
      else if(fall?.i===i) {
        const t=Math.min(1,fall.t/.3);
        mesh.position.copy(fall.goal).lerp(fall.end,t);
        mesh.position.y=Math.max(fall.end.y,fall.goal.y-4.905*fall.t**2);
      } else mesh.position.copy(placeOf(b,i,s,suspended));
    });
    if(held>=0) bench.showHand({x:drag.goal.x+.04,y:drag.goal.y+.09,z:drag.goal.z+.045,pose:'grab'});
    // The drain lip is at the downstream end of the tilted chute.
    const lip=drain.localToWorld(v(0,.015,.11));
    const count=Math.min(drops.length,Math.ceil(s.runoffGrams*4));
    film.visible=count>0;
    drops.forEach((drop,i)=>{
      drop.visible=i<count;
      if(!drop.visible)return;
      const phase=(now*.003+i/drops.length)%1;
      drop.position.x=lip.x+.011*Math.sin(i*7);
      drop.position.z=lip.z+fallingBead(drop,lip.y,.08+height,phase,.012,.073);
    });
  }
  return {handles:id=>id==='LampSwitch'||coastalIceIds.includes(id),onDown,onMove,onUp,finalPointer,step,render,
    busy(){return Boolean(drag||fall);},
    cupLevel(){return floatingCupLevel(getState(),fall?.i??drag?.i??-1);},
    reset(){drag=null;fall=null;},guide:'시간은 '+TIME_ACCELERATION+'배 빠른 모형입니다. 받침에서 녹은 물만 마을 수조로 흐르고 비교 컵은 따로 있습니다.'};
}
