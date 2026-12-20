import { seasonRecord,isSeason,daylight } from './seasonBench.js';
import { lessons as combustionLessons,combustionRecord } from './combustionReadings.js';
export { freshCandle,stepCandle,gasSample } from './combustionReadings.js';
export { sunPath } from './g6Term1BUnit3d.js';

export const lessons = {
  'solar-shadow': ['태양 고도·그림자·기온 재기', '같은 막대로 8·12·14·16시에 고리를 그림자 끝에 맞춰요. 고도와 기온이 가장 높은 때를 비교해요.', ['8시', '12시', '14시', '16시']],
  daylength: ['계절별 남중 고도와 낮 길이', '지구본을 네 계절 자리에 옮겨요. 북위 37.5°에서 남중 고도와 낮 길이를 비교하세요.', ['봄', '여름', '가을', '겨울']],
  'heating-angle': ['같은 빛을 받는 두 지표', '램프를 손으로 움직여 각도를 바꾸고, 두 지표에 같은 시간 동안 비춰 보세요.', ['왼쪽 지표 중심의 온도 변화', '오른쪽 지표 중심의 온도 변화']],
  'axis-tilt': ['자전축과 계절 변화', '지구본을 여름과 겨울 자리에 놓아요. 북위 37.5°에서 축을 23.5°와 0°로 바꿔 남중 고도와 낮 길이를 비교해요.', ['23.5° 여름', '23.5° 겨울', '0° 여름', '0° 겨울']],
  ...combustionLessons,
};
export const toolsByQuest = {
  'solar-shadow': ['Time'], daylength: ['Earth'], 'heating-angle': ['Lamp'],
  'axis-tilt': ['Tilted', 'Straight'], 'material-change': ['Lens'],
  'oxygen-cover': ['Cover'], products: ['Probe'], 'air-impact': ['Fossil', 'Solar', 'Wind'],
};
export const stationLabels = {
  'solar-shadow': [], daylength: lessons.daylength[2], 'heating-angle': [],
  'axis-tilt': ['여름', '겨울'], 'material-change': ['얼음과 물', '철과 종이'],
  'oxygen-cover': ['촛불'], products: lessons.products[2], 'air-impact': ['발전기 1', '발전기 2'],
};
export function record(quest, value) {
  if(!isSeason(quest))return combustionRecord(quest,value);
  if(quest!=='heating-angle')return seasonRecord(quest,value);
  const entries=heatingObservationEntries(value?.heat);
  const old = value?.entries;
  const previous = quest==='heating-angle' && (value?.previous ??
    (Array.isArray(old) && old.some((v,i)=>v && !entries[i]) ? old : undefined));
  return { entries, ...(previous && {previous}), ready: entries.every(Boolean) };
}
const solarTickSpacing = .78;
const solarSnapRadius = .04;
export function solarShadowDial(x) {
  const position = Math.max(-solarTickSpacing, Math.min(solarTickSpacing, x));
  const tick = Math.round(position / solarTickSpacing) || 0;
  return Math.abs(position - tick * solarTickSpacing) < solarSnapRadius
    ? { position: tick * solarTickSpacing, tick: tick + 1 }
    : { position, tick: null };
}
export function createSolarShadowGesture() {
  let gesture;
  return {
    begin(position) { gesture = { start: position, position, tick: null, moved: false }; },
    move(x) {
      if (!gesture || !Number.isFinite(x)) return null;
      const dial = solarShadowDial(x);
      gesture.position = dial.position;
      gesture.tick = dial.tick;
      gesture.moved ||= Math.abs(dial.position - gesture.start) >= solarSnapRadius;
      return dial.position;
    },
    end(cancelled = false) {
      if (!gesture) return null;
      const { start, position, tick, moved } = gesture;
      gesture = undefined;
      return cancelled ? { position: start, tick: null } : { position, tick: moved ? tick : null };
    },
    reset() { gesture = undefined; },
  };
}
const rad = Math.PI / 180;
export function season(index, tilt = 23.5) {
  return orbitReading([0,1,0,-1][index],tilt);
}
// Horizontal unit vector from Earth toward Sun projected onto the tilt plane.
export function orbitReading(towardSun, tilt) {
  const {altitude,daylight:hours}=daylight(37.5,tilt,towardSun);
  return {altitude,daylight:hours};
}

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export const HEATING_AMBIENT=20;
export const HEATING_ARC_RADIUS=.72;
export const HEATING_ANGLES=[15,90];
export const HEATING_MIN_TIME=2;
export const HEATING_START_TOLERANCE=.05;
const HEATING_COOLING=.085, HEATING_K=1/500, HEATING_DIFF=5;
const distanceOf=t=>t.distance??1;
// The regular scale reads hundredths. Old trials may carry a finer span.
function calibratedValue(value,digits){
  const text=value.toFixed(digits);
  return Number(text)===value?text:String(value);
}
export const heatDistance=d=>calibratedValue(d,2);
export const heatAngle=a=>calibratedValue(a,1);
// At 1.4×, the smallest allowed beam difference (85° vs 90°) gives
// 0.00388 °C/s. Limit extra cooling to 0.085 × 0.04 = 0.0034 °C/s.
const startTolerance=t=>distanceOf(t)>1 ? .04 : HEATING_START_TOLERANCE;
function finalTemperatureMatches(t){
  const beam=heatingBeam(t.angle,true,distanceOf(t));
  const end=heatPlateStep(t.start,beam.irradiance,t.elapsed);
  // Early fixed-distance logs kept hundredths, with an implied unit distance.
  return Math.abs(t.end-end)<1e-7||(distanceOf(t)===1&&t.end===Number(end.toFixed(2)));
}
const validHeatingTrial=t=>t && (t.plate===0||t.plate===1) &&
  [t.angle,t.start,t.elapsed,t.end].every(Number.isFinite) &&
  Number.isFinite(distanceOf(t))&&distanceOf(t)>=1&&distanceOf(t)<=1.4&&t.angle>=15&&t.angle<=90&&t.elapsed>=HEATING_MIN_TIME-1e-8&&
  Math.abs(t.start-HEATING_AMBIENT)<=startTolerance(t) &&
  finalTemperatureMatches(t);

function validHeatingPair(a,b){
  return validHeatingTrial(a)&&validHeatingTrial(b)&&a.plate!==b.plate&&distanceOf(a)===distanceOf(b)&&
    Math.abs(a.start-b.start)<=startTolerance(a)&&
    Math.abs(a.angle-b.angle)>=HEATING_DIFF&&Math.abs(a.elapsed-b.elapsed)<1e-7;
}
export function heatingObservationEntries(value) {
  const ref=value?.reference, pair=value?.matched;
  const entries=['',''];
  const format=t=>(distanceOf(t)===1?'':'거리 '+heatDistance(t.distance)+'배 · ')+heatAngle(t.angle)+'° · '+t.elapsed.toFixed(2)+'초 · '+t.start.toFixed(2)+' → '+t.end.toFixed(2)+' °C (+'+(t.end-t.start).toFixed(4)+' °C)';
  if(validHeatingTrial(ref)) entries[ref.plate]=format(ref);
  if(validHeatingPair(ref,pair)) entries[pair.plate]=format(pair);
  return entries;
}
export function heatingBeam(angle,active=true,distance=1) {
  const projection=Math.sin(clamp(angle,...HEATING_ANGLES)*rad);
  return {projection, area:distance**2/projection, irradiance:active?1000*projection/distance**2:0};
}
// Read equal-size sensor patches at the centre, not the whole illuminated area.
// Plate conduction is not modelled; the loss term transfers heat to ambient air.
export function heatPlateStep(temp,irradiance,seconds){
  const equilibrium=HEATING_AMBIENT+HEATING_K*irradiance/HEATING_COOLING;
  return temp+(equilibrium-temp)*(-Math.expm1(-HEATING_COOLING*seconds));
}
export function createHeatingBench(value) {
  const restoredTemps=Array.isArray(value?.temperatures)&&value.temperatures.length===2&&value.temperatures.every(Number.isFinite);
  const reference=validHeatingTrial(value?.reference)?{...value.reference}:null;
  const matched=validHeatingPair(reference,value?.matched)?{...value.matched}:null;
  const state={
    distance:Number.isFinite(value?.distance)?clamp(value.distance,1,1.4):1,
    angles:[0,1].map(i=>Number.isFinite(value?.angles?.[i])?clamp(value.angles[i],...HEATING_ANGLES):55),
    temperatures:restoredTemps?value.temperatures.map(t=>clamp(t,HEATING_AMBIENT,HEATING_AMBIENT+24)):[HEATING_AMBIENT,HEATING_AMBIENT],
    selected:value?.selected===1?1:0, power:false, aligned:value?.aligned!==false,
    illuminated:[0,1].map(i=>Number.isFinite(value?.illuminated?.[i])?Math.max(0,value.illuminated[i]):0),
    reference, matched, active:null
  };
  const angle=()=>state.angles[state.selected];
  const finish=(t,elapsed,end)=>({plate:t.plate,distance:t.distance,angle:t.angle,start:t.start,elapsed,end});
  function select(plate){
    if((plate!==0&&plate!==1)||plate===state.selected)return;
    state.selected=plate;state.aligned=true;
  }
  function setAim(next,aligned,distance=state.distance){
    if(Number.isFinite(distance))state.distance=clamp(distance,1,1.4);
    const a=Number.isFinite(next)?clamp(next,...HEATING_ANGLES):angle();
    state.angles[state.selected]=a;state.aligned=!!aligned;
  }
  function step(seconds){
    if(!(Number.isFinite(seconds)&&seconds>0)) return;
    const lit=state.power&&state.aligned, chosen=state.selected, t=state.active;
    const beam=heatingBeam(angle(),lit,state.distance);
    if(t && (!lit||t.distance!==state.distance||t.plate!==chosen||Math.abs(t.angle-angle())>1e-7))t.valid=false;
    if(lit){
      state.illuminated[chosen]+=seconds;
      if(t?.valid){
        const end=t.elapsed+seconds, ref=state.reference;
        if(ref&&t.plate!==ref.plate&&!t.sample&&end>=ref.elapsed-1e-8){
          const endTemp=heatPlateStep(state.temperatures[chosen],beam.irradiance,Math.max(0,ref.elapsed-t.elapsed));
          t.sample=finish(t,ref.elapsed,endTemp);
        }
        t.elapsed=end;
      }
    }
    state.temperatures.forEach((temp,i)=>{
      state.temperatures[i]=heatPlateStep(temp,lit&&i===chosen?beam.irradiance:0,seconds);
    });
  }
  function togglePower(){
    state.power=!state.power;
    if(state.power){
      state.active={distance:state.distance,plate:state.selected,angle:angle(),start:state.temperatures[state.selected],elapsed:0,valid:state.aligned,sample:null};
      return 'power-on';
    }
    const trial=state.active;state.active=null;
    if(!trial?.valid)return 'unstable';
    if(trial.elapsed<HEATING_MIN_TIME-1e-8)return 'too-short';
    if(!state.reference){
      if(Math.abs(trial.start-HEATING_AMBIENT)>startTolerance(trial))return 'warm';
      state.reference=finish(trial,trial.elapsed,state.temperatures[trial.plate]);
      return 'reference';
    }
    if(trial.plate===state.reference.plate)return 'same-plate';
    if(Math.abs(trial.start-HEATING_AMBIENT)>startTolerance(trial) ||
      Math.abs(trial.start-state.reference.start)>startTolerance(trial))return 'warm';
    if(trial.distance!==distanceOf(state.reference))return 'distance';
    if(Math.abs(trial.angle-state.reference.angle)<HEATING_DIFF)return 'angle';
    if(!trial.sample)return 'need-time';
    state.matched=trial.sample;
    return 'matched';
  }
  function snapshot(){
    const {angles,temperatures,illuminated,selected,power,aligned,reference,matched,active}=state;
    return {distance:state.distance,angles:[...angles],temperatures:[...temperatures],illuminated:[...illuminated],selected,power,aligned,reference,matched,
      elapsed:active?.valid?active.elapsed:0,comparable:active?.valid??true,
      sampleReady:!!(active?.valid&&active.sample&&validHeatingPair(reference,active.sample))};
  }
  return {state,select,setAim,step,togglePower,snapshot};
}

// A telescoping arm is free to travel past the calibrated graduation.
// The cut-out opens there. D is the distance divided by the reference span.
// Restoring a saved arm is not a drag. Apply only the mechanical limits:
// rounding either coordinate can even turn a dark, off-scale pose into a lit one.
function boundedArm(angle,distance){
  angle=clamp(angle,7,111);
  distance=clamp(distance,.6,1.56);
  return {angle,distance,aligned:angle>=15&&angle<=90&&distance>=1&&distance<=1.4};
}
export function armPose(angle,d,detent=false,reference=1,fixedDistance=false){
  const snap=(x,target,t)=>detent&&Math.abs(target-x)<t?target:x;
  angle=clamp(snap(snap(angle,15,5),90,6),7,111);
  angle=Math.round(angle*10)/10;
  if(!fixedDistance){
    // A saved graduation takes priority over a nearby mechanical stop.
    d=detent&&Math.abs(d-reference)<.041?reference:snap(snap(d,1,.032),1.4,.032);
  }
  if(!fixedDistance&&(!detent||d!==reference))d=Math.round(d*100)/100;
  return boundedArm(angle,d);
}
export const heatModes=[0,.5,1,2,4];
export function radiantTrial(source,emit){
  let lab,arm,history,rate,previous,hold,pending=0,message='';
  function pose(){
    const {angles,distance,selected}=lab.state;
    return arm??{angle:angles[selected],distance,aligned:true};
  }
  function save(force=false){
    if(hold||!force&&pending<.45)return;
    const heat={...lab.snapshot(),arm,rate};
    const data={...record('heating-angle',{heat,previous}),heat};
    pending=0;
    const key=JSON.stringify(data);
    if(force||history!==key){history=key;emit?.(data);}
  }
  function reset(data){
    hold=null;
    lab=createHeatingBench(data?.heat);
    previous=record('heating-angle',data).previous;arm=null;
    const s=data?.heat;
    if(s?.aligned===false){
      const a=s.arm;
      arm=a&&Number.isFinite(a.angle)&&Number.isFinite(a.distance)?boundedArm(a.angle,a.distance):armPose(12,.8);
      if(arm.aligned)arm=armPose(12,.8);
    }
    rate=heatModes.includes(s?.rate)?s.rate:1;
    message=s?.power?'전원 꺼짐 · 다시 켜면 새로 시간을 재요.':'';
    pending=0;save(true);
  }
  function aim(angle,distance,drag=false,match=false){
    if(![angle,distance].every(Number.isFinite))return;
    // The pointer pivots. Only the lamp and the sleeve can telescope.
    // Keep the exact span captured on pickup, even beyond the scale.
    const fixed=hold?.id==='Needle'||hold?.id==='angle';
    if(fixed)distance=hold.a?.distance??hold.lab.distance;
    let a=match?boundedArm(angle,distance):armPose(angle,distance,drag&&!fixed,lab.state.reference?.distance??1,fixed);
    if(hold?.id==='Extend'||hold?.id==='distance'){
      const initial=hold.a?.angle??hold.lab.angles[hold.lab.selected];
      a=boundedArm(initial,a.distance);
    }
    arm=a.aligned?null:a;
    lab.setAim(a.angle,a.aligned,a.distance);
  }
  function begin(id){
    if(hold)return false;
    const t=lab.state.active;
    hold={id,a:arm,elapsed:0,lab:{...lab.state,angles:[...lab.state.angles],temperatures:[...lab.state.temperatures],
      illuminated:[...lab.state.illuminated],active:t?{...t}:null}};
    message='';return true;
  }
  function finish(cancel){
    if(!hold)return;
    if(cancel){
      arm=hold.a;
      // Restore the previous arm. A lit plate still received energy while
      // the observer was holding it, even if the displacement is cancelled.
      Object.assign(lab.state,hold.lab);
      lab.step(hold.elapsed);
      message='조작을 취소했어요. 온도는 원래 조건에서 지난 시간만큼 변했어요.';
    }else if(arm)message='눈금 밖에서는 램프가 꺼져요. 각도 15~90°와 거리 1~1.4배 안으로 돌려요.';
    else if(lab.state.active&&!lab.state.active.valid)message='unstable';
    hold=null;save(true);
  }
  function preview(key,v){
    if(!Number.isFinite(v)||!hold)return;
    const p=pose();
    if(key==='angle')aim(v,p.distance);
    if(key==='distance')aim(p.angle,v);
  }
  function operate(key,n){
    if(hold)finish(true);
    message='';
    const s=lab.state,p=pose();
    if(key==='plate'&&(n===0||n===1)){
      if(n!==s.selected){lab.select(n);arm=null;}
    }else if(key==='power')message=lab.togglePower();
    else if(key==='rate'&&heatModes.includes(n))rate=n;
    else if(key==='match')aim(clamp(p.angle,15,90),s.reference?.distance??1,false,true);
    else if(key==='angle'||key==='distance'){
      begin(key);preview(key,n);finish(false);return;
    }else if(key==='new'){
      const {distance,selected,angles,aligned,reference,matched}=s;
      lab=createHeatingBench({selected,distance,angles,aligned,reference,matched});
      message='두 지표를 20 °C인 새 판으로 교체했어요. 비교 기록은 남았어요.';
    }else if(key==='clear'){
      const heat=lab.snapshot();
      previous=null;lab=createHeatingBench({...heat,reference:null,matched:null});
      message='비교 기록을 비웠어요. 판의 온도와 기구 위치는 그대로예요.';
    }
    save(true);
  }
  function advance(seconds){
    if(!Number.isFinite(seconds)||seconds<=0||!rate)return;
    const dt=seconds*rate;
    if(hold)hold.elapsed+=dt;
    lab.step(dt);pending+=seconds;
    if(!lab.state.power&&lab.state.temperatures.every(t=>t<20.0005)){
      if(lab.state.temperatures.some(t=>t!==20)){lab.state.temperatures=[20,20];save(true);}
    }else save();
  }
  reset(source);
  return {begin,aim,preview,finish,operate,advance,reset,
    get active(){return !!(hold||rate&&(lab.state.power||lab.state.temperatures.some(t=>t>20.0005)));},
    get state(){
      const heat=lab.snapshot();
      return {...heat,rate,held:hold?.id,arm:pose(),message,reading:heatingBeam(pose().angle,heat.power&&heat.aligned,pose().distance)};
    }};
}

export function materialChange(sample) {
  if (sample === 'ice') return { newSubstance: false, evidence: '얼음 → 물 · 상태가 변해도 같은 물질' };
  return { newSubstance: true, evidence: sample === 'iron' ? '철 → 산화 철' : '종이 → 재와 기체' };
}
// Legacy worksheet assumes two equal 5 Wh sources. The adjustable
// generation bench uses supply() and an explicit fuel emission factor.
export function generation(sources) {
  const energy = sources.length * 5;
  const emissions = sources.filter(s => s === 'Fossil').length * 5 * 0.84;
  return { brightness: Math.min(100, energy * 10), emissions, target: energy >= 10 };
}

export function createSupport(rapier, world, {x,y,z}) {
  return world.createCollider(rapier.ColliderDesc.cuboid(.17,.015,.17).setTranslation(x,y-.015,z));
}
export function createFoot(rapier, world, body) {
  // Movable group origins are at the bottom face of their base.
  return world.createCollider(rapier.ColliderDesc.cuboid(.085,.018,.085).setTranslation(0,.018,0)
    .setCollisionGroups(0x00020001), body);
}
