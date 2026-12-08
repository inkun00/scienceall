const clip=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
const num=(n,fallback=0)=>Number.isFinite(n)?n:fallback;
const limit=(n,hi)=>clip(num(n),0,hi);
export const contacts=[.57,.42,.20];
export const sampleX=[-1.02,-.34,.34,1.02];
export const grainSamples=[
  {name:'이암',diameter:.012,texture:'고운 표면',carbonate:0},
  {name:'사암',diameter:.45,texture:'까슬한 모래알',carbonate:0},
  {name:'역암',diameter:8,texture:'둥근 자갈의 굴곡',carbonate:0},
  {name:'석회암',diameter:null,texture:'고운 결정질 표면',carbonate:1},
];
export const geologyLessons={
  layers:['지층의 쌓인 순서와 변형','자의 빨간 선을 세 경계에 맞추세요. 왼쪽 손잡이를 안쪽으로 밀고 오른쪽 손잡이를 들어 같은 경계의 모양을 비교하세요.',
    ['첫째 경계','둘째 경계','셋째 경계','단층의 어긋남','습곡의 솟은 높이'],
    ['처음에는 네 층이 수평으로 쌓여요. 뒤집히지 않은 이 단면에서는 아래부터 회색 → 모래색 → 적갈색 → 갈색 순으로 쌓였어요.',
      '깊이는 자가 닿은 자리의 지표면에서 재요. 단층에서는 같은 층이 끊어져 어긋나고 습곡에서는 층이 이어진 채 휘어요.']],
  grains:['퇴적암 감별대','돋보기로 알갱이를 재고 갈색 패드를 표면에 대고 문지르세요. 세 이름표를 홈에 놓고 흰 석회암 위에서 스포이트를 놓으세요.',
    ['고운 표본','모래 표본','자갈 표본','석회암 산 반응'],
    ['표본도 잡아서 옮길 수 있어요. 도구를 든 채 높이를 조절하고 패드가 닿으면 옆으로 문지르세요.',
      '표시한 크기는 표본의 대표 입경이에요. 탄산염이 없는 세 표본과 방해석으로 된 석회암의 산 반응을 비교하세요. 기체량은 반응이 끝났다고 가정한 모형값이에요.']],
};
export function deformation(x,fault,fold,right=x>=0) {
  return (right?fault:0)+fold*Math.cos(Math.PI*clip(x,-.91,.91)/1.82)**2;
}
export function readBoundary(p,fault,fold) {
  const x=p.x-.14;
  if(Math.abs(x)>.91 || Math.abs(p.z-.18)>.12) return null;
  const datumY=p.y-deformation(x,fault,fold);
  const index=contacts.findIndex(y=>Math.abs(y-datumY)<=.025+1e-9);
  return index<0?null:{index,datumY};
}
// CaCO3 + 2 H+ → Ca2+ + CO2 + H2O; 50 µL of 0.1 M acid, excess solid, 24 L/mol.
export const gasMicrolitres=(i,drops)=>50*.1/2*24*grainSamples[i].carbonate*drops;
export const rubThreshold=.10;
const colors=['갈색 / 적갈색','적갈색 / 모래색','모래색 / 회색'];
const reading=(y,i)=>colors[i]+' · 깊이 '+Number(((.76-y)*100).toFixed(1))+' cm';
export function geologyRecord(quest,input={}) {
  const saved=input??{};
  if(quest==='layers'){
    const measured=contacts.map((y,i)=>{
      const v=saved.measured?.[i]??(saved.entries?.[i]===reading(y,i)?y:0);
      return Number.isFinite(v)&&Math.abs(v-y)<=.025+1e-9?v:0;
    });
    const fault=limit(saved.fault,.22),fold=limit(saved.fold,.18);
    const peakFault=limit(saved.peakFault,.22),peakFold=limit(saved.peakFold,.18);
    const entries=measured.map((y,i)=>y?reading(y,i):'');
    entries.push(peakFault>=.045?'단층 양쪽의 높이 차 '+(peakFault*100).toFixed(1)+' cm':'',
      peakFold>=.045?'평평할 때보다 가운데가 '+(peakFold*100).toFixed(1)+' cm 솟음':'');
    return {height:clip(num(saved.height,.63),.08,1.18),measured,fault,fold,peakFault,peakFold,entries,ready:entries.every(Boolean)};
  }
  const seen=grainSamples.map((_,i)=>saved.seen?.[i]===true);
  const diameters=grainSamples.slice(0,3).map((g,i)=>{
    if(!seen[i]) return 0;
    const mm=num(saved.diameters?.[i],g.diameter);
    return Math.abs(mm-g.diameter)<g.diameter*.03 ? mm : 0;
  });
  const rub=grainSamples.map((_,i)=>limit(saved.rub?.[i],2));
  const relief=grainSamples.map((_,i)=>limit(saved.relief?.[i],10));
  const drops=grainSamples.map((_,i)=>Math.floor(limit(saved.drops?.[i],100)));
  const tags=[0,1,2].map(i=>{
    const legacy=saved.entries?.[i]===grainSamples[i].name+' · '+grainSamples[i].diameter+' mm';
    return seen[i]&&(saved.tags?.[i]===i||(!saved.tags&&legacy))?i:-1;
  });
  const entries=tags.map((t,i)=>t===i&&diameters[i]>0&&rub[i]>=rubThreshold?
    grainSamples[i].name+' · '+diameters[i]+' mm · '+grainSamples[i].texture+' · 최대 돌출 '+relief[i].toFixed(3)+' mm · 문지른 거리 '+(rub[i]*100).toFixed(1)+' cm':'');
  entries.push(drops[3]?'석회암 · '+drops[3]+'방울 · 이산화 탄소 약 '+gasMicrolitres(3,drops[3])+' µL':'');
  const positions=sampleX.map((x,i)=>{
    const p=saved.positions?.[i];
    return [clip(num(p?.[0],x),-1.30,1.30),clip(num(p?.[1],.16),.15,.96),clip(num(p?.[2],-.25),-.72,.66)];
  });
  return {seen,diameters,rub,relief,drops,tags,positions,entries,ready:entries.every(Boolean)};
}
