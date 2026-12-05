import * as THREE from 'three';
import { frameApparatus } from './frameApparatus.js';
import { registerApparatusZoom, stepApparatusZoom } from './apparatusZoom.js';

const { clamp } = THREE.MathUtils;

// Shared 3D lab camera rig:
// - Left-drag on empty canvas space: orbit (rotate viewing angle)
// - Right-drag anywhere on canvas: pan (shift camera/target position)
// - Mouse wheel: zoom in/out
// - Double-click empty space or reset(): return smoothly to home view
export function createLabCameraRig(canvas, envelope, {
  direction = new THREE.Vector3(1.1, 4.4, 8.6),
  fov = 34,
  padding = 1.1,
  minPolar = 0.24,
  maxPolar = 1.565,
  minAzimuth = -1.25,
  maxAzimuth = 1.25,
  minZoom = 0.35,
  maxZoom = 1.65,
  panLimits = { x: 2.2, y: 1.2, z: 1.5 },
} = {}) {
  const camera = new THREE.PerspectiveCamera(fov, 1.6, 0.1, 80);
  const homeCenter = envelope.getCenter(new THREE.Vector3());
  const homeDir = direction.clone().normalize();

  // Compute home spherical coordinates from frameApparatus.
  const state = {
    homeDistance: 8,
    distance: 8,
    homeAzimuth: Math.atan2(homeDir.x, homeDir.z),
    homePolar: Math.acos(clamp(homeDir.y, -1, 1)),
    azimuth: Math.atan2(homeDir.x, homeDir.z),
    polar: Math.acos(clamp(homeDir.y, -1, 1)),
    panOffset: new THREE.Vector3(),
  };

  function recomputeHomeDistance() {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    const prevZoomRatio = state.homeDistance > 0 ? state.distance / state.homeDistance : 1;
    frameApparatus(camera, envelope, direction, width / height, padding);
    state.homeDistance = camera.position.distanceTo(homeCenter);
    state.distance = clamp(state.homeDistance * prevZoomRatio, state.homeDistance * minZoom, state.homeDistance * maxZoom);
    apply();
  }

  function apply() {
    const target = homeCenter.clone().add(state.panOffset);
    const sinP = Math.sin(state.polar);
    const offset = new THREE.Vector3(
      state.distance * sinP * Math.sin(state.azimuth),
      state.distance * Math.cos(state.polar),
      state.distance * sinP * Math.cos(state.azimuth),
    );
    camera.position.copy(target).add(offset);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  }

  function orbitBy(dxPixels, dyPixels) {
    const scale = 0.0068;
    state.azimuth = clamp(state.azimuth - dxPixels * scale, state.homeAzimuth + minAzimuth, state.homeAzimuth + maxAzimuth);
    state.polar = clamp(state.polar - dyPixels * scale, minPolar, maxPolar);
    apply();
  }

  function panBy(dxPixels, dyPixels) {
    const height = Math.max(1, canvas.clientHeight);
    const visibleHeight = 2 * state.distance * Math.tan((camera.fov * Math.PI) / 360);
    const unitsPerPx = visibleHeight / height;

    const right = new THREE.Vector3();
    const up = new THREE.Vector3();
    camera.matrixWorld.extractBasis(right, up, new THREE.Vector3());

    state.panOffset.addScaledVector(right, -dxPixels * unitsPerPx);
    state.panOffset.addScaledVector(up, dyPixels * unitsPerPx);
    state.panOffset.x = clamp(state.panOffset.x, -panLimits.x, panLimits.x);
    state.panOffset.y = clamp(state.panOffset.y, -panLimits.y, panLimits.y);
    state.panOffset.z = clamp(state.panOffset.z, -panLimits.z, panLimits.z);
    apply();
  }

  function zoomBy(deltaY) {
    const factor = Math.exp(deltaY * 0.0012);
    state.distance = clamp(state.distance * factor, state.homeDistance * minZoom, state.homeDistance * maxZoom);
    apply();
  }

  function setView({ azimuth, polar, distance, distanceRatio, targetWorld } = {}) {
    if (azimuth !== undefined) {
      state.azimuth = clamp(azimuth, state.homeAzimuth + minAzimuth, state.homeAzimuth + maxAzimuth);
    }
    if (polar !== undefined) {
      state.polar = clamp(polar, minPolar, maxPolar);
    }
    if (distance !== undefined) {
      state.distance = clamp(distance, state.homeDistance * minZoom, state.homeDistance * maxZoom);
    } else if (distanceRatio !== undefined) {
      state.distance = clamp(state.homeDistance * distanceRatio, state.homeDistance * minZoom, state.homeDistance * maxZoom);
    }
    if (targetWorld) {
      state.panOffset.set(
        clamp(targetWorld.x - homeCenter.x, -panLimits.x, panLimits.x),
        clamp(targetWorld.y - homeCenter.y, -panLimits.y, panLimits.y),
        clamp(targetWorld.z - homeCenter.z, -panLimits.z, panLimits.z),
      );
    }
    apply();
  }

  function reset() {
    state.azimuth = state.homeAzimuth;
    state.polar = state.homePolar;
    state.distance = state.homeDistance;
    state.panOffset.set(0, 0, 0);
    apply();
  }

  const getRatio = () => state.homeDistance / state.distance;
  const dispose = registerApparatusZoom(canvas, {
    getRatio,
    change(direction) {
      const ratio = stepApparatusZoom(getRatio(), direction, Math.min(1 / maxZoom, 1), Math.max(1 / minZoom, 1));
      // Preserve the orbit and the target. A full camera reset remains separate.
      state.distance = state.homeDistance / ratio;
      apply();
      return ratio;
    },
  });

  recomputeHomeDistance();
  return {
    dispose,
    camera,
    state,
    resize: recomputeHomeDistance,
    orbitBy,
    panBy,
    zoomBy,
    setView,
    reset,
  };
}
