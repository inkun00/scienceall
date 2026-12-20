import {brushSediment,cluesRecord} from '../app/physics/g5Fossil.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { loadToolModel, mountToolModel } from '../app/labs/toolModel.js';

function tool(name,inspect=()=>{}) {
  const data = readFileSync(new URL('../public/models/'+name+'.glb',import.meta.url));
  assert.equal(data.toString('ascii',0,4),'glTF');
  assert.equal(data.readUInt32LE(8),data.length);
  const end = 20 + data.readUInt32LE(12);
  const gltf = JSON.parse(data.toString('utf8',20,end));
  if (name==='basalt' || name==='granite') {
    assert.equal(gltf.materials,undefined); // Use the lesson's mineral texture.
  } else {
    assert.ok(gltf.images[0].bufferView != null);
  }
  assert.ok(data.length < 1024*1024);
  inspect(gltf);
  function values(index) {
    const attr = gltf.accessors[index], view = gltf.bufferViews[attr.bufferView];
    const Type = {5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[attr.componentType];
    const offset = data.byteOffset+end+8+(view.byteOffset||0)+(attr.byteOffset||0);
    if (attr.type !== 'VEC3') return new Type(data.buffer,offset,attr.count);
    const stride = (view.byteStride || 12)/Type.BYTES_PER_ELEMENT;
    const raw = new Type(data.buffer,offset,(attr.count-1)*stride+3);
    return Float32Array.from({length:attr.count*3},(_,i)=>raw[Math.floor(i/3)*stride+i%3]);
  }
  return gltf.meshes[0].primitives.map(p=>{
    const pos = values(p.attributes.POSITION), indices = values(p.indices);
    assert.ok(indices.length/3 < 18000);
    return Array.from(new Set(indices),i=>Array.from(pos.subarray(3*i,3*i+3)));
  });
}

test('Tripo hammer head reaches the striking planes, shaft stays outside them', () => {
  const [shaft,head]=tool('club-hammer');
  assert.ok(head.every(([x,y,z])=>Math.abs(x+.11)<.035 && Math.abs(y)<.068 && Math.abs(z)<.035));
  for(const dir of [-1,1]) {
    assert.ok(head.some(([,y])=>dir*y>.066));
    assert.ok(head.some(([,,z])=>dir*z>.034));
  }
  assert.ok(shaft.some(([x])=>x>.166));
  assert.ok(shaft.every(([x,y])=>x>=-.077 && Math.abs(y)<.025));
});

test('missing tools retain the procedural grip and a valid replacement keeps the pivot', async()=>{
  const root=new THREE.Group(), prior=new THREE.Mesh(), world={ownedTex:[]};
  root.position.set(1,2,3);
  root.add(prior);
  const missing=await loadToolModel({loadAsync:async()=>{throw Error('offline')}},'missing');
  assert.equal(mountToolModel(world,root,missing),false);
  assert.equal(mountToolModel(world,root,new THREE.Mesh()),false);
  assert.equal(root.children[0],prior);
  const model=new THREE.Mesh();
  model.material.map=new THREE.Texture();
  assert.equal(mountToolModel(world,root,model),true);
  assert.deepEqual(root.position.toArray(),[1,2,3]);
  assert.equal(root.children.length,1);
  assert.equal(root.children[0],model);
  assert.deepEqual(world.ownedTex,[model.material.map]);
});

test('flashlight faces the card at the analytic beam origin',()=>{
  const [torch]=tool('flashlight');
  const lens=torch.filter(([,,z])=>z<-.13);
  assert.ok(lens.length>10);
  assert.ok(torch.every(([x,y,z])=>Math.abs(x)<.06 && Math.abs(y)<.045 && z>=-.132 && z<=.14));
  for(const sign of [-1,1])assert.ok(lens.some(([x])=>x*sign>.025));
});

test('the bristles sweep the sediment with the handle clear',()=>{
  const [brush]=tool('fossil-brush');
  const tip=brush.filter(([,y,z])=>z<-.10 && y<-.025);
  for(const sign of [-1,1])assert.ok(tip.some(([x])=>x*sign>.078));
  assert.ok(brush.every(([x,y,z])=>Math.abs(x)<.124 && (z<.08 || y>.018)));
});

test('raised and distant sweeps leave all sediment in place before contact',()=>{
  const tips=tool('fossil-brush')[0].filter(([,y,z])=>y<0 && z<=0).map(([x,y,z])=>({x,y,z}));
  const s=cluesRecord();
  function sweep(z,y) {
    const a={x:-.31,z}, b={x:.31,z};
    brushSediment(s,1,a,b,tips,y);
    brushSediment(s,1,b,a,tips,y);
  }
  sweep(-.13,.355);
  sweep(-.367,.315);
  assert.equal(s.dust[1],0);
  sweep(-.13,.315);
  assert.deepEqual(s.dust,[0,1,0]);
});

test('survey hull keel and sample bases match physics, with room for the cabin',()=>{
  const bounds=name=>new THREE.Box3().setFromArray(tool(name)[0].flat());
  const boat=bounds('survey-boat');
  assert.ok(boat.min.distanceTo(new THREE.Vector3(-.28,-.085,-.12))<.001);
  assert.ok(boat.max.distanceTo(new THREE.Vector3(.28,.265,.12))<.001);
  for(const name of ['basalt','granite']){
    const box=bounds(name);
    assert.ok(box.min.distanceTo(new THREE.Vector3(-.125,-.07,-.09))<.001);
    assert.ok(box.max.distanceTo(new THREE.Vector3(.125,.07,.09))<.001);
  }
});

test('shore litter fits the bin and is centred about each movable grip',()=>{
  for (const [name,w,h,d] of [
    ['marine-can',.091,.158,.091],
    ['snack-wrapper',.135,.052,.144],
    ['pet-bottle',.067,.171,.067],
  ]){
    const [vertices]=tool(name);
    const bounds=new THREE.Box3().setFromArray(vertices.flat());
    assert.ok(bounds.getCenter(new THREE.Vector3()).length()<.0001);
    assert.ok(bounds.getSize(new THREE.Vector3()).distanceTo(new THREE.Vector3(w,h,d))<.0001);
  }
});

test('the survey camera and four independently turning rotors share a single texture',()=>{
  tool('coast-drone',gltf=>{
    const body=gltf.nodes.find(n=>n.name==='SurveyDrone');
    assert.equal(gltf.images.length,1);
    assert.equal(body.children.length,4);
    const rotors=body.children.map(i=>gltf.nodes[i]);
    assert.deepEqual(rotors.map(n=>n.name),['Propeller1','Propeller2','Propeller3','Propeller4']);
    for(const [i,rotor] of rotors.entries()){
      const [x,y,z]=rotor.translation;
      assert.ok(y>.03 && Math.abs(x)>.1 && Math.abs(z)>.1);
      const positions=gltf.meshes[rotor.mesh].primitives[0].attributes.POSITION;
      const {min,max}=gltf.accessors[positions];
      assert.ok(min[0]<-.05 && max[0]>.05);
      const next=rotors[(i+1)%4].translation;
      assert.ok(Math.hypot(x-next[0],z-next[2])>.21);
    }
  });
});

test('shared Studio assets fit the original support surfaces and collision boxes',()=>{
  for(const [name,w,h,d,floor] of [
    ['bar-soap',.199,.060,.125,-.03],['hatchback',.284,.135,.153,0],
    ['city-bus',.46,.212,.174,0],['limestone',.100,.075,.084,-.0375],
    ['coal-heap',.176,.058,.154,0],['zelkova',.384,.493,.372,0],
    ...['mudstone','sandstone','conglomerate'].map(id=>[id,.6,.17,.38,-.085])
  ]){
    const [points]=tool(name,gltf=>{
      assert.equal(gltf.meshes.length,1);
      assert.equal(gltf.images.length,1);
    });
    const box=new THREE.Box3().setFromArray(points.flat());
    assert.ok(Math.abs(box.min.y-floor)<.0001,name);
    assert.ok(box.getSize(new THREE.Vector3()).distanceTo(new THREE.Vector3(w,h,d))<.0001,name);
  }
});

test('both watering can outlets start on the perforated rose',()=>{
  const [points]=tool('watering-can');
  for(const [x,y,z] of [[-.34,.14,.12],[-.264,.108,.095]]){
    const rose=points.filter(([a,b,c])=>Math.hypot(a*x/-.34-x,b*y/.14-y,c)<.014);
    assert.ok(rose.length>=3);
    const min=Math.min(...points.map(p=>p[1]*y/.14));
    assert.ok(Math.abs(min+z)<.003);
  }
});

test('Studio instrument bodies fit their existing controls and sampling points',()=>{
  for(const [name,w,h,d] of [
    ['column-cactus',.317,.775,.326],['steel-kettle',.364,.4,.312],
    ['humidity-meter',.144,.086,.31],['optical-source',.207,.177,.176],
    ['lab-balance',.9,.11,.85],['hot-plate',.9,.114,.824]
  ]){
    const [points]=tool(name);
    const box=new THREE.Box3().setFromArray(points.flat());
    assert.ok(box.getSize(new THREE.Vector3()).distanceTo(new THREE.Vector3(w,h,d))<.001,name);
    if(name==='humidity-meter')assert.ok(Math.abs(box.min.z+.18)<.001);
    if(name==='steel-kettle')assert.ok(points.some(([x,y,z])=>Math.hypot(x-.187,y-.207,z+.013)<.018));
  }
});
