import { exhibitMesh } from './toolModel.js';
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { finishTray,fit,prepareStone } from './g5FieldKit.js';

const turn=Math.PI/2;
const steel=0x97afb6,brass=0xd39b50,rubber=0x1b2c38;
const block=(parent,x,y,z,w,h,d,c=steel,m=.5)=>fit(parent,new THREE.BoxGeometry(w,h,d),c,x,y,z,m);
const rim=(parent,x,y,z,r,t,c=brass)=>{
  const circle=fit(parent,new THREE.TorusGeometry(r,t,8,56),c,x,y,z);
  circle.rotation.y=turn;
  return circle;
};
function knob(parent,x,y,z,r=.034){
  const screw=fit(parent,new THREE.CylinderGeometry(r,r,.033,24),brass,x,y,z,.63);
  block(screw,0,.016,0,r*1.25,.003,.006,rubber);
  return screw;
}
function plate(parent){
  // GLB plates use unit cubes and a world-space scale. Fasteners and
  // instrument labels stay in metres in this local coordinate frame.
  const group=new THREE.Group();
  group.scale.set(1/parent.scale.x,1/parent.scale.y,1/parent.scale.z);
  parent.add(group);
  return group;
}

function painted(bench,w,h,draw){
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  draw(c.getContext('2d'),w,h);
  const map=new THREE.CanvasTexture(c);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  bench.ownedTex.push(map);
  return map;
}
function panel(parent,w,h,map,x,y,z) {
  const label=new THREE.Mesh(new THREE.PlaneGeometry(w,h),
    new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));
  label.position.set(x,y,z);
  parent.add(label);
  return label;
}

function sourceHead(source,parallel,housing){
  const [barrel,bezel,window]=source.children;
  for(const [part,c] of [[barrel,0x21333e],[bezel,0xa77939],[window,0x7cb6c6]]){
    part.material=part.material.clone();
    part.material.color.setHex(c);
    part.material.metalness=.43;
    part.material.roughness=.34;
  }
  if(housing){
    barrel.removeFromParent();
    housing.position.x=-.009;
    source.add(housing);
  } else for(let j=0;j<6;j++)rim(source,-.105+j*.013,0,0,.089,.004,0x465e6b);
  rim(source,.093,0,0,.094,.005,steel);
  rim(source,.143,0,0,.085,.005,0xfcd387);
  const port=fit(source,new THREE.CylinderGeometry(.036,.036,.003,40),0xb1ffff,.151,0,0,0);
  port.rotation.z=turn;
  rim(source,.151,0,0,.039,.004,rubber);
  const collar=block(source,.003,.087,0,.099,.014,.083,0x142533);
  const key=block(collar,0,.013,0,.081,.024,.063,0x20bab1,.12);
  key.name='OpticalSwitch';
  const line=block(key,-.013,.012,0,.004,.003,.031,0xffffff,0);
  line.name='PowerStripe';
  if(parallel){
    const housing=plate(source.children.find(c=>c.name==='Detail7'));
    for(const sign of [-1,1]){
      block(housing,.016,.194*sign,0,.012,.012,.398,rubber);
      block(housing,.016,0,.194*sign,.012,.399,.012,rubber);
    }
    block(housing,.021,0,0,.003,.375,.375,0x9aded8,.1);
  }
  return on=>{
    key.rotation.z=on?.155:-.155;
    key.material.color.setHex(on?0x29dda0:0xe16a3b);
    key.material.emissive.setHex(on?0x008839:0x491108);
    port.material.emissive.setHex(on?0xffd396:0);
    window.material.emissive.setHex(on?0x329b95:0);
  };
}

function gateKit(bench,node,effects){
  const track=painted(bench,512,64,g=>{
    g.fillStyle='#bdcdd2';g.fillRect(0,0,512,64);
    g.strokeStyle='#183345';
    for(let j=0;j<=80;j++){
      const x=512*j/80;
      g.lineWidth=j%10?1.5:3;
      g.beginPath();g.moveTo(x,0);g.lineTo(x,j%10?17:32);g.stroke();
    }
  });
  const lamps=[];
  for(let j=0;j<3;j++){
    const gate=node('Gate'+j),x=gate.position.x;
    for(const m of gate.children){
      m.material=m.material.clone();
      m.material.color.setHex(0x254d56);m.material.roughness=.42;
    }
    for(const sign of [-1,1]){
      block(gate,0,0,.228*sign,.045,.458,.012);
      block(gate,0,.224*sign,0,.045,.012,.462);
      for(const face of [-1,1]){
        block(gate,.0216*face,sign*.044,0,.001,.008,.096,brass);
        block(gate,.0216*face,0,sign*.045,.001,.08,.008,brass);
      }
    }
    knob(gate,0,.241,.17,.024);
    const pilot=fit(gate,new THREE.SphereGeometry(.018,12,8),0xffd267,0,.222,-.154,0);
    lamps.push(pilot);
    const serial=painted(bench,100,100,g=>{
      g.fillStyle='#ffcf83';g.fillRect(0,0,100,100);
      g.fillStyle='#132934';g.font='bold 84px sans-serif';g.textAlign='center';g.fillText(String(j+1),50,79);
    });
    for(const face of [-1,1])panel(gate,.085,.085,serial,face*.023,.142,0).rotation.y=face*turn;
    block(effects,x,.079,0,.094,.003,1.27,steel);
    panel(effects,.807,.067,track,x,.081,0).rotation.set(-turn,0,turn);
  }
  return o=>lamps.forEach((m,i)=>{
    const pass=o.gates?.[i],stop=o.spots.some(p=>p.id==='Gate'+i);
    m.material.color.setHex(pass?0x12f4b2:stop?0xff9633:0x283438);
    m.material.emissive.setHex(pass?0x00a85a:stop?0xc04e16:0);
  });
}

function angleDial(bench,effects,full){
  const texture=painted(bench,1024,1024,(g,w,h)=>{
    g.translate(w/2,h/2);
    g.textAlign='center';g.textBaseline='middle';g.font='bold 35px sans-serif';
    for(let face=0;face<(full?2:1);face++){
      g.save();
      g.rotate(face*Math.PI);
      g.strokeStyle='rgba(13,40,56,.80)';g.lineWidth=116;
      g.beginPath();g.arc(0,0,443,0,Math.PI);g.stroke();
      for(let d=-90;d<=90;d++){
        g.save();
        g.rotate(-d*Math.PI/180);
        g.strokeStyle=d===0?'#ffe079':'#ddf8ff';g.lineWidth=d%5?1.7:4;
        g.beginPath();g.moveTo(0,388);g.lineTo(0,d%5?402:d%15?413:432);g.stroke();
        g.restore();
        if(d%15===0 && Math.abs(d)<90){
          const a=d*Math.PI/180;
          g.fillStyle=d===0?'#ffe079':'#ffffff';
          g.fillText(String(Math.abs(d)),Math.sin(a)*466,Math.cos(a)*466);
        }
      }
      g.restore();
    }
  });
  const group=new THREE.Group();
  effects.add(group);
  const dial=panel(group,.73,.73,texture,0,0,0);
  dial.rotation.x=-turn;
  dial.material.side=THREE.DoubleSide;
  dial.renderOrder=1;
  return o=>{
    group.visible=Boolean(o.normal);
    if(!o.normal)return;
    // Zero follows the actual local surface normal through the point of impact.
    const {point,dir}=o.normal;
    group.position.copy(point);group.position.y-=.008;
    group.rotation.y=Math.atan2(dir.x,dir.z);
  };
}

function mirrorKit(ctx){
  const {bench,node,bag}=ctx;
  const mirror=node('Mirror'),frame=plate(mirror);
  const small=bench.renderer.domElement.clientWidth<650;
  const polished=bag.track(new Reflector(new THREE.PlaneGeometry(.943,.36),{
    color:0xc3e0ed,textureWidth:small?320:640,textureHeight:small?144:288,
    clipBias:.002,multisample:0,
  }));
  polished.name='PolishedFace';
  polished.position.z=.0172;
  frame.add(polished);
  mirror.material=mirror.material.clone();
  mirror.material.transparent=false;
  mirror.material.opacity=1;
  for(const sign of [-1,1]){
    block(frame,0,.184*sign,.005,.958,.012,.026);
    block(frame,.474*sign,0,0,.012,.365,.027);
  }
  knob(frame,0,.193,-.011,.032);
  const card=plate(node('Target'));
  for(const r of [.068,.045,.023]){
    const mark=fit(card,new THREE.TorusGeometry(r,.003,6,40),0x823c24,0,0,-.014,0);
    mark.material.side=THREE.DoubleSide;
  }
  block(card,0,0,-.0145,.139,.002,.001,0x81371a);
  block(card,0,0,-.0145,.002,.139,.001,0x81371a);
  const indicator=fit(card,new THREE.SphereGeometry(.019,16,10),0x214457,0,.115,0,0);
  return (o,state)=>{
    polished.visible=!state.diffuse;
    indicator.material.emissive.setHex(o.observation?0x10e395:0);
  };
}

function lensKit(bench,node,effects) {
  const distance=painted(bench,2048,110,(g,w,h)=>{
    g.fillStyle='#f0e1b6';g.fillRect(0,0,w,h);
    g.fillStyle='#1c3046';g.font='bold 43px sans-serif';
    g.textAlign='center';
    for(let j=0;j<=120;j++) {
      const x=(j+3)*w/126;
      g.fillRect(x,0,j%5?2:4,j%10?j%5?22:31:46);
      if(!(j%10))g.fillText(String(j),x,94);
    }
  });
  panel(effects,1.26,.073,distance,.60,.163,.292).rotation.x=-turn;
  block(effects,.60,.152,.292,1.262,.019,.075,0x454f59);
  const screen=plate(node('Screen'));
  block(screen,-.021,-.252,.275,.008,.023,.11,0xad3321,.15);
  const face=painted(bench,512,512,(g,w,h)=>{
    g.fillStyle='#fbf8f3';g.fillRect(0,0,w,h);
    g.translate(w/2,h/2);
    g.strokeStyle='#7392a1';g.lineWidth=2;
    for(let i=1;i<=5;i++){g.beginPath();g.arc(0,0,512*.05*i/.53,0,Math.PI*2);g.stroke();}
    g.fillStyle='#829eab';g.fillRect(0,-254,1.5,508);g.fillRect(-254,0,508,1.5);
  });
  panel(screen,.529,.529,face,-.0213,-.005,0).rotation.y=-turn;
  for(const z of [-.24,.24]){
    block(screen,.007,-.258,z,.056,.02,.04,rubber);
    block(effects,0,.125,z,2.582,.011,.044,rubber);
  }
  const wheel=knob(screen,.004,.276,0,.035);
  wheel.rotation.y=.66;
  const holder=new THREE.Group();
  holder.position.set(0,.42,0);
  effects.add(holder);
  rim(holder,0,0,0,.239,.009,0x263d4a);
  rim(holder,.008,0,0,.243,.004);
  rim(holder,-.008,0,0,.243,.004);
  block(holder,0,-.242,0,.058,.024,.08,0x495761);
  knob(holder,0,.249,0,.022);
  const beamStop=block(screen,.021,0,0,.006,.504,.504,0xb6c4cd);
  beamStop.material.roughness=.72;
}

async function eyeKit({bench,node,effects,eye}){
  const stone=await prepareStone(bench);
  node('Sample').material=node('Sample').material.clone();
  stone(node('Sample'),0xb97946,.0024);
  const mask=plate(node('Block'));
  for(const s of [-1,1])block(mask,0,.236*s,0,.051,.007,.35,0x624930);
  const housing=new THREE.Group();
  // Fixed observation pupil. The ray ends at its front aperture, not at
  // the inspection camera. The rear support is outside the optical path.
  housing.position.copy(eye);
  housing.lookAt(.86,.32,0);
  effects.add(housing);
  block(effects,.29,.071,.768,.18,.015,.226,0x38515e);
  fit(effects,new THREE.CylinderGeometry(.017,.024,.253,24),steel,.256,.204,.838);
  const globe=fit(housing,new THREE.SphereGeometry(.103,48,24),0xffeed8,0,0,-.096,0);
  globe.scale.set(1.04,.945,.898);
  const iris=fit(housing,new THREE.CylinderGeometry(.049,.05,.012,42),0x279c95,0,0,-.008,.23);
  iris.rotation.x=turn;
  iris.material.color.setHex(0xffffff);
  iris.material.map=painted(bench,384,384,(g,w,h)=>{
    g.translate(w/2,h/2);
    const gradient=g.createRadialGradient(0,0,64,0,0,192);
    gradient.addColorStop(0,'#192a34');gradient.addColorStop(.35,'#bc9760');
    gradient.addColorStop(.56,'#458e90');gradient.addColorStop(.93,'#215461');
    gradient.addColorStop(1,'#112539');
    g.fillStyle=gradient;g.fillRect(-w/2,-h/2,w,h);
    for(let j=0;j<376;j++){
      g.rotate(Math.PI*2/376);
      g.strokeStyle=j%3?'rgba(226,255,242,.35)':'rgba(8,26,54,.6)';
      g.lineWidth=1+j%3;
      g.beginPath();g.moveTo(0,88+14*Math.cos(3*j));
      g.quadraticCurveTo(5*Math.sin(j),114,0,164+16*Math.sin(4*j));g.stroke();
    }
  });
  const pupil=fit(housing,new THREE.CylinderGeometry(.024,.024,.005,32),0x122531,0,0,-.002,0);
  pupil.rotation.x=turn;
  fit(housing,new THREE.TorusGeometry(.049,.003,6,42),0x31545a,0,0,-.002);
  const cornea=fit(housing,new THREE.SphereGeometry(.05,28,14),0xbfe9fd,0,0,-.003,.1);
  fit(housing,new THREE.SphereGeometry(.007,14,10),0xf6f5ef,-.024,.022,.005,.08);
  cornea.scale.z=.22;cornea.material.transparent=true;cornea.material.opacity=.18;cornea.material.depthWrite=false;
  const cradle=fit(housing,new THREE.TorusGeometry(.106,.009,8,48,Math.PI),brass,0,0,-.092);
  cradle.rotation.z=Math.PI;
  return o=>iris.material.emissive.setHex(o.eyeIntensity>0?0x125552:0);
}

function waterKit(node,effects){
  for(const x of [-.74,.74])for(const z of [-.64,0])
    block(effects,x,.239,z,.016,.242,.016,steel);
  for(const z of [-.64,0])block(effects,0,.358,z,1.481,.007,.011,steel);
  const level=fit(effects,new THREE.PlaneGeometry(1.461,.621),0x79d8ef,0,.335,-.32,.21);
  level.rotation.x=-turn;
  level.material.transparent=true;
  level.material.depthWrite=false;
  level.material.opacity=.13;
  level.material.side=THREE.DoubleSide;
  node('Detail36').material=node('Detail36').material.clone();
  node('Detail36').material.color.setHex(0x264553);
  return (_,state)=>{
    level.visible=state.medium!==2;
    level.material.color.setHex(state.medium===0?0x79d8ef:0xc1bbe2);
  };
}

export async function makeOpticalKit(ctx){
  const {bench,q,node,effects,lab,bag}=ctx;
  const source=q==='lens'?'Emitter':node('Lamp')?'Lamp':'Laser';
  finishTray(bench,node('Tray'),effects);
  const power=sourceHead(node(source),q==='lens',await exhibitMesh(bench,'optical-source'));
  const angle=q==='refraction'||q==='reflection'?angleDial(bench,effects,q==='refraction'):null;
  const component=q==='straight'?gateKit(bench,node,effects):
    q==='visibility'?await eyeKit(ctx):q==='reflection'?mirrorKit(ctx):
      q==='lens'?lensKit(bench,node,effects):waterKit(node,effects);
  const shoes=[];
  for(const [id,item] of Object.entries(lab.items)){
    if(!item.foot)continue;
    const base=fit(effects,new THREE.CylinderGeometry(.066,.078,.013,36),rubber);
    fit(base,new THREE.CylinderGeometry(.043,.064,.018,24),steel,0,.012);
    const nut=fit(effects,new THREE.CylinderGeometry(.032,.034,.034,18),brass);
    shoes.push({id,base,nut});
  }
  // Children added after the original GLB also belong to this experiment.
  for(const root of [effects,node('Tray').parent])root.traverse(m=>{
    if(!m.isMesh)return;
    bag.track(m.geometry);
    for(const material of [].concat(m.material))bag.track(material);
  });
  return {
    source,
    switch:node('OpticalSwitch'),
    view(o,meshes,supports){
      power(lab.state.powered);
      angle?.(o);
      component?.(o,lab.state);
      for(const {id,base,nut} of shoes){
        const p=meshes[id].position;
        const pole=supports[id],h=pole.scale.y;
        base.position.set(p.x,pole.position.y-h/2+.006,p.z);
        base.visible=h>.026;
        nut.visible=h>.061;
        nut.position.set(p.x,pole.position.y+h*.18,p.z);
      }
    }
  };
}
