export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const rad = Math.PI / 180;
export const sediments = ['자갈', '모래', '진흙'];
export const rockNames = ['이암', '사암', '역암'];
export const fossils = ['조개 화석', '고사리 화석', '공룡 발자국'];
export const environments = ['얕은 바다', '습한 숲', '발자국이 남을 만큼 무른 땅'];
export const boundaries = [.57, .42, .20]; // Top at .76, heights in model metres.
const colors = ['갈색 / 적갈색', '적갈색 / 모래색', '모래색 / 회색'];
export const focalLength = .84;
export const layerThickness = (i, pressure) => [.14,.105,.09][i] * (1 - [.20,.32,.45][i]*clamp(pressure,0,1));
export const stackThickness = (count, pressure) => sediments.slice(0,count)
  .reduce((sum,_,i)=>sum+layerThickness(i,pressure),0);
export const canPour = (entries,i,tilt,x,z) => i>=0 && i<3 && i===entries.findIndex(v=>!v)
  && tilt>60 && Math.abs(x)<=.55 && Math.abs(z+.22)<=.27;
export const boundaryAt = y => boundaries.findIndex(h => Math.abs(y-h) <= .025);
export const classifyGrain = mm => mm >= 2 ? '역암' : mm >= 1/16 ? '사암' : '이암';
export const grainSizes = [.012,.45,8];
export const moldSteps = ['누르기','들어 올리기','덮기'];
export const advanceMold = (stage, action) => stage + Number(stage < 3 && action === moldSteps[stage]);
export const inferEnvironment = (i, answer) => environments[i] === answer && i >= 0 && i < 3;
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
  deposition: ['수조에 쌓이는 층','자갈, 모래, 진흙 순서로 컵을 수조 위로 옮기세요. 컵을 잡은 채 휠을 돌리거나 더 안쪽으로 밀어 기울인 뒤 누름판을 내려 보세요.',[...sediments,'압축 후']],
  layers: ['지층 단면의 경계 찾기','빨간 지시선을 층 사이에 맞추고 자를 놓아 지표면에서 잰 깊이를 기록하세요.',['첫째 경계','둘째 경계','셋째 경계']],
  grains: ['퇴적암 감별대','확대경을 표본 위에 놓고 알갱이를 살펴본 뒤 이름표를 표본 앞 홈에 놓으세요.',['왼쪽 표본','가운데 표본','오른쪽 표본']],
  mold: ['화석 자국을 남기는 바닥','껍데기를 찰흙 위에 놓아 누르고, 다시 잡아 밖으로 옮기세요. 자국 위에 덮개를 놓으세요.',moldSteps],
  clues: ['사라진 옛 환경의 증거','표본 위에서 붓을 좌우로 쓸어 무늬를 드러내고 각 화석이 알려 주는 환경을 선택하세요.',fossils],
  visibility: ['어두운 상자 속 표본','손전등을 표본에 맞춘 뒤 가림판을 빛길 안팎으로 옮겨 비교하세요.',['빛이 닿을 때','가림판을 놓을 때']],
  straight: ['구멍판 세 장','구멍판을 위아래로 움직여 세 구멍을 모두 통과한 빛을 스크린에 비추세요.',['스크린']],
  reflection: ['빛받이에 반사점 놓기','광원을 좌우로 옮겨 거울에서 반사된 빛을 금색 빛받이에 맞추세요.',['빛받이']],
  refraction: ['수면을 통과하는 빛길','광원을 옮겨 작은 입사각(10~30°)과 큰 입사각(40~65°)에서 놓고 물속 각도를 비교하세요.',['작은 입사각','큰 입사각']],
  lens: ['렌즈 뒤에 밝은 점 맞추기','레일을 따라 받이판을 밀어 빛이 한 점에 모이는 위치를 찾으세요.',['초점']],
};
export const defaults = {
  deposition:{pressure:0}, layers:{height:.63}, grains:{seen:[false,false,false]},
  mold:{stage:0}, clues:{dust:[0,0,0]}, visibility:{lamp:.38,block:-.4},
  straight:{heights:[.35,.59,.39]}, reflection:{x:-.23}, refraction:{x:-.23}, lens:{distance:.36},
};

export function record(quest, saved={}) {
  const base=defaults[quest], state={};
  for (const [key,initial] of Object.entries(base)) {
    const input=saved?.[key];
    if (Array.isArray(initial)) {
      state[key]=initial.map((v,i)=>typeof v==='boolean' ? input?.[i]===true :
        Number.isFinite(input?.[i]) ? input[i] : v);
    } else state[key]=Number.isFinite(input) ? input : initial;
  }
  state.entries=lessons[quest][2].map((_,i)=>typeof saved?.entries?.[i]==='string' ? saved.entries[i] : '');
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

export function boundaryReading(i) {
  return colors[i]+' · 깊이 '+Math.round((.76-boundaries[i])*100)+' cm';
}
