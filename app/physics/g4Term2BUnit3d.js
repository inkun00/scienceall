import { gasLesson, gasState, gasReady, gasObservation, gasAction } from './g4Gas.js';
import { heatLesson, heatState, heatReady, heatObservation, heatAction } from './g4Heat.js';
import { planLesson, planState, planAccepts, planReady, planObservation, planAction } from './g4Plan.js';
import { coastalLevel, coastalState, placeCoastalIce } from './g4CoastalBasin3d.js';

import { incheonDecades } from '../content/incheonClimate.js';

// Integer tenths match the precision of the published means.
export const transitions=incheonDecades.slice(1).map((to,i)=>{
  const from=incheonDecades[i];
  return {from,to,delta:Math.round(10*(to.mean-from.mean))};
});
export const changeChoices=[...new Set(transitions.flatMap(({delta})=>[delta,-delta]))].sort((a,b)=>a-b);

export const PROBE_SAMPLE_SECONDS = 1.2; // Interface feedback, not a real sensor duration.
export const PROBE_ALIGNMENT_RADIUS = .12;
export function advanceClimateProbe(previous, site, seconds) {
  if (!gasLesson.rows.some(([id])=>id===site)) return null;
  const elapsed = previous?.site === site ? previous.elapsed : 0;
  return { site, elapsed: Math.min(PROBE_SAMPLE_SECONDS, elapsed + (Number.isFinite(seconds) ? Math.max(0, seconds) : 0)) };
}
export const climateProbeReady = sample => sample?.elapsed >= PROBE_SAMPLE_SECONDS;

export const elevations={Walk:3, House:7, Hall:12};
export const floodedSites=level=>Object.keys(elevations).filter(id=>level+1e-9>=elevations[id]);

export const lessons={
  'climate-records':{
    model:'records', title:'인천 기후 자료 읽기', guide:'날씨 일기와 기후 카드를 나누어 놓아요. 이웃한 두 기간의 평균 기온이 얼마나 오르거나 내렸는지 두 번 비교해요.',
    zones:{Weather:'단기 날씨 기록',Climate:'장기 기후 변화 자료'},
    rows:[['Diary','날씨 일기 예시','Weather'], ...incheonDecades.map(({id,years})=>[id,years,'Climate'])]
  },
  'human-activities':gasLesson,
  'rising-sea':{
    model:'rising-sea', title:'해안 마을 침수 수조', guide:'육지 얼음 두 개를 하나씩 받침에 놓고 전등을 켜요. 물이 닿은 곳에 맞는 깃발을 꽂아요.',
    zones:{Walk:'해안 산책로',House:'주택',Hall:'언덕 마을회관'},
    rows:[['First','첫째 깃발','Walk'],['Second','둘째 깃발','House'],['Third','셋째 깃발','Hall']]
  },
  'climate-impacts':heatLesson,
  'climate-plan':planLesson
};

export function accepts(quest,id,zone,{entries={},measured={},level=0}={}) {
  const rows=lessons[quest].rows, index=rows.findIndex(row=>row[0]===id);
  if (index<0 || rows[index][2]!==zone) return false;
  if (quest==='climate-plan') return planAccepts(id,entries);
  if (quest==='human-activities') return measured[id]===true;
  if (quest==='rising-sea') return floodedSites(level).includes(zone);
  return true;
}

export function record(quest,saved={}) {
  const entries={};
  const gas=quest==='human-activities'?gasState(saved):{};
  const measured=gas.measured??{};
  const coastal=quest==='rising-sea'?coastalState(saved?.coastal):undefined;
  const level=coastal?coastalLevel(coastal):0;
  for (const [id,,zone] of lessons[quest].rows) {
    if (saved?.entries?.[id]===zone && accepts(quest,id,zone,{entries,measured,level})) entries[id]=zone;
  }
  const state={entries,measured,level,...(coastal?{coastal}:{}),ready:lessons[quest].rows.every(([id])=>Boolean(entries[id]))};
  if (quest==='climate-records') {
    state.changes={};
    for (const {from,to,delta} of transitions) {
      const choice=saved?.changes?.[to.id];
      if (entries[from.id] && entries[to.id] && changeChoices.includes(choice)) state.changes[to.id]=choice;
      if (state.changes[to.id]!==delta) state.ready=false;
    }
  }
  if (quest==='human-activities') {
    Object.assign(state,gas);
    state.ready=gasReady(state);
  }
  if (quest==='climate-impacts') {
    Object.assign(state,heatState(saved));
    state.ready=state.ready && heatReady(state);
  }
  if (quest==='climate-plan') {
    Object.assign(state,planState(saved,entries));
    state.ready=planReady(state);
  }
  return state;
}

export function climateAction(quest,state,action) {
  const {type,id,zone}=action;
  let next=state;
  if (type==='place') {
    if (state.coastal && state.entries[id] && zone===''){
      const entries={...state.entries};delete entries[id];next={...state,entries};
    } else if (!state.entries[id] && accepts(quest,id,zone,state))
      next={...state,entries:{...state.entries,[id]:zone}};
  } else if (state.changes && type==='change')
    next={...state,changes:{...state.changes,[id]:action.delta}};
  else if (state.coastal && type==='lamp')
    next={...state,coastal:{...state.coastal,lamp:!state.coastal.lamp}};
  else if (state.coastal && type==='ice')
    next={...state,coastal:placeCoastalIce(state.coastal,action.index,action.at)};
  else if (state.gas) next=gasAction(state,action);
  else if (state.heat) next=heatAction(state,action);
  else if (state.plan) next=planAction(state,action);
  return next===state?state:record(quest,next);
}

export function observation(quest,state) {
  if (quest==='climate-records' && state.ready)
    return '인천에서는 '+(transitions[0].delta/10).toFixed(1)+' °C 올랐다가 '+
      (-transitions[1].delta/10).toFixed(1)+' °C 내렸어요. 마지막 평균은 처음보다 '+
      (incheonDecades[2].mean-incheonDecades[0].mean).toFixed(1)+' °C 높아요.';
  if (quest==='human-activities') return gasObservation(state);
  if (quest==='climate-impacts') return heatObservation(state);
  if (quest==='climate-plan') return planObservation(state);
  if (quest==='rising-sea') return '모형 수위 '+(Math.floor((state.level+1e-9)*10)/10).toFixed(1)+' cm · 물이 닿은 곳 '+
    (floodedSites(state.level).map(id=>lessons[quest].zones[id]).join(', ') || '없음');
  return state.ready ? '마을 조사 기록을 완성했어요.' : '';
}
