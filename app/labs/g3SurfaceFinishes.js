import * as THREE from 'three';

// Maps are shared inside a single scene. Generate only the finishes used by its GLB.
function surfaceMap(kind) {
  const size = 256;
  const bytes = new Uint8Array(size * size * 4);
  let seed = 3917;
  const noise = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
  for (let y = 0; y < size; y++) {
    const line = noise();
    for (let x = 0; x < size; x++) {
      const u = x * Math.PI / 128, v = y * Math.PI / 128;
      const speck = noise();
      let tone;
      switch (kind) {
        case 'timber': {
          const ring = 19*v + 2*Math.sin(u+v) + .6*Math.cos(5*u+v);
          tone = 220 + 15*Math.sin(ring) + 9*Math.cos(3*ring) + 15*line + 7*speck;
          break;
        }
        case 'weave':
          tone = 208 + 20*Math.sin(64*u)*Math.cos(64*v) + 32*speck;
          break;
        case 'soil':
          tone = 132 + 24*Math.sin(16*u+Math.cos(15*v)) + 98*speck;
          break;
        case 'metal':
          tone = 221 + 24*line + 10*speck;
          break;
        case 'coat':
          tone = 208 + 21*Math.cos(54*u + 3*Math.sin(6*v+u)) + 25*speck;
          break;
        default:
          tone = 217 + 11*Math.sin(7*u+Math.sin(13*v)) + 25*speck;
      }
      const i = 4 * (y*size+x);
      bytes[i] = bytes[i+1] = bytes[i+2] = Math.min(255, tone);
      bytes[i+3] = 255;
    }
  }
  const map = new THREE.DataTexture(bytes, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

const finishes = [
  [/Soil|Mud|Dirt|Sand$|Rock|Terracotta|ClayPot|DockStone/, 'soil', .005],
  [/Oak|Wood|Bark|Walnut|Pine$|Cedar|Plank|CartCrate|TreeTrunk/, 'timber', .0018],
  [/Cloth|Cotton|Fabric|Felt|Bed|Web$|Grip/, 'weave', .002],
  [/Brass|Iron|Steel|Copper|Metal|WheelHub/, 'metal', .0003],
  [/Rabbit|MoleFur|PupCoat|ArcticWhite|GoralBrown|DuckWhite|ChickYellow/, 'coat', .001],
  [/Leaf|Green|Cabbage|Belly|Grass|PlantRoot|Cactus|Shell|KidneyBean|Pod|Wing|Pupa|Larva/, 'skin', .0006],
];

export function finishSpecimens(root, own) {
  const maps = new Map();
  root.traverse(mesh => {
    const m = mesh.material;
    if (!mesh.geometry?.attributes.uv || !m?.isMeshStandardMaterial || m.map || m.transparent) return;
    const finish = finishes.find(([pattern]) => pattern.test(m.name));
    if (!finish) return;
    const [, kind, bump] = finish;
    if (!maps.has(kind)) {
      const map = surfaceMap(kind);
      maps.set(kind, map);
      own(map);
    }
    m.map = maps.get(kind);
    m.bumpMap = m.map;
    m.bumpScale = bump;
    if (kind === 'soil') m.color.multiplyScalar(.68);
  });
}
