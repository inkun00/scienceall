export const heatLesson = {
  model: 'impacts',
  title: '폭염·가뭄 마을 조사',
  guide: '오른쪽 지붕의 손잡이를 끌고 시계를 눌러요. 도중에 바꿔도 돼요. 30분 뒤 온도 차이를 기록하고 마을의 피해를 연결해요.',
  zones: { Pond: '마른 연못', Roof: '뜨거운 지붕', Field: '시든 밭' },
  rows: [['Harvest', '수확량 감소', 'Field'], ['Habitat', '물고기 서식지 감소', 'Pond'], ['Health', '온열 질환 위험', 'Roof']],
};

export const HEAT_MINUTES = 30;
const shades = [0, 25, 50, 75, 100];

// Same roof and ambient temperature (32 °C), constant sunlight, linear heat
// loss. Sunlit and shaded areas approach 56 and 36 °C with a 20 min time
// constant. These illustrative parameters are not fitted to measurements.
// A segment closes at the instant the student releases the shade. Replaying
// the exact solution on every interval preserves heat across arbitrary edits.
function validSegments(s) {
  if (s.segments === undefined) return true;
  let last = 0;
  return Array.isArray(s.segments) && s.segments.length <= 720 &&
    s.segments.every(row => {
      if (!Array.isArray(row) || row.length !== 2) return false;
      const [end, shade] = row;
      if (!Number.isFinite(end) || end <= last || end > s.minutes || !shades.includes(shade)) return false;
      last = end;
      return true;
    });
}

export function heatTemperatures({ shade, minutes, segments = [] }) {
  let t = 0, right = 32;
  function expose(end, coverage) {
    const target = 56 - coverage * .2;
    right += (target - right) * -Math.expm1(-(end - t) / 20);
    t = end;
  }
  for (const [end, coverage] of segments) expose(end, coverage);
  expose(minutes, shade);
  return {left: 32 - 24 * Math.expm1(-minutes / 20), right};
}

export function heatReading(s) {
  const {left,right} = heatTemperatures(s);
  const {shade,minutes,segments} = s;
  return {shade, minutes, left:Math.round(left), right:Math.round(right),
    ...(segments?.length ? {segments:segments.map(([t,v])=>[t,v])} : {})};
}

function validRecord(row) {
  if (row?.minutes !== HEAT_MINUTES || !shades.includes(row.shade) || !validSegments(row)) return false;
  const { left, right } = heatReading(row);
  return left === row.left && right === row.right;
}

const same = (a,b) => a.shade===b.shade && JSON.stringify(a.segments??[])===JSON.stringify(b.segments??[]);
export function heatRecorded(s) {
  return s.minutes === HEAT_MINUTES && s.records.some(row=>same(row,s));
}
export function shadeLabel(row) {
  if (!row.segments?.length) return row.shade+'%';
  return row.segments.map(([t,v])=>v+'% ('+t.toFixed(1)+'분까지)').concat(row.shade+'%').join(' → ');
}

export function heatState(saved) {
  const s = saved?.heat;
  const records = [];
  if (Array.isArray(s?.records)) {
    for (const row of s.records.slice(-12)) {
      if (validRecord(row) && !records.some(r=>same(row,r))) records.push(heatReading(row));
    }
  }
  const valid = shades.includes(s?.shade) && Number.isFinite(s.minutes) &&
    s.minutes >= 0 && s.minutes <= HEAT_MINUTES && validSegments(s);
  const running = valid && s.running === true && s.minutes < HEAT_MINUTES;
  return { heat: {
    shade: valid ? s.shade : 0,
    minutes: valid ? s.minutes : 0,
    segments: valid ? s.segments?.map(([t,v])=>[t,v]) ?? [] : [],
    running, records,
  } };
}

export function heatReady(state) {
  return Array.isArray(state?.heat?.records) &&
    state.heat.records.some(row => validRecord(row) && row.right < row.left);
}

export function heatObservation(state) {
  const row = state.heat?.records?.at(-1);
  return validRecord(row) ? '모형 30분 뒤 · 그늘 0% '+row.left+' °C / '+shadeLabel(row)+' '+row.right+' °C' : '';
}

export function heatAction(state, action) {
  const s = state.heat;
  if (!s) return state;
  if (action?.type === 'heat-shade' && shades.includes(action.shade) && action.shade !== s.shade) {
    const minutes = s.minutes === HEAT_MINUTES ? 0 : s.minutes;
    const segments = minutes ? s.segments.slice() : [];
    if (minutes && (segments.at(-1)?.[0]??0)<minutes) segments.push([minutes,s.shade]);
    if (segments.at(-1)?.[1]===action.shade) segments.pop();
    return { ...state, heat: { ...s, shade: action.shade, minutes, segments } };
  }
  if (action?.type === 'heat-pause' && s.running)
    return { ...state, heat:{ ...s, running:false } };
  if (action?.type === 'heat-reset')
    return { ...state, heat:{ ...s, minutes:0, segments:[], running:false } };
  if (action?.type === 'heat-start' && !s.running) {
    const restart = s.minutes === HEAT_MINUTES;
    return { ...state, heat: { ...s, ...(restart ? {minutes:0,segments:[]} : {}), running: true } };
  }
  if (action?.type === 'heat-record' && s.minutes === HEAT_MINUTES && !heatRecorded(s)) {
    const records = [...s.records,heatReading(s)];
    if (records.length > 12) {
      // Keep at least one measured contrast when recording more controls.
      const index = records.slice(0,-1).findIndex(row=>row.left===row.right);
      records.splice(index<0 ? 0 : index,1);
    }
    return { ...state, heat: { ...s, records } };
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
