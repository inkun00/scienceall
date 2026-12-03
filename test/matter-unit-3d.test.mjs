import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import { initializePhysics } from '../app/physics/piston3d.js';
import {
  TRANSFER_CUPS,
  advanceTransferPour,
  compute3DPourTrajectory,
  evaluateDesignBox,
  evaluateSpecimenMaterial,
  magneticAttractionForce,
  retainedWater,
  tankBuoyancyAcceleration,
} from '../app/physics/matterUnit3d.js';

test('matter unit 3D GLB models exist and are non-empty', () => {
  const expected = [
    'public/models/g3-matter-materials.glb',
    'public/models/g3-matter-properties.glb',
    'public/models/g3-matter-liquid.glb',
    'public/models/g3-matter-air.glb',
    'public/models/g3-matter-design.glb',
  ];
  for (const file of expected) {
    assert.ok(fs.existsSync(file), `Missing ${file}`);
    assert.ok(fs.statSync(file).size > 20000, `${file} too small`);
  }
});

test('specimen materials have distinct physical masses, transparency, magnetism, and hardness', () => {
  const wood = evaluateSpecimenMaterial(0);
  const glass = evaluateSpecimenMaterial(1);
  const rubber = evaluateSpecimenMaterial(2);
  const iron = evaluateSpecimenMaterial(3);

  assert.equal(iron.magnetic, true);
  assert.equal(wood.magnetic, false);
  assert.equal(glass.lightPct, 90);
  assert.equal(wood.lightPct, 0);
  assert.equal(glass.scratchable, false);
  assert.equal(rubber.scratchable, true);
  assert.ok(iron.massG > glass.massG && glass.massG > rubber.massG && rubber.massG > wood.massG);
  assert.ok(rubber.bendMm > 10 * wood.bendMm);
});

test('magnetic attraction obeys inverse-square law for iron only', () => {
  assert.equal(magneticAttractionForce(0.15, false), 0);
  const near = magneticAttractionForce(0.15, true);
  const far = magneticAttractionForce(0.30, true);
  assert.ok(near > far * 3, `Expected strong inverse-square dropoff: near=${near}, far=${far}`);
  assert.equal(magneticAttractionForce(0.80, true), 0);
});

test('Archimedean buoyancy floats wood and sinks rubber, glass, and iron in the water tank', () => {
  const woodAcc = tankBuoyancyAcceleration(0, 0.30, 0.485, 0.04, 0);
  const glassAcc = tankBuoyancyAcceleration(1, 0.30, 0.485, 0.04, 0);
  const rubberAcc = tankBuoyancyAcceleration(2, 0.30, 0.485, 0.04, 0);
  const ironAcc = tankBuoyancyAcceleration(3, 0.30, 0.485, 0.04, 0);

  assert.ok(woodAcc > 0, `Wood should accelerate upward in water, got ${woodAcc}`);
  assert.ok(rubberAcc < 0 && glassAcc < 0 && ironAcc < 0, 'Rubber, glass, and iron should sink');
  assert.ok(ironAcc < rubberAcc, 'Iron should sink faster than rubber');
});

test('design box evaluates transparency and incline static friction accurately', () => {
  const glassBox = evaluateDesignBox({ windowId: 'Plastic', footId: 'Glass', rampDeg: 25 });
  assert.equal(glassBox.transparent, true);
  assert.equal(glassBox.slidesAtRamp, true);
  assert.equal(glassBox.ideal, false);

  const idealBox = evaluateDesignBox({ windowId: 'Plastic', footId: 'Rubber', rampDeg: 30 });
  assert.equal(idealBox.transparent, true);
  assert.equal(idealBox.slidesAtRamp, false);
  assert.equal(idealBox.ideal, true);
});

test('g3-2-matter registry wires all 5 quests to 3D mode', () => {
  const src = fs.readFileSync('app/labs/index.js', 'utf8');
  for (const id of ['materials', 'properties', 'solid-liquid', 'air', 'design']) {
    assert.ok(src.includes(`'g3-2-matter/${id}'`), `Missing 3D lab wiring for g3-2-matter/${id}`);
  }
});

test('Rapier 3D buoyancy simulation: wood floats stably at waterline (never flies away) and denser bars sink', async () => {
  await initializePhysics();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const TANK_FLOOR_Y = 0.04;
  const WATER_SURFACE_Y = 0.485;
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 0.02, 0.5).setTranslation(0, 0.02, 0));

  const bodies = [0, 1, 2, 3].map((idx) => {
    const info = evaluateSpecimenMaterial(idx);
    const rb = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(-0.3 + idx * 0.2, 0.58, 0).setLinearDamping(1.8).setAngularDamping(3.0),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.08, 0.018, 0.04).setDensity(info.density / 1000).setRestitution(0.1),
      rb,
    );
    return { idx, rb, maxY: 0 };
  });

  for (let step = 0; step < 240; step++) {
    for (const item of bodies) {
      item.rb.resetForces(true);
      item.rb.resetTorques(true);
      const p = item.rb.translation();
      item.maxY = Math.max(item.maxY, p.y);
      if (p.y < WATER_SURFACE_Y + 0.03) {
        const v = item.rb.linvel();
        const netAcc = tankBuoyancyAcceleration(item.idx, p.y, WATER_SURFACE_Y, TANK_FLOOR_Y, v.y);
        const mass = item.rb.mass();
        item.rb.addForce({ x: -v.x * 4.5 * mass, y: (netAcc + 9.81) * mass, z: -v.z * 4.5 * mass }, true);
      }
    }
    world.step();
  }

  const woodY = bodies[0].rb.translation().y;
  const woodVy = bodies[0].rb.linvel().y;
  assert.ok(bodies[0].maxY < 0.65, `Wood flew out of tank! maxY=${bodies[0].maxY}`);
  assert.ok(Math.abs(woodY - WATER_SURFACE_Y) < 0.03, `Wood should float near waterline ${WATER_SURFACE_Y}, got ${woodY}`);
  assert.ok(Math.abs(woodVy) < 0.05, `Wood should settle calmly, got vy=${woodVy}`);

  for (const sinkIdx of [1, 2, 3]) {
    const y = bodies[sinkIdx].rb.translation().y;
    assert.ok(y < 0.09, `Specimen ${sinkIdx} should sink to tank floor, got y=${y}`);
  }
  world.free();
});

test('3D parabolic water pouring fills narrow cup when aligned and spills onto tray when misaligned', () => {
  const narrowPos = { x: 0.50, y: 0.036, z: -0.04 };
  const aligned = compute3DPourTrajectory({
    cupId: 'wide',
    cupPos: { x: 0.22, y: 0.62, z: -0.04 },
    angleDeg: 62,
    targetPos: narrowPos,
    targetRadius: 0.145,
    targetRimY: 0.596,
    targetWaterY: 0.06,
    flowRate: 0.8,
  });
  assert.equal(aligned.hitsTarget, true);
  assert.ok(aligned.points.length >= 10);
  for (let i = 1; i < aligned.points.length; i++) {
    assert.ok(aligned.points[i].y <= aligned.points[i - 1].y + 1e-6, 'Stream must curve smoothly downward under gravity');
  }

  const maxRet = retainedWater(TRANSFER_CUPS[0], 90);
  let w = { wide: 150, narrow: 0, spilled: 0, spillX: 200 };
  for (let i = 0; i < 360; i++) {
    w = advanceTransferPour(w, { id: 'wide', target: 'narrow', retained: maxRet, lip: { x: 310, y: 186 } }, 1 / 60);
  }
  assert.ok(w.narrow > 120 && w.spilled === 0, `Expected clean full pour into narrow cup, got ${JSON.stringify(w)}`);
  assert.ok(Math.abs(w.wide + w.narrow + w.spilled - 150) < 1e-6, 'Total water volume must be conserved');

  const missed = compute3DPourTrajectory({
    cupId: 'wide',
    cupPos: { x: -0.45, y: 0.56, z: -0.04 },
    angleDeg: 62,
    targetPos: narrowPos,
    targetRadius: 0.145,
    targetRimY: 0.596,
    targetWaterY: 0.06,
    flowRate: 0.8,
  });
  assert.equal(missed.hitsTarget, false);
  assert.equal(missed.impactY, 0.04);
});

test('Rapier 3D magnetic attraction pulls iron smoothly into cling range without exploding while wood stays still', async () => {
  await initializePhysics();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.createCollider(RAPIER.ColliderDesc.cuboid(2.0, 0.05, 2.0).setTranslation(0, -0.05, 0).setFriction(0.6));

  const ironInfo = evaluateSpecimenMaterial(3);
  const woodInfo = evaluateSpecimenMaterial(0);

  const iron = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(0.28, 0.02, 0).setLinearDamping(2.0).setAngularDamping(3.0),
  );
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.17, 0.018, 0.05).setDensity(ironInfo.density / 1000).setFriction(ironInfo.mu), iron);

  const wood = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(-0.28, 0.02, 0).setLinearDamping(2.0).setAngularDamping(3.0),
  );
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.17, 0.018, 0.05).setDensity(woodInfo.density / 1000).setFriction(woodInfo.mu), wood);

  const magPos = { x: 0.24, y: 0.26, z: 0 };
  let clung = false;
  let maxSpeed = 0;

  for (let step = 0; step < 120; step++) {
    iron.resetForces(true);
    iron.resetTorques(true);
    wood.resetForces(true);
    wood.resetTorques(true);
    const ip = iron.translation();
    const dx = magPos.x - ip.x;
    const dy = magPos.y - ip.y;
    const dz = magPos.z - ip.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.145) {
      clung = true;
      break;
    }
    const f = magneticAttractionForce(dist, true);
    const acc = Math.min(22.0, Math.max(0, f * 5.2));
    const mass = iron.mass();
    iron.addForce({ x: (dx / dist) * acc * mass, y: (dy / dist) * acc * mass, z: (dz / dist) * acc * mass }, true);
    const v = iron.linvel();
    const spd = Math.hypot(v.x, v.y, v.z);
    maxSpeed = Math.max(maxSpeed, spd);
    if (spd > 1.8) {
      const s = 1.8 / spd;
      iron.setLinvel({ x: v.x * s, y: v.y * s, z: v.z * s }, true);
    }
    world.step();
  }

  assert.equal(clung, true, 'Iron should lift smoothly off the bench and reach magnetic cling range (< 0.145 m)');
  assert.ok(maxSpeed <= 1.9, `Iron should accelerate smoothly without exploding, maxSpeed=${maxSpeed}`);
  assert.ok(Math.abs(wood.translation().x - (-0.28)) < 0.002, 'Wood must remain unaffected by the magnet');
  world.free();
});

test('Rapier 3D incline friction simulation: glass foot slides into bumper at 30 deg while rubber foot holds steady', async () => {
  await initializePhysics();

  function runRampTrial(mu) {
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const PIVOT_X = 0.80, PIVOT_Y = 0.055, START_DIST = 1.18;
    const rampBody = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(PIVOT_X, PIVOT_Y, 0),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.82, 0.018, 0.28)
        .setTranslation(-0.80, 0.018, 0)
        .setFriction(1.0)
        .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Multiply)
        .setRestitution(0.02),
      rampBody,
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.0225, 0.075, 0.28)
        .setTranslation(-0.01, 0.09, 0)
        .setFriction(0.5)
        .setRestitution(0.14),
      rampBody,
    );

    const boxBody = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(PIVOT_X - START_DIST, PIVOT_Y + 0.036 + 0.174, 0)
        .setLinearDamping(0.08)
        .setAngularDamping(2.5)
        .enabledTranslations(true, true, false)
        .enabledRotations(false, false, true),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.19, 0.161, 0.16)
        .setTranslation(0, -0.011, 0)
        .setDensity(1.4)
        .setFriction(mu)
        .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Multiply)
        .setRestitution(0.02),
      boxBody,
    );

    let deg = 0;
    for (let step = 0; step < 240; step++) {
      const diff = 30 - deg;
      if (Math.abs(diff) > 0.005) {
        const rate = Math.max(-24, Math.min(24, diff * 4.2));
        deg += rate / 60;
      }
      const theta = (deg * Math.PI) / 180;
      rampBody.setNextKinematicTranslation({ x: PIVOT_X, y: PIVOT_Y, z: 0 });
      rampBody.setNextKinematicRotation({ x: 0, y: 0, z: Math.sin(-theta / 2), w: Math.cos(-theta / 2) });
      boxBody.wakeUp();
      world.step();
    }
    const theta = (30 * Math.PI) / 180;
    const bp = boxBody.translation();
    const distFromPivot = (PIVOT_X - bp.x) * Math.cos(theta) + (bp.y - PIVOT_Y) * Math.sin(theta);
    const slidM = START_DIST - distFromPivot;
    world.free();
    return slidM;
  }

  const glassSlide = runRampTrial(0.30);
  const rubberSlide = runRampTrial(0.86);
  assert.ok(glassSlide > 0.65, `Glass foot (mu=0.30) must slide cleanly down 30 deg ramp, slid=${glassSlide.toFixed(3)}m`);
  assert.ok(glassSlide < 1.02, `Glass foot must stop against red bumper without passing through, slid=${glassSlide.toFixed(3)}m`);
  assert.ok(rubberSlide < 0.05, `Rubber foot (mu=0.86) must hold steady at 30 deg, slid=${rubberSlide.toFixed(3)}m`);
});
