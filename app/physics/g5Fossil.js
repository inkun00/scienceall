export const moldHeights={clay:.25,radius:.035,align:.45,press:.26,lift:.37};
export const moldSteps=['누르기','모형 제거','석고 붓기','경화','분리'];
export const cureSeconds=1200, cureSpeed=200;
export const castBase={width:.32,length:.30,z:-.097,thickness:.005};
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const finite=n=>Number.isFinite(n)?n:0;
// The GLB shell consists of nine ellipsoidal ribs. Scene distances are metres.
export function shellDepth(x,z,y) {
  let depth=0;
  for(let j=-4;j<=4;j++){
    const a=j*.18,c=Math.cos(a),s=Math.sin(a),dx=x-.10*s,dz=z+.10*c;
    const u=(c*dx+s*dz)/.023,v=(-s*dx+c*dz)/.135;
    depth=Math.max(depth,.035*Math.sqrt(Math.max(0,1-u*u-v*v))-(y-.25));
  }
  return depth;
}
// Sample the same rib profile used to render the plate. The sorted depths
// and their prefix sums give a monotone volume-to-height conversion.
const profiles=new Map();
function profile(y) {
  if(profiles.has(y))return profiles.get(y);
  const {width,length,z}=castBase,n=48;
  const floor=[];
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)
    floor.push(-shellDepth(((i+.5)/n-.5)*width,z+((j+.5)/n-.5)*length,y));
  floor.sort((a,b)=>a-b);
  const sum=[0];
  for(const h of floor)sum.push(sum.at(-1)+h);
  const data={floor,sum,cell:width*length/(n*n)};
  if(profiles.size>=24)profiles.clear();
  profiles.set(y,data);
  return data;
}
export function plasterLevel(y,ml){
  const {floor,sum,cell}=profile(y);
  if(ml<=0)return floor[0];
  if(ml>=castVolume(y))return castBase.thickness;
  const area=ml/(cell*1e6);
  let lo=1,hi=floor.length;
  while(lo<hi){
    const mid=(lo+hi)>>1;
    if(floor[mid]*mid-sum[mid]<area)lo=mid+1;
    else hi=mid;
  }
  return Math.min(castBase.thickness,(area+sum[lo])/lo);
}
export function castVolume(y) {
  const {floor,sum,cell}=profile(y);
  return Math.round(1e6*cell*(castBase.thickness*floor.length-sum.at(-1)));
}
export function moldRecord(saved={}) {
  let y=finite(saved.pressedY),lift=finite(saved.liftedY);
  if(saved.pressedY===undefined && saved.entries?.[0]==='누르기 완료') {
    y=.26;
    if(saved.entries[1]==='들어 올리기 완료')lift=.37;
  }
  const pressed=Number.isInteger(saved.stage) && saved.stage>=1 && saved.stage<=5 && y>=.25 && y<=.26;
  const removed=pressed && lift>=.37 && lift<=.96 && saved.stage>=2;
  const capacity=pressed ? castVolume(y) : 0;
  const poured=removed && saved.poured>=0 && saved.poured<=capacity ? finite(saved.poured) : 0;
  const full=removed && poured===capacity;
  const cured=full && saved.cured>=0 && saved.cured<=cureSeconds ? finite(saved.cured) : 0;
  const separated=cured===cureSeconds && finite(saved.separated)>=.40 && saved.separated<=.96 ? saved.separated : 0;
  const stage=separated?5:cured===cureSeconds?4:full?3:removed?2:pressed?1:0;
  const entries=[pressed && ((.285-y)*1000).toFixed(1)+' mm 압입',removed && ((lift-y)*100).toFixed(1)+' cm 들어 올림',
    full && capacity+' mL',cured===cureSeconds && '모형 시간 20분',separated && ((separated-.25)*100).toFixed(1)+' cm 들어 올려 분리'].map(v=>v||'');
  return {stage,pressedY:pressed?y:0,liftedY:removed?lift:0,aligned:Number(stage===1 || (stage===0 && saved.aligned===1)),capacity,poured,cured,separated,entries,ready:stage===5};
}
export function advancePlaster(s,seconds,angle,overImpression) {
  if(!Number.isFinite(seconds) || seconds<=0)return false;
  if(s.stage===2 && overImpression && Number.isFinite(angle) && angle>25) {
    const rate=440*Math.sin((clamp(angle,25,85)-25)*Math.PI/180);
    s.poured=Math.min(s.capacity,s.poured+rate*seconds);
    if(s.poured===s.capacity)s.stage=3;
    return true;
  }
  if(s.stage===3) {
    s.cured=Math.min(cureSeconds,s.cured+seconds*cureSpeed);
    if(s.cured===cureSeconds)s.stage=4;
    return true;
  }
  return false;
}
export const fossils=['페리스핑크테스 암모나이트','고사리 잎 화석','공룡 발자국'];
export const evidenceCards=['석탄층 · 식물 조각','이암층 · 건열','시대별 표본 · 쥐라기 후기'];
export const fossilMatches=[2,0,1];
export const fossilClues=[
  '돌돌 말린 껍데기의 갈비 무늬가 시대별 표본의 페리스핑크테스와 일치해요. 이 암모나이트는 여러 지역의 쥐라기 후기 지층에서 발견돼요.',
  '잎맥과 작은 잎이 남았어요. 습지 식물의 잎과 함께 유기물이 많이 쌓인 층을 찾아보세요.',
  '세 발가락이 눌린 흔적이에요. 물기가 있어 발이 찍혔다가 물이 빠져 갈라질 수 있는 퇴적물을 찾아보세요.',
];
export const fossilConclusions=[
  '표준화석으로 시대 대조 · 두 지층 모두 쥐라기 후기에 쌓였을 가능성이 있어요.',
  '시상화석으로 환경 대조 · 식물 화석과 석탄층은 주변에 식물이 무성한 습지가 있었음을 뒷받침해요.',
  '흔적 화석과 퇴적 구조 대조 · 물에 젖었다가 마르는 무른 땅이었을 수 있어요.',
];
// A brush sweeps a finite band through the covering sediment, with partial
// coverage retained per strip so repeating one short stroke cannot clear a slab.
export const dustCols=20,dustRows=5;
// Residual soil narrows as it is swept aside. Draw and test the same mounds.
export function sedimentMound(k, cleared) {
  return {
    x:(k%dustCols-(dustCols-1)/2)*.027,
    y:.069+.005*Math.cos(7*k),
    z:(Math.floor(k/dustCols)-(dustRows-1)/2)*.047+.022,
    rx:.038*(1-cleared), ry:.037, rz:.088,
  };
}

// Sweep the lowest bristle vertices against each mound in ellipsoid space.
// XZ movement and height adjustment are separate inputs on the field tray.
function sweepsMound(tips, height, x, z, dx, dz, mound) {
  const {rx,ry,rz}=mound;
  const vx=dx/rx,vz=dz/rz,span2=vx*vx+vz*vz;
  for(const tip of tips){
    const y=Math.max(0,height+tip.y)/ry;
    if(y>1)continue;
    const u=(x-tip.x)/rx,w=(z-tip.z)/rz;
    const t=clamp((u*vx+w*vz)/span2,0,1);
    if((u-t*vx)**2+(w-t*vz)**2+y*y<=1)return true;
  }
  return false;
}

// Nominal bristle edges for headless lessons without a loaded brush mesh.
const flatTips=[-.10,-.05,0].flatMap(z=>[-.06,0,.06].map(x=>({x,y:-.046,z})));
export function brushSediment(s,i,from,to,tips=flatTips,brushY=.315) {
  const dx=to.x-from.x,dz=to.z-from.z,span=Math.hypot(dx,dz);
  if(!(span>0) || !s.cover[i])return;
  const area=s.cover[i];
  for(let k=0;k<area.length;k++){
    if(area[k]>=1)continue;
    const m=sedimentMound(k,area[k]);
    const x=m.x+.89*(i-1)-from.x,z=m.z-.20-from.z;
    if(x<Math.min(0,dx)-.14 || x>Math.max(0,dx)+.14 ||
       z<Math.min(0,dz)-.24 || z>Math.max(0,dz)+.14)continue;
    if(sweepsMound(tips,brushY-.19-m.y,x,z,dx,dz,m))
      area[k]=Math.min(1,area[k]+Math.min(.17,span)*5.4);
  }
  s.dust[i]=area.reduce((a,b)=>a+b,0)/area.length;
}
export function cluesRecord(saved={}) {
  const dust=fossils.map((_,i)=>i===0 && saved.evidenceVersion!==1 ? 0:clamp(finite(saved.dust?.[i]),0,1));
  const cover=dust.map((d,i)=>{
    const a=saved.cover?.[i];
    const cells=Array.isArray(a)&&a.length===dustCols*dustRows && saved.evidenceVersion===1
      ? a.map(v=>clamp(finite(v),0,1)) : Array(dustCols*dustRows).fill(d);
    dust[i]=cells.reduce((sum,v)=>sum+v,0)/cells.length;
    return cells;
  });
  const guesses=fossils.map((_,i)=>dust[i]<1 && saved.guesses?.[i]===fossilMatches[i]?fossilMatches[i]:-1);
  const matches=fossils.map((_,i)=>dust[i]===1 &&
    (saved.matches?.[i]===fossilMatches[i]||saved.guesses?.[i]===fossilMatches[i])?fossilMatches[i]:-1);
  const entries=matches.map((m,i)=>m>=0?fossilConclusions[i]:'');
  return {evidenceVersion:1,cover,dust,guesses,matches,entries,ready:entries.every(Boolean)};
}
