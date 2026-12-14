import * as THREE from 'three';
import { bindInstrumentFocus, reflectLab, ruler } from './gasHardware.js';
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
  const { scene: assembly } = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/gas-lift.glb`);
  const scene = new THREE.Scene();
  scene.add(assembly);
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
  ruler(scene,'InputTravel',-2.030,1.005,.364,.208,.91,22,2,true);
  ruler(scene,'LoadTravel',1.95,.91,.365,.196,.78,8,1);
  const polished = new THREE.MeshStandardMaterial({color:'#becbd0',metalness:.78,roughness:.25});
  for (const [piston, x, width] of [[inlet,-.62,.46],[outlet,.56,.356]]) {
    const cursor = new THREE.Mesh(new THREE.BoxGeometry(.32,.027,.032),new THREE.MeshBasicMaterial({color:'#ff6440'}));
    cursor.position.set(x*.8,0,.39);
    piston.add(cursor);
    const seal = new THREE.Mesh(new THREE.TorusGeometry(width,.018,8,60),polished);
    seal.rotation.x = Math.PI/2;
    seal.position.y=.012;
    piston.add(seal);
  }
  // Compact Bourdon gauge connected to the joint.
  const gauge = new THREE.Group();
  gauge.position.set(-.64,.59,.709);
  scene.add(gauge);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(.038,.038,.24,12),polished);
  stem.position.y=-.228;
  gauge.add(stem);
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(.196,.196,.068,44),polished);
  dial.rotation.x=Math.PI/2;
  gauge.add(dial);
  const face = document.createElement('canvas');
  face.width=face.height=256;
  const pen = face.getContext('2d');
  pen.fillStyle='#fff7dd';pen.fillRect(0,0,256,256);
  pen.fillStyle='#1b3442';pen.textAlign='center';pen.font='bold 25px monospace';
  pen.fillText('kPa',128,194);
  for (let i=0;i<=30;i++) {
    pen.save();
    pen.translate(128,128);pen.rotate((-.75 + i*.05)*Math.PI);
    pen.fillRect(-2,-117,4,i%5 ? 10:18);
    if(i%10===0) {pen.translate(0,-80);pen.rotate((.75-i*.05)*Math.PI);pen.fillText(String(100+10*i),0,8);}
    pen.restore();
  }
  const map = new THREE.CanvasTexture(face);
  map.colorSpace = THREE.SRGBColorSpace;
  const scale = new THREE.Mesh(new THREE.CircleGeometry(.175,48),new THREE.MeshBasicMaterial({map}));
  scale.material.addEventListener('dispose',()=>map.dispose());
  scale.position.z=.036;
  gauge.add(scale);
  const needle = new THREE.Mesh(new THREE.BoxGeometry(.009,.156,.008),new THREE.MeshBasicMaterial({color:0xdd3616}));
  needle.geometry.translate(0,.052,0);needle.position.z=.044;
  gauge.add(needle);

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
    needle.rotation.z = (.75 - 1.5 * THREE.MathUtils.clamp((settings().pressure-100)/300,0,1))*Math.PI;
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
  const removeLight = reflectLab(scene);
  const stopFocus = bindInstrumentFocus(canvas,camera,index => [[0,.42,.72],[-1.47,1.45,0,1.45],[1.5,1.3,0,1.46]][index]);
  const resize = new ResizeObserver(fit);
  resize.observe(canvas);
  fit();
  const contextLost = (event) => { event.preventDefault(); onError(); };
  canvas.addEventListener('webglcontextlost', contextLost);
  return {
    redraw,
    dispose() {
      stopFocus(); removeLight();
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
