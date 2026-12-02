import { meshTools } from './grade3Meshes.js';

export function instrumentScene(ctx) {
  const h = meshTools(ctx), { T, group, place, box, cyl, ell, rod, mesh, profile } = h;
  const drum = place(group(), 222, 81, -4);
  drum.rotation.x = .45;
  cyl(drum, 33, 30, 32, '#ba7547', 0, -16);
  cyl(drum, 34, 34, 4, '#586b75', 0, -31);
  cyl(drum, 34, 34, 3, '#72808a', 0, 0);
  const skin = cyl(drum, 31.5, 31.5, 2, '#e9d9ad', 0, 1.4);
  for (let i = 0; i < 10; i++) {
    const theta = i * Math.PI / 5, next = theta + Math.PI / 10;
    rod(drum, [33 * Math.cos(theta), -1, 33 * Math.sin(theta)], [30 * Math.cos(next), -30, 30 * Math.sin(next)], .85, '#cfbb86');
  }
  const paper = [
    [10, 1],
    [-9, -5],
    [4, -12]
  ].map(([x, z], i) => {
    const scrap = box(drum, 4.5 + i, 1, 3.2, '#f6f0d9', x, 3, z);
    scrap.rotation.y = i;
    return scrap;
  });
  const bell = place(group(), 222, 82, -2);
  bell.rotation.x = -.15;
  const stand = place(group(), 222, 116, -9);
  cyl(stand, 24, 26, 4, '#526d77');
  rod(stand, [-20, 2, -4], [-20, 57, -4], 2, '#617d87');
  rod(stand, [-20, 57, -4], [0, 57, -4], 2, '#617d87');
  const bellBody = group(bell);
  mesh(bellBody, new T.LatheGeometry([
    [2, 22],
    [6, 19],
    [9, 14],
    [11, 3],
    [16, -9],
    [20, -12],
    [21, -15],
    [18, -15],
    [14, -11],
    [9, 1],
    [7, 11],
    [3, 15]
  ].map(([x, y]) => new T.Vector2(x, y)), 40), '#d4aa51');
  ell(bellBody, 3, 4.4, 3, '#907444', 0, -13, 0);
  rod(bell, [0, 19, -4], [0, 24, -4], 1.1, '#566c73');
  const guitar = place(group(), 200, 94, 2);
  guitar.rotation.x = .2;
  const outline = [
    [-82, 0],
    [-85, 16],
    [-80, 31],
    [-68, 40],
    [-49, 40],
    [-36, 31],
    [-25, 26],
    [-12, 31],
    [1, 27],
    [10, 15],
    [13, 0],
    [9, -17],
    [-1, -29],
    [-14, -32],
    [-29, -26],
    [-40, -33],
    [-55, -40],
    [-70, -38],
    [-82, -20]
  ];
  profile(guitar, outline, 12, '#b37c46', 2);
  const top = profile(guitar, outline, 1, '#d9ae6c', .75);
  top.position.z = 7;
  const hole = cyl(guitar, 11, 11, 1, '#564b3f', -20, 0, 8.2);
  hole.rotation.x = Math.PI / 2;
  box(guitar, 85, 14, 6, '#8d6847', 51, 0, 2);
  box(guitar, 87, 12, 2, '#7d634a', 51, 0, 6);
  box(guitar, 26, 19, 8, '#bf9158', 105, 0, 2);
  box(guitar, 5, 17, 2, '#735c49', -59, 0, 8);
  for (let j = 0; j < 10; j++) box(guitar, 1, 12, 1, '#c4b99d', 14 + j * 8, 0, 7.6);
  for (let j = 0; j < 3; j++) for (const side of [-1, 1]) ell(guitar, 2.7, 3.2, 2, '#bcc7c6', 96 + j * 7.5, side * 10.5, 2);
  const strings = [-4, 0, 4].map((y) => ({
    y,
    parts: [cyl(guitar, .57, .57, 1, '#f2e5ba'), cyl(guitar, .57, .57, 1, '#f2e5ba')]
  }));
  const mallet = group();
  const stick = group(mallet);
  stick.rotation.z = -.7;
  cyl(stick, 1.8, 2.5, 32, '#a67c55', 0, -2);
  ell(stick, 6, 6, 6, '#d19754', 0, 15);
  let previous, started;
  return ({ selected, count, active, deflection }, positions, items) => {
    if (count !== previous) {
      previous = count;
      started = performance.now();
    }
    const elapsed = (performance.now() - started) / 1e3;
    const oscillation = active && elapsed < 1.5 ? Math.exp(-3.3 * elapsed) * Math.sin(elapsed * 39) : 0;
    drum.visible = selected === 'drum';
    bell.visible = stand.visible = selected === 'bell';
    guitar.visible = selected === 'string';
    mallet.visible = !guitar.visible;
    if (!guitar.visible) h.align(mallet, positions, items, 'mallet');
    skin.position.y = 1.4 + oscillation * 1.9;
    paper.forEach((o, i) => {
      o.position.y = 3 + Math.abs(oscillation) * (9 + i * 2);
      o.rotation.z = oscillation * .42;
    });
    bellBody.rotation.z = oscillation * .12;
    for (const { parts, y } of strings) {
      const points = [
        new T.Vector3(-58, y, 9.5),
        new T.Vector3(-5, y - (deflection * 1.4 || oscillation * 6), 10),
        new T.Vector3(108, y, 9.5)
      ];
      parts.forEach((p, i) => {
        const a = points[i], b = points[i + 1], d = b.clone().sub(a);
        p.position.copy(a).lerp(b, .5);
        p.scale.y = d.length();
        p.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
      });
    }
    if (active && !deflection && elapsed < 1.5) ctx.invalidate();
  };
}
