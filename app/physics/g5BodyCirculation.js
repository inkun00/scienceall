export const title = '물 펌프와 혈액 순환'
export const question = '출구 판막을 열어 두었을 때와 판막이 작동할 때, 돌아온 물의 양은 각각 얼마였나요? 심장의 판막이 어떤 일을 하는지 이 결과로 설명해 보세요.'
export const guideItems = [
  '노란 손잡이를 아래 끝까지 끌어 놓으세요. 세 번 반복해 기록하고 출구 판막의 조건을 바꿔 보세요.',
  '판막은 한쪽으로만 열리는 문이에요. 펌프 오른쪽 출구의 판막을 열어 두면 손잡이가 올라올 때 물이 어느 쪽으로 흐를까요?',
  '두 통에는 물 40 mL씩, 펌프 안에는 10 mL가 있어요. 손잡이가 올라오는 데 약 1초 걸려요. 한 번 끝까지 누르면 10 mL가 나가요. 중간에 놓으면 그 자리에 멈춰요. 다시 잡아 끝까지 내리세요.',
  '오른쪽 통으로 보낸 양에서 되돌아온 양을 빼면 그 통에 늘어난 양이에요. 이 모형은 물 높이 차이의 영향을 빼고 두 길이 모두 열리면 양쪽에서 같은 양을 빨아들여요.',
  '심장이 오므라들면 혈액을 내보내요. 심장의 판막은 혈액이 거꾸로 흐르는 것을 막아요. 혈액은 혈관을 따라 심장 → 폐 → 심장 → 온몸 → 심장으로 돌아와요.',
  '위 그림에서 밝은 빨강은 산소가 더 많은 혈액, 짙은 빨강은 산소가 더 적은 혈액이에요. 아래 물 펌프는 심장의 작용 일부를 보여 줘요. 물의 양과 움직이는 속도는 모형에서 정한 값이에요.',
]

export const startMl = 40
export const strokeMl = 10
const strokes = 3
const returnTime = 1
const intakeConductance = 1
const returnShare = open => {
  const outletConductance = open ? 1 : 0
  return outletConductance / (outletConductance + intakeConductance)
}

export function initial() {
  return { open: false, depth: 0, phase: 'press', sent: 0, back: 0, drawn: 0, cycles: [] }
}

export const actionLabel = s => s.sent > 0 ? null
  : s.open ? '출구 판막 작동시키기' : '출구 판막 열어 두기'

export const toggle = s => actionLabel(s) ? { ...s, open: !s.open } : s

// Positive displacement with a ratchet. An interrupted push keeps its depth.
export function press(s, depth) {
  if (!Number.isFinite(depth) || s.phase !== 'press') return s
  const next = Math.min(1, depth)
  if (next <= s.depth) return s
  return { ...s, depth: next, sent: s.sent + strokeMl * (next - s.depth) }
}

export const release = s => s.depth === 1 && s.phase === 'press'
  ? { ...s, phase: 'refill' } : s

// The spring returns at constant speed. Neglect hydrostatic head and split
// refill flow in proportion to the conductance of the two available paths.
export function step(s, dt) {
  if (s.phase !== 'refill' || !Number.isFinite(dt) || dt <= 0) return s
  const depth = Math.max(0, s.depth - dt / returnTime)
  const refill = strokeMl * (s.depth - depth)
  const reverse = refill * returnShare(s.open)
  const next = { ...s, depth, back: s.back + reverse, drawn: s.drawn + refill - reverse }
  if (depth === 0) {
    const { sent, back, drawn } = next
    next.cycles = [...s.cycles, { sent, back, drawn }]
    next.phase = next.cycles.length === strokes ? 'done' : 'press'
  }
  return next
}

export const levels = s => [startMl - s.drawn, startMl + s.sent - s.back]

const near = (n, target) => Number.isFinite(n) && Math.abs(n - target) < 1e-6
function validCycles(s) {
  if (typeof s?.open !== 'boolean' ||
    !Array.isArray(s.cycles) || s.cycles.length > strokes) return false
  for (let i = 0; i < s.cycles.length; i++) {
    const c = s.cycles[i]
    const sent = (i + 1) * strokeMl
    const back = sent * returnShare(s.open)
    if (!near(c?.sent, sent) || !near(c.back, back) || !near(c.drawn, sent - back)) return false
  }
  return true
}

export const valid = s => validCycles(s) && s.startMl === startMl && s.cycles.length === strokes

export function resumable(s) {
  if (!validCycles(s) || !Number.isFinite(s.depth) || s.depth < 0 || s.depth > 1) return false
  if (!['press','refill','done'].includes(s.phase)) return false
  if ((s.phase === 'done') !== (s.cycles.length === strokes)) return false
  if (s.phase === 'done' && s.depth !== 0 || s.phase === 'refill' && !s.depth) return false
  const sent = strokeMl * (s.cycles.length + (s.phase === 'refill' ? 1 : s.depth))
  const refill = sent - strokeMl * s.depth
  const back = refill * returnShare(s.open)
  return near(s.sent, sent) && near(s.back, back) && near(s.drawn, refill - back)
}

export function save(s) {
  if (!resumable(s) || s.phase !== 'done') return null
  const sample = { open: s.open, startMl, cycles: s.cycles }
  return valid(sample) ? sample : null
}

export const compare = (a, b) => valid(a) && valid(b) && a.open !== b.open
const mode = s => s.open ? '출구 열어 둠' : '출구 판막 작동'
const ml = n => Number(n.toFixed(1))
const amounts = c => `보냄 ${ml(c.sent)} · 돌아옴 ${ml(c.back)} · 늘어난 물 ${ml(c.sent - c.back)} mL`
export const describe = s => `${mode(s)} · 3회 · ${amounts(s.cycles.at(-1))}`
export const reading = s => `${mode(s)} · ${s.cycles.length}/3회 · ${amounts(s)}`
export function hint(s) {
  if (s.phase === 'done') return '오른쪽 통에 늘어난 물의 양을 확인하고 결과를 기록하세요.'
  if (s.phase === 'refill') return '손잡이가 올라오는 동안 오른쪽 통의 수면과 출구 판막을 보세요.'
  if (s.depth === 1) return '손잡이를 놓고 오른쪽 통의 수면을 보세요.'
  if (s.depth > 0) return '노란 손잡이를 아래 끝까지 더 내리세요.'
  return guideItems[0]
}
