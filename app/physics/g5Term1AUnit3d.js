import { geologyRecord, geologyLessons } from './g5StrataGeology.js';
import { moldSteps, moldRecord, cluesRecord } from './g5Fossil.js';
export { moldSteps,moldHeights,fossils,fossilClues,fossilConclusions } from './g5Fossil.js';
import { depositionRecord } from './g5Sediment.js';

export function strataHint(quest,s){
  const count=s.entries.filter(Boolean).length;
  if(s.ready)return ({
    deposition:'세 재료의 도착 순서와 다진 뒤의 두께를 확인했어요.',
    layers:'세 경계와 단층·습곡을 모두 기록했어요. 끊어진 경계와 이어진 경계를 비교해요.',
    grains:'세 표본의 알갱이와 석회암 반응을 기록했어요. 기록에서 크기와 촉감을 비교해요.',
    mold:'석고판을 분리했어요. 가까이 보기로 찰흙의 음각과 석고의 양각을 비교해요.',
    clues:'표본 세 점의 대조를 마쳤어요. 지층의 시대를 알려 준 단서를 찾아보세요.'
  })[quest];
  if(quest==='mold'){
    if(s.stage===4)return '석고가 굳었어요. 흰 석고판을 위로 들어 찰흙과 분리하세요.';
    if(s.stage===3)return '반죽을 채웠어요. 석고가 굳는 동안 모형 시간을 확인해요.';
    if(s.stage===2)return '석고 '+Math.round(s.poured)+' / '+s.capacity+' mL · 자국 위에서 컵을 기울여 남은 부분을 채워요.';
    if(s.stage===1)return '자국이 났어요. 껍데기를 잡고 위로 들어 올리세요.';
    if(s.aligned)return '자리를 맞췄어요. 껍데기를 아래로 누르고 들어 올리세요.';
  }else if(quest==='clues'){
    const free=s.dust.filter((d,i)=>d===1 && s.matches[i]<0).length;
    if(free)return '무늬를 드러낸 표본 중 아직 짝이 없는 '+free+'점을 앞줄 자료와 대조하세요.';
    if(s.guesses.some(i=>i>=0))return '노란 표시를 한 표본의 흙을 더 털어 예상이 맞는지 확인해요.';
    if(count)return count+'점의 대조를 마쳤어요. 남은 표본의 흙을 붓으로 털어요.';
    if(s.dust.some(d=>d>0))return '아직 흙이 남은 곳을 붓으로 쓸어 무늬를 드러내세요.';
  }else if(quest==='grains'){
    if(s.predicted.some(i=>i>=0))return '예상한 표본을 돋보기로 관찰하고, 돋보기를 옆으로 옮겨 패드로 문질러요.';
    if(s.entries.slice(0,3).every(Boolean))return '석회암 위를 비우고 스포이트 끝을 표본 가까이 내려 한 방울을 떨어뜨려요.';
    if(count || s.seen.some(Boolean) || s.rub.some(Boolean))
      return '남은 표본의 입경·촉감·이름표를 확인해요. 다른 도구를 쓰려면 돋보기를 옆으로 옮기세요.';
  }else if(quest==='deposition'){
    if(s.sinking.length)return '가라앉는 알갱이를 관찰하세요. 세 재료를 같이 저었다면 도착 순서도 기록돼요.';
    if(!count && s.spilled.some(Boolean))return '흘린 흙에 흙삽을 대서 다시 컵으로 돌려보내세요.';
    if(s.entries[4])return '도착 순서를 기록했어요. 쌓인 흙 위에서 손을 움직이지 않고 꾹 눌러요.';
    if(s.entries.slice(0,3).every(Boolean))return '세 재료가 모인 곳에서 혼합 막대를 좌우로 저어 보세요.';
    if(count)return '남은 재료를 같은 자리로 부어 모아 보세요. 순서는 자유예요.';
  }else if(quest==='layers' && count){
    return s.entries.slice(0,3).every(Boolean)?(s.entries[3]?'왼쪽 손잡이를 안으로 밀어 이어진 층을 구부려요.':'오른쪽 손잡이를 들어 단층 양쪽을 비교하세요.'):
      '지층의 경계 중 기록에 없는 곳에 자의 빨간 선을 맞춰요. 휘거나 어긋난 곳도 측정할 수 있어요.';
  }
  return lessons[quest][1];
}

export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const rad = Math.PI / 180;
export const sediments = ['자갈', '모래', '진흙'];
export const rockNames = ['이암', '사암', '역암'];
const sampleLabels = ['왼쪽 표본','가운데 표본','오른쪽 표본'];
export const boundaries = [.57, .42, .20]; // Top at .76, heights in model metres.
const colors = ['갈색 / 적갈색', '적갈색 / 모래색', '모래색 / 회색'];
export const focalLength = .84;
export const surfaceHeight = .76;
export const boundaryAt = y => boundaries.findIndex(h => Math.abs(y-h) <= .025 + 1e-9);
export const depthCm = y => Number(((surfaceHeight-y)*100).toFixed(1));
export const classifyGrain = mm => mm >= 2 ? '역암' : mm >= 1/16 ? '사암' : '이암';
export const grainSizes = [.012,.45,8];
export const grainDescriptions = ['매우 고운 알갱이','모래 크기의 알갱이','둥근 자갈']
  .map((shape,i)=>shape+' · 약 '+grainSizes[i]+' mm');
export const grainMatches = (sample,tag) => grainSizes[sample] !== undefined
  && classifyGrain(grainSizes[sample]) === rockNames[tag];
export function visibility(lampZ, blockZ) {
  if (Math.abs(lampZ-blockZ) <= .175) return '가려짐';
  return Math.abs(lampZ) <= .10 ? '보임' : '빛이 빗나감';
}
export const firstObstruction = heights => heights.findIndex(h => Math.abs(h-.48) >= .04-1e-8);
export const reflectionAngle = degrees => degrees;
export const media = [{name:'물',n:1.33},{name:'아크릴',n:1.50},{name:'공기',n:1}];
export const lightPath = (medium,inside) => inside?'수조 속 '+media[medium].name+' → 공기':'공기 → '+media[medium].name;
export const refractionAngle = degrees => Math.asin(Math.sin(degrees*rad)/media[0].n)/rad;
export function waterTrialSlot(trial) {
  if (trial?.medium!==0 || trial.underwater!==false) return null;
  const {incidence:a,refraction:r}=trial;
  if (!Number.isFinite(a) || !Number.isFinite(r) || Math.abs(r-refractionAngle(a))>1e-5) return null;
  // The body orientation is float32. Allow roundoff at the inclusive endpoints.
  const eps=1e-4;
  return a>=10-eps && a<=30+eps?0:a>=40-eps && a<=65+eps?1:null;
}
export function angleReading({incidence,refraction}) {
  return '입사각 '+incidence.toFixed(1)+'° · 굴절각 '+refraction.toFixed(1)+'°';
}
export const spotRadius = (distance, aperture=.17) => aperture * Math.abs(1-distance/focalLength);
export const incidentAngle = x => Math.atan2(-x,.54)/rad;
export const reflectedX = x => .56 * Math.tan(rad*reflectionAngle(incidentAngle(x)));

export const lessons = {
  deposition: ['수조에 쌓이는 층','자갈·모래·진흙을 같은 곳에 부어요. 순서는 자유예요. 막대로 저어 가라앉는 순서를 보고 손으로 꾹 눌러요.',[...sediments,'다지기 전후','혼합 시료 도착 순서']],
  mold: ['조개껍데기 석고 본뜨기','껍데기를 찰흙 가운데 놓고 눌렀다가 들어 올려요. 석고 컵을 자국 위로 밀어 기울인 채 채우세요. 굳으면 흰 석고판을 위로 들어 분리해요.',moldSteps,['압입 깊이는 껍데기 아래쪽이 찰흙에 닿은 뒤 내려간 거리예요. 찰흙이 되튀지 않는다고 가정해요.','패인 공간의 부피에 두께 5 mm인 받침판 부피를 더해 필요한 석고 반죽의 양을 계산해요. 컵을 많이 기울일수록 빨리 흘러요.','수업 모형에서는 반죽을 채운 뒤 20분을 200배로 빠르게 보여 줘요. 실제 경화 시간은 석고 종류와 물의 비율, 온도에 따라 달라져요.']],
  clues: ['지층의 시대와 환경 대조','붓으로 흙을 쓸고 앞줄 자료로 표본을 옮겨요. 먼저 예상하거나 뒤로 끌어 다시 맞출 수 있어요.',sampleLabels,['왼쪽 앞에는 식물 조각을 포함한 석탄층, 가운데에는 마른 진흙이 갈라진 건열, 오른쪽에는 다른 지역의 쥐라기 후기 암모나이트 표본이 있어요.','화석을 남긴 생물이 언제 어디에서 살았는지 자료를 찾아 옛날의 모습을 짐작해 보세요.','한 표본의 생김새만으로 시대나 장소를 확정하기 어려워요. 이 실험에서는 표본의 이름과 함께 발견된 퇴적물 정보를 제공해요.']],
  ...geologyLessons,
  visibility: ['어두운 상자 속 표본','손전등으로 표본의 눈 쪽 면을 비추세요. 불투명한 판으로 빛길을 막았을 때와 비교하세요.',
    ['눈까지 빛이 닿을 때','불투명판으로 빛길을 막을 때'],[
      '손전등을 상자 뒤쪽으로 조금씩 밀어 노란 빛길을 표본 가운데에 맞춰 보세요. 청록색 화살표는 표본에서 여러 방향으로 반사된 빛 중 눈 쪽으로 가는 한 갈래예요.',
      '눈 표시는 관찰자의 위치예요. 화면을 돌려도 눈은 같은 자리에 있어요. 불투명판을 손전등과 표본 사이, 표본과 눈 사이에 번갈아 놓아 보세요.',
      '실험대에서는 기구를 찾도록 어두운 곳의 윤곽도 보여 줘요. 좁은 빛 한 줄기가 가는 길만 살펴봐요. 수광량은 정면에서 비췄을 때를 100%로 놓고 표본 면의 방향과 가림판 통과율(한 번에 38%)을 반영한 상대값이에요. 거리와 눈의 적응은 생략했어요.',
    ]],
  straight: ['구멍판 세 장','어느 판부터든 높이와 앞뒤 위치를 바꿔 구멍을 빛길에 맞추세요. 세 구멍을 지난 빛이 스크린에 닿으면 기록돼요.',['스크린'],[
    '‘높이’를 누르고 판을 위아래로 끌어 보세요. 깊이만 조절하려면 ‘위에서 보기’와 ‘옮기기’를 누르고 판을 앞뒤로 끌어요.',
    '빛이 멈춘 판을 위아래로, 또 내 쪽이나 반대쪽으로 옮겨 보세요. 손전등을 기울였다면 세 구멍의 높이가 달라도 빛이 모두 통과할 수 있어요.',
    '색 선은 공기 중에서 곧게 나아가는 빛 한 줄기의 길을 보여 줘요. 선의 가운데가 구멍 안쪽 벽에 닿아도 빛은 거기서 멈춰요.',
  ]],
  reflection: ['빛받이에 반사점 놓기','거울에서 반사된 빛을 금색 빛받이의 넓은 면에 맞추세요. 거울을 돌리면 빛길이 어떻게 달라지나요?',
    ['거울에서 반사된 빛'],[
      '빛이 거울에 닿은 다음 어느 쪽으로 나아가는지 화살표를 따라가 보세요.',
      '거울을 조금 돌리고 빛받이를 옮겨 보세요. 밝은 점이 어디에 생기나요?',
      '거울 대신 거친 마분지를 놓으면 빛이 여러 방향으로 반사돼요. 그림은 그중 몇 방향만 보여 줘요.',
    ]],
  refraction: ['수조 앞면에서 꺾이는 빛길','공기에서 물로 빛을 비춰요. 광원을 조금 비스듬히 돌린 다음 더 비스듬히 돌려 두 빛길을 살펴보세요.',['조금 비스듬히','더 비스듬히'],[
    '위에서 보기를 눌러 수조 앞면을 찾아요. 물에 들어가기 전과 후에 빛이 나아가는 방향을 비교해요.',
    '앞면에 비스듬히 닿은 빛이 물속으로 들어갈 때 꺾이는 모습을 살펴보세요. 수조 유리의 두께는 생략했어요.',
    '수조 속 물질을 바꾸거나 반대쪽에서 비추어 보세요. 자유 관찰 결과는 최근 관찰에 남아요.',
  ]],
  lens: ['렌즈 뒤에 밝은 점 맞추기','이 광원에서는 빛이 나란히 나와요. 볼록 렌즈 뒤에서 받이판을 밀어 밝은 점이 가장 작아지는 곳에 놓으세요.',['초점'],[
    '거리는 렌즈 가운데에서 받이판 앞면까지 재요. 볼록 렌즈를 지난 빛이 모이는 곳을 초점이라고 해요. 그보다 멀리 받이판을 옮기면 빛이 다시 퍼져요.',
    '오목 렌즈로 바꾸면 빛이 렌즈를 지나자마자 퍼져요. 표시한 반지름은 받이판 밖으로 나간 부분까지 포함해요.',
    '이 모형은 나란히 들어온 빛이 얇은 렌즈 가운데 면에서 한 번 꺾이는 것으로 계산해요. 광원을 옮겨도 빛이 나란히 들어와 초점 위치는 같아요. 가까운 물체의 상을 맺는 실험은 다루지 않아요.',
    '밝은 점이 작아질수록 같은 넓이에 더 많은 빛이 모여요. 색 선과 가장 작은 점은 잘 보이도록 굵게 그렸어요.',
  ]],
};
export const defaults = {
  deposition:depositionRecord(),
  layers:{height:.63,measured:[0,0,0]}, grains:{seen:[false,false,false],tags:[-1,-1,-1]},
  mold:moldRecord(), clues:cluesRecord(), visibility:{lamp:.38,block:-.4},
  straight:{heights:[.35,.59,.39]}, reflection:{x:-.23}, refraction:{x:-.23}, lens:{distance:.36},
};

// Only observations that actually identify the required optical event count.
// Earlier versions of the same experiment saved the short Korean readings.
function validLightEntry(q,text,i){
  if(!text)return false;
  if(q==='visibility')return i===0?/^(표본이 밝게 보임|표본에서 반사된 빛이 눈에 닿아 보여요)$/.test(text):
    /^(빛이 가림판에서 멈춤|가림판이 (표본으로 가는 빛|눈으로 가는 반사광)을 막아요)$/.test(text);
  if(q==='straight')return /^세 구멍을 지나 (스크린에 닿았어요|밝은 점 형성)$/.test(text);
  if(q==='reflection'){
    const a=text.match(/^입사각 (\d+\.\d)° = 반사각 (\d+\.\d)° · 빛받이에 닿음$/)
      ?? text.match(/^입사 (\d+\.\d)° · 반사 (\d+\.\d)°$/);
    return a && +a[1]<=90 && +a[1]===+a[2];
  }
  if(q==='lens'){
    const reading=text.match(/^볼록 · 초점 부근 · 거리 (\d+\.\d) cm · 반지름 (\d+\.\d) cm$/)
      ?? text.match(/^렌즈에서 (\d+\.\d) cm$/);
    if(!reading)return false;
    const expected=spotRadius(+reading[1]/100)*100;
    return expected<.61 && (reading[2]===undefined || Math.abs(expected-Number(reading[2]))<=.061);
  }
  return true; // refraction derives both entries from independent measurements below.
}
// Saved measurements keep their precision for validation. Show only the observed paths.
export function lightObservation(q,text) {
  if(q==='reflection')return text.replace('난반사 · ','').replace(/^입사각 [\d.]+° = 반사각 [\d.]+° · /,'반사된 빛 · ')
    .replace(/^입사 [\d.]+° · 반사 [\d.]+°$/,'반사된 빛이 빛받이에 닿음');
  if(q!=='refraction')return text;
  const path=text.split('입사각 ')[0];
  const match=text.match(/입사각 ([\d.]+)° · 굴절각 ([\d.]+)°/);
  if(!match)return text.includes('전반사')?path+'빛이 되돌아와요':text;
  const angle=Number(match[1]);
  const tilted=angle<10?'정면에 가까워요':angle<=30?'조금 비스듬히':angle<40?'조금 더 돌려 보세요':angle<=65?'더 비스듬히':'너무 옆으로 향해요';
  return path+tilted+' · '+(match[1]===match[2]?'거의 곧게 나아가요':'빛길이 꺾여요');
}
export function opticalReading(q,o){
  if(o.off)return o.message;
  if(q==='visibility')return o.message+' · 상대 수광량 '+(100*(o.eyeIntensity||0)).toFixed(1)+'%';
  if(q==='refraction' && Number.isFinite(o.reflectance)){
    const tenths=Math.round(1000*o.reflectance);
    return o.message+' · 반사 '+(tenths/10).toFixed(1)+'% · 통과 '+((1000-tenths)/10).toFixed(1)+'%';
  }
  if(q==='straight' && o.gates)return o.message+' · 통과 '+o.gates.filter(Boolean).length+'/3';
  return o.message;
}
export function record(quest, saved={}) {
  if (quest==='mold') return moldRecord(saved || {});
  if (quest==='clues') return cluesRecord(saved || {});
  if (quest==='deposition') return depositionRecord(saved);
  if (quest==='layers' || quest==='grains') return geologyRecord(quest,saved);
  const base=defaults[quest], state={};
  for (const [key,initial] of Object.entries(base)) {
    const input=saved?.[key];
    if (Array.isArray(initial)) {
      state[key]=initial.map((v,i)=>typeof v==='boolean' ? input?.[i]===true :
        Number.isFinite(input?.[i]) ? input[i] : v);
    } else state[key]=Number.isFinite(input) ? input : initial;
  }
  state.powered=saved?.powered!==false;
  state.recent=Array.isArray(saved?.recent)?saved.recent.filter(v=>typeof v==='string' && v.length<170).slice(0,4):[];
  state.entries=lessons[quest][2].map((_,i)=>{
    const text=saved?.entries?.[i];
    return typeof text==='string' && validLightEntry(quest,text,i)?text:'';
  });
  if (quest==='refraction') {
    state.medium=[0,1,2].includes(saved?.medium)?saved.medium:0;
    state.underwater=saved?.underwater===true;
    // Each trial carries its own material and direction. An old display string
    // or the current apparatus settings cannot establish either for a past hit.
    state.trials=state.entries.map((_,i)=>{
      const trial=saved?.trials?.[i];
      if (waterTrialSlot(trial)!==i) return null;
      const {medium,underwater,incidence,refraction}=trial;
      return {medium,underwater,incidence,refraction};
    });
    state.rereadWater=state.trials.some(t=>!t) && (saved?.rereadWater===true ||
      state.entries.some((text,i)=>text && !state.trials[i]));
    state.entries=state.trials.map(trial=>trial ? '공기 → 물 · '+angleReading(trial) : '');
  }
  state.ready=state.entries.every(Boolean);
  return state;
}

export function recordOptics(quest,state) {
  const entries=[...state.entries];
  if (quest==='visibility') {
    const result=visibility(state.lamp,state.block);
    if (result==='보임') entries[0]='표본이 밝게 보임';
    if (result==='가려짐' && Math.abs(state.lamp)<=.10) entries[1]='빛이 가림판에서 멈춤';
  } else if (quest==='straight' && firstObstruction(state.heights)===-1) {
    entries[0]='세 구멍을 지나 밝은 점 형성';
  } else if (quest==='reflection' && Math.abs(reflectedX(state.x)-.55)<=.08) {
    const angle=incidentAngle(state.x);
    entries[0]='입사 '+angle.toFixed(1)+'° · 반사 '+reflectionAngle(angle).toFixed(1)+'°';
  } else if (quest==='refraction') {
    const measurement=record(quest,state);
    const {medium,underwater,trials}=measurement;
    const incidence=Math.abs(incidentAngle(state.x));
    const trial={medium,underwater,incidence,refraction:refractionAngle(incidence)};
    const index=waterTrialSlot(trial);
    if (index!=null) trials[index]=trial;
    return record(quest,measurement);
  } else if (quest==='lens' && !state.concave && spotRadius(state.distance)<=.006) {
    entries[0]='렌즈에서 '+(state.distance*100).toFixed(1)+' cm';
  }
  return record(quest,{...state,entries});
}

export function boundaryReading(i,height=boundaries[i]) {
  return colors[i]+' · 깊이 '+depthCm(height)+' cm';
}
