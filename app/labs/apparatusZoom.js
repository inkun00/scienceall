
const bindings = new WeakMap();
const zoomStep = 1.25;

export function getApparatusZoom(canvas) {
  return bindings.get(canvas);
}

// Guard cleanup against a late disposer removing a newer camera on the same canvas.
export function registerApparatusZoom(canvas, controller) {
  bindings.set(canvas, controller);
  return () => {
    if (bindings.get(canvas) === controller) bindings.delete(canvas);
  };
}

export function stepApparatusZoom(ratio, direction, min = .64, max = 2.5) {
  const next = direction === 0 ? 1 : ratio * (direction > 0 ? zoomStep : 1 / zoomStep);
  return Math.max(min, Math.min(max, next));
}

// Dedicated cameras may use their authored orbit, tilt and screen-space picking.
// Zoom the real lens so raycasts and projected touch targets use the same view.
export function attachProjectionZoom(canvas, camera, redraw, { min = .64, max = 2.5 } = {}) {
  const fittedZoom = camera.zoom;
  const getRatio = () => camera.zoom / fittedZoom;
  return registerApparatusZoom(canvas, {
    getRatio,
    change(direction) {
      const ratio = stepApparatusZoom(getRatio(), direction, min, max);
      camera.zoom = fittedZoom * ratio;
      camera.updateProjectionMatrix();
      redraw();
      return ratio;
    },
  });
}
