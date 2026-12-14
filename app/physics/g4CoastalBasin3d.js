export const ICE_GRAMS = 70;
export const FUSION_J_PER_G = 334;
export const TIME_ACCELERATION = 120;
export const BASIN_AREA_CM2 = 10;
export const CUP_AREA_CM2 = 35;
export const CUP_BASE_CM = 2;
const WATER_G_PER_ML = 1;
export const LAMP_WATTS = 15;
export const LAND_LIMIT = 2 * ICE_GRAMS;
export const canHeatCoast = (s,block) => s.lamp && s.watts > 0 && block.grams > 0 &&
  (block.at === 'floating' || (block.at === 'land' && s.seaGrams+s.runoffGrams < LAND_LIMIT-1e-9));
const DRAIN_K = 2.5;
const PLACES = ['rack', 'land', 'floating', 'bench'];
export const coastalIceIds = ['IceA', 'IceB', 'CupIce'];
const allowed = (i, at) => PLACES.includes(at) &&
  (at !== 'land' || i < 2) && (at !== 'floating' || i === 2);

export function coastalState(saved) {
  if (saved?.version === 3) return restoreSharedIce(saved);
  if (![1, 2].includes(saved?.version)) return {
    version: 3, watts: LAMP_WATTS, lamp: false, seaGrams: 0, runoffGrams: 0, cupGrams: 0,
    ice: coastalIceIds.map(() => ({ grams: ICE_GRAMS, at: 'rack' })),
  };
  const finite = (x, cap) => Number.isFinite(x) ? Math.max(0, Math.min(x, cap)) : 0;
  let budget = 0;
  const occupied = new Set();
  const ice = coastalIceIds.map((_, i) => {
    const block = saved.ice?.[i];
    const grams = block ? finite(block.grams, ICE_GRAMS) : ICE_GRAMS;
    let at = allowed(i, block?.at) ? block.at : 'rack';
    if (grams === 0) at = 'rack';
    if (at === 'land' || at === 'floating') {
      if (occupied.has(at)) at = 'rack';
      else occupied.add(at);
    }
    if (i < 2) budget += ICE_GRAMS - grams;
    return { grams, at };
  });
  const seaGrams = finite(saved.seaGrams, budget);
  const runoffGrams = finite(saved.runoffGrams, budget-seaGrams);
  // V1 shared both blocks. Keep verified runoff and flood progress, and
  // return any mass spent in the cup (or missing from a damaged save).
  let missing = budget - seaGrams - runoffGrams;
  const legacy = saved.version === 1;
  const cupWater = finite(saved.cupGrams, legacy ? Math.min(ICE_GRAMS, missing) : ICE_GRAMS);
  const cupGrams = ICE_GRAMS - cupWater < 1e-9 ? ICE_GRAMS : cupWater;
  const floating = legacy ? [0,1].find(i => saved.ice?.[i]?.at === 'floating') : undefined;
  const first = floating ?? (ice[0].at === 'land' ? 1 : 0);
  for (const i of [first, 1-first]) {
    if (missing <= 1e-9) break;
    const restored = Math.min(missing, ICE_GRAMS - ice[i].grams);
    ice[i].grams += restored;
    missing -= restored;
  }
  ice[2].grams = ICE_GRAMS - cupGrams;
  if (!ice[2].grams) ice[2].at = 'rack';
  if (floating !== undefined && ice[2].grams > 0) ice[2].at = 'floating';
  return { version: 3, watts:LAMP_WATTS, lamp: saved.lamp === true, seaGrams, runoffGrams, cupGrams, ice };
}

// V3 has three interchangeable blocks. Only real losses from those blocks can
// contribute to either vessel. The cup is sized for 70 g above its baseline.
function restoreSharedIce(saved) {
  const limit = (value,max) => Number.isFinite(value) ? Math.min(max,Math.max(0,value)) : 0;
  const used = new Set();
  const ice = coastalIceIds.map((_,i)=>{
    const raw = saved.ice?.[i];
    const grams = Number.isFinite(raw?.grams) ? limit(raw.grams,ICE_GRAMS) : ICE_GRAMS;
    let at = grams>0 && PLACES.includes(raw?.at) ? raw.at : 'rack';
    if ((at==='land'||at==='floating') && used.has(at)) at='rack';
    used.add(at);
    return {grams,at};
  });
  const melted = ice.reduce((n,b)=>n+(ICE_GRAMS-b.grams),0);
  const seaGrams = limit(saved.seaGrams,Math.min(melted,LAND_LIMIT));
  const runoffGrams = limit(saved.runoffGrams,Math.min(melted,LAND_LIMIT)-seaGrams);
  const cupGrams = limit(saved.cupGrams,Math.min(ICE_GRAMS,melted-seaGrams-runoffGrams));
  let missing=melted-seaGrams-runoffGrams-cupGrams;
  for(const b of ice){
    if(missing>1e-8){
      const refund=Math.min(missing,ICE_GRAMS-b.grams);
      b.grams+=refund;
      missing-=refund;
    }
    if(b.at==='floating' && b.grams+cupGrams>ICE_GRAMS+1e-8)b.at='rack';
  }
  return {version:3, lamp:saved.lamp===true, watts:Number.isFinite(saved.watts) ?
    Math.round(limit(saved.watts,LAMP_WATTS)) : LAMP_WATTS, seaGrams,runoffGrams,cupGrams,ice};
}

export function placeCoastalIce(state, index, at) {
  const block = state.ice[index];
  if (!Number.isInteger(index) || !block?.grams || !PLACES.includes(at) ||
      (at==='floating' && block.grams+state.cupGrams>ICE_GRAMS+1e-8)) return state;
  if ((at === 'land' || at === 'floating') &&
      state.ice.some((other, i) => i !== index && other.grams > 0 && other.at === at)) return state;
  return { ...state, ice: state.ice.map((other, i) => i === index ? { ...other, at } : other) };
}

export function stepCoastal(state, seconds, heldIndex = -1) {
  if (!Number.isFinite(seconds) || seconds <= 0) return state;
  let { seaGrams, runoffGrams, cupGrams } = state;
  let changed = false, landMelt = 0, landRate = 0;
  const ice = state.ice.map((block, i) => {
    const power = i !== heldIndex && canHeatCoast(state,block) ? state.watts : 0;
    if (!power || block.grams === 0) return block;
    const rate = power * TIME_ACCELERATION / FUSION_J_PER_G;
    // A high-water cutout stops the land heater before the basin overflows.
    const room = block.at==='land' ? LAND_LIMIT - seaGrams - runoffGrams : ICE_GRAMS - cupGrams;
    const melt = block.grams <= room+1e-8 ? Math.min(block.grams,rate*seconds) : Math.min(room,rate*seconds);
    if (melt<=0) return block;
    if (block.at === 'land') { landMelt = melt; landRate = rate; }
    else cupGrams += melt;
    changed = true;
    return { at: melt===block.grams?'rack':block.at, grams: block.grams - melt };
  });
  // The spout drains gradually: d(runoff)/dt = melt rate - k * runoff.
  // Integrate up to exhaustion, then decay for the remainder of this step.
  if (runoffGrams > 0 || landMelt > 0) {
    const active = landRate > 0 ? landMelt / landRate : 0;
    const total = runoffGrams + landMelt;
    const drainedRemainder = runoffGrams * Math.exp(-DRAIN_K * seconds) +
      (landRate / DRAIN_K) * -Math.expm1(-DRAIN_K * active) *
      Math.exp(-DRAIN_K * (seconds - active));
    runoffGrams = landMelt === 0 && drainedRemainder < .000001 ? 0 : Math.min(total, drainedRemainder);
    seaGrams += total - runoffGrams;
    changed = true;
  }
  return changed ? { ...state, ice, seaGrams, runoffGrams, cupGrams } : state;
}

export function coastalStatus(s) {
  const incoming=s.runoffGrams>0;
  const tail=incoming ? ' 녹아 있던 물이 수조로 흘러요.' : '';
  if(!s.ice.some(b=>b.grams>0))
    return '얼음 세 개가 다 녹았어요.'+(incoming?tail:' 컵과 수조의 최종 수위를 비교해요.');
  if(!s.lamp)return '전등이 꺼져 있어요.'+(tail||' 얼음을 옮기거나 전등을 켜서 비교해요.');
  if(!s.watts)return '가열 세기가 0 W예요. 왼쪽 손잡이를 오른쪽으로 끌어 키워요.'+tail;
  const land=s.ice.some(b=>b.at==='land'&&canHeatCoast(s,b));
  const cup=s.ice.some(b=>b.at==='floating'&&canHeatCoast(s,b));
  const limit=s.seaGrams+s.runoffGrams>=LAND_LIMIT-1e-9;
  if(land)return cup ? '받침과 컵에서 얼음이 녹아요. 수조에는 받침에서 나온 물만 들어가요.' :
    '육지 얼음이 녹아 수조로 흘러요. 물이 닿는 순서와 깃발을 비교해요.';
  if(cup)return '민물 컵에서만 얼음이 녹아요. 뜬 얼음이 녹아도 컵 수위는 같아요.'+tail;
  if(limit)return '140 mL에 도달해 육지 가열이 끝났어요.'+tail;
  return '받침이나 민물 컵에 얼음을 한 개씩 놓아 보세요.'+tail;
}

export function coastalLevel(state) {
  return state.seaGrams / WATER_G_PER_ML / BASIN_AREA_CM2;
}

export function floatingCupLevel(state, heldIndex = -1) {
  // By Archimedes' principle the floating ice displaces liquid of its own
  // mass. The clean-water cup then receives that same mass as liquid.
  const displacedMass = state.ice.reduce((sum, block, i) =>
    sum + (i !== heldIndex && block.at === 'floating' ? block.grams : 0), 0);
  return CUP_BASE_CM + (state.cupGrams + displacedMass) / WATER_G_PER_ML / CUP_AREA_CM2;
}
