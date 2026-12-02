import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { benchHeight, benchWidth, createWorkbench, dropZone, tickMs } from '../physics/workbench.js';
import { LabScene3D } from './LabScene3D.jsx';
import './physics-bench.css';

const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const layout = ({ x, y, w = 58, h = 42 }) => ({
  left: `${100 * x / benchWidth}%`, top: `${100 * y / benchHeight}%`,
  width: `${100 * w / benchWidth}%`, height: `${100 * h / benchHeight}%`,
});
// An anchored zone's x and y are offsets from the named body's center.
const positionZone = (zone, anchor) => anchor
  ? { ...zone, x: anchor.x + zone.x, y: anchor.y + zone.y }
  : zone;

export function PhysicsBench({ label, hint, items, zones = [], onDrop, onGrab, onMove, onCancel, onBodyPosition, gravity = 0, resetKey, scene3d, sceneState, children }) {
  const field = useRef(null);
  const motion = useRef({ positions: new Map(), invalidate: null });
  const elements = useRef(new Map());
  const zoneElements = useRef(new Map());
  const controller = useRef(null);
  const latest = useRef();
  latest.current = { items, zones, onGrab, onDrop, onMove, onCancel, onBodyPosition };
  const [unavailable, setUnavailable] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const hintId = useId();
  // A lesson may update labels or observations while a tool is held.
  const topology = JSON.stringify(items.map((i) => [i.id, i.w, i.h, i.mass, i.shape, !!i.locked, i.collisionFilter]));
  useLayoutEffect(() => {
    for (const item of items) if (item.seated) controller.current?.seat(item);
  }, [items]);

  useEffect(() => {
    let closed = false;
    let world;
    let frame = 0;
    let previous = 0;
    let lag = 0;
    let held;
    const board = field.current;
    setUnavailable(false);

    function draw() {
      for (const [id, body] of world.bodies) {
        const node = elements.current.get(id);
        if (!node) continue;
        node.style.left = `${body.position.x / 4}%`;
        node.style.top = `${body.position.y / 2}%`;
        node.style.setProperty('--body-angle', `${body.angle}rad`);
        motion.current.positions.set(id, { x: body.position.x, y: body.position.y, angle: body.angle, held: held?.id === id });
        if (!body.isStatic) latest.current.onBodyPosition?.(id, body.position, held?.id === id);
      }
      motion.current.invalidate?.();
    }
    function markZone(zoneId) {
      for (const [id, node] of zoneElements.current) {
        node.toggleAttribute('data-over', zoneId === id);
      }
    }
    function clearHeld() {
      elements.current.get(held.id)?.removeAttribute('data-held');
      markZone(null);
      held = null;
    }
    function update(now) {
      frame = 0;
      lag = Math.min(5 * tickMs, lag + (previous ? now - previous : tickMs));
      previous = now;
      while (lag >= tickMs) {
        world.step();
        lag -= tickMs;
        if (held?.placing) held.frames++;
      }
      draw();
      const activeZones = latest.current.zones.map((zone) => {
        if (!zone.anchor) return zone;
        const positioned = positionZone(zone, world.bodies.get(zone.anchor)?.position);
        const node = zoneElements.current.get(zone.id);
        if (node) {
          node.style.left = `${100 * positioned.x / benchWidth}%`;
          node.style.top = `${100 * positioned.y / benchHeight}%`;
        }
        return positioned;
      });
      if (held) {
        const { id, last, target } = held;
        const body = world.bodies.get(id);
        const point = { ...body.position, angle: body.angle, startX: held.start.x, startY: held.start.y };
        const zoneId = dropZone(activeZones.filter((zone) => zone.anchor !== id), point);
        const zone = activeZones.find((candidate) => candidate.id === zoneId);
        markZone(zoneId);
        if (held.zoneId !== zoneId || Math.hypot(point.x - last.x, point.y - last.y) > .35) {
          held.zoneId = zoneId;
          held.last = point;
          latest.current.onMove?.(id, point, zone);
        }
        if (held.placing && (Math.hypot(point.x - target.x, point.y - target.y) < 1 || held.frames >= 45)) {
          const result = world.release();
          clearHeld();
          latest.current.onDrop?.(id, zoneId, result, zone);
        }
      }
      if (!closed && (held || world.moving())) wake();
      else { previous = 0; lag = 0; }
    }
    function wake() { if (!closed && !frame) frame = requestAnimationFrame(update); }
    createWorkbench(latest.current.items, gravity).then((engine) => {
      if (closed) { engine.dispose(); return; }
      world = engine;
      controller.current = {
        get held() { return held; },
        seat(item) {
          if (held?.id === item.id || !world.seat(item.id, item.x, item.y)) return;
          draw();
        },
        grab(id, pointerId, point) {
          if (held || !world.grab(id)) return false;
          const start = { ...world.bodies.get(id).position };
          held = { id, pointerId, start, target: { ...start }, last: start, frames: 0, zoneId: null,
            offset: point ? { x: start.x - point.x, y: start.y - point.y } : { x: 0, y: 0 } };
          elements.current.get(id)?.setAttribute('data-held', '');
          latest.current.onGrab?.(id);
          wake();
          return true;
        },
        move(x, y) {
          if (!held || held.placing) return;
          held.target = { x: Math.min(400, Math.max(0, x)), y: Math.min(200, Math.max(0, y)) };
          world.move(held.target.x, held.target.y);
          wake();
        },
        place() { if (held) { held.placing = true; wake(); } },
        cancel() {
          if (!held) return;
          const id = held.id;
          world.cancel();
          clearHeld();
          wake();
          latest.current.onCancel?.(id);
        },
      };
      board.dataset.engine = 'matter';
      wake();
    }).catch(() => { if (!closed) setUnavailable(true); });
    return () => {
      closed = true;
      if (frame) cancelAnimationFrame(frame);
      if (held) clearHeld();
      delete board.dataset.engine;
      world?.dispose();
      controller.current = null;
      motion.current.positions.clear();
    };
  }, [topology, gravity, resetKey, attempt]);

  function point(event) {
    const r = field.current.getBoundingClientRect();
    return { x: (event.clientX - r.left) * benchWidth / r.width, y: (event.clientY - r.top) * benchHeight / r.height };
  }
  function movePointer(event) {
    const api = controller.current;
    if (api?.held?.pointerId !== event.pointerId) return;
    const p = point(event);
    api.move(p.x + api.held.offset.x, p.y + api.held.offset.y);
  }
  function key(event, id) {
    const api = controller.current;
    if (!api || event.altKey || event.ctrlKey || event.metaKey) return;
    const direction = directions[event.key];
    if (direction) {
      event.preventDefault();
      if (!api.held) api.grab(id, 'keyboard');
      if (api.held?.id !== id || api.held.pointerId !== 'keyboard') return;
      const step = event.shiftKey ? 2 : 10;
      api.move(api.held.target.x + direction[0] * step, api.held.target.y + direction[1] * step);
    } else if (['Enter', ' ', 'Escape'].includes(event.key)) {
      event.preventDefault();
      if (event.repeat) return;
      if (event.key === 'Escape') api.cancel();
      else if (!api.held) api.grab(id, 'keyboard');
      else if (api.held.id === id && api.held.pointerId === 'keyboard') api.place();
    }
  }
  return <div className="physics-bench">
    <div className="physics-bench-field" ref={field} data-scene="3d" role="group" aria-label={label} aria-describedby={hintId}>
      <LabScene3D factory={scene3d} state={sceneState} motion={motion} items={items} zones={zones} label={label} />
      {zones.map((zone) => <div key={zone.id} className="physics-bench-zone" data-zone-id={zone.id}
        style={layout(positionZone(zone, items.find((item) => item.id === zone.anchor)))}
        ref={(node) => { if (node) zoneElements.current.set(zone.id, node); else zoneElements.current.delete(zone.id); }}>
        {!zone.hideLabel && <span>{zone.label}</span>}
      </div>)}
      {items.map((item) => <button type="button" key={item.id} disabled={!!item.locked} aria-label={item.label}
        className="physics-bench-body" data-body-id={item.id} data-shape={item.shape}
        style={layout(item)}
        ref={(node) => { if (node) elements.current.set(item.id, node); else elements.current.delete(item.id); }}
        onPointerDown={(event) => {
          if (event.button !== 0 || !controller.current?.grab(item.id, event.pointerId, point(event))) return;
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={movePointer} onPointerUp={(event) => {
          if (controller.current?.held?.pointerId !== event.pointerId) return;
          movePointer(event);
          controller.current.place();
        }} onLostPointerCapture={(event) => {
          if (controller.current?.held?.pointerId === event.pointerId && !controller.current.held.placing) controller.current.cancel();
        }} onPointerCancel={(event) => { if (controller.current?.held?.pointerId === event.pointerId) controller.current.cancel(); }} onKeyDown={(event) => key(event, item.id)}
        onBlur={() => { if (controller.current?.held?.pointerId === 'keyboard' && !controller.current.held.placing) controller.current.cancel(); }} />)}
      {children}
    </div>
    <p className="physics-bench-hint" id={hintId}>{unavailable ? '실험대 도구를 불러오지 못했어요.' : hint || '도구를 잡아 옮겨 보세요.'}
      <span className="visually-hidden"> 키보드로는 방향키로 옮기고 Enter로 놓아요. Shift를 함께 누르면 조금씩 움직여요. Escape로 취소해요.</span>
    </p>
    {unavailable && <button type="button" className="button light small" onClick={() => setAttempt((n) => n + 1)}>실험대 다시 열기</button>}
  </div>;
}
