// Exponential response with time constant tau (seconds).
export const approach = (current, target, dt, tau) =>
  current + (target - current) * -Math.expm1(-dt / tau);
export const radians = part => (part.rotation ?? 0) * Math.PI / 180;

// The board is twice as wide as it is tall. Rotate the *tip* of the
// tool in physical coordinates before converting back to board coordinates.
export function tip(part, y, x = 0) {
  const angle = radians(part);
  return {
    x: part.x + x * Math.cos(angle) - .5 * y * Math.sin(angle),
    y: part.y + x * 2 * Math.sin(angle) + y * Math.cos(angle),
  };
}

// Dry material or liquid dispensing from a narrow-necked bottle.
export function spout(part, target, width, top) {
  const lip = tip(part, -(part.height ?? 14) / 2);
  const opening = Math.min(1, Math.max(0, (Math.abs(part.rotation ?? 0) - 60) / 60));
  const inside = Math.abs(lip.x - target.x) < width / 2 && lip.y <= top;
  return { ...lip, inside, opening };
}

export const travel = (a, b) => Math.hypot(2 * (a.x - b.x), a.y - b.y);

// Consumers without a history (catalog, saved poses, read-only preview)
// see the experiment with its current setup held constant from t=0.
export function withHistory(lab) {
  if (!lab.step) return lab;
  const model = { ...lab };
  for (const key of ['read', 'output', 'ready']) {
    if (!lab[key]) continue;
    model[key] = context => {
      if (context.state) return lab[key](context);
      const input = {
        ...context, state: lab.initialState(context.parts),
        previousParts: context.parts, dt: Math.max(0, context.time || 0),
      };
      input.state = lab.step(input) ?? input.state;
      return lab[key](input);
    };
  }
  return model;
}

// Backward Euler on a 1D rod. End faces are insulated, lateral faces
// lose heat to ambient air. Thomas algorithm for the tridiagonal system.
export function diffuseRod(temperatures, diffusivity, heater, dt) {
  const dx = .01;
  const d = diffusivity * dt / (dx * dx);
  const cooling = dt / 600;
  const upper = [], rhs = [];
  const last = temperatures.length - 1;
  for (let i = 0; i <= last; i++) {
    const contact = heater === null ? 0 : Math.max(0, 1 - Math.abs(i - heater)) * dt / 2;
    const diagonal = 1 + cooling + contact + d * (i === 0 || i === last ? 1 : 2);
    const divisor = diagonal + d * (upper[i - 1] ?? 0);
    upper[i] = -d / divisor;
    rhs[i] = (temperatures[i] + 22 * cooling + 72 * contact + d * (rhs[i - 1] ?? 0)) / divisor;
  }
  for (let i = last - 1; i >= 0; i--) rhs[i] -= upper[i] * rhs[i + 1];
  return rhs;
}
