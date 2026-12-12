import * as THREE from 'three';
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
    flex.skin=shape(skin,disk,1,(x,z)=>Math.max(0,1-x*x-z*z)**1.5/skin.scale.y);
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
    }
    for(const e of [-1,1]) {
      box(model,.94+e*.299,.327,-.16,.031,.035,.43,ink);
      for(let i=-1;i<=1;i++) rod(model,.94+e*.328,.337,-.16+.115*i,.018,.044,chrome);
    }
    rim(model,.94,.321,-.16,.154,.008,brass);
    const stick=node('Mallet');
    node('Detail47').visible=false;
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
    const sections=[];
    for(let i=-8;i<12;i++) {
      const section=i<0 ? new THREE.Group() : node('Section'+i);
      section.name='Section'+i;
      node('Ruler').add(section);
      section.clear();
      section.position.set((i+.5)/12,0,0);
      const blade=add(section,new THREE.BoxGeometry(.084,.029,.21),i>=9 ? '#0077b5' : '#009fbf',0,0,0,.16);
      const major=[-4,0,4].includes(i);
      const mark=surface(ctx=>{
        ctx.clearRect(0,0,512,256);
        ctx.fillStyle=major ? '#ffce38' : '#e0ffff';
        for(let j=0;j<10;j++) ctx.fillRect(2+j*51,0,j===0 ? 42 : 13,j===0 ? 90 : j===5 ? 60 : 32);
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
    return { clamp, handle, sections };
  }
  const speakers=model.children.filter(o=>o.name.startsWith('Speaker')).sort((a,b)=>a.position.x-b.position.x);
  for(const speaker of speakers) {
    for(const [h,r] of [[-.075,.106],[.12,.052]]) rim(speaker,0,h,.12,r,.009,chrome).rotation.x=0;
    box(speaker,0,.235,0,.162,.03,.085,'#fdad29');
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
    const probe=node('Probe');
    rim(probe,0,.024,0,.079,.011,chrome);
    rod(probe,0,.032,0,.055,.018,ink);
    rod(probe,0,.045,0,.033,.009,'#ed6029');
    box(probe,.24,.12,0,.093,.011,.079,'#84edd2');
  }
  if(quest==='noise') {
    wood('Slot');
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
        for(let i=-3;i<=3;i++) rod(holder,.026,0,.054*i,.032,.47,shade);
        for(const s of [-1,1]) box(holder,.056,s*.20,0,.012,.014,.38,'#f9bd6e');
      } else {
        for(let i=-2;i<=2;i++) box(holder,.036,i*.09,0,.035,.081,.377,shade);
      }
    }
  }
  return { speakers, paths, flex };
}
