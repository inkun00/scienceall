// Fine structures attached to the articulated Blender nodes. All distances
// below are local scene units, with independent magnifications per activity.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V = (x,y,z) => new THREE.Vector3(x,y,z);
const tau = Math.PI*2;

function add(parent,shape,color,position) {
  const mesh = new THREE.Mesh(shape,new THREE.MeshStandardMaterial({color,roughness:0.66}));
  mesh.position.copy(position);
  mesh.userData.lifeDetail=true;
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

function stamp(parent,text,x,y,z,w,h,owned,{ink='#132e38',paper=''}={}){
  const cv=document.createElement('canvas');
  cv.width=256;cv.height=96;
  const ctx=cv.getContext('2d');
  if(paper){ctx.fillStyle=paper;ctx.fillRect(0,0,256,96);}
  ctx.fillStyle=ink;ctx.font='bold 74px "Malgun Gothic",sans-serif';ctx.textAlign='center';
  ctx.fillText(text,128,74,246);
  const tex=new THREE.CanvasTexture(cv);
  tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;owned.push(tex);
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}));
  sign.position.set(x,y,z);
  parent.add(sign);
  return sign;
}
function grip(parent,point,w,h,d,color){
  return add(parent,new RoundedBoxGeometry(w,h,d,2,Math.min(w,h,d)*.19),color,point);
}
function coat(target,color,count,length){
  const attr=target.geometry.attributes.position;
  target.material=target.material.clone();
  target.material.map=null;
  target.material.bumpScale=.00026;
  target.material.roughness=.94;
  const normals=target.geometry.attributes.normal;
  const geometry=new THREE.ConeGeometry(length*.17,length,3);
  geometry.translate(0,length*.35,0);
  const mesh=new THREE.InstancedMesh(geometry,new THREE.MeshStandardMaterial({color,roughness:1}),count);
  const p=new THREE.Object3D(),axis=V(0,1,0),dir=V(0,0,0);
  for(let i=0;i<count;i++){
    const v=(i*211)%attr.count;
    p.position.fromBufferAttribute(attr,v);
    dir.fromBufferAttribute(normals,v);
    dir.z-=.24;dir.x+=.24*Math.sin(i*1.72);
    p.quaternion.setFromUnitVectors(axis,dir.normalize());
    p.scale.y=.78+.32*Math.sin(2.4*i);
    p.updateMatrix();
    mesh.setMatrixAt(i,p.matrix);
    mesh.setColorAt(i,new THREE.Color().setScalar(.77+.21*Math.sin(i)**2));
  }
  target.add(mesh);
}
function loupeFinish(get,id) {
  const lens=get(id+'_Lens');
  lens.material.opacity=.2;
  const ring=rim(get(id),V(0,.026,0),id==='Magnifier' ? .137:.13,.004,'#ffdb90');
  ring.material.metalness=.52;
  for(let k=0;k<6;k++) {
    const band=rim(get(id),V(0,.017,.201+k*.024),.021,.002,'#815838');
    band.rotation.x=0;
  }
}
function terrarium(get,owned) {
  get('StageLeaf').material.color.set('#7caf42');
  get('CabOuter_0').material.color.set('#44813a');
  foliage(get('StageLeaf'),0.38,0.24);
  loupeFinish(get,'Magnifier');
  const thermostat=get('ThermometerStand');
  const slider=grip(thermostat,V(-.053,.47,.018),.072,.028,.04,'#237d93');
  slider.name='TemperatureSlider';
  for(let i=0;i<=10;i++){
    const y=.22+.0475*i;
    add(thermostat,new THREE.BoxGeometry(i%5 ? .019:.029,.003,.003),'#234250',V(.027,y,.006));
    if(i%5===0) stamp(thermostat,String(i+15),.06,y,.013,.069,.036,owned);
  }
  stamp(thermostat,'°C',.002,.765,.009,.122,.049,owned);
  for (let i=0;i<5;i++) {
    const egg = get('Egg_'+i);
    // Pieris rapae deposits single upright eggs, not a clutch.
    if(i!==2){egg.visible=false;continue;}
    egg.position.set(0,.03,0);
    egg.scale.set(1.14,1.74,1.14);
    egg.material.color.set('#ffce42');
    // Raised meridional ribs from the broad base to a rounded cap.
    for (let k=0;k<12;k++) {
      const a=k*tau/12;
      const point=(r,y)=>V(Math.cos(a)*r,y,Math.sin(a)*r);
      arc(egg,[point(0.0145,-0.016),point(0.011,0),point(0.005,0.018)],0.0009,'#ffed95');
    }
  }
  for(let i=0;i<8;i++){
    const segment=get('LarvaBody_'+i);
    segment.material.color.set('#649b2d');
    coat(segment,'#d3dc9c',32,.0023);
    arc(get('LarvaSeg_'+i),[V(-.016,.014,0),V(0,.019,0),V(.016,.014,0)],.0016,'#dbd77b');
    for(const sign of [-1,1]){
      oval(get('LarvaSeg_'+i),V(0,0,sign*0.021),[0.003,0.003,0.0016],'#463a25');
      if(i!==3) oval(get('LarvaSeg_'+i),V(0,-0.018,sign*0.011),[0.005,0.008,0.005],'#515f1f');
    }
  }
  get('StageLarva').position.y+=0.015;
  for(const s of [-1,1]){
    const eye=oval(get('BfHead'),V(.01,.005,.016*s),[.012,.014,.011],'#36352e');
    eye.material.roughness=.28;
    oval(eye,V(.5,.53,.49),[.18,.18,.16],'#fffff1');
  }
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

// Join the elbow, wrist and paw along a single bent centreline. The radii
// taper towards the wrist, leaving the toes on the bedding.
function limb(parent,points,widths,color) {
  const curve=new THREE.CatmullRomCurve3(points);
  const steps=16,sides=10;
  const geo=new THREE.TubeGeometry(curve,steps,1,sides);
  const p=geo.attributes.position;
  const v=V(0,0,0);
  for(let ring=0;ring<=steps;ring++){
    const t=ring/steps,idx=Math.min(widths.length-2,Math.floor(t*(widths.length-1)));
    const r=THREE.MathUtils.lerp(widths[idx],widths[idx+1],t*(widths.length-1)-idx);
    const origin=curve.getPointAt(t);
    for(let j=0;j<=sides;j++){
      const i=ring*(sides+1)+j;
      v.fromBufferAttribute(p,i).sub(origin).multiplyScalar(r).add(origin);
      p.setXYZ(i,v.x,v.y,v.z);
    }
  }
  geo.computeVertexNormals();
  return add(parent,geo,color,V(0,0,0));
}
function puppyPaw(parent,x,y,z,r){
  oval(parent,V(x,y,z),[r,r*.66,r*1.4],'#e3b587');
  for(let i=-1;i<=1;i++){
    oval(parent,V(x+i*r*.58,y-.14*r,z+r*(1.04-.18*i*i)),[.42*r,.45*r,.65*r],'#f1cea1');
  }
}
function dogFamily(get) {
  const dam=get('Puppy_Stage0'),juvenile=get('Puppy_Stage2'),newborn=get('Puppy_Stage1');
  // The glTF loader sanitises decimal suffixes on imported node names.
  for(const part of juvenile.children) if(part.name.startsWith('PupLeg_')) part.visible=false;
  const torso=get('MomTorso');
  torso.scale.set(1.03,.89,.94);
  torso.position.set(-.025,.069,-.052);
  get('MomHead').scale.set(1.06,.99,1.05);
  get('MomSnout').material=get('MomSnout').material.clone();
  get('MomSnout').material.color.set('#dfad7a');
  get('MomSnout').position.set(.173,.126,.148);
  get('MomSnout').scale.set(1.29,1.13,1.18);
  get('MomNose').position.set(.193,.142,.201);
  get('MomNose').scale.set(1.35,.98,.9);
  oval(dam,V(.105,.103,.043),[.093,.098,.086],'#af6837');
  oval(dam,V(.176,.1,.163),[.04,.016,.039],'#5c3629');
  get('MomTail').visible=false;
  limb(dam,[V(-.18,.065,-.096),V(-.235,.046,-.099),V(-.248,.012,.015),V(-.186,-.012,.105)],
    [.024,.023,.017,.002],'#945327');
  for(const s of [-1,1]){
    const ear=get('MomEar_'+s);
    ear.position.set(.14+s*.083,.155,.087);
    ear.rotation.z=s*.18;
    ear.scale.set(1.74,1.37,1.22);
    const eye=get('MomEye_'+s);
    eye.position.set(.151+s*.038,.174,.158);
    arc(dam,[V(.149+s*.022,.19,.158),V(.149+s*.036,.194,.151),V(.149+s*.051,.19,.137)],.0048,'#d29660');
    // Folded hind legs beside the rounded abdomen.
    const hipX=-.127+s*.031;
    const hipZ=-.045+s*.07;
    oval(dam,V(hipX,.046,hipZ),[.072,.068,.066],'#af6837');
    limb(dam,[V(hipX,.052,hipZ),V(hipX+.034,.026,hipZ+.029),V(hipX-.017,-.012,hipZ+.052),
      V(hipX+.021,-.028,hipZ+.089)],[.042,.036,.02,.018],'#bd7d48');
    puppyPaw(dam,hipX+.021,-.03,hipZ+.095,.026);
    const x=.095+s*.044;
    limb(dam,[V(x,.086,.02),V(x-.028,.027,.046),V(x-.012,-.009,.082),V(x+.012,-.029,.157)],
      [.044,.037,.024,.02],'#b67543');
    puppyPaw(dam,x+.012,-.031,.161,.029);
    for(const [i,z] of [[0,.085],[1,-.095]]){
      const leg=new THREE.Group();
      leg.name=(i?'HindLeg_':'ForeLeg_')+s;
      leg.position.set(.056*s,.094,z);
      juvenile.add(leg);
      const toe=i ? .014:.028;
      limb(leg,[V(0,0,0),V(.007*s,-.059,i ? .021:-.009),
        V(.003*s,-.106,i?-.022:.005),V(.001*s,-.155,toe)],[.038,.03,.02,.017],'#b77b49');
      puppyPaw(leg,.001*s,-.158,toe,.026);
    }
    const e=get('PupEar_'+s);
    e.scale.set(1.52,1.19,1.22);
    e.position.z=.118;
    const tinyEar=get('NewPupEar_'+s);
    // Project paired closed lids onto the turned head, along its local normal.
    const face=(w,h,d=Math.sqrt(.0646**2-w*w-h*h))=>
      V(.095+.79*d-.613*w*s,.072+h,.04+.613*d+.79*w*s);
    tinyEar.position.copy(face(.057,.014,.009));
    tinyEar.rotation.set(-.31,-.659,s*.22,'YXZ');
    tinyEar.scale.set(.95,.677,.914);
    arc(newborn,[face(.056,.032,.016),face(.064,.028,.023),face(.067,.009,.022),
      face(.065,-.004,.015)],.0041,'#976143');
    arc(newborn,[face(.015,.014),face(.024,.009),face(.034,.01),face(.042,.015)],.00255,'#37211a');
    arc(newborn,[face(.022,.022),face(.032,.022),face(.042,.019)],.0026,'#d49e6e');
    for(const k of [-1,1]){
      const px=k>0 ? .057:-.073;
      limb(newborn,[V(px,.034,.036*s),V(px-.009,.007,.055*s),V(px+.023,-.004,.071*s)],[.016,.013,.009],'#a96a40');
      oval(newborn,V(px+.023,-.004,.071*s),[.017,.009,.012],'#e4b685');
    }
    oval(newborn,face(.011,-.017,.06),[.021,.016,.018],'#e1b688');
  }
  get('NewPupNose').position.set(.159,.067,.09);
  get('NewPupNose').scale.set(1.04,.83,1.05);
  oval(newborn,V(.148,.062,.081),[.019,.018,.02],'#e1b688');
  limb(newborn,[V(-.08,.03,-.014),V(-.126,.018,-.05),V(-.098,.008,-.105)],[.012,.009,.002],'#975637');
  const nose=get('PupNose');
  nose.scale.set(1.35,1,.8);
  oval(juvenile,V(0,.142,.218),[.032,.011,.02],'#5e4134');
}
function chickAnatomy(get) {
  const chick=get('Chick_Stage2');
  const pivot=new THREE.Group();
  pivot.name='ChickHeadPivot';
  pivot.position.set(0,.155,.047);
  chick.add(pivot);
  for(const id of ['ChickHead','ChickBeak','ChickEye_-1','ChickEye_1']){
    const body=get(id);
    body.position.sub(pivot.position);
    pivot.add(body);
  }
  const bill=get('ChickBeak');
  bill.scale.set(.91,1.17,.68);
  oval(pivot,V(0,.022,.112),[.016,.005,.018],'#cd7026');
  for(const s of [-1,1]){
    get('ChickFoot_'+s).visible=false;
    const x=.042*s;
    oval(chick,V(x,-.061,0),[.012,.008,.012],'#d99836');
    for(let j=-1;j<=1;j++){
      const tip=.064-.014*j*j;
      limb(chick,[V(x,-.059,0),V(x+.013*j,-.065,.024),V(x+.028*j,-.065,tip),V(x+.031*j,-.067,tip+.009)],
        [.007,.006,.0045,.0012],'#da9431');
    }
    arc(chick,[V(x,-.058,0),V(x,-.063,-.015),V(x-.006*s,-.065,-.029)],.004,'#c68129');
    oval(pivot,V(s*.044,.06,.082),[.014,.013,.012],'#55321e');
    get('ChickEye_'+s).position.z=.087;
    for(let i=0;i<7;i++){
      const f=oval(chick,V(.107*s,.124-.01*i,-.076-.006*i),[.009,.019,.09-.006*i],i%2?'#e6c684':'#fff0bc');
      f.rotation.x=-.31+i*.062;
    }
  }
}
function nursery(get) {
  loupeFinish(get,'NurseryScope');
  dogFamily(get);
  chickAnatomy(get);
  for(const id of ['ChickHead','ChickBody']) coat(get(id),'#ffda81',690,.004);
  for(const id of ['MomTorso','MomHead','PupTorso','PupHead','NewPupBody','NewPupHead']) coat(get(id),'#c18a58',460,.0035);
  for(const s of [-1,1]){
    for(let j=0;j<3;j++){
      arc(get('Puppy_Stage2'),[V(.022*s,.144+j*.006,.205),V(.059*s,.138+j*.006,.212),V(.082*s,.118+j*.007,.217)],.0008,'#dfccaf');
    }
  }
  for(let j=0;j<14;j++){
    const a=j*2.3999;
    const r=.72*Math.sqrt(j/14);
    oval(get('FrogBody'),V(.073*r*Math.sin(a),.056*Math.sqrt(1-r*r),.089*r*Math.cos(a)),[.009,.002,.007],'#37643d');
  }
  const straw=get('BayChick');
  for(let i=0;i<24;i++) {
    const a=i*tau/24;
    const bend=(k,r,y)=>V(Math.cos(k)*r,y,Math.sin(k)*r);
    arc(straw,[bend(a-0.38,0.275,0.09),bend(a,0.23,0.12),bend(a+0.5,0.205,0.092)],0.007,i%2?'#c79344':'#dec168');
  }
  get('StrawRing').material.color.set('#a87436');
  get('WholeEgg').position.y=0.05;
  get('ChickBody').material.color.set('#f6ca68');
  get('Chick_Stage2').position.y=0.117;
  for(const id of ['MomTorso','MomHead','PupTorso','PupHead','NewPupBody','NewPupHead'])
    get(id).material.color.set(id.includes('Head') ? '#c18a56':'#b87a46');
  get('MomEar_-1').material.color.set('#784328');
  get('PupSnout').material=get('PupSnout').material.clone();
  get('PupSnout').material.color.set('#ffdfb4');
  for(const s of [-1,1]){
    for(let j=0;j<4;j++) {
      const feather=oval(get('Chick_Stage2'),V(s*0.119,0.096-j*0.012,-0.021-j*0.014),[0.015,0.028,0.066],j%2?'#edaa36':'#f9c956');
      feather.rotation.x=-0.4;
    }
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

function seedDishes(get,owned) {
  for(let i=0;i<6;i++) {
    const z=.03-i*.028;
    add(get('WaterDropper'),new THREE.BoxGeometry(i%2 ? .018:.026,.002,.003),'#204560',V(0,.059,z));
  }
  stamp(get('SeedThermometer'),'22 °C',.025,.465,.027,.153,.051,owned);
  stamp(get('SeedThermometer'),'5 °C',.025,.151,.027,.127,.048,owned);
  for(const side of ['Left','Right']) {
    get('DishWall_'+side).material.opacity=0.15;
    rim(get('Dish_'+side),V(0,0.082,0),0.34,0.006,'#90b2bb');
    for(let i=0;i<5;i++){
      const suffix=side+'_'+i;
      const bean=get('BeanBody_'+suffix);
      bean.material.color.set('#9c412e');
      bean.geometry=bean.geometry.clone();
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
      for(let k=0;k<7;k++) {
        const a=.049+.009*k;
        arc(root,[V(a,-.022,.017),V(a+.004,-.022,.043+.012*Math.sin(k*1.45))],.001,'#ffebc1');
      }
      for(const sign of [-1,1]) arc(root,[V(0.063,-0.021,0.024),V(0.081,-0.023,0.026+sign*0.041)],0.002,'#fff6db');
    }
  }
  for(let k=0;k<6;k++) {
    add(get('SeedThermometer'),new THREE.BoxGeometry(0.032,0.006,0.01),'#555551',V(0.035,0.13+k*0.08,-0.004));
  }
  get('DropperBulb').material.color.set('#146e95');
}

function growth(get,owned) {
  // Two curved handle supports and a rubber grip above the sliding blackout box.
  const roof=get('HoodTop');
  roof.material=roof.material.clone();
  roof.material.transparent=true;
  roof.material.side=THREE.DoubleSide;
  for(const x of [-.269,.269]) grip(get('ShadeHood'),V(x,.886,0),.023,.023,.556,'#414a55');
  for(const z of [-.265,.265]) grip(get('ShadeHood'),V(0,.886,z),.553,.021,.018,'#414a55');
  const handle=get('HoodHandle');
  handle.visible=false;
  handle.position.y=.954;
  grip(get('ShadeHood'),V(0,.956,.042),.278,.044,.056,'#e8aa44');
  for(const sign of [-1,1]){
    grip(get('ShadeHood'),V(.109*sign,.914,.042),.028,.083,.036,'#7c653a');
  }
  for(let i=0;i<7;i++) grip(get('ShadeHood'),V((i-3)*.03,.957,.042),.007,.047,.061,'#ae7129');
  for(let i=0;i<7;i++){
    const a=tau*i/7;
    oval(get('CanRose'),V(.028*Math.cos(a),.023,.028*Math.sin(a)),[.004,.003,.004],'#233538');
  }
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
      leaf.material=leaf.material.clone();
      foliage(leaf,i<2?0.2:0.144,i<2?0.13:0.094);
      if (s==='Dark') leaf.rotation.copy(get('Leaf_Sun_'+i).rotation);
    }
    arc(get('Crown_'+s),[V(0,0,0),V(0,0.045,0)],0.009,'#65953c');
    get('StemMesh_'+s).material=get('StemMesh_'+s).material.clone();
    get('StemMesh_'+s).material.color.set('#699634');
    const ruler=get('Ruler_'+s);
    // Read from the outside edge on each side. Leave clearance for the
    // 0.231-radius pot lip and the inside face of either wall at ±0.26.
    const side=s==='Dark' ? 1:-1;
    for(const tick of ruler.children) if(tick.name.startsWith('RulerTick_')) tick.position.x=-side*.01;
    for(const k of [0,5,10,15]) stamp(ruler,String(k),side*.009,.23+.036*k,.018,.076,.042,owned,{paper:'#f4e5b1'});
    stamp(ruler,'cm',0,.83,.018,.092,.045,owned,{paper:'#f4e5b1'});
    ruler.position.set(side*.212,0,.167);
  }
  // Two guide rails support the vertically sliding shade.
  for (const x of [0.24,0.8]) {
    add(root,new THREE.CylinderGeometry(0.014,0.014,1.59,12),'#657371',V(x,0.835,-0.35));
  }
  get('CanBody').material.color.set('#297393');
  oval(get('WateringCan'),V(0,0.095,0),[0.079,0.004,0.079],'#153847');
  rim(get('WateringCan'),V(0,0.097,0),0.082,0.009,'#679eb2');
}

function orchard(get,owned) {
  const root=get('SeasonsLabRoot');
  const handle=get('SunOrbMesh');
  handle.geometry.dispose();
  handle.geometry=new RoundedBoxGeometry(.127,.16,.092,3,.017);
  handle.material=new THREE.MeshStandardMaterial({color:'#e19b34',metalness:.45,roughness:.34});
  for(const x of [-.028,0,.028]) grip(handle,V(x,0,.048),.008,.082,.008,'#91592a');
  grip(root,V(0,1.27,-.433),1.954,.108,.09,'#314956');
  for(const x of [-.938,.938])grip(root,V(x,1.14,-.45),.043,.274,.05,'#769297');
  for(let i=0;i<=32;i++) {
    const x=-.86+1.72*i/32;
    add(root,new THREE.BoxGeometry(.006,i%4 ? .024:.062,.006),'#f3dfa7',V(x,1.279,-.384));
    if(i%4===0)stamp(root,i===32?'끝':(1+Math.floor(i/16))+'년 '+['봄','여름','가을','겨울'][i/4%4],x,1.388,-.433,.192,.073,owned,{paper:'#183846',ink:'#ffeca3'});
  }
  // Waterproof logger face with two calibrated channels.
  const logger=get('SeasonLogger');
  get('LoggerDial').visible=false;
  const display=grip(logger,V(0,.006,.066),.161,.087,.01,'#122f36');
  for(const [name,y,color] of [['LightIndicator',-.018,'#ffda71'],['TemperatureIndicator',.018,'#ff9370']]){
    const bar=add(display,new THREE.BoxGeometry(.122,.014,.004).translate(.061,0,0),color,V(-.061,y,.007));
    bar.name=name;
  }
  for(let i=0;i<7;i++)add(display,new THREE.BoxGeometry(.004,.008,.004),'#eeeece',V((i-3)*.02,0,.008));
  for(let j=0;j<3;j++)oval(logger,V(-.04+j*.04,-.042,.067),[.012,.007,.004],j===0?'#eca650':'#668e99');
  const tree=get('PerennialTree'), canopy=get('TreeCanopyGroup');
  get('TreeTrunkMain').material.color.set('#734127');
  for(let i=0;i<5;i++) get('CanopyBlob_'+i).visible=false;
  const leaves = new THREE.InstancedMesh(new THREE.SphereGeometry(1,9,6),new THREE.MeshStandardMaterial({color:'#77a741'}),151);
  const leaf = new THREE.Object3D();
  for(let j=0;j<leaves.count;j++){
    const a=j*2.39996;
    const r=.328*Math.sqrt((j+1)/leaves.count);
    leaf.position.set(r*Math.cos(a),.072+.189*(1-r/.34)+.068*Math.sin(j*4),r*Math.sin(a));
    leaf.rotation.set(0.2*Math.sin(j),a,0.7*Math.cos(1.3*j));
    leaf.scale.set(.067,.006,.033);
    leaf.updateMatrix();
    leaves.setMatrixAt(j,leaf.matrix);
    leaves.setColorAt(j,new THREE.Color().setScalar(0.6+0.4*(j%4)/3));
  }
  canopy.add(leaves);
  for(const [part,num,y] of [['Blossom_',10,0.72],['TreeFruit_',7,0.70]]){
    for(let i=0;i<num;i++){
      const bud=get(part+i);
      // The crop hangs below the outer spurs. Keep the fruit and flowers
      // on those spurs both when leafing out and at full canopy.
      const fruit=part==='TreeFruit_';
      const angle=(i+.115)*tau/num;
      const r=fruit ? .308:.295;
      bud.position.set(r*Math.sin(angle),fruit?-.066+.039*Math.cos(i*2.15):.077+.106*Math.sin(2.3*i),r*Math.cos(angle));
      const tip=bud.position.clone();
      if(fruit)tip.y+=.064;
      tip.y+=y;
      const base=V(tip.x*0.35,0.545,tip.z*0.35);
      arc(tree,[V(0,0.46,0),base,V(0.8*tip.x,0.705,0.8*tip.z),tip],0.009,'#755535');
      oval(tree,tip,[.014,.026,.013],'#864024');
      if (part==='Blossom_'){
        bud.material.color.set('#ffc759');
        bud.scale.setScalar(0.49);
        for(let j=0;j<5;j++){
          const a=j*tau/5;
          oval(bud,V(Math.cos(a)*0.062,Math.sin(a)*0.043,Math.sin(a)*0.04),[0.043,0.044,0.036],j%2?'#ffdfe1':'#ffedf0');
        }
      } else {
        bud.material=bud.material.clone();
        bud.material.color.set(i%2?'#cb2815':'#d44519');
        bud.material.roughness=.31;
        bud.scale.set(1.42,1.32,1.42);
        const skin=bud.geometry.clone();
        const p=skin.attributes.position;
        for(let j=0;j<p.count;j++){
          const x=p.getX(j),z=p.getZ(j),h=p.getY(j),girth=1.04+h*3;
          p.setXYZ(j,x*girth,h-Math.sign(h)*.005*Math.exp(-(x*x+z*z)*8700),z*girth);
        }
        skin.computeVertexNormals();
        bud.geometry=skin;
        arc(bud,[V(0,.023,0),V(.002,.038,0),V(0,.05,0)],.0026,'#58290f');
        const flag=oval(bud,V(.022,.038,.004),[.024,.005,.011],'#598136');
        flag.rotation.z=.24;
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

// Batch only static siblings in their joint's own coordinates. Named parts,
// independent poses, textured markings and translucent optics stay separate.
function batchDetails(parent) {
  const parts=parent.children.filter(m=>m.userData.lifeDetail && !m.name && !m.children.length
    && m.geometry.index && !m.material.transparent && !m.material.map && m.material.metalness===0 && m.material.roughness===.66);
  if(parts.length<3)return;
  const shapes=parts.map(m=>{
    m.updateMatrix();
    const g=m.geometry;
    g.applyMatrix4(m.matrix);
    const count=g.attributes.position.count;
    const rgb=new Float32Array(3*count);
    for(let i=0;i<count;i++)m.material.color.toArray(rgb,i*3);
    g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
    return g;
  });
  const combined=mergeGeometries(shapes);
  if(!combined)throw Error('Incompatible life model detail geometry');
  const mesh=new THREE.Mesh(combined,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.66}));
  for(const part of parts){
    parent.remove(part);
    part.geometry.dispose();
    part.material.dispose();
  }
  parent.add(mesh);
}

export function refineSpecimens(name,get,owned) {
  const factories={butterfly:terrarium,animals:nursery,seeds:seedDishes,growth,seasons:orchard};
  factories[name](get,owned);
  const model=get(({butterfly:'Terrarium',animals:'BayChick',seeds:'Dish_Left',growth:'ShadeHood',seasons:'PerennialTree'})[name]).parent;
  const parents=[];
  model.traverse(obj=>{if(obj.children.length>=3)parents.push(obj);});
  parents.forEach(batchDetails);
}
