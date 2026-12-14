import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

const steel='#9daeb5', brass='#dc9e51', rubber='#283c43', ivory='#edf1ec';
export function finishWaterTools(model,node,quest,textures) {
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
    if(metal){
      const shell=new THREE.CylinderGeometry(1,1,1,88,1,true);
      shell.translate(0,.5,0);node(wall).geometry=shell;
      for(let j=0;j<3;j++)ring(p,0,.04+j*.012,0,r,.0025,steel);
    }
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
  function decal(w,h,draw) {
    const c=document.createElement('canvas');c.width=w;c.height=h;
    draw(c.getContext('2d'),w,h);
    const map=new THREE.CanvasTexture(c);
    map.colorSpace=THREE.SRGBColorSpace;
    map.anisotropy=4;textures.push(map);
    return map;
  }
  function cylinderScale(parent) {
    const texture=decal(540,1200,(ctx,w,h)=>{
      ctx.fillStyle='#ecf3df';ctx.fillRect(0,0,238,h);
      ctx.textAlign='right';ctx.font='bold 56px sans-serif';
      for(let v=0;v<=130;v+=2) {
        const y=h*(1-(.01+v*.0034)/.49),major=v%10===0;
        ctx.fillStyle=v===100?'#bd381a':'#0b354c';
        if(major)ctx.fillText(v,213,y+18);
        ctx.fillRect(253,y-3,major?279:107,major?9:6);
      }
      ctx.fillText('mL',213,65);
    });
    const strip=add(parent,new THREE.CylinderGeometry(.146,.146,.49,44,1,true,-.7,1.4),
      new THREE.MeshBasicMaterial({transparent:true,map:texture,alphaTest:.5}),0,.245,0);
    strip.renderOrder=5;strip.material.depthWrite=true;
  }
  function dial(id,x,z,caption) {
    const base=new THREE.Group();base.name=id;model.add(base);
    base.position.set(x,.15,z);
    box(base,0,-.037,0,.445,.069,.309,rubber);
    disk(base,0,.003,0,.141,.019,ivory);
    for(let i=-5;i<=5;i++){
      const a=i*.426;
      box(base,.114*Math.sin(a),.015,-.114*Math.cos(a),.008,.006,i%5?.02:.035,rubber).rotation.y=-a;
    }
    const spindle=new THREE.Group();base.add(spindle);
    spindle.name=id+'Index';
    disk(spindle,0,.043,0,.083,.063,'#ba3924');
    ring(spindle,0,.072,0,.078,.007,'#b72a12');
    box(spindle,0,.079,-.055,.012,.009,.074,ivory);
    for(let i=0;i<12;i++) {
      const a=i*Math.PI/6;
      box(spindle,.083*Math.sin(a),.045,.083*Math.cos(a),.008,.043,.008,'#8a160d').rotation.y=a;
    }
    const map=decal(640,96,(ctx,w,h)=>{
      ctx.fillStyle='#153348';ctx.fillRect(0,0,w,h);
      ctx.font='bold 63px sans-serif';ctx.textAlign='center';ctx.fillStyle='#fff';ctx.fillText(caption,w/2,70);
    });
    add(base,new THREE.PlaneGeometry(.41,.065),new THREE.MeshBasicMaterial({map}),0,.007,.156).rotation.x=-1.08;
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
    const map=decal(384,352,(ctx,w,h)=>{
      ctx.fillStyle='#c3e1c5';ctx.fillRect(0,0,w,h);
      ctx.font='bold 78px sans-serif';ctx.fillStyle='#18393b';
      ctx.fillText(quest==='vapor-route'?'H₂O ↑':'H₂O •',53,132);
      ctx.font='bold 65px sans-serif';ctx.fillText('SENSE',74,246);
    });
    add(p,new THREE.PlaneGeometry(.099,.091),new THREE.MeshBasicMaterial({map}),0,.054,.012).rotation.x=-Math.PI/2;
    const stand=node('Probe').position;
    box(model,stand.x,.088,stand.z,.198,.02,.257,'#375567');
    for(const sign of [-1,1])box(model,stand.x+sign*.087,.107,stand.z,.019,.06,.219,'#263e4b');
    for(let i=0;i<5;i++)ring(p,0,0,-.135-i*.008,.017,.003,rubber).rotation.x=0;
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
    // Air inclusions and hairline fissures in a single block.
    for(let i=0;i<29;i++){
      const radius=.006+.014*(i%5)/4;
      const air=add(block,new THREE.SphereGeometry(radius,12,9),mat('#ffffff',.12,.14,.8),
        .33*Math.sin(i*2.414),.4*Math.cos(i*7),.37*Math.sin(i*5.45));
      air.scale.y=1+(i%3)*.28;air.renderOrder=2;
    }
    for(let i=0;i<4;i++){
      const line=new THREE.CatmullRomCurve3([new THREE.Vector3(-.26+i*.142,.27,.23),
        new THREE.Vector3(-.23+i*.152,.11,.14),new THREE.Vector3(-.27+i*.143,.04,.16),
        new THREE.Vector3(-.26+i*.16,-.19,.05)]);
      add(block,new THREE.TubeGeometry(line,13,.0033,4,false),mat('#ffffff',0,.29,.7),0,0,0).renderOrder=2;
    }
    const k=node('Kettle');
    node('Detail12').geometry=new THREE.SphereGeometry(1,72,46);
    node('Detail12').material=mat(steel,.77,.21);
    ring(k,0,.251,0,.101,.005,rubber);
    ring(k,0,.265,0,.092,.004,steel);
    for(let i=0;i<4;i++)disk(k,-.06+.014*i,.289,.029,.004,.004,rubber);
    node('Detail13').material=mat(rubber,.23);
    disk(k,0,.02,0,.10,.032,rubber);
    disk(k,0,.274,0,.095,.026);
    disk(k,0,.302,0,.033,.031,rubber);
    ring(k,0,.10,0,.153,.005,brass);
    // Rolled hollow mouth, lid grip and insulating handle.
    node('Detail14').geometry=new THREE.CylinderGeometry(1,1.36,1,48,1,true);
    node('Detail14').material=mat(steel,.74,.18);
    node('Detail14').material.side=THREE.DoubleSide;
    const mouth=disk(k,.182,.276,0,.038,.005,rubber);
    mouth.rotation.z=-.65;
    ring(k,.195,.294,0,.039,.006).rotation.z=-.652;
    const arch=add(k,new THREE.TorusGeometry(.11,.016,12,64,Math.PI),mat(rubber,.1),0,.29,0);
    arch.scale.x=1.04;
    ring(node('Beaker'),0,.179,0,.112,.003,'#a6ecff');
    for(const sign of [-1,1])box(k,.11*sign,.24,0,.027,.11,.039,brass);
    for(const id of ['Detail1','Detail2','Detail3'])node(id).material=mat(steel,.64);
  }
  if(quest==='freezing-measurement') {
    vessel('Reference','Detail2',.145,.49);
    vessel('Sample','Detail18',.145,.49);
    for(const id of ['Reference','Sample']) {
      disk(node(id),0,.491,0,.148,.026,id==='Sample'?'#346791':rubber);
      cylinderScale(node(id));
      for(let i=0;i<13;i++)node('Detail'+(i+(id==='Sample'?20:4))).visible=false;
      const marker=ring(node(id),0,.35,0,.144,.002,brass);
      marker.geometry=new THREE.TorusGeometry(.144,.002,8,64,Math.PI*2-.9);
      marker.rotation.order='XYZ';
      marker.rotation.z=-1.47;
      if(id==='Reference')node('ReferenceFill').position.y=.18;
      for(const sign of [-1,1])box(node(id),sign*.106,.489,0,.009,.032,.224,steel);
    }
    const iceLayer=add(node('Sample'),new THREE.CylinderGeometry(.126,.126,1,80),mat('#c3eef9',.02,.23,.91),0,.35,0);
    iceLayer.name='IceLayer';iceLayer.renderOrder=1;
    for(let i=0;i<32;i++) {
      const a=i*2.4,r=Math.sqrt((i+.5)/32)*.114;
      const bubble=add(iceLayer,new THREE.SphereGeometry(.003+.003*(i%3),10,8),mat('#ffffff',0,.14,.79),
        r*Math.cos(a),.41*Math.sin(i*21),r*Math.sin(a));
      bubble.scale.y=3; bubble.renderOrder=2;
    }
    ring(node('Sample'),0,.35,0,.125,.003,'#bcf1ff').name='WaterLine';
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
    const fabric=decal(512,512,(ctx,w,h)=>{
      ctx.fillStyle='#a7c8d4';ctx.fillRect(0,0,w,h);
      for(let x=0;x<w;x+=8)for(let y=0;y<h;y+=8){
        const flat=((x+y)/8)%2;
        ctx.fillStyle=flat?'#eff9ff':'#c7ecfa';ctx.fillRect(x,y,flat?8:6,flat?5:8);
      }
    });
    cloth.material.map=fabric;cloth.material.bumpMap=fabric;cloth.material.bumpScale=.003;
    for(const side of [-1,1])box(cloth,side*.47,0,0,.032,.994,1.08,'#62a0b3',0);
    for(let i=0;i<16;i++)box(cloth,i/16-.46,-.514,.25,.012,.042+.017*Math.sin(i),.13,'#75acb4',0);
    // Replace the floating marker with a shaded heat lamp on a column.
    disk(model,1.10,.413,-.55,.013,.67);
    disk(model,1.10,.089,-.55,.083,.02);
    add(model,new THREE.CylinderGeometry(.058,.147,.124,32,1,true),mat(ivory,.45),1.10,.836,-.44);
  }
  if(quest==='condensation-trail') {
    dial('Humidity',-1.04,.391,'10    습도 %    95');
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
    dial('AngleDial',.927,-.533,'0°    경사    20°');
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
      const lid=node(id);
      for(const n of lid.children)n.material=mat(id==='Flat'?'#b0babc':'#56949b',.56,.25);
      const plate=new THREE.Group();
      if(id==='Slope'){plate.name='TiltPlate';lid.add(plate);plate.add(node('Detail12'));node('Detail12').rotation.z=0;}
      const face=id==='Slope'?plate:lid;
      box(face,0,.05,0,.14,.027,.044,brass);
      for(const s of [-1,1]){
        box(face,.053*s,.035,0,.019,.044,.035,brass);
        if(id==='Slope')box(lid,.259*s,-.055,-.109,.039,.11,.046,rubber).name='Foot'+s;
      }
      box(face,.245,.023,0,.08,.008,.022,ivory);
    }
  }
  model.traverse(mesh=>{
    if(mesh.isMesh) {mesh.receiveShadow=true;mesh.castShadow=!mesh.material.transparent;}
  });
  return {box,ring};
}
