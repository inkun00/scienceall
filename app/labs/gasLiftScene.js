import * as THREE from 'three';
import { frameApparatus } from './frameApparatus.js';
import { attachProjectionZoom } from './apparatusZoom.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bindLiftGesture } from './gasLiftGesture.js';
import { liftMaxPush, liftStroke } from '../physics/pilot-lift.js';

const inletX = -1.39;
const outletX = 1.39;
const weightCenter = .605;
const trayThickness = .055;
const deckHeight = .097;
const parked = new THREE.Vector3(2.06, deckHeight + trayThickness + .093, .61);
const sleeveX = .36;
const gripY = (fraction) => 2.65 - fraction * .91;
const platformY = (height) => .52 + height / liftStroke * .78;

function freeScene(scene) {
  const resources = new Set();
  scene.traverse(({ geometry, material }) => {
    if (geometry) resources.add(geometry);
    for (const surface of Array.isArray(material) ? material : [material]) {
      if (surface) resources.add(surface);
    }
  });
  resources.forEach((resource) => resource.dispose());
}

export async function openGasLiftScene(canvas, callbacks, signal) {
  const { settings, onError } = callbacks;
  const { scene } = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/gas-lift.glb`);
  if (signal.aborted) { freeScene(scene); return null; }

  const parts = new Map();
  scene.traverse((part) => parts.set(part.userData.name ?? part.name, part));
  const get = (name) => {
    const object = parts.get(name);
    if (!object) throw new Error(`Missing air lift model part ${name}`);
    return object;
  };
  const inlet = get('InputPiston');
  const outlet = get('OutputPiston');
  const sleeve = get('TubeUnion');
  const inletAir = get('InletAir');
  const outletAir = get('OutletAir');
  const breach = get('LeakTrail');
  const fault = get('FaultMarker');
  const weight = get('HeavyLoad');
  scene.attach(weight);

  for (const name of ['InletGlass', 'OutletGlass', 'InletAir', 'OutletAir']) {
    const object = get(name);
    object.material.depthWrite = false;
    object.renderOrder = name.endsWith('Glass') ? 4 : 3;
  }
  const tray = new THREE.Mesh(new THREE.BoxGeometry(.78, trayThickness, .62),
    new THREE.MeshStandardMaterial({ color: 0x6e8d87, roughness: .64, metalness: .16 }));
  tray.position.set(parked.x, deckHeight + trayThickness / 2, parked.z);
  scene.add(tray);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch (error) {
    freeScene(scene);
    throw error;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;

  const camera = new THREE.OrthographicCamera(-3, 3, 1.7, -1.7, .1, 30);
  const glow = new THREE.HemisphereLight(0xe7f1ff, 0x798796, 2.65);
  const key = new THREE.DirectionalLight(0xfff0d5, 2.8);
  const rim = new THREE.DirectionalLight(0xbdeeff, 1.9);
  key.position.set(-3, 6, 5);
  rim.position.set(5, 4, -3);
  scene.add(glow, key, rim);

  const ray = new THREE.Raycaster();
  const selectable = new Map();
  const register = (root, part) => root.traverse((object) => { if (object.isMesh) selectable.set(object, part); });
  for (const name of ['T push grip', 'Fluted grip top', 'Input grip insets']) register(get(name), 'handle');
  register(sleeve, 'sleeve');
  register(weight, 'weight');
  const meshes = Array.from(selectable.keys());

  function anchor(part, value) {
    if (part === 'handle') return new THREE.Vector3(inletX, gripY(value), 0);
    if (part === 'sleeve') return new THREE.Vector3(sleeveX * (1 - value), .245, .72);
    return value === 'heavy'
      ? new THREE.Vector3(outletX, platformY(settings().height) + 1.013 + weightCenter, 0)
      : parked.clone();
  }

  function project(part, value) {
    const point = anchor(part, value).project(camera);
    const rect = canvas.getBoundingClientRect();
    return { x: rect.left + (point.x + 1) * rect.width / 2, y: rect.top + (1 - point.y) * rect.height / 2, z: point.z };
  }

  function ndc(point) {
    const rect = canvas.getBoundingClientRect();
    return new THREE.Vector2(2 * (point.x - rect.left) / rect.width - 1, 1 - 2 * (point.y - rect.top) / rect.height);
  }

  function hit(point, pointerType) {
    ray.setFromCamera(ndc(point), camera);
    const nearest = ray.intersectObjects(meshes, false)[0];
    if (nearest) return selectable.get(nearest.object);
    if (pointerType !== 'touch') return null;
    const { push, jointFit, cargo } = settings();
    const targets = [['handle', push / liftMaxPush], ['sleeve', jointFit], ['weight', cargo]];
    let range = 23;
    let picked = null;
    for (const [part, value] of targets) {
      const location = project(part, value);
      const distance = Math.hypot(location.x - point.x, location.y - point.y);
      if (distance < range) { range = distance; picked = part; }
    }
    return picked;
  }

  const envelope = new THREE.Box3().setFromObject(scene);
  envelope.expandByPoint(new THREE.Vector3(inletX, gripY(0) + .16, 0));
  const direction = new THREE.Vector3();
  let aspect = 1, fittedAspect, fittedHeading;
  let frame = 0;
  function draw() {
    frame = 0;
    const { angle, push, cargo, sealed, height, jointFit, heldWeight } = settings();
    const heading = .31 + angle;
    if (heading !== fittedHeading || aspect !== fittedAspect) {
      direction.set(Math.sin(heading), .37, Math.cos(heading));
      frameApparatus(camera, envelope, direction, aspect);
      fittedHeading = heading; fittedAspect = aspect;
    }

    const inputY = gripY(push / liftMaxPush) - 1.19;
    const outputY = platformY(height);
    inlet.position.y = inputY;
    outlet.position.y = outputY;
    sleeve.position.x = sleeveX * (1 - jointFit);
    breach.visible = !sealed && push > 0;
    fault.visible = !sealed;
    inletAir.position.y = (.30 + inputY) / 2;
    inletAir.scale.y = inputY - .30;
    outletAir.position.y = (.30 + outputY) / 2;
    outletAir.scale.y = outputY - .30;

    const position = anchor('weight', cargo);
    if (heldWeight) {
      const pointer = ndc(heldWeight);
      const left = project('weight', 'heavy');
      const right = project('weight', 'light');
      const distance = right.x - left.x;
      const fraction = distance ? THREE.MathUtils.clamp((heldWeight.x - left.x) / distance, 0, 1) : 0;
      position.set(pointer.x, pointer.y, THREE.MathUtils.lerp(left.z, right.z, fraction)).unproject(camera);
      position.y = Math.max(parked.y, position.y);
    }
    weight.position.set(position.x, position.y - weightCenter, position.z);
    renderer.render(scene, camera);
  }

  function redraw() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function fit() {
    const width = Math.max(canvas.clientWidth, 1);
    const height = Math.max(canvas.clientHeight, 1);
    aspect = width / height;
    renderer.setSize(width, height, false);
    redraw();
  }
  const stop = bindLiftGesture(canvas, { ...callbacks, hit, project });
  const detachZoom = attachProjectionZoom(canvas, camera, redraw);
  const resize = new ResizeObserver(fit);
  resize.observe(canvas);
  fit();
  const contextLost = (event) => { event.preventDefault(); onError(); };
  canvas.addEventListener('webglcontextlost', contextLost);
  return {
    redraw,
    dispose() {
      detachZoom();
      stop();
      resize.disconnect();
      if (frame) cancelAnimationFrame(frame);
      canvas.removeEventListener('webglcontextlost', contextLost);
      freeScene(scene);
      renderer.dispose();
    },
  };
}
