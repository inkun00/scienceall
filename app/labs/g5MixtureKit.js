import * as T from 'three';
import { finishTray,fit,collar } from './g5FieldKit.js';
import { profile,radiusAt,surfaceAt } from '../physics/g5Separator.js';
import { detail } from '../physics/fluidQuality.js';

const steel=0xa1b2b4, rubber=0x203644, brass=0xcd9138;
const box=(p,x,y,z,w,h,d,c=steel)=>fit(p,new T.BoxGeometry(w,h,d),c,x,y,z,.38);
const bolt=(p,x,y,z,r,h,c=steel)=>fit(p,new T.CylinderGeometry(r,r,h,18),c,x,y,z);
const ring=(p,y,r,c=steel,d=.006)=>collar(p,r,y,c,d);
const group=(p,x=0,y=0,z=0)=>{
  const g=new T.Group();p.add(g);g.position.set(x,y,z);return g;
};
function glass(m,opacity=.23){
  m.material=m.material.clone();
  Object.assign(m.material,{side:T.DoubleSide,roughness:.16,transparent:true,opacity,depthWrite:false,metalness:.05});
  m.material.color.setHex(0xb6dfe1);
  m.renderOrder=3;m.castShadow=false;
}
function paint(bench,w,h,fn){
  const c=document.createElement('canvas');
  c.width=w;c.height=h;fn(c.getContext('2d'),w,h);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  bench.ownedTex.push(map);return map;
}
function badge(bench,p,text,x,y,z,width,color,r=0){
  const map=paint(bench,256,96,g=>{
    g.fillStyle=color;g.fillRect(0,0,256,96);
    g.strokeStyle='#fff8';g.lineWidth=4;g.strokeRect(6,6,244,84);
    g.fillStyle='#fff';g.font='bold 50px sans-serif';g.textAlign='center';
    g.fillText(text,128,65,230);
  });
  const mark=new T.Mesh(new T.PlaneGeometry(width,width*.375),new T.MeshBasicMaterial({map}));
  p.add(mark);mark.position.set(x,y,z);mark.rotation.x=r;return mark;
}
function graduations(bench,part,r,h,step,unit,count){
  const map=paint(bench,256,512,(g,w,H)=>{
    g.fillStyle='#123442';g.font='700 36px sans-serif';g.textAlign='right';
    for(let i=1;i<=count;i++){
      const y=H*(1-(.013+i*step)/h);
      g.fillRect(136,y,i%2?50:91,5);
      if(!(i%2))g.fillText(String(unit*i),119,y+12);
    }
  });
  const panel=new T.Mesh(new T.CylinderGeometry(r+.002,r+.002,h,32,1,true,-.42,.84),
    new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
  panel.position.y=h/2;panel.renderOrder=5;part.add(panel);
  ring(part,h,r,0x90c4ce,.005);
  ring(part,.009,r,0x7d9faa,.005);
}

// Two fixed-size indexed buffers. At each change insert a ring at the
// liquid interface and retain the shared polyline between its two ends.
function layer(parent,name,color){
  const m=profile.length+2,n=48;
  const geometry=new T.BufferGeometry(),tri=[];
  const pos=new T.BufferAttribute(new Float32Array((n*m+2)*3),3);
  for(let i=0;i<n;i++){
    const k=(i+1)%n;
    tri.push(n*m,k,i,n*m+1,n*(m-1)+i,n*(m-1)+k);
    for(let j=0;j<m-1;j++){
      const a=n*j+i,b=n*j+k;
      tri.push(a,b,a+n,b,b+n,a+n);
    }
  }
  geometry.setAttribute('position',pos);geometry.setIndex(tri);
  const mesh=fit(parent,geometry,color,0,.40,-.2,0);
  mesh.name=name;mesh.frustumCulled=false;
  Object.assign(mesh.material,{transparent:true,opacity:.81,side:T.DoubleSide,depthWrite:false,roughness:.25});
  const hue=new T.Color(color),emulsion=new T.Color(0xd9bd75);
  let previous;
  return (start,end,mix)=>{
    mesh.visible=end>start;
    if(!mesh.visible)return;
    mesh.material.color.copy(hue).lerp(emulsion,mix);
    const key=start+'|'+end;
    if(previous===key)return;
    previous=key;
    const lo=surfaceAt(start).height,hi=surfaceAt(end).height;
    const heights=[lo,...profile.map(([h])=>T.MathUtils.clamp(h,lo,hi)),hi];
    heights.forEach((h,j)=>{
      const r=radiusAt(h);
      for(let i=0;i<n;i++){
        const a=2*Math.PI*i/n;
        pos.setXYZ(n*j+i,r*Math.sin(a),h,r*Math.cos(a));
      }
    });
    pos.setXYZ(n*m,0,lo,0);pos.setXYZ(n*m+1,0,hi,0);
    pos.needsUpdate=true;geometry.computeVertexNormals();geometry.computeBoundingSphere();
  };
}

function separator({node,bench,effects,nodes}){
  const wall=node('Detail6');
  wall.scale.setScalar(1);
  wall.geometry=new T.LatheGeometry(profile.map(([h,r])=>new T.Vector2(r+.006,h)),64);
  glass(wall,.24);
  const funnel=node('Funnel');
  ring(funnel,.594,.052,0x74a7ac);
  ring(funnel,.492,.16,0xb8dbdc,.0025);
  // Glass outlet below the rotary tap.
  ring(funnel,.003,.02,0x80aab9,.003);
  const spout=bolt(funnel,0,.03,0,.019,.06);
  glass(spout,.44);
  node('Water').visible=node('Oil').visible=false;
  const aqueous=layer(effects,'WaterPhase',0x298ec7),oil=layer(effects,'OilPhase',0xeab338);
  const plug=group(effects);
  plug.name='Stopper';nodes.set(plug.name,plug);
  fit(plug,new T.CylinderGeometry(.047,.036,.059,36),0xf2ede2,0,.014,0,0);
  bolt(plug,0,.047,0,.065,.018,rubber);
  box(plug,0,.074,0,.116,.052,.059,0x10888a);
  for(let i=-2;i<=2;i++)box(plug,i*.018,.074,.03,.006,.04,.003,0x8ed6cd);
  // Sliding clamp. The vertical plunger clears the lip before moving sideways.
  bolt(effects,-.39,.962,-.35,.019,.50,steel);
  bolt(effects,-.39,1.181,-.35,.035,.062,rubber);
  box(effects,-.026,1.181,-.35,.76,.025,.026,steel);
  box(effects,.346,1.181,-.35,.018,.048,.044,brass);
  const carriage=group(effects,0,1.181,-.35);
  box(carriage,0,0,0,.084,.05,.055,rubber);
  bolt(carriage,0,.032,0,.013,.026,brass);
  const stem=bolt(carriage,0,0,0,.012,1);
  stem.name='StopperRail';
  box(plug,0,.046,-.102,.027,.023,.114,steel);
  bolt(plug,0,.047,-.15,.02,.036,rubber);
  const valve=node('Valve');
  node('Detail10').scale.set(.245,.04,.051);
  bolt(valve,0,0,0,.053,.072,0xefe9da);
  bolt(valve,.20,0,0,.032,.064,0xb32f2a);
  box(valve,.11,.022,0,.16,.005,.009,0xffdd9c);
  for(let i=0;i<2;i++){
    const cup=node('Cup'+i);
    graduations(bench,cup,.19,.25,.022,10,10);
    badge(bench,cup,i?'B':'A',-.089,.194,.175,.096,i?'#966010':'#1374a4');
    ring(cup,.012,.19,i?0xe5ae35:0x218fc5,.012);
  }
  return s=>{
    aqueous(0,s.water,s.mixing);
    oil(s.water,s.water+s.oil,s.mixing);
    const t=s.plug;
    plug.position.set(.31*Math.max(0,(t-.35)/.65),.982+.125*Math.min(1,t/.35),-.2);
    carriage.position.x=plug.position.x;
    stem.scale.y=carriage.position.y-plug.position.y-.046;
    stem.position.y=-stem.scale.y/2;
  };
}

function pickup({node,bench}){
  const tool=node('Magnet'),bar=group(tool);
  bar.name='SlidingBar';
  for(const id of ['Detail2','Detail3'])bar.add(node(id));
  badge(bench,bar,'N',.11,0,.057,.117,'#a93724');
  badge(bench,bar,'S',-.11,0,.057,.117,'#02608b');
  box(tool,0,-.037,0,.445,.007,.112,steel);
  for(const sign of [-1,1]){
    box(tool,sign*.218,.187,0,.012,.45,.106,steel);
    bolt(tool,sign*.218,.395,0,.02,.055,brass);
    bolt(bar,sign*.056,.257,0,.011,.447,steel);
  }
  // Transparent protective shoe and spring-loaded thumb grip.
  const sleeve=box(tool,0,.18,0,.45,.44,.115,0xb6dfe1);
  glass(sleeve,.105);
  box(tool,0,.42,0,.455,.024,.126,rubber);
  box(bar,0,.501,0,.181,.05,.09,0xd5a035);
  for(let i=-3;i<=3;i++)box(bar,i*.023,.528,0,.012,.008,.079,0x975823);
  const spring=group(tool,0,.432,0),pts=[];
  spring.name='ReturnSpring';
  for(let i=0;i<=112;i++){
    const a=i*Math.PI/7;
    pts.push(new T.Vector3(.025*Math.sin(a),i/112,.025*Math.cos(a)));
  }
  fit(spring,new T.TubeGeometry(new T.CatmullRomCurve3(pts),112,.004,6,false),steel);
  for(let i=0;i<4;i++){
    const iron=node('Iron'+i),plastic=node('Plastic'+i);
    ring(iron,.029,.025,0x526365,.004);
    bolt(iron,0,.029,0,.019,.002,0x303e41);
    for(const sign of [-1,1])bolt(plastic,sign*.025,.031,0,.016,.006,0xe57438);
  }
  ring(node('Bin'),.17,.28,steel,.01);
  return s=>{
    bar.position.y=.34*s.retract;
    // Ends stay on the guide plate and the underside of the moving thumb pad.
    spring.scale.y=.044+bar.position.y;
  };
}
function evaporation({node,nodes,bench,effects,bag}){
  const base=group(effects,.95,.08,-.2);
  box(base,0,.047,.345,.65,.093,.10,0x365560);
  for(const x of [-.276,.276])for(const z of [-.25,.29])bolt(base,x,.006,z,.03,.012,rubber);
  const hot=bolt(base,0,.113,0,.256,.025,0x919a9c);
  for(const r of [.09,.17,.243])ring(base,.127,r,0x424849,.004);
  const knob=group(base,.175,.086,.351);
  knob.name='Heat';nodes.set('Heat',knob);
  bolt(knob,0,.022,0,.081,.051,rubber);
  bolt(knob,0,.05,0,.069,.012,steel);
  box(knob,0,.058,-.046,.014,.006,.064,0xc12b20);
  for(let i=0;i<=10;i++){
    const a=(i-5)*.38;
    bolt(base,.175+.094*Math.sin(a),.098,.351-.094*Math.cos(a),.006,.004,i<=5?0x9ce9e8:0xffb374);
  }
  badge(bench,base,'가열',-.16,.095,.334,.166,'#264450',-Math.PI/2);
  const lamp=bolt(base,-.027,.097,.33,.019,.018,rubber);
  const dish=node('Dish');
  ring(dish,.101,.296,0xe0e9e3,.012);
  ring(dish,.015,.28,0xc7cdca,.011);
  node('Detail11').material=node('Detail11').material.clone();
  Object.assign(node('Detail11').material,{transparent:false,opacity:1,roughness:.31});
  node('Detail11').material.color.setHex(0xfaf6e5);
  const paper=node('Paper');
  const paperMat=node('Detail8').material=node('Detail8').material.clone();
  // Stipple the damp fine fraction with independent seeded coordinates.
  // The coarse fraction has a separate shallow relief with real facets.
  let seed=0x5a6d61;
  function random(){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return seed/4294967296;
  }
  const grainMap=paint(bench,512,512,g=>{
    g.fillStyle='#c89b60';g.fillRect(0,0,512,512);
    const tones=['#57301b91','#f3dfa0b5','#a37448c7','#f8f3de94','#864c29c4'];
    for(let i=0;i<22000;i++){
      const x=random()*512,y=random()*512,r=1+random()**2*4;
      g.fillStyle=tones[Math.floor(random()*tones.length)];
      g.fillRect(x,y,r,r*(.4+random()));
    }
  });
  const residue=node('Residue');
  residue.geometry=new T.CylinderGeometry(1,.94,1,64);
  residue.material=residue.material.clone();
  Object.assign(residue.material,{map:grainMap,bumpMap:grainMap,bumpScale:.0014,roughness:.97});
  const count=detail(370,760,1180);
  const flecks=bag.track(new T.InstancedMesh(new T.IcosahedronGeometry(1),
    new T.MeshStandardMaterial({flatShading:true,roughness:.94}),count));
  const grain=new T.Object3D(),hue=new T.Color();
  flecks.name='TrappedGrains';
  // Local coordinates are relative to the changing height and radius of the
  // deposit. Keep each grain embedded even while the first sand comes in.
  for(let i=0;i<count;i++){
    const a=2*Math.PI*random(),r=.966*Math.sqrt(random());
    const x=r*Math.cos(a),z=r*Math.sin(a);
    const diameter=.011+.018*random()**1.6;
    const mound=(1-r*r)*(.11+.042*Math.cos(8*x+3*z))+.025*random();
    grain.position.set(x,.471+mound,z);
    grain.rotation.set(.14*random(),random()*Math.PI,.14*random());
    grain.scale.set(diameter,.06+random()*.055,diameter*(.7+.3*random()));
    grain.updateMatrix();
    flecks.setMatrixAt(i,grain.matrix);
    const tint=random();
    flecks.setColorAt(i,hue.setHex(tint<.06?0x59331b:tint<.33?0xf5daa2:
      tint<.51?0x997142:0xd5a35f).multiplyScalar(.62+.48*random()));
  }
  flecks.raycast=()=>{};
  residue.add(flecks);
  // Individual halite cubes share one material with subtle highlights.
  const salt=new T.MeshStandardMaterial({color:0xfcfffb,roughness:.33,metalness:.07});
  node('Crystals').children.forEach((m,i)=>{
    m.material=salt;
    m.scale.multiplyScalar(.72+.41*Math.abs(Math.sin(i*4.01)));
    m.rotation.set(.13*Math.cos(i*3),i*3.21,.11*Math.sin(i*7));
  });
  paperMat.map=paint(bench,256,256,g=>{
    g.fillStyle='#f9f6e7';g.fillRect(0,0,256,256);
    for(let i=0;i<2400;i++){
      g.fillStyle=i%2?'#b49b7042':'#f1d6a45e';
      g.fillRect((17*i+13)%256,128+127*Math.sin(i*75.43),2+i%5,1);
    }
  });
  paperMat.roughness=.96;
  const folds=Array.from({length:22},(_,i)=>{
    const a=Math.PI*i/11,r=i%2?.277:.295;
    return new T.Vector3(Math.cos(a)*r,.418,Math.sin(a)*r);
  });
  fit(paper,new T.TubeGeometry(new T.CatmullRomCurve3(folds,true),88,.005,5,true),0xd6caa3);
  // Rail-mounted filter over a removable collecting dish.
  ring(paper,.317,.21,steel,.012);
  box(paper,0,.318,-.274,.046,.026,.15);
  bolt(paper,0,.033,-.356,.013,.614);
  box(paper,0,-.269,-.356,.31,.026,.133,rubber);
  bolt(paper,0,.316,-.356,.034,.075,brass);
  const hotColor=new T.Color(0xe55a35),coldColor=hot.material.color.clone();
  return s=>{
    const fraction=Math.min(1,s.mass.Paper.saltSolid/8);
    residue.material.color.setRGB(1,.94+.06*fraction,.88+.12*fraction);
    const depth=.036*(s.mass.Paper.sand+s.mass.Paper.saltSolid)/12;
    residue.scale.x=residue.scale.z=.181+depth*.764;
    flecks.visible=s.mass.Paper.sand>0;
    knob.rotation.y=1.9-3.8*s.power;
    hot.material.color.copy(coldColor).lerp(hotColor,s.power*.78);
    lamp.material.color.setHex(s.power?0xe64815:rubber);
    lamp.material.emissive.setHex(s.power?0xf43d06:0);
  };
}

function cartridge({node,bench,bag},id,i){
  const root=node(id),tone=[0xb0a79c,0xd1ac72,0xddded6][i];
  // Replace the repeated identical dots with media at different scales.
  for(const mesh of [...root.children])if(mesh.position.y>.02)root.remove(mesh);
  ring(root,.029,.217,steel);
  ring(root,-.026,.218,rubber);
  const top=bolt(root,0,.026,0,.21,.011,tone);
  top.material.metalness=0;top.material.roughness=.92;
  if(i===2){
    top.material.map=paint(bench,512,512,g=>{
      g.fillStyle='#eeeae4';g.fillRect(0,0,512,512);
      for(let y=0;y<512;y+=8)for(let x=0;x<512;x+=8){
        g.fillStyle='#aeb6ae';g.fillRect(x,y,7,7);
        g.fillStyle='#fff';
        if((x+y)%16)g.fillRect(x,y+2,8,4);
        else g.fillRect(x+2,y,4,8);
      }
    });
    return;
  }
  const count=i?detail(150,330,590):48;
  const size=i?.011:.033;
  const particles=new T.InstancedMesh(new T.DodecahedronGeometry(1),new T.MeshStandardMaterial({
    flatShading:true,roughness:.91}),count);
  const transform=new T.Object3D(),color=new T.Color();
  for(let j=0;j<count;j++){
    const r=(.212-size)*Math.sqrt((j+.5)/count),a=j*2.39996+.1*Math.sin(j*87);
    transform.position.set(r*Math.cos(a),.031,r*Math.sin(a));
    transform.rotation.set(.16*Math.sin(j),a,.25*Math.sin(a));
    transform.scale.set(size*(.8+.2*Math.sin(a)),size*.5,size);
    transform.updateMatrix();
    particles.setMatrixAt(j,transform.matrix);
    particles.setColorAt(j,color.setHex(tone).multiplyScalar(.65+.23*Math.cos(a*1.71)));
  }
  particles.raycast=()=>{};particles.name=id+'Bed';bag.track(particles);root.add(particles);
}
function filtration(ctx){
  const {node,bench}=ctx;
  ['Gravel','Sand','Cloth'].forEach((id,i)=>cartridge(ctx,id,i));
  const column=node('Column');
  for(const y of [0,.43])ring(column,y,.289);
  for(const x of [-.14,0,.14])box(column,x,.007,0,.025,.014,.421);
  const water=bolt(column,0,0,0,.274,1,0x704c2a);
  water.material.transparent=true;water.material.opacity=.64;water.material.depthWrite=false;
  const ripple=ring(column,0,.272,0xa87c41,.003);
  graduations(bench,node('Beaker'),.22,.26,.022,10,10);
  return s=>{
    const bottom=s.layers.reduce((h,key)=>Math.max(h,node(key).position.y-.39+.0275),.016);
    const depth=.00232*s.columnWater;
    water.visible=ripple.visible=depth>1e-5;
    water.position.y=bottom+depth/2;water.scale.y=Math.max(.00001,depth);
    ripple.position.y=bottom+depth;
  };
}

function sieve({node,bench}){
  ring(node('Receiver'),.089,.36);
  for(const [id,color,name] of [['Coarse',0xbd8044,'굵음'],['Fine',0x327a84,'고움']]){
    const base=node(id);
    for(let i=0;i<2;i++){
      const sign=i===0?-1:1;
      for(const z of [-.28,.28])bolt(base,sign*.291,.085,z,.012,.008,brass);
      box(base,0,.086,sign*.3,.59,.009,.024,color);
    }
    for(let i=0;i<6;i++)box(base,0,.018,.331+i*.026,.078,.006,.009,rubber);
    badge(bench,base,name,0,.046,.313,.154,id==='Fine'?'#1b555e':'#854931');
  }
  return ()=>{};
}
export function mountMixtureKit(ctx){
  const {node,bench,q,model,effects,bag}=ctx;
  finishTray(bench,node('Tray'),effects);
  if(['sieve','layers','clean-water'].includes(q)){
    const arm=node('Detail3'),height=arm.position.y;
    // End the horizontal strut at the retaining ring. The original
    // cylinder ran to the centre of the glass (and blocked the sieve).
    const supportRadius=q==='sieve'?.27:q==='layers'?radiusAt(height-.40)+.016:.302;
    const length=Math.hypot(.39,.15);
    const span=length-supportRadius;
    arm.scale.y=span;
    arm.position.set(-.39+span*.39/(2*length),height,-.35+span*.15/(2*length));
    node('Detail4').visible=false;
    const support=ring(effects,q==='sieve'?height-.007:height,supportRadius,steel,q==='sieve'?.007:.009);
    support.position.z=-.2;
    support.name='ClampRing';
    bolt(effects,-.39,height,-.35,.044,.084,rubber);
    bolt(effects,-.39,.145,-.35,.045,.024,steel);
    box(effects,-.439,height,-.34,.071,.018,.019,steel);
    bolt(effects,-.474,height,-.34,.021,.038,brass);
  }
  if(q==='sieve')graduations(bench,node('Sample'),.18,.22,.04,10,0);
  if(q==='salt-sand'){
    graduations(bench,node('Bottle'),.14,.36,.056,10,5);
    graduations(bench,node('Sample'),.20,.26,.026,10,0);
  }
  if(q==='clean-water')graduations(bench,node('Mud'),.17,.26,.019,10,10);
  const update=({sieve,'magnet-sort':pickup,layers:separator,'salt-sand':evaporation,'clean-water':filtration})[q](ctx);
  for(const root of [model,effects])root.traverse(o=>{
    if(o.isMesh){bag.track(o.geometry);for(const mat of [].concat(o.material))bag.track(mat);}
  });
  return update;
}
