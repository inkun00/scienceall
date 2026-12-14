import { upperUnit } from './upperGrade.js';
import { relax, day, year, sliderCycle, orbitCycle, solarDiagram } from '../physics/grade6Models.js';

const source = { file: '천재교과서 과학 6-2 평가문제집(정용재 외)', pages: '공개 목차' };
const unit = (key, title, storyTitle, opening, ending, quests) =>
  upperUnit({ grade: 6, term: 2, key, title, storyTitle, opening, ending, source, quests });
const part = (id, label, kind, x, y, options = {}) => ({ id, label, kind, x, y, ...options });
const fixed = (id, label, kind, x, y, options = {}) => part(id, label, kind, x, y, { ...options, fixed: true });
const zone = (id, label, x, y, radius = 7) => ({ id, label, x, y, radius });
const near = (object, x, y, radius = 8) => Math.hypot(object.x - x, object.y - y) <= radius;
const bounded = (n, min, max) => Math.max(min, Math.min(max, n));
const degree = Math.PI / 180;
const answer = (prompt, correct, option1, option2, position = 0) => {
  const options = [option1, option2];
  options.splice(position, 0, correct);
  return [prompt, options, position];
};

// Tangent is undefined at the horizon, where a finite shadow is not readable.
function sunlight(solarTime, declination, latitude = 37.5) {
  const hourAngle = (solarTime - 12) * 15 * degree;
  const lat = latitude * degree;
  const dec = declination * degree;
  return Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(hourAngle)) / degree;
}
function daylight(declination, latitude = 37.5) {
  return 24 * Math.acos(bounded(-Math.tan(latitude * degree) * Math.tan(declination * degree), -1, 1)) / Math.PI;
}
const solarTime = x => 24 * (x - 10) / 80;
const declinationAt = x => Math.asin(Math.sin(23.44*degree) * Math.sin(2 * Math.PI * (x - 12) / 76)) / degree;
const astronomyNote = '북위 37.5°를 기준으로 지구의 대기 굴절과 지형을 생략한 모형입니다.';
function lampGeometry(lamp) {
  const dx = (58 - lamp.x) * 4;
  const dy = (76 - lamp.y) * 2;
  const distance = Math.hypot(dx, dy);
  return { distance, angle: Math.atan2(dy, Math.abs(dx)) / degree, strength: dy / distance * (110 / distance) ** 2 };
}

const seasons = unit('seasons', '계절의 변화', '시민 천문대의 태양 기록',
  '시민 천문대의 한 해 관찰 기록을 복원해요. 그림자와 빛, 지구 모형에서 단서를 찾아요.',
  '하루와 한 해의 관측값을 한 장에 넣었어요. 이제 태양이 높이 뜨는 계절과 그 까닭을 설명할 수 있어요.', [
  {
    id: 'solar-shadow', title: '태양 고도와 그림자 재기',
    mission: '태양시 손잡이와 자의 고리를 움직여 태양 고도와 그림자 길이를 한 쌍씩 기록해요.',
    concept: '태양 고도가 높을수록 같은 막대의 그림자가 짧아진다.',
    guide: '같은 높이의 막대를 관찰하고 그림자 길이가 짧아지는 방향을 태양 고도와 연결해 설명한다. 기온은 지표가 열을 얻고 잃은 결과라 최고점이 늦어질 수 있다.',
    question: answer('막대 그림자가 오전보다 짧아졌어요. 태양 고도는 어떻게 되었을까요?', '높아졌다', '낮아졌다', '언제나 같다', 1),
    transfer: answer('같은 운동장에서 같은 깃대의 오후 그림자가 더 길어졌다면?', '태양 고도가 낮아졌다', '깃대 높이가 낮아졌다', '태양 고도가 높아졌다'),
    remedy: answer('태양 고도만의 영향을 비교하려면 어떤 막대를 쓸까요?', '높이가 같은 막대', '매번 길이가 다른 막대', '밤에만 보이는 막대', 2),
    recheck: answer('같은 날 10시와 12시 중 고도가 더 높은 때의 그림자는?', '더 짧다', '더 길다', '언제나 길이가 같다', 1),
    lab: {
      ...sliderCycle('sun', day, 10, 80),
      parts: [
        part('sun', '태양 이동 손잡이', 'wheel', 37, 17, { axis: 'x', bounds: [10, 90, 17, 17] }),
        fixed('stick', '10 cm 그림자 막대', 'probe', 50, 63, { height: 19, color: '#593b35' }),
        fixed('plate', '그림자 관찰판', 'layer', 50, 75, { width: 84, height: 7, color: '#a9bfb3' }),
      ],
      read({ parts }) {
        const hour = solarTime(parts.sun.x);
        const altitude = sunlight(hour, 12);
        return [['모형 태양시', hour.toFixed(1), ' 시'], ['태양 고도', altitude.toFixed(1), '°'],
          ['그림자 길이', altitude > 0 ? (10 / Math.tan(altitude * degree)).toFixed(1) + ' cm' : '측정 불가'],
          ['관찰 조건', astronomyNote]];
      },
      output: ({ parts }) => solarDiagram(solarTime(parts.sun.x), 37.5, 12, 73, 18),
    },
  },
  {
    id: 'daylength', title: '계절별 남중 고도와 낮의 길이',
    mission: '지구 모형을 네 계절 자리에 옮겨 정오의 태양 고도와 하루 중 밝은 시간을 견줘요.',
    concept: '우리나라에서는 여름이 겨울보다 태양의 남중 고도가 높고 낮의 길이가 길다.',
    guide: '같은 위도에서 계절만 바꿀 때 남중 고도와 낮의 길이가 함께 달라지는 것을 두 관측값으로 설명한다.',
    question: answer('우리나라에서 남중 고도가 겨울보다 높은 여름의 낮 길이는?', '겨울보다 길다', '겨울보다 짧다', '계절 내내 같다', 2),
    transfer: answer('하짓날과 동짓날 중 해가 떠 있는 시간이 짧은 때는?', '동짓날', '하짓날', '두 날은 같다', 1),
    remedy: answer('낮의 길이를 계산하려면 어떤 시각 두 가지가 필요할까요?', '해 뜨는 시각과 해 지는 시각', '정오와 자정', '일기 예보가 시작하고 끝나는 시각'),
    recheck: answer('같은 장소에서 남중 고도가 낮은 겨울의 특징은?', '낮이 여름보다 짧다', '낮과 밤이 없어져요', '낮이 여름보다 길다', 1),
    lab: {
      ...sliderCycle('earth', year, 12, 76),
      note: '일 년을 가로 눈금으로 펼쳤어요. 춘분에서 출발해 하지, 추분, 동지를 거쳐 다시 춘분이 돼요.',
      parts: [
        part('earth', '기울어진 지구 모형', 'ball', 12, 63, { color: '#3b9ab5', axis: 'x',
          bounds: [12, 88, 63, 63], snap: ['spring', 'summer', 'autumn', 'winter'] }),
        fixed('sun', '태양', 'lamp', 50, 23, { color: '#f1ba43' }),
      ],
      zones: [zone('spring', '춘분', 12, 63, 5), zone('summer', '하지', 31, 63, 5),
        zone('autumn', '추분', 50, 63, 5), zone('winter', '동지', 69, 63, 5)],
      read({ parts }) {
        const declination = declinationAt(parts.earth.x);
        const hours = daylight(declination);
        return [['태양 남중 고도', sunlight(12, declination).toFixed(1), '°'],
          ['낮의 길이', hours.toFixed(1), ' 시간'], ['밤의 길이', (24 - hours).toFixed(1), ' 시간'], ['관찰 조건', astronomyNote]];
      },
      output({ parts }) {
        const lightWidth = 65 * daylight(declinationAt(parts.earth.x)) / 24;
        return [{ kind: 'layer', x: 50, y: 84, width: 65, height: 6, color: '#4d5782' },
          { kind: 'layer', x: 17.5 + lightWidth / 2, y: 84, width: lightWidth, height: 6, color: '#eebf53' }];
      },
    },
  },
  {
    id: 'heating-angle', title: '같은 빛을 받는 두 지표',
    mission: '램프의 높이를 직접 바꿔 두 지표에 비춰요. 같은 거리·시간과 비슷한 시작 온도에서 빛의 각도에 따른 변화를 비교해요.',
    concept: '높은 각도에서 같은 폭의 빛이 비치면 더 좁은 면적에 빛이 모인다.',
    guide: '램프 거리와 가열 시간이 같은 모형의 비교라는 조건을 확인한다. 실제 기온은 구름, 지표, 바람 등에도 영향을 받는다.',
    question: answer('같은 양의 빛이 좁은 면적에 모이면 그 면적의 가열은?', '더 강해지기 쉽다', '늘 더 약하다', '빛이 없어져 비교할 수 없다', 2),
    transfer: answer('동일한 손전등을 종이에 수직으로 비췄을 때와 비스듬히 비췄을 때, 어느 빛 무늬가 더 좁을까요?', '수직에 가깝게 비춘 쪽', '비스듬히 비춘 쪽', '두 무늬는 언제나 같다'),
    remedy: answer('빛의 각도 영향을 알아보려면 어떤 조건을 같게 두나요?', '램프와 판 사이 거리, 가열 시간', '가릴 종이의 무늬', '온도계에 쓰인 숫자의 색', 1),
    recheck: answer('같은 거리와 같은 시간에서 램프 각도를 낮추면 빛이 퍼진 면적은?', '더 넓어진다', '더 좁아진다', '완전히 사라진다'),
    lab: {
      parts: [
        part('lamp', '이동 램프', 'lamp', 32, 58, { bounds: [6, 94, 8, 60],
          snap: ['low', 'high'], color: '#ffce62' }),
        fixed('ground', '검은 지표 판', 'layer', 55, 78, { width: 80, height: 7, color: '#374553' }),
        fixed('sensor', '지표 온도계', 'probe', 58, 66, { color: '#446e93' }),
      ],
      zones: [zone('low', '낮은 고도', 32, 58), zone('high', '높은 고도', 52, 22)],
      note: '빛은 거리가 멀어질수록 퍼져요. 열용량 24 J/°C인 판이 주변 공기와 열을 주고받아요. 같은 시작 온도로 비교하려면 초기화하세요.',
      timeScales: [1,10,60],
      initialState: () => ({ temperature: 20 }),
      step({ parts, dt, state }) {
        // 1 W at 10 cm, normal incidence. Heat loss 0.2 W/K.
        state.temperature = relax(state.temperature, 20 + lampGeometry(parts.lamp).strength/.2, dt, 24/.2);
        return state;
      },
      ready({ time }) { return time >= 2; },
      read({ parts, time, state }) {
        const { distance, angle, strength } = lampGeometry(parts.lamp);
        const elapsed = time;
        const temperature = state?.temperature ?? 20;
        return [['빛 고도', angle.toFixed(0), '°'], ['램프와 지표 사이 거리', (distance / 11).toFixed(1), ' cm'],
          ['빛이 닿는 상대 면적', (1 / Math.sin(angle * degree)).toFixed(2), ' 배'],
          ['들어오는 빛', strength.toFixed(2), ' W'], ['가열 시간', elapsed.toFixed(1), ' 초'], ['지표 온도(모형)', temperature.toFixed(2), ' °C']];
      },
      output({ parts }) {
        const { angle } = lampGeometry(parts.lamp);
        const spread = Math.min(68, 16 / Math.sin(angle * degree));
        return [{ kind: 'beam', x: parts.lamp.x, y: parts.lamp.y, to: [58 - spread / 2, 74], color: '#f3b92b', opacity: 0.63 },
          { kind: 'beam', x: parts.lamp.x, y: parts.lamp.y, to: [58 + spread / 2, 74], color: '#f3b92b', opacity: 0.63 },
          { kind: 'layer', x: 58, y: 74, width: spread, height: 3, color: '#efc457', opacity: 0.8 }];
      },
    },
  },
  {
    id: 'axis-tilt', title: '기울어진 자전축을 놓아 보는 공전 모형',
    mission: '같은 위도에서 축을 곧게 세우거나 기울여 보세요. 여름과 겨울 위치에서 낮 길이가 어떻게 달라질까요?',
    concept: '자전축이 기울어진 지구가 태양을 공전하면 각 반구가 빛을 받는 각도와 시간이 달라진다.',
    guide: '지구와 태양의 거리를 계절 변화 원인으로 삼지 않는다. 공전 위치에 따라 기울어진 축과 태양빛이 이루는 관계를 살핀다.',
    question: answer('1년 동안 계절이 바뀌는 모형에서 반드시 남겨야 할 두 가지는?', '자전축의 기울기와 지구의 공전', '달의 기울기와 달의 크기', '지구의 바다와 육지 색', 1),
    transfer: answer('북반구가 태양 쪽으로 기울어진 때 남반구는?', '태양에서 멀어지는 쪽으로 기울어 있다', '북반구와 같은 쪽 계절이다', '빛이 지구 전체에 닿지 않는다'),
    remedy: answer('두 모형에서 지구의 공전 경로를 같게 두었어요. 비교하는 한 가지 조건은?', '축의 기울기', '태양의 색', '지구의 무게', 2),
    recheck: answer('자전축 기울기가 0°인 모형에서 공전 위치만 바꿀 때 낮 길이는?', '같은 위도에서 달라지지 않는다', '매번 두 배가 된다', '공전하는 동안 항상 0이다', 1),
    lab: {
      ...orbitCycle('earth', year, 50, 43, 28, 25),
      note: '지구는 원궤도를 돌아요. 축 기울기 손잡이의 왼쪽 끝은 0°, 오른쪽 끝은 90°예요.',
      parts: [
        part('earth', '공전 지구', 'ball', 22, 43, { snap: ['one','other'], color: '#4eaacf' }),
        fixed('sun', '태양', 'lamp', 50, 43, { color: '#eab746' }),
        part('axis', '축 기울기', 'wheel', 10, 85, { axis: 'x', bounds: [10,90,85,85],
          snap: ['straight', 'tilted'], color: '#6c608c' }),
      ],
      zones: [zone('one', '궤도 A', 22, 43), zone('other', '궤도 B', 78, 43),
        zone('straight', '곧은 축', 10, 85, 2), zone('tilted', '지구의 기울기', 30.836, 85, 2)],
      read({ parts }) {
        const tilt = (parts.axis.x-10)*90/80;
        const phase = Math.atan2((parts.earth.y-43)/25, (50-parts.earth.x)/28);
        const dec = Math.asin(Math.sin(tilt*degree)*Math.cos(phase))/degree;
        return [['축 기울기', tilt.toFixed(2), '°'],
          ['북위 37.5° 낮 길이', daylight(dec).toFixed(2), ' 시간'],
          ['남위 37.5° 낮 길이', daylight(dec, -37.5).toFixed(2), ' 시간']];
      },
      output({ parts }) {
        const angle = (parts.axis.x-10)*Math.PI/160;
        const dx = 6*Math.sin(angle), dy = 12*Math.cos(angle);
        const { x, y } = parts.earth;
        return [{ kind: 'wire', x: x-dx, y: y+dy, to: [x+dx, y-dy], color: '#f3f4e9' },
          { kind: 'beam', x: 50, y: 43, to: [x, y], color: '#f5c348', opacity: .5 }];
      },
    },
  },
]);

const simulation = '가상 모형의 비교값이며 실제 불이나 연기를 만들지 않아요.';
function ventilation(cover) {
  const gap = Math.max(0, Math.abs(cover.x-65)-3, Math.abs(cover.y-44)/2-1);
  return Math.min(1, (gap/9)**2);
}
function facility(parts) {
  const fossil = near(parts.combustor, 58, 27, 9), renewable = near(parts.solar, 83, 29, 9);
  const efficient = near(parts.led, 61, 73, 9);
  const demand = efficient ? 35 : 60;
  const fuelPower = !fossil ? 0 : renewable ? Math.max(0, demand - 40) : demand;
  const supplied = Math.min(demand, (renewable ? 40 : 0) + fuelPower);
  return { demand, fuelPower, supplied };
}
const combustion = unit('combustion', '물질의 연소', '맑은 공기를 되찾는 분석소',
  '마을의 공기 연구소에 관찰 자료가 모였어요. 가상 실험대에서 불이 유지되는 조건과 연소 뒤에 생기는 것을 찾아봐요.',
  '분석소가 연소의 증거와 공기를 지킬 방법을 전시했어요. 가상 실험 기록이 마을의 선택을 도와줍니다.', [
  {
    id: 'material-change', title: '모양 변화와 물질 변화 비교하기',
    mission: '분석소에서 여섯 표본을 확대해요. 얼음, 철, 종이에 나타난 변화를 짝지어 보세요.',
    concept: '물질의 상태·모양이 달라지는 경우와 새로운 물질이 생기는 경우를 구별할 수 있다.',
    guide: '녹은 얼음도 물이라는 점과, 철에 생긴 녹은 철과 다른 성질을 가진 물질이라는 점을 구별한다. 변화 전에 없던 증거를 말한다.',
    question: answer('얼음이 녹아서 물이 될 때 물질은 어떻게 되었나요?', '물의 상태가 바뀌었다', '철이 만들어졌다', '물과 다른 새 물질이 만들어졌다', 1),
    transfer: answer('종이를 찢은 조각이 여전히 종이인 것과 다른 예는?', '철에 붉은 녹이 생겼다', '점토를 눌러 모양을 바꿨다', '천을 잘랐다', 2),
    remedy: answer('새 물질이 생겼는지 알아볼 때 무엇을 비교하나요?', '변화 전과 후에 나타난 성질', '관찰자의 이름', '실험대 크기'),
    recheck: answer('물을 얼렸을 때와 철에 녹이 슬었을 때 중 새 물질이 생긴 것은?', '철에 녹이 슬었을 때', '물을 얼렸을 때', '두 경우 모두 언제나 똑같다', 1),
    lab: {
      note: '변화 전과 변화 뒤에 미리 채집한 두 표본을 함께 살펴봐요. 얼음이 녹거나 철이 녹스는 시간은 여기서 재지 않아요.',
      parts: [
        fixed('ice', '얼음-물 표본 접시', 'container', 28, 54, { color: '#78c9da', width: 23 }),
        fixed('metal', '철-녹 표본 접시', 'container', 72, 54, { color: '#9a634c', width: 23 }),
        part('lens', '표본 관찰 렌즈', 'lens', 50, 83, { color: '#6aaec0', snap: ['ice', 'metal'] }),
      ],
      zones: [zone('ice', '얼음과 물', 28, 54), zone('metal', '철과 녹', 72, 54)],
      read({ parts }) {
        if (near(parts.lens, 28, 54, 12)) return [['처음', '단단한 얼음'], ['나중', '흐르는 물'], ['물질', '전후 모두 물']];
        if (near(parts.lens, 72, 54, 12)) return [['처음', '회색 철 표면'], ['나중', '붉은 갈색 가루가 보임'], ['물질', '철과 성질이 다른 녹이 생김']];
        return [['관찰 위치', '렌즈를 표본 접시에 옮겨 보세요.']];
      },
      output({ parts }) {
        if (near(parts.lens, 28, 54, 12)) return [{ kind: 'block', x: 45, y: 27, width: 9, height: 12, color: '#b0e4ed' },
          { kind: 'liquid', x: 57, y: 29, width: 13, height: 5, color: '#70bace' }];
        if (near(parts.lens, 72, 54, 12)) return [{ kind: 'layer', x: 45, y: 27, width: 9, height: 9, color: '#82929c' },
          { kind: 'layer', x: 57, y: 27, width: 9, height: 9, color: '#9a452d' }];
        return [];
      },
    },
  },
  {
    id: 'oxygen-cover', title: '덮개 속 가상 불꽃 관찰하기',
    mission: '가상 촛불 위에서 덮개의 틈을 바꿔 산소 농도를 재요. 불이 꺼진 뒤에 열어 공기가 돌아오면 어떻게 되는지 확인해요.',
    concept: '연소에는 탈 물질, 산소, 불이 붙는 데 필요한 온도가 필요하다.',
    guide: '덮개가 공기 유입을 막은 모형에서 산소가 줄면 불꽃이 꺼진다는 근거로 연소와 산소를 연결한다.',
    question: answer('닫힌 덮개 아래의 가상 불꽃이 약해지는 까닭은?', '연소에 쓰이는 산소가 줄어든다', '유리가 연료를 만든다', '밖에서 바람이 덮개 속을 지나간다', 2),
    transfer: answer('탈 물질이 거의 다 사라지면 가상 불꽃은 어떻게 될까요?', '탈 물질이 부족해 꺼진다', '산소가 있어 저절로 커진다', '언제까지나 그대로다', 1),
    remedy: answer('덮개 조건만 비교하려면 무엇을 같게 둘까요?', '같은 가상 불꽃과 초기 공기 상태', '실험하는 장소의 이름', '표에 기록하는 날짜의 글씨 색'),
    recheck: answer('산소가 거의 없는 모형 공간에서 연소는 계속될까요?', '계속되기 어렵다', '항상 더 세게 계속된다', '연료의 색에 따라서만 달라진다', 1),
    lab: {
      parts: [
        fixed('candle', '가상 연소 받침', 'block', 65, 68, { color: '#fff0ca', height: 25 }),
        part('cover', '투명 공기 덮개', 'container', 29, 44,
          { width: 24, height: 40, color: '#81b5c6', snap: ['covered', 'parked'] }),
        fixed('gauge', '산소 관찰계', 'probe', 88, 68, { color: '#59699e' }),
      ],
      zones: [zone('covered', '덮은 공간', 65, 44, 2), zone('parked', '덮개 받침', 29, 44)],
      note: '가상 덮개가 들뜨면 틈으로 공기가 들어와요. 꺼지고 나서 공기가 다시 들어와도 스스로 켜지지 않아요. 비교하려면 초기화하세요.',
      initialState: () => ({ oxygen: 1, burning: true }),
      step({ parts, state, dt }) {
        const exchange = ventilation(parts.cover);
        const rate = exchange + (state.burning ? .018 : 0);
        if (!rate) return state;
        const equilibrium = exchange/rate;
        const oxygen = relax(state.oxygen, equilibrium, dt, 1/rate);
        if (state.burning && oxygen < .78) {
          const burnTime = Math.log((state.oxygen-equilibrium)/(.78-equilibrium))/rate;
          state.burning = false;
          state.oxygen = exchange ? relax(.78, 1, dt-burnTime, 1/exchange) : .78;
        } else state.oxygen = oxygen;
        return state;
      },
      ready: ({ state }) => state?.burning === false,
      read({ parts, state }) {
        const air = ventilation(parts.cover);
        return [['공기 유입', air === 0 ? '덮임' : air < 1 ? '틈이 있음' : '열림'],
          ['산소 상대량(모형)', ((state?.oxygen ?? 1)*100).toFixed(1), ' / 100'],
          ['가상 불꽃', state?.burning === false ? '꺼짐' : state?.oxygen < .9 ? '약해짐' : '켜짐'],
          ['실험 범위', simulation]];
      },
      output({ state }) {
        if (state?.burning === false) return [];
        const height = 5 + 12 * ((state?.oxygen ?? 1)-.78)/.22;
        return [{ kind: 'lamp', x: 65, y: 55-height/2, height, width: 7, color: '#f6a138' }];
      },
    },
  },
  {
    id: 'products', title: '연소 전과 후의 모형 시료 살피기',
    mission: '연소 전후의 기체를 두 병에서 분석하고 냉각판 온도를 같게 해서 응결량을 비교해요.',
    concept: '탄소와 수소를 포함한 초의 연료가 충분한 산소에서 타면 물과 이산화 탄소가 생긴다.',
    guide: '전후의 같은 항목을 비교하며 물과 이산화 탄소가 증가한다는 증거를 말한다. 연소하는 모든 물질에서 같은 생성물이 나타난다고 일반화하지 않는다.',
    question: answer('이 모형에서 연소 뒤 시료에서 더 많이 나타난 것은?', '수증기와 이산화 탄소', '물이나 기체가 모두 사라졌다', '산소만 새로 생겼다', 2),
    transfer: answer('전후 시료 모두 물이 조금 있었어요. 더 타당한 관찰 근거는?', '같은 분석기로 조사하니 연소 뒤에 물이 더 많았다', '처음 시료도 물이 있었으므로 변화를 볼 수 없다', '실험실 모양이 달라졌다'),
    remedy: answer('전후 시료를 공정하게 비교하는 방법은?', '같은 분석기로 물과 이산화 탄소를 각각 측정한다', '전후에 다른 장치로 서로 다른 기체만 잰다', '나중 시료만 살핀다', 1),
    recheck: answer('연소 뒤에 이산화 탄소가 늘고 산소가 줄었을 때 알 수 있는 것은?', '기체 성분이 변했다', '연소 전과 후가 완전히 같다', '불꽃에는 공기가 전혀 필요 없다'),
    lab: {
      parts: [
        fixed('before', '연소 전 시료', 'container', 27, 52, { color: '#95c6d2', width: 20 }),
        fixed('after', '연소 뒤 시료', 'container', 73, 52, { color: '#aaa0c4', width: 20 }),
        part('analyzer', '기체 분석 탐침', 'probe', 50, 82, { color: '#525e8e', snap: ['before', 'after'] }),
      ],
      zones: [zone('before', '시료 A', 27, 52), zone('after', '시료 B', 73, 52)],
      note: '보존한 두 시료를 비교해요. 기체마다 다른 기준을 쓰는 상대 눈금이에요. 탐침 반응에는 수 초가 걸려요.',
      initialState: () => ({ after: 0 }),
      step({ parts, dt, state }) {
        state.after = relax(state.after, near(parts.analyzer,73,52,9) ? 1 : 0, dt, 2);
        return state;
      },
      read({ parts, state }) {
        const after = near(parts.analyzer,73,52,9);
        if (!after && !near(parts.analyzer,27,52,9)) return [['시료', '같은 탐침을 두 시료에 대 보세요.']];
        const t = state?.after ?? Number(after);
        return [['시료', after ? '연소 뒤' : '연소 전'],
          ['탐침', Math.abs(t-Number(after)) < .01 ? '안정' : '변화 중'],
          ['물 상대량', Math.round(12+45*t)], ['이산화 탄소 상대량', Math.round(4+41*t)], ['산소 상대량', Math.round(95-45*t)]];
      },
      output({ parts, state }) {
        const x = near(parts.analyzer, 27, 52, 9) ? 27 : near(parts.analyzer, 73, 52, 9) ? 73 : 0;
        if (!x) return [];
        const amount = Math.round(3+6*(state?.after ?? Number(x===73)));
        return Array.from({ length: amount }, (_, index) => ({
          kind: 'ball', x: x - 7 + 7 * (index % 3), y: 31 - Math.floor(index / 3) * 6,
          width: 4, height: 5, color: index % 2 ? '#829dd8' : '#62bbb9',
        }));
      },
    },
  },
  {
    id: 'air-impact', title: '같은 일을 하며 배출량 줄이기',
    mission: '마을에 10 W 조명이 필요해요. 같은 날씨에서 발전기 구성을 바꿔 한 시간의 배출량을 줄이세요.',
    concept: '연소 과정의 이산화 탄소 증가와 미세먼지는 생태계와 생활에 영향을 줄 수 있다.',
    guide: '연소를 줄이는 절전과 연소 없는 전원은 배출을 줄일 수 있다. 모형은 작동 중 배출만 비교하며, 생산·설치까지 포함한 값이 아니라는 점을 구별한다.',
    question: answer('가상 단지에서 같은 조명을 유지하며 배출을 줄이는 방법은?', '필요 전력을 줄이고 연소 없이 얻은 전기를 쓴다', '조명을 더 오래 켠 채 같은 연료를 더 많이 쓴다', '장치의 색만 바꾼다', 1),
    transfer: answer('연료의 사용량을 줄이는 활동의 근거는?', '같은 일을 하면서 태우는 연료가 줄어 관련 배출도 줄 수 있다', '연료를 많이 태우면 공기가 늘 깨끗해진다', '연료의 질량과 배출은 어떤 관계도 없다', 2),
    remedy: answer('두 장치를 비교할 때 공급한 전기의 양도 기록하는 이유는?', '같은 일을 했는지 확인하려고', '발전 장치의 색을 구별하려고', '바람 부는 방향을 정하려고'),
    recheck: answer('장치 자체의 배출을 비교한 뒤 더 넓게 조사할 요소는?', '재료 생산과 설치 과정에서 생기는 배출', '실험 기록 종이의 색', '시설 이름의 길이', 1),
    lab: {
      parts: [
        part('combustor', '연료 발전 장치 모형', 'block', 21, 32, { color: '#aa7060', snap: ['fuel'] }),
        part('solar', '태양광 발전 장치 모형', 'card', 21, 52, { color: '#5368a2', snap: ['solar'] }),
        part('led', '고효율 조명 모듈', 'lamp', 21, 74, { color: '#eeb744', snap: ['light'] }),
        fixed('town', '시설 조명', 'lamp', 81, 61, { color: '#e1ad53' }),
      ],
      zones: [zone('fuel', '연료 전원 자리', 58, 27), zone('solar', '태양광 전원 자리', 83, 29), zone('light', '조명 자리', 61, 73)],
      note: '태양광을 먼저 써요. 연료 발전량 1 Wh당 배출량을 0.84 g으로 가정해요.',
      timeScales: [1,60,600],
      initialState: () => ({ fuel: 0 }),
      step({ state, parts, dt }) {
        state.fuel += facility(parts).fuelPower*dt/3600;
        return state;
      },
      read({ parts, state }) {
        const { demand, fuelPower, supplied } = facility(parts);
        return [['조명에 필요한 전력', demand, ' W'], ['공급한 모형 전력', supplied, ' W'],
          ['연소로 얻은 전력', fuelPower, ' W'], ['시간당 배출량', (fuelPower*.84).toFixed(1), ' g/h'],
          ['누적 배출량', ((state?.fuel ?? 0)*.84).toFixed(3), ' g']];
      },
      output({ parts }) {
        const wires = [];
        if (near(parts.combustor, 58, 27, 9)) wires.push(electricWire(58, 27, [81, 61], '#b17b5e'));
        if (near(parts.solar, 83, 29, 9)) wires.push(electricWire(83, 29, [81, 61], '#7d83bc'));
        const { supplied, demand } = facility(parts);
        if (supplied) wires.push(lightGlow(81,61,.7*supplied/demand));
        return wires;
      },
    },
  },
]);

const electricWire = (x, y, to, color) => ({ kind: 'wire', x, y, to, color });
const lightGlow = (x, y, intensity) => ({ kind: 'ball', x, y, width: 13, height: 15,
  color: '#ffd357', opacity: intensity });
const electricity = unit('electricity', '전기의 이용', '별빛 마을의 신호등을 살려라',
  '별빛 마을 광장의 저전압 신호등이 멈췄어요. 실험대에서 전구, 전원, 연결선을 살펴 고칠 방법을 찾아요.',
  '연결을 점검하고 전자석과 전력계까지 써 봤어요. 마을 안내판에 안전하고 알뜰한 전기 사용법이 추가됐어요.', [
  {
    id: 'closed-loop', title: '전선 끝을 이어 불 켜기',
    mission: '집게의 금속 끝을 전구 단자에 대 보세요. 한 끝만 연결한 때와 두 단자가 모두 이어진 때를 비교해요.',
    concept: '전지, 전선, 전구가 끊어진 곳 없는 하나의 길을 이루면 전구에 불이 켜진다.',
    guide: '전구의 두 단자와 전지의 두 극이 이어져야 한다. 전선 한 끝이 빠지거나 같은 전구 단자에 모이면 올바른 회로가 닫히지 않는다.',
    question: answer('전구에 불을 켜는 연결은?', '전지의 두 극에서 나온 전선을 전구의 서로 다른 단자에 하나씩 잇는다', '한 전선만 전구에 댄다', '두 전선을 전구의 같은 단자에 모은다', 1),
    transfer: answer('손전등 스위치를 껐을 때 전구 불이 꺼지는 까닭은?', '전기가 흐르던 길이 끊어지기 때문이다', '전지의 크기가 즉시 줄어서다', '전구가 더 밝아지기 때문이다', 2),
    remedy: answer('전구 불이 안 켜질 때 연결부터 확인하려면?', '전지의 두 극부터 전구의 서로 다른 두 단자까지 길을 각각 따라간다', '전구 유리의 색만 본다', '실험대의 위치만 바꾼다'),
    recheck: answer('켜진 회로의 전선 한 가닥을 전구에서 빼면?', '전기가 흐르는 길이 끊겨 전구가 꺼진다', '전구가 계속 같은 밝기로 빛난다', '전구가 더 밝아진다', 1),
    lab: {
      ...filament(p => loopCurrent(p)),
      note: '모형 전지는 1.5 V, 전구의 저항은 18 Ω이에요. 집게가 서로 다른 단자에 닿아야 전구에 전류가 흘러요. 같은 단자에 두 집게가 닿으면 합선되어 위험해요. 실제 전지로 따라 하지 마세요.',
      parts: [
        fixed('cell', '전지 모형', 'block', 19, 46, { height: 31, color: '#765b9a' }),
        fixed('bulb', '전구 모형', 'lamp', 81, 46, { color: '#c4cfd4' }),
        part('positive', '위쪽 집게', 'probe', 44, 29, { color: '#bb544a', snap: ['top', 'bottom'] }),
        part('negative', '아래쪽 집게', 'probe', 44, 67, { color: '#547eaa', snap: ['top', 'bottom'] }),
      ],
      zones: [zone('top', '전구 위 단자', 76, 32, 6), zone('bottom', '전구 아래 단자', 76, 60, 6)],
      ready({ parts }) { return loopClosed(parts); },
      read({ parts, state }) {
        const connected = [parts.positive, parts.negative].filter(pin).length;
        return [['전구에 닿은 전선', connected, ' 개'], ['회로', loopClosed(parts) ? '두 단자에 하나씩 연결됨' : connected === 2 ? '같은 단자 · 합선 위험' : '연결 길을 더 확인하세요'],
          ['전구 전류', (1000*loopCurrent(parts)).toFixed(1), ' mA'],
          ['전구', bulbReading(state?.heat ?? 18*loopCurrent(parts)**2)]];
      },
      output({ parts, state }) {
        const { positive, negative } = parts;
        const wires = [electricWire(23, 34, [positive.x, positive.y], '#bb544a'),
          electricWire(23, 58, [negative.x, negative.y], '#547eaa')];
        return [...wires, joint(76,32), joint(76,60), ...glow(state,81,46)];
      },
    },
  },
  {
    id: 'conductor', title: '회로의 빈 곳에 시험편 끼우기',
    mission: '회로의 빈 곳에 구리, 흑연, 플라스틱을 하나씩 놓고 같은 가변 저항 값에서 전류와 전구의 밝기를 비교해요.',
    concept: '전기를 잘 통하는 물질로 회로의 빈 곳을 이으면 전구에 전기가 흐른다.',
    guide: '같은 저전압 모형에서 회로의 연결, 시험편의 재료, 전구 반응을 확인한다. 흑연처럼 금속이 아니어도 전기를 통하는 예가 있다.',
    question: answer('빈 곳에 넣으니 전구가 켜진 시험편에 대해 알 수 있는 것은?', '그 시험편이 전기를 통했다', '그 시험편이 반드시 플라스틱이다', '그 시험편에서는 전기가 흐르지 않는다', 2),
    transfer: answer('금속처럼 보이지 않는 흑연으로도 전류가 흐를 수 있다는 결과는?', '전기를 통하는 물질은 금속으로만 이루어지지 않는다', '모든 플라스틱이 항상 전기를 잘 통한다', '모든 시험편에서 전기가 똑같이 흐른다'),
    remedy: answer('재료만 달리해서 비교하려면 무엇을 유지할까요?', '같은 전지, 전구와 회로', '매번 다른 전구와 전지', '시험편과 닿지 않는 연결', 1),
    recheck: answer('전선이 연결된 상태에서 플라스틱 시험편을 구리로 바꾸니 불이 켜졌어요. 어느 재료가 더 잘 통했나요?', '구리', '플라스틱', '관찰로 구별할 수 없다', 2),
    lab: {
      ...filament(p => conductorCurrent(p)),
      note: '양 끝이 따로 단자에 닿게 시험편을 놓아요. 전구 저항은 18 Ω, 시험편과 접점의 저항은 구리 1 Ω, 흑연 17 Ω으로 가정해요.',
      parts: [
        part('copper', '구리 시험편', 'layer', 19, 77, { color: '#ad6844', width: 16, rotatable: true, snap: ['gap'] }),
        part('graphite', '흑연 시험편', 'layer', 48, 77, { color: '#44495e', width: 16, rotatable: true, snap: ['gap'] }),
        part('plastic', '플라스틱 시험편', 'layer', 77, 77, { color: '#5fa5ac', width: 16, rotatable: true, snap: ['gap'] }),
        fixed('cell', '전지 모형', 'block', 16, 48, { color: '#6e5d94' }),
        fixed('bulb', '연결 확인 전구', 'lamp', 84, 48, { color: '#c4cfd4' }),
      ],
      zones: [zone('gap', '시험편 사이 단자', 50, 35, 6)],
      ready({ parts }) { return selectedMaterial(parts) !== null; },
      read({ parts, state }) {
        const material = selectedMaterial(parts);
        const milliamps = conductorCurrent(parts)*1000;
        return [['시험편', material ? parts[material].label : '하나만 단자에 끼워요'],
          ['전류(모형)', milliamps.toFixed(0), ' mA'],
          ['전구', bulbReading(state?.heat ?? 18*conductorCurrent(parts)**2)]];
      },
      output({ state }) {
        const wires = [electricWire(16, 42, [42, 35], '#ae6463'), electricWire(58, 35, [84, 42], '#ae6463'),
          electricWire(16, 55, [84, 55], '#5c7cb0')];
        return [...wires, joint(42,35), joint(58,35), ...glow(state,84,48)];
      },
    },
  },
  {
    id: 'series', title: '전지를 더 넣어 밝기 비교하기',
    mission: '전지 한 개와 두 개로 같은 전구를 켜 보세요. 연결 도선과 두 번째 전지를 바꿀 때 가변 저항 값은 같게 맞춰요.',
    concept: '같은 방향으로 직렬 연결한 두 전지는 전지 하나보다 전압이 높다.',
    guide: '같은 전구, 같은 급의 전지를 사용하고 다른 조건은 그대로 둔다. 두 전지용 전구를 가정한 저전압 모형이다.',
    question: answer('같은 모형 전지 두 개를 같은 방향으로 직렬에 이어 넣으면 전압은?', '전지 하나보다 높다', '전지 하나보다 낮다', '방향에 상관없이 같다', 2),
    transfer: answer('밝기가 전지 개수 때문에 달라졌는지 비교할 때에는?', '같은 전구와 같은 종류의 전지를 쓴다', '전지 개수와 전구를 함께 바꾼다', '전구와 관찰 거리를 모두 바꾼다', 1),
    remedy: answer('두 전지를 올바른 직렬 방향으로 놓으려면?', '한 전지의 한 극과 다른 전지의 반대 극이 이어지도록 놓는다', '전구는 빼고 전지를 실험대에 올린다', '두 전지를 같은 단자 하나에 올린다'),
    recheck: answer('전구를 그대로 두고 모형의 1.5 V 전지를 같은 방향으로 두 개 이어 넣었어요. 전체 전압은?', '3.0 V', '0 V', '1.5 V', 1),
    lab: {
      ...filament(p => seriesVoltage(p)/18),
      note: '빨간 점이 전지의 +극이에요. 전지를 180° 돌려 끼우면 두 전압이 서로 상쇄돼요. 연결 부품과 전지는 한 번에 하나씩만 끼워요.',
      parts: [
        fixed('first', '첫 1.5 V 전지', 'block', 20, 44, { color: '#876aac' }),
        fixed('bulb', '비교 전구', 'lamp', 83, 45, { color: '#d9dbda' }),
        part('second', '추가 1.5 V 전지', 'block', 36, 77, { color: '#876aac', width: 16, rotatable: true, snap: ['slot'] }),
        part('bridge', '전지 한 개용 연결 부품', 'layer', 66, 77, { color: '#9d7243', width: 16, rotatable: true, snap: ['slot'] }),
      ],
      zones: [zone('slot', '두 번째 연결 자리', 51, 44, 6)],
      ready({ parts }) { return seriesCells(parts) > 0; },
      read({ parts, state }) {
        const cells = seriesCells(parts);
        return [['회로에 연결된 전지', cells ? cells + ' 개' : '연결 자리 확인'], ['전압(모형)', seriesVoltage(parts).toFixed(1), ' V'],
          ['전구 전류', (seriesVoltage(parts)/18*1000).toFixed(1), ' mA'],
          ['전구 밝기', bulbReading(state?.heat ?? seriesVoltage(parts)**2/18)]];
      },
      output({ parts, state }) {
        const wires = [electricWire(24, 44, [43, 44], '#b85b4c'), electricWire(59, 44, [78, 44], '#b85b4c'),
          electricWire(16, 44, [16, 56], '#5483a9'), electricWire(16, 56, [80, 56], '#5483a9')];
        const a = (parts.second.rotation ?? 0)*degree;
        return [...wires, joint(43,44), joint(59,44), joint(23,44,'#f24434'),
          joint(parts.second.x+6*Math.cos(a), parts.second.y+12*Math.sin(a),'#f24434'), ...glow(state,83,45)];
      },
    },
  },
  {
    id: 'electromagnet', title: '전자석과 철 조각 시험하기',
    mission: '전자석으로 철 조각을 옮기는 장치를 시험해요. 감은 수에 따라 붙는 개수를 비교하고 전원을 끈 뒤에도 살펴보세요.',
    concept: '철심을 감은 코일에 전기가 흐를 때 전자석이 되고 전류를 끊으면 자석의 힘이 약해진다.',
    guide: '철심과 전류를 같게 한 모형에서 코일 감은 수를 바꿔 비교하고, 전원 연결 자체가 힘에 필요한 조건임을 확인한다.',
    question: answer('같은 코일을 끼운 채 전류를 끊으면 전자석의 힘은?', '약해진다', '항상 더 커진다', '전류와는 관계없다', 1),
    transfer: answer('철을 옮기는 공장 모형에서 집어 올린 철을 놓으려면?', '전자석의 전류를 끊는다', '전자석의 전류를 늘린다', '철을 더 가까이 끌어당긴다', 2),
    remedy: answer('코일 감은 수에 따른 차이를 비교하려면 어떤 조건을 같게 두나요?', '철심과 전류', '전류를 매번 다르게 둔다', '철심 크기를 매번 다르게 둔다'),
    recheck: answer('같은 전류를 흘린 두 모형에서 더 많이 감은 코일의 반응은?', '더 많은 철 조각이 끌려올 수 있다', '전자석의 힘이 언제나 사라진다', '전류가 없어진다', 1),
    lab: {
      note: '철 조각은 수직 안내대를 따라 움직여요. 감은 수와 전류가 클수록, 철심에 가까울수록 더 세게 당겨요. 철이 자성을 잃는다고 가정해요.',
      initialState: parts => ({ y: parts.iron.y, v: 0, current: 0, lifted: false, attached: false }),
      pose: ({ state }) => ({ iron: { y: state.y } }),
      step({ state, parts, dt, held, velocity }) {
        if (held === 'iron') {
          state.y = parts.iron.y;
          state.v = 0;
        } else if (state.lifted) state.v = velocity?.y ?? 0;
        state.lifted = held === 'iron';
        const turns = coilTurns(parts), target = coilCurrent(parts);
        // 1% of board height is 5 mm. Collisions with the stops are inelastic.
        const steps = Math.ceil(dt*500);
        for (let i = 0; i < steps; i++) {
          const h = dt/steps;
          state.current = relax(state.current, target, h, .01);
          if (state.lifted) continue;
          state.v += (1-magneticPull(turns,state.current,state.y))*9.81/.005*h;
          state.y = bounded(state.y + state.v*h,61,84);
          if (state.y === 61 || state.y === 84) state.v = 0;
          if (state.y === 61 && magneticPull(turns,state.current,state.y) >= 1) state.attached = true;
        }
        return state;
      },
      parts: [
        part('iron','철 조각','block',68,84,{ axis:'y', bounds:[68,68,61,84], width:5, height:6, color:'#596373' }),
        fixed('core', '철심', 'block', 68, 45, { color: '#84949d', height: 26 }),
        part('short', '10회 감은 코일', 'container', 25, 28, { color: '#bb8a4e', snap: ['core'] }),
        part('long', '20회 감은 코일', 'container', 25, 68, { color: '#a16e4e', snap: ['core'] }),
        part('plug', '저전압 전원 연결선', 'probe', 50, 80, { color: '#6976a4', snap: ['power'] }),
      ],
      zones: [zone('core', '철심 자리', 68, 45, 7), zone('power', '전원 접점', 85, 72, 6)],
      ready: ({ state }) => Boolean(state?.attached),
      read({ parts, state }) {
        const turns = coilTurns(parts);
        const current = state?.current ?? coilCurrent(parts);
        return [['코일 감은 수', turns, ' 회'], ['전류(모형)', current.toFixed(2), ' A'],
          ['철심과 철 조각 사이', ((parts.iron.y-61)*5).toFixed(1), ' mm'],
          ['자기력 / 무게', magneticPull(turns,current,parts.iron.y).toFixed(2), ' 배']];
      },
      output: () => [electricWire(68,59,[68,87],'#afb9c2')],
    },
  },
  {
    id: 'efficient', title: '전력계로 조명과 대기 전력 살피기',
    mission: '같은 광속의 LED와 백열전구를 재고 TV 플러그를 뺐을 때와 꽂았을 때를 비교해 절전 방법을 찾아요.',
    concept: '같은 일을 하는 데 쓰는 전력이 적거나 사용하지 않을 때 전원을 끄면 전기 사용량을 줄일 수 있다.',
    guide: '밝기가 같은 조명의 전력과 대기 전력을 관찰 자료로 든다. 실제 전기 기구의 이상이나 젖은 환경은 어른에게 알린다.',
    question: answer('같은 밝기를 낼 때 전력을 덜 쓰는 조명의 장점은?', '같은 시간 동안 전기를 덜 쓴다', '전력에 관계없이 전기를 똑같이 쓴다', '전기를 쓰기 위해 더 오래 켜야 한다', 1),
    transfer: answer('집에서 손상된 전선을 발견하면 어떻게 할까요?', '직접 만지지 않고 어른에게 알린다', '전선의 손상 부분을 손으로 잡는다', '물을 부어 고친다', 2),
    remedy: answer('조명의 효율을 비교할 때 무엇을 같게 두나요?', '밝기와 사용하는 시간', '전기를 쓰는 양을 먼저 강제로 같게 한다', '조명 색만 같게 확인한다'),
    recheck: answer('같은 밝기를 내는 모형 조명이 각각 9 W와 42 W를 사용했어요. 먼저 비교할 결과는?', '9 W 조명이 같은 시간에 전기를 덜 쓴다', '42 W 조명이 항상 더 적은 전기를 쓴다', '전력 수치가 전기 사용과 관계없다', 1),
    lab: {
      timeScales: [1,60,600],
      note: '세 기기가 일정한 전력으로 켜져 있어요. 실험이 시작된 뒤 각 기기가 소비한 전기 에너지를 비교해요.',
      parts: [
        fixed('regular', '조명 A', 'lamp', 20, 44, { color: '#ecb44d' }),
        fixed('efficient', '조명 B', 'lamp', 50, 44, { color: '#ecb44d' }),
        fixed('idle', '대기 중인 모형 기기', 'block', 80, 44, { color: '#6379a1' }),
        part('meter', '모형 전력계', 'probe', 50, 78, { color: '#50a7a1', snap: ['regular', 'efficient', 'idle'] }),
      ],
      zones: [zone('regular', '조명 A 측정', 20, 58), zone('efficient', '조명 B 측정', 50, 58), zone('idle', '대기 전력 측정', 80, 58)],
      ready({ parts }) { return [20, 50, 80].some(x => near(parts.meter, x, 58, 8)); },
      read({ parts, time }) {
        const x = [20, 50, 80].find(position => near(parts.meter, position, 58, 8));
        if (!x) return [['전력계', '읽을 기기에 옮겨요.']];
        const watt = { 20: 42, 50: 9, 80: 2 }[x];
        return [['같은 기준으로 잰 밝기', x === 80 ? 0 : 450, ' lm'], ['전력', watt, ' W'],
          ['누적 소비량', (watt*time/3600).toFixed(3), ' Wh'], ['1시간 사용하면', watt, ' Wh'], ['측정 범위', '가상 전력계입니다.']];
      },
      output({ parts }) {
        const x = [20, 50, 80].find(position => near(parts.meter, position, 58, 8));
        return x ? [electricWire(x, 47, [parts.meter.x, parts.meter.y], '#50a7a1')] : [];
      },
    },
  },
]);

const pin = p => [32,60].find(y => Math.hypot(p.x-76,(p.y-y)/2) < 2);
function loopClosed({ positive, negative }) {
  return Boolean(pin(positive) && pin(negative) && pin(positive) !== pin(negative));
}
// Both ends of the sample must touch their pads. x and y have a 2:1 scale.
function bridges(part, x, y) {
  const a = (part.rotation ?? 0)*degree;
  return [-8,8].every(d => {
    const end = d*Math.sign(Math.cos(a));
    return Math.hypot(part.x+end*Math.cos(a)-x-d, (part.y-y)/2+end*Math.sin(a)) <= 1.5;
  });
}
function selectedMaterial(parts) {
  const contact = ['copper', 'graphite', 'plastic'].filter(id => bridges(parts[id], 50, 35));
  return contact.length === 1 ? contact[0] : null;
}
function seriesCells({ second, bridge }) {
  const secondConnected = bridges(second, 51, 44);
  const bridgeConnected = bridges(bridge, 51, 44);
  return secondConnected === bridgeConnected ? 0 : secondConnected ? 2 : 1;
}
const seriesVoltage = p => seriesCells(p) === 1 ? 1.5 :
  seriesCells(p) === 2 && Math.cos((p.second.rotation ?? 0)*degree) > 0 ? 3 : 0;
const conductorCurrent = p => 1.5 / (18 + ({ copper: 1, graphite: 17 }[selectedMaterial(p)] ?? Infinity));
const loopCurrent = p => loopClosed(p) ? 1.5/18 : 0;
function filament(current) {
  const power = p => 18*current(p)**2;
  return {
    initialState: () => ({ heat: 0 }),
    step({ state, parts, dt }) {
      state.heat = relax(state.heat, power(parts), dt, .05);
      return state;
    },
  };
}
const glow = (state, x, y) => !state || state.heat < .001 ? [] :
  [lightGlow(x, y, state.heat/(.08+state.heat))];
const bulbReading = (watts) => watts < .005 ? '꺼짐' : watts < .075 ? '약하게 켜짐' : watts < .2 ? '켜짐' : '더 밝음';
const joint = (x,y,color='#b77954') => ({ kind: 'ball', x,y,width: 3,height: 6,color, depth: 28 });
const coilCurrent = p => coilTurns(p) && near(p.plug,85,72,3) ? .45 : 0;
// Simplified magnetic circuit with a finite effective gap at contact.
const magneticPull = (turns, current, y) => (turns*current/.45/(4+y-61))**2;
function coilTurns({ short, long }) {
  const hasShort = near(short, 68, 45, 8), hasLong = near(long, 68, 45, 8);
  return hasShort === hasLong ? 0 : hasLong ? 20 : 10;
}

const careers = unit('careers', '과학과 나의 진로', '미래 마을의 탐구 동료들',
  '미래 마을에서 더위와 많은 비로 불편하다는 소식이 들어왔어요. 여러 직업의 도구를 써서 문제를 조사하고 함께 일할 방법을 찾아요.',
  '직업이 서로 다른 동료가 각자 찾은 자료를 연결했어요. 내가 관심 있는 일에 과학을 쓰는 방법도 한 문장으로 기록했어요.', [
  {
    id: 'heat-survey', title: '환경 조사원이 되어 온도 지도 만들기',
    mission: '학교 앞에 그늘 쉼터를 만들 곳을 찾아요. 같은 시각과 거리에서 그늘·풀밭·아스팔트의 표면 온도를 재요.',
    concept: '측정 조건을 맞춘 자료는 미래의 더위 문제를 조사하고 해결 장소를 고르는 근거가 된다.',
    guide: '한 시각에 측정한 표면 온도는 그날의 공기 온도나 어느 때나 성립하는 수치와 구별한다. 여러 날 같은 방법으로 반복하면 더 타당하다.',
    question: answer('온도계로 학교에 그늘이 필요한 곳을 조사할 때 적절한 방법은?', '같은 시각에 여러 곳의 표면을 같은 방법으로 잰다', '가장 시원해 보이는 곳 하나만 잰다', '장소마다 측정 시간을 다르게 한다', 2),
    transfer: answer('내일 같은 조사를 다시 한다면 무엇을 함께 기록하면 좋을까요?', '측정 시각, 장소, 날씨', '친구들의 필기구 색만', '운동장에 붙어 있는 표지판 이름만'),
    remedy: answer('그늘과 아스팔트의 온도를 비교할 때 쓰는 도구는?', '같은 기준으로 읽는 온도계', '다른 단위로 쓰이는 저울', '물뿌리개', 1),
    recheck: answer('같은 시각에 그늘은 28°C이고 아스팔트는 44°C였어요. 이 자료를 가장 잘 설명한 것은?', '측정 당시 아스팔트 표면이 더 뜨거웠다', '이 마을의 공기는 언제나 44°C였다', '표면의 이름이 온도를 바꾼다', 2),
    lab: {
      parts: [
        fixed('shade', '나무 그늘', 'layer', 20, 54, { color: '#517d6a', width: 23, height: 11 }),
        fixed('grass', '햇빛 받는 풀밭', 'layer', 50, 54, { color: '#87a869', width: 23, height: 11 }),
        fixed('road', '아스팔트', 'layer', 80, 54, { color: '#6a6573', width: 23, height: 11 }),
        part('meter', '표면 온도계', 'probe', 50, 79, { color: '#ba7256', snap: ['shade', 'grass', 'road'] }),
      ],
      zones: [zone('shade', '그늘', 20, 52), zone('grass', '풀밭', 50, 52), zone('road', '아스팔트', 80, 52)],
      note: '표면 온도가 일정한 날을 가정해요. 접촉식 온도계는 측정 장소를 옮기면 새 온도에 차츰 가까워져요.',
      initialState: () => ({ temperature: 25 }),
      step({ parts, dt, state }) {
        const surface = surfaceAt(parts);
        state.temperature = relax(state.temperature, surfaceTemperature(surface), dt, surface ? 3 : 30);
        return state;
      },
      ready: ({ parts, state }) => Boolean(surfaceAt(parts) && Math.abs(state?.temperature - surfaceTemperature(surfaceAt(parts))) < .15),
      read({ parts, state }) {
        const surface = surfaceAt(parts);
        const goal = surfaceTemperature(surface);
        const temperature = state?.temperature ?? 25;
        return [['위치', parts[surface]?.label ?? '공기 중'], ['온도계', temperature.toFixed(1), ' °C'],
          ['눈금', Math.abs(temperature-goal)<.15 ? '안정' : '변화 중']];
      },
    },
  },
  {
    id: 'rain-design', title: '같은 비가 내린 마을 설계 비교하기',
    mission: '빗물이 덜 흘러나가는 마을을 설계해요. 정원 넓이를 바꾸고 같은 양의 비를 내려 눈금통을 비교해요.',
    concept: '설계 이전과 이후를 같은 비 조건에서 비교하면 물이 스며드는 공간의 효과를 살필 수 있다.',
    guide: '빗물 정원은 땅에 스며드는 양을 늘리고, 표면으로 흐르는 양을 줄일 수 있다. 빗물 양과 바닥 넓이가 같은 가상 모형의 비교임을 말한다.',
    question: answer('같은 비가 올 때 표면으로 흘러 나갈 물을 줄이는 설계는?', '물이 스며드는 빗물 정원 공간을 늘린다', '정원의 흙까지 불투수성 바닥으로 덮는다', '지도상의 빗물 색을 바꾼다', 1),
    transfer: answer('집 앞 공원에 물이 고이는 원인을 조사할 때 살펴야 할 자료는?', '얼마나 비가 왔고 바닥에 얼마나 스며들었는지', '주변 건물의 이름 글자 수', '비 오는 날 우산 색의 개수'),
    remedy: answer('바닥에 따른 차이만 보려면 무엇을 같게 두나요?', '같은 강수량과 바닥 크기', '강수량과 바닥 크기를 늘 다르게 둔다', '같은 관찰자 이름만 확인한다', 2),
    recheck: answer('30 L의 비 중 A에는 6 L, B에는 20 L가 스며들었어요. 같은 조건에서 표면으로 흐른 물이 적은 곳은?', 'B', 'A', '두 곳의 양을 비교할 수 없다', 1),
    lab: {
      parts: [
        fixed('rain', '가상 강우 모형', 'container', 72, 30, { color: '#83abc7' }),
        part('paving', '단단한 바닥 모형', 'layer', 26, 44, { color: '#81818b', width: 18, snap: ['surface'] }),
        part('garden', '빗물 정원 모형', 'layer', 26, 74, { color: '#829553', width: 18, snap: ['surface'] }),
      ],
      zones: [zone('surface', '같은 넓이의 시험 구역', 72, 67)],
      note: '1 m²에 시간당 30 mm의 비가 내려요. 땅이 젖을수록 물이 천천히 스며들어요. 바닥을 바꿔도 각 바닥의 기록이 남아요.',
      timeScales: [1,60,600],
      initialState: () => ({ garden: 0, paving: 0 }),
      step({ parts, state, dt }) {
        const id = rainSurface(parts);
        if (id) state[id] += dt;
        return state;
      },
      ready: ({ parts, state }) => (state?.[rainSurface(parts)] ?? 0) >= 2,
      read({ parts, state }) {
        const id = rainSurface(parts);
        if (!id) return [['시험 구역', '바닥 모형을 한 가지 놓으세요.']];
        const seconds = state?.[id] ?? 0;
        const rain = seconds/120;
        // Integrated Horton infiltration capacity in L/h, capped below rainfall.
        const [steady, excess] = id === 'garden' ? [12,18] : [1,4];
        const absorbed = steady*seconds/3600 + excess*.5*(-Math.expm1(-seconds/1800));
        return [['표면', parts[id].label], ['비가 내린 시간', seconds.toFixed(1), '초'],
          ['누적 강우량', rain.toFixed(3), ' L'], ['스며든 물', absorbed.toFixed(3), ' L'],
          ['흘러나간 물', (rain-absorbed).toFixed(3), ' L']];
      },
      output({ parts, time }) {
        if (!rainSurface(parts)) return [];
        return [64, 68, 72, 76, 80].map((x, i) => ({
          kind: 'ball', x, y: 34 + (time * 32 + i * 9) % 27, width: 2, height: 4, color: '#4da2c9',
        }));
      },
    },
  },
  {
    id: 'job-tools', title: '동료의 도구로 현장 단서 찾기',
    mission: '하천에서 표척 두 곳의 눈금, 모래에 찍힌 발자국과 수온을 조사해 동료의 현장 조사표를 완성해요.',
    concept: '서로 다른 일을 하는 사람들은 과학과 기술을 이용해 다른 종류의 증거를 얻고 문제 해결에 함께 쓴다.',
    guide: '한 직업을 한 도구로 정의하지 않는다. 필요한 자료가 무엇이며 해당 도구가 어떤 측정을 할 수 있는지 근거를 든다.',
    question: answer('어떤 곳에 빗물이 모이는지 조사하는 데 도움 되는 자료는?', '주변 여러 위치의 높이 차이', '도구의 상표를 알파벳으로 적은 목록', '안내판의 글자 수', 2),
    transfer: answer('물가 생물이 얼마나 다양한지 알려면 어떤 동료의 자료가 직접 도움이 될까요?', '생물을 관찰하고 종류를 확인한 자료', '물가까지의 버스 운행표만', '관찰 도구의 주문 날짜만', 1),
    remedy: answer('물의 상태를 알려 주는 자료와 하천 지형 자료는 왜 함께 쓸 수 있을까요?', '다른 증거들이 같은 문제의 서로 다른 부분을 알려 주어서', '둘은 이름도 수치도 완전히 같아서', '한 자료는 늘 참이고 다른 자료는 늘 거짓이라서'),
    recheck: answer('물고기가 줄어든 까닭을 살피는 팀이 먼저 할 일은?', '물의 상태, 서식지, 생물 관찰 자료를 함께 모아 비교한다', '친구 한 명의 추측만 기록한다', '다른 팀의 자료를 보지 않는다', 2),
    lab: {
      parts: [
        fixed('plot', '하천 조사 표본', 'layer', 72, 52, { color: '#92b8a8', width: 29, height: 13 }),
        part('scope', '생태 관찰 렌즈', 'lens', 24, 25, { color: '#78b3a8' }),
        part('level', '지형 측량자', 'probe', 24, 51, { color: '#cb9a51' }),
        part('water', '물 상태 센서', 'probe', 24, 77, { color: '#618fc1' }),
      ],
      note: '왼쪽은 보행로, 오른쪽은 물가인 하천의 모형이에요. 도구를 여러 개 놓거나 측정 위치를 바꿔 보세요.',
      initialState: () => ({ temperature: 25 }),
      step({ parts, state, dt }) {
        const wet = inPlot(parts.water) && parts.water.x >= 71;
        state.temperature = relax(state.temperature, wet ? 21.8 : 25, dt, wet ? 4 : 30);
        return state;
      },
      ready: ({ parts }) => ['scope','level','water'].some(id => inPlot(parts[id])),
      read({ parts, state }) {
        const rows = [];
        if (inPlot(parts.scope)) rows.push(['관찰 기록(예시)', Math.abs(parts.scope.x-72) < 4 ? '잠자리 유충 흔적' : '흔적 없음']);
        if (inPlot(parts.level)) rows.push(['보행로 기준 높이', (-bounded((parts.level.x-62)*2,0,42)).toFixed(1), ' cm']);
        if (inPlot(parts.water)) rows.push([parts.water.x >= 71 ? '물속의 온도계' : '공기 중의 온도계',
          (state?.temperature ?? 25).toFixed(1), ' °C']);
        return rows.length ? rows : [['현장', '도구를 하천에 대 보세요.']];
      },
      output: () => [{ kind: 'liquid', x: 78.5, y: 52, width: 15, height: 13, color: '#73b9d1' }],
    },
  },
  {
    id: 'career-plan', title: '문제·관찰·내 역할을 이어 조사 제안하기',
    mission: '미래 마을의 문제를 골라요. 기구·자료·동료를 조사대에 올리고 내가 맡을 일까지 연결해 마을 회의에 제안해요.',
    concept: '내가 관심 있는 진로를 필요한 해결 활동과 연결해 과학이 어떤 도움을 주는지 설명할 수 있다.',
    guide: '한 문제에도 여러 진로가 기여할 수 있다. 어떤 자료를 어떤 방법으로 확인하고 누구와 공유할지 자신의 말로 설명한다.',
    question: answer('과학과 내가 원하는 진로를 연결하는 설명의 예는?', '건축에 관심이 있어 계절별 빛이 창을 지나오는 양을 측정하고 교실 설계에 쓰고 싶다', '과학은 연구원만 사용할 수 있다', '직업 이름만 말하면 어떤 증거가 필요한지 알 수 있다', 1),
    transfer: answer('공연 기획에 관심 있는 사람이 마을 소음 문제에 기여하려면?', '위치별 소리를 재어 이웃과 공연 음량 계획을 세운다', '공연 날짜를 지운다', '소리를 조사하지 않고 가장 큰 소리만 낸다', 2),
    remedy: answer('관심 있는 일과 과학을 연결하려면 먼저 생각할 질문은?', '그 일을 하며 어떤 변화를 관찰하고 자료로 쓸 수 있을까?', '직업 이름의 첫 글자는 무엇일까?', '나는 어떤 색의 의자를 좋아할까?'),
    recheck: answer('빗물 문제를 맡은 팀에 내가 기여할 방법을 설명할 때 포함하면 좋은 것은?', '관심 있는 일, 알아볼 자료, 그 자료가 쓰일 곳', '관심 있는 일의 이름을 세 번 쓰기', '친구들 모두 같은 직업을 골라야 하는 까닭', 1),
    lab: {
      parts: [
        fixed('board', '내 조사 제안 보드', 'card', 72, 51, { color: '#9995bf', width: 34, height: 24 }),
        part('lighting', '창빛 관찰 장비', 'lamp', 25, 25, { color: '#f2bd51' }),
        part('noise', '소리 관찰 장비', 'probe', 25, 51, { color: '#8d7cb8' }),
        part('rain', '빗물 관찰 장비', 'container', 25, 77, { color: '#73a9c6' }),
      ],
      note: '조사 계획 활동이에요. 보드에 여러 기구를 함께 놓고 각 조사에 필요한 자료와 협력할 사람을 비교해요.',
      ready: ({ parts }) => proposals(parts).length > 0,
      read({ parts }) {
        const plans = {
          lighting: '창 방향별 밝기 기록 · 건축가와 공간 디자이너',
          noise: '장소별 소리 크기 비교 · 공연 기획자와 음향 기술자',
          rain: '장소별 물 높이와 배수 경로 · 조경가와 도시 설계자',
        };
        const chosen = proposals(parts);
        return chosen.length ? chosen.map(id => [parts[id].label, plans[id]]) : [['제안 보드', '관심 있는 도구를 놓아 보세요.']];
      },
    },
  },
]);

function positionedPart(parts, ids, x, y, radius) {
  const positioned = ids.filter(id => near(parts[id], x, y, radius));
  return positioned.length === 1 ? positioned[0] : null;
}
function rainSurface(parts) {
  return positionedPart(parts, ['paving', 'garden'], 72, 67, 8);
}
const inPlot = p => Math.abs(p.x-72) <= 14 && Math.abs(p.y-52) <= 7;
const surfaceAt = p => ['shade','grass','road'].find(id =>
  Math.abs(p.meter.x-p[id].x) < 11.5 && Math.abs(p.meter.y-p[id].y) <= 6);
const surfaceTemperature = id => ({ shade:28, grass:34, road:44 }[id] ?? 25);
const proposals = p => ['lighting','noise','rain'].filter(id =>
  Math.abs(p[id].x-72) <= 17 && Math.abs(p[id].y-51) <= 12);

export const grade6Second = [seasons, combustion, electricity, careers];
