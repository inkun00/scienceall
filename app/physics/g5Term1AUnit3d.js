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
export const firstObstruction = heights => heights.findIndex(h => Math.abs(h-.48) > .035);
export const reflectionAngle = degrees => degrees;
export const refractionAngle = degrees => Math.asin(Math.sin(degrees*rad)/1.33)/rad;
export const spotRadius = (distance, aperture=.17) => aperture * Math.abs(1-distance/focalLength);
export const incidentAngle = x => Math.atan2(-x,.54)/rad;
export const reflectedX = x => .56 * Math.tan(rad*reflectionAngle(incidentAngle(x)));

export const lessons = {
  deposition: ['수조에 쌓이는 층','아무 컵이나 잡고 수조 안쪽으로 밀면 오른쪽으로 기울어요. 입구 아래 원을 수조 안에 맞추고 기다리세요. 당기거나 놓으면 멈춰요. 세 재료가 조금씩이라도 바닥에 쌓이면 뒤쪽 판을 층에 닿게 내려 더 눌러 보세요.',[...sediments,'다지기 전후']],
  layers: ['지층 단면의 경계 찾기','눈높이에서 색이 바뀌는 곳에 빨간 선을 맞추고 자를 놓으세요. 모형의 맨 위에서 선까지의 깊이가 기록돼요.',['첫째 경계','둘째 경계','셋째 경계']],
  grains: ['퇴적암 감별대','확대경을 각 표본에 놓고 알갱이를 비교하세요. 진흙처럼 고우면 이암, 모래 크기면 사암, 둥근 자갈이 보이면 역암 이름표를 앞 홈에 놓으세요. 크기는 모형의 예시예요.',sampleLabels],
  mold: ['화석 자국을 남기는 바닥','껍데기를 찰흙 가운데 위로 옮겨 놓으세요. 다시 잡아 아래로 눌렀다 놓고, 위로 들어 올려 놓으세요. 자국을 살펴본 뒤 모래 덮개로 덮으세요.',moldSteps],
  clues: ['사라진 옛 환경의 증거','붓을 좌우로 쓸어 무늬를 드러내세요. 관찰 기록을 읽고 각 표본에 가장 잘 맞는 옛 환경을 골라 보세요. 다른 화석과 지층도 살펴야 추리를 뒷받침할 수 있어요.',sampleLabels],
  visibility: ['어두운 상자 속 표본','손전등을 표본에 맞춘 뒤 가림판을 빛길 안팎으로 옮겨 비교하세요.',['빛이 닿을 때','가림판을 놓을 때']],
  straight: ['구멍판 세 장','구멍판을 위아래로 움직여 세 구멍을 모두 통과한 빛을 스크린에 비추세요.',['스크린']],
  reflection: ['빛받이에 반사점 놓기','광원을 좌우로 옮겨 거울에서 반사된 빛을 금색 빛받이에 맞추세요.',['빛받이']],
  refraction: ['수면을 통과하는 빛길','광원을 옮겨 작은 입사각(10~30°)과 큰 입사각(40~65°)에서 놓고 물속 각도를 비교하세요.',['작은 입사각','큰 입사각']],
  lens: ['렌즈 뒤에 밝은 점 맞추기','레일을 따라 받이판을 밀어 빛이 한 점에 모이는 위치를 찾으세요.',['초점']],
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
    const angle=incidentAngle(state.x);
    const reading=angle.toFixed(1)+'° → '+refractionAngle(angle).toFixed(1)+'°';
    if (angle>=10 && angle<=30) entries[0]=reading;
    if (angle>=40 && angle<=65) entries[1]=reading;
  } else if (quest==='lens' && spotRadius(state.distance)<=.006) {
    entries[0]='렌즈에서 '+(state.distance*100).toFixed(1)+' cm';
  }
  return record(quest,{...state,entries});
}

export function boundaryReading(i,height=boundaries[i]) {
  return colors[i]+' · 깊이 '+depthCm(height)+' cm';
}
