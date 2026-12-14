import { liveInstrument } from './benchTools.js';
import { assembleResourceKit } from './g5ResourceKit.js';
import { bindSafePointerController } from './labPhysicsBench3d.js';
import { experimentLoop, moving } from './experimentLoop.js';
import * as T from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initializePhysics } from '../physics/piston3d.js';
import * as s from '../physics/g5Term2BUnit3d.js';
import { createMatterWorkshop, drawBoard } from './matterUnit3dRuntime.js';

const exhibits={
  'resource-stocks':['res-stocks',['Plug'],['화석연료','태양광']],
  'renewable-site':['res-site',['Solar','Wind'],s.terrains.map(t=>t.name)],
  reuse:['res-reuse',['Timber','Used'],['투입대']],
  'efficient-home':['res-efficient',['LED','Filament'],['왼쪽 소켓','오른쪽 소켓']],
};
const dt=1/120, floor=.079, clamp=T.MathUtils.clamp;
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const places={
  'resource-stocks':[-.76,.76].map(x=>({x,y:.105,z:.01,r:.211})),
  'renewable-site':s.terrains.map(({x,top})=>({x,y:top,z:-.24})),
  reuse:[{x:-.83,y:.444,z:-.24,r:.311}],
  'efficient-home':[-.65,.65].map(x=>({x,y:.226,z:-.24,r:.211})),
};
const radius={Solar:.203,Wind:.187,Plug:.084,LED:.111,Filament:.112,Timber:.192,Used:.192};
const nameOf={Solar:'태양광',Wind:'풍력',Timber:'목재',Used:'재사용',LED:'LED',Filament:'백열전구',Plug:'플러그'};
const roundTurn=n=>clamp(Math.round(n*100)/100,0,s.threadTurns);
const angle=n=>(Math.round(n)%360+360)%360;
const lamps=['LED','Filament'];

async function mount(canvas,q,options={}) {
  const [asset,ids,labels]=exhibits[q],docks=places[q];
  const stocks=q==='resource-stocks',site=q==='renewable-site',reuse=q==='reuse',home=q==='efficient-home';
  const [{scene:model}]=await Promise.all([new GLTFLoader().loadAsync('/models/g5-'+asset+'.glb'),initializePhysics()]);
  const bench=await createMatterWorkshop(canvas,new T.Box3(v(-1.53,0,-1.36),v(1.53,1.39,.86)),{
    direction:v(.31,5,6.35),padding:1,minZoom:.128,maxPolar:1.565,station:true
  });
  bench.scene.add(model);
  const nodes=new Map();
  model.traverse(n=>nodes.set(n.name,n));
  const node=id=>nodes.get(id);
  const tools={},targets=[],highlights={};
  function action(mesh,id) {
    bench.preparePart(mesh,id,targets,highlights);
    mesh.traverse(m=>{
      if(!m.isMesh)return;
      // Unused stock in both hoppers changes visibility with each item.
      const raycast=m.raycast;
      m.raycast=function(ray,hits){
        for(let p=this;p;p=p.parent)if(!p.visible)return;
        raycast.call(this,ray,hits);
      };
    });
  }
  const decorate=await assembleResourceKit(bench,model,node,q,ids,action);
  const board=bench.createWallBoard(0,1.10,-1.30,2.76,.58);
  const [title,guide]=s.lessons[q],readout=liveInstrument(canvas);
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  world.timestep=dt;
  const support=({x,z,top,half})=>world.createCollider(
    RAPIER.ColliderDesc.cuboid(...half).setTranslation(x,top-half[1],z));
  support({x:0,z:0,top:floor,half:[1.49,.031,.75]});
  if(site)s.terrainSeats.forEach(support);
  else for(const d of docks){
    const r=reuse?.203:home?.06:.067;
    support({...d,top:d.y,half:[r,.013,r]});
  }
  ids.forEach(id=>{
    const mesh=node(id),home=mesh.position.clone();
    const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(...home.toArray()).lockRotations().setCcdEnabled(true));
    const foot=s.feet[id]??(reuse?[.173,.013,.14]:id==='Plug'?[.039,.014,.026]:[.022,.008,.022]);
    const desc=RAPIER.ColliderDesc.cuboid(...foot);
    if(!site)desc.setTranslation(0,foot[1],0);
    world.createCollider(desc,body);
    home.y=floor+(site?foot[1]:0);
    tools[id]={id,mesh,body,home,slot:-1,turns:0};
  });
  let trial,saved,drag,previous,view=0,acc=0,carryHeight=.58,message='',lastHint;
  const plane=new T.Plane(),point=v(),up=v(0,1,0);
  const pos=id=>tools[id].mesh.position;
  const slot=id=>tools[id].slot;
  const connected=k=>s.socketContact(slot(lamps[k]),tools[lamps[k]].turns);
  const feed=()=>ids.find(id=>slot(id)>=0);
  const setting=()=>drag?.id==='Dial'?drag.preview:stocks?trial.load:trial.offset;
  const yaw=()=>drag?.id==='Solar'&&drag.twist?angle(drag.preview):trial.yaw;
  function observe(i,value) {
    if(!value || saved.entries[i])return;
    const entries=saved.entries.slice();entries[i]=value;
    saved=s.record(q,{...saved,entries});options.onChange?.(saved);
  }
  function put(tool,p,fall=false){
    const {body,mesh}=tool;
    body.setBodyType(fall?RAPIER.RigidBodyType.Dynamic:RAPIER.RigidBodyType.KinematicPositionBased,true);
    body.setTranslation(p,true);body.setLinvel(v(),true);body.setAngvel(v(),true);
    if(!fall)body.setNextKinematicTranslation(p);
    mesh.position.copy(p);
  }
  function restore(id) {
    const t=tools[id];
    put(t,t.home);
    t.turns=0;t.slot=-1;t.aim=null;t.tick=0;
    t.mesh.rotation.y=0;
  }
  function reset(initial) {
    unbind.cancel();
    saved=s.record(q,initial);
    trial={...s.resourceTrial(),kinds:[],transit:1,auto:true,phase:0,rpm:0,watts:0,steps:0};
    ids.forEach(restore);
    message='';view=0;acc=0;previous=undefined;
    bench.showHand(null);bench.setHighlights(highlights,null);
    bench.cameraRig.reset();options.onChange?.(saved);
  }
  function disconnect(t){
    t.slot=-1;t.turns=0;t.tick=0;
    if(stocks)trial.watts=s.generate(trial,-1,0);
    if(reuse)trial.steps=0;
  }
  function drop(t,aim){
    const {x,y,z,index}=aim;
    disconnect(t);t.aim=aim;
    put(t,v(x,Math.max(y+.014,pos(t.id).y),z),true);
    if(index===-1)message='';
  }
  function settle(t) {
    if(!t.body.isDynamic())return;
    const p=t.body.translation(),goal=t.aim;
    t.mesh.position.copy(p);
    if(!goal || Math.abs(p.y-goal.y)>.005||Math.abs(t.body.linvel().y)>.035)return;
    // A reading requires actual support. Lock the guide only after contact
    // so inserting a plug or changing a thread cannot kick its neighbor.
    t.slot=goal.index;
    put(t,v(goal.x,goal.y,goal.z));
    t.aim=null;
    if(t.slot>=0)message='';
  }
  function press(id){
    message='';
    if(id==='Switch'){
      if(trial.seconds===3600){trial.seconds=0;trial.lampTime=[0,0];}
      trial.power=!trial.power;
    }else if(id==='FeedPower'){
      trial.auto=!trial.auto;
      trial.steps=0;
    }else if(id==='FeedOnce'){
      trial.auto=false;trial.steps=0;
      if(!feed())message='투입대에 통을 먼저 올려요.';
      else if(trial.transit<1)message='상자가 도착하면 한 개 더 투입할 수 있어요.';
      else produce();
    }
  }
  function produce(){
    const t=trial,id=feed();
    if(!id||t.kinds.length===10)return;
    if(!s.boxSupply(t,id)){message='이 통은 비었어요. 통을 꺼내고 다른 통을 올려요.';return;}
    s.feedBox(t,id);t.kinds.push(id);t.transit=0;
    message='';
  }
  function day(){
    trial.night=!trial.night;message='';
    if(site)ids.forEach(id=>tools[id].tick=0);
  }
  function reference(){
    if(trial.night)day();
    if(stocks)trial.watts=s.generate(trial,slot('Plug'),0,20);
    if(site){
      trial.yaw=trial.offset=0;
      for(const id of ids)tools[id].tick=0;
    }
    message='';
  }
  function allowed(id,x,z){
    const r=radius[id],edge=1.452-r;
    if(Math.abs(x)>edge||Math.abs(z)>.714-r)return false;
    const blocked=(a,b,w,h)=>Math.abs(x-a)<w+r&&Math.abs(z-b)<h+r;
    if(reuse && z<.23)return false;
    if(home && z<.29)return false;
    if(stocks&&(z<-.056||blocked(.36,.045,.15,.15)||blocked(-.335,.057,.188,.096)))return false;
    if(site&&(z<.256||blocked(0,.398,.14,.145)||Math.abs(x)>.95-r))return false;
    return ids.every(other=>id===other||Math.hypot(pos(other).x-x,pos(other).z-z)>r+radius[other]);
  }
  function landing(id,p,ray){
    const dockDistance=(d,u)=>d.r?Math.hypot(d.x-u.x,d.z-u.z)/d.r:
      Math.max(Math.abs(d.x-u.x)/.419,Math.abs(d.z-u.z)/.269);
    let index=docks.findIndex(d=>dockDistance(d,p)<=1);
    if(index<0 && ray){
      // Allow a direct pointing gesture at a seat when holding the top
      // of a tall device. Always prefer the position beneath its foot.
      const cursor=v();
      const surface=new T.Plane();
      index=docks.findIndex(d=>ray.ray.intersectPlane(surface.set(up,-d.y),cursor)&&dockDistance(d,cursor)<.87);
    }
    if(index>=0){
      const d=docks[index],wind=id==='Wind';
      const busy=!site&&ids.some(k=>k!==id&&(slot(k)===index||tools[k].aim?.index===index));
      return {index,x:d.x+(site?wind?.203:-.203:0),z:d.z,y:d.y+(site?.014:0),
        label:labels[index],blocked:busy?(home?'이미 전구가 있어요. 빈 소켓을 골라요.':'먼저 올린 통을 들어 내세요.'):''};
    }
    return {index:-1,x:p.x,y:floor+(site?.014:0),z:p.z,label:'분리',
      blocked:allowed(id,p.x,p.z)?'':'앞줄의 빈 곳으로 옮겨 주세요.'};
  }
  function previewMove(){
    if(!drag?.tool || !drag.moved || drag.locked)return;
    const t=drag.tool,p=drag.goal;
    const y=Math.max(drag.aim?.y??floor,drag.height,
      drag.aim?.blocked?reuse?.765:.617:0);
    put(t,v(p.x,y,p.z));
  }
  function screw(tool,turns) {
    const d=docks[tool.slot];
    put(tool,v(d.x,s.socketHeight(turns),d.z));
    tool.mesh.rotation.y=-turns*2*Math.PI;
  }
  function twist(dx) {
    if(!drag || !dx)return;
    const t=drag.tool;
    if(drag.id==='Dial'){
      drag.preview=stocks?clamp(drag.preview+dx/7,5,20):clamp(drag.preview+dx/3,-9,26);
    }else if(drag.id==='Solar'){
      drag.preview+=dx*2;
      drag.twist=true;
    }else if(home&&t&&t.slot>=0&&!drag.moved){
      drag.twist=true;
      drag.preview=clamp(drag.preview+dx/56,0,s.threadTurns);
      screw(t,drag.preview);
    }
  }
  function adjust(dx,dy){
    if(!drag)return;
    if(Math.abs(dx)>Math.abs(dy)){twist(dx);return;}
    if(!drag.tool||drag.locked)return;
    drag.height=clamp(drag.height-dy/150,floor,1.05);
    if(Math.abs(dy)>0){drag.moved=true;drag.aim=landing(drag.id,drag.goal);}
    previewMove();
  }
  function finish(cancelled,event) {
    if(!drag)return;
    const {tool:t,id,aim,start,moved,locked,preview,twist:turned}=drag;
    const tap=event && Math.hypot(event.clientX-start.x,event.clientY-start.y)<8;
    const {origin,dynamic}=drag;
    drag=null;
    bench.showHand(null);bench.setHighlights(highlights,null);
    if(!t){
      if(cancelled)return;
      if(id==='Dial'){
        if(stocks)trial.watts=s.generate(trial,slot('Plug'),0,Math.round(preview));
        else {trial.offset=Math.round(preview);tools.Wind.tick=0;}
      }else if(!moved && tap)press(id);
      return;
    }
    function restorePose(){
      put(t,origin,dynamic);
      t.mesh.rotation.y=home?-t.turns*2*Math.PI:0;
    }
    if(cancelled){restorePose();return;}
    if(home && t.slot>=0 && (turned || (!moved && tap))){
      t.turns=turned?roundTurn(preview):Math.min(s.threadTurns,t.turns+.5);
      screw(t,t.turns);
      return;
    }
    if(locked){
      restorePose();message='소켓에 고정됐어요. 왼쪽으로 다 풀면 빼낼 수 있어요.';return;
    }
    if(moved && aim?.blocked){
      restorePose();message=aim.blocked;return;
    }
    if(id==='Solar' && turned){trial.yaw=angle(preview);t.tick=0;}
    if(!moved || !aim || (t.slot>=0 && aim.index===t.slot)){
      restorePose();return;
    }
    drop(t,aim);
  }
  const unbind=bindSafePointerController(canvas,bench.cameraRig,targets,{
    rollback:true,onItemAdjust:adjust,
    onHandMode:options.onHandMode,onHover:id=>bench.setHighlights(highlights,id),
    onItemDown({part:id,point:hit},_ray,e){
      message='';
      const t=tools[id],p=t?.mesh.position;
      plane.setFromNormalAndCoplanarPoint(up,hit);
      drag={tool:t,id,origin:p?.clone(),dynamic:t?.body.isDynamic(),goal:p?.clone(),height:carryHeight,
        locked:home&&t?.turns>0,offset:p?.clone().sub(hit),start:{x:e.clientX,y:e.clientY},
        preview:id==='Dial'?setting():id==='Solar'?trial.yaw:t?.turns};
      if(t)put(t,p);
      bench.setHighlights(highlights,id);
    },
    onItemMove(ray,e,dx,dy){
      if(!drag)return;
      const distance=Math.hypot(e.clientX-drag.start.x,e.clientY-drag.start.y);
      if(drag.id==='Dial'){twist(dx);return;}
      if(!drag.tool){drag.moved||=distance>=8;return;}
      if(e.altKey||e.shiftKey){
        adjust(e.shiftKey?dx:0,e.altKey?dy:0);
        return;
      }
      if(home&&drag.tool.slot>=0&&!drag.moved && (drag.twist ||
          (distance>=4 && Math.abs(e.clientX-drag.start.x)>1.5*Math.abs(e.clientY-drag.start.y)))){
        twist(dx);return;
      }
      if(distance<3 && !drag.moved)return;
      drag.moved=true;
      if(drag.locked||!ray.ray.intersectPlane(plane,point))return;
      point.add(drag.offset);
      drag.aim=landing(drag.id,point,ray);
      drag.goal.x=clamp(point.x,-1.415,1.415);
      drag.goal.z=clamp(point.z,-.675,.675);
      previewMove();
    },
    onTilt(direction,event){
      const sign=event.type==='wheel'?-direction:direction;
      if(drag?.id==='Dial')twist(sign*(stocks?7:3));
      else if(event.type!=='wheel'&&event.shiftKey)twist(sign*(site?7.5:28));
      else adjust(0,-sign*6);
    },
    onItemUp:finish
  });

  function advance() {
    if(drag)return;
    world.step();
    for(const t of Object.values(tools))settle(t);
    const t=trial;
    if(stocks) {
      const source=slot('Plug');
      t.watts=s.generate(t,source,1);
      if(t.seconds===600)observe(source,s.generatorEntry(t));
    }else if(site){
      ids.forEach((id,k)=>{
        const i=slot(id),r=i>=0?s.siteReading(i,k,t):null;
        if(k){
          t.rpm=s.rotorStep(t.rpm,r?.input??0,dt);
          t.phase=(t.phase+t.rpm*dt)%(2*Math.PI);
        }
        const stable=r&&r.compare&&(!k||Math.abs(t.rpm-1.6*Math.min(s.rotor.rated,r.input))<.075);
        tools[id].tick=stable?tools[id].tick+1:0;
        if(stable && tools[id].tick===26)observe(3*k+i,r.label);
      });
    }else if(reuse){
      t.transit=Math.min(1,t.transit+dt/.41);
      if(t.transit===1&&t.kinds.length===10)observe(Number(t.old>0),s.boxEntry(t));
      if(t.auto && feed() && ++t.steps>=65){t.steps=0;produce();}
    }else{
      s.lightTime(t,[connected(0),connected(1)],6);
      if(t.seconds===3600)lamps.forEach((id,i)=>observe(i,s.lampEntry(!i)));
    }
  }
  const dose=kind=>kind==='Timber'?2*s.boxSupply(trial,kind)+'단위':s.boxSupply(trial,kind)+'개';
  function readings(){
    const t=trial,near=[],clock=t.seconds/60,day=t.night?'밤':'낮';
    let headline,detail,advice=guide,levels;
    if(stocks) {
      const i=slot('Plug'),fuel='남은 연료 '+(t.mg/1000).toFixed(3)+' g';
      const status=i<0?'분리':t.seconds===600?'측정 끝':i===0&&!t.mg?'연료 소진':i===1&&t.night?'햇빛 없음':labels[i];
      headline=day+' · '+status+' · '+t.watts+' W · '+clock.toFixed(1)+'분 · '+(t.workJ/3600).toFixed(2)+' Wh';
      detail=fuel+' · 누적 '+(t.energyJ/3600).toFixed(2)+' Wh';
      near.push(fuel+' · 1 g당 10 kJ',status+' · 설정 '+t.load+' W',day+' · 태양광 '+(t.night?'공급 없음':'공급 가능'));
      if(!t.mg&&i===0)advice='연료가 다 떨어졌어요. 햇빛 단자도 확인해 보세요.';
      else if(i===1 && t.night)advice='밤에는 햇빛이 들어오지 않아요. 낮으로 바꾸면 어떻게 될까요?';
      else if(t.load!==20)advice='지금은 탐색 중이에요. 다이얼을 20 W까지 돌려서 비교해요.';
      else if(t.seconds===600&&!saved.ready)advice='10분간 발전한 양을 기록했어요. 다른 단자도 비교해요.';
      else if(t.watts)advice='모형 10분 동안 발전량과 남은 연료를 관찰해요.';
    }else if(site){
      levels=ids.map((id,k)=>{
        const i=slot(id);
        return i<0?null:s.siteReading(i,k,{...t,yaw:yaw(),offset:Math.round(setting())});
      });
      const at=i=>levels[i]?labels[slot(ids[i])]+' '+levels[i].label:'분리';
      headline=day+' · 방향 '+yaw()+'° · 태양광 '+at(0);
      detail='풍력 '+at(1)+' · 보정 '+Math.round(setting())+' m/s';
      near.push('태양광 '+yaw()+'° · '+at(0),'풍력 · '+at(1),'풍속 보정 '+Math.round(setting())+' m/s');
      if(levels[1]?.input>=s.rotor.stop)advice='강풍이라 발전기가 멈춰요. 풍속 보정을 낮춰 보세요.';
      else if(levels[1]?.input<s.rotor.start)advice='시동 풍속 2 m/s보다 약해요. 바람을 세게 해 보세요.';
      else if(t.night)advice='밤의 풍속과 햇빛은 낮과 어떻게 다른가요? 낮으로 돌리면 비교할 수 있어요.';
      else if(t.offset||t.yaw)advice='조건을 바꾼 장치는 탐색 중이에요. 기준 조건으로 돌아가 차이를 비교해요.';
      else if(levels.some(Boolean))advice='출력이 안정되면 기록돼요. 기록이 비어 있는 지형에도 옮겨 보세요.';
    }else if(reuse){
      const n=t.old+t.made,id=feed();
      const status=n===10?(t.transit<1?'운반 중':'주문 완료'):t.auto?'연속 투입':'멈춤';
      headline=status+' · '+n+'/10개 · 재사용 '+t.old+'개 + 새 상자 '+t.made+'개';
      detail='목재 사용 '+2*t.made+'단위 · 남은 목재 '+dose('Timber')+' · 남은 상자 '+dose('Used');
      near.push((nameOf[id]??'빈 투입대')+' · '+status,'목재 '+dose('Timber')+' · 상자 '+dose('Used'),
        n+'개 · 목재 절약 '+2*t.old+'단위 · '+(t.auto?'연속':'멈춤'));
      if(n===10&&t.transit===1)advice=t.old!==0&&t.old!==6?
        '이번 주문에는 재사용품 '+t.old+'개를 썼어요. 새 주문에서 0개와 6개로 비교해요.':
        '기록을 두고 새 주문을 눌러 '+(t.old?'상자를 모두 새 목재로 준비해요.':'상자 여섯 개를 다시 써요.');
      else if(id&&!s.boxSupply(t,id))advice='빈 통을 앞줄로 옮기고 다른 통을 올려요.';
      else if(!t.auto)advice='멈춤 상태예요. 한 상자씩 넣거나 연속 투입을 다시 켜요.';
    }else{
      const both=connected(0)&&connected(1);
      const active=lamps.filter((_,k)=>connected(k)).length;
      const status=t.power?(both?'각 800 lm':active?'한 전구 800 lm':'전원 켜짐 · 접촉 없음'):t.seconds===3600?'측정 끝':'전원 꺼짐';
      headline=status+' · 함께 켠 시간 '+clock.toFixed(1)+'분';
      detail=lamps.map((id,i)=>{
        const m=s.lighting(i===0,t.lampTime?.[i]??0),tool=tools[id];
        const actual=t.power&&connected(i)?m.watts:0;
        const n=slot(id)<0?'분리':labels[slot(id)]+' · '+tool.turns+'바퀴';
        near.push(nameOf[id]+' · '+n+(slot(id)>=0&&!connected(i)?' · 미접촉':' · 누적 '+m.wh.toFixed(1)+' Wh')+' · '+actual+' W');
        return nameOf[id]+' '+actual+' W · 누적 '+m.wh.toFixed(1)+' Wh';
      }).join(' / ');
      near.push(t.seconds===3600?'동시 점등 1시간 · 9 / 60 Wh':'함께 '+clock.toFixed(1)+'분 · '+status);
      if(lamps.some((id,i)=>slot(id)>=0&&!connected(i)))
        advice='접점까지 두 바퀴 조여요. 전구를 한 번 누르면 반 바퀴, 잡고 왼쪽으로 돌리면 풀려요.';
      else if(t.power&&both)advice='각각 800 lm이에요. 누적량에는 따로 켠 시간도 들어가요. 두 전구가 함께 켜진 시간만 비교해요.';
      else if(!t.power&&both)advice='두 전구가 연결됐어요. 가운데 전원 단추를 눌러요.';
    }
    return {headline,detail,near,levels,advice};
  }
  const complete={
    'resource-stocks':'두 발전 기록을 모았어요. 같은 3.33 Wh를 얻은 뒤 남은 연료를 비교해요.',
    'renewable-site':'세 지형 비교 완료! 햇빛이 가장 강한 곳과 바람이 가장 센 곳을 찾아보세요.',
    reuse:'두 주문 완료! 같은 10개를 마련할 때 목재를 몇 단위 아꼈나요?',
    'efficient-home':'함께 켠 한 시간은 LED 9 Wh, 백열전구 60 Wh예요. 계기의 누적량에는 따로 켠 시간도 들어가요.'
  };
  function preview(){
    const {id,tool,twist,preview,locked,aim,height}=drag;
    if(id==='Dial')return stocks?'부하 '+Math.round(preview)+' W':'풍속 보정 '+Math.round(preview)+' m/s';
    if(!tool)return id==='Switch'?'전원':id==='FeedPower'?'연속 투입 / 멈춤':'한 상자 투입';
    if(home && tool.slot>=0 && (twist || !drag.moved))
      return nameOf[id]+' · '+roundTurn(preview)+' / 2바퀴';
    if(locked)return '왼쪽으로 돌려 풀어요.';
    if(aim?.blocked)return aim.blocked;
    return nameOf[id]+(id==='Solar'?' '+yaw()+'°':'')+' · '+(aim?.label??'잡음')+
      (drag.moved?' · 높이 '+Math.round((height-floor)/(1.05-floor)*100)+'%':'');
  }
  function render(now){
    acc+=Math.min(.08,(now-(previous??now))/1000);previous=now;
    while(acc>=dt){advance();acc-=dt;}
    const {headline,detail,near,levels,advice}=readings();
    decorate({trial:site?{...trial,yaw:yaw()}:trial,tools,connected,setting:Math.round(setting()),
      readings:levels,watts:trial.watts});
    if(drag?.tool){
      const p=pos(drag.id);
      bench.showHand({x:p.x+.061,y:p.y+.084,z:p.z+.051,pose:'grab'});
    }
    const first=drag?'놓기 전 · '+preview():headline;
    readout(!drag && view?near[(view-1)%3]:first);
    options.onLiveReading?.('모형 · '+first+' · '+detail);
    const guidance=message||(saved.ready?complete[q]:advice);
    if(guidance!==lastHint){lastHint=guidance;options.onHint?.(guidance);}
    const lines=[first,detail,'관찰 기록 '+saved.entries.filter(Boolean).length+' / '+saved.entries.length];
    board(lines.join('|'),(ctx,w,h)=>drawBoard(ctx,w,h,title,lines));
    bench.renderer.render(bench.scene,bench.camera);
  }
  function closeView(){
    const follow=(id,h,distance,polar=1.1,azimuth=.17)=>{
      const {x,y,z}=pos(id);
      return [x,y+h,z,distance,polar,azimuth];
    };
    const lampView=id=>{
      const p=pos(id);
      return slot(id)>=0?[p.x,.314,-.076,.346,1.006,.029]:follow(id,.171,.292,1.137,.05);
    };
    const views=stocks?[[-.946,.326,-.263,.394,.93,-.263],follow('Plug',.116,.293,.793,.426),[.76,.279,-.4,.257,.6]]:
      site?[follow('Solar',.172,.29,.83,.25),follow('Wind',.316,.334,1.24,.33),[0,.133,.385,.281,.61]]:
      reuse?[[-.83,.428,-.24,.391,1.14],[0,.258,.456,.698,.73],[.422,.37,-.24,.748,.887]]:
      [lampView('LED'),lampView('Filament'),[0,.174,-.059,.714,.824]];
    const [x,y,z,distanceRatio,polar,azimuth=.04]=views[view++%3];
    bench.cameraRig.setView({azimuth,polar,distanceRatio,targetWorld:{x,y,z}});
  }
  function active(){
    if(drag||moving(world)||ids.some(id=>tools[id].body.isDynamic()))return true;
    if(site)return trial.rpm>.003||ids.some(id=>slot(id)>=0 && tools[id].tick<26&&
      s.siteReading(slot(id),id==='Wind',trial).compare);
    if(reuse)return trial.transit<1||trial.auto&&trial.kinds.length<10&&s.boxSupply(trial,feed())>0;
    if(home)return trial.power&&lamps.some((_,k)=>connected(k));
    return trial.watts>0;
  }
  reset(options.initialValue);
  const command=fn=>()=>{unbind.cancel();fn();};
  return experimentLoop(bench,render,active,()=>{previous=undefined;},{
    eyeLevel:command(()=>{view=0;bench.cameraRig.setView({azimuth:.03,polar:1.46,distanceRatio:.88,targetWorld:{x:0,y:.42,z:0}});}),
    closeView:command(closeView),resetCamera:command(()=>{view=0;bench.cameraRig.reset();}),
    resetApparatus:()=>reset(),newOrder:()=>reset(saved),
    changeSky:command(day),reference:command(reference),
    turnPanel:command(()=>{trial.yaw=angle(trial.yaw+180);tools.Solar.tick=0;message='';}),
    switchLights:command(()=>press('Switch')),
    runFeed:command(()=>press('FeedPower')),singleFeed:command(()=>press('FeedOnce')),
    setCarryHeight(height){carryHeight=height;if(drag?.tool){drag.height=height;previewMove();}},
    dispose(){unbind();world.free();bench.dispose([model]);}
  });
}

export { mountG5HeatThermometer3D, mountG5HeatContact3D, mountG5HeatConduction3D,
  mountG5HeatPaths3D, mountG5HeatInsulation3D } from './g5Heat3dRuntime.js';
export const mountG5ResStocks3D=(canvas,options)=>mount(canvas,'resource-stocks',options);
export const mountG5ResSite3D=(canvas,options)=>mount(canvas,'renewable-site',options);
export const mountG5ResReuse3D=(canvas,options)=>mount(canvas,'reuse',options);
export const mountG5ResEfficient3D=(canvas,options)=>mount(canvas,'efficient-home',options);
