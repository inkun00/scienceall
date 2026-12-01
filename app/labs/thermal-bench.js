import * as THREE from 'three';

export const thermalSeats = {
  cold: { x: -2.65, y: 0, label: '찬물 · 4 °C', color: '#63c6ee' },
  room: { x: 0, y: .035, label: '실내 · 20 °C' },
  warm: { x: 2.65, y: 0, label: '따뜻한 물 · 55 °C', color: '#e9a054' },
};

export function addThermalBench(scene, basin) {
  const root = new THREE.Group();
  const textures = [];
  const plank = new THREE.Mesh(
    new THREE.BoxGeometry(8.5, .16, 3.25),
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
  const waterSurface = new THREE.CylinderGeometry(1.02, 1.02, .018, 60);

  for (const [id, { x, label, color }] of Object.entries(thermalSeats)) {
    if (color) {
      const tub = basin.clone();
      tub.visible = true;
      tub.position.x = x;
      const water = tub.getObjectByName('BathWater');
      water.geometry = waterSurface;
      water.position.set(0, -.75, 0);
      water.material = water.material.clone();
      water.material.depthWrite = false;
      water.material.color.set(color);
      water.renderOrder = 1;
      root.add(tub);
    }
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 104;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = color ? (id === 'cold' ? '#e3f6ff' : '#ffeed9') : '#edf0eb';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#17313a';
    ctx.font = 'bold 50px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 256, 55);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    textures.push(map);
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(1.94, .394),
      new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }),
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
    root, textures,
    highlight(target) {
      for (const [id, ring] of placements) ring.visible = id === target;
    },
  };
}
