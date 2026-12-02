const dialSweep = 4 * Math.PI / 3;

// These face-mounted parts and their handles use the same orthographic bench coordinates.
export function makePowerControls(ctx, layout) {
  const { THREE, root, group, box, cylinder, sphere, label, at, material } = ctx;
  function mount(point, depth) {
    const assembly = group();
    root.add(at(assembly, point.x, point.y, depth));
    return assembly;
  }
  function add(parent, mesh, x = 0, y = 0, z = 0) {
    parent.add(mesh);
    mesh.position.set(x, y, z);
    return mesh;
  }
  function frontDisk(radius, height, color) {
    const mesh = cylinder(radius, radius, height, color);
    mesh.rotation.x = Math.PI / 2;
    return mesh;
  }
  const outlet = mount(layout.socket, 35);
  add(outlet, box(26, 20, 4, '#d9d5c7'));
  add(outlet, frontDisk(8.3, 1.8, '#a9a79b'), 0, 0, 2.8);
  add(outlet, frontDisk(7.1, 1, '#eee9d7'), 0, 0, 3.5);
  for (const side of [-1, 1]) {
    add(outlet, frontDisk(1.45, .6, '#273947'), side * 3.4, 0, 4.3);
    add(outlet, frontDisk(.95, .7, '#8c928a'), side * 10.2, 0, 2.5);
  }
  const plug = mount(layout.rest, 49);
  add(plug, box(12, 8, 6, '#334655'));
  for (const side of [-1, 1]) {
    add(plug, cylinder(1.08, 1.08, 5.6, '#c5af7a'), side * 3.4, 6.5);
    add(plug, box(8, .65, .8, '#607682'), 0, side * 1.5, 3.3);
  }
  add(plug, cylinder(2.8, 1.8, 5, '#384b57'), 0, -6.2);

  const rocker = mount(layout.rocker, 38);
  add(rocker, box(13, 13, 4, '#192a32'));
  const lever = add(rocker, group(), 0, 0, 2.8);
  add(lever, box(10, 10.5, 2.5, '#49585c'));
  add(lever, label('I', { size: 4.3, color: '#ffffff' }), 0, 2.7, 1.8);
  add(lever, label('O', { size: 3.7, color: '#ffffff' }), 0, -2.4, 1.8);
  const lamp = add(rocker, sphere(1.65, '#57645e'), 0, 8.4);
  const dial = mount(layout.dial, 38);
  add(dial, frontDisk(9.2, 2, '#c0c4b9'));
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8 - .5) * dialSweep;
    const tick = add(dial, box(.9, i % 2 === 0 ? 2.0 : 1.2, .5, '#263a45'), 8 * Math.sin(a), 8 * Math.cos(a), 1.2);
    tick.rotation.z = -a;
  }
  const knob = add(dial, group(), 0, 0, 2);
  add(knob, frontDisk(6.3, 4.4, '#354959'));
  add(knob, box(1.45, 4.2, .6, '#ffe3a0'), 0, 3, 2.5);

  const segments = Array.from({ length: 16 }, () => {
    const segment = cylinder(1.18, 1.18, 1, '#354855', 8);
    root.add(segment);
    return segment;
  });
  const start = new THREE.Vector3(layout.outlet.x, 200 - layout.outlet.y, 33);
  const end = new THREE.Vector3(), elbow = new THREE.Vector3(), tip = new THREE.Vector3();
  const previous = new THREE.Vector3(), next = new THREE.Vector3(), delta = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const curve = new THREE.CubicBezierCurve3(start, elbow, tip, end);
  let oldX, oldY, oldSeated;
  return (state) => {
    lever.rotation.x = state.on ? -.37 : .37;
    knob.rotation.z = (.5 - state.power / 100) * dialSweep;
    lamp.material = material(state.connected && state.on ? '#ffc14c' : '#66746e');
    const p = state.plugPose ?? (state.connected ? layout.socket : state.restPose ?? layout.rest);
    const seated = state.connected && !state.plugPose;
    if (oldX === p.x && oldY === p.y && oldSeated === seated) return;
    oldX = p.x; oldY = p.y; oldSeated = seated;
    at(plug, p.x, p.y, 49);
    plug.rotation.set(seated ? -Math.PI / 2 : -.15, 0, seated ? 0 : -.55);
    plug.updateMatrixWorld(true);
    end.set(0, -8.2, 0).applyMatrix4(plug.matrixWorld);
    const sag = Math.max(3, Math.min(15, start.distanceTo(end) * .18));
    elbow.copy(start).lerp(end, .33);
    tip.copy(start).lerp(end, .72);
    elbow.y = Math.max(1, Math.min(start.y, end.y) - sag);
    tip.y = Math.max(1, end.y - sag);
    previous.copy(start);
    segments.forEach((segment, i) => {
      curve.getPoint((i + 1) / segments.length, next);
      delta.subVectors(next, previous);
      segment.position.lerpVectors(previous, next, .5);
      segment.scale.y = delta.length() + .35;
      segment.quaternion.setFromUnitVectors(up, delta.normalize());
      previous.copy(next);
    });
  };
}
