import {createFieldPainter} from './g4Optics.js';
import {optics,opticalField,samples as specimens} from '../physics/microscope.js';
import { plantDetails } from './fieldBotany.js';
import { experimentLoop, moving } from './experimentLoop.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import * as science from '../physics/g6Term1BUnit3d.js';
import { createMatterWorkshop, bindPointerController, drawBoard } from './matterUnit3dRuntime.js';

const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const dt=1/120;
const controls={cells:'Focus','sun-path':'Time','star-path':'Time','day-night':'Globe'};

function drawSection(ctx,w,h,q,i,sharpness,zoom=false) {
  ctx.fillStyle='#eef1d4';ctx.fillRect(0,0,w,h);
  if(i<0) return;
  ctx.save();
  ctx.translate(w/2,h/2);
  const scale=Math.min(w/768,h/224);
  ctx.scale(scale,scale);
  ctx.translate(-384,-112);
  w=768;h=224;
  ctx.filter='blur('+Math.round((1-sharpness)*20)+'px)';
  function oval(x,y,rx,ry,color) {
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  }
  {
    const stem=q==='stems';
    const radius=stem?96:72+15*i;
    oval(w/2,h/2,radius*1.65,radius,stem?'#83ae69':['#709555','#86ab58','#dd6045'][i]);
    oval(w/2,h/2,radius*1.32,radius*.79,stem?'#dbdba4':'#f1d69b');
    const count=stem?6:8;
    for(let j=0;j<count;j++){
      const a=j*2*Math.PI/count;
      oval(w/2+radius*(stem?1.19:.60)*Math.cos(a),h/2+radius*(stem?.68:.45)*Math.sin(a),
        stem?12:8+2*i,stem?11:7+2*i,stem?'#b62e32':i===2?'#704e34':'#936231');
    }
  }
  ctx.restore();
}

async function mount(canvas,q,options={}) {
  await initializePhysics();
  const earth=['sun-path','star-path','day-night','orbit'].includes(q);
  const model=(await new GLTFLoader().loadAsync('/models/g6-'+(earth?'earth-':'plant-')+q+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(vec(-1.52,0,-1.58),vec(1.52,1.91,1.30)),
    {direction:vec(.22,4.5,6.8),minZoom:.35,maxPolar:1.565});
  bench.scene.add(model);
  const node=id=>model.getObjectByName(id);
  if(!earth)plantDetails(q,node);
  const world=new RAPIER.World(vec(0,-9.81,0));
  world.timestep=dt;
  const targets=[],highlights={},items={},sockets=science.mounts[q]??{};
  const handle=controls[q];
  const ids=q==='orbit'?['Earth']:Object.keys(sockets);
  const shapes=new Map();
  // Each support collides only with objects intended for that surface (lens above stem, etc.).
  for(const [id,[x,y,z]] of Object.entries(sockets)){
    const key=[x,y,z].join(',');
    if(!shapes.has(key)){
      const bit=1<<shapes.size;
      const desc=RAPIER.ColliderDesc.cuboid(.20,.025,.17).setTranslation(x,y-.025,z)
        .setCollisionGroups((bit<<16)|0x4000);
      world.createCollider(desc);
      shapes.set(key,bit);
    }
  }
  bench.preparePart(model,null,targets,highlights);
  for(const id of [...ids,...(handle?[handle]:[])]){
    const mesh=node(id),home=mesh.position.clone();
    const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(...home.toArray()).lockRotations().setCcdEnabled(true));
    if(id!==handle){
      const socket=sockets[q==='orbit'?'Station0':id];
      const shape=science.contactShape(id,socket[3]);
      const desc=shape.radius?RAPIER.ColliderDesc.ball(shape.radius):
        RAPIER.ColliderDesc.cuboid(...shape.half).setTranslation(0,shape.centerY,0);
      const mask=q==='orbit'?15:shapes.get(socket.slice(0,3).join(','));
      world.createCollider(desc.setCollisionGroups((0x4000<<16)|mask),body);
    }
    items[id]={mesh,body,home,socket:null};
    bench.preparePart(mesh,id,targets,highlights);
  }
  const [title,guide,labels]=science.lessons[q];
  // The workshop light would cast a second, stationary gnomon shadow.
  if(q==='sun-path') model.traverse(mesh=>{mesh.receiveShadow=false;});
  const board=bench.createWallBoard(0,1.61,-1.48,2.85,.50);
  const screen=['cells','stems','flower-fruit'].includes(q)
    ? bench.createWallBoard(0,q==='cells'?.98:1.02,q==='cells'?-.41:-.66,q==='cells'?.81:1.0,.39):null;
  const paint=q==='cells'?createFieldPainter():null;
  let detailCanvas,section,notify,config=optics(),lastField;
  function scopeField(){
    return opticalField(ids.find(landed),{...config,focus:setting});
  }
  function storeScope(field){
    const apparatus={...config,focus:field.focus,slide:field.id};
    saved={...saved,apparatus};
    options.onChange?.(saved);
  }
  function updateSection(i,sharpness=1){
    const key=i+'|'+Math.round(100*sharpness);
    if(section?.key===key)return;
    section={key,i,sharpness};
    screen(key,(ctx,w,h)=>drawSection(ctx,w,h,q,i,sharpness));
    paintDetail();
  }
  function paintDetail(){
    if(!detailCanvas || !section)return;
    const {i,sharpness}=section;
    const caption=detailCanvas.nextElementSibling;
    const ready=i>=0;
    detailCanvas.hidden=!ready;
    if(ready)drawSection(detailCanvas.getContext('2d'),detailCanvas.width,detailCanvas.height,q,i,sharpness,true);
    const description=!ready?(q==='stems'?'색소가 올라오면 줄기 끝에 확대경을 놓으세요.':'표본을 관찰대에 올려 보세요.')
      :q==='stems'?'줄기 단면 · 붉게 물든 물관이 둘레를 따라 놓여 있어요.'
      :science.flowerSection(i);
    detailCanvas.setAttribute('aria-label',description);
    caption.textContent=description;
  }
  const plaque=(label,x,z,w=.52)=>bench.createPlaque(label,'#245363',x,.11,z,w,.085,-1);
  if(!earth && q!=='stems') ids.forEach((id,i)=>plaque(labels[i],items[id].home.x,q==='cells'?.43:.69));
  if(q==='star-path'){plaque('북두칠성',-.65,.30);plaque('북극성',0,.30);plaque('카시오페이아자리',.65,.30);}
  if(q==='stems'){plaque('줄기',-.84,.60);plaque('돋보기',.84,.60);}
  if(q==='sun-path') for(const [label,x,z] of [['동',1,0],['서',-1,0],['북',0,-.69],['남',0,.59]]) plaque(label,x,z,.18);
  if(q==='orbit') labels.forEach((label,i)=>{
    const [x,,z]=sockets['Station'+i];plaque(label+' · '+science.constellations[i],x*1.62,z*1.62+.18,.55);
  });
  const drops=[];
  if(q==='leaves'){
    const geometry=new THREE.SphereGeometry(.019,9,7);
    const material=new THREE.MeshStandardMaterial({color:0x91ddea,roughness:.14});
    for(let j=0;j<32;j++){
      const dot=new THREE.Mesh(geometry,material),y=.31+.38*((j*7)%31)/31,r=.274-.045*y;
      dot.position.set(r*Math.cos(j*2.4),y,r*Math.sin(j*2.4));node('Cover0').add(dot);drops.push(dot);
    }
  }
  if(q==='day-night'){
    // Maintain the terminator under camera motion and independent workshop lighting.
    node('Globe').traverse(mesh=>{
      if(!mesh.isMesh) return;
      const mat=mesh.material;
      mat.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec3 solarNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nsolarNormal = (modelMatrix * vec4(transformed,1.0)).xyz - vec3(.48,.64,-.18);');
        shader.fragmentShader='varying vec3 solarNormal;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
          'outgoingLight *= 0.09 + 0.91 * smoothstep(-0.08,0.35,-normalize(solarNormal).x);\n#include <opaque_fragment>');
      };
      mat.needsUpdate=true;
    });
  }
  const sight=q==='orbit'?new THREE.ArrowHelper(vec(1),vec(),.38,0xffcd4f,.08,.05):null;
  if(sight) model.add(sight);
  let saved,held,setting,elapsed,times,engaged,current,previous,acc=0;
  let origin,notice;
  const plane=new THREE.Plane(),hit=vec(),offset=vec();
  function park(id){
    const item=items[id];
    item.socket=null;
    item.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
    item.mesh.position.copy(item.home);
    item.body.setTranslation(item.home,true);item.body.setNextKinematicTranslation(item.home);
  }
  function reset(value){
    held=null;elapsed=0;setting=0;engaged=false;current=guide;
    times=[0,0];notice='';
    saved=science.record(q,value);Object.keys(items).forEach(park);
    if(q==='cells'){
      const apparatus=value?.apparatus;
      config=optics(apparatus);setting=config.focus;lastField=null;
      const id=apparatus?.slide;
      if(ids.includes(id)){
        const [x,y,z,h]=sockets[id],item=items[id],p=vec(x,y+h,z);
        item.mesh.position.copy(p);item.socket=id;
        item.body.setTranslation(p,true);item.body.setNextKinematicTranslation(p);
        item.body.setLinvel(vec(),true);
      }
      saved.apparatus={...config,slide:ids.includes(id)?id:null};
    }
    if(q==='roots'||q==='leaves')times=saved.entries.map(e=>e?5:0);
    bench.showHand(null);bench.setHighlights(highlights,null);options.onChange?.(saved);
  }
  function log(i,value){
    if((held && held===handle) || saved.entries[i]===value) return;
    const entries=saved.entries.slice();entries[i]=value;
    saved={...saved,...science.record(q,{...saved,entries})};
    options.onChange?.(saved);
  }
  function landed(id){
    const item=items[id],s=sockets[item.socket];
    return s && Math.abs(item.mesh.position.y-s[1]-s[3])<.009 && Math.abs(item.body.linvel().y)<.04;
  }
  function release(cancelled){
    if(!held) return;
    const id=held,item=items[id],p=item.mesh.position;
    held=null;bench.showHand(null);
    if(id===handle){
      if(cancelled){
        setting=origin.setting;
        engaged=origin.engaged;
        notice='조작을 취소해 이전 값으로 돌아왔어요.';
      }
      observe();
      return;
    }
    if(cancelled){
      park(id);item.socket=origin.socket;p.copy(origin.p);
      item.body.setTranslation(p,true);item.body.setNextKinematicTranslation(p);
      if(origin.dynamic) item.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
      notice='이동을 취소했어요';return;
    }
    let slot=id;
    if(id==='Stem') park('Lens');
    if(q==='orbit'){
      const view=science.orbitView(p.x,p.z);
      if(!view){park(id);notice='지구를 둥근 궤도 위에 놓으세요';return;}
      p.set(.65*view.x,.215,.65*view.z);
      if(view.station===null){item.socket='Ring';return;}
      slot='Station'+view.station;
    } else {
      if(id==='Lens'&&!landed('Stem')){park(id);notice='먼저 줄기를 물에 담그세요';return;}
      const [x,,z]=id==='Lens'?items.Stem.mesh.position.toArray():sockets[id];
      if(!science.fits(id,p.x-x,p.z-z)){
        park(id);
        notice=q==='roots'||q==='leaves'?'같은 쪽 받침 안에 맞추세요':id==='Lens'?'줄기 끝에 맞추세요':'받침 가운데에 맞추세요';
        return;
      }
    }
    const [,y,,base]=sockets[slot];
    if(q==='cells'||q==='flower-fruit') ids.filter(k=>k!==id).forEach(park);
    item.socket=slot;p.y=y+base+.12;
    item.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
    item.body.setTranslation(p,true);item.body.setLinvel(vec(),true);
  }
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown(pick){
      held=pick.part;
      const item=items[held];
      origin={setting,engaged,socket:item.socket,p:item.mesh.position.clone(),dynamic:item.body.isDynamic()};
      notice='';item.socket=null;
      item.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
      plane.setFromNormalAndCoplanarPoint(vec(0,1,0),pick.point);
      offset.copy(item.mesh.position).sub(pick.point);
    },
    onItemMove(ray,e,dx){
      if(!held) return;
      if(held===handle) engaged=true;
      if(held==='Globe'){
        setting+=dx/canvas.clientWidth*2;
        node('Globe').rotation.y=setting*2*Math.PI;
        return;
      }
      if(!ray.ray.intersectPlane(plane,hit)) return;
      hit.add(offset);
      if(held===handle) {
        setting=science.clamp((hit.x+.78)/1.56,0,1);
        const mark=Math.round(setting*2)/2;
        if(held==='Time' && Math.abs(setting-mark)<.005) setting=mark;
        items[held].mesh.position.x=1.56*setting-.78;
      }
      else items[held].mesh.position.set(science.clamp(hit.x,-1.38,1.38),
        held==='Lens'?.86:q==='cells'?.54:q==='orbit'?.215:.40,science.clamp(hit.z,-1.17,1.17));
    },onItemUp:release,
  });
  function observe(){
    if(handle && handle!=='Globe') items[handle].mesh.position.x=1.56*setting-.78;
    current=guide;
    if(q==='cells'){
      const field=scopeField();
      const key=[field.id,setting,field.objective,field.x,field.y,field.light].join('|');
      if(key!==lastField){
        lastField=key;
        screen(key,(ctx,w,h)=>paint(ctx,w,h,field));notify?.(field);
      }
      if(!held){
        const old=saved.apparatus;
        if(old.slide!==field.id||old.focus!==setting||old.light!==config.light||
           old.objective!==config.objective||old.x!==config.x||old.y!==config.y)storeScope(field);
      }
      if(field.id){
        const i=ids.indexOf(field.id);
        current=labels[i]+' · '+field.magnification+'× · '+(field.visible?'선명도 '+Math.round(100*field.clarity)+'%':'재물대 위치와 조명을 확인해요');
        if(!held && field.sharp)log(i,field.magnification+'× · '+specimens[field.id].feature);
      }
    } else if(q==='flower-fruit'){
      const i=ids.findIndex(landed);
      updateSection(i);
      if(i>=0){current=science.flowerSection(i);log(i,current);}
    } else if(q==='roots'||q==='leaves'){
      ids.forEach((id,i)=>{times[i]=science.contactTime(times[i],landed(id),dt);});
      elapsed=Math.min(...times);
      const levels=times.map((t,i)=>science.waterLevel(i,t));
      const count=science.dropletCount(true,times[0]);
      if(q==='roots'){
        levels.forEach((ml,i)=>{
          const mesh=node('Water'+i);mesh.scale.y=.30*ml/100;mesh.position.y=.02+mesh.scale.y/2;
        });
        current='왼쪽 '+levels[0].toFixed(0)+' mL · 오른쪽 '+levels[1].toFixed(0)+' mL';
      } else {
        drops.forEach((dot,j)=>{dot.visible=j<count;});
        current='왼쪽 '+count+'방울 · 오른쪽 0방울';
      }
      current+=' · '+times.map(t=>t.toFixed(1)+'초').join(' / ');
      ids.forEach((_,i)=>{
        if(times[i]===5)log(i,q==='roots'?Math.round(levels[i])+' mL':science.dropletCount(!i,times[i])+'방울');
      });
    } else if(q==='stems'){
      elapsed=science.contactTime(elapsed,landed('Stem'),dt);
      const height=science.capillaryHeight(elapsed);
      for(let j=0;j<6;j++){
        const m=node('Dye'+j);m.visible=height>.001;m.scale.y=height;m.position.y=height/2;
      }
      const inspecting=elapsed===5 && landed('Stem') && landed('Lens');
      updateSection(inspecting?0:-1);
      current='물관을 따라 '+Math.round(height*100)+' cm 상승';
      if(elapsed===5) log(0,current);
      if(inspecting) log(1,'단면 둘레에 붉게 물든 물관');
    } else if(q==='sun-path'){
      const hour=8+8*setting,s=science.sunPath(hour),shadow=node('Shadow');
      node('Sun').position.set(.95*s.x,.10+.95*s.y,.95*s.z);
      shadow.position.set(s.shadowX/2,.106,s.shadowZ/2);shadow.scale.z=s.length;
      shadow.rotation.y=Math.atan2(s.shadowX,s.shadowZ);
      const minutes=Math.round(hour*60);
      current=Math.floor(minutes/60)+'시 '+minutes%60+'분 · 고도 '+s.altitude.toFixed(1)+'° · 그림자 '+(s.length*100).toFixed(1)+' cm';
      const i=Math.round(setting*2);
      if(engaged && setting*2===i) log(i,['서북서','북','동북동'][i]+'쪽 · '+(s.length*100).toFixed(0)+' cm');
    } else if(q==='star-path'){
      const hours=setting*6,deg=science.starAngle(hours);
      node('Sky').rotation.z=THREE.MathUtils.degToRad(deg);
      current=hours.toFixed(2)+'시간 · 북쪽을 볼 때 반시계 방향 '+deg.toFixed(1)+'°';
      const i=Math.round(setting*2);
      if(engaged && setting*2===i) log(i,deg.toFixed(0)+'° · 북극성 위치 거의 일정');
    } else if(q==='day-night'){
      const angle=setting*360,light=science.illuminance(angle);
      node('Globe').rotation.y=THREE.MathUtils.degToRad(angle);
      current=((Math.round(angle)%360+360)%360)+'° · 마을의 상대 조도 '+Math.round(light*100)+'% · '+science.dayPhase(angle);
      if(engaged && (light>.8||Math.cos(angle*Math.PI/180)<-.5)) log(light>.8?0:1,light>.8?'태양 쪽을 향함':'태양 반대쪽을 향함');
    } else if(q==='orbit'){
      const p=node('Earth').position,s=science.orbitView(p.x,p.z);
      const settled=landed('Earth');
      sight.visible=Boolean(s && (held==='Earth'||items.Earth.socket==='Ring'||settled));
      if(sight.visible){
        sight.position.copy(p);sight.setDirection(vec(p.x,p.y-.245,p.z).normalize());
        current='봄 기준 '+(Math.round(s.degrees)%360)+'° · 태양 반대쪽';
        if(settled && s.station!==null){
          current+=' · '+labels[s.i]+' 별자리 예 '+s.sky;log(s.i,s.sky);
        }
      }
    }
    if(notice) current=current===guide?notice:notice+' · '+current;
  }
  function advance(){
    for(const {body,mesh} of Object.values(items)){
      body.resetForces(true);body.resetTorques(true);
      if(body.isKinematic()) body.setNextKinematicTranslation(mesh.position);
    }
    world.step();
    for(const {body,mesh} of Object.values(items)) if(body.isDynamic()) mesh.position.copy(body.translation());
    observe();
  }
  let lastReading, nextReading=0;
  function animate(now){
    acc+=Math.min(.075,(now-(previous??now))/1000);previous=now;
    while(acc>=dt){advance();acc-=dt;}
    if(held){
      const p=items[held].mesh.position;
      bench.showHand({x:p.x+.05,y:p.y+.10,z:p.z+.06,pose:'grab'});
    }
    if (now>=nextReading && current!==lastReading) {
      lastReading=current;
      options.onLiveReading?.(lastReading===guide?'관찰 전':lastReading);
      nextReading=now+100;
    }
    const lines=[current,'관찰 기록 '+saved.entries.filter(Boolean).length+' / '+labels.length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    bench.renderer.render(bench.scene,bench.camera);
  }
  reset(options.initialValue);observe();
  return experimentLoop(bench,animate,()=>held || moving(world) || current!==lastReading ||
    (q==='stems' && landed('Stem') && elapsed<5) ||
    (['roots','leaves'].includes(q) && ids.some((id,i)=>landed(id) && times[i]<5)),
    ()=>{previous=undefined;},{
    connectScope(cb){notify=cb;notify?.(scopeField());},
    setScope(delta){config=optics({...config,focus:setting,...delta});setting=config.focus;notice='';observe();},
    connectSection(el){detailCanvas=el;paintDetail();},
    eyeLevel(){bench.cameraRig.setView({azimuth:.03,polar:1.42,distanceRatio:.93,targetWorld:{x:0,y:.59,z:0}});},
    resetCamera:bench.cameraRig.reset,resetApparatus(){reset();options.onHint?.(guide);},
    dispose(){unbind();world.free();bench.dispose([model]);},
  });
}

export const mountG6PlantCells3D=(canvas,options)=>mount(canvas,'cells',options);
export const mountG6PlantRoots3D=(canvas,options)=>mount(canvas,'roots',options);
export const mountG6PlantStems3D=(canvas,options)=>mount(canvas,'stems',options);
export const mountG6PlantLeaves3D=(canvas,options)=>mount(canvas,'leaves',options);
export const mountG6PlantFlower3D=(canvas,options)=>mount(canvas,'flower-fruit',options);
export const mountG6EarthSunPath3D=(canvas,options)=>mount(canvas,'sun-path',options);
export const mountG6EarthStarPath3D=(canvas,options)=>mount(canvas,'star-path',options);
export const mountG6EarthDayNight3D=(canvas,options)=>mount(canvas,'day-night',options);
export const mountG6EarthOrbit3D=(canvas,options)=>mount(canvas,'orbit',options);
