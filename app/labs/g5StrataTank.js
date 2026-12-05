import * as THREE from 'three';
import { sediments, clamp } from '../physics/g5Term1AUnit3d.js';
import { advancePour, bedHeight, capacity, cupLip, compact, floorY, waterY } from '../physics/g5Sediment.js';

const parked=.84, halfPlate=.0175;
export function createTank({node,home,move,plaque,vec,effects,options}) {
  const beds=[],grains=[];
  const grainShape=new THREE.IcosahedronGeometry(1,0);
  const colors=[0x474d46,0xd48c25,0x873e2c].map(color=>new THREE.MeshStandardMaterial({color}));
  const mark=new THREE.Mesh(new THREE.TorusGeometry(.054,.009,6,24),
    new THREE.MeshBasicMaterial({color:0x127349}));
  mark.rotation.x=-Math.PI/2;
  effects.add(mark);
  sediments.forEach((name,i)=>{
    plaque(name,(i-1)*.75,.13,.66,.35);
    node('Bed'+i).visible=false;
  });
  let cup, plate, beforePress;
  function setTilt(id,degrees) {
    cup.tilt=clamp(degrees,0,90);
    node(id).rotation.z=-cup.tilt*Math.PI/180;
  }
  function view(state) {
    let top=floorY;
    state.layers.forEach(({i,height},j)=>{
      const template=node('Bed'+i);
      if (!beds[j]) {
        beds[j]=template.clone();
        effects.add(beds[j]);
      }
      const bed=beds[j];
      bed.material=template.material;
      bed.visible=true;
      bed.scale.y=height;
      bed.position.y=top+height/2;
      top+=height;
    });
    for (let j=state.layers.length;j<beds.length;j++) beds[j].visible=false;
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
      // Spread coincident spill symbols on the tray so repeated losses show.
      grain(p,Math.max(.10,p.y));
      if (p.y<=.10) grains[j-1].position.z+=.033*Math.sin(k*2.4);
    });
    while (j<grains.length) grains[j++].visible=false;
    const slide=clamp((parked-plate)/.19,0,1);
    move('Press',vec(0,Math.max(plate,top+halfPlate),-.85+.63*slide));
    mark.visible=Boolean(cup);
    if (cup) {
      const lip=cupLip(cup.position,cup.tilt);
      mark.position.set(lip.x,lip.inside?waterY+.006:.105,lip.z);
      mark.material.color.setHex(lip.inside?0x087354:0xe23326);
      return (lip.inside?'수조 안':'수조 밖')+' · '+Math.round(cup.tilt)+'° · 남은 양 '+state.remaining[cup.i]+'묶음';
    }
    const contact=plate-halfPlate<=top+1e-8;
    return (contact?'판 접촉 · ':'')+'두께 '+((top-floorY)*100).toFixed(2)+' cm · 이동 중 '+state.sinking.length+'묶음';
  }
  return {
    view,
    reset() {cup=null;plate=parked;beforePress=null;},
    start(state,id) {
      if (id==='Press') {
        if (state.sinking.length || !state.layers.length) {
          options.onHint?.('알갱이가 바닥에 쌓이고 침강이 끝나면 판을 내려 보세요.');
          return 'locked';
        }
        beforePress={layers:state.layers.map(l=>({...l})),pressBefore:state.pressBefore};
        return 'vertical';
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
      if (id==='Press') {
        plate=clamp(p.y,floorY+halfPlate,parked);
        compact(state,plate-halfPlate);
      } else {
        p.y=.08+.70*clamp((.45-p.z)/.21,0,1);
        p.x=clamp(p.x,-1.28,1.15);
        move(id,p);
        setTilt(id,(.04-p.z)*300);
      }
    },
    wheel(id,delta) {
      if (!cup) return false;
      cup.position.y=.78;
      setTilt(id,cup.tilt+Math.sign(delta)*12);
      return true;
    },
    step(state,dt) {
      const active=state.sinking.length || (cup && cup.tilt>42 && state.remaining[cup.i]);
      let falling=false;
      for (const p of state.spills) {
        if (p.y<=.10) continue;
        falling=true;
        p.y=Math.max(.10,p.y-dt*(p.v+4.905*dt));
        p.v+=9.81*dt;
      }
      if (active) advancePour(state,dt,cup);
      return Boolean(active || falling);
    },
    release(state,id,p,cancelled) {
      if (id==='Press') {
        const changed=bedHeight(beforePress)-bedHeight(state)>1e-10;
        const touched=plate-halfPlate<=floorY+bedHeight(state)+1e-8;
        plate=parked;
        if (cancelled) Object.assign(state,beforePress);
        beforePress=null;
        if (cancelled) return;
        if (changed) return '알갱이 사이의 빈틈이 줄어 층이 얇아졌어요. 재료의 양은 같아요.';
        if (touched && state.pressBefore) return '이번에는 층의 두께가 더 줄어들지 않았어요.';
        return '판이 층에 닿을 때까지 내린 뒤 더 눌러 보세요.';
      } else {
        const {i}=cup;
        cup=null;
        node(id).rotation.z=0;
        home(id);
        if (state.spilled[i]===capacity) return '이 재료를 모두 흘렸어요. 기구를 초기화하면 다시 부을 수 있어요.';
        return sediments[i]+' · 컵에 '+state.remaining[i]+'묶음 남음 · 흘린 양 '+state.spilled[i]+'묶음';
      }
    },
    dispose() {grainShape.dispose();colors.forEach(m=>m.dispose());},
  };
}
