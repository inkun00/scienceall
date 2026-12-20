import { exhibitMesh } from './toolModel.js';
import * as T from 'three';
import { finishTray } from './g5FieldKit.js';
import { ink,steel,cream,orange,graphite,fit,collar,block,soft,cylinder,lathe,
  group,glass,cable,texture,decal,lettering,lcd,copies } from './precisionParts.js';
import { lighting,rotor,threadTurns } from '../physics/g5Term2BUnit3d.js';

const pi=Math.PI,top=-pi/2,brass=0xb98b43;
const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
function retire(bench,obj){
  obj.removeFromParent();
  bench.owned.push(obj);
}
function clear(bench,obj){
  for(const child of obj.children.slice())retire(bench,child);
  return obj;
}
function dial(bench,parent,x,y,z,label) {
  const g=group(parent,x,y,z);
  cylinder(g,0,.031,0,.152,.062,ink);
  cylinder(g,0,.066,0,.144,.013,cream);
  decal(bench,g,0,.074,0,.28,.28,(c,w,h)=>{
    c.translate(w/2,h/2);
    for(let i=0;i<=20;i++){
      c.save();c.rotate((i-10)*.23);
      c.fillStyle=i===20?'#ba3713':'#263949';
      c.fillRect(-4,-w*.48,8,w*(i%5?.065:.112));
      c.restore();
    }
  },top,384,384);
  const knob=group(g,0,.072,0,'Dial');
  cylinder(knob,0,.041,0,.087,.079,orange,.04);
  collar(knob,.081,.081,0xf8aa57);
  copies(knob,new T.CylinderGeometry(.005,.005,.063,8),seq(24,i=>[.087*Math.sin(i*pi/12),.041,.087*Math.cos(i*pi/12),0xad501b]));
  block(knob,0,.083,-.046,.014,.005,.077,graphite);
  lettering(bench,g,0,.008,.206,.324,.083,label,top,'#ffffff','#18475a');
  return {knob,set:value=>{knob.rotation.y=(.5-value)*4.6;}};
}
function push(bench,parent,x,z,id,label,c,base=.08,r=.094) {
  const g=group(parent,x,base,z);
  cylinder(g,0,.037,0,r+.033,.074,ink);
  collar(g,r+.005,.077,steel,.009);
  const button=group(g,0,.082,0,id);
  cylinder(button,0,.012,0,r,.035,c,.09);
  const cap=fit(button,new T.SphereGeometry(1,32,12,0,2*pi,0,pi/2),c,0,.029,0,.12);
  cap.scale.set(r,.029,r);
  lettering(bench,g,0,.009,r+.09,.28,.077,label,top,'#ffffff','#18475a');
  return {button,set:on=>{
    button.position.y=on?.059:.082;
    cap.material.color.setHex(on?0x25b786:c);
  }};
}
function panel(bench,p) {
  const base=soft(p,0,0,0,.222,.028,.187,steel,.008,.54);
  const post=cylinder(p,0,.106,0,.022,.208,steel);
  const pivot=group(p,0,.218,0);
  pivot.rotation.x=.38;
  cylinder(pivot,0,-.016,0,.026,.142,graphite).rotation.z=pi/2;
  soft(pivot,0,.004,0,.367,.028,.27,steel,.004,.62);
  const cells=block(pivot,0,.02,0,.351,.006,.255,0xffffff);
  const map=texture(bench,960,720,g=>{
    g.fillStyle='#96b6ce';g.fillRect(0,0,960,720);
    for(let i=0;i<8;i++)for(let j=0;j<6;j++){
      g.save();g.translate(i*120+60,j*120+60);
      const gradient=g.createLinearGradient(-54,-58,50,49);
      gradient.addColorStop(0,['#09214b','#122c51','#162950'][(i*2+j)%3]);
      gradient.addColorStop(.45,'#1b4477');gradient.addColorStop(1,'#152549');
      g.fillStyle=gradient;
      g.beginPath();
      for(let k=0;k<4;k++){g.lineTo(-47,-58);g.lineTo(47,-58);g.rotate(pi/2);}
      g.closePath();g.fill();
      g.fillStyle='#95b6d387';for(let k=-52;k<53;k+=5)g.fillRect(-52,k,104,1);
      g.fillStyle='#ecfdff';for(let k=-30;k<=30;k+=30)g.fillRect(k-1,-59,2,118);
      g.restore();
    }
  });
  cells.material.map=map;cells.material.roughness=.16;
  glass(block(pivot,0,.024,0,.354,.004,.257,0xcfedff),.065);
  cable(p,[[.053,.17,.075],[.092,.121,.072],[.079,.028,.058],[0,.016,.026]],.004,graphite);
  post.castShadow=base.castShadow=true;
}
function bulb(bench,p,id) {
  const led=id!=='Filament';
  clear(bench,p);
  // E27-style screw shell, insulator, central contact, glass stem
  // carrying two lead-in wires and a visibly wound filament.
  cylinder(p,0,.006,0,.021,.012,brass,.57);
  lathe(p,[[.018,.009],[.046,.023],[.045,.036]],graphite);
  cylinder(p,0,.059,0,.044,.072,steel,.63);
  const screw=seq(126,i=>{
    const a=7*pi*i/125;
    return [.044*Math.sin(a),.024+.066*i/125,.044*Math.cos(a)];
  });
  cable(p,screw,.006,0xc6d7d6,.72,130);
  collar(p,.046,.093,brass,.005);
  const globe=lathe(p,led?[[.083,.207],[.099,.232],[.102,.269],[.096,.301],[.084,.324],
    [.068,.342],[.048,.355],[.024,.363],[0,.366]]:
    [[.047,.09],[.051,.123],[.057,.155],[.078,.188],[.099,.219],[.108,.25],
     [.107,.275],[.098,.305],[.08,.33],[.057,.349],[.027,.36],[0,.363]],led?0xeaf4ed:0xffdfbc,.04);
  globe.name=id+'Globe';
  let filament;
  if(led){
    lathe(p,[[.045,.091],[.054,.099],[.069,.157],[.089,.197],[.089,.211],[0,.211]],cream,.04);
    collar(p,.087,.205,0xc8c8be,.004);
    collar(p,.059,.124,0xc6ccc3,.002);
    lettering(bench,p,0,.162,.074,.091,.039,id==='LED'?'9 W':'20 W',-.26);
  }else{
    glass(globe,.19);
    glass(cylinder(p,0,.149,0,.023,.111,cream),.46);
    for(const side of [-1,1]){
      cable(p,[[.01*side,.09,0],[.01*side,.19,0],[.041*side,.224,0],[.048*side,.272,0]],.0026,graphite,.47);
      cable(p,[[0,.193,0],[0,.231,-.007],[.018*side,.257,0]],.00125,steel);
    }
    filament=cable(p,seq(141,i=>{
      const a=2*pi*i/7,u=i/140;
      return [(u-.5)*.096,.273-.016*Math.sin(pi*u)+.0042*Math.sin(a),.0042*Math.cos(a)];
    }),.00165,0x6a4630,.36,175);
  }
  const glow=new T.PointLight(0xffdca0,0,1.2,2);
  glow.position.set(0,.267,0);p.add(glow);
  return value=>{
    const strength=value===true?1:Number(value)||0;
    glow.intensity=strength*.34;
    globe.material.emissive.setHex(0xffe5a2);globe.material.emissiveIntensity=strength*(led?1.8:2.7);
    if(filament){
      filament.material.emissive.setHex(0xff8a12);filament.material.emissiveIntensity=strength*7;
      globe.material.opacity=.19+strength*.23;
    }
  };
}
function socket(parent,x,z) {
  const base=group(parent,x,.079,z);
  lathe(base,[[0,0],[.177,0],[.181,.018],[.174,.044],[.12,.057],[.093,.069],
    [.086,.11],[.082,.14],[.055,.14],[.055,.059],[0,.059]],cream,.10);
  collar(base,.173,.024,steel);
  collar(base,.078,.139,0xaaa291);
  cylinder(base,0,.090,0,.048,.008,graphite);
  cylinder(base,0,.101,0,.024,.012,brass);
  for(let i=0;i<3;i++)collar(base,.053,.098+i*.016,brass,.003);
  for(const s of [-1,1]){
    cylinder(base,s*.136,.054,0,.016,.009,steel);
    block(base,s*.136,.059,0,.023,.002,.005,ink);
  }
}
function lamps({bench,root,node,action}){
  const ids=['LED','Filament'];
  const emit=ids.map(id=>bulb(bench,node(id),id));
  const power=push(bench,root,0,-.24,'Switch','전원',0xc44028);
  action(power.button,'Switch');
  const displays=[-.65,.65].map((x,i)=>{
    socket(root,x,-.24);
    soft(root,x,.133,.064,.435,.11,.172,0x335564);
    cable(root,[[0,.089,-.293],[x*.46,.096,-.401],[x,.091,-.392]],.009,graphite);
    const update=lcd(bench,root,x,.218,.105,.395,.096,-1.02);
    lettering(bench,root,x,.086,.267,.53,.083,(i?'오른쪽':'왼쪽')+' · 전력 / 누적량',top,'#edfaff','#173848');
    return update;
  });
  return ({trial:t,tools,connected})=>{
    power.set(t.power);
    ids.forEach((id,k)=>emit[k](t.power&&connected(k)));
    displays.forEach((write,i)=>{
      const k=ids.findIndex(id=>tools[id].slot===i);
      if(k<0)return write('—');
      const tool=tools[ids[k]], reading=lighting(!k,t.lampTime?.[k]??0);
      write(tool.turns<threadTurns?tool.turns.toFixed(2)+' / 2':
        (t.power?reading.watts:0)+'W 누적 '+reading.wh.toFixed(1)+'Wh');
    });
  };
}
function dayLighting(bench) {
  const lights=bench.scene.children.filter(c=>c.isLight).map(c=>[c,c.intensity,c.color.clone()]);
  const oldBg=bench.scene.background,nightBg=new T.Color(0x203348);
  let prev;
  return night=>{
    if(night===prev)return;
    prev=night;
    for(const [light,power,color] of lights) {
      light.intensity=power*(night?(light.isHemisphereLight?.52:.15):1);
      light.color.copy(color);
      if(night)light.color.lerp(nightBg,.52);
    }
    bench.scene.background=night?nightBg:oldBg;
  };
}
function redPlug(bench,parent) {
  clear(bench,parent);
  for(const s of [-1,1])cylinder(parent,s*.032,.024,0,.010,.048,brass,.75);
  cylinder(parent,0,.049,0,.071,.017,graphite);
  cylinder(parent,0,.107,0,.074,.111,0xcd3b23,.08);
  for(let j=0;j<4;j++)collar(parent,.074,.071+.022*j,0xe55334,.005);
  cylinder(parent,0,.167,0,.047,.024,graphite);
  for(let i=0;i<4;i++)cylinder(parent,0,.184+i*.011,0,.034-.004*i,.008,0x414751);
}
function powerPlant(bench,root,fuelHeap){
  const base=group(root,-.76,.079,-.415,'ThermalStation');
  soft(base,0,.06,0,.674,.12,.42,0x708790);
  soft(base,-.084,.215,-.048,.394,.219,.29,0xadaba3);
  const stack=group(base,-.159,.31,-.092);
  lathe(stack,[[.061,0],[.041,.368],[.033,.368],[.033,.344],[0,.344]],0x7c8793);
  for(const i of [0,1,2])cylinder(stack,0,.187+i*.067,0,.053-i*.0036,.031,0xbc5438);
  copies(base,new T.BoxGeometry(.016,.13,.018),seq(13,i=>[-.24+i*.026,.226,.105,i%3===0?steel:ink]));
  for(const d of [0,.042,.084]){
    cable(base,[[.048,.326,-.06+d],[.16,.374,-.06+d],[.222,.339,-.06+d],[.222,.234,-.06+d]],.012,0xad7340,.45);
  }
  const unit=cylinder(base,.222,.197,-.019,.084,.217,0x28685d);
  unit.rotation.x=pi/2;
  for(let i=0;i<5;i++)cylinder(base,.222,.197,-.103+i*.03,.088,.007,steel).rotation.x=pi/2;
  // Mount the mass indicator to the left of the feed line. Its whole
  // display stays on the far side of the loaded plug in both camera views.
  const meter=group(base,-.368,0,.195);
  soft(meter,0,.107,0,.453,.21,.146,0x2b4653);
  soft(meter,0,.183,.029,.444,.092,.128,ink);
  const indicator=lcd(bench,meter,0,.212,.093,.377,.107,-.57);
  block(meter,0,.111,.079,.394,.037,.027,graphite);
  const gauge=block(meter,0,.111,.094,.39,.024,.008,0xf3bb51);
  lettering(bench,meter,0,.05,.075,.31,.069,'남은 연료',-.02,'#dfecf8');
  gauge.name='FuelGauge';
  const coal=group(base,-.024,.319,-.039);
  if(fuelHeap)coal.add(fuelHeap);
  else copies(coal,new T.DodecahedronGeometry(.021),seq(24,i=>[
    .035*(i%5-2),.017+.01*Math.cos(i*1.7),.032*(Math.floor(i/5)-2),
    [0x383c43,0x283036,0x161b1e][i%3],1.21,1.1,.93,i,2*i,i*.4]));
  return mg=>{
    indicator((mg/1000).toFixed(3)+' g');
    gauge.scale.x=mg/40000;gauge.position.x=-.195*(1-gauge.scale.x);
    coal.scale.y=mg/40000;coal.visible=mg>0;
  };
}
async function stocks({bench,root,node,action}){
  const plug=node('Plug');
  redPlug(bench,plug);
  const fuel=powerPlant(bench,root,await exhibitMesh(bench,'coal-heap')), lighting=dayLighting(bench);
  panel(bench,clear(bench,node('Source')));
  const load=node('Load');load.position.z=-.417;
  const emit=bulb(bench,load,'Load');
  load.position.y=.129;
  cylinder(root,0,.109,load.position.z,.145,.062,graphite);
  collar(root,.116,.139,steel);
  const lever=dial(bench,root,.36,.08,.045,'부하');
  action(lever.knob,'Dial');
  const display=lcd(bench,root,-.335,.166,.067,.309,.095,-.99);
  soft(root,-.335,.111,.038,.355,.059,.188,ink);
  for(const x of [-.76,.76]){
    const g=group(root,x,.079,.01);
    soft(g,0,.021,0,.281,.046,.233,0x1f5062);
    cylinder(g,0,.053,0,.103,.029,steel);
    cylinder(g,0,.068,0,.083,.012,graphite);
    for(const s of [-1,1])cylinder(g,s*.032,.075,0,.014,.003,0x090c11);
    cable(root,[[x,.095,-.074],[x+.063,.086,-.135],[x,.089,-.32]],.008,graphite);
    lettering(bench,root,x,.084,.238,.418,.103,x<0?'화석연료':'태양광',top,'#ffffff','#173848');
  }
  // Supply lead follows a curved strain relief instead of stretching a
  // straight stick through the table. Rebuild the tube only when it moves.
  let lead;
  const before=new T.Vector3(0,0,0);
  return ({trial:t,watts,setting})=>{
    lighting(t.night);fuel(t.mg);emit(watts/20);
    lever.set((setting-5)/15);
    display(setting+' W');
    const p=plug.position;
    if(before.distanceToSquared(p)<1e-10)return;
    before.copy(p);
    const a=Math.sign(p.x)||1,h=Math.min(.25,Math.abs(p.x)*.45+.1);
    const curve=new T.CatmullRomCurve3([
      new T.Vector3(0,.158,-.342),
      new T.Vector3(-.099*a,.154,-.194),
      new T.Vector3(p.x*.34,.207+p.y*.28,.002),
      new T.Vector3(p.x*.75-a*.08,p.y+.213+h,p.z-.114),
      new T.Vector3(p.x,p.y+.331,p.z-.024),
      new T.Vector3(p.x,p.y+.218,p.z)
    ]);
    const geo=new T.TubeGeometry(curve,38,.012,9,false);
    if(!lead)lead=fit(root,geo,0x262e37);
    else {lead.geometry.dispose();lead.geometry=geo;}
  };
}
function blades(p){
  // Chord and twist change continuously along the blade span. A thin
  // elliptical section shows its leading edge even from the side.
  const vertices=[],faces=[],colors=[];
  const n=19;
  for(let i=0;i<=n;i++)for(let j=0;j<12;j++){
    const s=i/n,a=j*pi/6,t=.57*(1-s)+.11;
    const chord=.023*Math.min(1,.47+s*3)*(1-.69*s*s),b=Math.cos(a)*chord,c=Math.sin(a)*.004;
    vertices.push(.025+s*.155,.012*s*s+b*Math.cos(t)-c*Math.sin(t),b*Math.sin(t)+c*Math.cos(t));
    const color=new T.Color(i>=n-1?0xe96b2b:0xf5f6e7);
    colors.push(color.r,color.g,color.b);
    if(i<n){
      const f=i*12+j,g=i*12+(j+1)%12;
      faces.push(f,g,f+12,g,g+12,f+12);
    }
  }
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geom.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geom.setIndex(faces);geom.computeVertexNormals();
  for(let i=0;i<3;i++){
    const wing=fit(p,geom,0xffffff,0,0,0,.07);
    wing.rotation.z=i*2*pi/3;wing.material.vertexColors=true;wing.material.side=T.DoubleSide;
  }
}
function turbine(bench,p) {
  clear(bench,p);
  cylinder(p,0,0,0,.092,.028,steel);
  collar(p,.076,.014,graphite);
  fit(p,new T.CylinderGeometry(.014,.025,.366,28),cream,0,.196,0,.28);
  soft(p,0,.38,-.012,.066,.067,.14,cream,.018,.16);
  const rotor=group(p,0,.38,.073,'Rotor');
  cylinder(rotor,0,0,-.016,.02,.046,steel).rotation.x=pi/2;
  blades(rotor);
  fit(rotor,new T.SphereGeometry(.035,24,14),0xf1f4ed,0,0,.008).scale.z=1.35;
  cable(p,[[0,.375,-.081],[0,.375,-.125],[0,.375,-.171]],.004,graphite);
  soft(p,0,.39,-.163,.009,.073,.063,0xe07a3d,.004);
  for(let i=0;i<3;i++)collar(p,.024-i*.002,.057+.064*i,0x4f7c91,.002);
  return rotor;
}
async function diorama(bench,root,node,i,shade) {
  const site=node('Detail'+[1,2,7][i]);
  const tile=group(root,site.position.x,site.position.y+site.scale.y/2,-.24);
  const scale=i===2?.86:1;
  const terrain=block(tile,0,-.001,0,.828,.003,.537,0xffffff,0);
  const tex=['grass_path_2','coast_sand_rocks_02','forest_ground_04'][i];
  const map=await new T.TextureLoader().loadAsync('/art/field/'+tex+'.webp').catch(()=>null);
  if(map){
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=6;bench.ownedTex.push(map);
    terrain.material.map=map;terrain.material.bumpMap=map;terrain.material.bumpScale=.0013;
  }else terrain.material.color.setHex([0x99ab63,0xb69e7b,0x596e35][i]);
  soft(tile,0,-.033,0,.836,.056,.547,i===1?0x95876d:0x78916a,.01);
  if(i===1){
    const surf=soft(tile,0,-.205,-.335,.86,.028,.234,0x327995,.012);
    surf.material.roughness=.23;
    const rocks=seq(18,j=>[(j%9-4)*.09,-.141+Math.sin(j)*.03,-.285-.083*Math.floor(j/9),
      [0x5e5a50,0xb1a490,0x897666][j%3],1.3,1.45+.59*Math.cos(j),1.27,0,j,j*.14]);
    copies(tile,new T.DodecahedronGeometry(.054),rocks,0);
  }
  const lane=seq(2,k=>[k?.203:-.203,.001,0,0xf6e6a6]);
  copies(tile,new T.TorusGeometry(.123,.005,6,42),lane.map(v=>[...v,1,1,1,pi/2]));
  lettering(bench,tile,0,.009,.22,.453,.085,['남향 평지','해안 언덕','그늘 계곡'][i],top,'#f6ffff','#234756');
  if(i!==1){
    const leaves=[],trees=[];
    for(const x of (i===2?[-.34,-.27,.07,.327]:[-.34,.343])){
      const h=scale*(i===2?.23:.071)*(1+Math.cos(x*20)*.16);
      if(shade){
        const tree=shade.clone();
        tree.position.set(x,.001,-.229);
        tree.rotation.y=x*19;
        tree.scale.set(2.36*h,3.32*h,2.2*h);
        tile.add(tree);
        continue;
      }
      trees.push([x,h*.43,-.229,0x69402b,h*.068,h,h*.068]);
      for(let j=0;j<24;j++){
        const a=j*2.4,r=.24*h*Math.sqrt(j/24);
        leaves.push([x+r*Math.sin(a),h*(1.39-j/26),-.227+r*.7*Math.cos(a),[0x427248,0x6b932d,0x28543a,0x8ba945][j%4],
          h*.221,h*.259,h*.189,a*.46,0,a]);
      }
    }
    if(shade)return;
    copies(tile,new T.CylinderGeometry(.62,1,1,9),trees,0);
    copies(tile,new T.IcosahedronGeometry(1),leaves,0);
  }
}
async function sites({bench,root,node,action}){
  const sky=dayLighting(bench);
  const solar=clear(bench,node('Solar'));
  panel(bench,solar);
  const wheel=turbine(bench,node('Wind'));
  const shade=await exhibitMesh(bench,'zelkova');
  await Promise.all(seq(3,i=>diorama(bench,root,node,i,shade)));
  const instrument=dial(bench,root,0,.08,.398,'풍속 보정');
  action(instrument.knob,'Dial');
  const displays=[-1.19,1.19].map((x,i)=>{
    const block=group(root,x,.083,.445);
    soft(block,0,.067,0,.418,.132,.284,0x374957);
    lettering(bench,block,0,.139,-.079,.32,.073,i?'풍력':'태양광',top,'#ffffff');
    return lcd(bench,block,0,.162,.059,.368,.103,-1.09);
  });
  return ({trial:t,setting,readings})=>{
    sky(t.night);
    solar.rotation.y=t.yaw*pi/180;
    wheel.rotation.z=t.phase;
    instrument.set((setting+9)/35);
    displays.forEach((write,i)=>{
      const r=readings[i];
      if(!r)return write('— W');
      if(i && r.input>=rotor.stop)return write('STOP');
      write(r.watts.toFixed(1)+' W');
    });
  };
}
function kraft(bench) {
  const map=texture(bench,512,512,g=>{
    g.fillStyle='#d4a572';g.fillRect(0,0,512,512);
    let seed=546;
    const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
    for(let i=0;i<27000;i++){
      g.fillStyle=['#723d1644','#f9f59766','#4e2b1733'][i%3];
      g.fillRect(rand()*512,rand()*512,rand()*5+.5,rand()*1.8+.3);
    }
  });
  return o=>{
    o.material.map=map;o.material.bumpMap=map;o.material.bumpScale=.001;
    o.material.roughness=.89;return o;
  };
}
function boxKit(bench,p,kraftPaper,i){
  const box=group(p,.635-.26*(i%5),.32+.194*Math.floor(i/5),-.24,'Box'+i);
  kraftPaper(soft(box,0,0,0,.246,.19,.213,0xffffff,.005,.03));
  const tape=block(box,0,.003,0,.053,.19,.216,0xc78741);
  const seal=block(box,0,.099,0,.053,.003,.216,0xe3ae59);
  block(box,0,.101,0,.003,.001,.205,0xb37942);
  decal(bench,box,.071,.021,.107,.082,.067,(g,w,h)=>{
    g.fillStyle='#f8f2e8';g.fillRect(0,0,w,h);
    g.fillStyle='#282924';g.font='bold 56px sans-serif';
    g.fillText('№ '+(i+1),26,57);
    for(let x=37;x<465;x+=11)g.fillRect(x,96,3+(x*7%9),104);
    g.fillRect(30,252,274,11);g.fillRect(30,288,391,9);
  },0,512,361);
  const marker=lettering(bench,box,-.078,.01,.107,.06,.069,'↻',0,'#1a5b3c');
  box.visible=false;
  return {box,animate(kind,f){
    box.visible=!!kind;
    if(!kind)return;
    const old=kind==='Used';
    tape.material.color.setHex(old?0x219469:0xb5753b);seal.material.color.copy(tape.material.color);
    marker.visible=old;
    box.position.x=-.479+(.635-.26*(i%5)+.479)*Math.min(1,f);
    box.position.y=.32+.194*Math.floor(i/5);
  }};
}
function bins(bench,p,old,paper){
  clear(bench,p);
  const c=old?0x14785e:0xa76027;
  soft(p,0,.014,0,.355,.026,.293,c);
  for(const s of [-1,1]){
    soft(p,0,.086,.142*s,.36,.167,.019,c);
    soft(p,.173*s,.086,0,.019,.167,.285,c);
    soft(p,0,.166,.146*s,.375,.019,.03,cream);
    soft(p,.177*s,.166,0,.031,.019,.31,cream);
    soft(p,.183*s,.124,0,.012,.052,.145,graphite);
  }
  const stock=old?seq(6,i=>{
    const a=group(p,(i-2.5)*.05,.169,0);
    paper(soft(a,0,0,0,.044,.28,.212,0xffffff,.004,.02));
    block(a,0,0,0,.045,.284,.039,0x497f54);
    block(a,0,.141,0,.004,.001,.211,0x715139);
    return a;
  }):seq(20,i=>{
    const stick=paper(soft(p,(i%5-2)*.059,.166+.02*Math.cos(i),-.09+.06*Math.floor(i/5),.054,.272,.056,0xf4cf97,.002,.02));
    return stick;
  });
  lettering(bench,p,0,.089,.152,.292,.091,old?'재사용':'목재',0,'#ffffff');
  return n=>stock.forEach((s,i)=>{s.visible=i<n;});
}
function packaging({bench,root,node,action}){
  const paper=kraft(bench),intake=node('Intake');
  clear(bench,intake);
  soft(intake,0,.067,0,.418,.144,.372,0x657b81);
  soft(intake,0,.161,0,.476,.08,.426,ink);
  soft(intake,0,.205,0,.48,.035,.431,steel);
  lettering(bench,intake,0,.227,0,.368,.132,'투입대',top,'#fff9ec','#255661');
  const gauge=lcd(bench,intake,0,.099,.207,.306,.087,-.47);
  const count=bins(bench,node('Used'),true,paper);
  const wood=bins(bench,node('Timber'),false,paper);
  const boxes=seq(10,i=>boxKit(bench,root,paper,i));
  const bed=group(root,0,.079,-.24);
  soft(root,1.117,.144,-.232,.659,.13,.53,ink,.016);
  soft(bed,0,.049,0,2.46,.093,.49,ink);
  const shafts=seq(19,i=>[-1.154+.106*i,.105,0,steel,1,1,1,pi/2]);
  copies(bed,new T.CylinderGeometry(.041,.041,.438,20),shafts,.61,.29);
  for(const side of [-1,1]){
    soft(bed,-.159,.083,.233*side,2.157,.113,.038,steel,.007,.56);
    copies(bed,new T.CylinderGeometry(.012,.012,.023,8),shafts.map(([x,y])=>[x,y,.249*side,graphite,1,1,1,pi/2]));
  }
  block(root,-.083,.117,.015,1.04,.063,.017,graphite);
  const bar=block(root,-.083,.117,.025,1,.042,.004,0xf2ba56);
  bar.name='WoodGauge';
  // The controls sit on the end cap, above the conveyor rollers.
  soft(root,1.117,.244,-.232,.676,.106,.565,0x304e5c,.024);
  const motor=push(bench,root,.953,-.299,'FeedPower','연속',0xd35b33,.297);
  const step=push(bench,root,1.278,-.299,'FeedOnce','한 상자',0xf0b344,.297);
  action(motor.button,'FeedPower');action(step.button,'FeedOnce');
  lettering(bench,root,0,.084,.209,.582,.086,'목재 잔량',top,'#ffffff','#15384b');
  return ({trial:t})=>{
    wood(20-2*t.made);count(6-t.old);
    bar.scale.x=(10-t.made)/10;bar.position.x=-.583+bar.scale.x*.5;
    boxes.forEach((item,i)=>item.animate(t.kinds[i],i===t.kinds.length-1?t.transit:1));
    motor.set(t.auto);step.set(t.transit<1);
    gauge(t.kinds.length+' / 10');
  };
}
export async function assembleResourceKit(bench,root,node,q,ids,action){
  finishTray(bench,node('Tray'),root);
  const keep=q==='renewable-site'?[1,2,7]:[];
  // Preserve the authored roots, anchors and terrain positions, replacing
  // placeholder forms with apparatus built in local model coordinates.
  for(const mesh of root.children.slice()){
    if(/^Detail\d+$/.test(mesh.name)&&!keep.includes(Number(mesh.name.slice(6))) ||
       /^(WoodGauge|FuelGauge|Box\d+)$/.test(mesh.name))retire(bench,mesh);
  }
  const build={'resource-stocks':stocks,'renewable-site':sites,reuse:packaging,'efficient-home':lamps}[q];
  const render=await build({bench,root,node,action});
  for(const id of ids)action(node(id),id);
  return render;
}
