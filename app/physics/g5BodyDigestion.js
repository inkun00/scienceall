export const title = '씹은 횟수와 영양소 흡수'
export const question = '같은 시간이 지났을 때 어느 쪽에서 포도당이 더 많이 흡수됐나요? 녹말과 소화액이 닿는 면을 떠올려 까닭을 설명해 보세요.'
export const guideItems = [
  '아래턱을 위로 끝까지 밀고 놓으면 한 번 씹어요. 모형에서 씹은 횟수만 바꿔 두 번 관찰해요.',
  '노란 덩어리는 음식 속 녹말이에요. 잘게 나누면 소화액이 닿을 수 있는 면이 넓어져요.',
  '녹말이 포도당(청록색 구슬)으로 분해되면 작은창자 벽을 거쳐 혈액으로 흡수돼요.',
  '처음 녹말을 12칸으로 잡았어요. 한 칸이 분해되면 구슬 하나로 나타내요. 시간과 양은 비교용 모형 값이에요.',
  '삼킨 뒤 모형 시간 12칸(약 12초)에서 멈춰요. 그 뒤 큰창자에서는 남은 내용물에서 물을 더 흡수해요. 물의 양은 세지 않아요. 실제 음식은 잘 씹어 먹어요.',
  '기관을 펼쳐 보였어요. 입에서 시작되는 녹말의 소화도 작은창자에서 한꺼번에 나타내요.',
]

export const dose = 12
export const gutEntry = 4
export const stopTime = 12
export const transferDelay = 2
const maxBites = 3
const contact = .92

// Each cut exposes two new faces of an initially cubic portion.
// Successive grids are 1×1, 2×1, 2×2 and 3×2.
export function cuts(count) {
  return [1 + Math.ceil(count / 2), 1 + Math.floor(count / 2)]
}

// Hold the conversion rate per initially exposed area constant over the
// observation window. All quantities use starch-equivalent portions.
export function breakdownTime(count, index) {
  const area = 6 + 2 * count
  return gutEntry + (index + 1) * 8 / area
}

export function balance(count, time) {
  let starch = dose, blood = 0
  for (let i = 0; i < dose; i++) {
    const released = breakdownTime(count, i)
    if (time >= released) starch--
    if (time >= released + transferDelay) blood++
  }
  return { starch, glucose: dose - starch - blood, blood }
}

export const initial = () => ({ bites: [], jaw: 0, peak: 0, time: null })
export function closeJaw(s, fraction) {
  if (s.time !== null || s.bites.length >= maxBites || !Number.isFinite(fraction)) return s
  const jaw = Math.max(0, Math.min(1, fraction))
  return { ...s, jaw, peak: Math.max(s.peak, jaw) }
}
export function openJaw(s) {
  if (!s.peak) return s
  const bites = s.peak >= contact ? [...s.bites, s.peak] : s.bites
  return { ...s, bites, jaw: 0, peak: 0 }
}
export const biteCount = s => s.bites.length + Number(s.peak >= contact)
export const actionLabel = s => s.time === null ? '모형 삼키기' : null
export function swallow(s) {
  return s.time === null && s.peak === 0 ? { ...s, time: 0 } : s
}
export function advance(s, dt) {
  if (s.time === null || s.time === stopTime || !Number.isFinite(dt) || dt <= 0) return s
  const next = s.time + dt
  return { ...s, time: next >= stopTime - 1e-9 ? stopTime : next }
}

export function save(s) {
  if (!resumable(s) || s.time !== stopTime) return null
  return { dose, bites: s.bites, time: s.time, ...balance(s.bites.length, s.time) }
}
function validBites(bites) {
  if (!Array.isArray(bites) || bites.length > maxBites) return false
  for (const peak of bites) {
    if (!Number.isFinite(peak) || peak < contact || peak > 1) return false
  }
  return true
}
export function resumable(s) {
  return s?.peak === 0 && s.jaw === 0 && validBites(s.bites)
    && (s.time === null || (Number.isFinite(s.time) && s.time >= 0 && s.time <= stopTime))
}
export function valid(sample) {
  if (sample?.dose !== dose || sample.time !== stopTime || !validBites(sample.bites)) return false
  const expected = balance(sample.bites.length, stopTime)
  return Object.entries(expected).every(([key, n]) => sample[key] === n)
}
export const compare = (a, b) => valid(a) && valid(b) && a.bites.length !== b.bites.length

const tally = s => `흡수 ${s.blood}칸 · 미흡수 ${s.starch+s.glucose}칸(녹말 ${s.starch} + 포도당 ${s.glucose})`
export const describe = s => `${s.bites.length}회 씹음 · 모형 시간 ${s.time} · 처음 ${dose}칸 → ${tally(s)}`
export function reading(s) {
  const n = biteCount(s)
  if (s.time === null) {
    const [x, z] = cuts(n)
    return `${n}회 씹음 · ${x * z}조각 · 녹말 ${dose}칸`
  }
  return `모형 시간 ${Math.floor(s.time)}/${stopTime} · ${tally(balance(n, s.time))}`
}
export function hint(s) {
  if (s.time === null) return biteCount(s) === maxBites
    ? '이제 ‘모형 삼키기’를 눌러 음식이 이동하는 길을 관찰해요.'
    : '아래턱을 위로 끝까지 밀고 놓아요. 모형에서 0~3회 씹고 ‘모형 삼키기’를 누르세요.'
  if (s.time < 1.6) return '식도의 움직임으로 음식이 위로 이동해요.'
  if (s.time < gutEntry) return '위에서 음식이 위액과 섞인 뒤 작은창자로 이동해요.'
  if (s.time < stopTime) return '작은창자 벽을 지나는 것은 녹말(노란 덩어리)과 포도당(청록 구슬) 중 어느 쪽인가요?'
  return '지금까지 혈액에 흡수된 양을 기록해요. 작은창자에 남은 녹말도 더 소화될 수 있어요.'
}
