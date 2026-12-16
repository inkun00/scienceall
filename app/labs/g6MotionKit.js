import * as T from 'three';
import { finishTray } from './g5FieldKit.js';
import { ink,steel,cream,orange,graphite,fit,collar,block,soft,cylinder,
  group,glass,cable,texture,decal,lettering,lcd,copies } from './precisionParts.js';
import { trackCm } from '../physics/g6Term1AUnit3d.js';

const top=-Math.PI/2,blue=0x1373ac,red=0xd8502d,amber=0xffb238,dark=0x16282c;
const series=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const colors=[blue,red];

function cart(bench,p,i,q){
  const color=colors[i]??blue,gates=q==='speed-gates',braking=q==='braking';
  const motor=q==='compare';
  p.clear();
  // Bearings, tyre and hub all turn about the same axle as the contact shape.
  const wheels=[];
  for(const x of [-.092,.092]){
    cylinder(p,x,.044,0,.009,.211,steel,.64).rotation.x=top;
    for(const side of [-1,1]){
      const z=side*(motor||braking?.072:.101);
      const w=group(p,x,.044,z);
      wheels.push(w);
      const tread=cylinder(w,0,0,0,.044,.03,0x172229,.04);
      tread.rotation.x=top;tread.material.roughness=.8;
      cylinder(w,0,0,.0155*side,.032,.004,0x98a7a9,.6).rotation.x=top;
      cylinder(w,0,0,.0185*side,.024,.003,dark).rotation.x=top;
      cylinder(w,0,0,.021*side,.011,.006,steel).rotation.x=top;
      const spokes=series(5,k=>{
        const a=k*Math.PI*.4;
        return [Math.cos(a)*.019,Math.sin(a)*.019,.02*side,k?cream:orange,.021,.006,.003,0,0,a];
      });
      copies(w,new T.BoxGeometry(),spokes);
    }
  }
  const width=braking||motor?.17:.19;
  soft(p,0,.084,0,.271,.072,width,color,.014,.21);
  soft(p,0,.119,0,.26,.014,width+.002,0x263a40,.005);
  soft(p,.015,.149,0,.15,.057,.14,braking?0xf4e4c5:color,.013);
  for(const end of [-1,1]){
    soft(p,.138*end,.08,0,.014,.049,width,graphite,.005);
    block(p,.1455*end,.089,0,.002,.012,width*.67,end===1?cream:red);
    block(p,0,.112,end*(width/2+.001),.223,.006,.003,cream);
    block(p,0,.09,end*(width/2+.003),.006,.042,.002,amber);
  }
  const screws=[];
  for(const x of [-.112,.112])for(const z of [-.059,.059])screws.push([x,.126,z,steel]);
  copies(p,new T.CylinderGeometry(.007,.007,.003,12),screws,.68);
  if(gates){
    block(p,0,.222,0,.012,.088,.094,dark);
    block(p,0,.265,0,.013,.004,.094,amber);
    lettering(bench,p,.05,.178,0,.049,.057,'IR',top,'#e4f6ff');
  }else if(braking){
    const window=glass(soft(p,.024,.154,0,.115,.05,.142,0x255466),.82);
    window.scale.y=.93;
    soft(p,.013,.176,0,.071,.009,.13,red,.004);
    block(p,-.016,.15,0,.007,.048,.145,graphite);
    copies(p,new T.BoxGeometry(),[-1,1].map(k=>[.146,.082,k*.053,0xffefba,.004,.017,.034]));
  }else{
    const name=motor?'AB'[i]:'X';
    lettering(bench,p,.016,.178,0,.073,.071,name,top,'#faf7e6');
    copies(p,new T.BoxGeometry(),series(4,j=>[-.046,.178,-.042+j*.027,steel,.009,.002,.017]));
    cylinder(p,.071,.178,-.039,.008,.004,0x9afd49);
    if(motor){
      cylinder(p,-.086,.144,0,.021,.126,steel,.57).rotation.x=top;
      cable(p,[[-.09,.145,.062],[-.081,.174,.054],[-.062,.172,.044],[-.05,.155,.039]],.003,red);
    }
  }
  return wheels;
}

function graduated(bench,root,z,brake){
  // One centimetre between divisions. A metre in the timing exercises is
  // drawn at 2.4 scene units. In the braking model one scene unit is 1 m.
  const unit=brake?.01:.024,count=brake?180:100,len=unit*count,x=brake?.45:0;
  const w=len+.11,h=brake?.092:.071;
  block(root,x,.169,z,w,.005,h,cream);
  decal(bench,root,x,.172,z,w,h,(g,W,H)=>{
    g.fillStyle='#f3eee0';g.fillRect(0,0,W,H);g.fillStyle='#092f3c';
    g.textAlign='center';g.font='bold 36px sans-serif';
    for(let i=0;i<=count;i++){
      const u=(.055+unit*i)*W/w;
      if(brake&&i===count)continue;
      g.fillRect(u-(i%10?1:2),0,i%10?2:4,i%10?i%5?12:20:29);
      if(i%10===0 && (!brake||i%20===0))g.fillText(brake?(i/100).toFixed(1):i,u,H-4);
    }
  },top,3072,71);
}

function track(bench,root,node,q){
  const brake=q==='braking',race=q==='compare';
  const strips=[];
  for(const obj of root.children){
    if(!/^Detail\d+$/.test(obj.name))continue;
    const i=+obj.name.slice(6);
    if(brake?i>=6:(i>=2&&i<=52 || i>=61&&i<=111))obj.visible=false;
  }
  const lanes=race?[-.41,.15]:[-.2];
  lanes.forEach((z,i)=>{
    const deck=node(i?'Detail60':'Detail1');
    deck.material=deck.material.clone();
    Object.assign(deck.material,{metalness:.42,roughness:.41});
    deck.material.color.setHex(brake?0x7c898b:0xa8b6bd);
    if(brake)return;
    for(const side of [-1,1]){
      strips.push([0,.171,z+side*.095,dark,2.7,.002,.044]);
      strips.push([0,.173,z+side*.095,steel,2.7,.002,.032]);
      strips.push([0,.12,z+side*.196,graphite,2.73,.023,.002]);
      strips.push([0,.176,z+side*.187,steel,2.73,.012,.009]);
    }
    graduated(bench,root,z+.151,false);
    if(race){
      for(let j=0;j<12;j++)strips.push([1.18,.175,z-.166+j*.03,j%2?cream:dark,.03,.003,.03]);
      lettering(bench,root,-.79,.174,z,.127,.12,'AB'[i],top,i?'#ab381c':'#0d527e');
    }
  });
  if(brake){
    const deck=node('Detail1');
    const grain=texture(bench,384,192,(g,w,h)=>{
      g.fillStyle='#fdfcf9';g.fillRect(0,0,w,h);
      for(let j=0;j<8500;j++){
        g.fillStyle=j%2?'#b8b8b0':'#c2c4c2';
        g.fillRect((j*53.7)%w,Math.sin(j*19)*96+96,1.7,1.6);
      }
    });
    grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.repeat.set(3,2);
    // The loaded track body has no UVs. The replaceable road has its own skin.
    const skin=block(root,.45,.1705,-.2,1.799,.001,.59,0x727d80,.05);
    skin.material.map=grain;deck.userData.road=skin;
    for(const i of [0,1]){
      const h=i?.32:.14,z=i?-.04:-.36;
      const slope=group(root,-.85,.15+h/2,z);
      slope.rotation.z=-Math.atan(h/.8);
      const len=Math.hypot(.8,h);
      soft(slope,0,.012,0,len,.018,.289,steel,.005,.34);
      for(const side of [-1,1]){
        block(slope,0,.022,.136*side,len,.004,.014,colors[i]);
        block(slope,0,.022,.072*side,len,.003,.041,graphite);
      }
      lettering(bench,slope,.079,.024,0,.259,.089,i?'32 cm':'14 cm',top,'#fffbef',i?'#a43414':'#07558b');
      const support=node(i?'Detail5':'Detail3');
      support.material=support.material.clone();
      support.material.color.setHex(colors[i]);
      cylinder(root,-1.24,.145+h,z,.022,.301,steel).rotation.x=top;
    }
    for(let k=0;k<9;k++)strips.push([-.343+.19*k,.172,-.20,cream,.112,.002,.015]);
    strips.push([-.45,.173,-.20,amber,.019,.003,.582]);
    block(root,.45,.123,.155,1.91,.087,.093,steel,.44);
    graduated(bench,root,.155,true);
    lettering(bench,root,-.45,.085,.257,.472,.091,'제동 시작 · m',top,'#e5f8ec');
  }
  copies(root,new T.BoxGeometry(),strips,.34);
}

function photogate(bench,p,i){
  const tag='AB'[i];
  p.clear();
  for(const side of [-1,1]){
    const z=side*.18;
    soft(p,0,.188,z,.06,.376,.045,graphite,.008);
    soft(p,0,.026,z,.073,.052,.046,colors[i],.004);
    block(p,.027,.265,z,.01,.162,.046,colors[i]);
    cylinder(p,0,.222,side*.16,.021,.013,steel).rotation.x=top;
    cylinder(p,0,.222,side*.152,.014,.004,0x4c1a22).rotation.x=top;
    for(const y of [.069,.331])cylinder(p,0,y,side*.203,.007,.003,steel).rotation.x=top;
  }
  soft(p,0,.39,0,.08,.055,.41,colors[i],.012);
  soft(p,0,.394,.003,.082,.064,.155,graphite,.007);
  lettering(bench,p,0,.427,.003,.068,.084,tag,top,'#efffe1');
  lettering(bench,p,0,.278,.203,.053,.063,tag,0,'#ecfaff');
  const diode=cylinder(p,0,.419,.124,.018,.012,0x63d998);
  const beam=cylinder(p,0,.222,0,.003,.3,0x00ff91);
  beam.rotation.x=top;
  // An IR path is made visible for teaching. It isn't a handle.
  beam.raycast=()=>{};
  beam.material.transparent=true;beam.material.opacity=.60;
  return (flash,aligned)=>{
    diode.material.color.setHex(flash?0xff442e:aligned?0x46e58e:0xffb43a);
    diode.material.emissive.copy(diode.material.color);diode.material.emissiveIntensity=.69;
    beam.visible=!flash;beam.material.color.copy(diode.material.color);
  };
}

function dial(bench,root,x,z,name,label,action){
  const station=group(root,x,.091,z);
  soft(station,0,.021,0,.543,.066,.303,ink,.023);
  const driver=name.startsWith('Drive');
  const knob=group(station,-.102,.055,0,name);action(knob);
  cylinder(knob,0,.024,0,.099,.058,graphite);
  collar(knob,.089,.053,steel,.004);
  copies(knob,new T.BoxGeometry(),series(28,i=>{
    const a=i*Math.PI/14;
    return [.097*Math.sin(a),.03,.097*Math.cos(a),steel,.006,.04,.006,0,a,0];
  }));
  cylinder(knob,0,.054,0,.078,.004,driver?colors[Number(name.at(-1))]:orange);
  const pointer=group(knob,0,.058,0);
  block(pointer,0,0,-.058,.01,.005,.062,cream);
  lettering(bench,station,.122,.057,-.073,.202,.076,label,top,'#eae7d4');
  const out=lcd(bench,station,.117,.062,.037,.172,.068,top);
  return v=>{pointer.rotation.y=driver?2.23-(v-10)*4.46/70:v?-1.14:1.14;out(driver?v:v?'0.12':'0.25');};
}

function analyzer(bench,root,q){
  const gate=q==='speed-gates',pos=q==='position-time',race=q==='compare';
  const x=gate?.36:pos?0:race?0:.50;
  const face=group(root,x,gate?.337:race?.164:.202,gate?-.879:race?.548:.475,'MotionRecorder');
  face.rotation.x=gate?-.91:race?-1.24:-1.075;
  const w=gate?1.71:race?1.28:1.65,h=gate?.352:race?.269:.42;
  soft(face,0,0,0,w+.09,h+.064,.054,0x263d46,.024,.23);
  for(const side of [-1,1])block(root,x+.41*side*w,gate?.15:race?.114:.146,gate?-.932:race?.526:.427,
    .038,gate?.29:race?.09:.144,.069,steel,.62);
  const map=decal(bench,face,0,0,.0276,w,h,null,0,1160,pos?306:250).material.map;
  const W=map.image.width,H=map.image.height;
  const g=map.image.getContext('2d');
  let was;
  return (a,row1,row2)=>{
    const key=row1+'|'+row2+'|'+(pos?Math.min(360,a.run?.trace.length||0):'');
    if(key===was)return;
    was=key;
    g.fillStyle='#0a2630';g.fillRect(0,0,W,H);g.textAlign='left';
    g.fillStyle='#80d4d9';g.font='bold 45px sans-serif';
    g.fillText(gate?'광센서  /  통과 시각':pos?'위치 (cm)  /  시간 (s)':race?'두 수레  /  완주 시간':'미끄럼 제동  /  평지 거리',35,55);
    if(pos){
      g.strokeStyle='#295666';g.lineWidth=3;
      const X=t=>94+115*t,Y=x=>243-(x+1.2)*66;
      g.font='bold 32px monospace';
      for(const v of [0,50,100]){
        const y=Y(v*.024-1.2);
        g.fillText(v,13,y+10);g.beginPath();g.moveTo(X(0),y);g.lineTo(X(6),y);g.stroke();
      }
      for(let t=0;t<=6;t++){
        g.fillText(t,X(t)-7,283);g.beginPath();g.moveTo(X(t),85);g.lineTo(X(t),246);g.stroke();
      }
      if(a.run&&!a.run.invalid){
        g.beginPath();g.strokeStyle='#f9c458';g.lineWidth=5;
        a.run.trace.forEach((x,i)=>g.lineTo(X(i/60),Y(x)));g.stroke();
        g.fillStyle='#e2f6d9';
        a.marks.forEach((x,i)=>{g.beginPath();g.arc(X(i*.25),Y(x),6,0,Math.PI*2);g.fill();});
      }
      g.font='bold 41px sans-serif';g.fillStyle='#ffce69';
      g.fillText(row1,813,124,318);g.fillStyle='#eef6de';g.fillText(row2,813,211,318);
    }else{
      g.font='bold 65px monospace';g.fillStyle='#ffce69';
      g.fillText(row1,35,138,W-72);
      g.font='bold 53px sans-serif';g.fillStyle='#e8f1f0';g.fillText(row2,35,215,W-72);
    }
    map.needsUpdate=true;
  };
}

export function assembleMotionKit(bench,root,node,q,action){
  const brake=q==='braking',race=q==='compare',gate=q==='speed-gates';
  const knobs=[],lamps=[];
  finishTray(bench,node('Tray'),root);
  track(bench,root,node,q);
  const wheels=[cart(bench,node('Cart'),brake?1:0,q)];
  if(gate){
    for(let i=0;i<2;i++){
      lamps.push(photogate(bench,node('Gate'+i),i));
      lettering(bench,root,i?.97:-.99,.082,.571,.651,.113,'광센서 '+ 'AB'[i],top,'#fffbea');
    }
  }
  if(race){
    wheels.push(cart(bench,node('CartB'),1,q));
    const start=node('Barrier');
    soft(start,0,.423,0,.096,.061,.313,orange,.018);
    lettering(bench,start,0,.455,0,.083,.138,'↑',top,'#182731');
    for(const side of [-1,1]){
      cylinder(start,0,.417,.49*side,.015,.007,steel);
      block(start,.022,.131,.31*side,.004,.068,.24,graphite);
      knobs.push(dial(bench,root,side*1.019,.544,'Drive'+knobs.length,'AB'[knobs.length]+' cm/s',action));
    }
  }
  if(brake){
    const line=node('Line');
    lettering(bench,line,0,.33,.335,.169,.09,'안전',0,'#fff5e4','#a73420');
    lettering(bench,line,0,.383,.32,.143,.031,'↔',top,'#a43220');
    cylinder(line,0,.026,.32,.025,.045,graphite);
    knobs.push(dial(bench,root,-.862,.507,'Pavement','길 상태',action));
  }
  const display=analyzer(bench,root,q);
  const skin=node('Detail1').userData.road;
  return {
    wheels,
    show(a,aligned,row1,row2){
      display(a,row1,row2);
      lamps.forEach((lamp,i)=>lamp(a.flashes[i]>a.elapsed,aligned[i]));
      knobs.forEach((knob,i)=>knob(brake?a.wet:a.speeds[i]));
      if(skin){
        skin.material.color.setHex(a.wet?0x374d61:0x778384);
        skin.material.roughness=a.wet?.13:.88;
      }
    }
  };
}
