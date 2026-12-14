import { experimentLoop } from './experimentLoop.js';
import { detail as fluidDetail } from '../physics/fluidQuality.js';
import { fallingBead } from './waterFlow3d.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as wx from '../physics/g5Weather.js';
import { liveInstrument } from './benchTools.js';
import { bindSafePointerController, createResourceBag } from './labPhysicsBench3d.js';
import { mountWeatherKit } from './g5WeatherKit.js';
import { createMatterWorkshop, drawBoard } from './matterUnit3dRuntime.js';

const {parts,sites,centerZ}=wx;
const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const clamp=THREE.MathUtils.clamp;

async function mount(canvas,q,options={}) {
  const sea=q==='sea-breeze', dew=q==='dew-fog-cloud', station=q==='station', pressure=q==='pressure-map';
  const model=(await new GLTFLoader().loadAsync('/models/g5-wx-'+q+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(vec(-1.55,0,-1.40),vec(1.55,1.35,.88)),
    {direction:vec(.12,5,6.5),padding:1.01,fov:26,minZoom:.155,maxPolar:1.565});
  bench.scene.add(model);
  const bag=createResourceBag();
  const track=()=>model.traverse(object=>{
    if(object.isInstancedMesh)bag.track(object);
    if(object.isMesh)bag.track(object.geometry);
    if(object.material)for(const material of [].concat(object.material))bag.track(material);
  });
  track();
  const node=name=>model.getObjectByName(name);
  const xs=wx.positions(q);
  const labels=sea?['모래 · 육지','물 · 바다']:dew?wx.zones:pressure?['서쪽 저기압','동쪽 고기압']:wx.places;
  const [title]=wx.lessons[q];
  const tools={}, targets=[],highlights={};
  const paint=color=>new THREE.MeshStandardMaterial({color});
  function shape(parent,geometry,color,x,y,z) {
    const mesh=new THREE.Mesh(geometry,paint(color));
    mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  }
  function block(parent,color,x,y,z,w,h,d) {
    return shape(parent,new THREE.BoxGeometry(w,h,d),color,x,y,z);
  }
  function tool(id,x) {
    const g=new THREE.Group(); g.name=id;g.position.set(x,.085,.49);model.add(g);return g;
  }
  let upper,view=0,meterView=null;
  const stands=[],lights=[];
  if(dew||pressure)tool('Wet',.91);
  if(dew) {
    const old=node('Parcel');old.visible=false;old.name='UnusedParcel';
    tool('Parcel',0);
    tool('Ice',-.91);
  }
  if(pressure)tool('Lift',-.91);
  if(sea) {
    node('Shade').position.set(.93,.11,.51);
    for(const x of xs) {
      const glow=new THREE.PointLight(0xffbc4a,0,.65);
      glow.position.set(x,.52,centerZ);model.add(glow);lights.push(glow);
    }
    upper=node('Arrow').clone();upper.name='Return';upper.position.y=.62;model.add(upper);
  }
  const kit=mountWeatherKit({q,bench,model,node}),{water}=kit;
  const readout=liveInstrument(canvas);
  track();
  for(const id of parts[q]) {
    const mesh=node(id),home=mesh.position.clone();
    bench.preparePart(mesh,id,targets,highlights);
    if(!sea) {
      const grip=new THREE.Group();grip.position.y=.12;mesh.add(grip);
      bench.addGrabHitbox(grip,.236,.24,.20,id,targets);
    }
    if(station) stands.push(block(model,0x815d41,0,.24,-.08,.19,.18,.19));
    tools[id]={mesh,home};
  }
  if(sea) node('Shade').material.color.setHex(0xa9582b);
  const plaque=(label,x,z,w=.78,y=.15)=>bench.createPlaque(label,'#244451',x,y,z,w,.16,-1,label.length>5?46:56);
  labels.forEach((l,i)=>plaque(l,xs[i],.20,.78,dew&&i===2 ? 0.70:.15));
  if(sea) plaque('가림판',.96,.69,.63,.17);
  else parts[q].forEach((id,i)=>plaque(wx.names[id],sites[i],.68));
  const board=bench.createWallBoard(0,1.06,-1.33,2.70,.59);
  let state,held=null,start,moved=false,previous,elapsed=0,phase=0,lastSlot=-1,lastSaved='';
  const plane=new THREE.Plane(),hit=vec(),offset=vec(),up=vec(0,1,0);
  const sphere=new THREE.SphereGeometry(1,12,8);
  const drops=Array.from({length:36},(_,i)=>{
    const dot=new THREE.Mesh(sphere,paint(dew?0x117bde:sea&&i<18?0xffbc20:station?0x0663ae:0xffffff));
    model.add(dot);return dot;
  });
  const showers=station?Array.from({length:fluidDetail(5,10,18)},(_,i)=>{
    const dot=shape(model,sphere,0x3dafe9,0,0,0);
    dot.name='Rain:Gauge'+i;
    return dot;
  }):[];
  track();
  let before,adjusted,modifier,piston;
  function display(save=false) {
    const lines=wx.reading(q,state.scene);
    const progress=state.entries.filter(Boolean).length+' / '+state.entries.length;
    const s=state.scene;
    let measure=lines[0],extra='';
    if(station&&s.Rain>=0) {
      const {ml,depthMm}=wx.rainGauge(s);
      extra='빗물 '+ml.toFixed(1)+' mL · 관 속 깊이 '+depthMm.toFixed(1)+' mm';
      measure=wx.stationDisplay(s,2);
    }
    if(station&&meterView!=null)measure=wx.stationDisplay(s,meterView);
    if(pressure&&s.Barometer>=0){
      const air=wx.air(s);
      measure='지상 '+air.ground+' hPa · 공기 '+Math.round(air.p)+' hPa · '+s.t.toFixed(1)+' °C';
      extra='마른 공기 1 kg당 응결량 '+air.excess.toFixed(2)+' g';
    }
    if(dew&&s.Parcel>=0)measure=lines[0]+' · 이슬점 '+wx.air(s).point.toFixed(1)+' °C';
    if(sea)measure=lines[0]+' · '+(wx.flow(s)<0?'해풍':wx.flow(s)>0?'육풍':'잔잔함');
    readout(held?wx.setting(q,s,held):measure);
    options.onLiveReading?.(lines.join('\n')+(extra?'\n'+extra:'')+' · 기록 '+progress);
    const full=station&&lines.length===4;
    board(lines.join('|')+progress,(ctx,w,h)=>drawBoard(ctx,w,h,
      (full?lines[0].split(' · ')[0]:title)+'   '+progress,full?lines.slice(1):lines));
    if(save) {
      const key=JSON.stringify(state);
      if(key!==lastSaved) {
        lastSaved=key;
        options.onChange?.({...state,scene:{...state.scene}});
      }
    }
  }
  function place() {
    const s=state.scene;
    for(const [k,id] of parts[q].entries()) {
      const {mesh,home}=tools[id],i=s[id],p=mesh.position;
      p.copy(home);
      if(sea) {
        if(id==='Lamp') p.x=i;
        else if(i!==2) p.set(i,.64,centerZ);
      } else if(i>=0) {
        const y=station ? (i===2?.166:.155)+((s.raised>>k)&1)*.18:pressure ? 0.204:[.17,.19,.71][i];
        p.set(xs[i]+(k-1)*.25,y,station?-.08:pressure ? 0.01:k===1 ? 0.01:-.14);
      }
      if(station) {
        stands[k].visible=i>=0&&p.y>.2;
        stands[k].position.x=p.x;
        stands[k].position.y=p.y-.09;
      }
    }
    if(sea) {
      lights.forEach((light,i)=>{light.intensity=.13*wx.light(s,xs[i]);});
    }
    model.updateMatrixWorld(true);
  }
  function adjust(delta) {
    if(!held||!wx.adjust(q,state.scene,held,delta))return;
    adjusted=true;
    if(station&&!moved)place();
    readout(wx.setting(q,state.scene,held));
  }
  function move(ray,e,dx=0,dy=0) {
    if(!held) return;
    if(piston||e.shiftKey||e.altKey){
      modifier=true;
      adjust(-dy*.013);
      return;
    }
    if(modifier)return;
    moved ||= Math.hypot(e.clientX-start[0],e.clientY-start[1])>4;
    if(!moved) return;
    if(!ray.ray.intersectPlane(plane,hit)) {hit.set(9,0,9);return;}
    hit.add(offset);
    if(held==='Lamp' && hit.z>.20) {
      const basin=ray.ray.intersectPlane(new THREE.Plane(up,-.24),vec());
      if(basin && Math.abs(basin.z-centerZ)<.34) hit.set(basin.x+offset.x,.96,centerZ);
    }
    // Also accept the visible elevated shelf/rail when dragged from table level.
    const high=dew ? 0.71:sea&&held==='Shade' ? 0.64:null;
    // A pull towards the front can end in the rail plane or down
    // on the resting pad. Resolve the first before projecting the second.
    // A cloud-shelf tool, however, can also be lowered to the cup
    // and ground platform. Keep its target in the lower projection.
    const pulled=sea&&held==='Shade'&&hit.y>.6&&hit.z>.26&&hit.z<.75&&Math.abs(hit.x)<1.46;
    if(high && !pulled && (hit.z<-.58 || hit.y>.6&&hit.z>.18)) {
      const level=hit.y>.6 ? 0.12:high;
      const alt=ray.ray.intersectPlane(new THREE.Plane(up,offset.y-level),vec())?.add(offset);
      if(alt && (level<.2 || !dew || Math.abs(alt.x-.91)<.39)) hit.copy(alt);
    }
    const p=node(held).position;
    p.set(clamp(hit.x,-1.35,1.35),hit.y,held==='Lamp'?centerZ:clamp(hit.z,-.65,.69));
  }
  function release(cancelled,e) {
    if(!held) return;
    const rect=canvas.getBoundingClientRect();
    const inside=e&&e.clientX>=rect.left&&e.clientX<=rect.right&&e.clientY>=rect.top&&e.clientY<=rect.bottom;
    if(inside&&!cancelled) {
      const ray=new THREE.Raycaster();
      ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},bench.camera);
      move(ray,e);
    }
    const ok=!cancelled&&inside&&((adjusted&&!moved)||wx.drop(q,state.scene,held,hit,!moved,false));
    if(!ok)state.scene=before;
    if(ok)lastSlot=-1;
    options.onHint?.(ok?wx.tip(q,state):wx.names[held]+' 위치와 설정을 유지했어요. 표시된 자리 위에 놓아 보세요.');
    held=null;
    bench.setHighlights(highlights,null);bench.showHand(null);place();visuals(0);display(ok);
  }
  const unbind=bindSafePointerController(canvas,bench.cameraRig,targets,{
    rollback:true,
    onItemAdjust(dx,dy){adjust(-dy*.013);},
    onTilt(sign,e){adjust(.1*(e.type==='wheel'?-sign:sign));},
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown(pick,ray,e) {
      adjusted=modifier=false;
      before={...state.scene};
      held=pick.part;start=[e.clientX,e.clientY];moved=false;
      piston=held==='Lift'&&state.scene.Lift>=0&&pick.hit?.object.parent?.name==='PistonRod';
      bench.setHighlights(highlights,held);readout(wx.setting(q,state.scene,held));
      hit.copy(node(held).position);offset.copy(hit).sub(pick.point);
      plane.setFromNormalAndCoplanarPoint(up,pick.point);
    },
    onItemMove:move,onItemUp:release,
  });
  function visuals(dt) {
    const s=state.scene;
    kit.update(s,dt,phase);
    const v=sea?wx.flow(s):0, wind=station?wx.wind(s):null;
    if(sea) {
      const lower=node('Arrow');
      lower.visible=upper.visible=v!==0;
      lower.rotation.y=v>0?0:Math.PI;
      upper.rotation.y=v>0?Math.PI:0;
      lower.scale.x=upper.scale.x=.35+.65*Math.abs(v);
      [s.land,s.sea].forEach((t,i)=>{
        const m=node('Mercury'+i);m.scale.y=(t-10)*.012;m.position.y=.15+m.scale.y/2;
      });
    }
    if(station) {
      const {mm}=wx.rainGauge(s);
      water.scale.y=mm*.25;
      water.position.y=.036+water.scale.y/2;
      water.visible=mm>0;
      const gauge=node('Rain').position;
      showers.forEach((drop,i)=>{
        // Model clock: 12 observation minutes per second. End each
        // trajectory inside the gauge before the last reading is taken.
        const seconds=(wx.timeFor(s,'Rain')-10)/12, offset=i*.37/showers.length;
        const age=seconds-offset, cycle=.39;
        drop.visible=!held && age>=0 && offset+(Math.floor(age/cycle)+1)*cycle<=50/12;
        if(!drop.visible)return;
        const r=.054*Math.sqrt((i+.5)/showers.length);
        fallingBead(drop,gauge.y+.81,gauge.y+.036+water.scale.y,(age%cycle)/cycle,.008);
        const spread=r*(.33+.67*clamp((drop.position.y-gauge.y-.285)/.044,0,1));
        drop.position.x=gauge.x+spread*Math.sin(i*2.4);
        drop.position.z=gauge.z+spread*Math.cos(i*2.4);
      });
    }
    const air=dew||pressure?wx.air(s):null;
    for(let i=0;i<drops.length;i++) {
      const dot=drops[i],angle=i*2.4;
      dot.visible=true;
      if(sea||station) {
        // Advect each tracer from its previous position; no jump at reversal.
        const low=i<18;
        const speed=sea?v*.18:wind.speed*.24;
        dot.userData.f=(dot.userData.f+dt*speed*(1+.09*Math.sin(angle))+1)%1;
        const f=dot.userData.f-.5;
        dot.scale.setScalar(.018);
        if(sea) {
          // Closed paths rise over the warmer basin and descend over the cooler one.
          const theta=2*Math.PI*f;
          dot.material.color.setHex(Math.cos(theta)>0?0xffbc20:0xffffff);
          dot.position.set(.70*Math.sin(theta),.46-.15*Math.cos(theta)+.018*Math.sin(angle),.08+.05*Math.cos(angle));
        } else {
          dot.visible=s.Wind>=0&&low;
          dot.position.set((xs[s.Wind]??0)+.73*f*wind.dx,.57+.035*Math.sin(angle),
            centerZ+.62*f*wind.dz);
        }
      } else if(air.site<0) dot.visible=false;
      else if(dew) {
        const lid=air.site===0, r=Math.sqrt((i+.5)/36);
        dot.visible=s.drops>=.02;
        dot.material.color.setHex(lid?0x499fcc:0xc5f6ff);
        dot.scale.setScalar((lid?.015:.008)*Math.cbrt(s.drops)*(.87+.18*Math.sin(i)));
        dot.scale.y*=lid?.64:1;
        dot.position.set(xs[air.site]+(lid ? 0.168:.24)*Math.cos(angle)*r,
          lid ? 0.379:[0,.46,1.01][air.site]+.08*Math.sin(phase+i),
          -.29+.16*Math.sin(angle)*r);
      } else if(i<24 || (s.Lift===air.site&&s.stroke===0)) {
        dot.visible=false;
      } else {
        // Blue air tracers remain visible in a clear sky.
        dot.material.color.setHex(0x178ace);
        dot.scale.setScalar(.018);
        dot.userData.f=(dot.userData.f+dt*(air.up ? 0.55:-.55)*(s.Lift===air.site?s.stroke??1:1)+1)%1;
        dot.position.set(xs[air.site]+.42+.04*Math.sin(angle),.24+.48*dot.userData.f,-.28);
      }
    }
  }
  function reset(saved) {
    held=null;meterView=null;phase=elapsed=view=0;previous=undefined;
    state=wx.restore(q,saved);
    lastSlot=state.samples[wx.slot(q,state.scene)]?wx.slot(q,state.scene):-1;
    drops.forEach((d,i)=>{d.userData.f=sea?i/36:(i%18)/18;});
    if(station) node('Wind').rotation.y=0;
    bench.showHand(null);bench.setHighlights(highlights,null);
    place();visuals(0);display(true);options.onHint?.(wx.tip(q,state));
  }
  function animate(now) {
    const dt=held?0:Math.min(.12,(now-(previous??now))/1000);
    previous=now;phase+=dt;elapsed+=dt;
    if(dt>0) {
      wx.advance(q,state.scene,dt);
      if(sea&&wx.warmPair(state.scene))state.warming={...state.scene};
      const slot=wx.slot(q,state.scene);
      if(slot>=0&&slot!==lastSlot) {
        state=wx.capture(q,state);display(true);options.onHint?.(wx.tip(q,state));
      }
      lastSlot=slot;
      if(station&&wx.meters.some(id=>state.scene[id]>=0&&wx.timeFor(state.scene,id)===60)
        &&state.scene.Wind<0&&wx.meters.every(id=>state.scene[id]<0||wx.timeFor(state.scene,id)===60))display(true);
      if(elapsed>=.12) {
        display(Math.floor(phase*2)!==Math.floor((phase-elapsed)*2));
        elapsed=0;
      }
    }
    visuals(dt);
    if(held){const p=node(held).position;bench.showHand({x:p.x+.06,y:p.y+.08,z:p.z+.05,pose:'grab'});}
    bench.renderer.render(bench.scene,bench.camera);
  }
  function focus(id,h,dist=.23,polar=1.35,az=.04){
    const p=node(id).getWorldPosition(vec());
    return [az,dist,polar,p.x,p.y+h,p.z];
  }
  function closeView(){
    unbind.cancel();
    const list={
      station:()=>[focus('Thermo',.174,.207),focus('Wind',.316,.267,.85),focus('Rain',.153,.215,1.47)],
      'dew-fog-cloud':()=>[[.16,.272,.69,-.91,.37,-.29],focus('Parcel',.172,.231),focus('Wet',.082,.217,.98)],
      'sea-breeze':()=>[focus('Lamp',.01,.319,1.35,.56),focus('Basin0',.304,.367,1.42),focus('Basin1',.304,.367,1.42)],
      'pressure-map':()=>[focus('Barometer',.161,.205,1.12),focus('Lift',.214,.261,1.3),
        [.065,.59,1.09,xs[state.scene.Barometer]??-.73,.43,-.206]]
    }[q]();
    if(station){meterView=view%list.length;display();}
    const [azimuth,distanceRatio,polar,x,y,z]=list[view++%list.length];
    bench.cameraRig.setView({azimuth,distanceRatio,polar,targetWorld:{x,y,z}});
  }
  reset(options.initialValue);
  function moving(){
    const s=state.scene;
    if(held)return true;
    if(station)return s.Wind>=0||wx.meters.some(id=>s[id]>=0&&wx.timeFor(s,id)<60);
    if(sea)return s.on||s.land!==22||s.sea!==22;
    const air=wx.air(s);
    return air.site>=0&&(pressure||s.age<10||s.drops!==air.amount||s.t!==air.target||s.drops>0&&air.site>0);
  }
  return experimentLoop(bench,animate,moving,()=>{previous=undefined;},{
    closeView,
    eyeLevel(){unbind.cancel();meterView=null;display();bench.cameraRig.setView({azimuth:.10,polar:1.45,distanceRatio:.86,targetWorld:{x:0,y:.40,z:0}});},
    resetCamera(){unbind.cancel();view=0;meterView=null;display();bench.cameraRig.reset();},
    resetApparatus(){unbind.cancel();reset();},
    dispose(){unbind();bag.dispose();bench.dispose();},
  });
}

export { mountG5MixSieve3D, mountG5MixMagnet3D, mountG5MixLayers3D,
  mountG5MixSaltSand3D, mountG5MixCleanWater3D } from './g5Mixtures3dRuntime.js';
export const mountG5WxStation3D=(canvas,options)=>mount(canvas,'station',options);
export const mountG5WxDewFogCloud3D=(canvas,options)=>mount(canvas,'dew-fog-cloud',options);
export const mountG5WxSeaBreeze3D=(canvas,options)=>mount(canvas,'sea-breeze',options);
export const mountG5WxPressureMap3D=(canvas,options)=>mount(canvas,'pressure-map',options);
