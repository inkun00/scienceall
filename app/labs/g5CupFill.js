import * as THREE from 'three';
import { capacity, pourAngle } from '../physics/g5Sediment.js';

// Slices across the circular cup, closer together near the rim so even
// the last trickle is visible. Dimensions are local to the GLB cup.
const steps=32, radius=.121, base=.015, rim=.23;
const slices=Array.from({length:steps+1},(_,j)=>(1-Math.cos(j*Math.PI/steps))/2);
const width=t=>2*Math.sqrt(t*(1-t));
const weights=slices.map((t,j)=>width(t)*((slices[j+1]??1)-(slices[j-1]??0)));
const area=weights.reduce((a,b)=>a+b,0);
const clip=v=>Math.max(0,Math.min(1,v));

// Illustrate the contents sliding up the low side as the cup tips.
// Fit the sloped surface to the remaining volume, clipping at base and rim.
export function createCupFill(mesh,color) {
  const geometry=new THREE.BufferGeometry();
  const pos=new THREE.Float32BufferAttribute(new Float32Array(slices.length*12),3);
  geometry.setAttribute('position',pos.setUsage(THREE.DynamicDrawUsage));
  const faces=[];
  for (let j=0;j<steps;j++) for (let k=0;k<4;k++) {
    const a=j*4+k,b=j*4+(k+1)%4;
    faces.push(a,b,b+4,a,b+4,a+4);
  }
  geometry.setIndex(faces);
  mesh.geometry=geometry;
  mesh.material.color.set(color);
  mesh.material.flatShading=true;
  mesh.scale.setScalar(1);
  mesh.position.set(0,0,0);
  let lastN,lastTilt;
  return (n,tilt)=>{
    if (n===lastN && tilt===lastTilt) return;
    lastN=n;
    lastTilt=tilt;
    mesh.visible=n>0;
    if (!n) return;
    const mean=.17*n/capacity/(rim-base);
    const edge=mean+(1-mean)*tilt/pourAngle;
    let low=0,high=tilt ? edge/(1-slices[steps-1]) : 0;
    for (let j=0;j<24 && tilt;j++) {
      const slope=(low+high)/2;
      let volume=0;
      for (let k=1;k<steps;k++) volume+=weights[k]*clip(edge-slope*(1-slices[k]));
      if (volume>area*mean) low=slope;
      else high=slope;
    }
    // Collapse dry slices onto the toe of the slope, leaving the base clear.
    const start=high ? Math.max(0,1-edge/high) : 0;
    slices.forEach((u,j)=>{
      const t=Math.max(start,u), x=radius*(2*t-1), z=radius*width(t);
      const y=base+(rim-base)*clip(edge-high*(1-t));
      pos.setXYZ(j*4,x,base,z);
      pos.setXYZ(j*4+1,x,base,-z);
      pos.setXYZ(j*4+2,x,y,-z);
      pos.setXYZ(j*4+3,x,y,z);
    });
    pos.needsUpdate=true;
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
  };
}
