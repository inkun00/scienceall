export const heatLesson = {
  model: 'impacts',
  title: '폭염·가뭄 마을 조사',
  guide: '한쪽 지붕에 그늘막을 펼쳐 온도 차이를 기록하세요. 마을에서 세 장의 카드를 알맞은 곳에 놓으세요.',
  zones: { Pond: '마른 연못', Roof: '뜨거운 지붕', Field: '시든 밭' },
  rows: [['Harvest', '수확량 감소', 'Field'], ['Habitat', '물고기 서식지 감소', 'Pond'], ['Health', '온열 질환 위험', 'Roof']],
};

export const HEAT_MINUTES = 30;
const shades = [0, 25, 50, 75, 100];

// Same roof and ambient temperature (32 °C), constant sunlight, linear heat
// loss. Sunlit and shaded areas approach 56 and 36 °C with a 20 min time
// constant. These illustrative parameters are not fitted to measurements.
export function heatReading({ shade, minutes }) {
  const rise = 1 - Math.exp(-minutes / 20);
  return {
    shade,
    minutes,
    left: Math.round(32 + 24 * rise),
    right: Math.round(32 + (24 - 20 * shade / 100) * rise),
  };
}

function validRecord(row) {
  if (row?.minutes !== HEAT_MINUTES || !shades.includes(row.shade)) return false;
  const { left, right } = heatReading(row);
  return left === row.left && right === row.right;
}

export function heatState(saved) {
  const s = saved?.heat;
  const records = [];
  if (Array.isArray(s?.records)) {
    for (const row of s.records.slice(-shades.length)) {
      if (validRecord(row) && !records.some(r => r.shade === row.shade)) records.push(heatReading(row));
    }
  }
  const valid = shades.includes(s?.shade) && Number.isFinite(s.minutes) &&
    s.minutes >= 0 && s.minutes <= HEAT_MINUTES;
  const running = valid && s.running === true && s.minutes < HEAT_MINUTES;
  return { heat: {
    shade: valid ? s.shade : 0,
    minutes: valid && (running || s.minutes === HEAT_MINUTES) ? s.minutes : 0,
    running, records,
  } };
}

export function heatReady(state) {
  return Array.isArray(state?.heat?.records) &&
    state.heat.records.some(row => validRecord(row) && row.shade > 0);
}

export function heatObservation(state) {
  const row = state.heat?.records?.at(-1);
  return validRecord(row) ? `모형 ${row.minutes}분 뒤 · 그늘 0% ${row.left} °C / ${row.shade}% ${row.right} °C` : '';
}

export function heatAction(state, action) {
  const s = state.heat;
  if (!s || s.running) return state;
  if (action?.type === 'heat-shade' && shades.includes(action.shade) && action.shade !== s.shade) {
    return { ...state, heat: { ...s, shade: action.shade, minutes: 0 } };
  }
  if (action?.type === 'heat-start') {
    return { ...state, heat: { ...s, minutes: 0, running: true } };
  }
  if (action?.type === 'heat-record' && s.minutes === HEAT_MINUTES &&
      !s.records.some(row => row.shade === s.shade)) {
    return { ...state, heat: { ...s, records: [...s.records, heatReading(s)] } };
  }
  return state;
}

export function stepHeat(state, seconds) {
  const s = state.heat;
  if (!s?.running || !Number.isFinite(seconds) || seconds <= 0) return state;
  const elapsed = s.minutes + seconds * 5;
  const running = elapsed < HEAT_MINUTES - 1e-9;
  return { ...state, heat: { ...s, minutes: running ? elapsed : HEAT_MINUTES, running } };
}
