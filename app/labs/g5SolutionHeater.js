import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

// Same spindle and slope as HeatPanel and Heat in g5_solution_heater.py.
const pivot=new THREE.Vector3(.20,.143,.312);
const pitch=Math.PI/9;
const normal=new THREE.Vector3(0,Math.cos(pitch),Math.sin(pitch));
const face=pivot.clone().addScaledVector(normal,.067);
export const dialPlane=new THREE.Plane().setFromNormalAndCoplanarPoint(normal,face);
const yaw=temp=>-Math.PI*(temp-20)/60;

export function mountHeaterPhysics(world) {
  const corners=[];
  for (const x of [-.45,.45]) {
    for (const [y,z] of [[.089,-.59],[.089,.391],[.105,.391],[.18,.185],[.18,-.59]])
      corners.push(x,y,z);
  }
  world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(corners)));
  const bezel=[];
  for (let i=0;i<24;i++) {
    const a=i*Math.PI/12;
    for (const y of [0,.036]) bezel.push(.13*Math.cos(a),y,Math.min(.086,.13*Math.sin(a)));
  }
  world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(bezel))
    .setTranslation(...pivot.toArray()).setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch,0,0))));
  const support=world.createCollider(RAPIER.ColliderDesc.cylinder(.0085,.35).setTranslation(0,.1945,-.2));
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...pivot.toArray()));
  const collider=world.createCollider(RAPIER.ColliderDesc.cylinder(.034,.080).setTranslation(0,.034,0),body);
  return {support,knob:{body,collider,home:pivot.clone()}};
}

export function turnDial(body,temp) {
  body.setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch,yaw(temp),0)),true);
}

// Project onto the printed semicircle. Ignore motion near the spindle,
// where very small touch movements cause large changes in the angle.
export function dialTemperature(point) {
  const x=point.x-face.x, top=(point.y-face.y)*normal.z-(point.z-face.z)*normal.y;
  if (Math.hypot(x,Math.max(0,top))<.028) return null;
  const temp=50+60*Math.atan2(x,top)/Math.PI;
  return temp<=22?20:temp>=78?80:Math.round(temp);
}

export function dialGrip(temp) {
  return {pose:'grab',x:face.x,y:face.y,z:face.z,pitch,yaw:yaw(temp)};
}

export function mountDialDisplay(frame,bag) {
  const c=document.createElement('canvas');
  c.width=400; c.height=144;
  const ctx=c.getContext('2d');
  const texture=bag.track(new THREE.CanvasTexture(c));
  texture.colorSpace=THREE.SRGBColorSpace;
  const screen=new THREE.Mesh(bag.track(new THREE.PlaneGeometry(.33,.119)),
    bag.track(new THREE.MeshBasicMaterial({map:texture})));
  frame.parent.add(screen);
  screen.position.copy(frame.position);
  screen.position.y+=.0036;
  screen.rotation.x=-Math.PI/2;
  let previous;
  return temp=>{
    if (previous===temp) return;
    previous=temp;
    ctx.fillStyle='#071922';ctx.fillRect(0,0,c.width,c.height);
    ctx.fillStyle='#94f3e6';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold 100px monospace';ctx.fillText(temp.toFixed(0)+'°C',233,75);
    ctx.font='bold 40px sans-serif';ctx.fillText('설정',66,75);
    texture.needsUpdate=true;
  };
}
