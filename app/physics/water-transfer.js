// Common scale for the two cylindrical interiors (board units per cm).
const scale = 12;
export const TRANSFER_CUPS = [
  {id:'wide',label:'넓은 그릇',x:90,w:104,h:74,radius:46,height:69},
  {id:'narrow',label:'좁은 그릇',x:310,w:66,h:96,radius:30,height:91},
].map(cup=>({...cup, y:186-cup.h/2, rim:186-cup.h/2-cup.height/2,
  heightCm:cup.height/scale,baseArea:Math.PI*(cup.radius/scale)**2}));

export function transferWaterDepth(volume, cup, hasStone) {
  const planeArea=cup.baseArea;
  // The stone occupies up to 10 cm³, with a 5 cm² model cross-section.
  if(!hasStone)return volume/planeArea;
  return volume<2*(planeArea-5)?volume/(planeArea-5):(volume+10)/planeArea;
}

export function transferStoneCup(point,positions={}) {
  return TRANSFER_CUPS.find(cup=>{
    const position=positions[cup.id]??cup;
    return Math.abs(point.x-position.x)<=cup.radius-13 && point.y<=position.y-cup.height/2+9;
  })?.id??null;
}

const slices=Array.from({length:48},(_,i)=>{
  const x=(i+.5)/24-1;
  return {x,width:Math.sqrt(1-x*x)};
});
const sumWidth=slices.reduce((sum,p)=>sum+p.width,0);

export function retainedWater(cup, degrees) {
  if(degrees>=90)return 0;
  const slope=Math.tan(degrees*Math.PI/180);
  const volume=slices.reduce((sum,{x,width})=>
    sum+width*Math.max(0,cup.heightCm-(1-x)*cup.radius/scale*slope),0);
  return cup.baseArea*volume/sumWidth;
}

// Tilting is coupled to lifting while approaching the receiver. Position is
// not snapped to the other cup: the water lands directly below the low rim.
export function transferPourPose(id,point,targetPoint,stone) {
  const i=id==='wide'?0:1, cup=TRANSFER_CUPS[i], other=TRANSFER_CUPS[1-i];
  const target={...other,x:targetPoint?.x??other.x,
    rim:(targetPoint?.y??other.y)-other.height/2};
  const dir=i===0?1:-1, approach=target.x-dir*cup.height/2;
  const along=dir*(point.x-approach);
  const near=along>=-(target.radius-4) && along<=target.radius+cup.radius+27;
  const degrees=near && stone!==id ? 90*Math.min(1,Math.max(0,(target.rim+8-point.y)/60)) : 0;
  const angle=degrees*Math.PI/180;
  const lip={
    x:point.x+dir*(cup.radius*Math.cos(angle)+cup.height/2*Math.sin(angle)),
    y:point.y+cup.radius*Math.sin(angle)-cup.height/2*Math.cos(angle),
  };
  const enters=degrees>0 && Math.abs(lip.x-target.x)<=target.radius-1 && lip.y<target.rim-1;
  return {id, target:enters?target.id:null, angle:dir*degrees,
    retained:retainedWater(cup,degrees),lip};
}

export function advanceTransferPour(water,pose,seconds) {
  if(!pose || seconds<=0)return water;
  const cup=TRANSFER_CUPS[pose.id==='wide'?0:1];
  const excess=Math.max(0,water[pose.id]-pose.retained);
  if(!excess)return water;
  // Torricelli-style flow for a fixed tilt over this frame. Integrate dV/dt
  // proportional to sqrt(excess) exactly so splitting a frame changes nothing.
  const k=.62*.65*Math.sqrt(2*981/cup.baseArea);
  const remaining=Math.max(0,Math.sqrt(excess)-k*seconds/2)**2;
  const amount=excess-remaining;
  if(amount<=0)return water;
  const next={...water,[pose.id]:Math.max(0,water[pose.id]-amount)};
  if(pose.target)next[pose.target]+=amount;
  else {
    next.spilled+=amount;
    next.spillX=((water.spillX??0)*water.spilled+pose.lip.x*amount)/next.spilled;
  }
  return next;
}

export function transferReadingComplete(water,total) {
  return water.wide<1e-6 && water.spilled<1e-6 && Math.abs(water.narrow-total)<1e-6;
}
