import { boardPoint, partSize } from './upperLabModel.js';

const colorFor = {
  ball: '#df9060', block: '#516d79', container: '#7ec7d9', liquid: '#3da7d0',
  lens: '#78d6dd', mirror: '#a4bfcc', lamp: '#f8c05d', probe: '#537e92',
  card: '#ddd3ab', wheel: '#657784', wire: '#526979', layer: '#bf9663', beam: '#f2b455',
};

export function upperColor(part) {
  return part.color ?? colorFor[part.kind] ?? colorFor.block;
}

// Keep visual variants separate from the kinds used for sizing and drag targets.
function apparatus(piece, onTrack) {
  const { label = '', kind = 'block' } = piece;
  if (piece.to) return kind;
  if (label === '수레' || onTrack && kind === 'block' && !piece.id && piece.height === 5) return 'cart';
  if (kind === 'block' && /전지/.test(label)) return label.includes('1.5 V') ? 'horizontalCell' : 'cell';
  if (kind === 'probe') {
    if (/온도계|온도 탐침/.test(label)) return 'thermometer';
    if (/스포이트/.test(label)) return 'dropper';
    if (/피스톤/.test(label)) return 'piston';
    if (/집게/.test(label)) return 'clip';
    if (/막대/.test(label)) return 'rod';
    if (/측량자|경계 자/.test(label)) return 'ruler';
    if (/관찰 붓/.test(label)) return 'brush';
  }
  if (kind === 'container') {
    if (/주사기/.test(label)) return 'syringe';
    if (/숟가락/.test(label)) return 'spoon';
    if (/비커|눈금 물통|우량계/.test(label)) return 'beaker';
    if (/코일/.test(label)) return label.startsWith('20') ? 'coil20' : 'coil10';
  }
  if (label === '막대자석') return 'magnet';
  if (label === '가열판') return 'hotplate';
  if (label === '태양') return 'ball';
  if (/손전등/.test(label)) return 'torch';
  return kind;
}

export function upperLabScene({ THREE, root, at, box, sphere, cylinder }) {
  const objects = new Map();

  function makeObject(kind) {
    const model = new THREE.Group();
    const faces = [];
    function add(mesh, x = 0, y = 0, z = 0, primary = false) {
      mesh.material = mesh.material.clone();
      mesh.position.set(x, y, z);
      model.add(mesh);
      faces.push([mesh.material, primary]);
      return mesh;
    }
    const rim = '#7391a1';
    const dark = '#354e5b';
    const ivory = '#f0ebd6';
    const steel = '#c5d7df';
    const base = colorFor[kind] ?? colorFor.block;
    switch (kind) {
      case 'cart':
        add(box(18, 10, 11, base), 0, 2, 0, true);
        add(box(19, 3, 12, dark), 0, -2);
        for (const x of [-6, 6]) for (const z of [-6, 6]) {
          // Cart bodies are about 2.4 times wider than tall on the board.
          const tire = add(cylinder(5, 5, 2.5, '#293943'), x, -5, z);
          tire.rotateX(Math.PI / 2);
          tire.scale.x = .42;
          const hub = add(cylinder(2, 2, 3, steel), x, -5, z);
          hub.rotateX(Math.PI / 2);
          hub.scale.x = .42;
        }
        break;
      case 'cell':
      case 'horizontalCell': {
        add(cylinder(7, 7, 16, base), 0, 0, 0, true);
        add(cylinder(7.1, 7.1, 5, '#dcaa69'), 0, 5.5);
        for (const y of [-8, 8]) add(cylinder(6.9, 6.9, 1, steel), 0, y);
        add(cylinder(2.5, 2.7, 1.5, steel), 0, 9);
        const minus = add(box(3.8, .7, .5, ivory), 0, -5, 7.1);
        add(box(3.8, .7, .5, dark), 0, 5, 7.1);
        add(box(.8, 3.3, .5, dark), 0, 5, 7.1);
        if (kind === 'horizontalCell') {
          const axis = new THREE.Group();
          axis.add(...model.children);
          axis.rotation.z = -Math.PI / 2;
          // Keep the negative sign horizontal after turning the cell.
          minus.rotation.z = Math.PI / 2;
          model.add(axis);
        }
        break;
      }
      case 'clip':
        add(cylinder(4.5, 3.5, 10, base), 0, 4, 0, true);
        for (const side of [-1, 1]) add(box(2, 9, 2, steel), side * 1.6, -4).rotateZ(-side * .16);
        add(sphere(2, dark), 0, -1, 1);
        break;
      case 'thermometer':
        // Digital probe. The changing numeric reading is shown by the lab.
        add(box(8, 9, 4, base), 0, 5, 0, true);
        add(box(6, 3.5, .5, '#b9dfc9'), 0, 6, 2.2);
        add(sphere(.85, '#c94338'), 0, 2.5, 2);
        add(cylinder(.72, .72, 10, steel), 0, -4);
        add(sphere(.74, dark), 0, -9);
        break;
      case 'dropper':
        add(sphere(5, base), 0, 6, 0, true).scale.y = .78;
        add(cylinder(4, 4, 1.5, dark), 0, 3);
        add(cylinder(2.1, 2.1, 9, '#96ccdb'), 0, -2).material.userData.alpha = .72;
        add(cylinder(2.1, .48, 3.5, '#85bfd4'), 0, -8);
        break;
      case 'piston':
        add(cylinder(9, 9, 1.5, base), 0, 9, 0, true);
        add(cylinder(2.2, 2.2, 15, steel));
        add(cylinder(8, 8, 2.5, dark), 0, -8);
        break;
      case 'syringe':
        add(cylinder(4.2, 4.2, 16, base), 0, 1, 0, true).material.userData.alpha = .35;
        add(box(17, .75, 3, steel), 0, 9);
        add(cylinder(4.2, 1, 1.5, steel), 0, -7.5);
        add(cylinder(1, 1, 2, steel), 0, -9);
        for (let i = 0; i <= 8; i++) add(box(i % 2 ? 1.6 : 2.6, .24, .2, dark), 1.4, 7 - i * 1.5, 4.2);
        break;
      case 'spoon':
        add(sphere(4, base), 5.5, 0, 0, true).scale.set(1, 1.35, .48);
        add(box(13, 2, 1.2, steel), -3, 0);
        break;
      case 'brush':
        add(cylinder(1.3, 2.1, 13, base), 0, 3, 0, true);
        add(cylinder(2.4, 2.6, 2, steel), 0, -4);
        add(cylinder(2.6, 4, 5, '#ad7439'), 0, -7.5);
        break;
      case 'ruler':
        add(box(7, 20, 1, base), 0, 0, 0, true);
        for (let i = -4; i <= 4; i++) add(box(i % 2 ? 2 : 3, .35, .2, ivory), -2, i * 2, .56);
        break;
      case 'rod':
        add(cylinder(1.65, 1.65, 20, base), 0, 0, 0, true);
        break;
      case 'magnet':
        add(box(10, 14, 10, base), -5, 0, 0, true);
        add(box(10, 14, 10, '#3670a8'), 5);
        break;
      case 'hotplate':
        add(box(19, 11, 16, base), 0, -2, 0, true);
        add(box(19, 3, 16, dark), 0, 5);
        add(cylinder(2.3, 2.3, 2, ivory), 5, -2, 8).rotateX(Math.PI / 2);
        break;
      case 'torch':
        add(cylinder(3.2, 3.2, 13, dark), -3).rotateZ(-Math.PI / 2);
        add(cylinder(6, 3.2, 5, rim), 6).rotateZ(-Math.PI / 2);
        add(cylinder(5.2, 5.2, 1, base), 9, 0, 0, true).rotateZ(-Math.PI / 2);
        break;
      case 'coil10':
      case 'coil20': {
        const turns = kind === 'coil10' ? 10 : 20;
        const path = new THREE.Curve();
        path.getPoint = t => {
          const angle = t * turns * 2 * Math.PI;
          return new THREE.Vector3(18 * t - 9, 6 * Math.sin(angle), 6 * Math.cos(angle));
        };
        add(new THREE.Mesh(new THREE.TubeGeometry(path, turns * 16, .36, 6),
          new THREE.MeshStandardMaterial({ color: '#c88746' })));
        break;
      }
      case 'ball':
        add(sphere(9, base), 0, 0, 0, true);
        break;
      case 'wheel':
        add(cylinder(9, 9, 6, base), 0, 0, 0, true).rotateX(Math.PI / 2);
        add(cylinder(4, 4, 7, rim), 0, 0, 0).rotateX(Math.PI / 2);
        break;
      case 'beaker':
      case 'container': {
        const wall = add(new THREE.Mesh(
          new THREE.CylinderGeometry(10, 8, 16, 28, 1, true),
          new THREE.MeshStandardMaterial({ color: base, side: THREE.DoubleSide }),
        ), 0, 0, 0, true);
        wall.material.transparent = true;
        wall.material.userData.alpha = .38;
        wall.material.depthWrite = false;
        add(cylinder(8, 8, 2, rim), 0, -8);
        const lip = add(new THREE.Mesh(new THREE.TorusGeometry(9.8, .48, 8, 32),
          new THREE.MeshStandardMaterial({ color: rim })), 0, 8);
        lip.rotateX(Math.PI / 2);
        if (kind === 'beaker') for (let i = -3; i <= 3; i++) {
          add(box(i % 2 ? 1.5 : 2.7, .23, .2, dark), 2, i * 2, 9 + i * .25);
        }
        break;
      }
      case 'liquid':
        add(cylinder(9, 8, 10, base)).material.userData.alpha = .8;
        faces[0][1] = true;
        break;
      case 'lens': {
        add(cylinder(8, 8, 3, rim)).rotateX(Math.PI / 2);
        const glass = add(sphere(7.5, base), 0, 0, 1, true);
        glass.scale.z = .35;
        glass.material.userData.alpha = .68;
        break;
      }
      case 'mirror':
        add(box(16, 16, 3, base), 0, .5, 0, true);
        add(box(16, 3, 8, dark), 0, -8);
        add(box(12.5, 12.5, 1, '#e1f2f5'), 0, 1, 2);
        break;
      case 'lamp':
        add(sphere(7, base), 0, 3, 1, true);
        add(cylinder(4, 4.4, 5, dark), 0, -3);
        add(cylinder(7, 7, 2, rim), 0, -8);
        break;
      case 'probe':
        add(box(10, 10, 6, base), 0, 3, 0, true);
        add(box(6, 3, 2, ivory), 0, 4, 3);
        add(cylinder(1.2, .9, 10, rim), 0, -5);
        break;
      case 'card':
        add(box(20, 16, 2, base), 0, 0, 0, true);
        for (const y of [-4, 0, 4]) add(box(12, .7, .3, rim), -1, y, 1.2);
        break;
      case 'layer':
        add(box(20, 20, 6, base), 0, 0, 0, true);
        add(box(19, 1.5, 6.2, ivory), 0, 5, 0);
        break;
      case 'beam':
      case 'wire':
        add(box(20, 16, kind === 'wire' ? 2 : 1, base), 0, 0, 0, true);
        break;
      default:
        add(box(19, 16, 10, base), 0, 0, 0, true);
        add(box(19.2, 1.7, 10.2, ivory), 0, -4, 0);
    }
    root.add(model);
    return { model, faces };
  }

  return ({ pieces }) => {
    for (const entry of objects.values()) entry.model.visible = false;
    const onTrack = pieces.some(p => p.label === '10 m 눈금길' || p.label === '제동 시험로');
    for (const [index, piece] of pieces.entries()) {
      const kind = apparatus(piece, onTrack);
      const key = (piece.id ?? 'output-' + index) + ':' + kind;
      if (!objects.has(key)) objects.set(key, makeObject(kind));
      const { model, faces } = objects.get(key);
      const [x, y] = boardPoint(piece.x, piece.y);
      const [width, height] = partSize(piece);
      model.visible = true;
      at(model, x, y, piece.depth ?? (piece.id ? 4 : 0));
      model.rotation.set(.14, -.26, -(piece.rotation ?? 0) * Math.PI / 180, 'ZYX');
      model.scale.set(width / 20, height / 20, Math.min(width, height) / 20);
      if (kind === 'cell') model.scale.x = model.scale.z = Math.min(width, height * .55) / 20;
      if (kind === 'syringe' || kind === 'piston') model.rotation.y = 0;
      if (piece.to) {
        const [endX, endY] = boardPoint(...piece.to);
        const dx = endX - x, dy = endY - y;
        at(model, x + dx / 2, y + dy / 2, piece.depth ?? 1);
        model.rotation.set(0, 0, -Math.atan2(dy, dx));
        model.scale.set(Math.hypot(dx, dy) / 20, (piece.height == null ? 3 : height) / 16, .6);
      }
      for (const [material, primary] of faces) {
        if (primary) material.color.set(upperColor(piece));
        const opacity = (piece.opacity ?? 1) * (material.userData.alpha ?? 1);
        const translucent = opacity < .99;
        if (material.transparent !== translucent) {
          material.transparent = translucent;
          material.depthWrite = !translucent;
          material.needsUpdate = true;
        }
        material.opacity = opacity;
      }
    }
  };
}
