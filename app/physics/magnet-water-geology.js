// Time in seconds, masses in grams unless otherwise indicated.
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const g = 9.81;
export function latchStep(s, c, dt) {
  const gap = Math.hypot(.012 + c.gap / 1000 + (s.opening ?? 0), c.offset / 1000);
  const magnetic = 20 * (.012 / gap) ** 4;
  const wind = .5 * 1.225 * .25 * c.wind ** 2;
  const load = c.extension == null ? (c.mode === 0 ? wind : c.pull)
    : wind + 160 * (c.extension - (s.opening ?? 0));
  const v = ((s.velocity ?? 0) + (load - magnetic) * dt / 2) / (1 + 5 * dt);
  const opening = clamp((s.opening ?? 0) + v * dt, 0, .24);
  return { opening, velocity: opening === 0 || opening === .24 ? 0 : v, magnetic, load };
}
const fusion = 333.5, boiling = fusion + 418.4, latent = 2257;
export function waterPhase(energy) {
  // Sealed piston at atmospheric pressure. Enthalpy in J/g relative to ice at 0 °C.
  const h = clamp(energy, -31.5, boiling + latent + 30);
  const ice = 100 * clamp(1 - h / fusion, 0, 1);
  const steam = 100 * clamp((h - boiling) / latent, 0, 1);
  const temperature = h < 0 ? h / 2.1 : h < boiling ? Math.max(0, (h - fusion) / 4.184)
    : 100 + Math.max(0, h - boiling - latent) / 2;
  return { energy: h, ice, water: 100 - ice - steam, steam, temperature };
}
export const waterStep = (s, c, dt) => waterPhase((s.energy ?? -31.5) + c.power * dt / 100);
export const saturation = t => 2338 * Math.exp(2.45e6 / 461.5 * (1 / 293.15 - 1 / (t + 273.15)));
export function vaporStep(s, c, dt) {
  const wet = Math.max(0, (s.wet ?? 20) - .0000012 * saturation(c.temp) * (1 - c.humidity / 100) * dt);
  const before = s.beaker ?? 100, t = s.temperature ?? 20;
  const surface = Math.min(before, (c.evaporation ?? 0) * dt *
    Math.max(0, saturation(t) - saturation(c.temp) * c.humidity / 100));
  const heat = (c.power - (c.loss ?? 0) * (t - c.temp)) * dt - surface * latent;
  const capacity = before * 4.184 + (c.glass ?? 0);
  const excess = heat - capacity * (100 - t);
  const beaker = Math.max(0, before - surface - Math.max(0, excess) / latent);
  return { wet, beaker, vapor: 120 - wet - beaker, temperature: before ? Math.min(100, t + heat / capacity) : t,
    bubbling: beaker > 0 && excess >= 0 && c.power > 0 };
}
export function dewPoint(temp, rh) {
  const alpha = Math.log(clamp(rh, .001, 100) / 100) + 17.62 * temp / (243.12 + temp);
  return 243.12 * alpha / (17.62 - alpha);
}
export function condensationStep(s, c, dt) {
  const dew = dewPoint(24, c.humidity);
  return { dew, outside: Math.max(0, (s.outside ?? 0) + .000008 * (saturation(dew) - saturation(c.plate)) * dt), inside: 100 };
}
export function collectorStep(s, c, dt) {
  let { pool = 20, mist = 0, film = 0, drop = 0, path = 0, velocity = 0, cup = 0, spill = 0 } = s;
  // Two-litre headspace. Convert grams of water vapour to partial pressure (Pa).
  const pascalsPerGram = 461.5 * (273.15 + (c.base + c.lid) / 2) / 2;
  const evap = Math.min(pool, .000003 * Math.max(0, saturation(c.base) - mist * pascalsPerGram) * dt);
  pool -= evap;
  mist += evap;
  const cond = Math.min(mist, .000003 * Math.max(0, mist * pascalsPerGram - saturation(c.lid)) * dt);
  mist -= cond;
  film += cond;
  const angle = c.tilt * Math.PI / 180;
  const acceleration = g * (Math.sin(angle) - .22 * Math.cos(angle));
  if (!drop && film >= .025 && acceleration > 0) { drop = .025; film -= drop; }
  if (drop) {
    const speed = Math.max(0, velocity + (path < .12 ? acceleration : g) * dt);
    path += (velocity + speed) * dt / 2;
    velocity = speed;
    if (path >= .22) {
      if (c.catches === false) spill += drop;
      else cup += drop;
      path = 0; drop = 0; velocity = 0;
    }
  }
  return { pool, mist, film, cup, spill, drop, path, velocity, acceleration };
}
export function ashFlight(age, wind, launch = 8, landingDepth = 0) {
  const duration = (launch + Math.sqrt(launch ** 2 + 2 * g * landingDepth)) / g;
  const t = clamp(age, 0, duration);
  return { x: wind * t, y: Math.max(-landingDepth, launch * t - .5 * g * t * t), landed: age >= duration };
}
export function volcanoStep(s, c, dt) {
  const charged = (s.pressure ?? 0) + c.pump * dt;
  const vent = !!s.vent || charged >= 80;
  const flowTime = s.vent || s.pressure >= 80 ? dt : vent ? Math.max(0, dt - (80 - (s.pressure ?? 0)) / c.pump) : 0;
  const pressure = vent ? (s.vent ? s.pressure : 80) * Math.exp(-flowTime / 2) : charged;
  const age = (s.age ?? 0) + flowTime;
  const speed = 2500 * g * .18 ** 2 * .45 / (3 * c.viscosity);
  // Hot gas parcel: buoyant acceleration with linear drag (relaxation time 0.6 s).
  const buoyancy = g * (1.2 / .72 - 1);
  const gas = buoyancy * .6 * (age + .6 * Math.expm1(-age / .6));
  const ash = ashFlight(age, c.wind, 8, 3.5);
  ash.x += (s.ash?.x ?? 0) - ashFlight(s.age ?? 0, c.wind, 8, 3.5).x;
  return { pressure, vent, age, lava: (s.lava ?? 0) + speed * flowTime, ash, gas };
}
export function rockStep(s, c, dt) {
  const excess = (s.temperature ?? 1050) - 20;
  const temperature = 20 + excess * Math.exp(-dt * c.cooling / 1000);
  const hot = Math.min(dt, Math.max(0, 1000 / c.cooling * Math.log(excess / 580)));
  // Diffusion-limited coarsening while the sample remains above the solidus.
  return { temperature, grain: Math.cbrt((s.grain ?? .03) ** 3 + hot * 4e-10) };
}
export function seismicWave(t, distance) {
  const p = distance / 6, s = distance / 3.5;
  const pulse = (arrival, hz) => t < arrival ? 0 : Math.exp(-.8 * (t - arrival)) * Math.sin(2 * Math.PI * hz * (t - arrival));
  return { p, s, displacement: (pulse(p, 4) + 2 * pulse(s, 2)) / (1 + distance / 30) };
}
