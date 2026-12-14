import { detail as fluidDetail } from '../physics/fluidQuality.js';
import * as THREE from 'three';
import {bedHeight} from '../physics/g4Term1BUnit3d.js';

const {clamp,smoothstep}=THREE.MathUtils;
const saturate=x=>clamp(x,0,1);
function randomSequence(){
  let seed=153;
  return ()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
}

// Same seed for the first run, the reset and all saved beds. The two sizes
// model relative entrainment thresholds rather than calibrated grain sizes.
export function streamGrains(){
  const random=randomSequence(),result=[];
  for(let i=0;i<56;i++){
    const coarse=i%2===0;
    const radius=(coarse?.018:.010)+random()*.004;
    let x,z;
    for(let n=0;n<100;n++){
      x=-1.19+.393*random();z=-.375+.43*random();
      if(result.every(g=>Math.hypot(g.start.x-x,g.start.z-z)>radius+g.radius+.005))break;
    }
    result.push({start:{x,y:bedHeight(x)+1.032*radius+.003,z},radius,coarse,
      threshold:(coarse?.47:.13)+random()*(coarse?.32:.17),
      offset:random()*1.76-.88});
  }
  return result;
}

export function streamFlow(p,source,side,inflow,age){
  const d=Math.max(0,p.x-source);
  const fan=smoothstep(p.x,.47,1.19);
  const z=-.16+(side+.16)*Math.exp(-4*d)+
    (.046*Math.sin(5.8*d)+.015*Math.sin(12*d))*Math.min(d*4,1)*(1-fan);
  const width=.062+Math.sqrt(inflow)*(.085+fan*.121);
  const arrival=saturate((age*(1.45+inflow)-d)*10);
  const cross=Math.abs(p.z-z)/width;
  const strike=saturate(1-Math.hypot(p.x-source,p.z-side)/(.16+inflow*.17));
  const strength=inflow*arrival*Math.max(strike,
    saturate(1-(cross-.49)*.93)*saturate(1+(p.x-source)*6));
  return {z,width,strength};
}

function patch(parent,columns,rows,material,name){
  const geometry=new THREE.PlaneGeometry(1,1,columns,rows);
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=name;
  mesh.frustumCulled=false;
  parent.add(mesh);
  const position=geometry.attributes.position;
  position.setUsage(THREE.DynamicDrawUsage);
  return {mesh,position,finish(){
    position.needsUpdate=true;
    geometry.computeVertexNormals();
  }};
}

export function streamSurface(channel,grains){
  const root=new THREE.Group();
  channel.parent.add(root);
  // Recess the backing beneath the deforming sand. A scoured trough then
  // exposes a darker bed instead of revealing the original flat top.
  channel.position.y-=.036;
  channel.children.forEach(c=>{c.visible=false;});
  const nx=86,nz=21,dx=2.56/nx,dz=.582/nz;
  const sand=patch(root,nx,nz,new THREE.MeshStandardMaterial({
    roughness:.95,vertexColors:true,side:THREE.DoubleSide
  }),'StreamBed');
  sand.mesh.receiveShadow=true;
  const colors=new THREE.BufferAttribute(new Float32Array(sand.position.count*3),3);
  sand.mesh.geometry.setAttribute('color',colors);
  const random=randomSequence(),color=new THREE.Color();
  const soil=Array.from({length:sand.position.count},(_,index)=>{
    const i=index%(nx+1),j=Math.floor(index/(nx+1));
    const x=-1.22+dx*(i+(i&&i<nx?random()*.51-.25:0));
    const z=-.451+dz*(j+(j&&j<nz?random()*.51-.25:0));
    const grain=random();
    const h=bedHeight(x)+.006+random()*.004+.012*(1-smoothstep(x,.1,.65));
    return {x,z,h,base:new THREE.Color().setHSL(.084+grain*.021,.35+random()*.17,.51+grain*.25)};
  });
  const cut=new Float32Array(soil.length),fill=new Float32Array(soil.length);
  function imprint(map,p,radius,depth){
    const i=Math.round((p.x+1.22)/dx),j=Math.round((p.z+.451)/dz);
    for(let b=Math.max(0,j-4);b<=Math.min(nz,j+4);b++)for(let a=Math.max(0,i-4);a<=Math.min(nx,i+4);a++){
      const index=b*(nx+1)+a,v=soil[index];
      const f=1-((p.x-v.x)**2+(p.z-v.z)**2)/radius**2;
      if(f>0)map[index]+=depth*f*f;
    }
  }
  const instanced=(count,name)=>{
    const mesh=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),
      new THREE.MeshStandardMaterial({roughness:.82}),count);
    mesh.name=name;mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(mesh);return mesh;
  };
  const mobile=instanced(grains.length,'Sediment'),speckle=instanced(1600,'SandTexture');
  const flecks=Array.from({length:speckle.count},(_,i)=>{
    speckle.setColorAt(i,color.setHSL(.08+random()*.036,.27+random()*.34,.32+random()*.44));
    const x=-1.209+random()*1.816,z=-.442+random()*.565;
    return {x,z,r:.002+random()*.006};
  });
  const probe=new THREE.Object3D();
  grains.forEach((g,i)=>mobile.setColorAt(i,color.setHSL(.06+random()*.04,.37+random()*.2,g.coarse?.26+random()*.15:.49+random()*.2)));
  function elevation(x,z){
    const u=clamp((x+1.22)/dx,0,nx-.001),v=clamp((z+.451)/dz,0,nz-.001);
    const i=Math.floor(u),j=Math.floor(v),k=j*(nx+1)+i;
    const a=u-i,b=v-j,s=sand.position;
    return (1-b)*((1-a)*s.getY(k)+a*s.getY(k+1))+b*((1-a)*s.getY(k+nx+1)+a*s.getY(k+nx+2));
  }
  function shapeBed(){
    cut.fill(0);fill.fill(0);
    for(const g of grains){
      const p=g.body.translation();
      const fraction=saturate((p.x-g.start.x)/.07);
      if(fraction===0)continue;
      const volume=fraction*(g.coarse?.014:.007);
      imprint(cut,g.start,.083,volume);
      if(p.x>.56)imprint(fill,p,.079,volume*smoothstep(p.x,.56,.88));
    }
    for(let i=0;i<soil.length;i++){
      const {x,z,h,base}=soil[i];
      const groove=Math.min(.041,cut[i]),mound=Math.min(.042,fill[i]);
      sand.position.setXYZ(i,x,h-groove+mound,z);
      color.copy(base).multiplyScalar(1-.57*saturate(groove/.032));
      if(mound>.001)color.lerp(dampSand,saturate(mound/.03));
      colors.setXYZ(i,color.r,color.g,color.b);
    }
    colors.needsUpdate=true;
    sand.finish();
    for(let i=0;i<flecks.length;i++){
      const g=flecks[i];
      probe.position.set(g.x,elevation(g.x,g.z)+.002,g.z);
      probe.scale.set(g.r*1.38,g.r*.57,g.r);
      probe.rotation.set(0,i,0);
      probe.updateMatrix();speckle.setMatrixAt(i,probe.matrix);
    }
    speckle.instanceMatrix.needsUpdate=true;
  }
  const dampSand=new THREE.Color('#ad7542');
  function drawGrains(){
    for(let i=0;i<grains.length;i++){
      const g=grains[i],p=g.body.translation(),r=g.radius;
      probe.position.set(p.x,elevation(p.x,p.z)+.67*r,p.z);
      probe.rotation.set(i,9*i,19*p.x);
      probe.scale.set(1.17*r,.92*r,r);
      probe.updateMatrix();mobile.setMatrixAt(i,probe.matrix);
    }
    mobile.instanceMatrix.needsUpdate=true;
  }
  const water=new THREE.MeshPhysicalMaterial({
    color:'#6bc4d1',roughness:.135,metalness:.08,clearcoat:.78,
    opacity:.63,transparent:true,depthWrite:false,side:THREE.DoubleSide
  });
  const columns=fluidDetail(32,64,96),rows=fluidDetail(6,10,16);
  const sheet=patch(root,columns,rows,water,'ChannelWater');
  const fall=patch(root,12,12,water.clone(),'PouringWater');
  fall.mesh.material.opacity=.8;
  const count=fluidDetail(6,18,36);
  const froth=instanced(count,'Splash');
  for(let i=0;i<count;i++)froth.setColorAt(i,color.set(i%3?'#cce6e6':'#8bc1cb'));
  function pour(jet,rate,time){
    fall.mesh.visible=rate>0;
    froth.visible=rate>0 && (jet.hits||jet.channel);
    if(!rate)return;
    const floor=jet.hits || jet.x>=-1.21 && jet.x<=1.34 && jet.z>-.45 && jet.z<.13?
      elevation(jet.x,jet.z):.079;
    const drop=Math.max(0,jet.y-floor);
    fall.mesh.visible=drop>.001;
    const reach=Math.sqrt(2*drop/9.81);
    for(let j=0;j<=12;j++){
      const f=j/12,r=(.007+.024*Math.sqrt(rate))*(1-.31*f)*(1+.09*Math.sin(time*26-j));
      const y=jet.y-4.905*(reach*f)**2;
      for(let i=0;i<=12;i++){
        const a=i*Math.PI/6;
        fall.position.setXYZ(j*13+i,jet.x+r*Math.cos(a)-.018*Math.sin(f*Math.PI),
          y,jet.z+r*Math.sin(a));
      }
    }
    fall.finish();
    if(froth.visible)for(let i=0;i<count;i++){
      const t=(time*3.7+i/count)%1,a=i*2.4,d=t*(.04+.06*rate);
      const x=jet.x+d*Math.cos(a),z=jet.z+d*Math.sin(a);
      probe.position.set(x,elevation(x,z)+.025+.19*t*(1-t)*rate,z);
      probe.scale.setScalar(.002+.005*(1-t)*rate);
      probe.updateMatrix();froth.setMatrixAt(i,probe.matrix);
    }
    froth.instanceMatrix.needsUpdate=true;
  }
  function flow(inflow,source,side,age,time){
    sheet.mesh.visible=inflow>.008;
    if(!sheet.mesh.visible)return;
    const length=Math.min(1.325-source,age*(1.45+inflow));
    for(let i=0;i<=columns;i++){
      const x=source+length*i/columns;
      const lane=streamFlow({x,z:side},source,side,inflow,age);
      const w=lane.width*(.4+.48*inflow)*(.98+.07*Math.sin(26*x+.29*Math.sin(time*3)))*
        Math.min(1,.25+i*.25,.15+(columns-i)*.3);
      for(let j=0;j<=rows;j++){
        const s=2*j/rows-1,z=clamp(lane.z+s*w,-.447,.129);
        const ripple=.0026*Math.sin(41*x-time*19+5*s)+.0015*Math.sin(53*x-time*22-8*s);
        const h=elevation(x,z)+.004+(.009+.012*inflow)*(1-s*s)+ripple;
        sheet.position.setXYZ(j*(columns+1)+i,x,h,z);
      }
    }
    sheet.finish();
  }
  let lastBed=-1;
  return {
    update(jet,rate,inflow,source,side,age,time){
      if(!jet||time<lastBed||time-lastBed>.1||(!rate&&!inflow)){shapeBed();lastBed=time;}
      drawGrains();
      pour(jet,rate,time);flow(inflow,source,side,age,time);
    },
    dispose(){
      for(const mesh of [mobile,speckle,froth])mesh.dispose();
    }
  };
}
