import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../icons.jsx';
import { newRecordId, restartExperiment } from '../storage.js';
import './workbench-screen.css';
import './maximized-apparatus.css';
import { createBoardZoom, getApparatusZoom } from './apparatusZoom.js';
import { bindApparatusGestures } from './apparatusGestures.js';

const compactScreen = '(any-pointer: coarse), (max-width: 820px), (max-height: 500px)';
const cameraStages = '.lab-vessel, .air-scale-surface, .pilot-lift-stage, .gas-exhibit-stage';
let landscapeOwner = null;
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
    const stage = panel.querySelector('.cosmos') ? null : panel.querySelector(cameraStages + ', ' + boardStages);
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
      ? <p role="alert">계속할 수 없어요. 위의 ‘{this.props.kind} 초기화’를 눌러 처음부터 다시 해 보세요.</p>
      : this.props.children;
  }
}

export function Workbench({ className, style, label, heading, headingClassName, children, value, change, mixing, expandable = true, evidenceActivity = false }) {
  const kind = evidenceActivity ? '활동' : '실험';
  const panel = useRef(null);
  const toggle = useRef(null);
  const wantsFullscreen = useRef(false);
  const wantsLandscape = useRef(false);
  const orientationRequest = useRef(0);
  const landscapeToken = useRef({});
  const boardView = useRef(null);
  const gestures = useRef(null);
  const scrollPosition = useRef(null);
  const [maximized, setMaximized] = useState(false);
  const [compact, setCompact] = useState(() => window.matchMedia(compactScreen).matches);
  const [showDetails, setShowDetails] = useState(false);
  const [landscape, setLandscape] = useState(false);
  const focused = compact && !showDetails;

  function selectedStage() {
    return panel.current?.querySelector('[data-focused-stage="camera"], [data-focused-stage="board"]')
      ?? panel.current?.querySelector(cameraStages + ', ' + boardStages + ', .lab-scene-3d, .anatomy-stage');
  }

  function zoomSurface(stage) {
    if (!stage) return;
    for (const canvas of stage.querySelectorAll('canvas')) {
      const controller = getApparatusZoom(canvas);
      if (controller && canvas.getBoundingClientRect().width > 0) {
        // A scene may finish loading after the board has already been zoomed.
        if (boardView.current?.stage === stage) {
          boardView.current.controller.reset();
          boardView.current = null;
        }
        return { controller, viewport: controller.viewport ?? (() => canvas.getBoundingClientRect()) };
      }
    }
    if (boardView.current?.stage !== stage) {
      boardView.current?.controller.reset();
      boardView.current = { stage, controller: createBoardZoom(stage) };
    }
    const { controller } = boardView.current;
    return { controller, viewport: controller.viewport };
  }

  function resetZoom() {
    gestures.current?.cancel();
    const stage = selectedStage();
    if (stage) zoomSurface(stage)?.controller.reset();
    boardView.current?.controller.reset();
    boardView.current = null;
  }

  function zoomKey(event) {
    const direction = ['ArrowUp', '+', '='].includes(event.key) ? 1 : ['ArrowDown', '-'].includes(event.key) ? -1 : 0;
    if (!direction || event.ctrlKey || event.metaKey || event.altKey) return;
    const surface = zoomSurface(selectedStage());
    if (!surface) return;
    event.preventDefault();
    surface.controller.zoomFrom(surface.controller.getView(), 1.15 ** direction, { x: .5, y: .5 });
  }

  function unlockLandscape(update = true) {
    const wasRequested = wantsLandscape.current;
    wantsLandscape.current = false;
    ++orientationRequest.current;
    if (wasRequested && landscapeOwner === landscapeToken.current) {
      landscapeOwner = null;
      try { window.screen.orientation?.unlock?.(); } catch { /* Unsupported or embedded. */ }
    }
    if (update) setLandscape(false);
  }

  function requestLandscape() {
    if (!wantsLandscape.current) return;
    const ticket = ++orientationRequest.current;
    landscapeOwner = landscapeToken.current;
    try {
      Promise.resolve(window.screen.orientation?.lock?.('landscape')).then(() => {
        if (ticket !== orientationRequest.current && !wantsLandscape.current && !landscapeOwner) {
          try { window.screen.orientation?.unlock?.(); } catch { /* Already released. */ }
        }
      }).catch(() => {});
    } catch { /* The user can rotate the phone manually. */ }
  }

  function restart() {
    const runId = newRecordId();
    resetZoom();
    change((current) => restartExperiment(current, runId, mixing));
    panel.current.scrollTop = 0;
  }

  function restore() {
    wantsFullscreen.current = false;
    unlockLandscape();
    resetZoom();
    const node = panel.current;
    if (node && document.fullscreenElement === node) {
      // Wait for fullscreenchange before restoring the page's scroll position.
      document.exitFullscreen().catch(() => {
        wantsFullscreen.current = document.fullscreenElement === node;
        if (!wantsFullscreen.current) setMaximized(false);
      });
      return;
    }
    setMaximized(false);
  }

  function maximize(preferLandscape = false) {
    const node = panel.current;
    wantsFullscreen.current = true;
    scrollPosition.current = { x: window.scrollX, y: window.scrollY };
    setShowDetails(false);
    resetZoom();
    if (preferLandscape) {
      wantsLandscape.current = true;
      setLandscape(true);
    }
    setMaximized(true);
    // Request fullscreen from the tap first. Native rotation might be unavailable
    // in ordinary browser tabs; the landscape viewport layout still works.
    try {
      Promise.resolve(node.requestFullscreen?.()).then(() => {
        requestLandscape();
      }).catch(requestLandscape);
    } catch { requestLandscape(); }
  }

  function toggleLandscape() {
    if (!maximized) { maximize(true); return; }
    if (wantsLandscape.current) { unlockLandscape(); return; }
    wantsLandscape.current = true;
    setLandscape(true);
    requestLandscape();
  }

  useEffect(() => {
    const media = window.matchMedia(compactScreen);
    const update = () => setCompact(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useLayoutEffect(() => {
    if (!maximized) return;
    return (focused ? focusVisibleStage : fitVisibleStage)(panel.current);
  }, [maximized, focused]);

  useLayoutEffect(() => {
    const node = panel.current;
    const binding = bindApparatusGestures(node, selectedStage, zoomSurface);
    gestures.current = binding;
    return () => {
      binding.dispose();
      boardView.current?.controller.reset();
      boardView.current = null;
      gestures.current = null;
    };
  }, []);

  useEffect(() => {
    const node = panel.current;
    function fullscreenChanged(event) {
      if (event.target !== node) return;
      if (document.fullscreenElement !== node) {
        wantsFullscreen.current = false;
        unlockLandscape();
        resetZoom();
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
      unlockLandscape(false);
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
    node.scrollLeft = 0;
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
      if (event.key === 'Escape' && !event.defaultPrevented && !node.querySelector('dialog[open]')) { event.preventDefault(); restore(); }
    }
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('keydown', escape);
      for (const element of background) element.inert = false;
    };
  }, [maximized]);

  return <section ref={panel} className={`workbench ${className}${maximized ? ' is-maximized' : ''}`}
    style={style}
    data-landscape-requested={landscape && maximized ? '' : undefined}
    role={maximized ? 'dialog' : undefined} aria-modal={maximized || undefined} aria-label={label}
    data-compact-maximized={maximized && compact ? '' : undefined}>
    <header className={`${headingClassName}${expandable ? ' workbench-toolbar' : ''}`}>
      {heading}
      {expandable && <div className="workbench-view-actions">
        <button type="button" className="workbench-size-toggle workbench-restart"
          onClick={restart} aria-label={kind+' 초기화'} title={'이 '+kind+'의 도구와 기록을 처음 상태로 되돌려요.'}>
          <Icon name="reset" size={18} /><span className="workbench-wide-label">{kind} 초기화</span><span className="workbench-compact-label">초기화</span>
        </button>
        {maximized && compact && <button type="button" className="workbench-size-toggle"
          aria-pressed={showDetails} onClick={() => setShowDetails(open => !open)}>
          {showDetails ? (evidenceActivity ? '카드만 보기' : '실험대만 보기') : '조작·기록'}
        </button>}
        {compact && <button type="button" className="workbench-size-toggle workbench-landscape-toggle"
          onClick={toggleLandscape} aria-pressed={landscape} aria-label={landscape ? '가로 보기 해제' : '가로 보기'}>가로 보기</button>}
        <button ref={toggle} type="button" className="workbench-size-toggle"
          aria-label={maximized ? '원래 크기로' : kind+' 화면 최대화'} aria-pressed={maximized} onClick={maximized ? restore : () => maximize()}>
          <Icon name={maximized ? 'minimize' : 'maximize'} size={18} />
          <span className="workbench-wide-label">{maximized ? '원래 크기로' : '최대화'}</span><span className="workbench-compact-label">닫기</span>
        </button>
      </div>}
      {maximized && !showDetails && <div className="workbench-zoom-actions" role="group" aria-label={kind+' 화면 확대·축소'}>
        <span className="workbench-zoom-hint workbench-zoom-touch">두 손가락으로 확대·축소</span>
        <span className="workbench-zoom-hint workbench-zoom-mouse">마우스 휠로 확대·축소</span>
        <button type="button" className="workbench-size-toggle" onClick={resetZoom} onKeyDown={zoomKey}
          aria-label="화면 확대·축소 초기화" title="위·아래 방향키로도 확대·축소할 수 있어요.">
          <Icon name="search" size={16} />줌 초기화
        </button>
      </div>}
      {landscape && maximized && <p className="workbench-rotate-hint" role="status">가로로 바뀌지 않으면 휴대폰을 옆으로 돌려 주세요.</p>}
    </header>
    <ApparatusBoundary key={value?.experimentRunId} kind={kind}>{children}</ApparatusBoundary>
  </section>;
}
