import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { heaterBench, sceneGravity } from '../physics/pressure-weights.js';
import { chamberFloor, chamberSpan } from '../physics/piston3d.js';

const top = heaterBench.top;
export const cylinderSeats = {
  stand: new THREE.Vector3(0, top + 1.282 + .055, 0),
  plate: new THREE.Vector3(-2.32, top + 1.282 + .38, 0),
};
const socket = new THREE.Vector3(-4.01, top + .47, .13);
const loosePlug = new THREE.Vector3(-3.67, top + .12, 1.02);
const wireExit = new THREE.Vector3(-3.23, top + .14, -.55);
const clamp = THREE.MathUtils.clamp;

export function makeCylinderHotplate(scene, { surface, worktop, project, raycaster, aimAt, read, write, contact, hint, schedule, moveBody }) {
  const root = new THREE.Group();
  scene.add(root);
  const finishes = new Map();
  function material(color) {
    if (!finishes.has(color)) finishes.set(color, new THREE.MeshStandardMaterial({ color, roughness: .44, metalness: .21 }));
    return finishes.get(color);
  }
  function part(parent, geometry, color, x = 0, y = 0, z = 0) {
    const mesh = new THREE.Mesh(geometry, material(color));
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  const box = (w,h,d,r=.035) => new RoundedBoxGeometry(w,h,d,2,r);
  const disc = (a,b,h) => new THREE.CylinderGeometry(a,b,h,48);
  const textures = [];
  const grain = document.createElement('canvas');
  grain.width = 768; grain.height = 256;
  const wood = grain.getContext('2d');
  wood.fillStyle = '#dcceb9'; wood.fillRect(0,0,768,256);
  for (let y=1;y<255;y+=3) {
    wood.beginPath(); wood.strokeStyle = 'rgba(115,88,65,'+(.06+.03*Math.sin(y))+')'; wood.lineWidth = .7;
    wood.moveTo(0,y); wood.bezierCurveTo(200,y+3*Math.cos(y),420,y-6,768,y+Math.sin(y)*2); wood.stroke();
  }
  const woodMap = new THREE.CanvasTexture(grain);
  woodMap.colorSpace = THREE.SRGBColorSpace; textures.push(woodMap);
  worktop.material.map=woodMap; worktop.material.color.set('#ffffff');
  worktop.material.roughness=.84; worktop.material.metalness=.02;
  function label(parent, text, x, y, z, w, h, angle = -.52) {
    const canvas = document.createElement('canvas');
    canvas.width = 420; canvas.height = 95;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#e8efea'; ctx.fillRect(0,0,420,95);
    ctx.fillStyle = '#273b43'; ctx.font = 'bold 57px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text,210,49);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    textures.push(texture);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w,h), new THREE.MeshBasicMaterial({map:texture, side:THREE.DoubleSide}));
    parent.add(mesh); mesh.position.set(x,y,z); mesh.rotation.x = angle;
    return mesh;
  }
  const stove = new THREE.Group();
  stove.position.set(cylinderSeats.plate.x, top, 0);
  root.add(stove);
  for (const x of [-.78,.78]) for (const z of [-.72,.77]) part(stove, disc(.085,.085,.08),'#31474d',x,.04,z);
  part(stove, box(2.12,.22,2.12,.075),'#426879',0,.17,0);
  const heatingSurface = part(stove,disc(.94,.97,.10),'#66757b',0,.33,0);
  const ringMaterial = new THREE.MeshStandardMaterial({color:0x424a4c, metalness:.4,roughness:.48});
  for (const radius of [.30,.47,.64,.80]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius,.014,8,54),ringMaterial);
    ring.rotation.x = -Math.PI/2; ring.position.y = .382; stove.add(ring);
  }
  const panel = new THREE.Group();
  panel.position.set(0,.20,1.06); panel.rotation.x=-.42; stove.add(panel);
  part(panel,box(2,.38,.15),'#294552');
  const rocker = new THREE.Group();
  rocker.position.set(-.64,.01,.11); panel.add(rocker);
  part(rocker,box(.39,.25,.09,.035),'#152b36');
  const switchFace = part(rocker,box(.295,.195,.10,.025),'#bc5845',0,0,.055);
  part(switchFace,box(.032,.055,.005,.002),'#fbecce',0,.046,.053);
  const indicator = part(panel,disc(.052,.052,.032),'#405057',-.34,.10,.10);
  indicator.rotation.x=Math.PI/2;
  indicator.material = new THREE.MeshStandardMaterial({color:'#526765',emissive:'#e7a539',emissiveIntensity:0});
  const knob = new THREE.Group(); knob.position.set(.62,0,.16); panel.add(knob);
  const barrel = part(knob,disc(.175,.185,.20),'#a6babe'); barrel.rotation.x=Math.PI/2;
  part(knob,box(.032,.12,.02,.008),'#203843',0,.064,.107);
  for (let i=0;i<=8;i++) {
    const a=(-.76+i*.19)*Math.PI, tick=part(panel,box(.018,.044,.012,.004),'#e9f1e8',.62+.22*Math.sin(a),.218*Math.cos(a),.086);
    tick.rotation.z=-a;
  }
  const displayCanvas = document.createElement('canvas');
  displayCanvas.width = 384; displayCanvas.height = 116;
  const displayInk = displayCanvas.getContext('2d');
  const displayTexture = new THREE.CanvasTexture(displayCanvas);
  displayTexture.colorSpace = THREE.SRGBColorSpace; textures.push(displayTexture);
  const display = new THREE.Mesh(new THREE.PlaneGeometry(.57,.17),new THREE.MeshBasicMaterial({map:displayTexture}));
  display.position.set(.01,0,.084); panel.add(display);
  let displayValue;
  part(root,disc(.97,.99,.055),'#657b7d',0,top+.0275,0);
  label(root,'실린더 받침',0,top+.025,1.17,.94,.20,-Math.PI/2.9);
  const outlet = part(root,box(.66,.62,.30,.06),'#dce3da',socket.x,top+.32,-.06);
  const face = part(outlet,disc(.235,.235,.05),'#8d9a95',0,.15,.17); face.rotation.x=Math.PI/2;
  for (const x of [-.085,.085]) {
    const hole = part(outlet,disc(.04,.04,.012),'#273740',x,.15,.202);
    hole.rotation.x=Math.PI/2;
  }
  label(root,'콘센트',socket.x,top+.05,.43,.63,.15,-.83);
  const plug = new THREE.Group(); root.add(plug);
  part(plug,box(.32,.235,.32,.05),'#efaf59');
  for (const x of [-.085,.085]) {
    const pin = part(plug,disc(.029,.029,.15),'#a6aa9f',x,0,-.224); pin.rotation.x=Math.PI/2;
  }
  part(plug,box(.14,.14,.19,.035),'#394c52',0,0,.20);
  const connectedPlug = socket.clone(); connectedPlug.z+=.17;
  const cable = part(root,new THREE.BufferGeometry(),'#38474d');
  const previousCable = new THREE.Vector3(Infinity,0,0);
  const plateCenter = new THREE.Vector3(cylinderSeats.plate.x, top+.38, 0);
  const standCenter = new THREE.Vector3(0, top+.055, 0);
  let held, landing, fallingPlug, vessel, shell, colliderPosition;
  const dragPlane = new THREE.Plane();
  const tabletopPlane = new THREE.Plane(new THREE.Vector3(0,1,0),-loosePlug.y);
  const intersection = new THREE.Vector3(), normal = new THREE.Vector3(0,0,1);
  const worldPosition = new THREE.Vector3();
  const rockerCenter = new THREE.Vector3(), knobCenter = new THREE.Vector3();
  const picks=[plug,rocker,knob];
  const points = { plug:plug.position, socket, rocker:rockerCenter, dial:knobCenter, vessel:null, plate:plateCenter, stand:standCenter };
  function setCylinderPosition(p) {
    vessel.position.copy(p);
    if (!colliderPosition || !colliderPosition.equals(p)) {
      colliderPosition ??= new THREE.Vector3();
      colliderPosition.copy(p);
      moveBody(p);
    }
  }
  function anchors() {
    if (!vessel) return;
    rocker.getWorldPosition(rockerCenter); knob.getWorldPosition(knobCenter);
    for (const [id, position] of Object.entries(points)) {
      const {x,y} = project(position);
      const key = '--part-'+id+'-';
      const left = x.toFixed(2)+'px', upper = y.toFixed(2)+'px';
      if(surface.style.getPropertyValue(key+'x')!==left) surface.style.setProperty(key+'x',left);
      if(surface.style.getPropertyValue(key+'y')!==upper) surface.style.setProperty(key+'y',upper);
    }
  }
  function paint(now) {
    const state = read();
    if (vessel && landing) {
      const seconds=(now-landing.start)/1000, portion = Math.min(1,seconds/landing.duration);
      const p = intersection.lerpVectors(landing.from,landing.to,portion);
      p.y=Math.max(landing.to.y,landing.from.y-.5*sceneGravity*seconds*seconds);
      setCylinderPosition(p);
      if(portion===1) {
        write({cylinderSeat:landing.seat});
        landing=null;
        contact(false);
      } else schedule();
    } else if(vessel && held?.id!=='vessel') setCylinderPosition(cylinderSeats[state.cylinderSeat] ?? cylinderSeats.stand);
    if(held?.id!=='plug') {
      const {plugPosition: saved} = state;
      if(state.plugged) plug.position.copy(connectedPlug);
      else if(fallingPlug) {
        const dt=Math.max(0,(now-fallingPlug.at)/1000);
        plug.position.lerpVectors(fallingPlug.from,fallingPlug.to,Math.min(dt/fallingPlug.duration,1));
        plug.position.y=Math.max(loosePlug.y,fallingPlug.from.y-.5*sceneGravity*dt*dt);
        if(dt>=fallingPlug.duration) fallingPlug=null; else schedule();
      } else if(Number.isFinite(saved?.x) && Number.isFinite(saved?.z)) {
        plug.position.set(clamp(saved.x,-4.38,-2.95),loosePlug.y,clamp(saved.z,.44,1.34));
      } else plug.position.copy(loosePlug);
      plug.rotation.y=state.plugged?0:-.54;
    }
    if(!previousCable.equals(plug.position)) {
      previousCable.copy(plug.position);
      const end=plug.position.clone(); end.z+=.24;
      const path=new THREE.CatmullRomCurve3([wireExit, new THREE.Vector3(-3.65,top+.045,-.72),
        new THREE.Vector3(-4.35,top+.045,-.40),new THREE.Vector3(-4.43,top+.05,.89),
        new THREE.Vector3(end.x-.17,Math.max(top+.06,end.y-.16),end.z+.25),end]);
      cable.geometry.dispose();
      cable.geometry=new THREE.TubeGeometry(path,38,.035,7,false);
    }
    switchFace.rotation.x=state.heaterOn?-.24:.24;
    knob.rotation.z=(.76-state.power*.0152)*Math.PI;
    indicator.material.emissiveIntensity=state.heaterOn && state.plugged ? 1 : 0;
    indicator.material.color.set(state.heaterOn && state.plugged?'#ffbd53':'#445957');
    const warm=clamp((state.plateTemp-20)/50,0,1);
    heatingSurface.material.color.setRGB(.21+warm*.06,.25+warm*.012,.25-warm*.018);
    const measured = state.plugged && state.heaterOn ? state.plateTemp.toFixed(1)+' °C' : '';
    if (measured !== displayValue) {
      displayValue = measured;
      displayInk.fillStyle = '#1c3337'; displayInk.fillRect(0,0,384,116);
      displayInk.fillStyle = '#caefbb'; displayInk.font = 'bold 75px monospace';
      displayInk.textAlign = 'center'; displayInk.textBaseline = 'middle';
      displayInk.fillText(measured,192,60); displayTexture.needsUpdate = true;
    }
  }
  function seatAt(x,y) {
    const rect=surface.getBoundingClientRect();
    if(x<rect.left||y<rect.top||x>rect.right||y>rect.bottom) return null;
    return Object.keys(cylinderSeats).find(id=>Math.abs(vessel.position.x-cylinderSeats[id].x)<.85) ?? null;
  }
  function releaseVessel(seat) {
    const to=cylinderSeats[seat], from=vessel.position.clone();
    from.y=Math.max(from.y,to.y+.035);
    landing={start:performance.now(), duration:Math.max(.03,Math.sqrt(2*(from.y-to.y)/sceneGravity)),from,to,seat};
    schedule();
  }
  function hit(x,y) {
    aimAt(x,y);
    const choices=shell?[...picks,shell]:picks;
    let node=raycaster.intersectObjects(choices,true)[0]?.object;
    while(node && !choices.includes(node)) node=node.parent;
    if(node) return node===plug?'plug':node===rocker?'rocker':node===knob?'dial':'vessel';
    // Preserve a fingertip-sized hit area around small front-panel hardware.
    const rect=surface.getBoundingClientRect();
    let nearest=null, distance=12;
    for(const id of ['rocker','dial','plug']) {
      const point=project(points[id]);
      const delta=Math.hypot(x-rect.left-point.x,y-rect.top-point.y);
      if(delta<distance) { nearest=id; distance=delta; }
    }
    return nearest;
  }
  function start(x,y) {
    if(!vessel||landing) return false;
    const id=hit(x,y);
    if(!id) return false;
    if(id==='plug') fallingPlug=null;
    const value=read();
    held={id, x, y, origin: id==='plug'?plug.position.clone():vessel.position.clone(), value, moved:false};
    dragPlane.setFromNormalAndCoplanarPoint(normal,held.origin);
    raycaster.ray.intersectPlane(dragPlane,intersection);
    held.offset=held.origin.clone().sub(intersection);
    surface.dataset.dragging=id;
    hint('');
    return true;
  }
  function isAtSocket(x,y) {
    const rect=surface.getBoundingClientRect(), p=project(socket), edge=project(new THREE.Vector3(socket.x+.24,socket.y,socket.z));
    const radius=Math.max(16,Math.abs(p.x-edge.x)*1.9);
    return Math.hypot(x-rect.left-p.x,y-rect.top-p.y)<=radius;
  }
  function move(x,y) {
    if(!held) return;
    const {id,value}=held;
    const dx=x-held.x, dy=y-held.y;
    if(!held.moved && Math.hypot(dx,dy)<3) return;
    if(!held.moved) {
      held.moved=true;
      if(id==='vessel') contact(true);
      if(id==='plug' && value.plugged) write({plugged:false});
    }
    if(id==='dial') {
      const rect=surface.getBoundingClientRect(), center=project(knob.getWorldPosition(worldPosition));
      const cx=rect.left+center.x, cy=rect.top+center.y;
      let change;
      if(Math.hypot(held.x-cx,held.y-cy)>6 && Math.hypot(x-cx,y-cy)>6) {
        const a=Math.atan2(y-cy,x-cx);
        const before=held.angle??Math.atan2(held.y-cy,held.x-cx);
        held.turn=(held.turn??0)+Math.atan2(Math.sin(a-before),Math.cos(a-before));
        held.angle=a;
        change=held.turn/(Math.PI*1.52)*100;
      } else change=(dx-dy)*100/Math.max(52,rect.height*.28);
      const power=clamp(Math.round((value.power+change)/5)*5,0,100);
      if(power!==read().power) write({heaterPower:power});
    } else if(id==='vessel'||id==='plug') {
      aimAt(x,y);
      if(!raycaster.ray.intersectPlane(dragPlane,intersection)) return;
      intersection.add(held.offset);
      if(id==='vessel') {
        intersection.set(clamp(intersection.x,-2.85,.52),clamp(intersection.y+.50,cylinderSeats.plate.y+.13,1.14),0);
        setCylinderPosition(intersection);
      } else {
        plug.position.set(clamp(intersection.x,-4.38,-2.95),clamp(intersection.y,top+.12,top+1.3),loosePlug.z);
        if(isAtSocket(x,y)) plug.position.copy(connectedPlug);
        plug.rotation.y=0;
      }
    }
    schedule();
  }
  function finish(x,y,cancelled) {
    if(!held) return;
    if(!cancelled) move(x,y);
    const {id,moved,value}=held;
    held=null;
    delete surface.dataset.dragging;
    if(id==='rocker'&&!cancelled&&!moved) write({heaterOn:!value.heaterOn});
    if(id==='plug'&&moved) {
      const plugged=cancelled?value.plugged:isAtSocket(x,y);
      if(cancelled||plugged) write({plugged});
      else {
        aimAt(x,y);
        const drop=raycaster.ray.intersectPlane(tabletopPlane,intersection);
        const target=new THREE.Vector3(clamp(drop?.x??plug.position.x,-4.38,-2.95),loosePlug.y,clamp(drop?.z??plug.position.z,.44,1.34));
        const from=plug.position.clone();
        fallingPlug={from,to:target,at:performance.now(),duration:Math.max(.04,Math.sqrt(2*Math.max(0,from.y-loosePlug.y)/sceneGravity))};
        write({plugged:false,plugPosition:{x:target.x,z:target.z}});
      }
    }
    if(id==='vessel'&&moved) {
      const seat=cancelled?null:seatAt(x,y);
      if(!cancelled&&!seat) hint('실린더 바닥이 가열판이나 받침대 중앙에 오도록 놓으세요.');
      releaseVessel(seat??value.cylinderSeat);
    }
    schedule();
  }
  function key(id,direction=0) {
    if(!vessel||held||landing) return;
    const value=read();
    if(id==='plug') write({plugged:!value.plugged});
    if(id==='rocker') write({heaterOn:!value.heaterOn});
    if(id==='dial') write({heaterPower:clamp(value.power+direction*5,0,100)});
    if(id==='vessel') {
      contact(true); vessel.position.y=Math.max(vessel.position.y+.58,.85);
      releaseVessel(value.cylinderSeat==='plate'?'stand':'plate');
    }
    schedule();
  }
  function bind(rig,glass) {
    vessel=rig; shell=glass; points.vessel=rig.position;
    const scale = document.createElement('canvas');
    scale.width=128; scale.height=1024;
    const ink=scale.getContext('2d'), margin=33;
    ink.fillStyle='#dae4e0'; ink.fillRect(0,0,scale.width,scale.height);
    ink.fillStyle='#19363e'; ink.font='bold 47px system-ui'; ink.textAlign='right'; ink.textBaseline='middle';
    for(const ml of [0,25,50,75,100]) ink.fillText(String(ml),123,margin+(100-ml)/100*(scale.height-2*margin));
    const map=new THREE.CanvasTexture(scale);
    map.colorSpace=THREE.SRGBColorSpace; textures.push(map);
    const h=chamberSpan*scale.height/(scale.height-2*margin);
    const marks=new THREE.Mesh(new THREE.PlaneGeometry(.20,h),new THREE.MeshBasicMaterial({map}));
    marks.position.set(-.76,chamberFloor+chamberSpan/2,.472);
    vessel.add(marks);
    setCylinderPosition(cylinderSeats[read().cylinderSeat]??cylinderSeats.stand);
  }
  return { root, textures, anchors, paint, start, move, finish, key, bind,
    get busy() { return !!landing || !!held; },
  };
}
