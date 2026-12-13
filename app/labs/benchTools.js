import * as THREE from 'three';

// The bevel and grout share one geometry, material and shadow pass.
export function tiledWall(scene, material, resources, { rows = 10, size = .994, z = -1.76 } = {}) {
  const geometry = new THREE.BoxGeometry(size, .508, .04);
  resources.add(geometry);
  const tiles = new THREE.InstancedMesh(geometry, material, rows * 15);
  const transform = new THREE.Matrix4();
  const color = new THREE.Color();
  for (let x = 0; x < 15; x++) {
    for (let y = 0; y < rows; y++) {
      const index = x * rows + y;
      tiles.setMatrixAt(index, transform.makeTranslation(x - 7 + (y % 2) * .5, .25 + y * .515, z));
      tiles.setColorAt(index, color.setScalar(.94 + .05 * Math.sin(47*x + 91*y)));
    }
  }
  tiles.receiveShadow = true;
  scene.add(tiles);
  resources.add(tiles);
}

// Expose a single live, high-resolution instrument reading outside the 3D canvas.
// Updating text directly avoids rerendering the quest UI for every physics step.
export function liveInstrument(canvas) {
  const output = canvas.parentElement.querySelector('[data-instrument]');
  let previous;
  return text => {
    if (output && text !== previous) {
      output.textContent = text;
      previous = text;
    }
  };
}

// Camera and physics can advance independently. Skip only the expensive GPU pass
// when both are unchanged. A refresh also covers asynchronous textures and wake-up.
export function benchRenderer(renderer, scene, camera) {
  let previous = '', last = 0;
  const { domElement } = renderer;
  let serial = 0;
  const invalidate = () => { serial++; };
  domElement.addEventListener('webglcontextrestored', invalidate);
  const draw = (key, interactive) => {
    const now = performance.now();
    const id = [serial, Boolean(interactive), domElement.width, domElement.height, key, camera.position.toArray(),
      camera.quaternion.toArray(), camera.projectionMatrix.elements].join('|');
    if (!interactive && previous === id && now - last < 1250) return;
    previous = id;
    last = now;
    renderer.render(scene, camera);
  };
  draw.dispose = () => domElement.removeEventListener('webglcontextrestored', invalidate);
  return draw;
}

// Rewind all coupled bodies on lost input, including bodies struck during the drag.
export function checkpointBodies(bodies) {
  const saved = bodies.map(body => ({
    body, type:body.bodyType(), p:body.translation(), q:body.rotation(), v:body.linvel(),
    w:body.angvel(), gravity:body.gravityScale(),
  }));
  return () => {
    for (const {body, type, p, q, v, w, gravity} of saved) {
      body.setBodyType(type,true);
      body.resetForces(true);
      body.resetTorques(true);
      body.setGravityScale(gravity,true);
      body.setTranslation(p,true);
      body.setRotation(q,true);
      body.setLinvel(v,true);
      body.setAngvel(w,true);
      if (body.isKinematic()) {
        body.setNextKinematicTranslation(p);
        body.setNextKinematicRotation(q);
      }
    }
  };
}

// Prefer exact contacts. Near misses on touch use a small radial search in CSS pixels.
export function touchPick(event, setRay, pick) {
  setRay(event);
  let result = pick();
  if (result || event.pointerType === 'mouse') return result;
  for (const r of [5, 11, 16]) {
    for (let a = 0; a < 8; a++) {
      setRay({ clientX:event.clientX + r * Math.cos(a*Math.PI/4), clientY:event.clientY + r * Math.sin(a*Math.PI/4) });
      result = pick();
      if (result) break;
    }
    if (result) break;
  }
  setRay(event);
  return result;
}

// Model spring steel with a genuinely open throat, perpendicular to the load eye.
// These relative dimensions share the scale of the GLB's hook and wire loops.
export function openHook(parent, name, x, y, radius, wire, material) {
  const points = [[0, radius*2.1, -radius], [0, radius*.6, -radius]];
  for (let i = 0; i <= 14; i++) {
    const angle = Math.PI * i / 14;
    points.push([0, -radius * Math.sin(angle), -radius * Math.cos(angle)]);
  }
  points.push([0, radius*.56, radius*1.08]);
  const curve = new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
  const hook = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, wire, 10, false),material);
  hook.position.set(x,y,0);
  hook.name = name;
  hook.castShadow = true;
  parent.add(hook);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(wire, 10, 8),material);
  cap.position.copy(curve.getPoint(1));
  hook.add(cap);
  return hook;
}

export function closeView(cameraRig, x, y, z, distanceRatio = .48, polar = 1.34) {
  cameraRig.reset();
  cameraRig.setView({ targetWorld:new THREE.Vector3(x,y,z), distanceRatio, polar });
}
