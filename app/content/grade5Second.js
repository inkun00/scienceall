import { upperUnit } from './upperGrade.js';

import { approach, diffuseRod, radians, spout, tip, travel, withHistory } from '../physics/grade5Experiment.js';
import { advanceProbe } from '../physics/immersion-probe.js';

const clamped = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const round = (value, digits = 1) => Number(value.toFixed(digits));
const at = (part, x, y, radius = 11) => Math.hypot(part.x - x, part.y - y) <= radius;
const part = (id, label, kind, x, y, color, props = {}) => ({ id, label, kind, x, y, color, ...props });
const zone = (id, label, x, y, radius = 11) => ({ id, label, x, y, radius });
const mark = (kind, x, y, width, height, color, props = {}) => ({ kind, x, y, width, height, color, ...props });
const wire = (x, y, to, color) => mark('wire', x, y, 2, 2, color, { to });
const glass = '#6aabb8';
const liquid = '#58b9cd';
const gold = '#d6ab52';
const sand = '#c69a57';
const iron = '#647081';
const jade = '#5c9d78';
const hot = '#ef8b5e';
const violet = '#8276a9';
const tray = '#737f91';

function selected(parts, ids, x, y) {
  return ids.find(id => at(parts[id], x, y));
}

function grains(count, x, y, width, rowSpacing, color, size) {
  return Array.from({ length: count }, (_, i) => mark(
    'ball', x + (i % 7) * width / 6 - width / 2, y - Math.floor(i / 7) * rowSpacing,
    size, size, color,
  ));
}

const sieves = { fine: 1, medium: 3, coarse: 8 };
const sieveTools = Object.keys(sieves);
function sieving({ parts, state }) {
  const id = selected(parts, sieveTools, 52, 42);
  return { ...state, aperture: sieves[id], progress: (50 - state.left - state.lost) / 50 };
}
const sieveLab = {
  note: '60° 넘게 기울이면 알갱이가 떨어져요. 같은 크기의 둥근 알갱이를 가정해요. 체를 흔들면 작은 알갱이가 빨리 통과해요.',
  initialState: () => ({ left: 50, lost: 0, sandPassed: 0, gravelPassed: 0,
    piles: Object.fromEntries(sieveTools.map(id => [id, [0, 0]])) }),
  step({ parts, previousParts, state, dt }) {
    const lip = spout(parts.sample, parts.receiver, 22, 60);
    const poured = Math.min(state.left, 16 * dt * lip.opening);
    state.left -= poured;
    // A pile stays on its own sieve, even when that sieve is moved.
    const stack = sieveTools.slice().sort((a, b) => parts[a].y - parts[b].y);
    function fall(x, y, amount, size) {
      const under = stack.find(id => parts[id].y > y && parts[id].y < 60 && Math.abs(parts[id].x - x) <= 7.5);
      if (under) state.piles[under][size] += amount;
      else if (y < 60 && Math.abs(x - parts.receiver.x) < 11)
        state[size === 0 ? 'sandPassed' : 'gravelPassed'] += amount;
      else state.lost += amount;
    }
    fall(lip.x, lip.y, poured * .6, 0);
    fall(lip.x, lip.y, poured * .4, 1);
    for (const id of stack) {
      const sieve = parts[id], pile = state.piles[id];
      const agitation = Math.min(travel(sieve, previousParts[id]), 8);
      for (const i of [0, 1]) {
        if (sieves[id] < [2, 6][i]) continue;
        const passed = pile[i] * -Math.expm1(-.55 * dt - agitation / 20);
        pile[i] -= passed;
        fall(sieve.x, sieve.y, passed, i);
      }
    }
    return state;
  },
  zones: [zone('sieve', '체 받침', 52, 42), zone('pour', '시료 붓는 곳', 52, 22)],
  parts: [
    part('fine', '1 mm 체', 'layer', 15, 80, violet, { width: 15, height: 7, snap: ['sieve'] }),
    part('medium', '3 mm 체', 'layer', 38, 80, jade, { width: 15, height: 7, snap: ['sieve'] }),
    part('coarse', '8 mm 체', 'layer', 61, 80, hot, { width: 15, height: 7, snap: ['sieve'] }),
    part('sample', '모래·자갈 통', 'container', 83, 80, sand, { rotatable: true, height: 14 }),
    part('receiver', '받침 통', 'container', 52, 66, glass, { fixed: true, width: 26, height: 13 }),
  ],
  read(context) {
    const state = sieving(context);
    return [
      ['구멍', state.aperture ?? '체를 올려요', state.aperture ? 'mm' : undefined],
      ['시료 알갱이', '모래 2 mm · 자갈 6 mm'],
      ['받침 통의 모래', round(state.sandPassed), 'g'], ['받침 통의 자갈', round(state.gravelPassed), 'g'],
      ['체에 남음', round(50 - state.left - state.lost - state.sandPassed - state.gravelPassed), 'g'],
      ['시료 통', round(state.left), 'g'], ['흘린 양', round(state.lost), 'g'],
    ];
  },
  output({ state, parts }) {
    return [
      ...grains(Math.round(state.sandPassed * .4), 52, 66, 17, 2, sand, 1.6),
      ...grains(Math.round(state.gravelPassed * .3), 52, 63, 17, 3, iron, 3),
      ...sieveTools.flatMap(id => state.piles[id].flatMap((mass, i) =>
        grains(Math.round(mass / 3), parts[id].x, parts[id].y - 4, 13, 2, i ? iron : sand, i ? 3 : 1.6))),
    ];
  },
};

const scrap = [
  [30, 51, iron, true], [36, 54, jade, false], [41, 48, iron, true], [46, 53, gold, false],
  [50, 50, iron, true], [55, 47, jade, false], [60, 52, iron, true], [67, 49, gold, false],
  [72, 54, iron, true], [77, 50, jade, false],
];
const magnetLab = {
  note: '탁자 위를 내려다봐요. 철 조각이 양 끝에 가까워질수록 빠르게 끌리는 모형이에요.',
  initialState: () => ({ pieces: scrap.map(([x, y]) => ({ x, y, pole: 0 })) }),
  step({ parts, state, dt }) {
    const poles = [-1, 1].map(sign => tip(parts.magnet, 0, sign * 7.5));
    state.pieces.forEach((piece, i) => {
      if (!scrap[i][3]) return;
      const j = piece.pole ? (piece.pole + 1) / 2 : Number(travel(piece, poles[0]) > travel(piece, poles[1]));
      const d = travel(piece, poles[j]);
      // Threshold models static friction; distance-dependent drift models sliding.
      const f = clamped(dt * (120 * (10 / Math.max(5, d)) ** 4 - 4) / Math.max(1, d));
      piece.x += f * (poles[j].x - piece.x);
      piece.y += f * (poles[j].y - piece.y);
      if ((1 - f) * d < 5) piece.pole = j * 2 - 1;
      if (piece.pole) Object.assign(piece, tip(parts.magnet, (i - 4) * 1.6, piece.pole * 9));
    });
    return state;
  },
  parts: [
    part('magnet', '막대자석', 'block', 17, 22, '#b34843', { rotatable: true, width: 15, height: 8 }),
    part('tray', '섞인 부품 받침', 'layer', 54, 58, tray, { fixed: true, width: 66, height: 12, depth: -40 }),
  ],
  read({ state }) {
    return [['붙은 철 조각', state.pieces.filter(p => p.pole).length, '개'], ['함께 움직인 플라스틱', 0, '개']];
  },
  output({ parts, state }) {
    return state.pieces.map(({ x, y, pole }, i) =>
      mark('block', x, y, 3.5, 3.5, scrap[i][2], { rotation: pole ? parts.magnet.rotation ?? 0 : 0, depth: 8 }));
  },
};

function decant({ parts, state }) {
  const receiving = Math.abs(parts.cup.x - 53) < 8 && parts.cup.y >= 72 && Math.abs(parts.cup.rotation ?? 0) < 60;
  return { ...state, receiving, opened: clamped((parts.tap.x - 65) / 16) };
}
const layersLab = {
  note: '단면적 10 cm²인 통과 지름 4 mm의 꼭지 모형이에요. 수위가 낮아질수록 흐름이 느려져요. 컵을 60° 넘게 기울이면 받침에 쏟아져요.',
  initialState: () => ({ drained: 0, water: 0, oil: 0, spilled: 0 }),
  step(context) {
    const { state } = context;
    const { receiving, opened } = decant(context);
    // Torricelli flow in cm³/s with discharge coefficient 0.62.
    // Integrate dV/dt = -k sqrt(V + oil head) separately for each fluid.
    const k = .62 * Math.PI * .2 ** 2 * Math.sqrt(2 * 981 / 10) * opened;
    // Liquid poured out of the receiving cup lands on the tray. Oil
    // floats over the water and spills out first in this layered model.
    const tilt = spout(context.parts.cup, context.parts.vessel, 23, 24).opening;
    let spill = tilt * context.dt * 16;
    for (const id of ['oil', 'water']) {
      const amount = Math.min(state[id], spill);
      state[id] -= amount;
      state.spilled += amount;
      spill -= amount;
    }
    if (k === 0) return state;
    let seconds = context.dt;
    for (const [fluid, end, head] of [['water', 40, .85 * 30], ['oil', 70, 0]]) {
      if (end <= state.drained || seconds <= 0) continue;
      const volume = end - state.drained;
      const emptyTime = 2 * (Math.sqrt(volume + head) - Math.sqrt(head)) / k;
      const moved = seconds >= emptyTime ? volume : k * seconds * (Math.sqrt(volume + head) - k * seconds / 4);
      state.drained += moved;
      state[receiving ? fluid : 'spilled'] += moved;
      seconds -= emptyTime;
    }
    return state;
  },
  zones: [zone('receiver', '받는 컵 자리', 54, 84)],
  parts: [
    part('vessel', '물과 기름이 든 분리통', 'container', 53, 42, glass, { fixed: true, width: 23, height: 43 }),
    part('tap', '꼭지 손잡이', 'block', 62, 64, iron, { axis: 'x', bounds: [62, 82, 64, 64], width: 13, height: 7 }),
    part('cup', '받는 컵', 'container', 19, 79, glass, { width: 19, rotatable: true, snap: ['receiver'] }),
  ],
  read(context) {
    const m = decant(context);
    return [['꼭지 상태', m.opened > 0 ? '열림' : '닫힘'],
      ['분리통 아래층의 물', round(Math.max(0, 40 - m.drained)), 'mL'], ['분리통 위층의 기름', round(30 - Math.max(0, m.drained - 40)), 'mL'],
      ['받은 물', round(m.water), 'mL'],
      ['컵에 섞인 기름', round(m.oil), 'mL'],
      ['받침에 흘러내린 액체', round(m.spilled), 'mL']];
  },
  output(context) {
    const { drained, receiving, opened } = decant(context);
    const waterHeight = 14 * Math.max(0, 1 - drained / 40);
    const oilHeight = 12 * Math.min(1, (70 - drained) / 30);
    const { cup } = context.parts;
    const receivedWater = context.state.water / 9;
    const receivedOil = context.state.oil / 7;
    return [...(oilHeight > .1 ? [mark('liquid', 53, 58 - waterHeight - oilHeight / 2, 17, oilHeight, gold, { opacity: .75 })] : []), ...(waterHeight > .1 ? [mark('liquid', 53, 58 - waterHeight / 2, 17, waterHeight, liquid)] : []),
      ...(receivedWater > 0 ? [mark('liquid', cup.x, cup.y + 4 - receivedWater / 2, 14, receivedWater, liquid)] : []),
      ...(receivedOil > 0 ? [mark('liquid', cup.x, cup.y + 4 - receivedWater - receivedOil / 2, 14, receivedOil, gold)] : []),
      ...(opened > 0 && drained < 70 ? [wire(53, 64, [53, receiving ? cup.y : 94], drained < 40 ? liquid : gold)] : [])];
  },
};

const saltSandLab = {
  timeScales: [1, 10, 60],
  note: '물 40 g과 소금 8 g을 써요. 주전자와 컵은 60° 넘게 기울여 부어요. 끓는점은 100 °C, 가열판이 전달하는 열은 초당 100 J로 가정해요. 소금이 남은 채 거르면 결정도 거름종이에 남아요.',
  initialState: () => ({ jug: 40, water: 0, salt: 8, grains: 12, dissolved: 0,
    dishWater: 0, dishSalt: 0, dishSand: 0, paperSalt: 0, paperSand: 0,
    vapor: 0, lost: 0, temp: 20 }),
  zones: [zone('mix', '시료 컵 위', 24, 28), zone('filter', '접시 위', 76, 38), zone('heat', '접시 아래', 76, 65)],
  parts: [
    part('mix', '소금·모래 컵', 'container', 24, 49, glass, { rotatable: true, width: 16, height: 16 }),
    part('dish', '증발 접시', 'container', 76, 55, glass, { fixed: true, width: 23, height: 10 }),
    part('water', '물 주전자', 'container', 12, 79, liquid, { rotatable: true, height: 14 }),
    part('paper', '거름종이', 'layer', 45, 82, '#eee5cd', { width: 17, height: 5, snap: ['filter'] }),
    part('heater', '가열판', 'lamp', 76, 82, hot, { width: 16, height: 10, snap: ['heat'] }),
  ],
  step({ parts, state: s, dt }) {
    const jug = spout(parts.water, parts.mix, 14, parts.mix.y - 6);
    const poured = Math.min(s.jug, 12 * dt * jug.opening);
    s.jug -= poured;
    if (jug.inside && Math.abs(parts.mix.rotation ?? 0) < 45) s.water += poured;
    else s.lost += poured;
    s.dissolved = approach(s.dissolved, Math.min(s.salt, .36 * s.water), dt, 28);
    const mix = spout(parts.mix, parts.dish, 21, 51);
    const fraction = clamped(8 * dt * mix.opening / Math.max(.001, s.water + s.salt + s.grains));
    const filtered = mix.inside && Math.abs(parts.paper.x - mix.x) < 8 &&
      parts.paper.y > mix.y && parts.paper.y < 50;
    const water = s.water * fraction;
    const salt = s.salt * fraction;
    const dissolved = s.dissolved * fraction;
    const grains = s.grains * fraction;
    s.water -= water;
    s.salt -= salt;
    s.dissolved -= dissolved;
    s.grains -= grains;
    if (mix.inside) {
      s.temp = 20 + (s.temp - 20) * (s.dishWater + 5) / (s.dishWater + 5 + water);
      s.dishWater += water;
      s.dishSalt += filtered ? dissolved : salt;
      s[filtered ? 'paperSand' : 'dishSand'] += grains;
      if (filtered) s.paperSalt += salt - dissolved;
    } else s.lost += salt + grains + water;
    const heating = Math.abs(parts.heater.x - 76) < 12 && Math.abs(parts.heater.y - 65) < 4;
    if (heating && s.dishWater > 0) {
      const capacity = 4.18 * (s.dishWater + 5);
      const sensible = Math.min(100 * dt, capacity * (100 - s.temp));
      s.temp = Math.min(100, s.temp + sensible / capacity);
      const evaporated = Math.min(s.dishWater, (100 * dt - sensible) / 2257);
      s.dishWater -= evaporated;
      s.vapor += evaporated;
    } else s.temp = approach(s.temp, 20, dt, 270);
    return s;
  },
  read({ state: s, parts }) {
    return [['시료 컵의 물', round(s.water), 'g'], ['컵에 녹은 소금', round(s.dissolved, 2), 'g'],
      ['거름종이 위치', at(parts.paper, 76, 38) ? '접시 위' : '접시 밖'],
      ['거름종이의 모래 / 소금', round(s.paperSand) + ' / ' + round(s.paperSalt, 2), 'g'],
      ['접시의 모래', round(s.dishSand), 'g'], ['접시 온도', round(s.temp), '°C'],
      ['접시의 물 / 증발한 물', round(s.dishWater) + ' / ' + round(s.vapor), 'g'],
      ['접시에 남은 소금 결정', round(Math.max(0, s.dishSalt - .36 * s.dishWater)), 'g'],
      ['흘린 양', round(s.lost), 'g']];
  },
  output({ parts, state: s, time }) {
    const { mix, paper } = parts;
    const crystals = Math.max(0, s.dishSalt - .36 * s.dishWater);
    const jug = spout(parts.water, mix, 14, mix.y - 6);
    const mixture = spout(mix, parts.dish, 21, 51);
    return [
      ...(s.jug && jug.opening ? [wire(jug.x, jug.y, [jug.x, jug.inside ? mix.y : 94], liquid)] : []),
      ...(s.water && mixture.opening ? [wire(mixture.x, mixture.y, [mixture.x, mixture.inside ? 55 : 94], liquid)] : []),
      ...grains(Math.ceil(s.grains), mix.x, mix.y + 4, 12, 2, sand, 2),
      ...grains(Math.ceil(s.paperSand), paper.x, paper.y - 2, 12, 2, sand, 1.7),
      ...grains(Math.ceil(s.dishSand), 76, 57, 16, 2, sand, 1.7),
      ...grains(Math.ceil(crystals), 76, 56, 16, 2, '#f5f3e9', 2),
      ...grains(Math.round(s.salt - s.dissolved), mix.x, mix.y + 2, 11, 2, '#f5f3e9', 1.4),
      ...(s.water ? [mark('liquid', mix.x, mix.y + 1, 11, s.water / 4, liquid, { opacity: .5 })] : []),
      ...(s.dishWater ? [mark('liquid', 76, 56, 19, s.dishWater * .15, liquid, { opacity: .55 })] : []),
      ...(s.temp >= 99.9 && s.dishWater ? grains(4, 76, 48 - (time % 1) * 10, 11, 1, '#d8f9fb', 2) : []),
    ];
  },
};

const media = { gravel: 0.43, sand: 0.85, cloth: 0.32 };
function filtering({ parts, state }) {
  const lip = spout(parts.dirty, parts.cup, 20, 56);
  const layers = Object.keys(media).filter(id =>
    Math.abs(lip.x - parts[id].x) <= 7.5 && lip.y < parts[id].y && parts[id].y <= 54)
    .sort((a, b) => parts[a].y - parts[b].y);
  const progress = state.water / 50;
  return { lip, layers, progress, removed: progress ? 100 * (1 - state.soil / (5 * progress)) : 0 };
}
const cleanWaterLab = {
  note: '흙 5 g과 녹은 소금 2 g이 고르게 섞인 물이에요. 여과층마다 입자를 붙잡는 비율은 예시값이에요.',
  initialState: () => ({ water: 0, left: 50, lost: 0, soil: 0, retained: { gravel: 0, sand: 0, cloth: 0 } }),
  step(context) {
    const { state, dt } = context;
    const { lip, layers } = filtering(context);
    const mass = Math.min(state.left, 9 * dt * lip.opening);
    state.left -= mass;
    if (!lip.inside) state.lost += mass;
    else {
      let soil = mass / 10;
      for (const id of layers) {
        state.retained[id] += media[id] * soil;
        soil *= 1 - media[id];
      }
      state.water += mass;
      state.soil += soil;
    }
    return state;
  },
  zones: [zone('filter', '여과층 자리', 51, 44), zone('pour', '흙탕물 붓는 곳', 51, 24)],
  parts: [
    part('dirty', '흙과 소금이 섞인 물', 'container', 83, 76, sand, { rotatable: true, height: 14 }),
    part('gravel', '자갈층', 'layer', 17, 79, iron, { width: 15, height: 7, snap: ['filter'] }),
    part('sand', '모래층', 'layer', 35, 79, sand, { width: 15, height: 7, snap: ['filter'] }),
    part('cloth', '천 한 겹', 'layer', 53, 79, '#d2cb9c', { width: 15, height: 7, snap: ['filter'] }),
    part('cup', '여과된 물을 받는 컵', 'container', 51, 64, glass, { fixed: true, width: 23 }),
  ],
  read(context) {
    const m = filtering(context);
    return [['여과층', context.parts[selected(context.parts, Object.keys(media), 51, 44)]?.label ?? '비어 있음'],
      ['받은 물', round(context.state.water), 'mL'], ['흘린 물', round(context.state.lost), 'mL'],
      ['받은 물에서 제거된 흙', round(m.removed), '%'], ['받은 물에 녹은 소금', round(2 * m.progress, 2), 'g']];
  },
  output(context) {
    const m = filtering(context);
    if (!m.progress) return [];
    const color = m.removed > 75 ? '#8bc2bf' : m.removed > 25 ? '#a9ad87' : '#9c835f';
    return [mark('liquid', 51, 67 - 4 * m.progress, 17, 8 * m.progress, color),
      ...Object.entries(context.state.retained).flatMap(([id, mass]) => grains(Math.ceil(mass * 2), context.parts[id].x, context.parts[id].y - 3, 13, 2, sand, 1.7)),
      ...(context.state.left && m.lip.opening && m.lip.inside ? [wire(m.lip.x, m.lip.y, [m.lip.x, 58], color)] : [])];
  },
};

const stations = [
  { x: 23, name: '나무 그늘', temperature: 23, humidity: 69, wind: 1.2, rain: 0.4, direction: '북쪽' },
  { x: 51, name: '운동장', temperature: 27, humidity: 53, wind: 3.1, rain: 0.4, direction: '서쪽' },
  { x: 78, name: '강가', temperature: 25, humidity: 74, wind: 4.6, rain: 0.8, direction: '남서쪽' },
];
const weatherStation = partConfig => stations.find(location => at(partConfig, location.x, 48, 13));
const stationLab = {
  note: '세 지점은 일정한 날씨로 가정해요. 우량계가 받은 비는 옮겨도 남아요. 온도와 습도는 센서가 적응하면서 변해요.',
  timeScales: [1, 60, 600],
  initialState: () => ({ temp: 22, rh: 50, wind: 0, rain: 0 }),
  step({ parts, state, dt }) {
    const air = weatherStation(parts.thermo);
    state.temp = approach(state.temp, air?.temperature ?? 22, dt, 420 / Math.LN10);
    state.rh = approach(state.rh, air?.humidity ?? 50, dt, 12);
    state.wind = approach(state.wind, weatherStation(parts.wind)?.wind ?? 0, dt, 1);
    state.rain += (weatherStation(parts.rain)?.rain ?? 0) * dt / 3600;
    return state;
  },
  zones: stations.map(({ x, name }, n) => zone('station-' + n, name, x, 48, 12)),
  parts: [
    part('thermo', '온습도계', 'probe', 19, 78, hot, { width: 9, height: 20 }),
    part('wind', '풍향·풍속계', 'wheel', 50, 80, iron, { width: 11, height: 12 }),
    part('rain', '비의 양을 재는 우량계', 'container', 81, 80, liquid, { width: 10, height: 15 }),
    part('canopy', '그늘의 나무', 'ball', 23, 33, jade, { fixed: true, width: 20, height: 18 }),
    part('river', '강물', 'layer', 78, 37, liquid, { fixed: true, width: 25, height: 14 }),
    part('field', '운동장 바닥', 'layer', 51, 37, sand, { fixed: true, width: 21, height: 14 }),
  ],
  read({ parts, state }) {
    const thermometer = weatherStation(parts.thermo);
    const anemometer = weatherStation(parts.wind);
    const gauge = weatherStation(parts.rain);
    return [
      ['온습도계 위치', thermometer?.name ?? '측정 전'],
      ['기온', round(state.temp), '°C'],
      ['상대 습도', round(state.rh), '%'],
      ['풍향·풍속계 위치', anemometer?.name ?? '측정 전'],
      ['풍향', anemometer?.direction ?? '—'], ['풍속', round(state.wind), 'm/s'],
      ['우량계 위치', gauge?.name ?? '측정 전'], ['시간당 강수량', gauge?.rain ?? 0, 'mm/h'], ['누적 강수량', state.rain.toFixed(4), 'mm'],
    ];
  },
  output({ parts, time }) {
    const sensor = weatherStation(parts.wind);
    const gauge = weatherStation(parts.rain);
    const wobble = Math.sin(time * (sensor?.wind ?? 0)) * 3;
    const wind = sensor ? [
      wire(sensor.x - 8, 26, [sensor.x + 7, 26 + wobble], '#84b8ce'),
      wire(sensor.x - 6, 30, [sensor.x + 9, 30 + wobble], '#84b8ce'),
    ] : [];
    const drops = gauge ? Array.from({ length: Math.round(gauge.rain * 10) }, (_, i) => {
      const x = gauge.x - 8 + i * 2;
      const y = 15 + (time * 22 + i * 7) % 19;
      return wire(x, y, [x - 1.5, y + 3.5], '#7faad0');
    }) : [];
    return [...wind, ...drops];
  },
};

const condensationSites = [
  { id: 'pane', label: '이슬 · 지표의 판', x: 21, y: 49, cooling: 10 },
  { id: 'field', label: '안개 · 지표 공기', x: 50, y: 49, cooling: 8 },
  { id: 'sky', label: '구름 · 높은 공기', x: 79, y: 31, cooling: 14 },
];
function cooling({ parts, state }) {
  const site = condensationSites.find(location => at(parts.parcel, location.x, location.y, 12));
  return { site, temp: round(state.temp), visible: clamped((18 - state.temp) / 5) };
}
const condensationLab = {
  timeScales: [1, 10, 60],
  note: '이슬점 18 °C인 공기를 차갑게 하는 모형이에요. 각 장소의 온도는 일정하고 공기는 주변과 열을 주고받아요.',
  initialState: () => ({ temp: 24 }),
  step(context) {
    const { site } = cooling(context);
    return { temp: approach(context.state.temp, 24 - (site?.cooling ?? 0), context.dt, 60) };
  },
  zones: condensationSites.map(site => zone(site.id, site.label, site.x, site.y)),
  parts: [
    part('parcel', '수증기를 포함한 공기', 'ball', 50, 82, '#9ad5d9', { width: 17, height: 12, snap: condensationSites.map(site => site.id) }),
    part('pane', '차가운 판', 'layer', 21, 59, glass, { fixed: true, width: 21, height: 5 }),
    part('land', '지표면', 'layer', 50, 61, jade, { fixed: true, width: 21, height: 5 }),
    part('hill', '산등성이', 'layer', 78, 60, '#96aeb4', { fixed: true, width: 23, height: 10 }),
  ],
  read(context) {
    const m = cooling(context);
    return [['공기 모형의 온도', m.temp, '°C'], ['현재 조건의 이슬점', 18, '°C'],
      ['응결 관찰', m.visible > 0 ? m.site?.label ?? '공기 중에 남아 있어요.' : '아직 물방울이 보이지 않아요.']];
  },
  output(context) {
    const m = cooling(context);
    if (!m.visible) return [];
    m.site ??= context.parts.parcel;
    return grains(Math.ceil(16 * m.visible), m.site.x, m.site.id === 'pane' ? 56 : m.site.y + 4,
      18, 3, m.site.id === 'pane' ? liquid : '#dff3ff', 2.1);
  },
};

// Flux on a horizontal receiver from an overhead point source.
function incidentFlux(lamp, screen, x, y) {
  if (lamp.y >= y) return 0;
  const f = (screen.y - lamp.y) / (y - lamp.y);
  const blocked = f >= -.08 && f <= 1 && Math.abs(lamp.x + f * (x - lamp.x) - screen.x) < screen.width / 2;
  const distance = Math.max(25, travel(lamp, { x, y }));
  return blocked ? 0 : (y - lamp.y) / distance * (40 / distance) ** 2;
}
function breezing({ parts, state }) {
  const [groundFlux, seaFlux] = [27, 73].map(x => incidentFlux(parts.lamp, parts.shade, x, 61));
  const setting = groundFlux && seaFlux ? '두 바닥을 비춰요.' :
    groundFlux ? '모래를 비춰요.' : seaFlux ? '물을 비춰요.' : '두 바닥이 식어요.';
  return { ...state, setting, groundFlux, seaFlux, flow: clamped((state.ground - state.sea) / 8, -1, 1) };
}
const seaBreezeLab = {
  timeScales: [1, 10, 60],
  note: '모래와 물을 각각 100 g씩 놓았어요. 각 바닥 중심까지의 거리와 빛의 각도로 흡수 열량을 계산해요. 화살표는 대류의 방향을 나타내요.',
  initialState: () => ({ ground: 22, sea: 22 }),
  step(context) {
    const { ground, sea, groundFlux, seaFlux } = breezing(context);
    return {
      ground: approach(ground, 22 + Math.min(50, 45 * groundFlux), context.dt, 83),
      sea: approach(sea, 22 + Math.min(50, 45 * seaFlux), context.dt, 418),
    };
  },
  zones: [zone('sun', '같은 거리의 열등 자리', 50, 25, 13)],
  parts: [
    part('lamp', '열등', 'lamp', 16, 78, gold, { snap: ['sun'] }),
    part('shade', '햇빛 가림판', 'layer', 84, 78, iron, { width: 14, height: 8, snap: ['sun'] }),
    part('ground', '모래 바닥', 'layer', 27, 65, sand, { fixed: true, width: 37, height: 9 }),
    part('sea', '물 바닥', 'liquid', 73, 65, liquid, { fixed: true, width: 37, height: 9 }),
  ],
  read(context) {
    const m = breezing(context);
    return [['조건', m.setting], ['모래 표면', round(m.ground), '°C'], ['물 표면', round(m.sea), '°C'],
      ['지표 가까운 바람', Math.abs(m.flow) < .06 ? '아직 뚜렷하지 않아요.' : m.flow > 0 ? '바다 → 육지' : '육지 → 바다']];
  },
  output(context) {
    const m = breezing(context);
    if (Math.abs(m.flow) < .06) return [];
    const vertical = 4 * Math.abs(m.flow);
    const from = m.flow > 0 ? 74 : 27;
    const to = 101 - from;
    return [
      wire(from, 55, [to, 55], liquid),
      wire(to, 55, [to, 38 - vertical], hot),
      wire(to, 38 - vertical, [from, 38 - vertical], '#9aafbb'),
      wire(from, 38 - vertical, [from, 52], '#9aafbb'),
      mark('card', 50, 56, 13, 4, '#eaf9fa', { label: m.flow > 0 ? '←' : '→' }),
    ];
  },
};

function pressureReading(parts) {
  const x = parts.barometer.x;
  const y = parts.barometer.y;
  if (y < 18 || y > 68 || x < 17 || x > 85) return null;
  const low = Math.exp(-((x - 70) ** 2 + (y - 41) ** 2) / 490);
  const high = Math.exp(-((x - 30) ** 2 + (y - 41) ** 2) / 530);
  const pressure = round(1014 + 11 * high - 11 * low);
  return { pressure, cloud: Math.round(18 + 68 * low) };
}
const pressureMapLab = {
  note: '특정 시각의 기압과 구름 분포를 그린 가상 지도예요. 구름의 양은 습도 등에도 영향을 받아요.',
  zones: [zone('western', '서쪽 마을', 28, 43, 16), zone('eastern', '동쪽 마을', 72, 43, 16)],
  parts: [
    part('barometer', '이동 기압계', 'probe', 52, 81, violet, { width: 13, height: 16 }),
    part('high', '마른 공기 영역', 'layer', 28, 30, '#bcd8c0', { fixed: true, width: 24, height: 22 }),
    part('low', '습한 공기 영역', 'layer', 73, 30, '#b4c5d2', { fixed: true, width: 24, height: 22 }),
  ],
  read({ parts }) {
    const m = pressureReading(parts);
    return [['관측한 기압', m?.pressure ?? '지도에서 관측해요.', m && 'hPa'],
      ['구름이 덮은 하늘(모형)', m?.cloud ?? '—', m && '%']];
  },
  output({ parts }) {
    const m = pressureReading(parts);
    return m ? [
      ...grains(Math.round(m.cloud / 7), parts.barometer.x, parts.barometer.y - 17, 16, 2, '#e3e9f4', 3),
      wire(parts.barometer.x, parts.barometer.y + (m.pressure < 1014 ? 1 : -15),
        [parts.barometer.x, parts.barometer.y + (m.pressure < 1014 ? -15 : 1)], '#639aab'),
    ] : [];
  },
};

const beakers = [
  { id: 'cool', label: '차가운 물', x: 23, color: '#69b5d5', temp: 12 },
  { id: 'room', label: '실온 물', x: 50, color: '#75c2be', temp: 23 },
  { id: 'warm', label: '따뜻한 물', x: 77, color: '#de9f79', temp: 49 },
];
function probeCup(parts) {
  const point = tip(parts.probe, 10);
  return beakers.find(cup => Math.abs(point.x - cup.x) < 7 && point.y >= 50 && point.y <= 60);
}
const thermometerLab = {
  note: '물의 온도는 일정하게 유지돼요. 센서가 온도 차의 90%를 따라가는 시간은 고요한 물속 14.5초, 계속 저을 때 약 8초, 공기 중 420초예요.',
  timeScales: [1, 10],
  initialState: () => ({ temp: 23, agitation: 0 }),
  step({ parts, previousParts, state, dt }) {
    const cup = probeCup(parts);
    const motion = cup && cup === probeCup(previousParts)
      ? travel(tip(parts.probe, 10), tip(previousParts.probe, 10)) / 18 : 0;
    const initial = cup ? Math.min(1, state.agitation + motion) : 0;
    const agitation = approach(initial, 0, dt, 1);
    // Vernier WRT-BTA response in stirred water (T90=8 s). Integrate the
    // changing relaxation rate over the step as local agitation dies away.
    const response = dt + (14.5 / 8 - 1) * (initial - agitation);
    return { agitation, temp: 3 + advanceProbe(state.temp - 3, cup ? cup.temp - 3 : null, response) };
  },
  zones: beakers.map(cup => zone(cup.id, cup.label + ' 안쪽', cup.x, 43, 11)),
  parts: [
    ...beakers.map(cup => part('cup-' + cup.id, cup.label, 'container', cup.x, 52, glass,
      { fixed: true, width: 18, height: 21 })),
    part('probe', '온도계', 'probe', 50, 81, hot, { width: 9, height: 22, rotatable: true }),
  ],
  read({ parts, state }) {
    const cup = probeCup(parts);
    return [['온도계 위치', cup?.label ?? '공기 중'], ['온도계 눈금', round(state.temp), '°C'],
      ['눈금 상태', Math.abs((cup?.temp ?? 23) - state.temp) > .3 ? '변화하는 중' : '거의 일정해요.']];
  },
  output() {
    return beakers.map(cup => mark('liquid', cup.x, 55, 14, 10, cup.color));
  },
};

function heatExchange({ parts, state }) {
  const gap = Math.abs(parts.warm.x - parts.cold.x);
  const area = Math.abs(gap - 21) <= 1 ? clamped(1 - Math.abs(parts.warm.y - parts.cold.y) / 25) : 0;
  return { ...state, area, touching: area > 0 };
}
const contactLab = {
  note: '두 통에 물 100 g씩 담고 주위와는 단열했어요. 맞닿은 옆면이 넓고 온도 차가 클수록 더 빨리 열이 전달돼요.',
  timeScales: [1, 10, 60],
  initialState: () => ({ warm: 64, cold: 20 }),
  step(context) {
    const { warm, cold, area } = heatExchange(context);
    // Equal 418 J/K heat capacities and contact conductance 2 W/K.
    const moved = (warm - cold) * .5 * -Math.expm1(-4 * area * context.dt / 418);
    return { warm: warm - moved, cold: cold + moved };
  },
  zones: [zone('touch', '옆면 맞닿는 곳', 46, 53, 6)],
  parts: [
    part('warm', '따뜻한 금속 물통', 'container', 16, 68, hot, { width: 20, height: 25, bounds: [10, 46, 13, 87], snap: ['touch'] }),
    part('cold', '찬 금속 물통', 'container', 67, 53, glass, { fixed: true, width: 22, height: 25 }),
  ],
  read(context) {
    const m = heatExchange(context);
    return [['두 통의 상태', m.touching ? '옆면이 닿았어요.' : '서로 떨어져 있어요.'],
      ['따뜻한 쪽', round(m.warm), '°C'], ['찬 쪽', round(m.cold), '°C'],
      ['온도 차', round(m.warm - m.cold), '°C']];
  },
  output(context) {
    const { parts } = context;
    const m = heatExchange(context);
    return [
      mark('liquid', parts.warm.x, parts.warm.y + 2, 15, 12, '#eb7757', { opacity: .45 + (m.warm - 42) / 48 }),
      mark('liquid', parts.cold.x, parts.cold.y + 2, 17, 12, '#69adc9', { opacity: .46 + (42 - m.cold) / 48 }),
      ...(m.touching ? [wire(parts.warm.x + 3, parts.warm.y, [parts.cold.x - 3, parts.cold.y], hot)] : []),
    ];
  },
};

// Diffusivities (m²/s), Cohu table 1, copper at 25 °C and yellow pine.
// https://www.cohu.com/wp-content/uploads/2022/09/Closer-Tolerance-Thermal-Management-at-the-Device-Under-Test.pdf
const rods = [
  { id: 'metal', label: '구리 막대', y: 37, color: iron, diffusivity: 111e-6 },
  { id: 'wood', label: '소나무 막대', y: 63, color: sand, diffusivity: .082e-6 },
];
function onRod(instrument, tolerance) {
  if (instrument.x < 20 || instrument.x > 83) return undefined;
  return rods.find(rod => Math.abs(instrument.y - rod.y) <= tolerance);
}
const rodCell = x => clamped((x - 21) / 62) * 16;
const monitoredRod = parts => onRod(tip(parts.probe, 8), 3);
const conductionLab = {
  note: '16 cm 막대를 1 cm 간격으로 나누어 열전도와 공기 냉각을 계산해요. 72 °C 집게로 가열하고 탐침 끝을 막대에 대세요.',
  timeScales: [1, 10, 60],
  initialState: () => ({ metal: Array(17).fill(22), wood: Array(17).fill(22), probe: 22 }),
  step({ parts, state, dt }) {
    const heated = onRod(parts.heater, 7);
    for (const rod of rods) state[rod.id] = diffuseRod(state[rod.id], rod.diffusivity,
      heated === rod ? rodCell(parts.heater.x) : null, dt);
    const measured = monitoredRod(parts);
    let target = 22;
    if (measured) {
      const cell = rodCell(tip(parts.probe, 8).x), i = Math.floor(cell);
      const samples = state[measured.id];
      target = samples[i] + (samples[Math.ceil(cell)] - samples[i]) * (cell - i);
    }
    state.probe = approach(state.probe, target, dt, measured ? 3 : 180);
    return state;
  },
  zones: rods.map(rod => zone(rod.id, rod.label + ' 끝', 24, rod.y, 10)),
  parts: [
    ...rods.map(rod => part(rod.id, rod.label, 'layer', 52, rod.y, rod.color, { fixed: true, width: 63, height: 6, depth: -40 })),
    part('heater', '열원 집게', 'lamp', 13, 83, hot, { width: 12, height: 10, snap: rods.map(rod => rod.id) }),
    part('probe', '온도 탐침', 'probe', 85, 84, liquid, { rotatable: true, width: 8, height: 19 }),
  ],
  read({ parts, state }) {
    return [['열원이 닿은 곳', onRod(parts.heater, 7)?.label ?? '막대에 닿지 않았어요.'],
      ['탐침이 닿은 곳', monitoredRod(parts)?.label ?? '막대에 닿지 않았어요.'],
      ['탐침 온도', round(state.probe), '°C']];
  },
  output({ state }) {
    return rods.flatMap(rod => state[rod.id].map((temp, i) =>
      mark('layer', 21 + i * 62 / 16, rod.y, 4, 5, hot, { opacity: clamped((temp - 22) / 50) })));
  },
};

function heatPaths({ parts, state }) {
  const immersed = Math.abs(parts.heater.x - 25) < 12 && Math.abs(parts.heater.y - 64) < 3;
  const lit = parts.lamp.y < 57;
  const flux = incidentFlux(parts.lamp, parts.shield, 68, 57);
  return { ...state, immersed, baffle: lit && flux === 0, lit, flux };
}
const heatPathsLab = {
  note: '물의 대류는 바닥에서 가열하면 점차 빨라지고 가열을 멈추면 느려지는 흐름 모형이에요. 열등에서 판 중심까지의 거리와 입사각이 복사열을 결정해요.',
  timeScales: [1, 10],
  initialState: () => ({ warmUp: 0, phase: 0, plate: 22, center: 25 }),
  step(context) {
    const { dt, state } = context;
    const { immersed, flux } = heatPaths(context);
    state.plate = approach(state.plate, 22 + 19 * flux, dt, 60);
    state.warmUp = approach(state.warmUp, immersed ? 1 : 0, dt, 24);
    if (immersed) state.center = approach(state.center, clamped(context.parts.heater.x, 18, 32), dt, 3);
    state.phase += .46 * state.warmUp * dt;
    return state;
  },
  zones: [zone('heat', '물 아래 열원', 25, 64), zone('light', '빛을 비추는 곳', 68, 22),
    zone('shield', '빛길 가림판', 68, 38, 9)],
  parts: [
    part('water', '투명 물통', 'container', 25, 45, glass, { fixed: true, width: 26, height: 30 }),
    part('plate', '검은 판', 'layer', 68, 61, '#354044', { fixed: true, width: 25, height: 6 }),
    part('heater', '가열판', 'lamp', 17, 82, hot, { width: 12, height: 8, snap: ['heat'] }),
    part('lamp', '적외선 열등', 'lamp', 44, 84, gold, { snap: ['light'] }),
    part('shield', '빛을 막는 판', 'layer', 80, 83, iron, { width: 17, height: 7, snap: ['shield'] }),
  ],
  read(context) {
    const m = heatPaths(context);
    return [['물통의 가열', m.immersed ? '물 아래에서 가열 중' : '열원이 떨어져 있어요.'],
      ['물통 색 표지', m.warmUp > .1 ? '데워진 쪽에서 상승, 가장자리에서 하강' : '뚜렷한 흐름 없음'],
      ['빛길', m.lit ? m.baffle ? '가림판에 막혔어요.' : '검은 판에 닿아요.' : '열등이 검은 판 위에 없어요.'],
      ['검은 판의 온도', round(m.plate), '°C']];
  },
  output(context) {
    const m = heatPaths(context);
    return [
      mark('liquid', 25, 48, 22, 21, liquid, { opacity: .4 }),
      ...(m.warmUp > .02 ? Array.from({ length: 12 }, (_, index) => {
        const orbit = m.phase + index / 12 * 2 * Math.PI;
        const spread = index % 2 === 0 ? 1 : -1;
        return mark('ball', m.center + (25 + spread * 10 - m.center) * (.5 - Math.sin(orbit) * .43), 46 + Math.cos(orbit) * 9, 1.7, 1.7, hot);
      }) : []),
      ...(m.lit ? [wire(context.parts.lamp.x, context.parts.lamp.y,
        m.baffle ? [context.parts.shield.x, context.parts.shield.y] : [68, 57], gold)] : []),
    ];
  },
};

const sleeves = { foil: .14, foam: .07 };
function insulating({ parts, time, state }) {
  const sleeve = selected(parts, Object.keys(sleeves), 67, 52);
  const lid = at(parts.lid, 67, 36);
  const rate = (sleeves[sleeve] ?? .2) * (lid ? .68 : 1);
  return { sleeve, lid, minutes: time / 60, rate, ...state };
}
const insulationLab = {
  startOnOpen: true,
  timeScales: [1, 10, 60],
  note: '실온은 22 °C예요. 그대로 둔 컵의 냉각 시간 상수는 10분으로 가정해요. 단열 띠와 뚜껑을 쓰면 열손실이 줄어요.',
  initialState: () => ({ reference: 65, result: 65 }),
  step(context) {
    const { reference, result, rate } = insulating(context);
    return { reference: approach(reference, 22, context.dt, 600), result: approach(result, 22, context.dt, 120 / rate) };
  },
  zones: [zone('wrap', '비교 컵 둘레', 67, 52, 9), zone('top', '비교 컵 위', 67, 36, 8)],
  parts: [
    part('reference', '그대로 둔 컵', 'container', 30, 52, glass, { fixed: true, width: 21, height: 25 }),
    part('test', '단열 비교 컵', 'container', 67, 52, glass, { fixed: true, width: 21, height: 25 }),
    part('foil', '종이 단열 띠', 'layer', 21, 82, '#cfab80', { width: 17, height: 8, snap: ['wrap'] }),
    part('foam', '두꺼운 폼 띠', 'layer', 49, 82, violet, { width: 17, height: 8, snap: ['wrap'] }),
    part('lid', '단열 뚜껑', 'layer', 79, 82, jade, { width: 15, height: 7, snap: ['top'] }),
  ],
  read(context) {
    const m = insulating(context);
    return [['지난 시간', round(m.minutes), '분'],
      ['그대로 둔 컵', round(m.reference), '°C'], ['단열 비교 컵', round(m.result), '°C'],
      ['두 컵의 차이', round(m.result - m.reference), '°C']];
  },
  output(context) {
    const m = insulating(context);
    return [
      mark('liquid', 30, 54, 17, 12, hot, { opacity: .35 + (m.reference - 22) / 72 }),
      mark('liquid', 67, 54, 17, 12, hot, { opacity: .35 + (m.result - 22) / 72 }),
      ...(!m.lid && m.result > 41 ? grains(3, 67, 31 - (context.time * 4) % 9, 11, 1, '#e6f8fa', 2) : []),
    ];
  },
};

const sources = [
  { id: 'fuel', name: '저장 연료', x: 27, y: 44, color: sand },
  { id: 'sun', name: '햇빛 발전', x: 73, y: 44, color: gold },
];
function supplied({ parts, state }) {
  const source = sources.find(entry => at(parts.cable, entry.x, entry.y, 13));
  const fuel = source?.id === 'fuel';
  return { ...state, source, fuel, power: source && (!fuel || state.remaining > 0) ? 20 : 0 };
}
const stocksLab = {
  timeScales: [1, 60, 600],
  note: '연료 1 g이 전기 에너지 10 kJ를 공급한다고 가정해요. 햇빛은 일정해요.',
  initialState: () => ({ remaining: 40, energy: 0 }),
  step(context) {
    const { fuel, power, remaining, energy } = supplied(context);
    const joules = Math.min(power * context.dt, fuel ? remaining * 10000 : Infinity);
    return { remaining: fuel ? Math.max(0, remaining - joules / 10000) : remaining, energy: energy + joules / 3600 };
  },
  zones: sources.map(source => zone(source.id, source.name + ' 단자', source.x, source.y)),
  parts: [
    part('fuel', '연료 저장통', 'container', 27, 30, iron, { fixed: true, width: 20, height: 24 }),
    part('panel', '햇빛 발전판', 'layer', 73, 30, '#5078a8', { fixed: true, width: 26, height: 14 }),
    part('cable', '발전기 전선 끝', 'wire', 51, 69, hot, { width: 13, height: 8, snap: sources.map(s => s.id) }),
    part('motor', '모형 발전기', 'wheel', 51, 83, jade, { fixed: true, width: 15, height: 13 }),
  ],
  read(context) {
    const m = supplied(context);
    return [['발전기와 연결된 자원', m.source?.name ?? '연결되지 않았어요.'],
      ['연료통에 남은 연료(모형)', m.remaining.toFixed(3), 'g'],
      ['발전기의 순간 출력(모형)', m.power, 'W'],
      ['누적 전기 에너지', m.energy.toFixed(3), 'Wh']];
  },
  output(context) {
    const { parts } = context;
    const m = supplied(context);
    return [
      ...grains(Math.ceil(m.remaining / 4), 27, 34, 13, 3, sand, 2.9),
      wire(51, 79, [parts.cable.x, parts.cable.y], m.power ? jade : iron),
      ...(m.power ? [mark('wheel', 51, 82, 10, 10, gold, { rotation: m.energy * 32400 % 360 })] : []),
    ];
  },
};

const sites = [
  { id: 'roof', x: 21, name: '트인 지붕', irradiance: 850, wind: 4, color: gold },
  { id: 'shade', x: 50, name: '나무 그늘', irradiance: 130, wind: 2, color: jade },
  { id: 'coast', x: 79, name: '해안', irradiance: 720, wind: 9, color: liquid },
];
function siteAt(equipment) {
  return sites.find(site => at(equipment, site.x, 50, 13));
}
function renewables(parts, state) {
  const solar = siteAt(parts.solar);
  const wind = siteAt(parts.wind);
  const incoming = solar ? solar.irradiance * Math.max(0, Math.cos(radians(parts.solar))) : 0;
  return { solar, wind, incoming, powerSolar: incoming * .4 * .18, powerWind: 56 * (state.speed / 9) ** 3 };
}
const renewableLab = {
  note: '햇빛은 수직으로 들어와요. 발전판 넓이는 0.4 m², 효율은 18%예요. 각도를 바꿔 보세요. 풍력은 일정한 바람에서 풍속의 세제곱에 비례하는 모형이에요.',
  initialState: () => ({ speed: 0, angle: 0 }),
  step({ parts, state, dt }) {
    const target = siteAt(parts.wind)?.wind ?? 0;
    const speed = approach(state.speed, target, dt, 3);
    const integral = target * dt + 3 * (state.speed - speed);
    return { speed, angle: (state.angle + 45 * integral) % 360 };
  },
  zones: sites.map(site => zone(site.id, site.name, site.x, 50, 13)),
  parts: [
    ...sites.map(site => part('land-' + site.id, site.name, 'layer', site.x, 61, site.color,
      { fixed: true, width: 24, height: 7 })),
    part('solar', '태양광 발전판', 'layer', 23, 81, '#557cb3', { rotatable: true, width: 16, height: 11 }),
    part('wind', '풍력 모형 발전기', 'wheel', 77, 81, iron, { width: 12, height: 20 }),
  ],
  read({ parts, state }) {
    const m = renewables(parts, state);
    return [['태양광 발전판 위치', m.solar?.name ?? '설치 전'],
      ['받는 햇빛(모형)', m.solar ? round(m.incoming) : '—', m.solar && 'W/m²'], ['태양광 출력(모형)', round(m.powerSolar), 'W'],
      ['풍력 발전기 위치', m.wind?.name ?? '설치 전'],
      ['풍속(모형)', m.wind?.wind ?? '—', m.wind && 'm/s'], ['풍력 출력(모형)', round(m.powerWind), 'W']];
  },
  output({ parts, state }) {
    const m = renewables(parts, state);
    return [
      ...(m.solar ? [-5, 0, 5].map(offset => wire(parts.solar.x + offset, 27, [parts.solar.x + offset, parts.solar.y - 5],
        m.solar.irradiance > 200 ? gold : '#a3acaf')) : []),
      ...(state.speed > .01 ? [mark('wheel', parts.wind.x, parts.wind.y, 9, 9, '#bad1d5', { rotation: state.angle })] : []),
    ];
  },
};

function packing({ state }) {
  const usedOld = state.boxes.filter(id => id === 'old').length;
  return { usedOld, made: state.boxes.length - usedOld };
}
const resourceReuseLab = {
  note: '2초마다 상자 하나를 준비하는 자동 장치예요. 두 재료가 있으면 재사용 상자부터 꺼내요.',
  initialState: () => ({ boxes: [], cycle: 0 }),
  step(context) {
    const { parts, state, dt } = context;
    let old = at(parts.readyBoxes, 43, 38) ? 6 - packing(context).usedOld : 0;
    const raw = at(parts.wood, 65, 38);
    if (!old && !raw) return state;
    state.cycle += dt;
    while (state.cycle >= 2 && state.boxes.length < 10 && (old > 0 || raw)) {
      state.cycle -= 2;
      state.boxes.push(old > 0 ? 'old' : 'new');
      old = Math.max(0, old - 1);
    }
    if ((!raw && old === 0) || state.boxes.length === 10) state.cycle = 0;
    return state;
  },
  zones: [zone('reuse-in', '재사용 투입구', 43, 38, 10), zone('new-in', '새 원료 투입구', 65, 38, 10)],
  parts: [
    part('readyBoxes', '다시 쓸 수 있는 상자 6개', 'container', 19, 76, jade, { width: 17, snap: ['reuse-in'] }),
    part('wood', '새 목재 통', 'container', 82, 77, sand, { width: 15, snap: ['new-in'] }),
    part('belt', '상자를 받는 바닥', 'layer', 54, 66, tray, { fixed: true, width: 59, height: 9 }),
  ],
  read(context) {
    const m = packing(context);
    return [['준비된 상자', m.usedOld + m.made, '/ 10'],
      ['다시 사용한 상자', m.usedOld, '개'], ['쓴 새 목재(모형)', m.made * 2, '단위']];
  },
  output(context) {
    const m = packing(context);
    return Array.from({ length: m.usedOld + m.made }, (_, i) => mark('block', 29 + i * 5.5, 58, 4.5, 7,
      context.state.boxes[i] === 'old' ? jade : sand));
  },
};

const outlets = [{ id: 'left', x: 30, y: 44 }, { id: 'right', x: 70, y: 44 }];
const lamps = { led: 10, filament: 60 };
function lighting({ parts, time, state }) {
  const occupied = new Set();
  const use = Object.entries(lamps).map(([id, watts]) => {
    const outlet = outlets.find(entry => !occupied.has(entry.id) && at(parts[id], entry.x, entry.y, 11));
    if (outlet) occupied.add(outlet.id);
    return { id, outlet, watts: outlet ? watts : 0, wh: state[id] };
  });
  return { use, minutes: time / 60 };
}
const lightingLab = {
  note: '제시한 전구의 정격은 LED 10 W, 백열전구 60 W예요. 전구마다 단자에 꽂혀 있던 시간 동안 쓴 전력량을 더해요.',
  timeScales: [1, 60, 600],
  initialState: () => ({ led: 0, filament: 0, glow: 0 }),
  step(context) {
    const { state, dt } = context;
    for (const { id, watts } of lighting(context).use) {
      state[id] += watts * dt / 3600;
      if (id === 'filament') state.glow = approach(state.glow, watts ? 800 : 0, dt, .08);
    }
    return state;
  },
  zones: outlets.map(outlet => zone(outlet.id, '조명 단자', outlet.x, outlet.y)),
  parts: [
    ...outlets.map(outlet => part('socket-' + outlet.id, '같은 밝기 비교 장치', 'layer', outlet.x, 52, iron,
      { fixed: true, width: 17, height: 6 })),
    part('led', 'LED 전구', 'lamp', 24, 80, liquid, { width: 11, height: 12, snap: outlets.map(o => o.id) }),
    part('filament', '백열전구', 'lamp', 75, 80, gold, { width: 11, height: 13, snap: outlets.map(o => o.id) }),
  ],
  read(context) {
    const m = lighting(context);
    return [['경과 시간', round(m.minutes), '분'],
      ...m.use.flatMap(({ id, watts, wh }) => {
        const name = id === 'led' ? 'LED' : '백열전구';
        return [[name + ' 밝기', id === 'filament' ? round(context.state.glow, 0) : watts ? 800 : 0, 'lm'], [name + ' 누적 사용 시간', round(wh * 3600 / lamps[id]), '초'], [name + ' 사용 전력량', wh.toFixed(3), 'Wh']];
      })];
  },
  output(context) {
    return lighting(context).use.filter(({ outlet }) => outlet).flatMap(({ outlet }) => [
      mark('ball', outlet.x, 32, 21, 22, gold, { opacity: .22 }),
      ...[-8, 0, 8].map(offset => wire(outlet.x, 41, [outlet.x + offset, 24], gold)),
    ]);
  },
};

const questions = {
  sieve: [
    ['모래는 아래로 떨어지고 자갈은 체에 남았어요. 체의 구멍과 알갱이의 크기를 어떻게 비교할까요?', '구멍은 모래보다 크고 자갈보다 작아요.', '구멍은 모래와 자갈보다 모두 작아요.', '구멍은 모래와 자갈보다 모두 커요.'],
    ['콩과 조가 섞였어요. 체를 골라 조만 아래로 떨어뜨리려면 무엇을 확인할까요?', '조는 지나가고 콩은 걸러지는 구멍 크기', '체의 손잡이 길이', '체의 색깔'],
    ['아주 촘촘한 체를 썼더니 두 시료가 다 남았어요. 다음에는 무엇을 바꿔 볼까요?', '조금 더 큰 구멍이 있는 체', '시료를 담는 통의 색', '받침 통을 기울이는 방향'],
    ['큰 구슬은 남고 작은 구슬은 통과했어요. 이 실험에서 두 물질을 나눈 기준은?', '알갱이 크기', '녹는 양', '자석에 붙는 성질'],
  ],
  'magnet-sort': [
    ['자석을 가져가자 철 조각만 따라왔어요. 어떤 성질로 분리했나요?', '자석에 끌리는 성질', '물에 뜨는 성질', '체를 통과하는 성질'],
    ['플라스틱 조각 속 철 나사를 빠르게 찾아내려면 무엇을 가까이 움직이면 좋을까요?', '막대자석', '유리막대', '뚜껑'],
    ['같은 크기의 철 조각과 모래를 분리하려고 해요. 체로 잘 나뉘지 않는 까닭은?', '크기가 비슷해서 둘 다 통과하거나 둘 다 걸릴 수 있어요.', '체로 철이 녹기 때문이에요.', '모래가 체에 가까이 오면 커져요.'],
    ['자석을 여러 곳으로 옮기니 철 조각이 모였어요. 분리 장치에서는 어떻게 활용할까요?', '혼합물이 지나가는 길에 자석을 설치해 철을 모아요.', '물의 온도를 낮춰 철을 없애요.', '체의 색을 철과 같게 해요.'],
  ],
  layers: [
    ['기름과 물이 두 층으로 나뉘었어요. 아래 꼭지에서 먼저 나오는 액체는?', '아래층의 물', '위층의 기름', '항상 두 층이 반씩 섞인 액체'],
    ['식용유가 뜬 국물의 위층만 덜어내려면 어느 높이에 주걱을 댈까요?', '기름이 모인 윗부분', '그릇의 가장 아래', '그릇 밖'],
    ['흔든 직후 액체가 뿌옇게 섞여 보여요. 두 액체를 나누기 전에 할 일은?', '두 층이 생길 때까지 움직이지 않고 둬요.', '더 세게 흔들어요.', '계속 두 층을 막대로 저어요.'],
    ['아래쪽 액체는 거의 다 빠졌고 층의 경계가 꼭지에 가까워졌어요. 알맞은 행동은?', '꼭지를 닫아서 윗층이 함께 나오지 않게 해요.', '꼭지를 더 크게 열어요.', '먼저 받은 물을 다시 부어요.'],
  ],
  'salt-sand': [
    ['소금과 모래를 물에 넣고 거르자 모래만 거름종이에 남았어요. 소금은 어디에 있을까요?', '거름종이를 지난 물에 녹아 있어요.', '거름종이 위 모래 속에서 갑자기 생겨요.', '물에 넣는 순간 없어졌어요.'],
    ['맑은 소금물에서 고체 소금을 다시 얻으려면 어떤 변화를 이용할까요?', '물이 증발하는 변화', '소금물을 더 저어 주는 변화', '굵은 체에 소금물을 붓는 변화'],
    ['모래가 섞인 채 물부터 모두 증발시키면 어떤 일이 생길까요?', '모래와 소금이 같이 남아요.', '소금만 남아요.', '모래만 남아요.'],
    ['물에 녹는 흰 가루와 물에 녹지 않는 검은 가루를 나누려면?', '물을 넣고 검은 가루를 거른 뒤 물을 증발시켜요.', '물을 넣고 젓기만 해요.', '물을 넣자마자 증발시킨 다음 거름종이를 접어요.'],
  ],
  'clean-water': [
    ['모래 필터를 지난 물이 맑아 보여도 녹아 있는 소금은 어떻게 되나요?', '물에 녹은 상태로 필터를 함께 지나갈 수 있어요.', '모래가 모두 붙잡아 물에 아무것도 남지 않아요.', '물 속에서 모래로 변해요.'],
    ['흙탕물에서 흙 알갱이를 줄이려는 시설의 장치로 알맞은 것은?', '흙을 걸러 낼 수 있는 여과층', '햇빛을 차단하는 덮개 하나', '물에 색을 더하는 물감'],
    ['자갈과 모래 여과층을 같은 양의 흙탕물로 시험해요. 어떻게 비교하면 좋을까요?', '각 층을 지난 물의 탁도를 같은 방법으로 재요.', '두 물의 이름을 바꿔요.', '두 장치에 다른 양의 흙을 더 부어요.'],
    ['작은 부유물과 녹은 소금이 둘 다 섞였어요. 일반 여과로 먼저 무엇을 줄일 수 있나요?', '입자가 충분히 큰 부유물', '녹은 소금 전체', '두 물질을 모두 완전히 없애요.'],
  ],
  station: [
    ['운동장과 나무 그늘을 같은 시간에 쟀어요. 장소에 따라 따뜻함이 다른지 보여 주는 값은?', '기온', '풍향', '강수량'],
    ['운동장에 바람이 강하게 불 때 모둠 활동 장소를 정하려면 어떤 기록이 도움이 될까요?', '후보 장소의 풍속과 바람이 불어오는 방향', '온도계 몸통의 색', '나뭇잎 이름의 글자 수'],
    ['두 곳의 풍속을 비교하려면 어떤 방법이 알맞을까요?', '같은 높이에서 같은 풍속계로 재요.', '한 곳에서는 기온을, 다른 곳에서는 풍향만 재요.', '한 곳에서만 풍속을 두 번 읽어요.'],
    ['학교 축제 전에 비가 올 때의 대피 장소를 골라야 해요. 어떤 자료를 함께 확인하면 좋을까요?', '강수 예보와 이동할 길의 상태', '기압계 바깥 테두리 무늬', '한낮의 온도 기록만'],
  ],
  'dew-fog-cloud': [
    ['찬 판에서 물방울이 맺혔어요. 물방울은 어디에서 왔나요?', '공기 중 수증기가 차가워져 물방울이 되었어요.', '찬 판의 금속이 물로 바뀌었어요.', '공기 속 산소가 모두 물로 바뀌었어요.'],
    ['물이 새지 않는 차가운 병 겉에 물방울이 맺혔어요. 찬 판과 어떤 점이 같나요?', '차가운 표면 부근의 수증기가 응결해요.', '병에 구멍이 있어서 물이 빠져나와요.', '찬 표면이 언제나 습기를 없애요.'],
    ['이슬과 안개를 장소로 구분하면?', '이슬은 표면에 맺히고 안개는 지표 근처 공기 중에 떠 있어요.', '이슬과 안개는 모두 땅에만 맺혀요.', '이슬과 안개는 모두 우주에서 생겨요.'],
    ['높은 곳의 공기가 식어 작은 물방울이 떠 있게 되었어요. 지표 가까이의 안개와 공통점은?', '둘 다 공기 중 수증기가 식어서 작은 물방울이 생길 수 있어요.', '둘 다 땅에 붙어 있어요.', '둘 다 공기가 데워져 물이 모두 사라지는 현상이에요.'],
  ],
  'sea-breeze': [
    ['낮에 육지가 바다보다 빨리 따뜻해져 육지 공기가 올라가요. 지표 가까운 바람은?', '바다에서 육지로', '육지에서 바다로', '언제나 아래에서 위로만'],
    ['밤에 육지가 더 빨리 식어 바다가 더 따뜻한 조건에서 지표 바람이 바뀔 수 있어요. 어느 쪽으로 불까요?', '육지에서 바다로', '바다에서 육지로', '물속에서만 불어요.'],
    ['열등을 두 바닥의 중간에 두는 이유는 무엇인가요?', '같은 거리에서 비춰 다른 조건을 되도록 같게 하기 위해서', '육지 모형의 색을 똑같이 만들기 위해서', '공기를 실험대 밖으로 모두 보내기 위해서'],
    ['모래는 물보다 먼저 따뜻해지고 위의 공기가 올라갔어요. 바닥 가까운 공기는?', '상대적으로 서늘한 물 쪽에서 모래 쪽으로 이동해요.', '항상 모래에서 물 쪽으로만 이동해요.', '모래에서만 생기고 이동하지 않아요.'],
  ],
  'pressure-map': [
    ['지도에서 기압이 낮고 공기가 올라가는 쪽에서 구름이 많은 까닭은?', '높이 올라간 공기가 식으면 물방울이 생길 수 있어요.', '저기압 쪽은 햇빛이 없어서 공기가 모두 사라져요.', '기압이 낮으면 물방울이 항상 얼어요.'],
    ['예상 지도에서 한 마을이 습한 저기압 쪽에 놓였어요. 어떤 자료를 함께 확인할까요?', '구름과 강수 가능성', '땅의 이름과 표지판 모양', '지도의 전체 크기'],
    ['고기압 쪽과 저기압 쪽을 구별하는 관측값은?', '기압계로 잰 기압', '풍향계 색깔', '고도계의 글자 크기'],
    ['상대적으로 높은 기압에서 공기가 내려오는 곳은 어떤 날씨가 나타나기 쉬운가요?', '구름이 적고 맑은 날씨', '언제나 폭우가 오는 날씨', '반드시 눈이 내리는 날씨'],
  ],
  thermometer: [
    ['온도계 끝을 두 물에 대고 눈금이 멈춘 뒤 읽었어요. 어느 물이 더 따뜻한지 판단하는 근거는?', '같은 온도계에서 더 높은 온도가 나왔어요.', '비커가 더 커 보여요.', '물이 더 맑아 보여요.'],
    ['공기의 온도를 재고 싶어요. 온도계 끝을 어디에 두면 좋을까요?', '따뜻한 물체에 닿지 않게 공기 중에 둬요.', '차가운 물컵 안에 담가요.', '손으로 눈금 끝을 단단히 잡아요.'],
    ['온도계 끝을 물에 넣자 눈금이 움직여요. 언제 읽어야 하나요?', '눈금이 거의 변하지 않을 때', '물에 닿기 전', '처음 눈금이 변한 직후 바로'],
    ['비커 바닥은 열판 때문에 물보다 뜨거워요. 물의 온도를 재는 알맞은 방법은?', '온도계 끝을 물에 담그고 비커 바닥에는 닿지 않게 해요.', '온도계 끝을 비커 바닥에 눌러 대요.', '온도계를 비커 밖 테이블에 눕혀요.'],
  ],
  contact: [
    ['따뜻한 물통과 차가운 물통이 닿은 뒤 어떤 변화가 나타났나요?', '따뜻한 쪽은 식고 차가운 쪽은 데워져요.', '두 쪽이 모두 처음보다 차가워져요.', '두 쪽이 모두 처음보다 뜨거워져요.'],
    ['따뜻한 차에 찬 숟가락을 담갔어요. 열은 주로 어느 쪽으로 이동하나요?', '차에서 숟가락으로', '숟가락에서 차로', '어느 쪽으로도 움직이지 않아요.'],
    ['온도가 다른 두 물통에서 열 이동을 뚜렷하게 관찰하려면?', '두 물통을 닿게 해 시간에 따른 두 온도를 재요.', '두 물통 모두를 똑같이 가열해요.', '물통의 길이만 한 번 재요.'],
    ['두 물통의 온도 차이가 줄면서 온도의 변화도 느려졌어요. 무엇을 알 수 있나요?', '온도 차가 작아지면 두 물통 사이의 열 이동이 줄어요.', '온도 차가 줄면 따뜻한 쪽으로만 열이 가요.', '온도 차가 작아질수록 열 이동이 빨라요.'],
  ],
  conduction: [
    ['막대의 한쪽에 열원을 댔어요. 어느 위치의 온도가 먼저 올라갔나요?', '열원과 닿는 쪽 가까이', '열원과 가장 멀리 떨어진 쪽', '모든 위치가 동시에 올라갔어요.'],
    ['비슷한 금속 막대와 나무 막대에 같은 열을 주었어요. 더 빨리 달아오른 손잡이를 판단하는 근거는?', '같은 시간 뒤 손잡이 쪽 온도를 비교해요.', '두 막대의 색깔을 비교해요.', '열원의 이름이 긴 쪽을 골라요.'],
    ['열원이 막대에서 떨어져 있을 때 금속을 따라가는 직접 전도를 확인하려면?', '열원을 막대 끝에 닿게 하고 여러 곳의 온도를 재요.', '막대를 계속 공중에 띄워 둬요.', '온도계만 열원에 대요.'],
    ['금속 프라이팬 손잡이 안쪽이 먼저 뜨거워지고 먼 끝도 나중에 데워졌어요. 어떤 열 이동인가요?', '닿아 이어진 고체를 따라 열이 전도되었어요.', '팬의 금속이 통째로 이동했어요.', '손잡이에서 열이 생겨 팬 쪽으로만 갔어요.'],
  ],
  'heat-paths': [
    ['물통 아래를 가열하자 색 표지가 위로 올라갔어요. 무엇이 열을 함께 옮겼나요?', '움직이는 물', '물통의 글씨', '온도계의 눈금'],
    ['햇빛을 쬔 검은 종이가 따뜻해졌어요. 공기가 거의 없는 우주에서도 태양의 에너지가 오는 방식은?', '빛을 포함한 전자기파를 통한 복사', '우주 공간의 물이 돌며 옮기는 대류', '태양과 지구가 고체 막대로 이어져 생기는 전도'],
    ['따뜻해진 공기가 위로 올라가고 차가운 공기가 들어오는 모습을 표현한 방식은?', '대류', '고체 전도만', '물체가 움직이지 않는 반사'],
    ['복사열을 받는 판 사이에 가림판을 놓자 판의 온도 상승이 줄었어요. 무엇이 막혔나요?', '판에 바로 도달하는 빛과 복사 에너지의 일부', '물통 속에 들어 있는 물 전체', '옆 막대의 모든 전도열'],
  ],
  insulation: [
    ['같은 온도의 컵을 관찰했어요. 물의 온도를 오래 유지한 설계는 어떻게 확인하나요?', '같은 시간 동안 물 온도가 가장 적게 내려간 컵을 골라요.', '표면에 무늬가 가장 많은 컵을 골라요.', '맨 처음 들어 올린 컵을 골라요.'],
    ['얼음을 더 오래 보관하려면 어떤 설계를 시험할까요?', '열의 이동을 줄이는 두꺼운 덮개와 벽이 있는 상자', '주위의 따뜻한 공기가 바로 들어오는 열린 상자', '얼음을 따뜻한 판에 직접 붙이는 상자'],
    ['덮개를 씌운 효과만 알아보려면 어떤 두 경우를 비교해야 하나요?', '같은 컵과 시작 온도에서 덮개 유무만 달리해요.', '다른 컵에 다른 온도의 물을 담고 덮개도 다르게 해요.', '덮개가 같은 컵의 색만 바꿔요.'],
    ['단열재로 감싼 보온병의 물은 같은 시간 뒤 온도가 더 높았어요. 까닭은 무엇인가요?', '따뜻한 물에서 주위로 빠져나가는 열이 줄었어요.', '단열재에서 새 열이 계속 만들어졌어요.', '물의 온도가 실온으로 더 빨리 낮아졌어요.'],
  ],
  'resource-stocks': [
    ['같은 발전량을 여러 번 얻자 연료통과 햇빛의 공급이 어떻게 달라졌나요?', '연료통의 연료는 줄고 햇빛은 같은 조건에서 다시 이용할 수 있었어요.', '발전할수록 연료통이 저절로 채워졌어요.', '햇빛을 이용할 때마다 태양의 밝기가 바로 낮아졌어요.'],
    ['쓰는 속도에 비해 새로 생기는 시간이 매우 긴 자원의 예는?', '석탄이나 석유', '다음 날 다시 도달하는 햇빛', '조건이 맞으면 다시 부는 바람'],
    ['연료가 줄어드는 까닭을 비교하려고 해요. 어떤 값을 기록하면 좋을까요?', '발전 전후에 저장된 연료의 양', '연료통의 이름', '발전소의 벽 너비만'],
    ['같은 석탄을 발전소 두 곳에서 더 많이 쓰게 되었어요. 저장량에는 어떤 일이 생길까요?', '다시 채워지지 않는 동안 더 빨리 줄어요.', '쓸수록 새 석탄이 바로 생겨요.', '저장량은 사용량과 아무 관계가 없어요.'],
  ],
  'renewable-site': [
    ['햇빛 모듈을 그늘에서 밝은 곳으로 옮겼더니 출력이 늘었어요. 태양광 발전소 후보지로 유리한 곳은?', '같은 시간에 햇빛이 잘 드는 넓은 곳', '종일 벽의 그림자가 드는 곳', '험한 산이라는 이름이 있는 곳'],
    ['바람 발전소를 지으려면 두 후보지에서 어떤 값을 오래 재어 비교할까요?', '바람이 부는 시간과 풍속', '밤에 달이 둥근 횟수', '지도의 종이 두께'],
    ['수력 발전 장치에서 움직이는 물이 쓰이는 것처럼 풍력에서는 무엇이 발전기를 돌리는 데 쓰이나요?', '움직이는 공기', '움직이지 않는 벽', '정지한 풍향계의 색'],
    ['해안은 바람이 잘 불고 옥상은 해가 잘 들어요. 두 자료로 알맞은 발전소를 맞춘 것은?', '해안은 풍력, 밝은 옥상은 태양광', '해안은 태양광만, 밝은 옥상은 바람과 관계없이 풍력', '어디든 조건과 관계없이 똑같은 발전소'],
  ],
  reuse: [
    ['같은 수의 상자를 마련할 때 멀쩡한 상자를 다시 쓰면 어떤 값이 줄었나요?', '새로 꺼내야 할 원료의 양', '필요한 상자의 수', '같은 상자에 담을 수 있는 물건의 수'],
    ['쓰지 않는 물품을 새로 사지 않고 고쳐 쓰면 어떤 이점이 있나요?', '새 제품에 필요한 자원 사용을 줄일 수 있어요.', '이미 쓴 자원이 모두 땅속으로 돌아가요.', '모든 과정에서 에너지가 전혀 들지 않아요.'],
    ['모형에서 새 원료 사용과 재사용을 비교할 때 같게 맞출 것은?', '마련해야 하는 최종 제품 수', '두 방법의 새 원료 사용량', '이미 남아 있는 재사용품이 있는 자리'],
    ['한 학급에 파일 20개가 필요하고 멀쩡한 파일 12개를 재사용해요. 새로 사야 할 파일 수는?', '8개', '12개', '20개'],
  ],
  'efficient-home': [
    ['두 전구의 밝기가 같을 때 한 전구가 전기를 덜 썼어요. 효율적으로 쓴 근거는?', '같은 밝기에서 사용한 전력량이 적었어요.', '전구의 색이 더 화려해요.', '전선 길이가 가장 길어요.'],
    ['두 장치 중 같은 시원함을 만들면서 전력을 덜 쓰는 쪽을 고르면 어떤 점이 좋은가요?', '같은 일을 하는 데 에너지를 덜 써요.', '에너지가 전혀 필요하지 않아요.', '전기를 많이 써야만 시원해져요.'],
    ['두 조명 방식을 공정하게 비교하려면 어떤 조건을 맞춰야 하나요?', '비슷한 밝기와 같은 켜 놓은 시간', '전구 상자에 붙은 가격표', '전구 외관과 받침의 색'],
    ['햇빛이 충분한 시간에 창가 조명을 끄면 전기를 아낄 수 있는 까닭은?', '필요한 밝기를 햇빛으로 얻어 조명의 전기가 줄어요.', '창문이 전기를 새로 만들어 전구에 보내요.', '조명을 꺼도 계속 같은 전력량을 써요.'],
  ],
};

const item = (entry, offset) => {
  const [prompt, rightAnswer, ...distractors] = entry;
  const correct = offset % 3;
  distractors.splice(correct, 0, rightAnswer);
  return [prompt, distractors, correct];
};
function quest(id, title, mission, concept, guide, lab, ready) {
  const shift = id.length % 3;
  const [question, transfer, remedy, recheck] = questions[id].map((entry, index) => item(entry, shift + index));
  return { id, title, mission, concept, guide, question, transfer, remedy, recheck, lab: withHistory({ ...lab, ready }) };
}
function unit(key, title, storyTitle, opening, ending, quests) {
  return upperUnit({
    grade: 5, term: 2, key, title, storyTitle, opening, ending,
    source: { file: '천재교과서 정용재 외 초등 과학 5-2', pages: '공개 단원 목차' },
    quests,
  });
}

export const grade5Second = [
  unit('mixtures', '혼합물의 분리', '모래마을 분리 공방',
    '바닷가 조사대에서 여러 물질이 뒤섞였어요. 재료의 성질을 살펴 마을에서 필요한 물질을 다시 모아 주세요.',
    '혼합물을 귀중한 재료로 되돌렸어요. 체, 자석, 거름종이, 증발 접시가 일을 나누어 맡았네요.', [
      quest('sieve', '자갈과 모래 고르기',
        '받침에 체 하나를 올리고 위에서 시료 통을 기울이세요. 체를 흔들고 시료를 다시 담아 다른 체로 자갈과 모래가 각각 어디에 모이는지 비교해요.',
        '알갱이 크기에 맞는 체로 고체 혼합물을 분리할 수 있다.',
        '모래보다 큰 구멍과 자갈보다 작은 구멍이라는 두 조건을 모두 근거로 설명한다.',
        sieveLab, context => sieving(context).progress >= .75),
      quest('magnet-sort', '재활용장 철 조각 모으기',
        '막대자석을 부품에 가까이 천천히 움직여 보세요. 철과 플라스틱이 어떻게 달라지는지 확인해요.',
        '자석에 끌리는 정도가 다른 물질을 자석으로 분리할 수 있다.',
        '크기와 관계없이 철 조각만 자석 가까이에서 움직이는 모습을 근거로 재활용장 선별 장치와 연결한다.',
        magnetLab, ({ state }) => state.pieces.some(piece => piece.pole)),
      quest('layers', '물과 기름을 따로 담기',
        '받는 컵을 분리통 아래에 옮기세요. 꼭지 손잡이를 오른쪽으로 당기고 무엇이 먼저 나오는지 살펴요.',
        '서로 섞이지 않는 두 액체가 층을 이루면 층의 높이 차이를 이용해 어느 한 층부터 모을 수 있다.',
        '아래층의 물이 먼저 나오고 물과 기름의 경계가 꼭지 근처에 왔을 때 멈추면 기름이 덜 섞인다는 점을 확인한다.',
        layersLab, context => decant(context).drained >= 3),
      quest('salt-sand', '거름종이와 증발 접시 연결하기',
        '시료 컵에 물을 붓고 소금이 녹기를 기다려요. 거름종이 아래에 접시를 놓고 종이 위에서 컵을 기울여요. 거른 뒤 접시를 가열판으로 옮기고 다이얼을 돌려 데워요.',
        '소금은 물에 녹지만 모래는 녹지 않으므로 거름과 증발을 차례로 쓰면 각각 분리할 수 있다.',
        '거름종이에는 모래, 거른 액체에는 용해된 소금이 있다는 점과 물을 날려 소금을 다시 얻는 순서를 확인한다.',
        saltSandLab, ({ state }) => state.paperSand > 0 && state.dishSalt > .01 && state.vapor > 0),
      quest('clean-water', '여과 장치 고쳐 쓰기',
        '자갈, 모래, 천을 한 번에 하나씩 여과층 자리에 놓고 흙탕물 통을 위에서 기울여 여과액의 탁도와 녹은 물질의 양을 비교해요.',
        '여과층은 크기가 충분히 큰 입자를 줄일 수 있고, 녹은 물질을 분리하려면 물질의 성질에 맞는 다른 장치가 필요하다.',
        '물이 덜 탁해지는 현상과 액체 속에 녹아 있는 물질이 여과층을 통과할 수 있다는 근거를 구별한다.',
        cleanWaterLab, context => filtering(context).progress >= .75),
    ]),
  unit('weather', '날씨와 우리 생활', '바람길 마을의 날씨 방송',
    '운동장 축제를 앞두고 날씨 방송에 빈칸이 생겼어요. 관측 도구와 기압 지도로 장소마다 다른 날씨를 알아봐요.',
    '동네 곳곳의 날씨를 모아 축제 안내를 전했어요. 기록한 수치 덕분에 행사를 열 장소와 시간을 정할 수 있었어요.', [
      quest('station', '학교 주변의 기상 요소 재기',
        '온습도계, 풍향·풍속계, 우량계를 나무 그늘, 운동장, 강가 사이로 옮겨 측정값을 비교하세요.',
        '기온, 습도, 바람, 강수량은 날씨를 나타내는 요소이며 장소와 시간에 따라 달라진다.',
        '같은 시각과 높이처럼 비교 조건을 같게 두고 기상 요소 차이를 등굣길이나 행사 장소 결정과 연결한다.',
        stationLab, ({ parts }) => Boolean(weatherStation(parts.thermo) || weatherStation(parts.wind) || weatherStation(parts.rain))),
      quest('dew-fog-cloud', '차가운 곳에서 물방울 찾기',
        '수증기가 있는 공기 모형을 찬 판, 지표 가까운 공기, 높은 공기 자리로 옮기고 물방울이 생기는 위치를 비교해요.',
        '수증기가 응결해 생긴 물방울은 표면에 맺히면 이슬, 지표 가까운 공기에 떠 있으면 안개, 높은 공기에 떠 있으면 구름이 될 수 있다.',
        '세 현상의 공통점은 응결이다. 표면에 맺히는지와 공기 중에 떠 있는 높이를 근거로 구별한다.',
        condensationLab, context => cooling(context).visible > .08),
      quest('sea-breeze', '모래와 물 위의 바람 관찰하기',
        '열등을 모래와 물 바닥 사이에 두세요. 햇빛이 있을 때와 가림판을 옮겨 해가 진 뒤의 모형에서 지표 바람을 비교해요.',
        '육지와 바다가 따뜻해지고 식는 속도의 차이로 두 곳 사이에 공기 흐름이 생길 수 있다.',
        '따뜻해진 쪽의 공기가 올라가며 바닥 가까이에서는 주변 공기가 그쪽으로 들어오는 모습을 설명한다.',
        seaBreezeLab, context => Math.abs(breezing(context).flow) > .06),
      quest('pressure-map', '기압 지도로 구름 예보하기',
        '이동 기압계를 지도 위의 서쪽과 동쪽 마을로 옮겨 보세요. 압력과 구름이 하늘을 덮은 정도를 기록해요.',
        '저기압에서 습한 공기가 위로 올라가 식으면 구름이 생기기 쉽고, 고기압에서 내려오는 공기에서는 맑아지기 쉽다.',
        '기압과 구름의 관계를 관측값으로 표현하고, 공기 중 수증기 양도 구름 형성에 영향을 준다는 점을 설명한다.',
        pressureMapLab, ({ parts }) => Boolean(pressureReading(parts))),
    ]),
  unit('heat', '열과 우리 생활', '산장 보온 연구소',
    '산장에 가져갈 물이 가는 동안 너무 빨리 식어요. 온도계를 쓰고 열이 어느 곳으로 움직이는지 알아봐요.',
    '같은 시간에 잰 온도로 보온 장치를 골랐어요. 이제 산장에 도착하기 전까지 물의 온도를 더 오래 유지할 수 있어요.', [
      quest('thermometer', '세 비커의 온도 정확히 재기',
        '온도계의 끝이 물에 닿도록 세 비커에 옮겨 보세요. 눈금이 거의 멈췄을 때 값을 읽어요.',
        '물체가 따뜻하거나 차가운 정도를 온도로 나타낼 수 있으며 온도계로 측정한다.',
        '온도계 끝의 위치와 값이 일정해질 때까지 기다리는 조건을 확인한다.',
        thermometerLab, ({ parts, state }) => Math.abs(probeCup(parts)?.temp - state.temp) <= .3),
      quest('contact', '두 물통 사이의 열 따라가기',
        '따뜻한 물통을 찬 물통의 옆면 가까이 옮겨 접촉시킨 다음, 양쪽 온도가 어떻게 달라지는지 관찰해요.',
        '접촉한 두 물체의 온도가 다르면 열이 따뜻한 물체에서 차가운 물체로 이동한다.',
        '두 물체의 처음 온도와 시간이 지난 뒤 온도를 근거로 이동 방향을 판단한다.',
        contactLab, context => context.state.cold > 20.1),
      quest('conduction', '막대를 따라가는 열 찾기',
        '열원 집게를 막대 한쪽에 대고 온도 탐침을 막대 위 여러 위치로 옮겨 보세요. 금속과 나무도 같은 방법으로 비교해요.',
        '고체에서는 열이 따뜻한 부분에서 차가운 부분으로 전도되고 재료에 따라 열이 전해지는 정도가 다르다.',
        '열원으로부터 거리, 재료, 가열 시간을 조건으로 나누어 열 이동의 차이를 판단한다.',
        conductionLab, ({ parts, state }) => Boolean(monitoredRod(parts)) && state.probe > 22.05),
      quest('heat-paths', '움직이는 물과 열등의 빛 비교하기',
        '물통 아래에 가열판을 두어 물의 흐름을 보세요. 열등 스위치를 켜서 가림판이 없을 때와 불투명 가림판이 빛을 막을 때를 비교하세요.',
        '액체나 기체의 흐름으로 열이 이동하는 대류와 빛을 포함한 전자기파로 에너지가 전달되는 복사가 있다.',
        '물의 흐름과 열등에서 판까지 빛이 지나가는 길을 근거로 대류와 복사를 구분한다.',
        heatPathsLab, ({ state }) => state.plate > 22.1 || state.warmUp > .1),
      quest('insulation', '보온 컵에 뚜껑과 단열 띠 달기',
        '비교 컵에 단열 띠나 뚜껑을 끼워 보세요. 같은 시간 뒤 그대로 둔 컵과 온도를 비교해 더 오래 보온되는 컵을 만들어요.',
        '단열재와 뚜껑으로 열의 이동을 줄이면 물체의 온도를 더 오래 유지할 수 있다.',
        '두 컵의 처음 온도와 관찰 시간을 같게 하고, 단열 띠와 뚜껑을 하나씩 바꾸어 효과를 비교한다.',
        insulationLab, ({ state }) => state.result - state.reference > .1),
    ]),
  unit('resources', '자원과 에너지', '샘터마을의 자원 사용 지도',
    '샘터마을에 상자와 조명이 부족해요. 어떤 자원을 얼마나 쓰는지 알아보고 오래 쓰는 방법을 찾아 주세요.',
    '발전 장치를 놓을 자리와 조명 교체 계획을 정했어요. 상자도 필요한 만큼만 새로 만들어 자원을 절약했네요.', [
      quest('resource-stocks', '같은 출력으로 자원 변화 비교하기',
        '전선 끝을 연료 단자와 햇빛 단자에 번갈아 꽂으세요. 같은 시간 동안 발전한 뒤 연료와 발전량을 비교해요.',
        '석탄이나 석유처럼 보충되기까지 오랜 시간이 걸리는 자원은 쓰면서 줄며, 햇빛처럼 자연에서 다시 공급되는 에너지원도 있다.',
        '같은 출력과 시간을 비교 조건으로 두고 연료 저장량의 감소와 햇빛이 지속되는 차이를 설명한다.',
        stocksLab, ({ state }) => state.energy > .005),
      quest('renewable-site', '바람과 햇빛에 맞는 발전 위치 찾기',
        '태양광 발전판과 풍력 발전기를 지도 위 세 지형에 직접 놓고 각 발전기의 출력을 비교해요.',
        '햇빛, 바람, 물의 흐름 등 재생에너지에는 다양한 종류가 있으며 장소의 특성에 따라 알맞은 발전 방식이 달라진다.',
        '햇빛을 받는 정도와 풍속을 서로 구별해 각 발전장치가 높은 출력을 내는 장소를 관측 결과로 추천한다.',
        renewableLab, ({ parts }) => Boolean(siteAt(parts.solar) || siteAt(parts.wind))),
      quest('reuse', '같은 수의 상자를 자원 적게 써서 준비하기',
        '새 목재 통이나 다시 쓸 상자 통을 투입구에 놓으세요. 상자 10개를 모두 새로 만들 때와 재사용품을 함께 투입할 때 필요한 목재를 비교해요.',
        '같은 필요를 해결할 때 물건을 다시 쓰면 새 원료 사용을 줄일 수 있다.',
        '준비하는 상자 수를 같게 하고 새 목재 사용이 줄어드는 과정을 두 실행 기록으로 설명한다.',
        resourceReuseLab, context => { const m = packing(context); return m.usedOld + m.made === 10; }),
      quest('efficient-home', '같은 밝기의 조명 전력 비교하기',
        'LED 전구와 백열전구를 각각 다른 단자에 끼우세요. 밝기는 같은지, 같은 시간 동안 쓴 전력량은 다른지 읽어 봐요.',
        '같은 밝기를 만드는 데 전기 에너지를 덜 사용하는 장치는 에너지를 더 효율적으로 이용한다.',
        '광속과 사용 시간을 같게 두고 전력량을 비교한 결과를 가정과 교실의 에너지 절약 방법에 적용한다.',
        lightingLab, context => lighting(context).use.every(lamp => lamp.outlet && lamp.wh > .002)),
    ]),
];

