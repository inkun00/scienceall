const boardWidth = 400;
const boardHeight = 200;

export function boardPoint(x, y) {
  return [x * boardWidth / 100, y * boardHeight / 100];
}

const sizes = {
  ball: [22, 22], block: [34, 24], container: [42, 33], liquid: [33, 15],
  lens: [23, 29], mirror: [29, 21], lamp: [27, 27], probe: [16, 32],
  card: [35, 24], wheel: [25, 25], wire: [30, 10], layer: [47, 9], beam: [24, 3],
};

export function partSize({ kind, width, height }) {
  const [defaultWidth, defaultHeight] = sizes[kind] ?? sizes.block;
  return [width == null ? defaultWidth : width * boardWidth / 100,
    height == null ? defaultHeight : height * boardHeight / 100];
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round = (value) => Math.round(value * 1000) / 1000;
export const signedAngle = (degrees) => ((degrees % 360 + 540) % 360) - 180;

export function initialParts(lab, saved = {}) {
  return Object.fromEntries(lab.parts.map((part) => {
    const savedPosition = Object.hasOwn(saved, part.id) ? saved[part.id] : undefined;
    const x = Number.isFinite(savedPosition?.x) ? savedPosition.x : part.x;
    const y = Number.isFinite(savedPosition?.y) ? savedPosition.y : part.y;
    const pose = { ...part, ...movePart(part, x, y) };
    if (part.rotatable) pose.rotation = signedAngle(Number.isFinite(savedPosition?.rotation)
      ? savedPosition.rotation : part.rotation ?? 0);
    return [part.id, pose];
  }));
}

export function movePart(part, x, y) {
  const [minX, maxX, minY, maxY] = part.bounds ?? [4, 96, 8, 87];
  return {
    x: part.fixed || part.axis === 'y' ? part.x : round(clamp(x, minX, maxX)),
    y: part.fixed || part.axis === 'x' ? part.y : round(clamp(y, minY, maxY)),
  };
}

export function snapPart(part, position, zones = []) {
  if (!part.snap?.length) return position;
  const distance = (zone) => Math.hypot(zone.x - position.x, zone.y - position.y);
  const nearest = zones.filter((zone) => part.snap.includes(zone.id) && distance(zone) <= (zone.radius ?? 8))
    .sort((a, b) => distance(a) - distance(b))[0];
  return nearest ? { ...position, ...movePart(part, nearest.x, nearest.y) } : position;
}

const stopped = { x: 0, y: 0, rotation: 0 };

// Integrate the old setup up to the instant of a gesture. Apply the new
// boundary conditions at dt=0, without rewinding heat, motion or mass transfer.
export function createUpperExperiment(lab, saved = {}) {
  const positions = { ...saved.upperPositions };
  let parts = initialParts(lab, positions);
  let time = Number.isFinite(saved.upperElapsed) ? Math.max(0, saved.upperElapsed) : 0;
  let state = saved.upperState == null ? lab.initialState?.(parts) : structuredClone(saved.upperState);
  let held = null;
  let velocity = stopped;
  let active = Boolean(time || Object.keys(positions).length || lab.startOnOpen);
  let samples = [];
  const input = () => ({ parts, state, time, held, velocity });

  function syncPoses() {
    const poses = lab.pose?.(input());
    if (!poses) return;
    const next = { ...parts };
    for (const [id, pose] of Object.entries(poses)) {
      if (id !== held && next[id]) next[id] = { ...next[id], ...pose };
    }
    parts = next;
  }

  function step(dt, previousParts = parts) {
    time += dt;
    if (lab.step) state = lab.step({ ...input(), previousParts, dt }) ?? state;
    syncPoses();
  }

  function measureVelocity(part, now) {
    const last = samples.at(-1);
    const angle = last ? last.angle + signedAngle((part.rotation ?? 0) - last.angle) : part.rotation ?? 0;
    samples.push({ x: part.x, y: part.y, now, angle });
    while (samples.length > 2 && samples[1].now < now - 100) samples.shift();
    const [first, second] = samples;
    const start = Math.max(first.now, now - 100);
    const seconds = (now - start) / 1000;
    if (!second || seconds <= .001) { velocity = stopped; return; }
    const fraction = second.now === first.now ? 0 : (start - first.now) / (second.now - first.now);
    const rate = (key) => (samples.at(-1)[key] - first[key] - fraction * (second[key] - first[key])) / seconds;
    velocity = { x: rate('x'), y: rate('y'), rotation: rate('angle') };
  }

  syncPoses();
  return {
    input,
    positions,
    get active() { return active; },
    snapshot() {
      return structuredClone({ upperPositions: positions, upperState: state, upperElapsed: time });
    },
    advance(seconds, scale = 1) {
      if (!active || seconds <= 0) return;
      const steps = lab.step ? Math.min(3600, Math.ceil(seconds * 60)) : 1;
      const dt = seconds * scale / steps;
      for (let i = 0; i < steps; i++) step(dt);
    },
    grab(id, now) {
      active = true;
      held = id;
      samples = [];
      measureVelocity(parts[id], now);
      step(0);
    },
    move(id, position, now) {
      const previous = parts;
      const old = previous[id];
      const pose = movePart(old, position.x, position.y);
      if (old.rotatable) pose.rotation = signedAngle(position.rotation ?? old.rotation);
      measureVelocity({ ...old, ...pose }, now);
      if (pose.x === old.x && pose.y === old.y && (!old.rotatable || pose.rotation === old.rotation)) return;
      positions[id] = pose;
      parts = { ...previous, [id]: { ...old, ...pose } };
      step(0, previous);
    },
    release(now, cancelled = false) {
      if (!held) return;
      measureVelocity(parts[held], now);
      if (cancelled) velocity = stopped;
      held = null;
      step(0);
      velocity = stopped;
      samples = [];
    },
  };
}
