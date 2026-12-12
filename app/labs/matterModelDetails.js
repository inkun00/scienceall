import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { finishSpecimens } from './g3SurfaceFinishes.js';

export function dressMatterBench(root,room) {
  const find=name=>root.getObjectByName(name);
  const silver='#bcc8cf', navy='#19394d', brass='#dfab52', paper='#faf6e8';
  function add(parent,geo,color,x,y,z,finish='') {
    const metal=finish==='Metal';
    const m=new T.Mesh(geo,new T.MeshStandardMaterial({color,name:finish,
      roughness:metal?.31:.62,metalness:metal?.5:.04}));
    m.position.set(x,y,z);
    parent.add(m);
    return m;
  }
  const block=(obj,col,x,y,z,w,h,d,finish)=>add(obj,new RoundedBoxGeometry(w,h,d,2,.005),col,x,y,z,finish);
  const ring=(obj,col,x,y,z,r,t)=>add(obj,new T.TorusGeometry(r,t,8,36),col,x,y,z,'Metal');
  const label=(obj,text,color,x,y,z,w,h,rx=-.2)=>{
    const plaque=room.createPlaque(text,color,x,y,z,w,h,rx,42);
    obj.add(plaque.mesh);
    return plaque;
  };
  for (const id of ['Wood','Iron','Glass','Rubber']) {
    const strip=find('Strip_'+id)||find('PropStrip_'+id);
    if(!strip)continue;
    const mesh=strip.getObjectByProperty('isMesh',true);
    mesh.material=mesh.material.clone();
    mesh.material.name=id;
    if(id==='Glass') Object.assign(mesh.material,{transparent:true,opacity:.47,color:new T.Color('#95dbe6'),roughness:.1});
    if(id==='Wood') mesh.material.color.set('#cd8c48');
    if(id==='Iron') Object.assign(mesh.material,{metalness:.68,roughness:.27});
    if(id==='Rubber') for(let i=-6;i<=6;i++)block(strip,'#43484b',i*.023,.018,0,.003,.001,.086);
  }
  if(find('DigitalScale')) {
    const scale=find('DigitalScale');
    for(const x of [-.215,.215])for(const z of [-.16,.16])
      block(scale,navy,x,.009,z,.059,.019,.058);
    for(let i=0;i<4;i++)block(scale,navy,-.221+i*.022,.051,.241,.008,.029,.004);
    for(const x of [-.245,.245])block(scale,silver,x,.033,.235,.022,.024,.009,'Metal');
    for(const [x,side,col] of [[-.105,'N','#b92c34'],[.105,'S','#145f9b']])
      label(find('BarMagnet'),side,col,x,.024,0,.074,.067,-Math.PI/2);
    for(let i=0;i<8;i++)ring(find('ClampVise'),silver,.02,.304+i*.008,0,.02,.003).rotation.x=Math.PI/2;
    for(let i=0;i<8;i++)ring(find('TapHammer'),navy,.044+i*.014,0,0,.023,.003).rotation.y=Math.PI/2;
    const lever=block(find('ClampVise'),brass,.02,.386,0,.205,.021,.021,'Metal');
    lever.name='ClampCrossbar';
    for(const x of [-.1,.1])add(lever,new T.SphereGeometry(.018,18,12),silver,x,0,0,'Metal');
    for(let i=-4;i<=4;i++)block(find('ClampVise'),silver,.02+i*.02,.201,.083,.003,i%2===0?.019:.011,.003,'Metal');
    block(scale,navy,-.06,.112,.19,.341,.024,.101);
    for(let i=0;i<5;i++)block(scale,silver,.15+i*.021,.045,.241,.009,.003,.004,'Metal');
    const head=find('HammerHead');
    head.material=head.material.clone();
    Object.assign(head.material,{name:'Steel',roughness:.22,metalness:.87});
    for(const z of [-.067,.067]){
      const end=add(find('TapHammer'),new T.CylinderGeometry(.034,.034,.012,28),silver,-.11,0,z,'Metal');
      end.rotation.x=Math.PI/2;
    }
  }
  if(find('BuoyancyTank')){
    const torch=find('Flashlight');
    add(torch,new T.CylinderGeometry(.06,.045,.047,36),silver,0,0,-.098,'Metal').rotation.x=Math.PI/2;
    const lens=add(torch,new T.SphereGeometry(.052,32,16),'#c9eeff',0,0,-.126);
    lens.scale.z=.31;
    Object.assign(lens.material,{roughness:.05,transparent:true,opacity:.69});
    block(torch,'#b43421',0,.046,.013,.026,.012,.055);
    for(let i=0;i<=10;i++)block(find('TestClampRig'),navy,-.08+i*.024,.298,.073,.003,i%5===0?.024:.012,.004);
    for(let i=0;i<7;i++) ring(find('Flashlight'),navy,0,0,.006+i*.018,.049,.003);
    for(let i=0;i<8;i++)ring(find('TestClampRig'),brass,-.16,.438+i*.009,0,.02,.003).rotation.x=Math.PI/2;
    ring(find('BendWeight'),brass,0,.101,0,.031,.006);
    label(find('BendWeight'),'추',navy,0,.004,.068,.066,.041);
  }
  const tank=find('AquariumTank')||find('BuoyancyTank');
  if(tank){
    const large=!!find('AquariumTank'), x=large?.754:.37,z=large?.361:.266,h=large?.862:.635;
    for(const side of [-1,1]){
      block(tank,navy,0,.03,z*side,2*x+.022,.048,.025);
      block(tank,silver,side*x,h,0,.02,.019,z*2,'Metal');
      block(tank,silver,0,h,z*side,2*x,.019,.02,'Metal');
    }
    const water=find('AqWater')||find('TankWaterVol');
    water.material=water.material.clone();
    water.material.color.set('#32b7db');
    water.material.opacity=.33;
    water.material.transparent=true;
    block(tank,'#1689ad',0,large?.62:.489,z+.004,2*x-.025,.006,.006);
    for(let i=1;i<=(large?16:11);i++)
      block(tank,navy,x-.075,.04+i*.048,z+.008,i%5===0?.115:.051,.005,.005);
  }
  if(find('InvertedCup')){
    const cup=find('InvertedCup');
    ring(cup,'#d4fbff',0,-.165,0,.161,.005).rotation.x=Math.PI/2;
    ring(cup,'#b2dfe7',0,.161,0,.126,.006).rotation.x=Math.PI/2;
    const grip=block(cup,brass,.171,.09,.046,.078,.084,.075,'Metal');
    grip.name='TiltGrip';
    block(grip,navy,0,0,.039,.039,.007,.003);
    block(root,navy,-1.005,.031,.066,.423,.058,.47);
    for(let i=0;i<6;i++)block(root,paper,-1.005,.064+i*.008,.066,.38,.008,.37,'Cotton');
    label(root,'마른 종이',navy,-1.005,.074,.303,.404,.104,-.45);
    const wad=find('PaperWad');
    for (let i=0;i<9;i++){
      const a=i*2.4;
      const fold=block(wad,paper,.045*Math.cos(a),.004*Math.sin(i),.042*Math.sin(a),.092,.035,.064,'Cotton');
      fold.rotation.set(a,.32*i,.23*i);
    }
  }
  if(find('WideBeaker')){
    for(const [name,r,h] of [['WideBeaker',.218,.38],['NarrowCup',.139,.56]]) {
      const obj=find(name);
      ring(obj,'#d9edee',0,h,0,r,.006).rotation.x=Math.PI/2;
      ring(obj,'#adc4c8',0,.011,0,r,.005).rotation.x=Math.PI/2;
      // Extruded glass rim, etched scale aligned with the water plane.
      const shell=find(name+'_Wall');
      shell.material=new T.MeshStandardMaterial({color:'#c8f0f5',roughness:.105,
        metalness:.16,transparent:true,opacity:.21,side:T.DoubleSide,depthWrite:false});
      const count=name==='WideBeaker'?5:8;
      const strip=document.createElement('canvas');
      strip.width=256;
      strip.height=128*count;
      const g=strip.getContext('2d');
      g.fillStyle='#102b38';
      g.font='bold 64px sans-serif';
      g.textAlign='left';g.textBaseline='middle';
      for(let i=0;i<count;i++){
        const y=64+128*i;
        g.fillRect(8,y-4,74,8);
        g.fillText(String(count-i),98,y);
        for(let j=1;j<=4;j++)g.fillRect(8,y+j*12.8,25,4);
        if(i<count-1)g.fillRect(8,y+62,50,5);
        for(let j=6;j<=9;j++)g.fillRect(8,y+j*12.8,25,4);
        const tick=find((count===5?'WideTick_':'NarrowTick_')+(i+1));
        if(tick)tick.visible=false;
      }
      const graduation=new T.CanvasTexture(strip);
      graduation.colorSpace=T.SRGBColorSpace;
      room.ownedTex.push(graduation);
      const scale=new T.Mesh(new T.PlaneGeometry(.124,.062*count),
        new T.MeshBasicMaterial({map:graduation,transparent:true,depthWrite:false}));
      scale.position.set(.039,.018+.031*(count+1),r+.014);
      scale.renderOrder=3;
      obj.add(scale);
      const grip=block(obj,brass,name==='WideBeaker'?-r:r,h*.78,0,.057,.083,.091,'Metal');
      grip.name=name+'Grip';
      block(grip,navy,0,0,.046,.035,.006,.004);
    }
    const stone=find('SolidCubeMesh');
    stone.material=stone.material.clone();
    stone.material.color.set('#aa5c26');
    stone.material.name='Rock';
    stone.material.roughness=.85;
  }
  if(find('RampPivot')){
    const pivot=find('RampPivot');
    const grip=block(pivot,brass,-1.596,.024,.252,.119,.087,.093,'Metal');
    grip.name='RampGrip';
    for(let i=0;i<=15;i++)block(pivot,navy,-.06-i*.098,.038,.184,.006,.005,i%5===0?.08:.036);
    const box=find('SpecimenBox');
    for (const s of [-1,1]) {
      block(box,brass,s*.179,0,.151,.012,.28,.012,'Metal');
      block(box,brass,0,s*.139,.151,.359,.012,.012,'Metal');
      block(box,navy,0,-.148,s*.073,.29,.011,.023);
    }
    for (const id of ['BoxTop','BoxBack','BoxLeft','BoxRight','BoxBottom']) find(id).material.name='Wood';
    for(const s of [-1,1]){
      for(const y of [-.136,.136]) block(box,brass,.174*s,y,.153,.022,.021,.008,'Metal');
      for(let i=0;i<3;i++) block(box,'#403b25',.036*(i-1),-.068,-.02+s*.049,.009,.01,.077).rotation.y=s*(i-1)*.6;
      block(box,navy,.091,-.031,-.02+s*.02,.031,.004,.005).rotation.y=-s*.5;
    }
    block(box,navy,0,-.002,-.02,.115,.004,.004);
  }
  // Machine-rounded edges preserve the original world dimensions and local pivots.
  for(const id of ['ScalePan','ScaleBase','ScaleTareBtn','HammerHead','ClampFoot','ClampJawUpper',
    'ClampJawLower','ClampPost','BoxLeft','BoxRight','BoxTop','BoxBottom','BoxBack','SolidCubeMesh',
    'StripMesh_Wood','StripMesh_Iron','StripMesh_Glass','StripMesh_Rubber']) {
    const mesh=find(id);
    if(!mesh?.geometry)continue;
    const old=mesh.geometry;
    old.computeBoundingBox();
    const size=old.boundingBox.getSize(new T.Vector3());
    const center=old.boundingBox.getCenter(new T.Vector3());
    const radius=Math.min(.009,Math.min(size.x,size.y,size.z)*.14);
    if(!(radius>0))continue;
    mesh.geometry=new RoundedBoxGeometry(size.x,size.y,size.z,3,radius).translate(center.x,center.y,center.z);
  }
  finishSpecimens(root,tex=>room.ownedTex.push(tex));
}

// Only the 3rd-grade second-term workbenches use this finish.
export function finishRoom(bench,wall) {
  const canvas=document.createElement('canvas');
  canvas.width=1024;
  canvas.height=512;
  const c=canvas.getContext('2d');
  const pixels=c.createImageData(canvas.width,canvas.height);
  let n=13;
  for (let y=0;y<512;y++) for(let x=0;x<1024;x++) {
    const i=(y*1024+x)*4;
    const phase=2*Math.PI*x/1024;
    const row=y+1.4*Math.sin(phase*2+.047*y)+2.6*Math.sin(phase+.107*y);
    n=(1664525*n+1013904223)>>>0;
    const v=5*Math.sin(row*.86)+2*Math.sin(row*2.2)+8*(n/4294967296-.5)+
      4*Math.sin(row*.13)+5*(Math.floor(y/128)%3)-(y%128===0?19:0);
    pixels.data.set([192+v,148+v,104+.88*v,255],i);
  }
  c.putImageData(pixels,0,0);
  const wood=bench.material.map;
  wood.image=canvas;
  wood.repeat.set(2,2);
  wood.needsUpdate=true;
  bench.material.bumpMap=wood;
  bench.material.bumpScale=.0016;
  const tile=wall.material.map;
  const g=tile.image.getContext('2d');
  g.fillStyle='#acc6c6';
  g.fillRect(0,0,512,256);
  for(let j=0;j<4;j++)for(let i=-1;i<5;i++){
    const x=i*128+(j%2)*64, y=j*64;
    const sheen=g.createLinearGradient(0,y,0,y+64);
    sheen.addColorStop(0,'#eef7f6');
    sheen.addColorStop(.09,'#d4e9e7');
    sheen.addColorStop(.93,'#c9dfdf');
    sheen.addColorStop(1,'#bad1ce');
    g.fillStyle=sheen;
    g.fillRect(x+1,y+1,126,62);
  }
  tile.repeat.set(4,2);
  tile.needsUpdate=true;
}
