export const title = '과자 부수기와 소화'
export const question = '더 잘게 부순 과자는 소화액과 닿는 면이 어떻게 달라질까요? 두 기록에서 조각 수와 모의 흡수량을 비교해 보세요.'
export const guideItems = [
  '공이로 지퍼백 속 과자를 누른 뒤 깔때기에 붓고 스타킹을 짜 보세요.',
  '과자 한 장을 0~3회 누르면 1, 2, 4, 6조각으로 나뉜다고 정했어요. 같은 양의 물을 섞어 부어요.',
  '그릇으로 빠지는 액체와 스타킹에 남는 건더기를 관찰해요. 체처럼 거르는 과정으로 포도당 흡수량을 잴 수는 없어요.',
  '이어서 녹말 12칸이 포도당으로 분해되고 작은창자 벽을 지나 혈액으로 이동하는 과정을 계산해요. 더 잘게 나눌수록 소화액이 닿는 면이 넓어져요.',
  '모형 시간 4부터 분해되고 두 칸 뒤 흡수된다고 가정했어요. 시간과 양은 실제 몸의 측정값과 달라요.',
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
  if (s.pour != null || s.time !== null || s.bites.length >= maxBites || !Number.isFinite(fraction)) return s
  const jaw = Math.max(0, Math.min(1, fraction))
  return { ...s, jaw, peak: Math.max(s.peak, jaw) }
}
export function openJaw(s) {
  if (!s.peak) return s
  const bites = s.peak >= contact ? [...s.bites, s.peak] : s.bites
  return { ...s, bites, jaw: 0, peak: 0 }
}
export const biteCount = s => s.bites.length + Number(s.peak >= contact)
export const actionLabel = s => s.pour == null && s.time === null ? '물 섞어 붓기' : null
export function pour(s) {
  return actionLabel(s) && !s.peak ? {...s,pour:0,squeeze:0} : s
}
export function squeeze(s,d) {
  return s.pour===1 && s.time===null && Number.isFinite(d)
    ? {...s,squeeze:Math.max(0,Math.min(1,d))} : s
}
export const finishSqueeze=s=>s.squeeze===1 ? {...s,strained:true} : s
export function swallow(s) {
  return s.time === null && s.peak === 0 && (s.pour==null || s.pour===1 && s.strained && s.squeeze===1) ? { ...s, time: 0 } : s
}
export function advance(s, dt) {
  if (s.pour<1 && dt>0 && Number.isFinite(dt))return {...s,pour:Math.min(1,s.pour+dt/2)}
  if (s.time === null || s.time === stopTime || !Number.isFinite(dt) || dt <= 0) return s
  const next = s.time + dt
  return { ...s, time: next >= stopTime - 1e-9 ? stopTime : next }
}

export function save(s) {
  if (!resumable(s) || s.time !== stopTime) return null
  if (s.pour!=null && (s.pour!==1 || s.squeeze!==1))return null
  return { ...(s.pour===1?{pieces:pieces(s.bites.length)}:{}), dose, bites: s.bites, time: s.time, ...balance(s.bites.length, s.time) }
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
  if ('pieces' in sample && sample.pieces!==pieces(sample.bites.length))return false
  const expected = balance(sample.bites.length, stopTime)
  return Object.entries(expected).every(([key, n]) => sample[key] === n)
}
export const compare = (a, b) => valid(a) && valid(b) && a.bites.length !== b.bites.length

export const pieces = n => cuts(n).reduce((a,b)=>a*b)
const tally = s => `혈액으로 ${s.blood}칸 · 남은 녹말 ${s.starch} + 포도당 ${s.glucose}칸`
export const describe = s => `${s.bites.length}회 ${s.pieces?'누름 · '+s.pieces+'조각':'씹음'} · 모의 계산 12/12 · ${tally(s)}`
export function reading(s) {
  const n=biteCount(s)
  return `${n}회 누름 · ${pieces(n)}조각` + (s.time===null?'':` · 모의 계산 ${Math.floor(s.time)}/12 · ${tally(balance(n,s.time))}`)
}
export function hint(s) {
  if(s.pour==null)return biteCount(s)===3?'물 섞어 붓기를 누르세요.':'나무 공이를 아래로 끌어 과자를 0~3회 부수고 물 섞어 붓기를 누르세요.'
  if(s.pour<1)return '젖은 과자가 깔때기를 지나 스타킹으로 내려가요.'
  if(s.strained && s.time===null)return '그릇에는 액체가, 스타킹에는 건더기가 남아요. 이 도구로 흡수량을 잴 수는 없어요. 다음은 조각 수에 따른 모의 계산이에요.'
  if(s.time===null)return '스타킹을 옆으로 끝까지 밀어 짜세요. 그릇에 무엇이 떨어지나요?'
  return '그릇의 액체는 흡수량을 뜻하지 않아요. 조각 수로 계산한 포도당의 이동을 인체 모형에서 비교해 보세요.'
}
