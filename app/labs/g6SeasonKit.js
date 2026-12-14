import * as T from 'three';
import {observatoryKit,worldGlobe} from './g6Observatory.js';
import {ink,steel,cream,orange,graphite,block,soft,cylinder,lathe,group,glass,
  collar,fit,lettering,lcd,decal,copies,cable} from './precisionParts.js';
import * as seasons from '../physics/seasonBench.js';
import {HEATING_ARC_RADIUS as span,heatDistance,heatAngle} from '../physics/g6Term2AUnit3d.js';

const brass=0xc19446,mint=0x78f9c3,red=0xe45736,top=-Math.PI/2,pi=Math.PI;
const {sin,cos,atan2}=Math,{degree:r,deck,pivot,globeR,lever,Z,R}=seasons;
const point=(x,y,z)=>new T.Vector3(x,y,z);
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const bead=(root,x,y,z,size,c)=>fit(root,new T.SphereGeometry(size,28,18),c,x,y,z,.21);

function tray(bench,root,heat){
  const plinth=soft(root,0,.046,0,2.936,.064,2.37,heat?0x284455:0x97593a,.022);
  plinth.name='Tray';
  const mat=soft(root,0,.046,0,2.828,.0642,2.261,heat?0x557681:ink,.018);
  mat.material.roughness=.67;
  const studs=[];
  for(const side of [-1,1]){
    block(root,0,deck,side*1.114,2.792,.002,.007,brass);
    block(root,side*1.395,deck,0,.007,.002,2.227,brass);
    for(const s of [-1,1]){
      const x=1.428*s,z=1.144*side;
      studs.push([x,deck,z,steel,.022,.006,.022]);
      block(root,x,deck+.004,z,.027,.002,.004,graphite).rotation.y=.71;
      cylinder(root,x*.936,.007,z*.932,.061,.014,graphite);
    }
  }
  copies(root,new T.CylinderGeometry(1,1,1,22),studs,.62);
}
function dialText(ctx,str,x,y,size,color='#f6efd9'){
  ctx.fillStyle=color;ctx.font='bold '+size+'px system-ui';
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(str,x,y);
}
function switchBox(bench,root,action,name,x,z,label){
  const frame=group(root,x,deck,z);
  soft(frame,0,.051,0,.348,.099,.255,graphite,.013);
  soft(frame,0,.107,0,.169,.018,.181,steel,.008);
  const lever=action(group(frame,0,.119,0,name));
  soft(lever,0,.022,0,.154,.055,.16,red,.012);
  block(lever,0,.051,-.041,.009,.002,.027,cream);
  collar(lever,.017,.051,cream,.003).position.z=.034;
  const lamp=cylinder(frame,.123,.101,0,.022,.018,red);
  lettering(bench,frame,0,.003,.2,.485,.12,label,top,'#fffcdc');
  return lit=>{
    lever.rotation.x=lit?-.31:.31;
    lamp.material.color.setHex(lit?0x8cffce:0x8f4741);lamp.material.emissive.setHex(lit?0x28dc81:0x180a08);
  };
}

async function dialKit(bench){
  const kit=await observatoryKit(bench,'sun-path');
  const holder=group(kit.root,0,.132,-.08,'RadialRule');
  // A transparent scale with an open ring, so the measured shadow is visible.
  // The edge of the travelling ring is 62 mm from the radial line.
  // Engrave the figures on the outer strip, past the ring and the bevel.
  glass(soft(holder,.503,.002,.0855,.964,.009,.135,0xe5eff5,.003),.62);
  decal(bench,holder,.5,.008,.0855,.96,.133,(c,w,h)=>{
    c.fillStyle='#142f44';
    for(let j=2;j<=98;j++){
      const x=(j-2)/96*w;
      c.fillRect(x-1.5,0,3,j%10===0?125:j%5===0?84:45);
      if(j%10===0)dialText(c,''+j,x,184,75,'#0c2234');
    }
  },top,1920,266);
  const eye=group(kit.root,0,.135,0,'Cursor');
  kit.parts.push(eye);
  const ring=collar(eye,.049,.009,0xffb72c,.013);
  // A fine index keeps its centre on the tick, independent of the bezel.
  block(eye,0,.013,.066,.003,.005,.028,red);
  const thumb=soft(eye,0,.021,-.079,.071,.036,.059,0xffb133,.012);
  for(let i=-1;i<=1;i++)block(thumb,.013*i,.019,0,.004,.003,.043,ink);
  block(eye,-.03,.01,0,.021,.004,.003,red);
  block(eye,.03,.01,0,.021,.004,.003,red);
  const cord=cylinder(kit.root,0,.23,0,.0025,1,red);
  const up=point(0,1,0),rod=point(),end=point();
  const render=kit.render;
  kit.render=a=>{
    render(a);
    const {azimuth,parameter}=a.p,m=seasons.measure(a.p);
    holder.rotation.y=(90-azimuth)*r;
    eye.rotation.y=holder.rotation.y;
    eye.position.set(m.tip.x,.135,m.tip.z-.08);
    rod.set(0,.124+parameter/100,-.08);
    end.copy(eye.position).sub(rod);
    cord.scale.y=end.length();cord.position.copy(rod).addScaledVector(end,.5);
    cord.quaternion.setFromUnitVectors(up,end.normalize());
    ring.material.color.setHex(m.aligned?mint:0xffb72c);
    thumb.material.color.setHex(m.aligned?mint:0xffb133);
  };
  return {...kit,roots:[kit.root,kit.space]};
}

function meridian(parent){
  const ring=group(parent,0,0,0,'Meridian');
  const radius=.24;
  fit(ring,new T.TorusGeometry(radius,.006,8,70,2.52),brass).rotation.z=.31;
  copies(ring,new T.BoxGeometry(),list(29,j=>{
    const a=(j-14)*5*r;
    return [radius*sin(a),radius*cos(a),.006,j%2?steel:cream,.003,j%2?.01:.018,.004,0,0,-a];
  }));
  for(const side of [-1,1]){
    const x=.228*side;
    cylinder(ring,x,-.107,0,.012,.363,brass);
    bead(ring,x,.074,0,.014,steel);
  }
}
function globe(bench,root,action,maps,id,i){
  const body=action(group(root,0,0,0,id));
  lathe(body,[[0,0],[.155,0],[.158,.013],[.158,.024],[.135,.035],[.107,.042],[.069,.056],
    [.047,.087],[.029,.101],[0,.101]],graphite,.42);
  collar(body,.152,.022,brass,.009);
  const marker=collar(body,.132,.038,mint,.005);
  block(body,0,.043,0,.477,.024,.046,brass);
  const centre=group(body,0,pivot,0,id+'Centre');
  meridian(centre);
  const polar=group(centre,0,0,0,id+'Frame');
  cylinder(polar,0,.038,0,.009,.523,brass);
  for(const sign of [-1,1])cylinder(polar,0,sign*(globeR+.007),0,.016,.019,brass);
  const head=action(group(polar,0,lever,0,'Pole'+i));
  bead(head,0,0,0,.042,red);
  collar(head,.041,0,cream,.003);
  const surface=worldGlobe(polar,maps.earth,maps.cloud);
  surface.name=id+'Map';surface.scale.setScalar(globeR);
  const spot=action(group(polar,0,0,0,'Site'+i));
  cylinder(spot,0,.012,0,.006,.025,cream);
  bead(spot,0,.027,0,.017,0xf5c52c);
  const guide=collar(polar,1,0,0x59e6ce,.007);
  const equator=collar(polar,globeR+.001,0,cream,.0011);
  equator.material.transparent=true;equator.material.opacity=.62;
  const pin=point(),up=point(0,1,0);
  const stamp=lettering(bench,body,0,.04,.133,.122,.05,seasons.which(i),top,'#feecd3','#132b39');
  stamp.rotation.x=top;
  return a=>{
    const {p,height}=a,m=p.items[i],chosen=i===p.selected;
    body.position.set(m.x,chosen?height:deck,m.z);
    polar.rotation.z=-m.tilt*r;
    const lat=p.latitude*r;
    const sun=surface.material.uniforms.towardSun.value;
    sun.set(-m.x,0,Z-m.z);
    if(sun.lengthSq()<1e-8)sun.set(0,0,1);
    sun.normalize();
    const yaw=seasons.longitudeAtNoon(sun.x,sun.z,m.tilt)+(p.minute-720)/4*r;
    surface.rotation.y=yaw-127*r;
    surface.material.uniforms.power.value=p.lit?1:0;
    pin.set(cos(lat)*cos(yaw),sin(lat),-cos(lat)*sin(yaw));
    spot.position.copy(pin).multiplyScalar(globeR);
    spot.quaternion.setFromUnitVectors(up,pin);
    guide.scale.setScalar((globeR+.0017)*cos(lat));guide.position.y=globeR*sin(lat);
    marker.material.color.setHex(chosen?mint:steel);
  };
}

async function tableKit(bench,q,root,action){
  const maps={};
  await Promise.all([['earth','earth_daymap'],['cloud','earth_clouds']].map(async([key,name])=>{
    const map=await new T.TextureLoader().loadAsync('/art/solar/'+name+'.jpg');
    if(key==='earth')map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=Math.min(4,bench.renderer.capabilities.getMaxAnisotropy());
    bench.ownedTex.push(map);maps[key]=map;
  }));
  const axis=q===seasons.axisTest;
  const compass=group(root,0,deck,Z,'Year');
  decal(bench,compass,0,.0004,0,2.113,2.113,(c,w,h)=>{
    c.translate(w/2,h/2);c.scale(w/2.113,h/2.113);
    const arc=(size,width,color)=>{
      c.beginPath();c.arc(0,0,size,0,2*pi);c.strokeStyle=color;c.lineWidth=width;c.stroke();
    };
    arc(R,.035,'#367180');arc(R,.005,'#d8be80');
    for(let j=0;j<360;j++){
      c.rotate(pi/180);
      c.fillStyle=j%5?'#6d868e':'#d8c29b';
      c.fillRect(-.002,-.862,.004,j%15?j%5?.013:.029:.049);
    }
    const arrow=(x,z)=>{
      c.save();c.translate(x,z);
      c.fillStyle='#d8c29b';c.beginPath();c.moveTo(-.048,0);c.lineTo(.025,.026);
      c.lineTo(.025,-.026);c.closePath();c.fill();c.restore();
    };
    for(let j=0;j<4;j++){c.save();c.rotate(-pi/4);arrow(0,-R);c.restore();c.rotate(pi/2);}
  },top,1792,1792);
  const labels=[];
  for(let i=0;i<4;i++){
    const {x,z}=seasons.station(i);
    const target=group(root,x,deck+.002,z,'Station'+i);
    const stop=!axis||i%2===1;
    const base=cylinder(target,0,-.001,0,.186,.0017,stop?0x236b73:ink);
    const circle=collar(target,.181,0,stop?brass:steel,.003);
    const face=lettering(bench,root,i%2?x*1.45:.431,deck+.006,z,i%2?.39:.359,.136,
      seasons.names[i],top,stop?'#ffedbf':'#c3deee');
    labels.push({base,circle,face});
  }
  const stand=group(root,0,deck,Z,'Illuminator');
  lathe(stand,[[0,0],[.189,0],[.191,.016],[.164,.038],[.057,.065],[.04,.101],[.042,.145],[.069,.162],[0,.169]],brass,.52);
  cylinder(stand,0,.15,0,.069,.076,graphite);
  for(let i=0;i<5;i++)collar(stand,.069,.125+.012*i,steel,.004);
  const emitter=new T.Mesh(new T.SphereGeometry(.15,48,32),new T.MeshBasicMaterial({color:0xffe497,toneMapped:false}));
  emitter.position.y=pivot;stand.add(emitter);
  const halo=glass(bead(stand,0,pivot,0,.166,0xffd56d),.22);
  const switcher=group(root,0,0,Z+.207);
  switcher.scale.setScalar(.79);switcher.position.y=deck*.21;
  const power=switchBox(bench,switcher,action,'Light',0,0,'태양 전등');
  const renderGlobes=(axis?['Tilted','Straight']:['Earth']).map((id,i)=>globe(bench,root,action,maps,id,i));
  const rays=list(3,()=>block(compass,0,pivot,0,.004,.004,1,0xffd789));
  const shades=[];
  for(let i=0;i<renderGlobes.length;i++){
    const shade=cylinder(root,0,deck+.005,0,.166,.001,0x142439);
    glass(shade,.62);shades.push(shade);
  }
  return a=>{
    const {p}=a;
    power(p.lit);
    emitter.material.color.setHex(p.lit?0xffe495:0x778188);
    halo.visible=p.lit;
    renderGlobes.forEach((render,i)=>{
      render(a);
      const m=p.items[i],shade=shades[i];
      shade.position.set(m.x,deck+.005,m.z);shade.visible=i===p.selected&&a.height>deck+.01;
    });
    const g=p.items[p.selected],reading=seasons.solarReading(p);
    labels.forEach(({base,circle},i)=>{
      const at=seasons.station(i);
      const near=Math.hypot(at.x-g.x,at.z-g.z)<.116;
      base.material.color.setHex(near?0x34b99b:axis&&i%2===0?ink:0x236b73);
      circle.material.color.setHex(near?mint:brass);
    });
    rays.forEach((ray,i)=>{
      ray.visible=!!reading&&a.height===deck;
      ray.rotation.y=atan2(g.x,g.z-Z);
      ray.scale.z=R-.273;
      ray.position.set(g.x*.5,pivot+(i-1)*.079,(g.z-Z)*.5);
    });
  };
}

export const plateY=.173,plateZ=-.019,plateX=.657;
export const sensor=i=>point(i?plateX:-plateX,plateY,plateZ);
export function lampPosition(i,angle,distance){
  const a=angle*r,L=span*distance;
  return sensor(i).add(point((i?-1:1)*L*cos(a),L*sin(a),0));
}
function plate(bench,root,action,i){
  const pos=sensor(i);
  const platform=action(group(root,pos.x,pos.y,pos.z,'Plate'+i));
  soft(platform,0,-.056,0,.598,.077,.521,graphite,.022);
  soft(platform,0,-.023,0,.563,.022,.478,steel,.011);
  const collector=soft(platform,0,-.006,0,.533,.012,.447,0x232b30,.005);
  block(platform,0,-.067,.26,.167,.029,.009,steel);
  for(const sign of [-1,1])for(const j of [-1,1]){
    cylinder(platform,sign*.275,-.015,j*.223,.006,.012,steel);
  }
  const junction=cylinder(platform,0,.0008,0,.013,.0016,0x8d7461);
  junction.name='Sensor'+i;
  collar(platform,.024,.002,cream,.0014);
  for(const j of [-1,1]){
    cable(platform,[[0,.002,0],[j*.003,.001,.16],[j*.004,.001,.213],[j*.014,-.031,.274],
      [j*.016,-.073,.31],[j*.016,-.086,.365],[j*.018,-.056,.427],[j*.02,-.027,.506]],.004,j===1?red:steel);
    cylinder(platform,j*.02,-.027,.503,.014,.072,graphite).rotation.x=pi/2;
  }
  const panel=group(root,pos.x,.137,.552);
  panel.rotation.x=-1.13;
  soft(panel,0,0,0,.647,.307,.072,graphite,.018);
  const meter=lcd(bench,panel,.044,.037,.04,.46,.133,0);
  lettering(bench,panel,.042,-.084,.038,.436,.094,i?'B · 오른쪽':'A · 왼쪽',0,'#eeffff');
  const diode=cylinder(panel,-.264,.031,.045,.027,.014,steel);diode.rotation.x=pi/2;
  return a=>{
    meter(a.temperatures[i].toFixed(2)+' °C');
    collector.material.color.setHex(0x232b30).lerp(new T.Color(0x584336),Math.min(1,(a.temperatures[i]-20)/20));
    diode.material.emissive.setHex(a.selected===i?0x18e3aa:0x14252b);
  };
}

function radiantKit(bench,root,action){
  const power=switchBox(bench,root,action,'Power',0,.61,'램프 전원');
  const meters=[plate(bench,root,action,0),plate(bench,root,action,1)];
  const guideZ=-.414;
  for(const x of [-1.078,1.078]){
    soft(root,x,.136,guideZ,.13,.116,.17,graphite,.012);
    cylinder(root,x,.199,guideZ,.019,.018,steel);
  }
  for(const z of [-.047,.047])cylinder(root,0,.151,guideZ+z,.018,2.198,steel,.7).rotation.z=top;
  const scales=[];
  for(const j of [0,1]){
    const p=sensor(j),q=group(root,p.x,plateY,guideZ);
    const sign=j?-1:1;
    const arc=list(65,k=>{
      const a=(15+75*k/64)*r;
      return point(sign*.481*cos(a),.481*sin(a),0);
    });
    const plate=fit(q,new T.RingGeometry(.456,.622,78,1,(j?83:10)*r,87*r),ink,0,0,0,.24);
    plate.material.side=T.DoubleSide;
    fit(q,new T.TubeGeometry(new T.CatmullRomCurve3(arc),64,.009,7),brass);
    for(const a of [15,90]){
      const x=sign*.481*cos(a),h=.481*sin(a);
      cylinder(q,x,h/2,0,.009,h,steel,.56);
    }
    copies(q,new T.BoxGeometry(),list(76,k=>{
      const a=(k+15)*r;
      return [sign*.499*cos(a),.499*sin(a),0,k%5?steel:cream,.003,k%5?.017:.036,.021,0,0,-sign*(pi/2-a)];
    }));
    for(let k=1;k<=6;k++){
      const a=k*15*r;
      const tag=decal(bench,q,sign*.569*cos(a),.569*sin(a),.012,.122,.069,
        (c,w,h)=>dialText(c,k*15+'°',w/2,h/2,97),0,256,144);
      const reverse=tag.clone();
      reverse.name='Mark'+j+'-'+k*15;
      reverse.position.z=-.012;
      reverse.rotation.y=pi;
      q.add(reverse);
    }
    const led=collar(q,.062,0,steel,.009);led.rotation.x=pi/2;led.position.z=.087;
    scales.push(led);
  }
  const rig=group(root,0,plateY,guideZ+.065,'Boom');
  soft(rig,0,-.017,0,.209,.115,.177,ink);
  const hinge=cylinder(rig,0,0,.051,.054,.102,brass);hinge.rotation.x=pi/2;
  // Continue the pivot through the sleeve. The back of the same dial can
  // be read and adjusted while the lamp housing is in front of a number.
  cylinder(rig,0,0,-.045,.026,.215,brass).rotation.x=pi/2;
  const shaft=group(rig,0,0,-.154,'Shaft');
  cylinder(shaft,0,0,0,.044,.03,steel).rotation.x=pi/2;
  const needle=action(group(shaft,0,.39,0,'Needle'));
  block(needle,0,-.186,0,.019,.388,.016,brass);
  soft(needle,0,-.016,0,.052,.112,.037,orange,.011);
  for(const y of [-.041,-.017,.007])block(needle,0,y,-.019,.034,.006,.003,ink);
  const tip=fit(needle,new T.ConeGeometry(.018,.086,4),red,0,.064,0);
  tip.rotation.y=pi/4;
  const beam=group(rig,0,0,.113,'Pendulum');
  soft(beam,0,.201,0,.043,.452,.04,graphite);
  const post=cylinder(beam,0,0,0,.014,1,steel);
  const stop=group(beam,0,0,0);
  cylinder(stop,0,0,0,.033,.075,brass);
  const sleeve=(plateZ-guideZ-.178);
  cylinder(stop,0,0,sleeve*.5,.015,sleeve,steel).rotation.x=pi/2;
  const grip=action(group(beam,0,0,0,'Extend'));
  soft(grip,0,0,0,.08,.083,.075,orange);
  for(let j=-2;j<=2;j++)block(grip,0,.012*j,.038,.063,.003,.002,graphite);
  const light=action(group(root,0,0,0,'Lamp'));
  lathe(light,[[.06,0],[.095,0],[.099,.016],[.091,.031],[.062,.102],[.05,.111],
    [.05,.164],[.031,.173],[0,.174]],0x223a4b,.62);
  for(const y of [.012,.119,.132,.145,.158])collar(light,y<.02?.097:.05,y,y<.02?brass:steel,.003);
  glass(cylinder(light,0,-.001,0,.071,.006,0xffeedf),.31);
  const source=cylinder(light,0,.003,0,.065,.009,cream);
  cable(light,[[-.033,.145,.023],[-.065,.204,.025],[0,.23,.024],[.065,.204,.025],[.033,.145,.023]],.009,orange);
  const stripe=group(light,0,.103,.059);
  lettering(bench,stripe,0,0,0,.082,.041,'12 V',0,'#fff4ce');
  const ray=new T.Mesh(new T.CylinderGeometry(.013,.042,1,36,1,true),
    new T.MeshBasicMaterial({color:0xffde8e,opacity:.151,transparent:true,depthWrite:false,side:T.DoubleSide}));
  const spot=new T.Mesh(new T.CircleGeometry(.042,72),
    new T.MeshBasicMaterial({color:0xffe3a6,transparent:true,depthWrite:false}));
  spot.rotation.x=top;
  root.add(ray,spot);
  const display=group(root,0,.165,-.642,'RearMeter');
  display.rotation.y=pi;
  soft(display,0,0,0,1.496,.174,.159,ink,.017);
  function gauge(name,x,w){
    const paint=lcd(bench,display,x,0,.089,w,.113,0);
    display.children.at(-1).children.at(-1).name=name+'LCD';
    return paint;
  }
  const angle=gauge('Angle',-.477,.459);
  const distance=gauge('Distance',.01,.399);
  const time=gauge('Time',.488,.451);
  return a=>{
    const {selected:i,arm,aligned,power:enabled,reading}=a;
    const lit=enabled&&aligned,L=span*arm.distance;
    rig.position.x=sensor(i).x;
    shaft.rotation.z=beam.rotation.z=(i?1:-1)*(pi/2-arm.angle*r);
    post.scale.y=L-.28;post.position.y=(L+.375)/2;
    stop.position.y=L+.086;
    grip.position.y=L-.066;
    light.rotation.z=beam.rotation.z;
    light.position.copy(lampPosition(i,arm.angle,arm.distance));
    angle((i?'B ':'A ')+heatAngle(arm.angle)+'°');distance(heatDistance(arm.distance)+' ×');time(a.elapsed.toFixed(2)+' s');
    source.material.emissive.setHex(lit?0xffc876:0x485156);
    power(enabled);
    scales.forEach((o,j)=>o.material.color.setHex(i===j?mint:steel));
    meters.forEach(m=>m(a));
    ray.visible=spot.visible=lit;
    if(lit){
      const pos=sensor(i);
      ray.position.copy(pos).lerp(light.position,.5);
      ray.rotation.z=beam.rotation.z;ray.scale.set(arm.distance,L,arm.distance);
      spot.position.copy(pos);spot.position.y+=.003;
      spot.scale.set(reading.area/arm.distance,arm.distance,1);
      spot.material.opacity=.28+.71*reading.irradiance/1000;
    }
  };
}

export async function seasonKit(bench,q){
  if(q===seasons.gnomon)return dialKit(bench);
  const root=group(bench.scene,0,0,0,'SeasonInstrument');
  const parts=[],action=m=>{parts.push(m);return m;};
  const heat=q===seasons.lighting;
  tray(bench,root,heat);
  const render=heat?radiantKit(bench,root,action):await tableKit(bench,q,root,action);
  return {roots:[root],parts,render};
}
