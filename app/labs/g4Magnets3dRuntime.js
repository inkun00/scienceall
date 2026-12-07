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

function setupIron({q, physics, items, add, bar, mark}) {
  const sorting = q==='metal-sort';
  const magnet = bar('Magnet', sorting ? vec(-.69,.15,.46) : vec(0,.15,0));
  const clips = sorting ? ['Clip','Screw'] : Array.from({length:8}, (_,i)=>'Clip'+i);
  const others = ['Can','Button','Wood'];
  let basketFloor;
  if (sorting) {
    add('Clip',vec(-.87,.11,-.26),box(.077,.006,.039),.014);
    add('Screw',vec(-.51,.12,-.28),box(.076,.034,.034),.024);
    add('Can',vec(-.10,.18,-.28),roundPrism(.10,.08),.06);
    add('Button',vec(.24,.10,-.28),roundPrism(.014,.08),.02);
    add('Wood',vec(.57,.12,-.28),box(.095,.04,.055),.04);
    physics.addStaticBox(-.40,.20,-.06,.775,.125,.0045);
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
  function step(held) {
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
        if (sorting && held==='Magnet' && p.y>.205) carried.add(id);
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
      const local = localPoint(magnet,position(body));
      const joint = RAPIER.JointData.fixed(local,quat(magnet).invert().multiply(quat(body)),vec(),new THREE.Quaternion());
      bonds.set(id,physics.world.createImpulseJoint(joint,magnet,body,true));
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
  return {step, grab:detach, release(id,cancelled){if (!cancelled && id.startsWith('Mark')) placed.add(id);},
    reset(){for (const id of [...bonds.keys()]) detach(id); placed.clear(); carried.clear();}};
}

function setupCompass({physics,items,add,bar,mark}) {
  const a = bar('BarA',vec(-.86,.15,.22)), b = bar('BarB',vec(.86,.15,.22));
  const dial = add('Compass',vec(0,.10,-.25),roundPrism(.023,.24),.22);
  dial.setEnabledRotations(false,true,false,true);
  physics.world.createCollider(roundPrism(.0095,.214)
    .setTranslation(0,.030,0).setMass(.02),dial);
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
      mark(net.dot(radial)>0?'repel':'attract',Math.round(distance*100)+' cm');
    const probe=pointOn(dial,vec(0,.064,0));
    const bars=[a,b].map(body=>({...body.translation(),angle:yaw(body)}));
    const target=compassTarget(probe,bars);
    speed+=needleTorque(angle,target,speed)*STEP;
    angle+=speed*STEP;
    if (Math.abs(Math.sin(angle/2))>.18 && bars.some(p=>probe.distanceTo(p)<.65))
      mark('turn',Math.round(-angle*180/Math.PI)+'°');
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
    reset(){angle=speed=0;turn=null;}};
}

function setupLatch({physics,add,items,mark}) {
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
  let wind=false, dwell=0, dwellingOn=null, proven=null, pullingLatch=false;
  function step(held,target) {
    const grip=pointOn(door,handle);
    if (held==='Handle') {
      const force=target.clone().sub(grip).multiplyScalar(38).clampLength(0,11);
      door.addForceAtPoint(force,grip,true);
    }
    // Pressure acts on the projected face; pulling the handle can also close it.
    if (wind) door.addForceAtPoint(vec(0,0,.72*Math.cos(yaw(door))**2),pointOn(door,vec(.42,.34,0)),true);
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
    dwell=wind && engaged && held!=='Handle' && -yaw(door)<.035 ? dwell+STEP : 0;
    if (dwell>.5) {proven=engaged;mark('wind',latchNames[engaged]+' · 바람에 닫혀 있어요');}
    if (held==='Handle' && pullingLatch && -yaw(door)>.18) mark('pull','손잡이를 당겨 문을 열었어요');
  }
  return {step,hinge, grab(id){pullingLatch=id==='Handle' && Boolean(proven);},
    get wind(){return wind;}, action(id){if(id==='wind') wind=!wind;},
    reset(){wind=false;dwell=0;dwellingOn=null;proven=null;pullingLatch=false;}};
}

export async function createMagnetsApparatus(q,options={}) {
  const setup={'metal-sort':setupIron,'pole-inspection':setupIron,'compass-bench':setupCompass,'magnetic-latch':setupLatch}[q];
  if (!setup) throw new RangeError('Unknown magnet quest '+q);
  const physics=await createPhysicsBenchWorld({bounds,floorY:.078,railHeight:.18});
  const items={};
  let held=null,target=null,selected=null,saved,gripHeight;
  const baseGripHeight=defaultMagnetGripHeight(q);
  const clampGripHeight=y=>Math.max(.10,Math.min(.90,y));
  function publish() { options.onChange?.({...saved,gripHeight}); }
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
    publish();
  }
  const sim=setup({q,physics,items,add,bar,mark});
  function release(cancelled=false) {
    if (!held) return;
    if (held!=='Handle') physics.pullBodyToward(items[held].body,null);
    sim.release?.(held,cancelled);
    held=target=null;
  }
  function grab(id) {
    release(true);
    if (id==='Handle' && items.Door) target=pointOn(items.Door.body,handle);
    else if (items[id] && id!=='Door') target=position(items[id].body);
    else return;
    held=selected=id;sim.grab?.(id);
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
    if (target && held!=='Handle') move({...target,y:gripHeight});
    publish();
  }
  function move(p) {
    if (!held) return;
    target=physics.clampToBounds(p,.02);
    target.y=Math.min(.95,target.y);
  }
  function step() {
    physics.stepFixed(STEP,()=>{
      if (held && held!=='Handle') {
        // Give loose iron time to accelerate with the lifting pole.
        const maxSpeed=q==='metal-sort' && held==='Magnet' ? .65 : 2.6;
        physics.pullBodyToward(items[held].body,target,{gain:16,maxSpeed});
      }
      sim.step(held,target);
    });
  }
  function reset(initial) {
    release(true);sim.reset();
    gripHeight=Number.isFinite(initial?.gripHeight) ? clampGripHeight(initial.gripHeight) : baseGripHeight;
    selected=items.BarA?'BarA':null;
    for (const {body,home} of Object.values(items)) {
      body.setTranslation(home,true);body.setRotation(new THREE.Quaternion(),true);
      body.setLinvel(vec(),true);body.setAngvel(vec(),true);
      body.resetForces(true);body.resetTorques(true);
    }
    saved=record(q,initial);publish();
  }
  reset(options.initialValue);
  return {physics,items,step,grab,grabAtGripHeight,setHeight,move,release,reset,hinge:sim.hinge,
    lift(amount){if (target && held!=='Handle') move(target.clone().add(vec(0,amount,0)));},
    action(id){sim.action?.(id,selected);},
    rotateHeld(radians){if (held) sim.rotateBy?.(held,radians);},
    get state(){return {saved,held,needle:sim.needle,bearing:sim.bearing,wind:sim.wind,target:target?.clone()};},
    dispose:physics.dispose};
}

async function mount(canvas,q,options={}) {
  const model=(await new GLTFLoader().loadAsync('/models/g4-mag-'+q+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(vec(-1.55,0,-1.42),vec(1.55,1.35,.88)),
    {direction:vec(.5,5.9,7.2),minZoom:.35,maxPolar:1.565});
  bench.scene.add(model);
  const app=await createMagnetsApparatus(q,options);
  const node=id=>model.getObjectByName(id);
  const targets=[], highlights={}, meshes={};
  const [title,guide,labels]=lessons[q];
  const board=bench.createWallBoard(0,1.08,-1.4,2.55,.58);
  const plaque=(label,x,y,z,w=.35)=>bench.createPlaque(label,'#285260',x,y,z,w,.09,-.7).mesh;
  if (q==='metal-sort') {
    // The lid and button holes are tray-space siblings in the GLB.
    model.updateMatrixWorld(true);
    node('Can').attach(node('Detail17'));
    for (const id of ['Detail19','Detail20']) node('Button').attach(node(id));
    plaque('철 부품',1,.12,.57);
    for (const [id,label] of [['Can','알루미늄'],['Button','단추'],['Wood','나무']])
      plaque(label,node(id).position.x,.09,-.49);
  }
  if (q==='compass-bench') {
    for (const id of ['BarA','BarB']) for (const [sign,label] of [[-1,'S'],[1,'N']]) {
      const tag=plaque(label,sign*.15,.041,0,.085);
      tag.rotation.x=-Math.PI/2;node(id).add(tag);
    }
    const north=plaque('N',0,.052,-.17,.07);
    north.rotation.x=-Math.PI/2;node('Compass').add(north);
  }
  if (q==='magnetic-latch') {
    const shelf=new THREE.Mesh(new THREE.BoxGeometry(2*ledgeHalf.x,2*ledgeHalf.y,2*ledgeHalf.z),
      new THREE.MeshStandardMaterial({color:0xa69069}));
    shelf.position.copy(ledge);node('Door').add(shelf);
    for (const [id,label] of Object.entries(latchNames)) plaque(label,node(id).position.x,.10,.65);
  }
  for (const id of Object.keys(app.items)) {
    meshes[id]=node(id);
    const part=id==='Door'?'Handle':id;
    bench.preparePart(node(part),part,targets,highlights);
  }
  const plane=new THREE.Plane(vec(0,1,0)),hit=vec(),offset=vec();
  let drag=null,frame,previous,acc=0;
  const unbind=bindSafePointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown({part,point}) {
      canvas.focus({preventScroll:true});
      const p=app.grabAtGripHeight(part);
      offset.copy(p).sub(point);drag=part;
      canvas.dataset.pickedItem=part;
    },
    onItemMove(ray,event,dx) {
      if (q==='compass-bench' && event.shiftKey) {app.rotateHeld(dx*.012);return;}
      if (!drag) return;
      const height=app.state.target.y;
      // Keep the picked surface under the cursor even after Q/E changes height.
      plane.constant=offset.y-height;
      if (!ray.ray.intersectPlane(plane,hit)) return;
      hit.add(offset);hit.y=height;app.move(hit);
    },
    onTilt(direction){app.lift(-direction*.06);},
    onItemUp(cancelled){app.release(cancelled);drag=null;delete canvas.dataset.pickedItem;bench.showHand(null);}
  });
  const fan=q==='magnetic-latch' ? node('Fan') : null;
  const fanHome=fan?.rotation.z;
  function animate(now) {
    acc=Math.min(8*STEP,acc+(now-(previous??now))/1000);previous=now;
    while (acc+1e-12>=STEP) {app.step();acc-=STEP;}
    for (const [id,mesh] of Object.entries(meshes)) syncMeshFromBody(mesh,app.items[id].body);
    const {needle,bearing,wind,saved,target}=app.state;
    if (needle!==undefined) node('Needle').rotation.y=needle;
    if (wind) fan.rotation.z=-now*.014;
    bench.scene.userData.dragTarget=target;
    if (target) bench.showHand({x:target.x+.05,y:target.y+.12,z:target.z+.06,pose:'grab'});
    const detail=needle!==undefined?'자침 '+Math.round((-bearing*180/Math.PI%360+360)%360)+'°':
      wind?'바람이 불고 있어요':guide;
    const lines=[detail,'관찰 기록 '+Object.keys(saved.entries).length+' / '+Object.keys(labels).length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    bench.renderer.render(bench.scene,bench.camera);
    frame=requestAnimationFrame(animate);
  }
  frame=requestAnimationFrame(animate);
  return {action:app.action,setHeight:app.setHeight,
    resetCamera:bench.cameraRig.reset,
    eyeLevel(){bench.cameraRig.setView({azimuth:.08,polar:1.49,distanceRatio:.85,targetWorld:{x:0,y:.34,z:0}});},
    resetApparatus(){drag=null;delete canvas.dataset.pickedItem;app.reset();if(fan) fan.rotation.z=fanHome;bench.showHand(null);options.onHint?.(guide);},
    dispose(){cancelAnimationFrame(frame);unbind();app.dispose();bench.dispose([model]);}};
}

export const mountG4MagMetalSort3D=(canvas,options)=>mount(canvas,'metal-sort',options);
export const mountG4MagPoleInspection3D=(canvas,options)=>mount(canvas,'pole-inspection',options);
export const mountG4MagCompassBench3D=(canvas,options)=>mount(canvas,'compass-bench',options);
export const mountG4MagLatch3D=(canvas,options)=>mount(canvas,'magnetic-latch',options);
