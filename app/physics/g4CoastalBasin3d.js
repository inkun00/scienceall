export const ICE_GRAMS = 70;
export const FUSION_J_PER_G = 334;
export const TIME_ACCELERATION = 120;
export const BASIN_AREA_CM2 = 10;
export const CUP_AREA_CM2 = 35;
export const CUP_BASE_CM = 2;
const WATER_G_PER_ML = 1;
const HEAT_J_PER_SECOND = { land: 15, floating: 15 };
const DRAIN_K = 2.5;
const PLACES = ['rack', 'land', 'floating', 'bench'];
export const coastalIceIds = ['IceA', 'IceB'];

export function coastalState(saved) {
  if (saved?.version !== 1) return {
    version: 1, lamp: false, seaGrams: 0, runoffGrams: 0, cupGrams: 0,
    ice: coastalIceIds.map(() => ({ grams: ICE_GRAMS, at: 'rack' })),
  };
  const finite = (x, cap) => Number.isFinite(x) ? Math.max(0, Math.min(x, cap)) : 0;
  let budget = 0;
  const occupied = new Set();
  const ice = coastalIceIds.map((_, i) => {
    const block = saved.ice?.[i];
    const grams = block ? finite(block.grams, ICE_GRAMS) : ICE_GRAMS;
    let at = PLACES.includes(block?.at) ? block.at : 'rack';
    if (grams === 0) at = 'rack';
    if (at === 'land' || at === 'floating') {
      if (occupied.has(at)) at = 'rack';
      else occupied.add(at);
    }
    budget += ICE_GRAMS - grams;
    return { grams, at };
  });
  const seaGrams = finite(saved.seaGrams, budget);
  const runoffGrams = finite(saved.runoffGrams, budget-seaGrams);
  const cupGrams = finite(saved.cupGrams, budget-seaGrams-runoffGrams);
  return { version: 1, lamp: saved.lamp === true, seaGrams, runoffGrams, cupGrams, ice };
}

export function placeCoastalIce(state, index, at) {
  const block = state.ice[index];
  if (!block?.grams || !PLACES.includes(at)) return state;
  if ((at === 'land' || at === 'floating') &&
      state.ice.some((other, i) => i !== index && other.grams > 0 && other.at === at)) return state;
  return { ...state, ice: state.ice.map((other, i) => i === index ? { ...other, at } : other) };
}

export function stepCoastal(state, seconds, heldIndex = -1) {
  if (!Number.isFinite(seconds) || seconds <= 0) return state;
  let { seaGrams, runoffGrams, cupGrams } = state;
  let changed = false, landMelt = 0, landRate = 0;
  const ice = state.ice.map((block, i) => {
    const power = i !== heldIndex && state.lamp ? HEAT_J_PER_SECOND[block.at] : 0;
    if (!power || block.grams === 0) return block;
    const rate = power * TIME_ACCELERATION / FUSION_J_PER_G;
    const melt = Math.min(block.grams, rate * seconds);
    if (block.at === 'land') { landMelt = melt; landRate = rate; }
    else cupGrams += melt;
    changed = true;
    return { ...block, grams: block.grams - melt };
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
