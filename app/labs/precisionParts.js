import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { fit,collar } from './g5FieldKit.js';

export {fit,collar};
export const ink=0x183847,steel=0x9badb4,cream=0xe8e5d7,orange=0xf68535,graphite=0x253237;
export const block=(p,x,y,z,w,h,d,c,m=.12)=>fit(p,new T.BoxGeometry(w,h,d),c,x,y,z,m);
export const soft=(p,x,y,z,w,h,d,c,r=.009,m=.11)=>fit(p,new RoundedBoxGeometry(w,h,d,2,r),c,x,y,z,m);
export const cylinder=(p,x,y,z,r,h,c,m=.42)=>fit(p,new T.CylinderGeometry(r,r,h,32),c,x,y,z,m);
export function lathe(p,points,c,m=.25){
  return fit(p,new T.LatheGeometry(points.map(([x,y])=>new T.Vector2(x,y)),48),c,0,0,0,m);
}
export function group(p,x,y,z,name=''){
  const g=new T.Group();p.add(g);g.position.set(x,y,z);g.name=name;return g;
}
export function glass(m,alpha=.22){
  m.castShadow=false;
  Object.assign(m.material,{transparent:true,opacity:alpha,side:T.DoubleSide,roughness:.11,depthWrite:false});
  m.renderOrder=3;return m;
}
export function cable(p,points,r,c,m=.09,segments=24){
  const curve=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)));
  return fit(p,new T.TubeGeometry(curve,segments,r,7,false),c,0,0,0,m);
}
export function texture(bench,w,h,draw){
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  draw?.(canvas.getContext('2d'),w,h);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=6;
  bench.ownedTex.push(map);
  return map;
}
export function decal(bench,p,x,y,z,w,h,draw,rx=0,W=512,H=144){
  const map=texture(bench,W,H,draw);
  const face=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));
  face.renderOrder=5;face.position.set(x,y,z);face.rotation.x=rx;
  p.add(face);return face;
}
export function lettering(bench,p,x,y,z,w,h,text,rx=0,color='#193649',bg=''){
  return decal(bench,p,x,y,z,w,h,(g,W,H)=>{
    if(bg){g.fillStyle=bg;g.fillRect(0,0,W,H);}
    g.fillStyle=color;g.font='bold 106px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';
    g.fillText(text,W/2,H*.49,W*.94);
  },rx);
}
export function lcd(bench,p,x,y,z,w,h,rx=-.62){
  const face=group(p,x,y,z);
  face.rotation.x=rx;
  soft(face,0,0,0,w+.029,h+.026,.025,graphite,.006);
  const map=decal(bench,face,0,0,.013,w,h,null,0,384,128).material.map;
  let prev;
  return value=>{
    if(prev===value)return;
    prev=value;
    const g=map.image.getContext('2d');
    g.fillStyle='#cceacb';g.fillRect(0,0,384,128);
    g.font='bold 88px monospace';g.fillStyle='#132829';g.textAlign='right';
    g.fillText(String(value),364,96,346);map.needsUpdate=true;
  };
}
// Identical static pieces only. One draw per material, with instance colours.
export function copies(parent,geometry,places,metalness=.22,roughness=.5){
  const mesh=new T.InstancedMesh(geometry,new T.MeshStandardMaterial({metalness,roughness}),places.length);
  const temp=new T.Object3D(),color=new T.Color();
  places.forEach(([x,y,z,c,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0],i)=>{
    temp.position.set(x,y,z);temp.rotation.set(rx,ry,rz);temp.scale.set(sx,sy,sz);
    temp.updateMatrix();mesh.setMatrixAt(i,temp.matrix);mesh.setColorAt(i,color.setHex(c));
  });
  parent.add(mesh);
  return mesh;
}
