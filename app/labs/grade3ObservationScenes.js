import { meshTools } from './grade3Meshes.js';
import { cupWaterSurfaceSpan } from '../physics/inverted-cup.js';

export function airCupScene(ctx) {
  ctx.enableClipping();
  const h = meshTools(ctx), { T, group, place, box, ell, cyl, mesh, glass } = h;
  const vessel = place(group(), 200, 174, -17);
  const aqua = glass('#62becd', .32), walls = glass('#a1c6da', .18);
  box(vessel, 244, 5, 68, '#5c777f', 0, 0);
  box(vessel, 235, 73, 60, aqua, 0, 38, -1);
  box(vessel, 235, 1.4, 60, glass('#66bdcf', .55), 0, 75, -1);
  for (const side of [-1, 1]) {
    box(vessel, 3, 101, 64, walls, side * 119, 51, 0);
    box(vessel, 2, 101, 2, '#9bb3bc', side * 119, 51, 31);
  }
  box(vessel, 240, 2, 2, '#859fa9', 0, 102, -31);
  box(vessel, 240, 101, 1, walls, 0, 51, 32);
  const cup = group(), tilted = group(cup);

  const shell = mesh(tilted, new T.CylinderGeometry(20, 25, 38, 40, 1, true), glass('#89bac8', .32));
  shell.renderOrder = 3;
  cyl(tilted, 20, 20, 2.4, glass('#99bfc7', .8), 0, 20);
  const ring = mesh(tilted, new T.TorusGeometry(25, 1.7, 10, 50), '#668d9c', 0, -19, 0);
  ring.rotation.x = Math.PI / 2;
  const tissue = ell(tilted, 11, 6, 7, '#faf0d4', 0, 11, 2);
  const wetTissue = ell(tilted, 11, 4.5, 7, '#7eacb5', 0, 11, 2);
  const below = new T.Plane(new T.Vector3(0,-1,0),0);
  const above = new T.Plane(new T.Vector3(0,1,0),0);
  const wetMat=glass('#248aa8',.58), airMat=glass('#f5faff',.42);
  wetMat.clippingPlanes=[below];
  airMat.clippingPlanes=[above];
  const insideGeometry=new T.CylinderGeometry(19,24,37,40);
  const pocket = mesh(tilted,insideGeometry,airMat);
  pocket.renderOrder = 2;
  const wetInside = mesh(tilted,insideGeometry,wetMat);
  wetInside.renderOrder = 1;
  const meniscus=box(ctx.root,1,1.25,1.2,'#306f86');
  const refill = group();
  const paper = box(refill, 21, 2, 16, '#efe2c2');
  paper.rotation.x = .65;
  paper.rotation.z = .22;
  const bubbles = Array.from({length:12},(_,i)=>ell(ctx.root,1.6+i%4*.36,1.6+i%4*.36,1.6+i%4*.36,glass('#e6f9ff',.9)));
  return ({pose,wet,airFraction,waterline,paper,spare,particles}) => {
    place(cup,pose.x*4,pose.y*2,8);
    cup.rotation.z=-pose.angle*Math.PI/180;
    tissue.visible=!wet;
    wetTissue.visible=wet;
    pocket.visible=waterline!==null && airFraction>.005;
    wetInside.visible=waterline!==null && airFraction<.998;
    const span=waterline!==null && wetInside.visible ? cupWaterSurfaceSpan(pose,waterline) : null;
    meniscus.visible=Boolean(span);
    if(waterline!==null){
      below.constant=200-waterline;
      above.constant=-(200-waterline);
      if(span){
        place(meniscus,(span[0]+span[1])/2,waterline,32);
        meniscus.scale.x=Math.max(.1,span[1]-span[0]-2);
      }
    }
    refill.visible=spare;
    place(refill,paper.x*4,paper.y*2,12);
    bubbles.forEach((bubble,i)=>{
      const sample=particles[i];
      bubble.visible=Boolean(sample);
      if(sample)place(bubble,sample.x+Math.sin(sample.age*10)*2,sample.y-45*sample.age,25);
    });
  };
}

export function tideScene(ctx) {
  const h = meshTools(ctx), { group, place, box, ell, cyl, profile, glass } = h;
  const land = place(group(), 15, 177, -6);
  land.rotation.x = .12;
  profile(land, [
    [0, 0],
    [344, 130],
    [368, 130],
    [368, -3],
    [0, -3]
  ], 56, '#b99869', .65);
  const water = group();
  const wedge = profile(water, [
    [0, 0],
    [1, 1],
    [0, 1]
  ], 1, glass('#4aa7bb', .72));
  wedge.scale.z = 57;
  [69, 61, 53, 45, 37].forEach((mark, i) => {
    const x = 15 + (92 - mark) * 344 / 68;
    const sh = ell(ctx.root, 4.6, 3.4, 3.3, i % 2 ? '#e0c7a5' : '#bd9e83');
    place(sh, x, 177 - (92 - mark) * 130 / 68 - 2, 19);
    sh.rotation.z = .25;
  });
  const buoy = group();
  cyl(buoy, 5, 8, 10, '#dd8a42', 0, 5);
  cyl(buoy, 8, 3, 8, '#edb568', 0, -4);
  cyl(buoy, 1, 1, 9, '#4c6973', 0, 13);
  const gauge = place(group(), 45, 178, -23);
  box(gauge, 6, 130, 5, '#ded0a9', 0, 65);
  const ticks = group(gauge);
  for (let i = 1; i <= 5; i++) box(ticks, 5, 1, 1, '#556b71', 1, (92 - (81 - 9 * i)) * 130 / 68, 3);
  return ({ surface, ruler }) => {
    const rise = (92 - surface) * 130 / 68;
    const atY = 177 - rise;
    place(water, 15, 177, 14);
    wedge.scale.x = rise * 344 / 130;
    wedge.scale.y = rise;
    place(buoy, 65, atY, 26);
    ticks.visible = ruler;
  };
}

function uprightBust(h, top) {
  const { ell, cyl } = h;
  cyl(top, 13, 21, 22, '#699b9e', 0, -7);
  ell(top, 12, 15, 11, '#d6a282', 0, 16);
  ell(top, 4.6, 3.3, 4, '#d6a282', 10, 14, 4);
  ell(top, 1.5, 1.5, 1.5, '#343d48', 8, 19, 7);
  ell(top, 12, 6.8, 11, '#60524b', -1, 25, -.5);
}

function washHand(h, top) {
  const { ell, rod } = h;
  ell(top, 9, 9, 4, '#d8aa88', 0, -2);
  for (let i = 0; i < 4; i++) rod(top, [-6 + i * 4, 3, 0], [-7 + i * 4.7, 13 + 3 * Math.sin(i * .85), 1], 1.85, '#d8aa88');
  rod(top, [-6, -3, 0], [-14, 5, 1], 2.8, '#d8aa88');
}

export function preventionScene(ctx) {
  const h = meshTools(ctx), { group, place, box, ell, cyl, rod, text } = h;
  [68, 201, 333].forEach((x) => {
    const g = place(group(), x, 85, -5);
    g.rotation.x = .25;
    cyl(g, 31, 34, 4, '#b2c2bd');
  });
  const contact = group(), cough = group();
  const shapes = (parent) => [68, 201, 333].map((x) => place(group(parent), x, 72, 4));
  const [toy, hand, apple] = shapes(contact);
  for (const [x, y, c] of [
    [-7, 0, '#dda449'],
    [8, 0, '#6c9d97'],
    [0, 12, '#cc8056']
  ]) {
    const cube = box(toy, 14, 13, 13, c, x, y);
    cube.rotation.y = .32;
  }
  washHand(h, hand);
  ell(apple, 13, 13, 11, '#c96557');
  rod(apple, [0, 11, 0], [3, 18, -1], 1.2, '#765e40');
  ell(apple, 6, 2.5, 2.2, '#739063', 7, 14, 1);
  const [face, drops, chair] = shapes(cough);
  uprightBust(h, face);
  for (let i = 0; i < 5; i++) ell(drops, 3, 2.4, 2.4, '#70a8b6', -16 + i * 8, Math.sin(i * 1.8) * 6);
  box(chair, 25, 4, 16, '#ba915a', 0, -1);
  box(chair, 24, 17, 3, '#bd9a65', 0, 12, -6);
  for (const x of [-9, 9]) for (const z of [-5, 5]) rod(chair, [x, 0, z], [x * 1.1, -13, z], 1.3, '#556d74');
  for (const [i, v] of ['공용 블록', '손', '간식'].entries()) text(contact, v, [68, 201, 333][i], 96, 20, 7);
  for (const [i, v] of ['기침', '침방울', '가까운 자리'].entries()) text(cough, v, [68, 201, 333][i], 96, 20, 7);
  const holder = place(group(), 325, 157, -7);
  holder.rotation.x = .35;
  box(holder, 68, 4, 31, '#bbccc5');
  const tool = group(), soap = group(tool), sleeve = group(tool);
  ell(soap, 16, 7, 10, '#7eb8b2');
  ell(soap, 8.5, 1, 4, '#aed2ce', 0, 6, 0);
  const arm = cyl(sleeve, 8, 11, 27, '#809bb0');
  arm.rotation.z = -.7;
  const cuff = cyl(sleeve, 8.5, 8.5, 4, '#53788c', 9, 10, 0);
  cuff.rotation.z = -.7;
  const marker = ell(ctx.root, 3.7, 3.7, 3.7, '#d59143');
  let previous, started;
  return ({ selected, protectedPath, count, run }, pos, items) => {
    contact.visible = soap.visible = selected === 'contact';
    cough.visible = sleeve.visible = !contact.visible;
    h.align(tool, pos, items, 'barrier');
    if (previous !== count) {
      previous = count;
      started = performance.now();
    }
    const t = Math.min(1, (performance.now() - started) / 1050);
    const end = protectedPath ? contact.visible ? 201 : 99 : 333;
    place(marker, 68 + (end - 68) * t, 72 - 21 * Math.sin(t * Math.PI), 33);
    marker.visible = Boolean(run);
    if (t < 1 && run) ctx.invalidate();
  };
}

export function rulerScene(ctx) {
  const h = meshTools(ctx), { group, place, box, cyl, rod } = h;
  const desk = place(group(), 66, 120, -7);
  desk.rotation.x = .22;
  box(desk, 120, 17, 52, '#a88761');
  for (const x of [-48, 48]) box(desk, 7, 50, 7, '#647580', x, -29, 14);
  const anchor = place(group(), 133, 104, 4);
  anchor.rotation.x = .18;
  box(anchor, 74, 3, 13, '#dbac59', -37);
  box(anchor, 12, 7, 22, '#627e85', -8, 5);
  cyl(anchor, 3, 3, 9, '#4a626a', -8, 12);
  for (let i = 1; i < 7; i++) box(anchor, .65, 1, 5, '#76694f', -i * 10, 2, 4);
  const n = 20;
  const segments = Array.from({ length: n }, (_, i) => {
    const joint = group(anchor);
    const wood = box(joint, 1, 3.2, 13, '#dfa848', .5);
    const mark = box(joint, .8, 1, i % 2 ? 3.4 : 5.1, '#705e3e', 0, 1.9, 4);
    return {
      joint,
      wood,
      mark
    };
  });
  let last, started;
  return ({ length, deflection, pull, beat, plucks, ringing, held }) => {
    if (plucks !== last) {
      last = plucks;
      started = performance.now();
    }
    const t = (performance.now() - started) / 1e3;
    const A = held ? deflection : ringing && t < 1.4 ? pull * 1.85 * Math.exp(-3.4 * t) * Math.sin(2 * Math.PI * t / beat) : 0;
    const span = 15 * length;
    segments.forEach(({ joint, wood }, i) => {
      const u = i / n, v = (i + 1) / n;
      const deflect = (q) => -A * q * q * (3 - q) / 2;
      const y = deflect(u), delta = deflect(v) - y, dx = span / n;
      joint.position.set(span * u, y, 0);
      joint.rotation.z = Math.atan2(delta, dx);
      const len = Math.hypot(dx, delta) + .12;
      wood.scale.x = len;
      wood.position.x = len / 2;
    });
    if (ringing && !held && t < 1.4) ctx.invalidate();
  };
}
