export const objectives=[4,10,40];
export const samples={
  Algae:{name:'해캄',focus:.32,feature:'실처럼 긴 모습과 꼬인 초록색 띠'},
  Ciliate:{name:'짚신벌레',focus:.72,feature:'길쭉한 몸으로 헤엄치는 모습'},
  Slide0:{name:'양파 표피',focus:.35,feature:'작은 칸이 나란히 놓인 양파 세포와 핵'},
  Slide1:{name:'잎 표피',focus:.72,feature:'잎의 작은 구멍인 기공과 주위 세포'},
};
const clamp=(v,min,max,initial)=>Number.isFinite(v)?Math.min(max,Math.max(min,v)):initial;
export function optics(v={}){
  const objective=objectives.includes(v.objective)?v.objective:4;
  return {objective,focus:clamp(v.focus,0,1,0),light:clamp(v.light,0,1,.84),
    x:clamp(v.x,-3000,3000,0),y:clamp(v.y,-3000,3000,0)};
}
// The same specimen coordinates drive both the drawing and the evidence check.
// Require a recognizable structure inside both circles, not just overlapping glass.
export const sampleRadius=2300;
export const strandAngle=-.31, strandPitch=385;
export function swimmerPose(i,j,time){
  // Individual paths in a thin wet mount. The central swimmer stays
  // findable at high power. Vary speed and phase without teleporting.
  const k=i*17+j*31,phi=2*i+j;
  const w=.82+.33*Math.sin(4.37*k),a=time*w+phi;
  const r=86+25*Math.cos(k*4.12),h=52+14*Math.sin(k*1.8);
  const x=i*570+88*Math.sin(k*37.2)+r*Math.sin(a)+13*Math.sin(3*a);
  const y=j*550+94*Math.sin(k*9.9)+h*Math.cos(a)+14*Math.sin(2*a);
  const heading=Math.atan2(-h*Math.sin(a)+28*Math.cos(2*a),r*Math.cos(a)+39*Math.cos(3*a));
  return [x,y,heading];
}
export function tissueCell(leaf,row,col){
  const dx=leaf?118:295,dy=leaf?76:104;
  const u=col*dx+(row%2)*dx*.48,v=row*dy;
  let seed=(row+190)*10241+col+140;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  return {u,v,dx,dy,nx:-dx*(.1+random()*.24),ny:(random()-.5)*55,pore:(row+col)%2===0};
}
function hasStructure(id,x,y,r,time){
  if(Math.hypot(x,y)>sampleRadius+r)return false;
  const inside=(u,v,pad)=>Math.hypot(u,v)+pad<sampleRadius && Math.hypot(u-x,v-y)+pad<r;
  if(id==='Algae'){
    // Rotate back into the filament's local frame. A strip must contain
    // a complete cross-section and enough length to see the spiral.
    const u=x*Math.cos(strandAngle)+y*Math.sin(strandAngle);
    const v=y*Math.cos(strandAngle)-x*Math.sin(strandAngle);
    for(let i=-6;i<=6;i++){
      const h=i*strandPitch;
      const half=Math.sqrt(Math.max(0,(sampleRadius-40)**2-h*h));
      if(half>0 && Math.hypot(Math.max(0,Math.abs(u)-half),v-h)+40<r)return true;
    }
    return false;
  }
  if(id==='Ciliate'){
    for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
      const [u,v]=swimmerPose(i,j,time);
      if(inside(u,v,45))return true;
    }
    return false;
  }
  const leaf=id==='Slide1';
  const {dx,dy}=tissueCell(leaf,0,0);
  for(let row=Math.floor((y-r)/dy)-1;row<=Math.ceil((y+r)/dy)+1;row++){
    for(let col=Math.floor((x-r)/dx)-1;col<=Math.ceil((x+r)/dx)+1;col++){
      const {u,v,nx,ny,pore}=tissueCell(leaf,row,col);
      if(leaf?pore&&inside(u,v,25):inside(u+nx,v+ny,16))return true;
    }
  }
  return false;
}
// The smallest structures are deliberately drawn only in the enlarged
// views. Describe the recorded field, including when a saved slide is replayed.
export function featureInField(id,objective){
  if(id==='Ciliate'&&objective!==40)return '타원형 몸 하나가 스스로 헤엄치는 모습';
  if(id==='Algae'&&objective===4)return '초록색 실처럼 길게 이어진 모습';
  if(id==='Slide0'&&objective===4)return '길게 이어진 표피 세포의 윤곽';
  if(id==='Slide1'&&objective===4)return '굽은 세포의 윤곽과 작은 점처럼 보이는 기공';
  if(id==='Slide1'&&objective===10)return '기공과 기공 주변의 세포';
  return samples[id]?.feature??'';
}
export function opticalField(id,v={},time=0){
  const state=optics(v),{objective,focus,light,x,y}=state;
  const sample=Object.hasOwn(samples,id)?samples[id]:null;
  // 18 mm field number. Focus travel is normalized, not a calibrated z axis.
  const width=18000/objective;
  const miss=sample?Math.abs(sample.focus-focus):1;
  const clarity=sample?Math.exp(-((miss*(objective/4)**.8)**2)/.013):0;
  const visible=!!sample && light>.08 && hasStructure(id,x,y,width/2,time);
  return {...state,id:sample?id:null,width,magnification:10*objective,
    clarity,visible,sharp:visible && clarity>.9};
}
export function shiftStage(v,dx,dy,diameter){
  const scale=18000/v.objective/Math.max(1,diameter);
  return optics({...v,x:v.x+dx*scale,y:v.y+dy*scale});
}
