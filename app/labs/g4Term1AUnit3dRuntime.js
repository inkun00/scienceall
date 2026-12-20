import { exhibitMesh } from './toolModel.js';
import { detail as fluidDetail } from '../physics/fluidQuality.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import { lessons, record, phaseFor, vaporTrial, condensed, collectorTrial, liquidHeight,
  waterBenchY, radial, alignedLid, thermalStage, initialEnthalpy, waterProbe, receiverFits, receiverHeight, lidsOverlap } from '../physics/g4Term1AUnit3d.js';
import { createMatterWorkshop, bindPointerController, drawBoard } from './matterUnit3dRuntime.js';
import { benchStation } from './benchStation.js';
import { dewPoint, condensationStep as wetFilm } from '../physics/magnet-water-geology.js';
import { coverPoint, balanceReading, sampleObservation } from '../physics/g4Term1AUnit3d.js';
import { finishWaterTools } from './g4WaterTools.js';

const dt=1/120, zero={x:0,y:0,z:0}, clamp=THREE.MathUtils.clamp;
const lids=['Flat','Slope','Hole'];
const driveQuests=['freezing-measurement','vapor-route','collector-design'];
const dynamic=RAPIER.RigidBodyType.Dynamic, fixed=RAPIER.RigidBodyType.Fixed;
const valid=(x,min,max,defaultValue)=>Number.isFinite(x)?clamp(x,min,max):defaultValue;

async function mount(canvas,quest,options={}) {
  await initializePhysics();
  const model=(await new GLTFLoader().loadAsync('/models/g4-water-'+quest+'.glb')).scene;
  const bench=await createMatterWorkshop(canvas,new THREE.Box3(new THREE.Vector3(-1.51,0,-1.27),
    new THREE.Vector3(1.51,1.18,.82)),{direction:new THREE.Vector3(.17,6.4,7.2),padding:1.015,station:true,boardY:.965,minZoom:.065,maxPolar:1.565,minAzimuth:-Math.PI,maxAzimuth:Math.PI});
  bench.scene.add(model);
  const node=id=>model.getObjectByName(id);
  const pos=id=>node(id).position;
  const {box,ring}=finishWaterTools(model,node,quest,bench.ownedTex);
  const kettleSkin=quest==='water-forms' && await exhibitMesh(bench,'steel-kettle');
  const mouth=kettleSkin ? new THREE.Vector3(.187,.207,-.013) : new THREE.Vector3(.195,.295,0);
  if(kettleSkin)node('Kettle').clear().add(kettleSkin);
  if(node('Probe')){
    const meter=await exhibitMesh(bench,'humidity-meter');
    if(meter){
      const probe=node('Probe');
      const screen=probe.children.find(c=>c.geometry?.isPlaneGeometry || c.geometry?.type==='PlaneGeometry');
      probe.clear().add(meter);
      if(screen){
        screen.position.set(0,.038,-.055);
        screen.scale.set(.78,.61,1);
        probe.add(screen);
      }
    }
  }
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  world.timestep=dt;
  const items=new Map(), targets=[], highlights={};
  const board=bench.createWallBoard(0,.965,-1.19,2.44,.54);
  const [title,guide,labels]=lessons[quest];
  const classify=quest==='water-forms',freeze=quest==='freezing-measurement',
    vapor=quest==='vapor-route',dew=quest==='condensation-trail',collect=quest==='collector-design';
  let state, held, falling, ticks=0, frame, apparatus;
  const hint=text=>options.onHint?.(text);
  let reading='';
  const live=text=>{if(reading!==text){reading=text;options.onLiveReading?.(text);}};
  const dial=dew?'Humidity':collect?'AngleDial':null;
  const follow=(id,y=0,x=0,z=0)=>()=>new THREE.Vector3(x,y,z).applyQuaternion(node(id).quaternion).add(pos(id));
  const views={
    'water-forms':[['주전자 주둥이',follow('Kettle',mouth.y,mouth.x,mouth.z),.152,1.12,.62],
      ['얼음 속 기포',follow('Ice'),.132,1.1,.4],['수면',follow('Beaker',.16),.158,1.31,-.24]],
    'freezing-measurement':[['눈금 · 한 칸 2 mL',follow('Sample',.323),.175,1.553,()=>node('Sample').rotation.y],
      ['기준 100 mL',follow('Reference',.32),.175,1.553],['금속 저울판',[0,.25,-.06],.32,1.06,.77]],
    'vapor-route':[['비커 속 기포',follow('Beaker',.21),.231,1.22,.54],
      ['천의 물',follow('Cloth'),.246,1.24,-.42],['탐침 끝',follow('Probe',0,0,-.09),.18,.49,.55]],
    'condensation-trail':[['금속 컵 표면',follow('Cold',.229),.247,1.33,.32],
      ['따뜻한 수조',follow('Warm',.14),.292,.89,-.27],['공기 습도',follow('Humidity'),.243,.41]],
    'collector-design':[['받는 컵',follow('Cup',.194),.272,1.335,.81],
      ['기울어진 덮개',follow('Slope'),.349,1.37,.1],['경사 조절',follow('AngleDial'),.224,.46]]
  };
  const station=benchStation(bench,canvas,views[quest]);
  const fingers=new AbortController();
  const vaporKey=()=>apparatus.particles?'수증기 모형 켬':'수증기 모형 끔';
  function turnDial(value) {
    if(!dial)return;
    node(dial+'Index').rotation.y=2.13-4.26*(dew?(value-10)/85:value/20);
    if(collect) {
      const angle=value*Math.PI/180;
      node('TiltPlate').rotation.z=-angle;
      for(const sign of [-1,1]) {
        const foot=node('Foot'+sign);
        const height=Math.max(.002,.11-.018/Math.cos(angle)-sign*.259*Math.tan(angle));
        foot.scale.y=height/.11;
        foot.position.y=height/2-.11;
      }
    }
  }
  const plaque=(text,x,y,z,w=.52)=>bench.createPlaque(text,'#285260',x,y,z,w,.115,-.78);
  function pick(id){bench.preparePart(node(id),id,targets,highlights);}
  function tool(id,radius,bottom,top,lift) {
    const mesh=node(id);
    const body=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().lockRotations().setCcdEnabled(true));
    const half=(top+bottom)/2;
    const shape=lids.includes(id)?RAPIER.ColliderDesc.cuboid(.317,half,.16):
      RAPIER.ColliderDesc.cylinder(half,radius);
    world.createCollider(shape.setTranslation(0,half-bottom,0).setMass(id==='Sample'?.100:.08)
      .setCollisionGroups(0x00020001),body);
    items.set(id,{id,mesh,body,radius,bottom,top,lift,home:mesh.position.clone(),site:null});
    pick(id);
  }
  // Each upright tool has a stable base. Only the supporting surface in the drop
  // column interacts with the falling rigid body, so sub-mm trims cannot snag it.
  const support=world.createCollider(RAPIER.ColliderDesc.cuboid(.38,.018,.31).setCollisionGroups(0x00010002));
  const shadow=ring(model,0,.085,0,.15,.008,'#67dbc4');
  shadow.visible=false;
  let knob, tare, driveX, driveY, driveZ, display, volume, probeDisplay;
  const sides=fluidDetail(7,12,20),rings=fluidDetail(5,9,14);
  const particles=n=>Array.from({length:n},()=>{
    const p=new THREE.Mesh(new THREE.SphereGeometry(1,sides,rings),new THREE.MeshPhysicalMaterial({
      color:'#80dbff',roughness:.09,clearcoat:.9,opacity:.8,transparent:true,depthWrite:false}));
    if(dew||collect){
      p.material.color.set('#9de0f2');
      p.material.opacity=.68;p.material.roughness=.035;
      const shine=new THREE.Mesh(new THREE.SphereGeometry(.185,7,5),new THREE.MeshBasicMaterial({color:'#ffffff'}));
      shine.position.set(-.34,.57,.652);p.add(shine);
    }
    p.scale.setScalar(.016);p.visible=false;model.add(p);return p;
  });
  const cloud=particles(dew?fluidDetail(14,32,44):17), surface=particles(12), bubbles=particles(12);
  const contact=collect?ring(model,0,0,0,.05,.0025,'#b1eeff'):null;
  let wave=0;
  const fallingDrops=collect?particles(8).map(mesh=>{
    const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setEnabled(false));
    world.createCollider(RAPIER.ColliderDesc.ball(.009).setCollisionGroups(0),body);
    return {body,mesh};
  }):[];
  function plume(list,p,start,visible) {
    list.forEach((m,i)=>{
      const t=(ticks*dt*.69+i/list.length)%1;
      m.visible=visible&&apparatus.particles&&(!vapor||list!==cloud||apparatus.sample.bubbling||i%4===0);
      m.scale.setScalar(.006+t*.009);
      m.position.set(p.x+Math.sin(i*2.4+t*4)*(.023+t*.058),p.y+start+t*.32,p.z+Math.cos(i*2.4+t*3)*.05);
    });
  }
  if(classify) {
    tool('Ice',.115,.095,.095,.245);
    tool('Beaker',.13,0,.26,.15);
    tool('Kettle',.169,0,.40,.15);
    for(const [i,id] of Object.values(phaseFor).entries()) {
      const p=pos(id);
      plaque(['고체','액체','기체'][i],p.x,.169,p.z-.235);
    }
  }
  if(freeze) {
    tool('Sample',.145,0,.51,.27);
    plaque('기준 100 mL',-.79,.15,.35);
    display=plaque('  + 5.0 g',0,.183,.178,.38);
    volume=plaque('100 mL',.76,.6,.15,.36);
    tare=box(model,.237,.19,.15,.082,.054,.103,'#f0cf41',.18);
    tare.name='Tare';pick('Tare');
    plaque('영점',.292,.132,.31,.23);
  }
  if(vapor) {
    pos('Beaker').set(.01,waterBenchY,-.24);
    tool('Beaker',.17,0,.35,.25);
    plaque('열판',-.72,.15,.128,.38);
    plaque('젖은 천',.72,.14,.055,.47);
  }
  if(vapor || dew) {
    tool('Probe',.142,.046,.055,vapor?.615:.235);
    probeDisplay=plaque('탐지기',0,.148,.668,.5);
    bench.addGrabHitbox(node('Probe'),.177,.13,.235,'Probe',targets);
  }
  if(dew) {
    tool('Cubes',.146,.055,.101,.602);
    plaque('금속 컵',-.69,.147,.15);
    plaque('따뜻한 수조',.7,.147,.15,.56);
    plaque('얼음',.91,.136,.612,.31);
  }
  if(collect) {
    tool('Cup',.134,0,.24,.15);
    for(const [i,id] of lids.entries()){
      tool(id,.327,id==='Slope'?.11:.018,id==='Slope'?.12:.064,id==='Slope'?.718:.626);
      plaque(labels[id],pos(id).x,.13,.659,.576);
    }
    display=plaque('0.00 mL',.387,.16,.045,.43);
    plaque('받는 컵',1,.13,.057,.42);
  }
  if(driveQuests.includes(quest)) {
    [driveX,driveY,driveZ]=freeze?[.81,.145,.474]:vapor?[-.79,.145,.395]:[-.99,.145,-.24];
    box(model,driveX,.104,driveZ,.66,.052,.17,'#e3e8e6',.18);
    box(model,driveX,.132,driveZ,.53,.013,.04,'#213642');
    knob=node('Switch')??box(model,driveX,driveY,driveZ,.125,.076,.126);
    knob.name='Switch';
    knob.material=new THREE.MeshStandardMaterial({color:'#fb852f',roughness:.33});
    pick('Switch');
    plaque(freeze?'냉동  ·  해동':vapor?'꺼짐  ·  가열':'정지  ·  시작',driveX,.128,driveZ+.166,.56);
  }
  if(dial)pick(dial);
  const at=(id,site)=>items.get(id)?.site===site;
  const inHand=id=>held?.id===id || falling?.item.id===id;
  const assembled=()=>lids.find(id=>at(id,'rack'));
  const freeTrial=()=>({elapsed:0,captured:0,phase:{},running:false});
  function resetTrial(power=false){
    apparatus.trial=freeTrial();
    wave=0;
    contact.visible=false;
    apparatus.drive=power?1:0;
    apparatus.trial.running=!!(power && assembled() && at('Cup','receiver'));
    for(const drop of fallingDrops){drop.body.setEnabled(false);drop.mesh.visible=false;}
  }
  function publish() {
    const keys=Object.keys(state.entries);
    const last=apparatus.history.findLast(id=>keys.includes(id))??keys.at(-1);
    const lines=[last?labels[last]+' · '+state.entries[last]:'도구를 잡고 옮겨 보세요.',
      '관찰 기록 '+keys.length+' / '+Object.keys(labels).length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    const poses={};
    for(const {id,mesh,site} of items.values()){
      const {x,y,z}=mesh.position;
      poses[id]={x,y,z,angle:mesh.rotation.y,site};
    }
    if(held||falling) return;
    options.onChange?.({...state,waterSetup:{...apparatus,poses,trial:{...apparatus.trial}}});
  }
  function mark(key,value) {
    if(state.entries[key]===value && (!collect||apparatus.history.at(-1)===key))return;
    apparatus.history=[...apparatus.history.filter(id=>id!==key),key];
    state=record(quest,{entries:{...state.entries,[key]:value}});
    publish();
    hint(labels[key]+' 기록 · '+value);
  }
  function move(item,p,angle) {
    item.mesh.position.copy(p);
    item.mesh.rotation.y=angle;
    item.body.setTranslation(p,true);
    item.body.setRotation(item.mesh.quaternion,true);
    item.body.setLinvel(zero,true);
  }
  function switchValue(value) {
    if(knob)knob.position.set(driveX+(freeze?value:2*value-1)*.226,driveY+.02,driveZ);
    if(tare)tare.position.y=apparatus.offset!==5?.18:.20;
  }
  function reset(saved) {
    held=null;falling=null;shadow.visible=false;bench.showHand(null);
    state=record(quest,saved);
    probeDisplay?.update('탐지기','#285260');
    ticks=0;
    const s=saved?.waterSetup;
    apparatus={history:Array.isArray(s?.history)?s.history.filter(k=>Object.hasOwn(labels,k)):[],tared:!!s?.tared,trace:Array.isArray(s?.trace)?s.trace.slice(-160):[],energy:valid(s?.energy,-12.6,initialEnthalpy,initialEnthalpy),
      offset:[-100,0,5].includes(s?.offset)?s.offset:(s?.tared?0:5), liquidSeen:!!s?.liquidSeen,
      humidity:valid(s?.humidity,10,95,70),angle:valid(s?.angle,0,20,20),particles:s?.particles!==false,
      film:valid(s?.film,0,.055,0),wetAge:valid(s?.wetAge,0,7200,0),
      drive:valid(s?.drive,freeze?-1:0,1,0),bathAge:valid(s?.bathAge,0,3600,0),
      sample:s?.sample??{wet:20,beaker:100,temperature:32},trial:freeTrial()};
    apparatus.tared=apparatus.offset===0;
    turnDial(dew?apparatus.humidity:apparatus.angle);
    station.dirty();
    for(const item of items.values()){
      const p=s?.poses?.[item.id];
      const validPose=p && [p.x,p.y,p.z,p.angle].every(Number.isFinite) &&
        Math.abs(p.x)<=1.49 && Math.abs(p.z)<=.75 && p.y>=.07 && p.y<=1;
      item.site=validPose?p.site:null;
      item.body.setBodyType(fixed,true);
      move(item,validPose?p:item.home,validPose?p.angle:0);
    }
    if(collect) {
      // Power armed before assembly is persistent. An interrupted wet run
      // needs fresh water rather than an unearned result on next entry.
      resetTrial(apparatus.drive===1&&!s?.trial?.running&&(!assembled()||!at('Cup','receiver')));
      if(assembled() && at('Cup','receiver') && s?.trial?.elapsed>=6 && !s.trial.running)
        apparatus.trial={...s.trial};

    }
    if(classify){
      const entries={};
      for(const [id,site] of Object.entries(phaseFor)){
        if(!s && state.entries[id]){
          const item=items.get(id);
          item.site=site;
          move(item,{x:pos(site).x,y:.109+item.bottom,z:pos(site).z},0);
        }
        if(at(id,site))entries[id]='받침에 놓음';
      }
      state=record(quest,{entries});
    }
    switchValue(apparatus.drive);
    if(s||state.ready) {
      hint(resumeHint(s));
      if(freeze)options.onTrace?.(apparatus.trace);
    }
    live(classify?vaporKey()+(state.ready?' · 세 표본을 분류했어요.':' · 고체, 액체, 기체를 찾아요.'):'높이는 잡은 채 Q·E로 바꿀 수 있어요.');
    publish();
  }

  function resumeHint(saved) {
    const {entries,ready}=state;
    const {tared,energy,drive,humidity}=apparatus;
    if(collect&&saved?.trial?.running)return '중단된 시험은 주황 손잡이를 오른쪽으로 밀어 다시 시작해요.';
    if(ready)return '관찰 완료 · '+({
      'water-forms':'얼음, 비커 속 물, 주전자에서 나온 수증기를 비교해요.',
      'freezing-measurement':'얼기 전후 무게와 부피 중 어느 값이 달라졌나요?',
      'vapor-route':'기포가 보이는 곳과 보이지 않는 곳에서 물이 어떻게 이동했나요?',
      'condensation-trail':'컵과 수조의 바깥을 비교해 물방울이 어디서 왔는지 설명해요.',
      'collector-design':'세 뚜껑의 수집량을 비교해 어떤 모양이 유리했는지 설명해요.'
    })[quest];
    if(freeze){
      if(!tared)return apparatus.offset===-100?'실린더를 내리고 빈 저울에서 영점을 다시 맞춰요.':guide;
      if(!at('Sample','scale'))return '영점을 맞췄어요. 오른쪽 실린더를 저울판에 올려요.';
      if(entries.thaw&&!entries.water)return '녹인 뒤의 값을 기록했어요. 물 실린더를 내렸다가 다시 올려 별도로 재요.';
      if(entries.ice&&!entries.thaw||energy<=0)return '얼음을 관찰했어요. 주황 손잡이를 오른쪽으로 밀어 녹여요.';
      return drive<0?'냉동 중이에요. 온도와 눈금을 비교해요.':'손잡이를 왼쪽으로 밀어 물을 얼려요.';
    }
    if(collect){
      if(drive&&!assembled())return '전원이 켜졌어요. 수집할 뚜껑을 받침에 놓아요.';
      if(drive&&!at('Cup','receiver'))return '전원이 켜졌어요. 받는 컵을 금색 고리에 놓아요.';
      if(assembled()&&at('Cup','receiver')&&!entries[assembled()])return '조립했어요. 주황 손잡이를 오른쪽으로 밀어 시험해요.';
    }
    if(vapor&&!entries.boil){
      if(drive&&!at('Beaker','heater'))return '열판이 켜졌어요. 비커를 올리면 물이 데워져요.';
      if(at('Beaker','heater'))return drive?'기포가 보이면 탐침을 비커 위에 대요.':'주황 손잡이로 열판을 켜요.';
    }
    if(dew&&!entries.cold&&dewPoint(24,humidity)<=4)return '공기가 건조해요. 빨간 다이얼로 습도를 높여 보세요.';
    if(!Object.keys(entries).length)return guide;
    const remaining=Object.keys(labels).filter(id=>!entries[id]).map(id=>labels[id]);
    return '남은 관찰 · '+remaining.join(', ')+(collect?' · 뚜껑을 바꿔 비교해요.':'');
  }
  function landing(item,p,yaw) {
    const {id,radius,bottom}=item;
    let site=null,level=waterBenchY,blocked=false;
    const foot=p.y-bottom;
    if(classify) {
      for(const code of Object.values(phaseFor)){
        const dx=Math.abs(p.x-pos(code).x), dz=Math.abs(p.z-pos(code).z);
        if(dx<.31+radius && dz<.225+radius)level=.109;
        if(dx<=.335-radius && dz<=.256-radius)site=code;
      }
    } else if(freeze) {
      const d=radial(p,pos('Scale'));
      if(d<.124){site='scale';level=.2115;}
      else if(d<.438 || (Math.abs(p.x)<.41 && p.z<.38))blocked=true;
      if(radial(p,pos('Reference'))<.286)blocked=true;
    } else if(vapor && id==='Beaker'){
      const d=radial(p,pos('Heater'));
      if(d<.115){site='heater';level=.198;}
      else if(d<.435 || radial(p,pos('Cloth'))<.42)blocked=true;
    } else if(dew && id==='Cubes'){
      const d=radial(p,pos('Cold'));
      if(d<.075){site='ice';level=.313;}
      else if(d<.348 || radial(p,pos('Warm'))<.415)blocked=true;
    } else if(collect) {
      if(id==='Cup'){
        if(receiverFits(p))site='receiver';
        if(radial(p,pos('Dish'))<.431 || (p.z<-.315 && Math.abs(p.x)<.43))blocked=true;
        if(site!=='receiver' && assembled() && p.z<.10 && Math.abs(p.x)<.49)blocked=true;
      } else if(alignedLid(p,yaw)||alignedLid(p,yaw+Math.PI)){
        site='rack';level=.54;
        if(assembled() && assembled()!==id)blocked=true;
      } else if(Math.abs(p.x)<.83 && p.z<.21)blocked=true;
    }
    for(const other of items.values()) {
      if(other===item || id==='Probe')continue;
      if(site==='receiver' && other.site==='rack')continue;
      if(site==='rack' && other.id==='Cup' && other.site==='receiver')continue;
      if(lids.includes(id)&&lids.includes(other.id)){
        if(lidsOverlap(p,yaw,other.mesh.position,other.mesh.rotation.y))blocked=true;
      }else if(radial(p,other.mesh.position)<radius+other.radius-.015)blocked=true;
    }
    if(knob && radial(p,knob.position)<radius+.11)blocked=true;
    if(dial && Math.abs(p.x-pos(dial).x)<radius+.196&&Math.abs(p.z-pos(dial).z)<radius+.13)blocked=true;
    const ready=foot>=(site==='ice'?.51:level-.004);
    // Above an installed lid the cup cannot drop through its solid surface.
    if(id==='Cup'&&assembled()&&site==='receiver'&&p.y>.54-item.top)blocked=true;
    return {site,level,blocked,ready,valid:ready&&!blocked};
  }
  function probeTarget() {
    return waterProbe(quest,pos('Probe'),node('Probe').rotation.y,vapor?{
      beaker:pos('Beaker'),cloth:pos('Cloth'),boiling:at('Beaker','heater') &&
        apparatus.drive>0 && apparatus.sample.bubbling,wet:apparatus.sample.wet>0
    }:{cold:pos('Cold'),warm:pos('Warm'),beads:at('Cubes','ice') && apparatus.bathAge>1.9 && apparatus.film>.0004 && condensed(4+20*Math.exp(-apparatus.bathAge/.47),1,apparatus.humidity)>0 && cloud.some(m=>m.visible)});
  }
  function moveHeld(){
    if(!held?.item)return;
    const {item,target,yaw}=held;
    const extent=lids.includes(item.id)?Math.abs(Math.cos(yaw))*.17+Math.abs(Math.sin(yaw))*.325:item.radius;
    target.x=clamp(target.x,-1.46+item.radius,1.46-item.radius);
    target.z=clamp(target.z,-.74+extent,.74-extent);
    target.y=clamp(target.y,waterBenchY+item.bottom,1.01);
    const landingNow=landing(item,target,yaw);
    const p=target.clone();
    // A hand can raise a tool clear of an obstacle. It cannot push it through
    // glass, the tray or an installed cover.
    const aboveTool=(base,r,top)=>{
      if(radial(p,base)<r+item.radius-.015)p.y=Math.max(p.y,top+item.bottom+.004);
    };
    if(item.id!=='Probe') {
      p.y=Math.max(p.y,landingNow.level+item.bottom+.003);
      for(const other of items.values()){
        if(lids.includes(item.id)&&lids.includes(other.id)&&
          !lidsOverlap(p,yaw,other.mesh.position,other.mesh.rotation.y))continue;
        if(item.id==='Cup' && other.site==='rack')continue;
        if(item!==other)aboveTool(other.mesh.position,other.radius,other.mesh.position.y+other.top);
      }
      if(dial)aboveTool(pos(dial),.22,.239);
      if(knob)aboveTool(knob.position,.105,.217);
      if(freeze)aboveTool(pos('Reference'),.145,.59);
      if(dew) {
        aboveTool(pos('Cold'),.20,.51);
        aboveTool(pos('Warm'),.27,.32);
      }
      if(collect) {
        aboveTool(pos('Dish'),.30,.20);
        const cover=items.get(assembled());
        if(item.id==='Cup' && cover){
          p.y=receiverHeight(item.mesh.position,p,item,{...cover,position:cover.mesh.position});
        }
        if(item.id!=='Cup' && Math.abs(p.x)<.34+item.radius && p.z<-.08+item.radius)
          p.y=Math.max(p.y,.54+item.bottom+.004);
      }
    }
    if(item.id==='Probe' && dew) {
      // Resolve contact at the sensing tip, not the centre of the handle.
      for(const [id,r,h] of [['Cold',.20,.43],['Warm',.27,.24]]) {
        const c=pos(id);
        if(p.y>c.y+h)continue;
        const dx=p.x-.177*Math.sin(yaw)-c.x, dz=p.z-.177*Math.cos(yaw)-c.z;
        const d=Math.hypot(dx,dz);
        if(d<r+.008 && d>r-.08) {
          p.x+=dx*((r+.008)/d-1);
          p.z+=dz*((r+.008)/d-1);
        }
      }
    }
    move(item,p,yaw);
    const {ready,site,blocked,level,valid}=landing(item,p,yaw);
    shadow.visible=item.id!=='Probe';
    shadow.scale.setScalar(item.radius/.15);
    shadow.position.set(p.x,level+.006,p.z);
    shadow.material.color.set(valid && site?'#51f8ae':'#efb447');
    if(item.id!=='Probe')live(blocked?'다른 도구와 겹쳐요. 빈 곳으로 옮겨요.':
      site && ready?'초록색 고리 · 놓을 수 있어요.':
        site?'Q로 조금 더 들어요.':'빈 곳에 놓거나 받침 가운데에 맞추세요.');
  }
  function adjust(dx,dy) {
    if(!held?.item)return;
    held.yaw-=dx*.014;
    held.target.y-=dy*.004;
    held.moved=true;
    moveHeld();
  }
  function settle() {
    const {item,site,ready}=falling;
    const {id}=item;
    const changedRig=collect&&(id==='Cup'||site==='rack'||item.site==='rack');
    item.body.setBodyType(fixed,true);
    item.site=ready?site:null;
    falling=null;
    if(classify){
      live(vaporKey()+' · 표본을 다시 집어 옮길 수 있어요.');
      const entries={...state.entries};
      delete entries[id];
      state=record(quest,{entries});
      if(at(id,phaseFor[id]))mark(id,'받침에 놓음');
      else hint('표본 속 물의 상태를 생각해 받침 중앙에 낮게 내려놓아요.');
    }
    if(freeze) {
      apparatus.liquidSeen=false;
      hint(!at(id,'scale')?'접시 중앙에 실린더를 낮게 내려놓아요.':
        apparatus.tared?(apparatus.energy<=0||state.entries.ice&&!state.entries.thaw?
          '얼음의 무게와 눈금을 읽고 주황 손잡이를 오른쪽으로 밀어 녹여요.':
          '물의 무게와 눈금을 읽고 주황 손잡이를 왼쪽으로 밀어요.'):
          '실린더를 다시 내려놓고 빈 저울의 노란 영점 단추를 눌러요.');
    }
    if(vapor) {
      hint(at(id,'heater')?(apparatus.drive?'비커의 물이 데워지고 있어요.':'주황 손잡이를 오른쪽 끝으로 밀어 가열해요.'):'열판 가운데에 비커를 놓아요.');
    }
    if(dew) {
      if(!at(id,'ice'))apparatus.bathAge=0;
      hint(at(id,'ice')?'물방울이 맺히면 양쪽 용기 바깥 벽에 탐침 끝을 대요.':'왼쪽 컵 입구 위에서 얼음을 놓아요.');
    }
    if(changedRig) {
      resetTrial(apparatus.drive===1);
      hint(!at('Cup','receiver')?'금색 고리에 받는 컵을 놓아요.':
        !assembled()?'뚜껑을 양쪽 받침에 올려요.':apparatus.trial.running?'수집을 시작했어요.':'주황 손잡이를 오른쪽 끝으로 밀어 6초 동안 물을 모아요.');
    }
    if(collect&&!changedRig)hint(apparatus.trial.running?'뚜껑을 옮겼어요. 설치한 장치의 시험은 계속돼요.':'사용하지 않는 뚜껑을 옮겼어요.');
    switchValue(apparatus.drive);
    publish();
  }
  function drive(value){
    if(freeze){
      apparatus.drive=Math.abs(value)<.12?0:value;
      if(!at('Sample','scale')||!apparatus.tared){
        hint('온도 조절은 받침 위에서 작동해요. 무게를 기록하려면 빈 저울에서 영점을 맞춰요.');
        publish();return;
      }
      hint(!apparatus.drive?'온도 조절을 멈췄어요. 물과 얼음의 비율을 살펴봐요.':value<0?'얼음이 될 때까지 온도와 눈금을 살펴보세요.':'얼음이 녹으면서 눈금이 어떻게 바뀌나요?');
    }
    if(vapor) {
      apparatus.drive=value<.08?0:value;
      if(!at('Beaker','heater')&&apparatus.drive){
        hint('열판 전원이 켜졌어요. 비커를 올리면 물이 데워져요.');publish();return;
      }
      hint(value>0?'기포가 생기면 탐지기의 주황색 끝을 입구 바로 위에 잠시 대요.':'열판의 전원을 껐어요.');
    }
    if(collect) {
      resetTrial(value>.74);
      hint(apparatus.trial.running?'컵과 뚜껑을 그대로 두고 물방울을 관찰해요.':
        apparatus.drive?'전원이 켜졌어요. 받는 컵과 뚜껑이 제자리에 오면 수집을 시작해요.':'주황 손잡이를 오른쪽 끝까지 밀면 새 물로 시험해요.');
    }
    publish();
  }
  function release(cancelled) {
    if(!held)return;
    const {id,item,start,angle,candidate,dwell,moved,value}=held;
    held=null;shadow.visible=false;bench.showHand(null);
    if(cancelled || (!moved && id!=='Tare')){
      if(item)move(item,start,angle);
      if(id===dial)turnDial(dew?apparatus.humidity:apparatus.angle);
      switchValue(apparatus.drive);
      if(id==='Probe')probeDisplay.update('탐지기','#285260');
      if(cancelled){hint('잡기 전 상태로 돌아왔어요.');live((classify?vaporKey()+' · ':'')+'조작 취소');}
      station.dirty();
      return;
    }
    if(id===dial) {
      if(dew){
        apparatus.humidity=value;
        hint(dewPoint(24,value)<=4?'공기가 건조해요. 습도를 더 높여 보세요.':'두 컵 바깥쪽을 살펴봐요.');
      }else{
        const changed=apparatus.angle!==value;
        apparatus.angle=value;
        if(changed&&assembled()==='Slope')resetTrial(apparatus.drive===1);
        hint('경사 '+value+'° · '+(value<13?'물방울이 머물러요. 더 기울여 보세요.':'덮개의 낮은 쪽 아래에 컵을 두고 시험해요.'));
      }
      switchValue(apparatus.drive);publish();return;
    }
    if(id==='Switch'){
      drive(value);
      switchValue(apparatus.drive);
      return;
    }
    if(id==='Tare'){
      if(moved){switchValue(apparatus.drive);return;}
      const loaded=at('Sample','scale');
      apparatus.offset=loaded?-100:0;apparatus.tared=!loaded;
      hint(loaded?'물까지 뺀 영점이에요. 실린더를 내리고 빈 저울에서 영점을 다시 맞춰요.':'0.0 g · 실린더를 저울 위에 올려요.');
      switchValue(apparatus.drive);publish();return;
    }
    if(id==='Probe'){
      probeDisplay.update('탐지기','#285260');
      const measured=candidate && candidate===probeTarget() && dwell>=.30;
      // The sensor is hand held. Releasing it returns it to the protective cradle.
      move(item,item.home,0);
      if(measured)mark(candidate,({
        cold:(4+20*Math.exp(-apparatus.bathAge/.47)).toFixed(1)+' °C · 습도 '+apparatus.humidity+'% · 물방울',warm:'32 °C · 바깥이 마름',
        boil:'100 °C · 기포와 수증기',dry:'32 °C · 표면에서 증발'
      })[candidate]);
      else hint(dew&&dewPoint(24,apparatus.humidity)<=4?'습도를 높여 컵에 물방울이 맺히는지 살펴봐요.':'주황색 끝을 맞추고 감지 표시가 뜨면 손을 떼요.');
      return;
    }
    const p=item.mesh.position;
    const {site,blocked,level,ready,valid}=landing(item,p,item.mesh.rotation.y);
    if(blocked || (site&&!valid)){
      move(item,start,angle);
      hint(blocked?'다른 도구를 먼저 치우거나 빈 자리에 놓아요.':
        !ready?'높이가 맞지 않아요. 초록색 고리가 보일 때 놓아요.':'먼저 금색 고리에 컵을 놓아요.');
      return;
    }
    support.setTranslation({x:p.x,y:level-.018,z:p.z});
    falling={item,site,ready,level,elapsed:0,backup:{start,angle}};
    item.body.setBodyType(dynamic,true);
  }
  const plane=new THREE.Plane(new THREE.Vector3(0,1,0)), point=new THREE.Vector3();
  const unbind=bindPointerController(canvas,bench.cameraRig,targets,{
    checkpoint:()=>()=>release(true),
    onHandMode:options.onHandMode,onHover:id=>{bench.setHighlights(highlights,id);station.dirty();},
    onItemDown(hit,ray) {
      if(falling)return;
      const id=hit.part, item=items.get(id);
      const start=pos(id).clone();
      plane.constant=-hit.point.y;
      if(!ray.ray.intersectPlane(plane,point))return;
      held={id,item,start,angle:node(id).rotation.y,yaw:node(id).rotation.y,
        target:start.clone(),offset:start.clone().sub(point),moved:false,dwell:0,value:apparatus.drive};
      if(item) {
        held.target.y=item.lift;
        moveHeld();
      } else if(id==='Tare')tare.position.y=.177;
      else if(id===dial)held.initial=held.value=dew?apparatus.humidity:apparatus.angle;
    },
    onItemMove(ray,event,dx) {
      if(!held || !ray.ray.intersectPlane(plane,point))return;
      if(event.shiftKey && held.item){adjust(dx,0);return;}
      const {target,start,offset,id}=held;
      target.x=point.x+offset.x;target.z=point.z+offset.z;
      if(radial(target,start)>.012)held.moved=true;
      if(id==='Switch'){
        const v=clamp((target.x-driveX)/.226,-1,1);
        held.value=freeze?v:(v+1)/2;
        switchValue(held.value);
      } else if(id===dial){
        held.value=Math.round(clamp(held.initial+(target.x-start.x)*(dew?140:40),dew?10:0,dew?95:20));
        turnDial(held.value);
        live(dew?'습도 '+held.value+'%':'경사 '+held.value+'° · 놓으면 적용해요.');
      } else moveHeld();
    },
    onItemWheel(delta,event){
      if(event.shiftKey)adjust(0,Math.sign(delta)*10);
      else adjust(Math.sign(delta)*9,0);
      return true;
    },
    onItemAdjust:adjust,
    onItemUp:release
  });
  function key(event){
    if(!held || event.altKey || event.ctrlKey || event.metaKey)return;
    if(['KeyQ','KeyE'].includes(event.code)){
      event.preventDefault();adjust(0,event.code==='KeyQ'?-10:10);
    }
  }
  canvas.addEventListener('keydown',key);

  function readProbe(){
    if(held?.id!=='Probe')return;
    const result=probeTarget();
    if(held.candidate!==result){held.dwell=0;held.candidate=result;}
    held.dwell=result?held.dwell+dt:0;
    if(ticks%12===0){
      const text=held.dwell>=.30?'감지 · 손을 떼요':result?'감지 중':'탐지기 대기';
      probeDisplay.update(text,result?'#247556':'#275066');
      live(text+' · 탐침 높이 '+Math.round((pos('Probe').y-waterBenchY)*100)+' cm (모형)');
    }
  }
  function freezeStep(){
    const {tared,drive,energy}=apparatus;
    const onPan=at('Sample','scale') && !inHand('Sample');
    const phase=thermalStage(energy,onPan && !held?drive:0,dt);
    apparatus.energy=phase.energy;
    const fill=node('SampleFill'), p=pos('Sample'),layer=node('IceLayer');
    const mass=items.get('Sample').body.collider(0).mass()*1000;
    fill.visible=phase.water>0;
    fill.scale.y=Math.max(.00001,.0034*phase.water);
    fill.position.y=.01+fill.scale.y/2;
    layer.visible=phase.ice>0;
    layer.scale.y=Math.max(.00001,.0034*phase.ice/.917);
    layer.position.y=.01+.0034*phase.water+layer.scale.y/2;
    pos('WaterLine').y=.01+.0034*phase.mL;
    volume.mesh.position.set(p.x,p.y+.57,p.z+.15);
    if(phase.energy!==energy && (phase.energy===-12.6||phase.energy===initialEnthalpy))publish();
    if(ticks%18!==0)return;
    const reading=balanceReading(onPan,apparatus.offset,mass).toFixed(1)+' g';
    const amount=Math.round(phase.mL)+' mL';
    if(onPan&&tared&&drive&&!held){
      const trace=apparatus.trace, t=Number(phase.temperature.toFixed(1));
      if(trace.at(-1)!==t || (phase.ice>0&&phase.ice<100)){
        apparatus.trace=[...trace.slice(-159),t];
        options.onTrace?.(apparatus.trace);
      }
    }
    volume.update(amount,'#285260');
    display.update(reading,tared?'#16533f':'#905522');
    const mix=phase.ice>0&&phase.water>0;
    if(!held?.item)live('모형 저울 '+reading+' · '+phase.temperature.toFixed(1)+' °C · 얼음 '+phase.ice.toFixed(0)+'% · '+amount+
      (!tared?' · 빈 저울에서 영점':mix?' · 물과 얼음이 함께 있어요':''));
    if(onPan && tared && !held) {
      if(phase.ice===100)apparatus.liquidSeen=false;
      const key=sampleObservation(state.entries,phase.ice,apparatus.liquidSeen);
      if(phase.ice===0)apparatus.liquidSeen=true;
      if(key)mark(key,reading+' · '+amount);
      if(key==='thaw'&&!state.entries.water)
        hint('녹인 뒤의 값을 기록했어요. 물 실린더를 내렸다가 다시 올려 별도로 재요.');
    }
  }
  function vaporStep(){
    const p=pos('Beaker'),fill=node('BeakerFill');
    const power=at('Beaker','heater') && !inHand('Beaker')?440*apparatus.drive:0;
    // Shorten the preheat. After reaching the boiling point slow down to
    // leave time for a comparison. Mass missing from the sources is vapour.
    const s=apparatus.sample=vaporTrial(apparatus.sample,dt*(apparatus.sample.bubbling?2:14),power);
    fill.visible=s.beaker>.01;
    fill.scale.y=.24*s.beaker/100;
    fill.position.y=.01+fill.scale.y/2;
    node('Cloth').material.color.setHSL(.54,.55,.74-.43*s.wet/20);
    plume(cloud,p,.35,s.beaker>0);
    plume(surface,pos('Cloth'),.15,s.wet>0);
    bubbles.forEach((b,i)=>{
      b.visible=s.bubbling;
      const t=(ticks*dt*1.43+i/12)%1;
      b.scale.setScalar(.007+t*.009);
      b.position.set(p.x+.098*Math.sin(i*4),p.y+.01+t*fill.scale.y,p.z+.095*Math.cos(i*4));
    });
    for(let i=1;i<=5;i++)node('Coil'+i).material.emissive.setRGB(1.69*apparatus.drive,.26*apparatus.drive,0);
    if(ticks%24===0 && !held){
      live((apparatus.drive?'열판 켬':'열판 끔')+' · 물에 전달 '+Math.round(power)+' W · '+s.temperature.toFixed(1)+' °C · 비커 '+s.beaker.toFixed(1)+' g · 젖은 천의 물 '+s.wet.toFixed(2)+' g · '+vaporKey());
      if(s.beaker<=0 || s.wet<=0)hint('물이 말랐어요. 처음 자리로 돌아가 새 물로 실험해요.');
    }
    readProbe();
  }
  function condensationStep(){
    const cold=pos('Cold'),active=at('Cubes','ice') && !inHand('Cubes');
    if(active)apparatus.bathAge+=dt;
    const humidity=apparatus.humidity;
    const temp=active?4+20*Math.exp(-apparatus.bathAge/.47):24;
    // Keep deposited water after the source is removed. The same vapour
    // pressure difference drives both deposition and evaporation of the film.
    const result=wetFilm({outside:apparatus.film},{humidity,plate:temp},dt);
    apparatus.film=Math.min(.055,result.outside);
    const wet=apparatus.film>.0004;
    apparatus.wetAge=wet?apparatus.wetAge+dt:0;
    cloud.forEach((m,i)=>{
      const elapsed=apparatus.wetAge-i*2.144/cloud.length;
      const age=elapsed%3.8;
      const water=Math.min(apparatus.film,.011*Math.max(0,age));
      m.visible=wet && elapsed>0 && water>.0004;
      if(!m.visible)return;
      const size=Math.min(.024,Math.cbrt(water)*.093);
      const fall=Math.max(0,age-2.8),stretch=1+Math.min(.28,fall);
      const a=i*2.4,r=.20+size*(.06+Math.min(.94,fall*7));
      const y=cold.y+.12+.276*((i*17)%cloud.length)/cloud.length-4.905*fall**2;
      if(y<waterBenchY+size)m.visible=false;
      m.scale.set(size/Math.sqrt(stretch),size*stretch,size/Math.sqrt(stretch));
      m.position.set(cold.x+r*Math.cos(a),y,cold.z+r*Math.sin(a));
    });
    if(ticks%24===0 && !held)
      live('모형 습도 '+humidity+'% · 왼쪽 '+temp.toFixed(1)+' °C · 오른쪽 32 °C'+
        (result.dew<temp?(wet?' · 마르는 중':' · 맺히지 않음'):' · 물방울이 맺혀요'));
    readProbe();
  }
  function collectorStep(){
    const t=apparatus.trial,lid=assembled(),cup=pos('Cup');
    const fill=node('CupFill'),pool=node('DishFill');
    const paused=held?.id==='Switch'||held?.id===dial||inHand('Cup')||(lid&&inHand(lid));
    const angle=lid==='Slope'?apparatus.angle:0;
    const running=t.running && !paused && lid && at('Cup','receiver');
    plume(cloud,pos('Dish'),.1,!!running);
    if(running && t.elapsed<6) {
      const last=t.phase.path??0;
      t.phase=collectorTrial(t.phase,lid,dt*4,angle);
      t.elapsed=Math.min(6,t.elapsed+dt);
      if(last<.12 && t.phase.path>=.12) {
        const drop=fallingDrops.find(d=>!d.body.isEnabled());
        if(drop){
          const edge=coverPoint(.319,angle);
          const start=node(lid).localToWorld(new THREE.Vector3(edge.x,edge.y,0));
          drop.body.setEnabled(true);
          drop.body.setTranslation(start,true);
          drop.body.setLinvel(zero,true);
          drop.entered=false;
          drop.lastY=start.y;
          drop.mesh.visible=true;drop.mesh.scale.setScalar(.021);
          drop.amount=t.phase.drop;
        }
      }
    }
    for(const drop of fallingDrops){
      const {body,mesh,amount}=drop;
      if(!body.isEnabled())continue;
      mesh.position.copy(body.translation());
      const stretch=1+Math.min(.28,Math.abs(body.linvel().y)*.08);
      const width=.021/Math.sqrt(stretch);
      mesh.scale.set(width,.021*stretch,width);
      const y=mesh.position.y, rim=cup.y+.24;
      const inside=radial(mesh.position,cup)<.116;
      if(drop.lastY>=rim && y<=rim)drop.entered=inside;
      if(!inside)drop.entered=false;
      drop.lastY=y;
      const surface=drop.entered?cup.y+.01+.16*liquidHeight(t.captured,.8):waterBenchY;
      if(y>surface+.009)continue;
      if(drop.entered){
        t.captured+=amount;
        wave=.23;
      }
      mesh.visible=false;body.setEnabled(false);
    }
    pool.scale.y=.075*(t.phase.pool??20)/20;
    pool.position.y=.01+pool.scale.y/2;
    fill.visible=t.captured>0;
    fill.scale.y=.16*liquidHeight(t.captured,.8);
    fill.position.y=.01+fill.scale.y/2;
    wave=Math.max(0,wave-dt);
    contact.visible=wave>0;
    contact.scale.setScalar(1.8-6*wave);
    contact.position.set(cup.x,cup.y+.012+fill.scale.y,cup.z);
    surface.forEach((m,i)=>{
      const sliding=i===0;
      const x=sliding?-.12+Math.min(1,(t.phase.path??0)/.12)*.439:(i%5-2)*.11;
      m.visible=!!lid && !paused && (sliding?t.phase.drop>0 && t.phase.path<.12:t.phase.film>.001*i);
      if(!m.visible)return;
      const point=coverPoint(x,angle);
      m.position.set(point.x,point.y,sliding?0:(i%2-.5)*.171);
      node(lid).localToWorld(m.position);
      m.scale.setScalar(sliding?.022:.012);
    });
    if(ticks%18===0 && !held){
      display.update(t.captured.toFixed(2)+' mL','#285260');
      const tilt=!lid?'경사판 설정 '+apparatus.angle+'°':(lid==='Slope'?'경사 ':lid==='Flat'?'평판 경사 ':'구멍판 경사 ')+angle+'°';
      live((apparatus.drive&&!t.running?'전원 켜짐 · 수집 대기 · ':'')+'모형 수집량 '+t.captured.toFixed(2)+' mL · '+t.elapsed.toFixed(1)+' / 6초 · '+tilt+' · '+vaporKey());
    }
    if(running && t.elapsed>=6 && !fallingDrops.some(d=>d.body.isEnabled())){
      t.running=false;apparatus.drive=0;switchValue(0);
      if(lid!=='Slope' || t.captured>0)mark(lid,t.captured.toFixed(2)+' mL');
      else hint(angle<13?'경사가 작아 물방울이 흘러내리지 않아요. 빨간 다이얼을 오른쪽으로 끌어 다시 시험해요.':
        '물방울이 컵 밖으로 떨어졌어요. 뚜껑의 낮은 끝 아래에 컵을 맞춰요.');
      publish();
    }
  }
  function step(){
    ticks++;
    if(falling||fallingDrops.some(d=>d.body.isEnabled()))world.step();
    if(falling) {
      const {item,level}=falling;
      item.mesh.position.copy(item.body.translation());
      falling.elapsed+=dt;
      if(falling.elapsed>.08 && Math.abs(item.mesh.position.y-item.bottom-level)<.008 &&
        Math.abs(item.body.linvel().y)<.08)settle();
      else if(falling.elapsed>1.3){
        const backup=falling.backup;
        falling=null;
        item.body.setBodyType(fixed,true);
        move(item,backup.start,backup.angle);
        hint('불안정한 위치예요. 다시 놓아 보세요.');
      }
    }
    if(classify){
      const kettle=node('Kettle');
      const spout=kettle.localToWorld(mouth.clone());
      plume(cloud,spout,.008,true);
    }
    if(freeze)freezeStep();
    if(vapor)vaporStep();
    if(dew)condensationStep();
    if(collect)collectorStep();
    if(!held && !falling && ticks%120===0 &&
      ((freeze && apparatus.drive && apparatus.energy>-12.6 && apparatus.energy<initialEnthalpy) ||
       (vapor && (apparatus.drive||ticks%600===0)) || (dew && (apparatus.bathAge>0 && apparatus.bathAge<5||apparatus.film>0&&apparatus.film<.055))
       || (collect && apparatus.trial.running)))publish();
  }
  let previous,acc=0;
  function animate(now) {
    acc+=Math.min(.16,(now-(previous??now))/1000);previous=now;
    while(acc>=dt){step();acc-=dt;}
    if(held){
      const p=pos(held.id);
      bench.showHand({x:p.x+.065,y:p.y+(held.item?.top??0)+.055,z:p.z+.08,pose:'grab',yaw:held.yaw});
    }
    const moving=classify&&apparatus.particles||vapor&&(apparatus.particles||apparatus.sample.bubbling)||
      dew&&apparatus.film>0||collect&&(apparatus.trial.running||wave>0)||freeze&&at('Sample','scale')&&
      apparatus.drive!==0&&apparatus.energy>-12.6&&apparatus.energy<initialEnthalpy;
    station.render(reading,Boolean(held||falling),moving?Math.floor(now/34):0,100);
    frame=requestAnimationFrame(animate);
  }
  const navigation=station.controls(unbind);
  canvas.addEventListener('studio-view',e=>{
    if(e.detail.mode!=='track')navigation.resetCamera();
  },{capture:true,signal:fingers.signal});
  reset(options.initialValue);frame=requestAnimationFrame(animate);
  return {
    ...navigation,
    action(id){
      if(id!=='particles')return;
      unbind.cancel();apparatus.particles=!apparatus.particles;
      station.dirty();live(vaporKey()+' · 실제 수증기는 보이지 않아요.');publish();
    },
    eyeLevel(){navigation.resetCamera();bench.cameraRig.setView({azimuth:.08,polar:1.49,distanceRatio:.85,targetWorld:{x:0,y:.34,z:0}});},
    resetApparatus(){navigation.resetCamera();reset();options.onTrace?.([]);canvas.dispatchEvent(new Event('studio-reset'));hint(guide);},
    dispose(){cancelAnimationFrame(frame);fingers.abort();unbind();station.dispose();canvas.removeEventListener('keydown',key);world.free();bench.dispose([model]);}
  };
}

export { mountG4MagMetalSort3D, mountG4MagPoleInspection3D, mountG4MagCompassBench3D, mountG4MagLatch3D } from './g4Magnets3dRuntime.js';
export const mountG4WaterForms3D = (canvas,options) => mount(canvas,'water-forms',options);
export const mountG4WaterFreezing3D = (canvas,options) => mount(canvas,'freezing-measurement',options);
export const mountG4WaterVapor3D = (canvas,options) => mount(canvas,'vapor-route',options);
export const mountG4WaterCondensation3D = (canvas,options) => mount(canvas,'condensation-trail',options);
export const mountG4WaterCollector3D = (canvas,options) => mount(canvas,'collector-design',options);
