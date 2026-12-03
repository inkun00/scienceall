export const CUP_WATERLINE=99;
export const CUP_OPENING=72;
export const CUP_ROOM={left:82,right:318};
export const CUP_REST={x:50,y:22,angle:0};
const halfHeight=19,rimRadius=25;
// Approximate lab scale of 2.5 mm per board unit; air is treated as isothermal.
const pressurePerUnit=1000*9.81*.0025/101325;
const layers=Array.from({length:28},(_,i)=>{
  const v=-19+(i+.5)*38/28,r=25-(v+19)*5/38;
  return {v,r,weight:r*r};
});
const totalWeight=layers.reduce((sum,{weight})=>sum+weight,0);
const pressure=y=>1+Math.max(0,y-CUP_WATERLINE)*pressurePerUnit;

export function cupProfile(pose) {
  const angle=pose.angle*Math.PI/180, sin=Math.sin(angle),cos=Math.cos(angle);
  const cx=pose.x*4,cy=pose.y*2;
  const rimY=cy+halfHeight*cos;
  return {sin,cos,cx,cy,rimY,high:rimY-rimRadius*Math.abs(sin),low:rimY+rimRadius*Math.abs(sin),
    highX:cx-halfHeight*sin-Math.sign(sin)*rimRadius*cos,
    paperEdge:cy-11*cos+Math.hypot(11*sin,6*cos)};
}

export function clampCupAgainstRim(previous,next) {
  const shape=cupProfile(next);
  if(shape.low<=CUP_OPENING)return next;
  const maxWidth=rimRadius*shape.cos+halfHeight*Math.abs(shape.sin);
  const minX=(CUP_ROOM.left+maxWidth)/4,maxX=(CUP_ROOM.right-maxWidth)/4;
  if(next.x>=minX && next.x<=maxX)return next;
  if(cupProfile(previous).low>CUP_OPENING && previous.x>=minX-2 && previous.x<=maxX+2){
    return {...next,x:Math.max(minX,Math.min(maxX,next.x))};
  }
  return {...next,y:next.y-(shape.low-CUP_OPENING+.1)/2};
}

function circleBefore(u) {
  if(u<=-1)return 0;
  if(u>=1)return 1;
  return .5+(Math.asin(u)+u*Math.sqrt(1-u*u))/Math.PI;
}

export function cupVolumeAbove(pose,y) {
  const {cy,sin,cos}=cupProfile(pose), slope=Math.abs(sin);
  if(slope<1e-8){
    const cut=Math.max(-19,Math.min(19,(cy-y)/cos));
    const r=25-(cut+19)*5/38;
    return (19-cut)*(r*r+20*r+400)/(38*(625+500+400));
  }
  return layers.reduce((sum,{v,r,weight})=>
    sum+weight*circleBefore((y-cy+v*cos)/(r*slope)),0)/totalWeight;
}

export function cupWaterSurfaceSpan(pose,y) {
  const {cx,cy,sin,cos}=cupProfile(pose);
  const corners=[[-25,-19],[25,-19],[20,19],[-20,19]]
    .map(([u,v])=>({x:cx+u*cos+v*sin,y:cy+u*sin-v*cos}));
  const xs=[];
  for(const [i,a] of corners.entries()){
    const b=corners[(i+1)%corners.length];
    if(a.y===b.y || y<Math.min(a.y,b.y) || y>Math.max(a.y,b.y))continue;
    xs.push(a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y));
  }
  if(xs.length<2)return null;
  return [Math.min(...xs),Math.max(...xs)];
}

function internalLevel(pose,air) {
  const shape=cupProfile(pose);
  let lo=shape.cy-halfHeight*shape.cos-rimRadius*Math.abs(shape.sin);
  let hi=shape.low;
  for(let i=0;i<24;i++){
    const mid=(lo+hi)/2;
    if(cupVolumeAbove(pose,mid)*pressure(mid)<air)lo=mid;
    else hi=mid;
  }
  return (lo+hi)/2;
}

export function createAirCup({pose=CUP_REST,wet=false,seen=[],air=1,trial=null}={}) {
  return {pose,wet,seen,air,trial,waterline:null,airFraction:1,bubbles:[],bubbleCredit:0};
}

export function advanceAirCup(state,pose,dt) {
  const shape=cupProfile(pose);
  const fullyIn=shape.high>CUP_WATERLINE+.1;
  const fullyOut=shape.low<=CUP_WATERLINE;
  let {air,wet,trial,seen,bubbleCredit}=state;
  let bubbles=state.bubbles.map(b=>({...b,age:b.age+dt})).filter(b=>b.age<.85 && b.y-45*b.age>CUP_WATERLINE-2);
  let waterline=null,airFraction=1;
  if(fullyOut){
    air=1;
    bubbleCredit=0;
    if(trial){
      const added=trial.startedDry && trial.upright && !trial.vented && !wet ? 'upright'
        : trial.startedDry && trial.vented && wet ? 'tilted' : null;
      if(added && !seen.includes(added))seen=[...seen,added];
    }
    trial=null;
  }else if(!fullyIn){
    // Part of the mouth is open to room air; the inner water surface can then
    // equilibrate with the tank, rather than producing sealed-pocket bubbles.
    waterline=CUP_WATERLINE;
    airFraction=cupVolumeAbove(pose,waterline);
    air=airFraction;
    bubbleCredit=0;
  }else{
    trial??={startedDry:!wet,upright:false,vented:false};
    const escapeCapacity=cupVolumeAbove(pose,shape.high)*pressure(shape.high);
    const loss=Math.max(0,air-escapeCapacity)*(1-Math.exp(-dt*5.6));
    air-=loss;
    bubbleCredit+=loss;
    if(bubbleCredit>=.022){
      trial={...trial,vented:true};
      const emitted=Math.min(4,Math.floor(bubbleCredit/.022));
      for(let i=0;i<emitted;i++){
        bubbles.push({x:shape.highX+i*1.5,y:shape.high,age:i*.035});
      }
      bubbles=bubbles.slice(-12);
      bubbleCredit-=emitted*.022;
    }
    if(!wet && !trial.upright && Math.abs(pose.angle)<=7 && shape.cy>=120){
      trial={...trial,upright:true};
    }
    waterline=internalLevel(pose,air);
    airFraction=cupVolumeAbove(pose,waterline);
  }
  if(waterline!==null && airFraction<.997 && shape.paperEdge>=waterline+.15)wet=true;
  return {pose,air,wet,trial,seen,waterline,airFraction,bubbles,bubbleCredit,fullyIn};
}
