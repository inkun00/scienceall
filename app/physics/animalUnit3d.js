// Pure physics & biomechanics helpers for Grade 3 Term 1 Unit 2 (`g3-1-animals`, 동물의 생활).
// Keeps exact SI equations internally (via biology-motion.js) while presenting Grade-3-friendly
// measurements (cm, mm, 초, 장, 개, 힘 눈금 칸) without middle-school Newton (N) units.
import { G, clamp, fluidMotion, landMotion, lensScan } from './biology-motion.js';

export const CLASSIFY_SPECIMENS = {
  dragonfly: {
    id: 'dragonfly',
    index: 0,
    label: '잠자리',
    photoUrl: '/art/photos/dragonfly.jpg',
    hasWings: true,
    wings: 4,
    legs: 6,
    clue: '투명한 날개 4장과 가느다란 다리 6개가 보여요.',
    tray: 'wings',
  },
  snail: {
    id: 'snail',
    index: 1,
    label: '달팽이',
    photoUrl: '/art/photos/snail.jpg',
    hasWings: false,
    wings: 0,
    legs: 0,
    clue: '날개와 다리 없이 둥근 껍데기와 배발이 보여요.',
    tray: 'no-wings',
  },
  frog: {
    id: 'frog',
    index: 2,
    label: '개구리',
    photoUrl: '/art/photos/frog.jpg',
    hasWings: false,
    wings: 0,
    legs: 4,
    clue: '날개는 없고 길게 접히는 튼튼한 뒷다리가 보여요.',
    tray: 'no-wings',
  },
};

export const LAND_ANIMALS = {
  mole: {
    id: 'mole',
    index: 0,
    label: '두더지',
    part: '넓고 단단한 앞발',
    motionText: '땅속에서 흙을 뒤로 파내며 앞으로 나아가요.',
    duration: 3.2,
  },
  rabbit: {
    id: 'rabbit',
    index: 1,
    label: '토끼',
    part: '튼튼하고 긴 뒷다리',
    motionText: '몸을 웅크렸다 뒷다리로 힘껏 차올려 깡충깡충 뛰어 그루터기를 넘어요.',
    duration: 2.85,
  },
  earthworm: {
    id: 'earthworm',
    index: 2,
    label: '지렁이',
    part: '마디가 있는 부드러운 몸',
    motionText: '몸의 마디를 차례로 오므렸다 펴며 기어가요.',
    duration: 3.4,
  },
};

export const WATER_AIR_ANIMALS = {
  fish: {
    id: 'fish',
    index: 0,
    label: '물고기',
    part: '꼬리와 가슴 지느러미',
    medium: '물속',
    clue: '지느러미로 물을 좌우로 밀어 물속에서 헤엄쳐요.',
  },
  duck: {
    id: 'duck',
    index: 1,
    label: '오리',
    part: '발가락 사이 물갈퀴',
    medium: '수면 위·아래',
    clue: '물속에 잠긴 넓은 물갈퀴로 물을 뒤로 밀어 나아가요.',
  },
  butterfly: {
    id: 'butterfly',
    index: 2,
    label: '나비',
    part: '넓고 가벼운 날개',
    medium: '공중',
    clue: '양쪽 날개를 힘차게 펄럭여 공중으로 떠올라 날아가요.',
  },
};

export const HABITAT_SPECS = {
  mountain: {
    id: 'mountain',
    label: '바위산',
    animal: '산양',
    animalId: 'goral',
    envText: '가파른 바위 경사 · 튼튼한 발굽',
    clue: '산양은 단단한 발굽으로 가파른 바위 틈을 디디며 미끄러지지 않아요.',
    wrongHint: '이곳은 가파른 바위가 많아 발굽이 없으면 걷기 힘들어요.',
  },
  ice: {
    id: 'ice',
    label: '극지방',
    animal: '북극여우',
    animalId: 'arctic',
    envText: '매우 추운 눈밭(-25 °C) · 두툼한 털',
    clue: '북극여우는 두툼한 흰 털과 작은 귀로 몸의 열이 빠져나가는 것을 줄여요.',
    wrongHint: '이곳은 몹시 추운 얼음과 눈밭이에요. 두꺼운 털이 필요해요.',
  },
  desert: {
    id: 'desert',
    label: '사막',
    animal: '사막여우',
    animalId: 'fennec',
    envText: '뜨거운 낮 모래(42 °C) · 시원한 굴',
    clue: '사막여우는 큰 귀로 열을 내보내고 뜨거운 한낮에는 굴 속에서 쉬어요.',
    wrongHint: '한낮 모래가 아주 뜨거워요! 두꺼운 털이나 발굽보다 큰 귀와 굴 생활이 어울려요.',
  },
};

export function inspectAnimalWithLens(specimenId, magnification = 3) {
  const spec = CLASSIFY_SPECIMENS[specimenId];
  if (!spec) return null;
  const scan = lensScan(spec.index, clamp(magnification, 2, 5));
  return {
    ...spec,
    magnification: scan.scale,
    fieldMm: Number(scan.fieldMm.toFixed(1)),
  };
}

export function evaluateLandSample(animalId, elapsedSec) {
  const spec = LAND_ANIMALS[animalId];
  if (!spec) return null;
  const t = clamp(elapsedSec, 0, spec.duration);
  const raw = landMotion(spec.index, t, 1.0);
  if (animalId === 'mole') {
    const distanceCm = Number((raw.x * 100 * 1.4).toFixed(1));
    const digMarks = Number(clamp((raw.force / 3.0) * 4.5, 0, 10).toFixed(1));
    return { id: animalId, t, distanceCm, digMarks, primaryLabel: `앞발 파기 힘 ${digMarks}칸` };
  }
  if (animalId === 'rabbit') {
    const distanceCm = Number((raw.x * 100).toFixed(1));
    const heightCm = Number((raw.y * 100).toFixed(1));
    const peakCm = Number((raw.peak * 100).toFixed(1));
    return { id: animalId, t, distanceCm, heightCm, peakCm, primaryLabel: `최고 도약 높이 ${peakCm} cm` };
  }
  const distanceCm = Number((raw.x * 100 * 4.5).toFixed(1));
  const segGapMm = Number(((raw.segments[5] - raw.segments[4]) * 1000).toFixed(1));
  return { id: animalId, t, distanceCm, segGapMm, segments: raw.segments, primaryLabel: `마디 간격 ${segGapMm} mm` };
}

export function classifyReady(sorted, inspected) {
  return Object.values(CLASSIFY_SPECIMENS).every(({id,tray}) => inspected.has(id) && sorted[id] === tray);
}

export function habitatAt({x,z}, hx = .21, hz = .13) {
  if (z - hz < -1.07 || z + hz > .39) return null;
  return ['mountain','ice','desert'].find((_, i) => Math.abs(x - (i-1)*1.5) + hx <= .71) ?? null;
}

export function sensorTarget(point, animals) {
  let nearest = null, radius = .35;
  for (const [id, p] of Object.entries(animals)) {
    const distance = Math.hypot(point.x - p.x, point.y - p.y);
    if (distance < radius) { nearest = id; radius = distance; }
  }
  return nearest;
}

// Three hops. The model adjusts horizontal launch speed to land at the same
// footholds. Vertical impulse sets the time in air and peak height.
const hops = [
  { t0: 0, t1: .85, x0: -1.52, x1: -.78, arcH: .34 },
  { t0: .85, t1: 1.95, x0: -.78, x1: .72, arcH: .66 },
  { t0: 1.95, t1: 2.85, x0: .72, x1: 1.42, arcH: .32 },
];

export function rabbitHop(t, effort) {
  const hop = hops.find(h => t <= h.t1) ?? hops.at(-1);
  const vy = Math.sqrt(2 * G * hop.arcH) * clamp(effort,.8,1);
  const flight = 2 * vy / G;
  const support = (hop.t1 - hop.t0 - flight) / 2;
  const phase = clamp(t - hop.t0, 0, hop.t1 - hop.t0);
  const air = clamp(phase - support, 0, flight);
  const u = phase < support ? .24 * phase / support
    : phase < support + flight ? .24 + .58 * air / flight
      : .82 + .18 * (phase - support - flight) / support;
  const height = air >= flight ? 0 : vy * air - G * air ** 2 / 2;
  return { x: hop.x0 + (hop.x1 - hop.x0) * air / flight, height, u };
}

export function moleStroke(t, effort) {
  const phase = (t * 2.5) % 1;
  const inPower = phase >= .38;
  const burst = inPower ? Math.sin((phase - .38) / .62 * Math.PI) : 0;
  const force = 3 * effort * burst;
  return { phase, inPower, burst, force, speed: Math.max(0, force - 1.4) / 45 };
}

export function wormStep(t, k, effort) {
  const s = Math.sin(6.2 * effort * t + k * .58);
  const length = 1 + .46 * s;
  return { length, radius: 1 / Math.sqrt(length), speed: Math.max(0,s) * .008 * Math.PI * effort };
}

// Hydrostatic restoring force around the equilibrium waterline. At rest the
// displaced 1.2 L balances weight. A stroke adds a periodic vertical load.
export function duckHeave(offset, velocity, t, effort, dt) {
  const displaced = clamp(.0012 - .014 * offset, 0, .003);
  const restoring = G * (1000 * displaced - 1.2);
  const stroke = 1.8 * effort ** 2 * Math.sin(14 * effort * t);
  const next = velocity + (restoring + stroke - 7 * velocity) / 1.2 * dt;
  return {offset: offset + next * dt, velocity: next};
}

export function evaluateWaterAirSample(animalId, elapsedSec, effort = 1) {
  const spec = WATER_AIR_ANIMALS[animalId];
  if (!spec) return null;
  const t = clamp(elapsedSec, 0, 2.4);
  const raw = fluidMotion(spec.index, t, clamp(effort, .8, 1));
  // Convert SI thrust/lift to Grade-3 intuitive push marks (0 ~ 10 칸)
  const scaleFactor = animalId === 'butterfly' ? 1400 : 1.8;
  const pushMarks = Number((raw.thrust * scaleFactor).toFixed(1));
  const speedCmS = Number((raw.velocity * 100).toFixed(1));
  const distCm = Number((raw.x * 100).toFixed(1));
  const riseCm = Number((Math.max(0, raw.rise) * 100).toFixed(1));
  return {
    id: animalId,
    t,
    pushMarks,
    speedCmS,
    distCm,
    riseCm,
    liftGreaterThanWeight: animalId === 'butterfly' ? raw.lift > raw.weight : false,
  };
}

// Quadratic resistance of the submerged blade, C_d ≈ 1 and water 1000 kg/m³.
// Positive slip means the blade moves backward through the water.
export function paddleForce(areaCm2, slipMs) {
  return .5 * 1000 * areaCm2 / 10000 * slipMs * Math.abs(slipMs);
}

// A one-second motor cycle. Sweep 38 cm in 0.38 s, lift completely
// before the return, then lower in place. Linear timing is an ideal drive.
export function motorStroke(t) {
  const u=t%1;
  if (u<=.38) return { x:-u, height:.60 };
  if (u<=.50) return { x:-.38, height:.60+.42*(u-.38)/.12 };
  if (u<=.88) return { x:u-.88, height:1.02 };
  return { x:0, height:1.02-.42*(u-.88)/.12 };
}

export function bladeLoad(areaCm2, bladeSpeed, sledSpeed, submerged) {
  return paddleForce(areaCm2 * clamp(submerged, 0, 1), bladeSpeed - sledSpeed);
}

export function evaluateSwimGloveTrial(paddleId, gloveAreaCm2 = 250, elapsedSec = 4.0) {
  const areaCm2 = paddleId === 'webbed' ? clamp(gloveAreaCm2, 150, 350) : 100;
  const t = clamp(elapsedSec, 0, 5.0);
  const raw = fluidMotion(3, t, 1.0, areaCm2 / 10000);
  // Grade-3-friendly force scale: 100 cm² bare hand ≈ 2.0 칸, 250 cm² webbed glove ≈ 5.0 칸, 350 cm² ≈ 7.0 칸
  const pushMarks = Number(clamp((raw.thrust / 2.5), 0.5, 9.8).toFixed(1));
  const distanceCm = Number((raw.x * 100).toFixed(1));
  const speedCmS = Number((raw.velocity * 100).toFixed(1));
  return {
    paddleId,
    areaCm2,
    t,
    pushMarks,
    distanceCm,
    speedCmS,
    thrustN: raw.thrust, // SI value kept internally for Rapier impulse scaling
  };
}

