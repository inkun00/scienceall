// Angular distance on the reference sphere, with east to the right and
// north toward -Z on each haptic relief. Heights use the LOLA radius datum.
export const referenceRadius=1737.4;
export const lunarSites={
  Mare:{label:'비의 바다',lat:34.72,lon:-14.91,diameter:1145.53,width:1610,exaggeration:12,n:193},
  Crater:{label:'티코 충돌구',lat:-43.30,lon:-11.22,diameter:85.29,width:178,exaggeration:3,n:257},
};
export const patchSize=.82;
const rad=Math.PI/180;
export function lunarPoint(site,u,v){
  const x=(u-.5)*site.width,y=(.5-v)*site.width;
  const a=site.lat*rad,r=Math.hypot(x,y),b=Math.atan2(x,y),s=r/referenceRadius;
  const lat=Math.asin(Math.sin(a)*Math.cos(s)+Math.cos(a)*Math.sin(s)*Math.cos(b));
  const lon=site.lon*rad+Math.atan2(Math.sin(b)*Math.sin(s)*Math.cos(a),Math.cos(s)-Math.sin(a)*Math.sin(lat));
  return {lon:lon/rad,lat:lat/rad};
}
export function altitude(site,values,u,v){
  const top=site.n-1,a=Math.max(0,Math.min(top,top*u)),b=Math.max(0,Math.min(top,top*v));
  const x=Math.min(top-1,Math.floor(a)),y=Math.min(top-1,Math.floor(b)),k=y*site.n+x;
  const row=i=>values[i]+(a-x)*(values[i+1]-values[i]);
  return (row(k)+(b-y)*(row(k+site.n)-row(k)))/2000;
}
export function reliefPoint(site,km){
  return km/site.width*patchSize*site.exaggeration;
}
export function underLoupe(p,target,site){
  const u=.5+(p.x-target.x)/patchSize,v=.5+(p.z-target.z)/patchSize;
  const offset=Math.hypot(u-.5,v-.5)*site.width;
  return {u,v,over:u>=0&&u<=1&&v>=0&&v<=1,inside:offset<=site.diameter*.5};
}
