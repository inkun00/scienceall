import { skyRecord, constellations, orbitPhase } from './earthMotion.js';
export { sunPath, starAngle, illuminance, dayPhase, constellations, orbitPhase, orbitView } from './earthMotion.js';
import { featureInField } from './microscope.js';

export const lessons = {
  cells: ['표본과 초점 손잡이로 세포 찾기', '40배부터 두 표피를 관찰해요. 초점을 맞추고 배율을 높여 양파 세포의 핵을 찾아요.', ['양파 표피','잎 표피']],
  roots: ['뿌리가 있는 표본의 물 흡수', '표본을 각각 원하는 물컵에 담그고 같은 시간 동안 남은 물의 양을 비교해요.', ['뿌리 노출','뿌리 차단']],
  stems: ['줄기의 물 이동 통로 추적', '줄기 끝을 돋보기로 살펴보고, 색 물이 올라올 때 물이 지나는 통로가 어떻게 달라지는지 찾아요.', ['색소 상승','단면의 통로']],
  leaves: ['잎 있는 가지에서 생긴 물방울', '투명 덮개를 하나씩 씌워 물방울을 비교해요. 아래 ‘빛과 녹말 비교 실험’도 해요.', ['잎 있는 가지','잎 없는 가지']],
  'flower-fruit': ['꽃과 열매 단면 비교', '토마토 꽃과 두 열매를 원하는 순서로 관찰대에 올려 밑씨와 씨의 위치를 비교해요.', ['꽃','덜 익은 열매','익은 열매']],
  'sun-path': ['태양 추적과 그림자 자국', '모형에서 태양이나 시간 손잡이를 잡아 오전 8시, 정오, 오후 4시의 그림자를 같은 높이의 막대로 비교해요.', ['오전 8시','정오','오후 4시']],
  'star-path': ['남쪽 하늘의 별과 북극성 추적', '시간을 바꿔 처음, 3시간 뒤, 6시간 뒤 남쪽의 알타이르와 북쪽의 북극성을 비교해요.', ['처음','3시간 뒤','6시간 뒤']],
  'day-night': ['지구본을 돌려 낮과 밤 찾기', '조명을 비춘 지구본을 돌려 같은 마을이 낮과 밤에 받는 빛을 비교해요.', ['낮','밤']],
  orbit: ['공전 궤도와 계절 별자리', '지구를 끌어 봄·여름·가을·겨울 위치로 옮겨요. 같은 시각에 우리나라에서 볼 수 있는 별자리를 비교해요.', ['봄','여름','가을','겨울']],
};

export const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n));
export function record(quest,value) {
  const entries=lessons[quest][2].map((_,i)=>typeof value?.entries?.[i]==='string' ? value.entries[i] : '');
  // Preserve only evidence that matched the former specimen and magnification.
  if (quest==='flower-fruit' && entries[0]==='씨방 속 밑씨') entries[0]=flowerSection(0);
  if (quest==='stems') {
    ['물관을 따라 60 cm 상승','단면 둘레에 붉게 물든 물관'].forEach((old,i)=>{
      if(entries[i]===old)entries[i]=plantReading(quest,i);
    });
  }
  if (quest==='cells') {
    const former=[
      {100:'세포벽과 핵',400:'세포벽과 핵'},
      {40:'굽은 세포벽과 작은 점처럼 보이는 기공',100:'기공과 기공 주변의 공변세포',400:'기공과 공변세포의 엽록체'}
    ];
    entries.forEach((entry,i)=>{
      for(const [zoom,feature] of Object.entries(former[i])) {
        if(entry===zoom+'× · '+feature || (i===0&&entry===zoom+'× · 작은 칸이 나란히 놓인 양파 세포')) entries[i]=plantReading(quest,i,Number(zoom));
      }
    });
  }
  if (isPlant(quest)){
    const complete=entries.every((e,i)=>plantEntry(quest,i,e));
    if(quest==='leaves'){
      const starch=['청람색 / 황갈색','황갈색 / 청람색'].includes(value?.starch)?value.starch:'';
      return {entries,starch,ready:complete&&!!starch};
    }
    return {entries,ready:complete&&(quest!=='cells'||parseInt(entries[0],10)>=100)};
  }
  return skyRecord(quest,value);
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
export const sections = ['암술 속 밑씨','자라는 열매 속 어린 씨','익은 열매 속 씨'];
export const flowerSection = i => sections[i];
export const isPlant=q=>['cells','roots','stems','leaves','flower-fruit'].includes(q);
export function plantReading(q,i,magnification=40){
  switch(q){
    case 'cells':return magnification+'× · '+featureInField('Slide'+i,magnification/10);
    case 'roots':return waterLevel(i===1,5)+' mL';
    case 'leaves':return dropletCount(i===0,5)+'방울';
    case 'stems':return i?'단면 둘레에 붉게 물든 통로':'통로를 따라 60 cm 상승';
    case 'flower-fruit':return flowerSection(i);
  }
}
export function plantEntry(q,i,v){
  if(!isPlant(q)||!v||typeof v!=='string'||i<0||i>=lessons[q][2].length)return false;
  return [40,100,400].some(zoom=>v===plantReading(q,i,zoom));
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
