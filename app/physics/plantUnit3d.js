// Pure physics helpers for Grade 3 Term 1 Unit 3 (`g3-1-plants`, 식물의 생활).
// Reuses SI equations from biology-motion.js internally while presenting Grade-3-friendly
// measurements (mm, cm, g, 일, 힘 눈금 칸) without middle-school Newton (N) units.
import { DAY, clamp, fastener, pondPlant, stemWind, storedWater } from './biology-motion.js';

export const LEAF_SPECIMENS = {
  A: {
    id: 'A',
    label: 'A 잎 (목련)',
    serrated: false,
    tray: 'smooth',
    photoUrl: '/art/photos/leaf-smooth-a.jpg',
    clue: '잎 가장자리가 들쑥날쑥하지 않고 매끈하게 이어져요.',
  },
  B: {
    id: 'B',
    label: 'B 잎 (느티나무)',
    serrated: true,
    tray: 'teeth',
    photoUrl: '/art/photos/leaf-serrated-b.jpg',
    clue: '잎 가장자리에 뾰족뾰족한 톱니 모양이 줄지어 있어요.',
  },
  C: {
    id: 'C',
    label: 'C 잎 (동백나무)',
    serrated: true,
    tray: 'teeth',
    photoUrl: '/art/photos/leaf-camellia-c.jpg',
    photoCredit: '사진: Forest & Kim Starr (CC BY 3.0, 발췌)',
    photoSource: 'https://commons.wikimedia.org/wiki/File:Starr_070906-8731_Camellia_japonica.jpg',
    photoLicense: 'https://creativecommons.org/licenses/by/3.0/',
    clue: '잎 가장자리를 자세히 보면 물결처럼 이어지는 잔톱니가 보여요.',
  },
  D: {
    id: 'D',
    label: 'D 잎 (벚나무)',
    serrated: true,
    tray: 'teeth',
    photoUrl: '/art/photos/leaf-serrated-d.jpg',
    clue: '잎 가장자리를 따라 잔톱니가 촘촘하게 나 있어요.',
  },
};

export const POND_PLANTS = {
  cattail: {
    id: 'cattail',
    index: 0,
    label: '부들',
    zone: 'emergent',
    zoneLabel: '얕은 물에 뿌리내려 물 밖으로 높게 자람',
    clue: '바닥 흙에 뿌리를 내리고 길쭉한 잎과 꽃이 물 위로 높이 자라요.',
    targetY: 0.56,
  },
  lily: {
    id: 'lily',
    index: 1,
    label: '수련',
    zone: 'floating-leaf',
    zoneLabel: '뿌리는 바닥에, 잎은 수면에 뜸',
    clue: '긴 잎자루가 바닥에 뿌리내린 부분과 이어져 있고, 넓은 잎은 수면에 떠요.',
    targetY: 1.02,
  },
  hyacinth: {
    id: 'hyacinth',
    index: 2,
    label: '부레옥잠',
    zone: 'free-floating',
    zoneLabel: '잎은 물 위에 뜨고 뿌리는 물속에 늘어짐',
    clue: '잎자루 속 공기가 뜨는 데 도움을 줘요. 뿌리는 바닥에 닿지 않고 물속에 늘어져요.',
    targetY: 1.04,
  },
  vallisneria: {
    id: 'vallisneria',
    index: 3,
    label: '나사말',
    zone: 'submerged',
    zoneLabel: '바닥에 뿌리내려 물속에 완전히 잠겨 자람',
    clue: '바닥에 뿌리를 내리고 부드러운 띠 모양 잎이 물속에서 흔들리며 자라요.',
    targetY: 0.42,
  },
};

export function evaluateLeafInspection(leafId, magnification = 3) {
  const spec = LEAF_SPECIMENS[leafId];
  if (!spec) return null;
  const scale = clamp(magnification, 2, 5);
  return {
    ...spec,
    magnification: scale,
    fieldMm: Number((60 / scale).toFixed(1)),
  };
}

// The percentages describe CSS alignment, not source-image coordinates.
// Compensate for the scale so the source point under the crosshair stays fixed.
export function leafPhotoPosition({ id, magnification, offsetX, offsetY }) {
  const pan = id === 'C' ? 0.12 : 0.24;
  const at = (offset) => {
    const point = 0.5 + clamp(offset, -1, 1) * pan;
    return `${(100 * (point * magnification - 0.5) / (magnification - 1)).toFixed(1)}%`;
  };
  return `${at(offsetX)} ${at(offsetY)}`;
}

export function leafInTray(p, speed, halfWidth = .14, halfLength = .19) {
  if (speed > .1 || p.y < .052 || p.y > .14 || Math.abs(p.z + .42) + halfLength > .465) return null;
  if (Math.abs(p.x + 1.02) + halfWidth <= .69) return 'smooth';
  if (Math.abs(p.x - 1.02) + halfWidth <= .69) return 'teeth';
  return null;
}

// Approximate round jet. Direction is the unit vector normal to the fan.
export function windAtStem(speed, fan, direction, x, probeY = .89) {
  const dx = x - fan.x, dy = probeY - fan.y, dz = -fan.z;
  const along = dx * direction.x + dy * direction.y + dz * direction.z;
  if (along <= 0) return 0;
  const radius = .2 + .1 * along;
  const radialSq = Math.max(0, dx * dx + dy * dy + dz * dz - along * along);
  return speed * Math.min(1, 2 / along) * Math.exp(-radialSq / radius ** 2);
}

// Use the unrounded local speeds so the dial setting never substitutes for a measurement.
export function stemWindMatch(pine, dandelion) {
  const stronger = Math.max(pine, dandelion);
  const weaker = Math.min(pine, dandelion);
  if (weaker < 0.5) return 'weak';
  return (stronger - weaker) / stronger <= 0.05 + Number.EPSILON ? 'matched' : 'uneven';
}

export function evaluateStemWindPair(windSpeedMs, elapsedSec = 1.5) {
  const speed = clamp(windSpeedMs, 0, 6);
  const pine = stemWind(0, speed, elapsedSec);
  const dand = stemWind(1, speed, elapsedSec);
  return {
    windSpeedMs: speed,
    pineBendMm: Number((pine.bend * 1000).toFixed(2)),
    dandelionBendMm: Number((dand.bend * 1000).toFixed(1)),
    pineAngleRad: clamp(pine.bend * 1.8, 0, 0.08),
    dandelionAngleRad: clamp(dand.bend * 14.0, 0, 0.88),
  };
}

export const POND_LEVELS = { mud: .18, water: 1.08, rim: 1.22, frontTrayZ: .98, pondCarryZ: .14 };

// Keep the lower edge of the held model above the glass until the whole body crosses.
export function pondCarryTarget(requestedY, body, halfHeight, destinationZ, transferred) {
  const clearance = POND_LEVELS.rim + halfHeight + .045;
  const needsCrossing = Math.abs(body.z - destinationZ) > .07;
  const canCross = transferred || (requestedY >= clearance && body.y >= clearance - .015);
  return {
    transferred: canCross,
    y: canCross && needsCrossing ? Math.max(requestedY, clearance) : requestedY,
    cross: canCross && needsCrossing,
  };
}

// Equivalent displaced volumes for a pad, air sacs, or rooted specimen
// including its weighted root ball. Elevations use the tank model's datum.
const pondSections = {
  lily: [.048, .024, 700], hyacinth: [-.03, .10, 450],
  cattail: [-.26, .52, 1220], vallisneria: [-.20, .40, 1050],
};

export function pondLift(id, y, mass) {
  const [bottom, height, density] = pondSections[id];
  const submerged = clamp((POND_LEVELS.water - y - bottom) / height, 0, 1);
  const displaced = submerged * mass / density;
  return { submerged, lift: 1000 * 9.81 * displaced };
}

// Horizontal drag uses relative velocity. A rooted lily also has a restoring force.
export function pondCurrentForce(current, velocity, drag, rootOffset) {
  return drag * (current - velocity) - 8 * rootOffset;
}

export function evaluatePondBuoyancy(plantId, elapsedSec = 6) {
  const spec = POND_PLANTS[plantId];
  if (!spec) return null;
  const res = pondPlant(spec.index, elapsedSec);
  return {
    ...spec,
    heightCm: Number((res.z * 100).toFixed(1)),
    floatsAboveWeight: res.buoyancy >= res.weight * 0.95,
  };
}

export const DESERT_DRY_MASS_G = 300;
export const DESERT_SCALE_TOP = .175;

export function desertObservationClock(nowMs, startedAt, previewDay = null) {
  const liveDays = Number.isFinite(startedAt) ? clamp((nowMs - startedAt) / (DAY * 1000), 0, 7) : 0;
  return { liveDays, days: Number.isFinite(previewDay) ? clamp(previewDay, 0, 7) : liveDays };
}

export function desertScaleUnderPot(position, speed, upright, scaleCenters) {
  if (speed > .10 || upright < .96 || Math.abs(position.y - DESERT_SCALE_TOP) > .025) return -1;
  // Keep the entire pot base (radius .20) on the .80 x .70 pan.
  return scaleCenters.findIndex((x) => Math.abs(position.x - x) <= .20 && Math.abs(position.z) <= .15);
}

export function desertCanCompare([left, right]) {
  return (left === 0 && right === 1) || (left === 1 && right === 0);
}

export function desertScaleReadings(placements, waterGrams) {
  return [0, 1].map((scale) => {
    const samples = waterGrams.filter((_, i) => placements[i] === scale);
    return {
      mass: samples.length ? samples.reduce((sum, water) => sum + DESERT_DRY_MASS_G + water, 0) : null,
      water: samples.length === 1 ? samples[0] : null,
    };
  });
}

export function evaluateDesertWater(dayCount, relativeHumidity = 35) {
  const days = clamp(dayCount, 0, 7);
  const t = days * DAY;
  const humidity = clamp(relativeHumidity, 0, 100);
  const cactus = storedWater(0, t, humidity);
  const broad = storedWater(1, t, humidity);
  return {
    days: Number(days.toFixed(1)),
    cactusWaterG: Number(cactus.water.toFixed(1)),
    broadWaterG: Number(broad.water.toFixed(1)),
    cactusLostG: Number(cactus.evaporated.toFixed(1)),
    broadLostG: Number(broad.evaporated.toFixed(1)),
    broadWiltRatio: clamp(broad.evaporated / 65, 0, 1),
  };
}

export const FASTENER_BENCH = {
  mountX: -.75, mountZ: 0, handleRest: .55, marksPerUnit: 8.2,
  releaseHalfWidth: .34, releaseHalfDepth: .29,
};

export function fastenerPadFits(x, z) {
  const { mountX, mountZ, releaseHalfWidth, releaseHalfDepth } = FASTENER_BENCH;
  return Math.abs(x - mountX) <= releaseHalfWidth && Math.abs(z - mountZ) <= releaseHalfDepth;
}

export function evaluateFastenerPull(hookCount, pullMarks) {
  const hooks = [5, 15].includes(hookCount) ? hookCount : 0;
  pullMarks = hooks ? Math.max(0, pullMarks) : 0;
  // SI limit = hooks * 0.16 N (5 hooks -> 0.8 N ≈ 2.0 칸, 15 hooks -> 2.4 N ≈ 6.0 칸)
  const limitMarks = Number(((hooks * 0.16) / 0.4).toFixed(1));
  const sim = fastener(hooks, pullMarks * 0.4, 1.0);
  return {
    hooks,
    pullMarks: Number(pullMarks.toFixed(1)),
    limitMarks,
    detached: hooks > 0 && sim.detached,
    extensionCm: Number((sim.extension * 100).toFixed(3)),
  };
}
