import * as T from 'three';
import {ink,steel,cream,orange,graphite,block,soft,cylinder,group,glass,
  fit,lettering,lcd,decal,cable} from './precisionParts.js';
import {circuit,samples,cells,magnet,meter,lamps,upper} from '../physics/electricalReadings.js';
import {toolLabels} from '../physics/g6Term2BUnit3d.js';
import {syncMeshFromBody} from './labPhysicsBench3d.js';
import {top,brass,copper,red,blue,sea,rim,screw,winding,deck,shadow,label,bulb,cell,jaw,
  lead,dial,ammeter,ironPiece,compass} from './g6ElectricalModels.js';

const pi=Math.PI;
function posts(bench,p,x,z,station,title){
  const b=group(p,x,0,z,station);
  shadow(bench,p,.402,.24)(x,z);
  if(!x)cylinder(b,0,.114,0,.23,.072,0x1b3942);
  else soft(b,0,.103,0,.532,.049,.217,0x1b3942,.017);
  for(const sign of [-1,1]){
    const pad=soft(b,sign*.21,.143,0,.06,.10,.16,brass,.005,.48);
    pad.name=station+(sign<0?'Left':'Right');
    block(b,sign*.21,.192,0,.045,.003,.118,0xd99836,.5);
    if(x)lettering(bench,b,sign*.316,.084,0,.072,.098,sign<0?'+':'−',top,'#ffe1a2');
  }
  label(bench,p,x,z+(x?.18:.30),.515,title);
}
function sample(bench,obj,id){
  if(id==='Cell'){cell(bench,obj,true);return;}
  if(id==='Bridge'){
    soft(obj,0,.032,0,.46,.064,.145,brass,.012,.53);
    soft(obj,0,.059,0,.284,.061,.15,red);
    for(const s of [-1,1])screw(obj,s*.197,.072,0,.024);
    lettering(bench,obj,0,.092,0,.241,.062,'도선',top,'#ffffff');
    return;
  }
  const c=id==='Copper'?0xe29155:id==='Graphite'?0x43474e:0x8dc7e4;
  const piece=soft(obj,0,.045,0,.46,.09,.15,c,.006,id==='Copper'?.49:.07);
  if(id==='Plastic')glass(piece,.76);
  piece.material.roughness=id==='Graphite'?.81:.29;
  const tone=id==='Graphite'?'#efebd7':'#192837';
  lettering(bench,obj,0,.091,0,.268,.085,toolLabels[id],top,tone);
  lettering(bench,obj,0,.046,.076,.243,.063,id==='Copper'?'Cu · 1 Ω':id==='Graphite'?'C · 17 Ω':'PMMA',0,tone);
}
function currentBench(bench,root,q,parts,tool){
  const fixed=group(root,-.85,.078,-.47,'Primary');
  cell(bench,fixed,false);shadow(bench,root,.393,.204)(-.85,-.47);
  const glow=bulb(bench,root,.65,-.47);
  const dialBase=group(root,0,0,0);
  const scale=dial(bench,dialBase,-.245,.224,-.67,'Load','Ω');
  cylinder(dialBase,-.245,.119,-.67,.148,.079,ink);
  parts.push(scale.knob);
  const gauge=ammeter(bench,root);
  const lcdValue=lcd(bench,root,.992,.239,-.843,.363,.117,-.75);
  soft(root,.992,.117,-.868,.401,.076,.163,graphite);
  block(root,.992,.175,-.875,.287,.083,.041,steel);
  label(bench,root,.992,-.675,.414,'전류계');
  label(bench,root,-.245,-.379,.462,'가변 저항');
  const path=(pts,c=graphite,r=.016)=>cable(root,pts,r,c);
  if(q===circuit)path([[-.597,.323,-.47],[-.574,.372,-.619],[-.499,.188,-.787],[-.366,.185,-.718]]);
  else path([[-1.103,.323,-.47],[-1.221,.244,-.737],[-.687,.106,-.915],[-.366,.185,-.718]],red);
  path([[-.149,.169,-.76],[-.079,.15,-.85],[.029,.204,-.79]]);
  const wires=[];
  if(q===circuit){
    for(const [i,id] of ['Red','Black'].entries()){
      jaw(tool[id],i?graphite:red);
      const wire=lead(root,i?[.32,.2,-.75]:[-1.103,.332,-.47],i?graphite:red,i?1:-1);
      wires.push(()=>{
        const {x,y,z}=tool[id].position;
        wire(x,y+.046,z+.181);
      });
      const x=i?.98:.32,y=i?.15:.27;
      const pad=group(root,x,y,-.15,'Station'+i);
      shadow(bench,root,.182)(x,-.15);
      cylinder(pad,0,-(y-.08)/2-.01,0,.084,y-.10,graphite);
      cylinder(pad,0,-.015,0,.13,.03,brass,.46);
      rim(pad,0,-.003,0,.126,.005,copper);
      cylinder(pad,0,.0004,0,.091,.0008,0xc48c43,.45);
      screw(pad,0,.0002,0,.022);
      path([[x,y-.025,-.20],[x,.18,-.32],[i?.753:.546,i?.151:.237,-.452]],copper,.013);
      label(bench,root,x,.304,.411,i?'아래 단자':'옆 단자');
      label(bench,root,i?.32:-.48,.866,.458,i?'검정 집게':'빨간 집게');
    }
  }else{
    path([[.337,.178,-.692],[.454,.115,-.756],[.655,.151,-.594]]);
    path([[.669,.196,-.365],[.529,.132,-.134],[.244,.119,0]],red);
    path([[-.597,.331,-.47],[-.502,.156,-.24],[-.432,.108,-.093],[-.24,.117,0]]);
    posts(bench,root,0,0,'Station0',q===cells?'직렬 접점':'시험 접점');
    if(q===cells){
      posts(bench,root,-.85,.32,'Parallel','병렬 접점');
      path([[-1.103,.323,-.47],[-1.164,.186,-.291],[-1.075,.102,.003],[-1.06,.129,.302]],red);
      path([[-.597,.331,-.47],[-.521,.142,-.325],[-.581,.113,-.024],[-.64,.126,.287]]);
    }
    for(const id in tool)sample(bench,tool[id],id);
  }
  return a=>{
    scale.update(a.load/upper);gauge(a.current);glow(a.lampPower/.5);
    lcdValue(a.current>.2?'OL':(1000*a.current).toFixed(1)+' mA');
    for(const update of wires)update();
  };
}

function toggle(bench,p,x,y,z,id,left,right,c){
  const mount=group(p,x,y,z);
  soft(mount,0,0,0,.176,.042,.142,graphite,.011);
  const switcher=group(mount,0,.025,0,id);
  soft(switcher,0,0,0,.145,.046,.117,c,.012);
  for(const s of [-1,1])lettering(bench,switcher,s*.034,.024,0,.059,.071,s<0?left:right,top,'#ffffff');
  return switcher;
}
function coilBench(bench,root,parts,tool){
  soft(root,0,.112,-.61,.471,.069,.424,graphite,.02);
  cylinder(root,0,.48,-.61,.052,.76,steel,.55);
  cylinder(root,0,.81,-.61,.081,.131,graphite);
  block(root,0,.84,-.391,.116,.072,.56,steel,.56);
  screw(root,0,.882,-.61,.037);
  cylinder(root,0,.59,-.17,.068,.44,steel,.55).name='SoftIronCore';
  cylinder(root,0,.659,-.17,.121,.303,ink,.19);
  for(const y of [.504,.8])cylinder(root,0,y,-.17,.148,.018,0x93372e,.24);
  const turns=[30,60].map(n=>{
    const spool=winding(root,n);spool.name='Windings'+n;return spool;
  });
  const supply=group(root,-.892,.078,-.587,'Supply');
  soft(supply,0,.098,0,.67,.196,.47,0x1a303a,.023);
  soft(supply,0,.199,0,.639,.014,.438,blue);
  shadow(bench,root,.508,.362)(-.892,-.587);
  const knob=dial(bench,supply,-.136,.218,0,'Drive','%');
  const power=toggle(bench,supply,.184,.219,.094,'Switch','I','O',red);
  const reverse=toggle(bench,supply,.184,.219,-.098,'Reverse','+','−',sea);
  const change=toggle(bench,root,.23,.131,-.58,'Turns','30','60',0x934e26);
  parts.push(knob.knob,power,reverse,change);
  label(bench,root,-.688,-.299,.314,'전원');
  label(bench,root,-.704,-.898,.323,'극 전환');
  label(bench,root,.338,-.407,.334,'감은 수');
  const display=lcd(bench,root,.591,.378,-.525,.455,.141,-.729);
  block(root,.591,.207,-.577,.163,.259,.046,steel);
  soft(root,.591,.103,-.55,.411,.045,.222,ink);
  label(bench,root,.631,-.269,.471,'전류 · 감은 수');
  for(const s of [-1,1]){
    const c=s<0?red:graphite;
    cylinder(supply,s*.208,.119,-.25,.036,.09,c).rotation.x=top;
    cable(root,[[-.892+s*.208,.197,-.864],[-.81+s*.26,.27,-.985],[-.393+s*.073,.461,-.672],
      [-.313,.635+s*.102,-.379],[.126,.65+s*.133,-.17]],.016,c);
  }
  const pointer=compass(bench,root);
  Object.values(tool).forEach(ironPiece);
  label(bench,root,-.354,.759,.537,'나침반');
  label(bench,root,.594,.61,.637,'철 12 · 16 · 22 g');
  for(const [i,x] of [-.16,0,.36].entries()){
    rim(root,x,.081,.025+i*.035,.074,.003,brass);
  }
  return a=>{
    power.rotation.z=a.power?.227:-.227;
    reverse.rotation.z=.227*a.polarity;
    change.rotation.z=a.turns===30?.227:-.227;
    turns[0].visible=a.turns===30;turns[1].visible=a.turns===60;
    pointer(a.compassAngle);knob.update(a.drive);
    display((a.power?Math.round(100*a.drive):0)+'% · '+a.turns+'회');
  };
}

function powerBench(bench,p,tool){
  const leds=[bulb(bench,p,-.86,-.525,true,true),bulb(bench,p,0,-.525,true,false)];
  const tv=group(p,.86,0,-.53,'Television');
  soft(tv,0,.349,0,.661,.434,.083,graphite,.015);
  soft(tv,0,.354,.042,.623,.381,.009,0x151921,.005);
  block(tv,0,.122,0,.108,.101,.077,steel);
  soft(tv,0,.09,0,.416,.025,.243,ink);
  const lamp=cylinder(tv,.272,.151,.046,.009,.013,red);
  lamp.rotation.x=top;
  lamp.material.emissive.setHex(0xff2506);
  lamp.material.color.setHex(0x591123);
  for(const [i,x] of [-.86,0,.86].entries()){
    const station=group(p,x,.12,.02,'Station'+i);
    cylinder(station,0,-.023,0,.156,.039,ink);
    for(const sign of [-1,1]){
      const half=fit(station,new T.CylinderGeometry(.145,.145,.026,32,1,false,sign<0?pi:0,pi),brass,.004*sign,-.013,0,.42);
      half.name=i+'Contact'+sign;
      cable(p,[[x+.08*sign,.117,-.051],[x+.086*sign,.103,-.293],[x+.054*sign,.131,-.508]],.012,sign<0?red:graphite);
    }
    label(bench,p,x,-.223,.48,['LED','백열전구','TV 대기'][i]);
  }
  const plug=tool.Plug;
  soft(plug,.01,0,0,.128,.08,.106,0xe0e4e6,.018);
  for(const s of [-1,1]){
    cylinder(plug,-.067,0,s*.027,.009,.05,brass).rotation.z=top;
    block(plug,.021,.04,s*.024,.044,.002,.009,steel);
  }
  cylinder(plug,.081,0,0,.021,.033,ink).rotation.z=top;
  const socket=group(p,1.116,.12,-.32,'Socket');
  soft(socket,-.024,.005,0,.099,.093,.146,cream,.011);
  for(const s of [-1,1])cylinder(socket,.027,0,s*.027,.013,.006,graphite).rotation.z=top;
  label(bench,p,1.212,-.148,.254,'전원');
  const cord=lead(p,[1.18,.236,-.55],graphite,1);
  const m=tool.Meter;
  soft(m,0,.116,0,.16,.207,.085,ink,.02);
  soft(m,0,.112,.031,.141,.179,.043,0xdb9b30,.01);
  soft(m,0,.188,0,.158,.066,.095,ink,.016);
  for(const s of [-1,1]){
    block(m,s*.047,.041,-.068,.025,.026,.085,steel,.54);
    cylinder(m,s*.047,.025,-.11,.015,.05,brass);
    const key=cylinder(m,s*.032,.057,.056,.014,.009,s<0?red:graphite);
    key.rotation.x=top;
  }
  const screen=lcd(bench,m,0,.158,.067,.124,.062,-.488);
  lettering(bench,m,0,.099,.054,.104,.037,'W / Wh');
  label(bench,p,0,.82,.483,'전력계');
  return a=>{
    const {x,y,z}=plug.position;
    cord(x+.093,y,z);
    lamp.material.emissiveIntensity=a.plugged?1.8:0;
    for(const glow of leds)glow(lamps[a.index].lumens/1600);
    screen(a.slot<0?'– –':a.watts+' W');
  };
}

export function circuitKit(bench,q,lab){
  const root=group(bench.scene,0,0,0,'ElectricityStation'),parts=[];
  deck(bench,root);
  const tool={},shadows={};
  for(const id in lab.items){
    tool[id]=group(root,0,0,0,id);
    parts.push(tool[id]);
    const {marginX:x,marginZ:z}=lab.items[id];
    shadows[id]=shadow(bench,root,x*1.56+.023,z*1.52+.025);
  }
  const update=q===magnet?coilBench(bench,root,parts,tool):
    q===meter?powerBench(bench,root,tool):currentBench(bench,root,q,parts,tool);
  const landing=group(root,0,0,0,'Landing');
  const ring=rim(landing,0,0,0,.083,.009,0x6ffff4,.08);
  ring.material.emissive.setHex(0x18ada3);
  const cross=block(landing,0,0,0,.099,.003,.006,cream);
  cross.material.emissive.setHex(0x93c9d0);
  return {root,parts,tool,render(a){
    for(const [id,mesh] of Object.entries(tool)){
      syncMeshFromBody(mesh,lab.items[id].body);
      const {x,y,z}=mesh.position;
      shadows[id](x,z,y);
    }
    landing.visible=!!a.held;
    if(landing.visible){
      const {x,z}=tool[a.held].position;
      const tip=z-(q===circuit||a.held==='Meter'?.11:0);
      let h=.08;
      if(q===circuit&&Math.hypot(x-.32,tip+.15)<.178)h=.27;
      if(q===circuit&&Math.hypot(x-.98,tip+.15)<.178)h=.15;
      if(q===meter&&Math.abs(tip-.02)<.186&&Math.abs(x-.86*Math.round(x/.86))<.2)h=.12;
      if((q===samples||q===cells)&&((Math.abs(x)<.33&&Math.abs(z)<.16)||
        q===cells&&Math.abs(x+.85)<.27&&Math.abs(z-.32)<.13))h=.193;
      landing.position.set(x,h+.009,tip);
    }
    update(a);
  }};
}
