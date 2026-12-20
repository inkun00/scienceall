import { fit,collar } from './g5FieldKit.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {advancePlaster,plasterLevel,brushSediment,sedimentMound,dustCols,dustRows,castBase,cureSeconds,evidenceCards,fossilMatches,fossils,moldHeights,shellDepth} from '../physics/g5Fossil.js';
import {clamp} from '../physics/g5Term1AUnit3d.js';

const material=color=>new THREE.MeshStandardMaterial({color,roughness:.78});
const mesh=(geometry,color)=>new THREE.Mesh(geometry,material(color));
const coords=id=>[0,1,2].map(i=>(i-1)*.89).findIndex(x=>Math.abs(x-id)<.33);
const atClay=p=>Math.abs(p.x)<.17 && Math.abs(p.z+.12)<.15;
const {clay,align,press,lift}=moldHeights;

// Rebuild the upper clay face and the underside of the cast from the same shell profile.
function imprintSurface(slab,cast) {
  const {width,length,z,thickness}=castBase;
  slab.geometry=new THREE.BoxGeometry(1,1,1,150,1,100);
  const slabVertices=slab.geometry.attributes.position, castVertices=cast.geometry.attributes.position;
  const initial=castVertices.array.slice();
  let previous;
  return y=>{
    if(previous===y)return;
    previous=y;
    for(let i=0;i<slabVertices.count;i++) {
      if(slabVertices.getY(i)<0)continue;
      const x=slabVertices.getX(i)*slab.scale.x+slab.position.x;
      const dz=slabVertices.getZ(i)*slab.scale.z+slab.position.z+.12;
      slabVertices.setY(i,.5-shellDepth(x,dz,y)/slab.scale.y);
    }
    for(let i=0;i<castVertices.count;i++) {
      const x=initial[i*3],top=initial[i*3+1]>0,dz=initial[i*3+2];
      castVertices.setXYZ(i,x*width,top?thickness:-shellDepth(x*width,z+dz*length,y),dz*length);
    }
    for(const obj of [slab,cast]){
      obj.geometry.attributes.position.needsUpdate=true;
      obj.geometry.computeVertexNormals();
      obj.geometry.computeBoundingSphere();
      obj.geometry.computeBoundingBox();
    }
  };
}
function createMold({stone,node,home,move,effects,vec,register,plaque,physics}) {
  const moldSurface=physics.addStaticBox(0,clay-.010,-.217,castBase.width/2,.010,castBase.length/2);
  node('Imprint').visible=false;
  const shell=node('Shell');
  shell.children.forEach((part,i)=>{
    // Growth checks cross the fan of ribs. Their geometry is still the one
    // sampled by shellDepth for the clay and negative side of the plaster.
    part.geometry=part.geometry.clone();
    const p=part.geometry.attributes.position;
    const colors=new THREE.BufferAttribute(new Float32Array(p.count*3),3);
    for(let j=0;j<p.count;j++){
      const d=p.getZ(j)+.021*Math.sin(3*i);
      const band=Math.pow(.5+.5*Math.cos(33*d),4);
      colors.setXYZ(j,1-.12*band,.73-.38*band+.06*Math.cos(i),.52-.25*band);
    }
    part.geometry.setAttribute('color',colors);
    part.material.color.setHex(0xffffff);
    part.material.vertexColors=true;
  });
  stone(node('Clay'),0xc98861,.0005);
  fit(effects,new THREE.BoxGeometry(1.084,.039,.758),0x655142,0,.105,-.2,0);
  for(const sign of [-1,1]){
    fit(effects,new THREE.BoxGeometry(.012,.015,.324),0x755243,sign*.166,clay,-.217,0);
    fit(effects,new THREE.BoxGeometry(.322,.015,.012),0x755243,0,clay,-.217+sign*.156,0);
  }
  const jug=node('Cover');
  jug.scale.set(1,1,1);
  jug.geometry=new THREE.CylinderGeometry(.13,.095,.20,36,1,true);
  jug.material=material(0x399baf);
  jug.material.side=THREE.DoubleSide;
  const contents=mesh(new THREE.CylinderGeometry(.118,.096,.13,36),0xf3eee2);
  jug.add(contents);
  collar(jug,.129,.101,0xd6f1eb);
  collar(jug,.096,-.099,0x186473);
  for(let j=0;j<7;j++)fit(jug,new THREE.BoxGeometry(j%3?.019:.052,.003,.006),0xe6f8f6,0,j*.022-.065,.102+j*.0038,0);
  const handle=mesh(new THREE.TorusGeometry(.071,.014,10,24),0x227385);
  handle.position.set(.129,0,0);
  jug.add(handle);
  plaque('석고 반죽',.94,.10,.56,.50);
  // The inverted cast rests on its base. Keep all four corners clear
  // of the clay, its transparent rim and the jug when the student lets go.
  fit(effects,new THREE.BoxGeometry(.432,.125,.416),0x425f67,.88,.1405,-.217,0);
  fit(effects,new THREE.BoxGeometry(.414,.012,.40),0x256062,.88,.209,-.217,0);
  const cast=mesh(new THREE.BoxGeometry(1,1,1,72,1,72),0xf4f1dd);
  cast.name='Cast';
  cast.position.set(0,-3,-.12+castBase.z);
  effects.add(cast);
  register('Cast');
  const updateDent=imprintSurface(node('Clay'),cast);
  // A horizontal free surface is occluded by the dry parts of the clay.
  const pool=mesh(new THREE.BoxGeometry(castBase.width,.0004,castBase.length),0xfffbeb);
  pool.visible=false;
  effects.add(pool);
  const stream=mesh(new THREE.CylinderGeometry(.017,.010,1,18),0xfff9e7);
  effects.add(stream);
  let angle=0,trim=0,held=null,before,hit=false,deepest;
  function nozzle() {
    return jug.localToWorld(vec(0,.10,-.12));
  }
  function view(s,id) {
    if(id!=='Shell' && s.aligned)move('Shell',vec(0,s.pressedY || align,-.12));
    const y=node('Shell').position.y;
    const depth=Math.min(s.pressedY||align,s.aligned?deepest??y:align);
    updateDent(depth);
    jug.rotation.x=-angle*Math.PI/180;
    const tip=nozzle();
    const impact=physics.world.castRay(new RAPIER.Ray(tip,{x:0,y:-1,z:0}),.9,true);
    hit=impact?.collider.handle===moldSurface.handle && tip.y>clay+.015;
    stream.visible=id==='Cover' && s.stage===2 && hit && angle>25;
    const surface=clay+(s.poured?plasterLevel(s.pressedY,s.poured):0);
    const d=Math.max(.001,tip.y-surface);
    const radius=.44+.68*Math.sqrt(Math.max(0,Math.sin((angle-25)*Math.PI/180)));
    stream.scale.set(radius,d,radius);
    stream.position.set(tip.x,surface+d/2,tip.z);
    const fraction=s.capacity?s.poured/s.capacity:0;
    contents.scale.y=1-.84*fraction;
    contents.position.y=-.025-.05*fraction;
    pool.visible=fraction>0 && fraction<1;
    pool.position.set(0,surface,-.217);
    cast.visible=fraction>=1;
    if(id!=='Cast') {
      cast.position.set(s.stage===5?.88:0, s.stage===5?.22:cast.visible?clay:-3,-.217);
      cast.rotation.z=s.stage===5?Math.PI:0;
    }
    if(id==='Shell' && s.aligned && deepest<=press)return '압입 '+((.285-deepest)*1000).toFixed(1)+' mm · 들어 올림 '+((y-deepest)*100).toFixed(1)+' cm';
    if(id==='Cover' && s.stage<2)return '모형을 눌러 자국을 만들고 먼저 꺼내세요.';
    if(s.stage===0)return s.aligned?'압입 깊이 '+Math.max(0,(.285-y)*1000).toFixed(1)+' mm · 누른 채로 다시 들어 올려요':'껍데기를 찰흙 가운데 위에 놓으세요.';
    if(s.stage===1)return '모형을 들어 올린 거리 '+Math.max(0,(y-s.pressedY)*100).toFixed(1)+' cm';
    if(s.stage===2)return '석고 '+Math.round(s.poured)+' / '+s.capacity+' mL · 컵 '+Math.round(angle)+'° · '+(hit?'자국 위':'자국 위로 컵을 밀어요');
    if(s.stage===3)return '석고 경화 '+Math.floor(s.cured/cureSeconds*100)+'% · 모형 시간 '+Math.floor(s.cured)+' / 1200초 (200배)';
    if(s.stage===4)return '경화 완료 · 흰 석고판을 잡고 위로 들어 분리하세요.';
    return '패인 찰흙과 돋아난 석고 무늬를 비교하세요.';
  }
  function drag(s,id,p){
    if(id==='Shell' && s.aligned){
      const y=clamp(p.y,clay,.96);
      deepest=Math.min(deepest,y);
      move(id,vec(0,y,-.12));
    }
    else if(id==='Shell')move(id,vec(p.x,align,p.z));
    else if(id==='Cast')move(id,s.stage===5?vec(p.x,clamp(p.y,Math.abs(p.x)<.71?.277:.22,.96),p.z):vec(0,clamp(p.y,clay,.96),-.217));
    else {
      move(id,vec(p.x,clamp(p.y+.34,.34,.88),p.z));
      angle=clamp((.30-p.z)*170+trim,0,82);
    }
  }
  function release(s,id,p,cancelled){
    held=null;angle=trim=0;
    if(cancelled){move(id,before);return;}
    if(id==='Cover'){
      home(id);
      if(s.stage<2)return '아직 자국이 없어요. 먼저 모형을 눌렀다가 꺼내세요.';
      if(s.stage===2)return '자국 위에서 컵을 기울인 채 반죽이 찰 때까지 잡으세요.';
      return;
    }
    if(id==='Cast'){
      if(s.stage===5)return '패인 깊이와 석고판의 무늬를 대조하세요.';
      if(node(id).position.y<.40)return '석고판을 조금 더 높이 들어 올리세요.';
      s.separated=node(id).position.y;
      return '분리한 석고판을 뒤집어 놓았어요. 양각 무늬와 찰흙의 음각 무늬를 비교하세요.';
    }
    const y=node(id).position.y;
    if(!s.aligned) {
      home(id);
      if(!atClay(p))return '찰흙 가운데 위에 놓으세요.';
      s.aligned=1;
      if(s.stage===2){s.stage=1;s.liftedY=0;}
      return '껍데기를 다시 잡고 아래로 눌렀다가 위로 들어 보세요.';
    }
    if(deepest>press)return '껍데기가 찰흙에 충분히 잠길 때까지 아래로 누르세요.';
    s.pressedY=deepest;s.stage=1;
    if(y<lift)return '껍데기를 찰흙에서 더 높이 들어 올리세요.';
    s.liftedY=y;s.stage=2;s.aligned=0;home(id);
    return '패인 자국을 보세요. 오른쪽 석고 컵을 자국 위로 밀어 채우세요.';
  }
  return {view,drag,release,
    start(s,id){
      if((id==='Shell' && s.poured>0)||(id==='Cast' && s.stage<4)||(id==='Cover' && s.stage>=3))return 'locked';
      deepest=s.pressedY||align;
      held=id;before=node(id).position.clone();
      return (id==='Cast' && s.stage===4) || (id==='Shell' && s.aligned)?'vertical':'horizontal';
    },
    wheel(id,delta){
      if(id!=='Cover')return false;
      const next=clamp(angle+Math.sign(delta)*10,0,82);
      trim=next-(.30-jug.position.z)*170;
      angle=next;
      return true;
    },
    step:(s,dt)=>advancePlaster(s,dt,held==='Cover'?angle:0,hit),
    reset(){angle=trim=0;held=null;hit=false;deepest=undefined;}
  };
}

function ammonite(pattern){
  for(const child of pattern.children)child.visible=false;
  // Increasing whorl width and paired ribs along the outer flank. This is a
  // representative sculpture, not a scan of the Oxford specimen.
  const steps=992,sides=18,position=[],colors=[],index=[];
  for(let j=0;j<=steps;j++){
    const a=7.65*Math.PI*j/steps,r=.166*Math.exp(.163*(a-7.65*Math.PI));
    for(let k=0;k<=sides;k++){
      const b=k/sides*2*Math.PI;
      const fork=Math.max(0,Math.cos(b)*.96);
      const ridge=.5+.5*((1-fork)*Math.cos(a*41)+fork*Math.cos(a*82));
      const width=r*(.448+.062*ridge),d=r+width*Math.cos(b);
      position.push(d*Math.cos(a),.003+width*.58*Math.sin(b),d*Math.sin(a));
      const h=.84+.16*ridge;
      colors.push(.76*h,.46*h,.185*h);
      if(j && k){
        const p=j*(sides+1)+k,q=p-sides-1;
        index.push(q-1,p-1,p,q-1,p,q);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(index);
  g.computeVertexNormals();
  const shell=mesh(g,0xffffff);
  shell.material.vertexColors=true;
  shell.material.side=THREE.DoubleSide;
  pattern.add(shell);
  pattern.position.set(0,.036,.017);
}
function fern(pattern){
  pattern.children.forEach(c=>{c.visible=false;});
  const points=[],indices=[],colors=[];
  const segment=(x,z,angle,length,w,c)=>{
    const v=points.length/3;
    for(let k=0;k<=8;k++){
      const a=k/8,s=length*a,width=w*(.04+Math.sin(a*Math.PI)**.73);
      for(const j of [-1,0,1]){
        points.push(x+Math.sin(angle)*s+Math.cos(angle)*width*j,
          .002+(.0014+.004*w/.02)*(1-Math.abs(j)),z-Math.cos(angle)*s+Math.sin(angle)*width*j);
        colors.push(...(j===0?[.273,.184,.098]:[.073+c,.051+c,.032]));
      }
      const b=v+3*k;
      if(k)indices.push(b-3,b,b+1,b-3,b+1,b-2,b-2,b+1,b+2,b-2,b+2,b-1);
    }
  };
  segment(0,.213,0,.423,.007,.03);
  for(let i=0;i<9;i++)for(const side of [-1,1]){
    const z=.166-i*.037,a=(1.19-i*.043)*side,length=.17*(1-(i/10)**2);
    segment(0,z,a,length,.006,.025);
    for(let j=0;j<8;j++)for(const s of [-1,1]){
      const t=j*length/8;
      segment(t*Math.sin(a),z-t*Math.cos(a),a+s*.92,length*(.175-.089*j/8),.008*(1-i*.056),.015*Math.sin(j+i));
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const leaf=mesh(geometry,0xffffff);
  leaf.material.side=THREE.DoubleSide;leaf.material.vertexColors=true;
  pattern.add(leaf);pattern.position.set(0,.029,0);
  pattern.rotation.y=-.72;
}
function footprint(slab,pattern){
  pattern.visible=false;
  const g=new THREE.BoxGeometry(1,1,1,124,1,96);
  const p=g.attributes.position,colors=[];
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)*.67,z=p.getZ(i)*.53;
    let depth=Math.max(0,1-((z-.101)/.082)**2-(x/.084)**2);
    for(const sign of [-1,0,1]){
      const a=sign*.724,c=Math.cos(a),s=Math.sin(a);
      const l=x*s+(.079-z)*c, w=x*c-(.079-z)*s;
      const t=l/(sign?.242:.304);
      const finger=1-((t-.43)/.57)**2-(w/(.049*(1-t*.58)))**2;
      depth=Math.max(depth,finger);
    }
    const cut=p.getY(i)>0?Math.pow(depth,.56):0;
    if(cut>0)p.setY(i,.5-.241*cut);
    colors.push(1-.73*cut,1-.79*cut,1-.83*cut);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  slab.geometry=g;
  slab.material.vertexColors=true;
}
function sediment(slab,stone){
  const dirt=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),
    new THREE.MeshStandardMaterial({color:0xc58b55}),dustCols*dustRows);
  const mat=new THREE.Matrix4();
  slab.add(dirt);
  dirt.frustumCulled=false;
  dirt.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  stone(dirt,0xdaa873,.001);
  // The pickable slab below the sediment moves the entire sample.
  dirt.raycast=()=>{};
  let last;
  return (fraction,grid)=>{
    if(last===fraction)return;
    last=fraction;
    dirt.visible=fraction<1;
    dirt.count=0;
    for(let k=0;k<grid.length;k++){
      if(grid[k]>=1)continue;
      const {x,y,z,rx,ry,rz}=sedimentMound(k,grid[k]);
      mat.makeScale(rx,ry,rz).setPosition(x,y,z);
      dirt.setMatrixAt(dirt.count,mat);
      dirt.setColorAt(dirt.count++,new THREE.Color().setScalar(.69+.31*(.5+.5*Math.sin(31*k))));
    }
    dirt.instanceMatrix.needsUpdate=true;
    if(dirt.instanceColor)dirt.instanceColor.needsUpdate=true;
  };
}

// Sample once in brush-local space. Keep the lowest point in each 1 cm cell.
function brushTips(brush){
  brush.updateWorldMatrix(true,true);
  const local=brush.matrixWorld.clone().invert(),cells=new Map();
  brush.traverseVisible(mesh=>{
    if(!mesh.isMesh || mesh.userData.isHitbox || !mesh.material.opacity)return;
    const p=mesh.geometry.attributes.position,v=new THREE.Vector3();
    const matrix=local.clone().multiply(mesh.matrixWorld);
    for(let j=0;j<p.count;j++){
      v.fromBufferAttribute(p,j).applyMatrix4(matrix);
      if(v.z>0 || v.y>=0)continue;
      const key=Math.round(v.x*100)*100+Math.round(v.z*100);
      if(!cells.has(key)||v.y<cells.get(key).y)cells.set(key,v.clone());
    }
  });
  return [...cells.values()];
}

function createClues({stone,node,move,home,plaque,register,vec,effects,physics}){
  ammonite(node('Pattern0'));
  fern(node('Pattern1'));
  const brush=node('Brush');
  if (!brush.getObjectByName('FossilBrush')) {
    fit(brush,new THREE.BoxGeometry(.192,.065,.045),0xcdc9b7,0,.027,-.017);
    for(let j=-7;j<=7;j++){
      const t=fit(brush,new THREE.CylinderGeometry(.009,.006,.125,8),j%2?0xae7238:0xf0cc88,.012*j,-.018,-.073,0);
      t.rotation.x=1.11;
    }
  }
  const tips=brushTips(brush);
  const cards=[],covers=[],pins=[];
  evidenceCards.forEach((label,i)=>{
    const x=(i-1)*.89;
    cards.push(physics.addStaticBox(x,.093,.46,.36,.018,.16));
    const ref=mesh(new THREE.BoxGeometry(.52,.055,.24),[0x3b3537,0xb47d5b,0xc1b29c][i]);
    ref.position.set(x,.108,.28);
    effects.add(ref);
    stone(ref);
    if(i===2){
      const refFossil=node('Pattern0').clone();
      refFossil.scale.setScalar(.62);
      refFossil.position.set(0,.032,0);
      ref.add(refFossil);
    }else {
      for(let j=0;j<7;j++){
        const line=mesh(new THREE.BoxGeometry(.006,.005,.095),i===0?0x978168:0x664532);
        line.rotation.y=(i===0?1:-1)*(.4+(j%3)*.53);
        line.position.set((j-3)*.060,.029,(j%2-.5)*.052);
        ref.add(line);
      }
    }
    const fossil=node('Fossil'+i);
    const slab=fossil.children.find(c=>c.isMesh);
    slab.material=slab.material.clone();
    stone(slab,[0x997554,0xd9be91,0xc48362][i]);
    if(i===2)footprint(slab,node('Pattern2'));
    register('Fossil'+i);
    node('Dust'+i).visible=false;
    covers.push(sediment(fossil,stone));
    pins.push([fit(fossil,new THREE.CylinderGeometry(.043,.043,.018,18),0xf7c570,-.276,.04,.204),
      fit(effects,new THREE.CylinderGeometry(.043,.043,.02,18),0xf7c570,(fossilMatches[i]-1)*.89+.309,.135,.286)]);
    plaque(label,(i-1)*.89,.11,.46,.78);
  });
  let before;
  return {
    start(s,id){
      before=node(id).position.clone();
      return 'horizontal';
    },
    drag(s,id,p,old){
      if(id==='Brush'){
        const brushY=clamp(p.y+.185,.297,.90);
        for(let i=0;i<3;i++)brushSediment(s,i,old,p,tips,brushY);
        move(id,vec(p.x,brushY,p.z));
      }else move(id,vec(p.x,clamp(p.y+.12,.28,.90),p.z));
    },
    release(s,id,p,cancelled){
      home(id);
      if(cancelled){move(id,before);return;}
      if(id==='Brush')return; // publish derives the hint after promoting any confirmed predictions
      const i=Number(id.at(-1));
      if(p.z<-.07 && (s.guesses[i]>=0 || s.matches[i]>=0)){
        if(p.distanceTo(before)<.06)return '앞줄 자료에 다시 놓거나 뒤쪽으로 당겨 대조를 해제하세요.';
        s.guesses[i]=s.matches[i]=-1;
        return '이 표본의 대조 기록만 지웠어요.';
      }
      const hit=physics.world.castRay(new RAPIER.Ray({x:p.x,y:Math.max(.14,p.y),z:p.z},{x:0,y:-1,z:0}),1,true);
      const slot=cards.findIndex(card=>card.handle===hit?.collider.handle);
      if(Math.abs(p.z-.46)>.17 || p.y>.5 || slot<0)return '앞줄 자료 가까이에 표본을 내려놓으세요.';
      if(slot!==fossilMatches[i])return '표본과 자료의 단서가 맞지 않아요. 기록을 보고 다시 대조하세요.';
      if(s.dust[i]<1){
        s.guesses[i]=slot;
        return '예상 자료에 표시했어요. 붓으로 흙을 모두 털어 확인하세요.';
      }
      s.matches[i]=slot;
      return fossils[i]+' · '+evidenceCards[slot];
    },
    view(s,id){
      s.dust.forEach((d,i)=>{
        covers[i](d,s.cover[i]);
        for(const pin of pins[i]){
          pin.visible=s.guesses[i]>=0 || s.matches[i]>=0;
          pin.material.color.setHex(s.matches[i]>=0?[0x179683,0x445dda,0xd8492f][i]:0xffcd42);
        }
      });
      if(id?.startsWith('Fossil')){
        const i=Number(id.at(-1));
        return (s.dust[i]===1?fossils[i]:'예상 표본 '+(i+1))+' · 앞줄 자료와 대조하세요.';
      }
      const p=node('Brush').position,i=coords(p.x);
      return id==='Brush' && i>=0 && Math.abs(p.z+.13)<.25 ? '드러난 면적 '+Math.floor(s.dust[i]*100)+'%' :
        '표본 '+s.dust.filter(v=>v===1).length+' / 3 · 자료 대조 '+s.matches.filter(v=>v>=0).length+' / 3';
    },
    reset(){}
  };
}
export const createObservations=ctx=>ctx.quest==='mold'?createMold(ctx):createClues(ctx);
