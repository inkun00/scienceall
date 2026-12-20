import {sunPath,degree as rad,clampSky as clamp,cycle} from './earthMotion.js';

export const gnomon='solar-shadow',lighting='heating-angle',axisTest='axis-tilt';
export const isSeason=q=>[gnomon,'daylength',axisTest,lighting].includes(q);
export const atHour=[480,720,840,960],names=['봄','여름','가을','겨울'];
export const R=.777,Z=-.106,deck=.078,lever=.314,globeR=.164,pivot=.306;
export const degree=rad;
const {sin,cos,tan,asin,acos,atan2,hypot,abs,max,min,round}=Math;
const near=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b;
const half=n=>Number.isFinite(n)&&Number.isInteger(n*2);
const tenth=n=>round(n*10)/10;
const east=(x,y)=>atan2(x,-y)/rad;
export const which=i=>i?'B':'A';
export const dayText=m=>Math.floor(m/60)+'시간 '+m%60+'분';

// Let the observer measure a wrong length, or the right length in a wrong
// direction. The two end points must coincide to within the tip diameter.
export function rulerTip(azimuth,radius){
  return {x:radius*sin(azimuth*rad)/100,z:-radius*cos(azimuth*rad)/100};
}
// Illustrative air temperature, with a two-hour delay from local noon.
// This is one clear-day scenario, not a forecast derived from solar angle.
export const airC=minutes=>20+7*cos((minutes-840)*Math.PI/720);
export function measure(p){
  const {value,parameter:h,azimuth,radius}=p;
  const s=sunPath(value/60,h/100),tip=rulerTip(azimuth,radius);
  const gap=100*hypot(s.shadowX-tip.x,s.shadowZ-tip.z);
  return {...s,cm:s.length*100,tip,gap,calculated:atan2(h,radius)/rad,aligned:gap<=.34};
}
export function slideRuler(p,x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z))return;
  const r=clamp(hypot(x,z)*100,5,94);
  if(r>5||hypot(x,z)>1e-5)p.azimuth=tenth(cycle(east(x,z)))%360;
  p.radius=tenth(r);
  const m=measure(p);
  if(100*hypot(x-m.shadowX,z-m.shadowZ)<5.5){
    p.azimuth=tenth(m.shadowBearing)%360;
    p.radius=tenth(m.cm);
  }
}

// Parallel rays at an atmosphere-free horizontal horizon. The Sun's centre
// crosses altitude 0 at ±H. Sunrise for the upper limb and refraction differs.
export function daylight(latitude,tilt,towardSun,minute=720){
  const p=latitude*rad,b=tilt*rad,d=asin(clamp(towardSun,-1,1)*sin(b));
  const raw=-tan(p)*tan(d);
  const tangent=abs(abs(raw)-1)<=1e-12;
  const reach=tangent?Math.sign(raw):raw;
  const H=acos(clamp(reach,-1,1));
  const phase=tangent?(reach<0?'백야 경계 · 자정에 지평선에 닿아요':'극야 경계 · 정오에 지평선에 닿아요'):
    reach<=-1?'백야':reach>=1?'극야':'';
  const transit=latitude-d/rad;
  const meridian=abs(transit)<1e-8?'정오 고도':transit>0?'남중 고도':'정오 고도(북쪽)';
  const rise=720-H/rad*4,set=720+H/rad*4;
  const riseMinute=round(rise),setMinute=1440-riseMinute;
  const hour=(minute-720)/4*rad;
  const light=sin(p)*sin(d)+cos(p)*cos(d)*cos(hour);
  const altitude=90-abs(latitude-d/rad);
  return {meridian,declination:d/rad,altitude,daylight:H*24/Math.PI,rise,set,phase,
    riseMinute,setMinute,minutes:round(set-rise),incidence:max(0,light),
    elevation:asin(clamp(light,-1,1))/rad};
}
export function station(i){
  const a=i*Math.PI/2;
  return {x:-R*sin(a),z:Z-R*cos(a)};
}
export function onWheel({x,z}){
  const r=hypot(x,z-Z);
  if(abs(r-R)>.002)return null;
  const angle=cycle(atan2(-x,Z-z)/rad);
  const i=round(angle/90)%4;
  return {angle,toward:-x/r,station:abs(cycle(angle-i*90+180)-180)<.01?i:null};
}
export function place(x,z){
  x=clamp(x,-1.23,1.23);z=clamp(z,-.999,.993);
  for(let i=0;i<4;i++){
    const at=station(i);
    if(hypot(x-at.x,z-at.z)<.116)return at;
  }
  const r=hypot(x,z-Z);
  if(abs(r-R)<.081)return {x:R*x/r,z:Z+R*(z-Z)/r};
  return {x,z};
}
export function blocked(items,i,{x,z}){
  if(!near(x,-1.23,1.23)||!near(z,-.999,.993))return '실험대 안에 놓아요.';
  if(hypot(x,z-Z)<.481)return '등과 겹쳐요. 전구에서 조금 더 떨어뜨려요.';
  if(items.some((item,j)=>j!==i&&hypot(x-item.x,z-item.z)<.496))return '다른 지구본이 있어요. 빈자리에 놓으세요.';
  return '';
}
export function solarReading(p,i=p.selected){
  const g=p.items[i],wheel=onWheel(g);
  return wheel&&p.lit?{...wheel,...daylight(p.latitude,g.tilt,wheel.toward,p.minute)}:null;
}
export function longitudeAtNoon(directionX,directionZ,tilt){
  // Inverse tilt into the frame with local north on +Y. Positive longitudes
  // point towards -Z on a Three.js sphere with the prime meridian on +X.
  return atan2(-directionZ,directionX*cos(tilt*rad));
}
export const standard=i=>i?0:23.5;
function sensibleDial(p){
  return p&&Number.isInteger(p.value)&&near(p.value,480,960)&&Number.isInteger(p.parameter)&&
    near(p.parameter,10,40)&&near(p.azimuth,0,360)&&near(p.radius,5,94);
}
function dialData(p){
  const {value,parameter:h,azimuth,radius}=p;
  return {value,parameter:h,azimuth,radius};
}
function loadSetup(q,input){
  if(q===gnomon)return sensibleDial(input)?dialData(input):{value:480,parameter:30,azimuth:122,radius:64};
  const items=[{x:-1.091,z:.647,tilt:23.5}];
  if(q===axisTest)items.push({x:1.091,z:.647,tilt:0});
  const p={items,selected:0,minute:720,latitude:37.5,lit:true};
  if(!input)return p;
  const s=input.items;
  if(Array.isArray(s)&&s.length===items.length&&s.every(m=>m&&near(m.tilt,-35,35)&&half(m.tilt))&&
    s.every((g,i)=>!blocked(s,i,g))){
    p.items=s.map(({x,z,tilt})=>({x,z,tilt}));
  }
  if(half(input.latitude)&&near(input.latitude,-80,80))p.latitude=input.latitude;
  if(input.selected===1&&items.length>1)p.selected=1;
  if(near(input.minute,0,1439)&&Number.isInteger(input.minute))p.minute=input.minute;
  p.lit=input.lit!==false;
  return p;
}
function exposure(q,s){
  if(q===gnomon){
    if(!sensibleDial(s))return null;
    const i=atHour.indexOf(s.value),v=measure(s);
    if(i<0||!v.aligned)return null;
    return {i,condition:s.parameter,sample:dialData(s),text:s.parameter+' cm 막대 · '+s.radius.toFixed(1)+' cm · '+v.calculated.toFixed(1)+'° · 예시 기온 '+airC(s.value).toFixed(1)+' °C'};
  }
  if(!s||s.lit!==true||s.latitude!==37.5||!Number.isInteger(s.station)||!near(s.station,0,3))return null;
  const {station:i,tilt,latitude}=s;
  if(tilt!==23.5&&(q!=='axis-tilt'||tilt!==0))return null;
  if(q==='axis-tilt'&&i!==1&&i!==3)return null;
  const d=daylight(latitude,tilt,[0,1,0,-1][i]);
  return {i:q==='axis-tilt'?(tilt===0?2:0)+(i===3?1:0):i,condition:latitude,
    sample:{tilt,latitude,station:i,lit:true},text:d.altitude.toFixed(1)+'° · 낮 '+dayText(d.minutes)};
}
export function seasonRecord(q,value){
  const oldDial=q===gnomon&&value?.measurements?.length===3;
  const index=i=>oldDial?[0,1,-1,2][i]:i;
  const measurements=Array.from({length:4},(_,i)=>{
    const row=exposure(q,value?.measurements?.[index(i)]);
    if(row?.i!==i)return null;
    const entry=value?.entries?.[index(i)];
    return entry===row.text||(oldDial&&entry===row.text.split(' · 예시 기온')[0])?row.sample:null;
  });
  const rows=measurements.map(s=>exposure(q,s)),entries=rows.map(v=>v?.text??'');
  const previous=entries.map((v,i)=>{
    const old=value?.previous?.[index(i)]??(!v&&value?.entries?.[index(i)]);
    return typeof old==='string'?old.slice(0,110):'';
  });
  const mixed=new Set(rows.filter(Boolean).map(r=>r.condition)).size>1;
  return {measurements,entries,mixed,ready:entries.every(Boolean)&&!mixed,...(previous.some(Boolean)&&{previous})};
}

const copy=p=>p.items?{...p,items:p.items.map(g=>({...g}))}:{...p};
const cancellation='잡기 전 위치로 돌아왔어요. 기록은 그대로예요.';
export function makeSeasonTrial(q,options={}){
  const solar=q===gnomon;
  let p,saved,drag,drop,info;
  function publish(){
    options.onChange?.({...saved,seasonSetup:copy(p)});
  }
  function reset(source){
    saved=seasonRecord(q,source);p=loadSetup(q,source?.seasonSetup);
    drag=drop=null;info='';publish();
  }
  function sample(){
    if(solar)return exposure(q,p);
    const v=solarReading(p);
    if(v?.station==null)return null;
    return exposure(q,{lit:p.lit,latitude:p.latitude,tilt:p.items[p.selected].tilt,station:v.station});
  }
  function collect(){
    if(drop||drag)return;
    const r=sample();
    if(!r)return;
    const measurements=saved.measurements.slice(),entries=saved.entries.slice();
    entries[r.i]=r.text;measurements[r.i]=r.sample;
    saved=seasonRecord(q,{entries,measurements,previous:saved.previous});
  }
  function begin(id){
    if(drag)return false;
    const i=p.items?.findIndex((_,j)=>id===['Tilted','Straight'][j]||id==='Earth'&&j===0)??-1;
    if(drop&&i!==drop.i)return false;
    drag={id,before:p,i,drop};
    p=copy(p);info='';
    if(i>=0){
      p.selected=i;
      drag.y=drop?.y??deck;
      drop=null;
    }else if(!solar&&/^(Pole|Site)[01]$/.test(id))p.selected=Number(id.at(-1));
    return true;
  }
  function preview(key,v,detent=false){
    if(!drag||!Number.isFinite(v))return;
    if(solar){
      if(key==='value'){
        const n=round(clamp(v,480,960));
        p.value=(detent&&atHour.find(t=>abs(t-n)<9))||n;
      }
      if(key==='parameter')p.parameter=round(clamp(v,10,40));
      if(key==='azimuth')p.azimuth=tenth(cycle(v))%360;
      if(key==='radius')p.radius=tenth(clamp(v,5,94));
    }else{
      const click=(v,vals,d)=>detent?(vals.find(t=>abs(v-t)<d)??v):v;
      if(key==='minute')p.minute=round(clamp(v,0,1439));
      if(key==='latitude')p.latitude=round(2*clamp(click(v,[-66.5,-37.5,0,37.5,66.5],2.05),-80,80))/2;
      if(key==='tilt')p.items[p.selected].tilt=round(2*clamp(click(v,[-23.5,0,23.5],1.6),-35,35))/2;
    }
  }
  function handleRuler(x,z){
    if(drag?.id==='Cursor')slideRuler(p,x,z);
  }
  function move(x,z,y){
    if(!drag||drag.i<0||![x,z,y].every(Number.isFinite))return;
    const pos={x:clamp(x,-1.23,1.23),z:clamp(z,-.999,.993)};
    Object.assign(p.items[drag.i],pos);
    drag.y=clamp(y,blocked(p.items,drag.i,pos)?.742:deck,1.07);
  }
  function finish(cancelled=false){
    if(!drag)return;
    const {i,before,id,y}=drag;
    const dest=i<0?null:place(p.items[i].x,p.items[i].z);
    const reason=dest?blocked(p.items,i,dest):'';
    if(cancelled||reason){
      p=before;drop=drag.drop;info=cancelled?cancellation:reason;drag=null;return;
    }
    drag=null;
    if(i>=0){
      Object.assign(p.items[i],dest);
      drop={y,i,speed:0};
      if(y>deck)return;
      drop=null;
    }
    if(id!=='Light'&&id!=='minute')collect();
    publish();
  }
  function advance(dt){
    if(!drop||!Number.isFinite(dt)||dt<=0)return;
    const d=min(.1,dt);
    drop.y-=drop.speed*d+4.905*d*d;drop.speed+=9.81*d;
    if(drop.y<=deck){drop=null;collect();publish();}
  }
  function operate(key,v){
    if(drag)finish(true);
    if(drop){info='지구본이 탁자에 닿으면 다시 조절해요.';return;}
    info='';
    if(key==='observe')collect();
    else if(key==='light'&&!solar)p.lit=!p.lit;
    else if(key==='select'&&!solar&&Number.isInteger(v)&&p.items[v])p.selected=v;
    else if(key==='resetAxes'&&!solar){
      p.items.forEach((g,i)=>{g.tilt=standard(i);});
      collect();
    }else if(Number.isFinite(v)){
      begin(key);preview(key,v);finish();return;
    }
    publish();
  }
  reset(options.initialValue);
  return {begin,move,preview,handleRuler,finish,advance,operate,reset,
    reposition:()=>reset(saved),active:()=>!!(drag||drop),
    get state(){
      return {q,p,info,saved,held:drag?.id,falling:!!drop,
        height:drop?.y??drag?.y??deck,valid:!!sample()};
    }};
}
