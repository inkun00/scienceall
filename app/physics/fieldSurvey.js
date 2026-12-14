import {
  town,rain,river,plan,inventories,widths,reportZ,
  clamp,round,near,dimensions,bounds,fieldRecord,siteLabel,preferences,proposal,
  infrared,respond,airTemperature,riverTemperature,waterTau,irTau,
  sight,bearing,lensAt,immersion,deck,rowZ,waterBalance,
} from './fieldEvidence.js';

const isTray=id=>id==='Garden'||id==='Paving';
const axisKeys=['x','y','z'];
const same=(a,b)=>axisKeys.every(k=>a[k]===b[k]);
const atRack=p=>near(p.x,0)&&near(p.z,rowZ)&&near(p.y,deck);
const cardHeights={Temp:.144,Gauge:.206,Camera:.091};
// Only the loose sample trays and the items on the planning table fall.
// The other instruments slide on locking stands. Units are metres on the
// rain table. Terrain and close-up tools have their own stated scales.
export function surveyLab(q,initial,onChange){
  const ids=inventories[q],s={q};
  const loose=q===plan?ids:q===rain?ids.filter(isTray):[];
  let origin,checkpoint,previous,elapsed=0,velocity={},armed=false,adjust=null;
  function support(id){
    const p=s.pose[id],tray=isTray(id);
    let floor=tray&&Math.abs(p.x)<.783&&Math.abs(p.z-rowZ)<.589?deck:tray?0:.001;
    for(const other of loose){
      if(id===other)continue;
      const a=s.pose[other];
      if(a.y>=p.y&&!(s.held===id&&s.liftOver))continue;
      if(Math.abs(a.x-p.x)<(tray?.806:.548)&&Math.abs(a.z-p.z)<(tray?.61:.333))
        floor=Math.max(floor,a.y+(tray?.19:cardHeights[other]??.026));
    }
    return round(floor);
  }
  const surface=id=>id!==s.held&&Math.abs(s.pose[id].y-support(id))>.0001;
  const falling=()=>loose.some(surface);
  function catchTray(){
    const present=loose.filter(id=>atRack(s.pose[id]));
    if(q!==rain||present.length!==1)return null;
    const other=s.pose[present[0]==='Garden'?'Paving':'Garden'];
    return Math.abs(other.x)<.783&&Math.abs(other.z-rowZ)<.589?null:present[0];
  }
  function project(){
    s.tray=q===rain?catchTray():null;
    if(q===town)s.ir=infrared(s.pose.Thermometer,s.cfg.hour);
    if(q===river){
      s.scope=sight(s.pose.Survey,s.cfg.angle);s.lens=lensAt(s.pose.Lens);s.probe=immersion(s.pose.Tester);
    }
    if(q===plan)s.proposal=proposal(s.pose,s.cfg);
    if(q===rain)s.flow=s.run?waterBalance(s.run,s.run.elapsed):null;
  }
  function persist(){
    if(s.held||adjust)return;
    s.saved=fieldRecord(q,{...s.saved,pose:s.pose,cfg:s.cfg,selected:s.selected,run:s.run});
    const current=JSON.stringify(s.saved);
    if(current!==previous){previous=current;onChange?.(s.saved);}
  }
  function reset(value,keep=false){
    const saved=fieldRecord(q,value);
    origin=adjust=checkpoint=null;elapsed=0;velocity={};armed=false;
    const pose=Object.fromEntries(ids.map(id=>[id,{...saved.pose[id]}]));
    Object.assign(s,{saved,pose,selected:saved.selected,cfg:{...saved.cfg},held:null,
      run:saved.run?{...saved.run}:null,temperature:airTemperature,status:'',liftOver:false,adjust:null,steady:false,progress:0});
    if(!keep&&q===river&&saved.notes[3]&&same(pose.Tester,saved.notes[3].point))
      s.temperature=riverTemperature;
    if(!keep&&q===town){
      const match=saved.notes.find(d=>d&&d.hour===s.cfg.hour&&same(pose.Thermometer,d.point));
      if(match)s.temperature=match.temperature;
    }
    if(q===rain&&s.run&&!s.run.stopped&&s.run.elapsed<waterBalance(s.run,5).end)s.run.paused=true;
    if(keep){
      for(const id of ids)pose[id]=dimensions(q,id).home;
      s.run=null;s.selected=ids[0];s.cfg=preferences(q===plan?{topic:s.cfg.topic,role:s.cfg.role}:null);
    }
    project();persist();
  }
  function clear(){
    if(s.held||adjust)return;
    armed=false;elapsed=0;s.status='수첩을 비웠어요. 기구는 제자리에 있어요.';
    s.saved=fieldRecord(q,null);
    if(q===plan){s.cfg.role=s.cfg.topic=-1;project();}
    persist();
  }
  function put(i,d){
    if(!siteLabel(q,i,d))return;
    const notes=s.saved.notes.slice();
    if(q===rain){
      const history=notes.filter(Boolean).sort((a,b)=>b.order-a.order);
      d.order=1+(history[0]?.order??0);
      const other=history.find(n=>n.percent!==d.percent&&n.amount===d.amount)??
        history.find(n=>n.percent!==d.percent);
      if(other){
        const first=d.percent>other.percent;
        notes[0]=first?d:other;notes[1]=first?other:d;
      }else{
        notes[0]=d.percent===0?null:d;
        notes[1]=d.percent===0?d:null;
      }
    }else notes[i]=d;
    s.saved={...s.saved,notes};
    persist();
  }
  function recordRain(){
    if(!s.run||!s.flow.done||s.run.stopped||!near(s.flow.coverage,1)||s.tray!==s.run.id)return;
    const {amount,id,percent,nozzle}=s.run;
    put(0,{q,id,percent,amount,nozzle:{...nozzle},seconds:s.flow.elapsed,point:{...s.pose[id]},
      collected:s.flow.collected,soil:s.flow.infiltrated});
  }
  function observe(){
    if(s.held||adjust)return;
    if(q===rain){recordRain();return;}
    if(q===plan)return;
    elapsed=0;s.status='';s.progress=0;armed=true;
  }
  function changed(id){
    s.status='';
    if(q===rain&&s.run){
      const {run:r}=s;
      if(s.tray!==r.id||!same(s.pose.Sprayer,r.nozzle)||r.amount!==s.cfg.amount||
        r.percent!==(r.id==='Garden'?s.cfg.garden:0)){
        s.status='설정이나 설치가 바뀌어 시험을 비웠어요. 새로 비를 내려요.';
        s.run=null;s.flow=null;
      }
    }
    if(q===town||q===river)observe();
    persist();
  }
  function select(id){
    if(s.held||adjust||!ids.includes(id))return;
    if(s.selected!==id){armed=false;elapsed=0;s.status='';}
    s.selected=id;persist();
  }
  function grab(id){
    if(!ids.includes(id)||s.held||adjust)return false;
    checkpoint={selected:s.selected,armed,elapsed,status:s.status,temperature:s.temperature};
    origin={...s.pose[id]};
    s.held=s.selected=id;s.status='';s.liftOver=false;
    velocity[id]=0;
    return true;
  }
  function move(p){
    const id=s.held;
    if(!id||!axisKeys.every(k=>Number.isFinite(p[k])))return;
    s.pose[id]=bounds(q,id,p);
    if(loose.includes(id)){
      s.liftOver=true;
      const y=s.pose[id].y;
      s.pose[id].y=Math.max(y,support(id));
      s.liftOver=false;
    }
    project();
  }
  function release(cancelled=false){
    const id=s.held;
    if(!id)return;
    const p=s.pose[id];
    if(cancelled){
      s.pose[id]=origin;
      s.selected=checkpoint.selected;armed=checkpoint.armed;elapsed=checkpoint.elapsed;
      s.status=checkpoint.status;s.temperature=checkpoint.temperature;
      s.held=null;project();return;
    }
    // A small detent on the frame centres the crossed rails. Elsewhere
    // the apparatus stays at the actual release point, including misses.
    if(isTray(id)&&Math.abs(p.x)<.149&&Math.abs(p.z-rowZ)<.137){
      p.x=0;p.z=rowZ;
    }
    if(id==='Sprayer'&&Math.abs(p.x)<.055&&Math.abs(p.z-rowZ)<.055){
      p.x=0;p.z=rowZ;
    }
    if(q===plan){
      const x=widths.find(v=>Math.abs(v-p.x)<.139);
      if(x!==undefined&&Math.abs(p.z-reportZ)<.133){p.x=x;p.z=reportZ;}
    }
    if(loose.includes(id)){s.liftOver=true;p.y=Math.max(p.y,support(id));s.liftOver=false;}
    s.held=null;velocity[id]=0;project();
    if(q===rain&&s.run&&isTray(id)&&s.run.id===id&&p.x===0&&p.z===rowZ&&p.y>deck){
      // Release back onto the frame. Resume only after settling.
      return;
    }
    changed(id);
  }
  function begin(key){
    if(s.held||adjust||!Object.hasOwn(s.cfg,key))return false;
    adjust={key,cfg:s.cfg,selected:s.selected,status:s.status,armed,elapsed};s.adjust=key;
    return true;
  }
  function preview(key,v){
    if(adjust?.key!==key||!Number.isFinite(v))return;
    s.cfg=preferences({...s.cfg,[key]:Math.round(v)});
    if(key==='angle')s.selected='Survey';
    if(key==='garden')s.selected='Garden';
    s.status='';project();
  }
  function commit(cancelled=false){
    if(!adjust)return;
    const a=adjust;
    s.adjust=adjust=null;
    if(cancelled){
      s.cfg=a.cfg;s.selected=a.selected;s.status=a.status;armed=a.armed;elapsed=a.elapsed;
      project();return;
    }
    if(a.key==='angle'||s.cfg[a.key]!==a.cfg[a.key])changed(s.selected);
    else persist();
  }
  function configure(key,v){
    if(!Number.isFinite(v)||!begin(key))return;
    preview(key,v);commit();
  }
  function aim(i){
    if(q===river&&(i===0||i===1))configure('angle',bearing(s.pose.Survey,i));
  }
  function startRain(amount){
    if(q!==rain||s.held||adjust)return;
    const id=s.tray;
    if(!id||falling()){
      s.status='가운데 틀 위에 바닥 한 개를 올려놓고 멈추면 비를 내려요.';return;
    }
    if(amount!=null){
      if(!Number.isInteger(amount)||amount<5||amount>60)return;
      s.cfg.amount=amount;
    }
    s.run={id,amount:s.cfg.amount,percent:id==='Garden'?s.cfg.garden:0,
      nozzle:{...s.pose.Sprayer},elapsed:0,stopped:false,paused:false};
    s.status='';project();persist();
  }
  function pause(stop=false){
    if(!s.run||s.held||adjust||s.flow.done||s.run.stopped)return;
    if(stop){s.run.stopped=true;s.run.paused=false;}
    else s.run.paused=!s.run.paused;
    s.status='';persist();
  }
  function readSensors(dt,previewOnly=false){
    const reading=s.selected,p=s.pose[reading];
    const wet=q===river&&s.probe.depth>0;
    const destination=q===town?s.ir.target:wet?riverTemperature:airTemperature;
    const tau=q===town?irTau:(wet?waterTau/clamp(s.probe.depth/.048,.15,1):60)/10;
    s.temperature=respond(s.temperature,destination,dt,tau);
    const gap=Math.abs(s.temperature-destination);
    if(gap<.002)s.temperature=destination;
    const wait=reading==='Thermometer'?.5:reading==='Tester'?2:.24;
    s.steady=gap<.045;
    if(previewOnly||!armed)return;
    elapsed+=dt;s.progress=Math.min(1,elapsed/wait);
    if(elapsed<wait)return;
    const measurement={q,id:reading,point:{...p},seconds:elapsed};
    if(q===town){
      if(!s.steady)return;
      if(s.ir.zone>=0)put(s.ir.zone,{...measurement,hour:s.cfg.hour,temperature:s.ir.target});
    }else if(reading==='Tester'){
      if(s.probe.wet&&!s.steady)return;
      if(s.probe.wet)put(3,{...measurement,temperature:riverTemperature});
    }else if(reading==='Lens'){
      if(s.lens.focused&&s.lens.centre)put(2,{...measurement,gain:s.lens.gain});
    }else if(s.scope.index>=0)put(s.scope.index,{...measurement,metres:s.scope.metres,angle:s.cfg.angle});
    armed=false;
  }
  const flowing=()=>s.run&&!s.flow.done&&!s.run.stopped&&!s.run.paused;
  function step(dt){
    if(!(dt>0)||!Number.isFinite(dt)||adjust)return;
    if(s.held){
      if(q===town||q===river)readSensors(dt,true);
      return;
    }
    if(falling()){
      for(const id of loose){
        const p=s.pose[id],min=support(id);
        const v=velocity[id]??0;
        p.y=Math.max(min,p.y+v*dt-4.905*dt*dt);
        velocity[id]=p.y===min?0:v-9.81*dt;
      }
      project();
      if(!falling())changed();
      return;
    }
    if(q===town||q===river)readSensors(dt);
    if(flowing()){
      s.flow=waterBalance(s.run,s.run.elapsed+dt);
      s.run.elapsed=s.flow.elapsed;
      if(s.flow.done){recordRain();persist();}
    }
  }
  function busy(){
    return !!(s.held||adjust||falling()||flowing()||armed||
      q===town&&s.temperature!==s.ir.target||
      q===river&&s.temperature!==(s.probe.depth>0?riverTemperature:airTemperature));
  }
  reset(initial);
  return {s,select,grab,move,release,begin,preview,commit,configure,aim,startRain,pause,observe,step,
    clear,persist,reset,busy,flowing,falling,get armed(){return armed;}};
}
