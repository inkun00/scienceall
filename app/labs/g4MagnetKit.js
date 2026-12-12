import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Keep the GLB's pivots and dimensions. All surface details travel with the
// matching rigid body, including the bevels, printed faces and recessed heads.
export function finishMagnetKit(root,bench,q,{ledge,ledgeHalf}) {
  const part=name=>root.getObjectByName(name);
  const material=(color,metalness=0,roughness=.5,extra={})=>
    new THREE.MeshStandardMaterial({color,metalness,roughness,...extra});
  const nickel=material(0xc5ccd0,.78,.29), brass=material(0xe6ab4d,.64,.27);
  const ink=material(0x182d39,.19,.49), enamel=material(0x1d7281,.14,.27);
  const red=material(0xd52322,.16,.25), blue=material(0x154fa6,.17,.25);
  const wood=material(0xf7cf9d,.015,.55,{map:bench.owned.find(o=>o.material?.map)?.material.map??null});
  const mesh=(owner,geometry,finish,x=0,y=0,z=0)=>{
    const obj=new THREE.Mesh(geometry,finish);
    obj.position.set(x,y,z);
    obj.castShadow=!finish.transparent;
    obj.receiveShadow=true;
    owner.add(obj);
    return obj;
  };
  const block=(owner,finish,x,y,z,w,h,d,r=.006)=>mesh(owner,
    new RoundedBoxGeometry(w,h,d,2,r),finish,x,y,z);
  const ring=(owner,finish,x,y,z,r,wire)=>mesh(owner,
    new THREE.TorusGeometry(r,wire,8,56),finish,x,y,z);
  const disc=(owner,finish,x,y,z,r,h)=>mesh(owner,
    new THREE.CylinderGeometry(r,r,h,48),finish,x,y,z);
  function print(size,draw) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    const ctx=canvas.getContext('2d');
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.translate(size/2,size/2);
    draw(ctx);
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    map.anisotropy=Math.min(8,bench.renderer.capabilities.getMaxAnisotropy());
    bench.ownedTex.push(map);
    return map;
  }
  function remove(obj) {
    obj.removeFromParent();
    obj.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
  }
  function replace(name) {
    const old=part(name);
    const obj=new THREE.Group();
    obj.name=name;
    obj.position.copy(old.position);
    old.parent.add(obj);
    remove(old);
    return obj;
  }
  function wire(owner,finish,points,r) {
    return mesh(owner,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),points.length*2,r,8),finish);
  }
  function stamp(parent,text,x,height,d) {
    const map=print(128,ctx=>{
      ctx.fillStyle='#fff';ctx.font='bold 118px Arial';
      ctx.fillText(text,0,6);
    });
    const finish=material(0xffffff,0,.37,{map,alphaTest:.25});
    mesh(parent,new THREE.PlaneGeometry(.072,.072),finish,x,height+.0004,0).rotation.x=-Math.PI/2;
    mesh(parent,new THREE.PlaneGeometry(.059,.059),finish,x,0,d+.0004);
  }
  function bar(name,w,h,d) {
    const obj=replace(name);
    for(const sign of [-1,1]) {
      block(obj,sign===1?red:blue,sign*w/4,0,0,w/2,h,d,.005);
      stamp(obj,sign===1?'N':'S',sign*w*.32,h/2,d/2);
    }
    block(obj,nickel,0,0,0,.011,h+.001,d+.001,.001);
  }
  const tray=replace('Tray');
  block(tray,ink,0,-.005,0,3.03,.069,1.55,.025);
  block(tray,material(0x45696e,.04,.87),0,.026,0,2.98,.01,1.5);
  for(const sign of [-1,1]) {
    block(tray,nickel,0,.041,sign*.766,3.04,.044,.03);
    block(tray,nickel,sign*1.505,.041,0,.03,.044,1.51);
    for(const end of [-1,1]) disc(tray,ink,end*1.47,.064,sign*.765,.009,.002);
  }
  function clip(id) {
    const points=[];
    for(const [x,r,start] of [[.04,.032,-.5],[-.043,.026,.5],[.036,.020,-.5]]) {
      for(let i=0;i<=16;i++) {
        const a=(start+i/16)*Math.PI;
        points.push(new THREE.Vector3(x+Math.cos(a)*r,0,Math.sin(a)*r+(.032-r)*(start>0?1:0)));
      }
    }
    points.unshift(new THREE.Vector3(-.05,0,-.032));
    points.push(new THREE.Vector3(-.024,0,.020));
    wire(replace(id),nickel,points,.0058);
  }
  if(q==='pole-inspection') {
    // Deliberately unmarked until the learner locates both ends.
    block(replace('Magnet'),material(0x585d68,.53,.28),0,0,0,.44,.08,.11);
    for(let i=0;i<8;i++) clip('Clip'+i);
    for(const id of ['Mark0','Mark1']) {
      const label=replace(id);
      disc(label,material(0xffce3c),0,0,0,.072,.018);
      ring(label,material(0xad5e14),0,.009,0,.058,.002).rotation.x=Math.PI/2;
    }
  } else if(q==='metal-sort') {
    bar('Magnet',.44,.08,.11);clip('Clip');
    const paper=replace('Paper');
    block(paper,material(0xfff8e8),0,0,0,1.55,.174,.009,.002);
    for(const sign of [-1,1]) block(paper,ink,sign*.71,-.074,0,.065,.026,.054);
    const screw=replace('Screw');
    disc(screw,nickel,0,0,0,.021,.148).rotation.z=Math.PI/2;
    disc(screw,nickel,-.065,0,0,.034,.022).rotation.z=Math.PI/2;
    for(const a of [0,Math.PI/2]) block(screw,ink,-.076,0,0,.001,.044,.007).rotation.x=a;
    wire(screw,nickel,Array.from({length:101},(_,i)=>
      new THREE.Vector3(-.053+i*.00124,.024*Math.sin(i*.5),.024*Math.cos(i*.5))),.005);
    for(const id of ['Detail17','Detail19','Detail20']) remove(part(id));
    const can=replace('Can');
    disc(can,nickel,0,0,0,.079,.185);
    for(const y of [-.095,.095]) {
      ring(can,nickel,0,y,0,.071,.005).rotation.x=Math.PI/2;
      disc(can,nickel,0,y,0,.069,.003);
    }
    disc(can,enamel,0,-.035,0,.08,.025);
    disc(can,ink,0,.097,.035,.021,.001);
    ring(can,nickel,0,.100,-.012,.017,.005).rotation.x=Math.PI/2;
    const button=replace('Button');
    const outline=new THREE.Shape();
    outline.absarc(0,0,.079,0,2*Math.PI);
    for(const x of [-.018,.018]) for(const y of [-.018,.018]) {
      const hole=new THREE.Path();hole.absarc(x,y,.009,0,2*Math.PI,true);
      outline.holes.push(hole);
    }
    const coral=material(0xe77354,.03,.22);
    mesh(button,new THREE.ExtrudeGeometry(outline,{depth:.017,bevelThickness:.002,
      bevelSize:.001,bevelSegments:2}),coral,0,-.01,0).rotation.x=-Math.PI/2;
    ring(button,coral,0,.007,0,.071,.007).rotation.x=Math.PI/2;
    block(replace('Wood'),wood,0,0,0,.19,.08,.11);
    const basket=part('Basket');
    bench.preparePart(basket);
    for(const sign of [-1,1]) {
      block(basket,enamel,sign*.27,.12,0,.034,.019,.4);
      block(basket,enamel,0,.12,sign*.185,.55,.019,.034);
    }
    for(let i=-3;i<=3;i++) block(basket,enamel,i*.06,.015,0,.007,.004,.315);
  } else if(q==='compass-bench') {
    for(const id of ['BarA','BarB']) bar(id,.44,.08,.11);
    const dial=replace('Compass');
    disc(dial,nickel,0,0,0,.24,.046);
    disc(dial,ink,0,.018,0,.236,.013);
    ring(dial,nickel,0,.036,0,.225,.013).rotation.x=Math.PI/2;
    const face=print(1024,ctx=>{
      ctx.fillStyle='#f9f6eb';ctx.fillRect(-512,-512,1024,1024);
      for(let i=0;i<360;i+=2) {
        ctx.fillStyle=i===0?'#c22920':'#132532';
        const major=i%30===0;
        ctx.fillRect(major?-5:-2,-500,major?10:4,major?54:i%10===0?36:17);
        if(major) {
          ctx.save();ctx.translate(0,-384);ctx.rotate(-i*Math.PI/180);
          ctx.font=i%90===0?'bold 100px Arial':'bold 47px Arial';
          ctx.fillText(['N','E','S','W'][i/90]??i+'°',0,0);ctx.restore();
        }
        ctx.rotate(Math.PI/90);
      }
      ctx.strokeStyle='#738798';ctx.lineWidth=3;
      ctx.beginPath();ctx.arc(0,0,315,0,2*Math.PI);ctx.stroke();
      for(let i=0;i<8;i++){ctx.fillStyle='#c5cfca';ctx.fillRect(-2,-315,4,315);ctx.rotate(Math.PI/4);}
    });
    mesh(dial,new THREE.CircleGeometry(.218,80),material(0xffffff,0,.65,{map:face}),0,.03).rotation.x=-Math.PI/2;
    const needle=new THREE.Group();needle.name='Needle';needle.position.y=.044;dial.add(needle);
    for(const sign of [-1,1]) {
      const blade=mesh(needle,new THREE.ConeGeometry(.026,.163,4),sign===-1?red:blue,0,0,sign*.0815);
      blade.rotation.x=sign*Math.PI/2;blade.scale.z=.24;
    }
    disc(needle,brass,0,0,0,.022,.023);
    disc(needle,ink,0,.012,0,.008,.002);
    disc(dial,material(0xbdd9ef,.1,.08,{transparent:true,opacity:.09}),0,.06,0,.217,.003);
  } else {
    const door=part('Door');
    for(const name of ['Detail1','Detail2','Detail3','Panel']) {
      const size=new THREE.Box3().setFromObject(part(name)).getSize(new THREE.Vector3());
      block(replace(name),wood,0,0,0,size.x,size.y,size.z);
    }
    const knob=replace('Handle');
    disc(knob,brass,0,0,-.031,.058,.011).rotation.x=Math.PI/2;
    mesh(knob,new THREE.SphereGeometry(.046,32,18),brass);
    for(const name of ['Detail6','Detail7']) {
      const hinge=replace(name);
      disc(hinge,brass,0,0,0,.017,.114);
      for(const side of [-1,1]) {
        block(hinge,brass,side*.026,0,0,.048,.09,.009);
        for(const y of [-.028,.028]) disc(hinge,nickel,side*.036,y,.006,.007,.004).rotation.x=Math.PI/2;
      }
    }
    for(const sign of [-1,1]) {
      block(door,wood,.36+sign*.27,.34,.033,.036,.52,.018);
      block(door,wood,.36,.34+sign*.244,.033,.51,.032,.018);
    }
    block(door,brass,ledge.x,ledge.y,ledge.z,2*ledgeHalf.x,2*ledgeHalf.y,2*ledgeHalf.z);
    for(const sign of [-1,1]) {
      block(door,brass,ledge.x+sign*.076,ledge.y-.028,.047,.023,.053,.035);
      disc(door,nickel,ledge.x+sign*.076,ledge.y-.028,.068,.008,.008).rotation.x=Math.PI/2;
    }
    part('Strike').material=nickel;
    part('Keeper').material=red;
    for(const y of [.387,.476]) disc(root,brass,.34,y,-.139,.011,.009).rotation.x=Math.PI/2;
    bar('Magnet',.19,.065,.13);
    block(replace('Plate'),nickel,0,0,0,.19,.065,.13);
    block(replace('Wood'),wood,0,0,0,.19,.065,.13);
    const rubber=replace('Rubber');
    block(rubber,material(0x353436,0,.98),0,0,0,.19,.065,.13);
    for(let i=-4;i<=4;i++) block(rubber,ink,i*.018,.032,0,.007,.003,.115);
    remove(part('Detail12'));
    const rotor=part('Fan');
    const fan=new THREE.Group();
    fan.position.set(-1,.406,-.53);fan.rotation.y=.86;root.add(fan);
    rotor.position.set(0,0,0);fan.add(rotor);
    rotor.children.forEach(o=>{o.material=enamel;});
    disc(fan,ink,0,0,-.075,.085,.106).rotation.x=Math.PI/2;
    for(const z of [-.047,.047]) ring(fan,nickel,0,0,z,.244,.008);
    for(const r of [.10,.165,.21]) ring(fan,nickel,0,0,.048,r,.003);
    for(let i=0;i<12;i++) block(fan,nickel,0,0,.05,.005,.485,.005).rotation.z=i*Math.PI/12;
    disc(fan,enamel,0,0,.054,.054,.025).rotation.x=Math.PI/2;
    block(fan,nickel,0,-.163,-.1,.05,.305,.048);
    block(root,enamel,-1,.1,-.44,.40,.044,.43,.019);
    const button=disc(root,red,-1,.142,-.31,.076,.038);
    button.name='FanSwitch';
    for(let i=-3;i<=3;i++) {
      const angle=i*.40;
      const notch=block(root,nickel,-1+Math.sin(angle)*.096,.124,-.31-Math.cos(angle)*.096,.006,.005,.017);
      notch.rotation.y=-angle;
    }
    const symbol=ring(button,nickel,0,.019,0,.043,.005);
    symbol.rotation.x=Math.PI/2;
    block(button,nickel,0,.023,-.034,.012,.01,.051);
    bench.preparePart(fan);
    bench.preparePart(door);
  }
}
