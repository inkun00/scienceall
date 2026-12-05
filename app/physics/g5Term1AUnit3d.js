import { depositionRecord } from './g5Sediment.js';

export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const rad = Math.PI / 180;
export const sediments = ['자갈', '모래', '진흙'];
export const rockNames = ['이암', '사암', '역암'];
export const fossils = ['조개 화석', '고사리 화석', '공룡 발자국'];
export const environments = ['바다나 그 주변', '습한 육지', '발자국이 남을 만큼 무른 땅'];
const sampleLabels = ['왼쪽 표본','가운데 표본','오른쪽 표본'];
export const fossilClues = [
  '부채처럼 퍼진 줄무늬가 있어요. 이 표본은 바다에 사는 조개류의 껍데기로 알려져 있어요.',
  '가운데 줄기 양쪽으로 작은 잎이 나 있어요. 이 고사리와 비슷한 식물은 물기가 많은 곳에서 잘 자라요.',
  '세 발가락과 발바닥이 눌린 자국이에요. 공룡이 밟았을 때 땅이 어땠을지 생각해 보세요.',
];
export const fossilConclusions = [
  '이곳이나 주변에 바다가 있었을 수 있어요.',
  '주변에 고사리가 자라는 습한 땅이 있었을 수 있어요.',
  '발자국이 찍힐 때 땅이 물렀을 수 있어요.',
];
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
const grainReading = i => classifyGrain(grainSizes[i])+' · '+grainSizes[i]+' mm';
export const moldSteps = ['누르기','들어 올리기','덮기'];
// Metres in the GLB. The shell's underside first touches the clay at y=.285.
export const moldHeights = {clay:.25, radius:.035, align:.45, press:.26, lift:.37};
const moldEvidence = ['껍데기를 찰흙 속으로 누름','껍데기의 줄무늬가 자국으로 남음','모래층이 자국을 덮음'];
export const advanceMold = (stage, action) => stage + Number(stage < 3 && action === moldSteps[stage]);
export const inferEnvironment = (i, answer) => Number.isInteger(i) && i>=0 && i<3 && environments[i]===answer;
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
  deposition: ['수조에 쌓이는 층','컵을 수조 쪽으로 밀어 기울여요. 입구 아래 초록 원을 옆으로 옮기며 부어요. 컵을 당겨 세우거나 놓으면 멈춰요. 흙이 가라앉으면 손으로 밀어 펴고 꾹 눌러요.',[...sediments,'다지기 전후']],
  layers: ['지층 단면의 경계 찾기','눈높이에서 색이 바뀌는 곳에 빨간 선을 맞추고 자를 놓으세요. 모형의 맨 위에서 선까지의 깊이가 기록돼요.',['첫째 경계','둘째 경계','셋째 경계']],
  grains: ['퇴적암 감별대','확대경을 각 표본에 놓고 알갱이를 비교하세요. 진흙처럼 고우면 이암, 모래 크기면 사암, 둥근 자갈이 보이면 역암 이름표를 앞 홈에 놓으세요. 크기는 모형의 예시예요.',sampleLabels],
  mold: ['화석 자국을 남기는 바닥','껍데기를 찰흙 가운데 위로 옮겨 놓으세요. 다시 잡아 아래로 눌렀다 놓고, 위로 들어 올려 놓으세요. 자국을 살펴본 뒤 모래 덮개로 덮으세요.',moldSteps],
  clues: ['사라진 옛 환경의 증거','붓을 좌우로 쓸어 무늬를 드러내세요. 관찰 기록을 읽고 각 표본에 가장 잘 맞는 옛 환경을 골라 보세요. 다른 화석과 지층도 살펴야 추리를 뒷받침할 수 있어요.',sampleLabels],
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
  mold:{stage:0,aligned:0,pressedY:0,liftedY:0}, clues:{dust:[0,0,0]}, visibility:{lamp:.38,block:-.4},
  straight:{heights:[.35,.59,.39]}, reflection:{x:-.23}, refraction:{x:-.23}, lens:{distance:.36},
};

export function record(quest, saved={}) {
  if (quest==='deposition') return depositionRecord(saved);
  const base=defaults[quest], state={};
  for (const [key,initial] of Object.entries(base)) {
    const input=saved?.[key];
    if (Array.isArray(initial)) {
      state[key]=initial.map((v,i)=>typeof v==='boolean' ? input?.[i]===true :
        Number.isFinite(input?.[i]) ? input[i] : v);
    } else state[key]=Number.isFinite(input) ? input : initial;
  }
  state.entries=lessons[quest][2].map((_,i)=>typeof saved?.entries?.[i]==='string' ? saved.entries[i] : '');
  if (quest==='layers') {
    state.height=clamp(state.height,.16,surfaceHeight);
    state.entries=state.measured.map((y,i)=>{
      // Older saves recorded the nominal boundary with no cursor height.
      if (!saved?.measured && state.entries[i]===boundaryReading(i)) y=boundaries[i];
      state.measured[i]=boundaryAt(y)===i ? y : 0;
      return state.measured[i] ? boundaryReading(i,y) : '';
    });
  } else if (quest==='grains') {
    state.entries=state.tags.map((tag,i)=>{
      if (!saved?.tags && state.entries[i]===grainReading(i)) tag=i;
      state.tags[i]=state.seen[i] && grainMatches(i,tag) ? tag : -1;
      return state.tags[i]>=0 ? grainReading(i) : '';
    });
  } else if (quest==='mold') {
    const {clay,press,lift}=moldHeights;
    if (!Number.isInteger(state.stage) || state.stage<0 || state.stage>3) state.stage=0;
    if (saved?.pressedY===undefined && moldSteps.slice(0,state.stage)
        .every((step,i)=>state.entries[i]===step+' 완료')) {
      state.pressedY=clay;
      state.liftedY=lift;
    }
    if (state.pressedY<clay || state.pressedY>press) state.stage=0;
    if (state.stage>=2 && state.liftedY<lift) state.stage=1;
    if (state.stage===0) state.pressedY=0;
    if (state.stage<2) state.liftedY=0;
    state.aligned=Number(state.stage===1 || (state.stage===0 && state.aligned===1));
    state.entries=moldEvidence.map((e,i)=>state.stage>i ? e : '');
  } else if (quest==='clues') {
    state.dust=state.dust.map(d=>clamp(d,0,1));
    state.entries=state.entries.map((answer,i)=>{
      if (answer===['얕은 바다','습한 숲'][i]) answer=environments[i];
      return state.dust[i]===1 && inferEnvironment(i,answer) ? answer : '';
    });
  } else if (quest==='refraction') {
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
