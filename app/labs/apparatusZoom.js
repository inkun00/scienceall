const bindings = new WeakMap();
export const homeApparatusView = Object.freeze({ scale: 1, x: 0, y: 0 });

export function getApparatusZoom(canvas) {
  return bindings.get(canvas);
}

export function registerApparatusZoom(canvas, controller) {
  bindings.set(canvas, controller);
  return () => {
    if (bindings.get(canvas) === controller) bindings.delete(canvas);
  };
}

// x/y are translations in fractions of the unscaled viewport, from its top left.
export function anchoredApparatusView(view, multiplier, anchor, nextAnchor = anchor, min = .64, max = 2.5) {
  const scale = Math.max(min, Math.min(max, view.scale * multiplier));
  const factor = scale / view.scale;
  return {
    scale,
    x: Math.max(.15 - scale, Math.min(.85, nextAnchor.x - (anchor.x - view.x) * factor)),
    y: Math.max(.15 - scale, Math.min(.85, nextAnchor.y - (anchor.y - view.y) * factor)),
  };
}

// Apply the screen-space lens shift in the projection itself. Rendering, raycasts,
// and projected hit targets then agree at any depth, for both camera types.
export function attachProjectionZoom(canvas, camera, redraw, { min = .64, max = 2.5 } = {}) {
  const updateProjection = camera.updateProjectionMatrix;
  let view = homeApparatusView;
  function projectView() {
    updateProjection.call(camera);
    if (view === homeApparatusView) return;
    const { scale, x, y } = view;
    const offsetX = scale - 1 + 2 * x;
    const offsetY = 1 - scale - 2 * y;
    const m = camera.projectionMatrix.elements;
    for (let i = 0; i < 16; i += 4) {
      m[i] = scale * m[i] + offsetX * m[i + 3];
      m[i + 1] = scale * m[i + 1] + offsetY * m[i + 3];
    }
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  camera.updateProjectionMatrix = projectView;
  const setView = (next) => {
    view = next;
    projectView();
    redraw();
  };
  const unregister = registerApparatusZoom(canvas, {
    getView: () => view,
    zoomFrom: (start, multiplier, anchor, nextAnchor) => setView(anchoredApparatusView(start, multiplier, anchor, nextAnchor, min, max)),
    reset: () => setView(homeApparatusView),
  });
  return () => {
    unregister();
    if (camera.updateProjectionMatrix === projectView) {
      camera.updateProjectionMatrix = updateProjection;
      camera.updateProjectionMatrix();
    }
  };
}

// The 2D board keeps its original layout box. Clip the scaled content to that
// viewport; the transformed client rects remain the source of pointer geometry.
export function createBoardZoom(stage) {
  let view = homeApparatusView;
  function setView(next) {
    view = next;
    if (next === homeApparatusView) {
      stage.removeAttribute('data-board-view');
      for (const name of ['scale', 'x', 'y', 'clip']) stage.style.removeProperty('--board-view-' + name);
      return;
    }
    const { scale, x, y } = next;
    const inset = [-y, x + scale - 1, y + scale - 1, -x]
      .map(edge => Math.max(0, edge / scale) * 100 + '%').join(' ');
    stage.style.setProperty('--board-view-scale', scale);
    stage.style.setProperty('--board-view-x', 100 * x + '%');
    stage.style.setProperty('--board-view-y', 100 * y + '%');
    stage.style.setProperty('--board-view-clip', inset);
    stage.setAttribute('data-board-view', '');
  }
  return {
    getView: () => view,
    zoomFrom: (start, multiplier, anchor, nextAnchor) => setView(anchoredApparatusView(start, multiplier, anchor, nextAnchor)),
    reset: () => setView(homeApparatusView),
    viewport() {
      const rect = stage.getBoundingClientRect();
      const width = rect.width / view.scale;
      const height = rect.height / view.scale;
      return { left: rect.left - view.x * width, top: rect.top - view.y * height, width, height };
    },
  };
}
