import { exhibitMesh } from './toolModel.js';
import * as THREE from 'three';
import { bindInstrumentFocus, reflectLab } from './gasHardware.js';
import { frameApparatus } from './frameApparatus.js';
import { attachProjectionZoom } from './apparatusZoom.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// World units use the tabletop as y = 0. The hose coordinate is the metal tip.
export const airScaleLayout = {
  tank: { x: 0, y: 0, z: 0 },
  plug: { x: 1.06, y: .14, z: .60 },
  scale: { x: -1.9, y: .30, z: 0, halfWidth: .80, halfDepth: .63 },
  pump: { x: 1.96, y: 0, z: -.15 },
  bounds: { xMin: -2.95, xMax: 2.95, zMin: -1.1, zMax: 1.1 },
  handleBottom: 1.38,
  handleTravel: .82,
};

export function getPort(tank) {
  return { x: tank.x + .40, y: tank.y + 1.25, z: tank.z };
}

const { PI } = Math;

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  return { canvas, context };
}

function canvasTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function woodFinish() {
  const { canvas, context } = makeCanvas(1024, 256);
  context.fillStyle = '#c59869';
  context.fillRect(0, 0, 1024, 256);
  for (let row = 0; row < 256; row += 1) {
    const tone = Math.sin(row * 1.7) + Math.cos(row * .21);
    context.strokeStyle = tone > 0 ? 'rgba(101,59,32,.12)' : 'rgba(255,231,193,.18)';
    context.lineWidth = .55;
    context.beginPath();
    for (let x = 0; x <= 1024; x += 8) {
      const y = row + 1.3 * Math.sin(x / 125 + row * .013) + Math.sin(x / 48 + row * .014);
      if (x === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();
  }
  return canvasTexture(canvas);
}

export function createAirScaleScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#d3e2df');
  const camera = new THREE.OrthographicCamera(-4, 4, 2.4, -2.4, .1, 42);
  const direction = new THREE.Vector3(1.2, 4.65, 9);
  const envelope = new THREE.Box3(new THREE.Vector3(-3.16, -.18, -1.24), new THREE.Vector3(3.16, 2.68, 1.3));
  const targets = [];
  const resources = new Set();
  const textures = new Set();

  function material(color, metalness = 0, roughness = .55) {
    const m = new THREE.MeshStandardMaterial({ color, metalness, roughness });
    resources.add(m);
    return m;
  }

  const enamel = material('#286c74', .17);
  const dark = material('#253c42', .13);
  const rubber = material('#3a4646', .02, .87);
  const steel = material('#c2d2d1', .52, .29);
  const pewter = material('#798d8f', .38);
  const brass = material('#dfa658', .52, .33);
  const ochre = material('#e59a34', .18, .39);
  const ink = material('#172d30');
  const tankBlue = material('#91c9c4', .26, .34);
  const red = material('#d25c46', .18, .42);
  const rimMat = material('#b7dbd6', .26);
  const plugBand = material('#e99a36', .14);
  const flag = material('#f1ebc9');
  const gripRubber = material('#364742', .02, .85);
  const zeroKey = material('#e59a34', .18, .39);
  const socketLip = material('#c2d2d1', .5, .28);
  const highlightMats = { tank: tankBlue, valve: red, plug: plugBand, handle: gripRubber, zero: zeroKey };
  const group = (parent, x, y, z) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  function mesh(parent, geometry, mat, x, y, z, part) {
    resources.add(geometry);
    const item = new THREE.Mesh(geometry, mat);
    item.position.set(x, y, z);
    item.castShadow = true;
    item.receiveShadow = true;
    parent.add(item);
    if (part) {
      item.userData.part = part;
      targets.push(item);
    }
    return item;
  }
  function box(parent, w, h, d, x, y, z, mat, part, radius = 0) {
    const geo = radius > 0
      ? new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, w / 2, h / 2, d / 2))
      : new THREE.BoxGeometry(w, h, d);
    return mesh(parent, geo, mat, x, y, z, part);
  }
  function cylinder(parent, top, bottom, h, x, y, z, mat, part, sides = 32) {
    return mesh(parent, new THREE.CylinderGeometry(top, bottom, h, sides), mat, x, y, z, part);
  }
  function collarX(parent, top, bottom, length, x, y, z, mat, part, sides) {
    const c = cylinder(parent, top, bottom, length, x, y, z, mat, part, sides);
    c.rotation.z = PI / 2;
    return c;
  }
  function display(parent, w, h, x, y, z, tilt, width = 512, height = 128) {
    const { canvas: surface, context } = makeCanvas(width, height);
    const texture = canvasTexture(surface);
    textures.add(texture);
    const face = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false, alphaTest: .05 });
    resources.add(face);
    const panel = mesh(parent, new THREE.PlaneGeometry(w, h), face, x, y, z);
    panel.castShadow = false;
    panel.receiveShadow = false;
    panel.rotation.x = tilt;
    let last;
    return (value, paint) => {
      if (last === value) return;
      last = value;
      context.clearRect(0, 0, width, height);
      paint(context, width, height);
      texture.needsUpdate = true;
    };
  }
  function plaque(parent, label, w, h, x, y, z, tilt, paper, color, size = 76) {
    display(parent, w, h, x, y, z, tilt)(label, (c, sw, sh) => {
      c.fillStyle = paper;
      c.fillRect(0, 0, sw, sh);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = 'bold ' + size + 'px sans-serif';
      c.fillStyle = color;
      c.fillText(label, sw / 2, sh / 2, sw * .92);
    });
  }

  scene.add(new THREE.HemisphereLight(0xf7fcff, 0xf0c9a4, 1.65));
  const key = new THREE.DirectionalLight(0xfff5de, 2.35);
  key.position.set(-3, 7, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -4.8, right: 4.8, top: 4, bottom: -3.7, near: .1, far: 18 });
  key.shadow.normalBias = .015;
  key.shadow.bias = -.0004;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xc9efff, .95);
  fill.position.set(3, 4, -3);
  scene.add(fill);

  const wood = material('#ffffff', .02, .75);
  wood.map = woodFinish();
  textures.add(wood.map);
  box(scene, 13, .23, 5.6, 0, -.115, -.35, wood, null, .055);
  const sill = material('#ab835c', .03, .62);
  for (const z of [airScaleLayout.bounds.zMin - .08, airScaleLayout.bounds.zMax + .08]) {
    box(scene, 6.16, .20, .12, 0, .083, z, sill, null, .025);
  }
  for (const x of [airScaleLayout.bounds.xMin - .08, airScaleLayout.bounds.xMax + .08]) {
    box(scene, .12, .20, 2.27, x, .083, 0, sill, null, .025);
  }
  box(scene, 13, 3, .14, 0, 1.31, -3.12, material('#7d999a'));
  const tile = material('#a8bcb8', .04, .68);
  for (let x = -7; x <= 7; x++) {
    for (let y = 0; y < 4; y++) {
      box(scene, .983, .500, .04, x + (y % 2) * .5, .25 + y * .516, -3.03, tile);
    }
  }
  box(scene, 13, .09, .17, 0, .04, -2.98, pewter);

  const s = airScaleLayout.scale;
  const scale = group(scene, s.x, 0, s.z);
  for (const x of [-.63, .63]) {
    for (const z of [-.43, .68]) cylinder(scale, .09, .09, .065, x, .033, z, rubber);
  }
  const housing=box(scale, 1.78, .165, 1.61, 0, .13, .12, enamel, null, .072);
  let closed=false;
  exhibitMesh(null,'lab-balance').then(shell=>{
    if(!shell)return;
    if(closed){
      shell.geometry.dispose();
      shell.material.map.dispose();
      shell.material.dispose();
      return;
    }
    resources.add(shell.geometry);
    resources.add(shell.material);
    textures.add(shell.material.map);
    shell.scale.set(1.78/.9,.22/.11,1.61/.85);
    shell.position.set(0,.035,.12);
    housing.visible=false;
    scale.add(shell);
  });
  box(scale, 1.63, .052, 1.25, 0, .239, -.02, dark, null, .032);
  box(scale, 1.60, .075, 1.23, 0, .2625, -.02, steel, null, .032);
  const deck = group(scale, 0, .194, .73);
  deck.rotation.x = .20;
  box(deck, 1.45, .05, .34, 0, .026, 0, dark, null, .023);
  const drawMass = display(deck, .85, .236, -.16, .053, 0, -PI / 2);
  box(deck, .29, .075, .235, .49, .068, -.002, zeroKey, 'zero', .039);
  plaque(deck, '영점', .223, .106, .49, .108, -.002, -PI / 2, '#e4a445', '#2b3435', 91);

  const tank = group(scene, 0, 0, 0);
  tank.name = 'AirTank';
  deck.name = 'ScaleDeck';
  // Turned shell, rounded shoulders and a thick base suggest a rigid, constant-volume tank.
  const profile = [[.03,.015],[.29,.015],[.36,.036],[.40,.095],[.40,.92],[.39,.98],[.35,1.045],[.28,1.097],[.16,1.13],[.09,1.145],[.09,1.18]];
  mesh(tank, new THREE.LatheGeometry(profile.map(([r,h]) => new THREE.Vector2(r,h)), 56), tankBlue, 0, 0, 0, 'tank');
  cylinder(tank, .397, .37, .064, 0, .070, 0, rubber, 'tank');
  cylinder(tank, .405, .404, .024, 0, .20, 0, rimMat, 'tank');
  cylinder(tank, .404, .403, .022, 0, .877, 0, rimMat, 'tank');
  plaque(tank, '2.0 L', .40, .133, 0, .57, .405, 0, '#f7f1db', '#24464b');
  cylinder(tank, .129, .132, .11, 0, 1.153, 0, brass, 'tank', 8);
  box(tank, .215, .162, .171, 0, 1.25, 0, brass, 'tank', .024);
  collarX(tank, .078, .078, .22, .19, 1.25, 0, brass, 'tank');
  collarX(tank, .104, .104, .11, .321, 1.25, 0, brass, 'tank', 6);
  collarX(tank, .090, .090, .043, .382, 1.25, 0, socketLip, 'tank');
  collarX(tank, .059, .059, .006, .405, 1.25, 0, ink, 'tank');
  cylinder(tank, .054, .054, .165, 0, 1.405, 0, steel);

  const valve = group(tank, 0, 1.52, 0);
  valve.name = 'TankValve';
  const wheel = mesh(valve, new THREE.TorusGeometry(.161, .034, 10, 38), red, 0, 0, 0, 'valve');
  wheel.rotation.x = PI / 2;
  for (let i = 0; i < 3; i++) {
    const spoke = group(valve, 0, 0, 0);
    spoke.rotation.y = i * PI * 2 / 3;
    box(spoke, .035, .031, .157, 0, 0, .086, red, 'valve', .012);
  }
  cylinder(valve, .051, .051, .047, 0, .002, 0, steel, 'valve', 6);
  box(valve, .060, .026, .09, 0, .035, .145, flag, 'valve', .010);
  const sensor = new THREE.MeshBasicMaterial({ visible: false });
  resources.add(sensor);
  cylinder(valve, .235, .235, .091, 0, .012, 0, sensor, 'valve');

  // A compact pressure gauge remains with the tank after the hose is removed.
  const gauge = group(tank, -.22, 1.21, .045);
  collarX(tank, .047, .047, .17, -.13, 1.22, 0, brass);
  gauge.rotation.x = -.18;
  const body = cylinder(gauge, .158, .158, .09, 0, 0, 0, steel, 'tank');
  body.rotation.x = PI / 2;
  const dial = display(gauge, .277, .277, 0, 0, .046, 0, 256, 256);
  function paintGauge(pressure) {
    dial(pressure.toFixed(1), (c) => {
      c.fillStyle = '#fbf8e9';
      c.beginPath();
      c.arc(128, 128, 128, 0, 2 * PI);
      c.fill();
      for (let i = 0; i <= 12; i++) {
        const a = PI * (.8 + 1.4 * i / 12);
        c.strokeStyle = '#374647';
        c.lineWidth = i % 3 === 0 ? 5 : 2;
        c.beginPath();
        c.moveTo(128 + 98 * Math.cos(a), 128 + 98 * Math.sin(a));
        c.lineTo(128 + 111 * Math.cos(a), 128 + 111 * Math.sin(a));
        c.stroke();
      }
      c.fillStyle = '#283638';
      c.font = 'bold 28px sans-serif';
      c.textAlign = 'center';
      c.fillText(pressure.toFixed(0) + ' kPa', 128, 199);
      const a = PI * (.8 + 1.4 * THREE.MathUtils.clamp(pressure / 300, 0, 1));
      c.strokeStyle = '#bd432a';
      c.lineWidth = 7;
      c.beginPath();
      c.moveTo(128, 128);
      c.lineTo(128 + 91 * Math.cos(a), 128 + 91 * Math.sin(a));
      c.stroke();
    });
  }

  const p = airScaleLayout.pump;
  const pump = group(scene, p.x, p.y, p.z);
  box(pump, .83, .126, .49, 0, .073, 0, dark, null, .050);
  for (const side of [-1, 1]) {
    for (let i = -1; i <= 1; i++) {
      box(pump, .16, .014, .025, side * .30, .141, i * .073, rubber);
    }
  }
  cylinder(pump, .176, .185, .131, 0, .187, 0, pewter);
  cylinder(pump, .148, .154, .985, 0, .712, 0, ochre);
  cylinder(pump, .154, .155, .073, 0, 1.197, 0, dark);
  cylinder(pump, .108, .137, .045, 0, 1.253, 0, steel);
  collarX(pump, .064, .064, .14, -.147, .169, .095, brass, null, 6);
  plaque(pump, 'AIR', .167, .065, 0, .91, .146, 0, '#df9834', '#39433d');
  const rod = cylinder(pump, .035, .035, 1, 0, 1.30, 0, steel);
  const handle = group(pump, 0, airScaleLayout.handleBottom, 0);
  box(handle, .69, .119, .128, 0, 0, 0, dark, 'handle', .050);
  for (const side of [-1, 1]) {
    collarX(handle, .086, .087, .295, side * .238, 0, 0, gripRubber, 'handle');
    for (let i = 0; i < 4; i++) collarX(handle, .089, .089, .011, side * (.153 + i * .054), 0, 0, dark, 'handle');
  }
  box(handle, .82, .22, .22, 0, 0, 0, sensor, 'handle');

  const plug = group(scene, 0, 0, 0);
  plug.name = 'PumpPlug';
  handle.name = 'PumpHandle';
  for (const x of [-.68,.68]) {
    const bolt = cylinder(deck, .031, .031, .016, x,.054,0, steel);
    box(bolt,.042,.006,.007,0,.009,0,dark);
  }
  plaque(pump, '0.42 L', .194, .069, 0, .79, .149, 0, '#70462b','#fff9da');
  plaque(tank, '20 °C', .31, .092, 0,.414,.404,0, '#2f595b','#e8fbf5');
  for (let i=0;i<18;i++) {
    const a=2*PI*i/18;
    const knurl=box(valve,.019,.042,.021,.19*Math.sin(a),0,.19*Math.cos(a),red,'valve',.004);
    knurl.rotation.y=a;
  }
  collarX(plug, .050, .044, .10, .049, 0, 0, steel, 'plug');
  collarX(plug, .083, .082, .205, .197, 0, 0, plugBand, 'plug');
  for (const x of [.118, .147, .249, .28]) collarX(plug, .087, .087, .014, x, 0, 0, brass, 'plug');
  collarX(plug, .060, .043, .095, .337, 0, 0, rubber, 'plug');
  box(plug, .392, .198, .198, .195, 0, 0, sensor, 'plug');
  const hoseMaterial = material('#365752', .04, .65);
  const start = new THREE.Vector3(p.x - .197, .169, p.z + .095);
  let hose = null;
  const oldTip = new THREE.Vector3(Infinity, Infinity, Infinity);
  let oldYaw;
  function shapeHose() {
    if (oldTip.distanceToSquared(plug.position) < .000001 && oldYaw === plug.rotation.y) return;
    const back = new THREE.Vector3(1, 0, 0).applyQuaternion(plug.quaternion);
    const tip = plug.position.clone().addScaledVector(back, .35);
    const low = new THREE.Vector3((start.x + tip.x) / 2, .051, Math.max(start.z, tip.z) + .42);
    const exit = tip.clone().addScaledVector(back, .19);
    exit.y = Math.max(.055, exit.y - .055);
    const curve = new THREE.CatmullRomCurve3([
      start, start.clone().add(new THREE.Vector3(-.24, -.08, .16)), low,
      new THREE.Vector3(exit.x + .14, Math.max(.051, exit.y * .40), exit.z + .13), exit, tip,
    ]);
    const geometry = new THREE.TubeGeometry(curve, 36, .030, 7, false);
    if (hose) {
      hose.geometry.dispose();
      hose.geometry = geometry;
    } else {
      hose = new THREE.Mesh(geometry, hoseMaterial);
      hose.castShadow = true;
      scene.add(hose);
    }
    oldTip.copy(plug.position);
    oldYaw = plug.rotation.y;
  }
  let refresh = true;
  let lastFrame = [];
  let cachedState;
  function resize() {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    const aspect = w / h;
    frameApparatus(camera, envelope, direction, aspect);
    renderer.setSize(w, h, false);
    refresh = true;
  }
  function render(state) {
    cachedState = state;
    const t = state.tank ?? airScaleLayout.tank;
    const nozzle = state.connected ? getPort(t) : state.plug ?? airScaleLayout.plug;
    // A tank can be picked up again before it has landed, including after a reload.
    const requiredTop = Math.max(2.68, t.y + 1.64);
    if (envelope.max.y !== requiredTop) {
      envelope.max.y = requiredTop;
      frameApparatus(camera, envelope, direction, Math.max(1, canvas.clientWidth) / Math.max(1, canvas.clientHeight));
      refresh = true;
    }
    // Resting equipment needs no GPU redraw, even while physics still samples contact.
    const frame = [t.x,t.y,t.z,nozzle.x,nozzle.y,nozzle.z,state.handle,state.valve,state.plugYaw,
      state.connected,state.mass,state.pressure,state.highlight];
    if (!refresh && frame.every((v, i) => v === lastFrame[i])) return;
    refresh = false;
    lastFrame = frame;
    tank.position.set(t.x, t.y, t.z);
    valve.rotation.y = (state.valve || 0) * PI / 2;
    const distance = (state.handle || 0) * airScaleLayout.handleTravel;
    handle.position.y = airScaleLayout.handleBottom + distance;
    rod.scale.y = handle.position.y - 1.25;
    rod.position.y = 1.25 + rod.scale.y / 2;
    plug.position.set(nozzle.x, nozzle.y, nozzle.z);
    plug.rotation.y = state.connected ? 0 : state.plugYaw || 0;
    for (const [part, mat] of Object.entries(highlightMats)) {
      mat.emissive.setHex(part === state.highlight ? 0x2e2c15 : 0);
    }
    const port = getPort(t);
    const nearPort = Math.hypot(port.x - nozzle.x, port.y - nozzle.y, port.z - nozzle.z) < .56;
    socketLip.emissive.setHex(!state.connected && nearPort && state.highlight === 'plug' ? 0x66a96d : 0);
    shapeHose();
    const mass = Number.isFinite(state.mass) ? state.mass.toFixed(1) : '–––';
    drawMass(mass, (c, w, h) => {
      c.fillStyle = '#b9c8ae';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#243b36';
      c.textAlign = 'right';
      c.font = 'bold 91px monospace';
      c.fillText(mass, w - 60, 96);
      c.font = '45px sans-serif';
      c.fillText('g', w - 15, 97);
    });
    paintGauge(state.pressure ?? 101.325);
    renderer.render(scene, camera);
  }
  const detachZoom = attachProjectionZoom(canvas, camera, () => {
    refresh = true;
    if (cachedState) render(cachedState);
  });
  const removeLight = reflectLab(scene);
  const stopFocus = bindInstrumentFocus(canvas, camera, index => [
    [tank.position.x,tank.position.y+1.22,tank.position.z],
    [-1.9,.24,.46], [1.92,1.11,-.15,1.85],
  ][index]);
  resize();
  render({ tank: airScaleLayout.tank, plug: airScaleLayout.plug });
  return {
    canvas, camera, scene, targets, tank, valve, handle, plug, resize, render,
    dispose() {
      closed=true;
      stopFocus(); removeLight();
      detachZoom();
      for (const resource of resources) resource.dispose();
      for (const texture of textures) texture.dispose();
      hose?.geometry.dispose();
      key.shadow.dispose();
      renderer.dispose();
    },
  };
}
