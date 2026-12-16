import * as THREE from 'three';
import { bindInstrumentFocus, reflectLab } from './gasHardware.js';
import { frameApparatus } from './frameApparatus.js';
import { attachProjectionZoom } from './apparatusZoom.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { balloonFlight, balloonReading, gasNames } from '../physics/gasWorkbench2d.js';
import { balloonGases, bottleReading, oxygenContents, oxygenReading } from './gasUseMeasurements.js';

const colors = { air: '#5994b4', helium: '#e5a548', carbonDioxide: '#a76d98', oxygen: '#539d82' };
const rack = [-1.9, 0, 1.9];
const sampleHome = [-2.45, -1.15, .2];
const socket = { x: 1.75, y: 1.14 };
const bottleTop = 2.21;
const bottleZ = .17;
const balloonY = (meters) => .57 + meters * 1.15;
const balloonMeters = (y) => (y - .57) / 1.15;
const constrain = THREE.MathUtils.clamp;

function releasedBalloon(state, gas, now) {
  const flight = state.flights?.[gas];
  if (!flight) return { x: rack[balloonGases.indexOf(gas)], meters: .76 };
  const result = balloonFlight(balloonReading({ ...state, gas }), (now - flight.at) / 1000, flight.meters);
  return { x: flight.x, ...result };
}

export function createGasUseScene(canvas, station, { getState, onAction, onHint }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#c1d4d1');
  const camera = new THREE.OrthographicCamera(-4, 4, 2.2, -2.2, .1, 38);
  const direction = new THREE.Vector3(.7, 3.19, 9);
  const envelope = new THREE.Box3(new THREE.Vector3(-3.33, -.04, -1.05), new THREE.Vector3(3.33, 2.84, 1.14));
  const resources = new Set();
  const items = new Map();
  const targets = [];
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1));

  function material(color, options) {
    const result = new THREE.MeshStandardMaterial({ color, roughness: .57, ...options });
    resources.add(result);
    return result;
  }
  function mesh(parent, geometry, mat, x, y, z, pick) {
    const result = new THREE.Mesh(geometry, mat);
    result.position.set(x, y, z);
    result.castShadow = result.receiveShadow = true;
    parent.add(result);
    resources.add(geometry);
    if (pick) {
      result.userData.pick = pick;
      targets.push(result);
    }
    return result;
  }
  function group(id, x, y, z) {
    const result = new THREE.Group();
    result.position.set(x, y, z);
    scene.add(result);
    if (id) { items.set(id, result); result.name = 'Sample_' + id; }
    return result;
  }
  function box(parent, w, h, d, x, y, z, mat, radius = 0) {
    const geometry = radius ? new RoundedBoxGeometry(w, h, d, 2, radius) : new THREE.BoxGeometry(w, h, d);
    return mesh(parent, geometry, mat, x, y, z);
  }
  const cyl = (parent, top, bottom, h, x, y, z, mat, pick, sides = 32) =>
    mesh(parent, new THREE.CylinderGeometry(top, bottom, h, sides), mat, x, y, z, pick);
  const orb = (parent, radius, x, y, z, mat, pick) =>
    mesh(parent, new THREE.SphereGeometry(radius, 28, 18), mat, x, y, z, pick);

  function label(parent, w, h, x, y, z, front = '#244447', back = '#f2ead4') {
    const sheet = document.createElement('canvas');
    sheet.width = 512;
    sheet.height = 128;
    const ctx = sheet.getContext('2d');
    const texture = new THREE.CanvasTexture(sheet);
    texture.colorSpace = THREE.SRGBColorSpace;
    resources.add(texture);
    const mat = new THREE.MeshBasicMaterial({ map: texture });
    resources.add(mat);
    const face = mesh(parent, new THREE.PlaneGeometry(w, h), mat, x, y, z);
    face.castShadow = face.receiveShadow = false;
    let previous;
    return (word) => {
      if (word === previous) return;
      previous = word;
      ctx.fillStyle = back;
      ctx.fillRect(0, 0, sheet.width, sheet.height);
      ctx.fillStyle = front;
      ctx.font = 'bold 63px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(word, sheet.width / 2, sheet.height / 2, sheet.width - 34);
      texture.needsUpdate = true;
    };
  }

  const teal = material('#366f72', { metalness: .15 });
  const dark = material('#2c4b50');
  const pale = material('#b4cec8', { metalness: .22 });
  const wood = material('#c39b72', { roughness: .85 });
  const rubber = material('#354b49');
  const amber = material('#bd7d39', { roughness: .49 });
  const brass = material('#c69a59', { metalness: .29, roughness: .35 });
  const hemi = new THREE.HemisphereLight(0xf6fcfd, 0xd8b08e, 2.15);
  const sun = new THREE.DirectionalLight(0xfff2d2, 2.15);
  sun.position.set(-3.4, 6.5, 3.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(768, 768);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -3.5, near: .1, far: 16 });
  sun.shadow.normalBias = .018;
  scene.add(hemi, sun);
  box(scene, 16, .25, 5.4, 0, -.136, 0, wood, .07);
  box(scene, 16, 6.5, .14, 0, 3.08, -2.65, material('#91ada8'));
  const tile = material('#a9c1b9');
  for (let line = 0; line < 5; line++) {
    for (let column = -5; column <= 5; column++) {
      box(scene, 1.42, .435, .04, column * 1.45 + (line % 2) * .72, .23 + line * .46, -2.56, tile);
    }
  }
  box(scene, 6.65, .09, 2.15, 0, .028, .05, rubber, .04);
  box(scene, 6.48, .06, 1.98, 0, .088, .05, material('#848e7b'), .027);

  function buildBalloons() {
    const frameMat = material('#948b71', { metalness: .16 });
    box(scene, 6.46, .115, .18, 0, .15, -.7, dark, .035);
    box(scene, 6.46, .115, .18, 0, 2.68, -.7, dark, .035);
    for (const x of [-3.19, 3.19]) cyl(scene, .045, .045, 2.6, x, 1.40, -.70, frameMat);
    const balloons = balloonGases.map((gas, index) => {
      const balloonMat = material(colors[gas], { roughness: .3 });
      const model = group(gas, rack[index], balloonY(.76), .10);
      const latex = new THREE.Group();
      model.add(latex);
      // Rounded crown, tapered latex and a tied neck. Volume scales cubically.
      const profile = [[.016,-.34],[.035,-.30],[.13,-.245],[.232,-.17],[.301,-.074],[.351,.04],[.364,.15],[.341,.27],[.288,.356],[.206,.437],[.10,.479],[.001,.49]];
      mesh(latex,new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),40),balloonMat,0,0,0,gas);
      mesh(latex,new THREE.TorusGeometry(.036,.014,8,22),balloonMat,0,-.335,0).rotation.x=Math.PI/2;
      cyl(latex,.024,.06,.056,0,-.37,0,balloonMat,gas);
      const line = cyl(model,.006,.006,.17,0,-.483,0,dark,gas,10);
      const hook = mesh(model,new THREE.TorusGeometry(.035,.008,8,18),brass,0,-.563,0);
      const mass = cyl(model,.067,.072,.09,0,-.622,0,brass,gas,24);
      const name = label(latex, .66, .19, 0, .115, .369, '#254143', '#f9f2d9');
      cyl(scene, .30, .31, .06, rack[index], .15, .10, pale);
      cyl(scene, .018, .022, .67, rack[index], .50, -.12, frameMat, null, 12);
      box(scene, .12, .042, .20, rack[index], .81, -.015, dark, .012);
      return { gas, model, name, latex, line, hook, mass };
    });
    return (state, now, grip) => {
      let flying = false;
      for (const { gas, model, name, latex, line, hook, mass } of balloons) {
        const point = grip?.id === gas ? grip : releasedBalloon(state, gas, now);
        model.position.x = point.x;
        model.position.y = balloonY(point.meters);
        const radius = Math.cbrt(state.liters / 6);
        latex.scale.setScalar(radius);
        const length = .538 - .38*radius;
        line.scale.y = length/.17;
        line.position.y = -.538+length/2;
        hook.visible = mass.visible = state.payload > 0;
        mass.scale.x = mass.scale.z = Math.cbrt(Math.max(.01,state.payload));
        name(gasNames[gas]);
        flying ||= Boolean(point.flying);
      }
      return flying;
    };
  }

  function buildBottle() {
    const glass = material('#a0d2d6', { transparent: true, opacity: .33, roughness: .27, depthWrite: false });
    const blue = material('#72b7be', { transparent: true, opacity: .85, roughness: .24, depthWrite: false });
    const rim = material('#98bec2', { metalness: .11, roughness: .22 });
    const bottle = group(null, 0, 0, bottleZ);
    const outer = cyl(bottle, .43, .43, 1.42, 0, .86, 0, glass);
    outer.castShadow = false;
    cyl(bottle, .15, .43, .45, 0, 1.78, 0, glass).castShadow = false;
    mesh(bottle, new THREE.CylinderGeometry(.15, .15, .28, 32, 1, true),
      glass, 0, 2.08, 0).castShadow = false;
    cyl(bottle, .432, .427, .12, 0, .212, 0, rim);
    cyl(bottle, .39, .38, 1.03, 0, .77, 0, blue).castShadow = false;
    cyl(bottle, .135, .135, .025, 0, 2.155, 0, dark);
    for (const y of [2.07, 2.11, 2.15, bottleTop]) {
      const neck = mesh(bottle, new THREE.TorusGeometry(.145, y === bottleTop ? .026 : .014, 8, 28),
        y === bottleTop ? pale : rim, 0, y, 0);
      neck.rotation.x = Math.PI / 2;
    }
    label(bottle, .69, .24, 0, .57, .434)('탄산수');
    const cap = group('cap', 0, bottleTop + .06, bottleZ);
    cyl(cap, .205, .205, .155, 0, 0, 0, amber, 'cap');
    for (let i = 0; i < 24; i++) {
      const angle = i * Math.PI / 12;
      const grip = box(cap, .018, .14, .016, Math.cos(angle) * .205, 0, Math.sin(angle) * .205, brass);
      grip.rotation.y = -angle;
    }
    box(cap, .19, .013, .058, 0, .079, 0, brass, .005);
    const bubbleMat = material('#f2ffed', { emissive: '#416969', transparent: true, opacity: .7 });
    const bubbles = Array.from({ length: 26 }, (_, i) => {
      const angle = i * 2.4;
      const radius = .11 + (i % 4) * .053;
      const bubble = orb(bottle, .018 + (i % 5) * .004, Math.cos(angle) * radius, .28, Math.sin(angle) * radius, bubbleMat);
      bubble.castShadow = false;
      return bubble;
    });
    const hose = new THREE.CatmullRomCurve3([new THREE.Vector3(.27,1.80,.17),new THREE.Vector3(.54,1.84,.19),
      new THREE.Vector3(.63,.67,.13),new THREE.Vector3(.79,.49,.16)]);
    mesh(scene,new THREE.TubeGeometry(hose,28,.032,10,false),rubber,0,0,0);
    const ferrule = cyl(bottle,.058,.058,.126,.293,1.81,0,brass,null,8);
    ferrule.rotation.z=Math.PI/2;
    for(const y of [.322,.393,1.38,1.47])
      mesh(bottle,new THREE.TorusGeometry(.43,.011,8,40),glass,0,y,0).rotation.x=Math.PI/2;
    const gauge = group(null, 1.61, .15, .12);
    box(gauge, 1.72, 1.18, .45, 0, .59, 0, teal, .08);
    for(const side of [-1,1]) {
      for(let row=0;row<3;row++)box(gauge,.38,.023,.04,.41*side,.18+row*.052,.22,dark,.01);
      for(const y of [.14,1.025])cyl(gauge,.034,.034,.029,side*.757,y,.229,brass,null,8).rotation.x=Math.PI/2;
    }
    box(gauge, 1.45, .38, .05, 0, .67, .246, dark, .022);
    label(gauge, 1.43, .22, 0, .989, .23)('병 안 압력');
    const display = label(gauge, 1.28, .26, 0, .67, .277, '#244447', '#c3d9ad');
    return (state, now, grip) => {
      const position = grip?.loose ? grip : state.cap;
      const turn = grip?.turn ?? state.turn;
      if (position) cap.position.set(position.x, position.y ?? .20, bottleZ);
      else cap.position.set(0, bottleTop + .06 + turn * .13, bottleZ);
      cap.rotation.y = turn * Math.PI * 2.35;
      const liquid = bottleReading(state, now);
      display(liquid.pressure.toFixed(1) + ' kPa');
      const count = Math.min(26, Math.round(liquid.bubbleRate * 42));
      bubbles.forEach((bubble, index) => {
        bubble.visible = index < count;
        const cycle = (now * (.00074 + (index % 4) * .000085) + index * .289) % 1;
        bubble.position.y = .29 + cycle ** 1.31 * .986;
        bubble.scale.setScalar(.39 + cycle*.73);
      });
      return count > 0 || (state.startedAt && now-state.startedAt < (state.opening ? 23000 : 4500));
    };
  }

  function buildAnalyzer() {
    const stand = group(null, socket.x, 0, -.16);
    box(stand, 2.10, .11, 1.47, 0, .165, .14, dark, .035);
    box(stand, 1.95, 1.87, .18, 0, 1.10, -.43, teal, .04);
    box(stand, 2.05, .535, .67, 0, .40, .20, teal, .06);
    box(stand, 2.05, .48, .70, 0, 2.13, .0, teal, .055);
    for (const x of [-.91, .91]) box(stand, .20, 1.79, .68, x, 1.34, 0, teal, .04);
    cyl(stand, .245, .30, .105, 0, .705, .31, pale);
    for (const x of [-.80,.80]) {
      cyl(stand,.025,.025,1.25,x,1.26,.31,brass,null,16);
      for(const y of [.37,2.16]) cyl(stand,.047,.047,.032,x,y,.36,pale,null,8).rotation.x=Math.PI/2;
    }
    for(let i=0;i<5;i++) box(stand,.075,.022,.075,0,1.64+i*.047,.31,brass);
    const receptor = cyl(stand, .265, .20, .14, 0, 1.83, .31, dark);
    label(stand, 1.72, .20, 0, .48, .542)('산소 분석기');
    const display = label(stand, 1.62, .265, 0, 2.16, .356, '#204448', '#b9d6ae');
    Object.keys(oxygenContents).forEach((gas, index) => {
      const container = group(gas, sampleHome[index], .65, .22);
      const finish = material(colors[gas], { metalness: .27, roughness: .4 });
      cyl(container, .206, .206, .75, 0, 0, 0, finish, gas);
      cyl(container, .111, .208, .14, 0, .417, 0, finish, gas);
      for (const y of [-.335,.319]) {
        mesh(container,new THREE.TorusGeometry(.201,.015,8,28),pale,0,y,0).rotation.x=Math.PI/2;
      }
      cyl(container,.09,.101,.024,0,.59,0,rubber,gas);
      cyl(container, .109, .109, .14, 0, .52, 0, brass, gas, 16);
      label(container, .36, .16, 0, -.09, .213)(gas === 'carbonDioxide' ? 'CO₂' : gas === 'oxygen' ? '산소' : '공기');
    });
    return (state, now, grip) => {
      for (const [id, model] of items) {
        const point = grip?.id === id ? grip : id === state.installed ? socket : state.poses?.[id];
        model.position.set(point?.x ?? sampleHome[Object.keys(oxygenContents).indexOf(id)], point?.y ?? .51, .22);
      }
      const aligned = grip && Math.hypot(grip.x - socket.x, grip.y - socket.y) < .48;
      receptor.material = aligned && (!state.installed || state.installed === grip.id) ? pale : dark;
      const reading = oxygenReading(state,now);
      display(reading && grip?.id !== state.installed ? 'O₂ ' + reading.percent.toFixed(1) + '%' : '—  %');
      return reading && !reading.stable;
    };
  }

  const update = station === 'balloon' ? buildBalloons() : station === 'bottle' ? buildBottle() : buildAnalyzer();
  let grip = null;
  let lastState, frame;
  let redraw = true;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(rect.width, 1) / Math.max(rect.height, 1);
    frameApparatus(camera, envelope, direction, ratio);
    renderer.setSize(rect.width, rect.height, false);
    requestDraw();
  }

  function setRay(event) {
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1,
      1 - (event.clientY - rect.top) / rect.height * 2), camera);
    return rect;
  }

  let pickedDepth;
  function pick(event) {
    pickedDepth=undefined;
    const rect = setRay(event);
    const first = ray.intersectObjects(targets, false)[0];
    if (first) {pickedDepth=first.point.z;return first.object.userData.pick;}
    if (event.pointerType !== 'touch') return null;
    let closest = null, distance = 24;
    for (const [id, model] of items) {
      const point = model.position.clone().project(camera);
      const x = rect.left + (1 + point.x) * rect.width / 2;
      const y = rect.top + (1 - point.y) * rect.height / 2;
      const gap = Math.hypot(event.clientX - x, event.clientY - y);
      if (gap < distance) { distance = gap; closest = id; }
    }
    return closest;
  }

  function planePoint(z) {
    plane.constant = -z;
    return ray.ray.intersectPlane(plane, new THREE.Vector3());
  }

  function down(event) {
    if (grip || event.button !== 0) return;
    const id = pick(event);
    if (!id) return;
    const model = items.get(id);
    const depth=pickedDepth??model.position.z;
    const point = planePoint(depth);
    if (!point) return;
    event.preventDefault();
    canvas.focus({preventScroll:true});
    canvas.dataset.grip = id;
    canvas.setPointerCapture(event.pointerId);
    const state = getState();
    grip = { id, pointerId: event.pointerId, z: depth, last: point,
      x: model.position.x, y: model.position.y, meters: balloonMeters(model.position.y),
      turn: state.turn, loose: Boolean(state.cap), startedLoose: Boolean(state.cap), startingY: point.y };
    if (station === 'oxygen') onHint('표본 통을 분석기 가운데의 받침에 놓으세요.');
    if (station === 'bottle') onHint(state.cap ? '뚜껑을 병 입구에 돌려놓을 수 있어요.' : '뚜껑을 잡고 오른쪽으로 밀어 돌린 뒤, 위로 들어 보세요.');
    if (station === 'balloon') onHint('풍선을 들어 올리고 손을 놓으면 어떻게 움직일까요?');
    canvas.style.cursor = 'grabbing';
    requestDraw();
  }

  function move(event) {
    if (!grip) {
      canvas.style.cursor = pick(event) ? 'grab' : 'default';
      return;
    }
    if (event.pointerId !== grip.pointerId) return;
    setRay(event);
    const desired = planePoint(grip.z);
    if (!desired) return;
    const delta = desired.clone().sub(grip.last);
    grip.last = desired;
    if (station === 'bottle' && !grip.loose) {
      grip.turn = constrain(grip.turn + delta.x / .68, 0, 1);
      if (grip.turn >= .91 && desired.y - grip.startingY > .12) {
        grip.loose = true;
        grip.y = bottleTop + .22;
      }
    } else {
      grip.x = constrain(grip.x + delta.x, -2.94, 2.94);
      grip.y = constrain(grip.y + delta.y, station === 'oxygen' ? .51 : .20, 2.79);
      grip.meters = constrain(balloonMeters(grip.y), .23, 1.46);
      if (station === 'balloon') grip.y = balloonY(grip.meters);
    }
    requestDraw();
  }

  function release(event) {
    if (event.pointerId !== grip?.pointerId) return;
    if (event.type === 'pointerup') move(event);
    const { id, x, y, meters, turn, loose, startedLoose } = grip;
    grip = null;
    canvas.style.cursor = 'default';
    onHint('');
    delete canvas.dataset.grip;
    if (event.type !== 'pointerup') { requestDraw(); return; }
    if (station === 'balloon') onAction({ type: 'release', id, x, meters });
    if (station === 'bottle' && !getState().before && !getState().opening) onAction({type:'inspect'});
    if (station === 'bottle' && !loose && getState().turn !== turn) onAction({type:'cap-turn',turn});
    if (station === 'bottle' && loose) {
      const seated = startedLoose && Math.abs(x) < .30 && Math.abs(y - bottleTop) < .27;
      const gaugeTop = x > .85 && x < 2.37 && y > 1.44;
      const restX = gaugeTop || x <= -.58 || x >= 2.66 ? x : -.78;
      onAction({ type: 'cap-place', cap: seated ? null : { x: restX, y: gaugeTop ? 1.41 : .20 }, turn });
    }
    if (station === 'oxygen') {
      const state = getState();
      const installed = Math.hypot(x - socket.x, y - socket.y) < .47 && (!state.installed || state.installed === id);
      if (state.installed && state.installed !== id && Math.hypot(x-socket.x,y-socket.y)<.47)
        onHint('분석기에 표본이 남아 있어요. 먼저 꺼내 빈 자리를 만들어요.');
      onAction({ type: 'sample', id, x, installed });
    }
    requestDraw();
  }

  function requestDraw() {
    redraw = true;
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function draw(now) {
    frame = 0;
    const state = getState();
    if (redraw || state !== lastState || now - lastDraw >= 32 && animated) {
      redraw = false;
      lastState = state;
      lastDraw = now;
      animated = update(state, Date.now(), grip);
      renderer.render(scene, camera);
    }
    if (animated) frame = requestAnimationFrame(draw);
  }
  let lastDraw = 0, animated = false;
  function cancel(event){
    if (!grip || (event.type==='keydown' && event.key !== 'Escape')) return;
    event.preventDefault();
    const {pointerId} = grip;
    release({type:'pointercancel',pointerId});
    if (canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
  }
  window.addEventListener('blur',cancel);
  const events = { keydown:cancel, pointerdown: down, pointermove: move, pointerup: release, pointercancel: release, lostpointercapture: release };
  for (const [name, handler] of Object.entries(events)) canvas.addEventListener(name, handler);
  const detachZoom = attachProjectionZoom(canvas, camera, requestDraw);
  const removeLight = reflectLab(scene);
  const stopFocus = bindInstrumentFocus(canvas,camera,i=>{
    if (station === 'balloon') {
      const p = items.get(balloonGases[i]).position;
      return [p.x,p.y,p.z,1.97];
    }
    if (station === 'bottle') {
      const cap = items.get('cap').position;
      return [[0,.984,.2],[cap.x,cap.y,cap.z],[1.58,.91,.13]][i];
    }
    return [[1.69,1.43,.11,1.53],[-1.77,.68,.22,2.01],[.22,.61,.22]][i];
  });
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  return {
    invalidate: requestDraw,
    dispose() {
      window.removeEventListener('blur',cancel);
      removeLight();stopFocus();
      detachZoom();
      cancelAnimationFrame(frame);
      observer.disconnect();
      for (const [name, handler] of Object.entries(events)) canvas.removeEventListener(name, handler);
      for (const resource of resources) resource.dispose();
      sun.shadow.dispose();
      renderer.dispose();
    },
  };
}
