import { DAY } from './biology-motion.js';

export const GROWTH_POT_X = [120,280];
const checkpoints = [1,3,7];
const timeTolerance = 1e-6;

// Relative light at identical, fixed measuring points. Both pots get the
// same 12-hour light period, water, and 22 °C. These are illustrative responses.
export function seedlingLight(lamp) {
  return GROWTH_POT_X.map(x=>8+92/(1+(Math.hypot(lamp.x-x,lamp.y-98)/75)**2));
}

export function createSeedlingTrial() {
  const pots=GROWTH_POT_X.map(()=>({height:3, area:1.6, thickness:1.5, lightSum:0, lightSquareSum:0}));
  return {pots, snapshots:[{day:0,pots:pots.map(p=>({...p}))}]};
}

export function advanceSeedlingTrial(previous, t, dt, lamp) {
  const pots=previous.pots.map(p=>({...p})), snapshots=[...previous.snapshots];
  const light=seedlingLight(lamp);
  let from=t;
  function advance(to) {
    const span=Math.max(0,to-from)/DAY;
    if (!span) return;
    for (const [i,pot] of pots.entries()) {
      const l=light[i], assimilation=l/(l+40), stretch=Math.max(0,.62-l/100);
      pot.height += span*(.30+.65*assimilation+1.45*stretch);
      pot.area += span*(.07+1.45*assimilation);
      pot.thickness += span*(.04+.19*assimilation);
      pot.lightSum += span*l;
      pot.lightSquareSum += span*l*l;
    }
    from=to;
  }
  for (const day of checkpoints) {
    const boundary=day*DAY;
    if (boundary>t && boundary<=t+dt+timeTolerance && snapshots.at(-1).day<day) {
      advance(Math.min(boundary,t+dt));
      snapshots.push({day,pots:pots.map(p=>({...p}))});
    }
  }
  advance(t+dt);
  return {pots,snapshots};
}

export function seedlingComparison(trial, days) {
  const averages=trial.pots.map(p=>days>0?p.lightSum/days:0);
  return {
    averages,
    result:days>0 && trial.pots.some((p,i)=>p.lightSquareSum/days-averages[i]**2>6.25) ? 'changed'
      : Math.abs(averages[0]-averages[1])<5 ? 'similar' : 'contrast',
  };
}
