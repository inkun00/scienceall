import { fluidQuality, frameBudget, qualitySettings } from '../physics/fluidQuality.js';
import { impactSpray } from './fluidImpact.js';
import * as THREE from 'three';

// Animated cross sections along a vertical free jet. Scene units are metres.
// The lesson owns the volume balance; these samples never transfer liquid.
export function waterJet(parent, name, bag) {
  const track = resource => bag ? bag.track(resource) : resource;
  const profile=fluidQuality();
  const budget=frameBudget(profile);
  let rings,sides,geometry,positions,unit,colors,lastTime;
  function configure(sampling){
    ({rings,sides}=sampling);
    geometry=track(new THREE.CylinderGeometry(1,1,1,sides,rings,true));
    positions=geometry.attributes.position;
    unit=positions.array.slice();
    colors=new THREE.BufferAttribute(new Float32Array(positions.count*3),3);
    geometry.setAttribute('color',colors);
  }
  configure(profile);
  const material = track(new THREE.MeshStandardMaterial({
    roughness:.14, transparent:true, opacity:.86, depthWrite:false, vertexColors:true
  }));
  const jet = new THREE.Mesh(geometry, material);
  const ripple = new THREE.Mesh(track(new THREE.TorusGeometry(1,.065,6,rings*2)),
    track(new THREE.MeshBasicMaterial({color:0xd5f7ff, transparent:true, depthWrite:false})));
  jet.name = 'Flow:'+name;
  ripple.name = 'Contact:'+name;
  ripple.rotation.x = Math.PI / 2;
  parent.add(jet, ripple);
  jet.visible = ripple.visible = false;
  const spray=impactSpray(parent,profile,bag);
  return (source, bottom, seconds, radius=.015, tint=0x40b9ef, spread=1, speed=.84) => {
    const height = source ? source.y-bottom : 0;
    jet.visible = height > .0001 && radius > 0;
    ripple.visible = jet.visible && spread > 0;
    if (!jet.visible){lastTime=undefined;return spray(null);}
    const sampling=qualitySettings(budget(seconds-(lastTime??seconds)));
    lastTime=seconds;
    if(sides!==sampling.sides){
      geometry.dispose();
      configure(sampling);
      jet.geometry=geometry;
      ripple.geometry.dispose();
      ripple.geometry=track(new THREE.TorusGeometry(1,.065,6,rings*2));
    }
    jet.position.set(source.x, bottom+height/2, source.z);
    jet.scale.set(radius, height, radius);
    material.color.set(tint);
    // v² = v0² + 2gh. Conservation of flux gives r ∝ 1/√v.
    speed=Math.max(.001,speed);
    for (let j=0;j<=rings;j++) {
      const velocity = Math.sqrt(speed*speed + 19.62*height*j/rings);
      const age = (velocity-speed)/9.81;
      const pulse = Math.sin((age-seconds)*38);
      const width = Math.sqrt(speed/velocity)*(1+.105*pulse);
      for(let i=j*(sides+1);i<(j+1)*(sides+1);i++) {
        positions.setXYZ(i, unit[i*3]*width, unit[i*3+1], unit[i*3+2]*width);
        const glint = .92+.2*pulse;
        colors.setXYZ(i, glint, glint, glint);
      }
    }
    positions.needsUpdate = colors.needsUpdate = true;
    const phase = (seconds*3.8)%1;
    ripple.position.set(source.x, bottom+.001, source.z);
    ripple.scale.setScalar(radius*(1+3.6*phase)*spread);
    ripple.material.opacity = .86*(1-phase);
    spray(ripple.position,seconds,radius,Math.sqrt(speed*speed+19.62*height),tint,radius*4.6);
  };
}

// One cycle includes a short, flattening contact at the surface so that a
// low refresh rate does not skip the impact between consecutive showers.
export function fallingBead(mesh, top, surface, phase, radius, drift=0) {
  const t = Math.min(1,phase/.84);
  const impact = Math.max(0,(phase-.84)/.16);
  const width = radius*(1+1.4*impact);
  const h = radius*(1+1.1*t)*(1-.94*impact);
  mesh.position.y = top-(top-surface-h)*t*t;
  mesh.scale.set(width,h,width);
  return drift*t;
}
