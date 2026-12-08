import { upperUnit } from './upperGrade.js';
import { settlingSpeed } from '../physics/g5Sediment.js';

import { approach, radians, spout, tip, travel, withHistory } from '../physics/grade5Experiment.js';

const source = { file: '천재교과서 정용재 과학 5-1 단원 구성', pages: '공개 목차 기준' };
const soilColors = ['#b57b59', '#e4bd77', '#88847c'];
const lightColor = '#ffd257';
const limit = (value, min, max) => Math.max(min, Math.min(max, value));
const near = (part, x, y, radius = 12) => Math.hypot(part.x - x, part.y - y) <= radius;
const shape = (kind, x, y, color, width, height, extras) => ({ kind, x, y, color, width, height, ...extras });
const fixed = (id, label, kind, x, y, color, width, height) => ({ id, label, kind, x, y, color, width, height, fixed: true });
const mobile = (id, label, kind, x, y, color, options) => ({ id, label, kind, x, y, color, ...options });
const beam = (x, y, toX, toY, color = lightColor) => ({ kind: 'beam', x, y, to: [toX, toY], color });
const courseUnit = (unit) => upperUnit({ grade: 5, term: 1, source, ...unit,
  quests: unit.quests.map(quest => ({ ...quest, lab: withHistory(quest.lab) })),
});

const sediments = [
  { id: 'gravel', name: '자갈', color: soilColors[2], size: 8 },
  { id: 'sand', name: '모래', color: soilColors[1], size: 0.6 },
  { id: 'mud', name: '진흙', color: soilColors[0], size: 0.01 },
];
const bedHeight = layers => layers.reduce((height, layer) => height + layer.height, 0);
const strataLab = {
  timeScales: [1, 10, 60, 600],
  note: '깊이 20 cm, 20 °C인 고요한 물이에요. 한 컵을 20묶음으로 나누고 크기에 따른 침강 속도를 계산해요. 고운 흙은 수십 분 걸릴 수 있어요. 누름판은 다져지는 과정의 모형이에요.',
  initialState: () => ({ poured: [0, 0, 0], layers: [], sinking: [], spilled: 0 }),
  step({ parts, state, dt, time }) {
    sediments.forEach((item, index) => {
      const lip = spout(parts[item.id], parts.tank, 40, 49);
      const rate = lip.opening * 8;
      if (!rate) return;
      const before = state.poured[index];
      const after = Math.min(20, before + dt * rate);
      state.poured[index] = after;
      for (let i = Math.floor(before) + 1; i <= after; i++) {
        if (!lip.inside) { state.spilled++; continue; }
        state.sinking.push({ index, x: lip.x, start: time - dt + (i - before) / rate });
      }
    });
    const compressed = .3 * (1 - .38 * limit((parts.press.y - 43) / 35, 0, 1));
    for (const layer of state.layers) layer.height = Math.min(layer.height, layer.n * compressed);
    const depth = .2 * (1 - bedHeight(state.layers) / 34);
    const arrival = p => p.start + depth / settlingSpeed(sediments[p.index].size);
    state.sinking.sort((a, b) => arrival(a) - arrival(b));
    while (state.sinking.length && arrival(state.sinking[0]) <= time) {
      const { index } = state.sinking.shift();
      if (state.layers.at(-1)?.index !== index) state.layers.push({ index, height: 0, n: 0 });
      state.layers.at(-1).n++;
      state.layers.at(-1).height += compressed;
    }
    return state;
  },
  parts: [
    fixed('tank', '퇴적 수조', 'container', 67, 65, '#77bce2', 45, 44),
    ...sediments.map((item, index) => mobile(item.id, item.name + ' 컵', 'container', 14 + index * 21, 22, item.color, { rotatable: true, width: 13, height: 14 })),
    mobile('press', '층을 누르는 손잡이', 'probe', 93, 39, '#56747f', { axis: 'y', bounds: [93, 93, 35, 78] }),
  ],
  zones: [{ id: 'pour', label: '수조 입구', x: 66, y: 38, radius: 14 }],
  ready({ state }) { return state.layers.length >= 2; },
  read({ parts, state }) {
    return [['수조 위의 컵', sediments.filter(item => spout(parts[item.id], parts.tank, 40, 49).inside)
      .map(item => item.name).join(' · ') || '없음'],
      ['수조 안 재료', new Set([...state.layers, ...state.sinking].map(p => p.index)).size, '종'],
      ['가라앉는 중 / 흘린 양', state.sinking.length + ' / ' + state.spilled, '묶음'],
      ['쌓인 층', state.layers.length, '층'], ['쌓인 층의 모형 두께', (bedHeight(state.layers) * 20 / 34).toFixed(2), 'cm']];
  },
  output({ parts, time, state }) {
    let floor = 83;
    const layers = state.layers.map(({ index, height }) => {
      floor -= height;
      return shape('layer', 67, floor + height / 2, sediments[index].color, 40, height);
    });
    return [
      shape('liquid', 67, 66, '#81c3e6', 40, 34, { opacity: .38 }), ...layers,
      ...state.sinking.map(({ index, start, x }) => shape('ball', x,
        Math.min(floor, 49 + (time - start) * 170 * settlingSpeed(sediments[index].size)), sediments[index].color, 1, 2)),
      ...(layers.length && parts.press.y > 43 ? [shape('layer', 67, floor - 1, '#688798', 43, 2)] : []),
    ];
  },
};

const rocks = [
  { id: 'conglomerate', label: '둥근 큰 알갱이가 있는 암석', diameter: 8, type: '역암', color: '#9e897e' },
  { id: 'sandstone', label: '모래 알갱이가 있는 암석', diameter: 0.6, type: '사암', color: '#d8aa65' },
  { id: 'mudstone', label: '매우 고운 알갱이의 암석', diameter: 0.01, type: '이암', color: '#765648' },
];
const rockLab = {
  ready: ({ parts }) => rocks.some(({ id }) => near(parts.lens, parts[id].x, parts[id].y)),
  note: '대표 알갱이의 크기를 비교하는 표본 모형이에요. 화면 속 무늬는 확대해 그렸어요.',
  parts: [
    ...rocks.map((rock, index) => mobile(rock.id, rock.label, 'block', 18 + index * 32, 57, rock.color, { width: 24, height: 24 })),
    mobile('lens', '암석 확대경', 'lens', 45, 22, '#b8e6ff'),
  ],
  read({ parts }) {
    const rock = rocks.find(({ id }) => near(parts.lens, parts[id].x, parts[id].y));
    return [['관찰 결과', rock?.type ?? '암석 표면에 확대경을 대세요'], ['대표 알갱이 크기', rock?.diameter ?? '—', rock ? 'mm' : '']];
  },
  output({ parts }) {
    const rock = rocks.find(({ id }) => near(parts.lens, parts[id].x, parts[id].y));
    if (!rock) return [];
    return Array.from({ length: 12 }, (_, index) => {
      const size = rock.diameter === 8 ? 3.6 : rock.diameter === 0.6 ? 1.5 : 0.8;
      return shape('ball', parts.lens.x - 6 + index % 4 * 4, parts.lens.y - 8 + Math.floor(index / 4) * 5, '#f4e2c7', size, size * 2, { depth: 36 });
    });
  },
};
const trench = [
  { id: 'top', color: soilColors[0], label: '위층', y: 35 },
  { id: 'middle', color: soilColors[1], label: '가운데층', y: 50 },
  { id: 'bottom', color: soilColors[2], label: '아래층', y: 65 },
];
const profileLab = {
  parts: [
    ...trench.map((layer) => fixed(layer.id, layer.label, 'layer', 53, layer.y, layer.color, 58, 13)),
    mobile('probe', '층 경계 자', 'probe', 14, 25, '#1a7770', { bounds: [10, 85, 25, 78] }),
  ],
  read({ parts }) {
    const level = trench.find(({ y }) => Math.abs(parts.probe.y - y) < 7);
    return [['단면 깊이', Math.max(0, (parts.probe.y - 28) * 2), 'cm'], ['도구 옆 지층', level?.label ?? '경계 바깥']];
  },
  output({ parts }) { return [beam(20, parts.probe.y, 81, parts.probe.y, '#dffaff')]; },
};
const castLab = {
  ready: ({ state }) => Object.keys(state.marks).length > 0,
  note: '조개 모형을 눌렀다 들어 올리면 흙 위에 자국이 남아요. 화석이 되는 긴 시간은 다루지 않아요.',
  parts: [
    { ...fixed('mud', '부드러운 바닥 모형', 'layer', 45, 69, '#9b7359', 52, 19), depth: -32 },
    mobile('shell', '조개껍데기 모형', 'ball', 30, 27, '#e8d7a9', { bounds: [4, 96, 8, 64] }),
    mobile('cover', '퇴적물 덮개', 'layer', 80, 30, '#c39470', { width: 20, height: 7 }),
  ],
  initialState: () => ({ marks: {} }),
  step({ parts, state }) {
    const { shell } = parts;
    if (shell.x > 21 && shell.x < 69 && shell.y > 54) {
      const x = Math.round(shell.x);
      state.marks[x] = Math.max(state.marks[x] ?? 0, shell.y - 54);
    }
    return state;
  },
  read({ parts, state }) {
    const marks = Object.keys(state.marks);
    const covered = marks.some(x => Math.abs(parts.cover.x - Number(x)) < 9 && Math.abs(parts.cover.y - 60) < 6);
    return [['껍데기 자리', marks.length ? '흙에 자국이 남았어요' : '흙에 눌러 보세요'],
      ['퇴적물 위치', covered ? '자국 위를 덮음' : '자국을 덮지 않음']];
  },
  output({ state }) {
    return Object.entries(state.marks).map(([x, depth]) => shape('ball', Number(x), 60 + depth / 2, '#755043', 6, depth));
  },
};
const traces = [
  { id: 'shell', label: '조개껍데기 자국', x: 34, y: 58, color: '#b38a68', clue: '물이 있던 환경의 단서' },
  { id: 'leaf', label: '잎맥 자국', x: 72, y: 58, color: '#9d7b60', clue: '육지 식물이 살았던 단서' },
];
const fossilLab = {
  ready: ({ state }) => state.shell >= .8 || state.leaf >= .8,
  initialState: () => ({ shell: 0, leaf: 0 }),
  step({ parts, state, previousParts }) {
    const brush = tip(parts.brush, 7);
    const sample = traces.find(({ x, y }) => near(brush, x, y, 14));
    if (sample) state[sample.id] = Math.min(1, state[sample.id] +
      Math.min(8, travel(brush, tip(previousParts.brush, 7))) / 30);
    return state;
  },
  parts: [
    ...traces.map((sample) => ({ ...fixed(sample.id, sample.label, 'block', sample.x, sample.y, sample.color, 27, 29), depth: -34 })),
    mobile('brush', '화석 관찰 붓', 'probe', 49, 25, '#857643', { rotatable: true }),
  ],
  read({ parts, state }) {
    const sample = traces.find(({ x, y }) => near(tip(parts.brush, 7), x, y, 14));
    const clean = sample && state[sample.id] >= .8;
    return [['관찰한 무늬', clean ? sample.label : sample ? '붓질로 흙을 털어 내세요' : '표본에 붓을 대세요'],
      ['이전 환경의 증거', clean ? sample.clue : '—']];
  },
  output({ state }) {
    return traces.flatMap(({ id, x, y }) => Array.from({ length: Math.ceil(5 * state[id]) }, (_, i) =>
      id === 'shell' ? beam(x, y + 7, x - 10 + i * 5, y - 7, '#ffe9ba') :
        beam(x, y + 8 - i * 3, x + (i % 2 ? -7 : 7), y + 2 - i * 3, '#ffe9ba')));
  },
};

const geology = courseUnit({
  key: 'strata', title: '지층과 화석',
  storyTitle: '발굴지의 사라진 층서 지도',
  opening: '비가 온 뒤 발굴지의 구역 표지가 지워졌어. 수조에 지층을 만들고 암석의 알갱이와 화석의 단서를 찾아 지도를 다시 그리자.',
  ending: '층의 위치와 화석의 증거를 되찾았어. 연구팀이 과거 발굴지의 모습을 추리할 수 있게 되었어.',
  quests: [
    {
      id: 'deposition', title: '수조에 쌓이는 층', mission: '수조의 같은 곳에 자갈, 모래, 진흙을 차례로 부어 봐. 세 층이 겹친 곳에서 혼합 막대를 저으면 어떤 알갱이가 먼저 다시 가라앉을까? 손으로 흙을 밀고 눌러 두께도 비교해 봐.',
      concept: '퇴적과 지층 형성', guide: '물의 흐름이 느려지면 물에 실려 오던 알갱이가 쌓일 수 있어. 이 수조에서는 같은 물질로 된 알갱이 중 굵은 것이 더 빨리 가라앉아. 실제 퇴적물은 오랜 시간 눌리고 알갱이 사이가 단단하게 굳어 퇴적암이 될 수 있어.',
      question: ['한 물통에서 섞인 자갈과 고운 흙이 가라앉을 때 먼저 놓이는 재료는?', ['고운 흙', '자갈', '두 재료가 위로 떠오른다'], 1],
      transfer: ['흐름이 빨랐던 하천이 넓은 못으로 들어가면?', ['물이 느려져 나르던 흙과 모래가 쌓일 수 있다', '물속의 모든 흙이 즉시 녹는다', '물속의 모래는 위쪽으로만 움직인다'], 0],
      remedy: ['수조를 멈추고 기다리는 까닭은?', ['물이 증발할 때까지 기다린다', '지층을 녹인다', '알갱이가 가라앉을 시간을 준다'], 2],
      recheck: ['여러 번 내려온 퇴적물이 차례로 쌓이면 바닥은 어떻게 보일까?', ['재료와 색이 다른 여러 층이 생길 수 있다', '어떤 경우에도 한 색으로 보인다', '퇴적물은 모두 사라진다'], 0],
      lab: strataLab,
    },
    {
      id: 'layers', title: '지층 단면의 경계 찾기', mission: '수평 지층의 세 경계까지 깊이를 재 봐. 왼쪽 손잡이를 밀고 오른쪽 손잡이를 들어 올리면 어느 곳은 휘고 어느 곳은 어긋날까?',
      concept: '지층 관찰과 쌓인 순서', guide: '뒤집히거나 교란되지 않은 지층에서 아래층이 먼저 쌓인다. 층의 색과 알갱이 특징, 경계를 함께 살핀다.',
      question: ['뒤집히거나 흐트러지지 않은 지층에서 먼저 쌓인 부분은?', ['아래층', '윗층', '모든 층이 항상 동시에 쌓였다'], 0],
      transfer: ['서로 다른 방향에서 본 단면의 층을 잇는 데 무엇이 단서가 될까?', ['사진의 테두리 색', '바위에 붙인 번호만', '층의 알갱이와 색, 이어지는 경계'], 2],
      remedy: ['지층의 경계를 확인할 때 어떤 비교가 도움이 될까?', ['자 눈금 숫자의 색 비교', '연이어 나타나는 재료와 색의 변화 비교', '실험실 바닥의 색 비교'], 1],
      recheck: ['위에서 아래로 진흙층, 모래층이 보이고 뒤집힘이 없었어. 먼저 쌓인 것은?', ['진흙층', '실험실의 물', '모래층'], 2],
      lab: profileLab,
    },
    {
      id: 'grains', title: '퇴적암 감별대', mission: '네 표본을 옮겨 보며 돋보기로 알갱이를 재고 패드를 대고 문질러 봐. 세 퇴적암의 이름표를 놓고 석회암에 산 한 방울을 떨어뜨려 변화를 살펴봐.',
      concept: '퇴적암 알갱이 크기 분류', guide: '역암에는 큰 자갈이 보이고 사암에는 모래 크기 알갱이가 보인다. 이암은 고운 알갱이로 이루어져 알갱이 하나씩을 맨눈으로 보기 어렵다.',
      question: ['큰 자갈처럼 둥근 알갱이가 특히 잘 보이는 암석은?', ['사암', '이암', '역암'], 2],
      transfer: ['모래처럼 보이는 비슷한 크기의 알갱이가 굳어서 된 암석의 이름은?', ['사암', '역암', '이암'], 0],
      remedy: ['세 퇴적암을 확대해 무엇을 비교했지?', ['암석 이름의 길이', '알갱이 크기', '놓여 있던 판의 크기'], 1],
      recheck: ['맨눈으로 하나씩 보기 어려울 만큼 고운 진흙 알갱이가 굳은 암석은?', ['역암', '이암', '사암'], 1],
      lab: rockLab,
    },
    {
      id: 'mold', title: '화석 자국을 남기는 바닥', mission: '껍데기를 찰흙에 눌렀다 들어 올려 봐. 패인 곳에 석고 반죽을 붓고, 굳으면 본을 들어 껍데기의 무늬와 비교해 봐.',
      concept: '생물의 흔적이 남는 과정', guide: '생물의 몸이나 흔적이 퇴적물에 묻혀 오랜 시간 보존되면 화석이 될 수 있어. 이 활동에서는 찰흙의 오목한 자국과 석고의 볼록한 본을 비교해. 자연에서는 퇴적물이나 광물이 빈 곳을 채워 본이 남을 수 있어.',
      question: ['이 활동의 조개 모형이 흙에 가리거나 자국을 남기는 일은 어떤 과정에 해당할까?', ['생물이나 흔적이 퇴적물에 묻히는 과정', '살아 있는 조개가 커지는 과정', '계절에 따라 공기 온도가 바뀌는 과정'], 0],
      transfer: ['공룡의 발자국도 어떤 경우에 화석으로 남을 수 있을까?', ['햇빛이 비친 모든 발자국', '발자국이 즉시 물에 지워진 경우', '발자국 자국 위로 퇴적물이 쌓여 흔적이 보존된 경우'], 2],
      remedy: ['조개 모형을 부드러운 흙에 눌렀을 때 남는 것은?', ['흙의 발열', '생물 모양의 자국', '새로운 살아 있는 조개'], 1],
      recheck: ['발자국 화석에서 실제로 남아 있는 것은?', ['생물이 움직인 흔적', '생물의 숨', '생물의 소리'], 0],
      lab: castLab,
    },
    {
      id: 'clues', title: '사라진 옛 환경의 증거', mission: '붓으로 표본을 드러내고 각각 앞줄의 자료에 올려 봐. 어느 단서가 지층의 시대를 알려 주고, 어느 단서가 당시 환경을 짐작하게 할까?',
      concept: '화석으로 과거 생물과 환경 추리', guide: '화석의 생물과 사는 곳을 알아내어 환경을 추리한다. 여러 화석과 지층의 단서를 같이 검토하면 추리를 더 잘 설명할 수 있다.',
      question: ['오래된 지층에서 바다에 사는 조개의 화석을 발견했어. 가능한 설명은?', ['오늘만 바닷가였다', '옛날 이곳이나 그 주변에 바다가 있었을 수 있다', '모든 조개는 산꼭대기에만 살았다'], 1],
      transfer: ['물속에서 살던 같은 무리의 화석이 여러 곳에서 나왔어. 무엇을 더 비교하면 좋을까?', ['화석을 찾은 암석의 층과 다른 생물 화석', '옮긴 표본함의 손잡이', '발굴팀 모자의 색'], 0],
      remedy: ['잎맥 자국은 과거 무엇이 있었음을 보여 줄까?', ['그릇', '광물만', '잎이 있는 식물'], 2],
      recheck: ['한 종류의 화석으로 얻은 환경 추리를 더 뒷받침하려면?', ['화석을 하나로 합친다', '새 표본과 지층의 근거를 함께 살핀다', '같은 사진을 여러 장 복사한다'], 1],
      lab: fossilLab,
    },
  ],
});

// Ray directions use physical coordinates. x spans twice the distance of y.
function intersection(origin, vx, vy, rect) {
  const c = Math.cos(radians(rect)), s = Math.sin(radians(rect));
  const x = (origin.x - rect.x) * 2, y = origin.y - rect.y;
  let near = 0, far = Infinity;
  for (const [p, v, size] of [
    [x * c + y * s, vx * c + vy * s, rect.width],
    [-x * s + y * c, -vx * s + vy * c, rect.height / 2],
  ]) {
    if (Math.abs(v) < 1e-9) {
      if (Math.abs(p) > size) return Infinity;
      continue;
    }
    const a = (-size - p) / v, b = (size - p) / v;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return far >= near ? near : Infinity;
}
function rayEnd(origin, vx, vy, distance = Infinity) {
  const edge = (p, v) => !v ? Infinity : ((v < 0 ? 0 : 100) - p) / v;
  const d = Math.min(distance, edge(origin.x, vx / 2), edge(origin.y, vy));
  return [origin.x + vx * d / 2, origin.y + vy * d];
}
function lightBoxResult({ lamp, shield, target }) {
  const vx = Math.cos(radians(lamp)), vy = Math.sin(radians(lamp));
  const blocked = intersection(lamp, vx, vy, shield);
  const aimed = intersection(lamp, vx, vy, target);
  const end = rayEnd(lamp, vx, vy, Math.min(aimed, blocked));
  const ex = 2 * (89 - end[0]), ey = 34 - end[1];
  const visible = aimed < blocked && intersection({ x: end[0], y: end[1] }, ex, ey, shield) > 1;
  return { end, visible, lit: aimed < blocked };
}
const lightBoxLab = {
  parts: [
    fixed('shell', '관찰 상자', 'container', 70, 55, '#857671', 37, 36),
    fixed('target', '상자 속 표본', 'block', 73, 55, '#527d8d', 12, 13),
    mobile('lamp', '손전등', 'lamp', 19, 23, '#e1ad4e', { rotatable: true }),
    mobile('shield', '검은 가림판', 'layer', 46, 75, '#34485a', { rotatable: true, width: 5, height: 34 }),
  ],
  read({ parts }) {
    const { lit, visible } = lightBoxResult(parts);
    return [['빛이 표본까지 닿나요?', lit ? '닿음' : '닿지 않음'],
      ['관찰창에서 보이는 표본', visible ? '표본에서 반사된 빛이 보여요' : '어두워서 구분하기 어려워요']];
  },
  output({ parts }) {
    const { visible, end } = lightBoxResult(parts);
    return [beam(parts.lamp.x, parts.lamp.y, ...end),
      ...(visible ? [beam(...end, 89, 34, '#fff7a1')] : [])];
  },
};
const holeTargets = [37, 55, 73];
const slots = parts => holeTargets.map((_, i) => parts['slot' + i]);
function closedSlot(parts) {
  const origin = parts.lamp;
  // The two solid sections above and below the 4-unit hole rotate together.
  const obstacles = slots(parts).flatMap(p => [-1, 1].map(sign => {
    const height = (p.height - 4) / 2;
    const face = { ...p, height, ...tip(p, sign * (2 + height / 2)) };
    const x = origin.x + intersection(origin, 1, 0, face) / 2;
    return { label: p.label, x };
  }));
  return obstacles.filter(o => o.x < parts.screen.x).sort((a, b) => a.x - b.x)[0];
}
const raySlots = {
  ready: ({ parts }) => !closedSlot(parts) && slots(parts).every(p =>
    p.x > 13 && p.x < 89 && Math.abs(p.y - 49) <= 2),
  parts: [
    fixed('lamp', '좁은 빛을 내는 손전등', 'lamp', 13, 49, '#d6ab52'),
    ...holeTargets.map((x, index) => mobile('slot' + index, '구멍판 ' + (index + 1), 'block', x, [39, 58, 49][index], '#547981',
      { rotatable: true, width: 5, height: 27 })),
    fixed('screen', '스크린', 'layer', 89, 49, '#d5e0ef', 4, 43),
  ],
  read({ parts }) {
    const closed = closedSlot(parts);
    return [['빛이 도달한 곳', closed?.label ?? '스크린'],
      ['스크린', closed ? '어두워요' : '밝은 점이 생겨요']];
  },
  output({ parts }) {
    return [beam(13, 49, closedSlot(parts)?.x ?? 89, 49),
      ...slots(parts).map(p => shape('ball', p.x, p.y, '#182c3b', 2, 4, { depth: 18 }))];
  },
};
function mirrorRay({ lamp, mirror, screen }) {
  const length = travel(mirror, lamp);
  if (length < 1) return null;
  const dx = 2 * (mirror.x - lamp.x) / length, dy = (mirror.y - lamp.y) / length;
  const nx = Math.cos(radians(mirror)), ny = Math.sin(radians(mirror));
  const dot = dx * nx + dy * ny;
  const firstHit = intersection(lamp, dx, dy, screen);
  if (firstHit < length) return { blocked: true, end: rayEnd(lamp, dx, dy, firstHit) };
  const vx = dx - 2 * dot * nx, vy = dy - 2 * dot * ny;
  const hit = intersection(mirror, vx, vy, screen);
  return {
    angle: (Math.acos(Math.min(1, Math.abs(dot))) * 180 / Math.PI).toFixed(1),
    hit: Number.isFinite(hit), end: rayEnd(mirror, vx, vy, hit),
    normal: rayEnd(mirror, dot >= 0 ? -nx : nx, dot >= 0 ? -ny : ny, 55),
  };
}
const mirrorLab = {
  ready: ({ parts }) => mirrorRay(parts)?.hit === true,
  note: '광원은 양면거울 중심을 향해요. 거울과 빛받이를 움직이거나 회전해 보세요.',
  parts: [
    mobile('mirror', '양면 평면거울', 'mirror', 62, 51, '#abcfd9', { rotatable: true, width: 4, height: 42 }),
    mobile('lamp', '거울 중심을 향한 광원', 'lamp', 23, 28, '#dfa958'),
    mobile('screen', '빛받이', 'layer', 15, 66, '#dce8e9', { rotatable: true, width: 4, height: 13 }),
  ],
  read({ parts }) {
    const ray = mirrorRay(parts);
    if (!ray || ray.blocked) return [['거울', ray ? '빛받이가 입사광을 가려요.' : '광원을 거울에서 떼세요.']];
    return [['입사각', ray.angle, '°'], ['반사각', ray.angle, '°'], ['빛받이', ray.hit ? '밝은 점이 생겨요' : '반사된 경로로 옮겨요']];
  },
  output({ parts }) {
    const ray = mirrorRay(parts);
    if (!ray) return [];
    const { lamp, mirror } = parts;
    if (ray.blocked) return [beam(lamp.x, lamp.y, ...ray.end)];
    return [beam(lamp.x, lamp.y, mirror.x, mirror.y), beam(mirror.x, mirror.y, ...ray.end),
      beam(mirror.x, mirror.y, ...ray.normal, '#9ed9d9')];
  },
};
function refractionRay(lamp) {
  const incident = Math.atan2(2 * (50 - lamp.x), 44 - lamp.y);
  const refracted = Math.asin(Math.sin(incident) / 1.333);
  return { incident: Math.abs(incident * 180 / Math.PI), refracted: Math.abs(refracted * 180 / Math.PI),
    x: 50 + 14.5 * Math.tan(refracted) };
}
const refractLab = {
  parts: [
    fixed('tank', '물이 든 수조', 'container', 50, 64, '#89c5e4', 74, 39),
    mobile('lamp', '수면 중앙을 향한 광원', 'lamp', 25, 20, '#e7b455', { bounds: [5, 95, 8, 40] }),
  ],
  read({ parts }) {
    const result = refractionRay(parts.lamp);
    return [['공기 중 입사각', result.incident.toFixed(1), '°'], ['물속 굴절각', result.refracted.toFixed(1), '°'],
      ['비교', result.incident > 1 ? '물에서 수직 기준선 쪽으로 꺾여요' : '수면에 수직일 때 진행 방향은 그대로예요']];
  },
  output({ parts }) {
    const { x } = refractionRay(parts.lamp);
    return [shape('liquid', 50, 63, '#65bceb', 73, 37, { opacity: 0.38 }),
      beam(50, 23, 50, 77, '#bcdfef'), beam(parts.lamp.x, parts.lamp.y, 50, 44), beam(50, 44, x, 73)];
  },
};
const focal = 25;
const lensLab = {
  ready: ({ parts }) => Math.abs(parts.screen.x - parts.lens.x - focal) < 2 && Math.abs(parts.screen.y - 49) <= 18,
  note: '광학대에 끼운 초점 거리 20 cm의 얇은 렌즈예요. 렌즈를 앞뒤로 옮기고 받이판의 위치와 높이도 바꿔 보세요.',
  parts: [
    fixed('lamp', '나란한 빛을 보내는 광원', 'lamp', 11, 49, '#d91a51'),
    mobile('lens', '볼록 렌즈', 'lens', 48, 49, '#a5d4e8', { width: 8, height: 30, axis: 'x', bounds: [16, 85, 49, 49] }),
    mobile('screen', '받이판', 'layer', 87, 49, '#e5edef', { bounds: [15, 96, 15, 85], width: 4, height: 36 }),
  ],
  read({ parts }) {
    const distance = parts.screen.x - parts.lens.x;
    const half = 12 * (distance <= 0 ? 1 : Math.abs(1 - distance / focal));
    const low = Math.max(49 - half, parts.screen.y - 18), high = Math.min(49 + half, parts.screen.y + 18);
    return [['받이판 위치', distance > 0 ? '렌즈 뒤' : '렌즈 앞'],
      ['렌즈와 판의 거리', (Math.abs(distance) * .8).toFixed(1), 'cm'],
      ['받이판의 빛 너비', low > high ? '빛이 닿지 않아요' : ((high - low) * .4).toFixed(2), low <= high ? 'cm' : '']];
  },
  output({ parts: { screen, lens } }) {
    return [-12, -6, 0, 6, 12].flatMap(offset => {
      const y = 49 + offset;
      if (screen.x <= lens.x && Math.abs(y - screen.y) <= 18) return [beam(12, y, screen.x, y)];
      const targetY = x => 49 + offset * (1 - (x - lens.x) / focal);
      const end = screen.x > lens.x && Math.abs(targetY(screen.x) - screen.y) <= 18 ? screen.x : 100;
      return [beam(12, y, lens.x, y), beam(lens.x, y, end, targetY(end))];
    });
  },
};
const optics = courseUnit({
  key: 'light', title: '빛의 성질', storyTitle: '불 꺼진 전망대의 길 찾기',
  opening: '전망대에 처음 들어갔더니 사물도 안내판도 잘 보이지 않아. 빛이 가는 길을 실험해서 안전한 관찰 장치를 만들자.',
  ending: '똑바로 가는 빛과 거울, 물, 렌즈에서 방향을 바꾸는 빛을 이용해 관찰 장치를 맞췄어.',
  quests: [
    {
      id: 'visibility', title: '어두운 상자 속 표본', mission: '손전등으로 표본을 비춰서 빛이 눈까지 가는 길을 찾아봐. 가림판으로 그 길을 막으면 어떻게 될까?',
      concept: '물체를 보는 데 빛이 필요함', guide: '스스로 빛을 내지 않는 물체는 그 물체에서 반사된 빛이 우리 눈에 들어올 때 보인다.',
      question: ['손전등을 켰을 때 상자 안의 표본이 보이는 까닭은?', ['표본이 스스로 빛을 내기 시작해서', '손전등 빛이 표본에서 반사되어 눈에 들어와서', '눈에서 나온 빛이 표본에 닿아서'], 1],
      transfer: ['달은 스스로 빛을 내지 않는데 왜 보일까?', ['태양 빛을 반사해서 그 빛이 눈에 들어온다', '항상 달 내부에서 불이 난다', '공기가 없어야만 보인다'], 0],
      remedy: ['가림판을 빛 앞에 놓으면?', ['표본에 빛이 더 많이 간다', '표본이 스스로 빛을 내기 시작한다', '가림판 뒤 표본에 닿는 빛이 줄어든다'], 2],
      recheck: ['반짝이지 않는 열쇠를 찾는 데 손전등이 도움이 되는 까닭은?', ['금속이 빛에 녹기 때문에', '열쇠에서 반사된 빛이 눈에 들어오기 때문에', '손전등이 열쇠를 밀어내기 때문에'], 1],
      lab: lightBoxLab,
    },
    {
      id: 'straight', title: '구멍판 세 장', mission: '구멍판의 높이를 직접 맞추어 스크린에 빛이 닿게 해.',
      concept: '빛의 직진', guide: '같은 물질 속에서 좁은 빛은 곧게 나아간다. 구멍이 놓인 높이와 스크린에 남는 빛을 관찰한다.',
      question: ['같은 높이의 구멍을 지난 빛이 스크린에 닿는 까닭은?', ['공기 중에서 빛이 곧게 나아가기 때문에', '스크린이 구멍을 빨아들이기 때문에', '빛이 항상 장애물을 둥글게 감싸기 때문에'], 0],
      transfer: ['기둥 뒤쪽에 그늘이 생기는 현상도 무엇과 관련 있을까?', ['빛을 항상 빨아들이는 밤', '스크린이 자동으로 검어지는 현상', '곧게 나아가던 빛을 기둥이 가리는 현상'], 2],
      remedy: ['3번 구멍판의 구멍 높이만 어긋날 때 가장 먼저 할 일은?', ['스크린을 뒤집는다', '3번 판의 구멍 높이를 다시 맞춘다', '공기를 빼낸다'], 1],
      recheck: ['터널의 곧은 좁은 구멍을 지나려면 광원을 어느 방향으로 비출까?', ['구멍들이 놓인 곧은 선을 따라', '벽이 두꺼운 쪽으로', '구멍마다 서로 반대 방향으로'], 0],
      lab: raySlots,
    },
    {
      id: 'reflection', title: '빛받이에 반사점 놓기', mission: '거울에서 반사된 빛을 빛받이의 넓은 면에 맞춰 봐. 입사각과 반사각의 크기를 비교해 봐.',
      concept: '평면거울에서 빛의 반사', guide: '빛이 닿은 곳에서 거울에 수직으로 선을 긋는다. 이 선을 기준으로 잰 입사각과 반사각은 같다.',
      question: ['거울에 수직인 선과 입사하는 빛 사이가 30°라면 반사각은?', ['15°', '60°', '30°'], 2],
      transfer: ['고정된 거울의 반사점을 옮기려면 어떤 조작을 해 볼까?', ['광원이 거울에 비치는 각도를 바꾼다', '거울 뒤쪽에 종이를 붙인다', '광원의 이름표를 떼어 낸다'], 0],
      remedy: ['반사 실험에서 각도를 재는 기준선은?', ['거울면과 나란한 선', '거울면에 수직인 선', '실험자 어깨의 높이'], 1],
      recheck: ['빛이 거울의 수직 기준선과 10°를 이뤄 닿았다면 반사광은 같은 기준선과 어떤 각을 이룰까?', ['0°', '80°', '10°'], 2],
      lab: mirrorLab,
    },
    {
      id: 'refraction', title: '물과 공기의 경계에서 꺾이는 빛길', mission: '공기에서 물로 빛을 비추고 입사각을 바꾸어 물속 굴절각을 비교해.',
      concept: '공기와 물 경계에서의 굴절', guide: '공기에서 물로 비스듬히 진행하는 빛은 두 물질의 경계면에 수직인 선 쪽으로 꺾인다.',
      question: ['공기에서 물로 빛을 비스듬히 비췄어. 물속 빛과 경계면에 수직인 선 사이의 각은 입사각과 비교하면 어떨까?', ['더 작은 각', '언제나 더 큰 각', '언제나 같은 각'], 0],
      transfer: ['비스듬히 본 물속 빨대가 수면에서 꺾여 보이는 것은 무엇과 관계 있을까?', ['빨대가 물에서 실제로 두 조각이 되는 현상', '빨대의 길이가 물속에서 두 배가 되는 현상', '물과 공기의 경계에서 빛이 굴절하는 현상'], 2],
      remedy: ['공기에서 물로 경계면에 수직으로 빛을 비추면?', ['물속에서 빛이 안 보인다', '진행 방향이 꺾이지 않는다', '빛이 경계면과 나란히 움직인다'], 1],
      recheck: ['공기에서 물로 빛을 비췄어. 들어오던 방향에서 빛이 가장 많이 꺾이는 입사각은?', ['60°', '0°', '20°'], 0],
      lab: refractLab,
    },
    {
      id: 'lens', title: '렌즈 뒤에 밝은 점 맞추기', mission: '볼록 렌즈를 지난 빛이 모이는 자리를 받이판을 밀어 찾아.',
      concept: '볼록 렌즈가 빛을 모으는 성질', guide: '볼록 렌즈는 나란히 들어온 빛을 굴절시켜 한곳 가까이에 모은다. 빛이 가장 좁아지는 위치를 찾아본다.',
      question: ['볼록 렌즈를 지난 빛이 모이는 지점을 찾을 때 확인할 것은?', ['판에 남은 빛이 가장 넓게 퍼지는 거리', '받이판에 비친 빛이 가장 좁아지는 거리', '받이판의 겉면 색만'], 1],
      transfer: ['카메라에서 렌즈 뒤 감광면 위치를 맞추는 까닭은?', ['물체에서 온 빛이 그 면에 모여 선명해지도록', '렌즈의 무게를 재려고', '렌즈를 통과한 빛을 완전히 지우려고'], 0],
      remedy: ['받이판이 빛이 모이는 위치를 지나 더 멀어지면?', ['빛이 항상 같은 크기의 점으로 남는다', '렌즈가 바로 사라진다', '받이판의 밝은 영역이 다시 넓어질 수 있다'], 2],
      recheck: ['나란히 들어온 빛을 볼록 렌즈에 통과시킬 때 알맞은 설명은?', ['렌즈에서 빠져나온 빛은 언제나 그대로 나란하다', '렌즈를 지나면서 빛의 길이 바뀌어 서로 가까워진다', '렌즈가 모든 빛을 흡수하여 아무것도 보이지 않는다'], 1],
      lab: lensLab,
    },
  ],
});

const cupX = 63;
const cupY = 59;
const cup = (label = '투명 비커') => fixed('cup', label, 'container', cupX, cupY, '#b2dcea', 34, 48);
const solutionFill = (water = 100, color = '#84c3eb', opacity = 0.5) => {
  const height = limit(water / 4, 6, 36);
  return shape('liquid', cupX, 81 - height / 2, color, 30, height, { opacity });
};
function dissolveAmount(source, water, temperature, added) {
  // Approximate classroom solubility in grams per 100 g water at 20 and 60 °C.
  const warm = limit((temperature - 20) / 40, 0, 1);
  const gPerHundred = source === 'sugar' ? 204 + 83 * warm : 35.9 + 1.1 * warm;
  return Math.min(added, water / 100 * gPerHundred);
}
const crystals = (mass, color = '#fff6e2') => Array.from({ length: mass < .05 ? 0 : Math.ceil(mass / 5) }, (_, index) =>
  shape('ball', 50 + index % 10 * 2.8, 78 - Math.floor(index / 10) * 3, color, 2.5, 2.5));
const dispenser = { rotatable: true, height: 14 };
const fillZone = [{ id: 'pour', label: '비커 입구', x: 63, y: 26, radius: 10 }];
function pourMark(parts, id, remaining, surface) {
  const p = entry(parts, id);
  if (!remaining || p.opening <= 0) return [];
  return [{ ...beam(p.x, p.y, p.x, p.inside ? surface : 94, '#fff6e2'), height: .5 + p.opening, depth: 4 }];
}
const entry = (parts, id) => spout(parts[id], parts.cup, 30, 36);
const batch = left => ({ left, added: 0, dissolved: 0, lost: 0 });

// Once a solute enters the liquid it remains there. Approximate approach
// to saturation, with an increased transfer coefficient during stirring.
function addSolute(context, id, stock, water, solute, tau) {
  const { inside, opening } = entry(context.parts, id);
  const mass = Math.min(stock.left, opening * 6 * context.dt);
  stock.left -= mass;
  stock[inside ? 'added' : 'lost'] += mass;
  const target = dissolveAmount(solute, water, 20, stock.added);
  stock.dissolved = approach(stock.dissolved, target, context.dt, tau);
}
const inSugarWater = p => Math.abs(p.x - cupX) < 15 && p.y >= 56 && p.y <= 81;
const stirringLab = {
  note: '20 °C의 물이에요. 용해 속도는 알갱이 크기와 젓는 속도에 따라 달라져요. 이 모형에서는 물속에서 막대를 빨리 움직일수록 빠르게 녹아요.',
  timeScales: [1, 10, 60],
  initialState: () => ({ ...batch(24), motion: 0, stirred: false }),
  zones: fillZone,
  parts: [
    cup('물 100 g 비커'),
    mobile('scoop', '설탕 24 g 계량 컵', 'container', 22, 24, '#eac994', dispenser),
    mobile('stir', '유리 막대', 'probe', 25, 63, '#aac5c4', { rotatable: true, height: 28 }),
  ],
  step(context) {
    const { parts, previousParts, state, dt } = context;
    const here = tip(parts.stir, 13), before = tip(previousParts.stir, 13);
    if (inSugarWater(here) && inSugarWater(before))
      state.motion = Math.min(1, state.motion + travel(here, before) / 65);
    state.motion = approach(state.motion, 0, dt, 1.5);
    addSolute(context, 'scoop', state, 100, 'sugar', 100 / (1 + 5 * state.motion));
    if (state.motion > .05 && state.added > 0) state.stirred = true;
    return state;
  },
  ready({ state }) { return state.stirred && state.dissolved > .1; },
  read({ parts, state }) {
    return [['설탕 컵 입구', entry(parts, 'scoop').inside ? '비커 위' : '비커 밖'],
      ['유리 막대', !inSugarWater(tip(parts.stir, 13)) ? '물 밖' : state.motion > .05 ? '젓는 중' : '물속'],
      ['들어간 설탕', state.added.toFixed(1), 'g'], ['흘린 설탕', state.lost.toFixed(1), 'g'],
      ['바닥에 남은 양', (state.added - state.dissolved).toFixed(1), 'g'],
      ['비커 속 전체 질량', (100 + state.added).toFixed(1), 'g']];
  },
  output({ parts, state }) {
    return [solutionFill(), ...pourMark(parts, 'scoop', state.left, 56), ...crystals(state.added - state.dissolved)];
  },
};
const solutes = ['sugar', 'salt'];
const typeLab = {
  note: '한 번에 한 물질만 넣고 초기화해 다른 물질과 비교해요. 두 물질을 섞으면 각각의 용해도를 판단할 수 없어요.',
  timeScales: [1, 10, 60],
  initialState: () => ({ sugar: batch(35), salt: batch(35) }),
  zones: fillZone,
  parts: [
    cup('20 °C 물 25 g 비커'),
    mobile('sugar', '설탕 35 g 컵', 'container', 21, 24, '#ecd9b3', dispenser),
    mobile('salt', '소금 35 g 컵', 'container', 19, 66, '#c4d6e2', dispenser),
  ],
  step(context) {
    for (const id of solutes) addSolute(context, id, context.state[id], 25, id, 60);
    return context.state;
  },
  ready({ state }) {
    return solutes.filter(id => state[id].added > 0).length === 1 && solutes.some(id => state[id].dissolved > .1);
  },
  read({ parts, state }) {
    const contents = solutes.filter(id => state[id].added > 0);
    if (contents.length > 1) return [['비교 조건', '두 물질이 섞였어요. 초기화하고 한 종류만 넣으세요.']];
    const id = contents[0];
    const { added, dissolved } = state[id] ?? batch(0);
    return [['비커 위의 컵', solutes.filter(i => entry(parts, i).inside).map(i => parts[i].label).join(' · ') || '없음'],
      ['들어간 물질', id ? id === 'sugar' ? '설탕' : '소금' : '없음'],
      ['넣은 양', added.toFixed(1), 'g'], ['녹은 양', dissolved.toFixed(1), 'g'],
      ['남은 알갱이', (added - dissolved).toFixed(1), 'g'],
      ['흘린 양', (state.sugar.lost + state.salt.lost).toFixed(1), 'g']];
  },
  output({ parts, state }) {
    return [solutionFill(45), ...solutes.flatMap(id => pourMark(parts, id, state[id].left, 70)), ...crystals(solutes.reduce((sum, id) => sum + state[id].added - state[id].dissolved, 0))];
  },
};
const heatingTemperature = grip => 20 + 40 * (grip.x - 10) / 30;
const temperatureLab = {
  ready: ({ state }) => state.dissolved > 40.9,
  note: '처음에는 20 °C에서 더 이상 녹지 않는 상태예요. 온도 조절판과 용액이 열을 주고받고, 온도에 따라 설탕이 더 녹거나 결정으로 나와요.',
  timeScales: [1, 10, 60],
  initialState: () => ({ temp: 20, dissolved: 40.8 }),
  parts: [
    cup('물 20 g에 설탕 60 g 넣은 비커'),
    fixed('heater', '온도 조절판', 'block', 63, 87, '#ad6763', 34, 8),
    mobile('dial', '온도 조절 손잡이', 'wheel', 10, 72, '#77443e', { axis: 'x', bounds: [10, 40, 72, 72] }),
  ],
  step({ parts, state, dt }) {
    // Effective capacity 200 J/K, contact conductance 2 W/K.
    state.temp = approach(state.temp, heatingTemperature(parts.dial), dt, 100);
    const soluble = dissolveAmount('sugar', 20, state.temp, 60);
    state.dissolved = approach(state.dissolved, soluble, dt, 60);
    return state;
  },
  read({ parts, state }) {
    return [['판의 설정 온도', heatingTemperature(parts.dial).toFixed(1), '°C'], ['용액의 온도', state.temp.toFixed(1), '°C'],
      ['녹아 있는 설탕', state.dissolved.toFixed(1), 'g'], ['남은 설탕', (60 - state.dissolved).toFixed(1), 'g']];
  },
  output({ state }) { return [solutionFill(60), ...crystals(60 - state.dissolved)]; },
};
const concentrationLab = {
  ready: ({ state }) => state.dissolved > .1,
  note: '피스톤을 내리면 눈금 물통에서 물이 나와요. 다시 당겨도 이미 넣은 물은 돌아가지 않아요. 진하기는 녹은 소금만으로 계산해요.',
  timeScales: [1, 10, 60],
  initialState: () => ({ ...batch(14), water: 30 }),
  zones: fillZone,
  parts: [
    cup('20 °C 물 30 g 비커'),
    fixed('source', '눈금 물통', 'container', 20, 55, '#8fc1d9', 21, 53),
    mobile('piston', '물통 피스톤', 'probe', 20, 30, '#7398b6', { axis: 'y', bounds: [20, 20, 30, 83] }),
    mobile('scoop', '소금 14 g 계량 컵', 'container', 38, 21, '#d6b67d', dispenser),
  ],
  step(context) {
    const { state, parts } = context;
    state.water = Math.max(state.water, 30 + (parts.piston.y - 30) * 1.6);
    addSolute(context, 'scoop', state, state.water, 'salt', 45);
    return state;
  },
  read({ state }) {
    const percent = 100 * state.dissolved / (state.dissolved + state.water);
    return [['물', state.water.toFixed(1), 'g'], ['녹은 소금', state.dissolved.toFixed(1), 'g'],
      ['바닥에 남은 소금', (state.added - state.dissolved).toFixed(1), 'g'],
      ['흘린 양', state.lost.toFixed(1), 'g'], ['소금물 100 g 속 소금', percent.toFixed(1), 'g']];
  },
  output({ parts, state }) {
    return [solutionFill(state.water), ...pourMark(parts, 'scoop', state.left, 81 - state.water / 4), ...crystals(state.added - state.dissolved)];
  },
};
function vesselForFloat(parts) {
  return ['weak', 'strong'].find(id => Math.abs(parts[id].x - parts.float.x) <= 11);
}
const densityLab = {
  note: '빨대 비중계가 물에서 50 mm 잠긴다고 가정해요. 소금물의 밀도가 높으면 같은 무게를 떠받치는 데 필요한 깊이가 줄어요. 손을 놓고 읽으세요.',
  parts: [
    fixed('weak', '소금 4 g이 녹은 용액', 'container', 29, 58, '#85bedb', 30, 43),
    fixed('strong', '소금 18 g이 녹은 용액', 'container', 71, 58, '#78aac9', 30, 43),
    mobile('float', '빨대 비중계', 'probe', 51, 74, '#e8a953', { width: 4, height: 32 }),
  ],
  initialState: parts => ({ y: parts.float.y, v: 0 }),
  step({ parts, held, state, dt }) {
    const vessel = vesselForFloat(parts);
    if (held === 'float') return { y: parts.float.y, v: 0 };
    if (dt === 0) return state;
    if (!vessel) {
      const y = Math.min(74, state.y + state.v * dt + 1635 * dt * dt);
      return { y, v: y === 74 ? 0 : state.v + 3270 * dt };
    }
    const salt = vessel === 'weak' ? 4 : 18;
    const density = 1 + .75 * salt / (100 + salt);
    // 1 vertical unit = 3 mm. Buoyancy/weight = density * depth(mm)/50.
    const seconds = Math.min(dt, 4);
    const n = Math.ceil(seconds * 120), h = seconds / n;
    for (let i = 0; i < n; i++) {
      const depth = limit(state.y + 16 - 44.5, 0, 32) * 3;
      state.v += h * (3270 * (1 - density * depth / 50) - (depth ? 14 : 0) * state.v);
      state.y += h * state.v;
      if (state.y > 61) { state.y = 61; state.v = Math.min(0, state.v); }
    }
    return state;
  },
  pose({ state }) { return { float: { y: state.y } }; },
  ready({ parts, held, state }) { return !!vesselForFloat(parts) && !held && Math.abs(state.v) < .05 && state.y > 29; },
  read({ parts, held, state }) {
    const vessel = vesselForFloat(parts);
    const depth = limit(state.y + 16 - 44.5, 0, 32) * 3;
    return [['비중계 위치', vessel ? parts[vessel].label : '비커 밖'],
      ['비중계 상태', held ? '잡고 있음' : Math.abs(state.v) > .05 ? '움직임' : '정지'],
      ['잠긴 길이', vessel ? depth.toFixed(1) : 0, 'mm']];
  },
  output() {
    return [shape('liquid', 29, 61, '#81c3e6', 27, 33, { opacity: .55 }),
      shape('liquid', 71, 61, '#8aafdc', 27, 33, { opacity: .55 })];
  },
};

const solutions = courseUnit({
  key: 'solutions', title: '용해와 용액', storyTitle: '축제 음료 연구소',
  opening: '축제 음료 연구소에서 설탕과 소금의 기록이 섞였어. 무엇이 얼마나 녹는지 재보고 같은 맛을 만드는 계량표를 되찾자.',
  ending: '물의 양, 물질의 종류, 온도에 맞는 계량 기록을 되찾았어. 축제에서 같은 맛을 다시 만들 수 있어.',
  quests: [
    {
      id: 'dissolve', title: '보이지 않는 설탕의 질량', mission: '저울 위 비커에 설탕 컵을 38° 넘게 기울여 부어. 알갱이가 남았을 때와 물속에서 저어 다 녹인 뒤의 질량을 비교해.',
      concept: '용해와 질량 보존', guide: '설탕 알갱이가 눈에 보이지 않아도 물에 고르게 섞여 있다. 용해될 때 들어간 물질을 흘리거나 증발시키지 않으면 전체 질량이 유지된다.',
      question: ['물 100 g에 설탕 24 g을 모두 녹여도 용액의 전체 질량은?', ['124 g', '100 g', '24 g'], 0],
      transfer: ['따뜻한 차에 설탕을 넣어 더 이상 보이지 않아. 설탕은 어디에 있을까?', ['모두 공중으로 사라졌다', '차에 고르게 녹아 있다', '컵 자체에만 붙어 있다'], 1],
      remedy: ['설탕 알갱이가 보이지 않는 것과 설탕이 사라지는 것은 어떻게 다를까?', ['두 가지가 모두 물의 질량을 없앤다', '둘이 언제나 같은 뜻이다', '설탕이 녹아도 그 물질은 물속에 남는다'], 2],
      recheck: ['물 70 g에 소금 10 g을 흘리지 않고 녹였어. 전체 질량은?', ['60 g', '70 g', '80 g'], 2],
      lab: stirringLab,
    },
    {
      id: 'solute-type', title: '소금과 설탕이 녹는 양', mission: '같은 양과 온도의 물을 담은 두 비커에 소금과 설탕을 같은 양씩 따로 붓고, 각각 저어 남은 알갱이를 비교해.',
      concept: '용질의 종류와 용해되는 양', guide: '같은 양과 온도의 물에서도 녹을 수 있는 양은 용질의 종류에 따라 다르다. 각 컵을 따로 시험한다.',
      question: ['용질의 종류만 바꾸어 녹는 양을 비교할 때 어떤 조건을 같게 할까?', ['먼저 가라앉는 알갱이의 수', '남기려고 만든 소금의 양', '물의 양과 온도, 처음 넣는 용질 질량'], 2],
      transfer: ['같은 양과 온도의 물에 재료를 50 g씩 따로 넣어 충분히 기다렸더니 한쪽만 알갱이가 남았어. 가능한 까닭은?', ['물의 양이 반드시 달랐다', '두 재료가 같은 물에 녹을 수 있는 양이 달랐다', '녹은 재료의 전체 질량은 언제나 0이다'], 1],
      remedy: ['설탕 컵 옆에 소금 컵도 놓지 않고 하나씩 비커에 대는 까닭은?', ['종류에 따른 결과를 구별하려고', '두 재료를 섞을수록 온도가 반드시 일정해져서', '물의 양을 모르게 하려고'], 0],
      recheck: ['두 재료가 녹는 양을 공평하게 비교하려면?', ['한쪽 물만 끓인다', '한쪽은 물 없이 시험한다', '같은 온도의 물을 같은 양씩 쓴다'], 2],
      lab: typeLab,
    },
    {
      id: 'temperature', title: '가열판 위의 설탕 용액', mission: '물과 설탕의 양은 그대로 두고 가열판 설정을 바꿔. 두 수온에서 알갱이의 양이 더 이상 변하지 않을 때 남은 설탕을 비교해.',
      concept: '물의 온도에 따른 용해량 차이', guide: '설탕은 일정 범위에서 물의 온도가 높을 때 더 많이 녹는다. 충분히 기다린 뒤 남은 설탕을 비교한다.',
      question: ['물의 양과 넣은 설탕이 같을 때 무엇을 비교했지?', ['온도와 녹아 있는 설탕의 양', '물통 이름과 색', '유리 비커와 뚜껑의 무게만'], 0],
      transfer: ['물의 양이 같은 두 컵에서 온도만 달라. 넣은 양이 충분할 때 설탕은 보통 어느 쪽에서 더 많이 녹을까?', ['온도가 더 낮은 쪽', '온도가 더 높은 쪽', '물의 온도를 알아도 언제나 두 컵에서 같은 양만 녹는다'], 1],
      remedy: ['가열 전과 후에 녹은 양을 비교하기 위해 고정하는 것은?', ['가열 전과 후의 온도', '녹아서 남는 알갱이의 양', '물의 양과 처음에 넣은 설탕의 양'], 2],
      recheck: ['가열한 설탕 용액을 식혔더니 알갱이가 생겼어. 가능한 까닭은?', ['식은 물에서 녹을 수 있는 설탕 양이 줄었다', '설탕이 빛으로 바뀌었다', '설탕 알갱이가 비커 밖에서 새로 들어왔다'], 0],
      lab: temperatureLab,
    },
    {
      id: 'concentration', title: '소금물의 진하기 맞추기', mission: '비커 위에서 컵을 38° 넘게 기울여 소금을 부어. 소금이 다 녹고 첫 기록이 뜨면 물만 더해 진하기를 비교해.',
      concept: '용질과 용매의 양에 따른 용액의 진하기', guide: '같은 양의 물에 더 많은 양의 소금을 완전히 녹이면 더 진해진다. 소금 양을 그대로 두고 물만 더 넣으면 묽어진다.',
      question: ['같은 소금물에 물을 더 섞으면 어떻게 될까?', ['그대로이다', '묽어진다', '더 진해진다'], 1],
      transfer: ['같은 무게의 물이 들어 있는 두 컵에 소금을 모두 녹였어. 더 진한 쪽은?', ['소금을 더 적게 넣은 컵', '색이 더 어두운 컵', '소금을 더 많이 넣은 컵'], 2],
      remedy: ['물과 소금의 양을 동시에 두 배로 늘리면 진하기는?', ['같다', '항상 더 진해진다', '항상 묽어진다'], 0],
      recheck: ['설탕물의 진하기를 줄이고 싶은데 설탕을 걸러 낼 수 없어. 할 수 있는 일은?', ['설탕을 조금 더 녹인다', '같은 설탕물에 물을 넣어 섞는다', '물만 증발시킨다'], 1],
      lab: concentrationLab,
    },
    {
      id: 'compare', title: '빨대 비중계로 비교하기', mission: '아래쪽에 추를 넣은 빨대 비중계를 두 비커에 번갈아 띄워. 어느 쪽에서 덜 잠기는지 비교해.',
      concept: '같은 물질의 용액에서 진하기 비교하기', guide: '같은 온도에서 같은 빨대 비중계를 띄우면 더 진한 소금물에서 덜 잠긴다.',
      question: ['이 실험에서 빨대 비중계가 덜 잠긴 용액은?', ['묽은 소금물', '같은 소금으로 만든 두 용액이라 항상 똑같다', '진한 소금물'], 2],
      transfer: ['정해진 진하기의 소금물을 다시 만들 때 어떤 기록이 가장 도움이 될까?', ['물과 소금 각각의 질량', '담은 비커의 손잡이 색', '책상 위치와 이름'], 0],
      remedy: ['두 소금물의 진하기를 빨대 비중계로 비교할 때 어떤 조작이 공평할까?', ['한쪽에만 다른 비중계를 띄운다', '같은 비중계를 두 곳에 번갈아 띄운다', '물과 기름을 섞어 둔다'], 1],
      recheck: ['세 비커에 같은 빨대 비중계를 띄웠더니 잠긴 길이가 모두 달랐어. 가장 진한 소금물을 고르는 방법은?', ['잠긴 길이가 가장 긴 쪽을 찾는다', '아무 비커나 고른다', '잠긴 길이가 가장 짧은 쪽을 찾는다'], 2],
      lab: densityLab,
    },
  ],
});

function armState(parts, angle) {
  const flex = (parts.flex.x - 13) / 34;
  const extend = (parts.extend.x - 13) / 34;
  const degrees = angle ?? limit(100 - 80 * flex + 70 * extend, 28, 162);
  const radians = degrees * Math.PI / 180;
  return { degrees, flex, extend, handX: 59 - 20 * Math.cos(radians), handY: 53 + 40 * Math.sin(radians) };
}
const jointLab = {
  note: '양쪽 고무줄의 당김으로 움직이는 경첩 모형이에요. 뼈의 길이는 일정해요.',
  initialState: () => ({ angle: 100, v: 0 }),
  step({ parts, state, dt }) {
    // Critically damped torsional spring about the elbow.
    const target = armState(parts).degrees;
    const offset = state.angle - target;
    const k = state.v + 12 * offset, decay = Math.exp(-12 * dt);
    return { angle: target + (offset + k * dt) * decay, v: (state.v - 12 * k * dt) * decay };
  },
  parts: [
    fixed('elbow', '팔꿈치 관절', 'wheel', 59, 53, '#8c8273', 9, 9),
    mobile('flex', '굽히는 쪽 고무줄', 'probe', 13, 26, '#c66e60', { axis: 'x', bounds: [13, 47, 26, 26] }),
    mobile('extend', '펴는 쪽 고무줄', 'probe', 13, 76, '#b18757', { axis: 'x', bounds: [13, 47, 76, 76] }),
  ],
  read({ parts, state }) {
    const m = armState(parts, state.angle);
    return [['뼈가 이루는 각', m.degrees.toFixed(0), '°'],
      ['굽히는 쪽 당김', Math.round(m.flex * 100), '%'], ['펴는 쪽 당김', Math.round(m.extend * 100), '%']];
  },
  output({ parts, state }) {
    const m = armState(parts, state.angle);
    return [beam(31, 53, 59, 53, '#eee9dd'), beam(59, 53, m.handX, m.handY, '#eee9dd'),
      beam(34, 45, (m.handX + 59) / 2, (m.handY + 45) / 2, '#d87568'),
      beam(34, 60, (m.handX + 59) / 2, (m.handY + 66) / 2, '#d6a97d'),
      shape('ball', m.handX, m.handY, '#e9decd', 6, 6)];
  },
};
const digestiveStops = [
  { x: 22, y: 29, name: '입', color: '#dc9385', detail: '음식을 씹어 잘게 만들고 침과 섞어요' },
  { x: 49, y: 48, name: '위', color: '#d08b77', detail: '음식이 소화액과 섞여요' },
  { x: 76, y: 74, name: '작은창자', color: '#bd8cb3', detail: '소화된 영양소 대부분을 흡수해요' },
  { x: 47, y: 80, name: '큰창자', color: '#d7a18e', detail: '남은 내용물에서 물을 일부 흡수해요' },
];
const digestionLab = {
  note: '기관의 위치와 기능을 찾아보는 구조 모형이에요. 음식의 이동 시간은 표현하지 않아요.',
  parts: [
    ...digestiveStops.map((stop, i) => fixed('organ' + i, stop.name, 'container', stop.x, stop.y, stop.color, 15, 20)),
    mobile('food', '음식 모형', 'ball', 12, 55, '#edc66e'),
  ],
  read({ parts }) {
    const stop = digestiveStops.find(({ x, y }) => near(parts.food, x, y, 13));
    return [['음식이 놓인 곳', stop?.name ?? '기관을 따라 음식 모형을 옮겨요'],
      ['이곳에서', stop?.detail ?? '—']];
  },
  output({ parts }) {
    const stop = digestiveStops.findIndex(({ x, y }) => near(parts.food, x, y, 13));
    const tract = digestiveStops.slice(1).map(({ x, y }, index) => {
      const upstream = digestiveStops[index];
      return beam(upstream.x, upstream.y, x, y, '#ad696c');
    });
    return [...tract,
      ...(stop < 0 ? [] : Array.from({ length: stop * 3 + 1 }, (_, i) =>
        shape('ball', parts.food.x - 9 + i % 4 * 4, parts.food.y + 4 + Math.floor(i / 4) * 3,
          stop === 2 ? '#dfb146' : '#ecbc69', Math.max(2, 4 - stop), Math.max(2, 4 - stop))))];
  },
};
const lungsLab = {
  note: '고무막을 잡아당기면 공기가 관을 통과해 풍선이 커져요. 공기가 통과할 때 저항이 생기는 모형이에요.',
  initialState: () => ({ volume: 1.56 }),
  step({ parts, state, dt }) {
    return { volume: approach(state.volume, 1 + (parts.membrane.y - 63) / 25, dt, .35) };
  },
  parts: [
    fixed('bell', '투명 가슴통 모형', 'container', 51, 51, '#9ac9d9', 54, 67),
    mobile('membrane', '고무막 손잡이', 'probe', 51, 77, '#ab6b79', { axis: 'y', bounds: [51, 51, 63, 91] }),
  ],
  read({ parts, state }) {
    const travel = parts.membrane.y - 63;
    return [['고무막 위치', travel.toFixed(0), '모형 눈금'], ['풍선의 부피', state.volume.toFixed(2), '배']];
  },
  output({ parts, state }) {
    const y = parts.membrane.y;
    const size = 14 * Math.cbrt(state.volume);
    return [beam(51, 15, 51, 32, '#67a5b4'), beam(51, 31, 39, 43, '#67a5b4'), beam(51, 31, 63, 43, '#67a5b4'),
      shape('ball', 38, 51, '#dc9ea3', size, size * 1.4), shape('ball', 64, 51, '#dc9ea3', size, size * 1.4),
      beam(28, 68, 51, y, '#ac677e'), beam(51, y, 74, 68, '#ac677e')];
  },
};
const cycle = [[47, 50], [30, 22], [55, 24], [47, 50], [68, 78], [27, 78], [47, 50]];
const heartRate = (lever) => 65 + Math.round((lever.x - 12) * 1.15);
const pumpLab = {
  startOnOpen: true,
  note: '운동 강도를 설정하면 모형의 박동과 호흡이 서서히 변해요. 수치는 예시이며 핏방울은 경로를 보여 주는 표시예요.',
  timeScales: [1, 10],
  initialState: () => ({ rate: 65, breath: 13, beats: 0 }),
  step({ parts, state, dt }) {
    const target = heartRate(parts.lever);
    const tau = target > state.rate ? 22 : 45;
    const rate = approach(state.rate, target, dt, tau);
    const beats = state.beats + (target * dt + tau * (state.rate - rate)) / 60;
    return { rate, beats, breath: approach(state.breath, target / 5, dt, 18) };
  },
  parts: [
    { ...fixed('heart', '심장 펌프', 'ball', 47, 50, '#d77d83', 19, 16), depth: -25 },
    fixed('lungs', '폐', 'container', 42, 24, '#a8c8d8', 23, 17),
    fixed('body', '온몸', 'block', 49, 78, '#c0a77b', 28, 13),
    mobile('lever', '운동 부하 손잡이', 'wheel', 12, 59, '#ba8a5e', { axis: 'x', bounds: [12, 72, 59, 59] }),
  ],
  read({ parts, state }) {
    return [['운동 부하', Math.round((parts.lever.x - 12) * 100 / 60), '%'],
      ['모형 심장 박동', Math.round(state.rate), '회/분'], ['모형 호흡 횟수', Math.round(state.breath), '회/분'],
      ['혈액의 길', '심장 → 폐 → 심장 → 온몸 → 심장']];
  },
  output({ state }) {
    const path = cycle.slice(1).map(([x, y], i) =>
      beam(...cycle[i], x, y, [1, 2, 3, 4].includes(i) ? '#c35e62' : '#477da5'));
    const phase = (state.beats / 10) % (cycle.length - 1);
    const segment = Math.floor(phase);
    const [x, y] = cycle[segment], [nextX, nextY] = cycle[segment + 1];
    const pulse = Math.exp(-7 * (state.beats % 1));
    return [...path, shape('ball', 47, 50, '#ca4965', 10 + 3 * pulse, 11 + 4 * pulse, { depth: 4 }), shape('ball', x + (nextX - x) * (phase % 1), y + (nextY - y) * (phase % 1), '#ef6e70', 4, 8, { depth: 32 })];
  },
};
const renalLab = {
  note: '콩팥, 혈액, 방광 사이의 경로를 탐색하는 구조 모형이에요.',
  parts: [
    fixed('kidney', '콩팥 속 여과 자리', 'container', 45, 46, '#bd8a76', 32, 35),
    fixed('blood', '혈액으로 이어진 길', 'layer', 76, 26, '#d4858a', 22, 9),
    fixed('bladder', '방광', 'container', 76, 73, '#cba675', 20, 16),
    mobile('probe', '흐름을 읽는 탐침', 'probe', 21, 43, '#8c6b5d'),
  ],
  read({ parts }) {
    const { probe } = parts;
    const observed = near(probe, 45, 46, 17) ? '콩팥에서 혈액의 일부 물질이 걸러져요'
      : near(probe, 76, 26, 15) ? '필요한 물과 물질 일부는 다시 혈액으로 돌아가요'
        : near(probe, 76, 73, 15) ? '오줌이 방광에 모여요' : '탐침으로 길을 살펴요';
    return [['여과 모형', observed]];
  },
  output({ parts }) {
    const { probe } = parts;
    return [beam(18, 23, 45, 46, '#d76d71'), beam(45, 46, 76, 26, '#d76d71'), beam(45, 46, 76, 73, '#cdae63'),
      ...(near(probe, 45, 46, 17) ? [
        shape('ball', 46, 39, '#cd5359', 8, 8),
        shape('ball', 50, 49, '#e1ba60', 4, 4),
        shape('ball', 44, 53, '#e1ba60', 4, 4),
      ] : [])];
  },
};
const body = courseUnit({
  key: 'human-body', title: '우리 몸의 구조와 기능', storyTitle: '건강한 몸을 잇는 탐험 지도',
  opening: '운동회 준비팀에서 몸의 각 기관이 하는 일을 알려 주는 전시를 열기로 했어. 여러 모형을 조작해서 기관의 연결 지도를 완성하자.',
  ending: '팔이 움직이고 숨을 쉴 때 어떤 일이 일어나고 몸속에서 물질이 어디로 가는지 설명할 수 있어.',
  quests: [
    {
      id: 'muscles', title: '두 근육과 팔꿈치', mission: '같은 자세에서 두 고무줄 고리를 각각 같은 거리만큼 당겨 팔꿈치 안쪽 각도를 비교해.',
      concept: '뼈와 근육, 관절의 움직임', guide: '관절에서 뼈가 움직인다. 한쪽 근육이 짧아지며 뼈를 당기고 다른 쪽은 그에 맞춰 길어질 수 있다.',
      question: ['줄이 팽팽해진 뒤 두 근육이 팔을 움직인 방향은? 각도 기록을 보고 설명해 봐.', ['한쪽은 굽히고 다른 쪽은 폈다', '양쪽 모두 굽혔다', '양쪽 모두 폈다'], 0],
      transfer: ['팔꿈치에서 굽히는 근육과 펴는 근육을 비교하면?', ['두 근육은 서로 다른 방향으로 움직일 때 주로 힘을 낸다', '근육은 뼈를 밀기만 한다', '항상 몸 어느 곳에서도 움직임이 같다'], 0],
      remedy: ['모형에서 뼈가 맞물려 움직이는 자리는?', ['근육을 감싼 피부', '관절', '손잡이 전체'], 1],
      recheck: ['동일한 관절에서 반대편 근육 모형을 당겼어. 할 수 있는 예상은?', ['뼈가 사라진다', '항상 아무것도 변하지 않는다', '관절이 반대 방향으로 움직인다'], 2],
      lab: jointLab,
    },
    {
      id: 'digestion', title: '잘게 씹으면 무엇이 달라질까?', mission: '같은 양의 물을 부어 천을 통과한 과자 가루의 양을 비교해. 인체 모형에서는 씹기와 흡수를 살펴봐.',
      concept: '소화 기관의 구조와 기능', guide: '음식은 입에서 잘게 부서지고 침과 섞인 뒤 식도를 지나 위로 간다. 잘게 부수면 소화액이 닿는 면이 넓어진다. 녹말이 포도당으로 분해되는 소화와 영양소 흡수가 작은창자에서도 일어난다. 큰창자는 남은 내용물에서 물을 일부 흡수한다.',
      question: ['천을 통과한 가루는 포도당과 달라. 인체 모형에서 잘게 씹으면 녹말이 더 빨리 분해되는 까닭은?', ['처음 녹말의 양이 늘었다', '소화액이 닿는 면이 넓어져 더 빨리 분해됐다', '녹말 덩어리가 그대로 혈액에 들어갔다'], 1],
      transfer: ['작게 잘 씹고 삼킨 음식은 어디를 지나 위에 닿을까?', ['식도', '기관', '콩팥'], 0],
      remedy: ['여러 소화 기관을 거쳐 음식이 소화되는 일은 몸에 어떤 도움을 줄까?', ['공기를 소화할 수 있게 한다', '심장이 쉬게 한다', '음식에 있던 영양소를 흡수할 수 있게 한다'], 2],
      recheck: ['음식 모형이 입, 위, 작은창자를 차례로 지날 때 처음 일어나는 일은?', ['미처 씹지 않은 음식이 곧바로 흡수된다', '이로 음식이 잘게 부서지고 침과 섞인다', '위에서 바로 온몸으로 이동한다'], 1],
      lab: digestionLab,
    },
    {
      id: 'breathing', title: '고무막과 풍선 호흡 모형', mission: '통의 옆구멍을 막거나 열고 고무막을 같은 거리만큼 당겨 압력과 풍선 크기를 비교해.',
      concept: '호흡 운동과 공기의 드나듦', guide: '옆구멍을 막고 막을 내리면 풍선 바깥의 압력이 낮아져 풍선이 늘어난다. 풍선 속 공기압이 바깥 공기압보다 낮아지면 관으로 공기가 들어온다. 실제 폐에서는 혈액과 공기 사이에 산소와 이산화 탄소가 오간다.',
      question: ['막을 똑같이 당겼을 때 어느 쪽 풍선이 더 커졌을까? 압력 차로 설명해 봐.', ['옆구멍을 막은 쪽', '옆구멍을 연 쪽', '차이가 없다'], 0],
      transfer: ['옆구멍을 막은 채 고무막을 다시 위로 올리면 풍선에서 어떤 일이 일어날까?', ['풍선에 공기가 더 들어온다', '풍선의 공기가 빠져 풍선이 작아진다', '공기가 어느 곳으로도 움직이지 않는다'], 1],
      remedy: ['이 모형에서 허파 역할을 하는 물체는?', ['유리 받침대', '고무막 손잡이', '안쪽의 두 풍선'], 2],
      recheck: ['가슴 안 공간이 커질 때 숨이 들어오는 모습을 확인하려면 무엇을 볼까?', ['풍선이 커지는지 본다', '비커 바닥의 눈금만 센다', '고무막의 색만 기록한다'], 0],
      lab: lungsLab,
    },
    {
      id: 'circulation', title: '한쪽으로 흐르게 하는 판막', mission: '출구 판막이 작동할 때와 열어 둘 때 펌프를 한 번씩 끝까지 눌러 돌아온 물의 양을 비교해.',
      concept: '판막과 혈액 순환', guide: '심장이 수축하면 혈액을 내보내고 판막은 혈액이 거꾸로 흐르는 것을 막는다. 혈액은 오른심장에서 폐로, 폐에서 왼심장으로, 왼심장에서 온몸으로 갔다가 오른심장으로 돌아온다.',
      question: ['출구 판막이 작동할 때 받는 통에 물이 더 많이 남은 까닭은? 돌아온 양을 비교해 봐.', ['처음부터 물이 많았다', '물의 양이 저절로 늘었다', '판막이 물의 역류를 막았다'], 2],
      transfer: ['온몸을 돌고 오른심장에 돌아온 혈액이 다음에 가는 곳은?', ['폐', '왼심장으로 곧장', '방광 안'], 0],
      remedy: ['심장의 역할은 무엇인가?', ['공기를 직접 마신다', '근육처럼 수축하여 혈액을 보낸다', '음식을 소화하기만 한다'], 1],
      recheck: ['숨 쉬어 얻은 산소가 다리 근육까지 가는 까닭은?', ['몸 어디나 공기만 직접 이동한다', '기관 사이의 연결은 없다', '혈액이 산소를 나르고 심장이 혈액을 보낸다'], 2],
      lab: pumpLab,
    },
    {
      id: 'excretion', title: '콩팥에서 갈라지는 두 길', mission: '체로 거른 뒤 혈액으로 되돌리는 물의 양을 바꿔 오줌 컵에 남는 양을 비교해. 인체 모형에서는 걸러진 물이 어디로 가는지 살펴봐.',
      concept: '콩팥과 오줌관, 방광의 역할', guide: '콩팥에서 걸러진 물과 영양소 중 필요한 만큼은 다시 혈액으로 흡수된다. 노폐물과 남는 물은 오줌이 된다. 두 콩팥에서 나온 오줌은 각각 다른 오줌관을 지나 같은 방광에 모인다.',
      question: ['같은 양의 물이 콩팥에서 걸러졌어. 이 중 혈액으로 돌아가는 물이 많아지면 오줌으로 나가는 물은?', ['줄어든다', '늘어난다', '그대로다'], 0],
      transfer: ['콩팥에서 만들어진 오줌을 몸 밖으로 내보내기 전 모아 두는 곳은?', ['심장', '식도', '방광'], 2],
      remedy: ['콩팥이 거른 물과 물질 중 몸에 필요한 일부는 어떻게 될까?', ['항상 모두 몸 밖으로 버려진다', '혈액으로 돌아갈 수 있다', '공기로 바뀐다'], 1],
      recheck: ['배설 기관과 순환 기관이 관련되어 있다는 근거는?', ['콩팥이 거르는 물질이 혈액을 따라 콩팥에 오기 때문이다', '방광에서 혈액이 처음 생기기 때문이다', '심장이 소화액을 만들기 때문이다'], 0],
      lab: renalLab,
    },
  ],
});

export const grade5First = [geology, optics, solutions, body];
