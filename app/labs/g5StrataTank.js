import * as THREE from 'three';
import { sediments, clamp } from '../physics/g5Term1AUnit3d.js';
import {
  advancePour, brushRadius, capacity, cellCenter, cellHeight, cellIndex,
  cupLip, compact, floorY, sweepStride, sweepTo, waterY,
} from '../physics/g5Sediment.js';
import { createSurface, soilColors } from './g5SedimentSurface.js';

const cm=h=>(100*h).toFixed(2)+' cm';
const within=p=>({x:clamp(p.x,-.614,.614),z:clamp(p.z,-.504,.064)});
const index=p=>cellIndex(p.x,p.z);
const holdTime=.24;

export function createTank({node,home,move,plaque,effects,options,bench,targets,highlights}) {
  const renderSoil=createSurface(effects,targets,bench.ownedTex);
  const grains=[], grainShape=new THREE.IcosahedronGeometry(1,0);
  const colors=soilColors.map(color=>new THREE.MeshStandardMaterial({color}));
  function ring(radius,color) {
    const mesh=new THREE.Mesh(new THREE.TorusGeometry(radius,.008,6,40),
      new THREE.MeshBasicMaterial({color}));
    mesh.rotation.x=-Math.PI/2;
    return mesh;
  }
  const mark=ring(.054,0x127349);
  effects.add(mark);
  sediments.forEach((name,i)=>{
    plaque(name,(i-1)*.75,.13,.66,.35);
    node('Bed'+i).visible=false;
    node('Fill'+i).material=colors[i];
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

  let cup,stroke,heights,maximum,range;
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
    state.remaining.forEach((n,i)=>{
      const fill=node('Fill'+i);
      fill.visible=n>0;
      fill.scale.y=.17*Math.max(1,n)/capacity;
      fill.position.y=.015+fill.scale.y/2;
    });
    let j=0;
    function grain(p,y) {
      if (!grains[j]) {
        grains[j]=new THREE.Mesh(grainShape,colors[p.i]);
        effects.add(grains[j]);
      }
      const mesh=grains[j++];
      mesh.visible=true;
      mesh.material=colors[p.i];
      mesh.scale.setScalar([.025,.019,.015][p.i]);
      mesh.position.set(p.x,y,p.z);
    }
    state.sinking.forEach(p=>grain(p,p.y));
    state.spills.forEach((p,k)=>{
      grain(p,Math.max(.10,p.y));
      if (p.y<=.10) grains[j-1].position.z+=.033*Math.sin(k*2.4);
    });
    while (j<grains.length) grains[j++].visible=false;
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
      return (lip.inside?'수조 안':'수조 밖')+' · '+Math.round(cup.tilt)+'° · 남은 양 '+state.remaining[cup.i]+'묶음';
    }
    if (state.sinking.length) return '가라앉는 중 '+state.sinking.length+'묶음 · 가장 두꺼운 곳 '+cm(maximum);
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
    reset() {cup=stroke=heights=null;},
    start(state,id,pick) {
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
    drag(state,id,p) {
      if (id==='Hand') return dragHand(state,p);
      p.y=.08+.70*clamp((.45-p.z)/.21,0,1);
      p.x=clamp(p.x,-1.28,1.15);
      move(id,p);
      // Reach even the front row by touch. Passing the back rim spills.
      setTilt(id,(.225-p.z)*330);
    },
    wheel(id,delta) {
      if (!cup) return Boolean(stroke);
      cup.position.y=.78;
      setTilt(id,cup.tilt+Math.sign(delta)*12);
      return true;
    },
    step(state,dt) {
      let changed=false;
      for (const p of state.spills) {
        if (p.y<=.10) continue;
        changed=true;
        p.y=Math.max(.10,p.y-dt*(p.v+4.905*dt));
        p.v+=9.81*dt;
      }
      if (stroke && !stroke.sweeping) {
        stroke.time+=dt;
        const contact=Math.min(dt,stroke.time-holdTime);
        if (contact>0 && compact(state,state.hand,contact)) {
          heights=null;
          stroke.pressed=changed=true;
        }
      }
      if (state.sinking.length || (cup && cup.tilt>42 && state.remaining[cup.i])) {
        const inFlight=state.sinking.length, left=cup && state.remaining[cup.i];
        advancePour(state,dt,cup);
        if (inFlight!==state.sinking.length || (cup && left!==state.remaining[cup.i])) heights=null;
        changed=true;
      }
      return changed;
    },
    release(state,id,p,cancelled) {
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
    dispose() {grainShape.dispose();colors.forEach(m=>m.dispose());},
  };
}
