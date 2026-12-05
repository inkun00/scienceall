import * as THREE from 'three';
import { createGasParticles, modelChamberHeight, modelChamberWidth, modelChamberDepth, moveGasParticles, particleInset } from '../physics/gasParticles.js';
import { frameApparatus } from './frameApparatus.js';
import { attachProjectionZoom } from './apparatusZoom.js';

export function openParticleScene(canvas, current, onError) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-2, 2, 1, -1, .1, 1400);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb3c0d2, 2.1));
  const lamp = new THREE.DirectionalLight(0xffeed9, 2.4);
  lamp.position.set(-1, 2, 3);
  scene.add(lamp);
  const w = modelChamberWidth, d = modelChamberDepth;
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const steel = new THREE.MeshStandardMaterial({ color: 0x586f81, metalness: .28, roughness: .45 });
  const floor = new THREE.Mesh(cube, steel);
  floor.scale.set(w + 6, 5, d + 6);
  floor.position.y = -2.5;
  const lid = floor.clone();
  const frame = new THREE.LineSegments(new THREE.EdgesGeometry(cube), new THREE.LineBasicMaterial({ color: 0x7595a1 }));
  const particles = createGasParticles();
  const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(particleInset, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0x2388a7, roughness: .43 }), particles.length);
  balls.frustumCulled = false;
  scene.add(frame, floor, lid, balls);
  const bounds = new THREE.Box3(new THREE.Vector3(-w / 2 - 3, -5, -d / 2 - 3),
    new THREE.Vector3(w / 2 + 3, modelChamberHeight(100) + 5, d / 2 + 3));
  let frameId, previous;
  const transform = new THREE.Matrix4();
  function draw(time) {
    frameId = 0;
    const { paused, temperatureC, volume } = current();
    if (!paused) moveGasParticles(particles, { temperatureC, volume, seconds: Math.min((time - (previous ?? time)) / 1000, .08) });
    previous = paused ? undefined : time;
    const h = modelChamberHeight(volume);
    lid.position.y = h + 2.5;
    frame.scale.set(w, h, d);
    frame.position.y = h / 2;
    particles.forEach((p, index) => {
      transform.makeTranslation((p.x - .5) * (w - 2 * particleInset), particleInset + p.y * (h - 2 * particleInset),
        (p.z - .5) * (d - 2 * particleInset));
      balls.setMatrixAt(index, transform);
    });
    balls.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
    if (!paused) redraw();
  }
  function redraw() { if (!frameId) frameId = requestAnimationFrame(draw); }
  function fit() {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
    frameApparatus(camera, bounds, new THREE.Vector3(.36, .30, 1), w / h);
    renderer.setSize(w, h, false);
    redraw();
  }
  const detachZoom = attachProjectionZoom(canvas, camera, redraw);
  const observer = new ResizeObserver(fit);
  observer.observe(canvas);
  const lost = (event) => { event.preventDefault(); onError(); };
  canvas.addEventListener('webglcontextlost', lost);
  fit();
  return { redraw, dispose() {
    detachZoom();
    cancelAnimationFrame(frameId);
    observer.disconnect();
    canvas.removeEventListener('webglcontextlost', lost);
    cube.dispose(); steel.dispose(); frame.geometry.dispose(); frame.material.dispose();
    balls.geometry.dispose(); balls.material.dispose(); balls.dispose(); renderer.dispose();
  } };
}
