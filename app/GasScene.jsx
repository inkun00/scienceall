import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { chamberFloor, createPiston, initializePhysics, pistonSetting, pistonTimestep as timestep } from './physics/piston3d.js';
import { createPressureWeights, limitWeightPosition, onPressureBench, parkingPosition, pressureBench, pressureWeightIds, reconcileWeightStack, restoreWeightPosition } from './physics/pressure-weights.js';
import { addThermalBench, thermalSeats } from './labs/thermal-bench.js';

const weightCaps = ['#f6aa38', '#52c9c1', '#b394ed'];

function addPressureBench(scene) {
  const { left, right, back, front, top } = pressureBench;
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
  volume, weights, temp, angle = 0, onError, onStable,
  variant = 'classic', bath = 'room', loadedWeightIds, looseWeightPositions, onWeightDrop, onLooseWeightPlace, onBathDrop, onCylinderHold, onManipulationHint,
}) {
  const host = useRef(null);
  const world = useRef(null);
  const drag = useRef(null);
  const inputs = useRef({ volume, weights, temp, angle, bath, loadedWeightIds, looseWeightPositions });
  const interactions = useRef({ onError, onStable, onWeightDrop, onLooseWeightPlace, onBathDrop, onCylinderHold, onManipulationHint });
  useEffect(() => {
    interactions.current = { onError, onStable, onWeightDrop, onLooseWeightPlace, onBathDrop, onCylinderHold, onManipulationHint };
  }, [onError, onStable, onWeightDrop, onLooseWeightPlace, onBathDrop, onCylinderHold, onManipulationHint]);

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
    const camera = isBath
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
    const bench = isPressure ? addPressureBench(scene) : null;
    let rig;
    let piston;
    let chamber;
    let loads;
    let glass;
    let thermalBench;
    let settlingCylinder;
    let grabbed;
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
      if (isPressure || isBath) interactions.current.onStable?.(stable, appliedInputs);
      else interactions.current.onStable?.(stable);
    }

    function draw() {
      const heading = state.heading + state.explicitAngle;
      if (isBath) {
        const azimuth = THREE.MathUtils.clamp(heading - .44, -.24, .24);
        camera.position.set(8 * Math.sin(azimuth), 3.5 + state.elevation, 8 * Math.cos(azimuth));
        camera.lookAt(0, .05, 0);
      } else {
        const radius = isPressure ? 6.7 : 5.8;
        camera.position.set(radius * Math.sin(heading), radius * Math.sin(state.elevation), radius * Math.cos(heading));
        camera.lookAt(isPressure ? 0.37 : 0, isPressure ? 0.07 : 0.14, 0);
      }
      renderer.render(scene, camera);
    }

    function paint() {
      if (!simulation) return;
      const top = simulation.position();
      const fill = top - chamberFloor;
      chamber.scale.y = fill;
      chamber.position.y = chamberFloor + fill / 2;
      piston.position.y = top;
      for (const [index, load] of loads.entries()) {
        const slot = isPressure ? stackedIds.indexOf(index) : index < current.weights ? index : -1;
        load.visible = isPressure || slot >= 0;
        if (grabbed?.index === index) load.position.copy(grabbed.position);
        else if (slot >= 0) load.position.set(0, top + 0.61 + slot * 0.115, 0);
        else if (weightMotion) load.position.copy(weightMotion.position(index));
      }
    }

    function seatCylinder(bathId, ease = false) {
      const seat = thermalSeats[bathId] ?? thermalSeats.room;
      if (!isBath || !rig || carried) return;
      if (!ease || reduceMotion.matches) {
        settlingCylinder = undefined;
        rig.position.set(seat.x, seat.y, 0);
        return;
      }
      settlingCylinder = {
        start: rig.position.clone(), dest: new THREE.Vector3(seat.x, seat.y, 0), at: performance.now(),
      };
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
        : { x: 0, y: simulation.position() + .58 + stackedIds.length * .115, z: 0 };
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
        if (!stackedIds.includes(index) && grabbed?.index !== index) {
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
      if (!isPressure || !loads || !simulation || !interactions.current.onWeightDrop) return false;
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
      const position = loads[index].position.clone();
      plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), position);
      if (!raycaster.ray.intersectPlane(plane, intersection)) return false;
      grabbed = { index, position, offset: position.clone().sub(intersection), startX: x, startY: y };
      weightMotion.hold(index);
      surface.dataset.dragging = 'weight';
      interactions.current.onManipulationHint?.('');
      refreshWeightTarget(x, y);
      schedule();
      return true;
    }

    function refreshWeightTarget(x, y) {
      const attached = stackedIds.includes(grabbed.index);
      const target = targetPoint(grabbed.index, attached);
      const point = screenPoint(target);
      surface.style.setProperty('--weight-target-x', `${point.x}px`);
      surface.style.setProperty('--weight-target-y', `${point.y}px`);
      const fits = nearTarget(x, y, target, attached ? 35 : 33);
      surface.dataset.weightTarget = fits ? 'inside' : 'outside';
      return fits;
    }

    function moveWeight(x, y) {
      if (!grabbed) return;
      aimAt(x, y);
      if (raycaster.ray.intersectPlane(plane, intersection)) {
        const free = intersection.add(grabbed.offset);
        const onDesk = raycaster.ray.intersectPlane(benchPlane, benchIntersection) && onPressureBench(benchIntersection);
        const spot = onDesk
          ? { x: benchIntersection.x, y: Math.max(free.y, pressureBench.top + .16), z: benchIntersection.z }
          : free;
        grabbed.position.copy(limitWeightPosition(spot));
      }
      const overGuide = refreshWeightTarget(x, y);
      bench.landing.position.set(grabbed.position.x, pressureBench.top + .003, grabbed.position.z);
      bench.landing.visible = !overGuide && Math.hypot(grabbed.position.x, grabbed.position.z) > .88;
      schedule();
    }

    function finishWeight(x, y, cancelled) {
      if (!grabbed) return;
      const { index, startX, startY, returnToTray } = grabbed;
      const attached = stackedIds.includes(index);
      if (cancelled || Math.hypot(x - startX, y - startY) < 5) {
        clearWeightDrag();
        if (!attached) {
          if (returnToTray) parkWeight(index, false);
          else weightMotion.resume(index);
        }
        schedule();
        return;
      }
      moveWeight(x, y);
      const fits = refreshWeightTarget(x, y);
      const position = grabbed.position.clone();
      clearWeightDrag();
      if (!attached && fits) {
        stackedIds.push(index);
        surface.dataset.stackedWeights = stackedIds.join(',');
        interactions.current.onWeightDrop?.(1, index);
      } else if (attached && !fits && nearTarget(x, y, {
        x: 0, y: simulation.position() + .61 + stackedIds.indexOf(index) * .115, z: 0,
      }, 27)) {
        // Releasing over the same stack returns the held weight to its original slot.
      } else {
        if (attached) {
          stackedIds = stackedIds.filter((id) => id !== index);
          surface.dataset.stackedWeights = stackedIds.join(',');
          interactions.current.onWeightDrop?.(-1, index);
        }
        if (attached && fits) parkWeight(index, true);
        else dropLooseWeight(index, position);
      }
      schedule();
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
        rig.position.copy(intersection).add(carried.offset);
        rig.position.x = THREE.MathUtils.clamp(rig.position.x, -3.8, 3.8);
        // Keep the carried base above the bath rims as it crosses the bench.
        rig.position.y = THREE.MathUtils.clamp(rig.position.y + .58, .66, 1.65);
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
      seatCylinder(destination ?? inputs.current.bath, true);
      if (destination) interactions.current.onBathDrop?.(destination);
      else if (!cancelled) interactions.current.onManipulationHint?.('실린더의 바닥을 욕조 입구나 실내 받침대 위에 맞춰 놓아 보세요.');
      interactions.current.onCylinderHold?.(false);
      schedule();
    }

    function animate(now) {
      frame = 0;
      const weightsWereMoving = weightMotion?.moving();
      if (active || weightsWereMoving) {
        lag = Math.min(4 * timestep, lag + (previousTime ? (now - previousTime) / 1000 : timestep));
        previousTime = now;
        while (lag >= timestep && (active || weightMotion?.moving())) {
          lag -= timestep;
          if (active) {
            active = simulation.advance();
            if (!active) publishStable(true);
          }
          if (weightMotion?.moving()) weightMotion.step();
        }
      }
      if (weightsWereMoving && !weightMotion.moving()) recordSettledLayout();
      if (settlingCylinder) {
        const time = Math.min((now - settlingCylinder.at) / 300, 1);
        rig.position.lerpVectors(settlingCylinder.start, settlingCylinder.dest, time ** 2);
        if (time === 1) settlingCylinder = undefined;
      }
      paint();
      draw();
      if (active || settlingCylinder || weightMotion?.moving()) schedule();
      else { lag = 0; previousTime = 0; }
    }

    function schedule() {
      if (!disposed && !frame) frame = requestAnimationFrame(animate);
    }

    function update(next) {
      state.explicitAngle = next.angle;
      if (simulation) {
        if (weightMotion) applyStack(next);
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

    world.current = { state, update, schedule, startWeight, moveWeight, finishWeight, startCylinder, moveCylinder, finishCylinder };
    function resize() {
      const width = Math.max(surface.clientWidth, 1);
      const height = Math.max(surface.clientHeight, 1);
      renderer.setSize(width, height, false);
      const aspect = width / height;
      if (isBath) {
        const visibleWidth = Math.max(9, 4.4 * aspect);
        camera.left = -visibleWidth / 2;
        camera.right = visibleWidth / 2;
        camera.top = visibleWidth / aspect / 2;
        camera.bottom = -camera.top;
      } else camera.aspect = aspect;
      camera.updateProjectionMatrix();
      schedule();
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
    Promise.all([modelLoad, initializePhysics()]).then(() => {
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
      current = pistonSetting(appliedInputs);
      simulation = createPiston(current);
      if (isPressure) {
        stackedIds = reconcileWeightStack([], current.weights, null, appliedInputs.loadedWeightIds).stack;
        const positions = appliedInputs.looseWeightPositions;
        weightMotion = createPressureWeights(stackedIds, positions);
        for (const index of pressureWeightIds) {
          savedLoose.set(index, restoreWeightPosition(positions?.[index]) ?? parkingPosition(index));
        }
        surface.dataset.stackedWeights = stackedIds.join(',');
        loads.forEach((load, index) => load.traverse((node) => {
          if (!node.isMesh || !/^Load[_ ]identification[_ ]cap/.test(node.name)) return;
          node.material = node.material.clone();
          node.material.color.set(weightCaps[index]);
        }));
      }
      scene.add(rig);
      publishStable(true);
      schedule();
    }).catch(() => { if (!disposed) interactions.current.onError?.(true); });

    return () => {
      disposed = true;
      if (frame) cancelAnimationFrame(frame);
      watcher.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      simulation?.free();
      weightMotion?.free();
      thermalBench?.textures.forEach(texture => texture.dispose());
      disposeRig(thermalBench?.root);
      disposeRig(rig);
      disposeRig(bench?.plate);
      disposeRig(bench?.landing);
      renderer.dispose();
      renderer.domElement.remove();
      world.current = null;
    };
  }, [variant]);

  useEffect(() => {
    inputs.current = { volume, weights, temp, angle, bath, loadedWeightIds, looseWeightPositions };
    world.current?.update(inputs.current);
  }, [volume, weights, temp, angle, bath, loadedWeightIds, looseWeightPositions]);

  function endPointer(event, cancelled) {
    const active = drag.current;
    if (active?.id !== event.pointerId) return;
    drag.current = null;
    const method = active.item === 'weight' ? 'finishWeight' : 'finishCylinder';
    if (active.item) world.current?.[method](event.clientX, event.clientY, cancelled);
  }

  return <div className={`gas-scene ${variant === 'pressure' ? 'pilot-pressure-scene' : variant === 'temperature' ? 'pilot-temperature-scene' : ''}`} role="img"
    aria-label={variant === 'pressure' ? '회전하는 공기 실린더와 옮길 수 있는 추 세 개'
      : variant === 'temperature' ? '찬물 욕조, 실내 받침대, 따뜻한 물 욕조와 옮길 수 있는 3D 실린더'
        : '회전할 수 있는 3D 공기 실린더'} ref={host}
    onPointerDown={(event) => {
      if (event.button !== 0 || drag.current) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      const item = world.current?.startWeight(event.clientX, event.clientY) ? 'weight'
        : world.current?.startCylinder(event.clientX, event.clientY) ? 'cylinder' : null;
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, item };
    }}
    onPointerMove={(event) => {
      if (drag.current?.id !== event.pointerId || !world.current) return;
      const { x, y, item } = drag.current;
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
  </div>;
}
