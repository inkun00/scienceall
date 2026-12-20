import * as s from './g6Term1BUnit3d.js';
import { opticalField,optics,objectives } from './microscope.js';

const names={
  cells:['Slide0','Slide1'],roots:['Plant0','Plant1'],stems:['Stem','Lens'],
  leaves:['Cover0','Cover1'],'flower-fruit':['Specimen0','Specimen1','Specimen2'],
};
const clamp=s.clamp;
const finite=(x,lo,hi,defaultValue)=>Number.isFinite(x)?clamp(x,lo,hi):defaultValue;
const dist=(p,r)=>Math.hypot(p.x-r.x,p.z-r.z);
const table=.079;
const sample=(id)=>Number(id.at(-1))||0;
const closeTo=(p,x,z)=>s.fits(p.id,p.x-x,p.z-z,p.yaw);
const channel=()=>({who:null,t:0,loss:0,mixed:false});
const rates=[0,.5,1,2];
const racks=[{x:-.62,z:-.22},{x:.62,z:-.22}];
const pots=racks.map(p=>({...p,z:-.38}));
export const plantRates=rates;

function tool(id) {
  const i=sample(id);
  // The learner holds each specimen upright. Dimension values are scene
  // coordinates; instrument readouts use the calibration of that activity.
  let [x,y,z,r]=id.startsWith('Slide')?[i?.898:-.898,.093,.365,.20]:
    id.startsWith('Plant')?[i?.62:-.62,table,.484,.14]:
    id.startsWith('Cover')?[i?.62:-.62,table,.475,.319]:
    id==='Stem'?[-.837,table,.398,.095]:id==='Lens'?[.774,.833,.264,.178]:
    [(i-1)*.853,table,.477,.222];
  return {id,x,y,z,r,yaw:0,vy:0};
}

// Held, upright tools are constrained by their footprint and a support height.
// Free vertical motion uses ballistic flight until the first hard contact.
// X and Z stay where released, with no attraction to a prescribed socket.
export function createPlantBench(q,options={}){
  const ids=names[q],roots=q==='roots',leaves=q==='leaves',cells=q==='cells',stems=q==='stems';
  const stations=leaves?pots:racks;
  const tools={};
  let saved,held,origin,channels,elapsed,rate,timeToSave,config,notice,focusId,viewed,closed;
  function nearest(p){
    return dist(p,stations[0])<=dist(p,stations[1])?0:1;
  }
  function base(p){
    if(p.id==='Lens')return .735;
    if(cells){
      if(Math.abs(p.x)<.435&&Math.abs(p.z+.18)<.261)return .422;
      return .093;
    }
    if(roots||leaves){
      const r=stations[nearest(p)];
      if(leaves)return closeTo(p,r.x,r.z)?.09:dist(p,r)<.548?.967:table;
      const side=s.cupContact(p.id,p.x-r.x,p.z-r.z,p.yaw);
      return side==='inside'?.10:side==='wall'?.458:table;
    }
    if(stems){
      const side=s.cupContact(p.id,p.x,p.z+.22,p.yaw);
      return side==='inside'?.10:side==='wall'?.458:table;
    }
    return Math.hypot(p.x,p.z+.27)<.403?.34:table;
  }
  function free(p){
    if(stems)return true; // the loupe slides on a separate overhead arm
    for(const id of ids){
      const other=tools[id];
      if(!other||p.id===id)continue;
      if(cells?Math.abs(p.x-other.x)<.39 && Math.abs(p.z-other.z)<.15:dist(p,other)<p.r+other.r)return false;
    }
    return true;
  }
  function onBase(p){
    return held!==p.id && Math.abs(p.y-base(p))<.00001 && !p.vy;
  }
  function socket(p){
    if(roots||leaves){
      const i=nearest(p),r=stations[i];
      return closeTo(p,r.x,r.z)?i:-1;
    }
    return closeTo(p,0,cells?-.18:stems?-.22:-.27)?0:-1;
  }
  function dock(p){return onBase(p)?socket(p):-1;}
  function aligned(){
    return ids.find(id=>dock(tools[id])===0);
  }
  function lensGap(){
    const {Lens,Stem}=tools;
    return Lens.y-Stem.y-.60;
  }
  function observing(){
    if(stems){
      const {Lens,Stem}=tools,gap=lensGap();
      return held!=='Stem' && held!=='Lens' && !Stem.vy && closeTo(Lens,Stem.x,Stem.z) &&
        gap>=.027 && gap<=.234?0:-1;
    }
    if(!roots&&!leaves)return ids.indexOf(aligned());
    return -1;
  }
  function microscope(){
    return opticalField(aligned(),config);
  }
  function arrangement(){
    const result={};
    for(const [id,t] of Object.entries(tools)){
      const p=id===held?origin:t;
      result[id]={x:p.x,y:id==='Lens'?p.y:base(p),z:p.z,yaw:p.yaw};
    }
    return result;
  }
  function publish(){
    const setup={tools:arrangement(),channels:channels.map(c=>({...c})),elapsed,rate};
    const apparatus=cells?{...(focusId?origin:config),slide:aligned()??null}:undefined;
    options.onChange?.({...saved,setup,...(cells&&{apparatus})});
    timeToSave=.38;
  }
  function log(i,magnification){
    const value=s.plantReading(q,i,magnification);
    if(saved.entries[i]===value)return;
    // A later glance at low power must not overwrite more detailed evidence.
    if(cells&&s.plantEntry(q,i,saved.entries[i])&&parseInt(saved.entries[i],10)>magnification)return;
    const entries=[...saved.entries];entries[i]=value;
    saved=s.record(q,{...saved,entries});
    publish();
  }
  function reset(initial){
    saved=s.record(q,initial);
    const setup=initial?.setup;
    held=origin=focusId=null;notice='';viewed=-1;closed=false;
    rate=rates.includes(setup?.rate)?setup.rate:1;
    elapsed=finite(setup?.elapsed,0,5,0);
    config=optics(initial?.apparatus);
    channels=[0,1].map(i=>{
      const c=setup?.channels?.[i];
      if(![0,1].includes(c?.who))return channel();
      const t=finite(c.t,0,5,0);
      const pureLoss=(leaves?(c.who?1:100):(c.who?1:36))*t/5;
      return {who:c.who,t,loss:c.mixed?finite(c.loss,0,100,pureLoss):pureLoss,mixed:Boolean(c.mixed)};
    });
    ids.forEach(id=>{
      const p=tool(id),v=setup?.tools?.[id];
      if(v){
        p.x=finite(v.x,-1.47+p.r,1.47-p.r,p.x);
        p.z=finite(v.z,-.949+p.r,.949-p.r,p.z);
        p.yaw=finite(v.yaw,-Math.PI,Math.PI,0);
        p.y=id==='Lens'?finite(v.y,.735,1.28,.833):base(p);
      }else if(cells&&initial?.apparatus?.slide===id){
        p.x=0;p.y=.422;p.z=-.18;
      }
      tools[id]=p;
    });
    if(!ids.every(id=>free(tools[id])&&(id==='Lens'||base(tools[id])<.43)))ids.forEach(id=>tools[id]=tool(id));
    publish();
  }
  function hold(id){
    if(held||focusId||!tools[id])return;
    const p=tools[id];
    held=id;origin={...p};p.vy=0;notice='';
  }
  function move(x,z,y,yaw){
    if(!held)return;
    const p=tools[held];
    p.x=finite(x,-1.47+p.r,1.47-p.r,p.x);
    p.z=finite(z,-.949+p.r,.949-p.r,p.z);
    if(Number.isFinite(yaw)&&!cells)p.yaw=Math.atan2(Math.sin(yaw),Math.cos(yaw));
    const floor=base(p);
    // Carry over a rim, clear the plant canopy or pass the slide clips.
    // A second hand adjusts height explicitly. Release remains subject to gravity.
    const carry=leaves?.993:roots?.513:cells?.465:stems?.501:.491;
    const min=free(p)?floor:Math.max(floor,leaves?1.067:roots?1.013:cells?.463:.714);
    p.y=finite(y,min,held==='Lens'?1.28:1.11,Math.max(min,held==='Lens'?p.y:carry));
  }
  function drop(cancel=false){
    if(!held)return;
    const p=tools[held],id=held;
    held=null;
    const occupied=!free(p);
    const clipped=(roots||leaves||id==='Stem')&&base(p)>.43;
    // The shell, stems and glass cannot share the same space. A missed
    // pocket on clear table is legal and the item stays there.
    if(cancel||occupied||clipped){
      Object.assign(p,origin);
      notice=cancel?'이동을 취소했어요.':occupied?'다른 표본이 있어요. 빈 곳으로 옮겨 자리를 만드세요.':
        leaves?'가지를 누르지 않도록 덮개 손잡이를 화분 가운데에 맞춰요.':'유리 테두리에 닿았어요. 뿌리나 줄기를 입구 안으로 옮겨요.';
    }else if(id!=='Lens'){
      p.vy=0;p.y=Math.max(p.y,base(p));notice='';
    }
    origin=null;
    publish();
  }
  function turn(next,preview=false){
    if(!cells)return;
    config=optics({...config,...next});notice='';
    if(!preview&&!focusId){observe(0);publish();}
  }
  function dial(id){
    if(!cells||held||focusId)return;
    focusId=id;origin={...config};notice='';
  }
  function rotate(delta){
    if(!focusId)return;
    if(focusId==='Turret'){
      const i=(objectives.indexOf(origin.objective)+Math.round(delta)+300)%3;
      turn({objective:objectives[i]},true);
    }else if(focusId==='Lamp')turn({light:origin.light+delta},true);
    else turn({focus:origin.focus+delta*(focusId==='Fine'?.08:1)},true);
  }
  function releaseDial(cancel=false){
    if(!focusId)return;
    if(cancel){config=origin;notice='조절을 취소했어요.';}
    focusId=origin=null;observe(0);publish();
  }
  function occupancy(){
    return ids.map(id=>dock(tools[id]));
  }
  function observe(dt){
    const interval=dt*rate;
    viewed=observing();
    if(cells){
      const f=microscope();
      if(!held&&!focusId&&f.sharp)log(viewed,f.magnification);
    }else if(stems){
      if(dock(tools.Stem)===0)elapsed=s.contactTime(elapsed,true,interval);
      if(elapsed>5-1e-8)elapsed=5;
      if(elapsed===5){
        log(0);
        if(viewed===0)log(1);
      }
    }else if(roots||leaves){
      occupancy().forEach((station,i)=>{
        if(station<0||interval<=0)return;
        // Water belongs to its cup. Condensate belongs to the cover,
        // even after a learner puts that cover on the opposite side.
        const c=channels[roots?station:i],who=roots?i:station;
        if(c.t>=5)return;
        if(c.who==null)c.who=who;
        if(c.who!==who)c.mixed=true;
        const next=s.contactTime(c.t,true,interval);
        c.loss+=(leaves?(who?1:100):(who?1:36))*(next-c.t)/5;
        c.t=next;
        if(c.t>5-1e-8)c.t=5;
        if(!c.mixed)c.loss=(leaves?(who?1:100):(who?1:36))*c.t/5;
        if(c.t===5&&!c.mixed)log(who);
      });
    }else if(viewed>=0)log(viewed);
  }
  function running(){
    if(!rate)return false;
    if(stems)return dock(tools.Stem)===0&&elapsed<5;
    if(roots||leaves)return occupancy().some((j,i)=>j>=0&&channels[roots?j:i].t<5);
    return false;
  }
  function step(dt){
    if(closed)return;
    let remain=finite(dt,0,.15,0);
    do{
      const h=Math.min(remain,1/120);
      for(const p of Object.values(tools)){
        if(p.id===held || p.id==='Lens')continue;
        const floor=base(p);
        if(p.y>floor){
          p.y-=p.vy*h+.5*9.81*h*h;
          p.vy+=9.81*h;
          if(p.y<=floor){p.y=floor;p.vy=0;publish();}
        }
      }
      const ticking=running();
      observe(h);
      if(ticking){
        timeToSave-=h;
        if(timeToSave<=0||!running())publish();
      }
      remain-=h;
    }while(remain>1e-9);
  }
  reset(options.initialValue);
  return {
    reset,step,hold,move,drop,turn,dial,rotate,releaseDial,
    noteStarch(litA){
      if(q!=='leaves'||typeof litA!=='boolean')return;
      saved=s.record(q,{...saved,starch:litA?'청람색 / 황갈색':'황갈색 / 청람색'});
      publish();
    },
    newTrial(){reset({...saved,setup:{rate:rate||1}});},
    setRate(next){if(rates.includes(next)){rate=next;notice='';publish();}},
    active(){return !!(held||focusId||running()||ids.some(id=>tools[id].vy>0||id!=='Lens'&&tools[id].y>base(tools[id])));},
    get state(){
      return {tools,ids,held,focusId,config,saved,notice,elapsed,rate,channels,viewed,
        height:s.capillaryHeight(elapsed),field:cells?microscope():null,
        gap:stems?lensGap():0,slots:occupancy(),progressing:running(),
        target:held==='Lens'?(closeTo(tools.Lens,tools.Stem.x,tools.Stem.z)?0:-1):
          held&&free(tools[held])?socket(tools[held]):-1};
    },
    dispose(){closed=true;},
  };
}
