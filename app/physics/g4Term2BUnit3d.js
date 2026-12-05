import { coastalLevel, coastalState } from './g4CoastalBasin3d.js';

import { incheonDecades } from '../content/incheonClimate.js';

export const PROBE_SAMPLE_SECONDS = 1.2; // Interface feedback, not a real sensor duration.
export const PROBE_ALIGNMENT_RADIUS = .12;
export function advanceClimateProbe(previous, site, seconds) {
  if (!Object.hasOwn(flux, site)) return null;
  const elapsed = previous?.site === site ? previous.elapsed : 0;
  return { site, elapsed: Math.min(PROBE_SAMPLE_SECONDS, elapsed + (Number.isFinite(seconds) ? Math.max(0, seconds) : 0)) };
}
export const climateProbeReady = sample => sample?.elapsed >= PROBE_SAMPLE_SECONDS;

export const flux={Car:2, Plant:6, Forest:-3}; // Relative units in the village model.
export function carbonBalance(sites) {
  return [...new Set(sites)].reduce((sum,id)=>sum+flux[id],0);
}
export const elevations={Walk:3, House:7, Hall:12};
export const floodedSites=level=>Object.keys(elevations).filter(id=>level+1e-9>=elevations[id]);

export const lessons={
  'climate-records':{
    model:'records', title:'기후 기록 분석대', guide:'하루 날씨 일기와 인천 관측소의 10년 평균 기온 카드 세 장을 나누어 놓으세요.',
    zones:{Weather:'단기 날씨 기록',Climate:'장기 기후 변화 자료'},
    rows:[['Diary','날씨 일기 예시','Weather'], ...incheonDecades.map(({id,years})=>[id,years,'Climate'])]
  },
  'human-activities':{
    model:'human-activities', title:'마을 온실가스 조사', guide:'탐침 끝을 자동차, 발전소, 숲의 파란 지점에 대고, 표시가 차면 놓아 기록하세요.',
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
    return '인천: 첫 기간보다 마지막 기간이 '+(incheonDecades[2].mean-incheonDecades[0].mean).toFixed(1)+
      ' °C 높지만, 가운데 기간보다는 '+(incheonDecades[1].mean-incheonDecades[2].mean).toFixed(1)+' °C 낮아요.';
  if (quest==='human-activities') {
    if (!Object.keys(state.measured).length) return '';
    const net=carbonBalance(Object.keys(state.measured));
    return '확인한 곳의 CO₂ 모형값 합계 '+(net>0?'+':'')+net+' (실제 측정값 아님)';
  }
  if (quest==='rising-sea') return '모형 수위 '+(Math.floor((state.level+1e-9)*10)/10).toFixed(1)+' cm · 물이 닿은 곳 '+
    (floodedSites(state.level).map(id=>lessons[quest].zones[id]).join(', ') || '없음');
  return state.ready ? '마을 조사 기록을 완성했어요.' : '';
}
