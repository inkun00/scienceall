import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { fit,collar,finishTray } from './g5FieldKit.js';
import { cupVolume } from '../physics/g5Term2BUnit3d.js';

const ink=0x173743,steel=0x98b1bd,cream=0xe6e3cd,orange=0xf27728,graphite=0x252e34;
const box=(p,x,y,z,w,h,d,c,m=.14)=>fit(p,new T.BoxGeometry(w,h,d),c,x,y,z,m);
const soft=(p,x,y,z,w,h,d,c,r=.009,m=.11)=>fit(p,new RoundedBoxGeometry(w,h,d,2,r),c,x,y,z,m);
const tube=(p,x,y,z,r,h,c,m=.38)=>fit(p,new T.CylinderGeometry(r,r,h,36),c,x,y,z,m);
function group(p,x,y,z,id=''){
  const g=new T.Group();p.add(g);g.position.set(x,y,z);g.name=id;return g;
}
function glass(m,alpha=.21){
  m.castShadow=false;
  Object.assign(m.material,{transparent:true,opacity:alpha,side:T.DoubleSide,roughness:.13,depthWrite:false});
  m.renderOrder=3;
  return m;
}
function tint(mesh,color){
  mesh.material=mesh.material.clone();
  mesh.material.color.setHex(color);
  return mesh;
}
function wire(p,points,r,c){
  const curve=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)));
  return fit(p,new T.TubeGeometry(curve,25,r,6,false),c,0,0,0,.08);
}
function decal(bench,root,w,h,x,y,z,W,H,draw){
  const map=texture(bench,W,H,draw);
  const face=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));
  face.renderOrder=5;
  face.position.set(x,y,z);
  root.add(face);
  return face;
}
function texture(bench,w,h,draw){
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  draw?.(c.getContext('2d'),w,h);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=5;
  bench.ownedTex.push(map);
  return map;
}
function lcd(bench,root,x,y,z,w,h,angle=0){
  const panel=group(root,x,y,z);
  panel.rotation.x=angle;
  soft(panel,0,0,0,w+.017,h+.016,.021,graphite,.004);
  const map=decal(bench,panel,w,h,0,0,.011,384,144).material.map;
  let last='';
  return (t,unit='°C')=>{
    const text=typeof t==='number'?t.toFixed(1)+' '+unit:t||'––.–';
    if(text===last)return;
    last=text;
    const g=map.image.getContext('2d');
    g.fillStyle='#cce8c8';g.fillRect(0,0,384,144);
    g.font='bold 91px monospace';g.fillStyle='#132827';g.textAlign='right';
    g.fillText(text,366,106,351);map.needsUpdate=true;
  };
}
function patterned(bench,mesh,fiber=false){
  const map=texture(bench,768,256,g=>{
    g.fillStyle=fiber?'#b47a42':'#c99155';g.fillRect(0,0,768,256);
    let seed=5714444;
    const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
    if(fiber){
      for(let i=0;i<13000;i++){
        g.fillStyle=['#79421e96','#fff3a28c','#f2c386ab','#52271789'][i%4];
        g.fillRect(random()*768,random()*256,1+5*random(),2+random()*3);
      }
    }else for(let j=0;j<460;j++){
      const y=random()*276-10;
      g.strokeStyle=['#5122064a','#ffe1a463','#5f25123b'][j%3];
      g.lineWidth=random()*2.2;g.beginPath();
      for(let x=0;x<=768;x+=8){
        const swell=9*Math.exp(-((x-349)**2/5200+(y-119)**2/2100));
        g.lineTo(x,y+(1+swell)*Math.sin(.011*x+y*.09)+1.4*Math.cos(.019*x));
      }g.stroke();
    }
  });
  Object.assign(mesh.material,{map,bumpMap:map,bumpScale:fiber?.006:.002,metalness:0,roughness:fiber?.87:.64});
  mesh.material.color.setHex(0xffffff);
}
function beaker(bench,node,id,depth,vessel=1){
  const cup=node(id),liquid=node(id+'Fill');
  cup.children.filter(m=>/^Detail/.test(m.name)).forEach(m=>m.visible=false);
  const wall=fit(cup,new T.CylinderGeometry(.24,.24,.395,48,1,true),0x87bcd6,0,.202,0,.08);
  glass(wall,.18);
  glass(tube(cup,0,.009,0,.24,.018,0xb5dae5,.06),.38);
  collar(cup,.238,.40,0x89b9ce,.007);
  collar(cup,.232,.018,0x709eb5,.006);
  const spout=group(cup,.218,.382,0);
  spout.visible=!!vessel;
  for(const sign of [-1,1]){
    glass(box(spout,.014,.003,sign*.026,.077,.038,.006,0x90bacd,.1),.45).rotation.y=sign*.54;
  }
  // A 200 mL charge at the top reference mark.
  const scale=decal(bench,cup,.106,depth*1.17,0,.02+depth*.53,.242,192,640,(g,w,h)=>{
    g.fillStyle='#163440';g.font='bold 43px sans-serif';
    for(let j=0;j<=20;j++){
      const y=h-(j/20+.055)*h/1.17;
      g.fillRect(5,y-2,j%5?26:70,j%5?4:6);
      if(j&&!(j%5))g.fillText(10*j,92,y+14);
    }
    g.font='bold 37px sans-serif';g.fillText('mL',28,48);
  });
  scale.rotation.y=-.43;
  scale.position.x=-.104;scale.position.z=.226;
  tint(liquid,0x51bfda);
  Object.assign(liquid.material,{transparent:true,opacity:.63,roughness:.16,depthWrite:false});
  liquid.scale.x=liquid.scale.z=.221;
  liquid.renderOrder=1;
  const meniscus=collar(cup,.217,0,0x98dff1,.004);
  const set=ml=>{
    const h=depth*ml/cupVolume;
    liquid.visible=meniscus.visible=h>.0001;
    liquid.scale.y=Math.max(.0001,h);
    liquid.position.y=.02+h/2;meniscus.position.y=.02+h;
  };
  set(vessel*cupVolume);return set;
}
function thermometer(bench,node,id){
  const root=node(id),column=node(id+'Column');
  root.children.filter(c=>c!==column).forEach(m=>m.visible=false);
  const body=soft(root,0,.269,0,.108,.505,.024,cream,.008);
  body.material.roughness=.68;
  soft(root,.043,.268,0,.018,.497,.031,ink,.007);
  glass(tube(root,-.02,.268,.025,.015,.452,0xc8dddf,.06),.26);
  const bulb=fit(root,new T.SphereGeometry(1,24,16),0xcc2a17,-.02,.036,.025,.03);
  bulb.scale.set(.024,.035,.02);
  bulb.name=id+'Bulb';
  collar(root,.017,.055,steel,.002).position.set(-.02,.055,.025);
  tint(column,0xd32a19);column.material.roughness=.3;
  const cap=tube(root,-.02,.495,.025,.016,.017,ink);
  cap.material.roughness=.23;
  // Physical and printed scales share the same origin and 0.006 per kelvin.
  const calibrate=.006;
  decal(bench,root,.065,.468,.021,.268,.022,204,1498,(g,w,h)=>{
    g.fillStyle='#f7f3df';g.fillRect(0,0,w,h);
    for(let j=0;j<=70;j++){
      const y=h*(.502-.052-calibrate*j)/.468;
      g.fillStyle=j%10?'#183c43':'#182b2e';
      g.fillRect(0,y-2,j%5?36:j%10?60:94,j%5?4:6);
      if(!(j%10)){g.font='bold 73px sans-serif';g.fillText(j,99,y+22,96);}
    }
    g.font='bold 64px sans-serif';g.fillText('°C',56,62);
  });
  if(id!=='Thermo'){
    box(root,0,.303,-.042,.026,.021,.088,steel);
    soft(root,0,.292,-.083,.086,.052,.025,graphite);
    tube(root,.027,.297,-.063,.013,.017,steel).rotation.x=Math.PI/2;
  }
}
function contactKit({bench,node,model}){
  for(const [i,id] of ['Hot','Other'].entries()){
    const wall=node(id),color=i?0x296e97:0xad4935;
    for(const mesh of wall.children.filter(m=>m.isMesh)){
      if(mesh.scale.y>.24)glass(tint(mesh,mesh.scale.y>.35?0xbed9e7:0x50aac6),mesh.scale.y>.35?.19:.52);
      else tint(mesh,color);
    }
    for(const dx of [-.232,.232]){
      box(wall,dx,.404,0,.014,.015,.453,color);
      for(const dz of [-.224,.224])box(wall,dx,.209,dz,.015,.391,.013,steel);
    }
    soft(wall,.14,.126,.233,.064,.035,.008,color,.004);
    const pad=box(wall,0,.115,.231,.132,.043,.005,ink);
    decal(bench,pad,.12,.037,0,0,.003,288,88,g=>{
      g.fillStyle='#fff';g.font='bold 63px sans-serif';g.fillText('200 mL',26,67,242);
    });
    thermometer(bench,node,'Gauge'+i);
  }
  const spacer=node('Spacer');
  patterned(bench,spacer,true);
  for(const dz of [-.24,.24])box(spacer,0,0,dz,.059,.399,.018,ink);
  soft(spacer,0,.194,0,.064,.021,.175,graphite);
  return ()=>{};
}
function conductionKit({bench,node,model}){
  const clamp=node('Clamp'),probe=node('Probe');
  for(const part of [clamp,probe])for(const old of part.children)old.visible=false;
  soft(clamp,-.08,.05,0,.26,.087,.095,orange,.017);
  soft(clamp,-.155,.05,0,.095,.091,.097,graphite,.013);
  for(const side of [-1,1]){
    soft(clamp,.058,.05,side*.07,.15,.048,.035,steel,.008,.65);
    box(clamp,.078,.034,side*.05,.109,.017,.013,0xc58045,.75);
    tube(clamp,.031,.057,side*.062,.021,.07,graphite);
  }
  for(let i=0;i<4;i++)box(clamp,-.19+.022*i,.095,0,.01,.005,.066,steel);
  const dial=tube(clamp,-.059,.094,0,.034,.017,ink);
  box(dial,0,.009,.017,.006,.003,.026,cream);
  for(let i=0;i<=8;i++){
    const a=(i-4)*Math.PI/5;
    box(clamp,-.059+.042*Math.sin(a),.095,.042*Math.cos(a),.004,.002,.006,cream);
  }
  soft(probe,0,0,0,.11,.085,.18,0x187480,.017);
  soft(probe,0,-.016,.057,.109,.048,.061,ink);
  const tip=box(probe,0,-.030,-.12,.024,.03,.09,0xb37b49,.68);
  tip.name='SensorTip';
  tube(probe,0,.043,.049,.017,.013,orange);
  const screen=lcd(bench,probe,0,.046,-.028,.088,.045,-Math.PI/2);
  const paint=[];
  for(const [row,z] of [-.42,.07].entries()){
    // Continuous materials behind a narrow false-colour strip.
    for(let i=0;i<15;i++)node('Rod'+row+'_'+i).visible=false;
    const rod=soft(model,0,.27,z,2.1,.075,.12,row?cream:0xb96c42,.004,row?.02:.76);
    if(row)patterned(bench,rod);else rod.material.roughness=.32;
    for(const sign of [-1,1]){
      soft(model,.82*sign,.098,z,.19,.038,.228,ink);
      box(model,.82*sign,.224,z,.14,.013,.153,steel);
    }
    const digits=decal(bench,model,2.1,.059,0,.308,z-.023,1800,64,g=>{
      g.fillStyle='#132c38';g.fillRect(0,0,1800,64);
      g.textAlign='center';g.font='bold 49px sans-serif';
      for(let j=0;j<15;j++){
        g.fillStyle=j%5===0?'#ffdf80':'#fffbf0';
        g.fillRect(j*120,31,3,33);g.fillText(j+1,60+j*120,48);
      }
    });
    digits.rotation.x=-Math.PI/2;
    paint[row]=Array.from({length:15},(_,j)=>{
      const marker=box(model,-.98+.14*j,.25,z+.0605,.137,.018,.003,0x26719a,.05);
      marker.name='HeatBand'+row+'_'+j;
      return marker;
    });
  }
  const cold=new T.Color(0x276999),hot=new T.Color(0xf94414);
  return state=>{
    dial.rotation.y=(state.power-.5)*1.6*Math.PI;
    screen(state.probeTemperature);
    paint.forEach((row,r)=>row.forEach((bar,i)=>{
      bar.material.color.copy(cold).lerp(hot,(state.profiles[r][i]-22)/58);
    }));
  };
}
function pathsKit({bench,node,model}){
  const heater=node('Heater'),shield=node('Shield');
  for(const old of heater.children)old.visible=false;
  tube(heater,0,.034,0,.11,.061,ink);
  collar(heater,.105,.061,steel,.006);
  const plate=tube(heater,0,.074,0,.084,.045,graphite);
  const coil=[];
  for(const r of [.024,.049,.073])coil.push(collar(heater,r,.097,0x8e5345,.004));
  const knob=tube(heater,0,.036,.111,.023,.021,orange);
  knob.rotation.x=Math.PI/2;
  box(knob,0,.011,.012,.005,.005,.015,ink);
  for(const side of [-1,1])soft(heater,.072*side,.013,0,.044,.026,.074,graphite);
  const tank=node('Tank');
  glass(tint(node('Detail2'),0xb6d9e0),.165);
  glass(tint(node('TankFill'),0x58b4d3),.26).renderOrder=1;
  collar(tank,.369,.48,steel,.009);
  collar(tank,.362,.015,ink,.007);
  collar(tank,.319,.389,0x73c4da,.004);
  for(const x of [-.91,-.39])soft(model,x,.097,-.24,.128,.038,.509,ink);
  // The source and the receiver are fixed to the same vertical post.
  for(const i of [11,12,13])node('Detail'+i).visible=false;
  tube(model,.98,.107,-.49,.091,.055,ink);
  tube(model,.98,.928,-.49,.047,.106,ink);
  const arm=box(model,.815,.957,-.365,.468,.029,.031,steel);
  arm.rotation.y=.648;
  tube(model,.65,.94,-.24,.049,.085,graphite);
  soft(model,.65,.914,-.24,.135,.035,.117,ink);
  const reflector=fit(model,new T.CylinderGeometry(.063,.173,.105,56,1,true),0xd8cfad,.65,.862,-.24,.61);
  reflector.material.side=T.DoubleSide;
  collar(model,.173,.812,steel,.007).position.set(.65,.812,-.24);
  const bulb=fit(model,new T.SphereGeometry(.076,32,20),0xf2e4cd,.65,.823,-.24,.11);
  const light=new T.PointLight(0xffb349,0,.99);model.add(light);light.position.set(.65,.728,-.24);
  for(let i=0;i<4;i++)box(model,.65,.086+i*.021,-.24,.62,.006,.50,graphite);
  const absorber=tint(node('Absorber'),0x182325);
  absorber.material.roughness=.95;
  const screen=lcd(bench,model,.65,.127,.012,.204,.077,-.17);
  for(const x of [-.277,.277])box(shield,x,.025,0,.012,.052,.392,ink);
  for(const z of [-.19,.19])box(shield,0,.025,z,.565,.052,.012,ink);
  soft(shield,.33,.025,0,.139,.04,.07,0x8c6140,.011);
  for(const x of [.30,.369])tube(shield,x,.045,0,.008,.004,steel);
  const cover=node('Detail15');
  const indicator=box(shield,.276,.055,0,.02,.007,.024,orange);
  const change=group(shield,.325,.051,0,'ScreenInsert');
  const insert=tube(change,0,0,0,.023,.019,ink);
  box(change,0,.01,.011,.004,.004,.016,cream);
  insert.name='InsertKnob';
  const wirePath=[[.976,.112,-.49],[1.08,.088,-.459],[1.25,.089,-.29],[1.27,.086,.2],[1.25,.097,.234]];
  wire(model,wirePath,.009,graphite);
  return state=>{
    plate.material.emissive.setHex(0xbe2919);plate.material.emissiveIntensity=.64*state.power;
    coil.forEach(m=>m.material.color.setHex(state.power?0xd7532c:0x6b5851));
    knob.rotation.y=(state.power-.5)*1.55*Math.PI;
    change.rotation.y=state.glass?1.12:-1.12;
    indicator.material.color.setHex(state.glass?0x74c7ff:orange);
    cover.material.roughness=state.glass?.12:.47;
    bulb.material.emissive.setHex(0xff963e);bulb.material.emissiveIntensity=state.lampPowered?2.2:0;
    light.intensity=state.lampPowered?.24*(state.transmitted??1):0;
    screen(state.absorberTemperature);
  };
}
function insulatingKit({bench,node,model}){
  // Temperature probes enter through the bottom, leaving the mouth free
  // for either solid lid position. The displays are on the pump housing.
  const show=['Bare','Other'].map((id,i)=>{
    node('Gauge'+i).visible=false;
    const cup=node(id);
    for(const sign of [-1,1]){
      tube(cup,.075*sign,.024,0,.026,.038,steel);
      collar(cup,.026,.043,ink,.005).position.x=.075*sign;
    }
    tube(cup,0,.055,0,.014,.092,steel);
    fit(cup,new T.SphereGeometry(.015,16,12),graphite,0,.102,0);
    return beaker(bench,node,id,.31,0);
  });
  const wrap=node('Wrap'),lid=node('Lid');
  for(const m of wrap.children)m.visible=false;
  const shell=fit(wrap,new T.CylinderGeometry(.269,.269,.276,64,1,true),cream,0,.14,0,.01);
  shell.material.side=T.DoubleSide;
  patterned(bench,shell,true);
  for(const y of [.011,.269])collar(wrap,.268,y,0x583c2d,.009);
  soft(wrap,0,.134,.27,.026,.253,.011,0x51352a,.003);
  for(let i=0;i<13;i++)box(wrap,0,.026+i*.018,.276,.012,.004,.003,0xe1b76c);
  tint(node('Detail52'),0x2b756e);node('Detail53').visible=false;
  collar(lid,.237,.009,0x184845,.01);
  collar(lid,.198,.012,0x42988b,.005);
  tube(lid,0,.035,0,.029,.051,steel);
  const handle=soft(lid,0,.067,0,.145,.045,.075,cream,.018);
  patterned(bench,handle);
  for(const s of [-1,1])tube(lid,s*.047,.089,0,.009,.004,steel);
  // A reversible two-channel peristaltic dispenser with a flush-mounted
  // supply and return. Short pipe runs cross under the working surface.
  const pump=group(model,0,.079,-.355,'Pump');
  soft(pump,0,.185,0,.455,.37,.346,cream,.025);
  soft(pump,0,.193,.158,.439,.318,.04,ink,.018);
  soft(pump,0,.025,0,.426,.051,.322,graphite);
  const knob=group(pump,0,.193,.223,'DoseButton');
  const button=tube(knob,0,0,0,.052,.039,orange,.13);
  button.rotation.x=Math.PI/2;
  const rim=collar(knob,.055,-.01,steel,.006);
  rim.position.set(0,0,-.009);rim.rotation.x=0;
  box(knob,0,0,.021,.023,.023,.002,cream);
  const results=[],rotors=[],streams=[];
  for(const sign of [-1,1]){
    const x=.128*sign;
    results.push(lcd(bench,pump,.107*sign,.302,.181,.171,.067,-.06));
    const head=group(pump,x,.146,.18);
    tube(head,0,0,.011,.083,.027,steel).rotation.x=Math.PI/2;
    const rotor=group(head,0,0,.027);
    for(let j=0;j<3;j++){
      const crank=group(rotor,0,0,0);
      crank.rotation.z=2*Math.PI*j/3;
      soft(crank,.021,0,0,.054,.025,.019,ink);
      tube(crank,.046,0,.012,.014,.027,cream).rotation.x=Math.PI/2;
      tube(crank,.046,0,.027,.006,.006,steel).rotation.x=Math.PI/2;
    }
    tube(rotor,0,0,.013,.022,.042,graphite).rotation.x=Math.PI/2;
    rotors.push(rotor);
    const hose=new T.CatmullRomCurve3([[-.065,-.142],[-.064,.01],[-.04,.058],[0,.068],
      [.04,.058],[.064,0],[.065,-.142]].map(([x,y])=>new T.Vector3(x,y,.044)));
    glass(fit(head,new T.TubeGeometry(hose,39,.012,8,false),0x80cace,0,0,0,.03),.58);
    for(const dx of [-.065,.065])tube(head,dx,-.138,.044,.018,.016,steel);
    for(let j=0;j<5;j++){
      const bead=fit(head,new T.SphereGeometry(.008,8,6),0x1995df);
      streams.push({bead,hose,f:j/5});
    }
    for(let j=0;j<6;j++)box(pump,.227*sign,.104+.024*j,-.045,.004,.009,.118,ink);
  }
  decal(bench,pump,.311,.091,0,.372,.036,620,166,g=>{
    g.fillStyle='#17404e';g.font='bold 81px sans-serif';g.textAlign='center';g.fillText('2 × 200 mL',310,117);
  }).rotation.x=-Math.PI/2;
  bench.createPlaque('정량 펌프','#195663',0,.107,.045,.453,.10,-1);
  return state=>{
    const running=state.flow&&!state.flow.paused;
    knob.position.z=running?.208:.223;
    button.material.color.setHex(state.flow?.paused?0xefce3b:running?0x48e690:orange);
    for(const r of rotors)r.rotation.z=-state.rotor;
    for(const {bead,hose,f} of streams){
      bead.visible=!!running;
      if(running)hose.getPointAt((1+(f+state.rotor*.45)%1)%1,bead.position);
    }
    show.forEach((fn,i)=>{
      const ml=state.water[i];
      fn(ml);
      if(state.flow)results[i](Math.floor(ml)+' mL');
      else results[i](ml?state.pair[i]:null);
    });
  };
}

export function mountHeatKit(ctx){
  const {q,bench,node,model}=ctx;
  finishTray(bench,node('Tray'),model);
  if(q==='thermometer'){
    for(let i=0;i<3;i++){
      beaker(bench,node,'Bath'+i,.29);
      const band=collar(node('Bath'+i),.239,.026,[0x278cc1,0x5aa26e,0xd57843][i],.006);
      band.castShadow=false;
      node('Detail'+(4+4*i)).visible=false;
    }
    thermometer(bench,node,'Thermo');
    return ()=>{};
  }
  if(q==='contact')return contactKit(ctx);
  if(q==='insulation')return insulatingKit(ctx);
  if(q==='conduction')return conductionKit(ctx);
  return pathsKit(ctx);
}
