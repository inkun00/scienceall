import { DAY, G, seedling } from './biology-motion.js';
import { materials, noiseMeter } from './materials-earth-sound.js';

// Exponential thermal relaxation toward a lamp-dependent equilibrium.
// Integrated degree-days preserve exposure through each change of conditions.
export function warmLarva(s, dt, target) {
  const tau = 300, delta = s.temp-target;
  const exposure = t=>s.dd + ((target-10)*t - delta*tau*Math.expm1(-t/tau))/DAY;
  const next = exposure(dt);
  const thresholds = [0,40,180,280];
  while (next >= thresholds[s.dates.length]) {
    let lo=0, hi=dt;
    for(let j=0;j<40;j++) {
      const mid = (lo+hi)/2;
      if(exposure(mid)<thresholds[s.dates.length]) lo=mid;
      else hi=mid;
    }
    s.dates.push((s.t+hi)/DAY);
  }
  s.dd=next;
  s.temp=target+delta*Math.exp(-dt/tau);
}

// A shared observation clock, independent heat exposure and transition dates.
export function butterflyChambers() {
  return Array.from({length: 2}, () => ({temp: 15, dd: 0, dates: [0]}));
}

export function warmButterflyPair(chambers, t, dt, lamp) {
  return chambers.map((chamber, i) => {
    const x = i === 0 ? 110 : 290;
    const distance = Math.hypot(lamp.x - x, lamp.y - 92);
    const next = {...chamber, dates: [...chamber.dates], t};
    warmLarva(next, dt, 15 + 10 / (1 + (distance / 90) ** 2));
    return {temp: next.temp, dd: next.dd, dates: next.dates};
  });
}

export function growPair(s,dt,light) {
  light.forEach((lux,i)=>{
    s.heights[i]+=seedling(s.t+dt,lux)-seedling(s.t,lux);
  });
}

// Quasi-static tilt, point mass confined between the two end stops.
// Include the friction threshold at rest and kinetic friction until it stops.
export function slideBox(s,dt,angle) {
  const mu=materials[s.sample].friction;
  const a=G*(Math.sin(angle)-.8*mu*Math.cos(angle));
  if(!s.v && Math.tan(angle)<=mu) return;
  const moving=a<0 ? Math.min(dt,-s.v/a) : dt;
  s.x=Math.min(.8,s.x+s.v*moving+.5*a*moving**2);
  s.v=s.x>=.8 ? 0 : Math.max(0,s.v+a*moving);
}

export function meterIntensity(previous,dt,felt,closed,distance) {
  const target=10**(noiseMeter(1,felt,closed,0,distance).steady/10);
  return previous+(target-previous)*-Math.expm1(-dt/.125);
}

// Constant power during a step. Newton cooling acts even off the heater.
// Split at the boiling point so a long step never spends sensible heat twice.
export function heatDish(dish,dt,watts) {
  const loss=.15, ambient=20, boiling=100, latent=2260;
  const grams=Math.max(0,100-dish.energy/latent);
  if (grams===0 || dt<=0) return;
  const capacity=4.18*grams+40; // water and ceramic, J/K
  const target=ambient+watts/loss;
  const tau=capacity/loss;
  const until=target>boiling ? tau*Math.log1p((boiling-dish.temp)/(target-boiling)) : Infinity;
  if (dt<until) {
    dish.temp+=(target-dish.temp)*-Math.expm1(-dt/tau);
    return;
  }
  dish.temp=boiling;
  dish.energy=Math.min(100*latent,dish.energy+(dt-until)*(watts-loss*(boiling-ambient)));
}

// Continuous segments also cover cells crossed between sparse pointer events.
export function scanGrid(cells,from,to) {
  const count=Math.max(1,Math.ceil(Math.hypot(from.x-to.x,from.y-to.y)/3));
  for(let j=0;j<=count;j++) {
    const x=Math.floor((from.x+(to.x-from.x)*j/count-115)/17);
    const y=Math.floor((from.y+(to.y-from.y)*j/count-15)/17);
    if(x>=0 && y>=0 && x<10 && y<10) cells[y*10+x]=true;
  }
}
