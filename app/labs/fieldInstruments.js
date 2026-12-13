import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

function part(parent,shape,material,x,y,z) {
  const m = new T.Mesh(shape,material);
  m.position.set(x,y,z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

const finish = (color,metalness=.15,roughness=.45) => new T.MeshStandardMaterial({color,metalness,roughness});

// Horizontal scale in the plane of travel. One scene unit is 100 cm.
// The enlarged worm has its own scale on the readout.
export function measuringRail(parent, x, y, z, length) {
  const scale = document.createElement('canvas');
  scale.width = 2048;
  scale.height = 84;
  const c = scale.getContext('2d');
  c.fillStyle='#e6debe';
  c.fillRect(0,0,2048,84);
  c.font='bold 40px sans-serif';
  c.textAlign='center';
  for (let i=0;i<=length*100;i+=5) {
    const px = Math.round(10+i/(length*100)*2028);
    c.fillStyle=i%50===0?'#a63016':'#182d35';
    c.fillRect(px,0,i%50===0?5:3,i%10===0?29:15);
    if(i%50===0) c.fillText(i,Math.max(23,Math.min(px,2005)),72);
  }
  const map=new T.CanvasTexture(scale);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  const bar=part(parent,new T.BoxGeometry(length+.03,.105,.022),finish('#394441'),x,y,z);
  const strip=part(parent,new T.PlaneGeometry(length,.095),new T.MeshBasicMaterial({map}),x,y,z+.012);
  strip.name='CentimetreScale';
  strip.castShadow=false;
  return bar;
}

// Original sealed compact camera, rear monitor and three-legged table support.
// Only the camera is picked. The stand stays on the bench during a transfer.
export function observationCamera(root, node, bodyName, dock) {
  for(const child of [...node.children]) {
    node.remove(child);
    child.traverse(n=>{n.geometry?.dispose(); n.material?.dispose?.();});
  }
  const rubber=finish('#101820',.08,.75), alloy=finish('#455b60',.63,.25);
  const metal=finish('#b7d0d5',.8,.22), trim=finish('#07a4a4',.4,.34);
  const red=finish('#e34225'), glass=finish('#16485e',.55,.08);
  const box=(p,m,w,h,d,x,y,z,r=.008)=>part(p,new RoundedBoxGeometry(w,h,d,2,r),m,x,y,z);
  const pin=(p,m,r,h,x,y,z,a=0)=>{
    const n=part(p,new T.CylinderGeometry(r,r,h,24),m,x,y,z);
    n.rotation.x=a;
    return n;
  };
  box(node,rubber,.36,.226,.164,0,0,0,.022).name=bodyName;
  box(node,trim,.359,.207,.069,0,0,-.037,.013);
  box(node,alloy,.348,.214,.055,0,0,-.083,.014);
  pin(node,rubber,.095,.025,-.033,0,-.115,Math.PI/2);
  pin(node,metal,.076,.012,-.033,0,-.13,Math.PI/2);
  pin(node,glass,.068,.013,-.033,0,-.142,Math.PI/2);
  pin(node,rubber,.039,.009,-.033,0,-.149,Math.PI/2);
  pin(node,red,.026,.014,.108,.116,-.008);
  pin(node,alloy,.018,.01,.03,.114,-.008);
  for(const x of [-.145,.145]) for(const y of [-.08,.08])
    pin(node,metal,.008,.005,x,y,-.112,Math.PI/2);
  for(let i=0;i<4;i++) pin(node,i===0?red:alloy,.014,.009,.14,.063-i*.043,.084,Math.PI/2);
  const display=document.createElement('canvas');
  display.width=256;display.height=160;
  const ctx=display.getContext('2d');
  const map=new T.CanvasTexture(display);
  map.colorSpace=T.SRGBColorSpace;
  const lcd=part(node,new T.PlaneGeometry(.256,.17),new T.MeshBasicMaterial({map}),-.027,0,.084);
  lcd.name='CameraLCD';
  const stand=new T.Group();
  stand.name='TableTripod';
  root.add(stand);
  stand.position.set(dock.x,0,dock.z);
  const pivot=dock.y-.18;
  box(stand,rubber,.19,.032,.155,0,dock.y-.13,0);
  pin(stand,metal,.02,.05,0,dock.y-.166,0);
  pin(stand,alloy,.053,.075,0,pivot-.018,0);
  pin(stand,rubber,.024,.042,0,pivot-.018,.057,Math.PI/2);
  for(let i=0;i<3;i++){
    const a=i*2*Math.PI/3;
    const foot=new T.Vector3(.22*Math.sin(a),.014,.22*Math.cos(a));
    const dir=new T.Vector3(0,pivot-.024,0).sub(foot);
    const mid=foot.clone().addScaledVector(dir,.5);
    const leg=pin(stand,alloy,.018,dir.length(),...mid);
    leg.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize());
    pin(stand,rubber,.026,.028,...foot);
  }
  let previous='';
  return function updateLCD(subject,point,seconds,recording) {
    const label=subject||'대기';
    const key=label+'|'+recording+'|'+Math.floor(seconds*10);
    if(previous===key)return;
    previous=key;
    ctx.fillStyle='#132634';ctx.fillRect(0,0,256,160);
    ctx.strokeStyle='#79b4ba';ctx.lineWidth=2;ctx.strokeRect(7,7,242,146);
    ctx.font='bold 30px sans-serif';
    ctx.fillStyle='#e8ffff';ctx.fillText(label,16,43);
    ctx.fillStyle=recording?'#ff5533':'#73dcca';
    ctx.beginPath();ctx.arc(218,32,11,0,Math.PI*2);ctx.fill();
    ctx.fillRect(14,107,228,2);
    if(point)ctx.strokeRect(116+52*point.x,85-29*(point.y-dock.y),21,17);
    ctx.font='26px monospace';ctx.fillText(seconds.toFixed(1)+' s',20,140);
    map.needsUpdate=true;
  };
}

// Surface displacement after a paddle stroke. Small-amplitude gravity waves
// disperse with speed sqrt(g/k) and lose amplitude as their circumference grows.
export function wavePool(root, y, count, halfSpan) {
  const ring = new T.RingGeometry(.96,1,48);
  const list=Array.from({length:count},()=>{
    const mesh=part(root,ring,new T.MeshBasicMaterial({color:'#bcfaff',transparent:true,
      opacity:0,depthWrite:false,side:T.DoubleSide}),0,y+.006,0);
    mesh.castShadow=false;
    mesh.rotation.x=-Math.PI/2;
    mesh.visible=false;
    return {mesh,age:1};
  });
  let cursor=0;
  const k=2*Math.PI/.28;
  return {
    emit(x,z=0) {
      const w=list[cursor++ % list.length];
      w.mesh.position.set(x,y+.006,z);
      w.age=0;
    },
    tick(dt) {
      let active=false;
      for(const w of list) {
        if(w.age>=.86)continue;
        const age=w.age+=dt;
        const r=.025+Math.sqrt(9.81/k)*age;
        w.mesh.visible=age<.86 && Math.abs(w.mesh.position.x)+r<halfSpan;
        if (!w.mesh.visible) continue;
        w.mesh.scale.set(r,r*.67,1);
        w.mesh.material.opacity=.68*Math.exp(-2.8*age);
        active=true;
      }
      return active;
    },
    clear(){for(const w of list){w.age=1;w.mesh.visible=false;}},
  };
}

// Expose the soil face and a separate ledge for the mole's lateral stroke.
export function soilSection(root) {
  const soil=finish('#624435',0,.95);
  const bed=part(root,new T.BoxGeometry(4.16,.14,.38),soil,0,.15,.49);
  bed.name='Loam';
  const pebbles=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),soil,840);
  const temp=new T.Object3D();
  const noise=n=>.5+.5*Math.sin(n*397.17+Math.sin(3*n)*14);
  for(let i=0;i<pebbles.count;i++){
    const onTop=i%3;
    const size=.003+noise(17*i)*.008;
    temp.position.set((noise(i)-.5)*4.11,onTop ? .219:.09+noise(i+15)*.126,
      onTop ? .34+noise(i+55)*.32:.68);
    temp.rotation.set(noise(i),noise(i+4),noise(i+6));
    temp.scale.set(size*1.85,size*.83,size);
    temp.updateMatrix();
    pebbles.setMatrixAt(i,temp.matrix);
    pebbles.setColorAt(i,new T.Color().setScalar(.58+1.23*noise(i+1)));
  }
  pebbles.receiveShadow=true;
  root.add(pebbles);
}

// Continuous annulated cuticle. The original landmarks remain the actual
// measurement sites. Radius follows their longitudinal strain, not a canned pose.
export function wormSkin(root,segments) {
  for(const seg of segments) seg.traverse(n=>{if(n.isMesh){n.visible=false;n.raycast=()=>{};}});
  const rings=208,sides=16,indices=[],colors=[];
  const skin=new T.BufferGeometry();
  const coords=new T.BufferAttribute(new Float32Array((rings+1)*sides*3),3).setUsage(T.DynamicDrawUsage);
  skin.setAttribute('position',coords);
  for(let i=0;i<=rings;i++)for(let j=0;j<sides;j++){
    const u=i/rings;
    const saddle=u>.636 && u<.758;
    const c=new T.Color(saddle?0xcf866b:0xa45749);
    const tone=(i%2 ? .89:1.07)*(1.08-.22*Math.cos(j*2*Math.PI/sides));
    colors.push(...c.multiplyScalar(tone).toArray());
    if(i<rings){
      const a=i*sides+j,b=i*sides+(j+1)%sides;
      indices.push(a,b,a+sides,b,b+sides,a+sides);
    }
  }
  skin.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  skin.setIndex(indices);
  const m=part(root,skin,new T.MeshStandardMaterial({vertexColors:true,roughness:.38,side:T.DoubleSide}),0,0,0);
  m.name='Annulated body';
  return ()=>{
    for(let i=0;i<=rings;i++){
      const u=i/rings,p=u*(segments.length-1);
      const a=Math.min(Math.floor(p),segments.length-2);
      const from=segments[a],to=segments[a+1],f=p-a;
      const r=.0165*T.MathUtils.lerp(from.scale.y,to.scale.y,f)*
        Math.min(1,.05+16*Math.min(u,1-u))*(i%2 ? .944:1)*(u>.636&&u<.758?1.17:1);
      const x=T.MathUtils.lerp(from.position.x,to.position.x,f);
      const z=T.MathUtils.lerp(from.position.z,to.position.z,f);
      for(let j=0;j<sides;j++){
        const theta=j*2*Math.PI/sides;
        coords.setXYZ(i*sides+j,x,(1+Math.cos(theta))*r-.017,z+Math.sin(theta)*r);
      }
    }
    coords.needsUpdate=true;
    skin.computeVertexNormals();
    skin.computeBoundingSphere();
  };
}
