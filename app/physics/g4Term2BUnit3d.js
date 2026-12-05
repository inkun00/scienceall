import { coastalLevel, coastalState } from './g4CoastalBasin3d.js';

export const annualTemperatures = Array.from({length:30}, (_,i) => ({
  year:1991+i, temperature:12.6+.05*i+[0,.24,-.12,.08,-.2][i%5]
}));

// Least-squares slope in degrees Celsius per year.
export function temperatureSlope(points) {
  if (points.length<2) return 0;
  const mean=key=>points.reduce((sum,p)=>sum+p[key],0)/points.length;
  const year=mean('year'), temperature=mean('temperature');
  const variance=points.reduce((sum,p)=>sum+(p.year-year)**2,0);
  return variance ? points.reduce((sum,p)=>sum+(p.year-year)*(p.temperature-temperature),0)/variance : 0;
}

export const flux={Car:2, Plant:6, Forest:-3}; // Relative units in the village model.
export function carbonBalance(sites) {
  return [...new Set(sites)].reduce((sum,id)=>sum+flux[id],0);
}
export const elevations={Walk:3, House:7, Hall:12};
export const floodedSites=level=>Object.keys(elevations).filter(id=>level+1e-9>=elevations[id]);

export const lessons={
  'climate-records':{
    model:'records', title:'기후 기록 분석대', guide:'날씨 일기와 10년씩 묶은 연평균 기온 막대를 분류하고 30년 동안의 변화를 읽어 보세요.',
    zones:{Weather:'단기 날씨 기록',Climate:'장기 기후 변화 자료'},
    rows:[['Diary','오늘 비 18 °C','Weather'],['Early','1991~2000년','Climate'],['Middle','2001~2010년','Climate'],['Late','2011~2020년','Climate']]
  },
  'human-activities':{
    model:'human-activities', title:'마을 온실가스 조사', guide:'탐침을 자동차, 발전소, 숲에 대 보세요. 측정한 곳의 활동 블록을 증가함이나 감소함에 놓으세요.',
    zones:{Increase:'온실가스 증가',Decrease:'온실가스 감소'},
    rows:[['Car','연료 자동차','Increase'],['Forest','자라는 숲','Decrease'],['Plant','석탄 발전소','Increase']]
  },
  'rising-sea':{
    model:'rising-sea', title:'해안 마을 침수 수조', guide:'얼음을 육지 받침에 놓고 전등 스위치를 켜요. 물이 닿는 곳에 낮은 곳부터 깃발을 꽂아요.',
    zones:{Walk:'해안 산책로',House:'주택',Hall:'언덕 마을회관'},
    rows:[['First','첫째 깃발','Walk'],['Second','둘째 깃발','House'],['Third','셋째 깃발','Hall']]
  },
  'climate-impacts':{
    model:'impacts', title:'폭염·가뭄 마을 조사', guide:'마른 연못, 뜨거운 지붕, 시든 밭을 살펴보고 각 장소에서 일어날 변화를 연결하세요.',
    zones:{Pond:'마른 연못',Roof:'뜨거운 지붕',Field:'시든 밭'},
    rows:[['Harvest','수확량 감소','Field'],['Habitat','물고기 서식지 감소','Pond'],['Health','온열 질환 위험','Roof']]
  },
  'climate-plan':{
    model:'plan', title:'마을 기후 행동 회의', guide:'대중교통, 절전, 그늘막, 무더위 쉼터 카드를 두 구역에 놓아 마을 계획을 완성하세요.',
    zones:{Energy:'에너지 절약',Heat:'폭염 대비'},
    rows:[['Bus','대중교통 이용','Energy'],['Shade','그늘막 설치','Heat'],['Power','불 끄기','Energy'],['Shelter','무더위 쉼터','Heat']]
  }
};

export function accepts(quest,id,zone,{entries={},measured={},level=0}={}) {
  const rows=lessons[quest].rows, index=rows.findIndex(row=>row[0]===id);
  if (index<0 || rows[index][2]!==zone) return false;
  if (quest==='human-activities') return measured[id]===true;
  if (quest==='rising-sea') return floodedSites(level).includes(zone) &&
    rows.slice(0,index).every(([key,,site])=>entries[key]===site);
  return true;
}

export function record(quest,saved={}) {
  const entries={}, measured={};
  const coastal=quest==='rising-sea'?coastalState(saved?.coastal):undefined;
  const level=coastal?coastalLevel(coastal):0;
  if (quest==='human-activities')
    for (const id of Object.keys(flux)) if (saved?.measured?.[id]===true) measured[id]=true;
  for (const [id,,zone] of lessons[quest].rows) {
    if (saved?.entries?.[id]===zone && accepts(quest,id,zone,{entries,measured,level})) entries[id]=zone;
  }
  return {entries,measured,level,...(coastal?{coastal}:{}),ready:lessons[quest].rows.every(([id])=>Boolean(entries[id]))};
}

export function observation(quest,state) {
  if (quest==='climate-records' && ['Early','Middle','Late'].every(id=>state.entries[id]))
    return '가상 관측소의 30년 추세 · 10년마다 약 '+(10*temperatureSlope(annualTemperatures)).toFixed(1)+' °C 상승';
  if (quest==='human-activities') {
    const net=carbonBalance(Object.keys(state.measured));
    return '측정한 곳의 CO₂ 수지(모형 단위) '+(net>0?'+':'')+net;
  }
  if (quest==='rising-sea') return '모형 수위 '+(Math.floor((state.level+1e-9)*10)/10).toFixed(1)+' cm · 물이 닿은 곳 '+
    (floodedSites(state.level).map(id=>lessons[quest].zones[id]).join(', ') || '없음');
  return state.ready ? '마을 조사 기록을 완성했어요.' : '';
}
