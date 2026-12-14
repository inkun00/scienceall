export const lessons = {
  dissolve: ['보이지 않는 설탕의 질량', '비커를 저울에 둔 채 설탕을 부으세요. 질량이 기록되면 막대를 물속에서 좌우로 저으세요.', ['붓기 전', '알갱이가 남았을 때', '저어 다 녹인 뒤']],
  'solute-type': ['소금과 설탕이 녹는 양', '물 100 g씩에 소금과 설탕을 따로 같은 양만큼 넣고 저으세요. 어느 비커에 무엇을 넣을지 정해 보세요.', ['소금 · 물 100 g', '설탕 · 물 100 g']],
  temperature: ['가열판 위의 설탕 용액', '설탕 한 컵을 넣고 가열판 손잡이를 20 °C와 80 °C로 맞춰 수온과 남은 양을 비교해요. 어느 온도부터든 좋아요.', ['낮은 수온', '높은 수온']],
  concentration: ['소금물의 진하기 맞추기', '소금 약 16 g을 붓고 컵을 쟁반에 놓으세요. 첫 진하기가 기록되면 주사기 손잡이를 왼쪽으로 한 번 밀어 물을 더하세요.', ['물을 더하기 전', '물을 더한 뒤']],
  compare: ['빨대 비중계로 비교하기', '어느 쪽부터든 비커 한가운데 빨대 비중계를 놓고 손을 떼세요. 두 수면에서 읽은 눈금을 비교해요.', ['묽은 소금물 · 2 %', '진한 소금물 · 24 %']],
  muscles: ['관절을 움직이는 두 고무줄', '두 손잡이를 하나씩 내 쪽으로 끝까지 당겼다가 놓으세요. 어느 고무줄이 짧아지나요?', ['굽히기 (빨강)', '펴기 (파랑)']],
  digestion: ['음식이 지나는 네 정거장', '노란 원 안을 잡고 음식 모형을 입, 위, 작은창자, 큰창자 위에 차례로 놓으세요.', ['입', '위', '작은창자', '큰창자']],
  breathing: ['고무막과 풍선 호흡 모형', '눈높이에서 고무막(가로막)을 끝까지 내렸다 올리며 두 풍선(폐)을 관찰하세요. 부피는 모형의 예시 값이에요.', ['들숨', '날숨']],
  circulation: ['심장 옆 혈액 순환 지도', '휴식에서 손잡이를 눌렀다 놓으세요. 모형이 한 번 호흡하는 동안 심장과 노란 화살표를 보세요. 기록이 뜨면 걷기, 달리기에서도 해 보세요.', ['휴식', '걷기', '달리기']],
  excretion: ['콩팥에서 갈라지는 두 길', '탐침은 모형에서 각 기관의 설명을 여는 도구예요. 초록 손잡이를 끌어 흰 끝을 동그라미가 뜬 곳에 대고 놓으세요.', ['콩팥', '혈액으로 돌아가는 길', '콩팥 가에서 나온 오줌', '콩팥 나에서 나온 오줌']],
};
export const soluteComparisonTolerance = .5; // Grams; continuous pouring is not a discrete dose.
export const soluteComparisonMinimum = 40; // Enough to exceed the salt capacity in this setup.
export const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
export const totalMass=(water,solute)=>water+solute;
// Approximate grams per 100 g water at 20, 40, 60 and 80 °C.
const curves={salt:[36,36.5,37.3,38.4],sugar:[204,238,287,362]};
export function capacity(kind,water,temperature=20) {
  const t=clamp((temperature-20)/20,0,3), i=Math.min(2,Math.floor(t)), c=curves[kind];
  return water/100*(c[i]+(c[i+1]-c[i])*(t-i));
}
export const concentration=(water,dissolved)=>100*dissolved/(water+dissolved);
import { brineDensity } from './g5SolutionVolume.js';
export { brineDensity };
export const floatHeight=.42,floatDensity=860,surface=.49;
export const immersion=density=>floatHeight*floatDensity/density;
export function buoyancy(y,density,mass) {
  const depth=clamp(surface-y+floatHeight/2,0,floatHeight);
  return mass*9.81*density*depth/(floatDensity*floatHeight);
}
export const elbowAngle=flex=>165-110*clamp(flex,0,1);
export const digestion=[['씹어서 침과 섞임',.85],['위액과 섞임',.68],['영양소 흡수',.45],['남은 물 일부 흡수',.32]];
export const foodRadius=station=>.06+.05*(digestion[station]?.[1]??1);
export function breath(stroke) {
  const chest=1+.25*clamp(stroke,0,1);
  const pressure=101.3/chest; // Sealed chamber pressure before balloon expansion.
  return {chest,pressure,lung:1+(101.3-pressure)*.035};
}
const balloonReading=stroke=>'풍선 부피 '+breath(stroke).lung.toFixed(2)+'배';
export const rates=[[75,16],[105,24],[145,36]];
export const breathSeconds=load=>60/rates[load][1];
export const modelRate=load=>'모형 · 분당 심박 '+rates[load][0]+'회 · 호흡 '+rates[load][1]+'회';
const observedCycle=(sample,i)=>sample?.load===i && Number.isFinite(sample.seconds) &&
  sample.seconds>=breathSeconds(i);
export const renal=['혈액에서 물과 노폐물 등이 걸러져요.',
  '걸러진 물과 영양소 중 몸에 필요한 만큼은 콩팥에서 다시 혈액으로 흡수돼요.',
  '오줌관 가를 지나 방광에 모여요.', '오줌관 나를 지나 같은 방광에 모여요.'];
export const renalNames={KidneyA:'콩팥 가',KidneyB:'콩팥 나',RenalVein:'파란 혈관',
  UreterA:'노란 오줌관 가',UreterB:'노란 오줌관 나',Bladder:'방광'};

export function renalNext(trace) {
  switch(trace.length) {
    case 0: case 2: return ['KidneyA','KidneyB'];
    case 1: return ['RenalVein'];
    case 5: return [trace[2]==='KidneyA'?'KidneyB':'KidneyA'];
    case 3: case 6: return [trace.at(-1)==='KidneyA'?'UreterA':'UreterB'];
    case 4: case 7: return ['Bladder'];
    default: return [];
  }
}
export function renalHint(trace) {
  const next=renalNext(trace);
  if(!next.length) return '각 콩팥에서 나온 오줌은 서로 다른 오줌관을 지나 같은 방광에 모여요.';
  const place=next.length===2?'두 콩팥 중 하나':renalNames[next[0]];
  const step=trace.length;
  const note=step===0?'혈액으로 돌아가는 길을 살펴봐요.':
    step===1?renal[0]:
    step===2?renal[1]+' 이제 오줌의 길을 살펴봐요.':
    step===5?'방광은 오줌을 모아 둬요. 다른 콩팥에서도 따라가 볼까요?':
    step===3||step===6?'콩팥에서 노폐물과 남는 물이 오줌이 돼요.':
    '오줌은 이 콩팥에 연결된 오줌관을 따라 흘러요.';
  return note+' '+place+'에 탐침의 흰 끝을 대고 놓으세요.';
}

export function record(quest,saved) {
  const state={water:100,dose:0,saltDose:0,sugarDose:0,stirred:0,saltStir:0,sugarStir:0,
    temp:20,flex:.5,stroke:.5,load:0,station:-1,site:-1,beaker:-1};
  if (saved?.quest===quest) for (const k of Object.keys(state)) {
    if (Number.isFinite(saved[k])) state[k]=saved[k];
  }
  const entries=lessons[quest][2].map((_,i)=>saved?.quest===quest && typeof saved.entries?.[i]==='string'?saved.entries[i]:'');
  if (quest==='digestion') {
    // The original activity already required each landing in order. Keep only its verified prefix.
    const last=Number.isInteger(state.station)&&state.station<digestion.length?state.station:-1;
    state.landings=[];
    for(let i=0;i<=last;i++) {
      const seen=saved.landings===undefined ? entries[i]===digestion[i][0]
        : Array.isArray(saved.landings) && saved.landings[i]===i;
      if(!seen) break;
      state.landings.push(i);
      entries[i]=digestion[i][0];
    }
    state.station=state.landings.length-1;
    entries.fill('',state.landings.length);
  }
  if (quest==='breathing') {
    const valid=saved?.quest===quest && Number.isFinite(saved.stroke) && saved.stroke>=0 && saved.stroke<=1;
    if(!valid) state.stroke=.5;
    // Old saves also recorded descent before ascent. Require a real stroke and both exact readings.
    const endpoints=saved?.breathEndpoints;
    const down=valid && (endpoints===undefined?entries[0]===balloonReading(1):Array.isArray(endpoints) && endpoints[0]===1);
    const up=down && (endpoints===undefined?entries[1]===balloonReading(0):endpoints?.[1]===0);
    state.breathEndpoints=up?[1,0]:down?[1]:[];
    entries[0]=down?balloonReading(1):'';
    entries[1]=up?balloonReading(0):'';
  }
  if (quest==='circulation') {
    const valid=saved?.quest===quest && Number.isInteger(saved.load) && saved.load>=0 && saved.load<rates.length;
    state.load=valid?saved.load:0;
    state.cycles=rates.map((_,i)=>{
      const sample=valid && Array.isArray(saved.cycles)?saved.cycles[i]:null;
      entries[i]=observedCycle(sample,i)?modelRate(i):'';
      return entries[i]?{load:i,seconds:sample.seconds}:null;
    });
  }
  if (quest==='dissolve') entries[0]='물 100 g';
  if (quest==='muscles') {
    const valid=saved?.quest===quest && Number.isFinite(saved.flex) && saved.flex>=0 && saved.flex<=1;
    if (!valid) state.flex=.5;
    state.elbowEndpoints=[1,0].map((endpoint,i)=>{
      const label=elbowAngle(endpoint)+'°';
      // Earlier versions stored only the endpoint readings and current pose.
      const seen=valid && (saved.elbowEndpoints===undefined ? entries[i]===label :
        Array.isArray(saved.elbowEndpoints) && saved.elbowEndpoints[i]===endpoint);
      entries[i]=seen?label:'';
      return seen?endpoint:null;
    });
  }
  if (quest==='excretion') {
    // Replay only the ordered contacts. Old proximity readings cannot identify either ureter.
    const trace=[];
    if(saved?.quest===quest && Array.isArray(saved.renalTrace)) for(const site of saved.renalTrace) {
      if(!renalNext(trace).includes(site)) break;
      trace.push(site);
    }
    state.renalTrace=trace;
    state.site=trace.at(-1)??null;
    entries.fill('');
    if(trace.length) entries[0]=renal[0];
    if(trace.length>=2) entries[1]=renal[1];
    for(const start of [2,5]) if(trace.length>=start+3) {
      const i=trace[start]==='KidneyA'?2:3;
      entries[i]=renal[i];
    }
  }
  return {...state,quest,entries,ready:entries.every(Boolean)};
}

export function residue(quest,s,i=0) {
  if (quest==='temperature') return Math.max(0,s.dose-capacity('sugar',20,s.temp));
  if (quest==='solute-type') {
    const kind=i?'sugar':'salt',amount=s[kind+'Dose'];
    return amount-Math.min(amount,capacity(kind,100))*s[kind+'Stir'];
  }
  return s.dose*(1-s.stirred);
}
export function observe(quest,previous,action,v=0) {
  const s=record(quest,previous),e=s.entries;
  if (action==='pour') {
    if (quest==='dissolve') {s.dose=24;e[1]=totalMass(s.water,s.dose)+' g';}
    if (quest==='solute-type') s[v?'sugarDose':'saltDose']=50;
    if (quest==='temperature') s.dose=68;
    if (quest==='concentration' && !e[0]) {s.dose=15;e[0]=concentration(s.water,s.dose).toFixed(1)+' %';}
  }
  if (action==='stir' && quest==='dissolve' && s.dose) {
    s.stirred=clamp(s.stirred+v,0,1);
    if (s.stirred===1) e[2]=totalMass(s.water,s.dose)+' g · 알갱이 없음';
  }
  if (action==='mix' && quest==='solute-type') {
    const [i,amount]=v,kind=i?'sugar':'salt';
    if (s[kind+'Dose']) {
      s[kind+'Stir']=clamp(s[kind+'Stir']+amount,0,1);
      if (s[kind+'Stir']===1) e[i]='남은 양 '+residue(quest,s,i).toFixed(1)+' g';
    }
  }
  if (quest==='temperature') {
    if (action==='heat') s.temp=clamp(Math.round(v),20,80);
    if (s.dose && [20,80].includes(s.temp)) e[Number(s.temp===80)]='남은 설탕 '+residue(quest,s).toFixed(1)+' g';
  }
  if (quest==='concentration' && action==='inject' && s.dose) {
    s.water=Math.max(s.water,100+40*clamp(v,0,1));
    if (s.water===140) e[1]=concentration(s.water,s.dose).toFixed(1)+' %';
  }
  if (quest==='compare' && action==='float') {
    s.beaker=v;e[v]=(100*immersion(brineDensity([2,24][v]))).toFixed(1)+' cm 잠김';
  }
  if (quest==='muscles' && action==='pull' && Number.isFinite(v) && v>=0 && v<=1 && v!==s.flex) {
    s.flex=v;
    if (v===0 || v===1) s.elbowEndpoints[1-v]=v;
    return record(quest,s);
  }
  if (quest==='digestion' && action==='land' && v===s.station+1 && digestion[v]) {
    s.landings.push(v);s.station=v;e[v]=digestion[v][0];
  }
  if (quest==='breathing' && action==='breathe' && Number.isFinite(v)) {
    s.stroke=clamp(v,0,1);
    if (s.stroke===1 || (s.stroke===0 && e[0])) {
      s.breathEndpoints[1-s.stroke]=s.stroke;
      e[1-s.stroke]=balloonReading(s.stroke);
    }
  }
  if (quest==='circulation') {
    if (action==='exercise' && Number.isFinite(v)) s.load=clamp(Math.round(v),0,2);
    if (action==='cycle' && observedCycle(v,s.load)) {
      s.cycles[s.load]={load:s.load,seconds:v.seconds};
      e[s.load]=modelRate(s.load);
    }
  }
  if (quest==='excretion' && action==='probe' && renalNext(s.renalTrace).includes(v))
    return record(quest,{...s,renalTrace:[...s.renalTrace,v]});
  s.ready=e.every(Boolean);
  return s;
}
