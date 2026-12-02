import { follow, modelTools } from './grade4Model.js';

const orbitXY = p => ({ x: 200 - 125 * Math.cos(p * Math.PI / 4), y: 100 - 68 * Math.sin(p * Math.PI / 4) });

export function orbitScene(ctx) {
  const m = modelTools(ctx);
  const base = m.stand(200, 100, -25, 0);
  m.slab(base, 396, 195, 3, '#24394d');
  const path = Array.from({ length: 48 }, (_, i) => {
    const p = orbitXY(i / 6);
    return [p.x - 200, 100 - p.y, 3];
  });
  m.rod(base, path, .9, '#88a5b7', true);
  for (let i = 0; i < 8; i++) {
    const p = orbitXY(i);
    m.oval(base, 2.1, 2.1, 1.5, '#d5e1e9', p.x - 200, 100 - p.y, 5);
  }
  for (const yy of [-17, 0, 17]) {
    m.slab(base, 32, 1.3, 1.6, '#f0bb63', -164, yy, 5);
    m.profile(base, [[0, 3.6], [7, 0], [0, -3.6]], 2, '#f0bb63', -148, yy, 5);
  }
  m.tag(base, '햇빛', 28, 9, -164, 29, 6);
  const earth = m.stand(200, 100, 5, .12);
  m.oval(earth, 25, 25, 25, '#467caa');
  for (const [x, y, z, rx, ry, a] of [[-8, 7, 20, 11, 7, .3], [0, -5, 23, 6, 10, -.3], [12, 9, 19, 7, 5, -.4], [-16, -2, 16, 5, 5, 0]]) {
    m.oval(earth, rx, ry, 2, '#78a385', x, y, z).rotation.z = a;
  }
  m.tag(base, '지구', 24, 8, 0, -34, 6);
  const moon = m.stand(75, 100, 8, 0);
  m.oval(moon, 12, 12, 12, '#b9b7a4');
  [[-4, 4], [4, 2], [-1, -5]].forEach(([x, y]) => m.oval(moon, 2.1, 1.7, .65, '#969689', x, y, Math.sqrt(144 - x * x - y * y) - .3));
  return s => {
    const p = orbitXY(s.phase);
    ctx.at(moon, p.x, p.y, 8);
  };
}

// The light vector is expressed in the Earth observer's frame, so the same
// orbital angle used for the activity also determines the visible terminator.
export function lunarViewScene(ctx) {
  const m = modelTools(ctx);
  const g = m.stand(200, 100, 3, 0);
  const uniform = { value: new ctx.THREE.Vector3(-1, 0, 0) };
  const mat = new ctx.THREE.ShaderMaterial({
    uniforms: { sun: uniform },
    vertexShader: `varying vec3 surface; void main(){ surface=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 surface; uniform vec3 sun; void main(){
      vec3 n=normalize(surface); float light=dot(n,sun);
      float maria=.08*smoothstep(.40,.95,cos(n.x*13.+n.y*7.)*sin(n.y*12.-n.z*2.));
      float grain=.014*sin(n.x*118.+n.y*80.)*cos(n.z*60.);
      vec3 c=vec3(.77,.77,.72)*(1.-maria+grain);
      gl_FragColor=vec4(c*(.035+.965*pow(max(light,0.),.52)),1.);
      #include <colorspace_fragment>
    }`
  });
  m.add(g, new ctx.THREE.Mesh(new ctx.THREE.SphereGeometry(87, 72, 44), mat));
  return s => { const a = s.phase * Math.PI / 4; uniform.value.set(Math.sin(a), 0, -Math.cos(a)); };
}

export function eyepieceScene(ctx) {
  const m = modelTools(ctx), g = m.stand(200, 100, 4, 0);
  const ring = m.round(g, 88, 88, 4, '#496971'); ring.rotation.x = Math.PI / 2;
  const well = m.oval(g, 83, 83, 3, '#dcead8', 0, 0, 4);
  const algae = m.group(), swimmers = m.group(); g.add(algae, swimmers);
  for (let i = 0; i < 4; i++) {
    const strand = m.group(); algae.add(strand);
    strand.position.set(-52 + 35 * i, Math.sin(i * 1.4) * 11, 12);
    strand.rotation.z = (i - 1.6) * .18;
    for (let n = -2; n <= 2; n++) {
      const x = 2 * Math.sin(n * .9 + i), y = n * 17;
      const cell = m.oval(strand, 5, 9, 4, '#78aa76', x, y);
      cell.rotation.z = -.16 * Math.cos(n + i);
      m.rod(strand, [[-3 + x, y - 6, 3], [x + 2, y - 2, 4], [x - 2, y + 2, 4], [x + 3, y + 6, 3]], .75, '#3f794e');
    }
  }
  for (const [x, y, a] of [[-36, 26, .72], [25, -24, -.4], [31, 34, -1.03], [-32, -24, .62]]) {
    const swimmer = m.group(); swimmers.add(swimmer); swimmer.position.set(x, y, 12); swimmer.rotation.z = a;
    m.oval(swimmer, 9, 18, 5, '#9aa47a'); m.oval(swimmer, 3.7, 5.3, 2, '#697c5a', -.8, 1, 4.2);
    for (let j = 0; j < 20; j++) { const t = j * Math.PI / 10, ax = 9 * Math.cos(t), ay = 17 * Math.sin(t); m.rod(swimmer, [[ax, ay, 0], [ax * 1.2 + 1, ay * 1.16, 0]], .43, '#a6ae87'); }
  }
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  return s => {
    algae.visible = s.placed === 'algae'; swimmers.visible = s.placed === 'swimmers';
    well.material = ctx.material(s.placed ? '#dfeadb' : '#c9d6ce');
    const zoom = s.enlarged && s.hasScope ? 1.1 : 1;
    algae.scale.setScalar(zoom); swimmers.scale.setScalar(zoom);
    if (swimmers.visible) {
      const t = reduceMotion.matches ? 0 : performance.now() / 1700;
      swimmers.children.forEach((organism, i) => {
        organism.position.x = [-36, 25, 31, -32][i] + Math.sin(t + i) * 4;
        organism.position.y = [26, -24, 34, -24][i] + Math.cos(t + i * .8) * 3;
        organism.rotation.z = [.72, -.4, -1.03, .62][i] + Math.sin(t * .8 + i) * .17;
      });
      if (!reduceMotion.matches && !document.hidden) ctx.invalidate();
    }
  };
}

const pondPositions = { grass: [44, 114], grasshopper: [148, 114], frog: [256, 56], snake: [352, 56], sparrow: [316, 152] };

function buildAnimal(m, id, g) {
  const joint = (pts, r, c) => m.rod(g, pts, r, c);
  const eye = (x, y, z, r = 1.4) => m.oval(g, r, r, r, '#28373a', x, y, z);
  if (id === 'grass') {
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4, l = 11 + i % 5 * 2.6, dx = Math.cos(a) * 11;
      m.profile(g, [[-1.9, 0], [dx * .32, l * .7], [dx, l], [dx * .62, l * .36], [1.9, 0]], 1.2, i % 2 ? '#659552' : '#77a962', Math.sin(a) * 8, -10, Math.cos(a) * 7);
    }
  } else if (id === 'grasshopper') {
    m.oval(g, 15, 5, 4.5, '#82933f'); m.oval(g, 5.3, 6, 5.5, '#a7b856', 13, 4, 0);
    m.oval(g, 11, 2.7, 4, '#617939', -2, 2, 4).rotation.z = -.16;
    eye(15, 5.5, 4);
    for (const z of [-4, 4]) {
      joint([[0, -1, z], [-8, 8, z * 1.5], [-15, -9, z * 1.6], [-20, -9, z * 1.6]], 1.3, '#5d7438');
      joint([[6, 0, z], [9, -7, z * 1.4], [14, -8, z * 1.5]], .9, '#657d3c');
      joint([[14, 7, z], [20, 13, z * 1.6], [23, 16, z * 1.3]], .5, '#48552f');
    }
  } else if (id === 'frog') {
    m.oval(g, 12, 8, 7, '#729d58', -2, 0, 0); m.oval(g, 9, 6.2, 7, '#85b36d', 7, 3, 0);
    for (const z of [-5.1, 5.1]) {
      m.oval(g, 3.1, 3.5, 2.9, '#92b967', 9, 7.2, z); eye(9.7, 7.9, z * 1.38, 1.45);
      m.oval(g, 7, 4, 4, '#678b4d', -9, -3, z * .95).rotation.z = .42;
      joint([[4, 0, z], [9, -7, z * 1.25], [14, -7.7, z * 1.32]], 1.2, '#8bac62');
    }
  } else if (id === 'snake') {
    joint([[-17, -4, 0], [-12, 3, -2], [-4, 1, 0], [0, -7, 1], [8, -6, -1], [11, 4, 1], [15, 6, 2]], 2.7, '#87914d');
    m.oval(g, 5.6, 3.8, 4, '#9aa257', 16, 6, 2); eye(17.6, 7.4, 5, 1);
    joint([[20.7, 5, 2], [24, 5, 2]], .45, '#bf6e65');
  } else {
    m.oval(g, 11, 8, 7, '#a28864');
    m.oval(g, 7.2, 7.5, 6.2, '#726557', 7, 8); eye(9.4, 9.6, 4.8);
    m.profile(g, [[0, 4], [9, 0], [0, -2]], 4, '#b79255', 12, 7);
    m.oval(g, 8, 4.5, 2.4, '#796a55', -2, 1, 5.6).rotation.z = .25;
    m.profile(g, [[0, 3], [-14, 8], [-9, -2], [0, -3]], 4, '#6b6355', -8, 0);
    for (const x of [-4, 4]) joint([[x, -6, 0], [x, -11, 1], [x + 4, -11, 3]], .8, '#846b4d');
  }
}

export function foodWebScene(ctx) {
  const m = modelTools(ctx);
  const base = m.stand(200, 101, -33, .13);
  m.slab(base, 393, 188, 8, '#8baf9b');
  m.oval(base, 122, 54, 6, '#699da8', -24, 9, 4);
  const actors = {};
  for (const [id, [x, y]] of Object.entries(pondPositions)) {
    const g = m.stand(x, y, 6, .13);
    const pad = m.round(g, 23, 24, 4, '#c0c2a1', 0, -12); pad.scale.z = .67;
    buildAnimal(m, id, g);
    actors[id] = g;
  }
  function arrow(color) {
    const g = m.stand(0, 0, -1, 0); const shaft = m.slab(g, 1, 2.1, 1.7, color);
    const head = m.profile(g, [[-5, 3.8], [2, 0], [-5, -3.8]], 2.8, color);
    return { g, shaft, head };
  }
  const arrows = Array.from({ length: 5 }, () => arrow('#394f43'));
  const preview = arrow('#edac4f');
  function place(a, from, to, pad) {
    const dx = to[0] - from[0], dy = from[1] - to[1], d = Math.hypot(dx, dy);
    a.g.visible = d > pad + 21;
    if (!a.g.visible) return;
    ctx.at(a.g, from[0], from[1], 0); a.g.rotation.z = Math.atan2(dy, dx);
    const len = d - 20 - pad;
    a.shaft.scale.x = len; a.shaft.position.x = 20 + len / 2; a.head.position.x = d - pad;
  }
  return s => {
    arrows.forEach((a, i) => { const pair = s.edges[i]; if (pair) place(a, pondPositions[pair[0]], pondPositions[pair[1]], 21); else a.g.visible = false; });
    preview.g.visible = !!s.link;
    if (s.link) place(preview, pondPositions[s.link.from], [s.link.x, s.link.y], 0);
    for (const [id, g] of Object.entries(actors)) g.scale.setScalar(s.selected === id ? 1.08 : 1);
  };
}

export function shoreScene(ctx) {
  const m = modelTools(ctx);
  const g = m.stand(0, 200, -9, .10);
  m.profile(g, [[3, 10], [3, 15], [100, 19], [156, 33], [202, 47.4], [227, 47.4], [271, 91], [294, 126.6], [383, 126.6], [394, 133], [394, 10]], 50, '#bb9d70');
  m.slab(g, 92, 3.2, 48, '#88a46b', 339, 128);
  m.slab(g, 34, 3, 12, '#a99f83', 208, 48, 16);
  const house = m.stand(338, 73, 8, .12);
  m.slab(house, 37, 20, 22, '#ede3c5', 0, 11);
  m.profile(house, [[-22, 0], [0, 13], [22, 0]], 29, '#b37353', 0, 21);
  m.slab(house, 6, 11, 1, '#756856', 0, 5, 11.2);
  [-11, 11].forEach(x => m.slab(house, 5.6, 6, 1, '#73a2af', x, 12, 11.4));
  const waterSurface = m.slab(g, 389, 1, 53, '#72afc4');
  const side = m.slab(g, 389, 1, 1, '#6da8bf', 199, 0, 27);
  side.material = new ctx.THREE.MeshStandardMaterial({ color: '#5b9fb6', transparent: true, opacity: .42, depthWrite: false });
  const buoy = m.stand(83, 179, 15, .12);
  m.oval(buoy, 10, 6.6, 8, '#f09c44'); m.rim(buoy, 8.6, 1.4, '#e8e5d2');
  m.round(buoy, 1.3, 1.3, 8, '#dca655', 0, 8);
  const staff = m.stand(24, 107, 23, .06);
  m.slab(staff, 4, 151, 4, '#ddd8c5');
  [0, 3, 6, 9, 12, 14].forEach(t => m.slab(staff, 6, 1.1, 2, '#455d64', 3, -72 + t * 8.8, 3));
  return (s) => {
    const yy = 21 + s.level * 8.8;
    waterSurface.position.set(199, yy, 0); waterSurface.scale.z = 1;
    // Only the front face overlaps the terrain. The top ends where it meets land.
    const coast = [[3, 15], [100, 19], [156, 33], [202, 47.4], [227, 47.4], [271, 91], [294, 126.6], [383, 126.6], [394, 133]];
    let edge = 394;
    for (let i = 1; i < coast.length; i++) { const [a, b] = [coast[i - 1], coast[i]]; if (yy <= b[1] && b[1] > a[1]) { edge = a[0] + (b[0] - a[0]) * (yy - a[1]) / (b[1] - a[1]); break; } }
    waterSurface.scale.x = Math.max(.01, (edge - 3) / 389);
    waterSurface.position.x = (edge + 3) / 2;
    side.scale.y = yy - 10; side.position.y = (yy + 10) / 2;
    ctx.at(buoy, 83, 200 - yy, 19);
  };
}
