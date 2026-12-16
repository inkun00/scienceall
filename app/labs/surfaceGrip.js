import { Vector3, Matrix4 } from 'three';

// Store the intersection in the submesh that was actually touched.
const grips = new WeakMap();

function rendered(hit) {
  for (let node = hit.object; node; node = node.parent) if (!node.visible) return false;
  const m = hit.object.material;
  const material = Array.isArray(m) ? m[hit.face?.materialIndex ?? 0] : m;
  return material?.visible !== false && material?.opacity !== 0;
}

export function surfacePick(hits, preferred) {
  // Keep instrument priority and forgiving hit volumes on missed edges.
  const hit = hits.find(h => (!preferred || preferred.object.userData.part === h.object.userData.part)
    && rendered(h)) ?? preferred ?? hits[0];
  return hit && {part: hit.object.userData.part, point: hit.point.clone(), hit};
}

export function captureGrip(canvas, picked) {
  const {object, instanceId} = picked?.hit ?? {};
  if (!object?.worldToLocal) return;
  const local = object.worldToLocal(picked.point.clone());
  const instance = instanceId != null && object.isInstancedMesh ? new Matrix4() : null;
  if (instance) {
    object.getMatrixAt(instanceId, instance);
    local.applyMatrix4(instance.invert());
  }
  grips.set(canvas, {object, instanceId, instance, local});
}

export function releaseGrip(canvas) {
  grips.delete(canvas);
}

export function gripPoint(canvas, out) {
  const grip = grips.get(canvas);
  if (!grip) return false;
  const {object, local, instance, instanceId} = grip;
  out.copy(local);
  if (instance) {
    object.getMatrixAt(instanceId, instance);
    out.applyMatrix4(instance);
  }
  object.localToWorld(out);
  return true;
}

// The pinch between thumb and fingers is 0.024 below the GLB origin.
const pinch = new Vector3();
export function placeHand(canvas, hand, spec) {
  hand.rotation.set(spec.pitch ?? 0, spec.yaw ?? 0, spec.roll ?? 0);
  if (gripPoint(canvas, hand.position)) {
    if (!spec.pose || spec.pose === 'grab') {
      hand.position.add(pinch.set(0, .024 * hand.scale.y, 0).applyQuaternion(hand.quaternion));
    }
  } else hand.position.set(spec.x, spec.y, spec.z);
}

export function planarGrip(point, origin, axis = 'y') {
  // Height or depth has its own input and physical constraints.
  const offset = new Vector3().copy(origin).sub(point);
  offset[axis] = 0;
  return offset;
}
