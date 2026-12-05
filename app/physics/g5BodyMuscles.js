export const title = '두 근육이 당기는 방향'
export const question = '어느 쪽을 당겼을 때 팔꿈치 안쪽 각도가 작아졌나요? 두 기록을 보고 근육과 힘줄이 뼈를 어떻게 움직이는지 설명해 보세요.'
export const guideItems = [
  '두 근육 중 하나의 고리를 위 끝까지 당겨 놓으세요. 같은 자세에서 반대쪽도 당겨 비교해요.',
  '굽히는 근육과 펴는 근육은 팔꿈치 양쪽에서 힘줄을 통해 뼈를 당겨요. 한쪽이 짧아지는 동안 다른 쪽은 길어질 수 있어요.',
  '줄은 힘줄을 나타내요. 처음 한 칸은 느슨한 줄을 팽팽하게 해요. 느슨한 줄은 뼈를 당기거나 밀지 못해요.',
  '모형의 둥근 축에는 처음 각도 100°로 되돌리려는 용수철이 있어요. 양쪽 모두 같은 저항을 이기며 움직여요. 손잡이·축·용수철은 실험 장치예요.',
  '거리와 당기는 힘은 비교용 눈금이에요. 천천히 당겨 힘이 균형을 이룬 자세를 보여 줘요. 팔의 무게와 실제 힘줄의 복잡한 위치는 생략했어요.',
]
export const initial = () => ({ side:null, depth:0, done:false })
export function pull(s, side, depth) {
  if (![1,-1].includes(side) || !Number.isFinite(depth) || (s.depth && s.side !== side)) return s
  return depth <= 0 ? initial() : { side, depth:Math.min(1,depth), done:false }
}
export const release = s => ({...s, done:s.depth === 1})
// Equal pulley radii. Passive muscle pays out with rotation. The active
// elastic cable and centering spring have equal stiffness in travel units.
export function measure(s) {
  const tautTravel = Math.max(0,5*s.depth - 1)
  const rotation = tautTravel / 2
  const tension = tautTravel - rotation
  return { flex:s.side === 1 ? tension : 0, extend:s.side === -1 ? tension : 0,
    angle:100 - s.side * 25 * rotation }
}
export const valid = s => [1,-1].includes(s?.side) && s.depth === 1 && s.done === true &&
  Object.entries(measure(s)).every(([key,n])=>s[key]===n)
export const save = s => s.done && s.depth === 1 ? {...s,...measure(s)} : null
export const compare = (a,b) => valid(a) && valid(b) && a.side !== b.side
const fmt = x => Number(x.toFixed(1))
export function reading(s) {
  const {angle,flex,extend} = measure(s)
  return `${!s.side?'시작':s.side===1?'굽힘':'폄'} · 당긴 거리 ${fmt(5*s.depth)}칸 · 힘(굽힘 / 폄) ${fmt(flex)} / ${fmt(extend)}칸 · 안쪽 각도 ${Math.round(angle)}°`
}
export const describe = reading
export const hint = s => s.done ? '처음 각도 100°와 비교해 기록하세요.' : guideItems[0]
