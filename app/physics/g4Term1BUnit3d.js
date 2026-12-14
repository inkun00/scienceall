const clamp01 = x => Math.max(0, Math.min(1, x));
export const bedHeight = x => .078 + Math.max(0,.6-x)*.25;
export const currentSpeed = x => 1.15*clamp01((1.02-x)/.60);
export const grainAcceleration = (x,v) => 5*(currentSpeed(x)-v);
export function sedimentStage(x,v) {
  if (x < -.55) return 'erosion';
  return x > .77 && Math.abs(v)<.09 ? 'deposit' : 'transport';
}
export function eruption(time, viscosity=2) {
  const volume=1-Math.exp(-Math.max(0,time)/1.4);
  return { volume, runout:volume*(1-Math.exp(-Math.max(0,time)/viscosity)) };
}
// Integrate supply and mobility over time. Reducing the input rate changes
// subsequent travel only. The deposited length remains as the rock cools.
export function lavaStep(prev,pressure,dt) {
  const flow=pressure>.12?clamp01(pressure):0;
  const feed=Math.min(40,(prev?.feed??0)+flow*dt);
  const mobility=Math.min(40,(prev?.mobility??0)+flow*dt/(2.8-1.8*flow));
  const volume=-Math.expm1(-feed/1.4);
  const heat=flow?1:Math.max(0,(prev?.heat??0)-dt/3.5);
  return {feed,mobility,heat,volume,runout:volume*-Math.expm1(-mobility)};
}
export const classifyRock = (light,grain) => light<.4 && grain<1 ? 'Basalt'
  : light>.55 && grain>1 ? 'Granite' : null;
export const samples={ A:[.23,.3], B:[.71,3], C:[.64,2], D:[.19,.5] };
export const shake=(time,strength)=>.072*clamp01(strength)*Math.sin(time*28);
export const fungalGrowth=(humidity,temp)=>clamp01((humidity-40)/50)*clamp01(1-Math.abs(temp-22)/22);
import {opticalField,featureInField} from './microscope.js';
export function microscope(id,focus,objective=4) {
  const {clarity,sharp,magnification}=opticalField(id,{focus,objective});
  return {clarity,sharp,magnification};
}
export const stations={
  'volcano-model':{Lava:'용암 흐름',Ash:'화산재',Gas:'화산 기체'},
  'rock-samples':{Basalt:'현무암',Granite:'화강암'},
  'ground-alert':{Desk:'흔들릴 때',Exit:'흔들림이 멎은 뒤',Ashfall:'화산재가 날릴 때'},
  'fungi-cabinet':{Forest:'습한 숲',MushroomBin:'버섯',MoldBin:'곰팡이'},
  'bacteria-cards':{Food:'요구르트·김치',Soil:'낙엽이 쌓인 흙',Sink:'손 씻는 곳'},
  'microbe-impacts':{Bakery:'빵집',Sea:'바다 먹이사슬',Dairy:'유제품 가게'},
  'science-exhibit':{Bread:'빵 만들기',Filter:'물 정화',Hygiene:'질병 예방'},
};
export const pieces={
  'volcano-model':{Melt:['흐르는 붉은 띠','Lava'],Dust:['흩날리는 재','Ash'],Steam:['솟아나는 기체','Gas']},
  'rock-samples':Object.fromEntries(Object.entries(samples).map(([id,traits])=>[id,['표본 '+id,classifyRock(...traits)]])),
  'ground-alert':{Cover:['책상 아래 머리 보호','Desk'],Leave:['흔들림이 멎은 뒤 대피','Exit'],Shelter:['실내로 이동','Ashfall']},
  'fungi-cabinet':{Cap:['갓과 대','MushroomBin'],BreadMold:['빵 위의 솜털','MoldBin'],Damp:['습하고 온화한 곳','Forest']},
  'bacteria-cards':{Decay:['낙엽 분해','Soil'],Wash:['병원성 세균 줄이기','Sink'],Ferment:['식품 발효','Food']},
  'microbe-impacts':{Milk:['세균','Dairy'],Yeast:['균류인 효모','Bakery'],Plankton:['원생생물','Sea']},
  'science-exhibit':{Breakdown:['오염 물질 분해','Filter'],Bubbles:['효모가 만든 기체','Bread'],Study:['손 씻기 연구','Hygiene'],
    Soap:['비누 모형','Hygiene'],Loaf:['빵 모형','Bread'],Tank:['정화조 모형','Filter']},
};
export const matches=(quest,id,zone)=>Boolean(zone && pieces[quest]?.[id]?.[1]===zone);
// A scrub wheel replays a recorded *model* at two or more times.
// Each scene has its own time scale. Rates and initial values are illustrative,
// not measurements, microbial counts or instructions for growing organisms.
export const chronicles={
  'fungi-cabinet':{label:'균사가 덮은 넓이 비교',unit:'%',subject:'빵의 균사 피복률'},
  'bacteria-cards':{label:'낙엽의 잔량 비교',unit:' g',subject:'남은 낙엽'},
  'microbe-impacts':{label:'반죽 부피 비교',unit:' mL',subject:'반죽 부피'},
  'science-exhibit':{label:'정화 전후의 비교',unit:'%',subject:'남은 유기물 비율'}
};
export function sceneFrame(t){
  t=clamp01(Number.isFinite(t)?t:.5);
  // First-order loss of litter and organic matter, different time bases.
  // Dough has a fixed matrix and a growing gas volume (constant T and P).
  const gas=90*(-Math.expm1(-2.3*t));
  return {t,litter:100*Math.exp(-1.57*t),gas,volume:120+gas,
    remaining:100*Math.exp(-2*t),coverage:5+64*t*t,
    marks:Math.round(20*Math.exp(-2.4*t)),milk:1-Math.exp(-3.7*t*t)};
}
export function readingAt(quest,t){
  const {litter,volume,remaining,coverage}=sceneFrame(t);
  return Math.round(({'fungi-cabinet':coverage,'bacteria-cards':litter,
    'microbe-impacts':volume,'science-exhibit':remaining})[quest])+chronicles[quest].unit;
}
export function capturePhase(pair,value){
  const {t}=sceneFrame(value);
  return {early:t<=.20?t:pair?.early,late:t>=.80?t:pair?.late};
}
export const lessons={
  'river-trail':['흙 언덕의 물길','물뿌리개 주둥이를 상류 모래 위에 맞추고 휠이나 두 번째 손가락으로 기울여요. 모래가 어디에 쌓일까요?',{erosion:'깎이는 상류',transport:'이동하는 모래',deposit:'쌓이는 하류'}],
  'pond-slide':['연못 물 현미경','프레파라트를 재물대에 놓고 금색 손잡이를 좌우로 끌어 초점을 맞춰 두 생물을 관찰해요.',{Algae:'해캄',Ciliate:'짚신벌레'}],
};
for(const [quest,title,guide] of [
  ['volcano-model','분출 흔적 복원','금색 다이얼로 분출 세기를 바꿔요. 용암, 화산재, 기체의 움직임을 비교하고 표지 세 개를 놓아요.'],
  ['rock-samples','암석 보관함','돋보기를 표본 위로 옮겨 밝기와 결정 크기를 보고 각 표본을 보관함에 놓아요.'],
  ['ground-alert','흔들리는 교실','금색 다이얼로 교실을 흔들었다가 멈춰 책이 어떻게 되는지 살펴요. 안전 표지는 먼저 놓아도 돼요.'],
  ['fungi-cabinet','균류 관찰 전시대','돋보기로 두 표본을 살피고 분류해요. 숲 환경을 고르고 금색 다이얼로 처음과 끝도 비교해요.'],
  ['bacteria-cards','세균이 하는 일','세균의 역할 카드를 놓고 금색 다이얼로 처음과 끝의 낙엽 양을 비교해요.'],
  ['microbe-impacts','생활 속 미생물','표본 핀을 어울리는 곳에 꽂고 금색 다이얼로 처음과 끝의 반죽 부피를 비교해요.'],
  ['science-exhibit','생명과학 전시관','세 부스에 자료판과 모형을 하나씩 놓고 금색 다이얼로 정화 전후를 비교해요.'],
]){
  const labels=Object.fromEntries(Object.entries(pieces[quest]).map(([id,[label]])=>[id,label]));
  if(chronicles[quest])labels.compare=chronicles[quest].label;
  if(quest==='ground-alert')labels.vibration='교실의 흔들림';
  lessons[quest]=[title,guide,labels];
}
export function record(quest,saved){
  const keys=Object.keys(lessons[quest][2]);
  const entries=Object.fromEntries(keys.filter(k=>typeof saved?.entries?.[k]==='string' && saved.entries[k]).map(k=>[k,saved.entries[k]]));
  if(quest==='pond-slide')for(const key of keys){
    const mag=/^(40|100|400)× · /.exec(entries[key]);
    if(mag)entries[key]=mag[0]+featureInField(key,Number(mag[1])/10);
  }
  return {entries,ready:keys.every(k=>Boolean(entries[k]))};
}

// Coordinates are metres in the stream-table model. Water is emitted only
// while the can is held; flow is a normalized tilt response, not a flowmeter.
export function streamJet(p,tilt){
  const x=p.x-.34*Math.cos(tilt)-.14*Math.sin(tilt);
  const y=p.y-.34*Math.sin(tilt)+.14*Math.cos(tilt);
  const flow=clamp01((tilt-.32)/.56);
  const hits=x>=-1.27&&x<=-.78&&Math.abs(p.z+.16)<.20&&y>=bedHeight(x)+.012;
  const channel=x>=-1.24&&x<=1.32&&p.z>=-.445&&p.z<=.13&&y>=bedHeight(x)+.012;
  return {x,y,z:p.z,flow,hits,channel};
}
export const underTap=p=>Math.hypot(p.x-.91,p.z-.431)<.096&&p.y<.23;
export const refillCan=(remaining,dt)=>clamp01(remaining+dt/3.2);

// A classroom shake table, not an estimate of a seismic magnitude.
export const groundAcceleration=(time,level)=>-28*28*shake(time,level);
export function safetyEvent(id,level,shaken) {
  if(id==='Cover')return level>0;
  if(id==='Leave')return level===0&&shaken;
  return id==='Shelter';
}

// Scaled cone. The flow and the mesh share the same furrows and slope.
export function flank(t,a) {
  const y=.25-.5*t;
  const r=(.066+.344*t)*(1+.089*Math.sin(9*a+y)+.05*Math.cos(a*16-y*5)+.036*Math.sin(35*a+8*y));
  return {x:r*Math.cos(a),y:.35+y,z:-.32+r*Math.sin(a)*.83};
}
// A particle advected by the wind catches up over its drag time. Ash settles
// under gravity, while the hot gas has a positive terminal ascent speed.
export function ejecta(t,pressure,wind,ash,azimuth) {
  const tau=ash?.29:.105,launch=(ash?2.5:.45)*(1+pressure);
  const rise=ash?-9.81*tau:.69+pressure*.27;
  const k=-tau*Math.expm1(-t/tau),spread=(ash?.76:.18)*k;
  return {x:wind*(t-k)+spread*Math.cos(azimuth),y:.606+rise*t+(launch-rise)*k,
    z:-.32+spread*.86*Math.sin(azimuth)};
}
export function inFocus(lens,sample){
  const gap=lens.y-sample.y;
  return gap>=.16 && gap<=.33 && Math.hypot(lens.x-sample.x,lens.z-sample.z)<=.13;
}
export function fitsSlide(p,stage,yaw){
  return Math.abs(p.x-stage.x)<.11 && Math.abs(p.z-stage.z)<.083 &&
    Math.abs(Math.sin(yaw))<.28 && p.y>=stage.y && p.y<stage.y+.18;
}
export function fitsSlot(p,station){
  return Math.abs(p.x-station.x)<=.30 && Math.abs(p.z-station.z-.04)<=.24 &&
    p.y>=station.y && p.y<=station.y+.50;
}
