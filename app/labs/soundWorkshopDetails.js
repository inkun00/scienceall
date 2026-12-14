import * as THREE from 'three';
import { drumMode } from '../physics/soundEvidence.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Keep named GLB parts as anchors for picking and the rigid bodies.
export function finishWorkshop(bench, model, node, quest) {
  const { PI } = Math;
  const maple = '#bd8046', brass = '#eda53f', chrome = '#bec9c8', ink = '#223445';
  function add(parent, geometry, color, x,y,z, metalness=.05) {
    const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color,roughness:metalness>.2 ? .31 : .62,metalness}));
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
  }
  function box(parent,x,y,z,w,h,d,color) {
    return add(parent,new RoundedBoxGeometry(w,h,d,2,.012),color,x,y,z);
  }
  function rod(parent,x,y,z,r,h,color) {
    return add(parent,new THREE.CylinderGeometry(r,r,h,24),color,x,y,z,.32);
  }
  function rim(parent,x,y,z,r,t,color) {
    const mesh=add(parent,new THREE.TorusGeometry(r,t,8,48),color,x,y,z,.4);
    mesh.rotation.x=PI/2;
    return mesh;
  }
  function surface(draw) {
    const c=document.createElement('canvas');
    c.width=512; c.height=256;
    draw(c.getContext('2d'));
    const t=new THREE.CanvasTexture(c);
    t.colorSpace=THREE.SRGBColorSpace;
    bench.ownedTex.push(t);
    return t;
  }
  const screens=[];
  function lcd(root,x,y,z,w,h,read,rotate=0) {
    const tex=surface(()=>{});
    const panel=new THREE.Mesh(new THREE.PlaneGeometry(w,h),
      new THREE.MeshBasicMaterial({map:tex,toneMapped:false}));
    panel.position.set(x,y,z);panel.rotation.x=rotate;
    root.add(panel);
    let prev;
    screens.push(data=>{
      const [label,txt,ratio,wave]=read(data);
      const key=label+txt+ratio+wave;
      if(key===prev)return;
      prev=key;
      const g=tex.image.getContext('2d');
      g.fillStyle='#0a2334';g.fillRect(0,0,512,256);
      g.fillStyle='#d3eced';g.textAlign='left';g.textBaseline='middle';
      g.font='bold 37px monospace';g.fillText(label,24,38,465);
      g.font='bold 94px monospace';g.fillStyle='#95f6d1';
      g.fillText(txt,23,118,468);
      if(wave){
        g.lineWidth=5;g.strokeStyle='#58eabf';g.beginPath();
        for(let d=0;d<=462;d++){
          const y=207-38*ratio*Math.cos(d*wave*.000141);
          if(!d)g.moveTo(24,y);else g.lineTo(24+d,y);
        }
        g.stroke();
      }else for(let j=0;j<18;j++){
        g.fillStyle=j>=ratio*18?'#265263':j<14?'#72dba8':'#fcc357';
        g.fillRect(23+j*26,193,19,37);
      }
      tex.needsUpdate=true;
    });
  }
  const cones=[];
  function display(data) {
    screens.forEach(draw=>draw(data));
    for(const [i,{cone,icon}] of cones.entries()){
      const key=['Wood','Water','Air'][i];
      const sent=data.signal?.key===key;
      const on=sent || data.listening;
      icon.material.emissive.setHex(on?0xffb516:data.repeating===key?0x3ab498:0);
      cone.position.z=.128+(on?.009*Math.sin(data.seconds*34)*(data.meter?.gain??1):0);
    }
  }
  function cloth(base,thread){
    const t=surface(ctx=>{
      ctx.fillStyle=base;ctx.fillRect(0,0,512,256);
      for(let j=0;j<256;j+=3){
        ctx.fillStyle=thread;
        ctx.fillRect(0,j,512,1);ctx.fillRect(j*2,0,2,256);
      }
    });
    t.anisotropy=4;
    return new THREE.MeshStandardMaterial({map:t,roughness:.9});
  }
  const grain=surface(ctx=>{
    ctx.fillStyle='#ebbb84'; ctx.fillRect(0,0,512,256);
    for(let j=0;j<185;j++) {
      ctx.strokeStyle=j%6 ? '#78452224' : '#fff8dc88';
      ctx.beginPath();
      for(let i=0;i<=512;i+=4) ctx.lineTo(i,j*1.4+3*Math.sin(i/51+j*.047)+Math.sin(i*.16+j*24));
      ctx.stroke();
    }
  });
  function wood(id) {
    const mesh=node(id);
    if(!mesh) return;
    const {x,y,z}=mesh.scale;
    mesh.geometry=new RoundedBoxGeometry(x,y,z,2,.018);
    mesh.scale.setScalar(1);
    mesh.material=new THREE.MeshStandardMaterial({map:grain,roughness:.58});
  }
  const tray=node('Tray');
  tray.material=new THREE.MeshStandardMaterial({color:'#19465c',roughness:.9});
  for(const d of [-1,1]) {
    box(model,0,.056,.74*d,2.98,.032,.035,maple);
    box(model,1.47*d,.056,0,.032,.032,1.48,maple);
    for(const e of [-1,1]) rod(model,1.411*d,.061,.68*e,.022,.009,chrome);
  }
  if(node('Bar0')) {
    wood(quest==='pitch' ? 'Detail41' : 'Detail28');
    for(let i=0;i<3;i++) {
      const bar=node('Bar'+i), size=.35+i*.13;
      const plate=bar.children.find(n=>n.scale.x>.1);
      plate.geometry=new RoundedBoxGeometry(.16,.05,size,3,.018);
      plate.scale.setScalar(1);
      plate.material=new THREE.MeshStandardMaterial({color:['#ed6144','#ffc243','#2ab7c0'][i],metalness:.28,roughness:.28});
      for(const s of [-1,1]) rim(bar,0,.028,s*.29*size,.023,.006,ink);
    }
  }
  const flex={};
  if(node('Skin')) {
    // Displace the membrane centre and the string midpoints, leaving all edges fixed.
    function shape(mesh,geometry,axis,weight) {
      mesh.geometry=geometry;
      const attr=geometry.getAttribute('position');
      const original=attr.array.slice();
      const weights=Array.from({length:attr.count},(_,i)=>weight(attr.getX(i),attr.getZ(i)));
      let previous=0;
      return displacement=>{
        if(displacement===previous) return;
        previous=displacement;
        for(let i=0;i<attr.count;i++)
          attr.array[3*i+axis]=original[3*i+axis]+displacement*weights[i];
        attr.needsUpdate=true;
        geometry.computeVertexNormals();
      };
    }
    const skin=node('Skin');
    // Multiple concentric rings on top allow visible bending without moving the rim.
    const disk=new THREE.RingGeometry(.00001,1,64,14).rotateX(-PI/2).translate(0,.5,0);
    skin.material=new THREE.MeshStandardMaterial({color:'#e3c89c',side:THREE.DoubleSide});
    flex.skin=shape(skin,disk,1,(x,z)=>drumMode(Math.hypot(x,z))/skin.scale.y);
    skin.material.map=surface(g=>{
      const grd=g.createRadialGradient(256,128,24,256,128,294);
      grd.addColorStop(0,'#fffcf1');grd.addColorStop(1,'#e5d6b9');
      g.fillStyle=grd;g.fillRect(0,0,512,256);
      for(let i=0;i<7500;i++){
        g.fillStyle=i%2?'#47321819':'#fffaff68';
        g.fillRect((193*i)%511,(409*i+(i%13)*i)%255,1.7,1);
      }
    });
    rim(model,-.91,.446,-.16,.35,.007,'#eecb85');
    const kernel=new THREE.SphereGeometry(1,14,10);
    const seedMat=new THREE.MeshStandardMaterial({color:'#fff9db',roughness:.49});
    for(let i=0;i<12;i++){
      const seed=node('Rice'+i);
      seed.geometry=kernel;seed.material=seedMat;seed.rotation.y=i*2.39;
      seed.scale.set(.033,.016,.013);
    }
    const barrel=node('Detail1');
    barrel.geometry=new THREE.CylinderGeometry(1,1,1,64);
    barrel.material=cloth('#ab402c','#ead3a62a');
    for(let i=0;i<3;i++) {
      const id='String'+i, string=node(id);
      const band=new THREE.CylinderGeometry(.85,.85,2,12,36).rotateZ(Math.PI/2);
      flex[id]=shape(string,band,2,x=>Math.cos(x*PI/2)/string.scale.z);
    }
    wood('Detail41');
    for(const h of [.09,.41]) rim(model,-.91,h,-.16,.362,.018,chrome);
    for(let i=0;i<12;i++) {
      const a=i*PI/6, x=-.91+.363*Math.cos(a), z=-.16+.363*Math.sin(a);
      for(const h of [.14,.36]) rod(model,x,h,z,.021,.055,chrome);
      rod(model,x,.254,z,.008,.284,chrome);
      rod(model,x,.401,z,.015,.025,brass);
    }
    for(const e of [-1,1]) {
      box(model,.94+e*.299,.327,-.16,.031,.035,.43,ink);
      for(let i=-1;i<=1;i++) rod(model,.94+e*.328,.337,-.16+.115*i,.018,.044,chrome);
    }
    rim(model,.94,.321,-.16,.154,.008,brass);
    const stick=node('Mallet');
    node('Detail47').visible=false;
    const head=node('Detail48');
    head.geometry=new THREE.SphereGeometry(1,32,24);
    head.material=cloth('#c2392c','#ffd7a533');
    rod(stick,.26,0,0,.025,.46,maple).rotation.z=PI/2;
    rod(stick,.42,0,0,.036,.17,ink).rotation.z=PI/2;
    for(let j=0;j<4;j++) rod(stick,.36+j*.034,0,0,.037,.009,brass).rotation.z=PI/2;
    rim(stick,0,0,0,.083,.004,'#fcddaf').rotation.x=0;
  }
  if(node('Ruler')) {
    wood('Detail1');
    node('Detail1').position.x=-.785;
    const clamp=new THREE.Group();
    clamp.name='Clamp';
    clamp.position.set(-.52,.575,.08);
    model.add(clamp);
    node('Detail2').visible=false; node('Detail3').visible=false;
    box(clamp,0,0,0,.31,.12,.41,ink);
    for(const s of [-1,1]) rod(model,-.52,.565,.08+s*.176,.018,.17,chrome);
    rod(clamp,0,.094,0,.045,.08,chrome);
    rod(clamp,0,.145,0,.103,.08,brass);
    for(let j=0;j<16;j++) {
      const theta=j*PI/8;
      rod(clamp,.102*Math.sin(theta),.145,.102*Math.cos(theta),.008,.074,'#b97416');
    }
    for(let j=0;j<4;j++) rim(clamp,0,.07+.013*j,0,.046,.004,ink);
    box(model,-.36,.459,.08,.018,.041,.5,'#f6ad2b');
    const handle=box(clamp,0,.19,0,.25,.029,.065,'#ffb22e');
    rim(clamp,0,.185,0,.068,.006,ink);
    const pointer=add(clamp,new THREE.ConeGeometry(.025,.052,3),brass,.14,.055,.17);
    pointer.rotation.z=-PI/2;
    const thread=new THREE.CatmullRomCurve3(Array.from({length:162},(_,i)=>new THREE.Vector3(
      .045*Math.cos(i*.263),.062+i*.00038,.045*Math.sin(i*.263))));
    add(clamp,new THREE.TubeGeometry(thread,152,.004,5,false),chrome,0,0,0,.6);
    const sections=[];
    for(let i=-8;i<12;i++) {
      const section=i<0 ? new THREE.Group() : node('Section'+i);
      section.name='Section'+i;
      node('Ruler').add(section);
      section.clear();
      section.position.set((i+.5)/12,0,0);
      const blade=add(section,new THREE.BoxGeometry(.084,.029,.21),i>=9 ? '#0077b5' : '#009fbf',0,0,0,.16);
      const major=[-4,0,4].includes(i);
      blade.material.metalness=.44;blade.material.roughness=.315;
      const mark=surface(ctx=>{
        ctx.clearRect(0,0,512,256);
        ctx.fillStyle=major ? '#ffce38' : '#e0ffff';
        for(let j=0;j<10;j++) ctx.fillRect(2+j*51,0,j===0 ? 42 : 13,j===0 ? 90 : j===5 ? 60 : 32);
        if(i===11){
          ctx.font='bold 92px monospace';ctx.fillText('0',307,222);
          ctx.fillRect(494,0,18,101);
        }
        if((12-i)%2===0) {
          ctx.font='bold 128px sans-serif'; ctx.textAlign='center';
          ctx.save(); ctx.scale(2.43,1); ctx.fillText(12-i,104,226); ctx.restore();
        }
      });
      const ticks=new THREE.Mesh(new THREE.PlaneGeometry(.083,.21),new THREE.MeshBasicMaterial({map:mark,transparent:true,depthWrite:false}));
      ticks.rotation.x=-PI/2; ticks.position.y=.015; blade.add(ticks);
      sections.push(section);
    }
    if(quest==='volume') for(let i=0;i<8;i++) {
      const p=node('Lamp'+i).position;
      box(model,p.x,p.y,p.z-.009,.19,.057,.014,'#406777');
    }
    if(quest==='volume'){
      box(model,.76,.67,-.39,.438,.265,.131,ink);
      box(model,.76,.337,-.39,.075,.475,.07,chrome);
      box(model,.76,.085,-.39,.317,.05,.24,ink);
      lcd(model,.76,.67,-.32,.391,.223,({pulse})=>[
        'PEAK   '+(pulse?Math.ceil(pulse.force*8):0)+'/8',
        pulse?Math.round(pulse.hz)+' Hz':'— Hz',pulse?.force??0,pulse?.hz??0]);
    }
    return { clamp, handle, sections, display };
  }
  const speakers=model.children.filter(o=>o.name.startsWith('Speaker')).sort((a,b)=>a.position.x-b.position.x);
  for(const speaker of speakers) {
    for(const [h,r] of [[-.075,.106],[.12,.052]]) rim(speaker,0,h,.12,r,.009,chrome).rotation.x=0;
    const icon=box(speaker,0,.235,0,.162,.03,.085,'#fdad29');
    const unit=speaker.children[0];
    unit.geometry=new RoundedBoxGeometry(.32,.46,.2,2,.018);
    unit.scale.setScalar(1);
    unit.material=new THREE.MeshStandardMaterial({color:'#192d3c',roughness:.41});
    const cone=new THREE.Group();
    speaker.add(cone);cone.position.set(0,-.075,.128);
    for(const m of speaker.children.slice(1,3))m.visible=false;
    const paper=add(cone,new THREE.CylinderGeometry(.096,.035,.047,48,1,true),'#506475',0,0,-.022,.21);
    paper.rotation.x=PI/2;paper.material.side=THREE.DoubleSide;
    const dome=add(cone,new THREE.SphereGeometry(.041,28,14),'#233344',0,0,-.023,.29);
    dome.scale.z=.65;
    rim(cone,0,0,0,.094,.01,'#101923').rotation.x=0;
    cones.push({cone,icon});
    for(const s of [-1,1]) for(const t of [-1,1]) rod(speaker,.129*s,.205*t,.106,.009,.015,chrome).rotation.x=PI/2;
  }
  const paths={};
  if(quest==='medium') {
    wood('Detail9');
    for(const s of [-1,1]) {
      box(model,.32*s,.50,.08,.027,.025,.56,chrome);
      box(model,0,.50,.08+s*.27,.64,.025,.024,chrome);
      for(let i=0;i<4;i++) box(model,.26*s,.14+.08*i,.365,.05,.009,.006,'#ffffff');
    }
    box(model,-.9,.322,-.265,.14,.075,.16,maple);
    box(model,0,.24,-.252,.14,.095,.21,ink);
    for(let i=0;i<3;i++) {
      const key=['Wood','Water','Air'][i];
      paths[key]=Array.from({length:15},(_,j)=>{
        const bead=add(model,new THREE.SphereGeometry(.023,12,8),'#ffb628',(i-1)*.90,[.393,.31,.30][i],-.34+.043*j);
        bead.visible=false;
        bead.material.emissive.set('#dd7100');
        return bead;
      });
    }
    const support=node('Detail17');
    support.material=support.material.clone();support.material.transparent=true;
    support.material.opacity=.56;support.material.depthWrite=false;
    for(const [i,lane] of ['Wood','Water','Air'].entries()){
      const x=(i-1)*.9;
      const scale=box(model,x-.258,.118,.072,.054,.016,.58,chrome);
      const markings=surface(ctx=>{
        ctx.clearRect(0,0,512,256);
        ctx.fillStyle='#0a1a30';
        for(let i=0;i<=50;i++)ctx.fillRect(0,Math.round(i*5.08),i%10===0?436:i%5===0?277:155,1.7);
      });
      const face=new THREE.Mesh(new THREE.PlaneGeometry(.054,.566),new THREE.MeshBasicMaterial({map:markings,transparent:true}));
      scale.add(face);face.rotation.x=-PI/2;face.position.y=.009;
      if(lane==='Air'){
        const tube=add(model,new THREE.CylinderGeometry(.229,.229,.49,48,1,true),'#b8e2fb',x,.30,.058);
        tube.rotation.x=PI/2;
        tube.material.transparent=true;tube.material.opacity=.115;tube.material.depthWrite=false;
      }
    }
    const probe=node('Probe');
    rim(probe,0,.024,0,.079,.011,chrome);
    rod(probe,0,.032,0,.055,.018,ink);
    rod(probe,0,.045,0,.033,.009,'#ed6029');
    box(probe,.24,.12,0,.093,.011,.079,'#84edd2');
    for(let i=0;i<5;i++)rod(probe,.092+.014*i,.042,0,.041,.007,ink).rotation.z=PI/2;
    for(let i=0;i<12;i++)rod(probe,.064*Math.cos(i*PI/6),.018,.064*Math.sin(i*PI/6),.005,.015,ink);
  }
  if(quest==='noise') {
    wood('Slot');
    box(model,.908,.689,-.33,.317,.194,.144,ink);
    rod(model,.912,.825,-.32,.033,.122,chrome);
    const foam=add(model,new THREE.SphereGeometry(.074,24,16),'#2f373e',.912,.906,-.32);
    foam.material=cloth('#263644','#080d1c41');
    lcd(model,.91,.691,-.255,.271,.15,({meter,listening})=>[
      listening?'SPL    MODEL':'MODEL    OFF',Math.round(meter.db)+' dB',meter.gain,0]);
    const clothMat=cloth('#b83d32','#ffdfa755');
    const felt=cloth('#494975','#bac2ee35');
    for(let i=0;i<9;i++) box(model,1.02,.107+i*.06,-.25,.039,.008,.015,chrome);
    for(const key of ['Empty','Foam','Mat','Curtain']) {
      const holder=node('Panel'+key);
      box(holder,0,.285,0,.10,.05,.21,brass);
      for(const d of [-1,1]) for(const s of [-1,1]) {
        rod(holder,0,d*.24,.21*s,.016,.094,chrome).rotation.z=PI/2;
      }
      if(key==='Empty') continue;
      for(const part of holder.children.slice(5,11)) part.visible=false;
      const shade={Foam:'#2a8385',Mat:'#535678',Curtain:'#b33d39'}[key];
      if(key==='Foam') {
        for(let i=-2;i<=2;i++) for(let j=-3;j<=3;j++) {
          const peak=add(holder,new THREE.ConeGeometry(.046,.059,4),shade,.053,.067*j,.073*i);
          peak.rotation.z=-PI/2; peak.rotation.x=PI/4;
        }
      } else if(key==='Curtain') {
        const pleat=new THREE.PlaneGeometry(.385,.47,84,9);
        const p=pleat.attributes.position;
        for(let j=0;j<p.count;j++)p.setZ(j,.026*Math.sin(2*PI*7*p.getX(j)/.385));
        pleat.computeVertexNormals();
        const curtain=new THREE.Mesh(pleat,clothMat);
        curtain.material.side=THREE.DoubleSide;
        curtain.rotation.y=PI/2;curtain.position.x=.033;holder.add(curtain);
        for(let i=-3;i<=3;i++)rim(holder,.036,.227,.053*i,.013,.004,brass).rotation.x=0;
        for(const s of [-1,1]) box(holder,.056,s*.20,0,.012,.014,.38,'#f9bd6e');
      } else {
        for(let i=-2;i<=2;i++)box(holder,.036,i*.09,0,.035,.081,.377,shade).material=felt;
      }
    }
  }
  return { speakers, paths, flex, display };
}
