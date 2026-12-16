import { captureGrip, releaseGrip, surfacePick } from './surfaceGrip.js';
import * as THREE from 'three';
import { applyHandCursor } from './handCursor3d.js';
import { touchPick } from './benchTools.js';

// A cancelled drag is never a drop. Each experiment owns the coupled state
// to restore, so undoing a gesture does not reset the entire quest.
export function bindPointerController(canvas, cameraRig, targets, handlers) {
  const ray = new THREE.Raycaster();
  let mode = null;
  let hovered = null;

  function setRay(event) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new THREE.Vector2(
        ((event.clientX - r.left) / r.width) * 2 - 1,
        1 - ((event.clientY - r.top) / r.height) * 2,
      ),
      cameraRig.camera,
    );
  }

  function pick() {
    return surfacePick(ray.intersectObjects(targets, false)) ?? null;
  }

  function onContext(e) { e.preventDefault(); }
  function onWheel(e) { e.preventDefault(); cameraRig.zoomBy(e.deltaY); }
  function onDblClick(e) {
    setRay(e);
    if (!pick()) {
      cameraRig.reset();
      handlers.onCameraReset?.();
    }
  }

  function onDown(e) {
    if (mode) return;
    if (e.pointerType === 'mouse' && e.button === 2) {
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      mode = { kind: 'pan', id: e.pointerId, lastX: e.clientX, lastY: e.clientY };
      applyHandCursor(canvas, 'pan');
      handlers.onHandMode?.('pan');
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const picked = touchPick(e,setRay,pick);
    if (!picked) {
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      mode = { kind: 'orbit', id: e.pointerId, lastX: e.clientX, lastY: e.clientY };
      applyHandCursor(canvas, 'orbit');
      handlers.onHandMode?.('orbit');
      return;
    }
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    captureGrip(canvas, picked);
    const restore = handlers.checkpoint?.(picked);
    const extra = handlers.onItemDown?.(picked, ray, e) ?? {};
    mode = { kind: 'item', restore, id: e.pointerId, part: picked.part, lastX: e.clientX, lastY: e.clientY, ...extra };
    const cursor = extra.cursor ?? 'grab';
    applyHandCursor(canvas, cursor);
    handlers.onHandMode?.(cursor);
  }

  function onMove(e) {
    if (mode && mode.id !== e.pointerId) return;
    if (mode?.kind === 'orbit') {
      cameraRig.orbitBy(e.clientX - mode.lastX, e.clientY - mode.lastY);
      mode.lastX = e.clientX;
      mode.lastY = e.clientY;
      return;
    }
    if (mode?.kind === 'pan') {
      cameraRig.panBy(e.clientX - mode.lastX, e.clientY - mode.lastY);
      mode.lastX = e.clientX;
      mode.lastY = e.clientY;
      return;
    }
    setRay(e);
    if (!mode) {
      const next = pick()?.part ?? null;
      if (next !== hovered) {
        hovered = next;
        const c = hovered ? 'ready' : 'idle';
        applyHandCursor(canvas, c);
        handlers.onHandMode?.(c);
      }
      return;
    }
    const nextCursor = handlers.onItemMove?.(mode, ray, e);
    if (nextCursor) {
      applyHandCursor(canvas, nextCursor);
      handlers.onHandMode?.(nextCursor);
    }
    mode.lastX = e.clientX;
    mode.lastY = e.clientY;
  }

  function onUp(e) {
    if (!mode || (e && mode.id !== e.pointerId)) return;
    releaseGrip(canvas);
    const current = mode;
    mode = null;
    if (canvas.hasPointerCapture(current.id)) canvas.releasePointerCapture(current.id);
    if (current.kind === 'item') {
      if (e?.type === 'pointerup') handlers.onItemUp?.(current, ray, e);
      else current.restore?.();
    }
    const c = hovered ? 'ready' : 'idle';
    applyHandCursor(canvas, c);
    handlers.onHandMode?.(c);
  }

  const cancel = () => onUp();
  const escape = e => { if (e.key === 'Escape' && mode) { e.stopPropagation(); cancel(); } };
  window.addEventListener('blur',cancel);
  window.addEventListener('keydown',escape,true);
  canvas.addEventListener('contextmenu', onContext);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('dblclick', onDblClick);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('lostpointercapture', onUp);

  return {
    cancel,
    getActivePart: () => (mode?.kind === 'item' ? mode.part : hovered),
    dispose() {
      releaseGrip(canvas);
      window.removeEventListener('blur',cancel);
      window.removeEventListener('keydown',escape,true);
      canvas.removeEventListener('contextmenu', onContext);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('dblclick', onDblClick);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('lostpointercapture', onUp);
      applyHandCursor(canvas, 'idle');
    },
  };
}
