import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  addToDish, evaporate, drawnMl, heatSample, dishHasWater, canHeat,
  initialRecord, pinwheelAt, pinwheelAngularSpeed, tideAt
} from '../app/physics/earthSeaUnit3d.js';
import {shoreGoals, shoreReady, shoreResume} from '../app/physics/earthEvidence.js';
import {instrumentBounds} from '../app/labs/earthSeaDetails.js';
import {createTidalHabitat} from '../app/labs/tidalHabitat.js';

test('steam cannot intercept pipette, egg or dial contacts on either side of a mounted dish',()=>{
  for(const k of ['Fresh','Salt']){
    const dish=new THREE.Group();
    dish.name='DishSet'+k;
    const body=new THREE.Mesh(new THREE.CylinderGeometry(.226,.174,.095,48));
    body.name='Dish'+k;
    body.position.y=.0475;
    const vapor=new THREE.InstancedMesh(new THREE.SphereGeometry(1),new THREE.MeshBasicMaterial(),24);
    vapor.visible=false;
    dish.add(body,vapor);
    dish.position.set(k==='Salt'?.64:-.64,.147,.4);
    dish.updateMatrixWorld(true);
    const box=instrumentBounds(dish),v=box.getSize(new THREE.Vector3());
    assert.ok(v.x>.45 && v.x<.47 && v.z<.47 && v.y<.11);
    assert.equal(box.containsPoint(new THREE.Vector3(dish.position.x,.20,.4)),true);
    assert.equal(box.containsPoint(new THREE.Vector3(0,.38,.27)),false);
    assert.equal(box.containsPoint(new THREE.Vector3(dish.position.x+.208,.077,.688)),false);
  }
});

test('each Earth report requires observations in its own exhibit',()=>{
  for(const q of ['surface','area','salt','coast','tides','mudflat']){
    assert.equal(shoreReady(q,{ready:true}),false);
    assert.equal(shoreReady(q,{exhibit:q,ready:true}),false);
  }
});

test('wind belongs to the occupied site regardless of which vane was placed there',()=>{
  const s=initialRecord('surface');
  s.positions.ProbeSea=[-.87,.09,-.10];
  s.rotation.ProbeSea=Math.PI/2;
  assert.equal(pinwheelAt(s,'Land'),'ProbeSea');
  assert.equal(pinwheelAt(s,'Sea'),undefined);
  assert.equal(pinwheelAngularSpeed('Land',2,s.rotation.ProbeSea),0);
  assert.equal(pinwheelAngularSpeed('Land',2,Math.PI),-10);
  s.seen=['Sea','Land'];assert.equal(shoreReady('surface',s),true);
});

test('100 unique tiles and two landed blocks; wrong IDs or duplicates do not count',()=>{
  const s=initialRecord('area');
  s.cells=Array.from({length:99},(_,i)=>i);s.cells.push(51,102);
  s.seen=['BlockSea','BlockLand'];
  assert.equal(shoreReady('area',s),false);
  s.cells.push(99);assert.equal(shoreReady('area',s),true);
  s.seen.pop();assert.equal(shoreReady('area',s),false);
});

test('a student can pour away from the hotplate and run a single small sample',()=>{
  const s=initialRecord('salt');
  addToDish(s,'Salt',5);
  assert.equal(drawnMl(s,'Salt'),5);
  assert.equal(dishHasWater(s,'Salt'),false);
  s.installed=['Salt'];
  assert.equal(dishHasWater(s,'Salt'),true);
  assert.equal(canHeat(s),false);
  const first=heatSample('Salt',20,0,40,3,5);
  assert.equal(first.fraction,1);
  const remaining=evaporate('Salt',1,5);
  assert.ok(Math.abs(remaining.crystals-.179375)<1e-8);
  s.temperatures.Salt=first.temp;s.progress.Salt=1;
  s.seen=['EggSalt','EggFresh'];
  assert.equal(shoreGoals('salt',s)[1][1],false);
  addToDish(s,'Salt',15);
  assert.equal(s.progress.Salt,.25);
  assert.ok(s.temperatures.Salt>20 && s.temperatures.Salt<22);
  const after=evaporate('Salt',s.progress.Salt,20);
  assert.ok(Math.abs(after.water-evaporate('Salt',0,15).water)<1e-9);
  assert.equal(after.crystals,0);
  addToDish(s,'Fresh',20);
  s.installed.push('Fresh');
  assert.equal(canHeat(s),true);
  s.progress.Salt=s.progress.Fresh=1;
  assert.ok(Math.abs(evaporate('Salt',1,20).crystals-.7175)<1e-10);
  assert.equal(shoreReady('salt',s),true);
});

test('pins and aerial observations are independent evidence; a removed pin no longer counts',()=>{
  const s=initialRecord('coast');
  const terrain=['Pier','Rocks','Beach','Cliff'];
  s.seen=terrain.map(k=>'Pin'+k);
  assert.equal(shoreReady('coast',s),false);
  s.seen.push(...terrain);
  assert.equal(shoreReady('coast',s),true);
  s.seen.shift();
  assert.equal(shoreReady('coast',s),false);
});

test('a tide observation must match the actual hour, model direction and waterline',()=>{
  const s=initialRecord('tides');
  s.readings=[9,3].map(hour=>({hour,...tideAt(hour)}));
  assert.equal(shoreReady('tides',s),true);
  s.readings[1].cm++;assert.equal(shoreReady('tides',s),false);
});

test('mudflat sightings and collection remain independent',()=>{
  const s=initialRecord('mudflat');
  s.collected=[2,1,0];
  s.seen=['Worm','Clam','Clam'];
  assert.equal(shoreReady('mudflat',s),false);
  s.seen.push('Crab');assert.equal(shoreReady('mudflat',s),true);
  s.collected.pop();assert.equal(shoreReady('mudflat',s),false);
});

test('coastal animals have articulated feeding, walking and display anatomy',()=>{
  const scene=new THREE.Scene();
  for(const key of ['SiteClam','SiteCrab','SiteWorm','Bird']){
    const p=new THREE.Group();p.name=key;scene.add(p);
  }
  const node=name=>scene.getObjectByName(name);
  const move=createTidalHabitat(node);
  move(0);scene.updateMatrixWorld(true);
  const first=node('DisplayClaw').rotation.x;
  const siphon=node('PairedSiphon').scale.y;
  const body=node('Chaetigers'),p=new THREE.Matrix4(),q=new THREE.Matrix4();
  assert.equal(body.count,96);
  assert.equal(node('Parapodia').count,192);
  assert.equal(node('AustrucaLactea').children.filter(m=>m.name==='WalkingLeg').length,8);
  for(let time of [1,2,3]){
    move(time);
    body.getMatrixAt(0,p);
    for(let i=1;i<body.count;i++){
      body.getMatrixAt(i,q);
      const a=new THREE.Vector3().setFromMatrixPosition(p),b=new THREE.Vector3().setFromMatrixPosition(q);
      assert.ok(Math.abs(Math.hypot(a.x-b.x,a.z-b.z)-.00304)<1e-6);
      p.copy(q);
    }
    if(time===1){
      assert.notEqual(node('DisplayClaw').rotation.x,first);
      assert.notEqual(node('PairedSiphon').scale.y,siphon);
    }
  }
});

test('a paused bath resumes at the current reading, including refills and the last egg',()=>{
  const s=initialRecord('salt');
  assert.equal(shoreResume('salt',s),'');
  s.load='Salt';s.loadedMl=5;
  assert.match(shoreResume('salt',s),/스포이트에 바닷물 5 mL/);
  s.load=null;
  addToDish(s,'Salt',5);
  assert.match(shoreResume('salt',s),/가열판에 올리/);
  s.installed=['Salt','Fresh'];
  s.progress.Salt=1;
  assert.match(shoreResume('salt',s),/15 mL/);
  addToDish(s,'Salt',15);addToDish(s,'Fresh',20);
  s.progress.Fresh=.10;
  assert.match(shoreResume('salt',initialRecord('salt',s)),/이어서 가열/);
  assert.doesNotMatch(shoreResume('salt',s),/스포이트/);
  s.progress={Salt:1,Fresh:1};
  s.seen=['EggFresh'];
  assert.match(shoreResume('salt',s),/바닷물에서 달걀/);
  s.seen.push('EggSalt');
  assert.match(shoreResume('salt',s),/제출/);
});

test('a returning observer sees missing evidence and does not have to start over',()=>{
  function guide(q,props){return shoreResume(q,{...initialRecord(q),...props});}
  assert.match(guide('tides',{gauge:true,readings:[{hour:3,...tideAt(3)}]}),/썰물/);
  assert.doesNotMatch(guide('tides',{gauge:true}),/세우/);
  assert.match(guide('surface',{breeze:0}),/바람 세기/);
  assert.match(guide('coast',{seen:['PinPier','PinBeach','PinCliff','PinRocks']}),/드론으로 남은 4곳/);
  assert.match(guide('mudflat',{seen:['Worm','Crab','Clam']}),/쓰레기 3개/);
  assert.match(guide('mudflat',{collected:[2,0,1]}),/생물 3종/);
  assert.match(guide('area',{cells:[1,2,3]}),/97칸/);
});

test('only a full wet sample needs its knob when its dried partner is set aside',()=>{
  for(const [full,dry,label] of [['Fresh','Salt','민물'],['Salt','Fresh','바닷물']]){
    const s=initialRecord('salt');
    addToDish(s,dry,20);s.progress[dry]=1;
    addToDish(s,full,20);
    for(const installed of [[full],[full,dry]]){
      s.installed=installed;
      const hint=shoreResume('salt',initialRecord('salt',s));
      assert.ok(hint.includes(label+' 쪽 금색 손잡이'));
      assert.doesNotMatch(hint,/스포이트|더 옮/);
    }
  }
});

test('all 676 pairs of fill, evaporation and mounting states direct to a feasible next action',()=>{
  const variants=[];
  for(const ml of [0,5,10,15,20]) for(const p of ml?[0,.5,1]:[-1])
    for(const on of [false,true])variants.push({ml,p,on});
  let count=0;
  for(const a of variants)for(const b of variants){
    const s=initialRecord('salt');
    for(const [k,v] of [['Fresh',a],['Salt',b]]){
      s.progress[k]=v.p;s.filled[k]=v.ml;
      if(v.on)s.installed.push(k);
    }
    const hint=shoreResume('salt',initialRecord('salt',s));
    const both=a.ml===20&&b.ml===20;
    if(both)assert.doesNotMatch(hint,/스포이트|더 옮/);
    if(both&&a.p===1&&b.p===1)assert.match(hint,/달걀/);
    else if([a,b].some(v=>v.ml&&v.p<1&&!v.on))assert.match(hint,/가열판에 올리/);
    else if(both)assert.match(hint,/이어서 가열|금색 손잡이/);
    else if(a.ml||b.ml)assert.match(hint,/mL를 더 옮길/);
    else if(a.on||b.on)assert.match(hint,/스포이트/);
    else assert.equal(hint,'');
    count++;
  }
  assert.equal(count,676);
});
