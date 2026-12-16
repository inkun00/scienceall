import {orbitEvidence} from './solarSystem.js';

export const lunarPeriod=29.5;
export function moonPhase(age) {
  const angle=2*Math.PI*((age%lunarPeriod+lunarPeriod)%lunarPeriod)/lunarPeriod;
  return {angle,illuminated:(1-Math.cos(angle))/2,waxing:angle<Math.PI};
}
export function lunarFeature({rim,darkPlain}) {
  return rim?'Crater':darkPlain?'Mare':'Highland';
}
export const diameterRatio=139822/12742.0168;
export function extendPointers(a,b) {
  const dx=b.x-a.x, dz=b.z-a.z;
  return {x:b.x+5*dx,z:b.z+5*dz,angle:Math.atan2(dz,dx)};
}

export const phasesByDay={Crescent:3,First:8,Full:15,Last:23,Waning:28};
export function phaseAt(day){
  const phase=moonPhase(day-1);
  return {...phase,sun:[Math.sin(phase.angle),0,-Math.cos(phase.angle)],
    side:phase.illuminated<.015?'거의 보이지 않아요':phase.illuminated>.985?'둥글어요':phase.waxing?'오른쪽이 밝아요':'왼쪽이 밝아요'};
}
// Azimuthal equidistant chart centred on the north celestial pole. Fixed
// J2000 directions, independent of observing location and time of day.
export const northStars=[
  ['Alkaid',13.793,49.31,1.86],['Mizar',13.399,54.93,2.27],['Alioth',12.900,55.96,1.77],
  ['Megrez',12.257,57.03,3.31],['Phecda',11.898,53.69,2.44],['Merak',11.031,56.38,2.37],
  ['Dubhe',11.062,61.75,1.79],['Polaris',2.530,89.26,1.98]
].map(([name,ra,dec,mag])=>{
  const a=(ra-11.9)*Math.PI/12,r=(90-dec)*.031;
  return {name,ra,dec,mag,x:.349-r*Math.cos(a),z:-.047-r*Math.sin(a)};
});
export function direction(a,b){return Math.atan2(b.z-a.z,b.x-a.x);}
export const guideAngle=direction(northStars[5],northStars[6]);
export function sightError(angle){
  const diff=angle-guideAngle;
  return Math.atan2(Math.sin(diff),Math.cos(diff))*180/Math.PI;
}
export function validPlan(date,time){
  return typeof date==='string'&&/^음력 (?:[1-9]|[12][0-9]|30)일$/.test(date)&&
    typeof time==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
}

// Each row gives the specimen ID, its label, the destination ID and its label.
export const lessons={
  'moon-surface': {
    title:'달 표면 관찰대', guide:'두 지형 위로 확대경을 옮겨 고도를 읽고, 표면의 특징에 맞는 핀을 꽂아요. 핀을 먼저 놓아도 돼요.',
    rows:[
      ['DarkPin','어두운곳','Mare','달의바다'],
      ['RoundPin','둥근흔적','Crater','충돌구']
    ]
  },
  'moon-calendar': {
    title:'달의 모양 달력', guide:'날짜를 돌려 8일과 23일의 밝은 쪽을 비교해요. 달 모형과 다음 달 관찰 계획도 놓아요.',
    rows:[
      ['Crescent','초승달','Day0','음력3일'],
      ['First','상현달','Day1','음력8일'],
      ['Full','보름달','Day2','음력15일'],
      ['Last','하현달','Day3','음력23일'],
      ['Waning','그믐달','Day4','음력28일'],
      ['Plan','계획카드','Next','다음달계획']
    ]
  },
  'planet-map': {
    title:'태양계 궤도 모형', guide:'여덟 행성의 순서와 모습을 기록하고 지구와 목성의 크기를 비교해요.',
    rows:[
      ['Mercury','수성','Orbit1','1번'],
      ['Venus','금성','Orbit2','2번'],
      ['Earth','지구','Orbit3','3번'],
      ['Mars','화성','Orbit4','4번'],
      ['Jupiter','목성','Orbit5','5번'],
      ['Saturn','토성','Orbit6','6번'],
      ['Uranus','천왕성','Orbit7','7번'],
      ['Neptune','해왕성','Orbit8','8번']
    ]
  },
  'polaris-route': {
    title:'북극성 길잡이', guide:'국자 끝의 두 별에 별자리 자를 맞춰요. 약 다섯 간격을 더 가서 북극성에 핀을 꽂고 태양과 금성을 구별해요.',
    rows:[
      ['SunBlock','태양','Star','별'],
      ['VenusBlock','금성','Planet','행성'],
      ['NorthPin','안내핀','North','북극성']
    ]
  },
  'pond-components': {
    title:'연못의 구성 요소', guide:'표본을 집어 생물 요소 함과 비생물 환경 요소 함에 나누어 놓아요.',
    rows:[
      ['Water','물','Abiotic','비생물'],
      ['Stone','돌','Abiotic','비생물'],
      ['Grass','풀','Biotic','생물'],
      ['Frog','개구리','Biotic','생물']
    ]
  },
  'pond-roles': {
    title:'연못 생물의 역할', guide:'갈대와 달팽이, 버섯이 어떻게 양분을 얻는지 생각하며 역할 받침에 놓아요.',
    rows:[
      ['Reed','갈대','Producer','생산자'],
      ['Snail','달팽이','Consumer','소비자'],
      ['Fungus','버섯','Decomposer','분해자']
    ]
  },
  'pond-food-web': {
    title:'연못 먹이그물 연결판', guide:'풀부터 뱀까지 차례로 놓고 먹이에서 먹는 생물 쪽으로 화살표를 이어요. 나방에서 개구리로 이어지는 가지도 살펴봐요.',
    rows:[
      ['Grass','풀','Stage0','생산자'],
      ['Insect','메뚜기','Stage1','풀을먹어요'],
      ['Frog','개구리','Stage2','곤충을먹어요'],
      ['Snake','뱀','Stage3','개구리를먹어요'],
      ['Arrow0','화살표1','Link0','연결1'],
      ['Arrow1','화살표2','Link1','연결2'],
      ['Arrow2','화살표3','Link2','연결3']
    ]
  },
  'pond-protection': {
    title:'연못 산책길 복원', guide:'밟힌 물가에는 우회 데크를, 쓰레기 옆에는 수거함을, 산책길 입구에는 안내판을 설치해요.',
    rows:[
      ['Deck','목재데크','Bank','밟힌물가'],
      ['Bin','분리수거함','Drain','배수구'],
      ['Sign','안내판','Gate','길입구']
    ]
  }
};
export const planets=lessons['planet-map'].rows.map(([id])=>id);
export function accepts(quest,id,zone,entries={}) {
  const rows=lessons[quest].rows;
  if (!rows.some(([key,,target])=>key===id && zone===target)) return false;
  if (quest==='pond-food-web') {
    const stage=rows.findIndex(row=>row[0]===id);
    if(stage<4) return stage===0 || Boolean(entries[rows[stage-1][0]]);
    return Boolean(entries[rows[stage-4][0]] && entries[rows[stage-3][0]]);
  }
  return true;
}
export function protectionScore(entries) {
  return lessons['pond-protection'].rows.filter(([id])=>entries[id]).length;
}
export function labelsFor(quest) {
  const labels=Object.fromEntries(lessons[quest].rows.map(([id,label])=>[id,label]));
  if(quest==='moon-surface') Object.assign(labels,{InspectMare:'바다 관찰',InspectCrater:'충돌구 관찰'});
  if(quest==='moon-calendar')labels.Sides='상현·하현 비교';
  if(quest==='polaris-route')labels.Sight='북두칠성 방향';
  if(quest==='planet-map') labels.Compare='크기 비교';
  return labels;
}
export function record(quest,saved) {
  const labels=labelsFor(quest);
  const entries=Object.fromEntries(Object.keys(labels).filter(id=>
    typeof saved?.entries?.[id]==='string' && saved.entries[id].trim()).map(id=>[id,saved.entries[id]]));
  return {entries,ready:quest==='planet-map'?orbitEvidence(entries):Object.keys(entries).length===Object.keys(labels).length};
}
