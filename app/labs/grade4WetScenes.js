import { detail as fluidDetail } from '../physics/fluidQuality.js';
import { follow, modelTools } from './grade4Model.js';
import { cubeMass, iceBinCapacity, streamPoint } from '../physics/mix-pouring.js';
import { makeImmersionProbe, makeProbeInstrument } from './immersion-probe-scene.js';
import { projectBenchPoint } from '../physics/bench-depth.js';
import { fixedProbeBeaker } from '../physics/immersion-probe.js';
import { waterVolume } from '../physics/water-density.js';
import { vesselLiquid } from './vessel-liquid.js';
import { makeKettleRange } from './kettle-boil-control.js';
import { bowlCapacity, bowlContents, insideRadius, cubesPerLayer, bowlDepth } from '../physics/mixing-bowl.js';
import { makePowerControls } from './power-appliance.js';
import { coldControls, warmControls, kettleControls, sampleTaps, kettleTaps } from './water-equipment.js';
import { riverBanks, riverBed, riverFloor, riverJugVolume, riverPourSeconds, riverSource, riverView, riverWater } from '../physics/river-sediment.js';

const navy = '#334f60';
const steel = '#a7bdc3';
const water = '#4ca7c1';
const ice = '#b6e6f0';

function hotplate(m, group, width, label, color) {
  group.rotation.y = -.12;
  m.slab(group, width, 12, 37, navy, 0, -1, 0);
  m.slab(group, width - 2, 2, 36, '#b1bfc5', 0, 5, 0);
  m.round(group, width * .34, width * .37, 3, color, 0, 7, 0);
  for (const x of [-1, 1]) m.slab(group, 6, 3, 13, '#4f6064', x * (width * .4), -8, -2);
  m.tag(group, label, 35, 7, -4, -1, 19);
  const led = m.oval(group, 2.4, 2.4, 1.2, '#778588', width * .36, -1, 19);
  return led;
}

function waterValve(m, spec, aspirator = false) {
  const dx = spec.tipX - spec.x, dy = spec.y - spec.tipY;
  const stand = m.stand(spec.x, spec.y, -4, 0);
  const height = (spec.y < 25 ? 171 : 154) - spec.y;
  m.slab(stand, 16, 4, 16, '#70838a', 0, -height);
  m.round(stand, 2.8, 3.3, height, steel, 0, -height / 2);
  m.rod(stand, [[0, -5, 0], [dx * .23, 2, 0], [dx * .65, 2, 1], [dx, dy + 5, 1], [dx, dy, 1]], 2, steel);
  m.round(stand, 3, 3.5, 4, navy, dx, dy);
  const lever = m.group(); m.add(stand, lever, 0, 0, 8);
  m.slab(lever, 19, 3.8, 5, spec.color);
  m.oval(lever, 3.4, 3.4, 2, navy);
  m.tag(stand, spec.label, 32, 9, 0, -14, 9);
  const stream = m.round(stand, aspirator ? 1.35 : 1.05, 1.25, 1, aspirator ? '#ced9db' : '#64bad1', dx, dy, 1);
  const beads = Array.from({length:aspirator ? 0 : fluidDetail(0,4,9)},
    () => m.oval(stand, .8, 1.1, .8, '#bcf3ff', dx, dy, 2));
  return (active, endY) => {
    lever.rotation.z = active ? -.4 : 0;
    stream.visible = active && endY > spec.tipY;
    stream.scale.y = Math.max(.01, endY - spec.tipY);
    stream.position.y = dy - stream.scale.y / 2;
    const time = performance.now() * .003;
    beads.forEach((bead,i) => {
      bead.visible = stream.visible;
      const t = (time+i/beads.length)%1;
      bead.position.y = dy - stream.scale.y*t*t;
    });
  };
}

function scaleDisplay(ctx, m) {
  const display = m.stand(198, 146, 32, 0);
  m.slab(display, 44, 14, 2, '#525d60');
  const canvas = document.createElement('canvas');
  canvas.width = 180; canvas.height = 52;
  const brush = canvas.getContext('2d');
  const texture = new ctx.THREE.CanvasTexture(canvas);
  texture.colorSpace = ctx.THREE.SRGBColorSpace;
  m.add(display, new ctx.THREE.Mesh(new ctx.THREE.PlaneGeometry(40, 11),
    new ctx.THREE.MeshBasicMaterial({ map: texture })), 0, 0, 1.3);
  const button = m.stand(238, 146, 32, 0);
  m.slab(button, 14, 11, 4, '#516f75');
  m.tag(button, '영점', 13, 8, 0, 0, 2.3);
  let shown;
  return grams => {
    if (grams === shown) return;
    shown = grams;
    brush.fillStyle = '#c0cab4';
    brush.fillRect(0, 0, canvas.width, canvas.height);
    brush.fillStyle = '#142e35';
    brush.font = 'bold 40px monospace';
    brush.textAlign = 'right';
    brush.fillText(grams + ' g', 170, 40);
    texture.needsUpdate = true;
  };
}

export function freezingScene(ctx) {
  const m = modelTools(ctx);
  const base = m.stand(200, 160, -15, .32);
  m.slab(base, 382, 7, 65, '#b4a186');
  const benchFront = m.stand(200, 178, 16, 0);
  m.slab(benchFront, 380, 26, 5, '#938975');
  const plates = ['냉각판', '저울', '온열판'].map((text, i) => {
    const g = m.stand(65 + i * 135, 143, 0, .18);
    return hotplate(m, g, 95, text, ['#80b8d2', steel, '#bc8b62'][i]);
  });
  const coldPanel = makePowerControls(ctx, coldControls), hotPanel = makePowerControls(ctx, warmControls);
  const display = scaleDisplay(ctx, m);
  const supply = waterValve(m, sampleTaps.fill), pump = waterValve(m, sampleTaps.draw, true);
  const beaker = m.stand(200, 91.5, 7, .14);
  m.glass(beaker, 27, 25, 78);
  m.rod(beaker, [[-26, 38, 0], [-29, 40, 0], [-32, 42, 1]], 1.2, steel);
  const { floor, depth, capacity, tipHeight } = fixedProbeBeaker;
  const fill = m.liquid(beaker, 24.5, depth, water, floor);
  const frozen = m.round(beaker, 24.5, 24.5, 1, ice);
  const mountHeight = 47;
  const fixedProbe = makeProbeInstrument(ctx, mountHeight - floor - tipHeight);
  m.add(beaker, fixedProbe.instrument, 14, mountHeight, 10);
  m.rod(beaker, [[14, 38, 10], [20, 41, 11], [25, 39, 11], [25, 35, 11]], 1, steel);
  const ticks = m.group(); beaker.add(ticks);
  for (let n = 1; n <= 6; n++) {
    m.slab(ticks, n % 2 ? 5 : 9, .7, .8, navy, -13, -38 + n * 10.2, 21.2);
  }
  return (state, positions) => {
    follow(ctx, beaker, positions, 'beaker', 200, 91.5);
    const { volume, iceVolume, showScale, cold, hot, onScale } = state;
    coldPanel(cold); hotPanel(hot);
    display(state.net);
    const waterSurface = 91.5 - floor - depth * volume / capacity;
    supply(state.valve === 'fill', waterSurface);
    pump(state.valve === 'draw', waterSurface + 6);
    fixedProbe.displayTemperature(state.probeTemperature);
    const liquidVolume = volume - iceVolume;
    fill(liquidVolume / capacity);
    frozen.visible = iceVolume > .005;
    frozen.scale.y = Math.max(.01, iceVolume / capacity * depth);
    frozen.position.y = floor + depth * (liquidVolume + iceVolume / 2) / capacity;
    ticks.visible = showScale;
    [cold.connected && cold.on, onScale, hot.connected && hot.on].forEach((on, i) => { plates[i].material = ctx.material(on ? ['#6bdbff', '#70d6a4', '#ffbe66'][i] : '#717e80'); });
  };
}

function kettle(m, g) {
  const shell = new m.THREE.Mesh(new m.THREE.CylinderGeometry(18, 23, 29, 40, 1, true),
    new m.THREE.MeshStandardMaterial({ color: '#6596a1', metalness: .31, roughness: .4, side: m.THREE.DoubleSide }));
  m.add(g, shell, 0, -2.5);
  m.round(g, 22.8, 22.8, 1.4, '#607e83', 0, -16.5);
  const insideWater = vesselLiquid(m.THREE, g, 'water', water);
  m.rim(g, 18, 1.3, steel, 12);
  const lid = m.group(); m.add(g, lid, -17, 13.5, 0);
  m.round(lid, 16, 18, 3, '#b1c4c6', 17);
  m.oval(lid, 4, 3, 4, navy, 17, 3.5);
  m.rod(g, [[16, 10, 0], [29, 11, 0], [29, -9, 0], [20, -13, 0]], 2.8, navy);
  const spout = m.round(g, 3, 6, 22, steel, -22, 3); spout.rotation.z = .75;
  m.slab(g, 6.7, 18, .9, '#d4e4e5', 1, -2, 21);
  const level = m.slab(g, 4, 1, 1, water, 1, -9, 21.7);
  return (volume, angle, open) => {
    const surface = insideWater(volume, angle);
    const cos = Math.cos(angle), heightAtGlass = surface - Math.sin(angle);
    const crossing = Math.abs(cos) < .0001 ? (heightAtGlass >= 0 ? 6 : -9) : Math.max(-9, Math.min(6, heightAtGlass / cos));
    const lower = cos >= 0 ? -9 : crossing, upper = cos >= 0 ? crossing : 6;
    level.visible = volume > 0 && upper - lower > .05;
    level.scale.y = Math.max(.01, upper - lower);
    level.position.y = (lower + upper) / 2;
    lid.rotation.z = open ? 1.22 : 0;
  };
}

export function mixingScene(ctx) {
  const m = modelTools(ctx);
  const updateProbe = makeImmersionProbe(ctx);
  const base = m.stand(200, 176, -16, .32);
  m.slab(base, 381, 7, 67, '#b6a78c');
  const front = m.stand(200, 185, 17, 0);
  m.slab(front, 380, 19, 5, '#948b79');
  const tray = m.stand(229, 175, 2, .24);
  m.slab(tray, 310, 2, 46, '#a4b9ba');
  for (const sign of [-1, 1]) {
    m.slab(tray, 310, 2.4, 1.4, steel, 0, 1.5, sign * 22.5);
    m.slab(tray, 1.4, 3, 46, steel, sign * 154.5, 1.5);
  }
  m.tag(tray, '흘림받이', 28, 6, -90, -1.6, 23.5);
  const pooled = m.oval(tray, 1, .45, 1, '#63aec2', -89, 1.2, 6);
  const overflow = m.round(m.root, 1, 1, 1, water);
  const rest = m.stand(66, 62, -4, .18);
  m.slab(rest, 72, 5, 32, steel); m.tag(rest, '받침', 24, 7, 0, -2, 17);
  for (const x of [-28, 28]) m.slab(rest, 3.5, 96, 3.5, steel, x, -50, -14);
  const iceShelf = m.stand(330, 76, -3, .18);
  m.slab(iceShelf, 65, 4, 33, '#94adb3');
  for (const x of [-25, 25]) m.slab(iceShelf, 4, 88, 4, steel, x, -46, -13);
  const plate = m.stand(66, 150, 0, .24);
  const led = hotplate(m, plate, 83, '가열판', '#8d9b9b');
  const electricPanel = makePowerControls(ctx, kettleControls);
  const chilled = waterValve(m, kettleTaps.chilled), fresh = waterValve(m, kettleTaps.fresh);
  const drain = m.stand(328, 170, -2, .32);
  m.slab(drain, 83, 7, 45, steel); m.slab(drain, 70, 1, 35, '#7c949e', 0, 4);
  m.round(drain, 7, 7, 1, '#354752', 0, 5);
  m.tag(drain, '배수대', 32, 7, 0, -1, 23.2);
  const pot = m.stand(66, 125, 10, .16);
  const level = kettle(m, pot);
  const range = makeKettleRange(ctx, m, pot);
  const bowl = m.stand(200, 149, 6, .22);
  m.glass(bowl, insideRadius + 1, insideRadius + 1, 44);
  const mix = vesselLiquid(m.THREE, bowl, 'bowl', water);
  for (let n = 1; n <= 8; n++) m.slab(bowl, n % 2 ? 3 : 6, .55, .7, navy, -13, -21 + n * bowlDepth / 8, 31);
  const pieces = [];
  const box = m.stand(330, 61, 10, .22);
  m.slab(box, 45, 2, 28, '#68969b', 0, -12);
  for (const side of [-1, 1]) {
    m.slab(box, 2, 23, 28, '#84acaf', side * 22, -1);
    m.slab(box, 44, side < 0 ? 21 : 7, 2, '#80a6aa', 0, side < 0 ? -1 : -8, side * 14);
  }
  const stock = Array.from({length: iceBinCapacity / cubeMass}, (_, i) => {
    const cell = i % 15;
    return m.slab(box, 7.6, 7.2, 7.6, ice, (cell % 5 - 2) * 8, -7 + Math.floor(i / 15) * 7.7, (Math.floor(cell / 5) - 1) * 8);
  });
  const feeder = m.stand(375, 32, -6, 0);
  m.slab(feeder, 13, 131, 14, '#7f9d9f', 0, -67);
  m.slab(feeder, 22, 20, 20, navy, -1, 2);
  const chute = m.slab(feeder, 37, 5, 14, steel, -21, -3);
  chute.rotation.z = .24;
  m.tag(feeder, '얼음', 17, 7, 0, 6, 10.5);
  const gate = m.slab(feeder, 15, 4, 7, '#c1d4cd', 0, 0, 13);
  const stream = m.group(); m.root.add(stream);
  const jet = Array.from({ length: fluidDetail(6,12,24) }, () => m.round(stream, 1, 1, 1, water));
  const shard = m.slab(stream, 7.2, 7.2, 7.2, ice);
  const delta = new m.THREE.Vector3(), up = new m.THREE.Vector3(0, 1, 0);
  return (s, positions) => {
    follow(ctx, pot, positions, 'water', s.kettlePosition.x, s.kettlePosition.y, 8, s.kettlePosition.z);
    follow(ctx, box, positions, 'ice', 330, 61);
    follow(ctx, bowl, positions, 'bowl', 200, 149, 8);
    const pose = s.pouring;
    level(waterVolume(s.kettleMass, s.kettleTemperature), pose?.kind === 'water' ? pose.angle : 0, s.lidOpen);
    range(s.heatMode, s.vaporRate, s.lidOpen);
    updateProbe(s.probe, positions);
    electricPanel(s.electric);
    chilled(s.valve === 'chilled', 42);
    fresh(s.valve === 'fresh', 42);
    led.material = ctx.material(s.electric.connected && s.electric.on ? '#ffb964' : '#839496');
    const contents = bowlContents({ liquidMass: s.liquidMass, remainingIce: s.iceMass,
      temperature: s.bowlTemperature, meltedMass: s.meltedMass });
    mix(contents.level * bowlCapacity, pose?.kind === 'bowl' ? pose.angle : 0);
    while (pieces.length < contents.count) pieces.push(m.slab(bowl, 1, 1, 1, ice));
    pieces.forEach((piece, i) => {
      piece.visible = i < contents.count;
      if (!piece.visible) return;
      const cell = i % cubesPerLayer;
      const column = (cell % 3 + 1) % 3 - 1;
      const row = ((Math.floor(cell / 3) + 2) % 4) - 1.5;
      piece.scale.setScalar(contents.side);
      piece.position.set(column * 13, -21 + contents.columnBases[cell] + (Math.floor(i / cubesPerLayer) + .5) * contents.side, row * 13);
    });
    pooled.visible = s.spilledMass > .05;
    const puddleWidth = Math.min(58, Math.sqrt(s.spilledMass ?? 0) * 3.5);
    pooled.scale.set(puddleWidth, .45, Math.min(14, puddleWidth * .4));
    overflow.visible = !!pose?.overflow && !pose.solid;
    if (overflow.visible) {
      const b = positions.get('bowl') ?? { x: 200, y: 149 };
      const top = b.y - 19, bottom = 174;
      ctx.at(overflow, b.x - insideRadius, (top + bottom) / 2, 14);
      overflow.scale.set(.9, Math.max(1, bottom - top), .9);
    }
    gate.rotation.x = s.valve === 'cubes' ? -.48 : .16;
    const inFlight = pose?.kind === 'ice' && pose.rate > 0 && pose.progress > .08;
    stock.forEach((piece, i) => { piece.visible = i < Math.ceil(s.iceStock / cubeMass) - (inFlight ? 1 : 0); });
    if (pose) ({ water: pot, ice: box, bowl })[pose.kind].rotation.z = pose.angle;
    stream.visible = pose?.rate > 0;
    if (!stream.visible) return;
    shard.visible = pose.solid;
    if (pose.solid) {
      const p = streamPoint(pose, pose.duration * pose.progress);
      const projected = projectBenchPoint(p);
      ctx.at(shard, projected.x, projected.y, 15 + p.z);
      shard.rotation.z = pose.progress * 2.2;
    }
    jet.forEach((segment, i) => {
      segment.visible = !pose.solid;
      if (!segment.visible) return;
      const start = streamPoint(pose, pose.duration * i / jet.length);
      const end = streamPoint(pose, pose.duration * (i + 1) / jet.length);
      const a = projectBenchPoint(start), b = projectBenchPoint(end);
      ctx.at(segment, (a.x + b.x) / 2, (a.y + b.y) / 2, 15 + (start.z + end.z) / 2);
      delta.set(b.x - a.x, a.y - b.y, end.z - start.z);
      const thickness = Math.max(.45, Math.min(2.3, Math.sqrt(pose.rate / 14))) * (1 - .22 * i / jet.length);
      segment.scale.set(thickness, Math.max(.05, delta.length() + .2), thickness);
      segment.quaternion.setFromUnitVectors(up, delta.normalize());
    });
  };
}

export function riverScene(ctx) {
  const m = modelTools(ctx);
  const { THREE } = m;
  const { pivot, tilt } = riverView;
  const land = m.stand(0, pivot, -5, tilt);
  const bed = riverBed.map(({ x, y }) => [x, pivot - y]);
  const [head, , basin, outlet] = riverBed;
  m.profile(land, [[head.x, pivot - 177], ...bed, [outlet.x, pivot - 177]], riverBanks * 2, '#b69364');
  m.profile(land, [...bed.map(([x, y]) => [x, y - 3]), ...[...bed].reverse()], riverBanks * 2 + .2, '#829552');
  const nearRail = new THREE.MeshStandardMaterial({ color: '#4e8791', transparent: true, depthWrite: false, opacity: .19 });
  const banks = [...bed, ...[...bed].reverse().map(([x, y]) => [x, y + 18])];
  m.profile(land, banks, 6, '#72949d', 0, 0, -riverBanks - 3);
  const front = m.profile(land, banks, 6, nearRail, 0, 0, riverBanks + 3);
  front.renderOrder = 2;
  m.slab(land, 8, 38, riverBanks * 2 + 12, nearRail, outlet.x + 4, pivot - outlet.y + 15);
  m.slab(land, outlet.x - head.x + 8, 5, riverBanks * 2 + 12, navy, (outlet.x + head.x) / 2, pivot - 179);
  for (let i = 0; i < 18; i++) {
    const x = 20 + i * 11, z = ((i * 19) % 55) - 27;
    m.oval(land, 2.6, .45, 1.7, '#a57f51', x, pivot - riverFloor(x).y + .3, z);
  }
  const grains = Array.from({ length: 6 }, (_, i) => m.oval(land, 1, 1, 1, ['#65432a', '#9b5c32', '#bb8150'][i % 3]));
  const segmentLength = 6; // mm
  const segmentCount = Math.ceil((outlet.x - head.x) / segmentLength) + 1;
  const plane = new THREE.BufferGeometry();
  const coordinates = new THREE.Float32BufferAttribute(new Float32Array(segmentCount * 36), 3);
  coordinates.setUsage(THREE.DynamicDrawUsage);
  plane.setAttribute('position', coordinates);
  const stream = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({
    color: '#399fc0', transparent: true, opacity: .49, depthWrite: false, side: THREE.DoubleSide,
  }));
  stream.frustumCulled = false;
  stream.renderOrder = 1;
  land.add(stream);

  function drawStream(source, elapsed) {
    let count = 0;
    for (let i = 0; i < segmentCount; i++) {
      const x = Math.min(outlet.x, head.x + i * segmentLength);
      if (x === outlet.x) break;
      const endX = Math.min(outlet.x, x + segmentLength);
      const a = riverWater(x, elapsed, source), b = riverWater(endX, elapsed, source);
      if (a.depth === 0 && b.depth === 0) continue;
      const halfWidth = (center, width, edge) => Math.max(-riverBanks, Math.min(riverBanks, center + width * edge));
      const crossPoint = (u, sample, side) => {
        const z = u >= basin.x ? riverBanks * side : halfWidth(sample.center, sample.width, side);
        const depth = u >= basin.x || side === 0 ? sample.depth : .08 * sample.depth;
        coordinates.setXYZ(count++, u, pivot - riverFloor(u).y + Math.max(.1, depth), z);
      };
      for (const side of [-1, 1]) {
        crossPoint(x, a, 0); crossPoint(endX, b, 0); crossPoint(x, a, side);
        crossPoint(x, a, side); crossPoint(endX, b, 0); crossPoint(endX, b, side);
      }
    }
    plane.setDrawRange(0, count);
    coordinates.needsUpdate = true;
  }

  const rack = m.stand(178, 56, -1, .2);
  m.slab(rack, 54, 3, 26, steel);
  m.slab(rack, 3.5, 47, 4, steel, -22, -24, -9);
  m.slab(rack, 3.5, 60, 4, steel, 22, -30, -9);
  const jug = m.stand(178, 36, 7, .15);
  const fillJug = kettle(m, jug);
  const pour = Array.from({ length: 8 }, () => m.round(m.root, 1.55, 1.7, 1, water));
  const mouth = new THREE.Vector3(), landing = new THREE.Vector3();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), delta = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  return (s, pos) => {
    follow(ctx, jug, pos, 'water-tank', 178, 36);
    const active = s.source && s.elapsed < riverPourSeconds;
    const flowSource = s.source ?? riverSource(44);
    stream.visible = Boolean(s.source || s.step === 3);
    if (stream.visible) drawStream(flowSource, s.elapsed);
    fillJug(Math.max(0, riverJugVolume * (1 - s.elapsed / riverPourSeconds)), active ? .67 : 0, false);
    if (active) {
      const { x, z } = flowSource;
      const touchY = pivot - riverFloor(x).y + riverWater(x, s.elapsed, flowSource).depth;
      land.localToWorld(landing.set(x, touchY, z));
      jug.position.set(x + 30, Math.min(181, landing.y + 27), landing.z);
      jug.rotation.z = .67;
      jug.localToWorld(mouth.set(-29.5, 11, 0));
    }
    for (let i = 0; i < pour.length; i++) {
      const segment = pour[i];
      segment.visible = active && mouth.y > landing.y;
      if (!segment.visible) continue;
      const streamPoint = (out, t) => out.lerpVectors(mouth, landing, t)
        .setY(mouth.y - (mouth.y - landing.y) * t * t);
      streamPoint(a, i / pour.length);
      streamPoint(b, (i + 1) / pour.length);
      segment.position.lerpVectors(a, b, .5);
      delta.subVectors(b, a);
      segment.scale.y = delta.length() + .16;
      segment.quaternion.setFromUnitVectors(up, delta.normalize());
    }
    grains.forEach((grain, i) => {
      const p = s.particles[i];
      grain.visible = Boolean(p && p.released !== false);
      if (!grain.visible) return;
      const savedDepth = (i % 2 ? -1 : 1) * (4 + i * 2);
      grain.position.set(p.x, pivot - p.y, p.z ?? savedDepth);
      const r = p.radius * (s.magnify ? 1.2 : 1);
      grain.scale.setScalar(r);
    });
  };
}

export function microscopeScene(ctx) {
  const m = modelTools(ctx);
  const worktop = m.stand(200, 160, -20, .25);
  m.slab(worktop, 379, 6, 63, '#b6a58e');
  const platform = m.stand(200, 153, -3, .22);
  platform.rotation.y = -.15;
  m.slab(platform, 121, 11, 60, navy);
  m.rod(platform, [[18, 5, -13], [36, 22, -13], [38, 48, -13], [26, 78, -13], [5, 89, -13]], 7, '#7fa7ab');
  m.slab(platform, 72, 5, 36, '#3e5059', 0, 33, 0);
  m.round(platform, 13, 16, 9, '#c1c6bc', 0, 11);
  const head = m.group(); platform.add(head);
  m.round(head, 9, 11, 35, '#bed0d2', 0, 79);
  m.round(head, 10, 9, 11, navy, 0, 100);
  m.round(head, 12, 14, 6, steel, 0, 59);
  m.round(head, 5, 3.8, 12, navy, 0, 50);
  const screw = m.round(platform, 9, 9, 6, navy, 36, 54, 0);
  screw.rotation.x = Math.PI / 2;
  const slides = ['algae', 'swimmers'].map((id, i) => {
    const g = m.stand(i ? 337 : 63, 150, 8, .65);
    m.slab(g, 60, 2.2, 25, '#9bced0');
    m.slab(g, 13, 1, 25, '#eee8d6', -23.5, 1.5, 0);
    m.oval(g, 8, 1, 7, i ? '#ceaf80' : '#608e53', 3, 2, 0);
    const marker = m.tag(g, i ? 'B' : 'A', 10, 10, -24, 2.2, 1, '#eee8d6', '#284858'); marker.rotation.x = -Math.PI / 2;
    return g;
  });
  return (s, positions) => {
    slides.forEach((g, i) => follow(ctx, g, positions, i ? 'swimmers' : 'algae', i ? 337 : 63, 150, 8));
    head.position.y = (2 - s.focus) * 3.5;
  };
}
