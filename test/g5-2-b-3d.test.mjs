import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {initializePhysics} from '../app/physics/piston3d.js';
import * as s from '../app/physics/g5Term2BUnit3d.js';

const close=(a,b,tolerance=1e-8)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b);

test('alcohol approaches each bath temperature from above or below',()=>{
  for(const target of s.baths) {
    const first=s.equilibrate(22,target,.95,1);
    assert.ok(Math.abs(target-first)<Math.abs(target-22));
    close(s.equilibrate(first,target,.95,20),target,.001);
    close(s.equilibrate(first,target,.95,1),s.equilibrate(22,target,.95,2));
  }
});
test('equal amounts of water conserve heat and approach 37.5 degrees',()=>{
  const [a,b]=s.contact(60,15,1);
  assert.ok(a<60 && b>15 && a>b);close(a+b,75);
  s.contact(a,b,24).forEach(t=>close(t,37.5));
});
test('heat diffuses down copper faster than down wood',()=>{
  const initial=Array(15).fill(22);
  const cu=s.conduct(initial,true,true,5),wood=s.conduct(initial,false,true,5);
  assert.equal(cu[0],80);assert.ok(cu[7]>wood[7]+10);
  for(const cells of [cu,wood]) cells.slice(1).forEach((t,i)=>assert.ok(t<=cells[i] && t>=22));
  close(s.conduct(initial,true,true,200)[14],80,.1);
  assert.deepEqual(s.conduct(initial,false,false,5),initial);
});
test('water circulation needs heating and a screen reduces absorbed radiation',()=>{
  const open=s.heatPaths(4,false,true),shade=s.heatPaths(4,true,true);
  assert.equal(s.heatPaths(4,true,false).speed,0);
  assert.ok(open.speed>0 && open.speed===shade.speed);
  close((shade.plate-22)/(open.plate-22),1-shade.blocked);
});
test('wrap and lid independently slow Newton cooling over the same interval',()=>{
  const bare=s.cooling(5,false,false),both=s.cooling(5,true,true);
  for(const alone of [s.cooling(5,true,false),s.cooling(5,false,true)]) assert.ok(bare<alone && alone<both);
  assert.ok(bare>22 && both<70);close(s.cooling(0,true,true),70);
});
test('equal work uses fossil reserves until depleted and sunlight remains available',()=>{
  const a=s.generator(true,600),b=s.generator(false,600);
  close(a.wh,b.wh);close(a.fuel,38.8);assert.equal(b.fuel,40);
  const empty=s.generator(true,50000);
  assert.equal(empty.watts,0);close(empty.wh,400000/3600);assert.equal(empty.fuel,0);
});
test('strongest sun and strongest wind favour different sites',()=>{
  const solar=s.terrains.map(t=>s.sitePower(t,false)),wind=s.terrains.map(t=>s.sitePower(t,true));
  close(solar[0],61.2);close(wind[1],56);
  assert.ok(solar[0]>solar[1] && solar[1]>solar[2]);
  assert.ok(wind[1]>wind[0] && wind[0]>wind[2]);
});
test('ten boxes use twelve fewer wood units with six recovered boxes',()=>{
  const fresh=s.packing(10,false),mixed=s.packing(10,true);
  assert.equal(fresh.boxes,mixed.boxes);assert.equal(fresh.wood,20);
  assert.deepEqual(mixed,{boxes:10,old:6,wood:8,saved:12});
  assert.equal(s.packing(3,true).wood,0);
});
test('equal 800 lumen output over an hour costs 9 vs 60 Wh',()=>{
  const a=s.lighting(true,3600),b=s.lighting(false,3600);
  assert.equal(a.lumens,b.lumens);assert.equal(a.lumens,800);
  assert.equal(a.wh,9);assert.equal(b.wh,60);close(s.lighting(true,1800).wh,4.5);
});

async function drop(id,seat,offset=0) {
  await initializePhysics();
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  try {
    world.timestep=1/120;
    const {x,z,top,half}=seat,foot=s.feet[id];
    world.createCollider(RAPIER.ColliderDesc.cuboid(...half).setTranslation(x,top-half[1],z));
    const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x+offset,top+.12,z).lockRotations().setCcdEnabled(true));
    world.createCollider(RAPIER.ColliderDesc.cuboid(...foot),body);
    for(let i=0;i<240;i++){
      body.resetForces(true);body.resetTorques(true);world.step();
    }
    close(body.translation().y,top+foot[1],.006);
    close(body.translation().x,x+offset,.005);close(body.linvel().y,0,.02);
  } finally {world.free();}
}
test('Rapier seats the removable lid on the cup rim',()=>drop('Lid',s.cupSeat));
test('both generators settle at the measured height of each terrain',async()=>{
  for(const seat of s.terrainSeats) {
    await drop('Solar',seat,-.18);await drop('Wind',seat,.18);
  }
});
const manifests={
  thermometer:['heat-thermometer','Bath0','Bath1','Bath2','Thermo','ThermoColumn'],
  contact:['heat-contact','Hot','Other','Gauge0Column','Gauge1Column'],
  conduction:['heat-conduction','Rod0_14','Rod1_14','Clamp','Probe'],
  'heat-paths':['heat-paths','Heater','Tank','Absorber','Shield'],
  insulation:['heat-insulation','Bare','Other','Wrap','Lid','Gauge1Column'],
  'resource-stocks':['res-stocks','Plug','LoadGlobe','FuelGauge','Source'],
  'renewable-site':['res-site','Solar','Wind','Rotor'],
  reuse:['res-reuse','Timber','Used','Box9','WoodGauge','Intake'],
  'efficient-home':['res-efficient','LED','Filament','LEDGlobe','FilamentGlobe','Detail12'],
};
test('nine GLBs supply the interactive nodes and nine 3D entries override upperLabs',()=>{
  const index=readFileSync(new URL('../app/labs/index.js',import.meta.url),'utf8');
  assert.match(index,/function g5Term2BEntry[\s\S]*?mode: '3D'/);
  assert.ok(index.lastIndexOf('...g5Term2BLabs')>index.lastIndexOf('...upperLabs'));
  assert.deepEqual(Object.keys(manifests),Object.keys(s.lessons));
  for(const [q,[asset,...parts]] of Object.entries(manifests)){
    const bytes=readFileSync(new URL('../public/models/g5-'+asset+'.glb',import.meta.url));
    assert.equal(bytes.toString('ascii',0,4),'glTF');assert.equal(bytes.length,bytes.readUInt32LE(8));
    const doc=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
    const nodes=new Map(doc.nodes.map(n=>[n.name,n]));
    for(const id of parts) assert.ok(nodes.has(id),asset+' '+id);
    const tray=nodes.get('Tray');assert.ok(tray.translation[1]-tray.scale[1]/2>=.012);
    assert.ok(doc.materials.every(m=>m.pbrMetallicRoughness.metallicFactor<=.45));
    const unit=asset.startsWith('heat-')?'heat':'resources';
    assert.ok(index.includes("'g5-2-"+unit+'/'+q+"': g5Term2BEntry('"+q+"'"));
    const entries=s.lessons[q][2].map(()=> '측정값');
    // A matching number of display strings cannot stand in for measurements.
    assert.equal(s.record(q,{entries,radiationProtocol:1}).ready,false);
    assert.ok(!s.record(q,{entries:entries.slice(1),ready:true}).ready);
  }
});

test('valid heat observations from the bench still unlock and a changed value does not',()=>{
  const readings={
    thermometer:['10.0 °C','25.0 °C','55.0 °C'],
    contact:['60.0 °C / 15.0 °C','54.9 °C / 20.0 °C · 접촉 · 총 접촉 0.27초','38.2 °C / 36.7 °C · 접촉 · 총 접촉 3.58초'],
    'heat-paths':['중심에서 상승 · 벽을 따라 하강','55.8 °C · 모형 4초','24.7 °C · 모형 4초'],
    insulation:[51.1,57.3,58.1,65.8].map((n,i)=>s.lessons.insulation[2][i]+' · 모형 5.0분 · 기준 51.1 °C / 실험 '+n+' °C')
  };
  for(const [q,entries] of Object.entries(readings)){
    const saved=s.record(q,{entries,radiationProtocol:1});
    assert.equal(saved.ready,true,q);
    assert.equal(s.record(q,JSON.parse(JSON.stringify(saved))).ready,true);
    for(let i=0;i<entries.length;i++){
      const wrong=entries.map((n,j)=>i===j?'0.0 °C':n);
      assert.equal(s.record(q,{...saved,entries:wrong}).ready,false);
    }
  }
});
