// Classroom model, not measured rates for a bean cultivar. Moisture is a
// relative index; fractional elapsed days integrate exactly between drops.
const rootTimes = [.9, 1.4, 1.8, 2.4, 2.8];
const evaporation = .09;
const dryLimit = .15;
const puddleLimit = .88;
const dose = .60;
const capacity = 1.40;

export function observeSeedDishes(events, days) {
  return [0, 1].map(dish => {
    const drops = events.filter(event => event.dish === dish && event.day >= 0 && event.day <= days)
      .sort((a,b)=>a.day-b.day);
    let previous = 0, moisture = 0, growingDays = 0;
    function advance(day) {
      const interval = day - previous;
      // Count only the part of the interval when the towel is moist but not flooded.
      const dampFrom = Math.max(0, (moisture - puddleLimit) / evaporation);
      const dampUntil = Math.min(interval, (moisture - dryLimit) / evaporation);
      growingDays += Math.max(0, dampUntil - dampFrom);
      moisture = Math.max(0, moisture - evaporation * interval);
      previous = day;
    }
    for (const event of drops) {
      advance(event.day);
      moisture = Math.min(capacity, moisture + dose);
    }
    advance(days);
    return {
      condition: moisture > puddleLimit ? 'puddle' : moisture >= dryLimit ? 'moist' : 'dry',
      count: rootTimes.filter(time => growingDays + 1e-9 >= time).length,
      roots: rootTimes.map(time => growingDays + 1e-9 < time ? 0 : Math.min(1, .24 + (growingDays-time) / 1.25)),
      shoots: rootTimes.map(time => Math.min(1, Math.max(0, growingDays - time - .55) / 1.3)),
      firstWater: drops[0]?.day ?? null,
    };
  });
}

export function seedExperimentFromLegacy(value, nowMs) {
  if (value.seedExperiment) return value.seedExperiment;
  const events = (value.seedWateredOn ?? (value.seedWatered ?? []).map(wet => wet ? 0 : null))
    .flatMap((day,dish)=>Number.isFinite(day)?[{day,dish}]:[]);
  const started = Number.isFinite(value.seedStartedAt)?value.seedStartedAt:null;
  if (value.seedDay > 0) return {
    liveSince:null, liveEvents:[],
    preview:{day: value.seedDay + (started===null?0:Math.max(0,nowMs-started)/86400000), events},
  };
  return { liveSince:started ?? (events.length?nowMs:null), liveEvents:events, preview:null };
}

export function seedExperimentView(state, nowMs) {
  return state.preview ?? { day: state.liveSince===null?0:Math.max(0,nowMs-state.liveSince)/86400000, events: state.liveEvents };
}

export function seedExperimentNextDay(state, nowMs) {
  const view = seedExperimentView(state, nowMs);
  return {...state, preview:{ day:Math.floor(view.day)+1, events:[...view.events] }};
}

export function seedExperimentWater(state, dish, nowMs) {
  const view = seedExperimentView(state, nowMs);
  const events = [...view.events, {dish, day:view.day}];
  return state.preview ? {...state, preview:{...state.preview, events}}
    : {...state, liveSince: state.liveSince ?? nowMs, liveEvents:events};
}
