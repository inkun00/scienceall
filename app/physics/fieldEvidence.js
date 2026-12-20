// Field notebooks. Use geometry and numbers for credit, never a translated
// label, a "ready" flag, an occupied slot alone, or the order of operations.
export const town='heat-survey',rain='rain-design',river='job-tools',plan='career-plan';
export const zones=['나무 그늘','풀밭','아스팔트'];
export const blocks=[['Temp','Gauge','Camera'],['Map','Volume','Tracks'],['Climate','Engineer','Biologist']];
export const materials={
  Thermometer:'적외선 온도계',Garden:'빗물 정원',Paving:'단단한 포장',Sprayer:'강우 장치',
  Survey:'자동 레벨',Lens:'돋보기',Tester:'수온 탐침',
  Temp:'온도계',Gauge:'우량계',Camera:'생태 카메라',Map:'온도 지도',Volume:'강수량',Tracks:'발자국 사진',
  Climate:'기후 연구원',Engineer:'수자원 공학자',Biologist:'생태학자',
};
export const inventories={
  [town]:['Thermometer'],[rain]:['Garden','Paving','Sprayer'],
  [river]:['Survey','Lens','Tester'],[plan]:blocks.flat(),
};
export const questions=['그늘 쉼터를 어디에 만들까?','큰비가 온 날 얼마나 내렸을까?','물가의 발자국은 언제 생길까?'];
export const roles=['현장 조사','자료 분석','해결책 설계'];
export const assignments=[
  ['장소별 표면 온도를 같은 시각에 잴게요.','온도 지도에서 가장 뜨거운 구역을 찾을게요.','온도 지도를 보고 쉼터 위치를 제안할게요.'],
  ['매일 같은 시각에 모인 비의 깊이를 잴게요.','기록에서 비가 많이 온 날을 찾을게요.','강수량을 보고 빗물 정원 시험 조건을 정할게요.'],
  ['모래밭을 향해 카메라를 두고 일정한 간격으로 찍을게요.','사진을 시간순으로 비교해 새 자국이 나타난 때를 찾을게요.','자국이 자주 보이는 때를 피해 산책 시간을 제안할게요.'],
];
const reasons=[
  ['더운 날의 날씨 기록을','그늘 주변의 물길을','그늘 식물의 상태를'],
  ['비가 오는 시기를','물길과 배수 시설을','물에 강한 식물을'],
  ['비로 자국이 지워지는 날을','수위와 모래밭의 변화를','다른 새의 발자국 자료를'],
];
export const revision='town-1';
export const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
export const round=(v,d=3)=>Number(v.toFixed(d));
export const near=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-6;
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const bounded=(v,a,b)=>Number.isFinite(v)&&v>=a-1e-6&&v<=b+1e-6;
export const staff=[[-1.27,0,-.85],[-.66,.24,-.85]];
export const rowZ=-.32;
export const widths=[-.96,0,.96];
export const reportZ=-.693;
export const trackZ=-.217;
export const instrument={
  Thermometer:[0,.60,.754,.20,1.40],Garden:[-.64,0,.675,0,1.24],Paving:[.64,0,.675,0,1.24],
  Sprayer:[0,1.04,rowZ,.815,1.36],Survey:[-.99,.32,.754,.26,.474],
  Lens:[-.03,.14,.754,.041,.395],Tester:[.97,.015,.754,-.204,.687],
};
export function dimensions(q,id){
  const col=blocks.findIndex(group=>group.includes(id)),i=blocks[col]?.indexOf(id);
  const [x,y,z,min,max]=instrument[id]??[widths[col],.001,[-.086,.366,.819][i],.001,1.29];
  const mx=q===rain?(id==='Sprayer'?.68:1.12):q===plan?1.274:1.396;
  const mz=q===plan?1.004:q===rain?.808:1.012;
  return {home:{x,y,z},min,max,mx,mz};
}
export function inStream({x,z}){
  return x>=.66&&x<=1.35&&z>=-.844&&z<=.233;
}
export function bounds(q,id,p){
  const {min,max,mx,mz}=dimensions(q,id);
  // The telescope can travel over the level ground but not through either staff.
  const rear=q===river?-.56:id==='Sprayer'?-.666:-mz;
  const x=clamp(p.x,-mx,mx),z=clamp(p.z,rear,id==='Sprayer'?.052:mz);
  const low=id==='Tester'&&!inStream({x,z})?0:min;
  return {x:round(x),y:round(clamp(p.y,low,max)),z:round(z)};
}
const validPose=(q,id,p)=>p&&['x','y','z'].every(k=>Number.isFinite(p[k])&&near(p[k],bounds(q,id,p)[k]));
export const airTemperature=25;
export const riverTemperature=21.8;
// Illustrative clear-day snapshots, not a forecast. Row at 14 h retains
// the original school data. Linear interpolation between observation hours.
const clearDay=[[9,22,24,27],[11,25,29,36],[14,28,34,44],[16,27,32,40],[17,26,30,37]];
export function surfaceAt(i,hour){
  if(i<0||i>2)return airTemperature;
  const j=clearDay.findIndex(a=>a[0]>=hour);
  if(j===0||j<0)return clearDay[j===0?0:4][i+1];
  const a=clearDay[j-1],b=clearDay[j];
  return round(a[i+1]+(hour-a[0])/(b[0]-a[0])*(b[i+1]-a[i+1]),1);
}
export const surfaceTemperature=i=>i>=0&&i<3?surfaceAt(i,14):undefined;
export const respond=(temp,target,dt,tau)=>temp+(target-temp)*(-Math.expm1(-Math.max(0,dt)/tau));
export const irTau=.5/Math.log(20);
export const waterTau=20/Math.log(10);
function land(x,z){
  return z>=-.753&&z<=.388?widths.findIndex(cx=>Math.abs(x-cx)<=.46):-1;
}
// Distance-to-spot diameter 10:1. Same emissivity, broad-band
// blackbody approximation only for readings across an edge.
export function infrared({x,y,z},hour){
  const radius=y/20,centre=land(x,z);
  const zone=centre>=0&&Math.abs(x-widths[centre])+radius<=.46&&z-radius>=-.753&&z+radius<=.388?centre:-1;
  let target=surfaceAt(zone,hour),edge=false;
  if(zone===-1){
    let flux=0;
    for(let j=0;j<64;j++){
      const r=radius*Math.sqrt((j+.5)/64),angle=j*2.399963;
      const k=land(x+r*Math.cos(angle),z+r*Math.sin(angle));
      if(k>=0)edge=true;
      flux+=(surfaceAt(k,hour)+273.15)**4;
    }
    target=round((flux/64)**.25-273.15,2);
    if(!edge)target=airTemperature;
  }
  return {zone,edge,target,radius,height:round(y*50,1),diameter:round(radius*100,2)};
}
export const nozzleW=.78,nozzleD=.60,deck=.315,drainY=.347;
export const rainTop=x=>deck+.133-.1*x;
export function rainfall(id,litres=30,garden=1){
  const f=id==='Garden'?clamp(garden,0,1):0;
  const infiltrated=litres*(.8*f+.1*(1-f));
  return {infiltrated,runoff:litres-infiltrated};
}
export function catchment(p,percent){
  const low=Math.max(-nozzleW/2,p.x-nozzleW/2),high=Math.min(nozzleW/2,p.x+nozzleW/2);
  const overlap=Math.max(0,high-low);
  const f=overlap?clamp((nozzleW*(percent/100-.5)-low)/overlap,0,1):0;
  const coverage=overlap/nozzleW*clamp(1-Math.abs(p.z-rowZ)/nozzleD,0,1);
  return {coverage,f,fall:Math.sqrt(2*(p.y-rainTop(0))/9.81)};
}
// Uniform pulse. The transfer times from tray to lip and from lip to the
// collector keep airborne water out of the graduated volume until arrival.
export const showerSeconds=3.2,travel=.475,jetTime=.173;
export function waterBalance({amount,percent,nozzle},elapsed){
  const {fall,coverage,f}=catchment(nozzle,percent),delay=travel+jetTime;
  const end=showerSeconds+fall+delay,t=clamp(elapsed,0,end);
  const at=lag=>amount*clamp((t-lag)/showerSeconds,0,1);
  const emitted=at(0),landed=t===end?amount:at(fall);
  const caught=landed*coverage;
  const {infiltrated,runoff}=rainfall('Garden',caught,f);
  const collected=t===end?runoff:rainfall('Garden',at(fall+delay)*coverage,f).runoff;
  return {elapsed:t,end,done:t===end,fall,coverage,emitted,caught,infiltrated,runoff,collected,
    airborne:emitted-landed,missed:landed-caught,routing:runoff-collected};
}
export const bearing=(p,index)=>180/Math.PI*Math.atan2(staff[index][0]-p.x,p.z-staff[index][2]);
export function sight(p,angle){
  const angles=[0,1].map(i=>bearing(p,i));
  const aligned=angles.findIndex(v=>Math.abs(v-angle)<=2.4);
  const level=Math.abs(p.x+.96)<=.317&&Math.abs(p.z+.092)<=.336;
  const index=level?aligned:-1;
  return {angles,level,index,metres:index<0?null:round((p.y-staff[index][1])/.20,3)};
}
export function lensAt(p){
  // 0.25 m per scene unit for the close-up tools and print. u < f
  // gives an upright virtual image with linear magnification f/(f-u).
  const focus=.3,dist=Math.hypot(p.x,p.z-trackZ);
  const gain=p.y<focus?focus/(focus-p.y):null;
  const focused=p.y>=.10&&p.y<=.218;
  return {dist,focused,gain,centre:dist<=.102,height:round(25*p.y,2)};
}
export function immersion(p){
  const over=inStream(p),depth=over?Math.max(0,-.035-p.y):0;
  return {depth,over,wet:depth>=.048-1e-7,cm:round(25*depth,2)};
}

export function planAt(pose){
  const slots=widths.map(x=>inventories[plan].filter(id=>{
    const p=pose[id];
    return p&&Math.abs(p.x-x)<.31&&Math.abs(p.z-reportZ)<.19;
  }));
  const ids=slots.map((row,i)=>row.length===1&&pose[row[0]].y<.009&&blocks[i].includes(row[0])?row[0]:null);
  return {slots,ids,stack:slots.some(a=>a.length>1),
    wrong:slots.some((a,i)=>a.some(id=>!blocks[i].includes(id)))};
}
export function proposal(pose,{topic,role}){
  const board=planAt(pose),[device,proof,expert]=board.ids;
  const t=blocks[0].indexOf(device),e=blocks[1].indexOf(proof),c=blocks[2].indexOf(expert);
  const mixed=(t>=0&&e>=0&&t!==e)||(topic>=0&&(t>=0&&t!==topic||e>=0&&e!==topic));
  const entries=[questions[topic],materials[device],materials[proof],materials[expert],roles[role]].map(s=>s||'');
  const ready=entries.every(Boolean)&&!mixed;
  const task=assignments[topic]?.[role];
  const message=ready?entries[0]+' '+materials[device]+' 조사로 '+materials[proof]+' 자료를 모아요. '+
    materials[expert]+'에게 '+reasons[topic][c]+' 부탁해요. 나는 '+task:'';
  return {...board,mixed,entries,ready,message,task};
}
const allowed=(v,lo,hi,otherwise)=>integer(v,lo,hi)?v:otherwise;
export function preferences(settings){
  return {
    hour:allowed(settings?.hour,9,17,14),amount:allowed(settings?.amount,5,60,30),
    garden:allowed(settings?.garden,0,100,100),angle:allowed(settings?.angle,-180,180,0),
    topic:allowed(settings?.topic,-1,2,-1),role:allowed(settings?.role,-1,2,-1),
  };
}
export function siteLabel(q,i,d){
  if(!d||d.q!==q||!Number.isFinite(d.seconds)||d.seconds<0)return '';
  const p=d.point;
  if(q===town){
    if(!validPose(q,'Thermometer',p)||!integer(d.hour,9,17)||d.seconds<.5)return '';
    const s=infrared(p,d.hour);
    if(i!==s.zone||!near(d.temperature,s.target))return '';
    return d.hour+'시 · 거리 '+s.height+' cm · 표면 '+s.target.toFixed(1)+' °C';
  }
  if(q===rain){
    if(!['Garden','Paving'].includes(d.id)||d.id==='Paving'&&d.percent!==0||
       !integer(d.percent,0,100)||!integer(d.amount,5,60)||!validPose(q,'Sprayer',d.nozzle)||
       !validPose(q,d.id,p)||!near(p.x,0)||!near(p.z,rowZ)||!near(p.y,deck))return '';
    const f=waterBalance(d,d.seconds);
    if(!f.done||!near(f.coverage,1)||!near(f.collected,d.collected)||!near(f.infiltrated,d.soil))return '';
    return d.amount+' L · 정원 '+d.percent+'% · 침투 '+round(d.soil)+' L · 유출 '+round(d.collected)+' L';
  }
  if(q===river){
    const id=['Survey','Survey','Lens','Tester'][i];
    if(!id||id!==d.id||!validPose(q,id,p)||d.seconds<.24)return '';
    if(i<=1){
      if(!integer(d.angle,-180,180))return '';
      const a=sight(p,d.angle);
      if(a.index!==i||!near(a.metres,d.metres))return '';
      return '표척 '+(i?'B':'A')+' '+a.metres.toFixed(3)+' m · 기기 높이 '+(p.y/.2).toFixed(3)+' m';
    }
    if(i===2){
      const a=lensAt(p);
      if(!a.focused||!a.centre||!near(a.gain,d.gain))return '';
      return '앞 세 갈래와 뒤 한 갈래 · '+a.gain.toFixed(2)+'배 · 거리 '+a.height+' cm';
    }
    const a=immersion(p);
    if(!a.wet||d.seconds<2||!near(d.temperature,riverTemperature))return '';
    return '수온 '+riverTemperature+' °C · 잠긴 길이 '+a.cm+' cm · '+(d.seconds*10).toFixed(1)+'초';
  }
  return '';
}
function mismatch(q,notes){
  const [a,b]=notes;
  if(q===river&&a&&b)return ['x','y','z'].some(k=>!near(a.point[k],b.point[k]));
  if(q===town){
    const first=notes.find(Boolean);
    return notes.some(d=>d&&(d.hour!==first.hour||d.point.y!==first.point.y));
  }
  return q===rain&&!!(a&&b&&(a.amount!==b.amount||a.percent===b.percent));
}
export function fieldRecord(q,value){
  const current=value?.revision===revision&&value?.q===q;
  const ids=inventories[q],pose={};
  for(const id of ids){
    const p=current&&value.pose?.[id];
    pose[id]=validPose(q,id,p)?bounds(q,id,p):dimensions(q,id).home;
  }
  const cfg=preferences(current&&value.cfg);
  const selected=current&&ids.includes(value.selected)?value.selected:ids[0];
  const prior=value?.previous??(!current&&value?.entries);
  const previous=Array.isArray(prior)?prior.slice(0,5).map(s=>typeof s==='string'?s.slice(0,196):''):[];
  const base={q,revision,pose,cfg,selected,...(previous.some(Boolean)&&{previous})};
  if(q===plan){
    const {entries,ready,mixed}=proposal(pose,cfg);
    return {...base,entries,notes:[],ready,mixed};
  }
  const notes=Array.from({length:q===town?3:q===rain?2:4},(_,i)=>{
    const d=current&&value.notes?.[i];
    return siteLabel(q,i,d)?d:null;
  });
  const entries=notes.map((d,i)=>siteLabel(q,i,d)),mixed=mismatch(q,notes);
  const result={...base,entries,notes,ready:!mixed&&entries.every(Boolean),mixed};
  if(q===rain&&current){
    const r=value.run;
    if(r&&['Garden','Paving'].includes(r.id)&&r.amount===cfg.amount&&
       r.percent===(r.id==='Paving'?0:cfg.garden)&&near(pose[r.id].x,0)&&near(pose[r.id].z,rowZ)&&
       near(pose[r.id].y,deck)&&validPose(q,'Sprayer',r.nozzle)&&
       ['x','y','z'].every(k=>near(pose.Sprayer[k],r.nozzle[k]))&&bounded(r.elapsed,0,5)){
      const {id,amount,percent,nozzle,elapsed}=r;
      const balance=waterBalance(r,elapsed);
      result.run={id,amount,percent,nozzle:{...nozzle},elapsed:balance.elapsed,
        paused:!balance.done&&!!r.paused,stopped:!balance.done&&!!r.stopped};
    }
  }
  return result;
}
