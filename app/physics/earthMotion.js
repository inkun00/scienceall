import { AU, bodies, lightSpeed } from './solarSystem.js';

export const earth=bodies[3];
export const sun=bodies[0];
export const degree=Math.PI/180,tau=2*Math.PI;
const {sin,cos,hypot,atan2,abs,round}=Math;
export const cycle=(x,period=360)=>((x%period)+period)%period;
export const clampSky=(v,a,b)=>Math.max(a,Math.min(b,v));
export const stationNames=['봄','여름','가을','겨울'];
export const constellations=['사자자리','백조자리','페가수스자리','오리온자리'];
export const fieldLatitude=37;
export const siderealDaySeconds=86164.09;
export const starAngle=hours=>hours*3600*360/siderealDaySeconds;
export const polarTime=hours=>247.5+starAngle(hours);
export const compass=['북','북북동','북동','동북동','동','동남동','남동','남남동','남','남남서','남서','서남서','서','서북서','북서','북북서'];
export const bearing=d=>compass[cycle(round(d/22.5),16)];
export const pad=v=>String(v).padStart(2,'0');
export const clockLabel=minutes=>pad(Math.floor(cycle(minutes,1440)/60))+':'+pad(cycle(round(minutes),60));

// Convert equatorial coordinates to the observer's ENU basis. Angles are
// degrees, east and north are positive. No refraction, precession or nutation.
export function horizon(ra,dec,lst,latitude=fieldLatitude){
  const H=(lst-ra)*degree,d=dec*degree,p=latitude*degree;
  const east=-cos(d)*sin(H),north=sin(d)*cos(p)-cos(d)*cos(H)*sin(p);
  const up=sin(p)*sin(d)+cos(p)*cos(d)*cos(H);
  return {east,north,up,altitude:Math.asin(clampSky(up,-1,1))/degree,azimuth:cycle(atan2(east,north)/degree)};
}
// HIP 97649 (Altair), J2000 coordinates from the bundled sky catalogue.
export const southStar=hours=>horizon(-62.3042,8.8683,polarTime(hours));

export function sunPath(hour,h=.30){
  // Local apparent solar time at an equinox. +X east, -Z north, +Y up.
  const {east:x,north,up:y,altitude,azimuth}=horizon(0,0,15*(clampSky(hour,8,16)-12));
  const z=-north,shadowX=-h*x/y,shadowZ=-h*z/y;
  return {altitude,azimuth,length:hypot(shadowX,shadowZ),x,y,z,shadowX,shadowZ,
    shadowBearing:cycle(azimuth+180)};
}
export function illuminance(turn,latitude=0){
  return Math.max(0,cos(turn*degree)*cos(latitude*degree));
}
export function dayPhase(turn){
  const dot=cos(turn*degree);
  return abs(dot)<1e-9?'낮밤 경계':dot>0?'낮':'밤';
}
export function village(turn,latitude,lit=true){
  const c=cos(latitude*degree),t=turn*degree;
  const x=-c*cos(t),y=sin(latitude*degree),z=c*sin(t);
  return {x,y,z,light:lit?illuminance(turn,latitude):0,phase:lit?dayPhase(turn):'전원 꺼짐',
    time:clockLabel(round(turn*4)+720),altitude:Math.asin(-x)/degree};
}

// JPL fixed J2000 ellipse of the Earth-Moon barycentre, ignoring lunar wobble.
// Spring equinox (solar longitude = 0) is to the right in this top view.
// Traversal is counter-clockwise as seen from ecliptic north.
export function orbitPhase(angle){
  const i=cycle(round(angle/(Math.PI/2)),4);
  return {i,sky:constellations[i],x:cos(angle),z:-sin(angle)};
}
const semimajor=earth.au*AU;
const trueAtSpring=Math.PI-earth.peri;
function meanAnomaly(v){
  const E=atan2(Math.sqrt(1-earth.e**2)*sin(v),earth.e+cos(v));
  return E-earth.e*sin(E);
}
export function seasonAt(degrees,hour=21){
  const a=cycle(degrees)*degree,v=trueAtSpring+a;
  const distance=semimajor*(1-earth.e**2)/(1+earth.e*cos(v));
  const day=cycle(meanAnomaly(v)-meanAnomaly(trueAtSpring),tau)/tau*earth.period;
  const speed=tau*semimajor/(earth.period*86400)*Math.sqrt(2*semimajor/distance-1);
  const ra=cycle(atan2(sin(a)*cos(earth.tilt),cos(a))/degree);
  const dec=Math.asin(sin(a)*sin(earth.tilt))/degree;
  const lst=cycle(ra+15*(hour-12));
  const phase=orbitPhase(a);
  const nearest=phase.i*90;
  const station=abs(cycle(degrees-nearest+180)-180)<=9?phase.i:null;
  return {...phase,station,day,ra,dec,lst,distance,speed,au:distance/AU,seconds:distance/lightSpeed,
    atNight:horizon(ra+180,-dec,lst),solar:horizon(ra,dec,lst)};
}
export function daysToLongitude(days){
  const M=meanAnomaly(trueAtSpring)+days*tau/earth.period;
  let E=M;
  for(let j=0;j<6;j++)E-=(E-earth.e*sin(E)-M)/(1-earth.e*cos(E));
  const v=atan2(Math.sqrt(1-earth.e**2)*sin(E),cos(E)-earth.e);
  return cycle((v-trueAtSpring)/degree);
}
export function orbitView(x,z){
  const angle=atan2(-z,x);
  const degrees=cycle(angle/degree),place=seasonAt(degrees);
  return abs(hypot(x,z)-.65*place.au)>.085?null:{...place,degrees};
}

export function solidScale(degrees,mode='space',focus='earth',level=0){
  const s=seasonAt(degrees);
  const real=mode==='scale',bench=mode==='bench',r=bench?.65:1.036;
  const zoom=real?Math.pow(focus==='earth'?11000:104,level/100):1;
  const home=real&&focus==='earth'?Math.min(1,level/7):0;
  const factor=r*zoom/AU;
  const dx=s.distance*s.x*factor,dz=s.distance*s.z*factor;
  return {ex:dx*(1-home),ez:dz*(1-home),sx:-dx*home,sz:-dz*home,
    earthRadius:real?factor*earth.radius:bench?.085:.111,
    sunRadius:real?factor*sun.radius:bench?.135:.166,
    unit:1/factor,zoom,centre:home};
}

const base={
  'sun-path':{value:480,parameter:30},
  'star-path':{value:0,parameter:0},
  'day-night':{value:0,parameter:0},
  orbit:{value:0,parameter:21},
};
export const skyTargets={
  'sun-path':[480,720,960],
  'star-path':[0,180,360],
  'day-night':[0,720],
  orbit:[0,90,180,270],
};
const inRange=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max;
function valid(q,value,parameter){
  if(!Number.isInteger(parameter)||!Number.isFinite(value))return false;
  switch(q){
    case 'sun-path':return Number.isInteger(value)&&inRange(value,480,960)&&inRange(parameter,10,40);
    case 'star-path':return Number.isInteger(value)&&inRange(value,0,360)&&parameter===0;
    case 'day-night':return Number.isInteger(value)&&inRange(value,0,1439)&&inRange(parameter,-65,65);
    case 'orbit':return value>=0&&value<360&&inRange(parameter,20,24);
    default:return false;
  }
}
export function sighting(q,value,parameter){
  if(!valid(q,value,parameter))return null;
  const i=skyTargets[q].indexOf(value);
  if(q==='sun-path'){
    if(i<0)return null;
    const s=sunPath(value/60,parameter/100);
    return {i,text:'태양 '+bearing(s.azimuth)+'쪽 · 그림자 '+parameter+' cm 막대 · '+bearing(s.shadowBearing)+'쪽 '+(100*s.length).toFixed(1)+' cm'};
  }
  if(q==='star-path'){
    if(i<0)return null;
    return {i,text:'알타이르 '+bearing(southStar(value/60).azimuth)+'쪽 · 북쪽 별판 '+starAngle(value/60).toFixed(1)+'° · 북극성은 극 가까이'};
  }
  if(q==='day-night'){
    const p=village(value/4,parameter);
    if(abs(cos(value*degree/4))<.32)return null;
    return {i:p.x<0?0:1,text:latitudeName(parameter)+' · '+p.time+' · '+p.phase+' '+(100*p.light).toFixed(1)+'%'};
  }
  const s=seasonAt(value,parameter);
  if(s.station==null||s.solar.altitude>=0)return null;
  return {i:s.i,text:(parameter===24?'자정':parameter+'시')+' · '+s.sky+' · '+s.au.toFixed(3)+' AU'};
}
export function latitudeName(n){return n?(n>0?'북위 ':'남위 ')+abs(n)+'°':'적도';}

export function skyRecord(q,source){
  const notes=skyTargets[q].map((_,i)=>{
    const pair=source?.observations?.[i];
    if(!Array.isArray(pair)||pair.length!==2)return null;
    const reading=sighting(q,...pair);
    if(reading?.i!==i)return null;
    const previous=source?.entries?.[i];
    const former=reading.text.replace(/^태양 \S+ · 그림자 |^알타이르 \S+ · 북쪽 별판 /,'');
    return previous===reading.text||previous===former?pair.slice():null;
  });
  const entries=notes.map(pair=>pair?sighting(q,...pair).text:'');
  const old=entries.map((v,i)=>{
    const entry=source?.legacyEntries?.[i]??(!v?source?.entries?.[i]:'');
    return typeof entry==='string'?entry.slice(0,115):'';
  });
  const mixed=new Set(notes.filter(Boolean).map(pair=>pair[1])).size>1;
  return {entries,observations:notes,ready:entries.every(Boolean)&&!mixed,mixed,
    ...(old.some(Boolean)&&{legacyEntries:old})};
}

const modes=['space','scale','bench'];
const roundUnit=(x,a,b)=>round(clampSky(x,a,b));
function initial(q,source){
  const p={...base[q],lamp:true,trails:true,lines:true,focus:'earth',zoom:0,
    mode:q==='orbit'?'space':'bench',off:null,reticle:[0,0]};
  if(!source||!valid(q,source.value,source.parameter))return p;
  p.value=source.value;p.parameter=source.parameter;
  p.trails=source.trails!==false;p.lines=source.lines!==false;
  if(q==='day-night')p.lamp=source.lamp!==false;
  const [x,y]=Array.isArray(source.reticle)?source.reticle:[];
  if(q==='star-path'&&Number.isFinite(x)&&Number.isFinite(y)&&hypot(x,y)<=1)p.reticle=[x,y];
  if(q==='orbit'){
    p.mode=modes.includes(source.mode)?source.mode:'space';
    p.zoom=inRange(source.zoom,0,100)?round(source.zoom):0;
    p.focus=source.focus==='sun'?'sun':'earth';
    if(source.park&&canPark(source.park.x,source.park.z))p.park={x:source.park.x,z:source.park.z};
    if(p.mode==='bench'&&source.off&&canPark(source.off.x,source.off.z))p.off={x:source.off.x,z:source.off.z};
  }
  return p;
}
// The mounted globe has a radius of .085. Its centre rests on the
// calendar disk, station shoulder, rail or the bare transport board.
export function restY(off){
  if(!off)return .215;
  const {x,z}=off,r=Math.hypot(x,z);
  let y=.16;
  const support=(distance,radius,top)=>{
    const dx=Math.max(0,distance-radius);
    if(dx<.085)y=Math.max(y,top+Math.sqrt(.085**2-dx**2));
  };
  support(r,1.116,.099);
  support(Math.abs(r-1.096),.018,.119);
  support(Math.abs(r-.942),.005,.108);
  for(const a of [0,90,180,270]){
    const at=benchPoint(a);
    support(Math.hypot(x-at.x,z-at.z),.124,.131);
  }
  return y;
}
function canPark(x,z){
  return inRange(x,-1.35,1.35)&&inRange(z,-1.15,1.15)&&hypot(x,z)>.271&&!orbitView(x,z);
}
export function benchPoint(degrees){
  const s=seasonAt(degrees);
  return {x:.65*s.au*s.x,z:.65*s.au*s.z};
}
export function createObservatory(q,options={}){
  let saved,p,drag,feedback,drop;
  const orbit=q==='orbit';
  function publish(){
    options.onChange?.({...saved,skySetup:{...p}});
  }
  function record(){
    if(drop)return;
    const reading=sighting(q,p.value,p.parameter);
    if(!reading||!p.lamp||p.off)return;
    const entries=saved.entries.slice(),observations=saved.observations.slice();
    entries[reading.i]=reading.text;
    observations[reading.i]=[p.value,p.parameter];
    saved=skyRecord(q,{...saved,observations,entries});
  }
  function reset(source){
    p=initial(q,source?.skySetup);
    saved=skyRecord(q,source);
    drag=drop=null;feedback='';publish();
  }
  function begin(id){
    if(drag||drop&&id!=='Earth')return false;
    const r=orbit?(p.off||benchPoint(p.value)):null;
    drag={id,before:p};
    if(id==='Earth'&&p.mode==='bench'){
      const y=drop?.y??restY(p.off);
      drag.earth={x:r.x,y,z:r.z};
      drag.savedDrop=drop;
      drop=null;
    }
    p={...p};feedback='';return true;
  }
  function setValue(value,detent=false){
    if(!Number.isFinite(value))return;
    if(orbit){
      const next=cycle(round(value*10)/10);
      p.value=next;p.off=null;
    }else if(q==='day-night')p.value=cycle(round(value),1440);
    else{
      const [lo,,hi]=skyTargets[q];
      const n=roundUnit(value,lo,hi);
      const mark=skyTargets[q].find(v=>abs(v-n)<=Math.round((hi-lo)*.02));
      p.value=detent&&mark!==undefined?mark:n;
    }
  }
  function parameter(value){
    if(!Number.isFinite(value))return;
    const n=round(value);
    if(valid(q,p.value,n))p.parameter=n;
  }
  function setEarth(x,z,y){
    if(!orbit||!drag?.earth||![x,z,y].every(Number.isFinite))return;
    x=clampSky(x,-1.35,1.35);z=clampSky(z,-1.15,1.15);
    const on=orbitView(x,z);
    const floor=hypot(x,z)<.271?.57:restY(on?null:{x,z});
    drag.earth={x,y:clampSky(y,floor,1.18),z};
    if(on)setValue(on.degrees);
    else p.off={x,z};
  }
  function aim(x,y){
    if(!Number.isFinite(x)||!Number.isFinite(y))return;
    const r=Math.max(hypot(x,y),1.000001);
    p.reticle=[x/r,y/r];
  }
  function finish(cancel=false){
    if(!drag)return;
    const e=drag.earth;
    let settle=false;
    if(cancel||(e&&p.off&&!canPark(e.x,e.z))){
      p=drag.before;
      if(e)drop=drag.savedDrop;
      feedback=cancel?'조작을 취소해 잡기 전으로 돌아왔어요.':'중앙의 전구에 닿았어요. 궤도 위 빈 곳으로 옮겨요.';
    }else if(e){
      const surface=restY(p.off);
      // A moved model falls to the support. Do not award a station while
      // above it, rolling back, or on the unmarked part of the table.
      drop={y:e.y,v:0,surface};
      settle=true;
    }else if(!drop&&['Time','Sky','Sun','Globe','Earth','Rod','Village','Scale'].includes(drag.id))record();
    drag=null;
    if(!settle)publish();
  }
  function advance(dt){
    if(!drop)return;
    const h=clampSky(dt,0,.09);
    drop.y-=h*drop.v+.5*9.81*h*h;drop.v+=h*9.81;
    if(drop.y<=drop.surface){drop=null;record();publish();}
  }
  function preview(key,value){
    if(!drag)return;
    if(key==='zoom')p.zoom=roundUnit(value,0,100);
    if(key==='parameter')parameter(value);
    if(key==='value'&&!p.off)setValue(value);
  }
  function control(key,value){
    if(drag)finish(true);
    feedback='';
    if(key==='mode'&&orbit&&modes.includes(value)){
      if(p.mode===value)return;
      if(value!=='bench'&&p.off){
        feedback='우주에서는 마지막 궤도 위치에서 이어가요. 탁자 위 위치는 비교에 쓰지 않아요.';
      }
      if(p.mode==='bench')p.park=p.off;
      p.off=value==='bench'?(p.park||null):null;
      p.mode=value;drop=null;
    }else if(key==='lamp'&&q==='day-night')p.lamp=!p.lamp;
    else if(key==='focus'&&orbit&&['sun','earth'].includes(value)){p.focus=value;p.zoom=0;}
    else if(key==='zoom'&&orbit&&Number.isFinite(value))p.zoom=roundUnit(value,0,100);
    else if(key==='lines'||key==='trails')p[key]=!p[key];
    else if(key==='aim')p.reticle=[0,0];
    else if(key==='evidence')record();
    else if(key==='value'||key==='parameter'){
      if(!Number.isFinite(value)||key==='parameter'&&!valid(q,p.value,round(value)))return;
      if(orbit&&p.mode==='bench'&&(p.off||drop)&&key==='value'){
        feedback='지구의를 공전 고리에 올리면 날짜를 조절할 수 있어요.';
      }else{
        if(key==='value')setValue(value);else parameter(value);
        if(!drop)record();
      }
    }
    publish();
  }
  reset(options.initialValue);
  return {
    begin,finish,setEarth,setValue,parameter,aim,advance,control,preview,reset,
    reposition(){reset(saved);},
    active:()=>!!(drag||drop),
    get state(){
      const rest=orbit?(p.off||benchPoint(p.value)):null;
      return {q,p,saved,feedback,held:drag?.id,dropping:!!drop,
        model:drag?.earth||(orbit?{...rest,y:drop?.y??restY(p.off)}:null)};
    },
  };
}
