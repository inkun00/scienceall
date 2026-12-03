import { TRANSFER_CUPS } from '../physics/water-transfer.js';
import { attach, barMagnet, tabletop } from './mechanics-scenes.js';

export function springScene(ctx) {
  const { THREE, root, at, box, cylinder, group } = ctx;
  tabletop(ctx);
  const stand = at(group(),110,16,-10);
  root.add(stand);
  attach(stand, box(7,161,9,'#768a98'),-55,-75);
  attach(stand, box(71,6,12,'#455f72'),-23,3);
  attach(stand, box(87,7,28,'#465e71'),-42,-158);
  const shelf = at(group(), 306, 163, -8);
  root.add(shelf);
  attach(shelf, box(154, 5, 26, '#94a7ab'));
  for (const x of [-62, 62]) attach(shelf, box(7, 18, 16, '#657c87'), x, -11);
  const helix=[];
  for(let i=0;i<=144;i++) {
    const a=i/144*2*Math.PI*10;
    helix.push(new THREE.Vector3(5*Math.cos(a), -37*i/144, 5*Math.sin(a)));
  }
  const wire = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helix),180,1.2,7,false),ctx.material('#536b7b'));
  root.add(at(wire,110,19,5));
  const hook = new THREE.Mesh(new THREE.TorusGeometry(5,1.5,8,28,Math.PI*1.65),ctx.material('#667d8c'));
  root.add(hook);
  const bundles=[group(),group()];
  root.add(...bundles);
  const hanger = group();
  root.add(hanger);
  attach(hanger, box(70, 2, 3, '#687f89'));
  for (const x of [-35, 0, 35]) attach(hanger, cylinder(1.5, 1.5, 6, '#687f89'), x, x === 0 ? 3 : -3);
  const bag=attach(bundles[0],ctx.sphere(21,'#c5a071'));
  bag.scale.set(1.22,.73,.72);
  attach(bundles[0],cylinder(7,9,6,'#a48761'),0,14);
  attach(bundles[1],box(44,28,22,'#8399a7'));
  bundles[1].rotation.set(.18,-.15,0);
  for(const g of bundles) attach(g,new THREE.Mesh(new THREE.TorusGeometry(4,1.4,8,24),ctx.material('#6d735f')),0,17,0);
  return ({reading}, positions, items) => {
    const height=32+reading*8;
    wire.scale.y=height/37;
    at(hook,110,20+height,6);
    hanger.visible = items.every((item) => item.seated);
    at(hanger, 110, 22 + height, 8);
    items.forEach((item,i)=>{const p=positions.get(item.id)??item;at(bundles[i],p.x,p.y,12);});
  };
}

export function transferScene(ctx) {
  const { THREE, root, at, cylinder, group } = ctx;
  tabletop(ctx, 191);
  const water = new THREE.MeshStandardMaterial({
    color: '#4aa6bd', transparent: true, opacity: .82, roughness: .22, depthWrite: false, side: THREE.DoubleSide,
  });
  function waterBody(radius, height) {
    const sides = 48;
    const bottom = [], top = [];
    for (let i = 0; i < sides; i++) {
      const a = 2 * Math.PI * i / sides, x = radius * Math.cos(a), z = radius * Math.sin(a);
      bottom.push(new THREE.Vector3(x, -height / 2, z));
      top.push(new THREE.Vector3(x, height / 2, z));
    }
    const faces = [bottom, top.slice().reverse()];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      faces.push([bottom[i], top[i], top[j], bottom[j]]);
    }
    const slices = Array.from({ length: 48 }, (_, i) => {
      const u = 2 * (i + .5) / 48 - 1;
      return { x: radius * u, width: Math.sqrt(1 - u * u) };
    });
    const area = slices.reduce((sum, { width }) => sum + width, 0);
    const geometry = new THREE.BufferGeometry();
    const vertices = new THREE.Float32BufferAttribute(sides * 24 * 3, 3);
    geometry.setAttribute('position', vertices);
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.hypot(radius, height / 2));
    const mesh = new THREE.Mesh(geometry, water);
    let previousAngle, previousFill;
    function shape(fill, angle) {
      mesh.visible = fill > 0;
      if (!mesh.visible || (angle === previousAngle && fill === previousFill)) return;
      previousAngle = angle;
      previousFill = fill;
      // Find the level enclosing the measured volume, then clip all glass-interior faces against it.
      const slope = Math.tan(angle);
      let lo = -Math.abs(slope) * radius - height / 2, hi = -lo;
      for (let step = 0; step < 22; step++) {
        const mid = (lo + hi) / 2;
        let volume = 0;
        for (const { x, width } of slices) volume += width * Math.max(0, Math.min(height, mid + slope * x + height / 2));
        if (volume < fill * height * area) lo = mid;
        else hi = mid;
      }
      const level = (hi + lo) / 2, intersections = [];
      let count = 0;
      function polygon(points) {
        for (let i = 1; i < points.length - 1; i++) {
          for (const p of [points[0], points[i], points[i + 1]]) vertices.setXYZ(count++, p.x, p.y, p.z);
        }
      }
      for (const face of faces) {
        const wet = [];
        for (let i = 0; i < face.length; i++) {
          const a = face[i], b = face[(i + 1) % face.length];
          const da = a.y - slope * a.x - level, db = b.y - slope * b.x - level;
          if (da <= 0) wet.push(a);
          if ((da > 0) === (db > 0)) continue;
          const cut = a.clone().lerp(b, da / (da - db));
          wet.push(cut);
          if (!intersections.some((p) => p.distanceToSquared(cut) < 1e-8)) intersections.push(cut);
        }
        polygon(wet);
      }
      if (intersections.length >= 3) {
        const centre = new THREE.Vector3();
        for (const p of intersections) centre.add(p);
        centre.multiplyScalar(1 / intersections.length);
        const phi = (p) => Math.atan2(p.z - centre.z, (p.x - centre.x) / Math.cos(angle));
        intersections.sort((a, b) => phi(b) - phi(a));
        polygon(intersections);
      }
      geometry.setDrawRange(0, count);
      vertices.needsUpdate = true;
      geometry.computeVertexNormals();
    }
    return { mesh, shape };
  }

  const cups = TRANSFER_CUPS.map(({radius,height}) => {
    const mount = group(), shell = group();
    root.add(mount);
    mount.add(shell);
    mount.rotation.x = .15;
    const glass = new THREE.MeshPhysicalMaterial({ color: '#b2d0da', transparent: true, opacity: .22, roughness: .16,
      metalness: .05, side: THREE.DoubleSide, depthWrite: false });
    shell.add(new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 40, 1, true), glass));
    const ring = new THREE.TorusGeometry(radius, 1.4, 8, 44);
    for (const y of [-height / 2, height / 2]) {
      const rim = attach(shell, new THREE.Mesh(ring, ctx.material('#708e9b')), 0, y);
      rim.rotation.x = Math.PI / 2;
    }
    for (let i = 1; i <= 8; i++) attach(shell, ctx.box(i % 2 ? 5 : 9, 1, .7, '#577e8a'), -radius * .51, -height / 2 + i * height / 10, radius * .87);
    const water = waterBody(radius - 1.3, height - 2);
    shell.add(water.mesh);
    return { mount, shell, water, radius, height };
  });
  const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(13, 0), ctx.material('#827665'));
  stone.scale.set(1.1, .71, .82);
  stone.rotation.set(.12, .2, .09);
  root.add(stone);
  const puddle = new THREE.Mesh(new THREE.SphereGeometry(1,28,12),
    new THREE.MeshStandardMaterial({color:'#60b4cb',roughness:.25,transparent:true,opacity:.65}));
  root.add(puddle);
  const stream = cylinder(1.65, 1.35, 1, '#54b4cc', 14);
  root.add(stream);
  const from = new THREE.Vector3(), to = new THREE.Vector3(), delta = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  return ({ tilted, stone: seatedStone, water: currentWater }, positions, items) => {
    items.slice(0, 2).forEach((item, i) => {
      const { mount, shell, water } = cups[i], pos = positions.get(item.id) ?? item;
      const held = tilted?.id === item.id;
      at(mount, pos.x, pos.y, 0);
      const angle = held ? Math.max(-89.8, Math.min(89.8, tilted.angle)) * Math.PI / 180 : 0;
      shell.rotation.z = -angle;
      water.shape(item.fill, angle);
    });
    const stonePos = positions.get('stone') ?? items[2];
    if (seatedStone && !stonePos.held) {
      const { shell, height } = cups[seatedStone === 'wide' ? 0 : 1];
      stone.position.set(0, -height / 2 + 8, 5);
      shell.localToWorld(stone.position);
    } else at(stone, stonePos.x, stonePos.y, 7);
    puddle.visible=currentWater.spilled>.01;
    if(puddle.visible){
      at(puddle,currentWater.spillX??200,190,8);
      const spread=7+Math.sqrt(currentWater.spilled)*2.2;
      puddle.scale.set(spread,1.4,spread*.52);
    }
    stream.visible = false;
    if (!tilted || !tilted.angle) return;
    const i = tilted.id === 'wide' ? 0 : 1;
    if (items[i].volume <= tilted.retained + .01) return;
    const source = cups[i], target = cups[1 - i];
    from.set((i === 0 ? 1 : -1) * source.radius, source.height / 2, 0);
    source.shell.localToWorld(from);
    if(tilted.target){
      to.set(0, -target.height / 2 + items[1 - i].fill * (target.height - 2) + 1, 0);
      target.shell.localToWorld(to);
    }else{
      at(puddle,tilted.lip.x,190,8);
      to.copy(puddle.position);
      if(puddle.visible)at(puddle,currentWater.spillX??200,190,8);
    }
    to.x = from.x;
    if (from.y <= to.y) return;
    delta.subVectors(from, to);
    stream.position.copy(from).add(to).multiplyScalar(.5);
    stream.scale.y = delta.length();
    stream.quaternion.setFromUnitVectors(up, delta.normalize());
    stream.visible = true;
  };
}

export function clipScene(ctx) {
  const {THREE,root,group,at}=ctx;
  tabletop(ctx);
  const magnet=barMagnet(ctx,296,35);
  root.add(at(magnet,200,130,-10));
  const bundle=group();
  root.add(bundle);
  const path=new THREE.CurvePath();
  const points=[[-2,5],[-2,-5],[-1,-7],[2,-7],[3,-5],[3,6],[2,8],[-2,8],[-4,6],[-4,-4]];
  for(let i=1;i<points.length;i++) path.add(new THREE.LineCurve3(new THREE.Vector3(...points[i-1],0),new THREE.Vector3(...points[i],0)));
  const wire=new THREE.TubeGeometry(path,48,.85,6,false);
  const clips=Array.from({length:6},(_,i)=>{
    const clip=attach(bundle,new THREE.Mesh(wire,ctx.material('#556f81')),(i%3-1)*9,5-Math.floor(i/3)*10,i*.5);
    clip.rotation.z=(i%2?-.28:.17);
    return clip;
  });
  return ({count},positions,items)=>{
    const p=positions.get('clips')??items[0];
    at(bundle,p.x,p.y,22);
    clips.forEach((clip,i)=>{clip.visible=i<count;});
  };
}

export function sampleReadingScene(ctx) {
  const {THREE,root,at,box,group}=ctx;
  const specimens=group();
  root.add(specimens);
  let lastActivity;
  const lens=group();
  root.add(lens);
  attach(lens,new THREE.Mesh(new THREE.TorusGeometry(16,2.6,12,44),ctx.material('#b39358')));
  const glass=attach(lens,new THREE.Mesh(new THREE.SphereGeometry(15,24,14),new THREE.MeshPhysicalMaterial({color:'#c4e9f0',transparent:true,opacity:.31,roughness:.1,depthWrite:false})));
  glass.scale.z=.17;
  const grip=attach(lens,box(7,19,7,'#39596c'),13,-17);
  grip.rotation.z=.64;
  const result=({activity},positions,items,zones)=>{
    if(activity!==lastActivity){
      lastActivity=activity;
      zones.forEach((zone,i)=>{
        const mount=at(group(),zone.x,zone.y);
        specimens.add(mount);
        const tray=attach(mount,box(zone.w*.84,6,48,'#738b98'),0,-15);
        tray.rotation.x=.36;
        if(activity.unit==='칸'){
          for(let j=0;j<100;j++){
            const tile=attach(mount,box(5.5,4.6,2,j<activity.values[i]?(i?'#ac9764':'#418dab'):'#dce4e4'),
              (j%10-4.5)*6,29-Math.floor(j/10)*5.2,5);
            tile.rotation.x=.16;
          }
        } else {
          const bulb=attach(mount,ctx.sphere(4.5,'#bd6950'),0,-10,8);
          const tube=attach(mount,ctx.cylinder(1.8,1.8,44,'#a8c6cd'),0,12,6);
          attach(mount,ctx.cylinder(1,1,activity.values[i]*1.8,'#b44c40'),0,bulb.position.y+activity.values[i]*.9,tube.position.z+2);
          for(let j=0;j<8;j++) attach(mount,box(j%2?5:9,.7,1,'#546c78'),9,-6+j*5.5,5);
        }
      });
    }
    const p=positions.get('lens')??items[0];
    at(lens,p.x,p.y,34);lens.rotation.x=.17;
  };
  return result;
}
