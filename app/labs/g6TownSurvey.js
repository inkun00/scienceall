import * as T from 'three';
import {group,fit,block,soft,cylinder,copies,glass,cable,lathe,lcd,decal,texture,lettering,
  collar,ink,steel,graphite,cream} from './precisionParts.js';
import {widths,zones,reportZ,blocks,materials} from '../physics/fieldEvidence.js';
import {makeKit} from './fieldLandscape.js';
import {drawPrint} from './g6Riverside.js';

const pi=Math.PI,flat=-pi/2,honey=0xf4a71d;
function pyrometer(bench,p){
  const body=group(p,0,0,0);
  // IR lens faces the ground. Rubber bumper, recessed trigger, lanyard,
  // three keypad caps, battery hatch and a live rear LCD.
  soft(body,.028,.125,0,.179,.176,.146,honey,.042);
  soft(body,.023,.108,0,.173,.102,.155,graphite,.027);
  cylinder(body,0,.044,0,.074,.054,honey,.08);
  cylinder(body,0,.013,0,.061,.024,graphite);
  cylinder(body,0,.005,0,.034,.01,0x142931);
  collar(body,.045,.008,0x929ca6,.0041);
  const handle=group(body,.093,.147,0);
  handle.rotation.z=-.183;
  soft(handle,.094,0,0,.239,.082,.094,honey,.022);
  soft(handle,.124,.032,0,.166,.024,.086,0xf6b32c,.012);
  soft(handle,.045,-.044,0,.063,.027,.077,0x343b42,.011);
  cylinder(handle,.174,.046,0,.009,.004,graphite);
  cable(handle,[[.208,.005,0],[.225,.003,.016],[.295,.005,-.009],[.268,.005,-.044],[.21,.005,-.014]],.0048,graphite);
  soft(body,.014,.197,0,.17,.05,.159,honey,.022);
  soft(body,.012,.221,0,.14,.018,.137,ink,.008);
  for(let i=-1;i<=1;i++){
    soft(body,.012+i*.041,.231,.044,.032,.011,.029,i?steel:0x6489ac,.004,.02);
    lettering(bench,body,.012+i*.041,.238,.044,.023,.017,['−','M','+'][i+1],flat,'#f8fbef');
  }
  lettering(bench,body,.024,.11,.0778,.123,.046,'IR    10 : 1',0,'#f9efce','#313e40');
  return lcd(bench,body,.011,.235,-.0195,.109,.052,flat);
}
function meadow(ctx){
  const {root,maps,material,bench}=ctx;
  const natural=makeKit(root,maps,671),{add,random,line}=natural;
  for(let i=0;i<3;i++){
    const x=widths[i],turf=i!==2;
    const floor=block(root,x,-.017,-.1825,.92,.034,1.141,turf?(i?0xbed185:0x5a7851):0x73848a,0);
    material(floor,turf?'grass':'rock',turf?.013:.004);
    if(i<2){
      for(let n=0;n<620;n++){
        const dx=x+random()*.911-.455,dz=random()*1.13-.747;
        const c=i?(n%3?0x78953b:0xadbc53):(n%3?0x456529:0x516438);
        add('leaf',c,dx,.011,dz,.006,.012+random()*.016,.004,random()*.59,n,n*.19);
      }
    }else{
      for(let k=0;k<3;k++)block(root,x+.34,.002,-.643+k*.399,.047,.005,.206,0xede4bf,.04);
      for(let j=0;j<80;j++){
        add('stone',j%3?0x948f83:0x424c4d,x+.455-random()*.91,0,random()*1.11-.747,.004,.0015,.004,0,j,.162);
      }
    }
    const seam=block(root,x,-.01,-.179,.954,.017,1.20,0xadab92,0);
    seam.name='Surface'+i;
    ctx.flag(x,-.912,.645,zones[i],i===2?'#414345':'#214c38',.043);
    const peg=group(root,x,.017,-.912,'Station'+i);
    soft(peg,0,.01,0,.682,.025,.137,0xe3dcc8,.008);
  }
  material(block(root,.96,-.02,-2.302,.92,.037,3,0x73848a,0),'rock');
  material(block(root,.96,-.027,1.519,.92,.037,2.27,0x73848a,0),'rock');
  for(let j=0;j<6;j++)block(root,1.30,-.006,.554+j*.415,.047,.005,.206,0xede4bf,.04);
  // Branches behind the working area leave an open view from above.
  const trunk=[-1.55,-.03,-1.063];
  line(trunk,[-1.61,1.485,-1.202],.104,0xc6a98a,'bark','limb');
  for(let k=0;k<9;k++){
    const a=k*2.413,b=[-1.54+Math.cos(a)*(.311+random()*.436),1.36+random()*.682,-1.592-Math.sin(a)*.405];
    line([-1.585,.661+random()*.567,-1.15],b,.033,0xb6a38f,'bark','limb');
    for(let j=0;j<49;j++)add('leaf',j%2?0x63853e:0x457139,b[0]+random()*.34-.17,b[1]+random()*.395,b[2]-random()*.32,.055,.085,.021,j,a,j*.84);
    const arc=a+.375,dx=.128*Math.cos(a),dz=.136*Math.sin(a);
    const knee=[-1.55+dx,.032+random()*.032,-1.063+dz];
    line([-1.551,.137+random()*.108,-1.068],knee,.046,0x968465,'bark','limb');
    line(knee,[-1.55+dx+.156*Math.cos(arc),-.031,-1.063+dz+.147*Math.sin(arc)],.028,0x968465,'bark','limb');
    const branch=[-1.698+random()*.284,.629+.421*random(),-1.37+random()*.52];
    line([-1.589,.565,-1.148],branch,.021,0xa89474,'bark','limb');
    for(let j=0;j<19;j++)add('leaf',j%3?0x59822d:0x779739,branch[0]+random()*.277-.149,
      branch[1]+random()*.242-.082,branch[2]+random()*.21-.109,.046,.071,.015,a,j,a*.41);
    for(let j=0;j<11;j++)add('leaf',j%2?0x547138:0x768738,knee[0]+random()*.25-.123,
      .017+random()*.018,knee[2]+random()*.154-.076,.014,.035,.006,j,a,j*.76);
  }
  const shade=decal(bench,root,-.966,.028,-.18,.92,1.142,(g,w,h)=>{
    for(let i=0;i<146;i++){
      g.fillStyle='#10201d1c';g.beginPath();g.arc(random()*w,random()*h,w*(.065+random()*.11),0,2*pi);g.fill();
    }
  },flat,512,580);
  shade.renderOrder=1;
  const tape=soft(root,0,.009,.962,.828,.015,.104,cream,.006);
  tape.name='SurveyTape';
  const ticks=[];
  for(let n=0;n<=40;n++)ticks.push([(n-20)*.02,.018,.936,ink,.0021,.002,n%5?.031:.052]);
  copies(root,new T.BoxGeometry(),ticks);
  for(let i=0;i<=4;i++)lettering(bench,root,(i-2)*.2,.0181,.989,.086,.035,String(i*10)+(i===4?' cm':''),flat);
  natural.finish(false);
}
export function village(ctx){
  const {root,bench,poses}=ctx;
  meadow(ctx);
  const device=poses.Thermometer;
  const read=pyrometer(bench,device);
  const support=group(root,0,0,0,'InfraredStand');
  cylinder(support,0,.023,0,.108,.041,graphite);
  cylinder(support,0,.051,0,.052,.038,steel);
  const pole=cylinder(support,0,0,0,.014,1,steel,.67);
  const grip=group(device,-.124,.131,-.117);
  soft(grip,0,0,0,.061,.057,.056,ink,.01);
  cylinder(grip,-.035,.004,0,.019,.03,graphite).rotation.z=pi/2;
  cylinder(grip,.045,0,.047,.012,.122,steel).quaternion.setFromUnitVectors(
    new T.Vector3(0,1,0),new T.Vector3(1,0,1).normalize());
  const ring=fit(root,new T.RingGeometry(.91,1,64),0xe14f1b);
  ring.rotation.x=flat;ring.name='MeasuringSpot';
  const spot=glass(fit(root,new T.CircleGeometry(1,48),0xffca53),.28);
  spot.rotation.x=flat;
  const sight=glass(fit(root,new T.CylinderGeometry(.052,1,1,24,1,true),0xffb43b),.099);
  sight.name='FieldOfView';
  return s=>{
    const p=s.pose.Thermometer,r=s.ir.radius;
    support.position.set(p.x-.124,.015,p.z-.117);
    pole.position.y=(p.y+.115)*.5;pole.scale.y=p.y+.115;
    for(const circle of [ring,spot]){
      circle.position.set(p.x,.034,p.z);circle.scale.setScalar(r);
    }
    ring.material.emissive.setHex(s.ir.zone<0?0xff4c09:0x05dd90);
    sight.position.set(p.x,p.y/2+.017,p.z);sight.scale.set(r,p.y-.034,r);
    read(s.temperature.toFixed(1)+'°C');
  };
}

function gauge(ctx,p){
  // Cutaway of the receiver. The collector and the narrow graduated
  // tube share a central axis. Tube cross section is one tenth of rim.
  const unit=group(p,-.059,.008,0);
  unit.rotation.z=pi*.5;
  const r=.103;
  cylinder(unit,0,0,0,r,.012,steel,.62);
  glass(lathe(unit,[[r,0],[r,.276],[.098,.276],[.098,0]],0xb8cfd1,.67),.47);
  for(const y of [.022,.239,.27])collar(unit,r,y,steel,.005);
  const tube=r/Math.sqrt(10);
  glass(cylinder(unit,0,.109,0,tube,.217,0xc0ece8),.41);
  const brass=0xb8a570;
  lathe(unit,[[.013,.175],[.013,.225],[r,.277],[r,.293],[.098,.293],[.098,.278],[.01,.227],[.01,.175]],brass,.46);
  collar(unit,r,.29,0xd1bd87,.004);
  const rules=[];
  for(let j=0;j<26;j++)rules.push([0,.011+j*.007,tube+.001,ink,j%5?.015:.039,.0018,.002]);
  copies(unit,new T.BoxGeometry(),rules);
  unit.position.set(.154,.108,0);
  // A spare clear inner tube with its scale facing the viewer.
  glass(cylinder(p,0,.042,.136,tube,.264,0xd9eff4),.5).rotation.z=pi/2;
  const marks=copies(p,new T.BoxGeometry(),rules);marks.position.set(.087,.038,.136);marks.rotation.z=pi/2;
}
function camera(ctx,p){
  const {bench,maps}=ctx;
  const box=group(p,.035,0,0);
  const shell=soft(box,0,.031,0,.194,.061,.262,0xe9d7ac,.018);
  if(maps.bark)shell.material.map=maps.bark;
  const forest=texture(bench,256,256,g=>{
    g.fillStyle='#958967';g.fillRect(0,0,256,256);
    for(let j=0;j<93;j++){
      const x=127+115*Math.cos(j*5.37),y=127+134*Math.sin(j*6.087);
      g.fillStyle=['#4e563c','#604d36','#908361','#b5a67e'][j%4];
      g.beginPath();g.ellipse(x,y,5+j%20,4+j%11,j,0,2*pi);g.fill();
    }
  });
  const cap=soft(box,0,.066,-.047,.202,.044,.177,0xffffff,.016);
  cap.material.map=forest;
  cylinder(box,0,.09,-.089,.027,.012,graphite);
  cylinder(box,0,.097,-.089,.016,.006,0x254566,.69);
  cylinder(box,-.006,.101,-.09,.005,.003,0x90b7b9);
  const cells=[];
  for(const side of [-1,1])for(let i=0;i<4;i++)
    cells.push([side*(.044+.024*(i%2)),.086,-.054+.025*(i>>1),0x232422,1,1,1,0,.54]);
  copies(box,new T.CylinderGeometry(.013,.013,.017,6),cells,.25);
  soft(box,0,.09,.005,.076,.025,.038,0x423426,.006);
  glass(soft(box,0,.097,.005,.064,.022,.032,0xe5edc9,.01),.73);
  soft(box,0,.061,.084,.159,.013,.074,0x7b5134,.005);
  lettering(bench,box,-.016,.068,.076,.095,.032,'06:10',flat,'#20322d','#a1bd91');
  for(let i=-1;i<=1;i++)cylinder(box,.062,.071,.081+.016*i,.006,.005,ink);
  const door=soft(box,-.158,.034,.085,.119,.025,.087,0xf8eee4,.006);
  door.material.map=forest;door.rotation.z=.31;
  cylinder(box,-.099,.046,.085,.009,.086,steel).rotation.x=pi/2;
  cable(box,[[.08,.014,-.101],[.152,.011,-.112],[.197,.009,0],[.173,.012,.098],[.072,.011,.1]],.011,0x4d4536);
}
function report(ctx,p,i){
  soft(p,0,.008,0,.423,.016,.291,cream,.009);
  decal(ctx.bench,p,0,.017,0,.405,.277,(g,w,h)=>{
    g.fillStyle='#fefaf0';g.fillRect(0,0,w,h);
    g.fillStyle='#1d4946';g.font='bold 46px system-ui';g.fillText(materials[blocks[1][i]],30,59);
    if(i===2){
      g.fillStyle='#bbac93';g.fillRect(34,76,w-68,h-95);
      g.translate(w*.5,h*.56);g.scale(.46,.46);
      drawPrint(g,0,0,497);
    }else if(i===0){
      for(let k=0;k<3;k++){
        g.fillStyle=['#71bd93','#f4bd64','#d16140'][k];g.fillRect(27+k*197,97,188,218);
        g.fillStyle='#183435';g.font='bold 44px system-ui';g.fillText([28,34,44][k]+'°',87+k*197,211);
      }
      g.fillStyle='#1d4946';g.fillText('14:00     °C',32,391);
    }else{
      for(let k=0;k<6;k++){
        const h=[51,92,173,46,206,139][k];
        g.fillStyle='#348daf';g.fillRect(54+k*91,344-h,66,h);
      }
      g.fillStyle='#12344a';g.fillRect(25,345,561,4);g.fillText('mm',516,92);
      g.font='bold 27px system-ui';g.fillText('1         2         3         4         5         6    일',78,386);
    }
  },flat,640,440);
  cylinder(p,.175,.022,-.115,.009,.009,steel);
}
function badge(ctx,p,i){
  const accent=[0x216f90,0xa6653e,0x3b8068][i];
  soft(p,0,.011,0,.397,.019,.225,accent,.012);
  soft(p,0,.022,0,.377,.005,.204,cream,.005);
  cable(p,[[-.169,.015,-.101],[-.22,.006,-.142],[-.273,.006,-.118],[-.244,.01,.074],[-.195,.011,.022]],.009,accent);
  decal(ctx.bench,p,0,.026,0,.368,.201,(g,w,h)=>{
    const col=['#216f90','#a6653e','#3b8068'][i];
    g.fillStyle=col;g.fillRect(0,0,w,41);
    g.fillRect(31,82,133,171);
    g.font='bold 58px system-ui';g.fillText(materials[blocks[2][i]],194,159,424);
    g.font='bold 32px system-ui';g.fillText(['기후 관측','물 순환','서식지 조사'][i],196,221);
    g.fillStyle='#f8e6bd';g.beginPath();g.arc(96,141,36,0,pi*2);g.fill();
    g.beginPath();g.arc(96,246,55,pi,pi*2);g.fill();
    g.fillStyle=col;g.font='28px monospace';g.fillText('FIELD   /   0'+(i+1),174,314);
  },flat,640,350);
  soft(p,0,.024,-.103,.077,.016,.054,steel,.004,.56);
}
export function proposalDesk(ctx){
  const {root,bench,poses}=ctx;
  const update=pyrometer(bench,poses.Temp);
  poses.Temp.scale.setScalar(.6);update('28.0°C');
  // Offset the asymmetric handpiece inside its footprint on the desk.
  poses.Temp.children[0].position.x=-.104;
  gauge(ctx,poses.Gauge);camera(ctx,poses.Camera);
  const slots=[];
  for(let i=0;i<3;i++){
    const x=widths[i];
    report(ctx,poses[blocks[1][i]],i);
    badge(ctx,poses[blocks[2][i]],i);
    const mat=soft(root,x,-.013,reportZ,.811,.036,.464,0x386069,.022);
    mat.name='Station'+i;slots.push(mat);
    ctx.flag(x,-1.023,.66,['조사 기구','모을 자료','협력 동료'][i],'#306672');
    for(let j=0;j<3;j++){
      const id=blocks[i][j],z=[-.086,.366,.819][j];
      const desk=soft(root,x,-.016,z,.876,.031,.423,0x1c4854,.025,.02);
      desk.material.roughness=.82;
      ctx.flag(x,z+.181,.468,materials[id],'#173c4b');
    }
    lettering(bench,root,x,.008,reportZ,.336,.101,'0'+(i+1),flat,'#c1d5d5');
  }
  return s=>slots.forEach((m,i)=>m.material.color.setHex(s.proposal.ids[i]?
    (s.proposal.mixed&&i!==2?0xae6d26:0x238473):s.proposal.slots[i].length?0xa66b33:0x3f626b));
}
