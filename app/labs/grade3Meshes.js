// All lesson factories use the physical bench's 400 × 200 registration grid.
// Inside each assembly Y points up, and positive Z faces the observer.

export function meshTools(ctx) {
  const { THREE: T } = ctx;
  const group = (parent = ctx.root) => {
    const object = ctx.group();
    parent.add(object);
    return object;
  };
  const place = ctx.at;
  const mesh = (parent, geometry, color, x = 0, y = 0, z = 0) => {
    const object = new T.Mesh(geometry, typeof color === 'object' ? color : ctx.material(color));
    object.position.set(x, y, z);
    parent.add(object);
    return object;
  };
  const box = (parent, w, h, d, color, x = 0, y = 0, z = 0) => mesh(parent, new T.BoxGeometry(w, h, d), color, x, y, z);
  const ell = (parent, rx, ry, rz, color, x = 0, y = 0, z = 0) => {
    const object = mesh(parent, new T.SphereGeometry(1, 24, 16), color, x, y, z);
    object.scale.set(rx, ry, rz);
    return object;
  };
  const cyl = (parent, top, bottom, height, color, x = 0, y = 0, z = 0, sides = 32) => mesh(parent, new T.CylinderGeometry(top, bottom, height, sides), color, x, y, z);
  const rod = (parent, from, to, radius, color) => {
    const a = new T.Vector3(...from), b = new T.Vector3(...to), d = b.clone().sub(a);
    const object = cyl(parent, radius, radius, d.length(), color);
    object.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
    object.position.copy(a.add(b).multiplyScalar(.5));
    return object;
  };
  const profile = (parent, points, depth, color, bevel = 0) => {
    const shape = new T.Shape(points.map((p) => new T.Vector2(...p)));
    shape.closePath();
    const geom = new T.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 18
    });
    geom.translate(0, 0, -depth / 2);
    return mesh(parent, geom, color);
  };
  const text = (parent, value, x, y, z, height = 8) => {
    const obj = ctx.label(value, { size: height });
    obj.position.set(x, y, z);
    parent.add(obj);
    return obj;
  };
  const glass = (color, opacity) => new T.MeshPhongMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    side: T.DoubleSide,
    shininess: 90
  });
  const align = (object, positions, items, id) => {
    const p = positions?.get(id) ?? items?.find((item) => item.id === id);
    if (p) place(object, p.x, p.y, 16);
    return p;
  };
  return {
    T,
    group,
    place,
    mesh,
    box,
    ell,
    cyl,
    rod,
    profile,
    text,
    glass,
    align
  };
}
