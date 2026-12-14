import { initialRecord, observe, observations, lengths, validLength, tenth, reception, media,
  observationLabel, rulerFrequency, noiseReading, panels } from './soundUnit3d.js';

// First axisymmetric mode of a circular membrane, normalized to 1 at
// the centre. J0 is evaluated up to its first zero here, not extrapolated.
export function drumMode(r) {
  if(!Number.isFinite(r)||Math.abs(r)>=1)return 0;
  const t=-((2.404825557695773*r)**2)/4;
  let value=1,term=1;
  for(let k=1;k<=10;k++){
    term*=t/(k*k);
    value+=term;
  }
  return Math.max(0,value);
}
export function grainSpeed(strength,impactRadius,grainRadius) {
  return 2.8*Math.max(0,Math.min(1,strength))*drumMode(impactRadius)*drumMode(grainRadius);
}

// A tap supplies a reproducible reference deflection. Pulling the tip
// explicitly changes the amplitude at any overhang, for either comparison.
export function tipSample(q,s,pressure) {
  if(s.mount!=='locked'||!validLength(s.length)||!Number.isFinite(pressure)||pressure<=0)return null;
  const pct=Math.min(100,Math.max(1,Math.round(pressure*100)));
  const key=q==='pitch'?String(s.length):pct>=58?'strong':'weak';
  return {key,hz:rulerFrequency(s.length),strength:pct,cm:s.length};
}
export function echoAt(key,x,z,offset=0){
  const travel=reception(key,x,z);
  if(!travel||offset>travel.animationSeconds)return null;
  return {...travel,key,x,z,elapsed:offset};
}

// Re-aim the in-flight wave when the microphone moves. A detached
// microphone does not stop the sound or start its clock over.
export function routePulse(key,probe,elapsed=0){
  const received=probe?.key===key&&echoAt(key,probe.x,probe.z,elapsed);
  if(received)return {...received,receive:true};
  const x=(Object.keys(media).indexOf(key)-1)*.9;
  const path=echoAt(key,x,.27,elapsed);
  return path?{...path,receive:false}:null;
}

function validPick(key,saved){
  if(!saved||!Object.hasOwn(media,key)||![saved.x,saved.z].every(Number.isFinite))return null;
  return reception(key,saved.x,saved.z)?{key,x:saved.x,z:saved.z,yaw:Number.isFinite(saved.yaw)?saved.yaw:0}:null;
}
function readMeasurement(q,key,saved) {
  if(!saved)return;
  if(q==='medium')return validPick(key,saved);
  const {cm,strength,hz}=saved;
  if(!Number.isInteger(strength)||strength<1||strength>100)return;
  if(q==='vibrate'&&Number.isFinite(hz)&&hz>0&&hz<=800)return {strength,hz};
  if((q==='volume'||q==='pitch')&&validLength(cm)) {
    const note=tipSample(q,{mount:'locked',length:tenth(cm)},strength/100);
    if(note?.key===key)return note;
  }
}

const labels={
  vibrate:['북','철금','고무줄'],volume:['약하게','세게'],pitch:['8 cm','12 cm','16 cm'],
  medium:['나무','물','공기'],noise:['빈 판','스펀지','매트','커튼'],
};
export function soundGoals(q,s) {
  const checks=observations[q].map((key,i)=>[labels[q][i],s.seen.includes(key)]);
  if(q==='noise')checks.push(['같은 음량',checks.every(([,yes])=>yes)&&new Set(Object.values(s.heard)).size===1]);
  if(q==='volume'||q==='pitch'){
    const values=s.seen.map(k=>q==='volume'?s.samples[k]?.cm??12:s.samples[k]?.strength??70);
    checks.push([q==='volume'?'같은 길이':'같은 세기',checks.every(([,yes])=>yes)&&new Set(values).size===1]);
  }
  return checks;
}
export function soundRecord(q,saved) {
  const base=initialRecord(q,saved);
  const s={...base,samples:{}};
  if(q==='volume'&&validLength(saved?.length))s.length=tenth(saved.length);
  if(q==='medium')s.probe=validPick(saved?.probe?.key,saved?.probe);
  for(const k of s.seen) {
    const note=readMeasurement(q,k,saved?.samples?.[k]);
    if(note)s.samples[k]=note;
  }
  s.ready=soundGoals(q,s).every(([,yes])=>yes);
  return s;
}
export function recordSound(q,s,key,note) {
  const base=observe(q,s,key);
  return soundRecord(q,{...s,...base,length:s.length,samples:{...s.samples,[key]:note}});
}

export function sampleLabel(q,s,k) {
  const m=s.samples[k];
  const label=observationLabel(q,k,s.heard[k]);
  if(!m)return label;
  if(q==='vibrate')return label+' · '+Math.round(m.hz)+' Hz';
  if(q==='medium'){
    const {distance,seconds}=reception(k,m.x,m.z);
    return label+' · '+Math.round(distance*100)+' cm · '+(seconds*1000).toFixed(2)+' ms';
  }
  if(q==='volume')return label+' · '+m.cm+' cm · '+m.strength+' % · '+Math.round(m.hz)+' Hz';
  if(q==='pitch')return label+' · '+m.strength+' %';
  return label;
}
export function soundPrompt(q,s,listening=false) {
  const ruler=q==='volume'||q==='pitch';
  if(ruler&&s.mount==='tray'&&s.ready)return '자를 뺐어요. 기록이 남아 있어 결과를 제출할 수 있어요.';
  if(s.ready)return '비교할 기록을 모았어요. 더 실험하거나 결과를 제출하세요.';
  if(ruler&&s.mount==='tray')return '앞줄 자를 받침에 가로로 놓고 노란 나사를 조이세요.';
  if(ruler&&s.mount==='loose')return s.length+' cm · 눈금이 맞으면 노란 나사를 조여 고정하세요.';
  const all=s.seen.length===observations[q].length;
  if(q==='volume'&&s.seen.length===1){
    const cm=s.samples[s.seen[0]]?.cm??12;
    if(s.length!==cm)return '기록은 '+cm+' cm예요. 그 길이로 맞추거나 지금 '+s.length+' cm에서 약하게, 세게 튕겨 보세요.';
  }
  if(q==='volume'&&all)return '길이가 달라요. 같은 눈금에서 약하게, 세게 튕겨 보세요.';
  if(q==='pitch'&&!lengths.includes(s.length))return '다른 길이를 탐색 중이에요. 나사를 풀면 비교 눈금으로 옮길 수 있어요.';
  if(q==='pitch'&&all)return '튕긴 세기가 달라요. 각 눈금에서 끝을 가볍게 눌렀다 떼면 70 %로 맞출 수 있어요.';
  if(q==='noise'&&all)return '스피커 음량이 달라요. 같은 음량에서 네 판을 다시 비교하세요.';
  if(q==='medium'&&s.probe)return media[s.probe.key].name+' 통로에 측정기가 있어요. 그 뒤 스피커의 노란 단추를 눌러 보세요.';
  if(q==='noise'&&s.panel&&listening)return panels[s.panel].name+' 재생 중 · 다른 판으로 바꿔 비교해 보세요.';
  if(q==='noise'&&s.panel)return panels[s.panel].name+' 설치됨 · 옆방 소리 듣기를 켜면 측정할 수 있어요.';
  if(q==='pitch'&&s.mount==='locked'){
    if(s.seen.includes(String(s.length)))return '나사를 풀고 '+lengths.find(cm=>!s.seen.includes(String(cm)))+' cm 눈금을 비교하세요.';
  }
  if(q==='volume'&&s.mount==='locked'&&s.seen.length)return s.seen.includes('weak')?
    '같은 길이에서 자 끝을 깊게 당겼다가 놓으세요.':'같은 길이에서 끝을 가볍게 눌렀다 떼세요.';
  return '';
}

export function meterText(s){
  const r=noiseReading(s.panel??'Empty',s.sourceDb);
  return (s.panel?panels[s.panel].name:'열린 홈')+' · '+s.sourceDb+' → '+Math.round(r.db)+' dB · 모형값';
}
