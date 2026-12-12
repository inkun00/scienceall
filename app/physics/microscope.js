export const objectives=[4,10,40];
export const samples={
  Algae:{name:'해캄',focus:.32,feature:'초록색 세포가 이어진 실 모양과 나선형 엽록체'},
  Ciliate:{name:'짚신벌레',focus:.72,feature:'섬모가 있는 한 세포의 움직임'},
  Slide0:{name:'양파 표피',focus:.35,feature:'세포벽과 핵'},
  Slide1:{name:'잎 표피',focus:.72,feature:'기공과 공변세포의 엽록체'},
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
  const a=time*.44+2*i+j;
  return [i*570+78*Math.sin(a),j*550+51*Math.cos(a),Math.atan2(-51*Math.sin(a),78*Math.cos(a))];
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
