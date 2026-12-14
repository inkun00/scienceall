import * as THREE from 'three';
import { benchRenderer, checkpointBodies, closeView, liveInstrument } from './benchTools.js';

// Keep a fixed eye on a mobile instrument or a selected area. The user can
// still orbit, zoom and operate tools while inspecting it.
export function benchStation(room, canvas, views, bodies = []) {
  const draw = benchRenderer(room.renderer, room.scene, room.camera);
  const output = liveInstrument(canvas);
  let current = -1, serial = 0, tracking, position, idleSince = 0;
  const target = point => typeof point === 'function' ? point() : new THREE.Vector3(...point);
  const panels = visible => {
    for (const item of room.panels ?? []) if (item.parent === room.scene) item.visible = visible;
  };
  const resetCamera = () => {
    panels(true);
    current = -1;
    tracking = null;
    room.cameraRig.reset();
    serial++;
  };
  const close = () => {
    panels(false);
    current = (current + 1) % views.length;
    const [, point, zoom, polar, azimuth] = views[current];
    tracking = typeof point === 'function' ? point : null;
    position = target(point);
    const viewAngle=value=>typeof value==='function'?value(position):value;
    closeView(room.cameraRig, position.x, position.y, position.z, zoom, viewAngle(polar));
    room.cameraRig.setView({azimuth:viewAngle(azimuth) ?? 0});
    serial++;
  };
  const state = [];
  function render(text, active, key, settleMs = 0) {
    if (current !== -1) {
      const [title,,,,,reading] = views[current];
      text = title + ' · ' + (reading?.() ?? text);
    }
    output(text);
    if (tracking && !active) {
      const p = tracking();
      if (p.distanceToSquared(position) > 1e-6) {
        room.cameraRig.setView({targetWorld:p});
        position.copy(p);
      }
    }
    const now = performance.now();
    if (active) idleSince = now;
    // One pixel of settling is plenty to wake a stationary camera. Do not
    // force an extra shadow pass just because a sleeping body jitters.
    state.length = 0;
    if (!active) for (const b of bodies) {
      if (!b.isEnabled()) continue;
      const p = b.translation(), q = b.rotation();
      state.push(Math.round(p.x*1000),Math.round(p.y*1000),Math.round(p.z*1000),
        Math.round(q.x*500),Math.round(q.y*500),Math.round(q.z*500),Math.round(q.w*500));
    }
    draw([serial,text,key,state].join('|'), Boolean(active) || now-idleSince < settleMs);
  }
  function checkpoint(save) {
    const rewind = checkpointBodies(bodies);
    const restore = save();
    return () => {
      rewind();
      restore();
      room.showHand(null);
      serial++;
    };
  }
  return {
    get viewIndex(){return current;},
    render, checkpoint,
    dirty() { serial++; },
    controls(unbind) {
      return {
        closeView() { unbind.cancel(); close(); },
        resetCamera() { unbind.cancel(); resetCamera(); },
      };
    },
    dispose:draw.dispose,
  };
}
