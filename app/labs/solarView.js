import * as T from 'three';
import {AU,bodies,cameraSpan,pairSpan,position,relative,signalPath} from '../physics/solarSystem.js';

export function mountSpace(canvas, tags, report) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'low-power'});
  const scene=new T.Scene();
  const camera=new T.OrthographicCamera(-.5,.5,.5,-.5,.01,8);
  const loader=new T.TextureLoader(), textures=[], meshes=[], paths=[];
  let frame=0, closed=false, state, width=0,height=0;
  function redraw(){
    if(!closed&&!frame)frame=requestAnimationFrame(draw);
  }
  function texture(name){
    const map=loader.load('/art/solar/'+name,redraw,undefined,()=>{if(!closed)report(null);});
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
    textures.push(map);
    return map;
  }
  const sphere=new T.SphereGeometry(1,112,72);
  const key=new T.DirectionalLight(0xfff6eb,2.95);
  scene.add(key,new T.AmbientLight(0xcde2ff,.48));
  scene.background=texture('stars_milky_way.jpg');
  scene.background.mapping=T.EquirectangularReflectionMapping;
  scene.backgroundIntensity=.54;
  for(const b of bodies) {
    const group=new T.Group();
    const material=b.index?new T.MeshLambertMaterial({map:texture(b.map+'.jpg')}):
      new T.MeshBasicMaterial({map:texture('sun.jpg'),color:new T.Color(1.7,1.35,1)});
    const globe=new T.Mesh(sphere,material);
    globe.name=b.id;
    group.add(globe);
    if(b.id==='Earth'){
      const clouds=new T.Mesh(sphere,new T.MeshLambertMaterial({alphaMap:texture('earth_clouds.jpg'),
        transparent:true,opacity:.72,depthWrite:false}));
      clouds.scale.setScalar(1.008);
      group.add(clouds);
    }
    if(b.id==='Saturn'){
      const ring=new T.RingGeometry(1.16,2.33,200);
      const {position:p,uv}=ring.attributes;
      for(let i=0;i<p.count;i++)uv.setXY(i,(Math.hypot(p.getX(i),p.getY(i))-1.16)/1.17,.5);
      const bands=new T.Mesh(ring,new T.MeshBasicMaterial({map:texture('saturn_ring_alpha.png'),
        side:T.DoubleSide,transparent:true,opacity:.89,depthWrite:false}));
      bands.rotation.x=-Math.PI/2;
      group.add(bands);
    }
    group.rotation.z=-b.tilt;
    scene.add(group);meshes.push(group);
    if(!b.index)continue;
    const curve=Array.from({length:721},(_,i)=>new T.Vector3(...position(b,b.period*i/720)).divideScalar(AU));
    const line=new T.Line(new T.BufferGeometry().setFromPoints(curve),
      new T.LineBasicMaterial({color:0x85dafe,transparent:true,opacity:.4}));
    scene.add(line);paths.push(line);
  }
  const route=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),
    new T.LineBasicMaterial({color:0x82fff0,depthTest:false,depthWrite:false,transparent:true,opacity:.82}));
  const packet=new T.Mesh(new T.SphereGeometry(1,18,12),
    new T.MeshBasicMaterial({color:0xffd968,depthTest:false,depthWrite:false,transparent:true}));
  route.renderOrder=7;packet.renderOrder=8;route.frustumCulled=false;
  scene.add(route,packet);
  const projected=new T.Vector3();
  function draw(){
    frame=0;
    if(closed||!state)return;
    width=canvas.clientWidth;height=canvas.clientHeight;
    if(!width||!height)return;
    const ratio=Math.min(2,devicePixelRatio||1);
    if(canvas.width!==Math.floor(width*ratio)||canvas.height!==Math.floor(height*ratio)){
      renderer.setPixelRatio(ratio);
      renderer.setSize(width,height,false);
    }
    const {target,other,mode,level,yaw,pitch,days}=state;
    const b=bodies[target],peer=bodies[other],pair=mode==='size',map=mode==='map';
    const aspect=width/height;
    const layout=pairSpan(b,peer,aspect);
    const span=pair?layout.span:map?(level?71:3.75)*AU*Math.max(1,aspect):cameraSpan(b,level)*Math.max(1,aspect);
    const points=bodies.map(body=>position(body,days));
    const origin=map?points[0]:points[target];
    camera.top=.5/aspect;camera.bottom=-camera.top;
    camera.updateProjectionMatrix();
    camera.position.set(0,0,3);
    if(!pair)camera.position.setFromSphericalCoords(3,Math.PI/2-pitch,yaw);
    camera.lookAt(0,0,0);camera.updateMatrixWorld();
    key.position.set(-4,3,3);
    if(!pair&&!map&&target)key.position.fromArray(origin).normalize().negate();
    const positions=[];
    for(const body of bodies){
      const i=body.index,group=meshes[i];
      if(pair){
        group.visible=i===target||i===other;
        group.position.set(i===target?layout.left/span:layout.right/span,0,0);
      }else{
        group.position.fromArray(relative(points[i],origin,span));
        group.visible=group.position.length()<2.4 && body.radius/span*width>.18;
      }
      group.scale.setScalar(body.radius/span);
      group.rotation.y=pair?yaw:0;
      group.rotation.x=(body.id==='Saturn'?.35:0)+(pair?pitch:0);
      projected.copy(group.position).project(camera);
      const x=(projected.x+1)*width/2, y=(1-projected.y)*height/2;
      positions.push({i,x,y});
    }
    for(const [idx,line] of paths.entries()){
      line.visible=!pair && span>AU*.06 && bodies[idx+1].au*AU/span<1.6;
      line.scale.setScalar(AU/span);line.position.fromArray(relative([0,0,0],origin,span));
      line.material.color.setHex(idx+1===target?0xffce62:0x74bef6);
      line.material.opacity=idx+1===target?.98:.48;
    }
    route.visible=packet.visible=map&&!!state.measure;
    if(route.visible){
      const light=signalPath(bodies[state.source],b,days,state.progress);
      const line=route.geometry.attributes.position;
      line.setXYZ(0,...relative(light.from,origin,span));
      line.setXYZ(1,...relative(light.to,origin,span));
      line.needsUpdate=true;
      packet.position.fromArray(relative(light.point,origin,span));
      packet.scale.setScalar(5.5/width);
    }
    renderer.render(scene,camera);
    // A name tag is a screen-space navigation aid. Never inflate a body.
    const used=[];
    for(const {i,x,y} of positions.sort((a,c)=>(c.i===target)-(a.i===target))){
      const el=tags[i];
      if(!el)continue;
      const inside=x>10&&x<width-12&&y>16&&y<height-15;
      el.hidden=pair||(map&&state.measure)||(!map&&span<AU*.08)||!inside||
        used.some(p=>Math.abs(p.x-x)<65&&Math.abs(p.y-y)<34);
      if(el.hidden)continue;
      used.push({x,y});
      el.style.left=x+'px';el.style.top=y+'px';
    }
    report({span,width,target,other,mode,pairX:[layout.left/span,layout.right/span]});
  }
  const observer=new ResizeObserver(redraw);
  observer.observe(canvas);
  return {
    update(next){state=next;redraw();},
    dispose(){
      closed=true;observer.disconnect();cancelAnimationFrame(frame);
      scene.traverse(obj=>{obj.geometry?.dispose();obj.material?.dispose();});
      textures.forEach(t=>t.dispose());renderer.dispose();
    },
  };
}
