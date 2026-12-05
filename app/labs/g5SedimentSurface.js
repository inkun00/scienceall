import * as THREE from 'three';
import { cellCenter, cellHeight, cols, rows, dx, dz, floorY } from '../physics/g5Sediment.js';

export const soilColors=[0x595c60,0xe6ac4f,0x984b30];

// Repeating grain marks at different scales make exposed strata legible
// even when the materials look similar in colour through the water.
function grainTexture() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#aaa';
  ctx.fillRect(0,0,128,128);
  let seed=19;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  for (let j=0;j<750;j++) {
    const x=random()*128,y=random()*128,r=2+random()*5;
    const tone=130+Math.floor(random()*126);
    ctx.fillStyle='rgb('+[tone,tone,tone].join(',')+')';
    for (const u of [x,x+(x<64?128:-128)]) for (const v of [y,y+(y<64?128:-128)]) {
      ctx.beginPath();
      ctx.ellipse(u,v,r,.72*r,j,0,2*Math.PI);
      ctx.fill();
    }
  }
  const tex=new THREE.CanvasTexture(canvas);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  return tex;
}

// The centre is the measured height. Bevel the edges towards adjoining
// columns for display only. Each exposed wall shows that column's own strata.
export function createSurface(effects,targets,ownedTex) {
  const palette=soilColors.map(hex=>new THREE.Color(hex));
  const map=grainTexture();
  ownedTex.push(map);
  const mesh=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshStandardMaterial({
    vertexColors:true,roughness:1,flatShading:true,map,
  }));
  mesh.userData.part='Hand';
  effects.add(mesh);
  targets.push(mesh);
  const corners=[[-1,-1],[-1,1],[1,1],[1,-1]];
  const neighbours=[[-1,0],[0,1],[1,0],[0,-1]];
  let vertices=0;
  return state=>{
    const heights=state.cells.map((_,k)=>cellHeight(state,k));
    const required=state.cells.reduce((n,layers)=>n+12+24*layers.length,0);
    if (vertices<required) {
      mesh.geometry.dispose();
      mesh.geometry=new THREE.BufferGeometry();
      vertices=Math.ceil(required*1.25);
      for (const [key,n] of [['position',3],['color',3],['uv',2]]) mesh.geometry.setAttribute(key,
        new THREE.BufferAttribute(new Float32Array(vertices*n),n).setUsage(THREE.DynamicDrawUsage));
    }
    const {position,color,uv}=mesh.geometry.attributes;
    let count=0;
    state.cells.forEach((layers,k)=>{
      const h=heights[k], {x,z}=cellCenter(k);
      if (!h) return;
      const near=(a,b)=>k%cols+a<0 || k%cols+a>=cols || k+b*cols<0 || k+b*cols>=cols*rows
        ? undefined : heights[k+a+b*cols];
      const edge=corners.map(([a,b])=>{
        const adjacent=[h,near(a,0),near(0,b),near(a,b)].filter(v=>v!==undefined);
        const mean=adjacent.reduce((n,v)=>n+v,0)/adjacent.length;
        return [x+a*dx/2,Math.min(1.5*h,.32*h+.68*mean),z+b*dz/2];
      });
      function point([u,v,w],f=1) {
        position.setXYZ(count++,u,floorY+.0002+f*v,w);
      }
      function tint(start,i,wall=false) {
        const c=palette[i];
        const shade=1.30+[.09,.04,.02][i]*Math.sin(k*79.7);
        const size=[.24,.088,.035][i];
        for (let j=start;j<count;j++) {
          color.setXYZ(j,c.r*shade,c.g*shade,c.b*shade);
          const x=position.getX(j),z=position.getZ(j);
          uv.setXY(j,(wall?x+z:x)/size,(wall?position.getY(j):z)/size);
        }
      }
      const top=count;
      for (let side=0;side<4;side++) {
        point([x,h,z]); point(edge[side]); point(edge[(side+1)%4]);
      }
      tint(top,layers.at(-1).i);
      let low=0;
      for (const {i,height} of layers) {
        const start=count,high=low+height/h;
        for (let side=0;side<4;side++) {
          if (near(...neighbours[side])>=h) continue;
          const a=edge[side],b=edge[(side+1)%4];
          point(a,low); point(b,low); point(b,high);
          point(a,low); point(b,high); point(a,high);
        }
        tint(start,i,true);
        low=high;
      }
    });
    mesh.geometry.setDrawRange(0,count);
    mesh.geometry.computeBoundingSphere();
    position.needsUpdate=color.needsUpdate=uv.needsUpdate=true;
    return heights;
  };
}
