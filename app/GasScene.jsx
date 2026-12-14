import { elapsedSeconds } from './labs/frameTime.js';
import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { chamberFloor, chamberSpan, createPiston, initializePhysics, pistonSetting, pistonTimestep as timestep } from './physics/piston3d.js';
import { createPressureWeights, heaterBench, limitWeightPosition, metresPerSceneUnit, onPressureBench, parkingPosition, pressureBench, pressureWeightIds, reconcileWeightStack, restoreWeightPosition, sceneGravity } from './physics/pressure-weights.js';
import { cylinderSeats, makeCylinderHotplate } from './labs/cylinderHotplate.js';
import { addThermalBench, thermalSeats } from './labs/thermal-bench.js';
import { bindInstrumentFocus, dressCylinder, reflectLab } from './labs/gasHardware.js';
import { frameApparatus } from './labs/frameApparatus.js';
import { attachProjectionZoom } from './labs/apparatusZoom.js';

const weightCaps = ['#f6aa38', '#52c9c1', '#b394ed'];
// Top of tray (0.561) plus the distance to the center of the bottom weight (0.042).
const firstWeightHeight = .603;
const stackPitch = .114;

function addPressureBench(scene, layout) {
  const { left, right, back, front, top } = layout;
  const height = .12;
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(right - left, height, front - back),
    new THREE.MeshStandardMaterial({ color: '#b7c5c9', metalness: .2, roughness: .62 }),
  );
  plate.position.set((left + right) / 2, top - height / 2, (back + front) / 2);
  const landing = new THREE.Mesh(
    new THREE.RingGeometry(.168, .195, 30),
    new THREE.MeshBasicMaterial({ color: '#408884', transparent: true, opacity: .8, side: THREE.DoubleSide }),
  );
  landing.rotation.x = -Math.PI / 2;
  landing.visible = false;
  scene.add(plate, landing);
  return { plate, landing };
}

function disposeRig(rig) {
  if (!rig) return;
  const geometries = new Set();
  const materials = new Set();
  rig.traverse((node) => {
    if (node.geometry) geometries.add(node.geometry);
    if (node.material) materials.add(node.material);
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
}

export default function GasScene({
  bathApparatus,
  volume, liveVolume, weights, temp, heaterOn, plateTemperature, heaterApparatus, angle = 0, onError, onStable, onInteractionChange,
  variant = 'classic', bath = 'room', loadedWeightIds, looseWeightPositions, onWeightDrop, onLooseWeightPlace, onBathDrop, onCylinderHold, onManipulationHint,
}) {
  const host = useRef(null);
  const bathTools = useRef(bathApparatus);
  bathTools.current = bathApparatus;
  const world = useRef(null);
  const drag = useRef(null);
  const inputs = useRef({ volume, liveVolume, weights, temp, heaterOn, plateTemperature, angle, bath, loadedWeightIds, looseWeightPositions });
  const externalPiston = Number.isFinite(liveVolume);
  const hasHeater = Number.isFinite(plateTemperature);
  const apparatusRef = useRef(heaterApparatus);
  apparatusRef.current = heaterApparatus;
  const interactions = useRef({ onError, onStable, onWeightDrop, onLooseWeightPlace, onBathDrop, onCylinderHold, onManipulationHint, onInteractionChange });
  useEffect(() => {
    interactions.current = { onError, onStable, onWeightDrop, onLooseWeightPlace, onBathDrop, onCylinderHold, onManipulationHint, onInteractionChange };
  }, [onError, onStable, onWeightDrop, onLooseWeightPlace, onBathDrop, onCylinderHold, onManipulationHint, onInteractionChange]);

  useEffect(() => {
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch {
      interactions.current.onError?.(true);
      return undefined;
    }
    const surface = host.current;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.65));
    surface.append(renderer.domElement);
    const scene = new THREE.Scene();
    const isPressure = variant === 'pressure';
    const isBath = variant === 'temperature';
    const pilot = (isBath || isPressure) && !hasHeater;
    const removeLight = pilot ? reflectLab(scene) : null;
    const camera = isBath || hasHeater
      ? new THREE.OrthographicCamera(-4.6, 4.6, 2.4, -2.4, .1, 30)
      : new THREE.PerspectiveCamera(33, 1, 0.1, 30);
    scene.add(new THREE.HemisphereLight(0xf5fbff, 0x546480, 2.8));
    const key = new THREE.DirectionalLight(0xfff1d8, 2.5);
    key.position.set(-3.5, 5, 3);
    scene.add(key);

    const state = { heading: isPressure ? 0.24 : 0.44, explicitAngle: inputs.current.angle, elevation: isPressure ? 0.29 : 0.21 };
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const plane = new THREE.Plane();
    const intersection = new THREE.Vector3();
    const benchPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -pressureBench.top);
    const benchIntersection = new THREE.Vector3();
    const projection = new THREE.Vector3();
    const layout = hasHeater ? heaterBench : pressureBench;
    const bench = isPressure || hasHeater ? addPressureBench(scene, layout) : null;
    const station = hasHeater ? makeCylinderHotplate(scene, {
      surface, worktop:bench.plate, project: screenPoint, raycaster, aimAt, schedule,
      read: () => apparatusRef.current,
      write: patch => apparatusRef.current.change(patch),
      contact: lifted => apparatusRef.current.hold(lifted),
      hint: message => interactions.current.onManipulationHint?.(message),
      moveBody: position => weightMotion?.moveCylinder(position),
    }) : null;
    let rig;
    let piston;
    let chamber;
    let loads;
    let glass;
    let thermalBench;
    let settlingCylinder;
    let grabbed;
    let falling;
    let interactionBusy = false;
    let carried;
    let simulation;
    let weightMotion;
    let stackedIds = [];
    const savedLoose = new Map();
    let current;
    let appliedInputs = inputs.current;
    let disposed = false;
    let active = false;
    let frame = 0;
    let previousTime = 0;
    let lag = 0;

    function publishStable(stable) {
      if (externalPiston) return;
      if (isPressure || isBath) interactions.current.onStable?.(stable, appliedInputs);
      else interactions.current.onStable?.(stable);
    }

    function publishInteraction() {
      const busy = Boolean(grabbed || falling || station?.busy || weightMotion?.moving());
      if (busy === interactionBusy) return;
      interactionBusy = busy;
      interactions.current.onInteractionChange?.(busy);
    }

    function pistonY() {
      const top = externalPiston ? chamberFloor + chamberSpan * inputs.current.liveVolume / 100 : simulation.position();
      return top;
    }

    function loadHeight(slot) {
      return (station ? rig.position.y : 0) + pistonY() + firstWeightHeight + slot * stackPitch;
    }

    const bounds = isBath
      ? new THREE.Box3(new THREE.Vector3(-4.98, -1.49, -1.60), new THREE.Vector3(4.98, 3.41, 1.87))
      : hasHeater
        ? new THREE.Box3(new THREE.Vector3(layout.left, layout.top - .12, layout.back), new THREE.Vector3(layout.right, 2.89, layout.front))
      : isPressure
        ? new THREE.Box3(new THREE.Vector3(pressureBench.left, pressureBench.top - .12, pressureBench.back),
          new THREE.Vector3(pressureBench.right, 2.34, pressureBench.front))
        : new THREE.Box3(new THREE.Vector3(-1.14, -1.33, -1.14), new THREE.Vector3(1.14, 1.88, 1.14));
    const cameraDirection = new THREE.Vector3();
    let aspect = 1;
    let lastHeading, lastElevation, lastAspect;
    function draw() {
      const heading = state.heading + state.explicitAngle;
      if (heading !== lastHeading || state.elevation !== lastElevation || aspect !== lastAspect) {
        const azimuth = isBath ? THREE.MathUtils.clamp(heading - .44, -.24, .24) : hasHeater ? THREE.MathUtils.clamp(heading-.24,-.70,.70) : heading;
        cameraDirection.set(Math.sin(azimuth), isBath ? (3.5 + state.elevation) / 8 : hasHeater ? .35+state.elevation*.45 : Math.sin(state.elevation), Math.cos(azimuth));
        frameApparatus(camera, bounds, cameraDirection, aspect);
        lastHeading = heading; lastElevation = state.elevation; lastAspect = aspect;
      }
      renderer.render(scene, camera);
      if (thermalBench) for (const [id, { tap }] of thermalBench.dispensers) {
        const point = screenPoint(tap.localToWorld(faucetPosition.set(0, .20, .12)));
        const target = surface.querySelector('[data-bath-tap="' + id + '"]');
        if (target) { target.style.left = point.x + 'px'; target.style.top = point.y + 'px'; }
      }
      station?.anchors();
    }

    function paint() {
      if (!piston) return;
      if (thermalBench && bathTools.current) {
        const id = ['cold', 'warm'].find(key => Math.abs(rig.position.x - thermalSeats[key].x) <= .20) ?? 'room';
        const footY = rig.position.y - 1.282;
        bathTools.current.updatePose(id, footY);
        thermalBench.update(bathTools.current.bowls, { id, footY });
      }
      const top = pistonY();
      const base = chamberFloor;
      const fill = top - base;
      chamber.scale.y = fill;
      chamber.position.y = base + fill / 2;
      piston.position.y = top;
      for (const [index, load] of loads.entries()) {
        const slot = isPressure ? stackedIds.indexOf(index) : index < inputs.current.weights ? index : -1;
        load.visible = isPressure || slot >= 0;
        if (grabbed?.index === index) load.position.copy(grabbed.position);
        else if (falling?.index === index) load.position.set(station ? rig.position.x : 0, falling.y, 0);
        else if (slot >= 0) load.position.set(station ? rig.position.x : 0, loadHeight(slot), 0);
        else if (weightMotion) load.position.copy(weightMotion.position(index));
      }
    }

    function seatCylinder(bathId, release = false, transport = false) {
      const seat = thermalSeats[bathId] ?? thermalSeats.room;
      if (!isBath || !rig || carried) return;
      if (!release) {
        settlingCylinder = undefined;
        rig.position.set(seat.x, seat.y, 0);
        return;
      }
      const startY = transport ? Math.max(.84, rig.position.y) : rig.position.y;
      const drop = Math.max(0, startY - seat.y);
      settlingCylinder = {
        bathId, touched: false, start: rig.position.clone(), dest: new THREE.Vector3(seat.x, seat.y, 0),
        at: performance.now(), duration: Math.sqrt(2 * drop / sceneGravity), startY,
        liftTime: transport ? .26 : 0,
        travelTime: transport ? Math.abs(seat.x - rig.position.x) / 5 : 0,
      };
    }

    function lowerCylinder(now) {
      const landing = settlingCylinder;
      let seconds = Math.max(0, (now - landing.at) / 1000);
      if (seconds < landing.liftTime) {
        rig.position.y = landing.start.y + (landing.startY - landing.start.y) * seconds / landing.liftTime;
        return;
      }
      seconds -= landing.liftTime;
      if (seconds < landing.travelTime) {
        rig.position.x = landing.start.x + (landing.dest.x - landing.start.x) * seconds / landing.travelTime;
        rig.position.y = landing.startY;
        return;
      }
      seconds -= landing.travelTime;
      const fraction = Math.min(seconds / (landing.duration || .001), 1);
      rig.position.x = landing.travelTime ? landing.dest.x : THREE.MathUtils.lerp(landing.start.x, landing.dest.x, fraction);
      rig.position.y = Math.max(landing.dest.y, landing.startY - sceneGravity * seconds ** 2 / 2);
      if (!landing.touched && fraction === 1) {
        landing.touched = true;
        if (!landing.reverted) interactions.current.onBathDrop?.(landing.bathId);
        interactions.current.onCylinderHold?.(false);
      }
      if (fraction === 1) settlingCylinder = undefined;
    }

    function aimAt(x, y) {
      const rect = surface.getBoundingClientRect();
      pointer.set(2 * (x - rect.left) / rect.width - 1, 1 - 2 * (y - rect.top) / rect.height);
      raycaster.setFromCamera(pointer, camera);
    }

    function screenPoint(point) {
      const { width, height } = surface.getBoundingClientRect();
      projection.copy(point).project(camera);
      return { x: width * (projection.x + 1) / 2, y: height * (1 - projection.y) / 2 };
    }

    function targetPoint(index, attached) {
      return attached ? parkingPosition(index)
        : { x: station ? rig.position.x : 0, y: loadHeight(stackedIds.length), z: 0 };
    }

    function nearTarget(x, y, target, width) {
      const rect = surface.getBoundingClientRect();
      const point = screenPoint(target);
      return Math.abs(x - rect.left - point.x) <= width && Math.abs(y - rect.top - point.y) <= 45;
    }

    function clearWeightDrag() {
      grabbed = undefined;
      if (bench) bench.landing.visible = false;
      delete surface.dataset.dragging;
      delete surface.dataset.weightTarget;
    }

    function recordLoosePosition(index, position, released = false) {
      if (!interactions.current.onLooseWeightPlace) return;
      const previous = savedLoose.get(index);
      const epsilon = .007;
      if (!released && previous && Math.hypot(position.x - previous.x, position.y - previous.y, position.z - previous.z) < epsilon) return;
      const point = { x: position.x, y: position.y, z: position.z };
      savedLoose.set(index, point);
      interactions.current.onLooseWeightPlace(index, point);
    }

    function recordSettledLayout() {
      for (const index of pressureWeightIds) {
        if (!stackedIds.includes(index) && grabbed?.index !== index && falling?.index !== index) {
          recordLoosePosition(index, weightMotion.position(index));
        }
      }
    }

    function dropLooseWeight(index, position) {
      weightMotion.drop(index, position, reduceMotion.matches);
      // Save the release point now so a remounted scene can finish a drop in flight.
      recordLoosePosition(index, weightMotion.position(index), true);
      if (!weightMotion.moving()) recordSettledLayout();
    }

    function parkWeight(index, animateDrop) {
      const open = [index, (index + 1) % loads.length, (index + 2) % loads.length]
        .map(parkingPosition)
        .find((position) => loads.every((_, id) => {
          if (id === index || stackedIds.includes(id) || id === grabbed?.index) return true;
          const other = weightMotion.position(id);
          return Math.hypot(other.x - position.x, other.z - position.z) >= .36;
        }));
      const location = open ?? parkingPosition(index);
      if (animateDrop) location.y += .14;
      dropLooseWeight(index, location);
    }

    function applyStack(next) {
      const { stack, added, removed } = reconcileWeightStack(stackedIds, next.weights, grabbed?.index, next.loadedWeightIds);
      stackedIds = stack;
      for (const index of added) {
        if (grabbed?.index === index) clearWeightDrag();
        weightMotion.hold(index);
      }
      for (const index of removed) {
        if (grabbed?.index === index) grabbed.returnToTray = true;
        else parkWeight(index, true);
      }
      surface.dataset.stackedWeights = stackedIds.join(',');
    }

    function startWeight(x, y) {
      if (!isPressure || !weightMotion || falling || station?.busy || !interactions.current.onWeightDrop) return false;
      aimAt(x, y);
      const hit = raycaster.intersectObjects(loads, true)[0];
      let hitPart = hit?.object;
      while (hitPart && !loads.includes(hitPart)) hitPart = hitPart.parent;
      let index = loads.indexOf(hitPart);
      if (index < 0) {
        const rect = surface.getBoundingClientRect();
        let nearest = 17;
        for (const [id, load] of loads.entries()) {
          const point = screenPoint(load.position);
          const distance = Math.hypot(x - rect.left - point.x, y - rect.top - point.y);
          if (distance < nearest) { index = id; nearest = distance; }
        }
      }
      if (index < 0) return false;
      // A weight below another is still supported by the stack.
      if (stackedIds.includes(index) && index !== stackedIds.at(-1)) return false;
      const position = loads[index].position.clone();
      plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), position);
      if (!raycaster.ray.intersectPlane(plane, intersection)) return false;
      grabbed = { index, position, fromStack: stackedIds.includes(index), offset: position.clone().sub(intersection), startX: x, startY: y };
      weightMotion.hold(index);
      surface.dataset.dragging = 'weight';
      interactions.current.onManipulationHint?.('');
      refreshWeightTarget(x, y);
      publishInteraction();
      schedule();
      return true;
    }

    function refreshWeightTarget(x, y) {
      const attached = grabbed.fromStack;
      const target = targetPoint(grabbed.index, attached);
      const point = screenPoint(target);
      surface.style.setProperty('--weight-target-x', `${point.x}px`);
      surface.style.setProperty('--weight-target-y', `${point.y}px`);
      const fits = attached ? nearTarget(x, y, target, 35) : abovePiston(x, y);
      surface.dataset.weightTarget = fits ? 'inside' : 'outside';
      return fits;
    }

    function abovePiston(x, y) {
      const target = targetPoint(0, false);
      const point = screenPoint(target);
      const rect = surface.getBoundingClientRect();
      const dx = x - rect.left - point.x;
      const dy = y - rect.top - point.y;
      const edge = screenPoint({ ...target, x: target.x + .23 });
      // The pupil can release above the tray. Only contact transmits the load.
      const radius = Math.max(14, Math.abs(edge.x - point.x));
      return Math.abs(dx) <= radius && dy <= radius && y >= rect.top;
    }

    function moveWeight(x, y) {
      if (!grabbed) return;
      const { index, startX, startY } = grabbed;
      if (stackedIds.includes(index) && Math.hypot(x - startX, y - startY) >= 5) {
        stackedIds = stackedIds.filter((id) => id !== index);
        surface.dataset.stackedWeights = stackedIds.join(',');
        interactions.current.onWeightDrop?.(-1, index);
      }
      aimAt(x, y);
      if (raycaster.ray.intersectPlane(plane, intersection)) {
        const free = intersection.add(grabbed.offset);
        const overPiston = abovePiston(x, y);
        const onDesk = !overPiston && raycaster.ray.intersectPlane(benchPlane, benchIntersection) && onPressureBench(benchIntersection, layout);
        const spot = onDesk
          ? { x: benchIntersection.x, y: Math.max(free.y, pressureBench.top + .16), z: benchIntersection.z }
          : free;
        if (overPiston) {
          const trayPoint = new THREE.Vector3(station ? rig.position.x : 0, loadHeight(stackedIds.length), 0);
          plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), trayPoint);
          if (raycaster.ray.intersectPlane(plane, intersection)) {
            grabbed.position.set(trayPoint.x, THREE.MathUtils.clamp(intersection.y, trayPoint.y, Math.max(2.2,trayPoint.y)),0);
          }
        } else grabbed.position.copy(limitWeightPosition(spot, layout));
      }
      const overGuide = refreshWeightTarget(x, y);
      bench.landing.position.set(grabbed.position.x, pressureBench.top + .003, grabbed.position.z);
      bench.landing.visible = !overGuide && Math.hypot(grabbed.position.x - (station ? rig.position.x : 0), grabbed.position.z) > .88;
      schedule();
    }

    function finishWeight(x, y, cancelled) {
      if (!grabbed) return;
      const { index, startX, startY, fromStack } = grabbed;
      if (cancelled || Math.hypot(x - startX, y - startY) < 5) {
        clearWeightDrag();
        if (!stackedIds.includes(index)) {
          if (fromStack) beginLanding(index, loadHeight(stackedIds.length));
          else weightMotion.resume(index);
        }
        schedule();
        return;
      }
      moveWeight(x, y);
      const overPiston = abovePiston(x, y);
      const overParking = fromStack && nearTarget(x, y, parkingPosition(index), 35);
      const position = grabbed.position.clone();
      clearWeightDrag();
      if (overPiston) beginLanding(index, position.y);
      else if (overParking) parkWeight(index, true);
      else dropLooseWeight(index, position);
      schedule();
    }

    function beginLanding(index, y) {
      falling = { index, y: Math.max(y, loadHeight(stackedIds.length)), velocity: 0 };
    }

    function advanceLanding() {
      const clearance = Math.max(0, falling.y - loadHeight(stackedIds.length));
      const distance = falling.velocity * timestep + .5 * sceneGravity * timestep ** 2;
      if (distance < clearance) {
        falling.y -= distance;
        falling.velocity += sceneGravity * timestep;
        return;
      }
      const impactSpeed = Math.sqrt(falling.velocity ** 2 + 2 * sceneGravity * clearance) * metresPerSceneUnit;
      const { index } = falling;
      falling = undefined;
      stackedIds.push(index);
      surface.dataset.stackedWeights = stackedIds.join(',');
      interactions.current.onWeightDrop?.(1, index, undefined, impactSpeed);
    }

    function nearbySeat(x, y) {
      const rect = surface.getBoundingClientRect();
      if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return null;
      return Object.keys(thermalSeats).find(id => Math.abs(rig.position.x - thermalSeats[id].x) < .87) ?? null;
    }

    function startCylinder(x, y) {
      if (!isBath || !rig || !glass || !interactions.current.onBathDrop) return false;
      aimAt(x, y);
      const partHit = raycaster.intersectObjects([glass, chamber, piston], true).length;
      const center = screenPoint(rig.position);
      const rect = surface.getBoundingClientRect();
      const touchDistance = Math.hypot(x - rect.left - center.x, y - rect.top - center.y);
      if (!partHit && touchDistance > 22) return false;
      plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 0, 1), rig.position);
      if (!raycaster.ray.intersectPlane(plane, intersection)) return false;
      carried = { offset: rig.position.clone().sub(intersection) };
      settlingCylinder = undefined;
      surface.dataset.dragging = 'cylinder';
      interactions.current.onManipulationHint?.('');
      interactions.current.onCylinderHold?.(true);
      moveCylinder(x, y);
      schedule();
      return true;
    }

    function moveCylinder(x, y) {
      if (!carried) return;
      aimAt(x, y);
      if (raycaster.ray.intersectPlane(plane, intersection)) {
        const next = intersection.add(carried.offset);
        const rim = .67;
        const inside = Object.keys(thermalSeats).find(id => Math.abs(rig.position.x - thermalSeats[id].x) <= .20);
        if (inside && rig.position.y < rim && next.y < rim) {
          // A seated cylinder must clear the rim before it can move sideways.
          next.x = THREE.MathUtils.clamp(next.x, thermalSeats[inside].x-.19, thermalSeats[inside].x+.19);
        }
        const lowSeat = Object.values(thermalSeats).find(seat => Math.abs(next.x - seat.x) <= .20);
        rig.position.set(THREE.MathUtils.clamp(next.x, -3.6, 3.6), THREE.MathUtils.clamp(next.y, lowSeat?.y ?? rim, 1.65), 0);
      }
      thermalBench?.highlight(nearbySeat(x, y));
      schedule();
    }

    function finishCylinder(x, y, cancelled) {
      if (!carried) return;
      if (!cancelled) moveCylinder(x, y);
      const destination = cancelled ? null : nearbySeat(x, y);
      carried = undefined;
      delete surface.dataset.dragging;
      thermalBench?.highlight(null);
      const fallback = destination ?? inputs.current.bath;
      seatCylinder(fallback, true, Math.abs(rig.position.x - thermalSeats[fallback].x) > .20);
      if (settlingCylinder) settlingCylinder.reverted = !destination || destination === inputs.current.bath;
      if (!destination && !cancelled) interactions.current.onManipulationHint?.('실린더의 바닥을 욕조 입구나 실내 받침대 위에 맞춰 놓아 보세요.');
      schedule();
    }

    function animate(now) {
      frame = 0;
      const weightsWereMoving = weightMotion?.moving();
      if (active || weightsWereMoving || falling) {
        lag += previousTime ? elapsedSeconds(now, previousTime) : timestep;
        previousTime = now;
        while (lag >= timestep && (active || weightMotion?.moving() || falling)) {
          lag -= timestep;
          if (active) {
            active = simulation.advance();
            if (!active) publishStable(true);
          }
          if (weightMotion?.moving()) weightMotion.step();
          if (falling) advanceLanding();
        }
      }
      if (weightsWereMoving && !weightMotion.moving()) recordSettledLayout();
      if (settlingCylinder) lowerCylinder(now);
      station?.paint(now);
      paint();
      draw();
      publishInteraction();
      if (active || falling || settlingCylinder || weightMotion?.moving()) schedule();
      else { lag = 0; previousTime = 0; }
    }

    function schedule() {
      if (!disposed && !frame) frame = requestAnimationFrame(animate);
    }

    function update(next) {
      state.explicitAngle = next.angle;
      if (weightMotion) applyStack(next);
      if (simulation) {
        const condition = pistonSetting(next);
        if (condition.kelvinRatio !== current.kelvinRatio || condition.weights !== current.weights) {
          current = condition;
          appliedInputs = next;
          simulation.update(current);
          active = !reduceMotion.matches;
          if (!active) simulation.settle();
          publishStable(!active);
        }
      }
      schedule();
    }

    function operate(key) {
      if (!rig || carried || grabbed || falling || settlingCylinder || station?.busy) return;
      const id = Number(key) - 1;
      if (isPressure && weightMotion) {
        if (stackedIds.includes(id)) {
          if (stackedIds.at(-1) !== id) { interactions.current.onManipulationHint?.('맨 위의 추부터 내려 주세요.'); return; }
          stackedIds.pop();
          interactions.current.onWeightDrop?.(-1, id);
          parkWeight(id, true);
        } else {
          weightMotion.hold(id);
          beginLanding(id, loadHeight(stackedIds.length) + .24);
        }
        surface.dataset.stackedWeights = stackedIds.join(',');
        publishInteraction();
      } else if (isBath) {
        const destination = ['cold', 'room', 'warm'][id];
        if (destination === inputs.current.bath) return;
        interactions.current.onCylinderHold?.(true);
        seatCylinder(destination, true, true);
      }
      schedule();
    }
    world.current = { state, update, schedule, startWeight, moveWeight, finishWeight, startCylinder, moveCylinder, finishCylinder, operate, station,
      startHardware(x,y) { return !falling && !grabbed && station?.start(x,y); } };
    function resize() {
      const width = Math.max(surface.clientWidth, 1);
      const height = Math.max(surface.clientHeight, 1);
      renderer.setSize(width, height, false);
      aspect = width / height;
      schedule();
    }
    // A faucet gesture belongs to the physical lever, even with the cylinder nearby.
    const faucetPosition = new THREE.Vector3();
    let faucetTouch = null;
    function pressFaucet(event) {
      if (event.button !== 0 || !thermalBench || carried || !bathTools.current) return;
      const rect = surface.getBoundingClientRect();
      aimAt(event.clientX, event.clientY);
      const taps = [...thermalBench.dispensers];
      let selected = taps.find(([, { tap }]) => raycaster.intersectObject(tap, true).length);
      if (!selected) {
        selected = taps.find(([, { tap }]) => {
          const point = screenPoint(tap.localToWorld(faucetPosition.set(0, .20, .12)));
          return Math.hypot(event.clientX - rect.left - point.x, event.clientY - rect.top - point.y) < 13;
        });
      }
      if (!selected) return;
      event.stopPropagation();
      event.preventDefault();
      surface.focus({ preventScroll: true });
      if (event.pointerType !== 'touch') { bathTools.current.tap(selected[0]); return; }
      // A second finger may turn this touch into a zoom, so commit only a tap.
      faucetTouch = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, id: selected[0] };
      renderer.domElement.setPointerCapture(event.pointerId);
    }
    function moveFaucetTouch(event) {
      if (faucetTouch?.pointerId !== event.pointerId) return;
      const { x, y } = faucetTouch;
      if (Math.hypot(event.clientX - x, event.clientY - y) >= 12) faucetTouch.moved = true;
    }
    function endFaucetTouch(event) {
      if (faucetTouch?.pointerId !== event.pointerId) return;
      const { x, y, id, moved } = faucetTouch;
      faucetTouch = null;
      event.stopPropagation();
      if (event.type === 'pointerup' && !moved && Math.hypot(event.clientX - x, event.clientY - y) < 12) {
        bathTools.current?.tap(id);
      }
    }
    function keyFaucet(event) {
      if (!bathTools.current || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
      const key = event.key.toLowerCase();
      if (key !== 'q' && key !== 'e') return;
      event.preventDefault();
      bathTools.current.tap(key === 'q' ? 'cold' : 'warm');
    }
    if (isBath) {
      renderer.domElement.addEventListener('pointerdown', pressFaucet);
      renderer.domElement.addEventListener('pointermove', moveFaucetTouch);
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) renderer.domElement.addEventListener(type, endFaucetTouch);
      surface.addEventListener('keydown', keyFaucet);
    }
    const detachZoom = attachProjectionZoom(renderer.domElement, camera, schedule);
    const stopFocus = pilot && bindInstrumentFocus(renderer.domElement, camera, index => {
      if (!rig || !piston) return null;
      if (index === 0) return [rig.position.x-.33, rig.position.y + piston.position.y, .46];
      if (isBath) return [index === 1 ? -3.35 : 3.35,.02,0,2.05];
      return index === 1 ? [1.37,-1.01,.15] : [0,piston.position.y+.32,0,1.77];
    }, () => {
      state.heading = isPressure ? .24 : .44;
      state.elevation = isPressure ? .29 : .21;
      schedule();
    });
    function cancelDrag(event) {
      if (!drag.current || (event.type === 'keydown' && event.key !== 'Escape')) return;
      if (event.key === 'Escape') event.preventDefault();
      const id = drag.current.id;
      endPointer({pointerId:id}, true);
      if (surface.hasPointerCapture(id)) surface.releasePointerCapture(id);
    }
    if (pilot) {
      window.addEventListener('blur',cancelDrag);
      surface.addEventListener('keydown',cancelDrag);
    }
    const watcher = new ResizeObserver(resize);
    watcher.observe(surface);
    const onLost = (event) => { event.preventDefault(); interactions.current.onError?.(true); };
    renderer.domElement.addEventListener('webglcontextlost', onLost);
    resize();

    const modelLoad = new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/gas-rig.glb?v=2`).then(({ scene: model }) => {
      if (disposed) disposeRig(model);
      else rig = model;
    });
    Promise.all([modelLoad, (isPressure || !externalPiston) && initializePhysics()]).then(() => {
      if (disposed) return;
      chamber = rig.getObjectByName('GasChamber');
      piston = rig.getObjectByName('Piston');
      loads = [1, 2, 3].map((index) => rig.getObjectByName(`Weight${index}`));
      glass = rig.getObjectByName('GlassShell');
      const bathModel = rig.getObjectByName('ThermalBath');
      const bathWater = rig.getObjectByName('BathWater');
      const weightTray = rig.getObjectByName('PressureTray');
      if (!chamber || !piston || !glass || loads.some((load) => !load)) throw new Error('Incomplete gas rig');
      if ((isBath && (!bathModel || !bathWater)) || (isPressure && !weightTray)) throw new Error('Missing experiment accessories');
      if (bathModel) bathModel.visible = false;
      if (isBath) {
        thermalBench = addThermalBench(scene, bathModel);
        seatCylinder(inputs.current.bath);
      }
      if (weightTray) weightTray.visible = isPressure;
      chamber.material.depthWrite = false;
      glass.material.depthWrite = false;
      glass.renderOrder = 4;
      appliedInputs = inputs.current;
      if (!externalPiston) {
        current = pistonSetting(appliedInputs);
        simulation = createPiston(current);
      }
      if (isPressure) {
        stackedIds = reconcileWeightStack([], appliedInputs.weights, null, appliedInputs.loadedWeightIds).stack;
        const positions = appliedInputs.looseWeightPositions;
        weightMotion = createPressureWeights(stackedIds, positions, 0, station ? cylinderSeats.plate : null);
        for (const index of pressureWeightIds) {
          savedLoose.set(index, restoreWeightPosition(positions?.[index], layout) ?? parkingPosition(index));
        }
        surface.dataset.stackedWeights = stackedIds.join(',');
        loads.forEach((load, index) => load.traverse((node) => {
          if (!node.isMesh || !/^Load[_ ]identification[_ ]cap/.test(node.name)) return;
          node.material = node.material.clone();
          node.material.color.set(weightCaps[index]);
        }));
      }
      if (pilot) {
        dressCylinder(rig, piston, loads, chamberFloor, chamberSpan);
        glass.material.roughness = .2;
        glass.material.opacity = .18;
        chamber.material.opacity = .27;
        rig.name = 'SealedCylinder';
      }
      scene.add(rig);
      if (station) {
        // The rack and loose weights stay in the world when the glass vessel is lifted.
        for (const part of [...loads,weightTray].filter(Boolean)) scene.attach(part);
        station.bind(rig,glass);
      }
      publishStable(true);
      schedule();
    }).catch(() => { if (!disposed) interactions.current.onError?.(true); });

    return () => {
      disposed = true;
      if (pilot) {
        stopFocus();
        removeLight();
        surface.removeEventListener('keydown',cancelDrag);
        window.removeEventListener('blur',cancelDrag);
      }
      detachZoom();
      if (frame) cancelAnimationFrame(frame);
      watcher.disconnect();
      renderer.domElement.removeEventListener('pointerdown', pressFaucet);
      renderer.domElement.removeEventListener('pointermove', moveFaucetTouch);
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) renderer.domElement.removeEventListener(type, endFaucetTouch);
      surface.removeEventListener('keydown', keyFaucet);
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      simulation?.free();
      weightMotion?.free();
      thermalBench?.textures.forEach(texture => texture.dispose());
      disposeRig(thermalBench?.root);
      disposeRig(rig);
      disposeRig(bench?.plate);
      disposeRig(bench?.landing);
      if (station) {
        station.textures.forEach(texture => texture.dispose());
        disposeRig(station.root);
        for (const part of [...(loads ?? []), scene.getObjectByName('PressureTray')]) disposeRig(part);
        apparatusRef.current?.hold(false);
      }
      if (interactionBusy) interactions.current.onInteractionChange?.(false);
      if (carried || (settlingCylinder && !settlingCylinder.touched)) interactions.current.onCylinderHold?.(false);
      renderer.dispose();
      renderer.domElement.remove();
      world.current = null;
    };
  }, [variant, externalPiston, hasHeater]);

  useEffect(() => { world.current?.schedule(); }, [bathApparatus?.bowls]);

  useEffect(() => {
    inputs.current = { volume, liveVolume, weights, temp, heaterOn, plateTemperature, angle, bath, loadedWeightIds, looseWeightPositions };
    world.current?.update(inputs.current);
  }, [volume, liveVolume, weights, temp, heaterOn, plateTemperature, angle, bath, loadedWeightIds, looseWeightPositions]);

  useEffect(() => { world.current?.schedule(); }, [heaterApparatus]);

  // On touchscreens the browser may retarget a contact several pixels
  // outside a button. Pass those gestures on to the underlying cylinder.
  function onTapHead(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    return Math.abs(event.clientX-rect.left-rect.width/2) <= 12 &&
      Math.abs(event.clientY-rect.top-rect.height/2) <= 12;
  }

  function endPointer(event, cancelled) {
    const active = drag.current;
    if (active?.id !== event.pointerId) return;
    drag.current = null;
    if (active.item === 'hardware') { world.current?.station.finish(event.clientX,event.clientY,cancelled); return; }
    const method = active.item === 'weight' ? 'finishWeight' : 'finishCylinder';
    if (active.item) world.current?.[method](event.clientX, event.clientY, cancelled);
  }

  return <div className={`gas-scene ${variant === 'pressure' ? 'pilot-pressure-scene' : variant === 'temperature' ? 'pilot-temperature-scene' : ''}`}
    role={variant === 'classic' && !hasHeater ? 'img' : 'group'} tabIndex={variant === 'classic' && !hasHeater ? undefined : 0}
    aria-keyshortcuts={variant === 'classic' ? undefined : variant === 'temperature' ? '1 2 3 Q E' : '1 2 3'}
    onKeyDown={(event) => {
      if (drag.current || variant === 'classic' || event.repeat || event.ctrlKey || event.metaKey || event.altKey || !['1', '2', '3'].includes(event.key)) return;
      event.preventDefault();
      world.current?.operate(event.key);
    }}
    aria-label={hasHeater ? '공기 실린더, 전기 가열기, 전원 플러그와 실험대' : variant === 'pressure' ? '회전하는 공기 실린더와 옮길 수 있는 추 세 개'
      : variant === 'temperature' ? '찬물 욕조, 실내 받침대, 따뜻한 물 욕조와 옮길 수 있는 3D 실린더'
        : '회전할 수 있는 3D 공기 실린더'} ref={host}
    onPointerDown={(event) => {
      if (event.button !== 0 || drag.current) return;
      if (!hasHeater && variant !== 'classic') event.currentTarget.focus({preventScroll:true});
      event.currentTarget.setPointerCapture(event.pointerId);
      const item = world.current?.startWeight(event.clientX, event.clientY) ? 'weight'
        : world.current?.startHardware(event.clientX,event.clientY) ? 'hardware'
          : world.current?.startCylinder(event.clientX, event.clientY) ? 'cylinder' : null;
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, item };
    }}
    onPointerMove={(event) => {
      if (drag.current?.id !== event.pointerId || !world.current) return;
      const { x, y, item } = drag.current;
      if (item === 'hardware') { world.current.station.move(event.clientX,event.clientY); return; }
      const { state, schedule, moveWeight, moveCylinder } = world.current;
      if (item) { (item === 'weight' ? moveWeight : moveCylinder)(event.clientX, event.clientY); return; }
      state.heading -= (event.clientX - x) * 0.013;
      state.elevation = Math.max(0, Math.min(0.65, state.elevation + (event.clientY - y) * 0.008));
      drag.current = { ...drag.current, x: event.clientX, y: event.clientY };
      schedule();
    }}
    onPointerUp={(event) => endPointer(event, false)}
    onPointerCancel={(event) => endPointer(event, true)}
    onLostPointerCapture={(event) => endPointer(event, true)}>
    {variant === 'pressure' && <span className="gas-weight-guide" aria-hidden="true" />}
    {bathApparatus && ['cold','warm'].map(id =>
      <button type="button" key={id} className="bath-tap-target" data-bath-tap={id}
        aria-label={(id === 'cold' ? '찬물' : '온수') + ' 보온 물통 꼭지'} aria-pressed={bathApparatus.bowls[id].open}
        onPointerDown={e => { if (onTapHead(e)) e.stopPropagation(); }}
        onClick={e => { if (!e.detail || onTapHead(e)) bathApparatus.tap(id); }} />)}
    {hasHeater && <>{[['vessel','실린더 들어 옮기기'],['plug','전원 플러그'],['rocker','가열기 전원 스위치'],['dial','가열기 출력 손잡이']].map(([id,name]) =>
      <button key={id} type="button" className="gas-hardware-target" data-apparatus-part={id}
        style={{left:`var(--part-${id}-x)`,top:`var(--part-${id}-y)`}} aria-label={name}
        role={id === 'dial' ? 'slider' : undefined} aria-valuemin={id === 'dial' ? 0 : undefined} aria-valuemax={id === 'dial' ? 100 : undefined}
        aria-valuenow={id === 'dial' ? heaterApparatus.power : undefined} aria-valuetext={id === 'dial' ? heaterApparatus.power+'%' : undefined}
        aria-pressed={id === 'rocker' ? heaterApparatus.heaterOn : id === 'plug' ? heaterApparatus.plugged : undefined}
        onClick={event=>{if(event.detail === 0 && id!=='dial') world.current?.station.key(id);}}
        onKeyDown={event=>{
          if(id==='dial' && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){
            event.preventDefault(); event.stopPropagation();
            world.current?.station.key(id,['ArrowUp','ArrowRight'].includes(event.key)?1:-1);
          }
        }} />)}</>}
  </div>;
}
