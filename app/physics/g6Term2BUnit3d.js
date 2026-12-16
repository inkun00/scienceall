import {isElectrical,circuitRecord} from './electricalReadings.js';
import {materials,blocks,fieldRecord,surfaceTemperature} from './fieldEvidence.js';
export {rainfall,surfaceTemperature} from './fieldEvidence.js';
export { createSupport, createFoot } from './g6Term2AUnit3d.js';
export const lessons = {
  'closed-loop': ["전선 끝을 이어 불 켜기","집게 한 개의 금속 끝을 단자에 대고, 나머지 집게를 다른 단자에 대 보세요.",["한 끝만 연결","서로 다른 단자"]],
  'conductor': ["시험편 회로","시험편을 하나씩 두 접점 사이에 놓고 전구에 불이 들어오는지 비교하세요.",["구리","흑연","플라스틱"]],
  'series': ["직렬 전지와 밝기","빈 슬롯에 도선과 두 번째 전지를 번갈아 끼워 보세요.",["연결 도선","두 번째 전지"]],
  'electromagnet': ["전자석과 철 조각","철 조각을 놓고 전원을 켜 보세요. 같은 배치와 다이얼 눈금으로 30회와 60회를 각각 2초 비교하고 전원을 꺼요.",["30회 감았을 때","60회 감았을 때","전원을 끈 뒤"]],
  'efficient': ["같은 밝기, 다른 소비 전력","두 조명의 밝기를 맞추고 전력계를 접점에 대요. TV의 대기 상태와 플러그를 뺀 상태도 비교하세요.",["LED","백열전구","TV 대기","TV 플러그 뽑힘"]],
  'heat-survey': ["마을의 표면 온도 지도","노란 온도계를 끌어 측정 원을 세 곳에 대세요. 시각과 거리를 맞춰 비교해요.",["나무 그늘","풀밭","아스팔트"]],
  'rain-design': ["같은 비가 내린 마을","정원이나 포장을 강우 장치 아래 틀에 놓고 비를 내려요. 같은 양의 비로 정원 비율이 다른 두 설계를 비교해요.",["설계 A","설계 B"]],
  'job-tools': ["현장에서 찾은 단서","자동 레벨로 표척 두 개를 읽고, 돋보기로 발자국을 확대하고, 수온 탐침 끝을 물에 담가요. 어느 조사부터 해도 좋아요.",["표척 A","표척 B","물가의 흔적","하천 수온"]],
  'career-plan': ["미래 마을 조사 제안","마을 문제와 내 역할을 고르고, 위쪽 세 칸에 조사 기구·자료·동료를 하나씩 올려요. 무엇부터 정해도 좋아요.",["마을 문제","조사 기구","모을 자료","협력 동료","내 역할"]],
};
export const toolsByQuest = {
  'closed-loop': ["Red","Black"],
  'conductor': ["Copper","Graphite","Plastic"],
  'series': ["Bridge","Cell"],
  'electromagnet': ["Iron0","Iron1","Iron2"],
  'efficient': ["Meter"],
  'heat-survey': ["Thermometer"],
  'rain-design': ["Garden","Paving"],
  'job-tools': ["Survey","Lens","Tester"],
  'career-plan': ["Temp","Gauge","Camera","Map","Volume","Tracks","Climate","Engineer","Biologist"],
};
export const stationLabels = {
  'closed-loop': ["옆단자","아래단자"],
  'conductor': ["시험 간격"],
  'series': ["두 번째 슬롯"],
  'electromagnet': [],
  'efficient': ["LED","백열전구","TV"],
  'heat-survey': ["나무 그늘","풀밭","아스팔트"],
  'rain-design': ["강우 시험 구역"],
  'job-tools': ["지형 경사","생물 흔적","하천 물"],
  'career-plan': ["조사 기구","얻고 싶은 증거","협력할 전문가"],
};
export const toolLabels = {
  Red: '빨간 집게', Black: '검정 집게',
  Copper: '구리', Graphite: '흑연', Plastic: '플라스틱',
  Bridge: '연결 도선', Cell: '두 번째 전지',
  Iron0: '철 조각 1', Iron1: '철 조각 2', Iron2: '철 조각 3',
  Meter: '전력계', Plug:'TV 플러그',
  ...materials,
};
export const planGroups=blocks;
export function record(q,value) {
  return isElectrical(q)?circuitRecord(q,value):fieldRecord(q,value);
}
export const loopClosed = (a,b) => (a===0 && b===1) || (a===1 && b===0);
export const conductorCurrent = id => 1.5 / (18 + ({Copper:1, Graphite:17}[id] ?? Infinity));
// Each sample is a lumped resistor with half its resistance per contact.
// Solve KCL at two internal nodes with a unit potential difference at the posts.
export function sampleNetwork([cl,cr],[gl,gr],joint,load=0) {
  const l=cl?2:0,r=cr?2:0,u=gl?2/17:0,v=gr?2/17:0;
  const link=joint?1/9:0;
  const a=l+r+link,b=u+v+link,det=a*b-link*link;
  const g=det>0 ? (r*(b*l+link*u)+v*(a*u+link*l))/det :
    (cl&&cr?1:0)+(gl&&gr?1/17:0);
  return g ? 1.5/(18+load+1/g) : 0;
}
export function seriesCircuit(id) {
  const voltage = id==='Cell' ? 3 : id==='Bridge' ? 1.5 : 0;
  return { voltage, current:voltage/18, power:voltage**2/18 };
}
// Clamp at the contact radius where point attraction ceases to apply.
export const magneticForce = (on,turns,r) => on ? .00065 * turns / Math.max(.065,r)**2 : 0;
export const devicePower = (slot,plugged) => [9,60,plugged?4:0][slot];
export function thermometerStep(temp,slot,dt){
  const surface=surfaceTemperature(slot);
  const target=surface??25,tau=surface===undefined?2:.25;
  return temp+(target-temp)*(-Math.expm1(-dt/tau));
}
export const advanceRain = (time,dt,ready) => ready && time>=0 ? Math.min(2,time+dt) : time;
export const rainAfterDrop = (time,from,to) => from===to ? time : -1;
// Display a partition of the rounded total. Final 1% area steps need up to
// three decimals at 15 L. Keep the original 30 L records unchanged.
export function rainVolumes(litres,{runoff},done){
  const scale=done?1000:10;
  const total=Math.round(litres*scale),flow=Math.round(runoff*scale);
  const part=n=>Number.isInteger(n/scale)?(n/scale).toFixed(1):String(n/scale);
  return [String(total/scale),part(total-flow),part(flow)];
}
export const clue = (id,slot) => toolsByQuest['job-tools'][slot]===id
  ? ['높이 차 1.2 m','물가에 남은 새 발자국','하천 수온 21.8 °C'][slot] : '';
export const proposalComplete = choices => planGroups.every((group,i)=>group.includes(choices[i])) &&
  planGroups[0].indexOf(choices[0])===planGroups[1].indexOf(choices[1]);
