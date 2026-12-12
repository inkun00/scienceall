import * as THREE from 'three';
import { frameBudget, qualitySettings } from '../physics/fluidQuality.js';
import { openFluidDevice } from '../physics/fluidMPM.js';

const {clamp}=THREE.MathUtils;

// Damped linear shallow-water waves with reflecting walls. Subdivide at
// the 2-D CFL bound. Remove the mean displacement to keep the measured fill.
export function waveField(n){
  const size=n*n, h=new Float32Array(size), velocity=new Float32Array(size);
  const coord=i=>2*i/(n-1)-1;
  function advance(dt,depth,radius,ax,az,impact){
    const dx=2*radius/(n-1), c2=9.81*Math.min(depth,radius*.42);
    const steps=Math.max(1,Math.ceil(dt*Math.sqrt(c2)/(.65*dx))), t=dt/steps;
    for(let step=0;step<steps;step++){
      let mean=0;
      for(let i=0;i<size;i++){
        const x=i%n,z=Math.floor(i/n);
        const lap=h[x?i-1:i]+h[x<n-1?i+1:i]+h[z?i-n:i]+h[z<n-1?i+n:i]-4*h[i];
        let force=-.65*(coord(x)*ax+coord(z)*az);
        if(impact){
          const d=(coord(x)-impact.x)**2+(coord(z)-impact.z)**2;
          force-=impact.force*Math.exp(-d*15);
        }
        velocity[i]=(velocity[i]+t*(c2*lap/(dx*dx)+force))*Math.exp(-3.7*t);
        mean+=velocity[i];
      }
      mean/=size;
      for(let i=0;i<size;i++){
        velocity[i]-=mean;
        h[i]+=velocity[i]*t;
      }
    }
  }
  return {h,advance,reset(){h.fill(0);velocity.fill(0);}};
}

// Fraction of a circular cross-section above chord x=q*r, and its
// antiderivative. Integrating along the cylinder axis also handles a
// submerged rim while a finite-rate stream is still draining the cup.
function segment(q){
  const x=clamp(q,-1,1);
  return (Math.acos(x)-x*Math.sqrt(1-x*x))/Math.PI;
}
function integral(q){
  if(q<=-1)return q;
  if(q>=1)return 0;
  return (q*Math.acos(q)-(2+q*q)*Math.sqrt(1-q*q)/3)/Math.PI;
}
export function fillLevel(depth,radius,height,angle){
  const r=radius*Math.abs(Math.sin(angle)), span=height*Math.cos(angle);
  if(r<1e-7)return Math.min(0,span)+clamp(depth,0,height);
  const fraction=clamp(depth/height,0,1);
  let lo=Math.min(0,span)-r,hi=Math.max(0,span)+r;
  if(!fraction)return lo;
  if(fraction===1)return hi;
  for(let j=0;j<20;j++){
    const y=(lo+hi)/2;
    const wet=Math.abs(span)<1e-7?segment(-y/r)
      :(integral((span-y)/r)-integral(-y/r))*r/span;
    if(wet<fraction)lo=y;else hi=y;
  }
  return (lo+hi)/2;
}

export function vesselWaves(profile,room){
  const budget=frameBudget(profile), cups=[];
  let device, closed=false, tier=profile.level;
  if(tier==='high' && globalThis.navigator?.gpu){
    openFluidDevice().then(result=>{
      if(closed || tier!=='high')result?.dispose();
      else device=result;
    }).catch(()=>{ /* WebGPU blocked or unavailable. Keep CPU waves. */ });
  }
  function cup(name,radius,height){
    let n=qualitySettings(tier).grid+1;
    let field=waveField(n);
    let geom=new THREE.PlaneGeometry(1,1,n-1,n-1);
    const mesh=new THREE.Mesh(geom,new THREE.MeshStandardMaterial({
      color:0x54c5ef,metalness:.12,roughness:.14,transparent:true,opacity:.66,
      side:THREE.DoubleSide,depthWrite:false
    }));
    mesh.name='LiquidSurface:'+name;
    mesh.frustumCulled=false;
    room.owned.push(mesh);room.scene.add(mesh);
    let attrs=geom.attributes.position;
    const drive=new Float32Array(8);
    let gpu=null,previous=null,vx=0,vz=0,energy=0,acc=0;
    function reset(){
      field.reset();gpu?.reset();
      mesh.userData.frames=0;mesh.userData.solver="wave";
      previous=null;vx=vz=energy=acc=0;mesh.visible=false;
    }
    cups.push(reset);
    return function update(base,angle,depth,dt,hit){
      const target=qualitySettings(tier).grid+1;
      if(target!==n){
        const next=waveField(target);
        for(let i=0;i<target*target;i++){
          const index=x=>Math.round(x*(n-1)/(target-1));
          next.h[i]=field.h[index(i%target)+n*index(Math.floor(i/target))];
        }
        n=target;field=next;
        geom.dispose();
        mesh.geometry=geom=new THREE.PlaneGeometry(1,1,n-1,n-1);
        attrs=geom.attributes.position;
        gpu=null;
      }
      const c=Math.cos(angle),s=Math.sin(angle);
      const y0=base.y+.018*c, x0=base.x+.018*s;
      if(previous && !energy && !hit && previous.x===x0 && previous.y===y0 &&
          previous.z===base.z && previous.depth===depth && previous.angle===angle &&
          mesh.userData.detail===tier)return previous.level;
      const level=y0+fillLevel(depth,radius,height-.018,angle);
      mesh.visible=depth>.0001;
      if(!mesh.visible){
        if(previous)reset();
        return level;
      }
      const t=Math.max(dt,.001);
      const dx=previous?(x0-previous.x)/t:0, dz=previous?(base.z-previous.z)/t:0;
      const ax=clamp((dx-vx)/t,-9,9),az=clamp((dz-vz)/t,-9,9);
      vx=dx;vz=dz;
      const rise=previous?Math.abs(depth-previous.depth):0;
      previous={x:x0,y:y0,z:base.z,angle,depth,level};
      const force=hit?hit.force:Math.min(10,rise/t*4);
      const impact=force?{x:clamp(((hit?.x??x0)-x0)/radius,-1,1),
        z:clamp(((hit?.z??base.z)-base.z)/radius,-1,1),force}:null;
      const wasMoving=energy>0;
      energy=Math.max(0,energy-dt);
      if(Math.abs(ax)+Math.abs(az)+force>.015)energy=2.1;
      if(energy>0){
        field.advance(dt,depth,radius,ax,az,impact);
        if(device && tier==='high'){
          gpu??=device.vessel();
          drive.set([-ax*4,32,-az*4,0,(impact?.x||0)*5,(impact?.z||0)*5,force*6,0]);
          acc+=dt;
          const steps=Math.min(5,Math.floor(acc*120));
          acc%=1/120;
          gpu.update(drive,steps);
        }
      }else if(wasMoving){field.reset();gpu?.reset();}
      const hasGpu=!!(gpu?.frames && !gpu.lost && tier==='high');
      mesh.userData.solver=hasGpu?'MLS-MPM':'wave';
      mesh.userData.detail=tier;
      mesh.userData.frames=gpu?.frames||0;
      // Intersect the horizontal plane with the cylinder in world space.
      // Inverse rotation: local X = u*c - h*s, local Y = u*s + h*c.
      const h=level-y0, length=height-.018;
      let left=-Infinity,right=Infinity;
      if(Math.abs(c)>1e-7){
        left=h*s/c-radius/Math.abs(c);
        right=h*s/c+radius/Math.abs(c);
      }
      if(Math.abs(s)>1e-7){
        const bottom=-h*c/s,top=(length-h*c)/s;
        left=Math.max(left,Math.min(bottom,top));
        right=Math.min(right,Math.max(bottom,top));
      }
      const cap=Math.max(0,Math.min(radius*.19,depth*.6,(length-depth)*.65));
      for(let i=0;i<n*n;i++){
        const u=i%n/(n-1),v=Math.floor(i/n)/(n-1);
        const along=left+(right-left)*u;
        let x=along*c-h*s;
        const z=(2*v-1)*Math.sqrt(Math.max(0,radius*radius-x*x));
        let wave=field.h[i];
        if(hasGpu){
          const k=7.5+(2*u-1)*5,l=7.5+z*5/radius;
          const j=Math.floor(k)+16*Math.floor(l),a=k%1,b=l%1,H=gpu.height;
          const h=(1-b)*((1-a)*H[j]+a*H[j+1])+b*((1-a)*H[j+16]+a*H[j+17]);
          wave+=h*radius*.061*Math.min(1,energy*1.8);
        }
        // Vertices stay inside the actual tilted cylinder.
        const displacement=clamp(wave,-cap,cap);
        const bound=Math.sqrt(Math.max(0,radius*radius-z*z));
        x=clamp(x-displacement*s,-bound,bound);
        const localY=clamp(along*s+(h+displacement)*c,0,length);
        attrs.setXYZ(i,x0+x*c+localY*s,y0+localY*c-x*s,base.z+z);
      }
      attrs.needsUpdate=true;
      geom.computeVertexNormals();
      return level;
    };
  }
  return {cup,reset(){cups.forEach(reset=>reset());},frame(dt){
    tier=budget(dt);
    if(device && tier!=='high'){device.dispose();device=null;}
    return tier;
  },dispose(){closed=true;device?.dispose();}};
}
