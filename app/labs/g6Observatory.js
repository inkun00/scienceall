import * as T from 'three';
import { ink,steel,cream,orange,graphite,fit,collar,block,soft,cylinder,lathe,group,glass,cable,decal,
  texture,lettering,lcd,copies } from './precisionParts.js';
import { sunPath,degree,tau,village,starAngle,solidScale,seasonAt,benchPoint,stationNames,clockLabel } from '../physics/earthMotion.js';
import { drawChart } from './g6SkyChart.js';

const brass=0xbe9354,dark=0x21303b,green=0x228878,top=-Math.PI/2;
const range=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
const small=(parent,x,y,z,r,h,color)=>cylinder(parent,x,y,z,r,h,color,.37);
export const timeRail={length:1.86,z:1.072,y:.147};
export const dialY=.124;
export function arcPosition(minute){
  const {x,y,z}=sunPath(minute/60);
  return new T.Vector3(x*1.025,dialY+y*1.025,z*1.025-.08);
}
function base(bench,root){
  const grain=texture(bench,768,432,(c,w,h)=>{
    c.fillStyle='#ffe4bc';c.fillRect(0,0,w,h);
    for(let j=0;j<760;j++){
      c.beginPath();
      for(let x=0;x<=w;x+=4)c.lineTo(x,.57*j+Math.sin(j*.135+x*.02)*1.72+2*Math.sin(.0054*x+.026*j));
      c.lineWidth=.32+(j%3)*.12;c.strokeStyle=j%11===0?'#fefee6':j%4?'#d5b996':'#d7b990';c.stroke();
    }
  });
  const tray=soft(root,0,.042,0,2.947,.066,2.483,0x83513d,.031);
  tray.material.map=grain;tray.name='Tray';
  for(const sign of [-1,1]){
    block(root,sign*1.443,.077,0,.012,.004,2.407,brass,.71);
    block(root,0,.077,sign*1.202,2.887,.004,.012,brass,.71);
    for(const side of [-1,1]){
      const t=small(root,side*1.344,.08,sign*1.117,.027,.008,brass);
      block(t,0,.004,0,.038,.002,.006,graphite);
      t.rotation.y=.36*sign;
    }
  }
}
function slider(bench,root,kind,action){
  const day=kind==='sun-path',globe=kind==='day-night';
  const {length:w,y,z}=timeRail;
  soft(root,0,.111,z,2.247,.067,.212,ink,.018);
  block(root,0,.146,z,.02+w,.018,.023,dark);
  cylinder(root,0,.161,z,.012,w+.081,steel).rotation.z=top;
  const n=day?8:globe?12:6;
  copies(root,new T.BoxGeometry(),range(4*n+1,j=>[(j/(4*n)-.5)*w,.146,z+.048,j%4?0xb2b9aa:brass,.005,.002,j%4?.031:.06]));
  decal(bench,root,0,.149,z-.062,w+.18,.071,(c,W,H)=>{
    c.fillStyle='#ffefd4';c.font='bold 54px system-ui';c.textAlign='center';c.textBaseline='middle';
    for(let i=0;i<=n;i++){
      const label=day?8+i:globe?(12+2*i)%24:i+' h';
      c.fillText(label,W*(.5+(i/n-.5)*w/(w+.18)),H*.5,W/n*.8);
    }
  },top,1960,72);
  const m=action(group(root,-w/2,y,z,'Time'));
  soft(m,0,.038,0,.132,.067,.156,brass,.019);
  soft(m,0,.07,0,.143,.026,.113,green,.008);
  block(m,0,.085,0,.009,.004,.138,cream);
  for(let i=-3;i<=3;i++)if(i)block(m,i*.017,.083,0,.004,.005,.086,ink);
  return a=>{
    const v=a.p.value;
    m.position.x=w*((day?(v-480)/480:globe?v/1440:v/360)-.5);
  };
}
function text(c,s,x,y,h,color='#274047',w=220){
  c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';
  c.font='bold '+h+'px system-ui,sans-serif';c.fillText(s,x,y,w);
}
function engrave(c,w){
  c.save();c.translate(w/2,w/2);c.scale(w/2000,w/2000);
  c.beginPath();c.arc(0,0,996,0,tau);c.fillStyle='#eee8d3';c.fill();
  c.strokeStyle='#6a9694';
  for(let j=1;j<=9;j++){
    c.lineWidth=j%5?2:4;
    c.beginPath();c.arc(0,0,100*j,0,tau);c.stroke();
    text(c,j*10,0,j*100-19,40);
  }
  c.lineWidth=3;
  for(let j=0;j<360;j++){
    const u=Math.cos(j*degree),v=Math.sin(j*degree);
    const r=j%45===0?25:j%10===0?900:j%5===0?921:940;
    c.beginPath();c.moveTo(u*r,v*r);c.lineTo(u*963,v*963);c.stroke();
  }
  for(const [label,x,y] of [['동',844,0],['서',-844,0],['북',0,-844],['남',0,844]]){
    c.beginPath();c.arc(x,y,62,0,tau);c.fillStyle=label==='북'?'#94381c':'#164052';c.fill();
    text(c,label,x,y,71,'#fffdec');
  }
  text(c,'cm',79,557,43);
  c.restore();
}
function solarInstrument(bench,root,action,sunMap){
  const time=slider(bench,root,'sun-path',action);
  const dial=group(root,0,0,-.08,'Dial');
  small(dial,0,.093,0,1.034,.034,brass);
  small(dial,0,.116,0,1.013,.013,cream);
  collar(dial,1.013,.123,brass,.008);
  const face=decal(bench,dial,0,.123,0,2,2,engrave,top,1600,1600);face.material.alphaTest=.25;
  face.renderOrder=1;
  const rod=action(group(dial,0,dialY,0,'Rod'));
  small(rod,0,.011,0,.039,.022,brass);
  const shaft=small(rod,0,.15,0,.015,1,graphite);
  const cap=group(rod,0,.30,0);
  small(cap,0,-.018,0,.023,.036,orange);collar(cap,.021,-.023,brass,.004);
  const shadow=block(dial,0,dialY+.002,0,.034,.003,1,dark);
  shadow.name='Shadow';
  shadow.material.dispose();
  shadow.material=new T.MeshBasicMaterial({color:0x263649,transparent:true,opacity:.84,depthWrite:false});
  shadow.renderOrder=3;
  const arc=range(49,i=>arcPosition(480+10*i));
  fit(root,new T.TubeGeometry(new T.CatmullRomCurve3(arc),80,.009,10),brass,0,0,0,.63);
  for(const t of [480,960]){
    const p=arcPosition(t);
    small(root,p.x,(p.y+.075)/2,p.z,.016,p.y-.075,steel);
    small(root,p.x,.109,p.z,.043,.055,brass);
  }
  for(let j=0;j<=8;j++){
    const p=arcPosition(480+j*60);
    const tick=small(root,p.x,p.y,p.z,.018,.041,steel);
    const d=arcPosition(Math.min(960,481+j*60)).sub(arcPosition(Math.max(480,479+j*60))).normalize();
    tick.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d);
  }
  const solar=action(group(root,0,0,0,'Sun'));
  const ball=new T.Mesh(new T.SphereGeometry(.09,48,28),new T.MeshBasicMaterial({map:sunMap,color:0xffefbe,toneMapped:false}));
  solar.add(ball);
  const panel=group(root,-1.215,.112,-.671);
  soft(panel,0,0,0,.393,.064,.444,dark);
  lettering(bench,panel,0,.035,-.119,.303,.094,'태양시',top,'#ffe8bb');
  const clock=lcd(bench,panel,0,.051,.032,.319,.11,-1.29);
  const measure=group(root,1.213,.112,-.671);
  soft(measure,0,0,0,.389,.064,.444,dark);
  lettering(bench,measure,0,.035,-.119,.307,.094,'막대 높이',top,'#ffe8bb');
  const cm=lcd(bench,measure,0,.051,.032,.309,.11,-1.29);
  return a=>{
    const {value,parameter}=a.p, h=parameter/100;
    const s=sunPath(value/60,h);
    solar.position.copy(arcPosition(value));time(a);
    shaft.scale.y=h;shaft.position.y=h/2;cap.position.y=h;
    shadow.position.set(s.shadowX/2,dialY+.002,s.shadowZ/2);
    shadow.rotation.y=Math.atan2(s.shadowX,s.shadowZ);shadow.scale.z=s.length;
    clock(clockLabel(value));cm(parameter+' cm');
  };
}

function polarInstrument(bench,root,action){
  const time=slider(bench,root,'star-path',action);
  const frame=group(root,0,.971,-.179,'Plate');
  frame.rotation.x=-.396;
  for(const s of [-1,1]){
    const foot=group(root,.661*s,.075,-.179);
    soft(foot,0,.037,0,.278,.074,.817,graphite,.023);
    small(foot,0,.43,0,.046,.77,steel);
    small(foot,0,.127,0,.061,.21,brass);
    soft(foot,0,.864,0,.162,.134,.185,dark);
  }
  const disk=action(group(frame,0,0,0,'Sky'));
  const rim=group(disk,0,0,0);rim.rotation.x=Math.PI/2;
  small(rim,0,0,0,.911,.079,ink);
  collar(rim,.891,.04,brass,.022);
  collar(rim,.852,.049,steel,.012);
  copies(rim,new T.BoxGeometry(),range(120,i=>{
    const a=tau*i/120;
    return [.906*Math.sin(a),.027,.906*Math.cos(a),brass,.012,.05,.017,0,a,0];
  }),.62);
  const face=decal(bench,disk,0,0,.052,1.705,1.705,null,0,1280,1280);
  face.material.alphaTest=.14;
  // Transparent pixels around a circular chart must not catch empty-space drags.
  face.geometry.dispose();face.geometry=new T.CircleGeometry(.852,120);
  const map=face.material.map,ctx=map.image.getContext('2d');
  const meter=group(root,1.07,.134,.211);
  soft(meter,0,0,0,.567,.118,.416,dark,.024);
  lettering(bench,meter,0,.061,-.093,.433,.089,'경과 시간',top,'#fff8d8');
  const clock=lcd(bench,meter,0,.091,.046,.459,.144,-1.11);
  const side=group(root,-1.095,.131,.256);
  soft(side,0,0,0,.535,.101,.445,ink,.026);
  lettering(bench,side,0,.053,-.108,.409,.1,'회전 각도',top,'#fff8d8');
  const angle=lcd(bench,side,0,.092,.048,.423,.136,-1.12);
  let last;
  return a=>{
    const {value,lines,trails,reticle}=a.p;
    time(a);
    clock(clockLabel(value));angle(starAngle(value/60).toFixed(1)+'°');
    const key=[value,lines,trails,...reticle].join('|');
    if(last===key)return;
    last=key;drawChart(ctx,map.image.width,a.q,a.p);map.needsUpdate=true;
  };
}

// A distant solar source. The globe, the pin, and the meter share the
// same world-space normal·light term. The slight blue rim is illustrative.
export function worldGlobe(parent,dayMap,cloudMap){
  const material=new T.ShaderMaterial({
    uniforms:{dayMap:{value:dayMap},cloudMap:{value:cloudMap},
      towardSun:{value:new T.Vector3(-1,0,0)},power:{value:1}},
    vertexShader:`
      varying vec3 vWorld;
      varying vec3 normalWorld;
      varying vec2 vUv;
      void main(){
        vWorld=(modelMatrix*vec4(position,1.0)).xyz;
        normalWorld=normalize(mat3(modelMatrix)*normal);
        vUv=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.0);
      }`,
    fragmentShader:`
      uniform sampler2D dayMap;
      uniform sampler2D cloudMap;
      uniform vec3 towardSun;
      uniform float power;
      varying vec3 vWorld;
      varying vec3 normalWorld;
      varying vec2 vUv;
      void main(){
        vec3 n=normalize(normalWorld),v=normalize(cameraPosition-vWorld);
        float incidence=dot(n,towardSun);
        float light=max(0.,incidence)*power;
        vec3 ground=texture2D(dayMap,vUv).rgb;
        float ocean=smoothstep(.008,.037,ground.b-ground.r);
        float cloud=texture2D(cloudMap,vUv).r;
        vec3 colour=mix(ground,vec3(.93,.96,1.),.76*cloud);
        float glint=pow(max(0.,dot(reflect(-towardSun,n),v)),48.)*ocean;
        float rim=pow(1.-clamp(dot(n,v),0.,1.),2.56);
        colour=colour*(.029+1.83*light)+vec3(.16,.17,.18)*glint*light;
        colour+=vec3(.075,.28,.59)*rim*(.12+power*smoothstep(-.12,.54,incidence));
        gl_FragColor=vec4(colour,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const planet=new T.Mesh(new T.SphereGeometry(1,112,64),material);
  planet.name='Surface';parent.add(planet);
  return planet;
}
function dayInstrument(bench,root,action,maps){
  const time=slider(bench,root,'day-night',action);
  const pivot=group(root,.423,.741,-.124,'Axis');
  const globe=action(group(pivot,0,0,0,'Globe'));
  const planet=worldGlobe(globe,maps.earth,maps.cloud);
  planet.scale.setScalar(.533);
  const pin=action(group(pivot,0,0,0,'Village'));
  small(pin,0,.018,0,.014,.042,dark);
  const beacon=new T.Mesh(new T.SphereGeometry(.038,24,20),new T.MeshBasicMaterial({color:0xff693c,toneMapped:false}));
  beacon.position.y=.056;pin.add(beacon);
  collar(pin,.032,.03,cream,.005);
  const base=group(root,.423,.075,-.124);
  lathe(base,[[0,0],[.363,0],[.37,.035],[.36,.056],[.173,.082],[.068,.102],[.041,.156],[0,.16]],dark,.58);
  collar(base,.35,.043,brass,.011);
  small(base,0,.667,0,.018,1.133,brass);
  small(base,0,1.258,0,.029,.041,brass);
  const meridian=fit(pivot,new T.TorusGeometry(.636,.013,8,96,Math.PI),brass,0,0,-.014,.62);
  meridian.rotation.z=-Math.PI/2;
  copies(pivot,new T.BoxGeometry(),range(37,i=>{
    const a=(i-18)*5*degree;
    return [.636*Math.cos(a),.636*Math.sin(a),-.005,i%3?steel:ink,i%3?.018:.039,.006,.007,0,0,a];
  }));
  const stand=group(root,-1.016,.075,-.124);
  soft(stand,0,.036,0,.632,.078,.462,graphite,.035);
  small(stand,0,.362,0,.032,.602,steel);
  small(stand,0,.155,0,.047,.174,dark);
  const lamp=action(group(root,-1.016,.741,-.124,'Lamp'));
  const housing=group(lamp,0,0,0);housing.rotation.z=top;
  small(housing,0,-.141,0,.171,.216,ink);
  small(housing,0,-.265,0,.089,.056,steel);
  for(let j=0;j<6;j++)collar(housing,.169,-.228+j*.027,graphite,.009);
  lathe(housing,[[.093,-.094],[.184,-.046],[.211,.12],[.214,.164],[.201,.176],[.184,.132],[.137,.02],[.087,-.034]],brass,.62);
  const bulb=new T.Mesh(new T.CylinderGeometry(.194,.171,.026,48),new T.MeshBasicMaterial({color:0xffedaa,toneMapped:false}));
  bulb.position.y=.16;housing.add(bulb);
  const power=group(lamp,0,-.553,.284);
  soft(power,0,0,0,.332,.098,.208,ink,.02);
  const toggle=soft(power,0,.056,0,.152,.041,.097,orange,.011);
  cable(stand,[[-.246,.603,0],[-.284,.357,-.003],[-.221,.084,.052],[-.131,.049,.21],[0,.112,.243]],.011,dark);
  const rays=[];
  for(let j=-2;j<=2;j++){
    const y=j*.078,xend=.423-Math.sqrt(.533**2-y*y);
    const start=-.806,len=xend-start;
    const ray=glass(small(root,start+len/2,.741+y,-.124,.004,len,0xffdd79),.64);
    ray.rotation.z=top;
    const tip=fit(root,new T.ConeGeometry(.017,.064,16),0xffcf4d,start+len*.56,.741+y,-.124);
    tip.rotation.z=top;rays.push(ray,tip);
  }
  const meter=group(root,.461,.126,.586);
  soft(meter,0,0,0,.984,.104,.281,ink,.023);
  const display=lcd(bench,meter,0,.081,.002,.853,.163,-1.025);
  lettering(bench,root,-1.011,.083,.474,.593,.124,'조명 전원',top,'#fff7cf');
  return a=>{
    const {parameter,lamp,value}=a.p;
    const s=village(value/4,parameter,lamp);
    time(a);
    // Both classroom sites lie on the same meridian.
    globe.rotation.y=Math.PI+(value/4-127)*degree;
    pin.position.set(s.x,s.y,s.z).multiplyScalar(.533);
    pin.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),pin.position.clone().normalize());
    planet.material.uniforms.power.value=lamp?1:0;
    bulb.material.color.setHex(lamp?0xfff0a6:0x4a5f6c);
    toggle.rotation.x=lamp?.29:-.29;
    rays.forEach(ray=>ray.visible=lamp&&a.p.lines);
    display(s.time+' · '+s.phase+' '+(100*s.light).toFixed(1)+'%');
  };
}

function orbitalInstrument(bench,root,space,action,maps){
  const deck=group(root,0,.075,0,'Calendar');
  small(deck,0,.012,0,1.116,.024,ink);
  collar(deck,1.096,.026,brass,.018);
  collar(deck,.942,.028,brass,.005);
  lathe(deck,[[0,.008],[.203,.008],[.208,.036],[.129,.078],[.037,.101],[.031,.157],[0,.161]],brass,.6);
  const path=range(361,j=>{const p=benchPoint(j);return new T.Vector3(p.x,.033,p.z);});
  fit(deck,new T.TubeGeometry(new T.CatmullRomCurve3(path),180,.021,9),brass);
  const seasonCards=[];
  for(let i=0;i<4;i++){
    const {x,z}=benchPoint(i*90);
    const socket=small(deck,x,.038,z,.124,.032,steel);
    socket.name='Station'+i;
    collar(deck,.117,.056,brass,.006).position.set(x,.056,z);
    lettering(bench,deck,x*1.40,.03,z*1.40,.296,.134,stationNames[i],top,'#ffefb6');
  }
  copies(deck,new T.BoxGeometry(),range(120,i=>{
    const a=i*tau/120;
    return [1.017*Math.sin(a),.026,1.017*Math.cos(a),i%10?cream:brass,i%10?.005:.012,.003,i%10?.035:.102,0,a,0];
  }));
  const worlds=group(space,0,.533,0,'Ecliptic');
  const star=group(worlds,0,0,0,'Sun');
  const globe=new T.Mesh(new T.SphereGeometry(1,72,44),new T.MeshBasicMaterial({map:maps.sun,color:0xffeee3,toneMapped:false}));
  star.add(globe);
  const glow=texture(bench,192,192,(c,w,h)=>{
    const g=c.createRadialGradient(w/2,h/2,w*.18,w/2,h/2,w*.5);
    g.addColorStop(0,'#ffbe6c88');g.addColorStop(.26,'#ff991a33');g.addColorStop(1,'#ff8d1900');
    c.fillStyle=g;c.fillRect(0,0,w,h);
  });
  const corona=new T.Sprite(new T.SpriteMaterial({map:glow,transparent:true,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending}));
  corona.scale.setScalar(5.1);star.add(corona);
  const carrier=action(group(worlds,0,0,0,'Earth'));
  const axis=group(carrier,0,0,0,'SpinAxis');
  axis.rotation.x=23.44*degree;
  const earth=worldGlobe(axis,maps.earth,maps.cloud);
  const locator=new T.Mesh(new T.RingGeometry(.059,.067,60),new T.MeshBasicMaterial({color:0x69fbdb,side:T.DoubleSide,
    depthWrite:false,transparent:true,toneMapped:false}));
  locator.name='EarthLocator';
  carrier.add(locator);
  const pick=new T.Mesh(new T.SphereGeometry(.105,24,14),new T.MeshBasicMaterial({color:0x81cdb9,transparent:true,opacity:0,depthWrite:false}));
  pick.name='EarthPointer';carrier.add(pick);
  const lineMat=new T.LineBasicMaterial({color:0x72badb,transparent:true,opacity:.68});
  const trace=new T.Line(new T.BufferGeometry().setFromPoints(range(721,i=>{
    const s=seasonAt(i*.5);
    return new T.Vector3(1.036*s.x*s.au,0,1.036*s.z*s.au);
  })),lineMat);
  worlds.add(trace);
  const sight=new T.ArrowHelper(new T.Vector3(1,0,0),new T.Vector3(),.36,0xffd569,.082,.065);
  worlds.add(sight);
  const centreline=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3(1,0,0)]),
    new T.LineDashedMaterial({color:0xffe1a9,dashSize:.043,gapSize:.029,transparent:true,opacity:.49}));
  centreline.computeLineDistances();worlds.add(centreline);
  const tag=(title,w,h,color='#e4faff',bg='')=>{
    const face=lettering(bench,worlds,0,0,0,w,h,title,0,color,bg);
    face.material.depthTest=false;face.renderOrder=8;
    return face;
  };
  const target=tag('지구',.262,.097,'#8af4dc','#0c2536');
  const solar=tag('태양',.263,.095,'#ffda88','#271e11');
  const ring=new T.Mesh(new T.RingGeometry(.037,.041,48),new T.MeshBasicMaterial({color:0xffbf7d,side:T.DoubleSide,toneMapped:false}));
  worlds.add(ring);
  for(let i=0;i<4;i++){
    const s=seasonAt(90*i);
    const station=group(worlds,1.036*s.au*s.x,0,1.036*s.au*s.z,'Point'+i);
    const border=new T.Mesh(new T.RingGeometry(.134,.138,72),new T.MeshBasicMaterial({
      color:0x6195a7,toneMapped:false,side:T.DoubleSide,transparent:true,opacity:.85}));
    border.rotation.x=top;station.add(border);
    const label=tag(stationNames[i],.412,.19,'#eefbff');
    label.name='SeasonLabel'+i;
    label.position.set(s.x*1.331,.03,s.z*1.314);
    seasonCards.push({label,station,border});
  }
  lettering(bench,deck,0,.031,.324,.544,.123,'공전 고리',top,'#daf7ff');
  const selection=glass(cylinder(deck,0,.061,0,.112,.009,0x88ffd7),.75);
  const axisY=new T.Vector3(0,1,0);
  return a=>{
    const {p,model}=a,benchMode=p.mode==='bench',real=p.mode==='scale';
    const s=seasonAt(p.value,p.parameter),r=solidScale(p.value,p.mode,p.focus,p.zoom);
    const camera=bench.camera;
    root.visible=benchMode;worlds.position.y=benchMode?0:.533;
    star.position.set(r.sx,benchMode?.348:0,r.sz);star.scale.setScalar(r.sunRadius);
    corona.visible=!benchMode;
    if(benchMode)carrier.position.set(model.x,model.y,model.z);
    else carrier.position.set(r.ex,0,r.ez);
    const sunDir=star.position.clone().sub(carrier.position);
    sunDir.y=0;
    if(sunDir.lengthSq()<1e-10)sunDir.set(-1,0,0);
    sunDir.normalize();
    earth.scale.setScalar(r.earthRadius);
    earth.rotation.y=(180+s.ra+(p.parameter-12)*15-127)*degree;
    earth.material.uniforms.towardSun.value.copy(sunDir);
    earth.material.uniforms.power.value=benchMode&&p.off?.25:1;
    locator.visible=real&&r.earthRadius<.043;
    locator.quaternion.copy(camera.quaternion);
    pick.scale.setScalar(benchMode?.88:1);
    trace.visible=!benchMode&&r.zoom<=7;
    trace.scale.setScalar(r.zoom);trace.position.set(r.sx,0,r.sz);
    const out=sunDir.clone().negate();
    sight.visible=!p.off&&p.lines&&r.zoom<=3;
    sight.position.copy(carrier.position);sight.setDirection(out);
    sight.setLength(benchMode?.265:.202,.049,.044);
    centreline.visible=!benchMode&&p.lines&&r.zoom<4;
    centreline.position.copy(star.position);
    centreline.rotation.y=p.value*degree;
    centreline.scale.x=r.zoom*1.036*s.au;
    const distant=!benchMode&&(p.zoom===0||p.mode==='space');
    // Camera-facing cards have constant depth at all corners. Hide a whole
    // card before a pan or projection zoom could clip part of its lettering.
    const inFrame=face=>{
      const cp=face.position.clone().add(worlds.position).applyMatrix4(camera.matrixWorldInverse);
      if(cp.z>=-camera.near||cp.z<=-camera.far)return false;
      const {width,height}=face.geometry.parameters;
      const projection=camera.projectionMatrix,m=projection.elements;
      const halfWidth=-m[0]*width/(2*cp.z),halfHeight=-m[5]*height/(2*cp.z);
      cp.applyMatrix4(projection);
      return Math.abs(cp.x)+halfWidth<.99&&Math.abs(cp.y)+halfHeight<.99;
    };
    const wide=bench.cameraRig.state.distance/bench.cameraRig.state.homeDistance>.55;
    seasonCards.forEach(({label,station,border},i)=>{
      station.visible=distant&&wide;
      label.visible=station.visible&&inFrame(label);
      label.quaternion.copy(camera.quaternion);
      border.material.color.setHex(s.station===i?0x7dffe5:0x4b7b9a);
    });
    selection.visible=benchMode&&!p.off;
    selection.position.set(.65*s.x*s.au,.061,.65*s.z*s.au);
    const billboard=(thing,body,height,visible)=>{
      thing.visible=visible;thing.quaternion.copy(camera.quaternion);
      thing.position.copy(body.position).addScaledVector(axisY.clone().applyQuaternion(camera.quaternion),height);
      if(visible&&thing!==ring)thing.visible=inFrame(thing);
    };
    billboard(target,carrier,-Math.max(.095,r.earthRadius)-.066,real&&r.earthRadius<.22);
    billboard(solar,star,-Math.max(.054,r.sunRadius)-.068,real&&r.sunRadius<.25);
    billboard(ring,star,0,real&&r.sunRadius<.027);
  };
}

export async function observatoryKit(bench,q){
  const root=group(bench.scene,0,0,0,'Observatory');
  const space=group(bench.scene,0,0,0,'SkyRoom');
  const parts=[];
  const action=m=>{parts.push(m);return m;};
  const maps={};
  const sources=q==='sun-path'?{sun:'sun'}:q==='star-path'?{}:{
    earth:'earth_daymap',cloud:'earth_clouds',...(q==='orbit'&&{sun:'sun',sky:'stars_milky_way'})};
  await Promise.all(Object.entries(sources).map(async([key,name])=>{
    const map=await new T.TextureLoader().loadAsync('/art/solar/'+name+'.jpg');
    if(key!=='cloud')map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=Math.min(4,bench.renderer.capabilities.getMaxAnisotropy());
    if(key==='sky')map.mapping=T.EquirectangularReflectionMapping;
    bench.ownedTex.push(map);maps[key]=map;
  }));
  base(bench,root);
  const render=q==='sun-path'?solarInstrument(bench,root,action,maps.sun):
    q==='star-path'?polarInstrument(bench,root,action):
    q==='day-night'?dayInstrument(bench,root,action,maps):orbitalInstrument(bench,root,space,action,maps);
  return {root,space,parts,sky:maps.sky,render};
}
