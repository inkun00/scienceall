import test from 'node:test';
import assert from 'node:assert/strict';
import {cabbageLeaf} from '../app/labs/fieldBotany.js';
import {Box3,Group,Raycaster,Vector3} from 'three';
import {wildlife} from '../app/labs/wildlife.js';
import {fieldSites} from '../app/labs/fieldSites.js';
import {disposeGroup} from '../app/labs/fieldLandscape.js';

const kinds=['rabbit','goral','frog','snail','duck','fish','crab','dragonfly','butterfly','larva','fennec','arctic','hopper','moth'];
const field=new Set(fieldSites.flatMap(s=>s.points?.map(p=>p.subject)??[]));
test('the ten field animal models all have a comparison rig',()=>{
  assert.equal(kinds.filter(k=>field.has(k)).length,10);
});
for(const kind of kinds)test(kind+' has articulated motion and finite geometry',()=>{
  const rig=wildlife(kind);
  function pose(t){
    rig.animate(t);
    rig.root.updateMatrixWorld();
    const parts=[];
    rig.root.traverse(o=>{
      if(o===rig.root)return;
      parts.push(...o.matrix.elements);
      if(o.isMesh)assert.ok(o.geometry.attributes.position.count>0);
    });
    const box=new Box3().setFromObject(rig.root);
    assert.ok(box.getSize(new Vector3()).length()>0);
    if(kind==='duck')assert.ok(box.min.y<-.1&&box.max.y>.25);
    return parts;
  }
  assert.notDeepEqual(pose(.1),pose(.72));
  const count=prefix=>rig.root.children.filter(p=>p.name.startsWith(prefix)).length;
  if(['butterfly','dragonfly','moth'].includes(kind)){
    assert.equal(count('Leg '),6);
    assert.equal(count('Forewing '),2);
    assert.equal(count('Hindwing '),2);
  }
  if(kind==='hopper'){
    const leg=rig.root.getObjectByName('Leg 2 1');
    rig.animate(0,0);
    const resting=leg.rotation.z;
    rig.animate(.225,1);
    assert.ok(Math.abs(leg.rotation.z-resting)>1,'extended hind leg at the top of the jump');
    rig.animate(.45,0);
    assert.equal(leg.rotation.z,resting,'leg folded again on landing');
  }
  if(kind==='crab'){assert.equal(count('Walking leg '),8);assert.equal(count('Chela '),2);}
  if(kind==='snail')assert.equal(count('Tentacle '),4);
  if(kind==='duck')assert.equal(count('Webbed foot '),2);
  disposeGroup(rig.root);
});

test('surrounding veins cannot block a ray aimed at the caterpillar above its host leaf',()=>{
  const host=new Group();
  cabbageLeaf(host,()=>{});
  host.updateMatrixWorld(true);
  const offset=new Vector3(0,.5,.8).normalize();
  for(const x of [-.1,0,.1]){
    const origin=new Vector3(x,.32,0).addScaledVector(offset,2);
    const ray=new Raycaster(origin,offset.clone().negate());
    const [hit]=ray.intersectObject(host,true);
    assert.equal(hit.object.name,'Cabbage blade');
    assert.ok(hit.distance>2,'the leaf surface is behind the centre of the body');
  }
  disposeGroup(host);
});
