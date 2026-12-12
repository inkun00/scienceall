import { experimentLoop, moving } from './experimentLoop.js';
import { sweepGrip, rememberPose } from './gripSweep.js';
import { waterJet } from './waterFlow3d.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as s from '../physics/g5Term2AUnit3d.js';
import { createMatterWorkshop, drawBoard } from './matterUnit3dRuntime.js';
import { createPhysicsBenchWorld, bindSafePointerController, syncMeshFromBody,
  createResourceBag, STEP } from './labPhysicsBench3d.js';

const v = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const up = v(0,1,0), floorY = .078, centerZ = -.2;
const bounds = {xMin:-1.46,xMax:1.46,zMin:-.73,zMax:.73};
const {clamp} = THREE.MathUtils;
const box = (...half) => RAPIER.ColliderDesc.cuboid(...half);
const disc = (radius,height) => RAPIER.ColliderDesc.cylinder(height/2,radius);
const near = (p,x,z,r) => Math.hypot(p.x-x,p.z-z)<r;
const pos = item => item.body.translation();
const saltMass = () => ({saltSolid:0,saltDissolved:0,sand:0,water:0});
const fmt = n => n>1e-9 && n<.005?'0.01 미만':String(+n.toFixed(2));
const liquidReading = c => '물 '+fmt(c.water)+' · 기름 '+fmt(c.oil)+' mL';
const total = mix => Object.values(mix).reduce((a,b)=>a+b,0);

export async function createMixturesApparatus(q,options={}) {
  const build = experiments[q];
  if (!build) throw new RangeError('Unknown mixtures quest '+q);
  const physics = await createPhysicsBenchWorld({gravity:-9.81,floorY,bounds});
  const items = {};
  const state = {saved:s.record(q,options.initialValue),held:null,streams:[],grainFlows:[]};
  let target=null, signature;
  function item(id,x,y,z,shape,params={}) {
    const part=physics.addDynamicBody({x,y,z,shape,mass:.22,restitution:0,...params});
    part.body.setAdditionalSolverIterations(4);
    return items[id]={...part,id,home:v(x,y,z),tilt:0};
  }
  function cup(id,x,z,r,h) {
    const part=item(id,x,.08,z,disc(r,.015).setTranslation(0,.0075,0));
    Object.assign(part,{radius:r,height:h});
    for(let i=0;i<16;i++) {
      const a=i*Math.PI/8;
      physics.world.createCollider(box(r*Math.tan(Math.PI/16),h/2,.006)
        .setTranslation((r-.006)*Math.sin(a),h/2,(r-.006)*Math.cos(a))
        .setRotation({x:0,y:Math.sin(a/2),z:0,w:Math.cos(a/2)}).setMass(.003),part.body);
    }
    return part;
  }
  function lip(id,minAngle=40) {
    const part=items[id],rotation=part.body.rotation();
    const localDown=v(0,-1,0).applyQuaternion(new THREE.Quaternion().copy(rotation).invert());
    if(-localDown.y>Math.cos(minAngle*Math.PI/180)) return null;
    const edge=v(localDown.x,0,localDown.z).normalize().multiplyScalar(part.radius+.012);
    edge.y=part.height;
    return edge.applyQuaternion(rotation).add(pos(part));
  }
  function over(p,id) {
    const part=items[id], rim=v(0,part.height,0).applyQuaternion(part.body.rotation()).add(pos(part));
    return p && p.y>=rim.y-.006 && near(p,rim.x,rim.z,part.radius-.012);
  }
  function warn(message) {
    if(state.warning!==message) options.onHint?.(message);
    state.warning=message;
  }
  function spill(amount,p) {
    state.spilledMl+=amount;
    state.puddle={x:p.x,z:p.z};
  }
  const experiment=build({physics,items,item,cup,lip,over,state,warn,spill,restorePart});
  let rollback;
  function release(cancelled=false) {
    if(cancelled)rollback?.();
    rollback=null;
    experiment.release?.(state.held,cancelled);
    if(state.held) physics.pullBodyToward(items[state.held].body,null);
    state.held=null; target=null;
  }
  function grab(id) {
    if(!items[id]) return false;
    release(true);
    const restore=rememberPose(items[id].body);
    const {tilt}=items[id], {opening,mixing}=state;
    rollback=()=>{
      restore();
      items[id].tilt=tilt;
      if(id==='Valve')state.opening=opening;
      if(id==='Funnel')state.mixing=mixing;
    };
    state.held=id; experiment.grab?.(id); publish(); target=v().copy(pos(items[id])); items[id].tilt=0;
    return true;
  }
  function move(point) {
    if(target && [point?.x,point?.y,point?.z].every(Number.isFinite)) {
      target=physics.clampToBounds(point,.025);
      if(state.held==='Paper') target.y=items.Paper.home.y;
      if(options.directGrip && state.held!=='Valve'){
        const load=experiment.followers?.(state.held);
        sweepGrip(physics,items[state.held].body,target,load);
      }
    }
  }
  function setTilt(id,radians) {
    if((items[id]?.height || s.meshPitch[id]) && Number.isFinite(radians)) items[id].tilt=clamp(radians,-1.65,1.65);
  }
  function drive() {
    if(!target) return;
    const part=items[state.held];
    if(part.id==='Valve') return;
    physics.pullBodyToward(part.body,target,{maxSpeed:part.id==='Magnet'?1.5:4});
    const desired=new THREE.Quaternion().setFromAxisAngle(v(0,0,1),-part.tilt);
    const error=desired.multiply(new THREE.Quaternion().copy(part.body.rotation()).invert());
    part.body.setAngvel(v(error.x,error.y,error.z).multiplyScalar(Math.sign(error.w)*20).clampLength(0,8),true);
  }
  function publish() {
    state.saved=s.record(q,state.saved);
    const key=JSON.stringify(state.saved);
    if(key!==signature) options.onChange?.({...state.saved,entries:[...state.saved.entries]});
    signature=key;
  }
  function refill() {
    state.warning=''; state.spilledMl=0; state.puddle=null; state.streams.length=0; state.grainFlows.length=0;
    if(q!=='sieve' && q!=='clean-water') state.saved=s.record(q);
    experiment.refill?.(); options.onHint?.(''); publish();
  }
  function restorePart(part) {
    part.body.setTranslation(part.home,true);
    part.body.setRotation({x:0,y:0,z:0,w:1},true);
    part.body.setLinvel(v(),true); part.body.setAngvel(v(),true); part.tilt=0;
  }
  function reset(saved) {
    release(true); state.saved=s.record(q,saved);
    for(const part of Object.values(items)) restorePart(part);
    physics.world.propagateModifiedBodyPositionsToColliders();
    refill();
  }
  function step(dt=STEP) {
    physics.stepFixed(dt,seconds=>{drive(); state.streams.length=0; state.grainFlows.length=0; experiment.advance(seconds);});
    publish(); return state;
  }
  reset(options.initialValue);
  return {physics,items,state,step,reset,refill,move,grab,release,setTilt,...experiment.controls,dispose:physics.dispose};
}

function sieve({physics,items,item,cup,lip,state}) {
  physics.addHollowVessel(0,.08,centerZ,.36,.09,.012,24);
  for(let i=0;i<24;i++) {
    const a=2*Math.PI*i/24;
    physics.addStaticBox(.27*Math.sin(a),.453,centerZ+.27*Math.cos(a),.037,.007,.012,
      {x:0,y:Math.sin(a/2),z:0,w:Math.cos(a/2)});
  }
  cup('Sample',-.40,.46,.18,.22);
  const meshes=['Coarse','Fine'];
  for(const id of meshes) {
    const bars=s.sieveBars(id);
    const shape=([p,h])=>box(...h).setTranslation(...p);
    const grid=item(id,id==='Fine'?-.94:.94,.12,centerZ,shape(bars[0]),{mass:.015});
    for(const bar of bars.slice(1)) physics.world.createCollider(shape(bar).setMass(.015),grid.body);
    physics.world.createCollider(box(.0375,.0175,.095).setTranslation(0,0,.39).setMass(.018),grid.body);
  }
  const grains=[];
  let timer=0;
  const inventory=()=>({Sample:[4,4,4],Coarse:[0,0,0],Fine:[0,0,0],bin:[0,0,0],outside:[0,0,0],moving:[0,0,0]});
  const used=new Set();
  function refill() {
    for(const g of grains) physics.world.removeRigidBody(g.body);
    used.clear(); state.inventory=inventory(); grains.length=0; timer=0; state.spilledGrains=0;
  }
  function advance(dt) {
    const p=lip('Sample');
    if(p && grains.length<12 && (timer-=dt)<=0) {
      const i=grains.length, radius=s.grainRadii[Math.floor(i/4)];
      const mouth=v().copy(p);
      // Place the released particle just beyond the lower lip, clear of its wall.
      const outward=v().copy(p).sub(pos(items.Sample)); outward.y=0;
      mouth.addScaledVector(outward.normalize(),radius+.008);
      mouth.z+=(i%4-1.5)*.045;
      // A new particle cannot occupy the volume of the previous one.
      // At the gravel diameter the nominal release interval is too short.
      if(grains.some(g=>mouth.distanceTo(pos(g))<radius+g.radius+.002))return;
      const grain=physics.addDynamicBody({x:mouth.x,y:mouth.y,z:mouth.z,shape:RAPIER.ColliderDesc.ball(radius),
        density:1.8,friction:.52,restitution:.012,linearDamping:.15});
      grains.push({...grain,radius,above:new Set(),visited:new Set()}); timer=.105;
    }
    const counts=state.inventory=inventory();
    let settled=true;
    for(const g of grains) {
      const p=pos(g), size=s.grainRadii.indexOf(g.radius);
      counts.Sample[size]--;
      g.retainedOn=null;
      for(const id of meshes) {
        const grid=items[id],local=v().copy(p).sub(pos(grid)).applyQuaternion(new THREE.Quaternion().copy(grid.body.rotation()).invert());
        if(Math.abs(local.x)<.29 && Math.abs(local.z)<.29 && Math.abs(local.y)<.22) {
          used.add(id);
          if(local.y>=0) {
            g.above.add(id);
            if(local.y<.09+g.radius) g.retainedOn=id;
          } else if(g.above.has(id) && s.passesMesh(g.radius,id)) g.visited.add(id);
        } else g.above.delete(id);
      }
      g.caught=near(p,0,centerZ,.35) && p.y>=floorY && p.y<.17+g.radius;
      const moving=v().copy(g.body.linvel()).length()>.055;
      const local=v().copy(p).sub(pos(items.Sample)).applyQuaternion(new THREE.Quaternion().copy(items.Sample.body.rotation()).invert());
      const returned=near(local,0,0,.17) && local.y>0 && local.y<.22;
      counts[g.caught?'bin':returned?'Sample':g.retainedOn??(moving&&p.y>.18?'moving':'outside')][size]++;
      if(moving) settled=false;
    }
    state.spilledGrains=counts.outside.reduce((a,b)=>a+b,0);
    meshes.forEach((id,index)=>{
      if(!used.has(id)) return;
      const accounted=counts.bin.every((n,i)=>n+counts[id][i]===4);
      const valid=settled && accounted && grains.every(g=>s.passesMesh(g.radius,id)
        ? g.caught && g.visited.has(id) : g.retainedOn===id && !g.caught);
      state.saved.entries[index]=valid
        ? '받침 모래 '+(counts.bin[0]+counts.bin[1])+'/8 · 체에 남은 모래 '+counts[id][1]+'개, 자갈 '+counts[id][2]+'/4' : '';
    });
  }
  return {refill,advance,controls:{grains}};
}

function magnet({physics,item,state,restorePart}) {
  const magnet=item('Magnet',0,.15,.49,box(.22,.04,.055),{friction:1.2,mass:.8});
  physics.addHollowVessel(.99,.08,centerZ,.28,.17,.015,20);
  const irons=[],plastics=[];
  for(let i=0;i<4;i++) {
    for(const iron of [true,false]) {
      const piece=item((iron?'Iron':'Plastic')+i,-1.09+.36*i,.13,(iron?-.31:.04)+.055*Math.sin(i),
        box(.055,.029,.0435),{mass:.08,friction:1});
      (iron?irons:plastics).push(piece);
    }
  }
  const aboveBin=p=>near(p,.99,centerZ,.25);
  const inside=piece=>aboveBin(pos(piece)) && pos(piece).y>.08 && pos(piece).y<.26;
  let returning=false;
  function refill() {
    returning=false;
    for(const piece of [...irons,...plastics]) restorePart(piece);
    state.past=[false,false,false,false];
    state.iron=state.plastic=0;
    for(const piece of irons) Object.assign(piece,{pickup:null,delivered:false,pending:false});
  }
  // The field and contacts can move more than the selected piece. A
  // cancelled gesture must also restore the evidence for previous deliveries.
  let undoSort;
  function grab(id) {
    const before={iron:state.iron,plastic:state.plastic,past:[...state.past],
      saved:{...state.saved,entries:[...state.saved.entries]}};
    const undo=[magnet,...irons,...plastics].map(piece=>{
      const {body,delivered,pending,pickup}=piece;
      const pose=rememberPose(body), linear=body.linvel(), angular=body.angvel();
      return ()=>{
        pose();
        body.setLinvel(linear,true);
        body.setAngvel(angular,true);
        if(irons.includes(piece))Object.assign(piece,{delivered,pending,pickup});
      };
    });
    undoSort=()=>{
      undo.forEach(restore=>restore());
      physics.world.propagateModifiedBodyPositionsToColliders();
      Object.assign(state,before);
      returning=false;
    };
    returning=id==='Magnet' && aboveBin(pos(magnet));
    const i=irons.findIndex(piece=>piece.id===id);
    if(i>=0) {
      irons[i].delivered=irons[i].pending=false;
      state.saved.entries[i]='';
    }
  }
  // Pieces may hang from other iron pieces. Require a physical contact path
  // to the magnet both at pickup and at release.
  function attached(piece,seen=new Set()) {
    if(physics.hasContact(piece.collider,magnet.collider)) return true;
    seen.add(piece);
    return irons.some(other=>!seen.has(other) && physics.hasContact(piece.collider,other.collider) && attached(other,seen));
  }
  function release(id,cancelled) {
    const restore=undoSort;
    undoSort=null;
    if(cancelled){restore?.();return;}
    if(id!=='Magnet') return;
    for(const piece of irons) {
      const p=pos(piece);
      if(piece.pickup && aboveBin(p) && p.y>.25 &&
          Math.hypot(p.x-piece.pickup.x,p.z-piece.pickup.z)>.10 &&
          attached(piece)) piece.pending=true;
      piece.pickup=null;
    }
  }
  // Include only pieces already connected to a pole by physical contact.
  // Sweep the whole chain against the rim. The field and gravity continue
  // to resolve slip and separation between input events.
  function followers(id){
    if(id!=='Magnet' || returning)return [];
    return irons.filter(piece=>piece.pickup && attached(piece)).map(piece=>piece.body);
  }
  return {refill,grab,release,followers,advance() {
    if(!near(pos(magnet),.99,centerZ,.56)) returning=false;
    state.plastic=plastics.filter(inside).length;
    state.iron=irons.filter(inside).length;
    const poles=[-.11,.11].map(x=>v(x,0,0).applyQuaternion(magnet.body.rotation()).add(pos(magnet)));
    irons.forEach((piece,i)=>{
      const p=pos(piece),rb=piece.body;
      const delta=poles.map(pole=>pole.clone().sub(p)).sort((a,b)=>a.lengthSq()-b.lengthSq())[0];
      const d=delta.length();
      if(state.held==='Magnet' && !returning && d<.38 && d>.0001) {
        const acceleration=Math.min(100,1.05/(d*d));
        const force=delta.multiplyScalar(rb.mass()*acceleration/d);
        if(!near(p,.99,centerZ,.29) && attached(piece)) piece.pickup??=p;
        if(physics.hasContact(piece.collider,magnet.collider)) {
          const normal=v().copy(force).normalize();
          const slip=v().copy(magnet.body.linvel()).sub(rb.linvel());
          slip.addScaledVector(normal,-slip.dot(normal)).multiplyScalar(rb.mass()*28).clampLength(0,force.length()*.85);
          force.add(slip);
        }
        rb.addForce(force,true);
      }
      if(d>.30 || !attached(piece) && d>.14) piece.pickup=null;
      if(!inside(piece)) piece.delivered=false;
      if(!aboveBin(p) || p.y<floorY) piece.pending=false;
      if(piece.pending && inside(piece) && v().copy(rb.linvel()).length()<.08) {
        piece.pending=false;
        state.past[i]=piece.delivered=true;
      }
      state.saved.entries[i]=piece.delivered && !state.plastic?'자석으로 운반 · 함 안':'';
    });
  }};
}

// The glass and paper cones have an open throat. Individual wall panels leave
// the space below the outlet accessible to a cup or evaporating dish.
function funnelWalls(physics,y,movableItem) {
  let assembly;
  for(let i=0;i<24;i++) {
    const vertices=[];
    for(const a of [i*Math.PI/12,(i+1)*Math.PI/12]) {
      for(const [height,radius] of [[.092,.029],[.42,.29]]) {
        for(const r of [radius-.008,radius]) vertices.push(r*Math.cos(a),height,r*Math.sin(a));
      }
    }
    const wall=RAPIER.ColliderDesc.convexHull(new Float32Array(vertices)).setFriction(.65);
    if(!movableItem) physics.world.createCollider(wall.setTranslation(0,y,centerZ));
    else if(assembly) physics.world.createCollider(wall,assembly.body);
    else {
      assembly=movableItem('Paper',0,y,centerZ,wall,{lockRotations:true});
      assembly.body.setEnabledTranslations(false,false,false,true);
    }
  }
  return assembly;
}

// In cup-local coordinates, depth increases toward the low rim. Integrate
// parallel chords of the circular base, clipping where the bottom is dry.
const cupBase=.013, heightPerMl=.0022;
function cupVolume(depth,rise) {
  if(depth>=2*rise) return (depth-rise)/heightPerMl;
  let sum=0,area=0;
  for(let i=0;i<64;i++) {
    const u=(i+.5)/32-1, width=Math.sqrt(1-u*u);
    sum+=width*Math.max(0,depth-(1-u)*rise);
    area+=width;
  }
  return sum/area/heightPerMl;
}
function cupSlope(part) {
  const vertical=up.clone().applyQuaternion(new THREE.Quaternion().copy(part.body.rotation()).invert());
  return {rise:vertical.y<=0?Infinity:(part.radius-.012)*Math.hypot(vertical.x,vertical.z)/vertical.y,
    yaw:Math.atan2(vertical.z,-vertical.x)};
}
function capacity(part) {
  const {rise}=cupSlope(part);
  return Number.isFinite(rise)?cupVolume(part.height-cupBase,rise):0;
}

// Horizontal interfaces for the two measured volumes, in the same tilted
// cylinder as the overflow calculation. Each chord has two ends at each level.
function cupLayer(mesh,part,parent,color,surfaces) {
  const geometry=new THREE.BufferGeometry(), indices=[];
  const vertices=new THREE.Float32BufferAttribute(new Float32Array(33*4*3),3);
  geometry.setAttribute('position',vertices);
  for(let i=0;i<32;i++) for(let j=0;j<4;j++) {
    const a=4*i+j,b=4*i+(j+1)%4;
    indices.push(a,b,b+4,a,b+4,a+4);
  }
  geometry.setIndex(indices);
  const liquid=mesh(geometry,color,{side:THREE.DoubleSide});
  liquid.frustumCulled=false; parent.add(liquid);
  let previous;
  return (below,amount,tint)=>{
    if(tint) liquid.material.color.copy(tint);
    const {rise,yaw}=cupSlope(part);
    liquid.visible=amount>0 && Number.isFinite(rise);
    if(!liquid.visible) return;
    liquid.rotation.y=yaw;
    const key=[rise,below,amount].map(n=>n.toFixed(5)).join();
    if(previous===key){
      surfaces[part.id]=pos(part).y+liquid.userData.surface;
      return;
    }
    previous=key;
    function depth(volume) {
      if(!volume) return 0;
      let low=0,high=part.height-cupBase;
      for(let i=0;i<18;i++) {
        const mid=(low+high)/2;
        if(cupVolume(mid,rise)<volume) low=mid; else high=mid;
      }
      return high;
    }
    const bottom=depth(below),top=depth(below+amount),r=part.radius-.012;
    // At u=1 the liquid reaches its deepest chord on the downslope side.
    const vertical=up.clone().applyQuaternion(part.body.rotation()).y;
    liquid.userData.surface=(cupBase+top-rise)*vertical;
    surfaces[part.id]=pos(part).y+liquid.userData.surface;
    const start=rise?Math.max(-1,1-top/rise):-1;
    for(let i=0;i<=32;i++) {
      const u=start+(1-start)*i/32, z=r*Math.sqrt(Math.max(0,1-u*u));
      const y=h=>cupBase+Math.max(0,h-(1-u)*rise);
      vertices.setXYZ(i*4,r*u,y(bottom),-z);
      vertices.setXYZ(i*4+1,r*u,y(top),-z);
      vertices.setXYZ(i*4+2,r*u,y(top),z);
      vertices.setXYZ(i*4+3,r*u,y(bottom),z);
    }
    vertices.needsUpdate=true; geometry.computeVertexNormals();
  };
}

function layers({physics,items,item,cup,lip,over,state,warn,spill}) {
  funnelWalls(physics,.40);
  cup('Cup0',-.87,.23,.19,.25); cup('Cup1',.87,.23,.19,.25);
  const valve=item('Valve',0,.41,centerZ,box(.145,.0275,.04).setTranslation(.105,0,0));
  valve.body.setEnabledTranslations(false,false,false,true);
  valve.body.setEnabledRotations(false,true,false,true);
  const nozzle=v(0,.40,centerZ);
  function setOpening(value) {
    if(Number.isFinite(value)) state.opening=value<1e-9?0:value>1-1e-9?1:value;
  }
  function refill() {
    Object.assign(state,{water:60,oil:40,opening:0,mixing:0,spill:{water:0,oil:0},oilInWaterCup:0,cups:[{water:0,oil:0},{water:0,oil:0}]});
  }
  function advance(dt) {
    const rotation=valve.body.rotation();
    valve.body.setAngvel(v(0,12*(state.opening*Math.PI/2-2*Math.atan2(rotation.y,rotation.w)),0),true);
    state.mixing=Math.max(0,state.mixing-dt/6);
    const volume=state.water+state.oil;
    const flow=Math.min(volume,24*state.opening*Math.sqrt(volume/100)*dt);
    if(flow>0) {
      const oil=Math.min(state.oil,state.water ? flow*state.mixing*state.oil/volume : flow);
      const water=Math.min(flow-oil,state.water);
      state.water-=water; state.oil-=oil;
      const i=['Cup0','Cup1'].findIndex(id=>over(nozzle,id));
      state.streams.push({from:nozzle,rate:flow/dt,receiver:i<0?null:'Cup'+i,color:water?0x42b8df:0xf2b636});
      const dest=i<0?state.spill:state.cups[i];
      dest.water+=water; dest.oil+=oil;
      if(i<0) spill(water+oil,nozzle);
    }
    state.cups.forEach((c,i)=>{
      const part=items['Cup'+i];
      const excess=Math.max(0,total(c)-capacity(part));
      // The upper layer reaches the rim first.
      const oil=Math.min(c.oil,excess), water=Math.min(c.water,excess-oil);
      c.oil-=oil; c.water-=water;
      state.spill.oil+=oil; state.spill.water+=water;
      if(excess) {
        const edge=lip(part.id,0)??pos(part);
        spill(oil+water,edge);
        state.streams.push({from:edge,color:oil?0xf2b636:0x42b8df});
      }
      state.saved.entries[i]=c.water>=48 && c.oil===0 || c.oil>=28 && c.water===0
        ? liquidReading(c) : '';
    });
    state.oilInWaterCup=state.cups[0].oil;
    warn(state.cups.some(c=>c.oil>0 && c.water>0)?'기름이 섞였어요! 경계면에서 꼭지를 닫으세요'
      : state.streams.some(flow=>!flow.receiver && flow.from===nozzle)?'컵이 없어 쟁반에 흘렸어요'
      : state.streams.some(flow=>!flow.receiver)?'컵에서 넘쳐 쟁반에 흘렸어요':'');
  }
  function disturb(amount) {
    if(state.water && state.oil && Number.isFinite(amount))
      state.mixing=clamp(state.mixing+Math.abs(amount),0,1);
  }
  return {refill,advance,controls:{disturb,setOpening,toggleValve:()=>setOpening(state.opening?0:1)}};
}

function saltSand({physics,items,item,cup,lip,over,state,warn}) {
  const filter=funnelWalls(physics,.36,item);
  cup('Sample',-.76,centerZ,.20,.26);
  cup('Bottle',-.97,.47,.14,.36);
  const dish=cup('Dish',0,centerZ,.30,.105);
  physics.addStaticBox(.95,.125,centerZ,.325,.045,.295);
  const pad=physics.addStaticBox(.95,.175,centerZ,.25,.030,.25);
  // The filter slides horizontally on its support and stays level.
  function refill() {
    state.sediment=null;
    state.mass=Object.fromEntries(['Bottle','Sample','Paper','Dish','bench'].map(id=>[id,saltMass()]));
    state.mass.Bottle.water=50; Object.assign(state.mass.Sample,{saltSolid:8,sand:12});
    Object.assign(state,{filteredSalt:0,filteredWater:0,evaporated:0,temperature:20,onHeater:false,steaming:false});
  }
  function transfer(from,to,rate,dt,p,keys=Object.keys(from)) {
    const mass=keys.reduce((n,k)=>n+from[k],0);
    if(!mass) return;
    const fraction=Math.min(1,rate*dt/mass);
    for(const k of keys) {
      const amount=from[k]*fraction;
      from[k]-=amount; to[k]+=amount;
      if(to===state.mass.bench && amount) {
        if(k==='water')state.puddle={x:p.x,z:p.z};
        if(k==='sand'||k==='saltSolid')state.sediment={x:p.x,z:p.z};
      }
      if(to===state.mass.Dish && from===state.mass.Paper && state.saved.entries[0]) {
        if(k==='saltDissolved') state.filteredSalt+=amount;
        if(k==='water') state.filteredWater+=amount;
      }
      if(from===state.mass.Dish) {
        if(k==='saltDissolved' || k==='saltSolid') state.filteredSalt=Math.max(0,state.filteredSalt-amount);
        if(k==='water') state.filteredWater=Math.max(0,state.filteredWater-amount);
      }
    }
  }
  function advance(dt) {
    const m=state.mass, outlet=v().copy(pos(filter));
    for(const id of ['Bottle','Sample','Dish']) {
      const p=lip(id);
      if(!p || total(m[id])<1e-8) continue;
      const receiver=['Sample','Bottle','Dish'].find(key=>key!==id && over(p,key));
      const paper=p.y>=outlet.y+.42 && near(p,outlet.x,outlet.z,.275);
      const dest=paper?'Paper':receiver??'bench';
      if(dest==='Paper' && m[id].saltSolid>.1) warn('소금이 녹지 않아 거름종이에 같이 남았어요');
      const cosine=up.clone().applyQuaternion(items[id].body.rotation()).y;
      const {water,saltSolid,sand}=m[id];
      if(water>0)state.streams.push({from:p,receiver:dest,color:0x8bbec5});
      if(sand+saltSolid>1e-8)
        state.grainFlows.push({from:p,receiver:dest,saltFraction:saltSolid/(sand+saltSolid)});
      transfer(m[id],m[dest],48*clamp((.77-cosine)/.45,0,1),dt,p);
    }
    for(const mix of [m.Sample,m.Bottle,m.Paper,m.Dish]) {
      const gap=Math.min(mix.saltSolid,Math.max(0,.36*mix.water-mix.saltDissolved));
      const dissolved=gap<.0001?gap:gap*(-Math.expm1(-3*dt));
      mix.saltSolid-=dissolved; mix.saltDissolved+=dissolved;
    }
    if(m.Sample.saltDissolved>=7.995 && m.Sample.sand>=11.995)
      state.saved.entries[0]='물 '+fmt(m.Sample.water)+' g에 녹은 소금 '+fmt(m.Sample.saltDissolved)+' g';
    const dest=over(outlet,'Dish')?'Dish':'bench';
    if(m.Paper.water>0) {
      transfer(m.Paper,m[dest],30,dt,outlet,['water','saltDissolved']);
      state.streams.push({from:outlet,receiver:dest,color:0x53bfeb});
    }
    if(state.warning && m.Paper.saltSolid<.005) warn('');
    const filtered=state.saved.entries[0] && m.Paper.sand>=11.995 && state.filteredSalt>=7.995 &&
      state.filteredWater>0 && m.Dish.sand===0;
    state.saved.entries[1]=filtered?'남은 모래 '+fmt(m.Paper.sand)+' g · 통과한 소금 '+fmt(state.filteredSalt)+' g':'';
    state.onHeater=near(pos(dish),.95,centerZ,.56) && physics.isSupportedOn(dish,pad);
    const target=state.onHeater?100:20;
    state.temperature+=(target-state.temperature)*(-Math.expm1(-dt*(state.onHeater ? 60/(30+m.Dish.water) : .18)));
    const loss=Math.min(m.Dish.water,(.001+12*((state.temperature-20)/80)**3)*dt);
    m.Dish.water-=loss; state.evaporated+=loss; state.steaming=loss>0 && state.temperature>45;
    const crystals=Math.max(0,m.Dish.saltDissolved-.36*m.Dish.water);
    m.Dish.saltSolid+=crystals; m.Dish.saltDissolved-=crystals;
    state.saved.entries[2]=filtered && state.evaporated>0 && m.Dish.saltSolid>=7.995 && m.Dish.water===0
      ? '증발한 물 '+fmt(state.evaporated)+' g · 소금 결정 '+fmt(m.Dish.saltSolid)+' g':'';
  }
  return {refill,advance,
    grab(id){if(id==='Paper') filter.body.setEnabledTranslations(true,false,true,true);},
    release(id){
      if(id==='Paper') {
        filter.body.setLinvel(v(),true);
        filter.body.setEnabledTranslations(false,false,false,true);
      }
    },
  };
}

const media={Gravel:{time:1.2,turbidity:65},Sand:{time:2.2,turbidity:33},Cloth:{time:3.4,turbidity:12}};
function cleanWater({physics,item,cup,lip,over,state,spill}) {
  const column=physics.addHollowVessel(0,.39,centerZ,.29,.45,.014,24);
  physics.world.removeCollider(column.floor,true);
  // A permeable, flat grate supports the lowest cylindrical cartridge.
  const grate=[-.14,0,.14].map(x=>physics.addStaticBox(x,.397,centerZ,.018,.007,.21));
  // Crossed cuboids form an octagonal cartridge disc with exact analytical SAT stacking.
  const octRot={x:0,y:Math.sin(Math.PI/8),z:0,w:Math.cos(Math.PI/8)};
  const cartridges=s.filterNames.map((id,i)=>{
    const c=item(id,-1.05+.60*i,.13,.45,box(.155,.0275,.155),{mass:.18});
    physics.world.createCollider(box(.155,.0275,.155).setRotation(octRot).setMass(.09),c.body);
    return c;
  });
  const beaker=cup('Beaker',0,centerZ,.22,.26);
  const outlet=v(0,.39,centerZ);
  cup('Mud',1.07,.40,.17,.26);

  const names={Gravel:'자갈',Sand:'모래',Cloth:'천'};
  function refill() {
    state.portions=[];
    Object.assign(state,{mud:100,columnWater:0,filtrate:0,dissolved:0,spilledSolute:0,
      layers:[],turbidity:0,filterTime:0,reading:''});
  }
  function advance(dt) {
    const supported=[...grate];
    const inside=cartridges.filter(part=>{
      const p=pos(part);
      return p.y>=.39 && p.y<.84 && near(p,0,centerZ,.08);
    }).sort((a,b)=>pos(a).y-pos(b).y);
    state.layers=inside.filter(part=>{
      if(!supported.some(collider=>physics.hasContact(part.collider,collider))) return false;
      supported.push(part.collider);
      return true;
    }).map(part=>part.id);
    const p=lip('Mud');
    if(p && state.mud>0) {
      const poured=Math.min(115*dt,state.mud);
      state.mud-=poured;
      const inside=p.y>=.84 && near(p,0,centerZ,.27);
      if(inside) state.columnWater+=poured;
      else {spill(poured,p);state.spilledSolute+=.02*poured;}
      state.streams.push({from:p,receiver:inside?'Column':null,color:0x865931});
    }
    const overflow=Math.max(0,state.filtrate-capacity(beaker));
    if(overflow>0) {
      const edge=lip('Beaker',0)??pos(beaker);
      spill(overflow,edge);
      state.streams.push({from:edge,color:0x8ec3c8});
      state.filtrate-=overflow; state.dissolved=state.filtrate*.02;
      state.spilledSolute+=overflow*.02;
    }
    if(state.columnWater<=0) {
      if(overflow>0) updateReading();
      return;
    }
    const layers=state.layers;
    const resistance=layers.reduce((n,id)=>n+media[id].time,0)||.35;
    // Model discharge scales with pressure head. Integrating dV/dt=-k(100+V)
    // gives the assumed full-column drain time at constant bed resistance.
    const volume=Math.min(state.columnWater,(100+state.columnWater)*(-Math.expm1(-Math.LN2*dt/resistance)));
    // Four turbidity units come from fines that pass through every medium.
    const turbidity=4+96*layers.reduce((factor,id)=>factor*(media[id].turbidity-4)/96,1);
    let portion=state.portions.at(-1);
    if(!portion || portion.layers.join()!==layers.join()) {
      portion={layers,start:state.filterTime,end:state.filterTime,volume:0,turbidity};
      state.portions.push(portion);
    }
    portion.volume+=volume; portion.end+=dt;
    state.columnWater-=volume; state.filterTime+=dt;
    const catches=over(outlet,'Beaker');
    if(catches) {
      state.turbidity=(state.turbidity*state.filtrate+turbidity*volume)/(state.filtrate+volume);
      state.filtrate+=volume; state.dissolved+=volume*.02;
    } else {
      spill(volume,outlet); state.spilledSolute+=volume*.02;
    }
    state.streams.push({from:outlet,receiver:catches?'Beaker':null,color:0x8ec3c8});
    updateReading();
    if(state.columnWater===0 && state.mud===0 && state.portions.length===1 && layers.length===1 && state.filtrate>99.99)
      state.saved.entries[s.filterNames.indexOf(layers[0])]=fmt(state.filtrate)+' mL · '+fmt(state.filterTime)+'초 · '+resultText();
  }
  function resultText() {
    return '원수 100 → 상대 탁도 '+(state.filtrate?Math.round(state.turbidity):'–')+' · 녹은 물질 '+fmt(state.dissolved)+' g';
  }
  function updateReading() {
    const history=state.portions.map(p=>
      (p.layers.slice().reverse().map(id=>names[id]).join(' → ')||'층 없음')+' '+fmt(p.volume)+' mL ('+
      fmt(p.start)+'–'+fmt(p.end)+'초)').join(' / ');
    state.reading=history+' · '+resultText();
  }
  return {refill,advance};
}

const experiments={sieve,'magnet-sort':magnet,layers,'salt-sand':saltSand,'clean-water':cleanWater};
const labels={
  sieve:[['고운 눈',-.94],['체 받침',0],['굵은 눈',.94]],
  'magnet-sort':[['혼합 시료',-.48],['철 수거함',.99]],
  layers:[['물 받는 컵',-.87],['꼭지',0],['기름 받는 컵',.87]],
  'salt-sand':[['시료 컵',-.76],['거름종이',0],['가열판',.95]],
  'clean-water':[['자갈층',-1.05],['모래층',-.45],['천층',.15],['흙탕물',1.07]],
};

function measurements(q,s) {
  if(q==='magnet-sort') return '수거함 철 '+s.iron+'개 · 플라스틱 '+s.plastic+
    '개 / 자석으로 넣어 본 철 '+s.past.filter(Boolean).length+'개 / 현재 인정 '+s.saved.entries.filter(Boolean).length+
    '/4'+(s.plastic?' · 플라스틱을 꺼내세요':'');
  if(q==='sieve') return '작은 모래 / 큰 모래 / 자갈 (개)\n'+
    Object.entries({Sample:'통',Coarse:'굵은 체',Fine:'고운 체',bin:'받침',moving:'이동 중',outside:'밖'})
      .map(([id,name])=>name+'  '+s.inventory[id].join(' / ')).join('\n');
  if(q==='layers') return '꼭지 '+fmt(s.opening*100)+'% · '+(s.mixing?'층이 나뉘는 중':'층 안정')+
    '\n깔때기  '+liquidReading(s)+'\n파랑  '+liquidReading(s.cups[0])+
    '\n노랑  '+liquidReading(s.cups[1])+'\n쟁반  '+liquidReading(s.spill);
  if(q==='salt-sand') return '물 / 녹은 소금 / 고체 소금 / 모래 (g)\n'+
    Object.entries({Bottle:'병',Sample:'컵',Paper:'종이',Dish:'접시',bench:'쟁반'}).map(([id,name])=>{
      const m=s.mass[id];
      return name+' '+[m.water,m.saltDissolved,m.saltSolid,m.sand].map(fmt).join(' / ');
    }).join('\n')+'\n증발 '+fmt(s.evaporated)+' g · '+Math.round(s.temperature)+' °C';
  return '통 '+fmt(s.mud)+' · 여과 중 '+fmt(s.columnWater)+' · 쟁반 '+fmt(s.spilledMl)+
    ' · 받은 물 '+fmt(s.filtrate)+' mL\n'+(s.reading.replaceAll(' / ','\n').replace(' · 원수','\n원수')||'끼운 층 '+s.layers.length+'개')+
    '\n모형 배수 시간 · 마시지 마세요';
}


// Salt and sand can fall without any water (including after evaporation).
// Use one instanced batch for both moving grains and the pile on the tray.
function saltGrains(effects,bag,surface) {
  const grains=bag.track(new THREE.InstancedMesh(
    bag.track(new THREE.IcosahedronGeometry(1,0)),
    bag.track(new THREE.MeshStandardMaterial({roughness:.82})),128));
  grains.name='SaltAndSand';
  grains.frustumCulled=false;
  effects.add(grains);
  const pose=new THREE.Object3D(), color=new THREE.Color();
  return (state,seconds)=>{
    let n=0;
    function grain(i,x,y,z,r,saltFraction) {
      pose.position.set(x,y,z);
      pose.scale.set(r,r*.82,r*.94);
      pose.rotation.set(i*.83,i*1.7,i*.19);
      pose.updateMatrix();
      grains.setMatrixAt(n,pose.matrix);
      grains.setColorAt(n++,color.set((i*.618)%1<saltFraction?0xfff8e7:0xc9934c));
    }
    for(const flow of state.grainFlows){
      const {from,saltFraction}=flow;
      const height=from.y-surface(flow);
      if(height<=0)continue;
      const duration=Math.sqrt(2*height/9.81);
      for(let i=0;i<20;i++){
        const t=(seconds/duration+i/20)%1, r=.022*(.55+t);
        grain(i,from.x+r*Math.sin(i*3.7),from.y-height*t*t,from.z+r*Math.cos(i*5.1),.009,saltFraction);
      }
    }
    const spot=state.sediment;
    if(spot){
      const {sand,saltSolid}=state.mass.bench;
      const amount=sand+saltSolid;
      const count=Math.min(64,Math.ceil(3*amount));
      for(let i=0;i<count;i++){
        const d=Math.sqrt(i/count),r=d*.14*Math.cbrt(amount/20);
        grain(i,spot.x+r*Math.cos(i*2.4),floorY+.009+.026*(1-d),
          spot.z+r*Math.sin(i*2.4),.016,saltSolid/amount);
      }
    }
    grains.count=n;
    grains.visible=n>0;
    if(n){
      grains.instanceMatrix.needsUpdate=true;
      grains.instanceColor.needsUpdate=true;
    }
  };
}

async function mount(canvas,q,options={}) {
  const model=(await new GLTFLoader().loadAsync('/models/g5-mix-'+q+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(v(-1.55,0,-1.40),v(1.55,1.35,.88)),
    {direction:v(.18,5.4,6.5),padding:1,minZoom:.35,maxPolar:1.565});
  const lab=await createMixturesApparatus(q,{...options,directGrip:true});
  const {state,items}=lab, bag=createResourceBag(), effects=new THREE.Group();
  const nodes=new Map(), targets=[],highlights={};
  bench.scene.add(model,effects);
  model.traverse(object=>{
    nodes.set(object.name,object);
    if(object.isMesh) {
      bag.track(object.geometry);
      for(const m of [].concat(object.material)) bag.track(m);
    }
  });
  const node=id=>nodes.get(id);
  for(const id of Object.keys(items)) bench.preparePart(node(id),id,targets,highlights);
  if(q==='layers') bench.preparePart(node('Funnel'),'Funnel',targets,highlights);
  for(const materials of Object.values(highlights)) materials.forEach(m=>bag.track(m));
  function mesh(geometry,color,params={}) {
    const m=new THREE.Mesh(bag.track(geometry),bag.track(new THREE.MeshStandardMaterial({color,...params})));
    effects.add(m); return m;
  }
  const sphere=bag.track(new THREE.SphereGeometry(1,12,8));
  const grainMeshes=q==='sieve'?Array.from({length:12},(_,i)=>{
    const m=mesh(sphere,i<8?0xd7b879:0x657066);
    m.scale.setScalar(s.grainRadii[Math.floor(i/4)]); return m;
  }):[];
  const dots=q==='salt-sand'?Array.from({length:16},()=>mesh(sphere,0x7bcada)):[];
  // A pour, an outlet and a spill can all be active in the same physics step.
  const jets=[];
  function surface({receiver:id,from}) {
    if(!id || id==='bench')return floorY;
    if(id==='Column')return state.layers.reduce((y,key)=>Math.max(y,pos(items[key]).y+.0275),.405);
    const base=pos(items[id]);
    if(id==='Paper'){
      const radius=Math.hypot(from.x-base.x,from.z-base.z);
      return base.y+Math.max(.292+.036*(state.mass.Paper.sand+state.mass.Paper.saltSolid)/12,
        .092+.328*(radius-.029)/.261);
    }
    if(state.mass){
      const m=state.mass[id];
      const h=id==='Dish'?.023*m.sand/12+.067*m.water/50:id==='Bottle'?.28*m.water/50:
        .10*(m.sand+m.saltSolid)/20+.13*m.water/50;
      return base.y+cupBase+h;
    }
    // Use the rendered top chord, including cup tilt and both liquid layers.
    return surfaces[id]??base.y+cupBase;
  }
  const surfaces={};
  const drawGrains=q==='salt-sand'?saltGrains(effects,bag,surface):null;
  const puddle=mesh(new THREE.CylinderGeometry(1,1,.005,36),q==='clean-water'?0x936638:0x76bdd5,
    {transparent:true,opacity:.65});
  let fills,dishSand,fillBeaker,filtrateColor;
  if(q==='salt-sand') {
    dishSand=mesh(new THREE.CylinderGeometry(.25,.25,1,32),0xb78746);
    node('Dish').add(dishSand);
  }
  if(q==='layers') {
    fills=[0,1].map(i=>{
      const id='Cup'+i;
      node('Catch'+i).visible=false;
      return [0x54b4de,0xedb343].map(color=>cupLayer(mesh,items[id],node(id),color,surfaces));
    });
  }
  if(q==='clean-water') {
    node('Filtrate').visible=false;
    const beaker=node('Beaker');
    fillBeaker=cupLayer(mesh,items.Beaker,beaker,0x92d7e8,surfaces);
    filtrateColor=new THREE.Color();
  }
  function level(m,height,bottom=.013) {
    m.visible=height>.00001;
    m.scale.y=Math.max(.00001,height); m.position.y=bottom+height/2;
  }
  function visuals(t) {
    surfaces.Cup0=surfaces.Cup1=surfaces.Beaker=null;
    for(const [id,part] of Object.entries(items)) syncMeshFromBody(node(id),part.body);
    if(q==='sieve') {
      grainMeshes.forEach((mesh,i)=>{
        if(i<lab.grains.length) syncMeshFromBody(mesh,lab.grains[i].body);
        else mesh.position.set((i%2-.5)*.13,[.177,.143,.076][Math.floor(i/4)],(Math.floor(i/2)%2-.5)*.13)
          .applyQuaternion(items.Sample.body.rotation()).add(pos(items.Sample));
      });
      node('Sample').children.slice(1).forEach(m=>{m.visible=false;});
    }
    if(q==='layers') {
      node('Water').material.color.set(0x54b4de).lerp(mixedColor,state.mixing);
      node('Oil').material.color.set(0xedb343).lerp(mixedColor,state.mixing);
      const h=.16*state.water/60;
      level(node('Water'),h,.56); level(node('Oil'),.108*state.oil/40,.56+h);
      state.cups.forEach((cup,i)=>{
        fills[i][0](0,cup.water);
        fills[i][1](cup.water,cup.oil);
      });
    }
    if(q==='salt-sand') {
      const {Sample,Bottle,Paper,Dish}=state.mass;
      level(node('BottleFill'),.28*Bottle.water/50);
      level(node('SampleFill'),.10*(Sample.sand+Sample.saltSolid)/20+.13*Sample.water/50);
      level(node('Residue'),.036*(Paper.sand+Paper.saltSolid)/12,.292);
      level(dishSand,.023*Dish.sand/12);
      level(node('Brine'),.067*Dish.water/50,.013+.023*Dish.sand/12);
      node('Crystals').visible=Dish.saltSolid>.001;
      node('Crystals').scale.setScalar(Math.cbrt(Dish.saltSolid/8));
    }
    if(q==='clean-water') {
      level(node('MudFill'),.19*state.mud/100);
      fillBeaker(0,state.filtrate,filtrateColor.set(0x92d7e8).lerp(mudColor,state.turbidity/100));
    }
    drawGrains?.(state,t);
    puddle.visible=!!state.puddle;
    if(puddle.visible) {
      const radius=Math.min(.34,.035+.028*Math.sqrt(state.mass?state.mass.bench.water:state.spilledMl));
      puddle.scale.set(radius,1,radius*.72);
      puddle.position.set(clamp(state.puddle.x,bounds.xMin+radius,bounds.xMax-radius),floorY+.003,
        clamp(state.puddle.z,bounds.zMin+radius,bounds.zMax-radius));
    }
    dots.forEach((m,i)=>{
      m.visible=!!state.steaming;
      if(!m.visible)return;
      const f=(t*.8+i/dots.length)%1;
      m.position.copy(pos(items.Dish)).add(v(.08*Math.sin(i*2+f),.10+.38*f,.07*Math.cos(i)));
      m.material.color.set(0xe9f4f3); m.scale.setScalar(.009+.008*f);
    });
    while(jets.length<state.streams.length)jets.push(waterJet(effects,'Mixture'+jets.length,bag));
    jets.forEach((draw,i)=>{
      const flow=state.streams[i];
      if(!flow)return draw(null);
      const {from,receiver,color}=flow;
      // Split the changing head between speed and area. The radius is
      // magnified for display, but relative r²v follows the measured flow.
      const head=flow.rate && state.opening>0?Math.cbrt(flow.rate/(24*state.opening)):1;
      const radius=receiver==='Column'||receiver==='Paper'?.022:
        flow.rate?.018*Math.sqrt(state.opening)*head:.015;
      draw(from,surface(flow),t,radius,receiver==='Beaker'?filtrateColor:color,1,.84*head);
    });
  }
  const mixedColor=new THREE.Color(0xd4cf98);
  const mudColor=new THREE.Color(0x815a38);
  const [title,guide]=s.lessons[q];
  for(const [label,x] of labels[q]) bench.createPlaque(label,'#27545e',x,.13,q==='clean-water' ? .68 : .18,.51,.10,-1);
  const board=bench.createWallBoard(0,1.06,-1.33,2.70,.53);
  const plane=new THREE.Plane(), hit=v();
  let drag=null,previous,disposed=false;
  // Raise the carried pieces before reaching the rim, including on one-finger drags.
  const magnetHeight=p=>.235+.29*clamp((.89-Math.hypot(p.x-.99,p.z-centerZ))/.32,0,1);
  function adjust(dx,dy) {
    if(!drag?.goal) return;
    if(drag.id==='Valve') {
      if(dx) {drag.moved=true;lab.setOpening(state.opening+dx*.012);}
      return;
    }
    if(dy && drag.id!=='Paper') {
      drag.manualHeight=true;
      drag.goal.y=clamp(drag.goal.y-dy*.006,floorY,1.5);
      lab.move(drag.goal);
    }
    if(dx) {
      drag.manualTilt=true;
      lab.setTilt(drag.id,items[drag.id].tilt+dx*.018);
    }
  }
  const unbind=bindSafePointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    pickMiss(ray,e) {
      if(q!=='magnet-sort' || e.pointerType!=='touch') return;
      const rect=canvas.getBoundingClientRect();
      let best=14,picked;
      for(const part of Object.values(items)) {
        const point=v().copy(pos(part)),screen=point.clone().project(bench.camera);
        const distance=Math.hypot(rect.left+(1+screen.x)*rect.width/2-e.clientX,
          rect.top+(1-screen.y)*rect.height/2-e.clientY);
        if(distance<best) {best=distance;picked={part:part.id,point};}
      }
      return picked;
    },
    onItemDown({part,point}) {
      if(part==='Funnel') { drag={id:part}; return; }
      lab.grab(part);
      const p=v().copy(pos(items[part]));
      plane.setFromNormalAndCoplanarPoint(up,point);
      drag={id:part,offset:p.clone().sub(point),goal:p,moved:false};
      if(part==='Valve') return;
      if(['Bottle','Sample','Mud'].includes(part)) p.y=1.04;
      else if(part==='Magnet') p.y=magnetHeight(p);
      else if(s.meshPitch[part]) p.y=p.y>.4 && lab.grains.length?p.y+.012:.70;
      else if(media[part]) p.y=.98;
      else if(part==='Paper') p.y=items.Paper.home.y;
      else if(part.startsWith('Cup') || part==='Beaker') p.y=.12;
      else if(part==='Dish') p.y=.24;
      else p.y=.45;
      lab.move(p);
    },
    onItemMove(ray,e,dx,dy) {
      if(!drag) return;
      if(drag.id==='Funnel') lab.disturb(Math.hypot(dx,dy)/70);
      else if(drag.id==='Valve') {
        if(dx || dy) {drag.moved=true; lab.setOpening(state.opening+(dx-dy)*.012);}
      } else {
        if(e.altKey) adjust(0,dy);
        else if(ray.ray.intersectPlane(plane,hit)) {
          drag.goal.x=hit.x+drag.offset.x; drag.goal.z=hit.z+drag.offset.z;
          if(drag.id==='Magnet' && !drag.manualHeight) drag.goal.y=magnetHeight(drag.goal);
        }
        lab.move(drag.goal);
      }
    },
    onTilt(sign) {
      if(!drag?.goal) return;
      if(drag.id==='Valve') {drag.moved=true;lab.setOpening(state.opening+sign*.10);}
      else {drag.manualTilt=true;lab.setTilt(drag.id,items[drag.id].tilt+sign*Math.PI/15);}
    },
    onItemUp(cancelled) {
      if(drag?.id==='Valve' && !cancelled && !drag.moved) lab.toggleValve();
      drag=null;lab.release(cancelled);bench.showHand(null);
    },
  });
  let lastLive;
  function render(now) {
    if(drag && !drag.manualTilt && ['Bottle','Sample','Mud'].includes(drag.id)) {
      const source=items[drag.id],p=pos(source);
      const receivers=drag.id==='Bottle'?[pos(items.Sample)]:q==='sieve'?
        [pos(items.Coarse),pos(items.Fine)]:[items.Paper?v().copy(pos(items.Paper)).add(v(0,.42,0)):v(0,.78,centerZ)];
      const receiver=receivers.find(r=>p.y>r.y+.17 && Math.abs(p.z-r.z)<.12 &&
        Math.abs(Math.abs(p.x-r.x)-source.height)<.10);
      lab.setTilt(drag.id,receiver ? Math.sign(receiver.x-p.x)*1.25 : 0);
    }
    lab.step((now-(previous??now))/1000); previous=now;
    visuals(now/1000);
    if(state.held) {
      const p=pos(items[state.held]);
      bench.showHand({x:p.x+.06,y:p.y+.08,z:p.z+.05,pose:'grab'});
    }
    let reading=state.saved.entries.filter(Boolean).at(-1) || '기구를 잡아 실험하세요.';
    if(q==='clean-water') reading='여과액 '+fmt(state.filtrate)+' mL · 상대 탁도 '+(state.filtrate?Math.round(state.turbidity):'–');
    if(q==='layers') reading='남은 물 '+state.water.toFixed(1)+' mL · 기름 '+state.oil.toFixed(1)+' mL';
    if(q==='salt-sand') reading='접시 '+state.temperature.toFixed(0)+' °C · 고체 소금 '+state.mass.Dish.saltSolid.toFixed(1)+' g';
    const live=measurements(q,state);
    if(lastLive!==live) { options.onLiveReading?.(live); lastLive=live; }
    if(q==='magnet-sort') reading='수거함 철 '+state.iron+'개 · 플라스틱 '+state.plastic+'개';
    if(q==='sieve') reading='받침 모래 '+(state.inventory.bin[0]+state.inventory.bin[1])+'개 · 밖에 떨어진 알갱이 '+state.spilledGrains+'개';
    const lines=[state.warning||reading,'관찰 기록 '+state.saved.entries.filter(Boolean).length+' / '+state.saved.entries.length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    bench.renderer.render(bench.scene,bench.camera);
  }
  return experimentLoop(bench,render,()=>drag || moving(lab.physics.world) || state.streams.length || state.grainFlows.length ||
    state.mixing>0 || state.columnWater>0 ||
    (q==='salt-sand' && (state.mass.Dish.water>0 ||
      Math.abs(state.temperature-(state.onHeater?100:20))>.05 ||
      Object.values(state.mass).some(m=>m.saltSolid>0 && m.saltDissolved+.0001<.36*m.water))),
    ()=>{previous=undefined;},{eyeLevel(){bench.cameraRig.setView({azimuth:.10,polar:1.45,distanceRatio:.86,targetWorld:{x:0,y:.40,z:0}});},
    adjust,refill:lab.refill,toggleValve:lab.toggleValve,resetCamera:bench.cameraRig.reset,
    resetApparatus(){drag=null;lab.reset();bench.showHand(null);options.onHint?.(guide);},
    dispose(){
      if(disposed) return;
      disposed=true;unbind();lab.dispose();bag.dispose();bench.dispose();
    }});
}

export const mountG5MixSieve3D=(canvas,options)=>mount(canvas,'sieve',options);
export const mountG5MixMagnet3D=(canvas,options)=>mount(canvas,'magnet-sort',options);
export const mountG5MixLayers3D=(canvas,options)=>mount(canvas,'layers',options);
export const mountG5MixSaltSand3D=(canvas,options)=>mount(canvas,'salt-sand',options);
export const mountG5MixCleanWater3D=(canvas,options)=>mount(canvas,'clean-water',options);
