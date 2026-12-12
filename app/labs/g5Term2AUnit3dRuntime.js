import { experimentLoop } from './experimentLoop.js';
import { detail as fluidDetail } from '../physics/fluidQuality.js';
import { fallingBead } from './waterFlow3d.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as wx from '../physics/g5Weather.js';
import { createMatterWorkshop, bindPointerController, drawBoard } from './matterUnit3dRuntime.js';

const {parts,sites,centerZ}=wx;
const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const clamp=THREE.MathUtils.clamp;

async function mount(canvas,q,options={}) {
  const sea=q==='sea-breeze', dew=q==='dew-fog-cloud', station=q==='station', pressure=q==='pressure-map';
  const model=(await new GLTFLoader().loadAsync('/models/g5-wx-'+q+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(vec(-1.55,0,-1.40),vec(1.55,1.35,.88)),
    {direction:vec(.12,5,6.5),padding:1.01,fov:26,minZoom:.35,maxPolar:1.565});
  bench.scene.add(model);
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
  let arrow,water,upper;
  const stands=[],lights=[];
  if(dew || pressure) {
    const wet=tool('Wet',.91);
    block(wet,0x139391,0,.029,0,.21,.056,.17);
    block(wet,0xffbc32,0,.098,0,.21,.095,.17);
    for(let j=0;j<6;j++) shape(wet,new THREE.SphereGeometry(.014,8,6),0xb26914,(j%3-1)*.055,.14,j<3?-.04:.04);
  }
  if(dew) {
    // Replace the decorative ball of permanent droplets with a measuring probe.
    const old=node('Parcel');old.visible=false;old.name='UnusedParcel';
    const meter=tool('Parcel',0);
    block(meter,0xf0f5ed,0,.13,0,.16,.26,.08);
    block(meter,0x174a57,0,.18,.042,.12,.09,.01);
    block(meter,0xe24e33,0,.07,.045,.035,.035,.012);
    const pack=tool('Ice',-.91);
    block(pack,0x36bdfa,0,.09,0,.21,.17,.15);
    for(const x of [-.055,0,.055]) block(pack,0xd4ffff,x,.09,.077,.014,.125,.01);
    shape(model,new THREE.CylinderGeometry(.18,.14,.19,32),0x638d99,-.91,.26,-.29);
    shape(model,new THREE.CylinderGeometry(.19,.19,.024,32),0xc6d3da,-.91,.365,-.29);
  }
  if(pressure) {
    // The source GLB includes fixed clouds above the houses.
    for(const child of model.children) if(child.position.y>.5) child.visible=false;
    const lift=tool('Lift',-.91);
    arrow=new THREE.Group();arrow.position.y=.17;lift.add(arrow);
    block(arrow,0xe65728,0,-.05,0,.075,.18,.075);
    shape(arrow,new THREE.ConeGeometry(.105,.14,12),0xe65728,0,.095,0);
  }
  if(sea) {
    node('Shade').scale.x=1;
    node('Shade').position.set(.96,.11,.51);
    for(const x of xs) {
      const glow=new THREE.PointLight(0xffbc4a,0,.62);
      glow.position.set(x,.52,centerZ);model.add(glow);lights.push(glow);
    }
    block(model,0x556775,0,1.075,centerZ,2,.025,.025);
    upper=node('Arrow').clone();upper.name='Return';upper.position.y=.62;model.add(upper);
  }
  if(station) water=shape(node('Rain'),new THREE.CylinderGeometry(.074,.074,1,24),0x078fde,0,.055,0);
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
  function display(save=false) {
    const lines=wx.reading(q,state.scene);
    const progress=state.entries.filter(Boolean).length+' / '+state.entries.length;
    options.onLiveReading?.(lines.join('\n')+' · 기록 '+progress);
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
        const y=station ? 0.15+((s.raised>>k)&1)*.18:pressure ? 0.19:[.17,.19,.71][i];
        p.set(xs[i]+(k-1)*.25,y,station?-.08:pressure ? 0.01:k===1 ? 0.01:-.14);
      }
      if(station) {
        stands[k].visible=i>=0&&p.y>.2;
        stands[k].position.x=p.x;
      }
    }
    if(pressure) arrow.rotation.z=s.down?Math.PI:0;
    if(dew) node('Ice').children[0].material.color.setHex(s.weak?0xa6dafa:0x36bdfa);
    if(sea) {
      node('Lamp').material.color.setHex(s.on?0xffb217:0xba8681);
      lights.forEach((light,i)=>{light.intensity=.13*wx.light(s,xs[i]);});
    }
    model.updateMatrixWorld(true);
  }
  function move(ray,e) {
    if(!held) return;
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
    if(high && (hit.z<-.58 || hit.y>.6&&hit.z>.18)) {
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
    const inside=e.clientX>=rect.left&&e.clientX<=rect.right&&e.clientY>=rect.top&&e.clientY<=rect.bottom;
    if(inside&&!cancelled) {
      const ray=new THREE.Raycaster();
      ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},bench.camera);
      move(ray,e);
    }
    const ok=wx.drop(q,state.scene,held,hit,!moved,cancelled||!inside);
    if(!cancelled) {
      if(ok) lastSlot=-1;
      options.onHint?.(ok?wx.tip(q,state):wx.names[held]+' 위치를 유지했어요. 표시된 자리 위에 놓아 보세요.');
    }
    held=null;bench.showHand(null);place();display(!cancelled);
  }
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown(pick,ray,e) {
      held=pick.part;start=[e.clientX,e.clientY];moved=false;
      hit.copy(node(held).position);offset.copy(hit).sub(pick.point);
      plane.setFromNormalAndCoplanarPoint(up,pick.point);
    },
    onItemMove:move,onItemUp:release,
  });
  function visuals(dt) {
    const s=state.scene;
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
      node('Wind').rotation.y+=wind.speed*dt*2;
      water.scale.y=wx.rainfall(s)*.25+.001;
      water.position.y=.055+water.scale.y/2;
      water.visible=wx.rainfall(s)>0;
      const gauge=node('Rain').position;
      showers.forEach((drop,i)=>{
        // Model clock: 12 observation minutes per second. End each
        // trajectory inside the gauge before the last reading is taken.
        const seconds=(s.minutes-10)/12, offset=i*.37/showers.length;
        const age=seconds-offset, cycle=.39;
        drop.visible=!held && age>=0 && offset+(Math.floor(age/cycle)+1)*cycle<=50/12;
        if(!drop.visible)return;
        const r=.054*Math.sqrt((i+.5)/showers.length);
        drop.position.x=gauge.x+r*Math.sin(i*2.4);
        drop.position.z=gauge.z+r*Math.cos(i*2.4);
        fallingBead(drop,gauge.y+.81,gauge.y+.055+water.scale.y,(age%cycle)/cycle,.009);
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
        dot.scale.setScalar((lid ? 0.016:.024)*Math.cbrt(s.drops));
        dot.position.set(xs[air.site]+(lid ? 0.168:.24)*Math.cos(angle)*r,
          lid ? 0.38:[0,.46,1.01][air.site]+.08*Math.sin(phase+i),
          -.29+.16*Math.sin(angle)*r);
      } else if(i<24) {
        dot.visible=s.drops>=.005;
        dot.scale.set(.15,.09,.098).multiplyScalar(Math.sqrt(s.drops));
        dot.position.set(xs[air.site]+(i%6-2.5)*.128,.72+.06*Math.cos(i),-.43+.058*Math.floor(i/6));
      } else {
        // Blue air tracers remain visible in a clear sky.
        dot.material.color.setHex(0x178ace);
        dot.scale.setScalar(.018);
        dot.userData.f=(dot.userData.f+dt*(air.up ? 0.55:-.55)+1)%1;
        dot.position.set(xs[air.site]+.42+.04*Math.sin(angle),.24+.48*dot.userData.f,-.28);
      }
    }
  }
  function reset(saved) {
    held=null;phase=elapsed=0;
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
      const slot=wx.slot(q,state.scene);
      if(slot>=0&&slot!==lastSlot) {
        state=wx.capture(q,state);display(true);options.onHint?.(wx.tip(q,state));
      }
      lastSlot=slot;
      if(elapsed>=.12) {
        display(Math.floor(phase*2)!==Math.floor((phase-elapsed)*2));
        elapsed=0;
      }
    }
    visuals(dt);
    if(held){const p=node(held).position;bench.showHand({x:p.x+.06,y:p.y+.08,z:p.z+.05,pose:'grab'});}
    bench.renderer.render(bench.scene,bench.camera);
  }
  reset(options.initialValue);
  return experimentLoop(bench,animate,()=>held || (station ? state.scene.Wind>=0 :
    sea ? state.scene.on || state.scene.land!==22 || state.scene.sea!==22 :
      wx.air(state.scene).site>=0),
    ()=>{previous=undefined;},{
    eyeLevel(){bench.cameraRig.setView({azimuth:.10,polar:1.45,distanceRatio:.86,targetWorld:{x:0,y:.40,z:0}});},
    resetCamera:bench.cameraRig.reset,resetApparatus(){reset();},
    dispose(){unbind();bench.dispose([model]);},
  });
}

export { mountG5MixSieve3D, mountG5MixMagnet3D, mountG5MixLayers3D,
  mountG5MixSaltSand3D, mountG5MixCleanWater3D } from './g5Mixtures3dRuntime.js';
export const mountG5WxStation3D=(canvas,options)=>mount(canvas,'station',options);
export const mountG5WxDewFogCloud3D=(canvas,options)=>mount(canvas,'dew-fog-cloud',options);
export const mountG5WxSeaBreeze3D=(canvas,options)=>mount(canvas,'sea-breeze',options);
export const mountG5WxPressureMap3D=(canvas,options)=>mount(canvas,'pressure-map',options);
