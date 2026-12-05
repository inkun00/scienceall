export const title = '고무막을 당기면 풍선은?'
export const question = '같은 거리만큼 당겼는데 어느 쪽 풍선이 더 커졌나요? 옆구멍으로 공기가 들어올 때 통 안의 압력이 어떻게 되는지 설명해 보세요.'
export const guideItems = [
  '고무막을 아래 끝까지 당겨 놓으세요. 옆구멍을 막았을 때와 열었을 때를 비교해요.',
  '통은 가슴 안, 풍선은 폐, 막은 가로막을 나타내요. 위쪽 관은 항상 바깥과 통해요. 옆구멍은 풍선 바깥 공간으로 통해요.',
  '통을 막고 막을 내리면 풍선 바깥의 압력이 낮아져 풍선이 늘어나고 관으로 공기가 들어와요. 막을 올리면 공기가 나가요.',
  '압력 차는 통 안 풍선 바깥의 압력에서 대기압을 뺀 값이에요. 음수는 바깥보다 낮다는 뜻이에요. 막을 천천히 움직여 압력이 곧 안정된다고 가정했어요.',
  '거리·압력·부피는 모형 눈금이에요. 실제로는 갈비뼈도 움직여요. 폐의 작은 공기주머니에서 산소가 혈액으로, 이산화 탄소가 혈액에서 공기로 이동하는 과정은 풍선에 나타나지 않아요.',
]
export const initial = () => ({ open:false, depth:0, done:false })
export const toggle = s => s.depth === 0 ? {...s, open:!s.open} : s
export const pull = (s, d) => Number.isFinite(d)
  ? {...s, depth:Math.max(0,Math.min(1,d)), done:false} : s
export const release = s => ({...s, done:s.depth === 1})
// Linear compliance model. Added chamber volume is shared by trapped air
// and the two balloons. A wide open vent clamps chamber pressure to ambient.
export function measure({open, depth}) {
  const extra = 6 * depth, airCompliance = 1, balloonCompliance = 1
  const pressure = open ? 0 : -extra / (airCompliance + 2 * balloonCompliance)
  return {pressure, volume:1 - pressure * balloonCompliance}
}
export const valid = s => typeof s?.open === 'boolean' && s.depth === 1 &&
  s.done === true && s.pressure === measure(s).pressure && s.volume === measure(s).volume
export const save = s => s.done && s.depth === 1 ? {...s,...measure(s)} : null
export const compare = (a,b) => valid(a) && valid(b) && a.open !== b.open
const fmt = x => Number(x.toFixed(1))
export function reading(s) {
  const {pressure,volume} = measure(s)
  return `옆구멍 ${s.open?'열림':'막힘'} · 내린 거리 ${fmt(s.depth*3)}칸 · 압력 차 ${fmt(pressure)}칸 · 풍선 한 개 부피 ${fmt(volume)}배`
}
export const describe = reading
export const hint = s => s.done ? '압력 차와 처음에 비한 풍선 부피를 기록하세요.' : guideItems[0]
