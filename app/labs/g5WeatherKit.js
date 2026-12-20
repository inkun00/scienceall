import { exhibitMesh } from './toolModel.js';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { fit,collar,finishTray } from './g5FieldKit.js';
import * as wx from '../physics/g5Weather.js';
import { detail } from '../physics/fluidQuality.js';

const steel=0x9cacae,navy=0x1b3442,rubber=0x253033,white=0xf1eee0,orange=0xe86b26;
const box=(p,x,y,z,w,h,d,c,m=.08)=>fit(p,new T.BoxGeometry(w,h,d),c,x,y,z,m);
const rounded=(p,x,y,z,w,h,d,c,r=.011)=>fit(p,new RoundedBoxGeometry(w,h,d,2,r),c,x,y,z,.14);
const tube=(p,x,y,z,r,h,c=steel,m=.48)=>fit(p,new T.CylinderGeometry(r,r,h,28),c,x,y,z,m);
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
function group(parent,x=0,y=0,z=0,name=''){
  const g=new T.Group();parent.add(g);g.position.set(x,y,z);g.name=name;return g;
}
function glass(mesh,opacity=.28){
  mesh.castShadow=false;mesh.material=mesh.material.clone();
  Object.assign(mesh.material,{opacity,transparent:true,depthWrite:false,side:T.DoubleSide,metalness:.05,roughness:.18});
  mesh.material.color.setHex(0xbde8eb);
  mesh.renderOrder=3;return mesh;
}
function texture(bench,w,h,draw){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const ctx=c.getContext('2d');draw?.(ctx,w,h);
  const map=new T.CanvasTexture(c);map.anisotropy=4;map.colorSpace=T.SRGBColorSpace;
  bench.ownedTex.push(map);
  return map;
}
function face(parent,map,x,y,z,w,h,round=false){
  const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false});
  const panel=new T.Mesh(round?new T.CircleGeometry(w/2,64):new T.PlaneGeometry(w,h),material);
  panel.position.set(x,y,z);panel.renderOrder=6;parent.add(panel);
  return panel;
}
function lines(g,color,width,x,y,x1,y1){
  g.lineWidth=width;g.strokeStyle=color;g.beginPath();g.moveTo(x,y);g.lineTo(x1,y1);g.stroke();
}
function fleckMap(bench,base,colors,spread=3,count=12000){
  return texture(bench,384,384,g=>{
    g.fillStyle=base;g.fillRect(0,0,384,384);
    let seed=4324809;
    function next(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
    for(let i=0;i<count;i++){
      const x=next()*384,y=next()*384,r=1+next()*spread;
      g.fillStyle=colors[i%colors.length];
      g.fillRect(x,y,r,r*(.47+next()*.62));
    }
  });
}
function dial(bench,p,x,y,z,lo,hi,unit,diameter){
  const dial=group(p,x,y,z),a=n=>Math.PI*1.5*((n-lo)/(hi-lo)-.5);
  tube(dial,0,0,0,diameter*.525,.035,rubber).rotation.x=Math.PI/2;
  const rim=collar(dial,diameter*.49,0,0xb6914a,.008);
  rim.rotation.x=0;rim.position.z=.017;
  const map=texture(bench,512,512,(g,w,h)=>{
    g.fillStyle='#fffae6';g.fillRect(0,0,w,h);g.translate(w/2,h/2);
    g.textAlign='center';g.textBaseline='middle';
    for(let n=lo;n<=hi;n++){
      const main=(n-lo)%10===0;
      g.save();g.rotate(a(n));
      lines(g,'#152b35',main?6:3,0,-235,0,main?-191:-212);
      if(main){
        g.fillStyle='#163244';g.translate(0,-159);g.rotate(-a(n));g.font='bold 32px sans-serif';
        g.fillText(n,0,0);
      }
      g.restore();
    }
    g.font='bold 36px sans-serif';g.fillStyle='#124555';g.fillText(unit,0,75);
  });
  face(dial,map,0,0,.0176,diameter,diameter,true);
  const spindle=group(dial,0,0,.023,'PressureNeedle');
  box(spindle,0,.136*diameter,0,.005,.54*diameter,.004,0xae321c);
  tube(spindle,0,0,0,.011,.012,0xb08732).rotation.x=Math.PI/2;
  return value=>{spindle.rotation.z=-a(value);spindle.visible=Number.isFinite(value);if(!spindle.visible)spindle.rotation.z=0;};
}

function handMeter(bench,root){
  root.clear();
  rounded(root,0,.019,0,.18,.036,.132,navy);
  const casing=group(root,0,.033,0);
  casing.rotation.x=-.15;
  rounded(casing,0,.114,0,.174,.242,.071,0x224c58,.018);
  rounded(casing,0,.115,.019,.154,.222,.052,white);
  rounded(casing,0,.147,.047,.135,.114,.014,navy,.006);
  for(let i=-1;i<2;i++)tube(casing,.042*i,.051,.05,.014,.013,i?navy:orange,.05).rotation.x=Math.PI/2;
  tube(casing,0,.264,0,.027,.073,steel);
  for(let j=0;j<5;j++)collar(casing,.027,.248+j*.011,navy,.003);
  const screen=texture(bench,320,242);
  face(casing,screen,0,.147,.055,.121,.093);
  let last='';
  return (temp,humidity,surface=false)=>{
    const text=temp==null?'—':temp.toFixed(1)+' °C',rh=humidity==null?'—':Math.round(humidity)+' %';
    if(last===text+rh+surface)return;
    last=text+rh+surface;
    const g=screen.image.getContext('2d');
    g.fillStyle='#bed9b8';g.fillRect(0,0,320,242);g.fillStyle='#122b2c';
    g.textAlign='right';g.font='bold 78px monospace';
    if(surface){
      g.font='bold 39px sans-serif';g.fillText('뚜껑',88,90,80);g.fillText('주변',88,201,80);
      g.font='bold 66px monospace';
    }
    g.fillText(text,307,99,surface?208:296);g.font='bold 71px monospace';g.fillText(rh,307,209,surface?208:296);
    lines(g,'#24433a',3,13,122,307,122);screen.needsUpdate=true;
  };
}

function anemometer(mast){
  mast.clear();
  tube(mast,0,.017,0,.094,.034,navy);
  tube(mast,0,.209,0,.016,.37,steel);
  const rotor=group(mast,0,.385,0,'CupRotor');
  tube(rotor,0,0,0,.028,.062,navy);
  for(let i=0;i<3;i++){
    const arm=group(rotor);arm.rotation.y=i*2*Math.PI/3;
    box(arm,.055,0,0,.112,.009,.01,steel);
    const cup=fit(arm,new T.SphereGeometry(.043,20,12,0,2*Math.PI,0,Math.PI/2),navy,.123,0,0,.17);
    cup.rotation.x=Math.PI/2;cup.material.side=T.DoubleSide;
    const rim=collar(arm,.043,0,0xe7b24b,.003);
    rim.position.x=.123;rim.rotation.x=0;
  }
  const vane=group(mast,0,.273,0,'WindVane');
  tube(vane,0,0,0,.024,.065,navy);
  box(vane,0,0,0,.297,.012,.012,steel);
  fit(vane,new T.ConeGeometry(.028,.067,12),orange,.154,0,0,.1).rotation.z=-Math.PI/2;
  box(vane,-.122,.015,0,.079,.077,.011,white);
  box(vane,-.151,.015,0,.017,.077,.012,orange);
  return (s,dt)=>{
    const wind=wx.wind(s);
    // Arrowhead faces into the wind. Only the cups spin with wind speed.
    if(s.Wind<0){rotor.rotation.y=0;vane.rotation.y=0;return;}
    vane.rotation.y=Math.atan2(wind.dz,-wind.dx);
    rotor.rotation.y=(rotor.rotation.y+wind.speed*2*dt)%(2*Math.PI);
  };
}
function gauge(bench,root){
  root.clear();
  tube(root,0,.015,0,.092,.03,navy);
  const collector=.094,inner=collector/Math.sqrt(10);
  glass(tube(root,0,.166,0,.097,.273),.125);
  glass(tube(root,0,.157,0,inner+.003,.25),.26);
  const mouth=fit(root,new T.CylinderGeometry(collector,inner,.049,48,1,true),steel,0,.303,0);
  mouth.material.side=T.DoubleSide;
  collar(root,collector,.329,navy,.006);
  collar(root,.095,.031,steel,.005);
  const water=tube(root,0,.037,0,inner,1,0x188ac2,0);
  water.name='GaugeWater';
  const scale=texture(bench,198,512,g=>{
    g.fillStyle='#f2f4e4';g.fillRect(0,0,198,512);
    g.font='bold 43px sans-serif';g.textAlign='left';g.fillStyle='#18384c';
    for(let j=0;j<=8;j++){
      const y=466-j*49.23;
      g.fillRect(0,y,j%2?35:59,5);
      if(!(j%2))g.fillText((j*.1).toFixed(1),76,y+15);
    }
    g.font='bold 37px sans-serif';g.fillText('mm',56,41);
  });
  face(root,scale,.061,.143,.035,.096,.26);
  return water;
}

function cluster(root,n,geometry,scatter){
  const batch=new T.InstancedMesh(geometry,new T.MeshStandardMaterial({roughness:.93}),n);
  const m=new T.Object3D(),color=new T.Color();
  for(let i=0;i<n;i++){
    const tone=scatter(i,m);
    m.updateMatrix();batch.setMatrixAt(i,m.matrix);batch.setColorAt(i,color.setHex(tone));
  }
  batch.raycast=()=>{};root.add(batch);return batch;
}
function tree(asset,p,x,y,z,r=1){
  const root=group(p,x,y,z);
  root.scale.setScalar(r);
  if(asset){
    root.rotation.y=x*17;
    root.add(asset.clone());
    return;
  }
  const bark=0x725035;
  fit(root,new T.CylinderGeometry(.015,.031,.29,12),bark,0,.145,0,0);
  for(let i=0;i<6;i++){
    const branch=group(root);
    branch.rotation.y=i*2.4;
    tube(branch,.048,.21+i*.014,0,.011,.18,bark,0).rotation.z=-.72;
  }
  cluster(root,56,new T.IcosahedronGeometry(1,0),(i,m)=>{
    const t=i/55,radius=.12*Math.sqrt(1-(2*t-1)**2);
    m.position.set(radius*Math.cos(i*2.4),.256+.165*t,radius*Math.sin(i*2.4));
    m.scale.set(.052+.015*Math.sin(i),.044,.048+.01*Math.cos(i));
    m.rotation.set(i*.56,i*.8,0);
    return [0x375a30,0x48662f,0x567739,0x799438,0x7c9b3e][Math.floor(4.99*t)];
  });
}
function station({bench,node,model,shade}){
  const display=handMeter(bench,node('Thermo'));
  const rotor=anemometer(node('Wind'));
  const water=gauge(bench,node('Rain'));
  for(let i=29;i<=32;i++)node('Detail'+i).visible=false;
  const tiles=[1,9,19].map(i=>node('Detail'+i));
  const palettes=[
    ['#749147',['#a7b746','#374e29aa','#cadf8277']],
    ['#c4895a',['#f6d9a85b','#945f448e','#9b6240a7']],
    ['#427f99',['#a4ebe834','#1265813d','#d3fcff2c']]
  ];
  // The site models are separated physically from the collection area.
  for(let i=0;i<3;i++){
    const y=.148,tile=tiles[i];
    const map=fleckMap(bench,...palettes[i]);
    const cover=box(model,wx.sites[i],y,-.20,.836,.004,.686,0xffffff);
    Object.assign(cover.material,{map,bumpMap:map,bumpScale:i===2?.001:.003,roughness:i===2?.25:.87});
    tile.material=tile.material.clone();
    tile.material.color.setHex([0x586a37,0x966038,0x608d9b][i]);
  }
  tree(shade,model,-1.164,.15,-.424,.89);
  tree(shade,model,-.66,.15,-.458,.65);
  for(const x of [-.258,.258])box(model,x,.152,-.27,.011,.005,.456,white);
  for(const z of [-.49,-.27,-.047])box(model,0,.152,z,.523,.005,.009,white);
  const center=collar(model,.076,.152,white,.005);center.position.z=-.27;
  const bridge=group(model,.91,.151,-.08);
  for(let i=0;i<11;i++)box(bridge,(i-5)*.072,.007,0,.067,.014,.224,i%3?0xab814e:0xbb985b);
  for(const x of [-.35,.35])for(const z of [-.095,.095])tube(bridge,x,.009,z,.014,.026,0x68543d,0);
  cluster(model,42,new T.DodecahedronGeometry(1),(i,m)=>{
    m.position.set(.51+.0195*i,.155,-.485+.026*Math.sin(i*.56));
    m.rotation.set(i*.22,i*.32,0);m.scale.set(.021+.009*Math.cos(i),.021,.035);
    return [0x847458,0x57533c,0x848464][i%3];
  });
  for(let j=0;j<6;j++){
    const wave=new T.CatmullRomCurve3(Array.from({length:7},(_,i)=>v(.57+.048*j+.045*i,.154,-.38+.039*j+.011*Math.cos(i+j))));
    fit(model,new T.TubeGeometry(wave,18,.002,4,false),0xb0e6eb,0,0,0,0);
  }
  return {water,update(s,dt){
    const i=s.Thermo,f=1-wx.timeFor(s,'Thermo')/60,dh=wx.height(s,0)-1.5;
    if(i<0)display();
    else display([23,27,25][i]-f-.3*dh,[69,53,74][i]+4*f+2*dh);
    rotor(s,dt);
  }};
}

function vaporLayer(bench,model,pressure){
  const cloud=group(model);
  cloud.name='Condensate';
  const map=texture(bench,128,128,g=>{
    const shading=g.createRadialGradient(64,64,2,64,64,64);
    shading.addColorStop(0,'#fff');shading.addColorStop(.45,'#ffffffa0');shading.addColorStop(1,'#fff0');
    g.fillStyle=shading;g.fillRect(0,0,128,128);
  });
  const count=detail(15,25,34);
  const sprites=Array.from({length:count},(_,i)=>{
    const mat=new T.SpriteMaterial({map,transparent:true,depthWrite:false,color:i%3?0xf4fafc:0xd9effb});
    const puff=new T.Sprite(mat);cloud.add(puff);
    return puff;
  });
  return (s,phase)=>{
    const site=pressure?s.Barometer:s.Parcel;
    cloud.visible=s.drops>.008&&(pressure?site>=0:site>=1);
    if(!cloud.visible)return;
    const fog=!pressure&&site===1;
    cloud.position.set((pressure?[-.73,.73]:wx.sites)[site],pressure?.71:fog?.395:.995,pressure?-.33:-.288);
    sprites.forEach((puff,j)=>{
      const a=j*2.399,r=Math.sqrt((j+.5)/count);
      const size=(.17+.061*Math.sin(3*j))*(.7+.6*Math.sqrt(s.drops));
      puff.position.set((pressure?.355:.248)*r*Math.cos(a)+.045*Math.sin(j+phase*.47),
        (fog?.046:.076)*Math.sin(j*2+phase*.38),.125*r*Math.sin(a));
      puff.scale.set(size*1.62,(fog?.62:1)*size,1);
      puff.material.opacity=(fog?.47:.89)*s.drops*25/count;
    });
  };
}
function sponge(bench,wet){
  rounded(wet,0,.015,0,.216,.028,.173,0x197c85);
  const pad=rounded(wet,0,.092,0,.202,.128,.158,0xffe791,.018);
  const map=fleckMap(bench,'#e5b32c',['#83550ae0','#f8de7b','#744904a0'],15,1024);
  Object.assign(pad.material,{map,bumpMap:map,bumpScale:.012,roughness:.86});
  const glaze=new T.Color(0xf4aa40),dry=new T.Color(0xfffeda);
  const cover=rounded(wet,0,.029,0,.222,.021,.185,0x10697c);
  return s=>{
    const f=s.damp??1;
    pad.material.color.copy(dry).lerp(glaze,f*.46);
    pad.scale.y=.48+.52*f;
    pad.position.y=.028+.064*pad.scale.y;
    cover.position.y=.035+.128*pad.scale.y;
  };
}
function condensation({bench,model,node}){
  const meter=handMeter(bench,node('Parcel')),pack=node('Ice');
  rounded(pack,0,.098,0,.194,.185,.137,0x328cbe,.019);
  for(const x of [-.058,0,.058])rounded(pack,x,.099,.07,.04,.137,.018,0x9ae5ef);
  tube(pack,0,.198,0,.029,.019,white,.07);
  const sleeve=rounded(pack,0,.016,0,.213,.16,.169,navy,.015);
  const lid=group(model,-.91,.17,-.294);
  fit(lid,new T.CylinderGeometry(.175,.138,.18,48),steel,0,.09,0,.64);
  tube(lid,0,.196,0,.184,.023,0xd1dadd);
  collar(lid,.18,.205,0x738d8f,.007);
  collar(lid,.138,.01,rubber,.007);
  box(model,.91,.61,-.423,.62,.033,.036,steel);
  tube(model,.91,.645,-.423,.034,.062,navy);
  for(const x of [.64,1.18])box(model,x,.644,-.25,.029,.024,.38,steel);
  const wet=sponge(bench,node('Wet')),fog=vaporLayer(bench,model,false);
  return {update(s,dt,phase){
    const {site,nowRh}=wx.air(s);
    if(site<0)meter();else meter(s.t,nowRh,site===0);
    sleeve.scale.y=.13+.87*(1-wx.cooling(s));
    sleeve.position.y=.006+.08*sleeve.scale.y;
    wet(s);fog(s,phase);
  }};
}

function pressureMap({bench,model,node,shade}){
  const barometer=node('Barometer'),lever=node('Lift');
  barometer.clear();
  rounded(barometer,0,.022,0,.195,.04,.128,navy);
  tube(barometer,0,.086,0,.024,.112,steel);
  const mount=group(barometer,0,.168,0);
  mount.rotation.x=-.43;
  const set=dial(bench,mount,0,0,0,980,1040,'hPa',.216);
  const wet=sponge(bench,node('Wet'));
  const clouds=vaporLayer(bench,model,true);
  // A small, capped cylinder. Only the piston moves, keeping a volume
  // proportional to the modelled expansion ratio.
  tube(lever,0,.018,0,.092,.036,navy);
  glass(tube(lever,0,.16,0,.072,.25),.26);
  for(const y of [.038,.278])collar(lever,.071,y,steel,.009);
  for(let j=0;j<10;j++)box(lever,.018,.069+j*.021,.071,j%2?.025:.049,.003,.003,navy);
  const piston=group(lever,0,.22,0,'PistonRod');
  tube(piston,0,0,0,.069,.022,rubber);
  tube(piston,0,.072,0,.021,.125,steel);
  tube(piston,0,.138,0,.096,.029,orange,.08);
  collar(piston,.084,.151,white,.004);
  const gas=tube(lever,0,.135,0,.065,1,0x45b3d1,0);
  Object.assign(gas.material,{opacity:.34,transparent:true,depthWrite:false});
  for(const child of model.children){
    if(child.name.startsWith('Detail')&&child.position.y>.49)child.visible=false;
  }
  for(let i=0;i<2;i++){
    const x=i?.73:-.73;
    box(model,x,.137,-.218,.94,.118,.705,0x628447);
    box(model,x,.196,-.277,.928,.006,.338,0x78964c);
    box(model,x,.192,.01,.89,.022,.183,0xc4b799);
    for(let j=0;j<3;j++){
      node('Detail'+(2+15*i+j*2)).visible=false;
      node('Detail'+(3+15*i+j*2)).visible=false;
      const house=group(model,x+(j-1)*.226,.199,-.278);
      box(house,0,.068,0,.189,.136,.147,[0xeed5a9,0xf3e9d9,0xb4d6d8][j]);
      for(const sign of [-1,1]){
        box(house,0,.169,.047*sign,.214,.017,.13,j===1?0x475865:0xa14926).rotation.x=.62*sign;
        box(house,sign*.056,.072,.075,.036,.05,.006,navy);
      }
      box(house,0,.041,.075,.047,.082,.007,0x744830);
      box(house,-.063,.197,-.04,.033,.078,.033,steel);
    }
    for(const sign of [-1,1])tree(shade,model,x+sign*.393,.193,-.367,.456);
  }
  return {update(s,dt,phase){
    const {site}=wx.air(s),position=wx.lift(s);
    set(wx.ambient[site]);wet(s);clouds(s,phase);
    const intended=295.15/(295.15-(position>=0?8:4)*position);
    const height=.185*intended**2.5;
    gas.scale.y=height;gas.position.y=.04+height/2;
    piston.position.y=.051+height;
    gas.material.color.setHex(s.down?0xff9754:0x41bddf);
  }};
}

function seaBreeze({bench,model,node}){
  // Retain GLB tool identities. Replace the old sphere with a reflector,
  // socket, bulb and slider on a supported gantry.
  const lamp=node('Lamp'),shade=node('Shade');
  lamp.scale.setScalar(1);
  lamp.geometry=new T.CylinderGeometry(.041,.173,.115,48,1,true);
  lamp.material=lamp.material.clone();lamp.material.side=T.DoubleSide;
  lamp.material.metalness=.48;lamp.material.roughness=.28;
  collar(lamp,.174,-.057,steel,.009);
  tube(lamp,0,.087,0,.053,.064,navy);
  const bulb=fit(lamp,new T.SphereGeometry(.071,24,16),0xfff1ca,0,-.034,0,.08);
  box(lamp,0,.116,0,.147,.048,.068,navy);
  const switchBox=rounded(lamp,0,.12,.04,.094,.038,.029,orange);
  for(const x of [-1.025,1.025]){
    tube(model,x,.111,-.48,.088,.062,navy);
    tube(model,x,.565,-.48,.022,1,steel);
    box(model,x,1.067,-.342,.03,.039,.314,steel);
    box(model,x,.638,-.357,.032,.037,.29,steel);
    tube(model,x,.64,-.48,.035,.074,navy);
  }
  box(model,0,.64,-.446,2.12,.028,.028,steel);
  box(model,0,1.075,-.2,2.09,.027,.031,steel);
  for(const id of ['Detail11','Detail12'])node(id).visible=false;
  shade.scale.setScalar(1);shade.geometry=new T.BoxGeometry(1,.033,.432);
  shade.material=shade.material.clone();shade.material.roughness=.64;
  box(shade,0,.016,0,.986,.005,.42,steel);
  for(const x of [-.459,.459])box(shade,x,0,0,.048,.044,.444,navy);
  box(shade,0,.023,.213,.177,.042,.073,navy);
  box(shade,0,.025,-.224,.148,.068,.061,0x556573);
  const sand=node('Detail3');
  const map=fleckMap(bench,'#f0d093',['#e3d2a2','#7c582c','#c29d66','#b77842','#fff2d9']);
  sand.geometry=new T.CylinderGeometry(1,1,1,58);sand.material=sand.material.clone();
  Object.assign(sand.material,{map,bumpMap:map,bumpScale:.004,roughness:.97,metalness:0});
  sand.material.color.setHex(0xffffff);
  const water=node('Detail8');water.material=water.material.clone();
  Object.assign(water.material,{roughness:.12,transparent:true,opacity:.82});
  water.material.color.setHex(0x39accd);
  for(let i=0;i<2;i++){
    const basin=node('Basin'+i),cap=node('Detail'+(4+5*i));
    glass(node('Detail'+(2+5*i)),.31);
    collar(basin,.339,.17,steel,.008);collar(basin,.335,.01,0x679396,.007);
    glass(cap,.5);
    const stem=node('Mercury'+i);
    stem.material=stem.material.clone();stem.material.color.setHex(0xca3118);
    fit(basin,new T.SphereGeometry(.022,14,10),0xb32718,.21,.146,-.061,.12);
    const ticks=texture(bench,128,640,g=>{
      g.fillStyle='#f9edd3';g.fillRect(0,0,128,640);
      g.fillStyle='#212a37';g.font='bold 37px sans-serif';
      for(let j=10;j<=38;j++){
        const y=612-(j-10)*20;
        g.fillRect(0,y,j%5?22:46,4);
        if(!(j%5))g.fillText(String(j),52,y+13);
      }
      g.fillText('°C',34,38);
    });
    face(basin,ticks,.264,.325,-.07,.077,.384);
    box(basin,.263,.323,-.083,.081,.39,.021,white);
  }
  return {update(s){
    bulb.material.emissive.setHex(0xff881a);
    bulb.material.emissiveIntensity=s.on?2.5*(s.power??1):0;
    switchBox.rotation.z=s.on?-.21:.21;
    lamp.material.color.setHex(s.on?0xe6b65e:0x89786a);
  }};
}

export async function mountWeatherKit(ctx){
  if(ctx.q==='station'||ctx.q==='pressure-map')ctx.shade=await exhibitMesh(ctx.bench,'zelkova');
  finishTray(ctx.bench,ctx.node('Tray'),ctx.model);
  return ({station,'dew-fog-cloud':condensation,'sea-breeze':seaBreeze,'pressure-map':pressureMap})[ctx.q](ctx);
}
