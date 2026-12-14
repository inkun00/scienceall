import { featureInField } from './microscope.js';

export const lessons = {
  cells: ['표본과 초점 손잡이로 세포 찾기', '슬라이드를 재물대에 올리고 옆의 초점 손잡이를 돌려요. 두 표피를 번갈아 관찰해요.', ['양파 표피','잎 표피']],
  roots: ['뿌리가 있는 표본의 물 흡수', '표본을 각각 원하는 물컵에 담그고 같은 시간 동안 남은 물의 양을 비교해요.', ['뿌리 노출','뿌리 차단']],
  stems: ['줄기의 물 이동 통로 추적', '줄기 끝을 돋보기로 살펴보고, 색 물이 올라올 때 물관이 어떻게 달라지는지 찾아요.', ['색소 상승','단면의 물관']],
  leaves: ['잎 있는 가지에서 생긴 물방울', '투명 덮개를 하나씩 씌워 두 가지에서 같은 시간 동안 맺힌 물방울을 비교해요.', ['잎 있는 가지','잎 없는 가지']],
  'flower-fruit': ['꽃과 열매 단면 비교', '토마토 꽃과 두 열매를 원하는 순서로 관찰대에 올려 밑씨와 씨의 위치를 비교해요.', ['꽃','덜 익은 열매','익은 열매']],
  'sun-path': ['태양 추적과 그림자 자국', '앞쪽 시간 손잡이를 왼쪽 끝, 가운데, 오른쪽 끝으로 옮겨 그림자를 관찰하세요.', ['오전 8시','정오','오후 4시']],
  'star-path': ['북쪽 하늘 별과 북극성 추적', '시간 손잡이를 움직여 처음, 3시간 뒤, 6시간 뒤의 별자리를 비교하세요.', ['처음','3시간 뒤','6시간 뒤']],
  'day-night': ['지구본을 돌려 낮과 밤 찾기', '지구본을 오른쪽으로 돌려 빨간 마을 표식이 빛을 받는 모습을 비교하세요.', ['낮','밤']],
  orbit: ['공전 궤도와 계절 별자리', '지구를 계절별 받침에 놓고 태양 반대쪽으로 뻗은 시선을 따라가세요.', ['봄','여름','가을','겨울']],
};

export const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n));
const radians = degrees => degrees*Math.PI/180;
export function record(quest,value) {
  const entries=lessons[quest][2].map((_,i)=>typeof value?.entries?.[i]==='string' ? value.entries[i] : '');
  if (isPlant(quest))return {entries,ready:entries.every((e,i)=>plantEntry(quest,i,e))};
  if (quest==='sun-path') {
    const old=entries.map(e=>/^(서쪽|동쪽) · |^북쪽 · 14 cm$/.test(e)?e:'');
    const legacyEntries=value?.legacyEntries ?? (old.some(Boolean)?old:null);
    if (legacyEntries) {
      old.forEach((e,i)=>{if(e) entries[i]='';});
      return {entries,ready:entries.every(Boolean),legacyEntries};
    }
  }
  return {entries,ready:entries.every(Boolean)};
}
export const clarity = (slide,focus) => Math.exp(-((focus-[.35,.72][slide])**2)/.013);
// Clearance for the sample under the objective, cup opening, cover and stage.
const clearance={Slide:.055,Lens:.075,Cover:.08,Specimen:.14};
// Dimensions shared with the mesh. Use the narrowest inner section for
// insertion, and the full lip to distinguish a missed cup from clear table.
export const cup={inner:.209,outer:.233,wallGap:.001,wrap:.093,stem:.09};
export const stick={x:-.118,z:-.02,w:.063,d:.008};
export function cupContact(id,dx,dz,yaw=0){
  const d=Math.hypot(dx,dz),stem=id==='Stem';
  // The envelope of the unwrapped lateral roots is below 0.091.
  const r=stem?cup.stem:id==='Plant1'?cup.wrap:.091;
  let far=d+r,near=d-r;
  if(stem){
    // Rotate the centre of the cup into the local frame of the attached
    // rectangular ruler. Every corner must clear the glass, even on a turn.
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const x=Math.abs(c*dx-s*dz+stick.x),z=Math.abs(s*dx+c*dz+stick.z);
    far=Math.max(far,Math.hypot(x+stick.w/2,z+stick.d/2));
    near=Math.min(near,Math.hypot(Math.max(0,x-stick.w/2),Math.max(0,z-stick.d/2)));
  }
  return far<=cup.inner-cup.wallGap?'inside':near>=cup.outer+cup.wallGap?'outside':'wall';
}
export function fits(id,dx,dz,yaw=0){
  if(id==='Stem'||id.startsWith('Plant'))return cupContact(id,dx,dz,yaw)==='inside';
  return Math.hypot(dx,dz)<=clearance[id.replace(/\d+$/,'')];
}
export const contactTime=(t,contact,dt)=>clamp(t+(contact?dt:0),0,5);
export const waterLevel = (blocked,t) => 100-(blocked?1:36)*clamp(t/5,0,1);
export const capillaryHeight = t => .60*Math.sqrt(clamp(t/5,0,1));
// A 0.65 L bell initially holds 7.5 mg vapor. Its cool wall limits
// the vapor mass to 11.3 mg. 5 s represents an hour of emission.
// Each visible drop represents 3 mg, with the remainder in a thin film.
export function condensation(mg) {
  const total=7.5+Math.max(0,mg),liquid=Math.max(0,total-11.3);
  return {vapor:Math.min(11.3,total),liquid,count:Math.floor(liquid/3)};
}
export const dropletCount=(leafy,t)=>condensation((leafy?100:1)*clamp(t/5,0,1)).count;
export const sections = ['씨방 속 밑씨','자라는 열매 속 어린 씨','익은 열매 속 씨'];
export const flowerSection = i => sections[i];
export const isPlant=q=>['cells','roots','stems','leaves','flower-fruit'].includes(q);
export function plantReading(q,i,magnification=40){
  switch(q){
    case 'cells':return magnification+'× · '+featureInField('Slide'+i,magnification/10);
    case 'roots':return waterLevel(i===1,5)+' mL';
    case 'leaves':return dropletCount(i===0,5)+'방울';
    case 'stems':return i?'단면 둘레에 붉게 물든 물관':'물관을 따라 60 cm 상승';
    case 'flower-fruit':return flowerSection(i);
  }
}
export function plantEntry(q,i,v){
  if(!isPlant(q)||!v||typeof v!=='string'||i<0||i>=lessons[q][2].length)return false;
  return [40,100,400].some(zoom=>v===plantReading(q,i,zoom));
}

export function sunPath(hour,h=.30) {
  // Local solar time, 37° N, equinox (declination 0°).
  const H=radians(15*(clamp(hour,8,16)-12)), lat=radians(37);
  const x=-Math.sin(H), y=Math.cos(lat)*Math.cos(H), z=Math.sin(lat)*Math.cos(H);
  const altitude=Math.asin(y)*180/Math.PI;
  const azimuth=(Math.atan2(x,-z)*180/Math.PI+360)%360;
  const shadowX=-h*x/y,shadowZ=-h*z/y;
  return {altitude,azimuth,length:Math.hypot(shadowX,shadowZ),x,y,z,shadowX,shadowZ};
}
export const starAngle = hours => 15*hours;
export const illuminance = degrees => Math.max(0,Math.cos(radians(degrees)));
export function dayPhase(degrees) {
  const dot=Math.cos(radians(degrees));
  return Math.abs(dot)<.01?'낮밤 경계':dot>0?'낮':'밤';
}
export const constellations = ['사자자리','백조자리','페가수스자리','오리온자리'];
export function orbitPhase(angle) {
  const i=((Math.round(angle/(Math.PI/2))%4)+4)%4;
  return {i,sky:constellations[i],x:Math.cos(angle),z:-Math.sin(angle)};
}
export function orbitView(x,z) {
  if(Math.abs(Math.hypot(x,z)-.65)>.085) return null;
  const angle=Math.atan2(-z,x),phase=orbitPhase(angle);
  const station=mounts.orbit['Station'+phase.i];
  return {...phase,degrees:(angle*180/Math.PI+360)%360,
    station:Math.hypot(x-station[0],z-station[2])<=.105?phase.i:null};
}

// Coordinates of the contact surfaces, and the distance from each object's origin to its base.
export const mounts = {
  cells: {Slide0:[0,.41,-.18,.012],Slide1:[0,.41,-.18,.012]},
  roots: {Plant0:[-.62,.10,-.22,0],Plant1:[.62,.10,-.22,0]},
  stems: {Stem:[0,.10,-.22,0],Lens:[0,.72,-.22,0]},
  leaves: {Cover0:[-.62,.09,-.38,0],Cover1:[.62,.09,-.38,0]},
  'flower-fruit': Object.fromEntries([0,1,2].map(i=>['Specimen'+i,[0,.34,-.27,0]])),
  orbit: Object.fromEntries(constellations.map((_,i)=>{
    const {x,z}=orbitPhase(i*Math.PI/2);
    return ['Station'+i,[.65*x,.13,.65*z,.085]];
  })),
};
export function contactShape(id,offset) {
  if(id==='Earth') return {radius:offset};
  return {half:id.startsWith('Slide')?[.155,offset,.075]:[.085,.015,.085],
    centerY:id.startsWith('Slide')?0:.015};
}
