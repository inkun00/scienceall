import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import './lab-scene-3d.css';

// The shared workbench uses millimetre-like board units: (0, 0) is the
// top-left of its 400 × 200 interaction surface. Depth is free for each model.
function createSceneTools(THREE, root, invalidate, renderer) {
  const palette = new Map();
  function material(color) {
    if (color?.isMaterial) return color;
    if (!palette.has(color)) palette.set(color, new THREE.MeshStandardMaterial({ color, roughness: .48, metalness: .12 }));
    return palette.get(color);
  }
  const mesh = (geometry, color) => new THREE.Mesh(geometry, material(color));
  function label(text, { size = 9, color = '#203952', background } = {}) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    const pixels = 3;
    const font = '600 ' + (size * pixels) + 'px system-ui, sans-serif';
    context.font = font;
    canvas.width = Math.ceil(context.measureText(text).width + 5 * pixels);
    canvas.height = Math.ceil((size + 4) * pixels);
    if (background) { context.fillStyle = background; context.fillRect(0, 0, canvas.width, canvas.height); }
    context.font = font;
    context.textBaseline = 'middle';
    context.textAlign = 'center';
    context.fillStyle = color;
    context.fillText(text, canvas.width / 2, canvas.height / 2);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
    sprite.scale.set(canvas.width / pixels, canvas.height / pixels, 1);
    return sprite;
  }
  return {
    THREE, root, invalidate, material, label,
    enableClipping() { renderer.localClippingEnabled = true; },
    at(object, x, y, z = 0) { object.position.set(x, 200 - y, z); return object; },
    box: (w, h, d, color) => mesh(new THREE.BoxGeometry(w, h, d), color),
    cylinder: (a, b, h, color, segments = 32) => mesh(new THREE.CylinderGeometry(a, b, h, segments), color),
    sphere: (r, color) => mesh(new THREE.SphereGeometry(r, 24, 16), color),
    group: () => new THREE.Group(),
  };
}

function disposeScene(scene) {
  const resources = new Set();
  scene.traverse((object) => {
    if (object.geometry) resources.add(object.geometry);
    for (const material of [object.material].flat().filter(Boolean)) {
      resources.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) resources.add(value);
    }
  });
  for (const resource of resources) resource.dispose();
}

const emptyPositions = new Map();
export function LabScene3D({ factory, state, label, items = [], zones = [], motion, className = '' }) {
  const host = useRef(null);
  const latest = useRef(null);
  const draw = useRef(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  latest.current = { state, items, zones };
  useLayoutEffect(() => { draw.current?.(); });
  useEffect(() => {
    const element = host.current;
    let closed = false, broken = false, frame = 0;
    let renderer, scene, camera, model, observer;
    const schedule = () => { if (!closed && !broken && !frame) frame = requestAnimationFrame(paint); };
    function paint() {
      frame = 0;
      if (closed || broken || !model || !element.clientWidth || !element.clientHeight) return;
      const { state: current, items: bodies, zones: targets } = latest.current;
      try {
        model(current, motion?.current.positions ?? emptyPositions, bodies, targets);
        renderer.render(scene, camera);
        element.dataset.ready = 'true';
      } catch (error) {
        broken = true;
        delete element.dataset.ready;
        console.error('실험 장면을 그리지 못했습니다.', error);
        setFailed(true);
        if (frame) cancelAnimationFrame(frame);
      }
    }
    function size() {
      if (!element.clientWidth || !element.clientHeight) return;
      renderer.setSize(element.clientWidth, element.clientHeight, false);
      schedule();
    }
    function contextLost(event) {
      event.preventDefault();
      broken = true;
      delete element.dataset.ready;
      if (!closed) setFailed(true);
    }
    function contextRestored() { if (!closed) { setFailed(false); setAttempt((n) => n + 1); } }
    setFailed(false);
    import('three').then((THREE) => {
      if (closed) return;
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.setClearColor(0xffffff, 0);
      element.prepend(renderer.domElement);
      renderer.domElement.addEventListener('webglcontextlost', contextLost);
      renderer.domElement.addEventListener('webglcontextrestored', contextRestored);
      scene = new THREE.Scene();
      camera = new THREE.OrthographicCamera(-200, 200, 100, -100, .1, 1800);
      camera.position.set(200, 100, 600);
      camera.lookAt(200, 100, 0);
      scene.add(new THREE.HemisphereLight(0xfff8ed, 0x617583, 2.05));
      const key = new THREE.DirectionalLight(0xfff2d8, 2.2);
      key.position.set(-180, 400, 360);
      scene.add(key);
      const fill = new THREE.DirectionalLight(0xd8efff, .75);
      fill.position.set(460, 175, 140);
      scene.add(fill);
      const root = new THREE.Group();
      scene.add(root);
      model = factory(createSceneTools(THREE, root, schedule, renderer));
      draw.current = schedule;
      if (motion) motion.current.invalidate = schedule;
      observer = new ResizeObserver(size);
      observer.observe(element);
      size();
    }).catch((error) => {
      if (!closed) { console.error('3D 실험 장치를 열지 못했습니다.', error); setFailed(true); }
    });
    return () => {
      closed = true;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      draw.current = null;
      if (motion) motion.current.invalidate = null;
      if (renderer) {
        renderer.domElement.removeEventListener('webglcontextlost', contextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', contextRestored);
        model?.dispose?.();
        if (scene) disposeScene(scene);
        renderer.dispose();
        renderer.forceContextLoss();
        renderer.domElement.remove();
      }
      delete element.dataset.ready;
    };
  }, [factory, motion, attempt]);
  return <div ref={host} className={'lab-scene-3d ' + className} role={failed ? 'group' : 'img'} aria-label={label ?? '3차원 실험 장치'}>
    {failed && <div className="lab-scene-retry" role="status">3D 장면을 열지 못했어요.
      <button type="button" onClick={() => setAttempt((n) => n + 1)}>다시 열기</button></div>}
  </div>;
}
