import { liveInstrument } from './benchTools.js';
import { assembleMotionKit } from './g6MotionKit.js';
import { experimentLoop, moving } from './experimentLoop.js';
import { sweepGrip, rememberPose } from './gripSweep.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as s from '../physics/g6Term1AUnit3d.js';
import { createMatterWorkshop, drawBoard } from './matterUnit3dRuntime.js';
import { bindSafePointerController, createPhysicsBenchWorld, createResourceBag,
  STEP, syncMeshFromBody } from './labPhysicsBench3d.js';

const vec = (x, y, z) => ({ x, y, z });
const box = (x,y,z) => RAPIER.ColliderDesc.cuboid(x,y,z);
const pitch = angle => ({ x:0, y:0, z:Math.sin(angle/2), w:Math.cos(angle/2) });
const zero = vec(0,0,0);
const ramps = s.heights.map((height,i) => ({
  height, z:i ? -.04 : -.36, angle:-Math.atan(height/.8),
}));
// Stand the cones just before the stripe so their bases sit flat on the track.
const coneOffsetX=-.06;
const coneLanes = [-.38,-.20,-.02];
const finishX = 1.18;
const rubberX = 1.35;
const rampTop = (r,x) => .15+r.height/2 + (x+.85)*Math.tan(r.angle)+.02/Math.cos(r.angle);
const cm = x => (Math.abs(x)<.05?0:x).toFixed(1)+' cm';

// For a sloped lane, intersect the pointer ray with the plane followed by
// the original grip point. Reusing its pickup height shifts both x and z.
export function brakeDragPoint(ray,offset) {
  const plane=new THREE.Plane(),hit=new THREE.Vector3();
  let nearest=null, best=Infinity;
  for (const ramp of [null,...ramps]) {
    const slope=ramp ? Math.tan(ramp.angle) : 0;
    const base=(ramp ? rampTop(ramp,0) : .17)+.025;
    plane.normal.set(-slope,1,0);
    plane.constant=offset.y-slope*offset.x-base;
    if (!ray.intersectPlane(plane,hit)) continue;
    const p=hit.clone().add(offset);
    if (ramp ? p.x>=-.45 : p.x<-.45) continue;
    const distance=ramp ? Math.abs(p.z-ramp.z) : 0;
    if (distance<best) {best=distance;nearest=p;}
  }
  return nearest;
}

// Shared by the renderer and headless integration tests. Positions use GLB group origins.
export async function createMotionApparatus(q, options={}) {
  const physics = await createPhysicsBenchWorld({ gravity:-9.81, floorY:.078,
    bounds:{xMin:-1.49,xMax:1.49,zMin:-.75,zMax:.75} });
  const {world} = physics;
  const braking = q==='braking', compare = q==='compare';
  const items = {}, rails = [], cones = [];
  const lanes = compare ? [-.41,.15] : [-.2];
  function solid(x,y,z,hx,hy,hz,friction=0) {
    const collider = physics.addStaticBox(x,y,z,hx,hy,hz);
    collider.setFriction(friction);
    collider.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Max);
    return collider;
  }
  function rail(x,y,z,hx,hy,hz,bumper=false) {
    const collider=solid(x,y,z,hx,hy,hz);
    if (bumper) {
      collider.setRestitution(.84);
      collider.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max);
    }
    rails.push({x,y,z,hx,hy,hz,bumper,collider});
  }
  let surface;
  for (const z of lanes) {
    const x=braking ? .45:0, hx=braking ? .90:1.37, hz=braking ? .30:.195;
    // Extend the deck under the slope so wheels cannot catch its vertical edge.
    surface=solid(braking?x-.10:x,.125,z,braking?hx+.10:hx,.045,hz,braking ? .25:0);
    for (const side of [-1,1]) {
      rail(x,.177,z+side*(hz-.005),hx,.007,.005);
      rail(side*(rubberX+.013),.23,z,.013,.06,hz,true);
    }
  }
  if (braking) for (const r of ramps) {
    const slab=physics.addRamp(-.85,.15+r.height/2,r.z,1.12/Math.cos(r.angle),.29,.04,r.angle);
    slab.setFriction(0);
    // The GLB places the cart origin at the very lip. Support its rear axle at launch.
    const extensionX=-1.33;
    const extensionY=.15+r.height/2+(extensionX+.85)*Math.tan(r.angle);
    rails.push({x:extensionX,y:extensionY,z:r.z,hx:.083/Math.cos(r.angle),hy:.02,hz:.145,angle:r.angle});
  }
  function dynamic(id,home,shape,extra={}) {
    const item=physics.addDynamicBody({...home,shape,mass:1,friction:0,restitution:0,
      linearDamping:.02,angularDamping:2,lockRotations:true,...extra});
    items[id]={...item,home};
    return items[id];
  }
  function attach(item,shape,x,y,z,mass=.03) {
    return world.createCollider(shape.setTranslation(x,y,z).setMass(mass).setFriction(0),item.body);
  }
  const carts=lanes.map((z,i)=>{
    const item=dynamic(i?'CartB':'Cart', braking?vec(-1.2,.316,-.36):vec(-1.2,.17,z),
      box(.145,.037,.095).setTranslation(0,.086,0),{lockAxisZ:!braking});
    attach(item,box(.075,.03,.07),.015,.148,0);
    if(q==='speed-gates') attach(item,box(.006,.044,.047),0,.222,0,.004);
    // Rounded tyre contacts roll over the seam and let gravity pitch the chassis.
    for (const x of [-.092,.092]) for (const dz of [-.101,.101]) {
      // A spherical contact has a unique bottom point even on the ramp seam.
      if (braking || compare) {
        attach(item,RAPIER.ColliderDesc.ball(.044),x,.044,Math.sign(dz)*.072);
        continue;
      }
      const wheel=RAPIER.ColliderDesc.cylinder(.015,.044)
        .setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2});
      attach(item,wheel,x,.044,dz);
    }
    if (braking) item.body.setEnabledRotations(false,false,true,true);
    return item;
  });
  const gates=[];
  function arch(id,x,z,span,barrier) {
    const item=dynamic(id,vec(x,.17,z),box(.03,.19,.0225).setTranslation(0,.19,-span),
      {mass:1.5,lockAxisX:barrier,lockAxisZ:barrier,linearDamping:2});
    attach(item,box(.03,.19,.0225),0,.19,span,1.5);
    attach(item,box(.04,.0275,span+.025),0,.39,0);
    if (barrier) item.bar=attach(item,box(.021,.06,.49),0,.13,0);
    return item;
  }
  if (q==='speed-gates') for (const [i,x] of [-.51,.68].entries()) gates.push(arch('Gate'+i,x,.48,.18,false));
  if (compare) arch('Barrier',-1.02,-.13,.49,true);
  if (braking) {
    // The stripe and its upright sign form a single sliding rigid body.
    dynamic('Line',vec(.52,.177,-.2),box(.02,.0055,.31),
      {lockAxisZ:true,linearDamping:10});
    attach(items.Line,box(.0125,.15,.0125),0,.15,.32);
    attach(items.Line,box(.085,.05,.014),0,.33,.32);
    for (const [i,z] of coneLanes.entries()) {
      const cone=dynamic('Cone'+i,vec(.52+coneOffsetX,.171,z),RAPIER.ColliderDesc.cone(.066,.035).setTranslation(0,.066,0),
        {mass:.025,friction:.65,lockRotations:false,angularDamping:.35,linearDamping:.25});
      attach(cone,box(.038,.005,.038),0,.005,0,.009).setFriction(.65);
      cones.push(cone);
    }
  }
  let saved, message, held, target, staged, run, race, brake, wet, crash, elapsed;
  let speeds, marks, flashes, lastDirection, entrySpeed, selectedHeight;
  let brakeResult, parked, pendingStand, previousPavement;
  function settings(){
    if(compare)return {speeds:[...speeds]};
    if(braking)return {wet,line:items.Line.body.translation().x,selectedHeight,previousPavement};
    if(gates.length)return {gates:gates.map(g=>{const {x,z}=g.body.translation();return {x,z};})};
    return {};
  }
  function publish() {
    // A provisional score must not escape to XP, the notebook or storage
    // while the student can still undo the gesture that started a run.
    if(!held)options.onChange?.({...saved,...settings()});
  }
  function log(i,value) {
    if (braking && !saved.flatBrake && value) {
      saved=s.record(q,{flatBrake:true,previousBrake:saved.previousBrake??saved.entries});
    }
    if (saved.entries[i]===value) return;
    if (braking && !saved.flatBrake && !saved.previousBrake) saved={...saved,previousBrake:saved.entries};
    const entries=saved.entries.slice(); entries[i]=value;
    saved=s.record(q,{...saved,entries}); publish();
  }
  // Keep the last full run visible until all readings from its replacement exist.
  function logRun(entries) {
    if (entries.every((entry,i)=>saved.entries[i]===entry)) return;
    saved=s.record(q,{entries});publish();
  }
  function pose(item,p,angle=0) {
    physics.pullBodyToward(item.body,null);
    item.body.setTranslation(p,true);item.body.setRotation(pitch(angle),true);
    item.body.setLinvel(zero,true);item.body.setAngvel(zero,true);
  }
  function resetCones() {
    cones.forEach((c,i)=>pose(c,vec(items.Line.body.translation().x+coneOffsetX,.171,coneLanes[i])));
  }
  function chooseHeight(i) {
    if(!braking || !ramps[i])return;
    selectedHeight=i;entrySpeed=brakeResult=null;
    const r=ramps[i], x=-1.25;
    staged=vec(x,rampTop(r,x)+.002,r.z);
    pose(carts[0],staged,r.angle); brake=null;crash=false;resetCones();
    message=(i?'높은':'낮은')+' 받침 · 차를 놓으세요';
    publish();
  }
  function launchBrake(repeat=true) {
    if(!braking)return;
    if (repeat && brake){message='이미 주행 중이에요 · 다시 놓으려면 차를 잡으세요';return;}
    if (repeat && !brake && !staged && carts[0].body.translation().x>=-.45) chooseHeight(selectedHeight);
    const p=staged ? {...staged} : carts[0].body.translation();
    if (!staged && (p.x>=-.45 || brake)) return;
    selectedHeight=p.z>-.2?1:0;
    // Start at rest on the selected incline, excluding hand clearance and drag velocity.
    const ramp=ramps[selectedHeight];
    if (Math.abs(p.z-ramp.z)>.145) {
      message='차를 비탈 위에 놓고 다시 출발하세요';
      return;
    }
    p.x=s.clamp(p.x,-1.25,-.45);
    p.y=rampTop(ramp,p.x)+.002;
    brakeResult=null;
    pose(carts[0],p,ramp.angle);
    staged=null;
    brake={lane:selectedHeight,height:Math.max(0,(p.x+.45)*Math.tan(ramp.angle)),stopped:0,bumper:false};
    crash=false;entrySpeed=null;
  }
  function reset(initial) {
    held=target=staged=run=race=brake=null;
    parked=false;pendingStand=0;rollback=null;entrySpeed=brakeResult=null;
    speeds=[30,50].map((def,i)=>{
      const v=initial?.speeds?.[i];
      return Number.isFinite(v)?s.clamp(Math.round(v/10)*10,10,80):def;
    });marks=[];flashes=[0,0];lastDirection=1;elapsed=0;crash=false;
    saved=s.record(q,initial);message=s.lessons[q][1];
    for (const item of Object.values(items)) pose(item,item.home);
    gates.forEach((g,i)=>{
      const p=initial?.gates?.[i];
      if(Number.isFinite(p?.x)&&Number.isFinite(p?.z))pose(g,vec(s.clamp(p.x,-1.2,1.2),.195,s.clamp(p.z,-.51,.52)));
    });
    if (braking) {
      wet=Boolean(initial?.wet);
      previousPavement=Array.isArray(initial?.previousPavement)?initial.previousPavement.slice(0,3):null;
      if(Number.isFinite(initial?.line))pose(items.Line,vec(s.clamp(initial.line,-.38,1.29),.19,-.2));
      surface.setFriction(wet ? .12:.25);chooseHeight(initial?.selectedHeight===1?1:0);
      return;
    }
    publish();
  }
  function beginRun() {
    const start=carts[0].body.translation().x;
    run={start,t:0,travel:0,stamps:[null,null],gateX:[],trace:[start]};
    if(Math.abs(carts[0].body.translation().y-.17)>.023)run.invalid='수레를 궤도에 내려놓고 다시 미세요';
    if (gates.length) {
      run.origins=gates.map(g=>g.body.translation());
      run.direction=Math.sign(carts[0].body.linvel().x);
      if (run.origins.some(g=>(g.x-start)*run.direction<=0))
        run.invalid='두 문 바깥에서 문을 향해 밀어 주세요';
    }
    marks=[start];flashes=[0,0];
  }
  function pushCart() {
    if(compare || braking || held)return;
    const body=carts[0].body, x=body.translation().x;
    if(Math.abs(body.translation().y-.17)>.023){message='수레가 궤도에 닿으면 다시 미세요';return;}
    if (Math.abs(x)>1) lastDirection=x<0?1:-1;
    body.applyImpulse(vec(body.mass()*(lastDirection*1.05-body.linvel().x),0,0),true);
    beginRun();
  }
  let rollback;
  function grab(id) {
    // Cancelling a lift also cancels the race it triggered. A collision
    // can move the other cart or the gate even if it wasn't grabbed.
    if(held||!items[id])return;
    const affected=Object.values(items);
    const undo=affected.map(({body})=>{
      const restore=rememberPose(body), velocity=body.linvel(), spin=body.angvel();
      return ()=>{
        physics.pullBodyToward(body,null);
        restore();
        body.setLinvel(velocity,true);
        body.setAngvel(spin,true);
      };
    });
    const before=structuredClone({message,saved,run,race,staged,brake,crash,elapsed,marks,flashes,
      speeds,lastDirection,entrySpeed,selectedHeight,brakeResult,parked,pendingStand});
    rollback=()=>{
      for(const restore of undo)restore();
      world.propagateModifiedBodyPositionsToColliders();
      ({message,saved,run,race,staged,brake,crash,elapsed,marks,flashes,
        speeds,lastDirection,entrySpeed,selectedHeight,brakeResult,parked,pendingStand}=before);
      publish();
    };
    held=id;target={...items[id].body.translation()};
    if (q==='speed-gates'||q==='position-time') {
      run=null;
      message=q==='speed-gates'?'문을 맞추고 바깥에서 다시 미세요':'놓은 위치에서 새로 시간을 재요';
    }
    if (compare && id.startsWith('Cart')){race=null;parked=true;}
    if (braking && id==='Cart') {staged=null;brake=null;brakeResult=entrySpeed=null;crash=false;}
    if (id==='Line') {log(2,'');if (!brake) resetCones();else brake.movedLine=true;}
  }
  function release(flick=0,cancelled=false) {
    if (!held) return;
    const id=held,body=items[id].body;
    physics.pullBodyToward(body,null);
    if (id==='Line') for (const c of cones) physics.pullBodyToward(c.body,null);
    held=target=null;
    if(cancelled){rollback?.();rollback=null;return;}
    rollback=null;
    if(id==='Line'&&!brake){
      crash=false;entrySpeed=brakeResult=null;
      message='안전선을 옮겼어요 · 차를 비탈에서 다시 놓고 확인하세요';
    }
    if(id.startsWith('Gate')||id==='Line'){
      // Stop the lateral hand pull. Gravity still settles the feet on release.
      body.setLinvel(zero,true);
      pendingStand=.51;
    }
    if(compare && id.startsWith('Cart')){
      body.setLinvel(zero,true);
      parked=carts.some(c=>c.body.translation().x>items.Barrier.body.translation().x);
    }
    publish();
    if (id!=='Cart') return;
    if (braking) {launchBrake(false);return;}
    if (compare) return;
    if(Math.abs(body.translation().y-.17)>.023){message='수레를 궤도에 내려놓고 다시 미세요';return;}
    if (Math.abs(flick)>.04) body.applyImpulse(vec(body.mass()*(flick-body.linvel().x),0,0),true);
    if (Math.abs(body.linvel().x)>.025) {
      lastDirection=Math.sign(body.linvel().x);beginRun();
    }
  }
  function motorStep() {
    const barrier=items.Barrier.body.translation(),clear=barrier.y+.07>.17+.178;
    if(parked) {
      message='수레를 둘 다 출발판 뒤에 두거나 기록을 두고 재출발하세요';return;
    }
    if (!race && clear && carts.every(c=>c.body.translation().x<barrier.x &&
      Math.abs(c.body.translation().y-.17)<.012) && !held?.startsWith('Cart')) {
      race={t:0,start:carts.map(c=>c.body.translation().x),finish:[null,null],sampled:false};
    }
    carts.forEach((c,i)=>{
      if (held===(i?'CartB':'Cart')) return;
      if(race?.finish[i]!=null){
        // The drive brakes only after the bumper rebound is observable.
        if(race.t-race.finish[i]>.12){
          const v=c.body.linvel();c.body.setLinvel(vec(.82*v.x,v.y,0),true);
        }
        return;
      }
      const x=c.body.translation().x;
      if (!race && x>barrier.x) return;
      if (!clear && c.body.translation().x<barrier.x && physics.hasContact(c.collider,items.Barrier.bar)) return;
      const velocity=c.body.linvel();
      const desired=speeds[i]*.024;
      c.body.applyImpulse(vec(c.body.mass()*s.clamp(desired-velocity.x,-.16,.16),0,0),true);
    });
    if (!race) message='출발판을 두 수레가 빠져나갈 때까지 들어 올려요';
  }
  function readRace(before) {
    if (!race) return;
    const after=carts.map(c=>c.body.translation().x);
    after.forEach((x,i)=>{race.finish[i]??=s.crossing(before[i],x,finishX,race.t,STEP);});
    race.t+=STEP;
    // The bar can fall onto a slow cart well after the first second.
    // Check the bumper, upper housing and all four wheels until each finish.
    // Solver separation can put a cart beyond the gate on the very
    // frame in which the contact occurred. The manifold is authoritative.
    if(!race.interrupted){
      for(const [i,{body}] of carts.entries()){
        if(race.finish[i]!=null)continue;
        for(let j=0;j<body.numColliders();j++)
          if(physics.hasContact(body.collider(j),items.Barrier.bar))race.interrupted=true;
      }
    }
    if (!race.sampled && race.t>=.5-1e-8) {
      race.sampled=true;race.distances=after.map((x,i)=>'AB'[i]+' '+cm(s.trackCm(x)-s.trackCm(race.start[i]))).join(' / ');
    }
    message=after.map((x,i)=>'AB'[i]+' '+cm(s.trackCm(x))).join(' / ');
    if(race.changed || race.interrupted){
      message=(race.changed?'주행 중 속력을 바꿨어요':'출발판에 걸렸어요')+' · 기록을 두고 재출발하세요';
      return;
    }
    if (race.finish.every(t=>t!==null)) {
      if (Math.abs(race.start[0]-race.start[1])>.012) {
        message='출발 위치가 달라요 · 기록을 두고 재출발하세요';return;
      }
      message=s.faster(...race.finish);
      logRun([race.distances,race.finish.map((t,i)=>'AB'[i]+' '+t.toFixed(2)+' s').join(' / '),message]);
    }
  }
  function readRun(before) {
    if (!run) return;
    const p=carts[0].body.translation(),after=p.x,t=run.t;
    run.t+=STEP;run.travel+=Math.abs(after-before);
    if(q==='position-time'){
      if(run.trace.length<=360)run.trace.push(after);
      if(run.invalid){message=run.invalid;return;}
      const n=marks.length;
      if (n<24 && run.t+1e-8>=n*.25) {
        marks.push(after);
        if (n===2 && run.travel>.0024)
          logRun([cm(s.trackCm(run.start)),cm(s.trackCm(marks[1])),cm(s.trackCm(after))+' · '+cm(run.travel/.024/.5)+'/s']);
      }
      message=run.t<6?'0.25초마다 위치를 표시해요':'6초 그래프를 완성했어요 · 수레를 밀어 다시 재세요';
      return;
    }
    if (run.stamps.every(t=>t!==null)) return;
    if ((after-before)*run.direction<-.0001) run.invalid='방향이 바뀌었어요 · 바깥에서 다시 밀어 주세요';
    gates.forEach(({body},i)=>{
      const g=body.translation();
      if (Math.abs(g.x-run.origins[i].x)>.003 || Math.abs(g.z-p.z)+.116>.1575 ||
          Math.abs(p.y-.17)>.019 || g.y+.222<p.y+.178 || g.y+.222>p.y+.266)
        run.invalid='문이 움직였거나 궤도에서 벗어났어요 · 가운데에 놓고 다시 미세요';
      for(let j=0;j<body.numColliders();j++) world.contactPairsWith(body.collider(j),other=>{
        if(other.parent()?.handle===carts[0].body.handle && physics.hasContact(body.collider(j),other))
          run.invalid='기둥에 충돌했어요 · 문을 맞추고 다시 미세요';
      });
      if (run.invalid) return;
      const time=s.crossing(before,after,g.x,t,STEP);
      if (time===null) return;
      flashes[i]=elapsed+.2;
      if (run.stamps[i]===null) {run.stamps[i]=time;run.gateX[i]=g.x;}
    });
    if (run.invalid) {message=run.invalid;return;}
    if (run.stamps.every(t=>t!==null)) {
      const result=s.gateResult(...run.gateX,...run.stamps);
      if (result.seconds>0) {
        logRun([cm(result.distance),result.seconds.toFixed(3)+' s',cm(result.speed)+'/s']);
      }
    }
    const count=run.stamps.filter(t=>t!==null).length;
    message=count===2?'두 센서 통과 · 거리 ÷ 시간 차 = 평균 속력':'통과한 광센서 '+count+' / 2';
  }
  function readBrake() {
    if (!brake) return;
    const cart=carts[0],p=cart.body.translation(),v=cart.body.linvel();
    if (p.x<-.45) {
      message='출발 높이 '+(brake.height*100).toFixed(1)+' cm · 현재 속력 '+Math.hypot(v.x,v.y).toFixed(2)+' m/s';
      return;
    }
    entrySpeed??=Math.abs(v.x);
    for (const cone of cones) {
      for (let i=0;i<cart.body.numColliders();i++) {
        if (physics.hasContact(cart.body.collider(i),cone.collider) ||
          physics.hasContact(cart.body.collider(i),cone.body.collider(1))) crash=true;
      }
    }
    if (crash) log(2,'');
    if (physics.hasContact(cart.collider,rails.find(r=>r.bumper && r.x>0).collider)) brake.bumper=true;
    message=crash?'안전선 충돌! 제동 거리보다 가까워요':'제동 거리 '+(p.x+.45).toFixed(2)+' m';
    brake.stopped=Math.hypot(v.x,v.y,v.z)<.025?brake.stopped+STEP:0;
    if (brake.stopped<.2) return;
    brakeResult={...brake,distance:p.x+.45,entrySpeed,crash};
    if (!crash && !brake.bumper && !brake.mixedSurface && !brake.movedLine) {
      if (brake.lane===1) log(2,'');
      log(brake.lane,'높이 '+(brake.height*100).toFixed(1)+' cm · 진입 '+entrySpeed.toFixed(2)+' m/s · 정지 '+(p.x+.45).toFixed(2)+' m');
      if (brake.lane===1 && brake.height>=ramps[1].height-.012 && items.Line.body.translation().x>p.x+.145 &&
        cones.every(c=>Math.abs(c.body.rotation().w)>.98)) log(2,'안전선까지 '+(items.Line.body.translation().x-p.x-.145).toFixed(2)+' m 여유');
    }
    if (!crash && !brake.bumper && brake.lane===1 && brake.height<ramps[1].height-.012)
      message='중간 출발을 기록했어요 · 안전선은 높은 받침 꼭대기에서도 확인하세요';
    if (brake.bumper && !crash) message='완충대에 닿았어요 · 출발 높이를 낮춰 보세요';
    if (brake.mixedSurface || brake.movedLine) message='도중에 조건이 바뀌었어요 · 차를 다시 놓으세요';
    brake=null;
  }
  function step() {
    const before=carts.map(c=>c.body.translation().x);
    if (braking) surface.setFriction(brake && entrySpeed==null ? 0 : wet?.12:.25);
    physics.stepFixed(STEP,()=>{
      if (held) physics.pullBodyToward(items[held].body,target);
      if (braking && held==='Cart') message='비탈에서 놓으면 그 높이에서 정지 상태로 출발해요';
      if (held==='Line') cones.forEach((c,i)=>physics.pullBodyToward(c.body,vec(target.x+coneOffsetX,.179,coneLanes[i])));
      if (staged) physics.pullBodyToward(carts[0].body,staged);
      if (compare) motorStep();
    });
    elapsed+=STEP;
    if(!held&&pendingStand>0){
      pendingStand-=STEP;
      if(pendingStand<=0)publish();
    }
    if (compare) readRace(before);
    else if (braking) readBrake();
    else readRun(before[0]);
  }
  reset(options.initialValue);
  return {physics,items,carts,gates,cones,rails,step,reset,grab,release,pushCart,chooseHeight,launchBrake,
    busy:()=>pendingStand>0 || brake || (run && run.t<6) || (race && !race.interrupted && race.finish.includes(null)),
    newTrial(){reset({...saved,...settings()});},
    move(p){
      target=p;
      if(options.directGrip && held){
        sweepGrip(physics,items[held].body,p,held==='Line'?cones.map(c=>c.body):[]);
      }
    },
    adjustSpeed(i,d){
      if(!compare || ![0,1].includes(i) || !Number.isFinite(d))return;
      const newSpeed=s.clamp(Math.round((speeds[i]+d)/10)*10,10,80);
      if(newSpeed===speeds[i])return;
      speeds[i]=newSpeed;
      if(race?.finish.includes(null))race.changed=true;
      publish();
    },
    toggleSurface(){
      wet=!wet;surface.setFriction(wet ? .12 : .25);
      previousPavement=[...saved.entries];
      saved=s.record(q);brakeResult=null;
      if(!brake){entrySpeed=null;crash=false;}
      publish();
      message=(wet?'젖은':'마른')+' 노면 · 새 조건으로 비교해요';
      if (brake) brake.mixedSurface=true;
      return wet;
    },
    get state(){return {saved,message,marks,flashes,elapsed,race,run,wet,crash,held,
      speeds,brake,brakeResult,staged,selectedHeight,entrySpeed,parked};},
  };
}

const retryActions={
  'position-time':'수레를 밀어 보세요',
  'speed-gates':'두 문 바깥에서 수레를 미세요',
  compare:'두 모터를 조절하고 출발판을 드세요',
  braking:'비탈 위에서 차를 놓으세요',
};
export function motionReport(q,state){
  if(!state.saved.ready || state.run || state.race || state.held || state.brake)return state.message;
  if(state.brakeResult)return state.brakeResult.crash || state.brakeResult.bumper ||
    state.brakeResult.movedLine || state.brakeResult.mixedSurface ? state.message : '기록 완료 · '+state.message;
  return '기록 완료 · 다시 측정하려면 '+retryActions[q];
}

async function mount(canvas,q,options={}) {
  const model=(await new GLTFLoader().loadAsync('/models/g6-motion-'+q+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(new THREE.Vector3(-1.55,0,-1.4),
    new THREE.Vector3(1.55,1.36,.88)),{direction:new THREE.Vector3(.34,5.62,6.5),station:true,padding:1,minZoom:.113,maxPolar:1.565});
  bench.scene.add(model);
  const apparatus=await createMotionApparatus(q,{...options,directGrip:true});
  const benchPhysics=apparatus.physics, resourceBag=createResourceBag();
  const {items}=apparatus, targets=[],highlights={},meshes={},wheels=[];
  const [title,guide,labels]=s.lessons[q];
  const board=bench.createWallBoard(0,1.08,-1.30,2.83,.62);
  const own=()=>model.traverse(obj=>{
    if(obj.geometry)resourceBag.track(obj.geometry);
    if(obj.material)resourceBag.track(obj.material);
  });
  const actions=[];
  own();
  const kit=assembleMotionKit(bench,model,id=>model.getObjectByName(id),q,part=>actions.push(part));
  own();
  bench.preparePart(model,null,targets,highlights);
  for(const part of actions)bench.preparePart(part,part.name,targets,highlights);
  const ownedMeshes=[];
  function visual(parent,geometry,material,x,y,z) {
    const mesh=new THREE.Mesh(resourceBag.track(geometry),resourceBag.track(material));
    mesh.position.set(x,y,z);parent.add(mesh);ownedMeshes.push(mesh);return mesh;
  }
  const mat=color=>new THREE.MeshStandardMaterial({color,roughness:.72});
  const markers=[],springs=[];
  for (const [id,item] of Object.entries(items)) {
    if (id.startsWith('Cone')) {
      const mesh=new THREE.Group();mesh.name=id;model.add(mesh);meshes[id]=mesh;
      visual(mesh,new THREE.BoxGeometry(.076,.01,.076),mat('#d54c17'),0,.005,0);
      visual(mesh,new THREE.ConeGeometry(.035,.132,20),mat('#ff782b'),0,.066,0);
      visual(mesh,new THREE.CylinderGeometry(.0138,.0195,.021,20),mat('#fff7e8'),0,.072,0);
      continue;
    }
    const mesh=model.getObjectByName(id);meshes[id]=mesh;
    bench.preparePart(mesh,id,targets,highlights);
    if (id.startsWith('Cart')) wheels.push({item,children:kit.wheels[wheels.length]});
    if (id==='Barrier') for (const cart of apparatus.carts) {
      const points=Array.from({length:49},(_,i)=>new THREE.Vector3(-.035*i/48,.015*Math.cos(i*Math.PI/6),.015*Math.sin(i*Math.PI/6)));
      const spring=visual(mesh,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),48,.003,6,false),
        mat('#d9a547'),-.021,.13,cart.home.z-item.home.z);
      springs.push(spring);
    }
  }
  for (const r of apparatus.rails) {
    const mesh=visual(bench.scene,new THREE.BoxGeometry(r.hx*2,r.hy*2,r.hz*2),mat(r.bumper?'#29343b':'#738690'),r.x,r.y,r.z);
    mesh.rotation.z=r.angle??0;
  }
  if (q==='position-time')for(let i=0;i<24;i++)markers.push(model.getObjectByName('Mark'+i));
  const offset=new THREE.Vector3(),plane=new THREE.Plane(),hit=new THREE.Vector3();
  let drag=null,view=0,tracking=null;
  function adjust(delta){
    if(!drag || drag.action || drag.part==='Line')return;
    const p=drag.target;
    const y=s.clamp(p.y+delta,.08,.86);
    drag.lift=y-drag.base;
    drag.target=vec(p.x,y,p.z);
    drag.velocity=0;drag.moved=true;
    apparatus.move(drag.target);
  }
  function activate(part,delta){
    if(part==='Pavement')apparatus.toggleSurface();
    else apparatus.adjustSpeed(Number(part.at(-1)),delta);
  }
  const unbind=bindSafePointerController(canvas,bench.cameraRig,targets,{
    rollback:true,onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown({part,point},ray,e) {
      canvas.dataset.pickedItem=part;
      const common={part,screenX:e.clientX,screenY:e.clientY,moved:false,down:e.timeStamp};
      if(!items[part]){
        drag={...common,action:true};
        return;
      }
      apparatus.grab(part);
      const p=items[part].body.translation();
      offset.copy(p).sub(point);plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0,1,0),point);
      drag={...common,start:p,target:p,base:p.y,lift:0,lastX:p.x,time:e.timeStamp,velocity:0,updated:performance.now()};
    },
    onItemMove(ray,e,dx,dy) {
      if (!drag) return;
      const {part,start}=drag;
      const pixels=Math.hypot(drag.screenX-e.clientX,drag.screenY-e.clientY);
      if(drag.action){drag.moved ||= pixels>6;return;}
      if(!drag.moved && pixels<2)return;
      if(e.pointerType==='touch'&&!drag.moved&&e.timeStamp-drag.down>=1000)drag.vertical=true;
      drag.moved=true;
      if(e.altKey||drag.vertical){adjust(-dy/164);return;}
      if (part==='Barrier') {
        const rise=2*(drag.screenY-e.clientY)/Math.max(1,canvas.clientHeight);
        drag.base=start.y+rise;
        drag.target=vec(start.x,s.clamp(drag.base+drag.lift,.078,.72),start.z);
        apparatus.move(drag.target);return;
      }
      if (part==='Cart' && q==='braking') {
        const point=brakeDragPoint(ray.ray,offset);
        if (!point) return;
        hit.copy(point);
      } else {
        if (part.startsWith('Gate')) plane.constant=offset.y-.23;
        if (!ray.ray.intersectPlane(plane,hit)) return;
        hit.add(offset);
      }
      const x=s.clamp(hit.x,part==='Line'?-.38:q==='braking'?-1.25:-1.2,part==='Line'?1.29:1.20);
      let y=.176,z=start.z;
      if (part.startsWith('Gate')) {
        z=s.clamp(hit.z,-.51,.52);y=.23;
      } else if (part.startsWith('Cart') && q==='compare') {
        const bar=items.Barrier.body.translation(),cx=items[part].body.translation().x;
        if (Math.min(x,cx)<bar.x+.18 && Math.max(x,cx)>bar.x-.18) y=bar.y+.22;
      } else if (part==='Cart' && q==='braking') {
        const r=ramps[hit.z>-.2?1:0];z=x<-.45?r.z:s.clamp(hit.z,-.378,-.022);
        y=(x<-.45?rampTop(r,x):.17)+.025;
        // Clear the neighbouring ramp when moving sideways between the two lanes.
        if (Math.abs(items.Cart.body.translation().z-z)>.04 && x<-.45) y=rampTop(ramps[1],x)+.055;
      }
      if(part==='Line')y=.19;
      drag.base=y;
      drag.target=vec(x,s.clamp(y+drag.lift,.08,.86),z);
      drag.velocity=s.clamp((x-drag.lastX)/Math.max(.008,(e.timeStamp-drag.time)/1000),-2.5,2.5);
      drag.lastX=x;drag.time=e.timeStamp;drag.updated=performance.now();
      apparatus.move(drag.target);
    },
    onItemAdjust(dx,dy){adjust(-dy/164);},
    onTilt(direction,e){adjust((e.type==='wheel'?-direction:direction)*.08);},
    onItemUp(cancelled,e) {
      if(drag?.action){
        if(!cancelled && e){
          const dx=(e.clientX-drag.screenX)+(drag.screenY-e.clientY);
          if(!drag.moved)activate(drag.part,apparatus.state.speeds[Number(drag.part.at(-1))]===80?-70:10);
          else if(Math.abs(dx)>=7)activate(drag.part,Math.sign(dx)*Math.ceil(Math.abs(dx)/18)*10);
        }
      }else if(drag){
        const velocity=performance.now()-drag.updated<140?drag.velocity:0;
        // A tap on the car releases it. A tap on a standing instrument
        // cannot erase a completed run or move the safety line.
        const tap=!drag.moved && !(q==='braking'&&drag.part==='Cart');
        apparatus.release(velocity,cancelled||tap);
      }
      delete canvas.dataset.pickedItem;
      drag=null;bench.showHand(null);bench.setHighlights(highlights,null);
    },
  });
  const axle=new THREE.Vector3(0,0,1);
  let previous,acc=0;
  const readout=liveInstrument(canvas);
  let lastReading,lastHint,nextReading=0,nextBoard=0;
  function measurements(a){
    const p=items.Cart.body.translation(),v=items.Cart.body.linvel();
    const {race,run,brake,brakeResult}=a;
    const position=cm(s.trackCm(p.x));
    let primary,detail,first,second,aligned=[],hint='';
    if(q==='position-time'){
      const dx=run?(p.x-run.start)/.024:0;
      const t=run?.t??0;
      first='위치 '+position;
      second='이동 '+cm((run?.travel??0)/.024);
      primary=t.toFixed(2)+' s · '+first;
      detail=second+' · 위치 변화 '+cm(dx)+' · 순간 속력 '+cm(Math.abs(v.x)/.024)+'/s';
      if(run && run.travel>Math.abs(p.x-run.start)+.012)hint='되튄 길이도 이동 거리에 더해요. 그래프의 기울기가 바뀐 곳을 찾아보세요.';
    }else if(q==='speed-gates'){
      const sensors=apparatus.gates.map(g=>g.body.translation());
      aligned=sensors.map(g=>Math.abs(g.z+.2)<=.0415 && Math.abs(g.y-.17)<.034);
      first=sensors.map((_,i)=>'AB'[i]+' '+(run?.stamps[i]!=null?run.stamps[i].toFixed(3):'—')+' s').join(' / ');
      second='간격 '+cm(Math.abs(sensors[0].x-sensors[1].x)/.024);
      const seen=run?.stamps.every(t=>t!==null);
      if(seen)second+=' · '+a.saved.entries[2];
      primary=sensors.map((g,i)=>'AB'[i]+' '+cm(s.trackCm(g.x))+' '+(aligned[i]?'정렬':
        Math.abs(g.z+.2)<=.0415?'내리기':g.z>-.2?'뒤로':'앞으로')).join(' · ');
      detail=first+' · '+second;
      if(!aligned.every(Boolean))hint='주황 불이 켜진 문을 옮겨요. 두 기둥을 궤도 양쪽에 걸치면 초록 불이 켜져요.';
      else if(!seen)hint='두 문 바깥에서 수레를 밀어요. A와 B 중 어느 쪽을 먼저 지나도 돼요.';
    }else if(q==='compare'){
      const speeds=a.speeds;
      first=speeds.map((_,i)=>'AB'[i]+' '+(race?.finish[i]?.toFixed(2)??'—')+' s').join(' / ');
      second='모터 A '+speeds[0]+' · B '+speeds[1]+' cm/s';
      primary=second;
      detail=first+' · 실제 속력 '+apparatus.carts.map((c,i)=>'AB'[i]+' '+(Math.abs(c.body.linvel().x)/.024).toFixed(1)).join(' / ')+' cm/s';
      if(race?.finish.every(t=>t!==null))hint='속력을 바꾸고 기록을 두고 재출발해 보세요. 출발판을 들어 다시 비교할 수 있어요.';
      if(a.held==='Barrier')hint='두 수레가 출발판 아래를 통과한 뒤 놓으세요. 취소하면 시간도 되돌아가요.';
    }else{
      const current=brake||brakeResult;
      const h=current?.height??(p.x<-.45?(p.x+.45)*Math.tan(ramps[p.z>-.2?1:0].angle):0);
      const x=items.Line.body.translation().x;
      const d=current?Math.max(0,p.x+.45):null;
      const gap=x-p.x-.145;
      first=(a.wet?'젖음  μ 0.12':'건조  μ 0.25')+'  /  '+(d==null?'측정 전':d.toFixed(2)+' m');
      second='안전선 '+(x+.45).toFixed(2)+' m · 차 앞끝과 '+gap.toFixed(2)+' m';
      primary=(p.x<-.45||current?'높이 '+(100*h).toFixed(1)+' cm · ':'')+first;
      detail=second+' · '+(a.entrySpeed!=null?'진입 '+a.entrySpeed.toFixed(2):'현재 '+Math.hypot(v.x,v.y).toFixed(2))+' m/s';
      if(a.entrySpeed!=null && !current?.mixedSurface){
        detail+=' · 평지 이론값 '+(a.entrySpeed**2/(2*s.gravity*(a.wet?.12:.25))).toFixed(2)+' m';
      }
      if(current?.mixedSurface || current?.movedLine)hint='도중에 조건이 바뀌었어요. 차를 비탈에서 다시 놓고 확인하세요.';
      else if(a.message.startsWith('안전선을 옮겼어요'))hint=a.message;
      else if(a.crash)hint='안전선을 오른쪽으로 더 멀리 옮기고 차를 다시 올려놓으세요.';
      else if(current?.bumper)hint='시험로가 짧아요. 낮은 받침을 쓰거나 마른 노면으로 바꿔 보세요.';
      else if(!a.saved.entries[2])hint='원뿔이 넘어지지 않도록 안전선을 옮기고 높은 받침 꼭대기에서 출발해 보세요.';
    }
    if(a.held&&a.held!=='Line'&&a.held!=='Barrier')primary+=' · 들기 '+Math.round(100*Math.max(0,items[a.held].body.translation().y-.17)/(q==='braking'?1:2.4))+' cm (평지 기준)';
    if(run?.invalid || race?.changed || race?.interrupted || a.parked)hint=a.message;
    if(a.saved.ready&&!a.held&&!run&&!race&&!a.brake)hint='관찰 기록을 얻었어요. 조건을 바꿔 다시 재거나 퀘스트 답을 확인하세요.';
    if(!hint && a.saved.ready)hint='관찰 기록을 얻었어요. 조건을 바꿔 다시 재거나 퀘스트 답을 확인하세요.';
    return {primary,detail,first,second,aligned,hint:hint||guide};
  }
  function animate(now) {
    acc=Math.min(8*STEP,acc+Math.max(0,(now-(previous??now))/1000));previous=now;
    while (acc+1e-12>=STEP) {
      const before=wheels.map(w=>w.item.body.translation().x);
      apparatus.step();acc-=STEP;
      wheels.forEach(({item,children},i)=>{
        const angle=-(item.body.translation().x-before[i])/.044;
        children.forEach(w=>w.rotateOnWorldAxis(axle,angle));
      });
    }
    for (const [id,mesh] of Object.entries(meshes)) syncMeshFromBody(mesh,items[id].body);
    springs.forEach((spring,i)=>{
      const cart=apparatus.carts[i];
      const gap=items.Barrier.body.translation().x-.021-cart.body.translation().x-.145;
      spring.scale.x=Math.abs(cart.body.translation().y-items.Barrier.body.translation().y)<.12 ?
        s.clamp(gap/.035,.15,1):1;
    });
    const state=apparatus.state;
    markers.forEach((m,i)=>{m.visible=i<state.marks.length;if (m.visible) m.position.x=state.marks[i];});

    if (state.held) {
      const p=items[state.held].body.translation();
      bench.showHand({x:p.x+.06,y:p.y+.10,z:p.z+.05,pose:'grab'});
    }
    const {primary,detail,first,second,aligned,hint}=measurements(state);
    const close=view?(view-1)%3:-1;
    const focus=close<0?primary:q==='speed-gates'&&close===2?
      (state.run?.stamps.every(t=>t!=null)?first+' · '+state.saved.entries[2]:state.saved.ready&&!state.run?'기록 · '+state.saved.entries.join(' · '):first):
      q==='braking'&&close===1?second:q==='compare'&&close===1?first:primary;
    const report=motionReport(q,state);
    readout(focus);
    if(now>=nextBoard || !active()){
      kit.show(state,aligned,first,second);
      board([primary,detail,report].join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,[primary,detail,report]));
      nextBoard=now+68;
    }
    const text=[primary,detail,report].join(' · ');
    if((now>=nextReading || !active()) && text!==lastReading) {
      lastReading=text;
      options.onLiveReading?.(text);
      nextReading=now+74;
    }
    if(lastHint!==hint){lastHint=hint;options.onHint?.(hint);}
    if(tracking&&!drag){
      const rig=bench.cameraRig;
      if(!tracking.pan.equals(rig.state.panOffset))tracking=null; // the student panned away
      else{
        const p=meshes[tracking.id].position;
        if(tracking.p.distanceToSquared(p)>1e-7){
          rig.setView({targetWorld:{x:p.x,y:p.y+.079,z:p.z}});
          tracking.p.copy(p);
          tracking.pan.copy(rig.state.panOffset);
        }
      }
    }
    bench.renderer.render(bench.scene,bench.camera);
  }
  function closeView(){
    const at=(id,h,r=.25,polar=1.13)=>{
      const p=items[id].body.translation();
      return [p.x,p.y+h,p.z,r,polar];
    };
    const views=q==='position-time'?[at('Cart',.079,.193),[0,.216,.47,.552,.409],[0,.18,-.047,.434,.246]]:
      q==='speed-gates'?[at('Gate0',.217,.239),at('Gate1',.217,.239),[.36,.337,-.879,.548,.49]]:
      q==='compare'?[at('Barrier',.235,.384,.849),[0,.149,.516,.813,.367],at('CartB',.079,.21)]:
      [[-.907,.31,-.202,.406,.246],at('Line',.126,.328,.94),[.5,.213,.452,.562,.42]];
    const i=view++%3;
    const [x,y,z,distanceRatio,polar]=views[i];
    const rig=bench.cameraRig;
    rig.setView({azimuth:.08,polar,distanceRatio,targetWorld:{x,y,z}});
    const id=q==='position-time'&&i===0?'Cart':q==='compare'&&i===2?'CartB':null;
    tracking=id?{id,p:meshes[id].position.clone(),pan:rig.state.panOffset.clone()}:null;
  }
  function active(){return drag || moving(benchPhysics.world) || apparatus.busy();}
  const command=fn=>(...args)=>{unbind.cancel();nextBoard=nextReading=0;return fn(...args);};
  function reset(keep=false){
    unbind.cancel();delete canvas.dataset.pickedItem;
    drag=null;bench.showHand(null);bench.setHighlights(highlights,null);
    tracking=null;view=acc=nextBoard=nextReading=0;
    previous=lastReading=lastHint=undefined;
    bench.cameraRig.reset();
    if(keep)apparatus.newTrial();else apparatus.reset();
  }
  return experimentLoop(bench,animate,active,()=>{previous=undefined;},{
    adjustSpeed:apparatus.adjustSpeed,chooseHeight:command(apparatus.chooseHeight),launchBrake:command(apparatus.launchBrake),
    pushCart:command(apparatus.pushCart),toggleSurface:command(apparatus.toggleSurface),get wet(){return apparatus.state.wet;},
    closeView:command(closeView),
    eyeLevel:command(()=>{tracking=null;view=0;bench.cameraRig.setView({azimuth:.03,polar:1.365,distanceRatio:.88,targetWorld:{x:0,y:.36,z:0}});}),
    resetCamera:command(()=>{tracking=null;view=0;bench.cameraRig.reset();}),
    newTrial:()=>reset(true),resetApparatus:()=>reset(),
    dispose(){unbind();ownedMeshes.forEach(m=>m.removeFromParent());
      resourceBag.dispose();benchPhysics.dispose();bench.dispose([model]);},
  });
}
export const mountG6MotionPosTime3D=(canvas,options)=>mount(canvas,'position-time',options);
export const mountG6MotionGates3D=(canvas,options)=>mount(canvas,'speed-gates',options);
export const mountG6MotionCompare3D=(canvas,options)=>mount(canvas,'compare',options);
export const mountG6MotionBraking3D=(canvas,options)=>mount(canvas,'braking',options);
