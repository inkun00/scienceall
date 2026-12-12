import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

const steel='#9daeb5', brass='#dc9e51', rubber='#283c43', ivory='#edf1ec';
export function finishWaterTools(model,node,quest) {
  const mat=(color,metalness=0,roughness=.34,opacity=1)=>new THREE.MeshPhysicalMaterial({
    color,metalness,roughness,opacity,transparent:opacity<1,depthWrite:opacity===1,clearcoat:.24
  });
  function add(parent,geo,m,x,y,z) {
    const mesh=new THREE.Mesh(geo,m);
    mesh.position.set(x,y,z);
    mesh.castShadow=!m.transparent;
    mesh.receiveShadow=true;
    parent.add(mesh);
    return mesh;
  }
  function box(p,x,y,z,w,h,d,c=steel,m=.5) {
    return add(p,new RoundedBoxGeometry(w,h,d,2,Math.min(w,h,d)*.18),mat(c,m),x,y,z);
  }
  function ring(p,x,y,z,r,t,c=steel) {
    const mesh=add(p,new THREE.TorusGeometry(r,t,8,56),mat(c,.52,.26),x,y,z);
    mesh.rotation.x=-Math.PI/2;
    return mesh;
  }
  function disk(p,x,y,z,r,h,c=steel) {
    return add(p,new THREE.CylinderGeometry(r,r,h,56),mat(c,.47,.26),x,y,z);
  }
  function vessel(id,wall,r,h,metal=false) {
    const p=node(id);
    node(wall).material=metal?mat('#9cadb8',.75,.22):mat('#c6f3fc',.08,.13,.24);
    node(wall).material.side=THREE.DoubleSide;
    ring(p,0,h,0,r,.007,metal?steel:'#c8eef3');
    ring(p,0,.01,0,r*.89,.007);
    const water=node(id+'Fill');
    if(water)water.material=mat('#56b5d3',.03,.15,.76);
    if(!metal)for(let i=1;i<=8;i++) {
      const y=i*h*.1;
      if(!['Sample','Reference'].includes(id))box(p,-.02,y,r*.96,i%2?.03:.061,.004,.005,rubber,0);
      box(p,-r*.73,y,r*.65,.006,.066*h,.005,ivory,0);
    }
  }
  function ice(p,x,y,z,w) {
    const cube=box(p,x,y,z,w,w,w);
    cube.material=mat('#bbebff',.08,.12,.86);
    for(let i=0;i<9;i++)add(cube,new THREE.SphereGeometry(.026*w,8,6),mat(ivory,0,.15,.75),
      .31*w*Math.sin(i*3),w*(i/12-.35),.35*w*Math.cos(i));
    return cube;
  }
  const tray=node('Tray');
  tray.material=mat('#344e57',.20,.57);
  tray.receiveShadow=true;
  for(const side of [-1,1]) {
    box(model,0,.083,side*.746,2.98,.025,.018);
    box(model,side*1.48,.083,0,.018,.025,1.5);
    for(const z of [-.70,.70])disk(model,side*1.43,.082,z,.018,.008);
  }
  if(node('Probe')) {
    const p=node('Probe');
    box(p,0,0,.015,.144,.091,.23,'#f3a735',.12);
    box(p,0,.048,.012,.108,.01,.107,rubber);
    for(let i=0;i<5;i++)box(p,0,.055,.065-i*.018,.065,.004,.007,'#8beaab',0);
    const tip=disk(p,0,0,-.14,.015,.077);
    tip.rotation.x=Math.PI/2;
    box(p,0,0,-.177,.033,.033,.013,'#ff7431',0);
    for(const sign of [-1,1])box(p,.069*sign,0,.026,.01,.07,.14,rubber);
  }
  if(quest==='water-forms') {
    vessel('Beaker','Detail9',.13,.26);
    for(const id of ['Solid','Liquid','Gas'])node(id).material=mat('#719791',.25);
    const block=node('Ice');
    block.geometry=new RoundedBoxGeometry(1,1,1,4,.12);
    block.material=mat('#a6e1ff',.09,.14,.88);
    ice(block,0,0,0,.67);
    const k=node('Kettle');
    node('Detail12').material=mat(steel,.79,.25);
    node('Detail13').material=mat(rubber,.23);
    disk(k,0,.02,0,.10,.032,rubber);
    disk(k,0,.274,0,.095,.026);
    disk(k,0,.302,0,.033,.031,rubber);
    ring(k,0,.10,0,.153,.005,brass);
    ring(k,.195,.294,0,.039,.006).rotation.z=-.652;
    for(const sign of [-1,1])box(k,.11*sign,.24,0,.027,.11,.039,brass);
    for(const id of ['Detail1','Detail2','Detail3'])node(id).material=mat(steel,.64);
  }
  if(quest==='freezing-measurement') {
    vessel('Reference','Detail2',.145,.49);
    vessel('Sample','Detail18',.145,.49);
    for(const id of ['Reference','Sample']) {
      disk(node(id),0,.491,0,.148,.026,id==='Sample'?'#346791':rubber);
      ring(node(id),0,.34,0,.144,.003,brass);
    }
    node('Scale').material=mat(ivory,.25);
    node('Detail34').material=mat(steel,.81,.24);
    ring(model,0,.211,-.16,.194,.008,brass);
    box(model,0,.118,.143,.56,.077,.215,rubber);
    for(const s of [-1,1])disk(model,.235*s,.161,.154,.023,.012,brass);
  }
  if(quest==='vapor-route') {
    vessel('Beaker','Detail3',.17,.35);
    node('Heater').material=mat('#435565',.54);
    for(let i=1;i<=5;i++)ring(model,-.72,.19,-.19,.037*i,.008,'#9e5431').name='Coil'+i;
    for(const x of [.47,.97])disk(model,x,.095,-.19,.081,.032,rubber);
    for(const x of [.56,.88])box(model,x,.54,-.15,.037,.095,.083,brass);
    const cloth=node('Cloth');
    cloth.material=mat('#258297',0,.92);
    for(let i=0;i<12;i++)box(cloth,i/12-.46,0,.5,.02,.99,.04,'#75acb4',0);
    // Replace the floating marker with a shaded heat lamp on a column.
    disk(model,1.10,.413,-.55,.013,.67);
    disk(model,1.10,.089,-.55,.083,.02);
    add(model,new THREE.CylinderGeometry(.058,.147,.124,32,1,true),mat(ivory,.45),1.10,.836,-.44);
  }
  if(quest==='condensation-trail') {
    vessel('Cold','Detail2',.20,.43,true);
    vessel('Warm','Detail7',.27,.24);
    disk(node('Cold'),0,.31,0,.177,.02,'#63b9d6');
    const group=new THREE.Group();
    group.name='Cubes';model.add(group);
    group.position.set(.91,.145,.39);
    ['Detail3','Detail4','Detail5'].forEach((n,i)=>{
      const cube=node(n);
      group.add(cube);
      cube.position.set((i-1)*.098,i===1?.045:0,i===1?-.024:.021);
      cube.geometry=new RoundedBoxGeometry(1,1,1,3,.11);
      cube.material=mat('#c4edff',.12,.14,.88);
      cube.rotation.y=.29*i;
    });
  }
  if(quest==='collector-design') {
    vessel('Dish','Detail2',.30,.12);
    vessel('Cup','Detail5',.134,.24);
    node('Cup').position.x=1;
    ring(model,.31,.081,-.21,.147,.011,brass);
    for(const [i,id] of ['Detail7','Detail8'].entries()) {
      const sign=i===0?-1:1;
      node(id).position.x=.28*sign;
      node(id).material=mat(steel,.7);
      box(model,.28*sign,.531,-.287,.10,.018,.36,rubber);
      disk(model,.28*sign,.093,-.44,.066,.026);
    }
    for(const id of ['Flat','Slope','Hole']) {
      const lid=node(id),tilt=id==='Slope'?.28:0;
      for(const n of lid.children)n.material=mat(id==='Flat'?'#b0babc':'#56949b',.56,.25);
      const handle=box(lid,0,.05,0,.14,.027,.044,brass);
      handle.rotation.z=-tilt;
      for(const s of [-1,1]){
        box(lid,.053*s,.035-.053*s*tilt,0,.019,.044,.035,brass);
        if(tilt)box(lid,.28*s,-.055-.14*s*tilt,-.109,.039,.11-.28*s*tilt,.046,rubber);
      }
      box(lid,.245,.023-.245*tilt,0,.08,.008,.022,ivory);
    }
  }
  model.traverse(mesh=>{
    if(mesh.isMesh) {mesh.receiveShadow=true;mesh.castShadow=!mesh.material.transparent;}
  });
  return {box,ring};
}
