import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import './workbench-screen.css';
import './maximized-apparatus.css';

// Some lessons put a selector or a live reading between the toolbar and the apparatus.
// Measure the stage itself, including when a lesson swaps instruments in fullscreen.
function fitVisibleStage(panel) {
  const stages = '.lab-vessel, .air-scale-surface, .pilot-lift-stage, .gas-exhibit-stage, .lab-scene-3d';
  const boards = '.g3-stage, .g3-board, .lever-stage, .grade4-apparatus, .grade4-food-web, .magnet-rail, .push-pull-stage';
  let current, board, frame = 0;
  const sizes = new ResizeObserver(schedule);
  const contents = new MutationObserver(schedule);
  function schedule() {
    if (!frame) frame = requestAnimationFrame(measure);
  }
  function measure() {
    frame = 0;
    const stage = panel.querySelector(stages);
    if (stage !== current) {
      board?.removeAttribute('data-fit-board');
      current = stage;
      board = stage?.matches('.lab-scene-3d') ? stage.closest(boards) || stage.closest('.physics-bench') : null;
      board?.setAttribute('data-fit-board', '');
      sizes.disconnect();
      sizes.observe(panel);
      for (let node = stage; node && node !== panel; node = node.parentElement) {
        sizes.observe(node);
        for (let before = node.previousElementSibling; before; before = before.previousElementSibling) sizes.observe(before);
      }
    }
    if (stage) {
      const top = stage.getBoundingClientRect().top - panel.getBoundingClientRect().top + panel.scrollTop;
      const available = Math.max(1, Math.floor(panel.clientHeight - top - 10)) + 'px';
      if (panel.style.getPropertyValue('--stage-room') !== available) panel.style.setProperty('--stage-room', available);
    }
  }
  measure();
  contents.observe(panel, { childList: true, subtree: true });
  return () => {
    sizes.disconnect();
    contents.disconnect();
    cancelAnimationFrame(frame);
    board?.removeAttribute('data-fit-board');
    panel.style.removeProperty('--stage-room');
  };
}

export function Workbench({ className, style, label, heading, headingClassName, children, expandable = true }) {
  const panel = useRef(null);
  const toggle = useRef(null);
  const wantsFullscreen = useRef(false);
  const scrollPosition = useRef(null);
  const [maximized, setMaximized] = useState(false);

  function restore() {
    wantsFullscreen.current = false;
    const node = panel.current;
    if (node && document.fullscreenElement === node) {
      // Wait for fullscreenchange before restoring the page's scroll position.
      document.exitFullscreen().catch(() => {
        if (document.fullscreenElement !== node) setMaximized(false);
      });
      return;
    }
    setMaximized(false);
  }

  function maximize() {
    const node = panel.current;
    wantsFullscreen.current = true;
    scrollPosition.current = { x: window.scrollX, y: window.scrollY };
    setMaximized(true);
    // The viewport layout also works in embedded browsers that deny fullscreen.
    try {
      node.requestFullscreen?.().catch(() => {});
    } catch { /* Some embedded browsers reject the request synchronously. */ }
  }

  useEffect(() => {
    const node = panel.current;
    function fullscreenChanged(event) {
      if (event.target !== node) return;
      if (document.fullscreenElement !== node) {
        wantsFullscreen.current = false;
        setMaximized(false);
      } else if (!wantsFullscreen.current) {
        document.exitFullscreen().catch(() => {});
      }
    }
    function leaveRoute() {
      if (!wantsFullscreen.current) return;
      scrollPosition.current = null;
      restore();
    }
    document.addEventListener('fullscreenchange', fullscreenChanged);
    window.addEventListener('hashchange', leaveRoute);
    return () => {
      document.removeEventListener('fullscreenchange', fullscreenChanged);
      window.removeEventListener('hashchange', leaveRoute);
    };
  }, []);

  useLayoutEffect(() => {
    if (!maximized) {
      const saved = scrollPosition.current;
      if (saved) {
        scrollPosition.current = null;
        toggle.current.focus({ preventScroll: true });
        window.scrollTo({ left: saved.x, top: saved.y, behavior: 'instant' });
      }
      return;
    }
    const node = panel.current;
    node.scrollTop = 0;
    const stopFitting = fitVisibleStage(node);
    const background = [];
    for (let child = node; child && child !== document.body; child = child.parentElement) {
      for (const sibling of child.parentElement.children) {
        if (sibling !== child && sibling instanceof HTMLElement && !sibling.inert) {
          sibling.inert = true;
          background.push(sibling);
        }
      }
    }
    toggle.current.focus({ preventScroll: true });
    function escape(event) {
      if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); restore(); }
    }
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('keydown', escape);
      stopFitting();
      for (const element of background) element.inert = false;
    };
  }, [maximized]);

  return <section ref={panel} className={`workbench ${className}${maximized ? ' is-maximized' : ''}`}
    style={style} role={maximized ? 'dialog' : undefined} aria-modal={maximized || undefined} aria-label={label}>
    <header className={`${headingClassName}${expandable ? ' workbench-toolbar' : ''}`}>
      {heading}
      {expandable && <button ref={toggle} type="button" className="workbench-size-toggle"
        aria-label={maximized ? '원래 크기로' : '실험 화면 최대화'} aria-pressed={maximized} onClick={maximized ? restore : maximize}>
        <Icon name={maximized ? 'minimize' : 'maximize'} size={18} />
        <span>{maximized ? '원래 크기로' : '최대화'}</span>
      </button>}
    </header>
    {children}
  </section>;
}
