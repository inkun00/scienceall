import { meshTools } from './grade3Meshes.js';
const trackEnd = 322, rampBase = 164, metres = 57;

export function rampPose(length, distance) {
  const span = Math.sqrt(length * length - 1) * metres;
  const angle = Math.asin(1 / length);
  const done = distance >= length;
  const x = done ? trackEnd + 21 : trackEnd - span * (1 - distance / length);
  const y = done ? rampBase - metres : rampBase - metres * distance / length;
  return {
    x: x - Math.sin(done ? 0 : angle) * 12,
    y: y - Math.cos(done ? 0 : angle) * 12,
    angle: done ? 0 : angle
  };
}

export function rampScene(ctx) {
  const { group, place, box, cyl, rod, profile } = meshTools(ctx);
  const base = place(group(), 0, rampBase, 0);
  const stone = '#627984', amber = '#eea849', metal = '#3f5665';
  base.rotation.x = .16;
  box(base, 377, 6, 32, '#c0cabc', 202, -3, 0);
  box(base, 65, metres, 32, '#7c969e', trackEnd + 32, metres / 2, 0);
  box(base, 65, 3, 34, metal, trackEnd + 32, metres, 0);
  for (const x of [trackEnd + 10, trackEnd + 53]) box(base, 4, 34, 4, stone, x, metres + 17, -11);
  box(base, 47, 4, 5, stone, trackEnd + 31.5, metres + 34, -11);
  const tracks = [2, 5].map((length) => {
    const t = group(base);
    const span = Math.sqrt(length * length - 1) * metres;
    const bed = profile(t, [
      [-span, 0],
      [0, metres],
      [0, 0]
    ], 25, '#d9c59c');
    bed.position.x = trackEnd;
    const rail = box(t, length * metres, 2.2, 29, '#9d7446', trackEnd - span / 2, metres / 2, 0);
    rail.rotation.z = Math.asin(1 / length);
    const marks = group(t);
    for (let i = 0; i <= length; i++) rod(marks, [trackEnd - span * (1 - i / length), metres * i / length, 15], [trackEnd - span * (1 - i / length), metres * i / length - 5, 15], .65, metal);
    return {
      t,
      marks,
      length
    };
  });
  const carriage = group();
  carriage.rotation.x = .16;
  const chassis = group(carriage);
  box(chassis, 31, 4, 20, metal, 0, -5);
  box(chassis, 22, 15, 16, amber, 0, 4);
  for (const z of [-8.3, 8.3]) {
    rod(chassis, [-10, -2, z], [10, 10, z], .9, '#a97139');
    for (const x of [-8, 8]) {
      const wheel = cyl(chassis, 4.8, 4.8, 3.5, '#343f4a', x, -8, z);
      wheel.rotation.x = Math.PI / 2;
      const axle = cyl(chassis, 1.5, 1.5, 4.1, '#b5cad2', x, -8, z);
      axle.rotation.x = Math.PI / 2;
    }
  }
  const arrow = group(chassis);
  const shaft = box(arrow, 1, 1.7, 1.7, '#a44f21');
  const head = cyl(arrow, 0, 3.4, 7, '#a44f21');
  head.rotation.z = -Math.PI / 2;
  return ({ length, distance, ruler, force }) => {
    const p = rampPose(length, distance);
    place(carriage, p.x, p.y, 16);
    chassis.rotation.z = p.angle;
    for (const part of tracks) {
      part.t.visible = part.length === length;
      part.marks.visible = ruler;
    }
    arrow.visible = force != null;
    if (force != null) {
      const n = 6 + force * 4;
      shaft.scale.x = n;
      shaft.position.set(13 + n / 2, 4, 4);
      head.position.set(16 + n, 4, 4);
    }
  };
}

function animal(h, species) {
  const { group, ell, cyl, rod } = h;
  const a = group(), goat = species === 'mountain', white = species === 'ice';
  const fur = goat ? '#968374' : white ? '#f0f4f0' : '#deb47e', muzzle = goat ? '#736659' : white ? '#e3e9ed' : '#f8d9a4';
  const body = group(a);
  body.rotation.y = -.32;
  body.rotation.x = .1;
  ell(body, 17, 9.5, 8.3, fur, -1, 1);
  for (const x of [-12, 10]) for (const z of [-4.8, 4.8]) {
    rod(body, [x, -3.5, z], [x - 1.2, -15, z], 2.4, fur);
    ell(body, 3, 2, 2.5, goat ? '#504b46' : muzzle, x - 1.3, -15.5, z);
  }
  if (goat) {
    ell(body, 7, 11, 6, fur, 12, 8).rotation.z = -.35;
    ell(body, 8.5, 6, 5.5, fur, 16, 15);
    for (const z of [-3.8, 3.8]) {
      rod(body, [13, 19, z], [11, 27, z], 1.9, '#6d6255');
      rod(body, [11, 27, z], [8.5, 29, z], 1.1, '#6d6255');
    }
  } else {
    const tail = ell(body, 12, 5.5, 5.3, fur, -20, 4);
    tail.rotation.z = -.45;
    ell(body, 4.2, 3.6, 3.3, white ? '#d9e1e7' : '#f3dfb3', -27, 7.7);
    ell(body, 8.7, 7.5, 7, fur, 13, 10);
  }
  for (const z of [-4, 4]) {
    const ear = cyl(body, 0, goat ? 3.5 : 4.4, goat ? 7 : white ? 8 : 13, fur, goat ? 15 : 12, goat ? 19 : 19, z, 4);
    ear.rotation.z = goat ? -.7 : .13;
    if (!goat) {
      const inner = cyl(body, 0, 2.7, white ? 5 : 9, '#edc4ad', 14, 19, z + .4, 4);
      inner.rotation.z = .13;
    }
    ell(body, 1.2, 1.3, 1.1, '#293943', goat ? 20 : 17.8, goat ? 16 : 11, z);
  }
  ell(body, 6.4, 3.5, 4.3, muzzle, goat ? 21 : 20, goat ? 12.2 : 7.3);
  ell(body, 1.9, 1.7, 2.3, '#35444a', goat ? 26 : 25, goat ? 12.7 : 8);
  return a;
}

export function habitatScene(ctx) {
  const h = meshTools(ctx), { group, place, box, cyl, ell, text, rod } = h;
  const regions = ['mountain', 'ice', 'desert'];
  const palette = ['#aab5a4', '#badae3', '#e4be80'];
  regions.forEach((id, i) => {
    const land = place(group(), 70 + i * 130, 153, -8);
    land.rotation.x = .36;
    land.rotation.y = -.08;
    box(land, 111, 7, 57, palette[i], 0, -3);
    if (i === 0) {
      for (const [x, z, r, height] of [
        [-23, -9, 18, 33],
        [5, -13, 21, 46],
        [31, -6, 12, 22]
      ]) {
        const rock = cyl(land, 1, r, height, '#839799', x, height / 2, z, 5);
        rock.rotation.y = .32;
        const cap = cyl(land, 1, r * .28, height * .27, '#c7d1c9', x, height * .87, z, 5);
        cap.rotation.y = .32;
      }
    } else if (i === 1) {
      for (const [x, z, r, height] of [
        [-22, -9, 17, 13],
        [12, -12, 23, 21],
        [34, -5, 12, 10]
      ]) {
        cyl(land, r * .59, r, height, '#e9f7fc', x, height / 2, z, 6).rotation.y = .3;
      }
    } else {
      ell(land, 26, 10, 15, '#d4a66a', -18, 3, -8);
      cyl(land, 2.8, 3.7, 19, '#648669', 23, 9, -10);
      rod(land, [23, 7, -10], [17, 10, -10], 2, '#648669');
      rod(land, [17, 10, -10], [17, 16, -10], 2, '#648669');
    }
  });
  const animals = Object.fromEntries(regions.map((id) => [id, animal(h, id)]));
  const names = {
    desert: '사막여우',
    mountain: '산양',
    ice: '북극여우'
  };
  for (const [id, a] of Object.entries(animals)) text(a, names[id], 0, -23, 11, 6.5);
  return (_state, positions, items) => {
    for (const [id, a] of Object.entries(animals)) h.align(a, positions, items, id);
  };
}

function leaf(h, id) {
  const { group, profile, rod } = h, g = group();
  const leafColors = {
    A: '#72a66a',
    B: '#799749',
    C: '#377f62',
    D: '#b78850'
  };
  let points = [];
  if (id === 'D') {
    points = [
      [-1, -22],
      [-12, -17],
      [-12, -14],
      [-21, -12],
      [-17, -8],
      [-26, 0],
      [-19, 0],
      [-22, 13],
      [-13, 7],
      [-11, 15],
      [-6, 10],
      [0, 27],
      [6, 10],
      [11, 15],
      [13, 7],
      [22, 13],
      [19, 0],
      [26, 0],
      [17, -8],
      [21, -12],
      [12, -14],
      [12, -17],
      [1, -22]
    ];
  } else {
    const n = id === 'B' ? 52 : 40;
    for (const side of [-1, 1]) for (let k = 0; k <= n; k++) {
      const t = side === -1 ? k / n : 1 - k / n;
      const width = Math.sin(Math.PI * t) ** (id === 'A' ? .65 : .93) * (id === 'C' ? 11 : id === 'B' ? 14 : 17);
      points.push([side * width * (id === 'B' && k % 2 ? .86 : 1), (t - .5) * 45]);
    }
  }
  const blade = profile(g, points, 1.3, leafColors[id], .23);
  blade.rotation.x = .06;
  rod(g, [0, -28, 1], [0, 20, 1.5], .72, '#c5c592');
  for (let j = 0; j < 4; j++) {
    const y = -15 + j * 7;
    const reach = (id === 'C' ? 7 : id === 'D' ? 17 : 12) * Math.sin((j + 1) * Math.PI / 6);
    for (const sign of [-1, 1]) rod(g, [0, y, 1.5], [reach * sign, y + 6, 1.5], .38, '#bbbf8a');
  }
  return g;
}

export function leafScene(ctx) {
  const h = meshTools(ctx), { place, group, box, text } = h;
  for (const x of [102, 298]) {
    const tray = place(group(), x, 151, -5);
    tray.rotation.x = .44;
    box(tray, 167, 4, 63, '#a8bdad');
    box(tray, 167, 8, 2, '#718c82', 0, 2, 32);
    for (const edge of [-83, 83]) box(tray, 2, 8, 63, '#718c82', edge, 2, 0);
  }
  const leaves = ['A', 'B', 'C', 'D'].map((id) => {
    const obj = leaf(h, id);
    text(obj, id, 21, -13, 6, 8);
    return [id, obj];
  });
  return (_state, pos, items) => {
    for (const [id, obj] of leaves) {
      h.align(obj, pos, items, id);
      obj.scale.setScalar(items.find((item) => item.id === id)?.locked ? .72 : 1);
    }
  };
}

export function leafLensScene(ctx) {
  const h = meshTools(ctx);
  const options = ['A', 'B', 'C', 'D'].map((id) => [id, leaf(h, id)]);
  return ({ id, enlarged }) => {
    for (const [key, obj] of options) {
      obj.visible = key === id;
      h.place(obj, 200, 92);
      obj.rotation.y = -.28;
      obj.rotation.z = -.28;
      obj.scale.setScalar(enlarged ? 2.8 : 2.3);
    }
  };
}

export function seedsScene(ctx) {
  const h = meshTools(ctx), { group, place, ell, cyl, rod } = h;
  const dishes = [106, 294].map((x) => {
    const dish = place(group(), x, 141, -4);
    dish.rotation.x = .85;
    const edge = cyl(dish, 61, 57, 5, '#86a3ac');
    edge.scale.z = .82;
    const pad = cyl(dish, 57, 56, 2, '#eadaba', 0, 3);
    pad.scale.z = .81;
    const damp = cyl(dish, 56, 55, 1, '#b5d8ce', 0, 4);
    damp.scale.z = .81;
    const puddle = cyl(dish, 55, 55, 2, '#75c3de', 0, 5);
    puddle.material = puddle.material.clone();
    puddle.material.transparent = true;
    puddle.material.opacity = .40;
    puddle.scale.z = .81;
    const sprouts = [
      [-27, -4],
      [-7, -22],
      [24, -15],
      [-12, 16],
      [18, 16]
    ].map(([sx, sz], i) => {
      const seed = ell(dish, 6, 3.6, 4.2, '#976645', sx, 7, sz);
      seed.rotation.y = i * .7;
      const sprout = group(dish);
      sprout.position.set(sx + 2, 6, sz);
      const root = group(sprout), shoot = group(sprout);
      rod(root, [0, 0, 0], [4, -1, 5], .95, '#e4ddae');
      rod(root, [4, -1, 5], [6, -1, 9], .8, '#d7d5a7');
      rod(shoot, [0, 0, 0], [-2, 9, 1], .9, '#789052');
      ell(shoot, 3, 1.2, 2.1, '#91ad65', .4, 9, 1);
      ell(shoot, 2.6, 1, 1.8, '#8eaa57', -4, 8, 1);
      return {root,shoot};
    });
    return {
      damp, puddle, sprouts
    };
  });
  const dropper = group(), body = group(dropper);
  body.rotation.z = -.48;
  cyl(body, 3.6, 2.7, 25, '#b6dedc', 0, -3);
  cyl(body, 2.7, 1, 7, '#83b7bb', 0, -19);
  ell(body, 6.8, 10, 6.8, '#426f79', 0, 16);
  return ({dishes: observations}, positions, items) => {
    h.align(dropper, positions, items, 'dropper');
    dishes.forEach(({damp,puddle,sprouts}, i) => {
      const state=observations[i];
      damp.visible = state.condition !== 'dry';
      puddle.visible = state.condition === 'puddle';
      sprouts.forEach(({root,shoot}, j) => {
        root.visible = state.roots[j]>0;
        root.scale.setScalar(state.roots[j]);
        shoot.visible = state.shoots[j]>0;
        shoot.scale.setScalar(state.shoots[j]);
      });
    });
  };
}
