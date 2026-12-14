export const clampLift = (value) => Math.min(1, Math.max(0, value));

export function bindLiftGesture(surface, { hit, project, settings, preview, commit, rotate }) {
  let held;

  function press(event) {
    if (event.button !== 0 || held) return;
    const pointer = { x: event.clientX, y: event.clientY };
    const part = hit(pointer, event.pointerType);
    if (!part && !rotate) return;
    event.preventDefault();
    surface.focus({ preventScroll: true });
    surface.setPointerCapture(event.pointerId);
    const { push, maxPush, jointFit, cargo, angle } = settings();
    held = { part, pointer, id: event.pointerId, initial: part === 'handle' ? push / maxPush : jointFit, cargo, angle };
    if (part === 'weight') {
      const position = project(part, cargo);
      held.offset = { x: position.x - pointer.x, y: position.y - pointer.y };
    } else if (part) {
      const start = project(part, 0), end = project(part, 1);
      held.rail = { x: end.x - start.x, y: end.y - start.y };
    }
    surface.style.cursor = 'grabbing';
  }

  function move(event) {
    const pointer = { x: event.clientX, y: event.clientY };
    if (!held) {
      surface.style.cursor = hit(pointer, event.pointerType) || rotate ? 'grab' : 'default';
      return;
    }
    if (event.pointerId !== held.id) return;
    const x = pointer.x - held.pointer.x;
    const y = pointer.y - held.pointer.y;
    const { part, rail, initial } = held;
    if (part === 'weight') {
      if (!held.next && Math.hypot(x, y) < 3) return;
      held.next = { x: pointer.x + held.offset.x, y: pointer.y + held.offset.y, cargo: held.cargo };
    } else if (rail) {
      held.next = clampLift(initial + (x * rail.x + y * rail.y) / Math.max(1, rail.x ** 2 + rail.y ** 2));
    } else {
      rotate(held.angle - x * .008);
      return;
    }
    if (part === 'handle') {
      const step = Math.round(held.next * settings().maxPush);
      held.minimum = Math.min(held.minimum ?? settings().push, step);
    }
    preview({ part, value: held.next, minimum:held.minimum });
  }

  function release(event, cancelled = false) {
    if (!held || held.id !== event.pointerId) return;
    if (!cancelled && held.next !== undefined) move(event);
    const { part, next, cargo, minimum } = held;
    const heldAngle = held.angle;
    held = undefined;
    surface.style.cursor = '';
    if (surface.hasPointerCapture(event.pointerId)) surface.releasePointerCapture(event.pointerId);
    if (cancelled && !part) rotate(heldAngle);
    if (cancelled || next === undefined) {
      preview(null);
      return;
    }
    if (part === 'weight') {
      const destination = cargo === 'heavy' ? 'light' : 'heavy';
      const dock = project(part, destination);
      const tolerance = Math.max(25, Math.min(54, surface.clientWidth * .09));
      commit(part, Math.hypot(next.x - dock.x, next.y - dock.y) <= tolerance ? destination : cargo);
    } else {
      commit(part, next, minimum);
    }
  }

  const cancel = (event) => release(event, true);
  function abort(event) {
    if (!held || (event.type === 'keydown' && event.key !== 'Escape')) return;
    event.preventDefault();
    cancel({pointerId:held.id});
  }
  window.addEventListener('blur',abort);
  const events = { keydown:abort,pointerdown: press, pointermove: move, pointerup: release, pointercancel: cancel, lostpointercapture: cancel };
  for (const [name, callback] of Object.entries(events)) surface.addEventListener(name, callback);
  return () => {
    window.removeEventListener('blur',abort);
    for (const [name, callback] of Object.entries(events)) surface.removeEventListener(name, callback);
    if (held && surface.hasPointerCapture(held.id)) surface.releasePointerCapture(held.id);
    surface.style.cursor = '';
  };
}
