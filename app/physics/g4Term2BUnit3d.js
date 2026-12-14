import { gasLesson, gasState, gasReady, gasObservation, gasAction } from './g4Gas.js';
import { heatLesson, heatState, heatReady, heatObservation, heatAction } from './g4Heat.js';
import { planLesson, planState, planAccepts, planReady, planObservation, planAction, planReports } from './g4Plan.js';
import { BASIN_AREA_CM2, coastalLevel, coastalState, placeCoastalIce, LAMP_WATTS, ICE_GRAMS, coastalStatus } from './g4CoastalBasin3d.js';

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

// One reported volume at 0.1 mL resolution drives both displays (0.01 cm).
// Do not round across a flag's flood threshold before actual contact.
export function basinReadings(s) {
  const ml=s.seaGrams;
  const shown=Math.round(ml*10)/10;
  const level=shown/BASIN_AREA_CM2;
  const below=Object.values(elevations).includes(level) && coastalLevel(s)+1e-9<level;
  const prefix=below?'<':'';
  const flow=s.runoffGrams<=0?'흐르는 물 없음':
    '흐르는 중 '+(s.runoffGrams<.1?'0.1 mL 미만':s.runoffGrams.toFixed(1)+' mL');
  return {volume:prefix+shown.toFixed(1),depth:prefix+level.toFixed(2).replace(/0$/,''),flow};
}

export const lessons={
  'climate-records':{
    model:'records', title:'인천 기후 자료 읽기', guide:'백엽통의 문을 열어 보고 일기와 10년 평균을 나눠요. 두 기간의 차이를 먼저 예상해도 돼요.',
    zones:{Weather:'단기 날씨 기록',Climate:'장기 기후 변화 자료'},
    rows:[['Diary','날씨 일기 예시','Weather'], ...incheonDecades.map(({id,years})=>[id,years,'Climate'])]
  },
  'human-activities':gasLesson,
  'rising-sea':{
    model:'rising-sea', title:'해안 마을 침수 수조', guide:'얼음을 육지 받침이나 컵으로 옮기고 전등을 켜요. 침수 순서를 예상해 깃발을 꽂고 수위가 닿는지 지켜봐요.',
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
  const entries={},pending={};
  const gas=quest==='human-activities'?gasState(saved):{};
  const measured=gas.measured??{};
  const coastal=quest==='rising-sea'?coastalState(saved?.coastal):undefined;
  const level=coastal?coastalLevel(coastal):0;
  for (const [id,,zone] of lessons[quest].rows) {
    const prediction=(gas.gas || coastal) && saved?.pending?.[id]===zone;
    if ((saved?.entries?.[id]===zone || prediction) && accepts(quest,id,zone,{entries,measured,level})) entries[id]=zone;
    else if(prediction) pending[id]=zone;
  }
  const state={entries,pending,measured,level,...(coastal?{coastal}:{}),ready:lessons[quest].rows.every(([id])=>Boolean(entries[id]))};
  if (quest==='climate-records') {
    state.changes={};
    state.estimates={};
    state.screenOpen=saved?.screenOpen===true;
    for (const {from,to,delta} of transitions) {
      const choice=saved?.changes?.[to.id] ?? saved?.estimates?.[to.id];
      if (entries[from.id] && entries[to.id] && changeChoices.includes(choice)) state.changes[to.id]=choice;
      else if(changeChoices.includes(choice)) state.estimates[to.id]=choice;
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
    state.drafts={};
    for (const [id] of lessons[quest].rows){
      const choice=saved?.drafts?.[id];
      if(typeof choice!=='string' || !Object.hasOwn(planReports,choice))continue;
      if(entries[id])state.plan[id]??=choice;
      else state.drafts[id]=choice;
    }
    state.ready=planReady(state);
  }
  return state;
}

export function climateAction(quest,state,action) {
  const {type,id,zone}=action;
  let next=state;
  if (type==='place') {
    const row=lessons[quest].rows.find(([key])=>key===id);
    if(!row) return state;
    if(state.plan) {
      if(zone!=='' && row[2]!==zone) return state;
      next=planAction(state,{type:zone?'add':'remove',id});
    } else if (zone==='' && (state.entries[id] || state.pending[id])) {
      const entries={...state.entries},pending={...state.pending};
      delete entries[id];delete pending[id];next={...state,entries,pending};
    } else if (row[2]===zone && !state.entries[id] && !state.pending[id]) {
      const key=accepts(quest,id,zone,state)?'entries':'pending';
      next={...state,[key]:{...state[key],[id]:zone}};
    }
  } else if (state.changes && type==='screen') next={...state,screenOpen:!state.screenOpen};
  else if (state.changes && type==='change' && changeChoices.includes(action.delta) && transitions.some(t=>t.to.id===id))
    next={...state,changes:{...state.changes,[id]:action.delta}};
  else if (state.plan && type==='evidence' && !state.entries[id] &&
      lessons[quest].rows.some(([key])=>key===id) && typeof action.evidence==='string' && Object.hasOwn(planReports,action.evidence))
    next={...state,drafts:{...state.drafts,[id]:action.evidence}};
  else if (state.coastal && type==='watts' && Number.isInteger(action.watts) && action.watts>=0 && action.watts<=LAMP_WATTS)
    next={...state,coastal:{...state.coastal,watts:action.watts}};
  else if (state.coastal && type==='lamp')
    next={...state,coastal:{...state.coastal,lamp:!state.coastal.lamp}};
  else if (state.coastal && type==='ice')
    next={...state,coastal:placeCoastalIce(state.coastal,action.index,action.at)};
  else if (state.gas) next=gasAction(state,action);
  else if (state.heat) next=heatAction(state,action);
  else if (state.plan) next=planAction(state,action);
  return next===state?state:record(quest,next);
}

export function climateHint(quest,state) {
  if(state.coastal) {
    const active=state.coastal.lamp || state.coastal.runoffGrams>0 ||
      state.coastal.ice.some(b=>b.grams<ICE_GRAMS || b.at!=='rack');
    if(state.ready || active)return (state.ready?'침수 순서 세 곳을 확인했어요. ':'')+coastalStatus(state.coastal);
  }
  if(state.heat) {
    if(state.heat.running)return '두 지붕을 데우고 있어요. 시계로 멈추거나 그늘막을 끌어 조정해요.';
    if(state.heat.minutes>0&&state.heat.minutes<30)return '비교를 잠깐 멈췄어요. 시계를 누르면 저장한 온도에서 이어져요.';
    if(state.heat.minutes===30 && !state.heat.records.length)return '30분이 지났어요. 오른쪽 기록계를 눌러 두 지붕의 온도를 남겨요.';
  }
  if(state.ready) return '조사 완료 · '+(observation(quest,state)||'조사 기록을 확인해요.');
  if(state.plan&&Object.keys(state.entries).length)return planObservation(state);
  if(state.changes&&state.screenOpen)return '백엽통 문이 열려 있어요. 온도계와 통풍판을 관찰하고 문을 눌러 닫아 보세요.';
  if(Object.keys(state.pending).length)return '예상한 자리에 놓았어요. '+(state.gas?'파란 지점에 탐침을 대고 값을 확인해요.':'수위가 깃발에 닿는지 확인해요.');
  if(state.gas && Object.keys(state.measured).length)return state.gas.pair[1]&&state.gas.pair[4]?'자동차의 두 값을 확인했어요. 숲과 발전소를 재고 세 카드를 나눠요.':gasObservation(state);
  return lessons[quest].guide;
}

export function observation(quest,state) {
  if (quest==='climate-records' && state.ready)
    return '인천에서는 '+(transitions[0].delta/10).toFixed(1)+' °C 올랐다가 '+
      (-transitions[1].delta/10).toFixed(1)+' °C 내렸어요. 마지막 평균은 처음보다 '+
      (incheonDecades[2].mean-incheonDecades[0].mean).toFixed(1)+' °C 높아요.';
  if (quest==='human-activities') return gasObservation(state);
  if (quest==='climate-impacts') return heatObservation(state);
  if (quest==='climate-plan') return planObservation(state);
  if (quest==='rising-sea') return '모형 수위 '+basinReadings(state.coastal).depth+' cm · 물이 닿은 곳 '+
    (floodedSites(state.level).map(id=>lessons[quest].zones[id]).join(', ') || '없음');
  return state.ready ? '마을 조사 기록을 완성했어요.' : '';
}
