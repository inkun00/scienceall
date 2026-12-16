import * as T from 'three';
import { leafBlade } from './fieldBotany.js';
import { ink,steel,cream,orange,graphite,fit,collar,block,soft,cylinder,lathe,
  group,glass,cable,texture,decal,lettering,lcd,copies } from './precisionParts.js';
import { fruitFace,stemFace,paintPlantSection } from './g6PlantSections.js';
import { createFieldPainter } from './g4Optics.js';
import { condensation, cup as dims, stick } from '../physics/g6Term1BUnit3d.js';

const top=-Math.PI/2,tau=Math.PI*2,sage=0x638431,bronze=0xb28a45,water=0x7ecbd8;
const range=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const oval=(p,x,y,z,rx,ry,rz,color)=>{
  const m=fit(p,new T.SphereGeometry(1,24,14),color,x,y,z,.06);
  m.scale.set(rx,ry,rz);return m;
};
const cyl=(p,x,y,z,r,h,c)=>cylinder(p,x,y,z,r,h,c,.19);
function tray(bench,root){
  const grain=texture(bench,128,128,(c,w,h)=>{
    c.fillStyle='#fefefa';c.fillRect(0,0,w,h);
    for(let u=0;u<w;u+=8)for(let v=0;v<h;v+=8){
      c.fillStyle='#c2c3bd';c.fillRect(u,v,2,2);c.fillRect(u+4,v+4,1,2);
    }
  });
  grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.repeat.set(11,7);
  block(root,0,.047,0,2.96,.064,1.94,0x264e59,.07).material.map=grain;
  for(const sign of [-1,1]){
    block(root,sign*1.467,.078,0,.026,.034,1.94,steel);
    block(root,0,.078,sign*.957,2.96,.034,.026,steel);
    for(const side of [-1,1]){
      cyl(root,side*1.418,.084,sign*.907,.026,.014,steel);
      block(root,side*1.418,.092,sign*.907,.03,.002,.006,graphite);
    }
  }
}
function knurl(g,r,h,metal){
  cyl(g,0,0,0,r,h,graphite);collar(g,r*.89,h/2,metal,.004);
  copies(g,new T.BoxGeometry(),range(32,j=>{
    const a=j*tau/32;
    return [r*Math.sin(a),0,r*Math.cos(a),metal,.005,h*.89,.004,0,a,0];
  }),.59);
  block(g,0,h/2+.003,-r*.58,.011,.004,r*.65,orange);
}

function liveDisplay(bench,p,q){
  const scope=q==='cells',stem=q==='stems';
  const x=scope?-.946:stem?.903:.927,y=scope?.632:.766;
  const face=group(p,x,y,-.585,'Display');
  face.rotation.x=-.486;
  const w=scope?.741:.993,h=scope?.704:.411;
  soft(p,x,.109,-.649,.49,.061,.229,ink);
  block(p,x,.39,-.675,.056,.611,.057,steel,.59);
  soft(face,0,0,0,w+.066,h+.065,.049,ink,.025);
  const map=decal(bench,face,0,0,.025,w,h,null,0,scope?640:1104,scope?640:456).material.map;
  const c=map.image.getContext('2d');
  const paint=scope?createFieldPainter():null;
  let previous;
  return a=>{
    const i=a.viewed,id=a.ids[i],yaw=a.tools[id]?.yaw||0,stain=a.elapsed===5;
    const key=scope?JSON.stringify(a.field):[i,stain,yaw].join();
    if(key===previous)return;
    previous=key;
    if(scope)paint(c,640,640,a.field);
    else if(i<0){
      c.fillStyle='#102f35';c.fillRect(0,0,1104,456);
      c.fillStyle='#dff6d9';c.textAlign='center';c.font='bold 93px sans-serif';
      c.fillText(stem?'줄기 끝에 돋보기':'관찰대에 표본 놓기',552,252,1030);
    }else paintPlantSection(c,1104,456,q,i,stain,yaw);
    map.needsUpdate=true;
  };
}

function microscope(bench,root,tools,handle){
  const scope=group(root,0,.079,-.18,'Scope');
  soft(scope,0,.043,0,.687,.086,.522,cream,.035);
  soft(scope,0,.011,0,.633,.022,.499,graphite,.009);
  cable(scope,[[.014,.04,-.193],[.009,.242,-.261],[.006,.657,-.255],[0,.724,-.154],[0,.716,-.061]],.072,cream);
  const light=cyl(scope,0,.125,0,.132,.086,ink);
  const bulb=cyl(scope,0,.173,0,.095,.016,0xfffdde);
  collar(scope,.112,.174,steel,.007);
  cyl(scope,0,.235,0,.092,.067,graphite);collar(scope,.095,.225,bronze);
  soft(root,0,.383,-.18,.508,.054,.372,graphite,.012).name='Stage';
  cyl(root,0,.411,-.18,.067,.002,0xe8fcf1);
  const scale=group(root,0,.414,-.18,'StageClips');
  for(const sign of [-1,1]){
    cyl(scale,.177*sign,.017,-.119,.018,.036,bronze);
    soft(scale,.177*sign,.021,-.059,.019,.008,.137,steel,.004);
  }
  copies(scale,new T.BoxGeometry(),range(29,i=>[(i-14)*.014,-.002,.147,cream,.002,.002,i%4?.014:.034]));
  const nose=handle(group(root,0,.674,-.253,'Turret'));
  cyl(nose,0,.012,0,.128,.049,ink);collar(nose,.129,.028,steel,.004);
  for(const [i,v] of [4,10,40].entries()){
    const a=i*tau/3,h=[.117,.143,.174][i];
    const lens=group(nose,.073*Math.sin(a),-.017,.073*Math.cos(a),'Objective'+v);
    lens.rotation.y=a;
    cyl(lens,0,-h/2,0,.034,h,steel);
    copies(lens,new T.CylinderGeometry(.035,.035,.003,24),range(5,j=>[0,-.011-.006*j,0,ink]));
    cyl(lens,0,-h+.016,0,.0346,.013,[0xc9432e,0xf7c938,0x1669ab][i]);
    cyl(lens,0,-h-.005,0,.024,.012,graphite);
    cyl(lens,0,-h-.012,0,.018,.006,0x2c3d61);
    lettering(bench,lens,0,-.058,.034,.043,.029,v+'×',0,'#142837');
  }
  const head=group(root,0,.74,-.246,'Tube');
  cyl(head,0,0,0,.083,.1,cream);
  head.rotation.z=.52;
  cyl(head,0,.136,0,.062,.215,cream);
  cyl(head,0,.286,0,.049,.135,graphite);
  collar(head,.05,.336,steel,.004);collar(head,.051,.356,graphite,.007);
  cyl(head,0,.354,0,.038,.009,0x223955);
  cylinder(scope,.182,.198,-.213,.034,.376,steel).rotation.z=top;
  const coarse=handle(group(root,.36,.295,-.393,'Focus'));
  coarse.rotation.z=top;knurl(coarse,.115,.082,0x72858a);
  const fine=handle(group(root,.436,.295,-.393,'Fine'));
  fine.rotation.z=top;knurl(fine,.063,.065,bronze);
  soft(root,.889,.133,-.239,.368,.107,.315,cream,.023);
  cable(root,[[.771,.123,-.312],[.612,.117,-.392],[.536,.099,-.47],[.281,.124,-.371]],.01,ink);
  const lamp=handle(group(root,.889,.228,-.239,'Lamp'));
  knurl(lamp,.096,.085,steel);
  lettering(bench,root,.885,.082,.013,.438,.096,'조명',top,'#e8ffea');
  lettering(bench,root,0,.082,.278,.51,.091,'재물대',top,'#eff5dc');
  for(let i=0;i<2;i++){
    const slide=tools['Slide'+i];
    glass(soft(slide,0,0,0,.39,.022,.15,0xc0e5ef,.005),.64);
    block(slide,-.142,.011,0,.075,.003,.143,cream);
    block(slide,-.174,.013,0,.013,.004,.142,i?sage:0xa7698e);
    lettering(bench,slide,-.131,.014,0,.048,.073,i?'잎':'양파',top);
    soft(slide,0,.013,0,.093,.004,.083,i?0x80ae57:0xd798bb,.002);
    glass(block(slide,0,.019,0,.12,.006,.115,0xe2f3ee),.31);
    lettering(bench,root,i?.898:-.898,.082,.588,.563,.111,i?'잎 표피':'양파 표피',top,'#f8f2df');
  }
  const show=liveDisplay(bench,root,'cells');
  return a=>{
    const {objective,light:power,focus,x,y}=a.config;
    nose.rotation.y=-[4,10,40].indexOf(objective)*tau/3;
    nose.position.y=.666+focus*.028;
    light.material.color.setHex(power>.08?ink:graphite);
    bulb.material.emissive.setHex(0xffeca4);bulb.material.emissiveIntensity=power;
    lamp.rotation.y=2.2-power*4.4;
    coarse.rotation.y=2.6-focus*5.2;fine.rotation.y=2.6-focus*65;
    scale.position.x=-x/105000;scale.position.z=y/105000-.18;
    show(a);
  };
}

function vial(bench,root,x,z,id,red=false){
  const cup=group(root,x,.079,z,id);
  glass(lathe(cup,[[0,.003],[.207,.003],[.224,.02],[.226,.356],[dims.outer,.364],[.232,.371],[.218,.373],[.213,.36],[dims.inner,.028],[0,.021]],0xe6f6f9),.19);
  const lip=collar(cup,.226,.367,0xe4fbff,.006);
  glass(lip,.62);
  const waterBody=glass(cyl(cup,0,.17,0,.209,.30,red?0xd12640:water),red?.63:.36);
  waterBody.name=red?'RedWater':'Water'+id.at(-1);
  const surface=glass(cyl(cup,0,.319,0,.208,.005,red?0xe93241:0x5dcbef),.4);
  const rim=glass(collar(cup,.205,.319,red?0xff7e84:0x9ddffa,.004),.76);
  // The dye vessel has a separate right-hand scale to clear the stem ruler.
  const tick=decal(bench,cup,red?.167:-.056,.178,red?.151:.215,red?.108:.13,.306,(g,W,H)=>{
    g.font='bold 72px sans-serif';g.textBaseline='middle';g.lineWidth=11;
    for(let k=0;k<=20;k++){
      const major=k%4===0,y=H*(.986-.976*k/20);
      g.strokeStyle='#dff7df';g.fillStyle='#143340';
      g.fillRect(W*(major?.53:.76),y-4,W*(major?.47:.24),8);
      if(major){
        g.strokeText(k*5,8,Math.min(H-36,Math.max(37,y)),W*.46);
        g.fillText(k*5,8,Math.min(H-36,Math.max(37,y)),W*.46);
      }
    }
  },0,302,902);
  tick.rotation.y=red?.84:-.28;
  return ml=>{
    const h=.3*ml/100;
    waterBody.position.y=.02+h/2;waterBody.scale.y=ml/100;
    surface.position.y=rim.position.y=.02+h;
  };
}
function cutting(parent,leafy,roots,blocked=false){
  const base=roots?.165:0;
  cable(parent,[[0,base,0],[-.008,base+.122,-.016],[.015,base+.297,.004],[0,base+.48,0],
    [.028,base+.543,-.012]],.014,sage,.07);
  for(let i=0;i<6;i++){
    const h=base+.179+.058*i;
    const shoot=group(parent,.009,h,0);
    shoot.rotation.y=i*2.4+.31;
    const len=roots?.133:.124;
    cable(shoot,[[0,0,0],[.032,.014,-.008],[.069,.045,0]],.0068,0x739245,.04,9);
    if(!leafy)continue;
    const leaf=leafBlade(shoot,len-.006*Math.sin(i),.042+Math.cos(i*.75)*.006);
    leaf.rotation.z=.23+.11*Math.cos(i*2.41);leaf.rotation.x=.19*Math.sin(2.6*i);
    leaf.position.set(.068,.045,0);
    leaf.material.color.setHex(i>3?0xdaff93:0xdce7bd);
  }
  if(!roots)return;
  // Eight primary roots, lateral roots and a mass of finer absorbent tips.
  const tips=[];
  for(let i=0;i<8;i++){
    const a=i*tau/8;
    const axis=group(parent,0,0,0);axis.rotation.y=a;
    const tip=.061+.011*Math.cos(3*i),h=.012+.009*Math.sin(2.72*i);
    const curve=new T.CatmullRomCurve3([[0,.18,0],[.034,.121,.008],[tip,.052,-.004],[tip-.018,h,0]].map(p=>new T.Vector3(...p)));
    fit(axis,new T.TubeGeometry(curve,16,.0046,6),0xedcc90,0,0,0,.03);
    for(let k=0;k<8;k++){
      const point=curve.getPoint(.31+.078*k);
      const end=point.clone().add(new T.Vector3(.012-.005*Math.cos(i+k),-.019,k%2?.016:-.019));
      const mid=point.clone().lerp(end,.5),up=end.clone().sub(point);
      const rot=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),up.clone().normalize()));
      mid.applyAxisAngle(new T.Vector3(0,1,0),a);
      const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),a);
      rot.setFromQuaternion(q.multiply(new T.Quaternion().setFromEuler(rot)));
      tips.push([mid.x,mid.y,mid.z,0xeccc94,1,up.length(),1,rot.x,rot.y,rot.z]);
    }
  }
  copies(parent,new T.CylinderGeometry(.0007,.002,1,6),tips,0);
  if(blocked){
    const wrap=lathe(parent,[[0,.001],[.072,.001],[.088,.013],[dims.wrap,.111],[.068,.168],[.029,.185],[.016,.202]],0xc3ae94,.08);
    glass(wrap,.83);collar(parent,.026,.188,0xd95c33,.008);
  }
}

function cover(bench,p,i){
  const shell=glass(lathe(p,[[.311,0],[.318,.01],[.314,.031],[.301,.047],[.30,.64],
    [.285,.715],[.254,.783],[.18,.842],[.084,.876],[0,.878],[0,.861],[.079,.856],
    [.17,.826],[.24,.768],[.27,.71],[.288,.637],[.288,.012],[.311,0]],0xe5fbfa),.125);
  shell.material.roughness=.045;
  glass(collar(p,.309,.022,steel,.012),.85);glass(collar(p,.293,.63,cream,.004),.44);
  cyl(p,0,.875,0,.077,.023,bronze);
  const handle=soft(p,0,.921,0,.212,.074,.104,i?0x9e4b32:0x216d99,.025);
  lettering(bench,p,0,.96,0,.148,.081,'AB'[i],top,'#fffde7');
  const drops=copies(p,new T.SphereGeometry(1,15,12),range(32,j=>[0,0,0,0x7ad9f0]),.13,.09);
  drops.material.transparent=true;drops.material.opacity=.86;drops.material.depthWrite=false;
  drops.castShadow=false;drops.renderOrder=4;drops.frustumCulled=false;
  const g=new T.Object3D();
  let previous=-1;
  return loss=>{
    const {liquid,count}=condensation(loss);
    if(previous===liquid)return;previous=liquid;
    drops.count=Math.min(32,count);
    for(let j=0;j<drops.count;j++){
      const a=j*2.40+.21,y=.204+.418*((j*17)%31)/31;
      const r=.016;
      g.position.set(.282*Math.sin(a),y,.282*Math.cos(a));g.rotation.y=a;
      g.scale.set(r,.018*(r/.016),.75*r);g.updateMatrix();drops.setMatrixAt(j,g.matrix);
    }
    drops.instanceMatrix.needsUpdate=true;
    handle.material.roughness=.58;
  };
}

function watering(bench,root,tools,q){
  const roots=q==='roots',update=[],meters=[];
  for(let i=0;i<2;i++){
    const p=tools[(roots?'Plant':'Cover')+i],x=i?.62:-.62;
    if(roots){
      update.push(vial(bench,root,x,-.22,'Cup'+i));
      cutting(p,true,true,!!i);
      const flag=group(p,0,.453,.016);
      soft(flag,0,0,.02,.183,.068,.012,i?0xa84a2d:0x0c6565);
      lettering(bench,flag,0,0,.027,.172,.062,i?'차단':'노출',0,'#fdf9ed');
      lettering(bench,root,x,.081,.085,.359,.105,'컵 '+ 'AB'[i],top,'#fcf5ea');
    }else{
      const pot=group(root,x,.079,-.38);
      lathe(pot,[[0,.002],[.127,.002],[.18,.207],[.191,.209],[.191,.237],[.158,.237],
        [.12,.022],[0,.022]],0xa85632,.05);
      collar(pot,.178,.21,0xc77847,.009);
      cyl(pot,0,.23,0,.174,.012,graphite); // soil is sealed in both controls
      collar(pot,.037,.235,0xd4b789,.009);
      const branch=group(pot,0,.236,0,'Branch'+i);
      cutting(branch,i===0,false);
      update.push(cover(bench,p,i));
      lettering(bench,root,x,.082,.011,.517,.111,i?'잎 없음':'잎 있음',top,'#edf6da');
    }
    const panel=group(root,x+(i?.545:-.545),.109,roots?-.12:-.264);
    soft(panel,0,.014,0,.367,.085,.315,ink,.013);
    lettering(bench,panel,0,.062,-.071,.302,.089,roots?'컵 '+'AB'[i]:i?'잎 없음':'잎 있음',top,'#f9f4e2');
    meters.push(lcd(bench,panel,0,.075,.047,.267,.093,-1.28));
  }
  return a=>{
    a.channels.forEach(({loss},i)=>{
      const ml=100-loss;
      update[i](roots?ml:loss);
      if(roots)meters[i](ml.toFixed(1)+' mL');
      else{
        const coverId=a.slots.indexOf(i);
        const reading=coverId<0?'덮개 없음':'AB'[coverId]+' · '+condensation(a.channels[coverId].loss).count+'방울';
        meters[i](reading);
      }
    });
  };
}

function stemKit(bench,root,{Stem,Lens}){
  vial(bench,root,0,-.22,'Beaker',true)(100);
  // A cut window through the bark exposes the columns, which advance
  // with the colored water. The dry cross section stays unstained.
  const body=fit(Stem,new T.CylinderGeometry(.083,dims.stem,.6,52,1,true,.82,tau-1.64),0x75a444,0,.30,0,.035);
  body.material.side=T.DoubleSide;
  glass(cyl(Stem,0,.3,0,.08,.6,0xb4ce75),.23);
  cyl(Stem,0,.3,0,.043,.6,0xc5c985);
  const dye=[];
  for(let j=0;j<6;j++){
    const x=.052*Math.sin(j*tau/6),z=.052*Math.cos(j*tau/6);
    glass(cyl(Stem,x,.30,z,.011,.6,0xeff0c6),.32);
    const tube=cyl(Stem,x,0,z,.009,1,0xd2223e);tube.name='Dye'+j;dye.push(tube);
  }
  const face=decal(bench,Stem,0,.601,0,.167,.167,null,top,384,384);
  const map=face.material.map,ctx=map.image.getContext('2d');
  const ruler=group(Stem,stick.x,0,stick.z);
  block(ruler,0,.3,0,stick.w,.6,stick.d,cream);
  decal(bench,ruler,0,.30,.0045,stick.w,.60,(g,W,H)=>{
    g.fillStyle='#253439';g.font='bold 58px sans-serif';g.textBaseline='middle';
    for(let j=0;j<=60;j++){
      const y=H*(1-j/60);
      g.fillRect(j%10?105:83,y-2,j%10?36:58,4);
      if(j%10===0)g.fillText(j,5,Math.max(29,Math.min(H-29,y)),70);
    }
  },0,144,1371);
  block(ruler,.037,.029,0,.043,.018,.024,steel);
  const lens=glass(cyl(Lens,0,0,0,.148,.015,0xb2edff),.32);
  collar(Lens,.158,0,ink,.015);
  collar(Lens,.152,.013,bronze,.004);
  cylinder(Lens,.192,0,0,.024,.062,steel).rotation.z=top;
  soft(Lens,.312,0,0,.21,.061,.071,0x744739,.023);
  lens.material.roughness=.03;
  const base=group(root,0,0,0);
  soft(base,0,.103,0,.194,.048,.196,ink,.018);
  const rod=cylinder(base,0,.5,0,.015,1,steel);
  const clasp=cyl(Lens,.402,0,0,.047,.085,graphite);
  cylinder(clasp,0,.043,0,.026,.012,steel);
  lettering(bench,root,-.837,.082,.651,.521,.109,'줄기 · cm',top,'#fcf7de');
  lettering(bench,root,.774,.082,.651,.488,.109,'돋보기',top,'#fcf7de');
  const show=liveDisplay(bench,root,'stems');
  let prev;
  return a=>{
    const {x,y,z,yaw}=a.tools.Lens;
    base.position.set(x+Math.cos(yaw)*.402,0,z-Math.sin(yaw)*.402);
    // The sliding loupe arm rides above the stem while it is being transferred.
    const clearance=Math.hypot(a.tools.Stem.x-x,a.tools.Stem.z-z)<.26?Math.max(y,a.tools.Stem.y+.633):y;
    Lens.position.y=clearance;
    rod.scale.y=clearance-.12;rod.position.y=(clearance+.12)/2;
    const height=a.height;
    dye.forEach(m=>{m.visible=height>.001;m.scale.y=height;m.position.y=height/2;});
    const stained=a.elapsed===5;
    if(prev!==stained){
      ctx.clearRect(0,0,384,384);ctx.save();ctx.translate(192,192);stemFace(ctx,stained,192);ctx.restore();
      map.needsUpdate=true;prev=stained;
    }
    show(a);
  };
}

function blade(parent,length,width,color,bend){
  const verts=[],faces=[],colors=[];
  for(let i=0;i<=16;i++)for(let j=0;j<=6;j++){
    const u=i/16,t=j/3-1;
    const x=u*length,w=width*Math.sin(Math.PI*u)**.85*(1.19-.62*u);
    verts.push(x,bend*u*u+.018*Math.sin(u*Math.PI)-.012*t*t*Math.sin(u*Math.PI),t*w);
    colors.push(...new T.Color(color).multiplyScalar(.73+.14*u+.14*(1-Math.abs(t))).toArray());
    const k=i*7+j;
    if(i<16&&j<6)faces.push(k,k+1,k+7,k+7,k+1,k+8);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(faces);geo.computeVertexNormals();
  const m=fit(parent,geo,0xffffff,0,0,0,.05);
  m.material.vertexColors=true;m.material.side=T.DoubleSide;
  return m;
}
function tomato(bench,root,tools,handle){
  const stage=handle(group(root,0,.079,-.27,'Turntable'));
  cyl(stage,0,.116,0,.179,.225,ink);
  cyl(stage,0,.232,0,.293,.05,steel);
  collar(stage,.282,.239,0xbb8e44,.009);cyl(stage,0,.257,0,.282,.008,graphite);
  copies(stage,new T.BoxGeometry(),range(48,j=>{
    const a=j*tau/48;return [.252*Math.sin(a),.262,.252*Math.cos(a),j%6?cream:orange,.005,.002,j%6?.018:.035,0,a,0];
  }));
  for(let i=0;i<3;i++){
    const p=tools['Specimen'+i],r=[.054,.125,.174][i];
    cyl(p,0,.014,0,.201,.028,cream);
    collar(p,.198,.028,steel,.004);
    cyl(p,0,.053,0,.047,.064,0x4d732a);
    const face=group(p,0,.076+r,0);
    const cup=fit(face,new T.SphereGeometry(r,56,24,0,tau,Math.PI/2,Math.PI/2),[0x739335,0x80a836,0xe03c1f][i]);
    cup.material.roughness=.34;
    const tissue=decal(bench,face,0,.001,0,r*2,r*2,(c,w)=>{
      c.translate(w/2,w/2);fruitFace(c,i,w/2);
    },top,512,512);
    tissue.material.alphaTest=.04;
    for(let j=0;j<5;j++){
      const a=j*tau/5;
      const s=group(p,0,.079,0);s.rotation.y=a+.43;
      blade(s,r+.037,.035,0x567e29,.024);
      if(i)continue;
      const petal=group(p,0,.098,0);petal.rotation.y=a-.17;
      blade(petal,.192,.052,0xffd32d,.018+.023*Math.sin(j*21));
      cable(petal,[[.017,0,0],[.079,.023,.001],[.126,.033,-.001],[.18,.031,0]],.0016,0xffe860,0,9);
      // Dissected flower. Anthers surround the exposed ovary section.
      const anther=oval(petal,.063,.047,0,.011,.043,.016,0xf1a611);
      anther.rotation.z=.20;
    }
    lettering(bench,root,(i-1)*.853,.082,.782,.559,.115,['꽃의 암술','덜 익은 열매','익은 열매'][i],top,'#f8edd4');
  }
  const show=liveDisplay(bench,root,'flower-fruit');
  return a=>{stage.rotation.y=a.tools[a.ids[a.viewed]]?.yaw||0;show(a);};
}
export function assemblePlantKit(bench,root,q,ids){
  const tools={},actions={};
  const action=m=>{actions[m.name]=m;return m;};
  // Keep the original labelled specimen origins for saved sessions.
  // Replace the old stand-ins, including their fixed contents.
  for(const id of ids){const obj=root.getObjectByName(id);obj.clear();tools[id]=obj;}
  for(const child of root.children.slice())if(!tools[child.name])child.removeFromParent();
  tray(bench,root);
  const render=q==='cells'?microscope(bench,root,tools,action):
    q==='stems'?stemKit(bench,root,tools):q==='flower-fruit'?tomato(bench,root,tools,action):watering(bench,root,tools,q);
  return {tools,actions,render};
}
