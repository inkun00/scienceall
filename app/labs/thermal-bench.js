import * as THREE from 'three';
import { basinFloor, bathGeometry, sourceMass } from '../physics/gas-water-baths.js';

export const thermalSeats = {
  cold: { x: -2.65, y: .056, label: '찬물 욕조', color: '#3786ad' },
  room: { x: 0, y: .035, label: '실내 · 20 °C' },
  warm: { x: 2.65, y: .056, label: '온수 욕조', color: '#c17d49' },
};

export function addThermalBench(scene, basin) {
  const root = new THREE.Group();
  const textures = [];
  const plank = new THREE.Mesh(
    new THREE.BoxGeometry(9.8, .16, 3.35),
    new THREE.MeshStandardMaterial({ color: '#a47a53', roughness: .88 }),
  );
  plank.position.set(0, -1.4, .1);
  root.add(plank);
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(1.02, 1.07, .07, 60),
    new THREE.MeshStandardMaterial({ color: '#485763', roughness: .7, metalness: .17 }),
  );
  pad.position.set(0, -1.282, 0);
  root.add(pad);
  const placements = new Map();
  const waterSurface = new THREE.CylinderGeometry(1.02, 1.02, 1, 60);
  const dispensers = new Map();
  const steel = new THREE.MeshStandardMaterial({ color: '#b8c8ce', metalness: .55, roughness: .32 });
  const dark = new THREE.MeshStandardMaterial({ color: '#40535b', metalness: .2, roughness: .46 });
  function mesh(parent, geometry, material, x, y, z) {
    const part = new THREE.Mesh(geometry, material);
    part.position.set(x, y, z);
    parent.add(part);
    return part;
  }
  function labelTexture(label, background) {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 104;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = background; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#17313a'; ctx.font = 'bold 50px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, 256, 55);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    textures.push(texture);
    return new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide });
  }

  for (const [id, { x, label, color }] of Object.entries(thermalSeats)) {
    if (color) {
      const tub = basin.clone();
      tub.visible = true;
      tub.position.x = x;
      const water = tub.getObjectByName('BathWater');
      water.geometry = waterSurface;
      water.material = new THREE.MeshStandardMaterial({ color: '#78c8dc', transparent: true, opacity: .42, depthWrite: false });
      water.renderOrder = 1;
      root.add(tub);
      const side = tub.children.find(part => /basin.side/i.test(part.name));
      if (side) side.material = new THREE.MeshStandardMaterial({ color:'#c5e3e8', transparent:true, opacity:.19, depthWrite:false, side:THREE.DoubleSide });

      const sign = Math.sign(x), tankX = x + sign * 1.54, tankZ = -.62;
      const trim = new THREE.MeshStandardMaterial({ color, roughness: .46 });
      mesh(root, new THREE.CylinderGeometry(.51, .57, .14, 36), dark, tankX, -1.24, tankZ);
      mesh(root, new THREE.CylinderGeometry(.21, .28, .70, 28), steel, tankX, -.88, tankZ);
      mesh(root, new THREE.CylinderGeometry(.47, .45, 1.60, 44), steel, tankX, .24, tankZ);
      mesh(root, new THREE.CylinderGeometry(.50, .49, .14, 44), trim, tankX, 1.08, tankZ);
      mesh(root, new THREE.BoxGeometry(.39,.09,.13), dark, tankX, 1.20, tankZ);
      mesh(root, new THREE.PlaneGeometry(.72,.22), labelTexture(id === 'warm' ? '온수 55 °C' : '찬물 4 °C', '#f3f0e9'), tankX, .46, tankZ+.475);
      const spoutX = x + sign * .68, spoutZ = tankZ + .3;
      const pipe = mesh(root, new THREE.CylinderGeometry(.065,.065,Math.abs(tankX-spoutX),24), steel, (tankX+spoutX)/2,-.15,spoutZ);
      pipe.rotation.z = Math.PI/2;
      mesh(root, new THREE.CylinderGeometry(.075,.065,.20,24), steel, spoutX,-.23,spoutZ);
      const tap = new THREE.Group();
      tap.position.set(spoutX, -.12, spoutZ);
      root.add(tap);
      mesh(tap,new THREE.CylinderGeometry(.085,.085,.24,20),dark,0,.07,0);
      mesh(tap,new THREE.BoxGeometry(.14,.13,.38),trim,0,.20,.12);
      const stream = mesh(root,new THREE.CylinderGeometry(.027,.022,1,16),water.material,spoutX,0,spoutZ);
      dispensers.set(id, { water, stream, tap });
    }
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(1.94, .394),
      labelTexture(label, color ? (id === 'cold' ? '#e3f6ff' : '#ffeed9') : '#edf0eb'),
    );
    plaque.rotation.x = -Math.PI * .33;
    plaque.position.set(x, -1.21, 1.37);
    root.add(plaque);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(.95, 1.02, 48),
      new THREE.MeshBasicMaterial({ color: '#e5ffc3', side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, color ? -.635 : -1.24, 0);
    ring.visible = false;
    placements.set(id, ring);
    root.add(ring);
  }
  scene.add(root);
  return {
    root, textures, dispensers,
    update(bowls, pose) {
      for (const [id, { water, stream, tap }] of dispensers) {
        const data = bowls[id];
        const { surface } = bathGeometry(data, pose.id === id ? pose.footY : Infinity);
        water.scale.y = Math.max(.001, surface - basinFloor);
        water.position.y = (surface + basinFloor) / 2;
        water.visible = data.mass > .01;
        stream.visible = data.open && data.mass < sourceMass;
        stream.scale.y = -.32 - surface;
        stream.position.y = (-.32 + surface) / 2;
        tap.rotation.x = data.open ? -.91 : 0;
      }
    },
    highlight(target) {
      for (const [id, ring] of placements) ring.visible = id === target;
    },
  };
}
