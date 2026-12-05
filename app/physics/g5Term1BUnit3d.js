export const lessons = {
  dissolve: ['보이지 않는 설탕의 질량', '비커를 저울에 둔 채 설탕을 부으세요. 질량이 기록되면 막대를 물속에서 좌우로 저으세요.', ['붓기 전', '알갱이가 남았을 때', '저어 다 녹인 뒤']],
  'solute-type': ['소금과 설탕이 녹는 양', '두 비커에 소금과 설탕을 따로 한 컵씩 붓고 각각 물속에서 좌우로 저으세요.', ['소금 · 물 100 g', '설탕 · 물 100 g']],
  temperature: ['가열판 위의 설탕 용액', '설탕 한 컵을 붓고 가열판을 20 °C와 80 °C로 한 번씩 설정하세요. 수온과 남은 양이 기록되면 설정을 바꾸세요.', ['낮은 수온', '높은 수온']],
  concentration: ['소금물의 진하기 맞추기', '소금 약 16 g을 붓고 컵을 쟁반에 놓으세요. 첫 진하기가 기록되면 주사기 손잡이를 왼쪽으로 한 번 밀어 물을 더하세요.', ['물을 더하기 전', '물을 더한 뒤']],
  compare: ['부표 눈금으로 비교하기', '부표를 비커 한가운데 놓고 손을 떼세요. 똑바로 떠서 눈금이 기록되면 다른 비커로 옮기세요.', ['묽은 소금물 · 2 %', '진한 소금물 · 24 %']],
  muscles: ['관절을 움직이는 두 고무줄', '빨간 손잡이와 파란 손잡이를 각각 앞쪽으로 당겨 팔꿈치를 굽히고 펴세요.', ['굽히기', '펴기']],
  digestion: ['음식이 지나는 네 정거장', '음식을 입, 위, 작은창자, 큰창자 위에 차례로 놓으세요.', ['입', '위', '작은창자', '큰창자']],
  breathing: ['고무막과 풍선 호흡 모형', '눈높이에서 고무막 손잡이를 아래로 당겼다가 위로 올리며 두 풍선을 관찰하세요.', ['들숨', '날숨']],
  circulation: ['심장 옆 혈액 순환 지도', '손잡이를 휴식, 걷기, 달리기 눈금에 놓고 혈액의 이동과 박동을 비교하세요.', ['휴식', '걷기', '달리기']],
  excretion: ['콩팥에서 갈라지는 두 길', '탐침 끝을 콩팥, 혈액이 돌아가는 혈관, 방광에 대 보세요.', ['콩팥', '혈관', '방광']],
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
export const brineDensity=percent=>1000+7.3*percent;
export const floatHeight=.42,floatDensity=860,surface=.49;
export const immersion=density=>floatHeight*floatDensity/density;
export function buoyancy(y,density,mass) {
  const depth=clamp(surface-y+floatHeight/2,0,floatHeight);
  return mass*9.81*density*depth/(floatDensity*floatHeight);
}
export const elbowAngle=flex=>165-110*clamp(flex,0,1);
export const digestion=[['씹어서 침과 섞임',.85],['위액과 섞임',.68],['영양소 흡수',.45],['남은 물 일부 흡수',.32]];
export function breath(stroke) {
  const chest=1+.25*clamp(stroke,0,1);
  const pressure=101.3/chest; // Sealed chamber pressure before balloon expansion.
  return {chest,pressure,lung:1+(101.3-pressure)*.035};
}
export const rates=[[75,16],[105,24],[145,36]];
export const renal=['혈액 속 노폐물을 걸러요','필요한 물과 물질은 혈액으로 돌아가요','오줌관을 거쳐 방광에 모여요'];

export function record(quest,saved) {
  const state={water:100,dose:0,saltDose:0,sugarDose:0,stirred:0,saltStir:0,sugarStir:0,
    temp:20,flex:.5,stroke:.5,load:0,station:-1,site:-1,beaker:-1};
  if (saved?.quest===quest) for (const k of Object.keys(state)) {
    if (Number.isFinite(saved[k])) state[k]=saved[k];
  }
  const entries=lessons[quest][2].map((_,i)=>saved?.quest===quest && typeof saved.entries?.[i]==='string'?saved.entries[i]:'');
  if (quest==='dissolve') entries[0]='물 100 g';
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
  if (quest==='muscles' && action==='pull') {
    s.flex=clamp(v,0,1);if ([0,1].includes(s.flex)) e[1-s.flex]=elbowAngle(s.flex)+'°';
  }
  if (quest==='digestion' && action==='land' && v===s.station+1 && digestion[v]) {s.station=v;e[v]=digestion[v][0];}
  if (quest==='breathing' && action==='breathe') {
    s.stroke=clamp(v,0,1);if (s.stroke===1 || (s.stroke===0 && e[0])) e[1-s.stroke]='풍선 부피 '+breath(s.stroke).lung.toFixed(2)+'배';
  }
  if (quest==='circulation' && action==='exercise') {
    s.load=clamp(Math.round(v),0,2);const [heart,lung]=rates[s.load];
    e[s.load]='분당 심박 '+heart+'회 · 호흡 '+lung+'회';
  }
  if (quest==='excretion' && action==='probe' && renal[v]) {s.site=v;e[v]=renal[v];}
  s.ready=e.every(Boolean);
  return s;
}
