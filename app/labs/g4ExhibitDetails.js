import * as T from 'three';
import {livingScenes} from './g4LivingExhibit.js';
import {flank} from '../physics/g4Term1BUnit3d.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const steel=0xa8b4bc, brass=0xde9e35, white=0xeeeae0, ink=0x25303d, teal=0x16798a;
const tau=Math.PI*2;
function part(parent,geometry,c,x,y,z){
  const mat=c.isMaterial?c:new T.MeshStandardMaterial({color:c,roughness:c===steel?.28:.58,metalness:c===steel||c===brass?.78:.035});
  const m=new T.Mesh(geometry,mat);m.position.set(x,y,z);parent.add(m);return m;
}
const box=(o,c,x,y,z,w,h,d,r=.006)=>part(o,new RoundedBoxGeometry(w,h,d,2,r),c,x,y,z);
const cyl=(o,c,x,y,z,r,h,b=r)=>part(o,new T.CylinderGeometry(r,b,h,32),c,x,y,z);
const egg=(o,c,x,y,z,a,b,d)=>{const m=part(o,new T.SphereGeometry(1,24,14),c,x,y,z);m.scale.set(a,b,d);return m;};
const ring=(o,c,x,y,z,r,t)=>{const m=part(o,new T.TorusGeometry(r,t,10,48),c,x,y,z);m.rotation.x=Math.PI/2;return m;};
function pipe(o,c,pts,r){
  return part(o,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p))),24,r,8,false),c,0,0,0);
}
function cluster(o,c,list){
  const parts=list.map(([x,y,z,w,h,d,a=0])=>new T.IcosahedronGeometry(1,0).scale(w,h,d).rotateY(a).translate(x,y,z));
  const group=part(o,mergeGeometries(parts),c,0,0,0);
  parts.forEach(g=>g.dispose());return group;
}
function group(o,name,x,y,z){
  const g=new T.Group();g.name=name;g.position.set(x,y,z);o.add(g);return g;
}
function glass(color=0xc6f4f5,opacity=.32){
  return new T.MeshPhysicalMaterial({color,metalness:.05,roughness:.09,clearcoat:.88,transparent:true,opacity,depthWrite:false,side:T.DoubleSide});
}
function ruler(o,n,x,y,z,step){
  for(let i=0;i<=n;i++)box(o,white,x+i*step,y,z,.004,.003,i%5?.017:.034,0);
}
function dial(model,x,y,z,id='Dial'){
  const knob=group(model,id,x,y,z);
  cyl(knob,ink,0,0,0,.112,.07);
  cyl(knob,id==='Dial'?brass:steel,0,.044,0,.092,.032);
  box(knob,ink,0,.062,-.046,.014,.005,.07);
  for(let i=0;i<18;i++){
    const a=tau*i/18;
    cyl(knob,steel,.108*Math.sin(a),0,.108*Math.cos(a),.009,.062);
  }
  for(let i=0;i<=10;i++){
    const a=(i/10-.5)*4.4;
    box(model,i%5?white:brass,x+.147*Math.sin(a),y-.024,z-.147*Math.cos(a),.009,.006,.028).rotation.y=-a;
  }
}
function scope(model,n){
  const body=n('Scope');body.clear();
  box(body,white,0,.034,0,.60,.07,.41,.03);
  box(body,ink,0,.008,0,.56,.02,.38);
  pipe(body,white,[[0,.04,-.13],[0,.24,-.20],[0,.48,-.18],[0,.56,.02]],.062);
  cyl(body,ink,0,.115,0,.096,.11);
  const light=cyl(body,new T.MeshBasicMaterial({color:0xfff9d7}),0,.172,.01,.078,.015);
  light.name='Illuminator';
  ring(body,steel,0,.175,.01,.078,.005);
  // The three sockets rotate about a point behind the optical axis.
  const nose=group(model,'Turret',0,.557,-.263);
  cyl(nose,ink,0,.013,0,.121,.036);ring(nose,steel,0,.016,0,.121,.004);
  for(let i=0;i<3;i++){
    const a=i*tau/3,h=[.091,.116,.144][i];
    const t=group(nose,'Objective'+[4,10,40][i],.073*Math.sin(a),-.005,.073*Math.cos(a));
    t.rotation.y=a;
    cyl(t,steel,0,-.5*h,0,.032,h,.027);
    for(let j=0;j<4;j++)ring(t,ink,0,-.009-j*.005,0,.031,.0016);
    cyl(t,ink,0,-h,0,.024,.012,.018);
    cyl(t,[0xe03926,0xffce15,0x176bca][i],0,-h+.021,0,.031,.012);
    cyl(t,0x344761,0,-h-.007,0,.012,.004);
  }
  const eye=group(body,'Eyepiece',0,.58,0);eye.rotation.z=.55;
  cyl(eye,white,0,.05,0,.067,.12);cyl(eye,ink,0,.15,0,.044,.11);
  ring(eye,steel,0,.196,0,.044,.005);cyl(eye,0x223b65,0,.208,0,.034,.008);
  n('Stage').material=new T.MeshStandardMaterial({color:ink});
  const clips=group(model,'StageClips',0,.34,-.19);
  for(const s of [-1,1]){
    box(clips,steel,s*.155,.043,-.055,.019,.008,.118);
    cyl(clips,brass,s*.155,.034,-.10,.018,.033);
  }
  cyl(clips,0xeef5fd,0,.0181,0,.07,.002).name='StageLamp';
  box(clips,steel,.213,-.021,0,.061,.012,.22);
  for(let k=0;k<=16;k++)box(clips,white,-.20+k*.025,.018,.104,.002,.002,k%4?.015:.028,0);
  cyl(clips,ink,0,-.052,0,.087,.055);
  ring(clips,steel,0,-.077,0,.087,.006);
  for(const [i,id] of ['Algae','Ciliate'].entries()){
    const slide=n(id);slide.clear();
    box(slide,glass(0xdfedf5,.68),0,0,0,.39,.018,.15);
    box(slide,white,-.142,.011,0,.079,.004,.142);
    box(slide,i?brass:teal,-.171,.014,0,.013,.004,.14);
    egg(slide,i?0xb58966:0x709637,0,.011,0,.052,.005,.04);
    box(slide,glass(),0,.017,0,.115,.005,.115);
  }
  box(model,ink,.84,.13,-.20,.35,.103,.35,.02);
  dial(model,.84,.211,-.20,'Lamp');
  pipe(model,ink,[[.82,.09,-.35],[.46,.11,-.406],[.18,.14,-.39]],.009);
  box(model,ink,.417,.13,-.20,.35,.103,.35,.02);
  dial(model,.417,.211,-.20);
  pipe(model,ink,[[.275,.14,-.20],[.16,.195,-.26],[0,.24,-.34]],.019);
  n('Screen').position.set(-.87,.55,-.36);n('Screen').scale.set(.96,.52,.045);
  box(model,ink,-.87,.19,-.40,.069,.22,.046);
  box(model,ink,-.87,.10,-.40,.52,.04,.28);
}
function stream(model,n){
  const can=n('Can');can.clear();
  const tank=part(can,new T.CylinderGeometry(.135,.12,.24,48,1,true),teal,0,0,0);
  tank.material.side=T.DoubleSide;
  cyl(can,teal,0,-.113,0,.121,.012);
  for(const y of [-.095,.1,.12])ring(can,steel,0,y,0,y<0?.122:.134,.006);
  cyl(can,0x51bdd5,0,.052,0,.128,.009).name='Reservoir';
  pipe(can,teal,[[-.09,-.08,0],[-.19,-.034,0],[-.32,.12,0]],.026);
  const rose=group(can,'Rose',-.32,.12,0);
  rose.rotation.z=.79;
  cyl(rose,brass,0,0,0,.064,.065,.027);
  cyl(rose,steel,0,.034,0,.062,.005);
  ring(rose,brass,0,.036,0,.060,.003);
  const holes=Array.from({length:24},(_,i)=>{
    const r=i<8?.021:.044,a=i*Math.PI/(i<8?4:8);
    return [r*Math.cos(a),.037,r*Math.sin(a),.005,.002,.005];
  });
  cluster(rose,ink,holes);
  // A swan-neck tap and a ribbed handle. Its outlet sits over the brass ring.
  cyl(model,steel,1.27,.102,.43,.09,.048);
  ring(model,ink,1.27,.131,.43,.076,.006);
  pipe(model,steel,[[1.27,.12,.43],[1.27,.566,.43],[1.21,.64,.43],[.975,.64,.43],[.91,.566,.43]],.024);
  cyl(model,ink,.91,.561,.43,.031,.024);
  cyl(model,steel,.91,.545,.43,.029,.016);
  ring(model,brass,.91,.084,.431,.152,.011);
  const tap=group(model,'Tap',1.27,.329,.43);
  cyl(tap,steel,0,0,.051,.044,.077).rotation.x=Math.PI/2;
  const head=group(tap,'TapHandle',0,0,.088);
  cyl(head,0x2282cc,0,0,0,.073,.039).rotation.x=Math.PI/2;
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3;
    box(head,0x3189c9,.077*Math.sin(a),.077*Math.cos(a),0,.045,.071,.047,.012).rotation.z=-a;
  }
  cyl(head,steel,0,0,.022,.027,.011).rotation.x=Math.PI/2;
  const water=cyl(model,glass(0x82dffd,.82),.91,.45,.431,.014,1,.011);
  water.name='TapStream';water.visible=false;
  pipe(can,ink,[[.11,.07,0],[.225,.097,0],[.232,-.016,0],[.121,-.088,0]],.016);
  pipe(can,teal,[[0,.087,-.12],[0,.226,0],[0,.087,.12]],.014);
  const rng=i=>Math.abs(Math.sin(97*i+8)*897)%1;
  for(let k=0;k<4;k++)cluster(n('Channel'),[0xbe9766,0x946c47,0xdcc18a,0xa07d59][k],
    Array.from({length:580},(_,i)=>[rng(i+580*k)-.5,.50,(rng(2*i+k+99)-.5)*.9,.006,.06,.017,i]));
  for(const z of [-.49,.17])box(model,glass(),.985,.157,z,.775,.153,.018);
  box(model,glass(),1.36,.157,-.16,.017,.15,.66);
  for(const x of [-1.12,-.46,.22]){
    const h=(.6-x)*.25-.085;
    box(model,steel,x,.078+h/2,-.16,.043,h,.50);
  }
  ruler(model,25,-1.26,.084,.29,.10);
}
// Blend three object-space projections of both colour and surface relief.
// The lens clones the rock, so the texture must stay anchored as it turns.
class StoneMaterial extends T.MeshStandardMaterial {
  onBeforeCompile(shader) {
    const local='varying vec3 vStone, vStoneNormal;\n';
    shader.vertexShader=local+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvStone=position; vStoneNormal=normal;');
    shader.fragmentShader=local+`
      vec4 stoneTexture(sampler2D tex){
        vec3 a=abs(normalize(vStoneNormal));
        vec3 w=pow(a,vec3(6.));
        w/=max(.000001,w.x+w.y+w.z);
        vec2 uv=vec2(3.20,6.40);
        return w.x*texture2D(tex,vStone.zy*uv+.5)
              +w.y*texture2D(tex,vStone.xz*uv+.5)
              +w.z*texture2D(tex,vStone.xy*uv+.5);
      }
    `+shader.fragmentShader
      .replace('#include <map_fragment>','diffuseColor*=stoneTexture(map);')
      .replace('#include <bumpmap_pars_fragment>',T.ShaderChunk.bumpmap_pars_fragment.replace(
        /vec2 dHdxy_fwd\(\)\s*\{[^}]+\}/,
        'vec2 dHdxy_fwd(){float h=bumpScale*stoneTexture(bumpMap).r;return vec2(dFdx(h),dFdy(h));}'));
  }
}
function rock(root,i,textures,shapes){
  root.clear();
  const dark=i===0||i===3;
  let seed=9117+i*2373;
  const rand=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
  const w=768,h=384;
  const rgb=new Uint8ClampedArray(w*h*4),relief=new Uint8ClampedArray(w*h);
  const grains=dark?[0x3d3e40,0x514f4f,0x655e58,0x84807b,0x2c2e31]:
    [0xf4e9d8,0xdfc9b9,0x393639,0x797370,0xe2a58a,0xbdbcb8,0xece9e3];
  const step=[3,24,16,4][i],nx=w/step,ny=h/step;
  const cells=Array.from({length:nx*ny},()=>{
    const c=grains[Math.floor(rand()*grains.length)];
    return {x:rand(),y:rand(),r:c>>16,g:c>>8&255,b:c&255,depth:rand()*46};
  });
  // Perturb mineral boundaries, shading the gap between adjacent crystals.
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const a=(x+1.1*Math.sin(y*.43)+rand()*1.8)/step;
    const b=(y+1.3*Math.cos(x*.29)+rand()*1.6)/step;
    let nearest=Infinity,second=Infinity,crystal;
    const u=Math.floor(a),v=Math.floor(b);
    for(let j=v-1;j<=v+1;j++)for(let k=u-1;k<=u+1;k++){
      const cell=cells[((j+ny)%ny)*nx+(k+nx)%nx];
      const d=(a-k-cell.x)**2+(b-j-cell.y)**2;
      if(d<nearest){second=nearest;nearest=d;crystal=cell;}
      else if(d<second)second=d;
    }
    const p=y*w+x;
    const tone=rand()*43-20+7*Math.sin(.09*x+.08*y)-(second-nearest<.065?29:0);
    rgb[p*4]=crystal.r+tone;rgb[p*4+1]=crystal.g+tone;rgb[p*4+2]=crystal.b+tone;rgb[p*4+3]=255;
    relief[p]=126+crystal.depth+tone;
  }
  // Gas cavities have an uneven rim, a recessed centre and a smaller, darker floor.
  if(dark)for(let j=0;j<850;j++){
    const x0=rand()*w,y0=rand()*h;
    const rx=1.3+rand()**3*(i?9:6),ry=rx*(.55+.65*rand());
    for(let y=Math.max(0,Math.floor(y0-ry*1.25));y<Math.min(h,y0+ry*1.25);y++){
      for(let x=Math.floor(x0-rx*1.25);x<x0+rx*1.25;x++){
        const p=y*w+(x+w)%w;
        const d=((x-x0)/rx)**2+((y-y0)/ry)**2+.12*rand();
        if(d>1.32)continue;
        const rim=d>1;
        const c=rim?1.32:d*.62+.11;
        for(let k=0;k<3;k++)rgb[p*4+k]*=c;
        relief[p]=rim?199:Math.min(relief[p],19+115*d);
      }
    }
  }
  function texture(data,format){
    const t=new T.DataTexture(new Uint8Array(data.buffer),w,h,format);
    t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;
    t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;
    t.needsUpdate=true;textures.push(t);return t;
  }
  const map=texture(rgb,T.RGBAFormat);map.colorSpace=T.SRGBColorSpace;
  const material=new StoneMaterial({map,bumpMap:texture(relief,T.RedFormat),
    bumpScale:dark?.0019:.0012,roughness:dark?.9:.64});
  // Keep the lesson's grain scale and relief, also used by the moving lens.
  const shape=dark ? shapes.basalt : shapes.granite;
  if(shape){
    const sample=part(root,shape,material,0,0,0);
    sample.name=dark?'BasaltSurface':'GraniteSurface';
    // Show another fracture face on the second specimen of each rock.
    if(i>=2)sample.rotation.x=Math.PI;
    return;
  }
  const g=new T.SphereGeometry(1,112,72);
  const attr=g.attributes.position;
  for(let j=0;j<attr.count;j++){
    const x=attr.getX(j),y=attr.getY(j),z=attr.getZ(j);
    const r=1+.09*Math.sin(5*x+i)*Math.cos(6*z+2*y)+.041*Math.cos(13*x-11*y+i)
      +.017*Math.sin(39*x+24*z-i)*Math.cos(37*y+i);
    attr.setXYZ(j,.131*r*x,Math.max(-.078,.081*r*y),.101*r*z);
  }
  g.computeVertexNormals();part(root,g,material,0,0,0);
}
function lens(root){
  root.clear();
  cyl(root,glass(),0,0,0,.153,.019);
  ring(root,brass,0,0,0,.155,.011);ring(root,steel,0,.005,0,.144,.004);
  box(root,steel,0,0,.18,.035,.026,.06);
  box(root,ink,0,0,.274,.059,.047,.17,.022);
  for(let j=0;j<7;j++)box(root,steel,0,0,.22+j*.017,.061,.048,.004);
}
function volcano(model,n){
  for(const c of model.children)if(/^Detail/.test(c.name))c.visible=false;
  for(const child of n('Ash').children)child.visible=false;
  cyl(model,0x403b39,0,.091,-.32,.465,.026).scale.z=.84;
  const g=new T.CylinderGeometry(.066,.41,.50,156,45,true);
  const attr=g.attributes.position;
  for(let i=0;i<attr.count;i++){
    const x=attr.getX(i),y=attr.getY(i),z=attr.getZ(i),a=Math.atan2(z,x);
    const p=flank(.5-2*y,a);
    attr.setXYZ(i,p.x,y,p.z+.32);
  }
  const colors=[],stone=new T.Color();
  for(let i=0;i<attr.count;i++){
    const y=attr.getY(i),x=attr.getX(i),z=attr.getZ(i),a=Math.atan2(z,x);
    const cut=Math.sin(142*y+8*a+1.2*Math.sin(8*a))*.029+.027*Math.sin(i*9.3);
    stone.setHSL(.043+.025*Math.cos(13*y+a),.16+.11*Math.sin(17*a),.173-.14*y+cut+.034*Math.cos(11*a));
    colors.push(stone.r,stone.g,stone.b);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();
  part(model,g,new T.MeshStandardMaterial({vertexColors:true,roughness:.93,flatShading:true}),0,.35,-.32);
  const wall=part(model,new T.CylinderGeometry(.066,.051,.081,52,1,true),0x352729,0,.556,-.32);
  wall.material.side=T.DoubleSide;
  ring(model,0x372b28,0,.598,-.32,.065,.012);
  n('Magma').position.y=.51;
  box(model,ink,-1.205,.136,.19,.37,.103,.37,.018);
  dial(model,-1.205,.218,.19,'Wind');
  const pole=group(model,'WindVane',-.514,.088,-.45);
  cyl(pole,steel,0,.192,0,.008,.384);
  cyl(pole,ink,0,.03,0,.053,.04);
  const vane=group(pole,'Vane',0,.384,0);
  for(let i=0;i<5;i++){
    const section=part(vane,new T.CylinderGeometry(.048-.006*i,.042-.006*i,.048,22,1,true),
      i%2?white:0xf07b2f,.024+.048*i,0,0);
    section.material.side=T.DoubleSide;section.rotation.z=Math.PI/2;
  }
  for(const [i,id] of ['Melt','Dust','Steam'].entries()){
    const marker=n(id);
    cyl(marker,brass,0,.011,0,.061,.021);
    ring(marker,ink,0,.011,0,.061,.004);
    for(let j=0;j<2;j++)ring(marker,steel,0,.056+j*.012,0,.017,.003);
    egg(marker,[0xc84016,0x493d3c,0x4ab0cf][i],0,.149,0,.074,.068,.044);
  }
  n('Switch').visible=false;
  box(model,ink,1.205,.136,.19,.37,.103,.37,.018);
  dial(model,1.205,.218,.19);
  pipe(model,ink,[[1.2,.12,.15],[.67,.093,.10],[.36,.1,-.22]],.009);
}
function fungi(n){
  const cap=n('Cap');cap.clear();
  const stem=[[.001,-.06],[.026,-.06],[.032,-.049],[.026,-.015],[.018,.039],[.023,.077]];
  const stalk=new T.LatheGeometry(stem.map(([r,y])=>new T.Vector2(r,y)),48);
  part(cap,stalk,0xf2dfbb,0,0,0);
  egg(cap,0xe9cf9c,0,-.059,0,.026,.003,.026);
  // A domed outer cuticle ends at a rolled lip above the gill faces.
  const points=[[.001,.087],[.049,.086],[.088,.08],[.112,.072],[.123,.067],[.126,.073],
    [.124,.083],[.114,.103],[.093,.121],[.061,.137],[.034,.143],[0,.146]];
  const skin=new T.LatheGeometry(points.map(p=>new T.Vector2(...p)),96);
  const pos=skin.attributes.position;
  const colors=[];
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    const a=Math.atan2(x,z),r=Math.hypot(x,z);
    const wave=r*(.024*Math.sin(7*a)+.009*Math.sin(21*a+y*16));
    pos.setY(i,y+wave);
    const tone=.9+.1*Math.cos(17*a)*r*6+.05*Math.sin(127*a)*r*6;
    const color=new T.Color(i%points.length<5?0x8b5730:0xb96835);
    if(y<.092)color.lerp(new T.Color(0xffdaa0),Math.max(0,(.092-y)*28));
    colors.push(...color.multiplyScalar(tone).toArray());
  }
  skin.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  skin.computeVertexNormals();
  part(cap,skin,new T.MeshStandardMaterial({vertexColors:true,roughness:.74}),0,0,0);
  // Alternating full and short lamellae, each with two faces and a pale free edge.
  const facets=[],shades=[];
  for(let k=0;k<84;k++){
    const a=k*tau/84;
    const start=k%2?.06+.017*Math.sin(5*k):.02;
    const row=[];
    for(let j=0;j<=14;j++){
      const t=j/14,r=start+(.121-start)*t;
      const angle=a+.013*Math.sin(t*5+k)+.018*(1-t);
      const base=.084-.016*(r/.12)**2+.002*Math.sin(7*angle);
      const bottom=base-(.009+.018*Math.sin(Math.PI*r/.126))*(k%2?.77:1);
      const side=.024;
      const pt=(d,y)=>[r*Math.sin(angle+d),y,r*Math.cos(angle+d)];
      row.push([pt(-side,base+.004),pt(-.006,bottom),pt(.006,bottom),pt(side,base+.004)]);
      if(!j)continue;
      for(let q=0;q<3;q++){
        for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
          facets.push(...row[j-1+u][q+v]);
          shades.push(...new T.Color(q+v===1||q+v===2?0xffe9bd:0x884928).toArray());
        }
      }
    }
  }
  const ribs=new T.BufferGeometry();
  ribs.setAttribute('position',new T.Float32BufferAttribute(facets,3));
  ribs.setAttribute('color',new T.Float32BufferAttribute(shades,3));ribs.computeVertexNormals();
  part(cap,ribs,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.79}),0,0,0);
  const mold=n('BreadMold');mold.clear();
  box(mold,0x9a531c,0,-.017,0,.25,.064,.16,.025);
  box(mold,0xe7bc83,0,.011,0,.231,.024,.146,.018);
  const hyphae=group(mold,'Hyphae',0,.021,0);
  for(const [i,color] of [0x527657,0xe3e4cb,0x89997e].entries()){
    cluster(hyphae,color,Array.from({length:130},(_,k)=>{
      const r=.054*Math.sqrt(k/130),a=k*2.4+i;
      return [r*Math.cos(a)+.03*Math.sin(i*4),.008,r*.75*Math.sin(a),.005,.014+.006*Math.sin(k),.005,a];
    }));
  }
  for(let j=0;j<9;j++){
    const x=.043*Math.sin(j*5),z=.037*Math.cos(j*5);
    cyl(hyphae,white,x,.022,z,.0013,.038);
    egg(hyphae,0x494037,x,.042,z,.006,.006,.006);
  }
  for(const s of [-1,1]){
    const bin=n(s===-1?'MushroomBin':'MoldBin');
    for(let x=-.22;x<.23;x+=.11)egg(bin,0x735337,x,.046,-.136,.068,.042,.05);
    for(let i=0;i<3;i++)egg(bin,s===-1?0x727f40:0xa17e54,-.15+.12*i,.093,-.12,.075,.008,.036).rotation.y=.8*i;
  }
}
function stationLife(n,quest){
  if(quest==='bacteria-cards'){
    const sink=n('Sink');
    for(const c of sink.children)if(/^Detail\d+$/.test(c.name))c.visible=Number(c.name.slice(6))<16;
    box(sink,white,0,.074,-.09,.32,.094,.18,.032);
    egg(sink,0x8cbdc6,0,.118,-.09,.122,.01,.065);
    pipe(sink,steel,[[0,.094,-.17],[0,.234,-.17],[0,.25,-.10],[0,.214,-.08]],.014);
    cyl(sink,0x78a586,.216,.091,-.08,.044,.129);
    box(sink,ink,.216,.175,-.08,.068,.014,.017);
  }
  if(quest==='science-exhibit'){
    for(const [i,id] of ['Bread','Filter','Hygiene'].entries()){
      const b=n(id);
      for(const c of b.children)if(/^Detail\d+$/.test(c.name))c.visible=Number(c.name.slice(6))<16;
      box(b,ink,0,.16,-.17,.52,.252,.021);
      box(b,[0xd58729,teal,0x629455][i],0,.16,-.152,.487,.213,.012);
      for(const x of [-.235,.235])cyl(b,steel,x,.16,-.181,.013,.285);
    }
    for(const id of ['Bubbles','Breakdown','Study']){
      const display=n(id);
      for(let i=0;i<3;i++)box(display,teal,-.006,.135-i*.028,.026,.121-i*.022,.01,.009);
    }
    for(const id of ['Soap','Loaf','Tank']){
      const item=n(id);
      for(const c of item.children.slice(1))c.visible=false;
      if(id==='Loaf'){
        egg(item,0xbf7338,0,.09,0,.111,.071,.065);
        for(const x of [-.046,0,.046])box(item,0xe7ac62,x,.153,0,.011,.008,.057).rotation.y=.32;
      }else if(id==='Tank'){
        cyl(item,glass(),0,.127,0,.071,.181);
        cyl(item,0x514944,0,.057,0,.061,.041);
        ring(item,steel,0,.215,0,.07,.006);
      }else{
        box(item,0xf3f0cf,0,.073,0,.151,.07,.10,.03);
        for(let i=0;i<4;i++)egg(item,glass(),.05-i*.022,.124,.018*Math.cos(i),.024,.024,.024);
      }
    }
  }
}
// Move the artwork with the physical card, including after placement and reload.
function printCards(n,quest,textures){
  const labels={
    'ground-alert':{Cover:'머리 보호',Leave:'대피',Shelter:'실내 이동'},
    'bacteria-cards':{Decay:'낙엽 분해',Wash:'세균 줄이기',Ferment:'식품 발효'},
    'fungi-cabinet':{Damp:'90% · 22°C'}
  }[quest];
  if(!labels)return;
  for(const [i,[id,label]] of Object.entries(labels).entries()){
    const card=n(id);card.clear();
    const color=[0xd5922d,0x208596,0xab594d][i];
    const top=id==='Damp'?.026:.035;
    box(card,color,0,0,0,.25,top*2,.175,.014);
    const canvas=document.createElement('canvas');canvas.width=384;canvas.height=260;
    const c=canvas.getContext('2d');
    c.fillStyle='#fff8e8';c.fillRect(0,0,384,260);
    c.lineJoin='round';c.lineCap='round';c.lineWidth=12;
    c.strokeStyle=c.fillStyle=['#945817','#116779','#973e33'][i];
    c.save();c.translate(192,81);
    const line=(...pts)=>{
      c.beginPath();for(let k=0;k<pts.length;k+=2)c.lineTo(pts[k],pts[k+1]);c.stroke();
    };
    const dot=(x,y,r)=>{c.beginPath();c.arc(x,y,r,0,tau);c.fill();};
    if(id==='Cover'){
      line(-86,46,-86,-42,86,-42,86,46);dot(-14,0,17);
      line(-35,41,-6,22,27,39,49,39);
    }else if(id==='Leave'){
      line(-5,-47,-71,-47,-71,48,-5,48);line(-26,0,81,0);line(47,-35,82,0,47,35);
    }else if(id==='Shelter'){
      line(-85,5,0,-54,85,5);line(-55,0,-55,46,55,46,55,0);c.fillRect(-13,8,26,43);
    }else if(id==='Decay'){
      c.beginPath();c.moveTo(-55,36);c.quadraticCurveTo(-80,-44,65,-47);
      c.quadraticCurveTo(54,63,-55,36);c.stroke();line(-76,54,27,-17);line(-11,9,-12,-12);
    }else if(id==='Ferment'){
      c.strokeRect(-48,-32,96,80);line(-52,-50,52,-50);
      c.fillRect(-33,10,66,24);dot(-22,-7,7);dot(15,-14,8);dot(32,0,6);
    }else if(id==='Wash'){
      c.beginPath();c.arc(0,0,49,0,tau);c.stroke();line(-35,35,35,-35);dot(-14,-14,8);dot(16,15,7);
    }else{
      c.beginPath();c.moveTo(0,-58);c.bezierCurveTo(-126,93,126,93,0,-58);c.fill();
    }
    c.restore();
    c.fillStyle='#112e3f';c.textAlign='center';c.font='bold 74px "Malgun Gothic",sans-serif';
    c.fillText(label,192,230,362);
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;textures.push(map);
    const face=part(card,new T.PlaneGeometry(.228,.151),new T.MeshBasicMaterial({map}),0,top+.001,0);
    face.rotation.x=-Math.PI/2;
  }
}
export function dressExhibit(model,quest,textures,shapes={}){
  const n=id=>model.getObjectByName(id);
  n('Tray').material=new T.MeshStandardMaterial({color:0x244f57,roughness:.66});
  for(const z of [-.735,.735])box(model,steel,0,.078,z,2.96,.012,.014);
  for(const x of [-1.466,1.466])for(const z of [-.71,.71])cyl(model,brass,x,.081,z,.012,.007);
  if(quest==='pond-slide')scope(model,n);
  if(quest==='river-trail'){
    stream(model,n);
    if(shapes.watering){
      // Retain the moving water surface as a child of the same pivot.
      const can=n('Can'), reservoir=n('Reservoir');
      reservoir.geometry.scale(.82,1,.82);
      can.clear().add(shapes.watering,reservoir);
    }
  }
  if(quest==='volcano-model')volcano(model,n);
  if(quest==='rock-samples')['A','B','C','D'].forEach((id,i)=>rock(n(id),i,textures,shapes));
  if(quest==='fungi-cabinet')fungi(n);
  if(n('Lens'))lens(n('Lens'));
  if(quest==='ground-alert'){
    const room=n('Classroom');
    box(room,0x37594e,0,.235,-.174,.35,.127,.01);
    for(let i=0;i<3;i++)box(room,white,-.06,.261-i*.027,-.167,.135-i*.028,.004,.003);
    box(model,ink,1.205,.136,.19,.37,.103,.37,.018);
    dial(model,1.205,.218,.19);
    for(const x of [-.22,.22])cyl(room,steel,x,.015,0,.025,.05);
    for(const x of [-.17,.12]){
      box(room,0x95562e,x,.146,.02,.204,.012,.13);
      for(const sign of [-1,1]){
        cyl(room,steel,x+sign*.082,.092,.075,.006,.093);
        box(room,ink,x+sign*.082,.053,.021,.019,.01,.132);
      }
    }
    const book=n('Book');
    book.material.color.set('#fbefc8');
    for(const y of [-.51,.51])box(book,0x226489,0,y,0,1.04,.089,1.03,.02);
    box(book,0x173d54,-.52,0,0,.08,1.09,1.04,.02);
    box(book,white,.08,.57,0,.56,.045,.25,.01);
    box(room,0x276052,-.048,.233,-.12,.362,.116,.012);
    for(let i=0;i<5;i++)box(room,white,-.178,.27-i*.018,-.11,.062+.018*(i%3),.002,.002);
    const clock=group(room,'ClassClock',.218,.259,-.118);
    cyl(clock,ink,0,0,0,.049,.012).rotation.x=Math.PI/2;
    cyl(clock,white,0,0,.008,.043,.006).rotation.x=Math.PI/2;
    box(clock,ink,.01,.005,.012,.029,.003,.005).rotation.z=.43;
    box(clock,ink,.002,-.014,.012,.003,.032,.004);
    // Moving pen trace for the scale model. Screen ordinate is displacement.
    box(model,ink,-.928,.494,-.407,.494,.274,.042);
    const screen=box(model,0x193040,-.928,.494,-.38,.468,.253,.012);
    for(let i=0;i<7;i++)box(model,0x47747a,-.928,.397+i*.032,-.371,.461,.001,.002);
    const graph=new T.BufferGeometry();
    graph.setAttribute('position',new T.BufferAttribute(new Float32Array(96*3),3));
    const trace=new T.Line(graph,new T.LineBasicMaterial({color:0x79ffdd}));
    trace.name='Trace';trace.frustumCulled=false;trace.position.copy(screen.position);trace.position.z+=.018;
    model.add(trace);
  }
  stationLife(n,quest);
  printCards(n,quest,textures);
  const living=livingScenes(model,n,quest,textures,{box,egg,ring,cyl,part,group,pipe,glass,dial,ink,brass,teal,white,steel,tau});
  model.traverse(m=>{if(m.isMesh)m.castShadow=m.receiveShadow=!m.material.transparent;});
  return living;
}
