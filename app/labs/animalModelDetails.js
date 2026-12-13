import * as THREE from 'three';

// Local GLB coordinates are in metres, Y up. Additional meshes live under
// the existing joints so the webbing, claws and fin rays move with them.
const sides = [-1, 1];
function add(parent, geometry, color, options = {}) {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({color, roughness:.62, ...options}));
  parent.add(mesh);
  return mesh;
}
function oval(parent, color, xyz, radii) {
  const mesh = add(parent, new THREE.SphereGeometry(1, 16, 10), color);
  mesh.position.set(...xyz);
  mesh.scale.set(...radii);
  return mesh;
}
function ridge(parent, color, radius, ...points) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  return add(parent, new THREE.TubeGeometry(curve, points.length * 3, radius, 5), color);
}
function sheet(parent, color, points, opacity = 1) {
  const shape = new THREE.Shape(points.map(([x,y]) => new THREE.Vector2(x,y)));
  return add(parent, new THREE.ShapeGeometry(shape), color, {
    side:THREE.DoubleSide, opacity, transparent:opacity < 1, roughness:.32,
  });
}
function paint(node, color, roughness = .64) {
  node.material = node.material.clone();
  node.material.color.set(color);
  node.material.roughness = roughness;
}
function replace(parent, name) {
  const mesh = parent.getObjectByName(name);
  mesh.removeFromParent();
  mesh.geometry.dispose();
}
function whiskers(parent, x, y, z, length, color) {
  for (const side of sides) {
    for (let i = -1; i <= 1; i++) {
      ridge(parent,color,.0009,[x,y,side*z],[x+.016,y+.01*i,side*length*.64],[x+.014,y+.021*i,side*length]);
    }
  }
}

export function detailSpecimens(df, snail, frog) {
  for (const side of sides) {
    // Wings taper to the hinge, with a nodus, primary veins and pterostigma.
    for (const front of [true,false]) {
      replace(df,`DF_${front?'Fore':'Hind'}Wing_${side}`);
      const wing = new THREE.Group();
      df.add(wing);
      wing.position.set(front ? .067:.005,front ? .056:.047,.03*side);
      wing.rotation.x = side * (Math.PI/2 - .12);
      wing.rotation.z = front ? -.18 : .21;
      if (!front) wing.scale.set(1.18,.91,1);
      sheet(wing,'#9ddbe4',[[0,0],[.033,.075],[.035,.205],[.028,.247],[.006,.269],[-.017,.26],[-.031,.222],[-.041,.142],[-.036,.064]],.55);
      ridge(wing,'#413628',.002,[0,0,0],[.033,.075,0],[.035,.205,0],[.027,.246,0],[.006,.269,0]);
      for (const x of [-.022,.004,.022]) {
        ridge(wing,'#625e4b',.0012,[0,0,0],[x,.11,0],[x*.85,.247,0]);
      }
      for(let i=0;i<9;i++) {
        const y=.066+i*.021;
        ridge(wing,'#6f7466',.0007,[-.03,y,0],[0,y+.01,0],[.032,y+.005,0]);
      }
      oval(wing,'#622e1c',[.026,.225,0],[.007,.015,.002]);
    }
    const coil = [];
    for(let i=0;i<=80;i++) {
      const a = i*.1885, r = .007+i*.00129;
      coil.push([-.03+r*Math.cos(a),.015+r*Math.sin(a),side*.095*Math.sqrt(1-(r/.121)**2)]);
    }
    ridge(snail,'#6d3619',.005,...coil);
    ridge(snail,'#bf9466',.006,[.19,-.05,side*.02],[.22,-.048,side*.046],[.24,-.05,side*.061]);
    for (let i=0;i<4;i++) {
      const x=-.1+i*.049,z=side*(i%2 ? .048:.01);
      const y=-.01+.0936*Math.sqrt(1-((x+.01)/.15)**2-(z/.12)**2);
      oval(frog,'#244325',[x,y,z],[.016,.007,.013]);
      ridge(frog,'#8ca544',.005,[.145,-.11,.115*side],[.165,-.111,(.094+i*.016)*side],[.184,-.112,(.08+i*.024)*side]);
    }
    ridge(frog,'#dad477',.005,[.115,.061,side*.065],[.024,.055,side*.08],[-.09,.04,side*.08]);
  }
  paint(snail.getObjectByName('SN_ShellMain'),'#c18947',.39);
  paint(frog.getObjectByName('FR_Body'),'#699646',.37);
}

export function detailLand(mole,rabbit,worm) {
  for (const side of sides) {
    const paw = mole.getObjectByName('MolePaw_'+side);
    for(let k=-1;k<=1;k++) replace(paw,`MoleClaw_${side}_${k}`);
    for(let k=-2;k<=2;k++) {
      const z = -side*(.053+k*.017);
      const tip = .166-.005*k*k;
      const y = -.03 + k*.009;
      oval(paw,'#b87e6a',[.11,y,z],[.023,.012,.011]);
      ridge(paw,'#d6bd98',.006,[.119,y,z],[tip-.015,y-.003,z],[tip,y-.016,z]);
    }
    const ear = rabbit.getObjectByName('RabEar_'+side);
    ear.rotation.x = -.25*side;
    const fur = rabbit.getObjectByName('RabEarIn_'+side);
    fur.position.z = -side*.016;
    paint(fur,'#cc7965');
    oval(rabbit.getObjectByName('RabHeadPivot'),'#f5e7d4',[.129,.009,.022*side],[.026,.022,.027]);
  }
  whiskers(mole.getObjectByName('MoleHeadPivot'),.136,0,.022,.075,'#e5cfb0');
  whiskers(rabbit.getObjectByName('RabHeadPivot'),.13,.018,.023,.11,'#887868');
  for(let i=1;i<13;i++) {
    const seg=worm.getObjectByName('WormSeg_'+i);
    const skin=seg.getObjectByName('WormMesh_'+i);
    paint(skin,i===9||i===10?'#df9671':'#ae5949',.28);
    const ring = add(seg,new THREE.TorusGeometry(i===9||i===10 ? .018:.015,.0014,5,16),'#954834');
    ring.rotation.y = Math.PI/2;
  }
  paint(mole.getObjectByName('MoleBody'),'#392f2b',.91);
  paint(mole.getObjectByName('MoleHead'),'#413732',.91);
}

export function detailAquarium(fish,duck,butterfly) {
  const tail = fish.getObjectByName('FishTail');
  replace(tail,'FishTailTop');
  replace(tail,'FishTailBot');
  replace(fish,'FishDorsal');
  sheet(fish,'#ee9b2d',[[-.135,.08],[-.069,.17],[.043,.10]],.85);
  paint(fish.getObjectByName('FishBody'),'#dc7417',.26);
  paint(duck.getObjectByName('DuckHead'),'#075845',.31);
  paint(duck.getObjectByName('DuckNeck'),'#074431',.39);
  paint(duck.getObjectByName('DuckBody'),'#9a9288');
  paint(duck.getObjectByName('DuckBill'),'#eeac1b');
  oval(duck,'#813f25',[.132,.069,0],[.092,.109,.112]);
  oval(duck,'#fdf9ea',[.16,.181,0],[.066,.013,.061]);
  for(const side of sides) {
    sheet(tail,'#ec8f26',[[.018,0],[-.043,.065*side],[-.154,.126*side],[-.112,.033*side],[-.074,0]],.86);
    for(let i=1;i<=5;i++) ridge(tail,'#ac5512',.0015,[0,0,0],[-.08-i*.013,side*i*.024,0]);
    ridge(fish,'#af5210',.003,[.136,.071,.014*side],[.091,.011,.068*side],[.12,-.061,.031*side]);
    const foot=duck.getObjectByName('DuckFoot_'+side);
    replace(foot,'DuckWeb_'+side);
    const membrane=sheet(foot,'#e68b15',[[0,0],[.111,-.066],[.105,-.033],[.124,0],[.105,.033],[.111,.066]]);
    membrane.position.set(-.022,-.14,0);
    membrane.rotation.x=Math.PI/2;
    for(const z of [-.066,0,.066]) ridge(membrane,'#a94f12',.005,[0,0,0],[.061,z*.53,0],[z===0 ? .124:.112,z,0]);
    paint(duck.getObjectByName('DuckWing_'+side),'#736456');
    for (let i=0;i<5;i++) {
      oval(duck,i===2?'#25426c':i===3?'#e5dacf':'#58483e',[-.124,.029+i*.017,side*.147],[.102,.014,.014]).rotation.z=-.17;
    }
    const wing=butterfly.getObjectByName('BF_Wing_'+side);
    paint(wing.getObjectByName('BF_Fore_'+side),'#e6790f');
    paint(wing.getObjectByName('BF_Hind_'+side),'#f0ab26');
    for(let i=-2;i<=2;i++) {
      ridge(wing,'#563218',.003,[0,.02,0],[.04+i*.031,.024,-side*.122],[.058+i*.047,.02,-side*(.297-.013*i*i)]);
    }
    ridge(butterfly,'#362018',.002,[.107,.012,0],[.145,.042,.025*side],[.18,.055,.05*side]);
  }

}

function coat(mesh, base, belly, tip, tailLength) {
  const pos = mesh.geometry.attributes.position;
  const coat = new THREE.Color(base);
  const cream = new THREE.Color(belly);
  const tail = new THREE.Color(tip);
  const colors = [];
  for(let i=0;i<pos.count;i++){
    const x = pos.getX(i), y = pos.getY(i);
    const t = THREE.MathUtils.smoothstep(-y,-.04,.09);
    const local = coat.clone().lerp(cream,t).lerp(tail,THREE.MathUtils.smoothstep(-x,tailLength-.05,tailLength));
    const shade = 1 + .08 * Math.sin(260*x + 51*y) * Math.cos(421*y);
    local.multiplyScalar(shade);
    colors.push(local.r,local.g,local.b);
  }
  mesh.geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  paint(mesh,'#ffffff',.92);
  mesh.material.vertexColors = true;
}

export function detailHabitats(fennec,goral,arctic) {
  coat(fennec.getObjectByName('Fennec_Mesh'),'#d59853','#f1dbb3','#462c25',.29);
  coat(arctic.getObjectByName('ArcticFox_Mesh'),'#dee5ec','#f6f6f5','#bcc5cc',.27);
  coat(goral.getObjectByName('Goral_Mesh'),'#614d40','#a79882','#322822',.18);
  for (const side of sides) {
    const ear = fennec.getObjectByName('FenEar_'+side);
    const inside = fennec.getObjectByName('FenEarIn_'+side);
    ear.scale.x *= .67;
    ear.scale.z *= 1.4;
    ear.position.x-=.06;
    inside.position.copy(ear.position);
    inside.position.x+=.013;
    inside.position.z-=.008*side;
    inside.scale.x *= .66;
    inside.scale.z *= 1.31;
    paint(ear,'#a36e39');
    paint(inside,'#d18569');
    oval(arctic,'#786963',[.232,.185,-side*.044],[.013,.014,.006]);
    const horn = goral.getObjectByName('GorHornA_'+side);
    for(let i=-2;i<=2;i++) {
      oval(goral,'#231f1b',[horn.position.x-i*.006,horn.position.y+.011*i,-side*.027],[.014,.004,.014]).rotation.z=.5;
    }
  }
  for(let i=0;i<4;i++){
    const hoof = goral.getObjectByName('GorHoof_'+i);
    hoof.scale.z *= .54;
    const other = hoof.clone();
    hoof.position.z -= .009;
    other.position.z += .009;
    goral.add(other);
  }
}

export function detailPaddles(bare,glove,sled) {
  const web = glove.getObjectByName('WebMembrane');
  replace(web,'WebCenter');
  replace(web,'WebThumb');
  for(const paddle of [bare,glove]) {
    paddle.traverse(m=>{
      if (m.isMesh && !m.name.endsWith('Pin')) paint(m,paddle===glove?'#123c43':'#d29570');
    });
    const cuff = add(paddle,new THREE.CylinderGeometry(.057,.064,.048,24),paddle===glove?'#092635':'#775334');
    cuff.scale.z=1.43;
    cuff.position.y=.08;
  }
  // Stretch webbing from the thumb across the four fingers, with scalloped edges.
  const tips = [[.145,-.065],[.094,-.18],[.032,-.205],[-.032,-.2],[-.094,-.17]];
  for(let i=0;i<4;i++){
    const [a,b]=tips[i], [c,d]=tips[i+1];
    const membrane=sheet(web,'#00a5c2',[[a*.57,-.016],[a,b],[(a+c)/2,(b+d)/2+.021],[c,d],[c*.57,-.016]]);
    membrane.rotation.y=-Math.PI/2;
    ridge(membrane,'#91eaf2',.003,[a,b,0],[(a+c)/2,(b+d)/2+.021,0],[c,d,0]);
  }
  paint(sled.getObjectByName('SledBridge'),'#b63421');
  paint(sled.getObjectByName('SledFloat'),'#b63421');
  const grip=sled.getObjectByName('SledKnob');
  grip.scale.multiplyScalar(1.6);
  paint(grip,'#532612');
}

// Three's material clone does not copy shader hooks. Keep the moving animal's
// own pigment coordinates and add overlapping scales or feather vanes at close range.
export function coatSpecimen(mesh, part) {
  const base=mesh.material, m=base.clone();
  if (!mesh.name.endsWith(' surface') || !m.vertexColors || m.transparent) return m;
  const relief = part==='fish' ? `
    vec2 tile = hidePosition.xy * vec2(31., 26.);
    tile.x += .5 * mod(floor(tile.y),2.);
    vec2 cell = fract(tile) - .5;
    float seam = abs(cell.x - .63 * cell.y*cell.y + .23);
    float blend = smoothstep(.0,.12,seam);
    diffuseColor.rgb *= .82+.18*blend;
    diffuseColor.rgb += vec3(.09,.13,.14)*(1.-smoothstep(.05,.23,abs(cell.x+.04)))*
      smoothstep(.05,.31,hidePosition.y);` : part==='duck' ? `
    vec2 vane = vec2(hidePosition.x-hidePosition.y*.6,hidePosition.y)*vec2(18.,31.);
    vane.x+=.5*mod(floor(vane.y),2.);
    vec2 edge=fract(vane)-.5;
    float filaments=sin(21.*(edge.x-.35*abs(edge.y)));
    diffuseColor.rgb*=.97+.05*filaments+.08*smoothstep(.23,.47,abs(edge.y));` : '';
  m.customProgramCacheKey=()=>base.customProgramCacheKey()+'-bench-'+part;
  m.onBeforeCompile=(shader,renderer)=>{
    base.onBeforeCompile(shader,renderer);
    if (relief && shader.fragmentShader.includes('varying vec3 hidePosition;')) {
      shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
        relief+'\n#include <roughnessmap_fragment>');
    }
  };
  if(part==='fish' || part==='frog' || part==='snail') m.roughness=.45;
  return m;
}
