import test from 'node:test';
import assert from 'node:assert/strict';
import {town,rain,river,plan,fieldRecord,infrared,irTau,respond,waterTau,lensAt,immersion,
  sight,bearing,waterBalance,deck,rowZ,reportZ,widths,blocks,revision} from '../app/physics/fieldEvidence.js';
import {surveyLab} from '../app/physics/fieldSurvey.js';
import {record} from '../app/physics/g6Term2BUnit3d.js';

function close(a,b){assert.ok(Math.abs(a-b)<1e-7,a+' != '+b);}
function tick(lab,seconds=1){
  const frames=Math.round(seconds*32);
  for(let k=0;k<frames;k++)lab.step(seconds/frames);
}
function place(lab,id,x,z,y=lab.s.pose[id].y){
  assert.ok(lab.grab(id));
  lab.move({x,y,z});lab.release();tick(lab,1.65);
}
function rack(lab,id='Garden'){
  place(lab,id,0,rowZ,.67);
  assert.equal(lab.s.tray,id);
}
function verify(lab,expected){
  const {q,saved}=lab.s;
  const clean=record(q,JSON.parse(JSON.stringify(saved)));
  assert.equal(clean.ready,expected);
  assert.deepEqual(clean,saved);
}
test('thermometer measures a disk and cannot score a mixed edge',()=>{
  const p={x:.96,y:.60,z:-.15};
  const measurement=infrared(p,14);
  assert.equal(measurement.zone,2);assert.equal(measurement.target,44);
  close(measurement.height/measurement.diameter,10);
  const edge=infrared({...p,x:.52},14);
  assert.ok(edge.edge&&edge.zone===-1&&edge.target<44&&edge.target>25);
  assert.equal(infrared({...p,x:.52,y:.25},14).zone,2);
  close(respond(0,100,.5,irTau),95);close(respond(0,100,20,waterTau),90);
});
test('three stable measurements in reverse order compare only with equal hour and height',()=>{
  const l=surveyLab(town);
  for(const x of [.96,0])place(l,'Thermometer',x,-.17);
  l.configure('hour',11);place(l,'Thermometer',-.96,-.17);
  assert.ok(l.s.saved.mixed);verify(l,false);
  l.configure('hour',14);tick(l,2);verify(l,true);
  assert.deepEqual(l.s.saved.notes.map(n=>n.temperature),[28,34,44]);
  place(l,'Thermometer',0,-.2,.68);verify(l,false);
  place(l,'Thermometer',0,-.2,.6);verify(l,true);
  const restored=surveyLab(town,l.s.saved);verify(restored,true);
  close(restored.s.temperature,34);
  restored.clear();tick(restored,2);assert.ok(restored.s.saved.entries.every(v=>!v));
  restored.observe();tick(restored,2);assert.ok(restored.s.saved.entries[1]);
});
test('hover, invalid centre, cancel and a short exposure do not become a new reading',()=>{
  const l=surveyLab(town);
  l.grab('Thermometer');l.move({x:.965,z:0,y:.67});tick(l,2);
  assert.ok(l.s.temperature>43);assert.ok(!l.s.saved.entries[2]);
  l.release(true);close(l.s.temperature,25);close(l.s.pose.Thermometer.z,.754);
  place(l,'Thermometer',.496,-.2);
  l.grab('Thermometer');l.move({x:.96,z:0,y:.72});l.release();tick(l,.18);
  assert.ok(l.s.saved.entries.every(v=>!v));
});
test('each droplet is in one volume at a time over the complete delivery interval',()=>{
  for(const x of [0,.11,-.186,.66])for(const amount of [5,15,30,60])for(const percent of [0,1,49,50,69,100]){
    const cfg={nozzle:{x,y:1.04,z:rowZ},amount,percent};
    let last=0;
    for(let t=0;t<=5;t+=.033){
      const b=waterBalance(cfg,t);
      close(b.emitted,b.airborne+b.collected+b.routing+b.infiltrated+b.missed);
      close(b.caught,b.infiltrated+b.runoff);
      assert.ok(b.collected>=last-1e-7&&b.collected<=amount);
      if(t<b.fall)close(b.caught,0);
      if(t<b.fall+.64)close(b.collected,0);
      last=b.collected;
    }
    const b=waterBalance(cfg,6);close(b.routing+b.airborne,0);
    if(x===0)close(b.collected,amount*(.9-.007*percent));
    else assert.ok(b.missed>0);
  }
});
test('identical rain for any two distinct percentages; a mismatched pair stays in the notebook',()=>{
  for(const amount of [5,15,30,47,60]){
    const l=surveyLab(rain);rack(l,'Paving');
    l.startRain(amount);tick(l,5);verify(l,false);close(l.s.flow.collected,amount*.9);
    place(l,'Paving',.64,.675,.64);rack(l);
    l.startRain(amount===30?15:30);tick(l,5);assert.ok(l.s.saved.mixed);verify(l,false);
    l.startRain(amount);tick(l,5);verify(l,true);close(l.s.flow.collected,amount*.2);
    l.configure('garden',59);l.startRain();tick(l,5);verify(l,true);
    l.configure('garden',23);l.startRain();tick(l,5);
    assert.deepEqual(l.s.saved.notes.map(n=>n.percent),[59,23]);verify(l,true);
  }
});
test('rain is controlled by placement, pause, cancel, stop, moving the nozzle and changed area',()=>{
  const l=surveyLab(rain);
  l.startRain();assert.equal(l.s.run,null);
  rack(l);l.startRain(15);tick(l,1.5);
  const state={...l.s.flow};
  for(const id of ['Garden','Paving','Sprayer']){
    l.grab(id);l.move({x:.26,y:1.08,z:-.3});tick(l,1);l.release(true);
    assert.deepEqual(l.s.flow,state);
  }
  l.begin('garden');l.preview('garden',51);tick(l,5);l.commit(true);
  assert.equal(l.s.cfg.garden,100);assert.deepEqual(l.s.flow,state);
  l.pause();tick(l,1.4);assert.deepEqual(l.s.flow,state);
  const r=surveyLab(rain,l.s.saved);
  assert.ok(r.s.run.paused);r.pause();tick(r,5);
  close(r.s.flow.collected,3);
  r.clear();tick(r,1);assert.ok(r.s.saved.entries.every(v=>!v));
  r.observe();assert.ok(r.s.saved.notes[0]);
  l.pause();tick(l,.25);close(l.s.flow.elapsed,state.elapsed+.25);
  l.pause(true);tick(l,6);assert.ok(!l.s.flow.done);
  l.startRain();tick(l,1.1);l.configure('garden',40);assert.equal(l.s.run,null);
  place(l,'Sprayer',.24,rowZ);l.startRain();tick(l,5);
  assert.ok(l.s.flow.missed>0);assert.ok(l.s.saved.entries.every(v=>!v));
});
test('released tray falls under gravity, unsupported and stacked trays cannot start a full trial',()=>{
  const l=surveyLab(rain);
  l.grab('Garden');l.move({x:0,y:.612,z:rowZ});l.release();
  l.step(.05);close(l.s.pose.Garden.y,.612-.5*9.81*.05**2);
  l.startRain();assert.equal(l.s.run,null);tick(l);close(l.s.pose.Garden.y,deck);
  place(l,'Paving',0,rowZ,.73);l.startRain();assert.equal(l.s.run,null);
  place(l,'Paving',.62,.678,.68);l.startRain();tick(l,.68);
  const t=l.s.run.elapsed;
  l.grab('Garden');l.move({x:0,y:.71,z:rowZ});l.release();l.step(.35);
  close(l.s.run.elapsed,t);l.step(.02);close(l.s.run.elapsed,t+.02);
  place(l,'Garden',-.62,.675,.66);assert.equal(l.s.run,null);
});
test('level sights track instrument position; staff readings compare only from a common setup',()=>{
  const p={x:-.93,z:-.125,y:.326};
  for(const i of [0,1]){
    const aim=bearing(p,i);
    close(sight(p,aim).metres,i?.43:1.63);assert.equal(sight(p,aim+4).index,-1);
    assert.equal(sight({...p,z:.55},aim).index,-1);
  }
  const l=surveyLab(river);
  place(l,'Survey',p.x,p.z,p.y);l.aim(1);tick(l);
  assert.ok(l.s.saved.notes[1]);
  place(l,'Survey',p.x,p.z,.392);close(l.s.saved.notes[1].metres,.76);
  l.configure('angle',0);place(l,'Survey',p.x,p.z,.42);l.aim(0);tick(l);
  assert.ok(l.s.saved.mixed);l.aim(1);tick(l);assert.ok(!l.s.saved.mixed);
  close(l.s.saved.notes[0].metres-l.s.saved.notes[1].metres,1.2);
});
test('river probe requires immersion and equilibration; lens follows height and image centre',()=>{
  const l=surveyLab(river);
  const p={x:0,y:.15,z:-.217};
  close(lensAt(p).gain,2);assert.equal(lensAt({...p,y:.3}).gain,null);
  assert.ok(!immersion({...p,y:-.1}).wet);
  place(l,'Lens',.2,-.19);place(l,'Lens',0,-.2,.29);
  assert.ok(!l.s.saved.entries[2]);
  place(l,'Tester',.99,-.2,-.049);
  assert.ok(!l.s.saved.entries[3]);place(l,'Tester',.99,-.2,-.19);
  assert.ok(l.s.temperature>21.8);assert.ok(!l.s.saved.entries[3]);tick(l,4);
  assert.ok(l.s.saved.entries[3]);
  place(l,'Lens',0,-.213,.15);assert.ok(l.s.saved.entries[2]);
  place(l,'Survey',-.97,-.12);l.aim(1);tick(l);l.aim(0);tick(l);
  verify(l,true);
  const r=surveyLab(river,l.s.saved);verify(r,true);
  close(r.s.temperature,21.8);
  r.clear();tick(r,7);assert.ok(r.s.saved.entries.every(v=>!v));
  place(r,'Tester',-.912,0,-.12);close(r.s.pose.Tester.y,0);
});
test('inconsistent field evidence and legacy notes do not unlock a quest',()=>{
  for(const q of [town,rain,river,plan]){
    const entries=q===plan?['온도계','온도 지도','생태학자']:['A','B','C'];
    const old=record(q,{entries,ready:true});
    assert.deepEqual(old.previous,entries);assert.ok(!old.ready);
    assert.ok(!fieldRecord(q,{revision,q,notes:entries,ready:true}).ready);
  }
  const l=surveyLab(town);
  for(const x of widths)place(l,'Thermometer',x,-.12);
  verify(l,true);
  for(const bad of [{hour:2},{seconds:.1},{point:{x:100,y:.4,z:0}},{temperature:99}]){
    const snap=JSON.parse(JSON.stringify(l.s.saved));Object.assign(snap.notes[0],bad);
    assert.ok(!record(town,snap).ready);
  }
  const r=surveyLab(rain);rack(r);
  for(const percent of [0,42]){r.configure('garden',percent);r.startRain(15);tick(r,5);}
  verify(r,true);
  r.s.saved.notes[0].collected+=.01;assert.ok(!record(rain,r.s.saved).ready);
});
test('every investigation admits different jobs and collaborators, with a coherent question and evidence',()=>{
  for(let topic=0;topic<3;topic++)for(let person=0;person<3;person++)for(let role=0;role<3;role++){
    const l=surveyLab(plan);
    place(l,blocks[2][person],widths[2],reportZ,.55);
    place(l,blocks[1][topic],widths[1],reportZ,.55);
    place(l,blocks[0][topic],widths[0],reportZ,.55);
    verify(l,false);
    l.configure('role',role);verify(l,false);
    l.configure('topic',(topic+1)%3);verify(l,false);assert.ok(l.s.saved.mixed);
    l.configure('topic',topic);verify(l,true);
    assert.ok(l.s.proposal.message.includes(l.s.proposal.task));
    const restored=surveyLab(plan,l.s.saved);verify(restored,true);
    restored.clear();verify(restored,false);
    assert.equal(restored.s.proposal.ids[2],blocks[2][person]);
  }
});
test('mismatched physical item, overlapping evidence, cancelled replacement, removing and restoring a card',()=>{
  const l=surveyLab(plan);
  l.configure('topic',1);l.configure('role',2);
  place(l,'Engineer',.96,reportZ,.5);place(l,'Gauge',-.96,reportZ,.5);
  place(l,'Map',0,reportZ,.5);assert.ok(l.s.saved.mixed);
  place(l,'Volume',0,reportZ,.5);assert.ok(l.s.proposal.stack);verify(l,false);
  place(l,'Map',0,-.08,.44);verify(l,true);
  const snap=JSON.stringify(l.s.saved);
  l.grab('Gauge');l.move({x:.85,y:.37,z:.266});l.release(true);
  assert.equal(JSON.stringify(l.s.saved),snap);verify(l,true);
  place(l,'Volume',0,.366,.59);verify(l,false);
  place(l,'Camera',0,reportZ,.51);assert.ok(l.s.proposal.wrong);verify(l,false);
  l.reset(l.s.saved,true);assert.equal(l.s.cfg.topic,1);assert.ok(!l.s.saved.ready);
  l.reset();assert.equal(l.s.cfg.role,-1);
});

// Exercise the actual Three.js constructors and instrument layout with no
// WebGL context. The visual and pointer tests run separately in a browser.
import * as THREE from 'three';
import {surveyKit} from '../app/labs/g6FieldKit.js';
function instrumentCanvas(){
  const marks=[];
  const context=new Proxy({fillRect:(...args)=>marks.push(args),createRadialGradient:()=>({addColorStop(){}})},
    {get(target,k){return target[k]??(()=>{});}});
  return {width:1,height:1,marks,getContext(){return context;}};
}
for(const q of [town,rain,river,plan])test(q+' builds its real kit, exposes tools and updates the scene without optional scenery',async t=>{
  const document=globalThis.document;
  globalThis.document={createElement:instrumentCanvas};
  t.after(()=>{if(document)globalThis.document=document;else delete globalThis.document;});
  const scene=new THREE.Scene();
  scene.add(new THREE.DirectionalLight());
  const kit=await surveyKit({scene,renderer:{shadowMap:{}},owned:[{},{}],ownedTex:[]},q);
  const lab=surveyLab(q);
  kit.render(lab.s);scene.updateMatrixWorld(true);
  for(const id of Object.keys(lab.s.pose)){
    const tool=kit.parts.find(part=>part.id===id)?.obj;
    assert.ok(tool?.children.length,id);
    assert.ok(!new THREE.Box3().setFromObject(tool).isEmpty());
  }
  if(q!==rain)return;
  const cup=scene.getObjectByName('Collector'),shell=cup.getObjectByName('MeasuringJug');
  const pads=cup.children.filter(m=>m.name==='HandleJoint');
  const grip=cup.getObjectByName('Handle'),world=new THREE.Vector3();
  assert.equal(pads.length,2);
  // Cast through the spout side, centre and handle side. No hidden top
  // disk may intercept the discharge before it reaches the floor.
  for(const x of [-.146,0,.146]){
    const origin=cup.localToWorld(new THREE.Vector3(x,.327,.006));
    const ray=new THREE.Raycaster(origin,new THREE.Vector3(0,-1,0));
    const surface=ray.intersectObject(shell,false)[0];
    close(cup.worldToLocal(surface.point).y,.026);
  }
  for(const part of [grip,...pads]){
    const positions=part.geometry.attributes.position;
    const box=new THREE.Box3();
    for(let i=0;i<positions.count;i++){
      cup.worldToLocal(part.localToWorld(world.fromBufferAttribute(positions,i)));
      assert.ok(Math.hypot(world.x,world.z)>.171,'wet handle');
      box.expandByPoint(world);
    }
    if(part!==grip){
      assert.ok(box.min.x<.174&&box.max.x>grip.position.x);
      close(Math.abs(part.position.y-grip.position.y),grip.geometry.parameters.radius);
    }
  }
  const marks=scene.getObjectByName('Graduations');
  const image=marks.material.map.image;
  const ticks=image.marks.filter(([x])=>x>image.width*.4);
  assert.equal(ticks.length,31);
  const levels=ticks.map(([,y,,h])=>marks.position.y+(.5-(y+h/2)/image.height)*marks.geometry.parameters.height);
  rack(lab);
  for(const [area,litres] of [[100,15],[80,30],[0,60]]){
    lab.configure('garden',area);lab.startRain(litres);
    tick(lab,5);kit.render(lab.s);
    const water=scene.getObjectByName('Runoff');
    const value=lab.s.flow.collected;
    const lo=Math.floor(value/2),f=value/2-lo;
    close(water.position.y+water.scale.y/2,levels[lo]*(1-f)+levels[lo+1]*f);
    const rim=scene.getObjectByName('Waterline');
    close(rim.position.y+rim.scale.y/2,water.position.y+water.scale.y/2);
  }
});

import {createLabCameraRig} from '../app/labs/labCamera3d.js';
import {getApparatusZoom} from '../app/labs/apparatusZoom.js';
import {followWaterline,flowX} from '../app/labs/g6RainStation.js';
test('runoff close-up keeps the entire scale readable at the changing waterline until the observer moves',t=>{
  const canvas={clientWidth:894,clientHeight:516};
  const bounds=new THREE.Box3(new THREE.Vector3(-1.61,-.06,-1.221),new THREE.Vector3(1.61,1.353,1.207));
  const rig=createLabCameraRig(canvas,bounds,{minZoom:.074,maxPolar:Math.PI/2});
  t.after(()=>rig.dispose());
  const follow=followWaterline(canvas,rig),cam=rig.camera;
  const pixel=(y,d)=>new THREE.Vector3(flowX,y,rowZ+d).project(cam).y*canvas.clientHeight/2;
  for(const [w,h] of [[894,516],[290,236],[360,291],[1300,750]]){
    canvas.clientWidth=w;canvas.clientHeight=h;rig.resize();
    for(const litres of [0,3,6,12,13.5,27,54,60]){
      assert.ok(follow(litres));
      const y=.026+.225*litres/60;
      close(cam.position.y,y);
      close(pixel(y,.175),pixel(y,.17));
      close(pixel(y,.175),pixel(y,-.17));
      assert.ok(Math.max(Math.abs(pixel(.026,.175)),Math.abs(pixel(.251,.175)))<h*.47);
      for(const x of [-.212,.28]){
        const end=new THREE.Vector3(flowX+x,.15,rowZ+.015).project(cam);
        assert.ok(Math.abs(end.x)<.96,'spout or handle clipped');
      }
      const world=new THREE.Vector3(flowX,y,rowZ+.175);
      close(world.clone().project(cam).unproject(cam).distanceTo(world),0);
    }
  }
  for(const change of [()=>rig.orbitBy(28,20),()=>rig.panBy(27,14),()=>rig.zoomBy(-80),
    ()=>{const z=getApparatusZoom(canvas);z.zoomFrom(z.getView(),1.24,{x:.5,y:.5});},()=>rig.reset()]){
    rig.reset();
    const update=followWaterline(canvas,rig);
    assert.ok(update(3));
    change();
    const position=cam.position.clone(),projection=cam.projectionMatrix.clone();
    assert.equal(update(54),false);
    assert.ok(position.equals(cam.position)&&projection.equals(cam.projectionMatrix));
  }
});
