import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {altitude,lunarPoint,lunarSites,patchSize,reliefPoint} from '../physics/lunarTerrain.js';
import {northStars,phaseAt,phasesByDay} from '../physics/g4Term2AUnit3d.js';
import {bodies} from '../physics/solarSystem.js';

const brass=0xe6ab42,metal=0x9cafbc,dark=0x192d40,ivory=0xeee6cc,tau=Math.PI*2;
function mesh(parent,geometry,c,x=0,y=0,z=0){
  const mat=c.isMaterial?c:new T.MeshStandardMaterial({color:c,roughness:.48,metalness:c===brass||c===metal?.66:.09});
  const m=new T.Mesh(geometry,mat);
  m.position.set(x,y,z);m.castShadow=m.receiveShadow=!mat.transparent;
  parent.add(m);return m;
}
const box=(o,c,x,y,z,w,h,d,r=.006)=>mesh(o,new RoundedBoxGeometry(w,h,d,2,r),c,x,y,z);
const cyl=(o,c,x,y,z,r,h,b=r)=>mesh(o,new T.CylinderGeometry(r,b,h,48),c,x,y,z);
const ball=(o,c,x,y,z,r)=>mesh(o,new T.SphereGeometry(r,32,18),c,x,y,z);
const flat=c=>new T.MeshBasicMaterial({color:c,toneMapped:false});
const ring=(o,c,x,y,z,r,t)=>{
  const m=mesh(o,new T.TorusGeometry(r,t,8,72),c,x,y,z);m.rotation.x=Math.PI/2;return m;
};
function add(o,name,x,y,z){
  const m=new T.Group();m.name=name;m.position.set(x,y,z);o.add(m);return m;
}
function pin(o,c){
  o.clear();
  cyl(o,metal,0,0,0,.01,.124);
  cyl(o,dark,0,-.059,0,.049,.013);
  cyl(o,c,0,-.05,0,.041,.011);
  ball(o,c,0,.068,0,.049);
  ring(o,brass,0,.046,0,.044,.003);
}
function drawer(model,x,y,z,r){
  cyl(model,dark,x,y-.014,z,r,.021);
  ring(model,metal,x,y-.003,z,r,.004);
}
function lunarGlobe(root,map,day,r){
  const m=mesh(root,new T.SphereGeometry(r,96,64).rotateY(-Math.PI/2),
    new T.ShaderMaterial({
      uniforms:{surface:{value:map},sun:{value:new T.Vector3(...phaseAt(day).sun)}},
      vertexShader:`
        varying vec3 vN;
        varying vec2 vUv;
        void main(){
          vUv=uv; vN=normal;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        uniform sampler2D surface;
        uniform vec3 sun;
        varying vec2 vUv;
        varying vec3 vN;
        void main(){
          vec3 albedo=texture2D(surface,vUv).rgb;
          float mu=dot(normalize(vN),sun);
          float incidence=pow(max(mu,0.),.55);
          gl_FragColor=vec4(vec3(.004,.01,.024)+albedo*(.081+3.8*incidence),1.);
          #include <colorspace_fragment>
        }`
    }));
  m.rotation.x=-.728;
  return m;
}
async function loadGrid(id){
  const response=await fetch('/art/solar/'+id+'.i16');
  if(!response.ok)throw Error('Lunar relief '+id);
  const values=new Int16Array(await response.arrayBuffer());
  if(values.length!==lunarSites[id].n**2)throw Error('Incomplete height map');
  return values;
}
function relief(o,site,grid,map){
  const g=new T.PlaneGeometry(patchSize,patchSize,152,152);
  g.rotateX(-Math.PI/2);
  const {position,uv}=g.attributes;
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i),v=1-uv.getY(i);
    const {lat,lon}=lunarPoint(site,u,v);
    position.setY(i,reliefPoint(site,altitude(site,grid,u,v)));
    uv.setXY(i,.5+lon/360,.5+lat/180);
  }
  g.computeVertexNormals();
  const detail=mesh(o,g,new T.MeshStandardMaterial({map,roughness:.98,color:new T.Color(1.19,1.26,1.34)}));
  detail.name=site.label;
  const size=patchSize+.019;
  box(o,dark,0,-.071,0,size,.044,size,.011);
  for(const s of [-1,1]){
    box(o,metal,0,-.045,s*size/2,size,.091,.015);
    box(o,metal,s*size/2,-.045,0,.015,.091,size);
    for(const j of [-1,1])cyl(o,brass,s*size/2,0,j*size/2,.012,.011);
  }
  // The brass bar is 1/5 of this relief's real width.
  box(o,brass,0,.005,size/2,patchSize/5,.006,.016);
  return detail;
}
function glassLens(root){
  root.clear();
  ring(root,metal,0,0,0,.143,.012);ring(root,dark,0,.01,0,.135,.005);
  cyl(root,metal,.174,0,0,.029,.078).rotation.z=1.57;
  cyl(root,dark,.294,0,0,.033,.197,.042).rotation.z=1.57;
  for(let i=0;i<8;i++)cyl(root,metal,.22+.019*i,0,0,.039,.004).rotation.z=1.57;
  const clear=new T.MeshPhysicalMaterial({color:0xafdbf1,opacity:.24,transparent:true,depthWrite:false,roughness:.054,clearcoat:.86});
  cyl(root,clear,0,0,0,.134,.019);
  const focus=mesh(root,new T.CircleGeometry(.135,72),new T.MeshBasicMaterial({toneMapped:false}),0,.013,0);
  focus.rotation.x=-Math.PI/2;focus.visible=false;
  for(let i=0;i<4;i++){
    const a=i*Math.PI*.5;
    box(root,brass,.113*Math.sin(a),.014,.113*Math.cos(a),.002,.002,.041).rotation.y=a;
  }
  return focus;
}

export async function buildSkyBench(room,model,quest){
  const n=id=>model.getObjectByName(id);
  const loader=new T.TextureLoader();
  async function texture(name){
    const t=await loader.loadAsync('/art/solar/'+name+'.jpg');
    t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;room.ownedTex.push(t);return t;
  }
  const lunar=quest.startsWith('moon-')?await texture('lunar-lroc'):null;
  const state={};
  // Only the field light changes. Keep the hand, table and instruments easy
  // to see under a local work light.
  room.scene.children.filter(x=>x.isHemisphereLight).forEach(x=>{x.color.set(0xdde8fa);x.intensity=.86;});
  const lamp=new T.DirectionalLight(0xffe5b5,1.42);
  lamp.position.set(-4,1.87,1);room.scene.add(lamp);
  n('Tray').material=new T.MeshStandardMaterial({color:0x132939,roughness:.64});
  for(const c of [...model.children])if(/^Detail\d+$/.test(c.name))c.visible=false;
  for(const k of [-1,1]){
    box(model,metal,0,.079,.742*k,2.977,.009,.017);
    for(const j of [-1,1])cyl(model,brass,1.454*j,.081,k*.71,.014,.009);
  }
  if(quest==='moon-surface'){
    const names=Object.keys(lunarSites),grids=await Promise.all(names.map(loadGrid));
    const view=new T.Scene(),camera=new T.OrthographicCamera(-.082,.082,.082,-.082,.01,3);
    view.add(new T.HemisphereLight(0xfff7ed,0x6d8caf,.67));
    const sunlight=new T.DirectionalLight(0xfff6dd,2.8);
    sunlight.position.set(-4,1.54,1);view.add(sunlight);
    view.background=new T.Color(0x162538);
    const focus=glassLens(n('Lens'));
    const screen=new T.WebGLRenderTarget(512,512);
    focus.material.map=screen.texture;
    state.grids={};
    names.forEach((id,i)=>{
      const plate=n(id);plate.clear();plate.position.set(i?.521:-.521,.183,-.199);
      const demo=relief(plate,lunarSites[id],grids[i],lunar);
      state.grids[id]=grids[i];
      const copy=demo.clone();copy.position.copy(plate.position);view.add(copy);
    });
    pin(n('DarkPin'),0x21b4e3);pin(n('RoundPin'),0xf58534);
    n('Lens').position.set(1.012,.145,.462);
    for(const id of names)drawer(model,n(id).position.x,.108,.299,.068);
    let before;
    state.scan=(p,on)=>{
      focus.visible=on;
      if(!on){before=null;return;}
      if(before&&p.distanceToSquared(before)<.0000003)return;
      before=p.clone();
      camera.position.set(p.x,1.04,p.z);camera.up.set(0,0,-1);
      camera.lookAt(p.x,.18,p.z);camera.zoom=1+(p.y-.406)*2;camera.updateProjectionMatrix();
      const r=room.renderer,last=r.getRenderTarget();
      r.setRenderTarget(screen);r.render(view,camera);r.setRenderTarget(last);
    };
    state.dispose=()=>screen.dispose();
  }
  if(quest==='moon-calendar'){
    for(const [id,day] of Object.entries(phasesByDay)){
      const o=n(id);o.clear();
      lunarGlobe(o,lunar,day,.087);
      cyl(o,metal,0,-.088,0,.073,.019);
      ring(o,brass,0,-.079,0,.071,.004);
    }
    const plan=n('Plan');plan.clear();
    box(plan,0x147586,0,0,0,.267,.028,.185);
    box(plan,ivory,0,.015,.014,.237,.009,.138);
    for(let j=0;j<3;j++)box(plan,dark,-.013,.021,-.021+j*.03,.17-j*.04,.003,.008);
    for(const s of [-1,1])ring(plan,brass,.074*s,.015,-.075,.019,.004).rotation.y=Math.PI/2;
    for(const id of ['Day0','Day1','Day2','Day3','Day4','Next'])n(id).clear();
    box(n('Next'),0x286965,0,-.014,0,.315,.031,.217);
    const display=n('Display');display.clear();display.position.set(0,.485,-.493);
    const globe=lunarGlobe(display,lunar,1,.297);globe.name='Phase';
    cyl(model,metal,0,.147,-.493,.045,.123);
    ring(model,brass,0,.113,-.493,.13,.012);
    const wheel=add(model,'DateWheel',-.796,.326,-.521);
    box(model,dark,-.796,.19,-.521,.473,.218,.413,.025);
    cyl(wheel,metal,0,0,0,.152,.058);cyl(wheel,brass,0,.035,0,.142,.012);
    box(wheel,dark,0,.043,-.085,.014,.005,.098);
    for(let i=0;i<30;i++){
      const a=2.38-4.76*i/29;
      box(model,i===7||i===22?brass:ivory,-.796-.19*Math.sin(a),.297,-.521-.19*Math.cos(a),.008,.007,i%5?.023:.042).rotation.y=a;
    }
    for(let i=0;i<5;i++)drawer(model,n('Day'+i).position.x,.11,-.12,.093);
    state.date=day=>{
      wheel.rotation.y=2.38-4.76*(day-1)/29;
      globe.material.uniforms.sun.value.fromArray(phaseAt(day).sun);
    };
  }
  if(quest==='polaris-route'){
    const board=add(model,'SkyChart',0,0,0);
    box(board,0x0b1a36,-.369,.103,-.18,2.121,.044,1.06,.013);
    const gap=Math.hypot(northStars[6].x-northStars[5].x,northStars[6].z-northStars[5].z);
    const [sun,venus]=await Promise.all(['sun','venus_atmosphere'].map(texture));
    for(const [i,id] of ['SunBlock','VenusBlock'].entries()){
      const block=n(id);block.clear();
      const material=i?new T.MeshStandardMaterial({map:venus}):new T.MeshBasicMaterial({map:sun});
      ball(block,material,0,.016,0,.087);cyl(block,metal,0,-.071,0,.069,.026);
    }
    const pinHead=n('NorthPin');pin(pinHead,0xec652c);
    for(const [i,p] of northStars.entries()){
      const star=n(i===7?'North':'Dipper'+i);
      star.position.set(p.x,.162,p.z);
      if(i===7){
        star.clear();
        ball(star,flat(0xfff5bf),0,0,0,.03);
        ring(star,0x95aecc,0,-.031,0,.044,.003);
      }else{
        star.scale.setScalar(.014+.013*(3.72-p.mag)/2);
        star.material=flat(i>4?0xffd251:0xc7eafa);
        if(i>4)ring(board,brass,p.x,.132,p.z,.042,.004);
      }
    }
    const links=[0,1,2,3,4,5,6,3].map(i=>new T.Vector3(northStars[i].x,.145,northStars[i].z));
    board.add(new T.Line(new T.BufferGeometry().setFromPoints(links),new T.LineBasicMaterial({color:0x739ed9})));
    const spots=[];
    for(let i=0;i<171;i++){
      const x=-.37+.986*Math.sin(1621*i),z=-.173+.493*Math.sin(253*i);
      if(northStars.every(p=>Math.hypot(x-p.x,z-p.z)>.067))spots.push(x,.128,z);
    }
    const stars=new T.BufferGeometry();stars.setAttribute('position',new T.Float32BufferAttribute(spots,3));
    board.add(new T.Points(stars,new T.PointsMaterial({size:.012,color:0x8baaca})));
    // Pivot at the first pointer. The first division reaches the other
    // pointer. Five more divisions approximate Polaris, not its exact centre.
    const a=northStars[5],r=add(model,'Rule',a.x,.181,a.z);
    const clear=new T.MeshStandardMaterial({color:0x49d1ca,transparent:true,opacity:.32,depthWrite:false});
    box(r,clear,3*gap,0,0,gap*6+.083,.01,.082);
    for(const s of [-1,1])box(r,0x3a998e,3*gap,0,.04*s,gap*6+.081,.011,.004);
    cyl(r,clear,0,0,0,.04,.014);
    ring(r,brass,0,.012,0,.043,.007);
    for(let i=1;i<=30;i++){
      const x=i*gap/5;
      box(r,i%5?ivory:brass,x,.007,.026,.004,.005,i%5?.018:.064);
      if(!(i%5))cyl(r,brass,x,.006,-.029,.01,.005);
    }
    ring(r,brass,6*gap,.014,0,.046,.005);
    cyl(r,brass,5*gap,.035,0,.037,.061).name='Handle';
    state.orient=angle=>{r.rotation.y=-angle;};
    state.gap=gap;
  }
  if(quest==='planet-map'){
    // Equal-sized hand pieces in a sorting rack, distinctly separate from
    // the one-scale flight and diameter comparison in the observatory.
    const maps=await Promise.all(bodies.slice(1).map(b=>texture(b.map)));
    n('Comparison').clear();
    for(const [i,b] of bodies.slice(1).entries()){
      const m=n(b.id);m.clear();
      const globe=ball(m,new T.MeshStandardMaterial({map:maps[i],roughness:.89}),0,0,0,.082);
      globe.rotation.z=-b.tilt;
      if(i===5){
        for(const [r,t,c] of [[.105,.009,0xb58d68],[.121,.006,0xece5ca],[.133,.003,0x997650]]){
          const band=ring(m,c,0,0,0,r,t);band.rotation.z=-b.tilt;band.rotation.y=.32;
        }
      }
      const base=n('Orbit'+(i+1));base.clear();base.position.set(-1.19+.34*i,.11,-.237);
      drawer(base,0,0,0,.091);
      drawer(model,m.position.x,.099,m.position.z,.091);
    }
    const comparison=n('Comparison');comparison.position.set(0,.29,-.591);
    for(const [b,x] of [[bodies[3],-.214],[bodies[5],.025]]){
      const r=.153*b.radius/bodies[5].radius;
      ball(comparison,new T.MeshStandardMaterial({map:maps[b.index-1]}),x,r,0,r);
      box(comparison,metal,x,-.01,0,.026,.016,.028);
    }
    box(comparison,metal,-.01,-.024,0,.546,.015,.056);
    cyl(comparison,dark,0,-.113,0,.018,.177);
  }
  return state;
}
