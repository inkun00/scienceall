// JPL planetary physical parameters and J2000 elements, table 1.
// Mean radii in km. Earth uses the Earth-Moon barycentre's orbit.
// We hold the ellipses fixed and advance mean anomaly at a constant rate.
export const AU = 149597870.7;
export const lightSpeed = 299792.458;
const rad = Math.PI / 180;
const catalogue = [
  // key, name, map, radius, semi-major axis, eccentricity, inclination,
  // mean longitude, longitude of perihelion, ascending node, period (years), tilt
  ['Sun','태양','sun',695700,0,0,0,0,0,0,1,7.25],
  ['Mercury','수성','mercury',2439.4,.38709927,.20563593,7.005,252.25,77.458,48.331,.240847,.03],
  ['Venus','금성','venus_atmosphere',6051.8,.72333566,.00677672,3.395,181.98,131.602,76.68,.615197,177.4],
  ['Earth','지구','earth_daymap',6371.0084,1.00000261,.01671123,0,100.465,102.938,0,1.000017,23.44],
  ['Mars','화성','mars',3389.5,1.52371034,.0933941,1.85,-4.553,-23.944,49.56,1.880848,25.19],
  ['Jupiter','목성','jupiter',69911,5.202887,.04838624,1.304,34.396,14.728,100.474,11.862,3.13],
  ['Saturn','토성','saturn',58232,9.53667594,.05386179,2.486,49.954,92.599,113.662,29.447,26.73],
  ['Uranus','천왕성','uranus',25362,19.18916464,.04725744,.773,313.238,170.954,74.017,84.017,97.77],
  ['Neptune','해왕성','neptune',24622,30.06992276,.00859048,1.77,-55.12,44.965,131.784,164.79,28.32],
];
export const bodies = catalogue.map(([id,name,map,radius,au,e,i,L,p,node,period,tilt],index)=>({
  id,name,map,radius,au,e,index,tilt:tilt*rad,inclination:i*rad,mean:(L-p)*rad,
  peri:(p-node)*rad,node:node*rad,period:period*365.25,
}));

export function position(body, days=0) {
  const {au,e,mean,period,inclination:i,peri:w,node:n}=body;
  if(!au)return [0,0,0];
  const M=mean+2*Math.PI*(days%period)/period;
  let E=M;
  for(let k=0;k<6;k++)E-=(E-e*Math.sin(E)-M)/(1-e*Math.cos(E));
  const a=au*AU, x=a*(Math.cos(E)-e), y=a*Math.sqrt(1-e*e)*Math.sin(E);
  const u=x*Math.cos(w)-y*Math.sin(w),v=x*Math.sin(w)+y*Math.cos(w);
  return [u*Math.cos(n)-v*Math.cos(i)*Math.sin(n),v*Math.sin(i),-u*Math.sin(n)-v*Math.cos(i)*Math.cos(n)];
}

// A simultaneous distance for a frozen orbital snapshot. No ephemeris or
// retarded-time correction. Interpolate in kilometres, then rebase for WebGL.
export function signalPath(origin,target,days,progress){
  const from=position(origin,days),to=position(target,days);
  const vector=to.map((c,i)=>c-from[i]);
  const length=Math.hypot(...vector),t=Math.min(1,Math.max(0,progress));
  return {from,to,length,travel:length/lightSpeed,elapsed:t*length/lightSpeed,
    point:t===0?from.slice():t===1?to.slice():from.map((c,i)=>c+vector[i]*t)};
}
// Tightening the map must keep both endpoints visible. Keep any valid
// endpoint and any in-flight pulse when the whole segment already fits.
export function innerOrbit({target,source,other,progress}){
  const to=target<=4?target:source===3?4:3;
  const from=source<=4&&source!==to?source:to===0?3:0;
  return {target:to,source:from,other:to===other?target:other,level:0,
    progress:target===to&&source===from?progress:0};
}
export const diameter = b=>Math.round(b.radius*2).toLocaleString('ko-KR')+' km';
export const orbitNote = b=>b.index+'번 · '+b.au.toFixed(3)+' AU';
export const comparisonNote = '목성의 지름은 지구의 약 11배';
export const orbitEvidence = entries=>(bodies.slice(1).every(b=>entries?.[b.id]===orbitNote(b))||
  bodies.slice(1).every(b=>entries?.[b.id]===b.index+'번')) &&
  entries?.Compare===comparisonNote;
export const comparePair = (a,b)=>[a.index,b.index].sort().join() === '3,5';

// Dimensionless world coordinates relative to the target, so the numerical
// precision on a surface never depends on its distance from the Sun.
export const relative = (p,origin,unit)=>p.map((x,i)=>(x-origin[i])/unit);
export function cameraSpan(body,level) {
  const near=body.radius*(body.id==='Saturn'?5.6:3.12);
  return near*Math.pow(71*AU/near,level);
}
export function pairSpan(a,b,aspect) {
  const gap=(a.radius+b.radius)*.28;
  const ext=o=>o.radius*(o.id==='Saturn'?2.33:1);
  const width=2*(ext(a)+ext(b))+gap;
  const span=Math.max(width*1.12,Math.max(a.radius,b.radius)*aspect*3.5);
  return {span,left:ext(a)-width/2,right:width/2-ext(b)};
}
