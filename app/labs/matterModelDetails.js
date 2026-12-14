import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { cantileverFraction, TRANSFER_CUPS, vesselLevel } from '../physics/matterUnit3d.js';
import { finishSpecimens } from './g3SurfaceFinishes.js';

// The grip and mounting collar do not move with the flexible portion.
export function flexSample(node, deflection, loadX) {
  if (!node || (node.userData.travel===deflection && node.userData.load===loadX)) return;
  const mesh=node.children.find(m=>m.name.startsWith('PropStripMesh_'));
  if (!mesh) return;
  const points=mesh.geometry.attributes.position;
  const initial=mesh.userData.restY??=Float32Array.from({length:points.count},(_,i)=>points.getY(i));
  for(let i=0;i<points.count;i++){
    points.setY(i,initial[i]-deflection*cantileverFraction(points.getX(i),loadX));
  }
  points.needsUpdate=true;
  mesh.geometry.computeVertexNormals();
  mesh.geometry.computeBoundingSphere();
  mesh.geometry.computeBoundingBox();
  node.userData.travel=deflection;
  node.userData.load=loadX;
}

// Score a narrow furrow in the coupon's local frame. The two lips and
// recessed centre follow the same elastic curve as the material below.
export function showAbrasion(node, key, track) {
  const name='Abrasion_'+key;
  let mark=node.getObjectByName(name);
  if (!track || track.right-track.left < .001) {
    if(mark)mark.visible=false;
    return;
  }
  const count=48;
  if (!mark) {
    const mesh=new T.BufferGeometry();
    const index=[], colors=[];
    const dark=new T.Color(({Wood:'#5a2e12',Rubber:'#626c7c',Iron:'#344358'})[key]);
    const light=new T.Color(({Wood:'#ffdfa9',Rubber:'#b9bcc0',Iron:'#f6f7ef'})[key]);
    for(let i=0;i<=count;i++){
      for(const color of [dark,dark,light,light])colors.push(color.r,color.g,color.b);
      if(i) for(let j=0;j<3;j++){
        const a=(i-1)*4+j;
        index.push(a,a+1,a+4,a+1,a+5,a+4);
      }
    }
    mesh.setIndex(index);
    mesh.setDrawRange(0,index.length);
    mesh.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    mesh.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(12*(count+1)),3));
    mark=new T.Mesh(mesh,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,
      roughness:.74,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}));
    mark.name=name;
    node.add(mark);
  }
  mark.visible=true;
  const {travel=0,load=.14}=node.userData;
  const {left,right,z0,z1}=track;
  const stamp=[left,right,z0,z1,travel,load].join(',');
  if(mark.userData.stamp===stamp)return;
  mark.userData.stamp=stamp;
  const positions=mark.geometry.attributes.position;
  for(let i=0;i<=count;i++){
    const u=i/count, x=left+(right-left)*u;
    const y=.018-travel*cantileverFraction(x,load);
    const z=z0+(z1-z0)*u+Math.sin(2.31*i)*.0006;
    const w=.0062*(.75+.25*Math.sin(i*4.2))*Math.min(1,i/3,(count-i)/3);
    positions.setXYZ(4*i,x,y+.0006,z-w);
    positions.setXYZ(4*i+1,x,y+.0021,z-.43*w);
    positions.setXYZ(4*i+2,x,y+.0004,z+.25*w);
    positions.setXYZ(4*i+3,x,y+.0014,z+w);
  }
  positions.needsUpdate=true;
  mark.geometry.computeVertexNormals();
  mark.geometry.computeBoundingSphere();
  mark.geometry.computeBoundingBox();
}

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
  function etch(parent,width,height,position,paint,angle=0){
    const c=document.createElement('canvas');
    c.width=512;c.height=Math.round(512*height/width);
    const g=c.getContext('2d');
    g.scale(512/width,512/width);
    paint(g);
    const map=new T.CanvasTexture(c);
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=4;
    room.ownedTex.push(map);
    const dial=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
    dial.position.fromArray(position);
    dial.rotation.x=angle;
    dial.renderOrder=4;
    parent.add(dial);
    return dial;
  }
  const ink=(ctx,text,x,y,height=.024)=>{
    ctx.save();ctx.scale(.001,.001);
    ctx.font='bold '+(height*1000)+'px sans-serif';
    ctx.fillText(text,x*1000,y*1000);
    ctx.restore();
  };
  const fastener=(parent,x,y,z,r=.009)=>{
    const head=add(parent,new T.CylinderGeometry(r,r,.004,16),silver,x,y,z,'Metal');
    block(head,'#36444a',0,.0022,0,r*1.42,.001,r*.25).rotation.y=.7;
    return head;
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
    if(strip.name.startsWith('PropStrip_')) {
      mesh.geometry=new T.BoxGeometry(.36,.036,.11,48,1,2);
    } else if(id==='Rubber') for(let i=-6;i<=6;i++)block(strip,'#43484b',i*.023,.018,0,.003,.001,.086);
  }
  if(find('DigitalScale')) {
    const scale=find('DigitalScale');
    const tare=find('ScaleTareBtn');
    tare.material=tare.material.clone();
    tare.material.color.set('#eba42a');
    etch(tare,.086,.043,[0,.0096,0],g=>{
      g.fillStyle='#273445';g.textAlign='center';ink(g,'TARE',.043,.031);
    },-Math.PI/2);
    for(const s of [-1,1]){
      fastener(scale,.277*s,.095,-.178);
      fastener(find('ClampFoot'),.119*s,.026,.103);
    }
    for (let i=0;i<4;i++) label(root,'ABCD'[i],navy,-.66+.44*i,.012,.46,.10,.06,-Math.PI/2);
    const pan=find('ScalePan');
    pan.material=pan.material.clone();
    Object.assign(pan.material,{metalness:.67,roughness:.29});
    for(const side of [-1,1])block(pan,silver,0,.012,side*.183,.48,.002,.004,'Metal');
    for(let k=0;k<2;k++){
      const jaw=find(k?'ClampJawUpper':'ClampJawLower');
      block(jaw,'#4e5553',0,k?-.018:.019,0,.187,.004,.157);
    }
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
    const hook=find('WeightHook');
    hook.material=hook.material.clone();
    hook.material.name='Metal';
    hook.material.color.set(brass);
    hook.position.y=.087;
    block(find('BendWeight'),brass,0,.055,0,.032,.018,.019,'Metal');
    label(find('BendWeight'),'5 g',navy,0,.004,.061,.074,.038);
    for(const side of [-1,1])ring(find('BendWeight'),brass,0,side*.041,0,.057,.0025).rotation.x=Math.PI/2;
    for (const name of ['NailHead','NailShaft','NailTip']) {
      const part=find(name);
      part.material=part.material.clone();
      part.material.name='Steel';
      part.material.color.set('#c3d0d8');
      part.material.metalness=.73;
      part.material.roughness=.24;
    }
    const knurl=find('NailHead');
    for(let j=-2;j<=2;j++)block(knurl,navy,j*.009,.007,0,.002,.001,.043);
    const boom=find('TestClampRig');
    block(boom,silver,-.16,.51,0,.176,.014,.013,'Metal').name='RigHandle';
    for(const s of [-1,1])add(boom,new T.SphereGeometry(.013,14,10),brass,-.16+s*.086,.51,0,'Metal');
    label(root,'0.05 N',navy,0,.012,.761,.184,.064,-1.42);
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
    // Spring clip on the outer wall. The inner surface stays open for air.
    const collar=add(cup,new T.CylinderGeometry(.132,.139,.024,40,1,true),brass,0,.095,0,'Metal');
    collar.material.side=T.DoubleSide;
    for (const sign of [-1,1])block(grip,'#734e2b',sign*.021,0,.039,.005,.05,.002);
    for (let k=0;k<5;k++) block(cup,silver,-.038,-.11+k*.043,.153-k*.003,.022,.003,.004);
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
      const wide=name==='WideBeaker', dir=wide?1:-1;
      const cup=TRANSFER_CUPS[wide?0:1];
      // Tapered pouring lip, continuous with the rolled rim.
      const profile=[];
      for(let j=0;j<=18;j++){
        const a=(j/9-1)*.32, f=Math.cos((j-9)*Math.PI/18)**2;
        profile.push(new T.Vector3(dir*(r*Math.cos(a)+.044*f),h+.012*f,r*Math.sin(a)));
      }
      const lip=add(obj,new T.TubeGeometry(new T.CatmullRomCurve3(profile),26,.006,8,false),'#d0ebf2',0,0,0);
      lip.material.roughness=.13;
      const apron=new T.BufferGeometry().setFromPoints([...profile,...profile.map(p=>new T.Vector3(dir*(r-.003),h-.031,p.z))]);
      const idx=[];
      for(let i=0;i<18;i++)idx.push(i,i+1,i+19,i+1,i+20,i+19);
      apron.setIndex(idx);apron.computeVertexNormals();
      const bridge=new T.Mesh(apron,shell.material);obj.add(bridge);
      const count=wide?5:8;
      etch(obj,.104,h,[-.075,h/2,r+.009],g=>{
        g.fillStyle='#0e3545';
        ink(g,'mL',.006,.038);
        for(let ml=10;ml<=150;ml+=10){
          const y=h-.020-vesselLevel(ml/cup.baseArea,cup);
          g.fillRect(.072,y,ml%50===0?.03:.018,.0036);
          if(ml%50===0)ink(g,String(ml),.002,y+.007);
        }
      });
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
    const plate=etch(find('RampBase'),.455,.325,[.59,.19,.319],g=>{
      g.translate(.437,.296);
      g.strokeStyle='#cbb57c';g.lineWidth=.004;
      g.fillStyle='rgba(250,236,209,.84)';
      g.beginPath();g.arc(0,0,.415,Math.PI,Math.PI*1.21);
      g.lineTo(0,0);g.closePath();g.fill();g.stroke();
      g.fillStyle='#1f4149';
      for(let deg=0;deg<=35;deg++){
        g.save();g.rotate(deg*Math.PI/180);
        g.fillRect(-.412,-.001,deg%5?.014:.033,.003);
        if(deg%5===0){
          ink(g,String(deg),-.372,.009,.021);
        }
        g.restore();
      }
    });
    plate.name='InclineScale';
    block(pivot,'#cc4028',-.166,0,.331,.337,.008,.009);
    add(pivot,new T.CylinderGeometry(.024,.024,.057,24),brass,0,0,.325,'Metal').rotation.x=Math.PI/2;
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
