import { areaCount, drawnMl, canHeat, initialRecord, pinwheelAt, mudflatScore, samples, shores, tideAt, waterNames } from './earthSeaUnit3d.js';

export function shoreGoals(q,s) {
  const seen=key=>s.seen.includes(key);
  switch(q) {
    case 'surface': return [['육지의 바람',seen('Land')],['바다의 바람',seen('Sea')]];
    case 'area':
      return [['100칸 조사',areaCount(s.cells).surveyed===100],['육지 블록',seen('BlockLand')],['바다 블록',seen('BlockSea')]];
    case 'salt':
      return [...samples.map(k=>[waterNames[k]+' 20 mL',s.progress[k]===1 && drawnMl(s,k)===20]),
        ['달걀 두 곳',samples.every(k=>seen('Egg'+k))]];
    case 'coast':
      return Object.entries(shores).map(([key,[name]])=>[name,seen(key)&&seen('Pin'+key)]);
    case 'tides':
      return ['밀물','썰물'].map(d=>[d,s.readings.some(r=>{
        if(!Number.isInteger(r.hour) || r.hour<0 || r.hour>24)return false;
        const actual=tideAt(r.hour);
        return r.cm===actual.cm && r.direction===d && d===actual.direction;
      })]);
    case 'mudflat': {
      const m=mudflatScore(s.seen,s.collected);
      return [['생물 세 종류',m.biodiversity===3],['쓰레기 세 개',m.cleaned===3]];
    }
    default:return [];
  }
}

export function shoreReady(q,saved) {
  const goals=shoreGoals(q,initialRecord(q,saved));
  return goals.length>0 && goals.every(([,done])=>done);
}

// Prompts are derived from the apparatus and recorded evidence, never from a
// step number. A restored experiment can have any mix of partial observations.
export function saltPrompt(s) {
  if(s.heating)return s.activePlates.map(k=>waterNames[k]).join('·')+' 가열 중이에요. 남은 물과 결정을 비교하세요.';
  if(s.load)return '스포이트에 '+waterNames[s.load]+' '+(s.loadedMl??20)+' mL가 있어요. 같은 쪽 접시에 놓거나 원래 비커에 돌려놓으세요.';
  if(canHeat(s)&&samples.every(k=>s.progress[k]<1))return '두 접시에 20 mL씩 옮겼어요. ‘두 접시 가열’을 눌러 이어서 가열하세요.';
  const complete=k=>drawnMl(s,k)===20&&s.progress[k]===1;
  if(samples.every(complete)){
    const missing=samples.filter(k=>!s.seen.includes('Egg'+k));
    if(!missing.length)return '증발과 달걀 관찰을 마쳤어요. 기록을 비교하고 결과를 제출하세요.';
    return '두 접시의 물이 모두 증발했어요. '+missing.map(k=>waterNames[k]).join('과 ')+'에서 달걀이 멈춘 높이를 관찰하세요.';
  }
  const mount=samples.find(k=>s.progress[k]<1&&drawnMl(s,k)>0&&!s.installed.includes(k));
  if(mount)return waterNames[mount]+' 접시에 물을 옮겼어요. 같은 쪽 가열판에 올리세요.';
  const short=samples.filter(k=>drawnMl(s,k)<20);
  const top=short.find(k=>drawnMl(s,k)>0) || short[0];
  const wet=samples.find(k=>s.installed.includes(k)&&drawnMl(s,k)>0&&s.progress[k]<1);
  if(!top && wet)return waterNames[wet]+' 접시만 남았어요. '+waterNames[wet]+' 쪽 금색 손잡이를 눌러 가열하세요.';
  const action=wet?waterNames[wet]+' 쪽 금색 손잡이로 한쪽만 가열해도 돼요.':'';
  if(top && samples.some(k=>drawnMl(s,k)>0))
    return waterNames[top]+' 접시에 '+(20-drawnMl(s,top))+' mL를 더 옮길 수 있어요. '+action;
  if(s.installed.length)return '올려둔 접시에 같은 쪽 비커의 물을 옮겨 보세요. 스포이트를 사용하세요.';
  return '';
}

export function shoreResume(q,s) {
  const goals=shoreGoals(q,s);
  if(goals.length && goals.every(([,ok])=>ok))return '관찰 기록을 모두 복원했어요. 이어서 실험하거나 결과를 제출하세요.';
  switch(q){
    case 'salt':return saltPrompt(s);
    case 'surface': {
      const missing=['Land','Sea'].filter(k=>!s.seen.includes(k));
      if(!s.breeze)return '지금은 바람이 없어요. 바람 세기를 바꾸고 날개를 관찰하세요.';
      if(missing.every(k=>pinwheelAt(s,k)))return '세워 둔 바람개비가 돌지 않으면 날개가 바람을 받도록 돌려 보세요.';
      if(missing.length===1)return (missing[0]==='Sea'?'바다':'육지')+' 위에서 날개가 도는지 관찰해 보세요.';
      break;
    }
    case 'area':{
      const n=areaCount(s.cells).surveyed;
      if(n===100)return '100칸을 조사했어요. 남은 블록을 오른쪽 비교대에 올리세요.';
      if(n || s.seen.length)return '조사한 칸은 '+n+'칸이에요. 남은 '+(100-n)+'칸 위로 돋보기를 옮기세요.';
      break;
    }
    case 'tides':{
      if(s.gauge){
        const missing=goals.filter(([,ok])=>!ok).map(([label])=>label);
        return '눈금자가 설치돼 있어요. 시간을 바꾸며 '+missing.join('과 ')+' 때의 물높이를 기록하세요.';
      }
      if(s.readings.length)return '관측 '+s.readings.length+'회를 복원했어요. 더 기록하려면 눈금자를 노란 고리에 세우세요.';
      break;
    }
    case 'coast':{
      const sites=Object.keys(shores);
      const unseen=sites.filter(k=>!s.seen.includes(k)).length;
      const pins=sites.filter(k=>!s.seen.includes('Pin'+k)).length;
      if(s.seen.length)return [unseen&&'드론으로 남은 '+unseen+'곳을 관찰하세요.',pins&&'남은 핀은 '+pins+'개예요.'].filter(Boolean).join(' ');
      break;
    }
    case 'mudflat':{
      const m=mudflatScore(s.seen,s.collected);
      if(m.cleaned||m.biodiversity)return [m.biodiversity<3&&'남은 생물 '+(3-m.biodiversity)+'종을 관찰하세요.',
        m.cleaned<3&&'남은 쓰레기 '+(3-m.cleaned)+'개를 수거하세요.'].filter(Boolean).join(' ');
    }
  }
  return '';
}
