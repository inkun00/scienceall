import * as T from 'three';
import {block,soft,group,cylinder,collar,fit,decal,glass,lettering,copies,ink,steel,orange,graphite,cream} from './precisionParts.js';
import {clamp,deck,rowZ,rainTop,nozzleW,nozzleD,showerSeconds,travel,jetTime,drainY} from '../physics/fieldEvidence.js';
import {getApparatusZoom,homeApparatusView} from './apparatusZoom.js';
import {detail} from '../physics/fluidQuality.js';
import {fallingBead,waterJet} from './waterFlow3d.js';

const pi=Math.PI,flat=-pi/2,blue=0x50c8ed;
export const flowX=.901;
const markZ=.175,scaleMiddle=.1385,scaleHeight=.255,zero=.026;
const level=litres=>zero+.225*litres/60;

// At eye level both edges of the liquid coincide with the printed mark.
// Shift the framing in the projection instead of tipping the camera. The
// normal picking and zoom paths use the same projection and its inverse.
export function followWaterline(canvas,rig){
  const lens=getApparatusZoom(canvas),{camera,state}=rig;
  const polar=pi/2;
  let previous;
  return litres=>{
    const y=level(litres);
    if(previous){
      // Give control back immediately after a manual orbit, pan, zoom or reset.
      const resized=previous.aspect!==camera.aspect;
      if(previous.view!==lens.getView()||state.polar!==polar||state.azimuth!==0||
        !previous.offset.equals(state.panOffset)||(!resized&&previous.distance!==state.distance))return false;
      if(!resized&&y===previous.y)return true;
    }
    rig.setView({targetWorld:{x:flowX,y,z:rowZ},distance:.721,polar,azimuth:0});
    const span=2*(state.distance-markZ)*Math.tan(camera.fov*pi/360);
    const width=2*state.distance*Math.tan(camera.fov*pi/360)*camera.aspect;
    const anchor={x:.5+.034/width,y:.5-(.154-y)/span};
    lens.zoomFrom(homeApparatusView,Math.min(1,width/.55),anchor,{x:.5,y:.5});
    previous={y,view:lens.getView(),offset:state.panOffset.clone(),distance:state.distance,aspect:camera.aspect};
    return true;
  };
}

// Revolve the outside and inside walls around an open mouth. The inner
// floor is the physical zero of the measuring scale. Form a short pouring
// lip on the side opposite the handle, above the highest graduation.
function jug(cup){
  const profile=[
    [0,.008],[.158,.008],[.169,.009],[.173,.012],[.174,.017],[.174,.256],
    [.174,.273],[.174,.286],[.175,.292],[.178,.295],[.178,.298],[.176,.3],
    [.172,.299],[.171,.295],[.171,.286],[.171,.273],[.171,.256],[.171,zero],[0,zero],
  ];
  const wall=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),80);
  const a=wall.attributes.position;
  for(let i=0;i<a.count;i++){
    const x=a.getX(i),y=a.getY(i),z=a.getZ(i);
    if(x>=0||y<=.256)continue;
    const lip=(-x/Math.hypot(x,z))**34*((y-.256)/.044)**2;
    a.setXYZ(i,x-.032*lip,y+.005*lip,z);
  }
  wall.computeVertexNormals();
  const shell=glass(fit(cup,wall,0xc5ebed,0,0,0,.06),.177);
  shell.name='MeasuringJug';
  const path=Array.from({length:80},(_,i)=>new T.Vector3().fromBufferAttribute(a,i*profile.length+11));
  const rim=new T.TubeGeometry(new T.CatmullRomCurve3(path,true),80,.0034,8,true);
  glass(fit(cup,rim,0x9dbecd,0,0,0,.16),.86);
  glass(collar(cup,.17,.012,0x95bcca,.004),.85);
  // Solid moulded pads on the outside close both ends of the grip. Only
  // the pads touch the wall, never the contents, even with a full jug.
  const handle=glass(fit(cup,new T.TorusGeometry(.084,.013,14,40,pi),0xa0cad8,.181,.15,0,.12),.79);
  handle.name='Handle';handle.rotation.z=-pi/2;
  for(const y of [.066,.234]){
    const pad=glass(fit(cup,new T.CylinderGeometry(.0135,.021,.012,32),0x95bccc,.1785,y,0,.13),.87);
    pad.name='HandleJoint';pad.rotation.z=-pi/2;
  }
}

function testBed(ctx){
  const {root,bench,flag}=ctx;
  const frame=group(root,0,0,rowZ,'Station0');
  const supports=[];
  for(const side of [-1,1]){
    for(const z of [-.27,.27]){
      supports.push([side*.358,.149,z,steel,.035,.3,.035]);
      supports.push([side*.358,.018,z,graphite,.086,.026,.083]);
    }
    supports.push([side*.358,.295,0,0x526874,.052,.04,.631]);
  }
  copies(frame,new T.BoxGeometry(),supports,.42);
  soft(frame,0,.279,0,.816,.045,.613,0x8393a0,.018);
  lettering(bench,frame,0,.304,.005,.48,.092,'강우 시험 틀',flat,'#142c34');
  // U gutter connects the sloping soil surface to a lower outlet.
  const trough=group(frame,.641,.365,0);
  trough.rotation.z=-.09;
  block(trough,0,0,0,.507,.017,.097,steel,.57);
  for(const i of [-1,1]){
    block(trough,0,.011,.047*i,.512,.033,.007,0xbac6c8,.46);
    block(frame,.427,.384,.15*i,.047,.027,.22,0x93abb0,.38).rotation.x=i*-.092;
  }
  cylinder(frame,flowX,drainY-.022,0,.027,.04,graphite);
  // Wide transparent measuring cup, markings on the near face.
  const cup=group(frame,flowX,0,0,'Collector');
  jug(cup);
  const scale=decal(bench,cup,0,scaleMiddle,markZ,.181,scaleHeight,(g,w,h)=>{
    g.fillStyle='#f6f6e6b6';g.fillRect(0,0,w*.571,h);
    g.textAlign='right';g.font='bold 29px monospace';g.fillStyle='#103b67';
    g.fillText('L',w*.94,30);
    g.font='bold 49px monospace';
    for(let i=0;i<=60;i+=2){
      // Calibrate the centre of each printed mark against the same
      // local height as the liquid, including the thickness of the base.
      const y=h*(.5+(scaleMiddle-level(i))/scaleHeight);
      g.fillStyle=i%10?'#123752':'#12376b';
      g.fillRect(w*.494,y-2,i%10?32:104,4);
      if(i%10===0)g.fillText(String(i),w*.475,y+14);
    }
  },0,242,680);
  scale.name='Graduations';
  const liquid=glass(cylinder(cup,0,0,0,.17,1,0x219fd9,0),.75);
  liquid.name='Runoff';liquid.renderOrder=2;
  const edge=glass(cylinder(cup,0,0,0,.1701,1,0x00658c,0),.93);
  edge.name='Waterline';edge.renderOrder=4;
  flag(-.644,1.099,.672,'빗물 정원');
  flag(.644,1.099,.672,'단단한 포장');
  flag(.957,.044,.655,'유출량 · L');
  flag(0,.158,.812,'1 m²로 환산');
  return {liquid,edge};
}
function landscape(ctx){
  const {poses,material,make,bench}=ctx;
  let planted,roads,handle;
  for(const name of ['Garden','Paving']){
    const tray=poses[name];
    soft(tray,0,.038,0,.808,.072,.63,0x7d929a,.014,.49);
    const tilt=group(tray,0,.133,0);
    tilt.rotation.z=-Math.atan(.1);
    const isGarden=name==='Garden';
    const paving=material(block(tilt,0,-.035,0,nozzleW,.07,nozzleD,0x8a8f8f,0),'rock');
    const tread=[];
    for(let i=-1;i<=1;i++)tread.push([i*.196,.0004,0,graphite,.003,.001,.591]);
    for(const z of [-.1,.1])tread.push([0,.0004,z,graphite,.779,.001,.003]);
    const seams=copies(tilt,new T.BoxGeometry(),tread);
    for(const side of [-1,1]){
      block(tilt,0,-.023,side*.304,.793,.08,.012,steel);
      block(tilt,side*.396,-.029,0,.012,.06,.621,steel);
    }
    block(tray,0,.058,.321,.409,.059,.014,ink);
    lettering(bench,tray,0,.058,.329,.317,.052,isGarden?'정원':'포장',0,'#f7f1c7');
    if(!isGarden)continue;
    roads=[paving,seams];
    planted=group(tilt,0,0,0);
    material(block(planted,0,-.035,0,nozzleW,.07,nozzleD,0xb69e74,0),'soil');
    const leaves=[];
    for(let i=0;i<43;i++)for(let j=0;j<8;j++){
      const x=.169*(i%5-2)+.012*Math.sin(i*3.16),z=.065*(Math.floor(i/5)-4);
      const a=j*pi/4;
      leaves.push([x+.014*Math.sin(a),.026,z+.014*Math.cos(a),[0x5b8025,0x638f32,0xafbc36][(i+j)%3],
        .009,.03+.012*Math.sin(i),.005,.493,a,.1]);
    }
    copies(planted,new T.OctahedronGeometry(1,1),leaves,0,.78);
    handle=make('Boundary',.135,.132,.141,0,tray);
    soft(handle,0,0,0,.084,.091,.069,orange,.013);
    cylinder(handle,0,0,.044,.042,.034,0xffc142).rotation.x=pi/2;
    block(handle,0,.047,0,.011,.005,.072,ink);
  }
  return percent=>{
    const u=percent/100;
    planted.visible=u>0;planted.scale.x=Math.max(.001,u);planted.position.x=nozzleW*(u-1)/2;
    for(const layer of roads){
      layer.visible=u<1;layer.position.x=nozzleW*u/2;layer.scale.x=Math.max(.001,1-u);
    }
    handle.position.set(nozzleW*(u-.5),.152-nozzleW*(u-.5)*.1,.326);
  };
}

function shower(ctx){
  const {poses,root,bench,make}=ctx,head=poses.Sprayer;
  const x0=-.708,z0=-.889;
  soft(root,x0,.037,z0,.25,.05,.34,graphite);
  const rod=cylinder(root,x0,.671,z0,.021,1.287,steel);
  cylinder(root,x0,.358,z0,.036,.52,graphite);
  const holder=group(root,x0,0,z0);
  const arm=block(holder,0,0,0,1,.038,.036,steel);
  const extension=block(holder,0,0,0,.036,.036,1,graphite);
  cylinder(holder,0,0,0,.052,.073,0x273942);
  const bars=[];
  for(let i=-2;i<=2;i++)bars.push([0,.017,i*.145,0x8ba9ad,.778,.028,.023]);
  for(const side of [-1,1])bars.push([.376*side,.017,0,steel,.025,.033,.615]);
  copies(head,new T.BoxGeometry(),bars,.48);
  const tips=[];
  for(let i=-2;i<=2;i++)for(let j=-3;j<=3;j++){
    tips.push([j*.109,0,i*.145,0xb19b58]);
  }
  copies(head,new T.CylinderGeometry(.011,.006,.022,10),tips,.52);
  soft(head,0,.039,0,.354,.048,.089,0x0b607a,.015);
  lettering(bench,head,0,.064,0,.295,.062,'강우 장치',flat,'#e3f7ff');
  const button=make('Valve',.19,.163,.185,.027);
  button.position.set(-1.072,.058,-.436);
  soft(button,0,-.015,0,.331,.078,.321,0x335159,.016);
  cylinder(button,0,.024,0,.105,.032,steel);
  const cap=cylinder(button,0,.065,0,.09,.065,0x0b9367,.1);
  ctx.flag(-1.069,-.174,.619,'시작 · 정지');
  return (p,active)=>{
    holder.position.y=p.y+.053;
    arm.position.x=(p.x-x0)/2;arm.scale.x=p.x-x0;
    extension.position.set(p.x-x0,0,(p.z-z0)/2);extension.scale.z=p.z-z0;
    rod.scale.y=Math.max(1,p.y/1.2);
    cap.position.y=active?.041:.065;
    cap.material.color.setHex(active?0xe07c24:0x0b9367);
  };
}

function beads(root,count,name,color){
  const mesh=new T.InstancedMesh(new T.SphereGeometry(1,9,7),
    new T.MeshStandardMaterial({color,roughness:.12,metalness:.17,transparent:true,opacity:.89}),count);
  mesh.name=name;mesh.frustumCulled=false;mesh.renderOrder=4;
  root.add(mesh);
  const temp=new T.Object3D();
  return fn=>{
    let n=0;
    for(let i=0;i<count;i++){
      if(!fn(i,temp,count))continue;
      temp.updateMatrix();mesh.setMatrixAt(n++,temp.matrix);
    }
    mesh.count=n;mesh.visible=n>0;mesh.instanceMatrix.needsUpdate=true;
  };
}
function rainWater(ctx,{liquid,edge}){
  const {root}=ctx;
  const spray=beads(root,detail(17,35,70),'FallingRain',blue);
  const beadsOnTray=beads(root,detail(16,32,54),'Drainage',0x8bdef9);
  const drain=waterJet(root,'Runoff');
  const lip=new T.Vector3(flowX,drainY-.042,rowZ);
  const pos=new T.Vector3();
  return s=>{
    const f=s.flow,r=s.run,t=f?.elapsed??0;
    const open=!!f&&!f.done&&!r.stopped&&!s.held&&!s.adjust;
    const collected=f?.collected??0;
    const height=level(collected)-zero;
    edge.visible=liquid.visible=height>.00001;
    edge.scale.y=Math.min(height,.0016);
    edge.position.y=zero+height-edge.scale.y/2;
    liquid.position.y=zero+height/2;liquid.scale.y=height;
    const radius=.012*Math.cbrt((r?.amount??30)/30);
    spray((i,mesh,count)=>{
      if(!open||t>=f.fall+showerSeconds)return false;
      const x=r.nozzle.x+(((i*13)%35)%7-3)*.109,z=r.nozzle.z+(Math.floor((i*13)%35/7)-2)*.145;
      const hits=Math.abs(x)<=nozzleW/2&&Math.abs(z-rowZ)<=nozzleD/2;
      const bottom=hits?rainTop(x)+.002:.009;
      const fall=Math.sqrt(2*(r.nozzle.y-bottom)/9.81),interval=fall/.84;
      const offset=((i*19)%count)/count*interval;
      if(t<offset)return false;
      const age=(t-offset)%interval;
      if(t-age>showerSeconds)return false;
      mesh.position.set(x,0,z);
      fallingBead(mesh,r.nozzle.y,bottom,age/interval,radius);
      return true;
    });
    const active=open&&f.coverage>0;
    const flowRatio=active?f.coverage*(.9-.7*r.percent/100):0;
    const thickness=radius*(.7+Math.sqrt(flowRatio)*.7);
    beadsOnTray((i,mesh,count)=>{
      if(!active)return false;
      const tt=t-f.fall-i/count*travel;
      if(tt<0||tt-tt%travel+i/count*travel>showerSeconds)return false;
      const u=(tt%travel)/travel;
      const v=u<.66?u/.66:(u-.66)/.34;
      if(u<.66){
        const startX=clamp(r.nozzle.x-.332+.046*(i%12),-.372,.372);
        const x=startX+(.39-startX)*v*v;
        const z=clamp(r.nozzle.z-rowZ+Math.sin(i*55)*.24,-.267,.267);
        mesh.position.set(x,rainTop(x)+.014,rowZ+z*(1-v**4));
      }else mesh.position.set(.39+.511*v,.399-.048*v,rowZ+Math.sin(i*19)*.017);
      mesh.scale.set(.032,thickness*.69,thickness);return true;
    });
    if(!active){drain(null);return;}
    const time=t-f.fall-travel,span=lip.y-level(collected);
    const head=clamp(time/jetTime,0,1),tail=clamp((time-showerSeconds)/jetTime,0,1);
    const front=lip.y-span*(head*.46+head*head*.54);
    pos.copy(lip);pos.y-=span*(tail*.46+tail*tail*.54);
    drain(time>0&&head>tail?pos:null,front,t,thickness*1.17,0x40b9ef,head<1?0:.77);
  };
}
export function rainStation(ctx){
  const liquid=testBed(ctx),water=rainWater(ctx,liquid),head=shower(ctx),area=landscape(ctx);
  return s=>{
    area(s.cfg.garden);head(s.pose.Sprayer,s.flow&&!s.flow.done&&!s.run.stopped&&!s.run.paused);
    water(s);
  };
}
