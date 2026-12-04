import { magnetForce, compassBearing } from './magnets.js';
import { clamp, vaporStep, condensationStep, collectorStep, latchStep } from './magnet-water-geology.js';

export const lessons = {
  'metal-sort': ['철 부품 분류대','자석을 종이 양쪽에서 움직여 다섯 물체를 시험하고, 붙은 부품을 바구니로 옮겨요.',
    {Clip:'철 클립 수집',Screw:'철 나사 수집',Can:'알루미늄 캔 시험',Button:'플라스틱 단추 시험',Wood:'나무 조각 시험'}],
  'pole-inspection': ['자석의 양 끝','자석으로 클립을 모으고, 클립이 붙은 두 끝에 스티커를 하나씩 놓아요.',
    {left:'왼쪽 극 표시',right:'오른쪽 극 표시'}],
  'compass-bench': ['나침반 관찰대','자석을 가까이 옮기고 돌려 두 힘을 비교해요. 자석을 자침 가까이에 가져가 보세요.',
    {attract:'다른 극의 끌어당김',repel:'같은 극의 밀어냄',turn:'자침의 방향 변화'}],
  'magnetic-latch': ['바람을 견디는 문','재료를 문손잡이 옆에 끼워 바람 시험을 하고 손잡이를 앞으로 당겨요.',
    {wind:'바람에 닫힘',pull:'손으로 열림'}],
  'water-forms': ['온실의 물 표본','얼음, 비커 속 물, 주전자에서 나오는 수증기를 알맞은 표지로 옮겨요.',
    {Ice:'고체 · 얼음',Beaker:'액체 · 물',Kettle:'기체 · 수증기'}],
  'freezing-measurement': ['물과 얼음 측정대','오른쪽 실린더를 빈 용기의 무게를 뺀 저울에 올려요. 같은 물을 얼리고 다시 녹여 측정해요.',
    {water:'얼기 전',ice:'언 뒤',thaw:'다시 녹인 뒤'}],
  'vapor-route': ['수증기의 이동','탐지기를 비커 위와 젖은 천 위에 차례로 대어 물이 줄어드는 곳을 찾아요.',
    {boil:'끓는 물 위',dry:'마르는 천 위'}],
  'condensation-trail': ['컵 바깥의 물방울','탐침을 따뜻한 수조와 찬 컵의 바깥에 대고 물방울을 비교해요.',
    {cold:'찬 컵 바깥',warm:'따뜻한 수조 바깥'}],
  'collector-design': ['물방울 수집기','뚜껑 세 개를 차례로 접시 위에 놓고, 같은 시간 동안 받는 컵에 모인 물을 비교해요.',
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
export function vaporTrial(state,dt) {
  return vaporStep(state,{temp:32,humidity:32,power:440,glass:32},dt);
}
export function condensed(temp,dt) {
  return condensationStep({outside:0},{humidity:70,plate:temp},dt).outside;
}
export function collectorTrial(state,lid,dt) {
  return collectorStep(state,{base:55,lid:lid==='Hole'?35:8,tilt:lid==='Slope'?20:0},dt);
}
export function liquidHeight(amount,capacity) { return clamp(amount/capacity,0,1); }
