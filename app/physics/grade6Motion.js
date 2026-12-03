// Ideal horizontal rails. One metre spans 8% of the board. The end
// buffers absorb the cart's kinetic energy (coefficient of restitution 0).
const bound = (x, a, b) => Math.max(a, Math.min(b, x));
const railPart = (id, label, x, y, color, kind = 'block') =>
  ({ id, label, kind, x, y, color, axis: 'x', bounds: [10, 90, y, y], width: 7, height: 6 });
const beam = (x, y, toX, toY, color = '#d8e5eb') => ({ kind: 'beam', x, y, to: [toX, toY], color, height: 1 });
const track = (id, y) => ({ id, label: '10 m 눈금길', fixed: true, kind: 'layer', x: 50, y, color: '#68808d', width: 88, height: 5 });
const ticks = y => Array.from({ length: 11 }, (_, i) => ({ ...beam(10+i*8, y-2, 10+i*8, y+2), depth: 8 }));
const still = x => ({ x, origin: x, v: 0, elapsed: 0, crossed: {} });

// Record actual crossings within a step, even if both happen in one frame.
function coast(cart, dt, markers) {
  if (!cart.v || dt <= 0) return;
  const duration = Math.min(dt, ((cart.v > 0 ? 90 : 10) - cart.x) / cart.v);
  for (const marker of markers) {
    const t = (marker.x - cart.x) / cart.v;
    if (t >= 0 && t <= duration && cart.crossed[marker.id] == null)
      cart.crossed[marker.id] = cart.elapsed + t;
  }
  cart.elapsed += duration;
  cart.x = bound(cart.x + cart.v * duration, 10, 90);
  if (duration < dt || cart.x === 10 || cart.x === 90) cart.v = 0;
}

export function cartLab(gates = false) {
  const meters = x => (x/8).toFixed(2);
  const interval = state => Math.abs(state?.car.crossed.start - state?.car.crossed.end);
  return {
    note: '왼쪽 첫 눈금이 0 m인 마찰 없는 10 m 직선 궤도예요. 수레를 밀고 놓으면 손을 뗄 때의 속도로 가다가 끝의 완충재에서 멈춰요.' +
      (gates ? ' 센서를 옮기면 통과 기록을 지워요.' : ''),
    parts: [
      track('road', 62),
      railPart('car', '수레', 13, 56, '#c0694c'),
      ...(gates ? [railPart('start', '센서 A', 32, 34, '#2e7b6e', 'probe'),
        railPart('end', '센서 B', 73, 34, '#6d58a2', 'probe')] : []),
    ],
    initialState: parts => ({ car: still(parts.car.x), held: null }),
    step({ parts, state, held, dt, velocity, previousParts }) {
      const markers = gates ? [parts.start, parts.end] : [];
      if (held === 'car' || state.held === 'car') {
        state.car = still(parts.car.x);
        if (held !== 'car') state.car.v = velocity?.x || 0;
      }
      if (markers.some(p => previousParts && p.x !== previousParts[p.id].x)) state.car.crossed = {};
      coast(state.car, dt, markers);
      state.held = held;
      return state;
    },
    pose: ({ state }) => ({ car: { x: state.car.x } }),
    ready: ({ state }) => gates ? interval(state) > 0 : state?.car.elapsed > 0,
    read({ parts, state }) {
      const c = state?.car ?? still(parts.car.x);
      if (!gates) return [['출발 위치', meters(c.origin-10), 'm'], ['0 m에서 잰 위치', meters(c.x-10), 'm'],
        ['이동 시간', c.elapsed.toFixed(2), '초'], ['이동 거리', meters(Math.abs(c.x-c.origin)), 'm'], ['현재 속력', meters(Math.abs(c.v)), 'm/s']];
      const gap = Math.abs(parts.start.x - parts.end.x);
      const t = interval(state);
      return [['센서 사이 거리', meters(gap), 'm'], ['센서 사이 시간', t > 0 ? t.toFixed(3)+' 초' :
        gap === 0 ? '센서가 겹쳤어요' : Object.keys(c.crossed).length ? '한 센서만 통과' : '수레를 밀어 보세요'],
        ['평균 속력', t > 0 ? meters(gap/t)+' m/s' : '—']];
    },
    output: ({ parts }) => [...ticks(62), ...(gates ? [parts.start, parts.end].map(p => beam(p.x, 34, p.x, 62, p.color)) : [])],
  };
}

export const compareLab = {
  note: '손잡이로 각 수레의 출발 속력을 정해요. 출발판을 올리면 두 수레가 0 m에서 동시에 출발해요. 수평 궤도의 마찰은 생략했어요.',
  parts: [
    ...['A', 'B'].flatMap((id, i) => {
      const y = 39+i*39;
      const color = i ? '#367aab' : '#c0764f';
      return [track('lane'+id, y), railPart('flag'+id, id+' 도착 표지', 55+i*12, y-12, color, 'card'),
        railPart('speed'+id, id+' 속력 조절', 35+i*17, y-25, color)];
    }),
    { id: 'gate', label: '출발판', kind: 'layer', x: 16, y: 53, bounds: [16,16,8,53], axis: 'y', width: 2, height: 24 },
  ],
  initialState: () => ({ A: still(10), B: still(10), running: false, time: 0 }),
  step({ state, dt, parts, previousParts }) {
    if (parts.gate.y >= 26) return compareLab.initialState();
    for (const i of ['A','B']) {
      const mark = parts['flag'+i];
      if (!state.running) state[i].initial = state[i].v = (parts['speed'+i].x - 10) * .4;
      if (previousParts && mark.x !== previousParts[mark.id].x) state[i].crossed = {};
      coast(state[i], dt, [mark]);
    }
    state.running = true;
    state.time += dt;
    return state;
  },
  ready: ({ state }) => state?.time >= 2,
  read({ parts, state }) {
    return ['A','B'].flatMap(i => {
      const c = state?.[i];
      const v = (c?.initial ?? (parts['speed'+i].x-10)*.4)/8;
      return [[i+' 출발 속력', v.toFixed(2), 'm/s'], [i+' 표지 거리', ((parts['flag'+i].x-10)/8).toFixed(2), 'm'],
        [i+' 2초 이동 거리', state?.time >= 2 ? Math.min(10,v*2).toFixed(2)+' m' : '—'],
        [i+' 표지 통과 시간', c?.crossed['flag'+i]?.toFixed(3) ?? '—', '초']];
    });
  },
  output: ({ parts, state }) => ['A','B'].flatMap(i => {
    const mark = parts['flag'+i], y = parts['lane'+i].y;
    return [...ticks(y), beam(mark.x, mark.y, mark.x, y, mark.color),
      { kind: 'block', x: state?.[i].x ?? 10, y: y-5, color: mark.color, width: 6, height: 5 }];
  }),
};

// One metre spans 10% horizontally and 20% vertically. Continuous
// velocity at the foot of the ramp. Ignore rolling inertia and drag.
export function rampMotion(launch, elapsed) {
  const h = Math.max(0, (66-launch.y)/20);
  const length = Math.hypot(h, (34-launch.x)/10);
  const v = Math.sqrt(2*9.81*h);
  const descent = v ? 2*length/v : Infinity;
  const s = Math.min(1, elapsed/descent)**2;
  const t = bound(elapsed-descent, 0, v/3);
  const distance = v*t - 1.5*t*t;
  return { h, v, braking: elapsed >= descent, stopped: elapsed >= descent+v/3, distance,
    x: launch.x + (34-launch.x)*s + distance*10, y: launch.y+(66-launch.y)*s };
}

export const brakingLab = {
  note: '출발 받침을 놓으면 정지 상태에서 중력으로 내려와요. 바퀴의 회전과 저항을 생략하고 평지에서 3 m/s²로 감속해요.',
  parts: [
    { ...track('road', 68), label: '제동 시험로', x: 63, width: 58 },
    { id: 'launch', label: '출발 받침', kind: 'block', x: 17, y: 50, color: '#739f87', bounds: [8,30,32,66] },
    { ...railPart('crosswalk', '횡단선 표지', 69, 53, '#e1bc63', 'card'), bounds: [34,91,53,53] },
  ],
  initialState: () => ({ elapsed: 0, started: false }),
  step({ held, dt, state }) {
    if (held === 'launch') return { elapsed: 0, started: true };
    if (state.started) state.elapsed += dt;
    return state;
  },
  ready: ({ parts, state }) => rampMotion(parts.launch, state?.elapsed ?? 0).stopped,
  read({ parts, state }) {
    const m = rampMotion(parts.launch, state?.elapsed ?? 0);
    return [['출발 높이', m.h.toFixed(2), 'm'], ['제동 직전 속력', m.braking ? m.v.toFixed(2)+' m/s' : '—'],
      ['제동 거리', m.distance.toFixed(2), 'm'], ['횡단선까지 남은 거리', ((parts.crosswalk.x-m.x)/10).toFixed(2), 'm']];
  },
  output({ parts, state }) {
    const { x, y, braking } = rampMotion(parts.launch, state?.elapsed ?? 0);
    const tilt = braking ? 0 : Math.atan2(66-parts.launch.y, 2*(34-parts.launch.x));
    return [beam(parts.launch.x, parts.launch.y, 34, 66, '#9f8068'), beam(parts.crosswalk.x, 55, parts.crosswalk.x, 74),
      { kind: 'block', x: x+1.5*Math.sin(tilt), y: y-3*Math.cos(tilt), rotation: tilt*180/Math.PI,
        width: 7, height: 5, depth: 15, color: '#c0694c' }];
  },
};
