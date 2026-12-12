import { finishMagnetKit } from './g4MagnetKit.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { lessons, record, ironForce, compassTarget, needleTorque, defaultMagnetGripHeight } from '../physics/g4Term1AUnit3d.js';
import { createMatterWorkshop, drawBoard } from './matterUnit3dRuntime.js';
import { STEP, createPhysicsBenchWorld, syncMeshFromBody, bindSafePointerController } from './labPhysicsBench3d.js';

const vec = (x=0, y=0, z=0) => new THREE.Vector3(x,y,z);
const quat = body => new THREE.Quaternion().copy(body.rotation());
const position = body => vec().copy(body.translation());
const yaw = body => 2*Math.atan2(body.rotation().y, body.rotation().w);
const pointOn = (body, local) => local.clone().applyQuaternion(quat(body)).add(body.translation());
const localPoint = (body, point) => point.clone().sub(body.translation()).applyQuaternion(quat(body).invert());
const box = RAPIER.ColliderDesc.cuboid;
const floorY=.078;
const bounds = {xMin:-1.49, xMax:1.49, zMin:-.75, zMax:.75};
const latchNames = {Magnet:'자석', Plate:'철판', Wood:'나무', Rubber:'고무'};
const handle = vec(.73,.34,.067);
const ledge = vec(.70,.455,.108);
const ledgeHalf = vec(.096,.008,.078);

// Faceted round bodies have planar contacts even when two flat faces are stacked.
function roundPrism(halfHeight,radius) {
  const vertices=[];
  for (const y of [-halfHeight,halfHeight]) {
    for (let i=0;i<24;i++) {
      const theta=i*Math.PI/12;
      vertices.push(radius*Math.cos(theta),y,radius*Math.sin(theta));
    }
  }
  return RAPIER.ColliderDesc.convexHull(new Float32Array(vertices));
}

function setupIron({q, physics, items, add, bar, mark,hint}) {
  const sorting = q==='metal-sort';
  const magnet = bar('Magnet', sorting ? vec(-.69,.15,.46) : vec(0,.15,0));
  const clips = sorting ? ['Clip','Screw'] : Array.from({length:8}, (_,i)=>'Clip'+i);
  const others = ['Can','Button','Wood'];
  let basketFloor;
  if (sorting) {
    add('Clip',vec(-.87,.11,-.39),box(.077,.006,.039),.014);
    add('Screw',vec(-.51,.12,-.39),box(.076,.034,.034),.024);
    add('Can',vec(-.10,.18,-.32),roundPrism(.10,.08),.06);
    add('Button',vec(.24,.10,-.39),roundPrism(.014,.08),.02);
    add('Wood',vec(.57,.12,-.39),box(.095,.04,.055),.04);
    // A folded screen slides or lifts as a unit. Its field-transparent sheet
    // still blocks physical contact, even if the user leaves it in place.
    const paper=add('Paper',vec(-.4,.165,-.06),box(.775,.087,.0045),.27);
    paper.lockRotations(true,true);
    for(const side of [-1,1]) physics.world.createCollider(
      box(.0325,.013,.027).setTranslation(side*.71,-.074,0).setMass(.035),paper);
    basketFloor = physics.addStaticBox(1,.085,.31,.285,.015,.20);
    for (const sign of [-1,1]) {
      physics.addStaticBox(1+sign*.27,.145,.31,.0135,.06,.20);
      physics.addStaticBox(1,.145,.31+sign*.185,.27,.06,.013);
    }
  } else {
    clips.forEach((id,i)=>add(id,vec((i%4-1.5)*.35,.11,i<4?-.40:.38),box(.077,.006,.039),.014));
    for (const [i,x] of [-1,1].entries())
      add('Mark'+i,vec(x,.10,.36),roundPrism(.009,.072),.008);
  }

  const bonds = new Map();
  const carried = new Set();
  const placed = new Set();
  function detach(id) {
    placed.delete(id);
    if (bonds.has(id)) physics.world.removeImpulseJoint(bonds.get(id),true);
    bonds.delete(id);
  }
  function bond(id) {
    const {body}=items[id];
    const local=localPoint(magnet,position(body));
    const joint=RAPIER.JointData.fixed(local,quat(magnet).invert().multiply(quat(body)),vec(),new THREE.Quaternion());
    bonds.set(id,physics.world.createImpulseJoint(joint,magnet,body,true));
  }
  function step(held) {
    // A hand resists a sudden yaw when the pole brushes a second object.
    // Keep the bar free to turn under torque and restore free motion on release.
    if(sorting)magnet.setAngularDamping(held==='Magnet'?24:2.5);
    const tips = [-.20,.20].map(x=>pointOn(magnet,vec(x,0,0)));
    const occupiedEnds=new Set();
    for (const id of clips) {
      const {body,collider} = items[id], p = position(body);
      for (const tip of tips) {
        const force = vec().copy(ironForce(id,body.mass(),p,tip)).clampLength(0,body.mass()*65);
        if (sorting) force.multiplyScalar(1.6);
        body.addForce(force,true);
        magnet.addForceAtPoint(force.negate(),tip,true);
      }
      if (physics.hasContact(items.Magnet.collider,collider)) {
        // A piece already lying in the basket cannot be collected by touching it afterwards.
        if (sorting && held==='Magnet' && p.y>.205 && !carried.has(id)) {
          carried.add(id);
          hint((id==='Clip'?'클립이':'나사가')+' 자석에 붙었어요. 바구니로 옮겨 내려놓으세요.');
        }
        const x=localPoint(magnet,p).x;
        if (Math.abs(x)>.12) occupiedEnds.add(Math.sign(x));
      }
      if (sorting && held!==id && carried.has(id) && Math.abs(p.x-1)<.255 && Math.abs(p.z-.31)<.17 &&
          physics.isSupportedOn(items[id],basketFloor))
        mark(id,'자석에 붙은 뒤 바구니에 담겼어요');
    }
    if (sorting) {
      for (const id of others) if ((held==='Magnet' || held===id) &&
          tips.some(t=>t.distanceTo(items[id].body.translation())<.19)) mark(id,'자석에 붙지 않아요');
      return;
    }
    for (const id of placed) {
      const {body,collider} = items[id];
      if (bonds.has(id) || !physics.hasContact(items.Magnet.collider,collider)) continue;
      // Preserve both world poses at the actual contact location.
      bond(id);
      if(Math.abs(localPoint(magnet,position(body)).x)<=.12)
        hint('가운데에 붙었어요. 스티커를 떼어서 클립이 모인 끝에 붙여 보세요.');
    }
    const markedEnds=new Set();
    for (const id of bonds.keys()) {
      const x=localPoint(magnet,position(items[id].body)).x;
      if (Math.abs(x)>.12 && occupiedEnds.has(Math.sign(x)))
        markedEnds.add(x<0?'left':'right');
    }
    for (const end of markedEnds)
      mark(end,'클립이 모인 끝에 스티커를 붙였어요',markedEnds.size===2);
  }
  // Only real contacts at a pole and attached stickers share the hand's
  // displacement. Loose samples remain subject to the magnetic field alone.
  function passengers(id){
    if(id!=='Magnet')return [];
    const near=clips.filter(key=>physics.hasContact(items.Magnet.collider,items[key].collider) &&
      Math.abs(localPoint(magnet,position(items[key].body)).x)>.115);
    return [...near,...bonds.keys()].map(key=>items[key].body);
  }
  return {step, passengers, grab:detach, release(id,cancelled){if (!cancelled && id.startsWith('Mark')) placed.add(id);},
    snapshot(){return {carried:[...carried],placed:[...placed],bonds:[...bonds.keys()]};},
    restore(data){
      for(const id of clips) if(sorting && Array.isArray(data.carried) && data.carried.includes(id)) carried.add(id);
      if(!sorting) for(const id of ['Mark0','Mark1']) {
        if(Array.isArray(data.placed) && data.placed.includes(id)) placed.add(id);
        if(placed.has(id) && Array.isArray(data.bonds) && data.bonds.includes(id) &&
          position(items[id].body).distanceTo(position(magnet))<.34) bond(id);
      }
    },
    reset(){for (const id of [...bonds.keys()]) detach(id); placed.clear(); carried.clear();}};
}

function bearingDegrees(angle) {
  return (Math.round(-angle*180/Math.PI)%360+360)%360;
}

function setupCompass({physics,items,add,bar,mark}) {
  const a = bar('BarA',vec(-.86,.15,.22)), b = bar('BarB',vec(.86,.15,.22));
  const dial = add('Compass',vec(0,.10,-.25),roundPrism(.023,.24),.22);
  dial.setEnabledRotations(false,true,false,true);
  physics.world.createCollider(roundPrism(.0195,.218)
    .setTranslation(0,.042,0).setMass(.02),dial);
  items.Compass.collider.setFriction(.045);
  items.Compass.collider.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
  let angle=0, speed=0, turn=null;
  function step() {
    if (turn) {
      const error=turn.goal-yaw(turn.body);
      const remaining=Math.atan2(Math.sin(error),Math.cos(error));
      const torque=THREE.MathUtils.clamp(.40*remaining-.045*turn.body.angvel().y,-.65,.65);
      turn.body.addTorque(vec(0,torque,0),true);
      turn.time+=STEP;
      if (turn.time>1.4 || (Math.abs(remaining)<.02 && Math.abs(turn.body.angvel().y)<.1)) turn=null;
    }
    const radial = position(a).sub(b.translation()), net=vec();
    for (const sa of [-1,1]) for (const sb of [-1,1]) {
      const pa=pointOn(a,vec(sa*.20,0,0)), pb=pointOn(b,vec(sb*.20,0,0));
      const delta=pa.clone().sub(pb);
      const force=delta.multiplyScalar(.021*sa*sb/(delta.lengthSq()+.05**2)**1.5);
      net.add(force);
      a.addForceAtPoint(force,pa,true);
      b.addForceAtPoint(force.negate(),pb,true);
    }
    const distance=radial.length();
    const facing=distance>0 && [a,b].every(body=>
      Math.abs(vec(1,0,0).applyQuaternion(quat(body)).dot(radial))>.80*distance);
    if (facing && distance<.80 && Math.abs(net.dot(radial))>.015)
      mark(net.dot(radial)>0?'repel':'attract','중심 간격 약 '+Math.round(distance*100)+' cm (모형)');
    const probe=pointOn(dial,vec(0,.044,0));
    const bars=[a,b].map(body=>({...body.translation(),angle:yaw(body)}));
    const target=compassTarget(probe,bars);
    speed+=needleTorque(angle,target,speed)*STEP;
    angle+=speed*STEP;
    if (Math.abs(Math.sin(angle/2))>.18 && bars.some(p=>probe.distanceTo(p)<.65))
      mark('turn','북쪽 기준 '+bearingDegrees(angle)+'°');
  }
  function rotateBy(id,radians) {
    const body=items[id]?.body;
    if (!body || !Number.isFinite(radians)) return;
    const origin=turn?.body===body ? turn.goal : yaw(body);
    turn={body,goal:origin+radians,time:0};
  }
  return {step, rotateBy, get needle(){return angle-yaw(dial);}, get bearing(){return angle;},
    action(id,selected){
      if (id!=='rotate') return;
      const body=items[selected].body;
      turn={body,goal:yaw(body)+(body===dial?Math.PI/4:Math.PI),time:0};
    },
    snapshot(){return {angle,speed};},
    restore(data){if(Number.isFinite(data.angle) && Number.isFinite(data.speed)) {angle=data.angle;speed=data.speed;}},
    reset(){angle=speed=0;turn=null;}};
}

function setupLatch({physics,add,items,mark,hint}) {
  const {world}=physics;
  const pivot=vec(-.52,.09,-.22);
  const frame=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(pivot.x,pivot.y,pivot.z));
  // Exclude the hinge seam from panel contacts. Other objects still collide with the jamb.
  world.createCollider(box(.0325,.37,.045).setTranslation(-.55-pivot.x,.45-pivot.y,0),frame);
  physics.addStaticBox(.35,.45,-.22,.0325,.37,.045);
  physics.addStaticBox(-.10,.82,-.22,.48,.0325,.045);
  // Keep the strike hardware outside the swinging panel's outer corner.
  physics.addStaticBox(.35,.43,-.154,.0325,.08,.0125);
  physics.addStaticBox(.35,.55,-.154,.0325,.035,.0125);
  // Clear the strike throughout the swing and pass above loose samples on the bench.
  const door=add('Door',pivot,box(.38,.30,.024).setTranslation(.43,.37,0),.48);
  door.setAngularDamping(1.5);
  world.createCollider(RAPIER.ColliderDesc.ball(.045).setTranslation(handle.x,handle.y,handle.z).setMass(.02),door);
  const shelf=world.createCollider(box(ledgeHalf.x,ledgeHalf.y,ledgeHalf.z)
    .setTranslation(ledge.x,ledge.y,ledge.z).setMass(.03).setFriction(.85),door);
  const hinge=world.createImpulseJoint(RAPIER.JointData.revolute(vec(),vec(),vec(0,1,0)),frame,door,true);
  hinge.setContactsEnabled(false);
  hinge.setLimits(-1.52,0);
  for (const [i,id] of Object.keys(latchNames).entries())
    add(id,vec((i-1.5)*.54,.12,.45),box(.095,.0325,.065),.055);
  let windLevel=0, dwell=0, dwellingOn=null, proven=null, pullingLatch=false,opened=false;
  // The fan is bolted behind the door. Keep loose samples out of its cage.
  physics.addStaticBox(-1,.10,-.44,.20,.022,.215);
  physics.addStaticBox(-1,.406,-.53,.246,.246,.059,new THREE.Quaternion().setFromAxisAngle(vec(0,1,0),.86));
  function setWind(level) {
    if(!Number.isFinite(level)) return;
    windLevel=THREE.MathUtils.clamp(level,0,1);
    dwell=0;
    hint(!windLevel?'선풍기를 껐어요. 손잡이를 잡고 문을 닫아 보세요.':
      windLevel<.75?'약한 바람이에요. 잠금 시험은 풍량을 75% 이상으로 올려 주세요.':
      '바람을 세게 틀었어요. 문이 견디는지 살펴보세요.');
  }
  function step(held,target) {
    const grip=pointOn(door,handle);
    if (held==='Handle') {
      const force=target.clone().sub(grip).multiplyScalar(38).clampLength(0,11);
      door.addForceAtPoint(force,grip,true);
    }
    // Pressure acts on the projected face; pulling the handle can also close it.
    if (windLevel) door.addForceAtPoint(vec(0,0,.72*windLevel**2*Math.cos(yaw(door))**2),pointOn(door,vec(.42,.34,0)),true);
    let engaged=null;
    for (const id of ['Magnet','Plate']) {
      const {body}=items[id], p=position(body);
      // Distributed keeper field. The material transmits its closing force to the panel by contact.
      const dx=Math.max(0,Math.abs(p.x-.34)-.13);
      const dy=Math.max(0,Math.abs(p.y-.55)-.05);
      const gap=p.z+.22;
      const strength=.0272/(dx*dx+dy*dy+gap*gap+.032**2)**1.5;
      body.addForce(vec(0,0,-gap*strength),true);
      const local=localPoint(door,p);
      if (Math.abs(local.x-ledge.x)<.12 && Math.abs(local.y-ledge.y-.04)<.025 &&
          Math.abs(local.z-ledge.z)<.055 && held!==id &&
          physics.hasContact(shelf,items[id].collider)) engaged=id;
    }
    if (proven!==engaged) proven=null;
    if (engaged!==dwellingOn) dwell=0;
    dwellingOn=engaged;
    dwell=windLevel>=.75 && engaged && !held && -yaw(door)<.035 ? dwell+STEP : 0;
    if(windLevel && -yaw(door)>.18 && !held && !engaged && !opened)
      hint('문이 열렸어요. 바람을 끄고 문을 닫은 뒤 다른 재료를 올려 보세요.');
    if (dwell>.5) {proven=engaged;mark('wind',latchNames[engaged]+' · 바람에 닫혀 있어요');}
    if (held==='Handle' && pullingLatch && -yaw(door)>.18) {
      opened=true;
      mark('pull','손잡이를 당겨 문을 열었어요');
    }
  }
  return {step,hinge, grab(id){pullingLatch=id==='Handle' && Boolean(proven);},
    get windLevel(){return windLevel;},get wind(){return windLevel>0;}, setWind,
    action(id){if(id==='wind') setWind(windLevel?0:1);},
    snapshot(){return {windLevel,proven,opened};},
    restore(data){
      if(Number.isFinite(data.windLevel)) windLevel=THREE.MathUtils.clamp(data.windLevel,0,1);
      if(['Plate','Magnet'].includes(data.proven)) proven=data.proven;
      opened=data.opened===true;
    },
    reset(){opened=false;windLevel=0;dwell=0;dwellingOn=null;proven=null;pullingLatch=false;}};
}

// Compute the centre's allowed range from the complete rotating body. A target
// behind the rail would otherwise keep pushing into it and brake sideways drags.
function gripHull(body){
  const points=[];
  for(let i=0;i<body.numColliders();i++){
    const collider=body.collider(i),shape=collider.shape;
    const rotation=collider.rotationWrtParent(),origin=collider.translationWrtParent();
    const add=p=>points.push(p.applyQuaternion(rotation).add(origin));
    if(shape.halfExtents){
      const {x,y,z}=shape.halfExtents;
      for(const a of [-x,x])for(const b of [-y,y])for(const c of [-z,z])add(vec(a,b,c));
    }else if(shape.vertices){
      for(let j=0;j<shape.vertices.length;j+=3)add(vec().fromArray(shape.vertices,j));
    }
  }
  return points;
}

function constrainGrip(item,target){
  item.hull??=gripHull(item.body);
  const rotation=quat(item.body),extent=new THREE.Box3(),p=vec();
  for(const local of item.hull)extent.expandByPoint(p.copy(local).applyQuaternion(rotation));
  if(extent.isEmpty())return;
  const skin=.003;
  item.bottom=-extent.min.y;
  target.x=THREE.MathUtils.clamp(target.x,bounds.xMin-extent.min.x+skin,bounds.xMax-extent.max.x-skin);
  target.z=THREE.MathUtils.clamp(target.z,bounds.zMin-extent.min.z+skin,bounds.zMax-extent.max.z-skin);
}

// Consume the free portion of a drag before the solver step. Sweep every
// collider (including the paper's feet and the compass lid) along the path.
// Leave the last few millimetres, and any pushing, to dynamic contacts.
// This avoids injecting a large artificial velocity when a pointer jumps.
function sweepGrip({world,floor},item,goal,passengers){
  const {body}=item;
  const delta=goal.clone().sub(body.translation());
  // Don't let a low grip force the horizontal sweep through the tabletop.
  // The solver still handles the downward pressure and friction at contact.
  if(item.bottom!==undefined){
    const clearance=body.translation().y-item.bottom-floorY;
    // Float32 contacts can report a few nanometres of downward travel.
    // Keep the sweep horizontal at rest. The normal solver still runs below.
    const lowest=clearance<.001?0:.001-clearance;
    delta.y=Math.max(delta.y,lowest);
  }
  const length=delta.length();
  if(length<.008)return;
  const group=[body,...(passengers?.()??[])];
  const moving=new Set(group.map(b=>b.handle));
  const still={x:0,y:0,z:0};
  let fraction=1;
  world.propagateModifiedBodyPositionsToColliders();
  world.forEachCollider(other=>{
    if(!fraction || moving.has(other.parent()?.handle))return;
    // A horizontal or rising sweep cannot cross the tabletop. Still sweep
    // all walls, tools, rails and the basket even at the lowest setting.
    if(other.handle===floor.handle && delta.y>=0)return;
    for(const part of group){
      for(let i=0;i<part.numColliders();i++){
        const hit=part.collider(i).castCollider(delta,other,still,0,fraction,false);
        if(hit)fraction=Math.min(fraction,hit.time_of_impact);
      }
    }
  });
  const travel=fraction-.004/length;
  if(!(travel>0))return;
  delta.multiplyScalar(travel);
  for(const part of group)part.setTranslation(position(part).add(delta),true);
}

export async function createMagnetsApparatus(q,options={}) {
  const setup={'metal-sort':setupIron,'pole-inspection':setupIron,'compass-bench':setupCompass,'magnetic-latch':setupLatch}[q];
  if (!setup) throw new RangeError('Unknown magnet quest '+q);
  const physics=await createPhysicsBenchWorld({bounds,floorY,railHeight:1.4});
  const items={};
  let held=null,target=null,selected=null,saved,gripHeight;
  const baseGripHeight=defaultMagnetGripHeight(q);
  const clampGripHeight=y=>Math.max(.10,Math.min(.90,y));
  let previousGrab=null,settle=0,lastHint='';
  let gripInstruction=false;
  function holdHint(text){hint(text,true);}
  function hint(text,temporary=false) {
    gripInstruction=temporary;
    if(text===lastHint) return;
    lastHint=text;
    options.onHint?.(text);
  }
  // A snapshot contains only plain data. Never restore the pointer constraint.
  function snapshot() {
    const poses={};
    for (const [id,{body}] of Object.entries(items)) {
      poses[id]=[...position(body).toArray(),...quat(body).toArray()];
    }
    return {quest:q,poses,experiment:sim.snapshot()};
  }
  function restore(state) {
    const valid=state?.quest===q && Object.keys(items).every(id=>{
      const pose=state.poses?.[id];
      return Array.isArray(pose) && pose.length===7 && pose.every(Number.isFinite) &&
        Math.abs(pose[0])<=1.54 && pose[1]>0 && pose[1]<1.5 && Math.abs(pose[2])<.82 &&
        Math.abs(Math.hypot(...pose.slice(3))-1)<.001;
    });
    sim.reset();
    for (const [id,{body,home}] of Object.entries(items)) {
      const pose=valid?state.poses[id]:null;
      body.setTranslation(pose?vec().fromArray(pose):home,true);
      body.setRotation(pose?new THREE.Quaternion().fromArray(pose,3):new THREE.Quaternion(),true);
      body.setLinvel(vec(),true);body.setAngvel(vec(),true);
      body.resetForces(true);body.resetTorques(true);
    }
    if(valid) sim.restore(state.experiment??{});
    return valid;
  }
  function publish() {
    options.onChange?.({...saved,gripHeight,magnetKit:snapshot()});
  }
  function add(id,home,shape,mass) {
    const item=physics.addDynamicBody({...home,shape,mass,friction:.24,restitution:0,angularDamping:2.5});
    items[id]={...item,home};
    return item.body;
  }
  function bar(id,home) {
    const body=add(id,home,box(.22,.04,.055),.22);
    body.setEnabledRotations(false,true,false,true);
    items[id].collider.setFriction(.045);
    items[id].collider.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
    return body;
  }
  function mark(key,value,canFinish=true) {
    if (saved.entries[key]) return;
    const next=record(q,{entries:{...saved.entries,[key]:value}});
    if (next.ready && !canFinish) return;
    saved=next;
    hint(next.ready?'모든 관찰을 마쳤어요. 결과를 비교하고 까닭을 적어 보세요.':
      lessons[q][2][key]+' · '+value);
    publish();
  }
  const sim=setup({q,physics,items,add,bar,mark,hint});
  let pendingMove=false;
  function release(cancelled=false) {
    if (!held) return;
    if (held!=='Handle' && held!=='FanSwitch') {
      const body=items[held].body;
      // A fast drag can end between two animation frames.
      if(!cancelled && pendingMove)sweepGrip(physics,items[held],target,()=>sim.passengers?.(held));
      physics.pullBodyToward(body,null);
      body.setLinvel(vec(),true);
    }
    pendingMove=false;
    sim.release?.(held,cancelled);
    held=target=null;
    if(cancelled && previousGrab) {
      restore(previousGrab.kit);
      saved=previousGrab.saved;
      selected=previousGrab.selected;
      hint('잡기 전 위치로 되돌렸어요. 다시 잡아 보세요.');
    } else if (gripInstruction) {
      // Observation and success messages supersede grip instructions.
      hint(saved.ready?'모든 관찰을 마쳤어요. 결과를 비교하고 까닭을 적어 보세요.':
        '물체를 놓았어요. '+lessons[q][1]);
    }
    previousGrab=null;
    settle=150;
    publish();
  }
  function grab(id) {
    release();
    if(id==='FanSwitch' && items.Door) target=vec(-1,.14,-.31);
    else if (id==='Handle' && items.Door) target=pointOn(items.Door.body,handle);
    else if (items[id] && id!=='Door') target=position(items[id].body);
    else return;
    previousGrab={kit:snapshot(),saved,selected};
    held=selected=id;sim.grab?.(id);
    if(id==='FanSwitch') hint('빨간 다이얼을 누르면 켜거나 꺼요. 좌우로 끌어 풍량을 조절하세요.');
    else if(id==='Paper') holdHint('종이를 들어 뒤로 옮겨 보세요. 종이를 사이에 두고도 자석의 힘이 닿아요.');
    else if(id==='Handle') hint('손잡이를 앞으로 당겨 열거나, 뒤로 밀어 닫아 보세요.');
    else if(q==='compass-bench') holdHint('Shift를 누르고 좌우로 끌면 돌아가요. 터치 화면에서는 두 번째 손가락으로 돌려요.');
    else if(q==='magnetic-latch') holdHint('높이를 60 cm 정도로 올려 손잡이 위 금속 받침에 재료를 놓으세요.');
    else holdHint('잡은 채 휠이나 두 번째 손가락으로 높이를 바꿔요. 손을 떼면 물체가 떨어져요.');
    return target.clone();
  }
  function grabAtGripHeight(id) {
    const p=grab(id);
    if (p && id!=='Handle') move(vec(p.x,gripHeight,p.z));
    return p;
  }
  function setHeight(y) {
    if (!Number.isFinite(y)) return;
    gripHeight=clampGripHeight(y);
    if (target && held!=='Handle' && held!=='FanSwitch') move({...target,y:gripHeight});
    publish();
  }
  function move(p) {
    if (!held || ![p?.x,p?.y,p?.z].every(Number.isFinite)) return;
    target=physics.clampToBounds(p,.02);
    if(items[held])constrainGrip(items[held],target);
    target.y=Math.min(.95,target.y);
    pendingMove=true;
  }
  function step() {
    physics.stepFixed(STEP,()=>{
      sim.step(held,target);
      if (held && held!=='Handle' && held!=='FanSwitch') {
        const body=items[held].body;
        sweepGrip(physics,items[held],target,()=>sim.passengers?.(held));
        physics.pullBodyToward(body,target,{gain:1/STEP,maxSpeed:2.6});
      }
      pendingMove=false;
    });
    // Save placements again after falling, the fan swing and the needle settle.
    if(!held && settle>0 && [130,90,0].includes(--settle)) publish();
  }
  function reset(initial) {
    if(held && held!=='Handle' && held!=='FanSwitch') physics.pullBodyToward(items[held].body,null);
    pendingMove=false;
    previousGrab=held=target=null;
    settle=0;
    gripHeight=Number.isFinite(initial?.gripHeight) ? clampGripHeight(initial.gripHeight) : baseGripHeight;
    selected=items.BarA?'BarA':null;
    const restored=restore(initial?.magnetKit);
    saved=record(q,initial);
    hint(!restored && Object.keys(saved.entries).length
      ? '이전 관찰 기록을 남기고 도구는 처음 위치에 놓았어요.' : lessons[q][1]);
    publish();
  }
  reset(options.initialValue);
  return {physics,items,step,hint,holdHint,grab,grabAtGripHeight,setHeight,move,release,reset,hinge:sim.hinge,
    lift(amount){if (target && held!=='Handle' && held!=='FanSwitch' && Number.isFinite(amount))
      move({...target,y:Math.min(.90,Math.max(.10,target.y+amount))});},
    action(id){sim.action?.(id,selected);settle=150;publish();},
    setWind(level){sim.setWind?.(level);settle=150;publish();},
    rotateHeld(radians){if (held) sim.rotateBy?.(held,radians);},
    get state(){return {saved,held,needle:sim.needle,bearing:sim.bearing,wind:sim.wind,windLevel:sim.windLevel,target:target?.clone()??null};},
    dispose:physics.dispose};
}

async function mount(canvas,q,options={}) {
  const model=(await new GLTFLoader().loadAsync('/models/g4-mag-'+q+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(vec(-1.55,.025,-1.08),vec(1.55,1.10,.85)),
    {direction:q==='magnetic-latch'?vec(.6,4.4,7.4):vec(.2,7.6,6.8),padding:1.055,minZoom:.29,maxPolar:1.565});
  bench.scene.add(model);
  finishMagnetKit(model,bench,q,{ledge,ledgeHalf});
  const app=await createMagnetsApparatus(q,options);
  const node=id=>model.getObjectByName(id);
  const targets=[], highlights={}, meshes={};
  const [title,guide,labels]=lessons[q];
  const board=bench.createWallBoard(0,.87,-1.04,2.54,.42);
  const plaque=(label,x,z,w=.32)=>bench.createPlaque(label,'#224758',x,.082,z,w,.102,-Math.PI/2,51);
  if (q==='metal-sort') {
    plaque('철 부품',1,.62);
    for (const [id,label] of [['Clip','클립'],['Screw','나사'],['Can','알루미늄'],['Button','단추'],['Wood','나무']])
      plaque(label,app.items[id].home.x,-.65,id==='Can'?.35:.30);
  }
  if (q==='magnetic-latch') {
    bench.preparePart(node('FanSwitch'),'FanSwitch',targets,highlights);
    for (const [id,label] of Object.entries(latchNames)) plaque(label,node(id).position.x,.65);
    plaque('풍량 조절',-1,-.11,.41);
  }
  for (const id of Object.keys(app.items)) {
    meshes[id]=node(id);
    const part=id==='Door'?'Handle':id;
    bench.preparePart(node(part),part,targets,highlights);
    if(part.startsWith('Clip')) bench.addGrabHitbox(node(part),.153,.018,.077,part,targets);
    if(part==='Handle') bench.addGrabHitbox(node(part),.114,.106,.106,part,targets);
  }
  const plane=new THREE.Plane(vec(0,1,0)),hit=vec(),offset=vec();
  let drag=null,frame,previous,acc=0;
  let switchDrag=null,secondTouch=null;
  let liftMode=false,vertical=null,carrying=false,lastGrip;
  const turnRay=new THREE.Raycaster();
  const canLift=()=>!!drag && drag!=='Handle';
  const heightPerPixel=()=>.8/Math.max(120,Math.min(255,canvas.clientHeight*.53));
  function showGrip(){
    const held=canLift();
    const cm=held?Math.round(100*app.items[drag].body.translation().y):null;
    const goal=held?Math.round(100*app.state.target.y):null;
    if(lastGrip && lastGrip.cm===cm && lastGrip.goal===goal &&
       lastGrip.lift===liftMode && lastGrip.carrying===carrying && lastGrip.held===held)return;
    lastGrip={lift:liftMode,held,carrying,cm,goal};
    options.onGrip?.(lastGrip);
  }
  function clearGrip(){
    secondTouch=drag=vertical=switchDrag=null;
    carrying=false;
    delete canvas.dataset.pickedItem;
    delete canvas.dataset.apparatusHeld;
    delete canvas.dataset.apparatusTwist;
    bench.showHand(null);
    showGrip();
  }
  const fingers=new AbortController();
  canvas.addEventListener('pointerdown',event=>{
    if(!canLift() || secondTouch || event.pointerType!=='touch' || event.isPrimary) return;
    secondTouch={id:event.pointerId,x:event.clientX,y:event.clientY};
    try {canvas.setPointerCapture(event.pointerId);} catch {secondTouch=null;}
  },{capture:true,signal:fingers.signal});
  canvas.addEventListener('pointermove',event=>{
    if(!drag || event.pointerId!==secondTouch?.id) return;
    const dx=event.clientX-secondTouch.x,dy=event.clientY-secondTouch.y;
    if(q==='compass-bench') app.rotateHeld(dx*.012);
    app.lift(-dy*heightPerPixel());
    secondTouch.x=event.clientX;secondTouch.y=event.clientY;
  },{signal:fingers.signal});
  for(const type of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(type,event=>{
    if(event.pointerId===secondTouch?.id) secondTouch=null;
  },{signal:fingers.signal});
  const unbind=bindSafePointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown({part,point},ray,event) {
      canvas.focus({preventScroll:true});
      if(part==='FanSwitch') {
        app.grab('FanSwitch');
        switchDrag={x:event.clientX,level:app.state.windLevel,moved:false};
        canvas.dataset.pickedItem=part;
        return;
      }
      const p=app.grabAtGripHeight(part);
      offset.copy(p).sub(point);drag=part;
      canvas.dataset.pickedItem=part;
      if(canLift()){
        // Reserve the second finger for this grip. Background touches still pinch.
        canvas.dataset.apparatusTwist='';
        canvas.dataset.apparatusHeld='';
        if(liftMode){
          vertical={x:event.clientX,y:event.clientY,travel:0};
          app.holdHint('위로 끌어 올리고 옆으로 꺾어 옮겨요. 손을 떼면 내려놓아요.');
        }
        showGrip();
      }
    },
    onItemMove(ray,event,dx) {
      if(switchDrag) {
        const distance=event.clientX-switchDrag.x;
        if(Math.abs(distance)>3) switchDrag.moved=true;
        if(switchDrag.moved) app.setWind(switchDrag.level+distance/88);
        return;
      }
      if (q==='compass-bench' && event.shiftKey) {app.rotateHeld(dx*.012);return;}
      if (!drag) return;
      if(vertical){
        const dy=event.clientY-vertical.y;
        const distance=Math.abs(event.clientX-vertical.x);
        // Ignore sideways drift until a deliberate turn after the vertical stroke.
        if(vertical.travel<8 || distance<Math.max(16,canvas.clientWidth*.035) || Math.abs(dy)>Math.abs(dx)){
          app.lift(-dy*heightPerPixel());
          vertical.travel+=Math.abs(dy);
          vertical.y=event.clientY;
          if(Math.abs(dy)>Math.abs(dx))vertical.x=event.clientX;
          return;
        }
        // Re-anchor on the plane at the new height so the turn cannot teleport the tool.
        const target=app.state.target;
        plane.constant=offset.y-target.y;
        const rect=canvas.getBoundingClientRect();
        turnRay.setFromCamera({x:2*(vertical.x-rect.left)/rect.width-1,
          y:1-2*(vertical.y-rect.top)/rect.height},bench.cameraRig.camera);
        if(!turnRay.ray.intersectPlane(plane,hit))return;
        offset.copy(target).sub(hit);
        vertical=null;carrying=true;
        app.holdHint('높이를 유지한 채 움직여요. 원하는 곳에서 손을 떼세요.');
        showGrip();
      }
      const height=app.state.target.y;
      // Keep the picked surface under the cursor even after Q/E changes height.
      plane.constant=offset.y-height;
      if (!ray.ray.intersectPlane(plane,hit)) return;
      hit.add(offset);hit.y=height;app.move(hit);
    },
    wheelLifts:canLift,
    onTilt(direction){app.lift(-direction*.06);},
    onItemUp(cancelled){
      if(switchDrag) {
        if(!cancelled && !switchDrag.moved) app.action('wind');
        switchDrag=null;
      }
      app.release(cancelled);
      clearGrip();
    }
  });
  const fan=q==='magnetic-latch' ? node('Fan') : null;
  const fanHome=fan?.rotation.z;
  const arrows=q==='compass-bench'?new THREE.InstancedMesh(new THREE.ConeGeometry(.017,.068,5),
    new THREE.MeshBasicMaterial({color:0xffdf68,transparent:true,opacity:.86}),55):null;
  if(arrows){arrows.frustumCulled=false;model.add(arrows);}
  const pointer=new THREE.Object3D();
  let nextField=0;
  function magneticView(now){
    if(now<nextField)return;
    nextField=now+80;
    const bars=['BarA','BarB'].map(id=>{
      const body=app.items[id].body;
      return {...body.translation(),angle:yaw(body)};
    });
    for(let i=0;i<55;i++){
      const p={x:(i%11-5)*.244,y:.091,z:(Math.floor(i/11)-2)*.231};
      const angle=compassTarget(p,bars);
      pointer.position.copy(p);
      pointer.rotation.set(-Math.PI/2,angle,0,'YXZ');
      pointer.updateMatrix();arrows.setMatrixAt(i,pointer.matrix);
    }
    arrows.instanceMatrix.needsUpdate=true;
  }
  function animate(now) {
    acc=Math.min(8*STEP,acc+(now-(previous??now))/1000);previous=now;
    while (acc+1e-12>=STEP) {
      app.step();acc-=STEP;
      if(fan) fan.rotation.z-=STEP*14*app.state.windLevel;
    }
    for (const [id,mesh] of Object.entries(meshes)) syncMeshFromBody(mesh,app.items[id].body);
    const {needle,bearing,wind,windLevel,saved,target}=app.state;
    if (needle!==undefined) node('Needle').rotation.y=needle;
    if(arrows)magneticView(now);
    if(fan) node('FanSwitch').rotation.y=1.2-2.4*windLevel;
    if(drag)showGrip();
    bench.scene.userData.dragTarget=target;
    // Show the hand at the actual grip, even against an obstacle or a hinge.
    if (target) {
      const grip=drag==='Handle'?pointOn(app.items.Door.body,handle):
        switchDrag?node('FanSwitch').getWorldPosition(hit):meshes[drag].position;
      bench.showHand({x:grip.x+.05,y:grip.y+.12,z:grip.z+.06,pose:'grab'});
    }
    const detail=needle!==undefined?'북쪽 기준 자침 방향 '+bearingDegrees(bearing)+'°':
      fan?(wind?'풍량 '+Math.round(100*windLevel)+'% · 75% 이상에서 잠금 시험':'빨간 다이얼을 누르거나 좌우로 끌어 보세요'):
      q==='metal-sort'?'종이를 뒤로 옮겨 물체를 시험해요':'클립이 많이 모이는 곳에 스티커를 붙여요';
    if(arrows||fan)options.onLiveReading?.((arrows?'모형 · 노란 화살표는 자침의 N극이 향할 방향 · ':'')+detail);
    const reading=drag && drag!=='Handle' && target ?
      '잡는 높이 '+Math.round(meshes[drag].position.y*100)+' cm (모형)':'관찰 기록 '+Object.keys(saved.entries).length+' / '+Object.keys(labels).length;
    const lines=[detail,reading];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    bench.renderer.render(bench.scene,bench.camera);
    frame=requestAnimationFrame(animate);
  }
  frame=requestAnimationFrame(animate);
  return {action:app.action,setHeight:app.setHeight,
    setLiftMode(enabled){
      if(drag||switchDrag)return;
      liftMode=enabled;showGrip();
      app.hint(liftMode?'물체를 잡고 위로 끌어 보세요. 옆으로 꺾으면 옮길 수 있어요.':guide);
    },
    resetCamera:bench.cameraRig.reset,
    eyeLevel(){bench.cameraRig.setView({azimuth:.08,polar:1.49,distanceRatio:.85,targetWorld:{x:0,y:.34,z:0}});},
    resetApparatus(){unbind.cancel();liftMode=false;app.reset();clearGrip();if(fan) fan.rotation.z=fanHome;app.hint(guide);},
    dispose(){cancelAnimationFrame(frame);fingers.abort();unbind();app.dispose();bench.dispose([model]);}};
}

export const mountG4MagMetalSort3D=(canvas,options)=>mount(canvas,'metal-sort',options);
export const mountG4MagPoleInspection3D=(canvas,options)=>mount(canvas,'pole-inspection',options);
export const mountG4MagCompassBench3D=(canvas,options)=>mount(canvas,'compass-bench',options);
export const mountG4MagLatch3D=(canvas,options)=>mount(canvas,'magnetic-latch',options);
