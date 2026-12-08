import * as THREE from 'three';
import { sediments, clamp } from '../physics/g5Term1AUnit3d.js';
import {
  advancePour, stirColumn, brushRadius, capacity, cellCenter, cellHeight, cellIndex,
  cupLip, compact, floorY, pourAngle, pourUnit, soilColors, spillY, sweepStride, sweepTo, waterY,
} from '../physics/g5Sediment.js';
import { createSurface } from './g5SedimentSurface.js';
import { createCupFill } from './g5CupFill.js';

const cm=h=>(100*h).toFixed(2)+' cm';
const within=p=>({x:clamp(p.x,-.614,.614),z:clamp(p.z,-.504,.064)});
const index=p=>cellIndex(p.x,p.z);
const holdTime=.24;

export function createTank({node,home,move,plaque,effects,options,bench,targets,highlights,register}) {
  const renderSoil=createSurface(effects,targets,bench.ownedTex);
  const grainShape=new THREE.IcosahedronGeometry(1,0);
  const matrix=new THREE.Matrix4();
  const grains=soilColors.map(color=>{
    const mesh=new THREE.InstancedMesh(grainShape,new THREE.MeshStandardMaterial({color}),capacity/pourUnit);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled=false;
    effects.add(mesh);
    return mesh;
  });
  function ring(radius,color) {
    const mesh=new THREE.Mesh(new THREE.TorusGeometry(radius,.008,6,40),
      new THREE.MeshBasicMaterial({color}));
    mesh.rotation.x=-Math.PI/2;
    return mesh;
  }
  const mark=ring(.054,0x127349);
  effects.add(mark);
  const fills=sediments.map((name,i)=>{
    plaque(name,(i-1)*.75,.13,.66,.35);
    node('Bed'+i).visible=false;
    return createCupFill(node('Fill'+i),soilColors[i]);
  });
  node('Press').visible=false;
  node('Water').material.opacity=.10;

  // Reuse the workshop's open palm, facing down with fingertips towards
  // the back. Both the palm and the terrain are direct touch targets.
  const hand=new THREE.Group();
  hand.name='Hand';
  effects.add(hand);
  const palm=bench.scene.getObjectByName('HandPush').clone();
  palm.visible=true;
  palm.rotation.x=-Math.PI/2;
  palm.scale.setScalar(.78);
  palm.position.set(0,0,.036);
  const outline=ring(brushRadius,0x00ceb0);
  outline.position.y=.006;
  hand.add(palm,outline);
  bench.preparePart(hand,'Hand',targets,highlights);
  hand.traverse(o=>{o.userData.palm=true;o.castShadow=false;});
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(1.23,.57),new THREE.MeshBasicMaterial({visible:false}));
  floor.rotation.x=-Math.PI/2;
  floor.position.set(0,floorY,-.22);
  floor.userData.part='Hand';
  effects.add(floor);
  targets.push(floor);

  const mixer=new THREE.Group();
  mixer.name='Mixer';
  mixer.position.set(.99,.12,-.22);
  const grip=new THREE.MeshStandardMaterial({color:0x237a84});
  const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,.46,12),grip);
  shaft.position.y=.26;
  const paddle=new THREE.Mesh(new THREE.BoxGeometry(.12,.12,.045),grip);
  paddle.position.y=.055;
  mixer.add(shaft,paddle);
  effects.add(mixer);
  register('Mixer');
  plaque('혼합 막대',.99,.13,.04,.42);
  let cup,stroke,stir,heights,maximum,range;
  function setTilt(id,degrees) {
    cup.tilt=clamp(degrees,0,90);
    node(id).rotation.z=-cup.tilt*Math.PI/180;
  }
  function view(state) {
    if (!heights) {
      heights=renderSoil(state);
      maximum=Math.max(...heights);
      range=maximum-Math.min(...heights);
    }
    state.remaining.forEach((n,i)=>fills[i](n,cup?.i===i ? cup.tilt : 0));
    grains.forEach(mesh=>{mesh.count=0;});
    function grain(p,z) {
      const mesh=grains[p.i];
      const r=[.016,.013,.011][p.i]*(p.n===1 ? 1.5 : 1);
      // Short motion streaks only in free fall. Once released, each grain
      // stays on its own vertical path even as the lip moves away.
      matrix.makeScale(r,r+Math.min(.012,.006*p.v),r).setPosition(p.x,p.y,z);
      mesh.setMatrixAt(mesh.count++,matrix);
    }
    state.sinking.forEach(p=>grain(p,p.z));
    state.spills.forEach((p,k)=>grain(p,p.z+(p.y<=spillY ? .033*Math.sin(k*2.4) : 0)));
    grains.forEach(mesh=>{if (mesh.count) mesh.instanceMatrix.needsUpdate=true;});
    const pos=state.hand ?? (maximum ? cellCenter(heights.indexOf(maximum)) : {x:0,z:-.22});
    const height=heights[index(pos)];
    hand.visible=!cup && maximum>0;
    hand.position.set(pos.x,floorY+height,pos.z);
    palm.position.y=stroke ? .002 : .048;
    outline.material.color.setHex(stroke ? 0xffed75 : 0x00ceb0);
    hand.updateMatrixWorld();
    mark.visible=Boolean(cup);
    if (cup) {
      const lip=cupLip(cup.position,cup.tilt);
      mark.position.set(lip.x,lip.inside?waterY+.006:.105,lip.z);
      mark.material.color.setHex(lip.inside?0x087354:0xe23326);
      const n=state.remaining[cup.i];
      const action=!n?'빈 컵':cup.tilt>pourAngle?'붓는 중':'멈춤';
      return (lip.inside?'수조 안':'수조 밖')+' · '+Math.round(cup.tilt)+'° · '+action+' · '+n+'묶음 남음';
    }
    if (stir) return stir.sampled?'혼합 시료가 가라앉는 중':'세 층이 겹친 곳에서 막대를 좌우로 저으세요';
    if (state.sinking.length) return '이동 중 '+state.sinking.reduce((sum,p)=>sum+p.n,0)+'묶음 · 가장 두꺼운 곳 '+cm(maximum);
    if (!maximum) return '컵을 잡고 수조 쪽으로 밀어 보세요.';
    const action=stroke?.sweeping?'미는 중 · ':stroke?.pressed?'다지는 중 · ':'';
    return action+'손 아래 '+cm(height)+' · 높이 차 '+cm(range);
  }

  function dragHand(state,p) {
    const to=within(p);
    const from=stroke.sample;
    const distance=Math.hypot(to.x-from.x,to.z-from.z);
    if (!stroke.sweeping && distance+1e-10<sweepStride) return; // Ignore touch jitter.
    if (!stroke.sweeping && stroke.pressed) {
      // A slow start to a drag must not also compact its starting point.
      state.cells=structuredClone(stroke.before.cells);
      state.pressBefore=stroke.before.pressBefore;
      stroke.pressed=false;
      heights=null;
    }
    stroke.sweeping=true;
    if (sweepTo(state,stroke,to)) {stroke.moved=true;heights=null;}
    state.hand=to;
  }

  return {
    view,
    reset() {cup=stroke=stir=heights=null;},
    start(state,id,pick) {
      if (id==='Mixer') {
        stir={distance:0,sampled:false};
        return 'horizontal';
      }
      if (id==='Hand') {
        if (state.sinking.length || !maximum) {
          options.onHint?.('알갱이가 모두 가라앉으면 흙을 밀거나 꾹 눌러 보세요.');
          return 'locked';
        }
        const pos=within(pick.hit.object.userData.palm ? hand.position : pick.point);
        const {cells,pressBefore,hand:previous}=state;
        stroke={sample:pos,time:0,range,k:index(pos),
          before:{cells:structuredClone(cells),pressBefore,hand:previous}};
        state.hand=pos;
        hand.position.set(pos.x,floorY+heights[index(pos)],pos.z);
        return 'horizontal';
      }
      const i=Number(id.at(-1));
      if (!state.remaining[i]) {
        options.onHint?.('빈 컵이에요. 한 재료를 모두 흘렸다면 기구를 초기화하세요.');
        return 'locked';
      }
      cup={i,position:node(id).position,tilt:0,credit:0};
      return 'horizontal';
    },
    drag(state,id,p,old) {
      if (id==='Mixer') {
        p.y=floorY;
        move(id,p);
        if (index(p)>=0 && index(old)>=0 && cellHeight(state,index(p))>0) {
          stir.distance+=Math.hypot(p.x-old.x,p.z-old.z);
          if (!stir.sampled && stir.distance>=.12 && stirColumn(state,p)) {
            heights=null;
            stir.sampled=true;
          }
        }
        return;
      }
      if (id==='Hand') return dragHand(state,p);
      p.y=clamp((cup.uprightZ!==undefined ? .78 : .08+.70*clamp((.45-p.z)/.21,0,1))+(cup.heightOffset||0),.08,.96);
      p.x=clamp(p.x,-1.28,1.15);
      move(id,p);
      // Reach even the front row by touch. Passing the back rim spills.
      setTilt(id,((cup.uprightZ??.225)-p.z)*330);
    },
    height(state,id,delta,p) {
      if (!cup) return;
      cup.heightOffset=(cup.heightOffset||0)+delta;
      cup.position.y=p.y;
    },
    wheel(id,delta) {
      if (!cup) return Boolean(stroke || stir);
      cup.position.y=.78;
      setTilt(id,cup.tilt+Math.sign(delta)*12);
      // Keep the wheel adjustment on lateral drags. Pulling back still rights the cup.
      cup.uprightZ=cup.position.z+cup.tilt/330;
      return true;
    },
    step(state,dt) {
      let changed=false;
      if (stroke && !stroke.sweeping) {
        stroke.time+=dt;
        const contact=Math.min(dt,stroke.time-holdTime);
        if (contact>0 && compact(state,state.hand,contact)) {
          heights=null;
          stroke.pressed=changed=true;
        }
      }
      if (state.sinking.length || state.spills.some(p=>p.y>spillY)
          || (cup && cup.tilt>pourAngle && state.remaining[cup.i])) {
        if (advancePour(state,dt,cup)) heights=null;
        changed=true;
      }
      return changed;
    },
    release(state,id,p,cancelled) {
      if (id==='Mixer') {
        const sampled=stir.sampled;
        stir=null;
        home(id);
        return sampled?'다시 뜬 혼합 시료에서 무엇이 먼저 바닥에 닿는지 보세요.'
          :'자갈 → 모래 → 진흙이 겹친 곳에서 막대를 왕복하세요.';
      }
      if (id==='Hand') {
        const {k,before,range,pressed,moved,sweeping}=stroke;
        stroke=null;
        if (cancelled) {
          Object.assign(state,before);
          heights=null;
          return '손동작을 취소했어요.';
        }
        if (pressed || moved) {
          state.comparison={kind:pressed?'tamp':'sweep',k,before:cellHeight(before,k),range};
          const change=cm(state.comparison.before)+' → '+cm(cellHeight(state,k));
          return pressed ? '손 아래 빈틈이 줄었어요. 두께 '+change+' · 재료의 양은 같아요.'
            : '윗흙을 옆으로 밀었어요. 출발한 곳의 두께 '+change;
        }
        if (sweeping) return '높이 쌓인 곳에서 낮은 쪽으로 다시 밀어 보세요.';
        return '손 아래 두께 '+cm(cellHeight(state,k))+' · 다지려면 흙 위를 꾹 눌렀다 놓으세요.';
      }
      const {i}=cup;
      cup=null;
      node(id).rotation.z=0;
      home(id);
      if (state.spilled[i]===capacity) return '이 재료를 모두 흘렸어요. 기구를 초기화하면 다시 부을 수 있어요.';
      return sediments[i]+' · 컵에 '+state.remaining[i]+'묶음 남음 · 흘린 양 '+state.spilled[i]+'묶음';
    },
    dispose() {grains.forEach(mesh=>mesh.dispose());},
  };
}
