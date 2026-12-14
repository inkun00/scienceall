// Interior radii in bench units. This polyline is shared by the glass,
// the two moving liquid surfaces and the hydrostatic head calculation.
// Volumes are calibrated to 120 mL up to the neck. Time is compressed.
export const profile=[
  [0,.013],[.092,.013],[.116,.031],[.16,.075],[.22,.137],
  [.28,.192],[.34,.227],[.382,.235],[.417,.229],[.452,.209],
  [.483,.174],[.506,.125],[.517,.075],[.532,.044],[.594,.044]
];

let volume=0;
const slices=profile.slice(1).map(([h,r],i)=>{
  const [base,a]=profile[i],start=volume;
  volume+=Math.PI*(h-base)*(a*a+a*r+r*r)/3;
  return {start,end:volume,base,h,a,r};
});
const capacity=120;
export function surfaceAt(ml){
  const v=Math.max(0,Math.min(1,ml/capacity))*volume;
  const {base,h,a,r,start,end}=slices.find(p=>v<=p.end);
  const fraction=(v-start)/(end-start);
  const radius=a===r?a:Math.cbrt(a**3+(r**3-a**3)*fraction);
  return {height:base+(h-base)*(a===r?fraction:(radius-a)/(r-a)),radius};
}
export function radiusAt(y){
  const {base,h,a,r}=slices.find(p=>y<=p.h)??slices.at(-1);
  return a+(r-a)*Math.max(0,Math.min(1,(y-base)/(h-base)));
}
export function head(water,oil){
  const bottom=surfaceAt(water).height;
  return bottom+.92*(surfaceAt(water+oil).height-bottom);
}
const startHead=head(60,40);
// One unit represents ~40 cm here; 1 atmosphere supports ~10.33 m of water.
const barometer=10.33/.40;
export function setPlug(s,value){
  if(!Number.isFinite(value))return;
  s.plug=Math.max(0,Math.min(1,value));
  if(s.plug<.025){
    s.trapped??=capacity-s.water-s.oil;
  }else s.trapped=null;
}
function suction(s,v){
  return s.trapped==null?0:barometer*(1-s.trapped/(capacity-v));
}
export function discharge(s,dt){
  const {water,oil,opening}=s,total=water+oil;
  const available=head(water,oil)-suction(s,total);
  if(!opening||!total||available<1e-7)return 0;
  // Torricelli, relative to the initial flow through a fully open tap.
  const density=water?1-.08*s.mixing*oil/total:.92;
  const q=24*opening*Math.sqrt(available/(startHead*density));
  let amount=Math.min(total,q*dt);
  if(s.trapped!=null){
    // Boyle's law: the air pocket expands. Do not overshoot equilibrium
    // on a single step, even when changing the stopper at full flow.
    const possible=x=>{
      const w=Math.max(0,water-x);
      return head(w,Math.max(0,total-x-w))>=suction(s,total-x);
    };
    if(!possible(amount)){
      let lo=0,hi=amount;
      for(let i=0;i<22;i++){
        const m=(lo+hi)/2;
        if(possible(m))lo=m;else hi=m;
      }
      amount=lo;
    }
  }
  return amount;
}

// Energy delivered to an evaporating dish. Real specific and latent heat
// of water in J/g, a 30 g water-equivalent dish, teaching time scale.
// Heat below boiling can evaporate water; that heat cannot warm it again.
export const latent=2257;
export function heatingStep(s,dt){
  const water=s.mass.Dish.water;
  const capacity=4.184*(30+water);
  const power=s.onHeater?s.power:0;
  const available=capacity*Math.max(0,s.temperature-20);
  const convection=(s.temperature-20)*.18*capacity;
  const energy=Math.max(0,available+(power*28000-convection)*dt);
  // Ambient moisture exchange is very slow. A weak heat input supplies
  // the additional surface flux. Excess at 100 °C goes into vaporisation.
  const exposure=water?Math.min(1,water/2):0;
  const below=.001*dt+Math.min(energy/latent,
    .18*exposure*dt*Math.max(0,(s.temperature-20)/80)**4);
  const excess=Math.max(0,energy-80*capacity);
  const loss=Math.min(water,Math.max(below,excess/latent));
  const used=loss*latent;
  const remaining=Math.min(80*capacity,Math.max(0,energy-used));
  s.heatIn+=power*28000*dt;
  // Include the sensible heat leaving with evaporated water.
  s.heatOut+=convection*dt+Math.max(0,energy-used-remaining)+remaining*loss/(30+water);
  s.ambientHeat+=Math.max(0,used-energy);
  s.temperature=20+remaining/capacity;
  s.mass.Dish.water-=loss;
  s.evaporated+=loss;
  s.steaming=loss>0&&s.temperature>45;
}
