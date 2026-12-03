export const lunarPeriod=29.5;
export function moonPhase(age) {
  const angle=2*Math.PI*((age%lunarPeriod+lunarPeriod)%lunarPeriod)/lunarPeriod;
  return {angle,illuminated:(1-Math.cos(angle))/2,waxing:angle<Math.PI};
}
export function lunarFeature({rim,darkPlain}) {
  return rim?'Crater':darkPlain?'Mare':'Highland';
}
export const diameterRatio=139820/12742;
export function extendPointers(a,b) {
  const dx=b.x-a.x, dz=b.z-a.z;
  return {x:b.x+5*dx,z:b.z+5*dz,angle:Math.atan2(dz,dx)};
}

// Each row gives the specimen ID, its label, the destination ID and its label.
export const lessons={
  'moon-surface': {
    title:'달 표면 관찰대', guide:'확대경으로 어두운 평원과 둥근 구덩이를 살핀 뒤 각각의 관찰 핀을 놓아요.',
    rows:[
      ['DarkPin','어두운곳','Mare','달의바다'],
      ['RoundPin','둥근흔적','Crater','충돌구']
    ]
  },
  'moon-calendar': {
    title:'달의 모양 달력', guide:'날짜를 돌려 밝은 면을 관찰하고 달 모형을 날짜에 놓아요. 다음 달 날짜와 시간을 정해 계획 카드를 놓아요.',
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
    title:'태양계 궤도 모형', guide:'행성을 태양에서 가까운 순서에 맞게 놓아요. 지구와 목성이 놓이면 지름을 비교해요.',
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
    title:'북극성 길잡이', guide:'태양과 금성을 분류하고 국자 끝 두 별의 간격을 바깥쪽으로 다섯 번 연장한 곳에 핀을 꽂아요.',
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
  if (quest==='moon-surface') return Boolean(entries['Inspect'+zone]);
  if (id==='NorthPin') return Boolean(entries.SunBlock && entries.VenusBlock);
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
  if(quest==='planet-map') labels.Compare='지름 비교';
  return labels;
}
export function record(quest,saved) {
  const labels=labelsFor(quest);
  const entries=Object.fromEntries(Object.keys(labels).filter(id=>
    typeof saved?.entries?.[id]==='string' && saved.entries[id].trim()).map(id=>[id,saved.entries[id]]));
  return {entries,ready:Object.keys(entries).length===Object.keys(labels).length};
}
