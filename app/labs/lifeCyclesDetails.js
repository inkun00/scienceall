// Fine structures attached to the articulated Blender nodes. All distances
// below are local scene units, with independent magnifications per activity.
import * as THREE from 'three';

const V = (x,y,z) => new THREE.Vector3(x,y,z);
const tau = Math.PI*2;

function add(parent,shape,color,position) {
  const mesh = new THREE.Mesh(shape,new THREE.MeshStandardMaterial({color,roughness:0.66}));
  mesh.position.copy(position);
  parent.add(mesh);
  return mesh;
}
function oval(parent,position,size,color) {
  const obj=add(parent,new THREE.SphereGeometry(1,12,8),color,position);
  obj.scale.fromArray(size);
  return obj;
}
function arc(parent,points,width,color) {
  const curve = new THREE.CatmullRomCurve3(points);
  return add(parent,new THREE.TubeGeometry(curve,8,width,6,false),color,V(0,0,0));
}
function rim(parent,position,radius,width,color) {
  const ring=add(parent,new THREE.TorusGeometry(radius,width,8,36),color,position);
  ring.rotation.x=Math.PI/2;
  return ring;
}
function foliage(leaf,length,width) {
  const vein = t=>V(t*length,length*(0.14*Math.sin(Math.PI*t)-0.06*t*t)+0.006,0);
  arc(leaf,[vein(0),vein(0.45),vein(0.95)],0.0025,'#c1ce77');
  for (const s of [-1,1]) {
    for (const t of [0.12,0.36]) {
      const tip = vein(t+0.23);
      tip.y+=0.012;
      tip.z=s*width*0.33;
      arc(leaf,[vein(t),tip],0.0014,'#a8ba68');
    }
  }
}
function granules(parent,r,y,count,color) {
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1),new THREE.MeshStandardMaterial({color}),count);
  const m = new THREE.Matrix4();
  for(let i=0;i<count;i++) {
    const a=i*2.39996, d=r*Math.sqrt(i/count), s=0.005+0.005*Math.sin(i*3.7)**2;
    mesh.setMatrixAt(i,m.makeScale(s,s*0.55,s*0.92).setPosition(d*Math.cos(a),y,d*Math.sin(a)));
  }
  parent.add(mesh);
}

function terrarium(get) {
  get('StageLeaf').material.color.set('#7caf42');
  get('CabOuter_0').material.color.set('#44813a');
  foliage(get('StageLeaf'),0.38,0.24);
  for (let i=0;i<5;i++) {
    const egg = get('Egg_'+i);
    egg.material.color.set('#ffce42');
    // Raised meridional ribs from the broad base to a rounded cap.
    for (let k=0;k<8;k++) {
      const a=k*tau/8;
      const point=(r,y)=>V(Math.cos(a)*r,y,Math.sin(a)*r);
      arc(egg,[point(0.0145,-0.016),point(0.011,0),point(0.005,0.018)],0.0009,'#ffed95');
    }
  }
  for(let i=0;i<8;i++){
    get('LarvaBody_'+i).material.color.set('#6fa232');
    for(const sign of [-1,1]){
      oval(get('LarvaSeg_'+i),V(0,0,sign*0.021),[0.003,0.003,0.0016],'#463a25');
      if(i!==3 && i!==7) oval(get('LarvaSeg_'+i),V(0,-0.018,sign*0.011),[0.005,0.008,0.005],'#515f1f');
    }
  }
  get('StageLarva').position.y+=0.015;
  for(const sign of [-1,1]){
    const pivot=get(sign===1?'BfWingPivot_L':'BfWingPivot_R');
    for(const [x,z] of [[0.10,0.17],[0.067,0.218],[0.015,0.214],[-0.075,0.153],[-0.118,0.11]]) {
      arc(pivot,[V(0,0.004,0),V(0.4*x,0.005,-sign*0.6*z),V(x,0.004,-sign*z)],0.0013,'#918b70');
    }
    oval(pivot,V(-0.015,0.005,-sign*0.158),[0.012,0.002,0.011],'#292721');
  }
  const chrysalis=get('StagePupa');
  for(let k=1;k<=5;k++) {
    const ring=rim(chrysalis,V(0,0.004-k*0.018,0),0.038-k*0.0041,0.0018,'#688049');
    ring.scale.x=0.98;
  }
  get('PupaUpper').material.color.set('#91aa54');
  get('TopScreen').material.opacity=0.16;
  get('MercuryMesh').material.color.set('#cd2822');
}

function nursery(get) {
  const straw=get('BayChick');
  for(let i=0;i<24;i++) {
    const a=i*tau/24;
    const bend=(k,r,y)=>V(Math.cos(k)*r,y,Math.sin(k)*r);
    arc(straw,[bend(a-0.38,0.275,0.09),bend(a,0.23,0.12),bend(a+0.5,0.205,0.092)],0.007,i%2?'#c79344':'#dec168');
  }
  get('StrawRing').material.color.set('#a87436');
  get('WholeEgg').position.y=0.05;
  get('ChickBody').material.color.set('#ffc840');
  get('Chick_Stage2').position.y=0.117;
  get('MomTorso').material.color.set('#b87a46');
  get('MomEar_-1').material.color.set('#784328');
  get('PupSnout').material=get('PupSnout').material.clone();
  get('PupSnout').material.color.set('#ffdfb4');
  for(const s of [-1,1]){
    for(let j=0;j<4;j++) {
      const feather=oval(get('Chick_Stage2'),V(s*0.119,0.096-j*0.012,-0.021-j*0.014),[0.015,0.028,0.066],j%2?'#edaa36':'#f9c956');
      feather.rotation.x=-0.4;
    }
    oval(get('Puppy_Stage0'),V(s*0.083,-0.014,0.068),[0.064,0.036,0.055],'#e5ba8a');
    for(const z of [0.092,-0.085]) oval(get('Puppy_Stage2'),V(s*0.055,-0.064,z),[0.028,0.022,0.042],'#deaa77');
    for(const id of ['ChickEye_','PupEye_','FrogEye_','MomEye_']){
      oval(get(id+s),V(0.003,0.006,0.009),[0.0035,0.0035,0.0035],'#fff8ec');
    }
    for(let k=0;k<3;k++) {
      arc(get('Frog_Stage3'),[V(s*0.057,-0.014,0.066),V(s*(0.047+k*0.012),-0.018,0.097)],0.003,'#617d28');
    }
  }
  for (let i=1;i<=2;i++){
    const fin=oval(get('TadTail'+i),V(-0.078,0,0),[i===1?0.10:0.066,0.032,0.005],'#7e9651');
    fin.material.transparent=true;
    fin.material.opacity=0.6;
  }
  get('TankWaterVol').material.opacity=0.21;
  get('FrogBody').material.color.set('#58913e');
  get('PondRock').material.color.set('#647c50');
}

function seedDishes(get) {
  for(const side of ['Left','Right']) {
    get('DishWall_'+side).material.opacity=0.15;
    rim(get('Dish_'+side),V(0,0.082,0),0.34,0.006,'#90b2bb');
    for(let i=0;i<5;i++){
      const suffix=side+'_'+i;
      const bean=get('BeanBody_'+suffix);
      bean.material.color.set('#9c412e');
      // Indent the hilum side rather than scaling the entire bean.
      const positions=bean.geometry.attributes.position;
      for(let j=0;j<positions.count;j++){
        const x=positions.getX(j);
        positions.setZ(j,positions.getZ(j)-0.013*Math.exp(-850*x*x));
      }
      bean.geometry.computeVertexNormals();
      oval(bean,V(0,0.021,0.004),[0.021,0.006,0.008],'#edd8ab');
      get('Radicle_'+suffix).visible=false;
      const sprout=get('Sprout_'+suffix);
      const root=arc(sprout,[V(0,0,0),V(0.036,-0.009,0.001),V(0.082,-0.022,0.033),V(0.114,-0.022,0.012)],0.008,'#fff4d4');
      root.name='Root_'+suffix;
      for(const sign of [-1,1]) arc(root,[V(0.063,-0.021,0.024),V(0.081,-0.023,0.026+sign*0.041)],0.002,'#fff6db');
    }
  }
  for(let k=0;k<6;k++) {
    add(get('SeedThermometer'),new THREE.BoxGeometry(0.032,0.006,0.01),'#555551',V(0.035,0.13+k*0.08,-0.004));
  }
  get('DropperBulb').material.color.set('#146e95');
}

function growth(get) {
  const root=get('GrowthLabRoot');
  for(const s of ['Sun','Dark']) {
    const x=s==='Sun'?-0.52:0.52;
    add(root,new THREE.CylinderGeometry(0.265,0.27,0.016,36),'#72887e',V(x,0.048,-0.05));
    rim(root,V(x,0.062,-0.05),0.265,0.012,'#acc6b5');
    const pot=get('Pot_'+s);
    get('PotBody_'+s).material.color.set('#b35d37');
    get('PotRim_'+s).visible=false;
    rim(pot,V(0,0.222,0),0.209,0.022,'#c96e47');
    rim(pot,V(0,0.023,0),0.16,0.009,'#994328');
    granules(pot,0.18,0.231,48,'#966f48');
    get('PotSoil_'+s).position.y=0.221;
    for(let i=0;i<4;i++){
      const leaf=get('Leaf_'+s+'_'+i);
      foliage(leaf,i<2?0.2:0.144,i<2?0.13:0.094);
      if (s==='Dark') leaf.rotation.copy(get('Leaf_Sun_'+i).rotation);
    }
    arc(get('Crown_'+s),[V(0,0,0),V(0,0.045,0)],0.009,'#65953c');
    get('StemMesh_'+s).material.color.set('#699634');
    get('Ruler_'+s).position.z=0.03;
  }
  // Two guide rails support the vertically sliding shade.
  for (const x of [0.24,0.8]) {
    add(root,new THREE.CylinderGeometry(0.014,0.014,1.59,12),'#657371',V(x,0.835,-0.35));
  }
  get('CanBody').material.color.set('#297393');
  oval(get('WateringCan'),V(0,0.095,0),[0.079,0.004,0.079],'#153847');
  rim(get('WateringCan'),V(0,0.097,0),0.082,0.009,'#679eb2');
}

function orchard(get) {
  const tree=get('PerennialTree'), canopy=get('TreeCanopyGroup');
  get('TreeTrunkMain').material.color.set('#734127');
  for(let i=0;i<5;i++) get('CanopyBlob_'+i).visible=false;
  const leaves = new THREE.InstancedMesh(new THREE.SphereGeometry(1,7,5),new THREE.MeshStandardMaterial({color:'#77a741'}),190);
  const leaf = new THREE.Object3D();
  for(let j=0;j<190;j++){
    const a=j*2.39996;
    const r=0.36*Math.sqrt((j+1)/190);
    leaf.position.set(r*Math.cos(a),0.01+0.2*(1-r/0.36)+0.09*Math.sin(j*4),r*Math.sin(a));
    leaf.rotation.set(0.2*Math.sin(j),a,0.7*Math.cos(1.3*j));
    leaf.scale.set(0.069,0.012,0.036);
    leaf.updateMatrix();
    leaves.setMatrixAt(j,leaf.matrix);
    leaves.setColorAt(j,new THREE.Color().setScalar(0.6+0.4*(j%4)/3));
  }
  canopy.add(leaves);
  for(const [part,num,y] of [['Blossom_',10,0.72],['TreeFruit_',7,0.70]]){
    for(let i=0;i<num;i++){
      const bud=get(part+i);
      const tip=bud.position.clone();
      tip.y+=y;
      const base=V(tip.x*0.35,0.545,tip.z*0.35);
      arc(tree,[V(0,0.46,0),base,V(0.8*tip.x,0.705,0.8*tip.z),tip],0.009,'#755535');
      if (part==='Blossom_'){
        bud.material.color.set('#ffc759');
        bud.scale.setScalar(0.49);
        for(let j=0;j<5;j++){
          const a=j*tau/5;
          oval(bud,V(Math.cos(a)*0.062,Math.sin(a)*0.043,Math.sin(a)*0.04),[0.043,0.044,0.036],j%2?'#ffdfe1':'#ffedf0');
        }
      } else {
        bud.material.color.set('#b52317');
        oval(bud,V(0.018,0.041,0),[0.024,0.006,0.011],'#629340');
      }
    }
  }
  for(let i=0;i<6;i++) foliage(get('BeanLeaf_'+i),0.22,0.14);
  for(const [prefix,num] of [['BeanPod_',4],['BeanFl_',5]]){
    for(let k=0;k<num;k++){
      const fruit=get(prefix+k);
      arc(fruit.parent,[V(0,0,0),fruit.position.clone().multiplyScalar(0.63).add(V(0,0.025,0)),fruit.position],0.006,'#63922f');
    }
  }
  get('LoggerCase').material.color.set('#327b80');
  granules(get('AnnualBean'),0.325,0.006,54,'#684025');
  granules(tree,0.36,0.006,60,'#623c21');
}

export function refineSpecimens(name,get) {
  const factories={butterfly:terrarium,animals:nursery,seeds:seedDishes,growth,seasons:orchard};
  factories[name](get);
}
