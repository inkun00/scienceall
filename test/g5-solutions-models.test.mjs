import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {floatHeight, surface} from '../app/physics/g5Term1BUnit3d.js';
import {beadHeight} from '../app/physics/g5BrineEvidence.js';

function model(lesson) {
  const bytes=readFileSync(new URL('../public/models/g5-sol-'+lesson+'.glb',import.meta.url));
  const doc=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
  const indices=new Map(doc.nodes.map(({name},i)=>[name,i]));
  assert.equal(indices.size,doc.nodes.length,'runtime node names must be unique');
  const node=name=>{
    assert.ok(indices.has(name),lesson+' missing '+name);
    return doc.nodes[indices.get(name)];
  };
  const primitive=name=>doc.meshes[node(name).mesh].primitives[0];
  return {
    node,
    attached(parent,...children) {
      for (const id of children) assert.ok(node(parent).children.includes(indices.get(id)),
        id+' must move with '+parent);
    },
    transparent(name) {
      const mat=doc.materials[primitive(name).material];
      assert.equal(mat.alphaMode,'BLEND');
      const alpha=mat.pbrMetallicRoughness.baseColorFactor[3];
      assert.ok(alpha>0 && alpha<1);
    },
    bounds:name=>doc.accessors[primitive(name).attributes.POSITION],
  };
}

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' differs from '+b);
for (const [q,cups] of Object.entries({
  dissolve:['Sugar'],'solute-type':['Salt','Sugar'],temperature:['Sugar'],concentration:['Salt'],compare:[],
})) {
  test(q+' glassware keeps the visible surface and contents registered to the vessel',()=>{
    const m=model(q);
    const count=q==='solute-type'||q==='compare'?2:1;
    for (let i=0;i<count;i++) {
      const g='Beaker'+i, liquid='Liquid'+i, rim='Surface'+i;
      m.attached(g,g+'Wall',g+'Lip',g+'Graduations',liquid,rim);
      m.transparent(g+'Wall');
      m.transparent(liquid);
      const lip=m.bounds(g+'Lip');
      assert.ok(-lip.min[0]>lip.max[0]+.03,'lip must extend into a pouring spout');
      const height=q==='compare'?surface-m.node(g).translation[1]:.27;
      const water=m.node(liquid);
      near(water.translation[1]+water.scale[1]/2,height);
      near(water.translation[1]-water.scale[1]/2,.02);
      near(m.node(rim).translation[1],height);
      if (cups.length) for (let j=0;j<30;j++) m.attached(g,'Grain'+i+'_'+j);
    }
    for (const cup of cups) {
      m.attached(cup,cup+'Fill',cup+'Label',cup+'Graduations');
      m.transparent(cup+'Wall');
      near(m.bounds(cup+'Fill').min[1],-.5); // The fill shrinks about this bottom.
    }
    if (q==='dissolve'||q==='solute-type') {
      m.attached('Rod','RodAxis');
      m.attached('RodAxis','GlassRod');
      m.transparent('GlassRod');
    }
    if (q==='dissolve') {
      m.attached('Balance','BalanceFace','WeighPan');
      m.attached('BalanceFace','BalanceDisplay');
      near(m.bounds('WeighPan').max[1],m.node('Beaker0').translation[1]);
    }
  });
}

test('the graduated supply feeds a three-port valve through a submerged pickup',()=>{
  const m=model('concentration');
  m.attached('SourceBeaker','SourceBeakerWall','SourceBeakerGraduations','SourceWater');
  m.attached('CheckValve','SyringePort','SupplyPort','DeliveryPort','SupplyCheck','DeliveryCheck');
  for (const part of ['SourceBeakerWall','SourceWater','InletTube','OutletTube','SupplyPort','DeliveryPort'])
    m.transparent(part);
  const [bx,by,bz]=m.node('SourceBeaker').translation;
  const [x,y,z]=m.node('SourceInlet').translation;
  const bottom=m.node('SourceWater').translation[1];
  near(bottom,.02);
  near(m.bounds('SourceWater').min[1],0); // Scaling lowers only the surface.
  assert.ok(y>=by+bottom && y<by+bottom+.005 && Math.hypot(x-bx,z-bz)<.25);
});

test('the syringe empties at the zero mark and its hose discharges inside the beaker',()=>{
  const m=model('concentration');
  m.attached('Syringe','Barrel','SyringeFoot','VolumeScale','SyringeWater','ZeroVolume','LuerConnector');
  m.attached('Piston','Thumb','Stopper','SealFace');
  m.transparent('Barrel');
  m.transparent('SyringeWater');
  const volume=m.node('SyringeWater');
  const zero=m.node('ZeroVolume').translation[0], seal=m.node('SealFace').translation[0];
  // Revolved parts have their local +Y axis rotated to +X.
  near(m.bounds('Stopper').min[1],seal);
  near(.78+seal,zero);
  near(m.node('Piston').translation[0]+seal,zero+volume.scale[1]);
  near(volume.translation[0]-volume.scale[1]/2,zero);
  const [x,y,z]=m.node('HoseOutlet').translation;
  const [bx,by,bz]=m.node('Beaker0').translation;
  assert.ok(y>by+.51 && Math.hypot(x-bx,z-bz)<.25);
  m.attached('Bead','DensityBead');
  near(m.bounds('DensityBead').max[1],beadHeight/2);
  near(m.bounds('DensityBead').min[1],-beadHeight/2);
});

test('the weighted comparison straw measures depth from its sealed bottom',()=>{
  const m=model('compare');
  m.attached('Float','Straw','BottomPlug','TopPlug','PaperScale','Weight0');
  m.transparent('Straw');
  const {min,max}=m.bounds('Straw');
  near(min[1],-floatHeight/2);
  near(max[1],floatHeight/2);
  near(m.node('BottomPlug').translation[1]-m.node('BottomPlug').scale[1]/2,min[1]);
  for (let cm=10;cm<=40;cm+=5) {
    m.attached('Float','Mark'+cm);
    near(m.node('Mark'+cm).translation[1]-min[1],cm/100);
  }
});
