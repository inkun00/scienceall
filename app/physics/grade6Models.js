// Closed-form relaxation of a sensor, thermal mass or mixed volume.
export const relax = (start, target, dt, tau) =>
  start + (target - start) * -Math.expm1(-dt/tau);

export const day = 86400;
export const year = day * 365.2422;
export const siderealDay = day / (1 + day / year);

function cycle(id, seconds, fromPart, toPose) {
  return {
    timeScales: seconds > day ? [1,3600,86400,604800] : [1,60,600,3600],
    initialState: parts => ({ phase: fromPart(parts[id]) }),
    step({ held, parts, state, dt }) {
      if (held === id) state.phase = fromPart(parts[id]);
      else if (dt) state.phase = (state.phase + dt/seconds) % 1;
      return state;
    },
    pose: ({ state }) => ({ [id]: toPose(state.phase) }),
  };
}
export const sliderCycle = (id, seconds, start, span) =>
  cycle(id, seconds, p => (p.x-start)/span, t => ({ x: start+span*t }));
export const orbitCycle = (id, seconds, x, y, rx, ry) =>
  cycle(id, seconds, p => Math.atan2((y-p.y)/ry, (p.x-x)/rx)/(2*Math.PI),
    t => ({ x: x+rx*Math.cos(t*2*Math.PI), y: y-ry*Math.sin(t*2*Math.PI) }));

// Local east/north/up vector. Project the ground toward the viewer
// (north). Keep the direction at noon and clip the shadow at the board edge.
export function solarDiagram(hour, latitude, declination, foot, stick) {
  const rad = Math.PI/180;
  const H = (hour-12)*15*rad, lat = latitude*rad, dec = declination*rad;
  const east = -Math.sin(H)*Math.cos(dec);
  const north = Math.cos(lat)*Math.sin(dec)-Math.sin(lat)*Math.cos(dec)*Math.cos(H);
  const up = Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*Math.cos(dec)*Math.cos(H);
  if (up <= 1e-6) return [];
  const x = 50-east*26, y = foot-stick-45*up+8*north;
  const ratio = Math.min(stick/up, 80/Math.abs(east), 30/Math.abs(north));
  return [
    { kind: 'ball', x, y, width: 6, height: 12, color: '#efb52c' },
    { kind: 'beam', x, y, to: [50, foot-stick], color: '#efb52c', opacity: .65 },
    { kind: 'beam', x: 50, y: foot, to: [50+ratio*east/2, foot-ratio*north/5], height: 2, color: '#495166' },
  ];
}
