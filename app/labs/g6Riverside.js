import * as T from 'three';
import {block,soft,group,cylinder,collar,fit,lathe,texture,lettering,decal,glass,copies,lcd,graphite,ink,steel,cream} from './precisionParts.js';
import {trackZ,staff,clamp} from '../physics/fieldEvidence.js';
import {makeKit} from './fieldLandscape.js';

const pi=Math.PI,flat=-pi/2,sandWidth=.923;
// Thin, uneven impressions of three anterior toes and the hind toe.
// Shared by the sand relief, the optical close-up and the field photo.
const toes=[
  [[-.023,.061],[-.124,-.016],[-.228,-.125],[-.343,-.263]],
  [[.007,.048],[.026,-.061],[.036,-.229],[.051,-.422]],
  [[.028,.05],[.108,-.007],[.189,-.081],[.303,-.192]],
  [[.014,.089],[.006,.146],[.033,.247],[.018,.385]],
];
export function drawPrint(g,cx,cy,size){
  g.save();g.translate(cx,cy);g.scale(size,size);
  g.lineJoin='round';g.lineCap='round';
  for(const path of toes){
    for(let i=1;i<path.length;i++){
      const [ax,ay]=path[i-1],[bx,by]=path[i];
      const width=i===1?.053:i===2?.038:.031;
      for(const [offset,k,color] of [[.014,1.66,'#efe2bf95'],[-.003,1.42,'#59402c83'],[-.006,1,'#3d342fb4'],[.006,.83,'#ad906d']]){
        g.beginPath();g.lineWidth=width*k;g.strokeStyle=color;
        g.moveTo(ax+offset,ay);g.quadraticCurveTo((ax+bx)/2+offset-.004,(ay+by)/2,bx+offset,by);g.stroke();
      }
    }
    const [x,y]=path[3];
    g.beginPath();g.moveTo(x-.014,y);g.lineTo(x*1.108,y*1.117);g.lineTo(x+.009,y);
    g.closePath();g.fillStyle='#3a2925';g.fill();
  }
  for(const [x,y,c] of [[.007,.077,'#dfc29b'],[-.009,.058,'#826950'],[.002,.067,'#bba17c']]){
    g.beginPath();g.ellipse(x,y,.061,.049,-.3,0,pi*2);g.fillStyle=c;g.fill();
  }
  g.restore();
}
function depthAt(x,y){
  let closest=1;
  for(const toe of toes)for(let j=1;j<toe.length;j++){
    const [a,b]=toe[j-1],u=toe[j][0]-a,v=toe[j][1]-b;
    const t=clamp(((x-a)*u+(y-b)*v)/(u*u+v*v),0,1);
    closest=Math.min(closest,Math.hypot(x-a-t*u,y-b-t*v));
  }
  return Math.max(0,1-closest/.032,1-Math.hypot(x,y-.067)/.09);
}
function sandPatch(ctx){
  const {root,bench,maps}=ctx;
  const map=texture(bench,1536,1536,(g,w,h)=>{
    g.fillStyle='#cbb490';g.fillRect(0,0,w,h);
    if(maps.sand){g.globalAlpha=.25;g.drawImage(maps.sand.image,0,0,w,h);g.globalAlpha=1;}
    drawPrint(g,w/2,h/2,w*.578);
    for(let n=0;n<29630;n++){
      const k=Math.sin(n*4.58542),l=Math.sin(n*.43245);
      g.fillStyle=n%2?'#fffde058':'#2e230e36';
      g.fillRect(w*(.5+k*.499),h*(.5+l*.498),1+n%4,1+n%3);
    }
    const unit=w/(25*sandWidth);
    g.fillStyle='#d8dcd9';g.fillRect(w*.116,h*.5-8*unit,unit,16*unit);
    g.fillStyle='#142839';g.font='bold 25px monospace';g.textAlign='left';
    for(let j=0;j<=150;j++){
      const y=h*.5+(j/10-7.5)*unit;
      g.fillRect(w*.116+unit,y,j%10?j%5?-13:-23:-32,2);
      if(j%10===0)g.fillText(String(j/10),w*.116+2,y+8);
    }
    g.fillText('cm',w*.116+2,h*.5-8.13*unit);
  });
  const g=new T.PlaneGeometry(sandWidth,sandWidth,124,124);
  const v=g.attributes.position;
  for(let i=0;i<v.count;i++){
    const d=depthAt(v.getX(i)/(sandWidth*.578),-v.getY(i)/(sandWidth*.578));
    v.setZ(i,-.012*d+.00056*Math.sin(i*12.756));
  }
  g.computeVertexNormals();
  const dirt=fit(root,g,0xffffff,0,.0001,trackZ,0);
  dirt.name='ShorePrint';dirt.rotation.x=flat;
  Object.assign(dirt.material,{map,bumpMap:map,bumpScale:.0019,roughness:1});
  return map;
}
function terrain(ctx){
  const {root,maps,material}=ctx;
  const {add,line,random,finish}=makeKit(root,maps,751);
  const patch=(x,z,w,d,color,y=0,map='sand')=>material(block(root,x,y-.135,z,w,.27,d,color,0),map);
  patch(-2.63,-1.328,4.318,5.75,0xcfbe92);
  patch(.04,-2.425,1.04,3.48,0xeee1cd);
  patch(.041,.906,1.04,1.32,0xdbc5a1);
  patch(.513,-.219,.101,1.02,0xebddbe);
  patch(2.863,-1.223,2.88,6.08,0xb4b073);
  patch(.998,-1.825,.872,5.018,0xe4ddc3,-.239,'rock');
  patch(.978,1.018,.959,1.46,0xb7af80);
  patch(.028,2.425,8.5,1.78,0xd6bd87,-.015);
  // Raised surveyed bank at staff B, with a tread on the low side.
  for(let j=0;j<5;j++){
    const x=-1.103+j*.112;
    patch(x,-1.128,.112,.92,0xbfb1a2,.048*(j+1),'rock');
  }
  for(let n=0;n<340;n++){
    const left=n%2===0,t=left?.586:1.396,z=-4.14+4.39*random();
    const size=.026+.045*random();
    add('stone',n%3?0xb1aa9e:0x6d716d,t+(random()-.5)*.068,-.057+random()*.042,z,size,size*.783,size*.94,0,n*.317,n,'rock');
    if(n%9===0){
      for(let m=0;m<8;m++){
        const d=m*.778,r=m%3?.035:.051;
        add('leaf',m%2?0x839845:0x717130,t+(left?-.053:.053)+Math.sin(d)*r,.063,z+r*Math.cos(d),.01,random()*.147+.05,.009,.423,d,.03);
      }
    }
    if(n%5===0)add('stone',n%3?0x7c806b:0x9d9287,.657+.689*random(),-.238,z,.06,.019,.054,n*.31,n,.391,'rock');
  }
  for(let i=0;i<26;i++){
    const x=-1.51-.037*random();
    line([x,0,-.9+i*.066],[x+.02,.082+random()*.113,-.9+i*.066],.005,0x738333);
  }
  finish(false);
  const ripple=texture(ctx.bench,512,512,(g,w,h)=>{
    g.fillStyle='#4295a3';g.fillRect(0,0,w,h);
    for(let i=0;i<260;i++){
      const x=random()*w,y=random()*h;
      g.beginPath();g.moveTo(x,y);g.bezierCurveTo(x+15,y+3,x+19,y-4,x+random()*67,y);
      g.lineWidth=1.2+random()*4;g.strokeStyle=i%2?'#f1fff940':'#033a522f';g.stroke();
    }
  });
  ripple.wrapS=ripple.wrapT=T.RepeatWrapping;ripple.repeat.set(1,5);
  const water=glass(fit(root,new T.PlaneGeometry(.862,4.644),0xeafcfc,.995,-.035,-2.02,0),.598);
  Object.assign(water.material,{map:ripple,bumpMap:ripple,bumpScale:.012});
  water.name='WaterSurface';water.rotation.x=flat;
  const patchMap=sandPatch(ctx);
  return {patchMap,ripple};
}

function opticalLevel(ctx){
  const {root,make,poses,bench}=ctx;
  const level=poses.Survey;
  const yellow=0xffbb25;
  for(const [i,[x,y,z]] of staff.entries()){
    const target=make(i?'StaffB':'StaffA',.115,.62,.103,.31);
    target.position.set(x,y,z);
    block(target,0,.32,0,.091,.64,.028,0xf0e9ce,.06);
    block(target,0,.01,0,.099,.019,.044,graphite);
    decal(bench,target,0,.32,.0146,.086,.639,(g,w,h)=>{
      g.fillStyle='#f4f0dd';g.fillRect(0,0,w,h);
      for(let n=0;n<32;n++){
        g.fillStyle=n%10<5?'#b51d21':'#151f2a';
        const yy=h-64*(n+1);
        g.fillRect(108,yy,12,64);
        for(let k=0;k<10;k+=2)g.fillRect(108,yy+k*6.4,k===4?110:79,6.4);
        g.font='bold 53px monospace';g.fillText(String(n).padStart(2,'0'),7,yy+48);
      }
    },0,236,2048);
    soft(target,0,.659,0,.156,.083,.035,ink);
    lettering(bench,target,0,.659,.019,.127,.073,i?'B':'A',0,'#ffe399');
    lettering(bench,target,0,.703,0,.147,.069,i?'B':'A',flat,'#ffe399','#203949');
  }
  const legs=[];
  for(const a of [pi,pi/3,-pi/3]){
    const part=group(level,0,-.096,0);part.rotation.y=a;
    const pole=group(part,0,0,.042);
    cylinder(pole,0,-.671,0,.012,.658,steel,.57);
    const pair=[[-.014,-.313,0,yellow,.014,.619,.021],[.014,-.313,0,yellow,.014,.619,.021],
      [0,-.586,0,graphite,.049,.062,.046],[0,-.968,0,graphite,.039,.062,.041]];
    copies(pole,new T.BoxGeometry(),pair);
    legs.push(pole);
  }
  cylinder(level,0,-.092,0,.097,.021,0xdd5828);
  for(let i=0;i<3;i++)cylinder(level,Math.sin(i*2*pi/3)*.066,-.068,Math.cos(i*2*pi/3)*.066,.021,.036,graphite);
  cylinder(level,0,-.044,0,.094,.02,steel);
  cylinder(level,0,-.028,0,.087,.022,graphite);
  const scope=group(level,0,0,0,'Telescope');
  soft(scope,0,0,0,.143,.111,.201,yellow,.026);
  soft(scope,0,.036,-.028,.148,.046,.145,0xffc53d,.02);
  for(const [z,r,d,c] of [[-.112,.062,.045,graphite],[-.13,.056,.021,ink],[-.142,.043,.009,0x205675],
    [.115,.047,.043,0x34434c],[.151,.037,.056,graphite],[.176,.039,.012,ink],[.184,.021,.006,0x2f6881]])
    cylinder(scope,0,0,z,r,d,c).rotation.x=pi/2;
  cylinder(scope,.081,.006,.028,.024,.025,graphite).rotation.z=pi/2;
  const turn=make('Azimuth',.085,.056,.085,0,level);
  turn.position.set(.097,-.035,.059);
  cylinder(turn,0,0,0,.034,.039,0xe66829);
  cylinder(turn,0,.018,0,.024,.008,graphite);
  block(turn,0,.024,-.013,.005,.004,.018,cream);
  const bubble=glass(cylinder(scope,0,.063,0,.021,.009,0xd7ec85),.83);
  bubble.name='Bubble';
  cylinder(scope,0,.069,0,.006,.003,0xf8ffe3);
  return s=>{
    const dy=s.pose.Survey.y-.096;
    for(const pole of legs){
      pole.rotation.x=-Math.atan2(.154,dy);
      pole.scale.y=Math.hypot(dy,.154);
    }
    scope.rotation.y=-s.cfg.angle*pi/180;
    turn.rotation.y=scope.rotation.y;
  };
}

function lens(ctx,map){
  const {poses,root}=ctx,p=poses.Lens;
  const rim=lathe(p,[[.148,-.014],[.16,-.014],[.16,.014],[.148,.014],[.148,-.014]],steel,.74);
  rim.material.roughness=.222;
  collar(p,.154,.014,0xe1e7d7,.004);
  const crystal=glass(fit(p,new T.SphereGeometry(.148,42,14),0xc6ffff),.151);
  crystal.scale.y=.125;
  cylinder(p,.191,0,0,.019,.077,steel,.63).rotation.z=pi/2;
  cylinder(p,.322,0,0,.032,.222,graphite).rotation.z=pi/2;
  cylinder(p,.219,0,0,.036,.023,steel,.53).rotation.z=pi/2;
  cylinder(p,.427,0,0,.036,.019,ink).rotation.z=pi/2;
  const post=cylinder(p,.387,0,0,.012,1,steel);
  const foot=cylinder(p,.387,0,0,.072,.021,ink);
  const crop=map.clone();crop.needsUpdate=true;
  ctx.bench.ownedTex.push(crop);
  const disc=new T.Mesh(new T.CircleGeometry(.148,56),new T.MeshBasicMaterial({map:crop,side:T.FrontSide}));
  p.add(disc);disc.rotation.x=flat;disc.name='VirtualImage';
  return s=>{
    const {x,y,z}=s.pose.Lens;
    foot.position.y=-y+.011;post.position.y=-y/2;post.scale.y=y;
    const gain=s.lens.gain;
    disc.visible=gain!==null&&Math.abs(x)+.148/gain<sandWidth*.5&&Math.abs(z-trackZ)+.148/gain<sandWidth*.5;
    crystal.material.opacity=disc.visible?.092:.227;
    if(!disc.visible)return;
    const size=.296/(gain*sandWidth);
    crop.repeat.set(size,size);
    crop.offset.set(.5+x/sandWidth-size/2,.5-(z-trackZ)/sandWidth-size/2);
  };
}
function probe(ctx){
  const p=ctx.poses.Tester;
  const shaft=cylinder(p,0,.23,0,.009,.46,steel,.7);
  shaft.name='ProbeTip';
  for(let j=0;j<4;j++)cylinder(p,0,.451+j*.014,0,.026+j*.005,.014,graphite);
  cylinder(p,0,.574,0,.045,.193,0x067c83,.05);
  cylinder(p,0,.678,0,.048,.103,0x555d60);
  cylinder(p,0,.732,0,.039,.008,graphite);
  cylinder(p,0,.709,0,.05,.009,0xc5cecd);
  const arm=cylinder(p,-.121,.552,0,.011,.215,steel);
  arm.rotation.z=pi/2;
  soft(p,-.159,.549,0,.072,.047,.052,ink);
  const read=lcd(ctx.bench,p,-.064,.633,.064,.221,.081,-.932);
  const stand=cylinder(p,0,0,0,.012,1,steel);
  const base=cylinder(p,0,0,0,.086,.027,ink);
  const reach=cylinder(p,0,.552,0,.012,1,steel);
  reach.rotation.z=pi/2;
  const wet=glass(cylinder(p,0,0,0,.011,1,0x487d99),.55);
  return s=>{
    const a=s.pose.Tester;
    const x=s.probe.over?.453-a.x:-.18;
    stand.position.set(x,(.552-a.y)/2,0);stand.scale.y=.552+a.y;
    base.position.set(x,-a.y+.014,0);reach.position.x=x/2;reach.scale.y=-x;
    wet.visible=s.probe.depth>0;wet.position.y=s.probe.depth/2;wet.scale.y=s.probe.depth;
    read(s.temperature.toFixed(1)+'°C');
  };
}
export function riverside(ctx){
  const {patchMap,ripple}=terrain(ctx);
  const update=[opticalLevel(ctx),lens(ctx,patchMap),probe(ctx)];
  const {bench,root,flag}=ctx;
  for(const [i,x] of [-.96,0,.965].entries()){
    group(root,x,0,i===0?-.092:trackZ,'Station'+i);
    flag(x,.354,.641,['① 두 표척','② 발자국','③ 하천 물'][i]);
    flag(x,1.028,.58,['자동 레벨','돋보기','수온 탐침'][i],'#583d28');
  }
  soft(root,-.96,-.004,-.09,.657,.016,.684,0x887e70,.012);
  for(let j=0;j<4;j++){
    const m=block(root,-.96+(j%2?1:-1)*.316,.011,-.09+(j>1?1:-1)*.315,.047,.003,.053,cream);
    m.rotation.y=pi/4;
  }
  lettering(bench,root,-.957,.009,-.097,.244,.121,'＋',flat,'#ffe390');
  let prior;
  return s=>{
    const stamp=performance.now();
    ripple.offset.y=(ripple.offset.y+Math.min(.1,(stamp-(prior??stamp))/1000)*.148)%1;
    prior=stamp;
    for(const show of update)show(s);
  };
}
