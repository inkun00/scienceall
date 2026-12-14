import {isElectrical,circuitRecord} from './electricalReadings.js';
export { createSupport, createFoot } from './g6Term2AUnit3d.js';
export const lessons = {
  'closed-loop': ["전선 끝을 이어 불 켜기","집게 한 개의 금속 끝을 단자에 대고, 나머지 집게를 다른 단자에 대 보세요.",["한 끝만 연결","서로 다른 단자"]],
  'conductor': ["시험편 회로","시험편을 하나씩 두 접점 사이에 놓고 전류를 비교하세요.",["구리","흑연","플라스틱"]],
  'series': ["직렬 전지와 밝기","빈 슬롯에 도선과 두 번째 전지를 번갈아 끼워 보세요.",["연결 도선","두 번째 전지"]],
  'electromagnet': ["전자석과 철 조각","철 조각을 놓고 전원을 켜 보세요. 같은 배치와 전류로 30회와 60회를 각각 2초 비교하고 전원을 꺼요.",["30회 감았을 때","60회 감았을 때","전원을 끈 뒤"]],
  'efficient': ["같은 밝기, 다른 소비 전력","두 조명의 광속을 맞추고 전력계를 접점에 대요. TV의 대기 상태와 플러그를 뺀 상태도 비교하세요.",["LED","백열전구","TV 대기","TV 플러그 뽑힘"]],
  'heat-survey': ["마을의 표면 온도 지도","같은 시각에 온도계를 세 곳에 대고 표면 온도를 비교하세요.",["나무 그늘","풀밭","아스팔트"]],
  'rain-design': ["같은 비가 내린 마을","바닥을 시험대에 놓고 비 내리기를 누르세요. 두 바닥에 모인 물을 비교하세요.",["빗물 정원","단단한 포장"]],
  'job-tools': ["현장에서 찾은 단서","도구를 현장에 놓아 경사, 생물 흔적, 물의 상태를 조사하세요.",["경사 조사","생물 조사","수질 조사"]],
  'career-plan': ["미래 마을 조사 제안","마을에서 조사할 주제를 생각하며 기구와 증거, 전문가 블록을 해당 칸에 놓으세요.",["조사 기구","얻고 싶은 증거","협력할 전문가"]],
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
  Bridge: '연결 도선', Cell: '전지 1.5 V',
  Iron0: '철 조각 1', Iron1: '철 조각 2', Iron2: '철 조각 3',
  Meter: '전력계', Plug:'TV 플러그',
  Thermometer: '표면 온도계',
  Garden: '빗물 정원', Paving: '단단한 포장',
  Survey: '측량기', Lens: '생물 돋보기', Tester: '수질 측정기',
  Temp: '온도계', Gauge: '우량계', Camera: '생태 카메라', Map: '온도 지도', Volume: '강수량', Tracks: '발자국 사진', Climate: '기후 연구원', Engineer: '수자원 공학자', Biologist: '생태학자',
};

export const planGroups = [['Temp','Gauge','Camera'],['Map','Volume','Tracks'],['Climate','Engineer','Biologist']];
export function record(q,value) {
  if(isElectrical(q))return circuitRecord(q,value);
  const entries = lessons[q][2].map((_,i)=>typeof value?.entries?.[i]==='string' ? value.entries[i] : '');
  const old=entries.slice();
  const choices=q==='career-plan' && entries.map((label,i)=>planGroups[i].find(id=>toolLabels[id]===label));
  if(choices) choices.forEach((id,i)=>{if(!id)entries[i]='';});
  const previous=value?.previous ?? (entries.some((v,i)=>v!==old[i]) ? old : undefined);
  return { entries, ...(previous && {previous}), ready:choices ? proposalComplete(choices) : entries.every(Boolean) };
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
export const surfaceTemperature = slot => [28,34,44][slot];
export function thermometerStep(temp,slot,dt){
  const surface=surfaceTemperature(slot);
  const target=surface??25,tau=surface===undefined?2:.25;
  return temp+(target-temp)*(-Math.expm1(-dt/tau));
}
export const advanceRain = (time,dt,ready) => ready && time>=0 ? Math.min(2,time+dt) : time;
export const rainAfterDrop = (time,from,to) => from===to ? time : -1;
export function rainfall(id,litres=30,garden=1) {
  const f=id==='Garden'?Math.min(1,Math.max(0,garden)):0;
  const infiltrated = litres * (.8*f + .1*(1-f));
  return { infiltrated, runoff:litres-infiltrated };
}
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
