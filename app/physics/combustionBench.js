import {pairs,specimens,bell,products,grid,tools,modules,candle,bottles,terminals,
  limits,homes,dist,sector,mmPerUnit,clamp,aperture,loupe,assay,sortedSources,supply,
  bottleSlot,sampleAt,probeDelay,freshFire,burn,formula,rates,validFire,validWeather,
  bounded,separation,combustionRecord} from './combustionReadings.js';

const copy=x=>JSON.parse(JSON.stringify(x));
const {max,min,round}=Math;
const coord=['x','z','y'];
const height={Fossil:.652,Solar:.712,Wind:1.18};
export const collar=.625;
const jarSide=.55;
const radius=.325;
const rimHeight=.62;
const inside=(pt,target,r)=>dist(pt,target)<=r+1e-9;
export const loadPos=([x,y,z])=>({x,y,z});
const clear=()=>{
  const start=freshFire();
  return {start,seconds:0,gap:'open',fire:{...start},lines:[21],clock:0};
};
function create(q){
  const items=Object.fromEntries(tools[q].map(id=>[id,loadPos(homes[id])]));
  const settings=q===bell?clear():q===products?{temperature:20,seconds:0}:
    q===grid?{wind:12,light:1000,tilt:0}:{};
  return {items,selected:tools[q][0],speed:1,...settings};
}

// The jar and the probe slide vertically in their clamps. At a low height
// a horizontal drag may not take them through a candle or through glass.
export function clearance(q,v){
  if(q===bell){
    const d=dist(v,candle);
    return d<=.155||d>=jarSide?0:rimHeight;
  }
  if(q===products){
    const d=Math.min(...bottles.map(b=>dist(b,v)));
    return d<=.063+1e-9?.29:d<radius?collar:0;
  }
  return limits[q][3];
}
const overlaps=(items,id,p,flat=false)=>modules.find(k=>
  id!==k&&dist(items[k],p)<separation&&(flat||p.y<items[k].y+height[k]&&items[k].y<p.y+height[id]));
function restore(q,v){
  const p=create(q);
  if(!tools[q].includes(v?.selected)||!rates.includes(v.speed)||
    !tools[q].every(id=>{
      const pos=v.items?.[id];
      return bounded(q,pos)&&pos.y>=clearance(q,pos);
    }))return p;
  for(const id of tools[q]){
    const {x,y,z}=v.items[id];
    p.items[id]={x,y,z};
  }
  p.selected=v.selected;p.speed=v.speed;
  if(q===grid){
    if(!validWeather(v)||modules.some(id=>p.items[id].y||overlaps(p.items,id,p.items[id])))return create(q);
    p.wind=v.wind;p.light=v.light;p.tilt=v.tilt;
  }
  if(q===bell){
    const gap=aperture(p.items.Cover);
    if(gap!==v.gap||!validFire(v.start)||!Number.isFinite(v.seconds)||v.seconds<0||v.seconds>1e6)return create(q);
    p.start={oxygen:v.start.oxygen,lit:v.start.lit,fuel:v.start.fuel,reason:v.start.reason};
    p.seconds=v.seconds;p.gap=gap;p.fire=burn(p.start,gap,p.seconds);
    if(Array.isArray(v.lines)&&v.lines.length>0&&v.lines.length<=48&&v.lines.every(v=>Number.isFinite(v)&&v>=15&&v<=21))
      p.lines=[...v.lines];
  }
  if(q===products&&Number.isInteger(v.temperature)&&v.temperature>=0&&v.temperature<=35){
    p.temperature=v.temperature;
    // Pausing or reopening an undisturbed sensor preserves its response time.
    p.seconds=sampleAt(p.items.Probe)>=0&&Number.isFinite(v.seconds)?clamp(v.seconds,0,probeDelay):0;
  }
  return p;
}
export const heldPos=p=>p.items[p.selected];
export function analyse(q,p){
  if(q===specimens)return loupe(p.items.Lens);
  if(q===bell)return {...p.fire,gap:p.gap,seconds:p.seconds};
  if(q===products){
    const i=sampleAt(p.items.Probe);
    return {i,seconds:p.seconds,ready:i>=0&&p.seconds>=probeDelay,
      ...(i>=0&&assay(i,p.temperature))};
  }
  return supply(sortedSources(p.items),p);
}
function current(q,p){
  const m=analyse(q,p),pos={...heldPos(p)};
  if(q===specimens)return m.centred&&m.sharp?{pos,i:m.i,zoom:m.zoom,u:m.u}:null;
  if(q===bell){
    const {gap,reason,lit,seconds,oxygen}=m;
    let i=-1;
    if(typeof gap==='number'&&gap>=.2-1e-10&&seconds>=1&&lit)i=0;
    if(gap===0&&!lit&&p.start.lit&&reason==='oxygen')i=1;
    if(gap==='open'&&reason==='oxygen'&&oxygen>=20.8&&seconds>=.4)i=2;
    return i===-1?null:{...m,i,pos,start:{...p.start}};
  }
  if(q===products)return m.ready?{...m,pos}:null;
  if(m.target&&modules.every(k=>p.items[k].y===0))
    return {...m,i:m.slots.includes('Fossil')?0:1,items:copy(p.items)};
  return null;
}
function obstruction(q,p,from,to){
  if(q===grid)return overlaps(p.items,p.selected,to)?'옆 발전기와 닿았어요. 빈자리를 찾거나 더 들어 올려요.':'';
  if(q===bell&&from.y<rimHeight){
    if((dist(from,candle)<=.155)!==(dist(to,candle)<=.155)||clearance(q,to)>from.y)
      return '덮개 테두리가 걸려요. 둥근 꼭지를 124 mm 이상 들어요.';
  }
  if(q===products&&from.y<collar){
    if(bottleSlot(from)!==bottleSlot(to)||clearance(q,to)>from.y)
      return '병에 닿았어요. 탐침을 높이 125 mm까지 올리고 병 입구로 옮겨요.';
  }
  return '';
}
// Sweep every horizontal gesture instead of testing just the destination.
// The small remaining step is shorter than the thinnest obstruction.
function slide(q,p,from,x,z){
  const L=limits[q];
  const to={x:clamp(x,-L[0],L[0]),z:clamp(z,L[1],L[2]),y:from.y};
  const n=Math.max(1,Math.ceil(dist(from,to)/.012));
  const dx=to.x-from.x,dz=to.z-from.z;
  let safe={...from};
  for(let i=1;i<=n;i++){
    const v={x:from.x+dx*i/n,z:from.z+dz*i/n,y:from.y};
    const reason=obstruction(q,p,from,v);
    if(reason)return {safe,reason};
    safe=v;
  }
  return {safe:to,reason:''};
}
export function combustionTrial(q,options={}){
  let p,save,grip,fall,info='',age=0,latched=false,hot=0;
  const here=()=>heldPos(p);
  function publish(){
    if(grip||fall)return;
    age=0;options.onChange?.({...save,apparatus:{...copy(p),latched}});
  }
  function reset(source){
    save=combustionRecord(q,source);grip=fall=null;info='';hot=0;
    p=source?.formula===formula?restore(q,source.apparatus):create(q);
    // A live sensor keeps changing after a reading was saved or cleared.
    // Restore the latch with the apparatus, even when the notebook is empty.
    latched=source?.formula===formula&&!!source.apparatus&&
      (source.apparatus.latched===true||source.apparatus.latched==null&&!!current(q,p));
    publish();
  }
  function collect(manual=false){
    if(grip||fall||!manual&&latched)return false;
    const row=current(q,p);
    if(!row){
      if(manual)info='지금은 비교 조건에 맞지 않아요. 아래 측정값과 조건을 살펴봐요.';
      return false;
    }
    latched=true;
    const notes=save.notes.slice();
    notes[row.i]={...row,type:q};
    const next=combustionRecord(q,{...save,notes});
    if(!next.notes[row.i])return false;
    if(!manual&&save.ready&&!next.ready){
      info='완성한 짝은 남겨 뒀어요. 지금 조건으로 바꾸려면 현재 측정값을 기록해요.';
      return false;
    }
    save=next;
    info='';
    if(manual)info='측정값을 수첩에 남겼어요.';
    return true;
  }
  function begin(key){
    if(grip)return false;
    const id=key==='Lift'?tools[q][0]:key==='Tilt'?'Solar':key;
    if(fall&&id!==fall.id){info='기구가 내려가고 있어요.';return false;}
    grip={key,before:p,fall,elapsed:0,changed:false};
    p=copy(p);fall=null;
    if(tools[q].includes(id))p.selected=id;
    info='';
    return true;
  }
  function changeGas(old){
    if(q===bell){
      const gap=aperture(here());
      if(gap!==p.gap){
        p.start={...p.fire};p.gap=gap;p.seconds=0;
      }
    }
    if(q===products&&sampleAt(old)!==sampleAt(here()))p.seconds=0;
  }
  function move(x,z,y){
    if(!grip||![x,z,y].every(Number.isFinite))return;
    const old=here(),{safe:v,reason}=slide(q,p,old,x,z);
    info=reason;
    const L=limits[q],h=clamp(y,L[3],L[4]);
    if(q===products&&h<collar&&old.y>=collar){
      const i=sector(v,bottles,.102);
      if(i!==-1)Object.assign(v,bottles[i]);
    }
    if(q===bell&&h<rimHeight&&old.y>=rimHeight&&dist(v,candle)<.186)Object.assign(v,candle);
    const stop=clearance(q,v);
    if(h<stop&&stop>0&&stop!==L[3]){
      info=q===products&&stop===.29?'탐침의 어깨가 병 입구에 닿았어요.':
        q===products?'유리 가장자리에 닿았어요. 병 입구 한가운데로 옮겨요.':'유리가 초에 닿았어요. 심지 위로 옮겨요.';
    }
    v.y=max(stop,h);
    if(q===grid){
      const under=overlaps(p.items,p.selected,v);
      if(under){v.y=p.items[under].y+height[under];info='다른 발전기 위예요. 빈자리에 내려놓아요.';}
    }
    if(q===bell&&v.y<.00125&&h<old.y)v.y=0;
    if(dist(old,v)>1e-8||old.y!==v.y)grip.changed=true;
    p.items[p.selected]=v;
    changeGas(old);
  }
  function preview(key,n){
    if(!grip||!Number.isFinite(n))return;
    if(coord.includes(key)){
      const pos={...here(),[key]:n/mmPerUnit(q)};
      move(pos.x,pos.z,pos.y);return;
    }
    if((q===products&&key==='temperature')||(q===grid&&['wind','light','tilt'].includes(key))){
      const v=round(clamp(n,0,{temperature:35,wind:30,light:1000,tilt:90}[key]));
      if(v!==p[key]){
        grip.changed=true;p[key]=v;
        if(q===products)p.seconds=0;
      }
    }
  }
  function dynamics(dt){
    if(!(dt>0))return;
    if(q===bell){
      p.seconds=min(p.seconds+dt,1e6);
      p.fire=burn(p.start,p.gap,p.seconds);
      p.clock+=dt;
      if(p.clock>=.25){
        const steps=Math.min(48,Math.floor(p.clock/.25));
        p.clock%=.25;
        for(let n=steps-1;n>=0;n--){
          const time=p.seconds-p.clock-n*.25;
          p.lines.push(time>0?burn(p.start,p.gap,time).oxygen:p.start.oxygen);
        }
        if(p.lines.length>48)p.lines.splice(0,p.lines.length-48);
      }
    }
    if(q===products&&sampleAt(here())!==-1)p.seconds=min(probeDelay,p.seconds+dt);
    if(q===grid&&p.wind>=3&&p.wind<25)hot=(hot+dt*Math.min(13,(p.wind-2)*.96))%(2*Math.PI);
  }
  function finish(cancelled=false){
    if(!grip)return;
    const {before,elapsed,key,changed}=grip;
    const pos=here();
    if(cancelled||q===grid&&overlaps(p.items,p.selected,pos,true)){
      info=cancelled?'잡기 전 위치로 돌렸어요. 시간이 흐른 만큼은 원래 조건으로 계산해요.':
        '빈자리가 없어요. 다른 발전기를 먼저 옮기거나 옆에 내려놓아요.';
      p=before;fall=grip.fall;grip=null;
      if(q!==grid)dynamics(elapsed);
      publish();return;
    }
    grip=null;
    if(changed)latched=false;
    if(q===grid){
      const i=sector(pos,terminals,.108);
      if(i!==-1&&!overlaps(p.items,p.selected,terminals[i],true)&&!coord.includes(key)&&key!=='Tilt'&&key!=='tilt')
        Object.assign(pos,terminals[i]);
      if(pos.y>0){
        fall={id:p.selected,v:0};return;
      }
    }
    collect();publish();
  }
  function advance(seconds){
    if(!Number.isFinite(seconds)||seconds<=0)return;
    if(fall){
      // World unit is 0.2 m. A module released off the bench falls under g.
      const a=9.80665/.2,h=here();
      h.y=max(0,h.y-fall.v*seconds-a*seconds*seconds/2);fall.v+=a*seconds;
      if(!h.y){fall=null;collect();publish();}
    }
    const dt=seconds*p.speed;
    if(grip)grip.elapsed+=dt;
    dynamics(dt);
    if(grip||fall)return;
    age+=seconds;
    if(((q===bell||q===products)&&dt>0&&collect())||(q===bell&&dt>0&&age>=1))publish();
  }
  function operate(key,n){
    if(grip)finish(true);
    if(fall)return;
    info='';
    if(key==='compare'&&pairs[q]&&Number.isInteger(n)&&pairs[q][n]){
      const comparisons=save.comparisons.slice();
      comparisons[n]=pairs[q][n][1];
      save=combustionRecord(q,{...save,comparisons});
    }else if(key==='select'&&tools[q].includes(n))p.selected=n;
    else if(key==='speed'&&rates.includes(n))p.speed=n;
    else if(key==='observe')collect(true);
    else if(key==='clear'){
      save=combustionRecord(q,null);
      latched=true;
      info='기록을 비웠어요. 기구를 조절하거나 현재 측정값을 기록하면 다시 수집해요.';
    }else if(key==='fresh'&&q===bell){
      Object.assign(p,clear());
      p.gap=aperture(here());latched=false;info='연료와 산소를 채웠어요. 덮개는 지금 위치에 있어요.';
    }else if(Number.isFinite(n)&&begin(key)){preview(key,n);finish();return;}
    publish();
  }
  reset(options.initialValue);
  return {begin,preview,move,finish,advance,operate,reset,reposition:()=>reset(save),
    active:()=>!!(grip||fall||p.speed&&(q===bell&&(p.fire.lit||p.gap!==0&&p.fire.oxygen<20.99999)||
      q===grid&&p.wind>=3&&p.wind<25||q===products&&sampleAt(here())!==-1&&p.seconds<probeDelay)),
    get state(){return {q,p,save,info,pos:here(),reading:analyse(q,p),held:grip?.key,falling:!!fall,rotor:hot};},
  };
}
