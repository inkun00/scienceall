import * as THREE from 'three';
import { getApparatusZoom, homeApparatusView } from './apparatusZoom.js';

// Indexed camera inspection points are in world space, including moved parts.
export function bindInstrumentFocus(canvas, camera, locate, home) {
  function focus({ detail }) {
    const lens = getApparatusZoom(canvas);
    if (!lens) return;
    lens.reset();
    if (detail < 0) { home?.(); return; }
    const target = locate(detail);
    if (!target) return;
    const [x,y,z,scale = 2.45] = target;
    const p = new THREE.Vector3(x,y,z).project(camera);
    lens.zoomFrom(homeApparatusView, scale, { x:(p.x + 1) / 2, y:(1 - p.y) / 2 }, { x:.5, y:.5 });
  }
  canvas.addEventListener('instrument-focus', focus);
  return () => canvas.removeEventListener('instrument-focus', focus);
}

// Reflect long ceiling lights and windows in the curved glass and metal.
// A single equirectangular map per bench is filtered once by the renderer.
export function reflectLab(scene) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  const gradient = ctx.createLinearGradient(0,0,0,128);
  for (const [at,color] of [[0,'#c5e6ef'],[.39,'#8097a3'],[.48,'#303e4a'],[.62,'#ac9a78'],[1,'#64514a']]) gradient.addColorStop(at,color);
  ctx.fillStyle = gradient;
  ctx.fillRect(0,0,256,128);
  for (const x of [12,80,137,205]) {
    ctx.fillStyle = '#fcffff';
    ctx.fillRect(x,35,14,29);
    ctx.fillRect(x+16,35,4,29);
    ctx.fillRect(x-5,19,40,5);
  }
  const reflection = new THREE.CanvasTexture(c);
  reflection.mapping = THREE.EquirectangularReflectionMapping;
  reflection.colorSpace = THREE.SRGBColorSpace;
  scene.environment = reflection;
  scene.environmentIntensity = .57;
  return () => { scene.environment = null; reflection.dispose(); };
}

function face(parent, name, width, height, x, y, z, paint, aspect = 1) {
  const c = document.createElement('canvas');
  c.width = Math.round(768 / aspect); c.height = 768;
  paint(c.getContext('2d'), c.width, c.height);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(width,height), new THREE.MeshBasicMaterial({ map:texture }));
  plane.name = name;
  plane.material.addEventListener('dispose', () => texture.dispose());
  plane.position.set(x,y,z);
  parent.add(plane);
  return plane;
}

export function ruler(parent,name,x,y,z,w,h,max,step,inverted = false) {
  return face(parent,name,w,h,x,y,z,(ctx,width,height)=>{
    ctx.fillStyle='#123241';
    ctx.fillRect(0,0,width,height);
    ctx.fillStyle='#f9f2d9';
    ctx.font='bold 31px monospace';
    ctx.textBaseline='middle';
    ctx.textAlign='right';
    for (let i=0;i<=max;i++) {
      const yy=(inverted ? i : max-i)*height/max;
      ctx.fillRect(width-(i%step ? 22 : 48),yy-2,48,i%step ? 2 : 4);
      if(i%step===0)ctx.fillText(String(i),width-50,Math.max(15,Math.min(height-15,yy)));
    }
  },6);
}

export function dressCylinder(rig, piston, loads, floor, span) {
  // Match the moving piston face at 100 mL to the last engraved division.
  ruler(rig, 'VolumeScale', -.606, floor+span/2, .473, .232, span, 100, 10);
  const steel = new THREE.MeshStandardMaterial({color:0xadbcc2,roughness:.25,metalness:.83});
  for (const y of [floor + .032, floor + span - .012]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.688,.021,8,64),steel);
    ring.position.y = y;
    ring.rotation.x = Math.PI/2;
    rig.add(ring);
  }
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(.26,.022,.028),new THREE.MeshBasicMaterial({color:0xf46529}));
  stripe.name='PistonIndex';
  stripe.position.set(-.476,0,.491);
  piston.add(stripe);
  for(const [index,weight] of loads.entries()) {
    const disc = new THREE.Mesh(new THREE.TorusGeometry(.183,.009,7,48),steel);
    disc.position.y=.051;
    disc.rotation.x=Math.PI/2;
    weight.add(disc);
    const mark=face(weight,'LoadStamp'+index,.161,.074,0,.055,.092,(ctx,w,h)=>{
      ctx.fillStyle='#273e48'; ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#fff7e2'; ctx.textAlign='center'; ctx.font='bold 390px monospace';
      ctx.fillText('8 N',w/2,520);
    });
    mark.rotation.x=-Math.PI/2;
  }
}
