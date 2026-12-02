import { probeLength, probePoint, probeRack } from '../physics/immersion-probe.js';
import { projectBenchPoint } from '../physics/bench-depth.js';

export function makeImmersionProbe(ctx) {
  const { root, at, box, cylinder, group } = ctx;
  const stand = group();
  root.add(at(stand, probeRack.x, probeRack.y, -8));
  const bracket = box(31, 43, 2.5, '#c5d1d2');
  bracket.position.set(0, -12, -7);
  stand.add(bracket);
  for (const x of [-12, 12]) {
    const screw = ctx.sphere(.95, '#68818a');
    screw.position.set(x, 6, -5.5);
    stand.add(screw);
  }
  const foot = box(27, 3, 15, '#87979b');
  foot.position.y = -probeLength - 2;
  stand.add(foot);
  const post = cylinder(1.5, 1.5, 31, '#9caeb2');
  post.position.set(-8, -16, -2);
  stand.add(post);
  const clip = box(13, 3, 5, '#566c76');
  clip.position.set(-4, -7, 0);
  stand.add(clip);
  const { instrument, displayTemperature } = makeProbeInstrument(ctx);
  root.add(instrument);
  return (probe, positions) => {
    const dock = probe.dock;
    const host = positions?.get(dock);
    const p = probe.drag ?? (host ? probePoint(dock, { [dock]: { ...host, angle: probe.point.angle, floor: dock === 'water' ? 16 : 21 } }) : probe.point);
    const projected = projectBenchPoint(p);
    at(instrument, projected.x, projected.y, 27 + (p.z ?? 0));
    instrument.rotation.z = p.angle ?? 0;
    displayTemperature(probe.temperature);
  };
}

export function makeProbeInstrument(ctx, length = probeLength) {
  const { THREE, box, cylinder, group } = ctx;
  const instrument = group();
  const housing = box(28, 13, 6, '#355965');
  const socket = cylinder(2.7, 1.65, 4, '#59686c');
  socket.position.y = -7;
  const screen = box(22, 8, 1, '#dbe3c4');
  screen.position.set(0, 0, 3.3);
  const stem = cylinder(1.1, 1.1, length - 6, '#b7c8cf');
  stem.position.y = -(length + 6) / 2;
  const tip = ctx.sphere(1.45, '#637e85');
  tip.position.y = -length;
  instrument.add(housing, screen, socket, stem, tip);
  const canvas = document.createElement('canvas');
  canvas.width = 180; canvas.height = 60;
  const pen = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const digits = new THREE.Mesh(new THREE.PlaneGeometry(21, 7.4), new THREE.MeshBasicMaterial({ map: texture }));
  digits.position.z = 4;
  instrument.add(digits);
  let last;
  function displayTemperature(temperature) {
    const display = temperature.toFixed(1);
    if (display === last) return;
    last = display;
    pen.fillStyle = '#dae4c5'; pen.fillRect(0, 0, 180, 60);
    pen.fillStyle = '#1d3d35'; pen.font = 'bold 41px monospace';
    pen.textAlign = 'center'; pen.textBaseline = 'middle';
    pen.fillText(display + '°', 90, 31);
    texture.needsUpdate = true;
  }
  return { instrument, displayTemperature };
}
