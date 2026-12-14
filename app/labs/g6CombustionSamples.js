import * as T from 'three';
import {ink,steel,graphite,block,soft,cylinder,lathe,group,glass,collar,fit,
  lettering,decal,texture,copies} from './precisionParts.js';
import {pads} from '../physics/combustionReadings.js';

const {sin,cos,PI:pi}=Math;
const top=-pi/2,brass=0xb88340;
function randomStream(n){
  return ()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);
}
function field(bench,root){
  const base=group(root,0,0,0,'Specimens');
  for(const [i,{x,z,label}] of pads.entries()){
    const dish=group(base,x,0,z,'Dish'+i);
    cylinder(dish,0,.014,0,.287,.024,0xe4dcc4,.04);
    const edge=lathe(dish,[[.269,.027],[.277,.047],[.281,.085],[.29,.085],[.29,.015],[.26,.004]],0x86cddd,.19);
    glass(edge,.42);
    collar(dish,.285,.085,0xc5f0f6,.006);
    collar(dish,.286,.021,0x90bcc8,.006);
    const plate=group(dish,-.351,.012,0);
    plate.rotation.y=pi/2;
    lettering(bench,plate,0,.001,0,.432,.092,(i%2?'후  ':'전  ')+label,top,'#fbf5dc',i%2?'#655030':'#226674');
    decal(bench,dish,0,.027,0,.533,.533,(g,w)=>{
      g.translate(w/2,w/2);
      if(i>=2)g.rotate(i>=4?.12:.524);
      g.scale(.98,i>=4?.78:i>=2?.52:.94);
      const tint=g.createRadialGradient(0,0,1,0,0,w*.47);
      tint.addColorStop(0,'#000c1c58');tint.addColorStop(.65,'#172b3c26');tint.addColorStop(1,'#06142300');
      g.fillStyle=tint;g.fillRect(-w/2,-w/2,w,w);
    },top,192,192);
  }
  return base;
}
function frozen(bench,ice,water){
  const random=randomStream(1937);
  // The prism and the pool share the same nominal mass (at 0 °C).
  const prism=glass(soft(ice,0,.112,0,.25,.17,.25,0x90d7f9,.019,.06),.73);
  prism.rotation.y=.275;
  const frost=texture(bench,512,512,(g,w,h)=>{
    const streak=g.createRadialGradient(164,124,10,236,220,279);
    streak.addColorStop(0,'#d6ffff');streak.addColorStop(.6,'#a8d0f0');streak.addColorStop(1,'#fbfffe');
    g.fillStyle=streak;g.fillRect(0,0,w,h);
    for(let k=0;k<23;k++){
      g.save();g.rotate((random()-.5)*.7);g.translate(w*random(),h*random());
      g.beginPath();g.moveTo(0,0);
      for(let j=0;j<7;j++)g.lineTo(j*14,random()*16);
      g.strokeStyle='#ffffff83';g.lineWidth=random()*4+.3;g.stroke();g.restore();
    }
    for(let k=0;k<350;k++){
      const x=w*random(),y=h*random(),r=.4+random()**4*7;
      g.beginPath();g.arc(x,y,r,0,pi*2);g.fillStyle='#f9ffffaa';g.fill();
      g.strokeStyle='#87bace99';g.stroke();
    }
  });
  Object.assign(prism.material,{map:frost,bumpMap:frost,bumpScale:.00045});
  const air=Array.from({length:36},()=>[(random()-.5)*.165,.062+random()*.113,(random()-.5)*.15,0xe7faff,.002+random()*.007,.004+random()*.009,.004]);
  copies(ice,new T.SphereGeometry(1,8,6),air,.04,.13);
  const r=Math.sqrt(.25*.25*.17*.917/(pi*.041));
  const fluid=glass(cylinder(water,0,.0465,0,r,.041,0x75cae5,.07),.63);
  const caustics=texture(bench,384,384,(g,w,h)=>{
    const grad=g.createLinearGradient(0,0,w,h);
    grad.addColorStop(0,'#dbfeff');grad.addColorStop(.52,'#91d6fa');grad.addColorStop(1,'#fff');
    g.fillStyle=grad;g.fillRect(0,0,w,h);
    for(let i=0;i<13;i++){
      g.strokeStyle=i%2?'#96afca30':'#ffffff4f';g.lineWidth=1+random()*4;
      g.beginPath();g.arc(random()*w,random()*h,80+random()*180,pi,pi*1.9);g.stroke();
    }
  });
  fluid.material.map=caustics;
  glass(collar(water,r-.003,.067,0xe3ffff,.007),.58);
  const shine=fit(water,new T.TorusGeometry(.224,.005,6,32,1.07),0xe5ffff,0,.068,0,0);
  shine.rotation.x=top;shine.rotation.z=.35;
}
async function nails(bench,clean,rusty){
  const scale=await new T.TextureLoader().loadAsync('/art/specimens/rust-coarse-01.jpg');
  scale.colorSpace=T.SRGBColorSpace;scale.anisotropy=8;
  bench.ownedTex.push(scale);
  const random=randomStream(367);
  for(const [i,parent] of [clean,rusty].entries()){
    const nail=group(parent,0,.066,0,i?'Corroded':'Bare');
    nail.rotation.order='YXZ';nail.rotation.y=-.531;nail.rotation.z=pi/2-.068;
    const colour=i?0xffd6ad:0x99a2ac;
    // Forged, chamfered head, annular shank grooves and a diamond point.
    const points=[[.002,-.153],[.019,-.153],[.019,.096]];
    for(let j=0;j<8;j++)points.push([.0205,.098+j*.009],[.019,.102+j*.009]);
    points.push([.023,.18],[.043,.184],[.047,.189],[.047,.203],[.042,.207],[.001,.207]);
    const body=lathe(nail,points,colour,i?.11:.68);
    const tip=fit(nail,new T.ConeGeometry(.023,.073,4),colour,0,-.189,0,i?.14:.63);
    tip.rotation.x=pi;
    for(const piece of [body,tip]){
      if(i){
        Object.assign(piece.material,{map:scale,bumpMap:scale,bumpScale:.0026,roughness:.95});
      }else piece.material.roughness=.295;
    }
    if(i){
      const specks=Array.from({length:342},()=>{
        const t=random()*2*pi,y=-.156+.354*random(),h=y>.184?.046:.019;
        const r=random()**2*.004+.0009;
        return [h*cos(t),y,h*sin(t),[0x5b311b,0xa7441a,0xbf6429,0x74371b][Math.floor(random()*4)],r,r*1.8,r];
      });
      copies(nail,new T.IcosahedronGeometry(1,0),specks,.045,.91);
    }
  }
}
function cellulose(bench,before,after){
  const random=randomStream(8867);
  function grain(burnt){
    return texture(bench,768,512,(g,w,h)=>{
      g.fillStyle=burnt?'#808487':'#fff9df';g.fillRect(0,0,w,h);
      for(let i=0;i<16500;i++){
        const x=random()*w,y=random()*h;
        g.strokeStyle=burnt?(i%2?'#e3e4e982':'#14161d9d'):(i%2?'#83583334':'#ffffffba');
        g.lineWidth=.53+random()*1.18;
        g.beginPath();g.moveTo(x,y);
        g.bezierCurveTo(x+5,y+random()*3,x+9,y-4+random()*8,x+12+random()*26,y+random()*9-4);g.stroke();
      }
      if(burnt)for(let i=0;i<73;i++){
        g.beginPath();g.moveTo(random()*w,random()*h);
        for(let j=0;j<6;j++)g.lineTo(g.canvas.width*.05+random()*w,random()*h);
        g.strokeStyle='#1c101155';g.stroke();
      }
    });
  }
  const fiber=grain(false),char=grain(true);
  const page=new T.PlaneGeometry(.389,.27,34,21),pt=page.attributes.position;
  for(let i=0;i<pt.count;i++){
    const x=pt.getX(i),y=pt.getY(i);
    pt.setZ(i,.004*sin(x*46+y*3)+.042*(Math.abs(x)/.195)**5+.006*(y/.138)**2);
  }
  page.computeVertexNormals();
  const paper=fit(before,page,0xfff7e7,0,.033,0,0);
  paper.rotation.x=top;paper.rotation.z=-.115;
  Object.assign(paper.material,{side:T.DoubleSide,map:fiber,bumpMap:fiber,bumpScale:.0007});
  const flecks=[];
  for(let j=0;j<24;j++){
    const phi=j*2.4,r=.17*Math.sqrt(j/25);
    const mesh=new T.PlaneGeometry(.055+random()*.079,.035+random()*.061,9,8),pos=mesh.attributes.position;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i);
      const h=.011*sin(x*63+phi)*cos(y*60)+.016*cos(y*81+.83*phi)+.008*random();
      pos.setXYZ(i,x+(random()-.5)*.012,y+(random()-.5)*.011,h);
    }
    mesh.computeVertexNormals();
    const flake=fit(after,mesh,[0xd4d3d2,0x3b3026,0x898581,0xefedec,0x4d453e,0xffffff][j%6],r*cos(phi),.056+.021*(1-j/24),r*sin(phi),0);
    flake.rotation.x=top;flake.rotation.z=phi;
    Object.assign(flake.material,{side:T.DoubleSide,map:char,bumpMap:char,bumpScale:.002});
  }
  for(let i=0;i<144;i++){
    const t=random()*pi*2,r=.25*Math.sqrt(random()),s=.001+random()*.01;
    flecks.push([r*cos(t),.033,r*sin(t),i%2?0x524539:0x99918d,s,s*.46,s*1.42,t,t,t]);
  }
  copies(after,new T.IcosahedronGeometry(1,0),flecks,.01,.95);
}
// A second camera looks down at the same meshes. Re-render only when
// the optical axis or the object distance changes (including between dishes).
function optic(bench,reference,holder){
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,1);
  const size=bench.renderer.domElement.clientWidth<560?512:768;
  const target=new T.WebGLRenderTarget(size,size,{samples:2});
  scene.background=new T.Color(0x1c3948);
  const key=new T.DirectionalLight(0xfff2d5,2.07);
  key.position.set(-.75,.82,.365);
  scene.add(key,new T.HemisphereLight(0xefffff,0xbabbbc,1.91));
  const specimen=reference.clone();
  scene.add(specimen);camera.up.set(0,0,-1);
  const image=new T.Mesh(new T.CircleGeometry(.224,80),new T.MeshBasicMaterial({
    map:target.texture,toneMapped:false,side:T.DoubleSide,
  }));
  image.name='OpticalImage';image.rotation.x=top;holder.add(image);
  let last='';
  function render({pos,reading}){
    const {x,y,z}=pos;
    const stamp=[x,y,z].join('/');
    if(stamp===last)return;
    last=stamp;
    const {zoom,sharp}=reading;
    image.visible=zoom>0&&zoom<=10;
    if(!image.visible)return;
    camera.zoom=zoom/.224;camera.updateProjectionMatrix();
    camera.position.set(x,.93,z);camera.lookAt(x,0,z);
    const renderer=bench.renderer,old=renderer.getRenderTarget();
    try{
      renderer.setRenderTarget(target);renderer.render(scene,camera);
    }finally{renderer.setRenderTarget(old);}
    image.material.color.setHex(sharp?0xffffff:0xb4c6d5);
  }
  return {render,dispose(){
    specimen.traverse(m=>{if(m.isInstancedMesh)m.dispose();});
    target.dispose();
  }};
}
export async function mountSamples(bench,root,action){
  const sample=field(bench,root),dish=i=>sample.getObjectByName('Dish'+i);
  frozen(bench,dish(0),dish(1));cellulose(bench,dish(4),dish(5));
  await nails(bench,dish(2),dish(3));
  const lens=action(group(root,0,0,0,'Lens'));
  lathe(lens,[[.226,-.026],[.253,-.026],[.259,-.019],[.259,.013],[.252,.028],[.226,.028],[.224,.018],[.224,-.026]],brass,.61);
  collar(lens,.233,.021,graphite,.008);
  const surface=glass(fit(lens,new T.SphereGeometry(.226,56,16),0xb9f3ff),.071);
  surface.scale.y=.132;
  const handle=group(lens,.188,0,.174);
  handle.rotation.y=.795;handle.rotation.x=0;
  const shaft=group(handle,0,0,0);
  shaft.rotation.x=pi/2;
  lathe(shaft,[[.018,-.014],[.026,.012],[.022,.067],[.04,.078],[.04,.13],[.032,.133]],brass,.63);
  const wood=lathe(shaft,[[.036,.128],[.044,.141],[.041,.236],[.047,.376],[.042,.398],[.001,.408]],0xa3522d,.057);
  wood.material.roughness=.29;
  for(const y of [.153,.177,.352,.37])collar(shaft,y>.35?.045:.043,y,brass,.003);
  const arm=group(lens,0,0,-.258);
  soft(arm,0,0,0,.112,.06,.09,graphite);
  const lift=action(group(arm,0,.059,0,'Lift'));
  cylinder(lift,0,0,0,.054,.069,0xd97429);collar(lift,.052,.026,brass,.004);
  // Magnifier focussing rack on an X/Y sliding arm.
  const rail=group(root,0,0,-1.031);
  block(rail,0,.032,0,2.64,.063,.076,steel,.64);
  block(rail,0,.063,0,2.585,.006,.039,graphite);
  const post=group(rail,0,0,0),tie=group(post,0,0,0);
  cylinder(post,0,.478,0,.026,.873,steel,.63);
  soft(post,0,.074,0,.164,.085,.136,ink);
  soft(tie,0,0,0,.106,.106,.078,graphite);
  const rod=cylinder(tie,0,0,0,.016,1,steel,.67);
  rod.rotation.x=pi/2;
  const opt=optic(bench,sample,lens);
  return {dispose:opt.dispose,render(a){
    const {pos}=a;post.position.x=pos.x;tie.position.y=pos.y;
    const length=pos.z+.773;
    rod.position.z=length/2;rod.scale.y=length;
    opt.render(a);
  }};
}
