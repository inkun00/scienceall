export { sunPath } from './g6Term1BUnit3d.js';

export const lessons = {
  'solar-shadow': ['태양 고도와 그림자 재기', '태양시 손잡이를 움직여 8시, 12시, 16시 눈금 위에서 각각 놓으세요.', ['8시', '12시', '16시']],
  daylength: ['계절별 남중 고도와 낮 길이', '지구를 네 계절 받침에 놓아 보세요.', ['봄', '여름', '가을', '겨울']],
  'heating-angle': ['같은 빛을 받는 두 지표', '램프를 손으로 움직여 각도를 바꾸고, 두 지표에 같은 시간 동안 비춰 보세요.', ['왼쪽 지표 중심의 온도 변화', '오른쪽 지표 중심의 온도 변화']],
  'axis-tilt': ['자전축과 계절 변화', '각 지구본을 여름과 겨울 받침에 모두 놓아 보세요.', ['23.5° 여름', '23.5° 겨울', '0° 여름', '0° 겨울']],
  'material-change': ['표본의 변화 전후', '렌즈를 각 표본대에 놓고 확대 화면에서 변화 전후를 비교하세요.', ['얼음과 물', '철과 종이']],
  'oxygen-cover': ['덮개 속 가상 불꽃', '가상 촛불을 덮으세요. 덮개를 위아래로 끌어 틈을 바꾸고 놓으세요. 꺼지면 옆으로 치우세요.', ['틈을 열었을 때', '완전히 덮었을 때', '꺼진 뒤 열었을 때']],
  products: ['연소 전후 기체 분석', '두 시료병에 탐침을 놓고 물방울과 석회수 반응을 비교하세요.', ['연소 전', '연소 후']],
  'air-impact': ['같은 밝기로 마을 비추기', '두 자리에 발전기를 놓으세요. 화석 전원을 청정 전원으로 바꿔 보세요.', ['화석 전원 포함', '청정 전원만']],
};
export const toolsByQuest = {
  'solar-shadow': ['Time'], daylength: ['Earth'], 'heating-angle': ['Lamp'],
  'axis-tilt': ['Tilted', 'Straight'], 'material-change': ['Lens'],
  'oxygen-cover': ['Cover'], products: ['Probe'], 'air-impact': ['Fossil', 'Solar', 'Wind'],
};
export const stationLabels = {
  'solar-shadow': [], daylength: lessons.daylength[2], 'heating-angle': [],
  'axis-tilt': ['여름', '겨울'], 'material-change': lessons['material-change'][2],
  'oxygen-cover': ['촛불'], products: lessons.products[2], 'air-impact': ['발전기 1', '발전기 2'],
};
export function record(quest, value) {
  const entries = quest==='heating-angle' ? heatingObservationEntries(value?.heat) :
    lessons[quest][2].map((_, i) => typeof value?.entries?.[i] === 'string' ? value.entries[i] : '');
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
  const declination = Math.asin(Math.max(-1,Math.min(1,towardSun))*Math.sin(tilt*rad))/rad;
  return {
    altitude: 90 - Math.abs(37.5 - declination),
    daylight: 24 / Math.PI * Math.acos(-Math.tan(37.5 * rad) * Math.tan(declination * rad)),
  };
}

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export const HEATING_AMBIENT=20;
export const HEATING_ARC_RADIUS=.72;
export const HEATING_ANGLES=[15,90];
export const HEATING_MIN_TIME=2;
export const HEATING_START_TOLERANCE=.05;
const HEATING_COOLING=.085, HEATING_K=1/500, HEATING_DIFF=5;
const distanceOf=t=>t.distance??1;
// At 1.4×, the smallest allowed beam difference (85° vs 90°) gives
// 0.00388 °C/s. Limit extra cooling to 0.085 × 0.04 = 0.0034 °C/s.
const startTolerance=t=>distanceOf(t)>1 ? .04 : HEATING_START_TOLERANCE;
const validHeatingTrial=t=>t && (t.plate===0||t.plate===1) &&
  [t.angle,t.start,t.elapsed,t.end].every(Number.isFinite) &&
  Number.isFinite(distanceOf(t))&&distanceOf(t)>=1&&distanceOf(t)<=1.4&&t.angle>=15&&t.angle<=90&&t.elapsed>=HEATING_MIN_TIME-1e-8&&
  Math.abs(t.start-HEATING_AMBIENT)<=startTolerance(t);

function validHeatingPair(a,b){
  return validHeatingTrial(a)&&validHeatingTrial(b)&&a.plate!==b.plate&&distanceOf(a)===distanceOf(b)&&
    Math.abs(a.start-b.start)<=startTolerance(a)&&
    Math.abs(a.angle-b.angle)>=HEATING_DIFF&&Math.abs(a.elapsed-b.elapsed)<1e-7;
}
export function heatingObservationEntries(value) {
  const ref=value?.reference, pair=value?.matched;
  const entries=['',''];
  const format=t=>(distanceOf(t)===1?'':'거리 '+t.distance.toFixed(2)+'배 · ')+t.angle.toFixed(1)+'° · '+t.elapsed.toFixed(1)+'초 · '+t.start.toFixed(1)+' → '+t.end.toFixed(1)+' °C (+'+(t.end-t.start).toFixed(1)+' °C)';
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
    state.angles[state.selected]=a;state.aligned=aligned;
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
export function materialChange(sample) {
  if (sample === 'ice') return { newSubstance: false, evidence: '얼음 → 물 · 상태가 변해도 같은 물질' };
  return { newSubstance: true, evidence: sample === 'iron' ? '철 → 산화 철' : '종이 → 재와 기체' };
}
export const freshCandle = () => ({ oxygen: 21, lit: true });
export function stepCandle({ oxygen, lit }, cover, seconds) {
  const supply = typeof cover==='number' ? clamp(cover,0,1) : cover === 'sealed' ? 0 : cover === 'ajar' ? 1 : 3;
  const consumption = lit && cover !== 'open' ? 1.2 : 0;
  if(!(seconds>0 && Number.isFinite(seconds)))return {oxygen,lit};
  // Integrate dO/dt = supply*(21-O)-consumption until extinction.
  // Use the remaining time for ventilation without consumption.
  const deficit=consumption-6*supply;
  if(lit && deficit>0){
    const crossing=supply?Math.log1p((oxygen-15)*supply/deficit)/supply:(oxygen-15)/consumption;
    if(seconds+1e-10>=crossing)
      return {oxygen:21-6*Math.exp(-supply*Math.max(0,seconds-crossing)),lit:false};
  }
  const dt=supply?-Math.expm1(-supply*seconds)/supply:seconds;
  return {oxygen:clamp(oxygen+dt*(supply*(21-oxygen)-consumption),15,21),lit};
}
export function gasSample(after) {
  const water = after ? 4 : 1, co2 = after ? 3 : 0.04;
  return { water, co2, droplets: water >= 2, cloudy: co2 >= 1 };
}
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
