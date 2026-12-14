// School model: g, mL, kg/m³. Water is metered nominally at 1 g/mL.
// NaCl by mass (%), Perry's Handbook 6e at 10 and 25 °C, linear to 20 °C.
// https://www.handymath.com/cgi-bin/nacltble.cgi?submit=Entry
const salt=[
  [0,998.2], [1,1007.07,1004.09], [2,1014.42,1011.12], [4,1029.20,1025.30],
  [8,1059.07,1054.12], [12,1089.46,1083.65], [16,1120.56,1114.01],
  [20,1152.54,1145.33], [24,1185.57,1177.76], [26,1202.54,1194.43],
].map(([x,c,w])=>[x,w==null?c:(c+2*w)/3]);
// Sucrose, 20 °C, 5% steps through 75%. https://www.lclane.net/text/sucrose.html
const sugar=[998.2,1018,1038,1059,1081,1104,1127,1151,1176,1203,1230,1258,1286,1316,1347,1379]
  .map((rho,i)=>[i*5,rho]);
const water=[[20,998.2],[40,992.2],[60,983.2],[80,971.8]];
function interpolate(rows,input){
  // Extend the last interval only to the modelled saturation point.
  let i=1;
  while(i+1<rows.length && rows[i][0]<input)i++;
  const [a,b]=rows[i-1], [x,y]=rows[i];
  return b+(y-b)*(input-a)/(x-a);
}
export const brineDensity=percent=>interpolate(salt,Math.max(0,Math.min(percent,26.5)));
export const sugarDensity=percent=>interpolate(sugar,Math.max(0,Math.min(percent,79)));
const expansion=t=>998.2/interpolate(water,Math.max(20,Math.min(80,t)));

// In a mixed sample, approximate each solute's volume increment independently.
// The water expansion factor is a first approximation for warmed sugar syrup.
// Displaced volume includes settled, undissolved solids (not their pore space).
export function volumes(b,t=20) {
  const w=b.water, a=b.dissolved.salt, c=b.dissolved.sugar;
  const contribution=(mass,density)=>mass?(w+mass)*998.2/density(100*mass/(w+mass))-w:0;
  const liquid=(w+contribution(a,brineDensity)+contribution(c,sugarDensity))*expansion(t);
  const solid=Math.max(0,b.salt-a)/2.16+Math.max(0,b.sugar-c)/1.59;
  return {liquid,solid,total:liquid+solid};
}
export const fillLimit=q=>q==='temperature'?100:q==='concentration'?175:196;
export const graduatedHeight=(q,ml)=>.02+.49*Math.min(1,Math.max(0,ml/fillLimit(q)));
export function solutionLevel(q,b,t){
  return graduatedHeight(q,volumes(b,t).total);
}

// A mixed overflow carries the same liquid mass fractions as the beaker.
// When more crystals arrive than would fit even in an empty beaker, they
// tumble over the rim too. Keep a wet sample so the next step is well defined.
export function drainExcess(q,b,t=20){
  const {liquid,solid,total}=volumes(b,t);
  const excess=total-fillLimit(q);
  if(excess<1e-8)return null;
  const fraction=Math.min(Math.max(0,1-.001/b.water),excess/liquid);
  const grit=solid>0?Math.min(1,Math.max(0,excess-fraction*liquid)/solid):0;
  const out={water:b.water*fraction};
  b.water-=out.water;
  for(const k of ['salt','sugar']){
    const dissolved=b.dissolved[k]*fraction;
    out[k]=dissolved+Math.max(0,b[k]-b.dissolved[k])*grit;
    b.dissolved[k]-=dissolved;
    b[k]=Math.max(b.dissolved[k],b[k]-out[k]);
  }
  return out;
}
