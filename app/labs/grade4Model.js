import { projectBenchPoint } from '../physics/bench-depth.js';

// All stage anchors use the same 400 × 200 coordinates as the experiment controls.
// Individual tools are modeled in their own local frame: +Y up, +Z toward the learner.
export function modelTools(ctx) {
  const { THREE, root, at, box, cylinder, sphere, group } = ctx;
  const add = (parent, mesh, x = 0, y = 0, z = 0) => {
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const stand = (x, y, z = 0, tilt = .18) => {
    const g = group();
    root.add(g);
    at(g, x, y, z);
    g.rotation.x = tilt;
    return g;
  };
  const slab = (g, w, h, d, c, x = 0, y = 0, z = 0) => add(g, box(w, h, d, c), x, y, z);
  const round = (g, rt, rb, h, c, x = 0, y = 0, z = 0) => add(g, cylinder(rt, rb, h, c), x, y, z);
  const oval = (g, sx, sy, sz, c, x = 0, y = 0, z = 0) => {
    const m = add(g, sphere(1, c), x, y, z);
    m.scale.set(sx, sy, sz);
    return m;
  };
  const rod = (g, points, r, c, closed = false) => {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed);
    return add(g, new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(16, points.length * 5), r, 8, closed), ctx.material(c)));
  };
  const rim = (g, r, thick, c, y = 0, z = 0) => {
    const m = add(g, new THREE.Mesh(new THREE.TorusGeometry(r, thick, 8, 48), ctx.material(c)), 0, y, z);
    m.rotation.x = Math.PI / 2;
    return m;
  };
  const glass = (g, rt, rb, h, c = '#a5dce5', opacity = .28) => {
    const material = new THREE.MeshStandardMaterial({ color: c, transparent: true, opacity, roughness: .25, metalness: .08, side: THREE.DoubleSide, depthWrite: false });
    const shell = add(g, new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 48, 1, true), material));
    shell.renderOrder = 3;
    rim(g, rt, 1.15, '#8cbeca', h / 2);
    rim(g, rb, 1.1, '#82aeba', -h / 2);
    return shell;
  };
  const tag = (g, text, w, h, x = 0, y = 0, z = 0, bg = '#29414b', fg = '#f7ffff') => {
    const c = document.createElement('canvas'); c.width = 384; c.height = 96;
    const p = c.getContext('2d');
    p.fillStyle = bg; p.fillRect(0, 0, c.width, c.height);
    p.fillStyle = fg; p.font = 'bold 57px system-ui, sans-serif'; p.textAlign = 'center'; p.textBaseline = 'middle';
    p.fillText(text, c.width / 2, c.height / 2, c.width - 24);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
    return add(g, m, x, y, z);
  };
  const liquid = (g, r, height, color, baseY) => {
    const m = round(g, r, r * .99, 1, color);
    return fraction => {
      const h = Math.max(0, Math.min(1, fraction)) * height;
      m.visible = h > .05;
      m.scale.y = Math.max(.01, h);
      m.position.y = baseY + h / 2;
    };
  };
  // Extruded profile following a side elevation from the physics model.
  const profile = (g, points, depth, c, x = 0, y = 0, z = 0) => {
    const shape = new THREE.Shape();
    points.forEach(([px, py], i) => i ? shape.lineTo(px, py) : shape.moveTo(px, py)); shape.closePath();
    return add(g, new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }), ctx.material(c)), x, y, z - depth / 2);
  };
  return { ...ctx, add, stand, slab, round, oval, rod, rim, glass, tag, liquid, profile };
}

export function follow(ctx, group, positions, id, x, y, z = 8, fallbackDepth = 0) {
  const p = positions?.get(id) ?? { x, y, z: fallbackDepth };
  const projected = projectBenchPoint(p);
  ctx.at(group, projected.x, projected.y, z + (p.z ?? 0));
  group.rotation.z = -(p.angle || 0);
}
