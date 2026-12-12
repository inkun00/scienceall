import * as THREE from 'three';
import { frameBudget } from '../physics/fluidQuality.js';

// Secondary spray in scene space. A small compact-support particle system
// approximates cohesion, pressure and viscosity in the splash. Only the
// experiment transfers mass. These particles do not add water to the cup.
export function impactSpray(parent,profile,bag){
  const count=profile.spray;
  if(!count)return ()=>{};
  const track=o=>bag?bag.track(o):o;
  const mesh=track(new THREE.InstancedMesh(
    track(new THREE.SphereGeometry(1,7,5)),
    track(new THREE.MeshStandardMaterial({color:0x9cdef6,roughness:.11,transparent:true,
      opacity:.86,depthWrite:false})),count));
  mesh.name='ImpactSpray';
  mesh.visible=false;
  mesh.frustumCulled=false;
  parent.add(mesh);
  const drops=Array.from({length:count},()=>({p:new THREE.Vector3(),v:new THREE.Vector3(),live:false}));
  const budget=frameBudget(profile), pose=new THREE.Object3D();
  const delta=new THREE.Vector3(),diff=new THREE.Vector3(),last=new THREE.Vector3();
  let time,acc=0,emitted=0,credit=0;
  function clear(){
    mesh.visible=false;mesh.count=0;
    for(const d of drops)d.live=false;
    acc=credit=emitted=0;time=undefined;
  }
  return function draw(impact,seconds,radius,speed,color,extent=.095){
    if(!impact || !(speed>0)){if(time!==undefined)clear();return;}
    if(time===undefined || seconds<time || seconds-time>.25 || last.distanceToSquared(impact)>.012)clear();
    const elapsed=seconds-(time??seconds);
    const tier=budget(elapsed);
    if(tier==='light'){clear();return;}
    const limit=tier==='standard'?Math.min(12,count):count;
    time=seconds;
    last.copy(impact);
    const dt=1/120;
    acc+=Math.min(.05,elapsed);
    const h=Math.max(.01,radius*1.6);
    while(acc>=dt){
      acc-=dt;
      credit+=dt*limit*Math.min(7,2.1*speed);
      while(credit>=1){
        credit--;
        const d=drops[emitted%limit],angle=++emitted*2.39996;
        const v=Math.min(.73,speed*(.14+.09*Math.sin(angle*3)));
        d.p.copy(impact);d.p.y+=.002;
        d.v.set(Math.sin(angle)*v*.81,v,Math.cos(angle)*v*.81);
        d.live=true;
      }
      // Symmetric pair forces keep total momentum unchanged.
      if(tier==='high')for(let i=0;i<limit;i++){
        const a=drops[i];
        if(!a.live)continue;
        for(let j=0;j<i;j++){
          const b=drops[j];if(!b.live)continue;
          delta.subVectors(a.p,b.p);
          const r=delta.length();if(r>=h || r<1e-6)continue;
          const w=1-r/h;
          delta.multiplyScalar(dt*w*w*(12*w-4)/r);
          diff.subVectors(b.v,a.v).multiplyScalar(6*dt*w);
          delta.add(diff);
          a.v.add(delta);b.v.sub(delta);
        }
      }
      for(const d of drops)if(d.live){
        d.v.y-=9.81*dt;
        d.p.addScaledVector(d.v,dt);
        if(d.p.y<=impact.y || Math.hypot(d.p.x-impact.x,d.p.z-impact.z)>extent)d.live=false;
      }
    }
    let n=0;
    for(const d of drops)if(d.live){
      pose.position.copy(d.p);
      const r=Math.min(.0058,radius*.30);
      pose.scale.set(r,r*(1+Math.abs(d.v.y)),r);
      pose.updateMatrix();mesh.setMatrixAt(n++,pose.matrix);
    }
    mesh.visible=n>0;mesh.count=n;
    if(n){mesh.instanceMatrix.needsUpdate=true;mesh.material.color.set(color);}
  };
}
