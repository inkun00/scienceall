import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Fixed facilities are batched by finish. The interactive equipment remains separate.
export function furnishStudio(scene,bench,wall,ownedTex){
  const room=new T.Group();
  room.name='ScienceStudio';
  scene.add(room);
  wall.visible=false;
  const batches=new Map();
  const steel=0x8294a3,ink=0x172d3b,frame=0x486071,ivory=0xe3ecec,teal=0x087e87,brass=0xd99237;
  const light=new T.MeshBasicMaterial({color:0xd3fbff});
  const glass=new T.MeshPhysicalMaterial({color:0xa0ddea,roughness:.16,transparent:true,opacity:.23,depthWrite:false});
  function add(c,g,x,y,z){
    if(!batches.has(c))batches.set(c,[]);
    const a=g.index?g.toNonIndexed():g;
    a.translate(x,y,z);batches.get(c).push(a);
    if(a!==g)g.dispose();
  }
  function block(c,x,y,z,w,h,d,r=0){
    add(c,r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),x,y,z);
  }
  function cyl(c,x,y,z,r,h,b=r){
    add(c,new T.CylinderGeometry(r,b,h,20),x,y,z);
  }
  // Brushed laboratory worktop, drawer ends and continuous front lighting.
  bench.material.color.set(0xc9d1d4);bench.material.roughness=.48;bench.material.normalScale.set(.07,.07);
  // Fine, diffuse flecks in the cast surface, generated once without an external request.
  const texels=new Uint8Array(256*256*4);
  let seed=143;
  for(let i=0;i<texels.length;i+=4){
    seed=(1664525*seed+1013904223)>>>0;
    const tone=206+seed%42;
    texels.set([tone,tone,tone,255],i);
  }
  const grain=new T.DataTexture(texels,256,256);
  grain.wrapS=grain.wrapT=T.RepeatWrapping;
  grain.repeat.set(10,5);grain.generateMipmaps=true;grain.minFilter=T.LinearMipmapLinearFilter;
  grain.magFilter=T.LinearFilter;grain.needsUpdate=true;
  ownedTex.push(grain);
  bench.material.map=grain;bench.material.needsUpdate=true;
  block(ink,0,-.138,2.50,10.5,.22,.04);
  block(steel,0,-.022,2.51,10.5,.04,.055);
  block(frame,0,-.022,-1.39,10.49,.13,.19);
  block(ink,0,.082,-1.69,10.46,.164,.12);
  block(light,0,.144,-1.616,10.46,.015,.016);
  block(0x71818e,0,-1.94,0,22,.2,18);
  // Interior window onto a second teaching bay.
  block(0x9eb4bf,0,2,-5.4,19,8,.13);
  block(0x476576,0,1.22,-5.29,19,.39,.05);
  block(0xabbdc3,0,.28,-4.33,13,.6,1.3);
  block(ink,0,.611,-4.33,13,.066,1.34);
  for(let i=-5;i<=5;i++){
    block(steel,i*1.18,1.7,-5.09,.044,3.42,.19);
    block(light,i*1.18,2.26,-5.17,1.05,.048,.045);
    block(0xcad9e0,i*1.18,1.53,-5.13,1.11,.85,.09,.02);
    block(frame,i*1.18,.27,-3.66,1.13,.53,.048,.014);
    block(steel,i*1.18,.41,-3.618,.3,.02,.042);
    block(frame,i*1.18,1.73,-2.30,.052,3.45,.099);
    block(glass,i*1.18+.59,1.75,-2.34,1.14,3.3,.016);
  }
  for(const y of [.29,2.15,3.32])block(frame,0,y,-2.30,14,.075,.105);
  for(const s of [-1,1]){

    for(const y of [.04,.785,1.57]){
      block(ink,s*2.18,y,-1.18,1.14,.059,.61,.017);
      block(steel,s*2.18,y,-.87,1.14,.032,.024);
      if(y)block(light,s*2.18,y-.033,-.94,1.02,.016,.041);
    }
    for(const x of [1.67,2.67])cyl(steel,s*x,.93,-1.36,.038,1.86);
    // Bottles with shoulders, collars, individual labelling bands and caps.
    for(let i=0;i<9;i++){
      const x=s*(1.79+i%4*.252),z=i===8?-.409:-1.12;
      const h=.23+(i*13%4)*.042,y=i===8?0:i<4?.071:.815;
      const color=[0x276576,0x705446,0x97b4be,0x527e88][i%4];
      cyl(color,x,y+h/2,z,.102,h);
      cyl(color,x,y+h+.034,z,.056,.068,.102);
      cyl(steel,x,y+h+.08,z,.054,.036);
      cyl(i%2?teal:ink,x,y+h+.122,z,.07,.06);
      cyl(ivory,x,y+h*.54,z,.103,.125);
      cyl(i%2?teal:brass,x,y+h*.54+.042,z,.104,.024);
      for(let j=0;j<3;j++)block(frame,x,y+h*.54+.011-j*.017,z+.103,.10-j*.019,.007,.004);
    }
    block(frame,s*2.13,.16,.30,.59,.32,.63,.038);
    block(ink,s*2.13,.25,.30,.61,.082,.64,.022);
    for(let i=0;i<3;i++){
      const x=s*(1.938+i*.192);
      cyl(steel,x,.33,.31,.074,.06);
      cyl(glass,x,.485,.31,.067,.32);
      cyl(i===0?teal:i===1?0x7396ab:brass,x,.393,.31,.055,.096);
      cyl(ink,x,.65,.31,.07,.046);
    }
    for(let i=0;i<4;i++){
      const x=s*(1.05+i*.25);
      cyl(teal,x,.98,-4.05,.075,.66);cyl(ink,x,1.33,-4.05,.073,.055);
    }
  }
  for(const [key,parts] of batches){
    const material=key.isMaterial?key:new T.MeshStandardMaterial({color:key,roughness:key===steel?.29:.56,metalness:key===steel?.76:.08});
    const mesh=new T.Mesh(mergeGeometries(parts),material);
    mesh.receiveShadow=mesh.castShadow=!material.transparent&&!material.isMeshBasicMaterial;
    room.add(mesh);parts.forEach(g=>g.dispose());
  }
  return room;
}

// The guide references the live scene graph. Moving a tool or the camera moves the marker.
export function studioNavigation(canvas,scene,rig){
  const marker=canvas.parentElement.querySelector('.studio-pin');
  const vector=new T.Vector3();
  let target='',active=false,closeup=false;
  const worldPoint=()=>{
    const obj=target&&scene.getObjectByName(target);
    if(!obj)return null;
    return obj.getWorldPosition(vector);
  };
  function pin(){
    if(!marker)return;
    const p=active&&worldPoint();
    if(p)p.project(rig.camera);
    if(rig.state.distance>rig.state.homeDistance*.65)closeup=false;
    marker.hidden=closeup||!p||Math.abs(p.x)>.96||Math.abs(p.y)>.9||Math.abs(p.z)>1||canvas.hasAttribute('data-apparatus-held')||canvas.dataset.pickedItem!=null;
    if(!marker.hidden){
      marker.style.left=(canvas.offsetLeft+(p.x+1)*canvas.clientWidth/2)+'px';
      marker.style.top=(canvas.offsetTop+(1-p.y)*canvas.clientHeight/2)+'px';
    }
  }
  function navigate(e){
    const {id,show,mode}=e.detail;
    active=show;target=id;
    if(mode!=='track')closeup=mode==='detail';
    if(mode==='home')rig.reset();
    if(mode==='plan')rig.setView({azimuth:0,polar:.27,distanceRatio:.81,targetWorld:{x:0,y:.17,z:0}});
    if(mode==='detail'){
      const p=worldPoint();
      if(!p)return;
      const screen=target==='Screen',lens=target==='Lens';
      rig.setView({azimuth:screen?0:.09,polar:screen?1.515:lens?.38:.88,distanceRatio:screen||lens?.35:.45,
        targetWorld:{x:p.x,y:p.y+(screen||lens?0:.074),z:p.z}});
    }
    pin();
  }
  canvas.addEventListener('studio-view',navigate);
  const previous=scene.onBeforeRender;
  scene.onBeforeRender=function(...args){previous.apply(this,args);if(active)pin();};
  return ()=>{canvas.removeEventListener('studio-view',navigate);scene.onBeforeRender=previous;};
}
