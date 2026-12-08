import { geologyRecord, geologyLessons } from './g5StrataGeology.js';
import { moldSteps, moldRecord, cluesRecord } from './g5Fossil.js';
export { moldSteps,moldHeights,fossils,fossilClues,fossilConclusions } from './g5Fossil.js';
import { depositionRecord } from './g5Sediment.js';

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
  deposition: ['수조에 쌓이는 층','컵을 수조 쪽으로 밀어 기울여요. 입구 아래 초록 원을 옆으로 옮기며 부어요. 컵을 당겨 세우거나 놓으면 멈춰요. 흙이 가라앉으면 손으로 밀어 펴고 꾹 눌러요.',[...sediments,'다지기 전후','혼합 시료 도착 순서']],
  mold: ['조개껍데기 석고 본뜨기','껍데기를 찰흙 가운데 놓고 눌렀다가 들어 올려요. 석고 컵을 자국 위로 밀어 기울인 채 채우세요. 굳으면 흰 석고판을 위로 들어 분리해요.',moldSteps,['압입 깊이는 껍데기 아래쪽이 찰흙에 닿은 뒤 내려간 거리예요. 찰흙이 되튀지 않는다고 가정해요.','패인 공간의 부피에 두께 5 mm인 받침판 부피를 더해 필요한 석고 반죽의 양을 계산해요. 컵을 많이 기울일수록 빨리 흘러요.','수업 모형에서는 반죽을 채운 뒤 20분을 200배로 빠르게 보여 줘요. 실제 경화 시간은 석고 종류와 물의 비율, 온도에 따라 달라져요.']],
  clues: ['지층의 시대와 환경 대조','붓으로 흙을 좌우로 쓸어 표본을 드러내요. 표본을 잡아 앞줄의 알맞은 자료 위에 놓고 시대와 퇴적 환경을 추리하세요.',sampleLabels,['왼쪽 앞에는 식물 조각을 포함한 석탄층, 가운데에는 마른 진흙이 갈라진 건열, 오른쪽에는 다른 지역의 쥐라기 후기 암모나이트 표본이 있어요.','짧은 기간 여러 지역에 살았던 생물은 지층의 시대를 대조하는 표준화석이 될 수 있어요. 특정 환경에 살았던 생물의 시상화석은 당시 환경을 추리하는 단서예요.','한 표본의 생김새만으로 시대나 장소를 확정하기 어려워요. 이 실험에서는 표본의 동정과 함께 발견된 퇴적물 정보를 제공해요.']],
  ...geologyLessons,
  visibility: ['어두운 상자 속 표본','손전등으로 표본의 눈 쪽 면을 비추세요. 불투명한 판으로 빛길을 막았을 때와 비교하세요.',
    ['눈까지 빛이 닿을 때','불투명판으로 빛길을 막을 때'],[
      '손전등을 상자 뒤쪽으로 조금씩 밀어 노란 빛길을 표본 가운데에 맞춰 보세요. 청록색 화살표는 표본에서 여러 방향으로 반사된 빛 중 눈 쪽으로 가는 한 갈래예요.',
      '눈 표시는 관찰자의 위치예요. 화면을 돌려도 눈은 같은 자리에 있어요. 불투명판을 손전등과 표본 사이, 표본과 눈 사이에 번갈아 놓아 보세요.',
      '실험대에서는 기구를 찾도록 어두운 곳의 윤곽도 보여 줘요. 좁은 빛 한 줄기가 가는 길만 살펴봐요. 반투명판을 지날 때 빛이 약해지는 정도는 예시예요.',
    ]],
  straight: ['구멍판 세 장','손전등에 가까운 판부터 구멍을 빛길에 맞추세요. 세 구멍을 지난 빛이 스크린에 닿으면 기록돼요.',['스크린'],[
    '‘높이’를 누르고 판을 위아래로 끌어 보세요. 깊이만 조절하려면 ‘위에서 보기’와 ‘옮기기’를 누르고 판을 앞뒤로 끌어요.',
    '빛이 멈춘 판을 위아래로, 또 내 쪽이나 반대쪽으로 옮겨 보세요. 손전등을 기울였다면 세 구멍의 높이가 달라도 빛이 모두 통과할 수 있어요.',
    '색 선은 공기 중에서 곧게 나아가는 빛 한 줄기의 길을 보여 줘요. 선의 가운데가 구멍 안쪽 벽에 닿아도 빛은 거기서 멈춰요.',
  ]],
  reflection: ['빛받이에 반사점 놓기','거울에서 반사된 빛을 금색 빛받이의 넓은 면에 맞추세요. 점선 양쪽의 두 각을 비교하세요.',
    ['거울에서 반사된 빛'],[
      '거울에 빛이 닿은 곳에서 거울에 수직으로 그은 점선을 법선이라고 해요. 들어오는 빛과 법선 사이의 각이 입사각, 반사된 빛과 법선 사이의 각이 반사각이에요.',
      '빛받이를 거울에서 나오는 화살표 쪽으로 옮겨 보세요. 광원이나 거울을 돌려도 입사각과 반사각이 같은지 살펴보세요.',
      '거울 대신 거친 마분지를 놓으면 빛이 여러 방향으로 반사돼요. 그림은 그중 몇 방향만 보여 줘요.',
    ]],
  refraction: ['수조 앞면에서 꺾이는 빛길','공기에서 물로 빛을 비추세요. 광원을 돌려 입사각이 10~30°일 때와 40~65°일 때 각각 놓고 물속 굴절각을 비교하세요.',['작은 입사각 (10~30°)','큰 입사각 (40~65°)'],[
    '점선은 빛이 닿은 곳에서 수조 앞면에 수직인 선(법선)이에요. 이 선과 들어오는 빛 사이의 각이 입사각, 이 선과 물로 들어간 빛 사이의 각이 굴절각이에요. 위에서 보면 두 각을 표시한 곡선이 잘 보여요.',
    '이 모형에서는 수조 벽의 두께를 무시하고 앞면에서 빛이 꺾이거나 반사되는 모습만 보여 줘요. 공기에서 물로 비스듬히 들어간 빛은 법선 쪽으로 꺾여요.',
    '수조 속 물질이나 빛의 방향을 바꿔서도 살펴보세요. n은 물질의 굴절률이에요. 물이나 아크릴에서 공기로 향할 때 입사각이 임계각보다 크면 빛이 모두 반사돼요(전반사).',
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
  state.entries=lessons[quest][2].map((_,i)=>typeof saved?.entries?.[i]==='string' ? saved.entries[i] : '');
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
