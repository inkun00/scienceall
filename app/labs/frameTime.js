// Fixed-step solvers consume all visible elapsed time, including slow frames.
// Pause interactive apparatus during tab switches or a machine sleep.
let visibleFrom = 0;
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) visibleFrom = performance.now();
  });
}

export function elapsedSeconds(now, previous) {
  if (typeof document !== 'undefined' && document.hidden) return 0;
  const seconds = (now - Math.max(previous, visibleFrom)) / 1000;
  return seconds >= 0 && seconds < 10 ? seconds : 0;
}

// Long observations continue in a closed tab. A preview adds whole days.
export function observationDays(now, startedAt, offset = 0) {
  return offset + (Number.isFinite(startedAt) ? Math.max(0, now - startedAt) / 86400000 : 0);
}

export function formatDays(days) {
  const seconds = Math.floor(days * 86400);
  const clock = [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60];
  return `${Math.floor(days)}일 ${clock.map(n => String(n).padStart(2, '0')).join(':')}`;
}
