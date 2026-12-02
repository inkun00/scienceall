import * as THREE from 'three';

// Distinct, intuitive SVG hand cursors for 3D manipulation:
// - ready: open waiting hand when hovering an interactive object
// - grab: curled hand gripping an object
// - push: flat palm pushing forward/away (밀기)
// - pull: hooked fingers pulling toward body (당기기)
// - orbit / pan: camera view control cursors

function svgCursor(svg, hotX = 16, hotY = 16, fallback = 'grab') {
  const encoded = encodeURIComponent(svg.replace(/\s+/g, ' ').trim());
  return `url("data:image/svg+xml,${encoded}") ${hotX} ${hotY}, ${fallback}`;
}

const READY_HAND = svgCursor(`
<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
  <path d="M11 16V8.5a1.5 1.5 0 0 1 3 0V14h1V6.5a1.5 1.5 0 0 1 3 0V14h1V8a1.5 1.5 0 0 1 3 0v6h1v-3.5a1.5 1.5 0 0 1 3 0V19c0 5-3.4 9-8.5 9h-1.8c-3.4 0-5.8-1.9-7.2-5L7 17.5a1.7 1.7 0 0 1 2.9-1.7L11 17.5z"
    fill="#ffe2bd" stroke="#243840" stroke-width="2" stroke-linejoin="round"/>
</svg>`, 16, 15, 'grab');

const GRAB_HAND = svgCursor(`
<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
  <path d="M9 17c0-2.5 1.2-4 3-4h1.5v-1.5c0-1.4 1.1-2.5 2.5-2.5s2.5 1.1 2.5 2.5V13H20c1.4 0 2.5 1.1 2.5 2.5V16h1c1.4 0 2.5 1.1 2.5 2.5v2.2c0 4.5-3.2 7.8-8 7.8h-2.5c-4 0-6.5-2.7-6.5-7V17z"
    fill="#ffd7a6" stroke="#243840" stroke-width="2" stroke-linejoin="round"/>
  <path d="M13.5 13v5M17.5 13v5M21.5 15v4" stroke="#243840" stroke-width="1.6" stroke-linecap="round"/>
</svg>`, 16, 17, 'grabbing');

// Flat open palm pressed forward with green/teal push chevron above (밀기!)
const PUSH_HAND = svgCursor(`
<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36">
  <path d="M18 2l5 5h-3.2v3.5h-3.6V7H13z" fill="#1b8a6b" stroke="#ffffff" stroke-width="1.2" stroke-linejoin="round"/>
  <path d="M11 21v-6.5a1.6 1.6 0 0 1 3.2 0V19h1v-7.2a1.6 1.6 0 0 1 3.2 0V19h1v-6.6a1.6 1.6 0 0 1 3.2 0V19h1v-4.2a1.6 1.6 0 0 1 3.2 0V23c0 5.4-3.7 9.5-9 9.5h-1.6c-3.8 0-6.5-2.2-8-5.5l-1.5-3.5a1.8 1.8 0 0 1 3.2-1.5L11 23z"
    fill="#ffdfba" stroke="#18473c" stroke-width="2" stroke-linejoin="round"/>
  <path d="M13 24.5h10" stroke="#1b8a6b" stroke-width="2" stroke-linecap="round"/>
</svg>`, 18, 18, 'grabbing');

// Curled hooking fingers pulling back with warm amber pull chevron below (당기기!)
const PULL_HAND = svgCursor(`
<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36">
  <path d="M9.5 13.5c0-2.8 2-5 4.8-5h8.2c2.8 0 4.8 2.2 4.8 5v4.5c0 3.7-2.8 6.5-6.8 6.5h-4.4c-3.8 0-6.6-2.8-6.6-6.5v-4.5z"
    fill="#ffd19e" stroke="#5e2e14" stroke-width="2" stroke-linejoin="round"/>
  <path d="M13.5 9.2v6.3M17.5 8.8v6.7M21.5 9.2v6.3M11.5 16.2c2 1.4 10.8 1.4 12.8 0"
    stroke="#5e2e14" stroke-width="1.8" stroke-linecap="round" fill="none"/>
  <path d="M18 34l-5-5h3.2v-3.5h3.6V29H23z" fill="#c95a2b" stroke="#ffffff" stroke-width="1.2" stroke-linejoin="round"/>
</svg>`, 18, 16, 'grabbing');

const ORBIT_CURSOR = svgCursor(`
<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
  <circle cx="16" cy="16" r="10" fill="rgba(255,255,255,0.82)" stroke="#234857" stroke-width="2" stroke-dasharray="4 3"/>
  <path d="M16 4l3 4h-6zM16 28l-3-4h6zM4 16l4-3v6zM28 16l-4 3v-6z" fill="#234857"/>
</svg>`, 16, 16, 'grabbing');

const PAN_CURSOR = svgCursor(`
<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
  <path d="M16 3l3.5 4.5h-2.3v6.3h6.3v-2.3L28 15l-4.5 3.5v-2.3h-6.3v6.3h2.3L16 27l-3.5-4.5h2.3v-6.3H8.5v2.3L4 15l4.5-3.5v2.3h6.3V7.5h-2.3z"
    fill="#234857" stroke="#ffffff" stroke-width="1.2" stroke-linejoin="round"/>
</svg>`, 16, 16, 'move');

export const HAND_CURSORS = {
  idle: 'default',
  ready: READY_HAND,
  grab: GRAB_HAND,
  push: PUSH_HAND,
  pull: PULL_HAND,
  orbit: ORBIT_CURSOR,
  pan: PAN_CURSOR,
};

export function applyHandCursor(canvas, mode = 'idle') {
  if (!canvas) return;
  canvas.style.cursor = HAND_CURSORS[mode] ?? 'default';
}

// Classify whether a horizontal drag vector relative to the camera view is
// pushing away from the student ('push') or pulling toward the student ('pull').
export function classifyPushPull(camera, dxWorld, dzWorld) {
  const forward = new THREE.Vector3();
  camera.getWorldDirection(forward);
  forward.y = 0;
  if (forward.lengthSq() < 1e-6) return 'grab';
  forward.normalize();
  const motion = new THREE.Vector3(dxWorld, 0, dzWorld);
  const mag = motion.length();
  if (mag < 0.025) return 'grab';
  const dot = motion.dot(forward) / mag;
  // Moving away from camera (or sideways-away) feels like pushing; moving toward camera feels like pulling.
  return dot >= -0.18 ? 'push' : 'pull';
}

// Helper for 3D-rendered UI mode pill labels
export const HAND_MODE_LABELS = {
  push: '미는 중 (밀기)',
  pull: '당기는 중 (당기기)',
  grab: '잡고 있음',
  orbit: '시점 회전 (좌클릭)',
  pan: '위치 이동 (우클릭)',
};
