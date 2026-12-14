import { upperUnit } from './upperGrade.js';
import { day, year, siderealDay, sliderCycle, orbitCycle, solarDiagram } from '../physics/grade6Models.js';
import { brakingLab, cartLab, compareLab } from '../physics/grade6Motion.js';

const course = {
  grade: 6,
  term: 1,
  source: { file: '천재교육 초등 과학 6-1 평가문제집(정용재 외), 2022 개정', pages: '공개 목차 기준' },
};

const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const near = (a, b, radius = 12) => distance(a, b) <= radius;
const part = (id, label, kind, x, y, color, options = {}) => ({ id, label, kind, x, y, color, ...options });
const fixed = (id, label, kind, x, y, color, options) => part(id, label, kind, x, y, color, { ...options, fixed: true });
const sample = (id, label, x, y, color) => fixed(id, label, 'container', x, y, color, { width: 16 });
const visual = (kind, x, y, color, options) => ({ kind, x, y, color, ...options });
const liquid = (x, y, color, width = 13, height = 5) => visual('liquid', x, y, color, { width, height, depth: 6 });
const ball = (x, y, color, width = 5, options) => visual('ball', x, y, color, { width, height: width * 2, ...options });
const line = (x, y, toX, toY, color, height = 1) => visual('beam', x, y, color, { to: [toX, toY], height });
const focus = (parts, instrument, targets, radius) =>
  targets.find((specimen) => near(parts[instrument], parts[specimen.id], radius));
const reading = (label, value, unit) => [label, value, unit];
function scopeTarget(parts, specimens) {
  const present = specimens.filter(s => near(parts[s.id], parts.stage, 6));
  return present.length === 1 ? present[0] : null;
}
function magnifySlide(item, slide, stage, x, y) {
  const rotation = slide.rotation ?? 0;
  const angle = rotation * Math.PI / 180;
  const dx = item.x-x, dy = (item.y-y)/2;
  return { ...item, rotation, x: x + slide.x-stage.x + dx*Math.cos(angle)-dy*Math.sin(angle),
    y: y + slide.y-stage.y + 2*(dx*Math.sin(angle)+dy*Math.cos(angle)) };
}
const matched = (specimen, label, value, unit) => [reading('대상', specimen?.label ?? '기구를 표본에 가까이 놓으세요'), reading(label, specimen ? value : '—', unit)];

const indicatorColor = (pH) => pH < 6 ? '#efcb37' : pH < 8 ? '#559766' : '#2b8cc9';
const solutionType = (pH) => pH < 6 ? '산성' : pH < 8 ? '물과 비슷한 색' : '염기성';
const indicatorSamples = [
  { id: 'vinegar', label: '식초', pH: 3.1, x: 20 },
  { id: 'water', label: '물', pH: 7, x: 50 },
  { id: 'baking', label: '베이킹소다 물', pH: 8.4, x: 80 },
];

const acids = upperUnit({
  ...course, key: 'acids', title: '산과 염기',
  storyTitle: '호숫가 연구소의 퇴색한 표본표',
  opening: '연구소의 용액 이름표가 젖었어요. 지시약으로 표본을 구별하고, 호수의 산성화 조사에 쓸 증거를 모아요.',
  ending: '용액을 구별하는 기준을 세우고, 어떤 변화가 호숫가 생물에 영향을 주는지 설명했어요.',
  quests: [
    {
      id: 'indicator', title: '지시약으로 세 용액 구별하기',
      mission: 'BTB 지시약을 든 스포이트 끝을 물, 식초, 베이킹소다 물 위에 차례로 놓고 색을 비교하세요.',
      concept: '같은 지시약의 색 변화를 비교하면 용액의 산성과 염기성을 구별할 수 있다.',
      guide: 'BTB 용액은 산성에서 노란색, 이 실험의 물에서는 초록색, 염기성에서는 파란색 계열을 띤다. 지시약과 조건이 같아야 비교하기 쉽다.',
      question: ['BTB가 파란색으로 변한 컵에는 어떤 성질의 용액이 들어 있나요?', ['산성', '염기성', '지시약으로 구별할 수 없음'], 1],
      transfer: ['투명한 미지의 용액에 같은 BTB를 넣었더니 초록색이 되었어요. 어떤 추론이 알맞나요?', ['이 실험에서 물에 넣었을 때와 색이 비슷하다', '반드시 식초다', '반드시 주방 세제다'], 0],
      remedy: ['색을 공정하게 비교하려면 무엇을 같게 맞추나요?', ['컵에 든 용액의 종류', '관찰한 색', '사용하는 지시약의 종류'], 2],
      recheck: ['새 표본에 BTB를 넣었더니 노란색으로 바뀌었어요. 어떤 증거를 얻었나요?', ['산성 용액이다', '염기성 용액이다', '무조건 증류수다'], 0],
      lab: {
        note: '컵 가운데에 스포이트를 대면 한 방울을 넣어요. 섞이는 시간은 용액의 흐름에 따라 달라요.',
        initialState: () => ({ colors: {}, last: null }),
        step({ parts, dt, state }) {
          const contact = focus(parts, 'dropper', indicatorSamples, 8);
          if (contact) {
            state.last = contact.id;
            state.colors[contact.id] ??= 0;
          }
          for (const id of Object.keys(state.colors)) state.colors[id] = 1-(1-state.colors[id])*Math.exp(-dt/.7);
          return state;
        },
        parts: [
          ...indicatorSamples.map(({ id, label, x }) => sample(id, label, x, 57, '#b2deeb')),
          part('dropper', 'BTB 스포이트', 'probe', 50, 19, '#786398'),
        ],
        ready: ({ state }) => (state?.colors[state.last] ?? 0) >= .8,
        read({ parts, state }) {
          const s = state ? indicatorSamples.find(p => p.id === state.last) : focus(parts, 'dropper', indicatorSamples, 8);
          if (state && s && state.colors[s.id] < .8) return matched(s, '지시약 색', '퍼지는 중');
          return [...matched(s, '지시약 색', s && (s.pH < 6 ? '노란색' : s.pH < 8 ? '초록색' : '파란색')), reading('분류', s ? solutionType(s.pH) : '—')];
        },
        output({ state }) {
          return indicatorSamples.filter(p => state?.colors[p.id]).map(p =>
            liquid(p.x, 57, indicatorColor(p.pH), 13 * Math.sqrt(state.colors[p.id])));
        },
      },
    },
    {
      id: 'carbonate', title: '탄산칼슘 조각의 반응 비교',
      mission: '같은 크기의 탄산칼슘 조각을 식초와 물에 하나씩 넣어 기포와 남은 양을 비교하세요.',
      concept: '탄산칼슘은 산성 용액과 반응할 때 이산화탄소 기체를 발생시킬 수 있다.',
      guide: '이 실험에서는 탄산칼슘과 산성 용액의 반응을 비교한다. 염기성 용액이 단백질과 반응하는 예도 있다. 예를 들어 묽은 수산화 나트륨 용액에서 삶은 달걀흰자의 표면은 점차 물러진다.',
      question: ['식초 컵에 같은 조각을 넣자 기포가 계속 올라왔어요. 이 기포의 기체는 무엇인가요?', ['수증기', '산소', '이산화탄소'], 2],
      transfer: ['같은 재료로 만든 분필 가루와 큰 조각을 같은 식초에 각각 넣어요. 가루는 어떤 차이를 보일까요?', ['닿는 면이 넓어 처음에 더 빨리 반응할 수 있다', '절대로 기포가 생기지 않는다', '조각이 없는 컵에서만 반응한다'], 0],
      remedy: ['어느 용액에서 기포가 생기는지 비교하려면 무엇을 같게 하나요?', ['용액 종류', '탄산칼슘 조각의 크기', '이미 관찰한 기포 개수'], 1],
      recheck: ['같은 탄산칼슘 조각이 식초에서는 기포를 내고 물에서는 거의 기포를 내지 않았어요. 어떤 조건이 달랐나요?', ['용액', '조각의 질량', '컵의 재질'], 0],
      lab: {
        note: '조각이 표면부터 3분에 걸쳐 고르게 녹는다고 가정해요. 실제 속도는 크기와 산의 농도 등에 따라 달라요.',
        initialState: () => ({ radius: 1 }),
        pose: ({ state }) => ({ chalk: { width: 8*state.radius, height: 12*state.radius, opacity: state.radius ? 1 : 0 } }),
        step({ parts, dt, state }) {
          if (near(parts.vinegar, parts.chalk, 8)) state.radius = Math.max(0, state.radius - dt/180);
          return state;
        },
        parts: [
          ...indicatorSamples.map(({ id, label, x }) => sample(id, label, x, 59, '#aad9e4')),
          part('chalk', '탄산칼슘 조각', 'block', 50, 22, '#e6dfc9', { width: 8 }),
        ],
        ready: ({ parts, time }) => time > .2 && Boolean(focus(parts, 'chalk', indicatorSamples, 8)),
        read({ parts, state }) {
          const s = focus(parts, 'chalk', indicatorSamples, 8);
          const r = state?.radius ?? 1;
          return [...matched(s, '기포', r === 0 ? '조각을 다 썼어요' : s?.id === 'vinegar' ? '이산화탄소 발생' : '눈에 띄는 기포 없음'),
            reading('남은 양', (100*r**3).toFixed(2), '%')];
        },
        output({ parts, time, state }) {
          const s = focus(parts, 'chalk', indicatorSamples, 8);
          if (s?.id !== 'vinegar' || state?.radius === 0) return [];
          return Array.from({ length: Math.ceil(8 * (state?.radius ?? 1)**2) }, (_, i) => ball(parts.vinegar.x - 5 + (i * 3) % 11, 60 - ((time * 10 + i * 3) % 22), '#d7f3f8', 2.2));
        },
      },
    },
    {
      id: 'mixing', title: '두 용액을 섞어 BTB 색 비교하기',
      mission: '좌우 피스톤을 아래로 밀어 같은 농도의 산성·염기성 모형 용액을 가운데 컵으로 보내세요. 한쪽 양만 바꾸고 BTB 색을 비교해요.',
      concept: '산성 용액과 염기성 용액을 섞으면 섞는 양에 따라 용액의 성질이 달라진다.',
      guide: '이 모형에서는 노란색을 띠는 산성 용액에 염기성 용액을 조금씩 넣으면 초록색을 거쳐 파란색으로 바뀐다. 색이 바뀔 때까지 넣는 양은 용액의 종류와 진하기에 따라 다르다.',
      question: ['노란색을 띠던 용액에 염기성 용액을 조금씩 넣었더니 BTB 색이 바뀌었어요. 무엇을 알 수 있나요?', ['용액의 성질이 달라졌다', '지시약을 모두 썼다', '처음 용액의 양이 늘었다'], 0],
      transfer: ['진하기가 다른 두 용액을 섞을 때 성질 변화를 어떻게 살펴볼까요?', ['같은 양이면 늘 같은 색이라고 기록한다', '한쪽을 조금씩 더하며 지시약 색을 본다', '컵의 크기만 잰다'], 1],
      remedy: ['양을 늘렸을 때 영향을 보려면 어떤 비교가 좋나요?', ['산과 염기 양을 모두 한꺼번에 바꾼다', '용액과 지시약을 한꺼번에 바꾼다', '산의 양은 그대로 두고 염기의 양만 바꾼다'], 2],
      recheck: ['BTB가 파란색에서 노란색으로 바뀌었어요. 어떤 성질로 바뀌었나요?', ['성질이 변하지 않았다', '산성으로 바뀌었다', '염기성으로 더 강해졌다'], 1],
      lab: (() => {
        const volume = (piston) => Math.round((piston.y - 24) * 5) / 10;
        const mixture = ({ acid, base }, delivered) => {
          const acidMl = delivered?.acid ?? volume(acid);
          const baseMl = delivered?.base ?? volume(base);
          const state = Math.sign(baseMl - acidMl);
          return { acidMl, baseMl, colorBand: acidMl + baseMl ? 7 + state * 2 : null };
        };
        return {
          note: '0.1 mL 눈금의 모형이에요. 혼합이 빠르다고 가정해요. 이미 넣은 용액은 피스톤을 올려도 돌아오지 않아요.',
          initialState: () => ({ acid: 0, base: 0 }),
          step({ parts, state }) {
            for (const id of ['acid', 'base']) state[id] = Math.max(state[id], volume(parts[id]));
            return state;
          },
          parts: [
            fixed('acidTube', '산성 모형 주사기', 'container', 24, 47, '#e7aa51', { width: 10, height: 34 }),
            fixed('baseTube', '염기성 모형 주사기', 'container', 76, 47, '#679bc6', { width: 10, height: 34 }),
            sample('cup', '혼합 컵', 50, 71, '#b6dbe6'),
            part('acid', '산 피스톤', 'probe', 24, 24, '#b36d37', { axis: 'y', bounds: [24, 24, 24, 64] }),
            part('base', '염기 피스톤', 'probe', 76, 24, '#345e95', { axis: 'y', bounds: [76, 76, 24, 64] }),
          ],
          read({ parts, state }) {
            const { acidMl, baseMl, colorBand } = mixture(parts, state);
            return [reading('산성 용액', acidMl, 'mL'), reading('염기성 용액', baseMl, 'mL'), reading('BTB 색', colorBand === null ? '아직 비어 있어요' : colorBand < 7 ? '노란색' : colorBand > 7 ? '파란색' : '초록색')];
          },
          output({ parts, state }) {
            const { acidMl, baseMl, colorBand } = mixture(parts, state);
            if (colorBand === null) return [];
            return [
              line(24, 60, 47, 68, acidMl ? '#e9b842' : '#b4bbc3'),
              line(76, 60, 53, 68, baseMl ? '#478ebb' : '#b4bbc3'),
              liquid(50, 72, indicatorColor(colorBand), 13, 2 + (acidMl + baseMl) * .24),
            ];
          },
        };
      })(),
    },
    {
      id: 'daily-use', title: '청소 견본에 맞는 용액 찾기',
      mission: '가상 식초 도구와 알맞게 희석된 가상 주방 세제 도구를 물때 타일과 기름 타일에 각각 대어 변화를 비교하세요.',
      concept: '생활에서 쓰이는 용액은 산성과 염기성을 포함한 여러 성질에 따라 쓰임새가 달라진다.',
      guide: '산성인 식초는 탄산칼슘이 주성분인 물때에 반응한다. 기름때 제거에는 계면활성제를 포함한 주방용 세제 등이 쓰인다. 두 도구는 서로 다른 역할을 비교하는 가상 모형이다.',
      question: ['단단한 탄산칼슘 물때가 식초와 닿으면서 줄었어요. 어떤 성질을 이용했나요?', ['식초의 산성', '식초의 염기성', '물때의 색깔'], 0],
      transfer: ['가상 타일의 기름때를 떼어 내려고 해요. 이 장면에서 어떤 자료가 가장 도움이 되나요?', ['도구 손잡이의 색', '용액으로 닦은 전후의 기름때 넓이', '타일의 이름 글자 수'], 1],
      remedy: ['서로 다른 도구를 공정하게 비교하려면 무엇을 맞추나요?', ['확인할 오염의 종류와 닦는 시간', '두 결과에서 반드시 사라질 양', '도구의 색'], 0],
      recheck: ['같은 양의 같은 물때에서 식초를 댄 곳만 크게 줄었어요. 근거에 맞는 결론은?', ['색이 진한 타일은 닦이지 않는다', '남은 물때의 양은 항상 같다', '이 조건에서 식초가 물때를 줄이는 데 도움이 됐다'], 2],
      lab: (() => {
        const targets = [
          { id: 'scale', label: '탄산칼슘 물때', x: 24, color: '#edf0e3' },
          { id: 'grease', label: '기름때', x: 76, color: '#db9a43' },
        ];
        const remaining = (target, parts, time) => {
          const tool = target.id === 'scale' ? parts.vinegar : parts.soap;
          return near(parts[target.id], tool, 13) ? 100*Math.exp(-time/(target.id === 'scale' ? 90 : 30)) : 100;
        };
        return {
          note: '접촉 시간이 길수록 남은 때가 줄어드는 모형이에요. 재료나 문지르는 힘에 따라 실제 제거 속도는 달라져요.',
          initialState: () => ({ scale: 100, grease: 100 }),
          step({ state, parts, dt }) {
            for (const target of targets) state[target.id] *= remaining(target, parts, dt)/100;
            return state;
          },
          parts: [
            ...targets.map((item) => fixed(item.id, item.label, 'layer', item.x, 60, '#72898c', { width: 24, height: 18 })),
            part('vinegar', '식초 도구', 'probe', 26, 21, '#d19151'),
            part('soap', '주방용 세제 도구', 'probe', 74, 21, '#5590aa'),
          ],
          read({ parts, time, state }) {
            return targets.map((target) => reading(`남은 ${target.label}`, (state?.[target.id] ?? remaining(target, parts, time)).toFixed(1), '%'));
          },
          output({ parts, time, state }) {
            return targets.map((target) => visual('layer', target.x, 59, target.color, { width: 18 * (state?.[target.id] ?? remaining(target, parts, time)) / 100, height: 8 }));
          },
        };
      })(),
    },
    {
      id: 'acidification', title: '호수의 산성화와 생물에 미칠 영향',
      mission: '가상 산성 유입관을 호수 위에 놓고 pH 탐침을 두 호수에 번갈아 대어 보세요. 비교 호수는 유입관을 두지 않은 상태도 기록해요.',
      concept: '물이 산성화되면 생물이 사는 환경과 탄산칼슘이 주성분인 껍데기에 영향을 줄 수 있다.',
      guide: '처음에는 물이 고르게 섞이고 산성화를 늦추는 물질이 없다고 가정해요. 산성화가 생물에 미치는 영향은 노출 시간과 생물의 종류에 따라 달라요.',
      question: ['산성 물이 유입된 호수의 pH가 내려갔어요. 탄산칼슘 조각 실험도 생각해 보면 무엇을 예상할 수 있나요?', ['산성화가 탄산칼슘 껍데기에 영향을 줄 수 있다', '생물은 물의 성질에 관계없이 모두 똑같이 자란다', 'pH가 낮아졌으니 더 염기성이 되었다'], 0],
      transfer: ['다른 호수에서 유입 뒤 산성화 피해를 알리는 자료를 만들어요. 무슨 증거를 함께 넣으면 좋나요?', ['날씨와 호수 이름 글자 수', '물의 pH 변화와 같은 기간 생물 관찰 기록', '관찰하지 않은 생물의 사진만'], 1],
      remedy: ['유입의 영향을 알아보려면 어떤 비교가 알맞나요?', ['산성수가 들어오는 호수 두 개만 비교한다', '호숫가 돌의 색만 비교한다', '모형에서 유입관이 놓인 호수와 놓이지 않은 호수를 비교한다'], 2],
      recheck: ['산성 유입을 막은 비교 호수의 껍데기는 그대로였어요. 무엇을 함께 살피면 결론이 더 분명해지나요?', ['다른 호수의 껍데기와 pH가 같은 시간에 어떻게 변했는지', '탐침의 모델명만', '두 호수 그림의 크기만'], 0],
      lab: (() => {
        const lakes = [{ id: 'west', label: '서쪽 호수' }, { id: 'east', label: '동쪽 호수' }];
        const exposure = (parts, id) => near(parts[id], parts.inlet, 14);
        // Strong-acid excess in a well-mixed reservoir with equal inflow and drainage.
        const ph = (hours = 0) => {
          const excess = 2e-5 * -Math.expm1(-hours/24);
          return -Math.log10((excess + Math.hypot(excess, 2e-7))/2);
        };
        return {
          note: '처음 pH 7인 물이 하루에 호수 부피만큼 교체될 때를 가정해요. 유입 시간과 pH를 비교해요.',
          timeScales: [1,60,600,3600],
          initialState: () => ({ east: 0, west: 0 }),
          step({ parts, state, dt }) {
            for (const { id } of lakes) if (exposure(parts, id)) state[id] += dt/3600;
            return state;
          },
          parts: [
            fixed('west', '서쪽 호수', 'container', 24, 64, '#6fb5da', { width: 23 }),
            fixed('east', '동쪽 호수', 'container', 76, 64, '#6fb5da', { width: 23 }),
            part('inlet', '산성수 유입관', 'wire', 20, 24, '#ae7141', { width: 8 }),
            part('meter', 'pH 탐침', 'probe', 80, 20, '#565166'),
          ],
          ready: ({ parts }) => Boolean(focus(parts, 'meter', lakes, 15)),
          read({ parts, state }) {
            const inspected = focus(parts, 'meter', lakes, 15);
            const values = lakes.map(lake => reading(lake.label + ' 누적 유입', ((state?.[lake.id] ?? 0)*60).toFixed(2), '분'));
            return [...matched(inspected, '측정 pH', inspected && ph(state?.[inspected.id]).toFixed(3)), ...values];
          },
          output({ parts, state }) {
            return lakes.flatMap(({ id }) => {
              const lake = parts[id];
              const acidic = exposure(parts, id);
              return [
                liquid(lake.x, lake.y + 5, '#6caac0', 21),
                ...(acidic ? [line(parts.inlet.x, parts.inlet.y, lake.x + 3, lake.y + 3, '#d19e47')] : []),
              ];
            });
          },
        };
      })(),
    },
  ],
});


const motion = upperUnit({
  ...course, key: 'motion', title: '물체의 운동',
  storyTitle: '탐사차 시험로의 안전 지도',
  opening: '물자를 실은 탐사차가 새 시험로를 달려요. 위치와 시간을 기록하고, 차가 안전하게 멈출 수 있는 길을 마련해요.',
  ending: '거리와 시간을 함께 읽어 빠르기를 비교했어요. 이제 탐사차가 멈추는 데 필요한 공간도 설명할 수 있어요.',
  quests: [
    {
      id: 'position-time', title: '수레 위치의 시간 기록',
      mission: '수레를 원하는 위치에서 왼쪽이나 오른쪽으로 밀면서 놓아요. 놓을 때 손의 속도를 바꾸고 시간과 위치를 비교해요.',
      concept: '물체가 운동하면 기준점에 대한 위치가 시간에 따라 변한다.',
      guide: '위치는 같은 기준점에서 잰다. 평평한 길에서도 저항으로 조금 느려지고 끝에 부딪히면 방향이 바뀔 수 있다. 평균 속력에는 되돌아온 거리도 더한다.',
      question: ['비슷하게 생긴 두 물체 중 운동 중인 것을 어떻게 찾나요?', ['크기가 큰 것을 고른다', '같은 기준점에 대한 위치가 시간에 따라 변하는지 본다', '밝은 색을 고른다'], 1],
      transfer: ['정차한 버스와 출발한 버스를 비교해요. 어떤 관찰로 구별할 수 있나요?', ['문 크기', '의자 개수', '같은 전봇대를 기준으로 몇 초 뒤 위치를 비교한다'], 2],
      remedy: ['위치를 기록하는 데 필요한 정보는?', ['기준점과 그 점에서 잰 거리', '수레 제작 날짜', '수레의 이름'], 0],
      recheck: ['표지판에서 1 m, 3 m, 5 m 떨어진 곳에 같은 수레가 차례로 있었어요. 무엇을 알 수 있나요?', ['수레가 표지판에서 점점 멀어졌다', '수레가 계속 같은 곳에 있었다', '표지판이 쓰러져 있었다'], 0],
      lab: cartLab(),
    },
    {
      id: 'speed-gates', title: '두 광센서로 속력 재기',
      mission: '광센서를 궤도 위에 놓으세요. 바깥쪽에서 두 센서를 향해 수레를 밀면서 놓아 거리와 통과 시간을 재요.',
      concept: '속력은 이동 거리를 걸린 시간으로 나누어 구한다.',
      guide: '이상적인 수레는 센서 사이에서 등속으로 움직인다. 센서를 멀리 벌리면 거리가 길어지고 시간도 그만큼 길어진다.',
      question: ['수레가 두 센서 사이 6 m를 3초에 갔어요. 속력은 얼마인가요?', ['9 m/s', '18 m/s', '2 m/s'], 2],
      transfer: ['두 센서 사이를 2 m에서 4 m로 늘렸어요. 수레의 속력이 일정하면 센서 사이 시간은 어떻게 될까요?', ['두 배가 된다', '반으로 줄어든다', '항상 같다'], 0],
      remedy: ['속력을 구하려면 알맞은 짝은 무엇인가요?', ['두 센서 사이 이동 거리와 걸린 시간', '수레의 질량과 색', '센서 두 개의 높이'], 0],
      recheck: ['첫 센서를 지난 뒤 4초 동안 12 m를 갔어요. 수레의 속력은?', ['8 m/s', '3 m/s', '48 m/s'], 1],
      lab: cartLab(true),
    },
    {
      id: 'compare', title: '두 수레의 빠르기 판정',
      mission: 'A와 B의 속력을 정하고 출발판을 들어 올리세요. 같은 시간 동안 간 거리와 같은 거리를 가는 데 걸린 시간을 비교해요.',
      concept: '같은 거리에서는 걸린 시간이 짧을수록, 같은 시간에서는 이동 거리가 길수록 더 빠르다.',
      guide: '두 수레의 출발 위치와 출발 시각을 맞춘다. 같은 거리를 달렸을 때 걸린 시간이 짧은 수레가 평균 속력이 크다.',
      question: ['같은 거리 8 m에서 파란 수레는 2초, 주황 수레는 4초가 걸렸어요. 무엇이 더 빠른가요?', ['파란 수레', '주황 수레', '두 수레가 같은 빠르기다'], 0],
      transfer: ['움직인 시간이 두 물체 모두 5초였어요. 더 빠른 것을 어떻게 찾나요?', ['이동 거리가 짧은 물체를 찾는다', '이동 거리가 긴 물체를 찾는다', '먼저 멈춘 물체를 찾는다'], 1],
      remedy: ['두 이동 시간이 다를 때 이동 시간만 비교해도 되는 조건은?', ['차선이 서로 다른 색이다', '수레의 질량이 같다', '두 이동 거리가 같다'], 2],
      recheck: ['같은 시간에 A가 9 m, B가 6 m 움직였어요. 어떤 결과인가요?', ['A가 더 빠르다', 'B가 더 빠르다', '거리만으로 A와 B를 구별할 수 없다'], 0],
      lab: compareLab,
    },
    {
      id: 'braking', title: '멈춤 거리를 넓혀 안전선 세우기',
      mission: '경사로의 출발 받침 높이를 바꾸어 가상 시험차의 출발 빠르기를 바꿔요. 횡단선 표지를 옮기면서 시험차가 어디에서 멈추는지 비교하세요.',
      concept: '같은 조건에서 속력이 빠른 물체는 멈추는 데 더 긴 거리가 필요하다.',
      guide: '평지에서 마찰로 감속하는 모형이다. 감속도가 일정하고 같다면 속력이 2배일 때 제동 거리는 4배다. 이 실험에서는 바퀴가 노면에 닿는 상태도 영향을 준다. 실제 도로에서는 제동 전 반응 시간도 고려한다.',
      question: ['같은 제동 장치에서 두 시험차 중 속력이 큰 시험차에 필요한 것은?', ['짧은 제동 거리', '더 긴 제동 거리', '속력에 관계없는 거리'], 1],
      transfer: ['비가 와서 길이 미끄러워졌어요. 어떤 행동이 안전에 도움이 되나요?', ['속력을 줄이고 앞차와 거리를 더 둔다', '앞차에 더 바짝 붙는다', '같은 곳에서 멈추니 속력을 높인다'], 0],
      remedy: ['출발 속력의 영향만 비교하려면 무엇을 똑같이 맞춰야 하나요?', ['출발 속력', '정지한 위치', '노면과 제동 조건'], 2],
      recheck: ['같은 노면에서 낮은 속력으로 시험했더니 횡단선 전에 멈췄어요. 속력을 더 높이면 어떤 변화가 예상되나요?', ['횡단선 앞에 안전하게 멈출 여유가 더 커진다', '멈추는 위치가 더 멀어질 수 있다', '차의 운동은 제동의 영향을 받지 않는다'], 1],
      lab: brakingLab,
    },
  ],
});


const plants = upperUnit({
  ...course, key: 'plant-structures', title: '식물의 구조와 기능',
  storyTitle: '온실 표본관에 도착한 다섯 상자',
  opening: '식물 연구원이 뿌리부터 열매까지 표본을 보냈어요. 아주 작은 세포와 물이 지나가는 통로를 관찰해 표본관 안내판을 만드세요.',
  ending: '표본의 보이는 구조를 식물이 살아가는 데 필요한 일과 이어 설명했어요.',
  quests: [
    {
      id: 'cells', title: '표본과 초점 손잡이로 세포 찾기',
      mission: '양파 표피와 잎 표피 슬라이드를 현미경 재물대에 번갈아 올리고 초점과 배율을 조절해 두 표본을 관찰해요.',
      concept: '모든 생물은 세포로 이루어져 있으며, 얇게 준비한 조직 표본을 현미경으로 관찰할 수 있다.',
      guide: '세포의 모양은 여러 조직에서 다를 수 있다. 이 모형에서는 표본마다 선명하게 보이는 초점 위치가 다르다.',
      question: ['양파 표피를 자세히 보니 작은 칸들이 모여 있었어요. 이 작은 칸 하나에 해당하는 것은?', ['양파 한 개체', '하나의 세포', '광학 렌즈'], 1],
      transfer: ['잎 표피로 바꾸었더니 윤곽이 흐려요. 세포를 더 뚜렷하게 보려면?', ['초점 손잡이를 조금씩 조절한다', '슬라이드에서 글자만 읽는다', '표본을 거꾸로 던진다'], 0],
      remedy: ['현미경으로 세포를 관찰하는 데 필요한 것은?', ['표본을 올리지 않은 받침', '책상 위에 둔 맨눈', '얇은 표본이 놓인 슬라이드'], 2],
      recheck: ['양파 표피와 잎 표피의 작은 구조는 모양이 달라도 각각 같은 기본 단위가 모여 있어요. 그 기본 단위는?', ['뿌리털', '씨', '세포'], 2],
      lab: (() => {
        const specimens = [
          { id: 'onion', label: '양파 표피', target: 41 },
          { id: 'leaf', label: '잎 표피', target: 59 },
        ];
        const sampleInScope = (parts) => scopeTarget(parts, specimens);
        const clarity = (parts, specimen) => specimen ? clamp(1 - Math.abs(parts.knob.y + (parts.knob.rotation ?? 0) / 8 - specimen.target) / 19, .12, 1) : 0;
        return {
          parts: [
            fixed('stage', '현미경 받침', 'layer', 29, 58, '#52697e', { width: 22, height: 10 }),
            fixed('objective', '대물렌즈', 'lens', 29, 34, '#8aaac1', { width: 11 }),
            fixed('view', '접안 관찰창', 'lens', 75, 48, '#394d6b', { width: 27, height: 45 }),
            part('onion', '양파 표피 슬라이드', 'card', 14, 82, '#d6b2dc', { width: 12, rotatable: true }),
            part('leaf', '잎 표피 슬라이드', 'card', 40, 82, '#accda6', { width: 12, rotatable: true }),
            part('knob', '초점 손잡이', 'wheel', 48, 49, '#768a6d', { axis: 'y', rotatable: true, bounds: [48, 48, 28, 73] }),
          ],
          note: '슬라이드를 한 장씩 올려요. 초점 손잡이를 위아래로 밀거나 돌려 표본에 초점을 맞추세요.',
          ready: ({ parts }) => clarity(parts, sampleInScope(parts)) >= .78,
          read({ parts }) {
            const specimen = sampleInScope(parts);
            return matched(specimen, '관찰창', specimen && (clarity(parts, specimen) >= .78 ? '세포 윤곽이 선명해요' : '초점이 흐려요'));
          },
          output({ parts }) {
            const specimen = sampleInScope(parts);
            if (!specimen) return [];
            const opacity = clarity(parts, specimen);
            return Array.from({ length: 9 }, (_, i) => {
              const x = 66 + 9 * (i % 3);
              const y = 40 + 8 * Math.floor(i / 3);
              const leafSample = specimen.id === 'leaf';
              return [
                visual(leafSample ? 'lens' : 'layer', x, y, leafSample ? '#addd93' : '#dba9c9', { width: 8, height: 4, opacity, depth: 15 }),
                ball(x - 1, y, leafSample ? '#416d48' : '#904f7c', 2.1, { opacity, depth: 23 }),
              ];
            }).flat().map(item => magnifySlide(item, parts[specimen.id], parts.stage, 75, 48));
          },
        };
      })(),
    },
    {
      id: 'roots', title: '뿌리가 있는 표본의 물 흡수',
      mission: '뿌리가 드러난 표본과 뿌리 부분을 막은 비교 표본을 각각 물컵에 담그고 같은 시간이 지났을 때 물 높이를 비교하세요.',
      concept: '식물의 뿌리는 땅속에서 물을 흡수한다.',
      guide: '식물 크기, 시작 물 높이와 시간이 같도록 비교한다. 실험대에서는 뿌리로 물을 흡수하지 않아도 증발 등으로 물이 조금 줄 수 있다고 가정했다.',
      question: ['뿌리가 물에 담긴 모형에서 물 높이가 낮아졌어요. 무엇으로 설명하나요?', ['뿌리가 물을 흡수했다', '뿌리가 물을 만들었다', '컵이 물속에 뿌리를 내렸다'], 0],
      transfer: ['흙이 말라 가는 작은 화분의 뿌리에 물이 닿도록 하니 잎이 다시 팽팽해졌어요. 물이 처음 들어온 기관은?', ['꽃', '열매', '뿌리'], 2],
      remedy: ['뿌리의 역할만 확인하려면 어떤 것을 같게 두나요?', ['뿌리가 물과 닿는지 여부', '물의 처음 높이와 관찰 시간', '관찰이 끝난 뒤 물 높이'], 1],
      recheck: ['뿌리를 담그지 않은 모형은 같은 시간 뒤 물 높이 변화가 거의 없었어요. 이 비교를 한 이유는?', ['뿌리와 물의 접촉이 영향을 주는지 보기 위해', '컵 크기를 재기 위해', '다른 색 뿌리를 그리기 위해'], 0],
      lab: (() => {
        const cupFor = (parts, id) => [parts.a, parts.b].find(cup =>
          Math.abs(parts[id].x - cup.x) <= 6 && Math.abs(parts[id].y - cup.y) <= 9);
        const fill = (cup, state) => state?.[cup.id] ?? 30;
        return {
          timeScales: [1,60,600,3600],
          note: '뿌리가 물에 닿는 동안 흡수로 수위가 시간당 1 mm 내려간다고 가정해요. 식물과 환경에 따라 달라져요.',
          initialState: () => ({ a: 30, b: 30 }),
          step({ state, parts, dt }) {
            const cup = cupFor(parts, 'root');
            if (cup) {
              const tip = Math.max(0, (cup.y-parts.root.y)*2.5);
              state[cup.id] -= Math.min(dt/3600, Math.max(0, state[cup.id]-tip));
            }
            return state;
          },
          parts: [
            sample('a', 'A 물컵', 25, 65, '#94c2dc'), sample('b', 'B 물컵', 75, 65, '#94c2dc'),
            part('root', '뿌리가 드러난 표본', 'probe', 25, 25, '#568759', { width: 7, height: 18 }),
            part('sealed', '뿌리 부분을 막은 표본', 'probe', 75, 25, '#82a061', { width: 7, height: 18 }),
          ],
          ready({ parts, state }) {
            const rootCup = cupFor(parts, 'root');
            const controlCup = cupFor(parts, 'sealed');
            return Boolean(rootCup && controlCup && rootCup !== controlCup && fill(rootCup,state) < 29.9995);
          },
          read({ parts, state }) {
            return [reading('A 물 높이', fill(parts.a, state).toFixed(3), 'mm'),
              reading('B 물 높이', fill(parts.b, state).toFixed(3), 'mm'),
              reading('뿌리를 넣은 컵', cupFor(parts, 'root')?.label ?? '없음')];
          },
          output({ parts, state }) {
            return [parts.a, parts.b].map((cup) => liquid(cup.x, cup.y + 8 - fill(cup, state) * .26, '#6fc1d7', 13, fill(cup, state) * .38));
          },
        };
      })(),
    },
    {
      id: 'stems', title: '줄기의 물 이동 통로 추적',
      mission: '돋보기로 줄기 끝을 살펴봐요. 줄기 아랫부분을 색 물에 담그면 물이 어떤 통로를 따라 올라가는지 찾을 수 있어요.',
      concept: '뿌리에서 들어온 물은 줄기의 물관을 따라 잎 등으로 이동한다.',
      guide: '이 모형에서는 잘라 낸 줄기의 아랫부분에서 색 물이 들어와 물관을 따라 이동한다. 실제 온전한 식물에서는 뿌리에서 흡수한 물이 통로를 따라 이동한다.',
      question: ['색 물이 줄기 전체에 고르게 번지기보다 몇 가닥을 따라 위로 올라갔어요. 무엇을 찾았나요?', ['줄기의 물 이동 통로', '줄기 속 작은 씨앗', '뿌리의 겉껍질'], 0],
      transfer: ['흰 꽃이 달린 줄기를 색 물에 담그고 기다렸어요. 어떤 결과가 나타날 수 있나요?', ['꽃이 물을 만들면서 색이 사라진다', '색소가 물과 함께 움직여 꽃의 일부에 색이 나타날 수 있다', '색 물이 줄기 밖에서만 올라간다'], 1],
      remedy: ['색 물이 어디를 따라 올라가는지 가장 잘 볼 수 있는 방법은?', ['컵에 글씨를 적는다', '표본을 처음부터 가린다', '시간이 지난 뒤 줄기의 단면과 길이 방향을 확대해 관찰한다'], 2],
      recheck: ['줄기 단면의 일부 작은 부분에 붉은 점이 나타났어요. 붉은 점은 무엇을 보여 주나요?', ['줄기가 바깥에 만든 새 뿌리', '색 물이 지나간 통로 일부', '줄기 전체가 같은 색이 되었다는 뜻'], 1],
      lab: (() => {
        const immersed = (parts) => Math.abs(parts.stem.x-parts.dye.x) < 6 && Math.abs(parts.stem.y-parts.dye.y) < 8;
        const rise = (state) => Math.min(23, Math.sqrt((state?.contact ?? 0) / 5));
        return {
          timeScales: [1,60,600],
          note: '모세관에서 물이 이동한 거리의 제곱이 접촉 시간에 비례한다고 가정해요. 단면은 아래에서 6 mm 위예요.',
          initialState: () => ({ contact: 0 }),
          step({ state, parts, dt }) {
            if (immersed(parts)) state.contact += dt;
            return state;
          },
          parts: [
            sample('dye', '붉은 색 물', 32, 65, '#dc848e'),
            fixed('view', '줄기 단면 확대 화면', 'lens', 74, 47, '#e5e3c1', { width: 28, height: 46 }),
            part('stem', '줄기 표본', 'probe', 25, 25, '#508955', { height: 23 }),
            part('lens', '돋보기', 'lens', 69, 78, '#83b3cc', { width: 10 }),
          ],
          ready: ({ parts, state }) => rise(state) >= 2 && near(parts.stem, parts.lens, 17),
          read({ parts, state }) {
            const visible = near(parts.stem, parts.lens, 17);
            return [reading('색 물에 담김', immersed(parts) ? '예' : '아니요'), reading('색 물이 올라간 길이', (rise(state) * 3).toFixed(1), 'mm'),
              reading('단면 관찰', visible ? rise(state) >= 2 ? '붉은 점이 보이는 물관' : '옅은 통로가 보임' : '돋보기를 줄기에 대세요')];
          },
          output({ parts, state }) {
            const h = rise(state);
            const details = near(parts.stem, parts.lens, 17);
            const bundle = Array.from({ length: 6 }, (_, i) => {
              const angle = i * Math.PI / 3;
              return ball(74 + 8 * Math.cos(angle), 47 + 7 * Math.sin(angle), h >= 2 ? '#d15d73' : '#73935f', 3, { depth: 14 });
            });
            return [
              liquid(parts.dye.x, 70, '#cb666e'),
              ...(h ? [-2, 0, 2].map((offset) => line(parts.stem.x + offset, parts.stem.y + 3, parts.stem.x + offset, parts.stem.y + 3 - h, '#cc5262')) : []),
              ...(details ? bundle : []),
            ];
          },
        };
      })(),
    },
    {
      id: 'leaves', title: '잎 있는 가지에서 생긴 물방울',
      mission: '투명 덮개를 같은 크기의 두 가지에 하나씩 씌워요. 잎 있는 가지와 잎 없는 가지 주변에서 같은 시간에 생긴 물방울을 비교하세요.',
      concept: '식물이 흡수한 물의 일부는 잎의 기공 등을 통해 수증기로 내보내진다.',
      guide: '잎에서 나온 수증기가 덮개 안쪽에서 식으면 물방울이 될 수 있다. 수증기 자체는 눈에 보이지 않으며, 응결한 물방울을 관찰한다.',
      question: ['잎이 많은 가지에 씌운 덮개 안에서 물방울이 많이 생겼어요. 이 물방울은 어떻게 생길 수 있나요?', ['투명 덮개가 저절로 물을 만들었다', '잎에서 나온 수증기가 식어 물방울이 되었다', '잎 바깥만 차가우면 물이 공기 없이 바로 생긴다'], 1],
      transfer: ['상온의 습한 공기가 차가운 창에 닿아 물방울이 생겼어요. 덮개 안과 공통인 변화는?', ['액체가 고체가 된다', '물이 잎으로 흡수된다', '수증기가 물방울이 된다'], 2],
      remedy: ['두 가지의 결과를 비교할 때 무엇을 같게 두어야 하나요?', ['관찰 시간과 덮개 크기', '잎의 유무', '결과로 생긴 물방울 수'], 0],
      recheck: ['덮개가 씌워진 같은 크기 가지에서 잎 있는 쪽에만 물방울이 많이 맺혔어요. 어떤 설명을 뒷받침하나요?', ['가지는 물이 닿으면 기공이 없다', '잎에서 물이 수증기로 나갈 수 있다', '덮개는 나뭇잎이 있어야 생긴다'], 1],
      lab: (() => {
        const branches = [{ id: 'leafy', rate: 1 }, { id: 'bare', rate: .08 }];
        const covers = ['coverA','coverB'];
        const on = (parts, branch) => covers.find(id => near(parts[id], parts[branch.id], 8));
        const drops = (state, id) => Math.max(0, (state?.[id] ?? 0)-1);
        return {
          timeScales: [1,60,600,3600],
          note: '밀폐된 공기가 포화되면 덮개에 물이 맺혀요. 잎이 있을 때 물이 1분에 1 mg 나온다고 가정해요. 덮개를 열면 물이 서서히 증발해요.',
          initialState: () => ({ coverA: 0, coverB: 0 }),
          step({ parts, state, dt }) {
            for (const id of covers) {
              const branch = branches.find(b => on(parts,b) === id);
              state[id] = branch ? Math.min(100, state[id]+branch.rate*dt/60) : state[id]*Math.exp(-dt/600);
            }
            return state;
          },
          parts: [
            fixed('leafy', '잎 있는 가지', 'probe', 26, 59, '#64885b', { height: 23 }),
            fixed('bare', '잎 없는 가지', 'probe', 74, 59, '#8d6b52', { height: 23 }),
            part('coverA', '투명 덮개 A', 'container', 24, 22, '#a9d0dd', { width: 15, height: 17 }),
            part('coverB', '투명 덮개 B', 'container', 75, 22, '#a9d0dd', { width: 15, height: 17 }),
          ],
          ready: ({ parts, state }) => branches.every(b => on(parts,b)) && drops(state,on(parts,branches[0])) > .01,
          read({ parts, state }) {
            return branches.map(b => {
              const id = on(parts,b);
              return reading(parts[b.id].label, id ? parts[id].label+' · 응결 '+drops(state,id).toFixed(2)+' mg' : '열림');
            });
          },
          output({ parts, state }) {
            return [
              ...Array.from({ length: 5 }, (_, i) => visual('lens', 22 + i % 2 * 7, 42 + i * 6, '#7fa364', { width: 6.5, height: 3, rotation: i % 2 ? 24 : -24 })),
              ...covers.flatMap(id => Array.from({ length: Math.min(20, Math.ceil(drops(state,id))) },
                (_, i) => ball(parts[id].x - 6 + i%5*3, parts[id].y-7+Math.floor(i/5)*4, '#8cdef6', 1.5))),
            ];
          },
        };
      })(),
    },
    {
      id: 'flower-fruit', title: '꽃과 열매 단면 비교',
      mission: '꽃과 덜 익은 열매, 익은 열매 표본을 하나씩 확대대에 올리고 꽃에서 열매와 씨로 이어지는 위치를 관찰해요.',
      concept: '꽃은 번식에 관여한다. 수정이 일어난 뒤 꽃의 일부가 열매가 되고, 씨는 새 식물로 자랄 수 있다.',
      guide: '이 모형에서는 꽃의 밑부분에 있는 씨방과 그 안의 밑씨를 보여 준다. 일반적으로 수정 후 밑씨는 씨, 씨방은 열매의 일부로 발달한다.',
      question: ['꽃의 씨방 속 밑씨는 수정된 뒤 보통 무엇으로 자라나요?', ['잎', '씨', '뿌리털'], 1],
      transfer: ['다른 식물의 열매를 잘랐더니 안에서 여러 개의 씨가 나왔어요. 씨가 하는 일은?', ['적절한 조건에서 새 식물로 자랄 수 있다', '항상 꽃잎으로 돌아간다', '열매의 표면을 차갑게 한다'], 0],
      remedy: ['꽃과 열매 사이의 이어짐을 찾으려면 어떤 표본을 비교하면 좋나요?', ['아무 돌 두 개', '서로 다른 재질의 컵', '같은 종류 식물의 꽃과 열매 단면'], 2],
      recheck: ['꽃의 바깥쪽 대부분이 시든 뒤 꽃의 밑부분이 커져 열매가 되었어요. 무엇을 알아냈나요?', ['꽃과 열매는 아무 관련도 없다', '꽃의 일부가 열매 발달에 관여한다', '열매는 잎 표피의 세포 한 개다'], 1],
      lab: (() => {
        const specimens = [
          { id: 'flower', label: '꽃 단면', clue: '씨방 속 밑씨', color: '#d594ab', width: 11 },
          { id: 'young', label: '덜 익은 열매 단면', clue: '자라기 시작한 열매와 씨', color: '#97ac68', width: 17 },
          { id: 'fruit', label: '익은 열매 단면', clue: '열매 안의 씨', color: '#e1a45f', width: 21 },
        ];
        const viewed = (parts) => scopeTarget(parts, specimens);
        return {
          note: '성장 시기별로 보존한 단면 표본을 한 개씩 관찰해요. 회전시켜 씨의 위치를 확인하세요.',
          parts: [
            fixed('stage', '확대대', 'lens', 50, 47, '#a8cbd2', { width: 30 }),
            ...specimens.map((s, i) => part(s.id, s.label, 'card', 18 + 32 * i, 80, s.color, { width: 12, rotatable: true })),
          ],
          ready: ({ parts }) => Boolean(viewed(parts)),
          read({ parts }) {
            const specimen = viewed(parts);
            return matched(specimen, '확대한 구조', specimen?.clue);
          },
          output({ parts }) {
            const specimen = viewed(parts);
            if (!specimen) return [];
            const body = ball(50, 39, specimen.color, specimen.width, { depth: 10 });
            const seeds = [-1, 0, 1].map((i) => visual('lens', 50 + i * specimen.width / 4, 41, '#67513f', { width: specimen.id === 'flower' ? 2 : 3.5, height: 4, depth: 58 }));
            const petals = specimen.id === 'flower' ? [-1, 0, 1].map((i) => ball(50 + i * 7, 29, '#f1b6d1', 5.5)) : [];
            return [body, ...seeds, ...petals].map(item => magnifySlide(item, parts[specimen.id], parts.stage, 50, 39));
          },
        };
      })(),
    },
  ],
});


const radians = Math.PI / 180;
const hoursAt = (position) => (position.x - 12) * 24 / 76;

function solarHeight(hour) {
  const hourAngle = (hour - 12) * 15 * radians;
  return Math.asin(Math.cos(37 * radians) * Math.cos(hourAngle)) / radians;
}

const earth = upperUnit({
  ...course, key: 'earth-motion', title: '지구의 운동',
  storyTitle: '관측소의 사라진 하늘 일지',
  opening: '관측소의 한 달치 기록이 뒤섞였어요. 낮과 밤의 하늘부터 한 해의 별자리까지, 시간과 위치를 이용해 일지를 다시 만들어요.',
  ending: '하루 동안의 변화와 계절에 따른 변화를 따로 설명했어요. 이제 새 관측 일지에 시간과 하늘의 방향을 함께 기록할 수 있어요.',
  quests: [
    {
      id: 'sun-path', title: '태양 추적과 그림자 자국',
      mission: '관측대의 태양 시각 손잡이를 움직이며 태양의 위치와 막대 그림자가 어떻게 달라지는지 비교해요.',
      concept: '하루 동안 태양은 대체로 동쪽에서 떠서 남쪽 하늘을 지나 서쪽으로 이동하는 것처럼 보인다.',
      guide: '이 장면은 한국의 위도 약 37도에서 춘분·추분 무렵을 단순화한 모형이다. 시각은 지방 태양시이며 실제 일출·일몰 시각과 방향은 계절과 장소에 따라 달라진다.',
      question: ['한국에서 춘분 무렵 한낮의 태양은 어느 쪽 하늘에 있나요?', ['북쪽', '남쪽', '언제나 수직 머리 위'], 1],
      transfer: ['같은 날 오전보다 정오에 막대 그림자가 짧았어요. 태양의 높이는 어떻게 달랐나요?', ['정오가 더 높다', '정오가 더 낮다', '시간과 관계없이 같다'], 0],
      remedy: ['하루의 움직임을 확인하려면 어떤 관찰이 필요한가요?', ['막대 높이 한 번 재기', '정오 한 번만 하늘 보기', '같은 장소에서 오전·정오·오후 방향 비교하기'], 2],
      recheck: ['동쪽 낮은 하늘에서 태양을 본 뒤 시간이 흘렀어요. 다음 관찰에서 예상할 수 있는 변화를 하나 고르세요.', ['낮 동안 서쪽 방향으로 위치가 달라질 수 있다', '동쪽에 그대로 머문다', '항상 북쪽으로만 내려간다'], 0],
      lab: (() => {
        const clock = (parts) => hoursAt(parts.clock);
        const height = (parts) => solarHeight(clock(parts));
        const shadow = (parts) => height(parts) > .06 ? .2 / Math.tan(height(parts) * radians) : Infinity;
        return {
          ...sliderCycle('clock', day, 12, 76),
          parts: [
            fixed('stick', '20 cm 관측 막대', 'probe', 50, 69, '#715f4d', { height: 14 }),
            fixed('ground', '그림자 관측판', 'layer', 50, 77, '#a3a285', { width: 84, height: 5 }),
            part('clock', '태양 시각 손잡이', 'wheel', 37, 89, '#577598', { axis: 'x', bounds: [12, 88, 89, 89] }),
          ],
          read({ parts }) {
            const hour = clock(parts);
            const angle = height(parts);
            return [reading('태양시', hour.toFixed(1), '시'), reading('태양 높이', angle.toFixed(1), '°'),
              reading('그림자', angle <= 0 ? '밤' : angle < 2 ? '지평선 가까이' : (shadow(parts) * 100).toFixed(1), angle < 2 ? undefined : 'cm')];
          },
          output: ({ parts }) => solarDiagram(clock(parts), 37, 0, 76, 14),
        };
      })(),
    },
    {
      id: 'star-path', title: '북쪽 하늘 별과 북극성 추적',
      mission: '별 시계의 손잡이를 돌리듯 옆으로 밀어 밤 시간대를 바꿔요. 중심의 북극성과 주변 별의 자리를 비교하세요.',
      concept: '밤하늘 별의 위치는 시간에 따라 변하는 것처럼 보인다. 북쪽 하늘의 별들은 북극성 근처를 중심으로 돌듯이 보인다.',
      guide: '별빛이 이동하는 모습처럼 보이는 것은 지구가 자전하기 때문이다. 북극성은 북쪽 하늘 회전 중심과 매우 가까워 위치가 거의 변하지 않아 보인다.',
      question: ['두 시간 뒤 북쪽 하늘을 다시 보니 주변 별의 위치가 달라졌어요. 거의 고정된 것처럼 보인 별은?', ['북극성', '아무 별이나 모두', '태양'], 0],
      transfer: ['북극성을 중심으로 밤하늘 사진을 오래 노출했어요. 주변 별의 흔적 모양은?', ['서로 평행한 수직선만 나타난다', '중심 주변의 곡선 자국이 나타날 수 있다', '어떤 별도 흔적이 생기지 않는다'], 1],
      remedy: ['별의 위치가 변하는지 확인하는 가장 좋은 방법은?', ['다른 장소에서 다른 별을 한 번씩 본다', '밤하늘에 별이 있는지만 기록한다', '같은 장소에서 같은 별을 시간 간격을 두고 관찰한다'], 2],
      recheck: ['오래 관찰할수록 별의 위치가 돌아가는 것처럼 보이는 바른 까닭은?', ['지구가 자전하기 때문이다', '별이 하루에 지구 표면을 한 바퀴 돌기 때문이다', '관측소 전등이 꺼지기 때문이다'], 0],
      lab: {
        ...sliderCycle('clock', siderealDay, 12, 76),
        note: '손잡이의 양 끝은 같은 별 시각이에요. 약 23시간 56분에 한 바퀴 돌아요. 북쪽 하늘을 보며 낮에도 별을 표시해요.',
        parts: [
          fixed('sky', '북쪽 관측창', 'lens', 50, 47, '#33476c', { width: 63, height: 60, depth: -18 }),
          fixed('pole', '북극성 기준', 'ball', 50, 47, '#f5e8b8', { width: 3.5 }),
          part('clock', '별 시계 손잡이', 'wheel', 12, 83, '#997aa9', { axis: 'x', bounds: [12, 88, 83, 83] }),
        ],
        read({ parts }) {
          const elapsed = hoursAt(parts.clock) * siderealDay / day;
          return [reading('이번 회전에서 경과', elapsed.toFixed(1), '시간'), reading('회전한 것처럼 보이는 각도', (hoursAt(parts.clock) * 15).toFixed(2), '°'), reading('북극성 근처 기준점', '위치가 거의 일정해요')];
        },
        output({ parts }) {
          const turn = -hoursAt(parts.clock) * 15 * radians;
          const stars = [[8, .3], [15, .75], [19, 1.1], [22, 1.44], [20, 1.73], [19, 2.09], [21, 2.46], [11, 4.1]];
          return stars.flatMap(([radius, angle], i) => [
            ball(50 + radius/2 * Math.cos(angle), 47 + radius * Math.sin(angle), '#8094b4', 1.45, { depth: 15 }),
            ball(50 + radius/2 * Math.cos(angle + turn), 47 + radius * Math.sin(angle + turn), '#f8e5a4', i < 2 ? 2.2 : 2.8, { depth: 18 }),
          ]);
        },
      },
    },
    {
      id: 'day-night', title: '지구본을 돌려 낮과 밤 찾기',
      mission: '전등을 그대로 두고 마을이 표시된 지구본을 돌리세요. 표식에 빛이 닿는 쪽과 어두운 쪽을 비교해요.',
      concept: '지구가 자전하면서 고정된 관측 지점이 태양을 향하면 낮, 태양 반대쪽이면 밤이 된다.',
      guide: '지구본을 북극 쪽 위에서 본 모형이다. 낮과 밤을 결정하는 것은 관측 지점이 태양 쪽 반구에 있는지의 여부다.',
      question: ['지구가 돌면서 우리 마을이 태양 쪽에 들어왔어요. 이때는?', ['언제나 두 계절이 바뀐다', '밤', '낮'], 2],
      transfer: ['한 지점에서 밤일 때 지구 반대편은 어떨까요?', ['태양을 향해 낮일 수 있다', '지구 전체가 반드시 밤이다', '지구는 자전을 멈춘다'], 0],
      remedy: ['이 모형에서 낮과 밤을 구별하는 기준은?', ['관측점이 태양 쪽을 향하는지', '지구본의 글자 크기', '조작 장치의 색'], 0],
      recheck: ['지구본을 한 바퀴 돌리는 동안 한 관측점은 어떤 일을 겪나요?', ['낮과 밤이 번갈아 나타난다', '언제나 같은 방향으로만 빛을 받는다', '관측점이 지구본에서 사라진다'], 0],
      lab: (() => {
        const angle = ({ handle, globe }) => {
          const position = Math.atan2((handle.y - globe.y) / 2, globe.x - handle.x);
          return (position + Math.PI * 2) % (Math.PI * 2);
        };
        const onRim = ({ handle, globe }) => Math.hypot(handle.x - globe.x, (handle.y - globe.y) / 2) >= 5;
        const isDay = (parts) => Math.cos(angle(parts)) > 0;
        return {
          ...orbitCycle('handle', day, 61, 47, 11, 22),
          note: '마을은 적도에 고정돼 있어요. 마을을 잡으면 관측 시각을 바꾸고, 놓으면 하루에 한 바퀴 자전해요.',
          parts: [
            fixed('sun', '태양 역할 전등', 'lamp', 14, 46, '#e3b557', { width: 13 }),
            fixed('globe', '북극 위에서 본 지구본', 'ball', 61, 47, '#5676a9', { width: 24, height: 48 }),
            part('handle', '관측 마을 표식', 'ball', 50, 47, '#87aa77', { bounds: [46, 76, 21, 73], width: 4, height: 8, depth: 58 }),
          ],
          ready: ({ parts }) => onRim(parts),
          read({ parts }) {
            if (!onRim(parts)) return [reading('관측 마을', '표식을 지구본 중심에서 가장자리로 움직이세요')];
            return [reading('기준 위치와 이루는 각도', (angle(parts) / radians).toFixed(0), '°'), reading('관측 마을', isDay(parts) ? '낮 · 빛이 닿아요' : '밤 · 빛이 직접 닿지 않아요')];
          },
          output({ parts }) {
            const a = angle(parts);
            return [
              ...[37, 47, 57].map((y) => line(23, y, 48, y, '#e3be62', .7)),
              line(61, 31, 61, 63, '#acc4db', .9),
              ...(onRim(parts) ? [ball(61 - 11 * Math.cos(a), 47 + 22 * Math.sin(a), isDay(parts) ? '#f8d773' : '#d5dff8', 5, { depth: 55 })] : []),
            ];
          },
        };
      })(),
    },
    {
      id: 'orbit', title: '공전 궤도와 계절 별자리',
      mission: '지구 모형을 태양 둘레로 옮겨요. 지구에서 태양 반대쪽인 밤 하늘의 방향을 보면 계절에 따라 대표 별자리가 달라져요.',
      concept: '지구가 태양 주위를 공전하므로 계절에 따라 밤에 바라보는 방향이 달라진다.',
      guide: '네 계절의 대표 별자리를 비교하기 위한 모형이다. 실제로 볼 수 있는 별자리는 관측하는 시각과 위치에도 영향을 받는다.',
      question: ['같은 시각의 밤하늘을 계절마다 보았더니 다른 별자리가 잘 보이는 까닭은?', ['별이 계절마다 새로 생긴다', '지구가 공전하며 밤에 바라보는 우주 방향이 달라진다', '태양이 밤하늘 별자리를 옮긴다'], 1],
      transfer: ['태양 방향에 있는 별자리가 낮에 잘 보이지 않는 까닭은?', ['태양 빛으로 밝은 하늘에서 별빛이 잘 보이지 않아서', '별자리가 태양 앞에서 모두 사라져서', '지구가 낮에는 회전을 멈춰서'], 0],
      remedy: ['지구에서 태양 반대 방향을 바라본다는 말의 뜻은?', ['태양을 직접 바라본다', '지구 중심에서 땅으로 내려다본다', '태양이 있는 쪽과 반대쪽으로 시선을 둔다'], 2],
      recheck: ['지구를 궤도의 반대쪽으로 옮긴 뒤 밤 방향을 비교했어요. 어떻게 되었나요?', ['밤 방향도 거의 반대쪽으로 바뀐다', '밤 방향은 항상 같다', '밤 방향은 늘 태양을 향한다'], 0],
      lab: (() => {
        const seasons = [
          { season: '봄', sky: '사자자리', x: 79, y: 48, color: '#d9b380' },
          { season: '겨울', sky: '오리온자리', x: 50, y: 77, color: '#8199c4' },
          { season: '가을', sky: '페가수스자리', x: 21, y: 48, color: '#ce9679' },
          { season: '여름', sky: '백조자리', x: 50, y: 19, color: '#8cb99a' },
        ];
        const viewed = (planet) => {
          const angle = Math.atan2(planet.y - 48, planet.x - 50);
          return seasons[(Math.round(angle / (Math.PI / 2)) + 4) % 4];
        };
        return {
          ...orbitCycle('earth', year, 50, 48, 29, 29),
          note: '지구가 약 365.24일에 한 바퀴 도는 원궤도를 비스듬히 바라본 모형이에요. 각 위치의 밤하늘을 비교해요.',
          parts: [
            fixed('sun', '태양', 'lamp', 50, 48, '#e3b24d', { width: 11 }),
            part('earth', '지구 모형', 'ball', 79, 48, '#5ca4c4', { width: 8, height: 16, snap: seasons.map((point) => point.sky) }),
          ],
          zones: seasons.map((point) => ({ id: point.sky, label: point.season, x: point.x, y: point.y, radius: 8 })),
          ready: ({ parts }) => !near(parts.earth, parts.sun, 10),
          read({ parts }) {
            const point = viewed(parts.earth);
            if (near(parts.earth, parts.sun, 10)) return [reading('관측', '지구를 태양에서 떨어진 궤도 쪽으로 옮기세요')];
            return [reading('계절', point.season), reading('밤 하늘 대표 별자리', point.sky), reading('시선 방향', '태양의 반대쪽')];
          },
          output({ parts }) {
            const earth = parts.earth;
            const length = distance(earth, parts.sun);
            const lineEnd = length > 10 ? [clamp(earth.x + (earth.x - 50) * 22 / length, 5, 95), clamp(earth.y + (earth.y - 48) * 22 / length, 8, 93)] : null;
            const orbit = Array.from({ length: 24 }, (_, i) => ball(50 + 28 * Math.cos(i * Math.PI / 12), 48 + 28 * Math.sin(i * Math.PI / 12), '#a1b0c9', 1));
            return [
              ...orbit, ...seasons.map((point) => ball(point.x, point.y, point.color, 2.5)),
              ...(lineEnd ? [line(earth.x, earth.y, ...lineEnd, '#e1aa62', 1.4)] : []),
            ];
          },
        };
      })(),
    },
  ],
});

export const grade6First = [acids, motion, plants, earth];

