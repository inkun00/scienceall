export const circuit='closed-loop',samples='conductor',cells='series',magnet='electromagnet',meter='efficient';
export const questions=[circuit,samples,cells,magnet,meter];
export const lamps=[
  {lumens:450,led:6,incandescent:40},{lumens:800,led:9,incandescent:60},
  {lumens:1100,led:12,incandescent:75},{lumens:1600,led:16,incandescent:100},
];
export const circuitLabels={
  [circuit]:['한 끝만 연결','서로 다른 단자'],
  [samples]:['구리','흑연','플라스틱'],
  [cells]:['연결 도선','두 번째 전지'],
  [magnet]:['30회 감았을 때','60회 감았을 때','전원을 끈 뒤'],
  [meter]:['LED','백열전구','TV 대기','TV 플러그 뽑힘'],
};
export const sampleIds=['Copper','Graphite','Plastic'];
export const circuitRevision='electric-measurement-1';
export const isElectrical=q=>questions.includes(q);
export const hasRheostat=q=>[circuit,samples,cells].includes(q);
export const ironNames=['Iron0','Iron1','Iron2'];
export const referenceLayout=[[-.16,.025],[0,.06],[.36,.095]];
export const upper=36;
export const decimals=(value,n=1)=>Number(value.toFixed(n));
export const bounded=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b;
const integer=(n,a,b)=>Number.isInteger(n)&&bounded(n,a,b);
const equal=(v,x)=>Number.isFinite(v)&&Math.abs(v-x)<1e-8;
const validResistance=n=>integer(n,0,upper);
export const powerOf=(slot,plugged,index=1)=>{
  const lamp=lamps[index];
  return [lamp.led,lamp.incandescent,plugged?4:0][slot];
};
export const sampleOhms=id=>({Copper:1,Graphite:17}[id]??Infinity);
export const seriesLamp=(volts,r)=>({current:volts/(18+r),power:18*(volts/(18+r))**2});
export const mA=i=>(i*1000).toFixed(1)+' mA';
export function validLayout(layout){
  return Array.isArray(layout)&&layout.length===3&&Array.from(layout).every(pt=>Array.isArray(pt)&&pt.length===2&&
    bounded(pt[0],-1.42,1.42)&&bounded(pt[1],-1.055,1.055))&&
    layout.every(([x,z],i)=>layout.slice(i+1).every(([u,w])=>Math.hypot(x-u,z-w)>.061));
}
export function sameLayout(a,b){
  return validLayout(a)&&validLayout(b)&&a.every(([x,z],i)=>Math.hypot(x-b[i][0],z-b[i][1])<.012);
}
export function matching(q,a,b){
  if(!a||!b)return true;
  if(hasRheostat(q))return a.load===b.load;
  if(q===magnet)return a.drive===b.drive&&sameLayout(a.layout,b.layout);
  return a.index===b.index;
}
export const coherent=(q,rows)=>{
  const entries=rows.slice(0,q===samples?3:2).filter(Boolean);
  return entries.every(row=>matching(q,entries[0],row));
};

export function evidenceText(q,i,d){
  if(!d||typeof d!=='object'||d.q!==q||d.i!==i||!integer(i,0,(circuitLabels[q]?.length??0)-1))return '';
  if(q===magnet){
    if(i===2)return ironNames.includes(d.piece)&&d.off===true&&bounded(d.from,.25,1.4)&&
      bounded(d.to,.06,.172)&&d.floor===true?'철 조각이 바닥에 떨어짐':'';
    if(!validLayout(d.layout)||!integer(d.count,0,3)||d.turns!==(i===0?30:60)||
       !integer(d.drive,1,100)||d.seconds!==2||![1,-1].includes(d.sign))return '';
    const first=sameLayout(d.layout,referenceLayout);
    return (first?'처음 위치':'직접 배치')+(d.drive===100?'':' · 전류 '+d.drive+'%')+' · 2초 동안 최대 '+d.count+'개 붙음';
  }
  if(!bounded(d.seconds,.2-1e-8,12000))return '';
  if(q===meter){
    if(!lamps[d.index]||!Number.isInteger(d.index)||typeof d.plugged!=='boolean'||d.slot!==Math.min(i,2)||
      d.terminals!==2||i>=2&&d.plugged!==(i===2)||d.watts!==powerOf(d.slot,d.plugged,d.index))return '';
    const label=i<2?'같은 밝기의 조명':d.plugged?'TV 대기 중':'플러그 뽑힘';
    return d.watts+' W · '+label+(i<2?' · '+lamps[d.index].lumens+' lm':'');
  }
  if(!validResistance(d.load)||!Number.isFinite(d.amps))return '';
  const tail=d.load?' · 가변 저항 '+d.load+' Ω':'';
  if(q===circuit){
    const {red,black}=d;
    if(!integer(red,-1,1)||!integer(black,-1,1)||red===black||d.short!==false)return '';
    if(i===0&&(red<0||black<0)&&d.amps===0)return '한 끝만 연결 · 전구 꺼짐'+tail;
    if(i===1&&red>=0&&black>=0&&equal(d.amps,1.5/(18+d.load)))
      return '서로 다른 단자 · '+mA(d.amps)+' · 전구 켜짐'+tail;
  }
  if(q===samples){
    if(d.id!==sampleIds[i]||d.left!==true||d.right!==true||d.alone!==true||
       !equal(d.amps,1.5/(18+d.load+sampleOhms(d.id))))return '';
    return circuitLabels[q][i]+' · '+mA(d.amps)+' · 전구 '+(d.amps?'켜짐':'꺼짐')+tail;
  }
  if(q===cells){
    const voltage=i?3:1.5,{current,power}=seriesLamp(voltage,d.load);
    if(d.id!==(i?'Cell':'Bridge')||d.volts!==voltage||d.left!==true||d.right!==true||d.parallel||
       i&&d.sign!==1||!equal(d.amps,current)||!equal(d.power,power))return '';
    return voltage.toFixed(1)+' V · '+mA(current)+' · '+power.toFixed(3)+' W · '+
      (i?'전지 두 개':'기준 밝기')+tail;
  }
  return '';
}
// Keep the instrument evidence for validation, including existing saves.
export function circuitObservation(text,compared=false) {
  if (!text) return '';
  return text.replace(/^[\d.]+ V · [\d.]+ mA · [\d.]+ W · (?:4배 전력 · 더 밝음|전지 두 개)/,compared?'전지 두 개 · 더 밝음':'전지 두 개')
    .replace(/^[\d.]+ V · [\d.]+ mA · [\d.]+ W · 기준 밝기/,compared?'전지 한 개 · 기준 밝기':'전지 한 개')
    .replace(/ · [\d.]+ mA/g,'').replace(' (0.0 V)','')
    .replace(/ · 가변 저항 (\d+) Ω/,' · 다이얼 $1칸')
    .replace(/ · (\d+) lm/,(_,n)=>' · 밝기 '+(1+lamps.findIndex(l=>l.lumens===+n))+'단계')
    .replace('전류 설정','다이얼 설정').replace('전류 ','다이얼 설정 ');
}
export function circuitRecord(q,value){
  const current=value?.revision===circuitRevision;
  const notes=circuitLabels[q].map((_,i)=>{
    const d=current&&value?.notes?.[i];
    return evidenceText(q,i,d)?d:null;
  });
  const mixed=!coherent(q,notes);
  const entries=notes.map((d,i)=>{
    if(q===magnet&&i<2&&d?.count===0&&(mixed||!notes[1-i]?.count))return '';
    return evidenceText(q,i,d);
  });
  const old=value?.previous??(!current&&value?.entries);
  const previous=Array.isArray(old)?old.slice(0,entries.length).map(s=>typeof s==='string'?s.slice(0,200):''):[];
  return {revision:circuitRevision,entries,notes,mixed,ready:!mixed&&entries.every(Boolean),
    ...(previous.some(Boolean)&&{previous})};
}
export function observation(q,i,state,seconds=0){
  const common={q,i,load:state.load,amps:state.current,seconds};
  if(q===circuit)return {...common,red:state.red,black:state.black,short:state.shorted};
  if(q===samples||q===cells){
    const id=q===samples?sampleIds[i]:i===0?'Bridge':'Cell';
    return {...common,id,left:!!state.contacts[id][0],right:!!state.contacts[id][1],alone:!state.joint,
      volts:state.voltage,power:state.lampPower,sign:state.polarity,parallel:state.parallel};
  }
  if(q===meter)return {q,i,seconds,index:state.index,slot:state.slot,plugged:state.plugged,
    watts:state.watts,terminals:state.terminals};
  return null;
}
