import {dewPoint,saturation} from './g5Weather.js';

export const specimens='material-change',bell='oxygen-cover',products='products',grid='air-impact';
export const modules=['Fossil','Solar','Wind'];
export const names={Lens:'돋보기',Cover:'유리 덮개',Probe:'기체 탐침',Fossil:'석탄',Solar:'태양광',Wind:'풍력'};
export const tools={[specimens]:['Lens'],[bell]:['Cover'],[products]:['Probe'],[grid]:modules};
export const pairs={
  [specimens]:[['소금과 갈색설탕','흰 알갱이와 갈색 알갱이가 섞여도 각각의 성질을 유지해요.'],['데운 우유와 식초','흰 덩어리가 생기고 묽은 액체와 나뉘어요. 섞기 전과 성질이 달라졌어요.']],
  [bell]:[['양초','노란빛이 나고 주변 온도가 올라요. 빛과 열이 나요.'],['알코올','희미한 푸른빛이 나고 주변 온도가 올라요. 빛과 열이 나요.']]
};
export const lessons={
  [specimens]:['변화 전후의 여섯 표본','돋보기를 표본 가운데로 옮겨요. 여섯 표본을 비교하고 아래 섞기 실험도 해요.',
    ['얼음','녹은 물','철 못','녹슨 못','종이','타고 남은 재']],
  [bell]:['덮개 속 산소와 촛불','둥근 꼭지를 위로 124 mm 이상 들고 유리를 옮겨요. 촛불 위에서 틈을 바꾸고 불이 꺼진 뒤 열어 봐요. 아래 양초와 알코올도 비교해요.',
    ['틈이 있을 때','밀폐한 뒤','꺼진 뒤 열었을 때']],
  [products]:['초가 타기 전과 후의 기체','탐침을 들어 두 병에 넣어 보세요. 냉각판 온도를 같게 두고 두 시료를 비교해요.',
    ['연소 전','연소 후']],
  [grid]:['마을의 조명을 한 시간 밝히기','접점 두 곳에 발전기를 놓아요. 날씨가 같을 때 조명에 10 W를 공급하는 두 구성을 찾아요.',
    ['석탄 포함','태양광과 풍력']],
};
export const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
export const dist=(p,t)=>Math.hypot(p.x-t.x,p.z-t.z);
export const mmPerUnit=q=>q===specimens?120:200;
export const deck=.078;
export const pads=lessons[specimens][2].map((label,i)=>({
  x:(Math.floor(i/2)-1)*.9,z:i%2?.30:-.44,label,
  top:[.197,.067,.103,.105,.079,.094][i],
  detail:['모서리가 있고 단단한 얼음','바닥에 퍼지고 표면이 수평인 물','은회색 빛과 매끈한 표면','거칠고 붉은 갈색의 녹','얇은 종이의 결','구겨진 잿빛 조각과 검은 흔적'][i],
}));
export const candle={x:.32,z:-.12};
export const bottles=[{x:-.65,z:-.135},{x:.65,z:-.135}];
export const terminals=[{x:-.555,z:-.18},{x:.555,z:-.18}];
export const limits={
  [specimens]:[1.16,-.59,.64,.285,.84],
  [bell]:[1.02,-.54,.64,0,.8],
  [products]:[1.19,-.53,.65,0,.89],
  [grid]:[1.16,-.45,.74,0,1.24],
};
export const homes={
  Lens:[0,.545,.64],Cover:[-.69,0,.18],Probe:[0,0,.54],
  Fossil:[-.87,0,.623],Solar:[0,0,.623],Wind:[.87,0,.623],
};
export const sector=(p,points,r)=>points.findIndex(o=>dist(p,o)<=r+1e-9);
export const sortedSources=items=>terminals.map(t=>modules.find(id=>items[id].y<=.001&&dist(t,items[id])<=.109)??null);

// Thin positive lens. A virtual upright image exists inside the focal length.
// Distances use the height of each specimen surface, not the bottom of its dish.
export function loupe(p){
  const i=sector(p,pads,.30),sample=pads[i];
  const u=(p.y-(sample?.top??.04))*120;
  const zoom=u>=0&&u<80?80/(80-u):0;
  return {i,u,zoom,centred:!!sample&&dist(p,sample)<=.132,sharp:u>=26&&u<=64};
}

export function aperture(p){
  if(dist(p,candle)>.155||p.y>=.62-1e-8)return 'open';
  return Math.abs(p.y-.036)<1e-10?.2:clamp(p.y/.18,0,1);
}
export const fullFuel=180;
export const freshCandle=()=>({oxygen:21,lit:true});
export const freshFire=()=>({...freshCandle(),fuel:fullFuel,reason:''});
function rateOf(cover){
  return typeof cover==='number'?clamp(cover,0,1):cover==='sealed'?0:cover==='ajar'?1:3;
}
// A well-mixed chamber, with O measured in volume percent. The 15% cut-off
// belongs to this example. Jar, flame, convection and sensors change it in real tests.
export function burn(fire,cover,dt){
  if(!Number.isFinite(dt)||dt<=0)return {...fire};
  const k=rateOf(cover),consumption=fire.lit&&cover!=='open'?1.2:0;
  const oxygen=clamp(fire.oxygen,15,21);
  let crossing=Infinity;
  if(consumption>0&&k<.2){
    crossing=k?Math.log1p((oxygen-15)*k/(consumption-6*k))/k:(oxygen-15)/consumption;
  }
  const limit=Math.min(crossing,fire.fuel);
  const extinguish=fire.lit&&dt+1e-10>=limit;
  const burning=fire.lit?Math.min(dt,limit):0;
  const gain=k?-Math.expm1(-k*burning)/k:burning;
  const stop=clamp(oxygen+gain*(k*(21-oxygen)-consumption),15,21);
  const after=21-(21-stop)*Math.exp(-k*(dt-burning));
  const reason=extinguish?(fire.fuel<=crossing?'fuel':'oxygen'):fire.reason;
  return {oxygen:clamp(after,15,21),lit:fire.lit&&!extinguish,
    fuel:reason==='fuel'?0:Math.max(0,fire.fuel-burning),reason};
}
export function stepCandle(state,cover,seconds){
  const {oxygen,lit}=burn({...freshFire(),...state},cover,seconds);
  return {oxygen,lit};
}

const pressure=1013.25;
export function gasSample(after){
  return {water:after?4:1,co2:after?3:.04,droplets:!!after,cloudy:!!after};
}
// Keep the gas cell warm and dry. A separate 250 mL portion is cooled
// isobarically. Dry moles are conserved; the equilibrium film collects
// initial vapour minus the vapour remaining at saturation (mass in mg).
export function assay(i,temperature){
  const {water,co2,cloudy}=gasSample(i===1);
  const partial=water*pressure/100,rh=100*partial/saturation(35);
  const point=dewPoint(35,rh);
  const sat=saturation(temperature);
  const dry=pressure-partial,remaining=dry*sat/(pressure-sat);
  const molPerHPa=100*.00025/(8.314462618*308.15);
  const mg=Math.max(0,partial-remaining)*molPerHPa*18015.28;
  return {i,temperature,water,rh,point,ppm:Math.round(co2*10000),mg,cloudy};
}
export const bottleSlot=p=>sector(p,bottles,.063);
export const sampleAt=p=>p.y>=.29-1e-7&&p.y<=.399?bottleSlot(p):-1;

// An ideal regulator limits the lamps to 10 W. Dispatch coal only for the
// remaining demand. Example factor: US EIA 2023 coal 2.31 lb CO2/kWh.
export const coalGramPerWh=2.31*.45359237;
export const windWatts=v=>v<3||v>=25?0:6*Math.min(1,(v**3-27)/(12**3-27));
export const solarWatts=(light,incidence)=>incidence===90?0:6*light/1000*Math.max(0,Math.cos(incidence*Math.PI/180));
// Round only for display. Never print a threshold that has not been reached.
function boundaryLabel(n,limit,places){
  const rounded=n.toFixed(places);
  if(n<limit&&Number(rounded)>=limit)return '<'+limit;
  if(n>0&&Number(rounded)===0)return '<'+(10**-places).toFixed(places);
  return rounded;
}
export const wattLabel=(m,places=2)=>boundaryLabel(m.watts,10,places);
export const percentLabel=m=>boundaryLabel(m.brightness,100,1);
export const oxygenLabel=f=>{
  const value=f.oxygen.toFixed(2);
  return f.lit&&value==='15.00'?'>15.00':value;
};
export function supply(slots,{wind,light,tilt}){
  const photovoltaic=slots.includes('Solar')?solarWatts(light,tilt):0;
  const turbine=slots.includes('Wind')?windWatts(wind):0;
  const renewable=turbine+photovoltaic;
  const coal=slots.includes('Fossil')?clamp(10-renewable,0,5):0;
  const watts=Math.min(10,renewable+coal);
  return {slots,wind,light,tilt,photovoltaic,turbine,coal,watts,brightness:watts*10,
    emissions:coal*coalGramPerWh,target:watts>=10-1e-9};
}

const within=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b;
const close=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-7;
const integer=(v,min,max)=>Number.isInteger(v)&&within(v,min,max);
export function bounded(q,p){
  const [x,min,max,bottom,top]=limits[q];
  return !!p&&within(p.x,-x,x)&&within(p.z,min,max)&&within(p.y,bottom,top);
}
export function validWeather(p){
  return integer(p?.wind,0,30)&&integer(p.light,0,1000)&&integer(p.tilt,0,90);
}
export function validFire(f){
  return within(f?.oxygen,15,21)&&within(f.fuel,0,fullFuel)&&
    (f.lit===true?f.reason===''&&f.fuel>0:f.lit===false&&
      (f.reason==='fuel'&&f.fuel===0||f.reason==='oxygen'&&f.fuel>0));
}
export const formula='combustion-optics-1';
export const rates=[0,.5,1,2,4];
export const probeDelay=1.2;
export const gfmt=v=>v.toFixed(1);
export const massLabel=mg=>mg<=1e-8?'응결 없음':mg<.01?'0.01 mg 미만':mg.toFixed(2)+' mg';
const evidence=(q,i,v)=>{
  if(!v||v.i!==i||v.type!==q||typeof v!=='object')return null;
  if(q===specimens){
    if(!bounded(q,v.pos))return null;
    const {i:j,zoom,centred,sharp,u}=loupe(v.pos);
    if(i!==j||!centred||!sharp||!close(v.zoom,zoom)||!close(v.u,u))return null;
    return gfmt(zoom)+'배 · '+pads[i].detail;
  }
  if(q===bell){
    if(!bounded(q,v.pos)||!validFire(v.start)||!within(v.seconds,0,1e6))return null;
    const gap=aperture(v.pos),f=burn(v.start,gap,v.seconds);
    if(!close(f.oxygen,v.oxygen)||!close(f.fuel,v.fuel)||f.lit!==v.lit||f.reason!==v.reason||v.gap!==gap)return null;
    const oxygen=(f.lit&&Number(gfmt(f.oxygen))===15?'>15.0':gfmt(f.oxygen))+'%';
    if(i===0&&typeof gap==='number'&&gap>=.2-1e-10&&v.seconds>=1&&f.lit)
      return '틈 '+gfmt(v.pos.y*200)+' mm · 산소 '+oxygen+' · 켜짐';
    if(i===1&&gap===0&&v.start.lit&&v.start.oxygen>=15&&!f.lit&&f.reason==='oxygen')
      return '산소 '+oxygen+'에 꺼짐 · 남은 연료 '+gfmt(100*f.fuel/fullFuel)+'%';
    if(i===2&&gap==='open'&&v.start.reason==='oxygen'&&v.seconds>=.4&&!f.lit&&f.oxygen>=20.8)
      return '산소 '+oxygen+'로 회복 · 꺼진 채 유지';
    return null;
  }
  if(q===products){
    if(!bounded(q,v.pos)||sampleAt(v.pos)!==i||!within(v.seconds,probeDelay,1e6)||!integer(v.temperature,0,35))return null;
    const s=assay(i,v.temperature);
    if(v.cloudy!==s.cloudy||!['water','rh','ppm','point','mg'].every(k=>close(v[k],s[k])))return null;
    return '냉각 전 수증기 '+s.water+'% · 이산화 탄소 '+(s.ppm/10000)+'% · 물방울 '+(s.mg>0?'관찰됨':'없음')+' · 냉각판 '+s.temperature+' °C · 석회수 '+(s.cloudy?'뿌옇게 변함':'맑음');
  }
  if(q===grid){
    if(!validWeather(v)||!modules.every(id=>bounded(q,v.items?.[id])&&v.items[id].y===0)||
       modules.some((id,j)=>modules.slice(j+1).some(b=>dist(v.items[id],v.items[b])<separation)))return null;
    const slots=sortedSources(v.items),s=supply(slots,v);
    if(!s.target||slots.includes('Fossil')!==(i===0)||!Array.isArray(v.slots)||v.slots.length!==2||
      !slots.every((id,j)=>id&&id===v.slots[j])||
      !['photovoltaic','turbine','coal','watts','emissions'].every(k=>close(s[k],v[k])))return null;
    return slots.map(id=>names[id]).join(' + ')+' · '+s.wind+' m/s · 햇빛 '+s.light/10+'%'+
      (slots.includes('Solar')?' · '+s.tilt+'°':'')+' · 10 Wh · CO₂ '+s.emissions.toFixed(2)+' g';
  }
  return null;
};
export const separation=.681;
export function combustionRecord(q,value){
  const labels=lessons[q][2];
  const notes=labels.map((_,i)=>{
    const v=value?.formula===formula?value.notes?.[i]:null;
    return evidence(q,i,v)?v:null;
  });
  const entries=notes.map((v,i)=>evidence(q,i,v)||'');
  const [a,b]=notes;
  const mixed=!!a&&!!b&&(q===products?a.temperature!==b.temperature:
    q===grid&&(a.wind!==b.wind||a.light!==b.light||a.slots.includes('Solar')&&a.tilt!==b.tilt));
  const old=value?.previous??(value?.formula!==formula?value?.entries:undefined);
  const previous=Array.isArray(old)?old.slice(0,labels.length).map(v=>typeof v==='string'?v.slice(0,200):'').filter(Boolean):[];
  const comparisons=(pairs[q]??[]).map(([,result],i)=>value?.formula===formula&&value?.comparisons?.[i]===result?result:'');
  return {formula,notes,entries,mixed,comparisons,ready:!mixed&&entries.every(Boolean)&&comparisons.every(Boolean),...(previous.length&&{previous})};
}
