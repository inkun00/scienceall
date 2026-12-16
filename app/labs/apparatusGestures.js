const consume = (event) => {
  if (event.cancelable) event.preventDefault();
  event.stopPropagation();
};
const point = (event) => ({ x: event.clientX, y: event.clientY });
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a, b, box) => ({
  x: ((a.x + b.x) / 2 - box.left) / box.width,
  y: ((a.y + b.y) / 2 - box.top) / box.height,
});

export function bindApparatusGestures(panel, selectedStage, zoomSurface) {
  const win = panel.ownerDocument.defaultView;
  const listeners = new AbortController();
  const options = { capture: true, passive: false, signal: listeners.signal };
  const contacts = new Map();
  const suppressed = new Set();
  const recentClicks = new Map();
  let pinch = null;
  let cancelEvent;

  function stageAt(event) {
    const stage = selectedStage();
    return stage?.contains(event.target) ? stage : null;
  }

  function wheel(event) {
    // Chrome can report buttons=0 during a captured drag. Let the held tool receive its wheel input.
    if (event.target.hasAttribute?.('data-strata-cup-held') || event.target.hasAttribute?.('data-apparatus-held') || event.target.closest?.('[data-apparatus-held]')) return;
    // Keep browser zoom and the apparatus' held-tool rotation shortcuts.
    if (pinch || event.target.closest?.('select, input, textarea') || event.buttons || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
        !event.deltaY || !event.cancelable) return;
    const stage = stageAt(event);
    if (!stage) return;
    const surface = zoomSurface(stage);
    const box = surface.viewport();
    if (!box.width || !box.height) return;
    const pos = point(event);
    if (pos.x < box.left || pos.x > box.left + box.width || pos.y < box.top || pos.y > box.top + box.height) return;
    const anchor = midpoint(pos, pos, box);
    const units = [1, 16, box.height][event.deltaMode] || 1;
    const delta = Math.max(-140, Math.min(140, event.deltaY * units));
    consume(event);
    surface.controller.zoomFrom(surface.controller.getView(), Math.exp(-delta * .003), anchor);
  }

  function cancelTool(first) {
    let target = first.captureTarget ?? first.target;
    while (target && target !== panel && !target.hasPointerCapture?.(first.id)) target = target.parentElement;
    const captureTarget = target?.hasPointerCapture?.(first.id) ? target : first.target;
    // Dispatch to the original capture owner, rather than turning a pinch into
    // a drop. Both DOM tools and WebGL tools already roll back on pointercancel.
    cancelEvent = new win.PointerEvent('pointercancel', {
      bubbles: true, pointerType: 'touch', pointerId: first.id, isPrimary: first.primary,
      clientX: first.position.x, clientY: first.position.y,
    });
    captureTarget.dispatchEvent(cancelEvent);
    cancelEvent = undefined;
  }

  function capture(id) {
    try { panel.setPointerCapture(id); } catch { /* The contact may already be lifted. */ }
  }

  function down(event) {
    if (event.pointerType !== 'touch') return;
    const stage = stageAt(event);
    if (!stage) return;
    recentClicks.delete(event.pointerId);
    const id = event.pointerId;
    // A new primary touch proves the old touch sequence is no longer down,
    // even if the OS swallowed its last event. Don't trap the next gesture.
    if (event.isPrimary && (suppressed.size || contacts.size)) clear();
    if (suppressed.size) {
      consume(event);
      suppressed.add(id);
      capture(id);
      return;
    }
    const contact = { id, stage, target: event.target, primary: event.isPrimary, position: point(event) };
    const first = contacts.values().next().value;
    if (!first) { contacts.set(id, contact); return; }
    if (contacts.size !== 1 || first.stage !== stage) return;
    // A finger holding a rotatable upper-grade tool can still twist it. Pinch
    // with both fingers on the background there, or use its round turn handle.
    if (first.target.closest?.('[data-apparatus-twist]')) return;
    const surface = zoomSurface(stage);
    const box = surface.viewport();
    if (!box.width || !box.height) return;
    consume(event);
    cancelTool(first);
    contacts.set(id, contact);
    pinch = {
      firstId: first.id, secondId: id, stage, ...surface, box,
      gap: Math.max(8, distance(first.position, contact.position)),
      anchor: midpoint(first.position, contact.position, box),
      start: surface.controller.getView(),
    };
    for (const pointerId of [first.id, id]) {
      suppressed.add(pointerId);
      capture(pointerId);
    }
  }

  function move(event) {
    const contact = contacts.get(event.pointerId);
    if (contact) contact.position = point(event);
    if (!suppressed.has(event.pointerId)) return;
    consume(event);
    if (!pinch) return;
    const { controller, start, anchor, box, stage, viewport } = pinch;
    const a = contacts.get(pinch.firstId)?.position;
    const b = contacts.get(pinch.secondId)?.position;
    const current = viewport();
    if (!a || !b || stage !== selectedStage() ||
        ['left', 'top', 'width', 'height'].some(key => Math.abs(box[key] - current[key]) > 2)) {
      pinch = null;
      return;
    }
    const next = midpoint(a, b, box);
    controller.zoomFrom(start, Math.max(8, distance(a, b)) / pinch.gap, anchor, next);
  }

  function end(event) {
    if (event === cancelEvent) return;
    const id = event.pointerId;
    contacts.delete(id);
    if (!suppressed.delete(id)) return;
    consume(event);
    if (pinch?.firstId === id || pinch?.secondId === id) pinch = null;
    if (panel.hasPointerCapture(id)) panel.releasePointerCapture(id);
    recentClicks.set(id, win.performance.now());
    // Keep only a few pointer IDs for immediate synthesized click suppression.
    if (recentClicks.size > 8) recentClicks.delete(recentClicks.keys().next().value);
  }

  function click(event) {
    const time = recentClicks.get(event.pointerId);
    if (time !== undefined && win.performance.now() - time < 800) consume(event);
  }

  function captureChanged(event) {
    const id = event.pointerId;
    if (event.type === 'gotpointercapture') {
      const contact = contacts.get(id);
      if (contact) contact.captureTarget = event.target;
    } else if (event.target === panel && suppressed.has(id)) {
      end(event);
    }
  }

  function cancel() {
    pinch = null;
    for (const [id, contact] of contacts) {
      if (suppressed.has(id)) continue;
      cancelTool(contact);
      suppressed.add(id);
      capture(id);
    }
    contacts.clear();
  }

  function clear() {
    pinch = null;
    contacts.clear();
    for (const id of suppressed) {
      if (panel.hasPointerCapture(id)) panel.releasePointerCapture(id);
    }
    suppressed.clear();
    recentClicks.clear();
  }

  panel.addEventListener('wheel', wheel, options);
  panel.addEventListener('pointerdown', down, options);
  panel.addEventListener('click', click, options);
  win.addEventListener('pointermove', move, options);
  win.addEventListener('pointerup', end, options);
  win.addEventListener('pointercancel', end, options);
  win.addEventListener('gotpointercapture', captureChanged, options);
  win.addEventListener('lostpointercapture', captureChanged, options);
  win.addEventListener('blur', cancel, { signal: listeners.signal });
  return { cancel, dispose() { cancel(); listeners.abort(); clear(); } };
}
