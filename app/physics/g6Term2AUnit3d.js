export { sunPath } from './g6Term1BUnit3d.js';

export const lessons = {
  'solar-shadow': ['태양 고도와 그림자 재기', '태양시 손잡이를 움직여 8시, 12시, 16시 눈금 위에서 각각 놓으세요.', ['8시', '12시', '16시']],
  daylength: ['계절별 남중 고도와 낮 길이', '지구를 네 계절 받침에 놓아 보세요.', ['봄', '여름', '가을', '겨울']],
  'heating-angle': ['같은 빛을 받는 두 지표', '램프를 두 받침에 놓고 각각 5초 동안 비춰 보세요.', ['높은 자리 75°', '낮은 자리 30°']],
  'axis-tilt': ['자전축과 계절 변화', '각 지구본을 여름과 겨울 받침에 모두 놓아 보세요.', ['23.5° 여름', '23.5° 겨울', '0° 여름', '0° 겨울']],
  'material-change': ['표본의 변화 전후', '렌즈를 각 표본대에 놓고 확대 화면에서 변화 전후를 비교하세요.', ['얼음과 물', '철과 종이']],
  'oxygen-cover': ['덮개 속 가상 불꽃', '촛불을 덮고 살짝 들어 본 뒤 다시 덮으세요. 불꽃이 꺼지면 덮개를 치우세요.', ['틈을 열었을 때', '완전히 덮었을 때', '꺼진 뒤 열었을 때']],
  products: ['연소 전후 기체 분석', '두 시료병에 탐침을 놓고 물방울과 석회수 반응을 비교하세요.', ['연소 전', '연소 후']],
  'air-impact': ['같은 밝기로 마을 비추기', '두 자리에 발전기를 놓으세요. 화석 전원을 청정 전원으로 바꿔 보세요.', ['화석 전원 포함', '청정 전원만']],
};
export const toolsByQuest = {
  'solar-shadow': ['Time'], daylength: ['Earth'], 'heating-angle': ['Lamp'],
  'axis-tilt': ['Tilted', 'Straight'], 'material-change': ['Lens'],
  'oxygen-cover': ['Cover'], products: ['Probe'], 'air-impact': ['Fossil', 'Solar', 'Wind'],
};
export const stationLabels = {
  'solar-shadow': [], daylength: lessons.daylength[2], 'heating-angle': lessons['heating-angle'][2],
  'axis-tilt': ['여름', '겨울'], 'material-change': lessons['material-change'][2],
  'oxygen-cover': ['촛불'], products: lessons.products[2], 'air-impact': ['발전기 1', '발전기 2'],
};
export function record(quest, value) {
  const entries = lessons[quest][2].map((_, i) => typeof value?.entries?.[i] === 'string' ? value.entries[i] : '');
  return { entries, ready: entries.every(Boolean) };
}
const solarTickSpacing = .78;
const solarSnapRadius = .04;
export function solarShadowDial(x) {
  const position = Math.max(-solarTickSpacing, Math.min(solarTickSpacing, x));
  const tick = Math.round(position / solarTickSpacing) || 0;
  return Math.abs(position - tick * solarTickSpacing) < solarSnapRadius
    ? { position: tick * solarTickSpacing, tick: tick + 1 }
    : { position, tick: null };
}
export function createSolarShadowGesture() {
  let gesture;
  return {
    begin(position) { gesture = { start: position, position, tick: null, moved: false }; },
    move(x) {
      if (!gesture || !Number.isFinite(x)) return null;
      const dial = solarShadowDial(x);
      gesture.position = dial.position;
      gesture.tick = dial.tick;
      gesture.moved ||= Math.abs(dial.position - gesture.start) >= solarSnapRadius;
      return dial.position;
    },
    end(cancelled = false) {
      if (!gesture) return null;
      const { start, position, tick, moved } = gesture;
      gesture = undefined;
      return cancelled ? { position: start, tick: null } : { position, tick: moved ? tick : null };
    },
    reset() { gesture = undefined; },
  };
}
const rad = Math.PI / 180;
export function season(index, tilt = 23.5) {
  const declination = [0, tilt, 0, -tilt][index];
  return {
    altitude: 90 - Math.abs(37.5 - declination),
    daylight: 24 / Math.PI * Math.acos(-Math.tan(37.5 * rad) * Math.tan(declination * rad)),
  };
}
export function heating(angle, seconds, incident = 1000) {
  const projection = Math.sin(angle * rad);
  const irradiance = incident * projection;
  return { irradiance, area: 1 / projection, temperature: 20 + irradiance * Math.min(5, Math.max(0, seconds)) / 500 };
}
export function materialChange(sample) {
  if (sample === 'ice') return { newSubstance: false, evidence: '얼음 → 물 · 상태가 변해도 같은 물질' };
  return { newSubstance: true, evidence: sample === 'iron' ? '철 → 산화 철' : '종이 → 재와 기체' };
}
export const freshCandle = () => ({ oxygen: 21, lit: true });
export function stepCandle({ oxygen, lit }, cover, seconds) {
  const supply = cover === 'sealed' ? 0 : cover === 'ajar' ? 1 : 3;
  const consumption = lit && cover !== 'open' ? 1.2 : 0;
  const next = supply ? 21 - consumption / supply + (oxygen - 21 + consumption / supply) * Math.exp(-supply * seconds)
    : Math.max(15, oxygen - consumption * seconds);
  return { oxygen: next, lit: lit && next > 15.01 };
}
export function gasSample(after) {
  const water = after ? 4 : 1, co2 = after ? 3 : 0.04;
  return { water, co2, droplets: water >= 2, cloudy: co2 >= 1 };
}
export function generation(sources) {
  const energy = sources.length * 5;
  const emissions = sources.filter(s => s === 'Fossil').length * 5 * 0.84;
  return { brightness: Math.min(100, energy * 10), emissions, target: energy >= 10 };
}

export function createSupport(rapier, world, {x,y,z}) {
  return world.createCollider(rapier.ColliderDesc.cuboid(.17,.015,.17).setTranslation(x,y-.015,z));
}
export function createFoot(rapier, world, body) {
  // Movable group origins are at the bottom face of their base.
  return world.createCollider(rapier.ColliderDesc.cuboid(.085,.018,.085).setTranslation(0,.018,0)
    .setCollisionGroups(0x00020001), body);
}
