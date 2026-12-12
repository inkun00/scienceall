import * as T from 'three';
import {landscape,disposeGroup} from './fieldLandscape.js';
import {placeSpecimen} from './fieldSubjects.js';

const {clamp}=T.MathUtils;
const V=(...a)=>new T.Vector3(...a);
const now=()=>performance.now();

export async function mountSurvey(canvas,site,{pins,onArrive,onRecord,onMiss,signal}) {
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(48,1,.04,115);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.65));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  const night=site.type==='night';
  const sun=new T.DirectionalLight(night?0xc4dcff:0xffeed3,night?1.25:2.27);
  sun.position.set(site.type==='sunny'?4:-6,9,-3);
  sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-7,right:7,bottom:-7,top:7,near:.15,far:28});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1024,1024);
  sun.shadow.normalBias=.016;sun.shadow.bias=-.00035;
  scene.add(sun,new T.HemisphereLight(night?0x8eb1ff:0xe1f4ff,night?0x344664:0xf2d9a9,night?.95:1.75));
  let terrain,objects=[],frame,observer,disposed=false;
  const events=new AbortController();
  function dispose(){
    if(disposed)return;
    disposed=true;events.abort();
    observer?.disconnect();cancelAnimationFrame(frame);
    for(const item of objects)disposeGroup(item.root);
    terrain?.dispose();
    sun.shadow.dispose();renderer.dispose();
  }
  try{
    terrain=await landscape(scene,site.type);
    if(!signal.aborted)for(const [i,point] of site.points.entries()){
      if(signal.aborted)break;
      const object=await placeSpecimen(point,i,terrain);
      objects.push(object);scene.add(object.root);
    }
    if(signal.aborted){dispose();return;}
  }catch(error){dispose();throw error;}
  signal.addEventListener('abort',dispose,{once:true});

  const ray=new T.Raycaster();
  const target=V();
  let selected=-1,theta=0,pitch=0,zoom=1,flight,drag,until=0;
  let focusDistance=1,lastShadow=-Infinity,lastFrame=-Infinity;
  const wide=()=>Math.max(1.12,1.27/camera.aspect);
  const swimmer=objects.find((o,i)=>site.points[i].subject==='duck');
  const moving=objects.some(o=>o.step);
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const isSky=objects.some(o=>o.sky);
  function pose(){
    if(selected===-1) {
      const d=(terrain.water?6.35:5.48)*wide();
      return {center:V(0,isSky?1.76:1.07,0),distance:Math.max(5.6,d),pitch:isSky?.091:terrain.water?.311:.235};
    }
    const {extent,center,sky}=objects[selected];
    const subject=site.points[selected].subject;
    const size=Math.max(extent.y,extent.x/camera.aspect,extent.z*.88,.62);
    const distance=size*1.83+Math.min(extent.z,.88)*.5;
    return {center:center.clone(),distance,pitch:sky?.03:subject==='fish'?.85:subject==='duck'?.26:extent.y<.7?.65:.33};
  }
  function pinPoints(){
    const bounds=canvas.getBoundingClientRect();
    objects.forEach((item,i)=>{
      const pin=pins[i];
      if(!pin)return;
      const pos=item.center.clone().project(camera);
      pin.hidden=selected>=0||!!flight||pos.z>1;
      const half=Math.max(55,pin.offsetWidth/2+5);
      pin.style.left=clamp((pos.x+1)*bounds.width/2,half,bounds.width-half)+'px';
      pin.style.top=clamp((1-pos.y)*bounds.height/2,Math.max(57,pin.offsetHeight+18),bounds.height-38)+'px';
    });
  }
  function snap(){
    const d=focusDistance*zoom;
    // In close view only the approach corridor can be clipped. Preserve the
    // complete specimen even when zoomed in or looking down from above.
    // Cutting the terrain in front of the viewer exposes the water plane
    // below dry ground. A longer near plane is only needed for the far cliff.
    camera.near=site.points[selected]?.subject==='bank'
      ?Math.max(.04,Math.min(d*.31,d-objects[selected].extent.length()*.53)):.04;
    camera.updateProjectionMatrix();
    camera.position.set(d*Math.sin(theta)*Math.cos(pitch),d*Math.sin(pitch),d*Math.cos(theta)*Math.cos(pitch)).add(target);
    camera.position.y=Math.max(camera.position.y,terrain.height(camera.position.x,camera.position.z)+.152);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  }
  function paint(t){
    frame=0;if(disposed||canvas.clientWidth<1||canvas.clientHeight<1)return;
    if(moving&&!flight&&!drag&&t>until&&t-lastFrame<33){
      frame=requestAnimationFrame(paint);return;
    }
    lastFrame=t;
    if(flight){
      const f=flight;
      const u=clamp((t-f.start)/f.ms,0,1);
      const a=u*u*(3-2*u);
      camera.position.lerpVectors(f.from,f.to,a);
      camera.position.y+=Math.sin(Math.PI*a)*.48;
      camera.quaternion.slerpQuaternions(f.rotation,f.destination,a);
      camera.updateMatrixWorld();
      if(u===1){flight=null;snap();onArrive(selected);}
    }
    pinPoints();
    if(!reduced.matches){
      terrain.animate(t/1100);
      for(const item of objects)item.step?.(t*.001);
      if(moving&&t-lastShadow>95){
        renderer.shadowMap.needsUpdate=true;
        lastShadow=t;
      }
    }
    if(swimmer)terrain.wakeAt(swimmer.root.position,swimmer.target);
    renderer.render(scene,camera);
    if(flight||(moving||t<until&&terrain.water)&&!reduced.matches&&!document.hidden)
      frame=requestAnimationFrame(paint);
  }
  function wake(){
    until=now()+1600;
    if(!frame)frame=requestAnimationFrame(paint);
  }
  document.addEventListener('visibilitychange',wake,{signal:events.signal});
  reduced.addEventListener('change',wake,{signal:events.signal});
  function home(){
    const p=pose();target.copy(p.center);focusDistance=p.distance;
    pitch=p.pitch;theta=0;zoom=1;snap();
  }
  function travel(i){
    if(disposed||i< -1||i>=objects.length)return;
    drag=null;
    const from=camera.position.clone(),rotation=camera.quaternion.clone();
    selected=i;home();
    if(!matchMedia('(prefers-reduced-motion:reduce)').matches){
      camera.near=.04;camera.updateProjectionMatrix();
      flight={from,rotation,to:camera.position.clone(),destination:camera.quaternion.clone(),start:now(),ms:620};
      camera.position.copy(from);camera.quaternion.copy(rotation);
      onArrive(-2);
    }else{flight=null;onArrive(i);}
    canvas.focus({preventScroll:true});wake();
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    camera.aspect=w/h;camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);
    if(flight){flight=null;onArrive(selected);}
    home();wake();
  }
  observer=new ResizeObserver(resize);
  observer.observe(canvas);resize();

  function examine(x,y,keyboard=false){
    if(flight)return;
    const r=canvas.getBoundingClientRect();
    const ndc=new T.Vector2((x-r.left)/r.width*2-1,1-(y-r.top)/r.height*2);
    ray.setFromCamera(ndc,camera);
    const hits=objects.map(o=>{
      // A foreground leaf may obscure the animal, particularly after orbiting.
      const closest=ray.intersectObject(o.root,true)[0];
      if(!closest)return Infinity;
      let node=closest.object;
      while(node&&node!==o.target)node=node.parent;
      return node?closest.distance:Infinity;
    });
    const nearest=Math.min(...hits);
    const index=Number.isFinite(nearest)&&!(ray.intersectObject(terrain.ground)[0]?.distance<nearest-.006)
      ? hits.indexOf(nearest):-1;
    if(selected<0){
      if(index>=0)travel(index);else onMiss('먼저 관찰 지점을 골라요.');
      return;
    }
    if(index===selected||keyboard)onRecord(selected);
    else onMiss(site.points[selected].label+' · 화면에서 대상을 직접 짚어 봐요.');
  }
  function orbit(dx,dy){
    theta=clamp(theta-dx*.006,selected<0?-.78:-1.45,selected<0?.78:1.45);
    pitch=clamp(pitch+dy*.005,objects[selected]?.sky?-.5:.038,selected<0?.68:1.19);
    snap();wake();
  }
  function magnify(factor){if(flight)return;zoom=clamp(zoom*factor,selected<0?.87:.58,1.42);snap();wake();}
  const listen=(name,handler)=>canvas.addEventListener(name,handler,{signal:events.signal});
  listen('pointerdown',e=>{
    if(flight||drag||e.button!==0)return;
    canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,moved:false};
  });
  listen('pointermove',e=>{
    if(!drag||e.pointerId!==drag.id)return;
    if(Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)>4)drag.moved=true;
    if(drag.moved)orbit(e.clientX-drag.x,e.clientY-drag.y);
    drag.x=e.clientX;drag.y=e.clientY;
  });
  listen('pointerup',e=>{
    if(!drag||e.pointerId!==drag.id)return;
    const click=!drag.moved&&Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<=4;
    drag=null;if(click)examine(e.clientX,e.clientY);
  });
  for(const name of ['lostpointercapture','pointercancel'])listen(name,e=>{if(drag?.id===e.pointerId)drag=null;});
  listen('wheel',e=>{if(!flight){e.preventDefault();magnify(Math.exp(e.deltaY*.0013));}});
  listen('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||flight)return;
    const dir={ArrowLeft:[60,0],ArrowRight:[-60,0],ArrowUp:[0,46],ArrowDown:[0,-46]}[e.key];
    if(dir)orbit(...dir);
    else if(e.key==='1'||e.key==='2')travel(+e.key-1);
    else if(e.key==='Home'||e.key==='0')travel(-1);
    else if(e.key==='+'||e.key==='=')magnify(.86);
    else if(e.key==='-')magnify(1.16);
    else if((e.key==='Enter'||e.key===' ')&&selected>=0&&!e.repeat){
      const rect=canvas.getBoundingClientRect();examine(rect.left+rect.width/2,rect.top+rect.height/2,true);
    }
    else return;
    e.preventDefault();
  });
  return {travel,dispose,magnify};
}
