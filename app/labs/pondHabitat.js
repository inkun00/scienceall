import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const tau = 2 * Math.PI;
const { sin,cos }=Math;
const metal=0xc2ccd1,green=0x116e5d,coal=0x253639,ivory=0xf7f1da;
function mesh(p,g,c,x=0,y=0,z=0){
  const m=new T.Mesh(g,c.isMaterial?c:new T.MeshStandardMaterial({color:c,metalness:c===metal?.65:.02,roughness:c===metal?.25:.7}));
  m.castShadow=m.receiveShadow=true;
  m.position.set(x,y,z);
  p.add(m);
  return m;
}
const box=(p,c,x,y,z,w,h,d)=>mesh(p,new RoundedBoxGeometry(w,h,d,1,.005),c,x,y,z);
const tube=(p,c,x,y,z,r,h)=>mesh(p,new T.CylinderGeometry(r,r,h,20),c,x,y,z);
function group(p,id,x,y,z){
  const g=new T.Group();g.name=id;g.position.set(x,y,z);p.add(g);return g;
}
function decal(p,text,x,y,z,w,h,bg='#035747'){
  const sheet=document.createElement('canvas');
  sheet.width=384;sheet.height=Math.round(384*h/w);
  const ctx=sheet.getContext('2d');
  ctx.fillStyle=bg;ctx.fillRect(0,0,384,sheet.height);
  ctx.strokeStyle=ctx.fillStyle='#fff9cf';ctx.lineWidth=5;
  ctx.strokeRect(6,6,372,sheet.height-12);
  ctx.font='800 '+Math.min(sheet.height*.58,330/text.length)+'px sans-serif';
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,192,sheet.height*.52);
  const map=new T.CanvasTexture(sheet);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  mesh(p,new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map}),x,y,z);
}
function scatter(parent,geo,items){
  const mat=new T.MeshStandardMaterial({roughness:.91,side:T.DoubleSide});
  const inst=new T.InstancedMesh(geo,mat,items.length),obj=new T.Object3D();
  for(const [i,[x,y,z,w,h,d,rx,ry,rz,c]] of items.entries()){
    obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.rotation.set(rx,ry,rz);
    obj.updateMatrix();inst.setMatrixAt(i,obj.matrix);inst.setColorAt(i,new T.Color(c));
  }
  inst.receiveShadow=true;
  parent.add(inst);
  return inst;
}
function shoreline(world,elevation,protection){
  const rocks=[],leaves=[],roots=['Reed','ReedBack','BankReeds'].map(id=>world.getObjectByName(id));
  const blade=new T.BufferGeometry();
  blade.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,.5,0,0,-.42,.6,.1,.42,.6,.1,0,1,.41],3));
  blade.setIndex([0,1,2,2,1,3,2,3,4]);blade.computeVertexNormals();
  for(let i=0;i<272;i++){
    const a=2.399963*i,q=.69+.22*(.5+.5*sin(i*7.1));
    const x=-.252+q*1.332*cos(a),z=.05+q*.775*sin(a);
    const y=elevation(x,z),r=.016+.025*(1+sin(i*13.52));
    // Preserve the root zone, the two landing spots, and the boardwalk.
    if(roots.some(p=>Math.hypot(p.position.x-x,p.position.z-z)<.157)||
      Math.hypot(.887-x,.25-z)<.179||Math.hypot(1.165-x,.106-z)<.156||
      protection&&Math.abs(x-.78)<.36&&Math.abs(z-.5)<.191)continue;
    if(i%3===0)rocks.push([x,y,z,r*1.45,r*.66,r,0,i,0,[0x77695c,0xa19781,0x534e49,0xc2baac][i%4]]);
    if(i%4||z>.39||x>.35&&protection||x<-.6&&z>0)continue;
    for(let k=0;k<8;k++){
      leaves.push([x,y-.009,z,.008+k*.001,.036+.084*(.55+.5*cos(i+3*k)),.09,
        .2*sin(k),k*2.4,.3*sin(i+k),[0x5b7934,0x9b9f4f,0x536527,0x8e9f46][k%4]]);
    }
  }
  scatter(world,new T.IcosahedronGeometry(1,1),rocks);
  scatter(world,blade,leaves);
}

function facilityDetails(n,elevation){
  const sign=n('Sign'),deck=n('Deck'),bin=n('Bin'),pipe=n('Culvert');
  decal(sign,'풀밭을 지켜요',0,.278,.014,.266,.09);
  decal(sign,'→  산책길',0,.202,.014,.248,.052,'#814a27');
  box(sign,green,0,.333,0,.309,.025,.062);
  box(bin,coal,0,.246,.091,.14,.034,.009);
  box(bin,green,0,.268,.094,.166,.012,.03);
  decal(bin,'분리수거',0,.153,.082,.15,.084);
  for(const x of [-1,1])box(bin,metal,x*.092,.18,0,.011,.018,.078);
  const nails=[],grain=[];
  for(let i=-3;i<=3;i++){
    for(let j of [-1,1])nails.push([i*.095,.122,j*.136,.006,.004,.006,0,0,0,metal]);
    for(let k=0;k<4;k++)grain.push([i*.095+(k-1.5)*.018,.1212,.012*cos(i+k),.0015,.001,.26,0,.024*cos(k+i),0,0x6a4732]);
  }
  scatter(deck,new T.CylinderGeometry(1,1,1,8),nails);
  scatter(deck,new T.BoxGeometry(),grain);
  deck.material.color.setHex(0xa67649);
  const track=[];
  for(let j=0;j<9;j++){
    const x=1.38+.08*sin(j*.4),z=.97-.135*j;
    track.push([x,elevation(x,z)+.004,z,.15,.008,.095,0,.13*j,0,j%2?0xa99277:0xb8976d]);
  }
  scatter(pipe.parent,new T.DodecahedronGeometry(1),track);
  for(let x of [-.28,0,.28])for(let z of [-.14,.14])box(deck,0x875932,x,-.058,z,.035,.128,.035);
  pipe.position.set(.24,elevation(.24,-.73)+.012,-.73);
  tube(pipe,coal,0,.07,.125,.081,.014).rotation.x=Math.PI/2;
  for(let i=-2;i<=2;i++)box(pipe,metal,i*.029,.07,.135,.009,.151-.018*Math.abs(i),.009);
  n('Litter').position.set(.24,elevation(.24,-.574)+.014,-.574);
  return pipe;
}

function fallenLeaf(parent,color,x,y,z,angle,size){
  const o=group(parent,'Dry leaf',x,y,z);o.scale.setScalar(size);o.rotation.y=angle;
  const geo=new T.BufferGeometry();
  const pos=[],idx=[];
  for(let i=0;i<=10;i++){
    const u=i/10,half=.042*Math.sin(Math.PI*u)**.72*(1-u*.18);
    for(let j of [-1,0,1])pos.push((u-.44)*.145,.009*(u-.5)**2+.14*half*j*j,half*j);
    if(i<10)for(let j=0;j<2;j++){
      const a=3*i+j;idx.push(a,a+1,a+3,a+1,a+4,a+3);
    }
  }
  geo.setIndex(idx);geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.computeVertexNormals();
  mesh(o,geo,new T.MeshStandardMaterial({color,roughness:.86,side:T.DoubleSide}));
  tube(o,0xe3b565,-.002,.002,0,.0019,.176).rotation.z=-Math.PI/2;
  return o;
}

export function pondHabitat(world,quest,elevation){
  const n=id=>world.getObjectByName(id);
  const protect=quest==='pond-protection';
  shoreline(world,elevation,protect);
  // A flat stone at the waterline for a ramshorn grazing path.
  const feedingStone=tube(world,0x677251,-.832,-.095,.408,.131,.08);
  feedingStone.name='Algal stone';
  feedingStone.scale.set(1.18,1,.72);
  const water=n('WaterSurface'),waterMat=water.material;
  waterMat.transparent=true;waterMat.depthWrite=false;waterMat.roughness=.19;
  waterMat.metalness=.08;
  const clock={value:0};
  waterMat.onBeforeCompile=s=>{
    s.uniforms.pondClock=clock;
    s.vertexShader='uniform float pondClock; varying vec2 bed;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      bed=position.xz;
      transformed.y+=.0028*sin(11.*bed.x+pondClock*2.7)*cos(14.*bed.y+pondClock*2.9);
    `);
    s.fragmentShader='uniform float pondClock; varying vec2 bed;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 q=bed*vec2(1.,1.5);
      float s=sin(q.x*19.+cos(q.y*14.+pondClock*1.28)+pondClock*1.92);
      float t=cos(q.y*32.+s*1.6+pondClock*2.4);
      float ripple=cos(27.*length((bed-vec2(-.18,.28))*vec2(1.,1.05))-pondClock*4.);
      float glint=pow(max(0.,.41*s+.44*t+.15*ripple),12.);
      diffuseColor.rgb*=.98+.065*t+.048*ripple;
      diffuseColor.rgb+=vec3(.34,.47,.55)*glint;
    `);
  };
  // Seat the log in the bank, with fungal fruiting bodies and mycelium on its bark.
  const log=n('FallenLog'),fungus=n('Fungus');
  log.position.set(.887,elevation(.887,-.731)-.022,-.731);
  fungus.position.copy(log.position);fungus.position.y+=.112;
  const hyphae=[];
  for(let i=0;i<8;i++){
    const p=new T.Vector3(.025*cos(i),.002,.02*sin(i));
    for(let j=0;j<6;j++){
      const x=(i%2===0?-1:1)*(.018+.015*cos(i+j)),z=.014*sin(i*3+j*1.7);
      hyphae.push([p.x+x/2,p.y,p.z+z/2,.0024,.0024,Math.hypot(x,z),0,Math.atan2(x,z),0,0xe3dcc6]);
      p.x+=x;p.z+=z;
    }
  }
  const fibers=scatter(fungus,new T.BoxGeometry(),hyphae);
  const leaves=[];
  let bundle,staff,float;
  if(quest==='pond-components'){
    staff=group(world,'Staff',-.972,0,-.139);
    box(staff,ivory,0,.084,0,.079,.59,.036);
    for(let i=0;i<=10;i++)box(staff,i%5===0?0xa82321:coal,-.01,.005+i*.034,.019,i%5===0?.054:.031,.008,.004);
    box(staff,coal,0,.374,0,.101,.018,.057);
    float=group(world,'Float',-.972,.14,-.139);
    const buoy=mesh(float,new T.TorusGeometry(.085,.031,9,28),0xf88d29);buoy.rotation.x=Math.PI/2;
    box(float,0xe4681a,0,0,.111,.151,.071,.036);
    decal(float,'↕ 수위',0,0,.131,.137,.062,'#872f0e');
  }else if(quest==='pond-roles'){
    const tray=group(world,'LeafTray',-.037,elevation(-.037,.922)+.016,.922);
    box(tray,0x8e5f32,0,.014,0,.442,.032,.26);
    for(const d of [-1,1]){
      box(tray,0xc3995f,0,.04,d*.124,.441,.039,.018);
      box(tray,0xc3995f,d*.211,.04,0,.018,.039,.245);
    }
    decal(tray,'마른 잎',0,.033,.135,.192,.052);
    bundle=group(world,'Leaves',tray.position.x,tray.position.y+.045,tray.position.z);
    for(let i=0;i<7;i++)fallenLeaf(bundle,i%2?0xdba543:0xab501b,.066*cos(i*4),.006*i,.039*sin(i*4),i*.45,1.08);
    for(let i=0;i<10;i++){
      const o=fallenLeaf(world,i%2?0xaf6423:0xac812e,
        log.position.x+(i%2===0?-1:1)*(.096+.031*(i%5)),log.position.y+.132+.003*(i%4),
        log.position.z+.039*cos(i*2),i*2.1,.69);
      o.visible=false;leaves.push([o,o.position.y]);
    }
  }else if(protect)facilityDetails(n,elevation);
  let fallAge=Infinity;
  return {bundle,float,staff,release(){fallAge=0;},reset(){fallAge=Infinity;},
    update(t,dt,s){
      clock.value=t;
      if(float)float.position.y=.005+.34*s.waterLevel;
      fibers.scale.setScalar(.72+s.fungusActivity*.76);
      fallAge+=dt;
      for(const [i,[o,y]] of leaves.entries()){
        const a=Math.min(.31,Math.max(0,fallAge-i*.018));
        o.visible=s.detritus>(i+.1)/leaves.length;
        o.position.y=y+4.905*(.31*.31-a*a);
        o.rotation.z=.6*sin(a*18+i)*(.31-a);
        o.scale.setScalar(.44+.32*s.detritus);
      }
    }};
}

// A single dynamically updated ribbon and a cone. Reuse the same buffers as
// both ends move, keeping the pointer on the consumer instead of a stale spot.
export function pondArrow(parent,id,tint){
  const o=group(parent,id,0,0,0);
  const count=22,points=new T.BufferAttribute(new Float32Array((count+1)*6),3),indices=[];
  for(let i=0;i<count;i++){const a=i*2;indices.push(a,a+2,a+1,a+2,a+3,a+1);}
  const geo=new T.BufferGeometry();geo.setAttribute('position',points);geo.setIndex(indices);
  const mat=new T.MeshBasicMaterial({color:tint,side:T.DoubleSide,toneMapped:false});
  const ribbon=mesh(o,geo,mat);ribbon.frustumCulled=false;ribbon.castShadow=false;
  const tip=mesh(o,new T.ConeGeometry(.036,.086,12),mat);
  const up=new T.Vector3(0,1,0),a=new T.Vector3(),b=a.clone(),mid=a.clone();
  const p=a.clone(),axis=a.clone(),side=a.clone(),eye=a.clone();
  const curve=new T.QuadraticBezierCurve3(a,mid,b);
  o.userData.connect=(start,end,camera)=>{
    a.copy(start);b.copy(end);
    mid.lerpVectors(a,b,.5);mid.y=Math.max(a.y,b.y)+.19;
    curve.getTangent(1,axis);
    const d=Math.min(.088,a.distanceTo(b)*.27);
    tip.scale.setScalar(d/.086);tip.position.copy(b).addScaledVector(axis,-d/2);
    tip.quaternion.setFromUnitVectors(up,axis);
    for(let i=0;i<=count;i++){
      const t=i/count;
      curve.getPoint(t,p);curve.getTangent(t,axis);
      eye.subVectors(camera.position,p);
      side.crossVectors(axis,eye).normalize().multiplyScalar(.0095);
      points.setXYZ(i*2,p.x+side.x,p.y+side.y,p.z+side.z);
      points.setXYZ(i*2+1,p.x-side.x,p.y-side.y,p.z-side.z);
    }
    points.needsUpdate=true;
    o.userData.to=b;o.userData.from=a;
  };
  return o;
}
