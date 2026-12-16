import { useEffect, useRef } from 'react';
import { createWorkbench, tickMs } from '../physics/workbench.js';

// Cards retain their natural layout and native button activation when tapped.
export function useCardPlacement(onPlace) {
  const surface = useRef(null);
  const grip = useRef(null);
  const skipClick = useRef(false);
  const latest = useRef(onPlace);
  latest.current = onPlace;
  function stop() {
    const g = grip.current;
    if (!g) return;
    cancelAnimationFrame(g.frame);
    g.engine?.dispose();
    g.ghost?.remove();
    g.hover?.removeAttribute('data-card-over');
    grip.current = null;
  }
  useEffect(() => stop, []);
  function targetAt(x, y) {
    const target = document.elementFromPoint(x, y)?.closest('[data-card-target]');
    return surface.current?.contains(target) ? target : null;
  }
  function coords(x, y) {
    const r = surface.current.getBoundingClientRect();
    return { x: (x - r.left) * 400 / r.width, y: (y - r.top) * 200 / r.height };
  }
  function move(event) {
    const g = grip.current;
    if (!g || event.pointerId !== g.pointerId) return;
    if (!g.dragging && Math.hypot(event.clientX - g.x, event.clientY - g.y) < 6) return;
    if (!g.dragging) {
      g.dragging = true;
      skipClick.current = true;
      const r = g.source.getBoundingClientRect();
      g.ghost = document.createElement('span');
      g.ghost.className = 'moving-picture-card';
      g.ghost.setAttribute('aria-hidden', 'true');
      g.ghost.textContent = g.source.textContent;
      g.ghost.style.maxWidth = `${r.width}px`;
      surface.current.append(g.ghost);
      const p = coords(g.x, g.y);
      // Keep the same fraction of the card under the pointer even when the
      // label wraps differently on the smaller floating copy.
      const fx=(g.x-r.left)/r.width,fy=(g.y-r.top)/r.height;
      g.ghost.style.transform=`translate(${-100*fx}%, ${-100*fy}%)`;
      g.ghost.style.left = `${p.x / 4}%`;
      g.ghost.style.top = `${p.y / 2}%`;
      createWorkbench([{ id: 'card', ...p, w: 4, h: 4 }]).then((engine) => {
        if (grip.current !== g) { engine.dispose(); return; }
        g.engine = engine;
        engine.grab('card');
        let previous = performance.now();
        let lag = 0;
        function animate(now) {
          lag += Math.min(80, now - previous);
          previous = now;
          const pt = coords(g.toX, g.toY);
          engine.move(pt.x, pt.y);
          while (lag >= tickMs) { engine.step(); lag -= tickMs; }
          const b = engine.bodies.get('card');
          g.ghost.style.left = `${b.position.x / 4}%`;
          g.ghost.style.top = `${b.position.y / 2}%`;
          g.frame = requestAnimationFrame(animate);
        }
        g.frame = requestAnimationFrame(animate);
      }).catch(() => { g.ghost?.remove(); });
    }
    g.toX = event.clientX;
    g.toY = event.clientY;
    const target = targetAt(g.toX, g.toY);
    if (g.hover !== target) {
      g.hover?.removeAttribute('data-card-over');
      target?.setAttribute('data-card-over', '');
      g.hover = target;
    }
  }
  function cardProps(id) {
    return {
      onPointerDown(event) {
        if (grip.current || event.button !== 0) return;
        skipClick.current = false;
        const node = event.currentTarget;
        node.setPointerCapture(event.pointerId);
        grip.current = { id, source: node, pointerId: event.pointerId, x: event.clientX, y: event.clientY };
      },
      onPointerMove: move,
      onPointerUp(event) {
        const g = grip.current;
        if (!g || event.pointerId !== g.pointerId) return;
        const target = g.dragging && targetAt(event.clientX, event.clientY);
        stop();
        if (target) latest.current(id, Number(target.dataset.cardTarget));
      },
      onLostPointerCapture(event) { if (grip.current?.pointerId === event.pointerId) stop(); },
      onClickCapture(event) {
        if (skipClick.current && event.detail !== 0) {
          skipClick.current = false;
          event.preventDefault();
          event.stopPropagation();
        }
      },
    };
  }
  return { surface, cardProps };
}
