import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import { newRecordId, restartExperiment } from '../storage.js';
import './workbench-screen.css';
import './maximized-apparatus.css';

const compactScreen = '(any-pointer: coarse), (max-width: 820px), (max-height: 500px)';
const cameraStages = '.lab-vessel, .air-scale-surface, .pilot-lift-stage, .gas-exhibit-stage';
const boardStages = '.g3-stage, .lever-stage, .physics-bench-field, .grade4-food-web, .magnet-rail, .push-pull-stage, .g4-direct-board, .upper-lab-stage';

// Keep the apparatus, its hit targets and any companion view mounted in place.
// Mark their ancestors so the focused layout can hide other parts of the lesson.
function focusVisibleStage(panel) {
  let primary, secondary;
  let paths = [];
  let frame = 0;
  function clear() {
    primary?.removeAttribute('data-focused-stage');
    secondary?.removeAttribute('data-focused-stage');
    for (const path of paths) path.removeAttribute('data-focused-path');
    paths = [];
  }
  function mark() {
    frame = 0;
    const stage = panel.querySelector(cameraStages + ', ' + boardStages);
    const companion = stage?.closest('.observation-pair')?.querySelector(
      '[data-observation-view] :is(.g3-stage, .grade4-eyepiece, .grade4-lunar-view)');
    if (stage === primary && companion === secondary) return;
    clear();
    primary = stage;
    secondary = companion;
    if (!stage) {
      panel.removeAttribute('data-focus-layout');
      return;
    }
    panel.setAttribute('data-focus-layout', companion ? 'pair' : 'single');
    primary.setAttribute('data-focused-stage', primary.matches(cameraStages) ? 'camera' : 'board');
    secondary?.setAttribute('data-focused-stage', 'companion');
    for (const surface of [primary, secondary]) {
      for (let path = surface?.parentElement; path && path !== panel; path = path.parentElement) {
        path.setAttribute('data-focused-path', '');
        paths.push(path);
      }
    }
  }
  const observer = new MutationObserver(() => {
    if (!frame) frame = requestAnimationFrame(mark);
  });
  mark();
  observer.observe(panel, { childList: true, subtree: true });
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    clear();
    panel.removeAttribute('data-focus-layout');
  };
}

// Some lessons put a selector or a live reading between the toolbar and the apparatus.
// Measure the stage itself, including when a lesson swaps instruments in fullscreen.
function fitVisibleStage(panel) {
  const stages = cameraStages + ', .lab-scene-3d';
  const boards = '.g3-stage, .g3-board, .lever-stage, .grade4-apparatus, .grade4-food-web, .magnet-rail, .push-pull-stage, .g4-direct-board, .upper-lab-stage';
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

class ApparatusBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed
      ? <p role="alert">실험을 이어갈 수 없어요. 위의 ‘실험 초기화’를 눌러 처음부터 다시 해 보세요.</p>
      : this.props.children;
  }
}

export function Workbench({ className, style, label, heading, headingClassName, children, value, change, mixing, expandable = true }) {
  const panel = useRef(null);
  const toggle = useRef(null);
  const wantsFullscreen = useRef(false);
  const scrollPosition = useRef(null);
  const [maximized, setMaximized] = useState(false);
  const [compact, setCompact] = useState(() => window.matchMedia(compactScreen).matches);
  const [showDetails, setShowDetails] = useState(false);
  const focused = compact && !showDetails;

  function restart() {
    const runId = newRecordId();
    change((current) => restartExperiment(current, runId, mixing));
    panel.current.scrollTop = 0;
  }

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
    setShowDetails(false);
    setMaximized(true);
    // The viewport layout also works in embedded browsers that deny fullscreen.
    try {
      node.requestFullscreen?.().catch(() => {});
    } catch { /* Some embedded browsers reject the request synchronously. */ }
  }

  useEffect(() => {
    const media = window.matchMedia(compactScreen);
    const update = () => setCompact(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useLayoutEffect(() => {
    if (!maximized) return;
    panel.current.scrollTop = 0;
    return (focused ? focusVisibleStage : fitVisibleStage)(panel.current);
  }, [maximized, focused]);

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
      for (const element of background) element.inert = false;
    };
  }, [maximized]);

  return <section ref={panel} className={`workbench ${className}${maximized ? ' is-maximized' : ''}`}
    style={style} role={maximized ? 'dialog' : undefined} aria-modal={maximized || undefined} aria-label={label}
    data-compact-maximized={maximized && compact ? '' : undefined}>
    <header className={`${headingClassName}${expandable ? ' workbench-toolbar' : ''}`}>
      {heading}
      {expandable && <div className="workbench-view-actions">
        <button type="button" className="workbench-size-toggle workbench-restart"
          onClick={restart} title="기구와 이 실험의 관찰 기록을 처음 상태로 되돌려요.">
          <Icon name="reset" size={18} />실험 초기화
        </button>
        {maximized && compact && <button type="button" className="workbench-size-toggle"
          aria-pressed={showDetails} onClick={() => setShowDetails((open) => !open)}>
          {showDetails ? '실험대만 보기' : '조작·기록'}
        </button>}
        <button ref={toggle} type="button" className="workbench-size-toggle"
          aria-label={maximized ? '원래 크기로' : '실험 화면 최대화'} aria-pressed={maximized} onClick={maximized ? restore : maximize}>
          <Icon name={maximized ? 'minimize' : 'maximize'} size={18} />
          <span>{maximized ? '원래 크기로' : '최대화'}</span>
        </button>
      </div>}
    </header>
    <ApparatusBoundary key={value?.experimentRunId}>{children}</ApparatusBoundary>
  </section>;
}
