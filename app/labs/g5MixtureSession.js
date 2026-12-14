// Sieve and cartridge rows compare different refills. The other three
// experiments certify only the material still present on the bench.
const fields={
  'magnet-sort':['past'],
  layers:['plug','trapped','water','oil','cups','spill','opening','mixing'],
  'salt-sand':['mass','temperature','heatIn','heatOut','ambientHeat','power',
    'evaporated','filteredSalt','filteredWater','sediment','solution']
};
const massNames=['water','sand','saltDissolved','saltSolid'];
const positive=x=>Number.isFinite(x)&&x>=0;
const unit=x=>positive(x)&&x<=1;
const same=(a,b)=>Math.abs(a-b)<1e-5;
const liquid=c=>positive(c?.water)&&positive(c?.oil);
const ironIds=Array.from({length:4},(_,i)=>'Iron'+i);

function valid(q,data) {
  if(q==='layers'){
    if(!liquid(data)||!liquid(data.spill)||!Array.isArray(data.cups)||data.cups.length!==2||
       !data.cups.every(liquid)||![data.plug,data.opening,data.mixing].every(unit))return false;
    const sum=k=>data[k]+data.spill[k]+data.cups[0][k]+data.cups[1][k];
    return same(sum('water'),60)&&same(sum('oil'),40)&&
      (data.trapped===null||positive(data.trapped)&&data.trapped<=120-data.water-data.oil+1e-6);
  }
  if(q==='magnet-sort')return [data.past,data.delivered].every(a=>Array.isArray(a)&&a.length===4&&
    a.every(x=>typeof x==='boolean'));
  if(q==='salt-sand'){
    const portions=['Sample','Bottle','Paper','Dish','bench'].map(id=>data.mass?.[id]);
    if(!portions.every(p=>massNames.every(k=>positive(p?.[k])))||
      ![data.evaporated,data.filteredSalt,data.filteredWater,data.heatIn,data.heatOut,data.ambientHeat].every(positive))return false;
    const sum=k=>portions.reduce((n,p)=>n+p[k],0);
    return same(sum('saltSolid')+sum('saltDissolved'),8)&&same(sum('sand'),12)&&
      same(sum('water')+data.evaporated,50)&&unit(data.power)&&
      positive(data.temperature)&&data.temperature>=20&&data.temperature<=100.00001&&
      (data.solution==null||positive(data.solution)&&(data.solution<=50||same(data.solution,50)));
  }
  return false;
}
export function capture(q,state,items){
  if(!fields[q])return;
  const data={poses:{},spilledMl:state.spilledMl,puddle:state.puddle};
  for(const key of fields[q])data[key]=state[key];
  for(const [id,{body}] of Object.entries(items)){
    const {x,y,z}=body.translation(),r=body.rotation();
    data.poses[id]=[x,y,z,r.x,r.y,r.z,r.w];
  }
  if(q==='magnet-sort')data.delivered=ironIds.map(id=>!!items[id].delivered);
  return structuredClone(data);
}
export function restoreMixture(q,saved,state,items){
  const src=saved?.bench;
  if(!fields[q]||!src||saved.experiment!==q||!valid(q,src))return false;
  const data=structuredClone(src);
  for(const id of Object.keys(items)){
    const p=data.poses?.[id];
    if(!Array.isArray(p)||p.length!==7||!p.every(Number.isFinite)||
       p.slice(0,3).some(x=>Math.abs(x)>3)||!same(Math.hypot(...p.slice(3)),1))return false;
  }
  for(const key of fields[q])state[key]=data[key];
  state.puddle=data.puddle;
  state.spilledMl=data.spilledMl;
  for(const [id,{body}] of Object.entries(items)){
    const [x,y,z,i,j,k,w]=data.poses[id];
    body.setTranslation({x,y,z},true);
    body.setRotation({x:i,y:j,z:k,w},true);
  }
  if(q==='magnet-sort')ironIds.forEach((id,i)=>{items[id].delivered=data.delivered[i]&&data.past[i];});
  if(q==='salt-sand'&&data.solution!=null&&data.solution>=7.995/.36)
    state.saved.entries[0]='물 '+Number(data.solution.toFixed(2))+' g에 녹은 소금 8 g';
  return true;
}
