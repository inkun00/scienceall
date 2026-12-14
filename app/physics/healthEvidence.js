import { cleanEnough, fitsStation, initialRecord, lessons, pickUp, scrubMarks } from './healthUnit3d.js';

export const handLabel=s=>s.back?'손등':'손바닥';
export const sideMarks=(s,back=s.back)=>s.rinsed?0:s.marks?.slice(back?12:0,back?24:12).filter(n=>n>.25).length??12;

// Coordinates on the two sides of a silicone practice hand, relative to
// the basin. The thumb and fingers switch sides when the wrist rolls.
export function teachingDots(x,z){
  return [false,true].flatMap(back=>[
    [-.094,-.134,.301],[-.032,-.145,.302],[.033,-.135,.302],[.098,-.119,.299],
    [-.07,-.069,.305],[0,-.066,.312],[.068,-.067,.305],[.138,.007,.301],
    [-.088,.007,.316],[.068,.024,.319],[-.016,.006,.325],[-.034,.054,.315],
  ].map(([dx,dz,y])=>({x:x+(back?-dx:dx),z:z+dz,y,back})));
}

export function scrubSurface(state,points,from,to,angle,time){
  if(!state.wetHands||!state.marks||!Number.isFinite(angle))return state.marks;
  const next=scrubMarks(state.marks,points,from,to,angle,time);
  return next.map((v,i)=>points[i].back===state.back?v:state.marks[i]);
}

export function soapContact(state,points,from,to,angle,time) {
  const marks=scrubSurface(state,points,from,to,angle,time);
  if(marks?.some((v,i)=>v<state.marks[i]))return marks;
  if(!state.rinsed)return null;
  // On an already rinsed surface contact still produces fresh lather.
  const trace=scrubSurface({...state,marks:Array(24).fill(1)},points,from,to,angle,time);
  return trace.some(value=>value<1)?marks:null;
}

export function siteOf(q,s,id){
  if(s.placed.includes(id))return lessons[q].items[id]?.[1];
  return s.wrong?.[id];
}
export function siteOccupant(q,s,site){
  if(!site)return null;
  return Object.keys(lessons[q].items).find(k=>siteOf(q,s,k)===site);
}
export function setTrial(q,s,id,site,pose){
  const lesson=lessons[q];
  if(!Object.hasOwn(lesson.items,id)||!Object.hasOwn(lesson.sites,site)||
     !pose||!fitsStation(pose.x,pose.z)||!Number.isFinite(pose.angle)||
     (q==='habits'&&(site==='Sink'||id==='Soap')))return s;
  const other=siteOccupant(q,s,site);
  const next=pickUp(q,other?pickUp(q,s,other):s,id);
  const locations={...next.locations,[id]:pose};
  return initialRecord(q,lesson.items[id][1]===site?
    {...next,locations,placed:[...next.placed,id]}:
    {...next,locations,wrong:{...next.wrong,[id]:site}});
}

const goals={
  infection:['알레르기','독감'],
  'community-impact':['나눔대','쉼터','소독대'],
  routes:['모기장','마스크','물','비누'],
};
export function healthGoals(q,s){
  if(q==='habits')return [
    ['적시기',s.wetHands],['양면',!!s.marks&&cleanEnough(s)||s.rinsed],
    ['30초',s.seconds>=30],['헹굼',s.rinsed],['수건',s.placed.includes('Towel')],['소매',s.placed.includes('Sleeve')]];
  const steps=Object.keys(lessons[q].items).map((k,i)=>[goals[q][i],s.placed.includes(k)]);
  if(q==='infection')steps.push(['접종 카드',s.vaccinated]);
  return steps;
}

export const healthNotes={
  Allergy:'꽃가루 알레르기는 다른 사람에게 옮지 않아요.',
  Flu:'독감은 바이러스 때문에 생기는 감염병이에요.',
  VaccinePass:'독감 예방접종은 독감에 대비하도록 도와요. 꽃가루 알레르기와는 관계없어요.',
  Share:'필요한 사람에게 마스크를 나눠요.',
  Help:'몸이 불편한 친구가 편히 쉴 곳을 알려 줘요.',
  Clean:'손 소독대를 찾기 쉽게 안내해요.',
  Net:'잠잘 때 모기장 안으로 모기가 들어오지 않게 해요.',
  Mask:'마스크로 코와 입을 가리면 밖으로 튀는 침방울을 줄일 수 있어요.',
  SafeWater:'안전한 물을 마시고 음식도 위생적으로 다뤄요.',
  Soap:'여럿이 쓰는 물건을 만진 뒤 비누로 손을 씻어요.',
  Towel:'깨끗한 개인 수건은 따로 두고 써요.',
  Sleeve:'기침할 때 옷소매 안쪽으로 입과 코를 가려요.',
};

export function washCue(s){
  if(s.rinsed)return '헹굼 완료';
  if(!s.wetHands)return '수도꼭지의 파란 손잡이로 손을 적셔요.';
  if(sideMarks(s))return handLabel(s)+'의 밝은 곳을 비누로 문질러요.';
  if(sideMarks(s,!s.back))return '손목 띠를 눌러 '+(s.back?'손바닥':'손등')+'도 문질러요.';
  if(s.seconds<30||s.strokes<2)return '표시는 지워졌어요. 앞뒤로 문지른 시간을 모두 합해 30초를 채워요.';
  return '비누를 내려놓고 파란 손잡이로 헹궈요.';
}
export function healthCue(q,s) {
  if(s.ready)return '모든 단서를 모았어요. 결과를 제출하거나 더 비교해 보세요.';
  const lesson=lessons[q],wrong=Object.keys(s.wrong??{})[0];
  if(wrong)return lesson.items[wrong][0]+'의 위치를 다시 살펴보세요. '+healthNotes[wrong];
  if(q==='habits'&&!s.rinsed)return washCue(s);
  if(q==='infection'){
    if(s.placed.length===2)return '독감 접종 카드를 방패 표시가 있는 받침에 놓아 보세요.';
    if(!s.placed.length&&s.vaccinated)return '접종 카드를 올렸어요. 이제 두 모형을 알맞은 상자로 옮겨요.';
  }
  const missing=Object.keys(lesson.items).filter(id=>!s.placed.includes(id));
  if(missing.length===1)return '남은 과제 · '+lesson.items[missing[0]][0]+'의 위치를 찾아보세요.';
  return q==='habits'?lesson.next:lesson.guide;
}
