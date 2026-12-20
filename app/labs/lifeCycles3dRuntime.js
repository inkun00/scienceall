import { exhibitMesh } from './toolModel.js';
import { placeHand, planarGrip } from './surfaceGrip.js';
import { dress } from './wildlife.js';
import { detail as fluidDetail } from '../physics/fluidQuality.js';
import { finishSpecimens } from './g3SurfaceFinishes.js';
// Three.js + Rapier 3D + Blender GLB runtimes for Grade 3 Term 1 Unit 4 (`g3-1-life-cycles`, 생물의 한살이).
// Uses verified createLabCameraRig(canvas, envelope, ...) framing, Blender 3D hand contact,
// Rapier 3D rigid-body physics for draggable instruments, and Grade 3 appropriate units (°C, 일, cm, 알, 시간).
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import {
  advanceTerrarium, canClassify, findBed, fallHeight, readLifeTrial,
  NURSERY_ANIMALS,
  evaluateGreenhouseSeasons,
  evaluateNurseryAnimal,
} from '../physics/lifeCycles3d.js';
import { refineSpecimens } from './lifeCyclesDetails.js';
import { createLabCameraRig } from './labCamera3d.js';
import { bindPointerController } from './labDragController.js';
import { benchRenderer, checkpointBodies, closeView, liveInstrument } from './benchTools.js';
import { lifeReady, seasonalEvidence } from '../physics/lifeEvidence.js';

const loader = new GLTFLoader();
const STEP = 1 / 60;
const PI = Math.PI;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function woodTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#cf9e69';
  g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 3) {
    const shade = Math.sin(y * 0.08) * 10 + Math.sin(y * 0.25) * 5;
    g.fillStyle = `rgb(${205 + shade},${156 + shade * 0.7},${102 + shade * 0.5})`;
    g.fillRect(0, y, 512, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

function observatoryWallTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#a2b7aa';
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = '#738b7d';
  g.lineWidth = 3;
  for (let row = 0; row < 4; row++) {
    const y = row * 64;
    const off = (row % 2) * 64;
    for (let x = -64; x < 576; x += 128) {
      g.fillStyle = ((row + Math.floor(x / 128)) % 2 === 0) ? '#b6cabd' : '#a7bcb0';
      g.fillRect(x + off + 2, y + 2, 124, 60);
      g.strokeRect(x + off, y, 128, 64);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.2, 1.5);
  return tex;
}

function syncMeshToBody(mesh, body) {
  const p = body.translation();
  const q = body.rotation();
  mesh.position.set(p.x, p.y, p.z);
  mesh.quaternion.set(q.x, q.y, q.z, q.w);
}

function addTableBounds(world, halfW = 3.2, halfD = 1.6) {
  world.createCollider(RAPIER.ColliderDesc.cuboid(halfW + 1.0, 0.12, halfD + 1.0).setTranslation(0, -0.12, 0).setFriction(0.68).setRestitution(0.10));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.12, 2.5, halfD + 1.0).setTranslation(-halfW, 2.2, 0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.12, 2.5, halfD + 1.0).setTranslation(halfW, 2.2, 0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(halfW + 1.0, 2.5, 0.12).setTranslation(0, 2.2, -halfD));
  world.createCollider(RAPIER.ColliderDesc.cuboid(halfW + 1.0, 2.5, 0.12).setTranslation(0, 2.2, halfD));
}

async function createObservatoryRoom(canvas, envelope, camOptions = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, canvas.clientWidth<620?1.65:2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#778f82');

  const cameraRig = createLabCameraRig(canvas, envelope, {
    direction: camOptions.direction ?? new THREE.Vector3(0.2, 3.8, 7.6),
    fov: camOptions.fov ?? 34,
    padding: camOptions.padding ?? 1.12, minZoom:.038, minAzimuth:-1.64, maxAzimuth:1.64,
  });
  const camera = cameraRig.camera;

  scene.add(new THREE.HemisphereLight('#f9fcf2', '#6a8274', 1.28));
  const key = new THREE.DirectionalLight('#fff8ea', 1.68);
  key.position.set(4.5, 7.2, 5.5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 22;
  key.shadow.camera.left = -5.5;
  key.shadow.camera.right = 5.5;
  key.shadow.camera.top = 4.5;
  key.shadow.camera.bottom = -4.5;
  key.shadow.bias = -0.0005;
  scene.add(key);

  const fill = new THREE.DirectionalLight('#d7eef6', 0.58);
  fill.position.set(-4.2, 3.2, 3.8);
  scene.add(fill);

  const woodTex = woodTexture();
  const tileTex = observatoryWallTexture();
  const bench = new THREE.Mesh(
    new THREE.BoxGeometry(10.5, 0.24, 5.0),
    new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.72, metalness: 0.04 }),
  );
  bench.position.set(0, -0.12, 0);
  bench.receiveShadow = true;
  scene.add(bench);

  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(13.0, 5.5),
    new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.85, metalness: 0.02 }),
  );
  // Keep the grout behind the specimens low contrast.
  wall.material.emissive.setHex(0x586570);
  wall.material.emissiveIntensity = .75;
  wall.position.set(0, 2.2, -1.95);
  wall.receiveShadow = true;
  scene.add(wall);
  const outside = canvas.closest('[data-field-site]') ? await import('./fieldLandscape.js') : null;
  const leaveField = await outside?.fieldSurroundings(canvas,scene,bench,wall);

  const handGltf = await loader.loadAsync('/models/g3-force-hand.glb');
  const handRoot = handGltf.scene;
  handRoot.visible = false;
  handRoot.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.renderOrder = 3;
    }
  });
  scene.add(handRoot);
  const handPoses = {
    push: handRoot.getObjectByName('HandPush'),
    pull: handRoot.getObjectByName('HandPull'),
    grab: handRoot.getObjectByName('HandGrab'),
  };

  function showHand(spec) {
    if (!spec) { handRoot.visible = false; return; }
    handRoot.visible = true;
    const pose = spec.pose || 'grab';
    for (const [k, node] of Object.entries(handPoses)) {
      if (node) node.visible = k === pose;
    }
    placeHand(canvas, handRoot, spec);
  }

  const panels=[];
  const owned = [bench, wall, handRoot];
  const ownedTex = [woodTex, tileTex];

  function createWallBoard(x, y, z, width = 3.1, height = 0.74) {
    const boardCanvas = document.createElement('canvas');
    boardCanvas.width = 768; boardCanvas.height = 224;
    const ctx = boardCanvas.getContext('2d');
    const tex = new THREE.CanvasTexture(boardCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    ownedTex.push(tex);
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.12, height + 0.12, 0.08),
      new THREE.MeshStandardMaterial({ color: '#335046', roughness: 0.55, metalness: 0.25 }),
    );
    frame.position.set(x, y, z);
    frame.castShadow = true;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: tex }));
    face.position.set(0, 0, 0.045);
    frame.add(face);
    outside?.supportFieldSign(frame,width,height);
    scene.add(frame);
    owned.push(frame);
    panels.push(frame);
    let lastKey = '';
    return function paint(keyStr, drawFn) {
      if (keyStr === lastKey) return;
      lastKey = keyStr;
      drawFn(ctx, boardCanvas.width, boardCanvas.height);
      tex.needsUpdate = true;
    };
  }

  function createPlaque(text, bg, x, y, z, w = 0.66, h = 0.17, rotX = -0.22) {
    const c = document.createElement('canvas');
    c.width = 320; c.height = 88;
    const ctx = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    ownedTex.push(tex);

    let previous;
    function draw(label, color) {
      if (previous === label + color) return;
      previous = label + color;
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 320, 88);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.strokeRect(5, 5, 310, 78);
      ctx.fillStyle = '#ffffff';
      ctx.font = label.length > 8 ? 'bold 26px "Malgun Gothic", sans-serif' : 'bold 38px "Malgun Gothic", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 160, 45, 295);
      tex.needsUpdate = true;
    }
    draw(text, bg);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
    mesh.position.set(x, y, z);
    mesh.rotation.x = rotX;
    scene.add(mesh);
    owned.push(mesh);
    panels.push(mesh);
    return { mesh, update: draw };
  }

  function preparePart(obj, partName, targets, partMap) {
    if (!obj) return;
    obj.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = true;
      if (child.material?.transparent || (child.material?.opacity ?? 1) < 0.95) {
        child.castShadow = false;
        child.material.depthWrite = false;
      }
      if (partName) {
        child.userData.part = partName;
        targets.push(child);
        if (!partMap[partName]) partMap[partName] = [];
        if (child.material?.emissive) {
          child.material = child.material.clone();
          partMap[partName].push(child.material);
        }
      }
    });
  }

  function setHighlights(partMap, activePart) {
    for (const [name, mats] of Object.entries(partMap)) {
      const on = name === activePart;
      for (const mat of mats) {
        mat.emissive.set(on ? '#29573f' : '#000000');
        mat.emissiveIntensity = on ? 0.42 : 0;
      }
    }
  }

  function resize() {
    const w = Math.max(1, canvas.clientWidth || 640);
    const h = Math.max(1, canvas.clientHeight || 360);
    renderer.setSize(w, h, false);
    cameraRig.resize();
  }
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);

  function dispose(extraRoots = []) {
    leaveField?.();
    cameraRig.dispose();
    ro.disconnect();
    for (const obj of [...owned, ...extraRoots]) {
      obj?.traverse?.((n) => {
        if (n.geometry) n.geometry.dispose();
        if (n.material) {
          const ms = Array.isArray(n.material) ? n.material : [n.material];
          ms.forEach((m) => m.dispose());
        }
      });
    }
    ownedTex.forEach((t) => t.dispose());
    renderer.dispose();
  }

  return { renderer, scene, camera, cameraRig, panels, ownedTex, createWallBoard, createPlaque, preparePart, setHighlights, showHand, dispose };
}

function drawWallBoardText(ctx, w, h, title, lines, accent = '#2e6f57') {
  ctx.fillStyle = '#f8fbf7';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.fillStyle = '#10241d';
  ctx.font = 'bold 34px "Malgun Gothic", sans-serif';
  ctx.fillText(title, 30, 58);
  ctx.font = 'bold 31px "Malgun Gothic", sans-serif';
  ctx.fillStyle = '#1b3a30';
  lines.forEach((line, idx) => {
    ctx.fillText(line, 30, 110 + idx * 44, w - 60);
  });
}


// All pointer targets are projected onto the actual receiving surface. The
// instrument tip is constrained above this point until the pointer is released.
const V = (x,y,z) => new THREE.Vector3(x,y,z);
const sides = ['왼쪽', '오른쪽'];
const brass = '#be8f46';

async function setup(canvas, options, name, height, tilt) {
  await initializePhysics();
  const room = await createObservatoryRoom(canvas, new THREE.Box3(V(-1.4,0,-0.55), V(1.4,height,0.96)), {
    direction: V(0,tilt,7), padding: 1.015,
  });
  const root = (await loader.loadAsync('/models/g3-life-' + name + '.glb')).scene;
  room.scene.add(root);
  finishSpecimens(root, map => room.ownedTex.push(map));
  const nodeMap=new Map();
  function get(id){
    if(!nodeMap.has(id)){
      const obj=root.getObjectByName(id);
      if(obj)nodeMap.set(id,obj);
    }
    return nodeMap.get(id);
  }
  refineSpecimens(name, get,room.ownedTex);
  if(name==='growth'){
    const can=await exhibitMesh(room,'watering-can');
    if(can){
      // The rose on the large exhibit is at (-.34, .14, 0).
      can.scale.set(.264/.34,.108/.14,.78);
      get('WateringCan').clear().add(can);
    }
  }
  const foreground=name==='butterfly'?['TopFront','TopLeft','TopRight','TopScreen','Magnifier'].map(get).filter(Boolean):[];
  const living=name==='butterfly' ? [dress(get('StageLarva'),'larva'),dress(get('StageButterfly'),'butterfly')]
    :name==='animals' ? [dress(get('Frog_Stage3'),'frog')] : [];
  const targets = [], partMap = {};
  const world = new RAPIER.World({x:0, y:-9.81, z:0});
  addTableBounds(world, 2.4, 1.55);
  const output=liveInstrument(canvas);
  const render=benchRenderer(room.renderer,room.scene,room.camera);
  let focus=null, nextView=0, lastHint='', revision=0;
  function hint(text) {
    if(text) lastHint=text;
    if(focus && focus.subject===undefined) return;
    // A close-up must not suppress grading or the missing-instrument hint.
    if(focus) focus.caption=focus.hint();
    options.onHint?.(lastHint);
  }
  function resetCamera() {
    focus=null;
    room.cameraRig.reset();
    options.onHint?.(lastHint);
    revision++;
  }
  const paint = room.createWallBoard(-0.33, height - (name==='seeds' ? 0.69 : 0.54), -1.84, 2.95, 0.65);
  const board = (title, a, b) => paint(title + a + b, (ctx,w,h) => drawWallBoardText(ctx,w,h,title,[a,b]));
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.073,0.087,36),
    new THREE.MeshBasicMaterial({color:brass, side:THREE.DoubleSide, depthTest:false}));
  halo.renderOrder = 8;
  halo.visible = false;
  root.add(halo);
  const parts = {};
  let active, raf, unbind, preview, lastTime = performance.now(), accum = 0;
  const aim = V(0,0,0);
  function tool(id, home, radius, halfHeight) {
    const mesh = get(id);
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().lockRotations().setLinearDamping(1.5));
    world.createCollider(RAPIER.ColliderDesc.cylinder(halfHeight,radius).setFriction(0.7).setRestitution(0.08),body);
    const rotation = mesh.quaternion.clone();
    function place(pos, euler) {
      body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
      body.setTranslation(pos,true);
      body.setRotation(euler ? new THREE.Quaternion().setFromEuler(euler) : rotation,true);
      syncMeshToBody(mesh,body);
    }
    function park() {
      place(home);
      body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
      body.setLinvel({x:0,y:0,z:0},true);
    }
    park();
    return {place,park,mesh,body,step:()=>syncMeshToBody(mesh,body)};
  }

  // Render a second view of the actual specimen, without enlarging the model.
  function loupe(subject, instrument) {
    const visibleSubject=()=>focus ? null:subject();
    const size=canvas.clientWidth<600?384:512;
    const target = new THREE.WebGLRenderTarget(size,size);
    const camera = new THREE.PerspectiveCamera(30,1,0.01,5);
    const rim = new THREE.Mesh(new THREE.CircleGeometry(0.098,64),new THREE.MeshBasicMaterial({color:brass,depthTest:false}));
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.091,64),new THREE.MeshBasicMaterial({map:target.texture,depthTest:false,toneMapped:false}));
    rim.renderOrder = 9;
    lens.renderOrder = 10;
    rim.add(lens);
    rim.position.set(-0.36,0.018,-1);
    room.camera.add(rim);
    room.scene.add(room.camera);
    preview = {
      draw() {
        // Anchor to the visible frame even on narrow touch screens.
        rim.position.x=-Math.tan(THREE.MathUtils.degToRad(room.camera.fov/2))*room.camera.aspect+.112;
        rim.visible = false;
        const focus = visibleSubject();
        if (!focus || active) return;
        const [center, width] = focus;
        camera.position.copy(center).addScaledVector(V(0.2,0.91,1).normalize(), width / 0.536);
        camera.lookAt(center);
        const frame = ['TopFront','TopLeft','TopRight','TopScreen'].map(get).filter(Boolean);
        frame.forEach(n=>{n.visible=false;});
        instrument.visible = false;
        room.renderer.setRenderTarget(target);
        room.renderer.render(room.scene,camera);
        room.renderer.setRenderTarget(null);
        frame.forEach(n=>{n.visible=true;});
        instrument.visible = true;
        rim.visible = true;
      },
      dispose() {
        target.dispose();
        for (const n of [rim,lens]) {n.material.dispose(); n.geometry.dispose();}
      },
    };
  }

  function bind(objects, instrument, frame) {
    room.preparePart(root,null,targets,partMap);
    for (const [id,spec] of Object.entries(objects)) {
      parts[id] = spec;
      room.preparePart(get(id),id,targets,partMap);
    }
    function clearDrag() {
      active=null;
      halo.visible=false;
      room.showHand(null);
      revision++;
    }
    unbind = bindPointerController(canvas,room.cameraRig,targets,{
      onCameraReset:resetCamera,
      onHandMode: options.onHandMode,
      checkpoint({part}) {
        const mesh=get(part);
        const p=mesh.position.clone(),q=mesh.quaternion.clone();
        const rewind=checkpointBodies([instrument.body]);
        const restore=parts[part].save?.();
        const before=lastHint;
        return ()=>{
          rewind();
          mesh.position.copy(p); mesh.quaternion.copy(q);
          clearDrag();
          restore?.();
          hint(before || parts[part].tip);
        };
      },
      onItemDown({part,point}) {
        active=parts[part];
        // The experiment's hit test uses the lens centre or the pour tip.
        const origin=get(part).getWorldPosition(V(0,0,0));
        if(active.tipOffset)origin.add(active.tipOffset);
        if(part==='ShadeHood')origin.y+=.88;
        active.offset=planarGrip(point,origin,active.z==null?'y':'z');
        active.depth=active.z==null?point.y:point.z;
        active.start?.();
        halo.visible=false;
        return {cursor:'grab'};
      },
      onItemMove(_, {ray}) {
        if (!active) return;
        const {y,z}=active;
        const plane=new THREE.Plane(z==null?V(0,1,0):V(0,0,1),-active.depth);
        if(!ray.intersectPlane(plane,aim)){halo.visible=false;return;}
        aim.add(active.offset);
        if(z==null)aim.y=y;else aim.z=z;
        aim.clamp(V(-2,-.3,-1.4),V(2,2.2,1.5));
        const valid=active.hit(aim);
        halo.position.copy(aim);
        halo.rotation.x=z==null ? -PI/2:0;
        halo.visible=true;
        halo.material.color.set(valid>=0?'#22d591':'#ed844c');
        active.move(aim);
        room.showHand({pose:'grab',x:aim.x+.09,y:aim.y+(z==null ? .45:.14),z:aim.z+.16,pitch:-.45});
      },
      onItemUp({restore}) {
        if (!halo.visible) return restore();
        const dragged=active, hit=dragged.hit(aim);
        clearDrag();
        dragged.release(hit,aim.clone());
      },
    });
    // The main camera can follow the pointer at display rate. The offscreen
    // loupe only needs to update when its specimen changes or moves.
    let previousPreview,highlight;
    function animate(now) {
      raf=requestAnimationFrame(animate);
      const dt=Math.max(0,Math.min(.1,(now-lastTime)/1000));
      lastTime=now;
      accum+=dt;
      while(accum>=STEP){world.step();accum-=STEP;}
      instrument.step();
      const state=frame(active?0:dt, now/1000) || {};
      const hovered=unbind.getActivePart();
      if(hovered!==highlight){
        highlight=hovered;
        room.setHighlights(partMap,highlight);
      }
      const tick=state.living ? Math.floor(now/(canvas.clientWidth<620?67:50)):0;
      if(state.living) living.forEach(step=>step(now/1000));
      for(const panel of room.panels)panel.visible=!focus;
      for(const bar of foreground) bar.visible=!focus?.inside;
      if(name==='growth'){
        const top=get('HoodTop');
        const section=focus?.cutaway||state.cutaway;
        top.material.opacity=section ? .116:1;
        top.material.depthWrite=!section;
      }
      if(focus){
        const p=focus.center();
        const ratio=typeof focus.ratio==='function'?focus.ratio():focus.ratio;
        if(!active && (p.distanceToSquared(focus.point)>1e-8 || ratio!==focus.distance)) {
          room.cameraRig.setView({targetWorld:p,...(ratio!==focus.distance?{distanceRatio:ratio}:{})});
          focus.point.copy(p); focus.distance=ratio;
        }
        const text=focus.hint();
        if(text!==focus.caption){focus.caption=text;options.onHint?.(text);}
      }
      const reading=focus?focus.read():state.reading;
      output(reading??'');
      const key=[revision,reading,state.key,tick,hovered,!!active,...instrument.mesh.position.toArray().map(x=>x.toFixed(4))].join('|');
      if(preview&&key!==previousPreview){
        previousPreview=key;
        preview.draw();
      }
      render(key,Boolean(active||state.running));
    }
    raf=requestAnimationFrame(animate);
  }
  function aimView(next){
    const p=next.center();
    const ratio=typeof next.ratio==='function'?next.ratio():next.ratio;
    focus={...next,point:p.clone(),distance:ratio,caption:next.hint()};
    closeView(room.cameraRig,p.x,p.y,p.z,ratio,next.polar??1.2);
    room.cameraRig.setView({azimuth:next.azimuth??.07});
    options.onHint?.(focus.caption);
    revision++;
  }
  function followSubject(view) {
    if(focus && focus.subject!==view.subject) aimView(view);
  }
  function controls({views,selectedView,...api}) {
    return {
      ...Object.fromEntries(Object.entries(api).map(([key,fn])=>[key,(...args)=>{
        unbind.cancel(); revision++; return fn(...args);
      }])),
      closeView() {
        unbind.cancel();
        aimView(selectedView ? selectedView():views[nextView++%views.length]);
      },
      resetApparatus() {
        unbind.cancel();
        nextView=0;
        resetCamera();
        api.resetApparatus();
      },
      resetCamera(){unbind.cancel();resetCamera();},
      dispose() {
        cancelAnimationFrame(raf);
        unbind.dispose();
        preview?.dispose();
        render.dispose();
        world.free();
        room.dispose([root]);
      },
    };
  }
  return {root,get,tool,bind,controls,hint,board,loupe,followSubject,plaque:room.createPlaque};
}


export async function mountButterfly3D(canvas, options = {}) {
  const {get,tool,bind,controls,hint,board,loupe} = await setup(canvas, options, 'butterfly', 1.83, 3.2);
  const stages = ['StageEggs','StageLarva','StagePupa','StageButterfly'].map(get);
  const [,stageLarva,stagePupa,stageButterfly] = stages;
  const stageEggs = stages[0];
  const wingL = get('BfWingPivot_L'), wingR = get('BfWingPivot_R');
  const larvaSegs = Array.from({length:8}, (_,i)=>get('LarvaSeg_'+i));
  const baseBfPos = stageButterfly.position.clone();
  const mag = tool('Magnifier',V(0.78,0.03,0.48),0.14,0.009);
  const init = options.initialValue || {};
  let tempC = init.tempC ?? 20;
  let attached = !!init.attached, running = false, saveTimer = 0;
  let cur = advanceTerrarium(init.development || {},0,tempC);
  const observed = new Set((init.observedStages||[]).filter(i=>Number.isInteger(i)&&i>=0&&i<4));
  let pendingTemp;
  const reading=()=>cur.stage.label+' · '+cur.days.toFixed(1)+'일 · '+(pendingTemp ?? tempC)+' °C';
  const guide=()=>attached ? observed.size===4 ? '네 단계를 기록했어요. 온도를 바꿔 기간을 다시 비교해 보세요.'
    :'돋보기로 보고 있어요. 날짜를 이동하거나 관찰을 시작해요.':needLens();
  function center(){
    const p=stages[cur.stageIndex].getWorldPosition(V(0,0,0));
    p.y+=cur.stageIndex===0 ? .021:cur.stageIndex===3 ? .022:0;
    return p;
  }
  function dock() {
    mag.place(V(-0.45,0.67,0.46), new THREE.Euler(PI/2,0,0));
    attached = true;
    observed.add(cur.stageIndex);
  }
  if (attached) dock();
  function emit(msg) {
    options.onChange?.({
      attached, tempC, days:+cur.days.toFixed(1), stageIndex:cur.stageIndex, stageName:cur.stage.label,
      development:{days:cur.days,degreeDays:cur.degreeDays,dates:cur.dates},
      observedStages:[...observed], dates:cur.dates.map(d=>+d.toFixed(1)), running,
      ready:observed.size===4,
    });
    if (msg) hint(msg);
  }
  const needLens=()=>observed.size ? '돋보기 분리 · '+observed.size+'/4단계를 기록했어요. 다시 붙이거나 날짜를 바꿔요.' : '사육장 앞으로 돋보기를 끌어오세요. 돋보기로 본 단계만 달력에 남아요.';
  function setTemperature(t) {
    tempC = clamp(Math.round(t),15,25);
    cur = advanceTerrarium(cur,0,tempC);
    emit('지금부터 '+tempC+' °C에서 자라요. 앞서 기록한 날짜는 그대로예요.');
  }
  function advance(amount) {
    cur = advanceTerrarium(cur,amount,tempC);
    if(attached)observed.add(cur.stageIndex);
  }
  loupe(()=>{
    if (!attached) return;
    return [center(),[.25,.39,.32,.67][cur.stageIndex]];
  },mag.mesh);
  bind({
    Magnifier:{
      tip:needLens(), z:0.41,
      hit:p=>Math.abs(p.x+0.12)<0.63 && p.y>0.1 && p.y<1.04 ? 0 : -1,
      move:p=>mag.place(p,new THREE.Euler(PI/2,0,0)),
      release(hit) {
        if (hit<0) {mag.park(); attached=false; emit(needLens()); return;}
        dock();
        emit(guide());
      },
    },
    ThermometerStand:{
      z:-.045,tip:'사육장 온도 조절 눈금을 위아래로 끌어 보세요.',
      save:()=>()=>{pendingTemp=undefined;},
      hit:p=>clamp(Math.round(15+(p.y-.22)/.0475),15,25),
      move(p){pendingTemp=this.hit(p);},
      release(t){pendingTemp=undefined;setTemperature(t);},
    },
  },mag,(dt,clockAnim)=>{
    if (running) {
      const before = cur.stageIndex;
      advance(dt*4);
      saveTimer += dt;
      if (cur.completed) running = false;
      if (before !== cur.stageIndex || saveTimer>=0.24) {
        emit(before!==cur.stageIndex ? cur.stage.summary : '');
        saveTimer = 0;
      }
    }
    const displayT=pendingTemp??tempC;
    get('MercuryColumn').scale.y = (.06 + (displayT-15)*.0475)/.56;
    get('TemperatureSlider').position.y=.22+(displayT-15)*.0475;
    // Show active life-cycle stage & biomechanical motion
    if (stageEggs) stageEggs.visible = cur.stageIndex === 0;
    if (stageLarva) {
      stageLarva.visible = cur.stageIndex === 1;
      if (cur.stageIndex === 1) {
        const growthScale = 0.65 + 0.55 * cur.stageProgress;
        stageLarva.scale.setScalar(growthScale);
        larvaSegs.forEach((seg, i) => {
          if (!seg) return;
          const wave = Math.sin(clockAnim * 5.2 - i * 0.75);
          seg.position.x = -0.105 + i * 0.030 + wave * 0.005;
          seg.position.y = Math.max(0, wave) * 0.006;
        });
      }
    }
    if (stagePupa) {
      stagePupa.visible = cur.stageIndex === 2;
      if (cur.stageIndex === 2) {
        stagePupa.rotation.z=-.3;
      }
    }
    if (stageButterfly) {
      stageButterfly.visible = cur.stageIndex === 3;
      if (cur.stageIndex === 3) {
        const flap=.3+.92*Math.sin(clockAnim*18.6);
        // The eyes and feeding legs travel with the same body as both wing joints.
        if (wingL) wingL.rotation.x = flap;
        if (wingR) wingR.rotation.x = -flap;
        stageButterfly.position.set(
          baseBfPos.x + Math.sin(clockAnim * 1.4) * 0.26,
          baseBfPos.y + Math.sin(clockAnim * 2.8) * 0.08 + 0.04,
          baseBfPos.z + Math.cos(clockAnim * 1.4) * 0.14,
        );
        stageButterfly.rotation.y = Math.atan2(Math.cos(clockAnim * 1.4) * 0.26, -Math.sin(clockAnim * 1.4) * 0.14) - PI / 2;
      }
    }


    board(`배추흰나비 · ${displayT} °C · ${cur.days.toFixed(1)}일째`,
      cur.stage.summary, attached ? '돋보기 관찰  '+observed.size+' / 4단계' : needLens());
    return {reading:reading()+(attached?' · 돋보기':' · 분리')+' · '+observed.size+'/4',running,living:cur.stageIndex===1||cur.stageIndex===3,key:attached};
  });
  emit(guide());
  return controls({
    views:[
      {center,inside:true,ratio:()=>[.084,.131,.127,.288][cur.stageIndex],polar:.94,
        read:reading,hint:()=>cur.stage.summary+(attached?' · 돋보기 기록':observed.has(cur.stageIndex)?' · 관찰 기록이 있어요.':' · 기록하려면 돋보기를 붙이세요.')},
      {center:()=>V(.76,.438,-.045),ratio:.264,polar:1.51,azimuth:0,
        read:()=> '온도 조절 · '+(pendingTemp??tempC)+' °C',hint:()=> '눈금을 끌어 온도를 바꾸면 이후의 자람 속도가 달라져요.'},
      {center:()=>V(-.13,.32,.02),inside:true,ratio:.34,polar:1.1,
        read:()=> '양배추 · '+cur.stage.label,hint:()=> '알을 낳는 양배추 잎과 애벌레의 먹이를 살펴보세요.'},
    ],
    setTemperature,
    toggleRun() {
      if (cur.completed) cur = advanceTerrarium({},0,tempC);
      running = !running;
      emit(running ? '자라는 모습을 돋보기로 살펴보세요.' : '관찰을 멈췄어요.');
    },
    jumpStage(idx) {
      if(!Number.isInteger(idx)||idx<0||idx>3)return;
      running = false;
      if (idx <= cur.stageIndex) {
        const dates = cur.dates.slice(0,idx+1);
        cur = advanceTerrarium({days:dates.at(-1),degreeDays:[0,40,180,280][idx],dates},0,tempC);
      } else advance(([0,40,180,280][idx]-cur.degreeDays)/(tempC-10)+1e-10);
      if(attached)observed.add(cur.stageIndex);
      emit(attached?cur.stage.summary:needLens());
    },
    resetApparatus() {
      running = attached = false;
      mag.park();
      emit('돋보기를 제자리에 뒀어요. 날짜와 기록은 그대로예요.');
    },
  });
}

export async function mountNursery3D(canvas,options={}) {
  const {get,tool,bind,controls,hint,board,loupe,followSubject,plaque} = await setup(canvas,options,'animals',1.63,3.7);
  const centers = [-0.81,0,0.81];
  const stages = ['Chick','Puppy','Frog'].map((id,i)=>Array.from({length:i===2 ? 4 : 3},(_,j)=>get(id+'_Stage'+j)));
  const scope = tool('NurseryScope',V(0,0.02,0.63),0.14,0.009);
  const init = options.initialValue || {};
  let index = init.activeAnimal ?? 0, days = [...(init.daysByAnimal || [0,0,0])];
  let classified = {...init.classified}, running = false, mounted = init.mounted ?? -1, saveTimer = 0;
  const inspected=[...(init.inspected||[-1,-1,-1])];
  const began=[...(init.began||[false,false,false])];
  function inspect(){
    if(index!==mounted)return;
    const sample=current();
    if(sample.stage===0 || sample.stage===1) began[index]=true;
    inspected[index]=Math.max(inspected[index],days[index]);
  }
  function reading(i){
    const s=evaluateNurseryAnimal(i,days[i]);
    return s.animalName+' · '+Math.floor(s.days)+'일 · '+s.stageName;
  }
  function speciesView(i){
    return {subject:i,center:()=>{
      const stage=evaluateNurseryAnimal(i,days[i]).stage;
      const p=stages[i][stage].getWorldPosition(V(0,0,0));
      if(i===1 && stage===1) return p.add(V(.029,.052,.008));
      p.y+=i===2 ? .023:.105;
      return p;
    },ratio:()=>i===2 ? .159:(i===1 ? [.233,.136,.219][evaluateNurseryAnimal(i,days[i]).stage]:.197),
      polar:i===2 ? .95:1.26,azimuth:i===2 ? -.28:(i===1 ? .556:.46),
      read:()=>reading(i),hint:()=>i===index&&mounted===i&&!running ? guidance():[ '달걀과 부화한 어린 닭의 깃털을 살펴보세요.',
        ['새끼를 밴 어미 개의 배와 자세를 살펴보세요.','눈을 감고 귀가 접힌 갓 태어난 강아지예요.','눈을 뜨고 첫걸음을 내딛는 강아지예요.'][evaluateNurseryAnimal(i,days[i]).stage],
        '물속 알, 지느러미가 있는 올챙이와 뒷다리, 어린 개구리의 발을 비교해요.'][i]};
  }
  const subjects=centers.map((_,i)=>speciesView(i));
  NURSERY_ANIMALS.forEach((m,i)=>plaque(m.name,['#b87914','#a55c42','#2d7b63'][i],centers[i],0.1,0.425,0.55,0.14,-0.42));
  const current = ()=>evaluateNurseryAnimal(index,days[index]);
  const needScope = '앞쪽 관찰경을 동물이 있는 칸으로 끌어 놓으세요.';
  function dock(i) {
    mounted = index = i;
    scope.place(V(centers[i]-0.12,0.58,-0.19), new THREE.Euler(0.45,0,0));
  }
  if(mounted>=0) {
    const selected=index;
    dock(mounted);
    index=selected;
  }
  function emit(msg) {
    const cur = current();
    inspect();
    followSubject(subjects[index]);
    const doneCount = NURSERY_ANIMALS.filter((a,i)=>began[i]&&canClassify(i,inspected[i],classified[a.id])).length;
    options.onChange?.({
      activeAnimal:index, mounted, daysByAnimal:[...days], classified:{...classified}, inspected:[...inspected], began:[...began],
      running, doneCount, stageName:cur.stageName, history:cur.history, ready:doneCount===3,
    });
    if (msg) hint(typeof msg==='function' ? msg():msg);
  }
  function startObserve() {
    if (current().completed) {
      days[index] = 0;
      inspect();
    }
    running = !running;
    emit(running ? current().animalName+'의 자람을 관찰하고 있어요.' : '관찰을 잠시 멈췄어요.');
  }
  loupe(()=>{
    if (mounted<0) return;
    const stage = evaluateNurseryAnimal(mounted,days[mounted]).stage;
    const center = stages[mounted][stage].getWorldPosition(V(0,0,0));
    center.y += mounted===2 ? 0.02 : 0.085;
    return [center, mounted===2 ? 0.43 : 0.64];
  },scope.mesh);
  bind({
    NurseryScope:{
      y:0.22,tip:needScope,
      hit:p=>findBed(p,centers,0.37,-0.04),
      move:p=>scope.place(V(p.x,0.57,p.z)),
      release(i) {
        running=false;
        if (i<0) {scope.park(); mounted=-1; emit(needScope); return;}
        dock(i);
        inspect();
        if(!current().completed) startObserve();
        else emit(began[i]?'태어나는 방법을 골라 주세요.':'관찰 날짜를 앞으로 되돌려 처음 모습도 관찰하세요.');
      },
    },
  },scope,(dt,t)=>{
    if (running) {
      const {endDays} = current();
      days[index] = Math.min(endDays,days[index]+dt*endDays/5.5);
      saveTimer += dt;
      if(days[index]===endDays){
        running=false;
        emit(mounted!==index?needScope:began[index]?'관찰을 마쳤어요. 태어나는 방법을 골라 주세요.':'처음 모습과 지금 모습을 관찰경으로 비교해요.');
      }
      else if (saveTimer>0.24) {saveTimer=0; emit();}
    }
    stages.forEach((group,i)=>{
      const {stage} = evaluateNurseryAnimal(i,days[i]);
      group.forEach((obj,j)=>{obj.visible = stage===j;});
    });
    get('Chick_Stage2').rotation.y=.21*Math.sin(t*2.75);
    get('Chick_Stage2').rotation.x=.062*Math.max(0,Math.sin(t*3.62))**4;
    get('ChickHeadPivot').rotation.x=.39*Math.max(0,Math.sin(t*3.62))**4;
    get('ChickHeadPivot').rotation.y=.14*Math.sin(t*2.1);
    // Keep the hind feet planted as the puppy lifts one forepaw at a time.
    for(const side of [-1,1]) {
      get('ForeLeg_'+side).rotation.x=-.32*Math.max(0,side*Math.sin(t*2.42))**6;
    }
    get('MomEar_-1').rotation.x=.043*Math.sin(t*3.3);
    get('PupTailPivot').rotation.z = Math.sin(t*9)*0.42;
    get('TadTail1').rotation.y = Math.sin(t*8)*0.45;
    get('TadTail2').rotation.y = Math.sin(t*7)*0.35;
    for(const j of [1,2]) {
      const tad=get('Frog_Stage'+j);
      const a=t*1.1;
      tad.position.x=-.06+.072*Math.sin(a);
      tad.position.z=.04+.075*Math.cos(a);
      tad.rotation.y=a;
    }
    get('Puppy_Stage0').scale.y=1+.012*Math.sin(t*2.04);
    get('Puppy_Stage1').scale.y=1+.016*Math.sin(t*3.01);
    get('Chick_Stage1').rotation.x=.047*Math.sin(t*3.55);
    const cur = current();
    board('동물 보육실 · '+cur.animalName+' · '+Math.floor(cur.days)+'일째',cur.stageName,
      mounted===index ? '관찰경으로 본 모습 · '+(cur.stage+1)+'단계' : needScope);
    return {reading:reading(index),key:[mounted,index],running,living:mounted!==-1||days.some(d=>d>0)};
  });
  function guidance(){
    if(mounted!==index)return needScope;
    if(classified[current().id])return current().animalName+' · 분류 기록이 있어요.';
    if(!began[index])return '관찰 날짜로 처음 모습도 확인하세요.';
    if(inspected[index]>=current().endDays)return '처음과 마지막 모습을 모두 봤어요. 태어나는 방법을 골라요.';
    return '관찰경을 올려 두었어요. 관찰 날짜를 바꾸거나 이어서 관찰해요.';
  }
  emit(guidance);
  return controls({
    selectedView:()=>subjects[index],
    setDays(value){
      running=false;
      days[index]=clamp(Number(value),0,current().endDays);
      emit(guidance);
    },
    startObserve,
    selectAnimal(i) {
      running=false;
      if(!NURSERY_ANIMALS[i])return;
      index=i;
      emit(guidance);
    },
    classifyActive(choice) {
      if (mounted!==index) return hint(needScope);
      if(!began[index]) return hint('관찰경을 올리고 날짜를 되돌려 처음 모습을 살펴보세요.');
      if(inspected[index]<current().endDays) return hint('관찰경으로 마지막 모습도 확인하세요. 날짜를 직접 바꿀 수 있어요.');
      if (!canClassify(index,inspected[index],choice)) return hint([
        '다시 살펴보세요. 21일 무렵 병아리가 무엇을 깨고 나왔나요?',
        '다시 살펴보세요. 63일 무렵 강아지는 어디에서 나왔나요?',
        '다시 살펴보세요. 물속에서 올챙이를 감싸고 있던 것은 무엇인가요?',
      ][index]);
      classified[current().id]=choice;
      emit('맞아요! '+current().animalName+' · '+NURSERY_ANIMALS[index].birthLabel);
    },
    resetApparatus() {
      mounted=-1; running=false;
      scope.park();
      emit(needScope);
    },
  });
}


export const mountSeeds3D = (canvas,options={}) => wetBench(canvas, options, true);
export const mountGrowth3D = (canvas,options={}) => wetBench(canvas, options, false);

async function wetBench(canvas,options,seeds) {
  const {root,get,tool,bind,controls,hint,board,plaque} = await setup(canvas,options,seeds?'seeds':'growth',seeds?1.53:1.92,seeds?4.6:3.4);
  const init = options.initialValue || {};
  let placed = [...(init.placed || [false,false])];
  let doses = [...(init.doses || [0,0])];
  let owners=[...(init.owners||[0,1])];
  let spans=Array.isArray(init.spans)?[...init.spans]:[];
  let comparison=init.comparison||null;
  const task=seeds?'seeds':'growth';
  let tempC = init.tempC ?? 22, rightShaded = init.rightShaded ?? false;
  let days = init.elapsedDays ?? init.days ?? 0, running=false, flight=null, timer=0;
  const vessel = seeds?'WaterDropper':'WateringCan';
  const water = tool(vessel,seeds?V(0,0.025,0.7):V(0,0.12,0.65),seeds?0.05:0.11,seeds?0.006:0.095);
  const item = seeds?'콩 씨를 담은 솜':'화분';
  const sampleIds = seeds?['SeedPadLeft','SeedPadRight']:['Pot_Sun','Pot_Dark'];
  const centers = seeds?[-0.44,0.44]:[-0.52,0.52];
  const centerZ = seeds?-0.04:-0.05;
  const bedHeight = seeds?0.084:0.29;
  const beds = centers.map(x=>V(x,seeds?0.05:0.056,centerZ));
  const home = centers.map(x=>V(Math.sign(x)*(seeds?0.93:1.31),0,seeds?0.65:0.22));
  const needSetup = seeds?'콩 씨가 놓인 솜을 빈 유리 접시에 하나씩 올리세요.':'화분을 빈 받침에 하나씩 올리세요. 빈자리로 옮겨도 돼요.';
  const needWater = seeds?'스포이트 끝을 한쪽 솜에 맞춰 두 번 물을 떨어뜨리세요.':'두 화분에 물을 두 번씩 주고 오른쪽에 차광 상자를 내리세요.';
  const names = ['Left','Right'];
  const labels = centers.map(x=>plaque('준비','#875932',x,0.115,0.45,0.63,0.15,-0.45));
  const samples = sampleIds.map((id,i)=>{
    const sample = seeds?new THREE.Group():get(id);
    if (seeds) {
      sample.name=id;
      root.add(sample);
      sample.add(get('Pad_'+names[i]));
      for (let j=0;j<5;j++) sample.add(get('Bean_'+names[i]+'_'+j));
      home[i].y=-0.016;
    }
    const side=owners.indexOf(i);
    sample.position.copy(placed[side]?beds[side]:home[i]);
    return sample;
  });
  const surfaces = seeds?names.map(n=>get('Pad_'+n)):['Sun','Dark'].map(n=>get('PotSoil_'+n));
  surfaces.forEach(mesh=>{mesh.material=mesh.material.clone();});
  const hood = get('ShadeHood');
  const hoodTop = .74;
  if (hood) hood.position.y = rightShaded ? 0.04 : hoodTop;
  let lifting = false;
  const drop = new THREE.Mesh(new THREE.SphereGeometry(seeds?0.028:0.035,fluidDetail(7,14,24),fluidDetail(5,12,18)),
    new THREE.MeshStandardMaterial({color:'#1f9fe4',roughness:0.08,transparent:true,opacity:0.92}));
  drop.visible=false;
  root.add(drop);
  const aimHeight=seeds ? .405:.79;
  const angle = seeds?new THREE.Euler(-PI/2,0,0):new THREE.Euler(0,0,1.03);
  const tip = (seeds ? V(0,.04,-.208):V(-.264,.108,0)).applyEuler(angle);
  const splash=new THREE.Group();
  root.add(splash);
  let splashTime=1;
  const ring=new THREE.Mesh(new THREE.RingGeometry(.84,1,30),new THREE.MeshBasicMaterial({
    color:'#a4e7fa',transparent:true,side:THREE.DoubleSide,depthWrite:false,
  }));
  ring.rotation.x=-PI/2;
  splash.add(ring);
  const drops=Array.from({length:fluidDetail(3,6,10)},(_,i)=>{
    const bead=new THREE.Mesh(drop.geometry,drop.material);
    bead.scale.setScalar(.22+.085*Math.sin(i));
    splash.add(bead);
    return bead;
  });
  splash.visible=false;

  function conditions(){
    return {doses:[...doses],placed:[...placed],tempC,rightShaded};
  }
  function read() {
    return readLifeTrial(seeds,{...conditions(),days,spans});
  }
  function guide(){
    if(!placed.every(Boolean)) return !seeds && rightShaded && !placed[1] ? '차광 상자를 들어 올리면 빈 받침에 화분을 놓을 수 있어요.':needSetup;
    const ev=read();
    if (ev.completed) return seeds ? '7일 기록을 남겼어요. 싹튼 수와 씨의 뿌리를 비교해요.'
      :'7일 기록을 남겼어요. 차광 상자 단면에서 웃자란 줄기와 작고 옅은 잎을 비교해요.';
    if (!ev.comparable) return '도중에 조건을 바꿨어요. 날짜를 0일로 돌리면 지금 조건으로 다시 비교해요.';
    if (seeds && !ev.warmEnough) return '찬 곳에서 관찰 중이에요. 물만 비교할 때는 두 접시를 22 °C로 맞춰요.';
    if (seeds && doses.every(d=>d>0)) return '두 접시가 모두 젖었어요. 한쪽에 새 시료를 놓아 물을 주지 않은 쪽도 비교해요.';
    if (!seeds && rightShaded && doses[1]<2) return '오른쪽에 물을 더 주려면 차광 상자를 들어 올리세요.';
    if (ev.isFairWaterTest||ev.isFairLightTest) return '조건을 맞췄어요. 날짜를 옮기거나 관찰을 시작해 7일째까지 비교하세요.';
    return needWater;
  }
  function remember() {
    running=false;
    const prev=spans.at(-1)?.until||0;
    if(days>prev) spans.push({...conditions(),until:days});
  }
  function emit(msg) {
    const ev = read();
    if(ev.completed){
      comparison={days,...conditions(),...(seeds
        ? {counts:[ev.left.sproutedCount,ev.right.sproutedCount]}
        : {heights:ev.plants.map(p=>+p.height.toFixed(1))})};
    }
    const entry={
      ...conditions(),owners:[...owners],comparison,spans:[...spans],elapsedDays:days,days:days===7?7:Math.floor(days*10)/10,running,
      leftWet:ev.leftWet,rightWet:ev.rightWet,leftSprouted:ev.left?.sproutedCount,rightSprouted:ev.right?.sproutedCount,
      isFairWaterTest:ev.isFairWaterTest,leftWatered:ev.leftWatered,rightWatered:ev.rightWatered,
      leftCm:ev.leftCm && +ev.leftCm.toFixed(1),rightCm:ev.rightCm && +ev.rightCm.toFixed(1),isFairLightTest:ev.isFairLightTest,
      leafAreas:ev.plants?.map(p=>+p.leafArea.toFixed(1)),comparable:ev.comparable,
    };
    options.onChange?.({...entry,ready:lifeReady(task,entry)});
    if (msg) hint(msg);
  }
  function cancelFlight(){
    flight=null;
    drop.visible=false;
    water.park();
  }
  function refresh(side){
    if(flight) return hint('물이 떨어지는 중이에요.');
    if(![0,1].includes(side))return;
    running=false;days=0;spans=[];
    doses[side]=0;
    emit(sides[side]+' 시료를 새로 바꿨어요. 양쪽을 0일부터 다시 관찰해요.');
  }
  function setShade(on) {
    if (flight?.side===1) return hint('물이 흙에 닿을 때까지 기다려 주세요.');
    if (on===rightShaded) return;
    remember();
    rightShaded=on;
    emit(guide());
  }
  function setTemp(t) {
    if(![5,22].includes(t)||t===tempC)return;
    remember();tempC=t;
    emit(guide());
  }
  function setDays(next){
    if(flight)return hint('물이 먼저 시료에 닿아야 해요.');
    if(!placed.some(Boolean))return hint(needSetup);
    running=false;
    days=clamp(next,0,7);
    if(days===0)spans=[];
    else spans=spans.filter((s,i)=>!i || spans[i-1].until<days).map(s=>({...s,until:Math.min(s.until,days)}));
    emit(guide());
  }
  const blocked=i=>i===1 && rightShaded;
  const placeAt=(idx)=>placed[owners.indexOf(idx)]?beds[owners.indexOf(idx)]:home[idx];
  const parts = {};
  samples.forEach((sample,i)=>{
    const origin=()=>owners.indexOf(i);
    const locked=()=>!!flight || (placed[origin()] && blocked(origin()));
    parts[sample.name] = {
      tip:needSetup, y:seeds ? .08:.18,
      hit(p){
        if(locked())return -1;
        const target=findBed(p,centers,seeds ? .31:.29,centerZ);
        if(target>=0 && !blocked(target) && (!placed[target]||target===origin()))return target;
        return Math.hypot(p.x-home[i].x,p.z-home[i].z)<.29?2:-1;
      },
      move(p) {
        if (!locked()) sample.position.set(p.x,seeds ? .18:.127,p.z);
      },
      release(hit) {
        const side=origin();
        if(hit<0 || locked()){
          sample.position.copy(placeAt(i));
          return hint(flight?'물이 닿을 때까지 기다려 주세요.':rightShaded?'차광 상자를 먼저 올리거나 빈 받침을 찾아보세요.':'비어 있는 자리나 원래 놓인 곳으로 옮기세요.');
        }
        if(hit===side && placed[side]){sample.position.copy(beds[side]);return hint(guide());}
        remember();
        placed[side]=false;
        if(hit!==2){
          if(side!==hit){
            owners.reverse();
            doses.reverse();
            spans=spans.map(s=>({...s,doses:[...s.doses].reverse(),placed:[...s.placed].reverse(),
              rightShaded:false,darkBeforeSwap:s.darkBeforeSwap?[...s.darkBeforeSwap].reverse():[s.placed[1] && !!s.rightShaded,false],moved:true}));
          }
          placed[hit]=true;
        }
        sample.position.copy(placeAt(i));
        emit(guide());
      },
    };
  });
  function wetTarget(p) {
    const idx=samples.findIndex(sample=>Math.hypot(p.x-sample.position.x,p.z-sample.position.z)<(seeds ? .307:.19));
    return idx===-1 ? -1 : owners.indexOf(idx);
  }
  parts[vessel] = {
      tip:needWater,y:bedHeight,tipOffset:tip,
    hit(p){
      const i=wetTarget(p);
      return !flight && i>=0 && !(placed[i]&&blocked(i)) && doses[i]<2 ? i:-1;
    },
    move(p) {
      if (!flight) water.place(V(p.x,aimHeight,p.z).sub(tip),angle);
    },
    release(i,p) {
      if(flight)return;
      const target=wetTarget(p);
      if(target>=0 && i<0) {
        water.park();
        return hint(placed[target]&&blocked(target)?'먼저 차광 상자를 들어 올려 주세요.':'이미 충분히 젖었어요. 새 시료로 바꿔 다시 물을 줄 수 있어요.');
      }
      running=false;
      const floor=i>=0 ? samples[owners[i]].position.y+(seeds ? .035:.231):.008;
      flight={side:i,t:0,floor};
      drop.position.set(p.x,aimHeight,p.z);
      drop.scale.setScalar(1);
      drop.visible=true;
    },
  };
  if (seeds) {
    parts.SeedThermometer = {
      z:-0.08,tip:'온도계의 위아래 눈금을 향해 끌어요.',
      hit:p=>p.y>0.3?22:5,move:()=>{},release:t=>{if(t>=0) setTemp(t);},
    };
  } else {
    parts.ShadeHood = {
      z:0.18,tip:'차광 상자를 끌어 올리거나 아래로 내리세요.',
      start:()=>{lifting=true;}, save:()=>()=>{lifting=false;}, hit:p=>p.y<1.245?1:0,
      move:p=>{hood.position.y=clamp(p.y-0.88,0.04,hoodTop);},
      release:i=>{lifting=false; if(i>=0) setShade(i===1);},
    };
  }

  bind(parts,water,(dt)=>{
    if (flight) {
      flight.t+=dt;
      drop.position.y=fallHeight(aimHeight,flight.t);
      const stretch=1+Math.min(.30,flight.t*1.1);
      drop.scale.set(1/Math.sqrt(stretch),stretch,1/Math.sqrt(stretch));
      if (drop.position.y<=flight.floor) {
        const i=flight.side;
        splash.position.copy(drop.position);
        splash.position.y=flight.floor+.002;
        splashTime=0;
        cancelFlight();
        if(i>=0) {
          remember();
          doses[i]++;
          emit(sides[i]+' 시료에 물 '+doses[i]+' / 2회. '+guide());
        } else hint('시료를 벗어났어요. 물이 떨어질 곳에 초록색 고리가 보이는지 확인하세요.');
      }
    }
    splashTime+=dt;
    splash.visible=splashTime<.245;
    if(splash.visible){
      const f=splashTime/.245;
      ring.scale.setScalar(.025+f*.08);
      ring.material.opacity=.84*(1-f);
      drops.forEach((d,j)=>{
        const a=j*2.4;
        d.position.set(.09*f*Math.cos(a),Math.max(0,f*(1-f)*.17),.09*f*Math.sin(a));
      });
    }
    if(running) {
      days=Math.min(7,days+dt*1.4);
      timer+=dt;
      if(days===7){ running=false; emit(guide()); }
      else if(timer>=.2){timer=0;emit();}
    }
    const ev=read();
    surfaces.forEach((mesh,sampleIndex)=>{
      const i=owners.indexOf(sampleIndex);
      const wet=doses[i]/2;
      mesh.material.color.set(seeds?'#f8f5ec':'#805334').lerp(new THREE.Color(seeds?'#74bed6':'#382519'),wet);
      mesh.material.roughness=0.9-0.48*wet;
      labels[i].update(placed[i]?sides[i]+' · 물 '+doses[i]+'/2':sides[i]+' · 비어 있음',wet?'#226381':'#865534');
      if (seeds) {
        const side=names[sampleIndex];
        const growth = i ? ev.right : ev.left;
        growth.perSeed.forEach((g,j)=>{
          const suffix = side+'_'+j;
          const sprout = get('Sprout_'+suffix);
          sprout.visible=g>=0.35;
          sprout.scale.setScalar(Math.max(0.01,g));
          for (const part of sprout.children) {
            if (!part.name.startsWith('Root')) part.visible=!part.name.startsWith('Radicle') && g>=0.52;
          }
          get('BeanBody_'+suffix).scale.setScalar(1+wet*0.16*Math.min(1,days/2));
        });
        get('SeedMercury').scale.y=tempC===22?0.82:0.24;
      } else {
        const suffix = sampleIndex?'Dark':'Sun';
        const plant=ev.plants[i];
        const stem = get('Stem_'+suffix), crown = get('Crown_'+suffix);
        const thickness=plant.thickness/2.2;
        stem.scale.set(thickness,plant.height*.036/.30,thickness);
        crown.position.y=plant.height*.036;
        crown.scale.setScalar(.485+.22*Math.sqrt(plant.leafArea));
        crown.rotation.z=-(plant.wilt*.55+plant.pale*.28);
        for(let k=0;k<4;k++) get('Leaf_'+suffix+'_'+k).material.color.set('#4b8b24')
          .lerp(new THREE.Color('#e8d774'),plant.pale);
        get('StemMesh_'+suffix).material.color.set('#628c32').lerp(new THREE.Color('#ebda95'),plant.pale);
      }
    });
    if (hood && !lifting) hood.position.y+=((rightShaded?0.04:hoodTop)-hood.position.y)*Math.min(1,dt*12);
    const row = seeds ? '싹튼 씨    왼쪽 '+ev.left.sproutedCount+'알    오른쪽 '+ev.right.sproutedCount+'알'
      : '줄기    왼쪽 '+ev.leftCm.toFixed(1)+' cm    오른쪽 '+ev.rightCm.toFixed(1)+' cm';
    board((seeds?'콩 씨 발아':'빛과 자람')+' · '+tempC+' °C · '+days.toFixed(1)+'일째',
      placed.every(Boolean)?row:needSetup, '물 준 횟수    왼쪽 '+doses[0]+'회    오른쪽 '+doses[1]+'회');
    const sliding=hood && Math.abs(hood.position.y-(rightShaded ? .04:hoodTop))>.001;
    return {reading:days.toFixed(1)+'일 · '+(placed.some(Boolean)?row:'왼쪽 물 '+doses[0]+'/2 · 오른쪽 물 '+doses[1]+'/2'),
      cutaway:rightShaded && !lifting && days>0,
      running:running||flight||splash.visible||sliding,key:[...doses,...owners,...placed,tempC,rightShaded,!!flight,splash.visible]};
  });
  emit(guide());
  const view=i=>({
    cutaway:!seeds && i===1,
    center:()=>samples[owners[i]].position.clone().add(V(0,seeds ? .061:.333+.012*read().plants[i].height,0)),
    ratio:seeds ? .298:.36,polar:seeds ? .43:1.4,azimuth:seeds ? .16:0,
    read:()=>{
      const ev=read();
      return sides[i]+(placed[i]?' · ':' 받침 밖 · ')+(seeds ? (i?ev.right:ev.left).sproutedCount+' / 5알 · '+tempC+' °C'
        :ev.plants[i].height.toFixed(1)+' cm · 잎 '+ev.plants[i].leafArea.toFixed(1)+' cm²');
    },
    hint:()=>seeds?'씨의 오목한 배꼽과 하얀 어린뿌리, 초록 떡잎을 관찰하세요.':
      (i===1 && placed[1]&&rightShaded?'차광 상자 안쪽을 보여 주는 단면이에요. ':'')+'잎 색과 넓이, 줄기 굵기와 길이를 비교해요.',
  });
  return controls({
    views:[view(0),view(1),{
      center:()=>water.mesh.position.clone().add(V(0,seeds ? .04:0,0)),ratio:seeds ? .167:.184,polar:1.01,azimuth:.17,
      read:()=>seeds?'눈금 스포이트 · 한 번에 한 방울':'물뿌리개 · 한 번에 한 눈금',
      hint:()=> '물방울이 닿은 뒤에만 관찰 기록에 더해져요.',
    }],
    refresh,setTemp,setDays,toggleShade:()=>setShade(!rightShaded),
    startObserve() {
      if (flight) return hint('물이 닿은 뒤 시작해 주세요.');
      if (!placed.some(Boolean)) return hint(needSetup);
      if (days>=7) {days=0;spans=[];}
      running=!running;
      emit(running?'각 시료의 변화를 비교해요. 중간에 바꾼 조건은 그때부터 적용돼요.':'관찰을 잠시 멈췄어요.');
    },
    resetApparatus() {
      cancelFlight();splash.visible=false;splashTime=1;
      placed=[false,false];owners=[0,1];doses=[0,0];tempC=22;rightShaded=lifting=false;
      samples.forEach((sample,i)=>sample.position.copy(home[i]));
      running=false;days=0;spans=[];
      emit('시료와 기구를 정리했어요. 완료한 7일 비교 기록은 남아요.');
    },
  });
}


export async function mountSeasons3D(canvas,options={}) {
  const {root,get,tool,bind,controls,hint,board,plaque} = await setup(canvas,options,'seasons',1.93,3.4);
  const init=options.initialValue || {};
  let days=init.elapsedDays ?? init.days ?? 0, running=false, timer=0;
  const sensors=new Set((init.sensors||[]).filter(id=>id==='tree'||id==='bean'));
  let comparisons={...init.comparisons};
  let scrubbing=false;
  const dateText=()=>evaluateGreenhouseSeasons(days).calendar;
  const guide=()=>{
    if(sensors.size<2) return sensors.size ? (sensors.has('tree')?'콩':'나무')+' 화단에도 기록계를 대세요. 날짜는 언제든 옮길 수 있어요.':needSensors;
    if(comparisons.fruit==null) return '두 센서를 꽂았어요. 위쪽 날짜 손잡이를 첫해 가을로 옮겨 두 식물의 열매를 찾아요.';
    return comparisons.winter===730?'두 시기를 기록했어요. 같은 나무가 둘째 해 봄에 다시 꽃피는지도 살펴보세요.':'날짜 손잡이를 맨 오른쪽으로 옮겨 두 번째 겨울의 모습을 확인하세요.';
  };
  const ids=['bean','tree'], names=['콩','나무'], centers=[-0.52,0.5];
  const logger=tool('SeasonLogger',V(0,0.07,0.69),0.095,0.06);
  const needSensors='날짜 손잡이를 자유롭게 끌어 보세요. 두 화단의 흙에 기록계를 대고 센서를 꽂으면 기록을 남길 수 있어요.';
  const labels=centers.map(x=>plaque('준비','#4e8a3c',x,0.14,0.49,0.79,0.16,-0.42));
  const probes=ids.map((id,i)=>{
    const probe=new THREE.Group();
    probe.name='Probe_'+id;
    probe.position.set(centers[i]-.205,.12,.155);
    const stem=new THREE.Mesh(new THREE.CylinderGeometry(0.009,0.009,0.17,10),
      new THREE.MeshStandardMaterial({color:'#708886',metalness:0.5}));
    stem.position.y=0.085;
    const led=new THREE.Mesh(new THREE.SphereGeometry(0.03),new THREE.MeshStandardMaterial({color:'#32e5a3',emissive:'#129f5e'}));
    led.position.y=0.17;
    const casing=new THREE.Mesh(new THREE.CylinderGeometry(.032,.034,.086,16),
      new THREE.MeshStandardMaterial({color:'#214e5f',metalness:.32,roughness:.42}));
    casing.position.y=.128;
    probe.add(stem,led,casing);
    root.add(probe);
    return probe;
  });
  function emit(msg) {
    const ev=evaluateGreenhouseSeasons(days);
    const before=JSON.stringify(comparisons);
    comparisons=seasonalEvidence(comparisons,days,[...sensors]);
    if(before!==JSON.stringify(comparisons))msg=guide();
    ids.forEach((id,i)=>{
      probes[i].visible=sensors.has(id);
      labels[i].update(names[i]+' · '+(sensors.has(id)?'기록 중':'센서 자리'),sensors.has(id)?'#176b49':'#845534');
    });
    options.onChange?.({
      elapsedDays:days,days:Math.round(days),year:ev.year,seasonName:ev.seasonName,calendar:ev.calendar,
      temperatureC:+ev.temperatureC.toFixed(1),daylightHours:+ev.daylightHours.toFixed(1),
      beanCm:+ev.beanCm.toFixed(1),treeCm:+ev.treeCm.toFixed(1),
      beanFruit:ev.beanFruit,treeFruit:ev.treeFruit,sensors:[...sensors],running,
      comparisons:{...comparisons},ready:lifeReady('plant-cycles',{comparisons}),
    });
    if (msg) hint(msg);
  }
  function setDays(next) {
    running=false;
    days=clamp(next,0,730);
    emit(guide());
  }
  const canopy=get('TreeCanopyGroup');
  const palette=['#7fb449','#307138','#d27827','#8b7b6b'];
  const materials=new Set();
  canopy.traverse(c=>{if(c.material) materials.add(c.material);});
  bind({
    ...Object.fromEntries(ids.map((id,i)=>['Probe_'+id,{
      y:.16,tip:'센서를 앞으로 꺼내면 기록이 잠시 중단돼요.',
      hit:p=>p.z>.43?1:-1,
      move:p=>{if(sensors.has(id))probes[i].position.set(p.x,.23,p.z);},
      release(away){
        probes[i].position.set(centers[i]-.205,.12,.155);
        if(away===1 && sensors.has(id)){
          sensors.delete(id);
          emit(names[i]+' 화단에서 센서를 뺐어요. 기록계로 다시 설치할 수 있어요.');
        }else hint(guide());
      },
    }])),
    SeasonLogger:{
      y:0.13,tip:needSensors,
      hit:p=>findBed(p,centers,0.34,-0.05),
      move:p=>logger.place(V(p.x,0.29,p.z)),
      release(i) {
        logger.park();
        if (i<0) return hint(needSensors);
        sensors.add(ids[i]);
        emit(guide());
      },
    },
    SunOrb:{
      z:-.36,tip:'날짜 손잡이를 좌우로 끌어 두 해의 계절을 살펴요.',
      start:()=>{scrubbing=true;},
      save:()=>{const before=days;return ()=>{days=before;scrubbing=false;};},
      hit:p=>Math.round(730*clamp((p.x+0.86)/1.72,0,1)),
      move(p){days=this.hit(p);},release(day){scrubbing=false;setDays(day);},
    },
  },logger,dt=>{
    if (running && !scrubbing) {
      days=Math.min(730,days+dt*55);
      timer+=dt;
      if (days===730) setDays(730);
      else if(timer>=0.24) {timer=0; emit();}
    }
    const ev=evaluateGreenhouseSeasons(days);
    get('SunOrb').position.set(-.86+1.72*days/730,1.27,-.36);
    get('LightIndicator').scale.x=Math.max(.06,ev.daylightHours/15);
    get('TemperatureIndicator').scale.x=clamp((ev.temperatureC+2)/28,.025,1);
    get('GhGround').material.color.set(['#81a956','#50833c','#b98648','#d5e0e6'][ev.seasonIndex]);
    get('GhSnowCap').visible=ev.snowAmount>0;
    get('BeanSeedMarker').visible=ev.beanAlive && ev.beanCm<1;
    get('BeanPlantMesh').visible=ev.beanAlive && ev.beanCm>=1;
    get('BeanPlantMesh').scale.setScalar(Math.max(0.06,ev.beanCm/60));
    get('BeanFlowers').visible=ev.beanFlowering;
    get('BeanPods').visible=ev.beanFruit;
    get('PerennialTree').scale.y=0.81*ev.treeCm/80;
    canopy.visible=ev.treeFoliage>0;
    canopy.scale.setScalar(0.72+0.28*ev.treeFoliage);
    materials.forEach(m=>m.color.set(palette[ev.seasonIndex]));
    get('TreeBlossoms').visible=ev.treeBlossom;
    get('TreeFruits').visible=ev.treeFruit;
    board(ev.calendar+' · '+ev.temperatureC.toFixed(1)+' °C',
      '콩    '+(ev.beanAlive?ev.beanCm.toFixed(1)+' cm'+(ev.beanFruit?' · 열매':''):'한살이를 마침'),
      '나무    '+ev.treeCm.toFixed(1)+' cm'+(ev.treeBlossom?' · 봄꽃':ev.treeFruit?' · 열매':ev.snowAmount?' · 겨울나기':''));
    const reading=ev.calendar+' · '+Math.floor(days)+'일 · 낮 '+ev.daylightHours.toFixed(1)+'시간';
    return {reading,running,key:[days,sensors.size]};
  });
  emit(guide());
  const plotView=i=>({
    center:()=>V(centers[i],i===0 ? .472:.653,-.05),ratio:i===0 ? .34:.535,polar:1.25,azimuth:i===0?-.32:.164,
    read:()=>{
      const ev=evaluateGreenhouseSeasons(days);
      const state=i===0?(ev.beanFruit?'꼬투리':ev.beanFlowering?'꽃':!ev.beanAlive?'한살이 마침':ev.beanCm<1?'씨':'자람')
        :(ev.treeBlossom?'꽃':ev.treeFruit?'사과':ev.snowAmount?'겨울눈':'잎과 가지');
      return names[i]+' · '+ev.calendar+' · '+state;
    },
    hint:()=>{
      const ev=evaluateGreenhouseSeasons(days);
      if(i===0) return !ev.beanAlive?'한해살이 콩의 한살이가 끝났어요. 새 씨는 심지 않았어요.'
        :ev.beanFruit?'첫해 꼬투리 안에 다음 세대의 씨가 들어 있어요.'
        :ev.beanFlowering?'콩꽃이 지는 자리에 꼬투리가 열려요.':ev.beanCm<1?'흙 속 콩 씨를 찾아보세요.':'콩 줄기와 잎이 자라고 있어요.';
      return ev.treeFruit?'사과가 달린 가지를 찾아보세요. 꽃이 진 자리에 열매가 생겼어요.'
        :ev.treeBlossom?'봄에 핀 꽃을 찾아보세요. 이 가지에 나중에 무엇이 생길까요?'
        :ev.snowAmount?'겨울에 잎이 떨어져도 줄기와 겨울눈이 살아 있어요.':'나무의 잎과 가지가 계절에 따라 달라지는 모습을 살펴보세요.';
    },
  });
  return controls({
    views:[plotView(0),plotView(1),{
      center:()=>logger.mesh.position.clone().add(V(0,.032,0)),ratio:.153,polar:1.12,azimuth:.25,
      read:()=>dateText()+' · 센서 '+sensors.size+'/2',hint:()=> '위쪽 막대는 기온, 아래쪽 막대는 낮 길이를 나타내요.',
    }],
    setDays,
    toggleRun() {
      if (days===730) days=0;
      running=!running;
      emit(running?(sensors.size===2?'두 해 동안 꽃과 열매가 언제 생기는지 살펴보세요.':needSensors):guide());
    },
    resetApparatus() {
      running=false; days=0; sensors.clear(); logger.park(); emit(needSensors);
    },
  });
}
