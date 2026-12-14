import { magnetForce, compassBearing } from './magnets.js';
import { clamp, waterPhase, vaporStep, condensationStep, collectorStep, latchStep } from './magnet-water-geology.js';

export const lessons = {
  'metal-sort': ['철 부품 분류대','자석을 종이 양쪽에서 움직여 다섯 물체를 시험하고, 붙은 부품을 바구니로 옮겨요.',
    {Clip:'철 클립 수집',Screw:'철 나사 수집',Can:'알루미늄 캔 시험',Button:'플라스틱 단추 시험',Wood:'나무 조각 시험'}],
  'pole-inspection': ['자석의 양 끝','두 끝에 클립과 스티커가 함께 붙게 해요. 어느 쪽부터 붙여도 돼요.',
    {left:'왼쪽 극 표시',right:'오른쪽 극 표시'}],
  'compass-bench': ['나침반 관찰대','자석을 가까이 옮기고 돌려 두 힘을 비교해요. 자석을 자침 가까이에 가져가 보세요.',
    {attract:'다른 극의 끌어당김',repel:'같은 극의 밀어냄',turn:'자침의 방향 변화'}],
  'magnetic-latch': ['바람을 견디는 문','손잡이 위 받침에 재료를 놓아요. 풍량 75% 이상에서 견디고 손으로 열리는지 두 가지를 시험해요.',
    {wind:'바람에 닫힘',pull:'손으로 열림'}],
  'water-forms': ['온실의 물 표본','얼음과 비커, 주전자를 잡아 물의 상태에 맞는 받침에 내려놓아요.',
    {Ice:'고체 · 얼음',Beaker:'액체 · 물',Kettle:'기체 · 수증기'}],
  'freezing-measurement': ['물과 얼음 측정대','노란 단추로 빈 저울의 영점을 맞춰요. 오른쪽 실린더를 올려 물과 얼음을 재고, 녹인 뒤의 값도 비교해요.',
    {water:'액체 물',ice:'언 뒤',thaw:'다시 녹인 뒤'}],
  'vapor-route': ['수증기의 이동','비커를 왼쪽 열판에 올리고 주황 손잡이를 오른쪽으로 밀어요. 탐지기 끝을 끓는 비커와 젖은 천 바로 위에 각각 대요.',
    {boil:'끓는 물 위',dry:'마르는 천 위'}],
  'condensation-trail': ['컵 바깥의 물방울','공기 중 물이 맺히는 조건을 찾아요. 얼음을 왼쪽 컵에 넣고 탐침 끝을 컵과 오른쪽 수조 바깥 벽에 대요.',
    {cold:'찬 컵 바깥',warm:'따뜻한 수조 바깥'}],
  'collector-design': ['물방울 수집기','컵은 금색 고리, 뚜껑은 두 받침에 놓아요. 주황 손잡이를 오른쪽으로 밀어 뚜껑 세 종류를 비교해요.',
    {Flat:'평평한 뚜껑',Hole:'구멍 뚫린 뚜껑',Slope:'기울어진 뚜껑'}],
};

export const defaultMagnetGripHeight=quest=>quest==='compass-bench' ? .12 : .18;

export function record(quest, saved={}) {
  const entries = {};
  for (const key of Object.keys(lessons[quest][2])) {
    if (typeof saved?.entries?.[key] === 'string') entries[key] = saved.entries[key];
  }
  return { entries, ready:Object.keys(entries).length === Object.keys(lessons[quest][2]).length };
}

export function poles(p) {
  return [-1,1].map(sign => ({x:p.x+sign*.20*Math.cos(p.angle || 0), y:p.y,
    z:p.z-sign*.20*Math.sin(p.angle || 0), sign}));
}

// Model metres, kilograms and a finite pole face radius of 4 cm.
export function ironForce(id,mass,p,pole) {
  if (!/^(Clip\d*|Screw)$/.test(id)) return {x:0,y:0,z:0};
  const dx=pole.x-p.x, dy=pole.y-p.y, dz=pole.z-p.z;
  const k=.40*mass/Math.pow(dx*dx+dy*dy+dz*dz+.04**2,1.5);
  return {x:k*dx,y:k*dy,z:k*dz};
}
const fieldUnits = p => ({x:p.x*125,y:p.y*125,z:p.z*125,northAngle:-(p.angle || 0)});
export function barForce(a,b,mass) {
  const f=magnetForce(fieldUnits(a),fieldUnits(b));
  return {x:f.x*mass*.8,y:0,z:f.z*mass*.8};
}
export function compassTarget(p,bars) {
  return -compassBearing(fieldUnits(p),bars.map(fieldUnits))*Math.PI/180;
}
export function needleTorque(angle,target,speed) {
  return 26*Math.sin(target-angle)-6*speed;
}
export function doorStep(state,material,action,dt) {
  return latchStep(state,{gap:0,offset:['Magnet','Plate'].includes(material)?0:1000,
    wind:5,mode:action==='wind'?0:1,pull:action==='pull'?32:0},dt);
}
export const phaseFor = {Ice:'Solid',Beaker:'Liquid',Kettle:'Gas'};
export function freezingReading(frozen,mass=100) {
  return {g:mass,mL:mass/(frozen ? .917 : 1)};
}
export function vaporTrial(state,dt,power=440) {
  return vaporStep(state,{temp:32,humidity:32,power,loss:1.4,glass:32,evaporation:1.6e-7},dt);
}
export function condensed(temp,dt,humidity=70) {
  return condensationStep({outside:0},{humidity,plate:temp},dt).outside;
}
export function collectorTrial(state,lid,dt,angle=20) {
  return collectorStep(state,{base:55,lid:lid==='Hole'?35:8,tilt:lid==='Slope'?clamp(angle,0,20):0},dt);
}
export function liquidHeight(amount,capacity) { return clamp(amount/capacity,0,1); }

export const waterBenchY=.078;
export const radial=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
export const above=(tip,base,rim,radius)=>
  radial(tip,base)<radius && tip.y>=rim && tip.y<=rim+.14;

export function touchesWall(tip,base,radius,height) {
  const gap=radial(tip,base)-radius;
  return gap>=-.009 && gap<.041 && tip.y>base.y+.045 && tip.y<base.y+height-.012;
}

// Specific enthalpy in J/g. A thermostatic stage limits the specimen to -6…20 °C.
// One classroom second represents 24 s at 400 W delivered to a 100 g sample.
export const initialEnthalpy=333.5+4.184*20;
export function thermalStage(energy,drive,dt) {
  const phase=waterPhase(clamp(energy+drive*96*dt,-12.6,initialEnthalpy));
  return {...phase,mL:phase.water+phase.ice/.917};
}

// One observation per weighing. A thaw measurement cannot also count as
// a separate reading of liquid water. Re-weighing gives a new observation.
export function sampleObservation(entries,ice,seen){
  if(ice===100)return entries.ice?null:'ice';
  if(ice!==0 || seen)return null;
  if(entries.ice&&!entries.thaw)return 'thaw';
  return entries.water?null:'water';
}
export function balanceReading(loaded,offset,mass=100){
  return Math.round(((loaded?mass:0)+offset)*10)/10;
}
export function coverPoint(x,angle,depth=.024) {
  const a=angle*Math.PI/180;
  return {x:x*Math.cos(a)-depth*Math.sin(a),y:-x*Math.sin(a)-depth*Math.cos(a)};
}

export function alignedLid(p,yaw) {
  // Both ends of the cover must rest on the padded rails.
  return [-1,1].every(sign=>
    Math.abs(p.x+.28*sign*(Math.cos(yaw)-1))<=.068 &&
    Math.abs(p.z+.21-.28*sign*Math.sin(yaw))<=.085);
}

export function waterProbe(quest,probe,yaw,targets) {
  const tip={x:probe.x-.177*Math.sin(yaw),y:probe.y,z:probe.z-.177*Math.cos(yaw)};
  if(quest==='vapor-route') {
    const {beaker,cloth,boiling,wet}=targets;
    if(boiling && above(tip,beaker,beaker.y+.35,.16))return 'boil';
    if(wet && above(tip,cloth,cloth.y+.155,.17))return 'dry';
  } else {
    const {cold,warm,beads}=targets;
    if(beads && touchesWall(tip,cold,.20,.43))return 'cold';
    if(touchesWall(tip,warm,.27,.24))return 'warm';
  }
  return null;
}

// The rack stands above the receiver, not underneath it.
export const receiverFits=(p)=>radial(p,{x:.31,z:-.21})<.076;
// Resolve the open space below the lid separately from its top face.
// A receiver underneath may slide out sideways. It cannot cross the lid vertically.
export function receiverHeight(from,to,cup,lid){
  const margin=.004;
  const low=lid.position.y-lid.bottom-cup.top-margin;
  const high=lid.position.y+lid.top+cup.bottom+margin;
  const inside=p=>radial(p,lid.position)<lid.radius+cup.radius-.015;
  if(!inside(to))return to.y;
  if(inside(from)){
    if(from.y<=low+1e-5)return Math.min(to.y,low);
    if(from.y>=high-1e-5)return Math.max(to.y,high);
  }
  return to.y<=low?to.y:Math.max(to.y,high);
}

export function lidsOverlap(a,yaw,b,otherYaw){
  const delta={x:b.x-a.x,z:b.z-a.z};
  // Four separating axes in the worktop plane, matching the Rapier cuboids.
  for(const angle of [yaw,otherYaw]){
    const c=Math.cos(angle),s=Math.sin(angle);
    const turn=yaw-otherYaw,u=Math.abs(Math.cos(turn)),v=Math.abs(Math.sin(turn));
    if(Math.abs(delta.x*c-delta.z*s)>=.317*(1+u)+.16*v ||
       Math.abs(delta.x*s+delta.z*c)>=.16*(1+u)+.317*v)return false;
  }
  return true;
}
