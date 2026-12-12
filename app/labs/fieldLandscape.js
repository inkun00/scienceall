import * as T from 'three';

const paths={earth:'forest_ground_04', grass:'grass_path_2', rock:'rock_face_03',
  sand:'coast_sand_rocks_02', bark:'bark_brown_02', sky:'kloofendal_48d_partly_cloudy_puresky'};
export function supportFieldSign(frame,width,height){
  const h=Math.max(.2,frame.position.y-height/2+.05);
  const material=new T.MeshStandardMaterial({color:0x414f43});
  for(const side of [-1,1]){
    const post=new T.Mesh(new T.BoxGeometry(.044,h,.05),material);
    post.position.set(side*width*.4,-(h+height)/2,-.018);
    frame.add(post);
  }
}

const twoPi=Math.PI*2;
const {sin,cos,abs}=Math;
const limit=T.MathUtils.clamp;
const V=(...args)=>new T.Vector3(...args);
function generator(seed) {
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0; return seed/4294967296;};
}

// Static geometry of a given shape and finish shares one draw call.
export function makeKit(parent, textures, seed) {
  const random=generator(seed);
  const shapes={}, finishes={}, bins=new Map(), dummy=new T.Object3D();
  const up=V(0,1,0);
  function add(shape,color,x,y,z,w,h,d,rx=0,ry=0,rz=0,map='',light=false) {
    const key=map+':'+light;
    const mat=finishes[key]??=light ? new T.MeshBasicMaterial({toneMapped:false})
      :new T.MeshStandardMaterial({map:textures[map]??null,roughness:.92,side:T.DoubleSide,flatShading:shape==='stone'});
    const id=shape+key;
    if(!bins.has(id))bins.set(id,{mat,shape,instances:[]});
    dummy.position.set(x,y,z);
    dummy.scale.set(w,h,d);
    if(rx?.isVector3) dummy.quaternion.setFromUnitVectors(up,rx);
    else dummy.rotation.set(rx,ry,rz);
    dummy.updateMatrix();
    bins.get(id).instances.push([dummy.matrix.clone(),new T.Color(color)]);
  }
  function line(a,b,r,color,map='',shape='rod'){
    const v=V(...b).sub(V(...a)),len=v.length();
    add(shape,color,...a.map((n,i)=>(n+b[i])*.5),r,len,r,v.normalize(),0,0,map);
  }
  function mesh(shape) {
    if(shapes[shape])return shapes[shape];
    let geo;
    switch(shape){
      case 'rod': geo=new T.CylinderGeometry(1,1,1,10); break;
      case 'limb': geo=new T.CylinderGeometry(.52,1,1,9); break;
      case 'cone': geo=new T.ConeGeometry(1,1,10); break;
      case 'box': geo=new T.BoxGeometry(); break;
      case 'stone': geo=new T.DodecahedronGeometry(1,1); break;
      case 'leaf': geo=new T.OctahedronGeometry(1); break;
      default: geo=new T.SphereGeometry(1,16,10);
    }
    shapes[shape]=geo;
    return geo;
  }
  function finish(shadow=true){
    for(const {shape,mat,instances} of bins.values()){
      const batch=new T.InstancedMesh(mesh(shape),mat,instances.length);
      instances.forEach(([m,c],i)=>{batch.setMatrixAt(i,m);batch.setColorAt(i,c);});
      batch.castShadow=shadow&&!mat.isMeshBasicMaterial;
      batch.receiveShadow=true;
      parent.add(batch);
    }
    bins.clear();
  }
  function tree(x,y,z,h,kind='tree',detail=true){
    const pine=kind==='pine',dark=pine?0x174437:0x377128;
    const branch=(a,b,r)=>line(a,b,r,0xe8c9ad,'bark','limb');
    branch([x,y-.1,z],[x,y+h*.71,z],h*.047);
    if(detail)for(let i=0;i<7;i++){
      const a=i*twoPi/7;
      branch([x,y+h*.075,z],[x+cos(a)*h*.156,y+.017,z+sin(a)*h*.156],h*.033);
    }
    if(pine){
      for(let j=0;j<7;j++){
        const t=j/7;
        add('cone',j%2?0x2a654a:0x1e563f,x,y+h*(.38+.55*t),z,h*(.23-.165*t),h*.32,h*(.23-.165*t),0,j*.5,0);
        if(detail)for(let k=0;k<14;k++){
          const a=k*2.4+j*2,r=h*(.16-.112*t);
          add('leaf',k%3?0x316d54:0x427a54,x+cos(a)*r,y+h*(.31+.55*t)+random()*.06,z+sin(a)*r,r*.64,.034*h,r*.45,.05,-a,-.41);
        }
      }
      return;
    }
    const crowns=detail?15:7;
    for(let j=0;j<crowns;j++){
      const a=j*2.4, t=j/crowns, r=h*(.245-.18*t);
      const u=x+cos(a)*r, v=y+h*(.5+.4*t), w=z+sin(a)*r;
      branch([x,y+h*(.28+.36*t),z],[u,v,w],.022*h);
      const rad=h*(.12+.056*random());
      add('stone',dark,u,v,w,rad,.75*rad,rad,.2,a,.2);
      for(let i=0;i<(detail?82:18);i++){
        const b=random()*twoPi,e=random()*2-1,c=Math.sqrt(1-e*e);
        const hue=kind==='apple'&&i%13===1?0xcc3524:e<-.4?0x275521:
          [0x69a037,0x427e27,0x528c2e,0x8cae41][i%4];
        const fruit=hue===0xcc3524;
        add(fruit?'ball':'leaf',hue,u+cos(b)*c*rad*1.14,v+e*rad*.85,w+sin(b)*c*rad*1.14,
          rad*(fruit?.135:.42),rad*(fruit?.13:.18),rad*(fruit?.13:.27),e,b,random()*.85);
      }
    }
  }
  return {add,line,tree,finish,random};
}

export function disposeGroup(root){
  const resources=new Set();
  root.traverse(o=>{
    if(o.isInstancedMesh)resources.add(o);
    if(o.geometry)resources.add(o.geometry);
    for(const m of [o.material].flat().filter(Boolean)){
      resources.add(m);
      for(const v of Object.values(m))if(v?.isTexture)resources.add(v);
    }
  });
  for(const item of resources)item.dispose();
  root.removeFromParent();
}

async function loadMaps(names){
  const loader=new T.TextureLoader();
  const entries=await Promise.all([...new Set(names)].map(async id=>{
    try {
      const map=await loader.loadAsync('/art/field/'+paths[id]+'.webp');
      map.colorSpace=T.SRGBColorSpace;
      if(id==='sky')map.mapping=T.EquirectangularReflectionMapping;
      else {map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;}
      return [id,map];
    }catch{return [id,null];}
  }));
  return Object.fromEntries(entries);
}

export async function landscape(scene,type,{close=false,pondModel=false,basin}={}){
  const night=type==='night',sea=['coast','estuary','harbor','mud'].includes(type);
  const river=['river','strata'].includes(type),pond=['pond','lake','dry'].includes(type);
  const town=['track','village','wind','harbor'].includes(type);
  const dry=['desert','volcano','alpine'].includes(type);
  const water=sea||river||pond;
  const surface=sea||type==='desert'?'sand':dry?'rock':type==='forest'||type==='dry'?'earth':'grass';
  const textures=await loadMaps([surface,'rock','bark',...(night?[]:['sky'])]);
  const seed=Array.from(type).reduce((s,c)=>s*31+c.charCodeAt(0)|0,37);
  const group=new T.Group(); group.name='Field:'+type; scene.add(group);
  const {add,line,tree,finish,random}=makeKit(group,textures,seed);
  const fog=night?0x233655:dry?0xe1d9c4:0xc3dfec;
  const oldBackground=scene.background,oldFog=scene.fog;
  if(!pondModel){
    scene.background=textures.sky||new T.Color(night?0x101733:0x85c3eb);
    scene.backgroundIntensity=1.14;
    scene.fog=new T.FogExp2(fog,night?.036:.023);
  }
  if(night){
    for(let i=0;i<520;i++){
      const a=random()*twoPi,r=random()*30,h=3+random()*36;
      const s=.018+random()*.039;
      add('ball',0xfff9dc,cos(a)*r,h,sin(a)*r,s,s,s,0,0,0,'',true);
    }
  }
  // The waterline is one common height. Beach, riverbed and floodplain
  // cross that plane continuously, including outside the two sample sites.
  function height(x,z){
    const radius=Math.hypot(x,z);
    if(pondModel){
      if(radius<2)return basin(x,z);
      return T.MathUtils.lerp(basin(x,z),.21+.16*sin(x*2)*sin(z)+.024*radius,T.MathUtils.smoothstep(radius,2,4));
    }
    if(close&&radius<3.2)return -.026;
    const bend=sin(x*.65)*.28+sin(x*.27)*.58;
    const south=z+(close?3.85:0)+bend;
    let y;
    if(sea)y=limit(south*.28,-2.25,.82);
    else if(river)y=limit(Math.max(south,-south-5.3+sin(x*.36))*.39,-1.6,.78);
    else if(pond)y=limit((Math.hypot(x*.78,z+5+(close?4:0))-5.3+bend*.3)*.33,-1.8,.58);
    else y=.18+.085*sin(x*1.3)*cos(z*.79);
    const edge=limit((radius-3.4)/8,0,1);
    y+=.045*sin(x*3.2+z)*sin(z*2.3)+.024*cos(x*6-z*3);
    if(!sea||south>0)y+=edge*(.28+.48*sin(z*.57)*cos(x*.65)+.054*radius+.17*sin(x+2*z));
    if(river&&!close){
      const inland=-south-5.3+sin(x*.36);
      const boundary=T.MathUtils.smoothstep(inland,-.34,1.22);
      y=T.MathUtils.lerp(y,1.09+.115*cos(x*2+z),boundary*(1-T.MathUtils.smoothstep(inland,1.38,3.4)));
    }
    // Create level patches for dry samples at the high-water edge.
    if(!close){
      const dz=z-(water?1.34:0);
      const weight=1-T.MathUtils.smoothstep(Math.hypot(abs(x)-2.18,dz),1.03,1.92);
      y=T.MathUtils.lerp(y,water?.265:.18,weight);
    }
    if(close)y=T.MathUtils.lerp(-.026,y,limit((radius-3.2)/1.55,0,1));
    return y;
  }
  const steps=pondModel?152:close?88:176;
  const geo=new T.PlaneGeometry(94,94,steps,steps);
  geo.rotateX(-Math.PI/2);
  const p=geo.attributes.position,tint=[];
  for(let i=0;i<p.count;i++){
    // Keep the pond mesh dense at the shoreline and extend into the hills.
    const axis=u=>pondModel?u*(.063+.937*(u/47)**2):u;
    const x=axis(p.getX(i)),z=axis(p.getZ(i)),y=height(x,z);
    p.setXYZ(i,x,y,z);
    const base=new T.Color(type==='mud'?0x947861:type==='volcano'?0x9d9182:surface==='grass'?0xc8dc91:0xffeddb);
    base.multiplyScalar(.93+.12*sin(x*1.5+z*.4)+.06*cos(x-z*2));
    if(river&&y<.27)base.set(0xbea682);
    if(water&&y<.14)base.lerp(new T.Color(0x8c9176),.48);
    tint.push(...base.toArray());
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(tint,3));
  geo.computeVertexNormals();
  const groundMap=textures[surface];
  groundMap?.repeat.set(24,24);
  const earth=new T.Mesh(geo,new T.MeshStandardMaterial({map:groundMap??null,vertexColors:true,roughness:1}));
  earth.receiveShadow=true;group.add(earth);
  let waves;
  if(water&&!pondModel){
    const mat=new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:{clock:{value:0},wake:{value:new T.Vector4(0,0,0,0)},deep:{value:new T.Color(pond?0x19766a:sea?0x006fa1:0x23899a)}},
      vertexShader:`varying vec3 wp;
        void main(){vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader:`uniform vec3 deep; uniform vec4 wake; uniform float clock; varying vec3 wp;
        void main(){
          vec2 p=wp.xz;
          float a=sin(p.y*31.+1.2*sin(p.x*3.+clock)+clock*2.)+sin(p.x*8.+p.y*22.-clock*1.7)*.45;
          float v=abs(normalize(cameraPosition-wp).y);
          vec3 c=mix(deep,vec3(.38,.73,.85),pow(1.-v,2.));
          float spark=smoothstep(1.13,1.45,a)*(.26+.22*sin(p.y*4.+p.x));
          c=mix(c+spark+vec3(a*.018), vec3(.52,.78,.9),smoothstep(7.,42.,length(wp)));
          // Surface disturbance in the duck's local heading. The contact
          // ellipse follows its breast and the ripples fan out behind it.
          if(dot(wake.zw,wake.zw)>.5){
            vec2 offset=p-wake.xy;
            float along=dot(offset,wake.zw);
            float across=abs(dot(offset,vec2(-wake.w,wake.z)));
            float r=length(vec2((along+.06)*.51,across));
            float bow=r-.23+.009*a;
            float behind=max(-along,0.);
            float edge=across-.206-.31*behind;
            float waves=pow(.5+.5*cos(54.*edge-6.*clock+a*.38),4.);
            float spread=(1.-smoothstep(.1,1.26,behind))*smoothstep(.0,.32,-along);
            c*=1.-.31*(1.-smoothstep(.19,.315,r));
            c+=vec3(.31,.33,.29)*((1.-smoothstep(.0,.022,abs(bow)))+
               waves*spread*(1.-smoothstep(.028,.225,abs(edge))));
          }
          gl_FragColor=vec4(c,.83-.34*v);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    waves=new T.Mesh(new T.PlaneGeometry(132,132),mat);
    waves.rotation.x=-Math.PI/2;waves.position.y=close?-.06:0;group.add(waves);
  }
  // Silhouettes, forest edge, shoreline and local vegetation are separate meshes.
  for(let i=0;i<32;i++){
    const a=i*2.4, r=29+random()*14;
    const x=r*cos(a),z=r*sin(a);
    if(sea&&z<0&&abs(x)<22)continue;
    const h=(dry?7:3)+random()*(dry?11:7);
    add('stone',dry?0x967557:0x3b6f64,x,-1.2,z,6+random()*5,h,8,0,a,.13,'rock');
  }
  if(type==='volcano'){
    const hill=new T.Mesh(new T.CylinderGeometry(1.7,10,8,26,6,true),new T.MeshStandardMaterial({map:textures.rock,color:0x69564d,side:T.DoubleSide}));
    hill.position.set(-3,4,-16);group.add(hill);
  }
  for(let i=0;i<(close?54:96);i++){
    const x=(random()-.5)*44,z=(random()-.5)*40,d=Math.hypot(x,z);
    // Leave the complete orbit around the far bank free of tree crowns.
    // The largest offset occurs on a tall display with the view zoomed out.
    const corridor=river?abs(x)<17.5&&z>-10.5&&z<9:abs(x)<8&&z>-11&&z<6;
    if(d<5.7||!close&&corridor||height(x,z)<.09||z>0&&abs(x)<7||abs(x)<3&&d<11)continue;
    if(dry||sea&&type!=='harbor') {
      add('stone',type==='desert'?0xffcb83:0xbcafa3,x,height(x,z)-.25,z,1.3,random()*1.3+.65,1,.2,i,.4,'rock');
    }else if(town&&i%2===0){
      const y=height(x,z);
      add('box',i%3?0xe8c8a1:0xbad7d3,x,y+1.3,z,3,3.35,2.65);
      add('cone',i%3?0x9a4333:0x284960,x,y+3.35,z,2.38,1.25,2.38);
      for(let j=-1;j<=1;j++)add('box',0x355766,x+j*.88,y+1.6,z+1.34,.52,.75,.055);
    }else tree(x,height(x,z)-.16,z,2.6+random()*4.1,i%4===0?'pine':'tree',false);
  }
  if(type==='coast'||type==='strata'||type==='estuary'){
    for(let i=0;i<9;i++){
      const x=-7.5-i*1.08;
      for(let k=0;k<6;k++)add('stone',k%2?0xeaaf79:0xbd7959,x,k*.77-.15,-5+sin(i),1.84,.79,2.12,0,i,.02,'rock');
    }
  }
  if(type==='forest'||type==='orchard'||type==='meadow'){
    for(let i of [-1,1])tree(i*5.5,height(i*5.5,-1),-1,5.3+i*.24,i===1?'tree':'pine',true);
  }
  for(let i=0;i<(close?170:340);i++){
    const x=random()*24-12,z=random()*16-10;
    if((close?Math.hypot(x,z)<3.95:abs(x)<3.7&&z>-2.4&&z<5)||height(x,z)<-.16)continue;
    const y=height(x,z);
    if(i%5===0||dry||sea||water&&y<.106){
      const s=.07+random()**3*.57;
      add('stone',type==='volcano'?0x6e645c:0xc7b9a2,x,y,z,s,s*.66,s*.85,i,.11,i,'rock');
    }else for(let j=0;j<9;j++){
      const a=j*2.4;
      add('leaf',j%2?0x6f962a:0x3d7a29,x+.18*cos(a),y+.095,z+.18*sin(a),.045,.12+random()*.18,.026,.4*cos(a),a,cos(j)*.58);
    }
  }
  finish(!close);
  return {group,type,ground:earth,textures,height,water,night,random,
    wakeAt(origin,body){
      const {position,rotation}=body;
      waves?.material.uniforms.wake.value.set(origin.x+position.x,origin.z+position.z,cos(rotation.y),-sin(rotation.y));
    },
    animate(t){if(waves)waves.material.uniforms.clock.value=t;},
    dispose(){
      disposeGroup(group);
      if(!pondModel){scene.background=oldBackground;scene.fog=oldFog;}
      Object.values(textures).forEach(t=>t?.dispose());
    }
  };
}

export async function fieldSurroundings(canvas,scene,bench,wall,basin){
  const type=canvas.closest('[data-field-site]')?.dataset.fieldSite;
  if(!type)return;
  const env=await landscape(scene,type,{close:true,pondModel:!bench,basin});
  if(bench){
    wall.visible=false;
    // A portable work mat, aligned with the unchanged Rapier collision plane.
    bench.scale.set(.36,1,.71);
    bench.material.map=null;
    bench.material.color.set(env.night?0x304665:0x748a7c);
    bench.material.roughness=.94;
    bench.material.needsUpdate=true;
  }
  return env.dispose;
}
