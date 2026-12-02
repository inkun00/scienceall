import { Vector3 } from 'three';

// Fit the complete working envelope, including moving parts. Projecting the
// eight corners accounts for camera elevation and for portrait viewports.
export function frameApparatus(camera, bounds, direction, aspect, padding = 1.08) {
  const center = bounds.getCenter(new Vector3());
  const forward = direction.clone().normalize();
  const right = new Vector3().crossVectors(camera.up, forward).normalize();
  const up = new Vector3().crossVectors(forward, right);
  const corner = new Vector3();
  const tanHalfFov = camera.isPerspectiveCamera ? Math.tan(camera.fov * Math.PI / 360) : 1;
  let halfHeight = 0, distance = 0;
  for (const x of [bounds.min.x, bounds.max.x]) {
    for (const y of [bounds.min.y, bounds.max.y]) {
      for (const z of [bounds.min.z, bounds.max.z]) {
        corner.set(x, y, z).sub(center);
        const span = Math.max(Math.abs(corner.dot(right)) / aspect, Math.abs(corner.dot(up)));
        halfHeight = Math.max(halfHeight, span * padding);
        distance = Math.max(distance, corner.dot(forward) + span * padding / tanHalfFov);
      }
    }
  }
  if (camera.isPerspectiveCamera) camera.aspect = aspect;
  else {
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.right = halfHeight * aspect;
    camera.left = -camera.right;
    distance = bounds.min.distanceTo(bounds.max) + 1;
  }
  camera.position.copy(center).addScaledVector(forward, distance);
  camera.lookAt(center);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
