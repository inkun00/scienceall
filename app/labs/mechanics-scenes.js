import { compassTilt, compassScreenOrigin, magnetSize, magnetTray } from '../physics/magnets.js';

// Apparatus use the same projected coordinates as their accessible handles.
export function attach(parent, object, x = 0, y = 0, z = 0) {
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

export function tabletop(ctx, y = 186) {
  const plate = ctx.box(388, 5, 50, '#9eafb9');
  plate.rotation.x = .22;
  ctx.root.add(ctx.at(plate, 200, y, -17));
  for (const x of [26, 374]) ctx.root.add(ctx.at(ctx.box(12, 6, 18, '#435766'), x, y + 5, -15));
}

function torus(ctx, radius, thickness, color) {
  return new ctx.THREE.Mesh(new ctx.THREE.TorusGeometry(radius, thickness, 10, 40), ctx.material(color));
}

export function barMagnet(ctx, length, height) {
  const g = ctx.group();
  for (const [i, pole, color] of [[-1, 'S', '#326c9e'], [1, 'N', '#bc5149']]) {
    attach(g, ctx.box(length / 2, height, height * .82, color), i * length / 4);
    attach(g, ctx.label(pole, {size: height * .63, color: '#ffffff'}), i * length * .34, 0, height * .43);
  }
  g.rotation.x = .23;
  return g;
}

export function doorAndDrawer(ctx) {
  const { root, group, box, cylinder, at } = ctx;
  const frame = group();
  root.add(at(frame, 101, 104));
  frame.rotation.y = -.10;
  attach(frame, box(109, 154, 6, '#314655'), 0, 0, -10);
  for (const side of [-1, 1]) attach(frame, box(6, 160, 12, '#506571'), side * 55);
  attach(frame, box(116, 7, 12, '#617682'), 0, 78);
  const hinge = attach(frame, group(), -51, 0, -2);
  attach(hinge, box(102, 149, 7, '#bc8956'), 51);
  for (const y of [-35, 35]) attach(hinge, box(79, 54, 2, '#ca9c68'), 51, y, 4);
  const knob = attach(hinge, cylinder(3, 3, 5, '#908064'), 89, 1, 6);
  knob.rotation.x = Math.PI / 2;
  attach(hinge, box(12, 3, 4, '#d0c6a2'), 85, 1, 10);
  const cabinet = group();
  root.add(at(cabinet, 279, 143));
  cabinet.rotation.set(.24, -.14, 0);
  attach(cabinet, box(119, 68, 45, '#445f72'), 0, 0, -4);
  attach(cabinet, box(124, 5, 50, '#9aafba'), 0, 35, -4);
  attach(cabinet, box(108, 38, 1, '#263946'), 0, 3, 19);
  const drawer = attach(cabinet, group(), 0, 3, 19);
  attach(drawer, box(102, 3, 38, '#9c7c57'), 0, -13, -17);
  for (const side of [-1,1]) attach(drawer, box(3, 24, 38, '#bf9a6e'), side * 50, -1, -17);
  attach(drawer, box(104, 30, 4, '#7497a6'));
  attach(drawer, box(25, 3, 5, '#d1d8cf'), 0, 0, 5);
  tabletop(ctx);
  return ({door, drawer: extension}) => {
    hinge.rotation.y = door * 1.22;
    drawer.position.z = 22 + extension * 40;
  };
}

export function balanceScene(ctx) {
  const { root, at, box, cylinder, group } = ctx;
  tabletop(ctx);
  const base = at(group(), 200, 152, -20);
  root.add(base);
  base.rotation.x = .2;
  attach(base, box(86, 9, 40, '#40596b'), 0, -23);
  attach(base, cylinder(5, 14, 105, '#718b99'), 0, 31);
  const beam = at(box(221, 7, 12, '#45667b'), 200, 67, -4);
  root.add(beam);
  root.add(at(ctx.sphere(7, '#b58d4c'), 200, 67, 5));
  const pans = [-1, 1].map(() => {
    const g = group();
    root.add(g);
    for (const dir of [-1,1]) {
      const arm = attach(g, box(1.5, 66, 2, '#647883'), dir * 20, 26, -3);
      arm.rotation.z = dir * .62;
    }
    const dish = attach(g, cylinder(44, 37, 5, '#abbdc2'), 0, 1, -1);
    dish.rotation.x = .18;
    return g;
  });
  const weights = [1, 2, 1].map((m) => {
    const g = group();
    root.add(g);
    g.rotation.x = .16;
    attach(g, cylinder(12, 14, m === 2 ? 23 : 17, m === 2 ? '#b6813f' : '#cd9f56'), 0, -3);
    attach(g, cylinder(5, 5, 4, '#9b733b'), 0, m * 2 + 6);
    attach(g, ctx.label(String(m), { size: 8, color:'#392e22' }), 0, -3, 14);
    return g;
  });
  return ({angle}, positions, items, zones) => {
    beam.rotation.z = angle;
    zones.forEach((pan,i) => at(pans[i], pan.x, pan.y + 10, -3));
    items.forEach((item,i) => {
      const p = positions.get(item.id) ?? item;
      at(weights[i], p.x, p.y, 13);
    });
  };
}

export function materialsScene(ctx) {
  const {root, at, box} = ctx;
  tabletop(ctx);
  for (const x of [90, 200, 310]) {
    const block = at(box(72, 38, 30, '#8b9fa8'), x, 161, -12);
    block.rotation.x = .16;
    root.add(block);
  }
  const ring = torus(ctx,13,3,'#697982');
  ring.rotation.x = .67;
  root.add(ring);
  const alloy = at(box(48,5,29,'#b5c4cb'),200,130);
  alloy.rotation.set(.89,-.15,.08);
  root.add(alloy);
  const sheet = at(box(47, .8, 37,'#e5cc92'),310,130);
  sheet.rotation.set(.92,-.1,-.16);
  root.add(sheet);
  const magnet = barMagnet(ctx, 68, 17);
  root.add(magnet);
  return ({attracted}, positions, items) => {
    const p = positions.get('magnet') ?? items[0];
    at(magnet,p.x,p.y,18);
    at(ring,90 + 4*(attracted?.x ?? 0),130 + 2*(attracted?.y ?? 0),0);
  };
}

export function leverScene(ctx) {
  const { root, group, box, cylinder, at } = ctx;
  tabletop(ctx,183);
  const chest = at(group(),341,125,-9);
  root.add(chest);
  chest.rotation.x = .15;
  attach(chest,box(80,47,40,'#b68a5e'));
  for (const x of [-29,29]) attach(chest,box(5,47,42,'#526879'),x);
  const hinge = attach(chest,group(),41,25,0);
  attach(hinge,box(84,7,44,'#8b653f'),-42,0);
  const beam = group();
  root.add(beam);
  attach(beam,box(180,6,13,'#be915d'));
  attach(beam,box(21,8,15,'#366a70'),-80,0);
  const wedgeShape = new ctx.THREE.Shape();
  wedgeShape.moveTo(-22,-17); wedgeShape.lineTo(22,-17); wedgeShape.lineTo(0,24); wedgeShape.closePath();
  const wedge = new ctx.THREE.Mesh(new ctx.THREE.ExtrudeGeometry(wedgeShape,{depth:13,bevelEnabled:false}),ctx.material('#ad733d'));
  wedge.rotation.y = -.15;
  root.add(wedge);
  const fulcrum = ctx.sphere(3,'#b5bcbd');
  root.add(fulcrum);
  return ({beamMounted, supportMounted, arm, angle, lidAngle},positions,items) => {
    const support = positions.get('support') ?? items.find((i)=>i.id==='support');
    at(wedge,support.x,support.y,2);
    fulcrum.visible = supportMounted;
    at(fulcrum,support.x,support.y-24,12);
    if (beamMounted) {
      const a = angle * Math.PI/180, dx = 90 - arm * 6;
      at(beam,120 + arm * 6 + dx * Math.cos(a),100 - dx * Math.sin(a),14);
      beam.rotation.set(.17,0,a);
    } else {
      const p=positions.get('beam') ?? items.find((i)=>i.id==='beam');
      at(beam,p.x,p.y,14); beam.rotation.set(.17,0,0);
    }
    hinge.rotation.z = -lidAngle * Math.PI/180;
  };
}

export function magnetRailScene(ctx) {
  const {root, group, box, cylinder, at} = ctx;
  const table = at(group(), 200, compassScreenOrigin, -12);
  root.add(table);
  table.rotation.x = compassTilt;
  const { x, z } = magnetTray;
  attach(table, box(2 * x + 7, 6, 2 * z + 7, '#bacad0'), 0, -3);
  for (const side of [-1, 1]) {
    attach(table, box(4, 24, 2 * z + 8, '#526a77'), side * (x + 2), 12);
    attach(table, box(2 * x, 24, 4, '#526a77'), 0, 12, side * (z + 2));
  }
  for (let mark = -x + 10; mark < x; mark += 20) {
    attach(table, box(.5, .35, 2 * z, '#90a8af'), mark, .17);
  }
  for (let mark = -60; mark <= 60; mark += 20) {
    attach(table, box(2 * x, .35, .5, '#90a8af'), 0, .18, mark);
  }
  const guide = attach(table, box(2 * x, .6, 21, '#a1b4ce'), 0, .2);
  const bars = Array.from({ length: 2 }, () => {
    const bar = attach(table, group());
    for (const [side, pole, color] of [[-1, 'S', '#326c9e'], [1, 'N', '#bc5149']]) {
      attach(bar, box(magnetSize.x / 2, magnetSize.y, magnetSize.z, color), side * magnetSize.x / 4);
      attach(bar, ctx.label(pole, {size: 9, color: '#fff'}), side * magnetSize.x / 3, magnetSize.y / 2 + 1);
    }
    return bar;
  });
  const shadows = bars.map(() => attach(table, box(magnetSize.x, .2, magnetSize.z, '#849ba0'), 0, .4));
  const compass = attach(table, group());
  attach(compass, cylinder(21,20,6,'#536b77'));
  attach(compass, cylinder(18.5,18.5,1,'#f4f0d9'), 0, 3.4);
  for(let i=0;i<12;i++) {
    const a=i*Math.PI/6;
    const mark=attach(compass,box(1,.8,3,'#647378'),15*Math.sin(a),4.5,-15*Math.cos(a));
    mark.rotation.y=-a;
  }
  const needle=attach(compass,group(),0,5);
  for (const sign of [-1,1]) {
    const tip=attach(needle,cylinder(0,3.5,14,sign>0?'#b74143':'#426fa1',4),0,0,-sign*7);
    tip.rotation.x=-sign*Math.PI/2;
  }
  attach(table,ctx.label('↑ 북쪽',{size:8}),-163,1,-55);
  return ({bars: poses,guided,compass:point,bearing,magnetsPresent}) => {
    guide.visible = guided;
    bars.forEach((bar, i) => {
      const pose = poses[i];
      bar.visible = magnetsPresent;
      bar.position.set(pose.x, pose.y, pose.z);
      bar.rotation.y = -pose.northAngle;
      shadows[i].visible = magnetsPresent && pose.y > magnetSize.y / 2 + 1;
      shadows[i].position.set(pose.x, .4, pose.z);
      shadows[i].rotation.y = bar.rotation.y;
    });
    compass.position.set(point.x,point.y,point.z);
    needle.rotation.y=-bearing*Math.PI/180;
  };
}
