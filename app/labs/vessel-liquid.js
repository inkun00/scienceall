import { liquidShape, tiltedSurface } from '../physics/mix-pouring.js';

// Cut the vessel's inner wall against the horizontal free surface. The same
// height drives pouring and thermometer contact. All vertices are vessel-local.
export function vesselLiquid(THREE, vessel, kind, color) {
  const shape = liquidShape(kind);
  const segments = 40;
  const ring = (radius, y) => Array.from({ length: segments }, (_, i) => {
    const a = i * 2 * Math.PI / segments;
    return new THREE.Vector3(radius * Math.cos(a), y, radius * Math.sin(a));
  });
  const base = ring(shape.r0, shape.bottom), rim = ring(shape.r1, shape.top);
  const faces = [base, [...rim].reverse()];
  base.forEach((v, i) => {
    const j = (i + 1) % segments;
    faces.push([v, rim[i], rim[j], base[j]]);
  });
  const geometry = new THREE.BufferGeometry();
  // Space for the two rings, the clipped side faces, and the water surface.
  const positions = new THREE.Float32BufferAttribute(new Float32Array(segments * 8 * 9), 3);
  const normals = new THREE.Float32BufferAttribute(new Float32Array(positions.array.length), 3);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('normal', normals);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.hypot(shape.r0, shape.r1, shape.bottom, shape.top));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: .27, side: THREE.DoubleSide }));
  vessel.add(mesh);
  const normal = new THREE.Vector3(), edge = new THREE.Vector3();
  let lastAngle, lastVolume, height;
  return (volume, angle = 0) => {
    mesh.visible = volume > .005;
    if (!mesh.visible) { lastVolume = undefined; return -Infinity; }
    if (angle === lastAngle && Math.abs(volume - lastVolume) < .02) return height;
    lastVolume = volume; lastAngle = angle;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    height = tiltedSurface(kind, angle, volume);
    const cuts = [];
    let count = 0;
    function drawFace(vertices) {
      if (vertices.length < 3) return;
      const first = vertices[0];
      for (let i = 1; i + 1 < vertices.length; i++) {
        const a = vertices[i], b = vertices[i + 1];
        normal.subVectors(a, first).cross(edge.subVectors(b, first)).normalize();
        for (const p of [first, a, b]) {
          positions.setXYZ(count, p.x, p.y, p.z);
          normals.setXYZ(count++, normal.x, normal.y, normal.z);
        }
      }
    }
    for (const face of faces) {
      const wet = [];
      let a = face[face.length - 1], da = sin * a.x + cos * a.y - height;
      for (const b of face) {
        const db = sin * b.x + cos * b.y - height;
        if ((da < 0) !== (db < 0)) {
          const p = a.clone().lerp(b, da / (da - db));
          wet.push(p);
          if (!cuts.some(q => q.distanceToSquared(p) < 1e-8)) cuts.push(p);
        }
        if (db < 0) wet.push(b);
        a = b; da = db;
      }
      drawFace(wet);
    }
    if (cuts.length >= 3) {
      const center = new THREE.Vector3();
      for (const p of cuts) center.add(p);
      center.divideScalar(cuts.length);
      const azimuth = p => Math.atan2(center.z - p.z, (p.x - center.x) * cos - (p.y - center.y) * sin);
      cuts.sort((a, b) => azimuth(a) - azimuth(b));
      drawFace(cuts);
    }
    geometry.setDrawRange(0, count);
    positions.needsUpdate = true; normals.needsUpdate = true;
    return height;
  };
}
