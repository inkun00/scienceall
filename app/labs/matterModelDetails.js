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
    block(find('ClampVise'),brass,.02,.386,0,.175,.019,.021,'Metal');
  }
  if(find('BuoyancyTank')){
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
      for(let i=1;i<Math.round(h/.031);i++)block(obj,navy,.036,i*.031,r,.021,.003,.003);
      const grip=block(obj,brass,name==='WideBeaker'?-r:r,h*.78,0,.057,.083,.091,'Metal');
      grip.name=name+'Grip';
      block(grip,navy,0,0,.046,.035,.006,.004);
    }
    find('SolidCubeMesh').material.name='Wood';
  }
  if(find('RampPivot')){
    const pivot=find('RampPivot');
    const grip=block(pivot,brass,-1.596,.024,.252,.119,.087,.093,'Metal');
    grip.name='RampGrip';
    for(let i=0;i<=15;i++)block(pivot,navy,-.06-i*.098,.038,.184,.006,.005,i%5===0?.08:.036);
    const box=find('SpecimenBox');
    for (const id of ['BoxTop','BoxBack','BoxLeft','BoxRight','BoxBottom']) find(id).material.name='Wood';
    for(const s of [-1,1]){
      for(const y of [-.136,.136]) block(box,brass,.174*s,y,.153,.022,.021,.008,'Metal');
      for(let i=0;i<3;i++) block(box,'#403b25',.036*(i-1),-.068,-.02+s*.049,.009,.01,.077).rotation.y=s*(i-1)*.6;
      block(box,navy,.091,-.031,-.02+s*.02,.031,.004,.005).rotation.y=-s*.5;
    }
    block(box,navy,0,-.002,-.02,.115,.004,.004);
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
