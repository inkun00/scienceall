import * as T from 'three';
import {ink,steel,cream,orange,graphite,block,soft,cylinder,lathe,group,
  fit,lettering,decal,copies,cable,texture} from './precisionParts.js';

const {sin,cos,PI:pi}=Math;
export const top=-pi/2,brass=0xe8b565,copper=0xcf7246,red=0xc12c2f,blue=0x125b87,sea=0x227e74;
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const alongX=m=>{m.rotation.z=top;return m;};
export const rim=(p,x,y,z,r,t,c=steel,m=.47)=>
  fit(p,new T.TorusGeometry(r,t,8,40),c,x,y,z,m).rotateX(top);
export function screw(p,x,y,z,r=.024,c=steel){
  cylinder(p,x,y,z,r,r*.55,c,.53);
  block(p,x,y+r*.29,z,r*1.6,.001,r*.2,ink).rotation.y=x*7+z;
}
function spring(p,x,y,z,r,height,n,color,radius,segments=18){
  const points=list(segments*n+1,k=>[x+r*cos(2*pi*k/segments),y+height*k/(n*segments),z+r*sin(2*pi*k/segments)]);
  return cable(p,points,radius,color,.49,segments*n);
}
export function winding(p,n){
  return spring(p,0,.516,-.17,.129,.268,n,copper,.128/n,26);
}
export function deck(bench,p){
  const tray=soft(p,0,.034,0,3.033,.086,2.321,0x2f4353,.032,.54);
  tray.name='Tray';
  const mat=soft(p,0,.056,0,2.955,.044,2.241,0x195353,.016,.12);
  mat.material.roughness=.61;
  const grain=texture(bench,256,256,(g,w)=>{
    g.fillStyle='#fafbfa';g.fillRect(0,0,w,w);
    g.fillStyle='#dedede';
    for(let i=0;i<w;i+=8)for(let j=0;j<w;j+=8){
      g.fillRect(i,j,3,3);g.fillRect(i+4,j+4,3,3);
    }
    g.strokeStyle='#c7cbcb';g.lineWidth=2;g.strokeRect(0,0,w,w);
  });
  grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.repeat.set(14,11);mat.material.map=grain;
  for(const sign of [-1,1]){
    for(const s of [-1,1])screw(p,s*1.475,.078,sign*1.117,.03);
    block(p,0,.079,sign*1.06,2.805,.002,.008,brass);
    block(p,sign*1.402,.079,0,.008,.002,2.124,brass);
  }
  const scale=list(55,i=>[(i-27)*.05,.079,1.037,cream,.004,.002,i%2?.041:.022]);
  copies(p,new T.BoxGeometry(),scale,.14,.63);
}
export function shadow(bench,p,rx,rz=rx){
  const blob=decal(bench,p,0,.081,0,rx*2,rz*2,(g,w)=>{
    const col=g.createRadialGradient(w/2,w/2,0,w/2,w/2,w/2);
    col.addColorStop(0,'#040b17c1');col.addColorStop(.5,'#020a1671');col.addColorStop(1,'#04070b00');
    g.fillStyle=col;g.fillRect(0,0,w,w);
  },top,128,128);
  blob.renderOrder=0;
  return (x,z,h=.078)=>{
    blob.position.x=x;blob.position.z=z;
    blob.material.opacity=1/(1+Math.max(0,h-.078)*6);blob.scale.setScalar(.922+h);
  };
}
export function label(bench,p,x,z,w,text,y=.082,h=.10){
  lettering(bench,p,x,y,z,w,h,text,top,'#f7f0cd','#153442');
}
// Curved laboratory glass, with a view-dependent Fresnel rim and two
// window reflections. Keep the contents legible without a refraction pass.
function vessel(parent,points,alpha=.074){
  const object=lathe(parent,points,0xcff9ff);
  object.material.dispose();
  object.material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,
    uniforms:{alpha:{value:alpha}},
    vertexShader:`
      varying vec3 vN; varying vec3 vEye;
      void main(){
        vec4 pos=modelViewMatrix*vec4(position,1.);
        vN=normalize(normalMatrix*normal);vEye=-pos.xyz;
        gl_Position=projectionMatrix*pos;
      }`,
    fragmentShader:`
      varying vec3 vN; varying vec3 vEye; uniform float alpha;
      void main(){
        vec3 n=normalize(vN);vec3 eye=normalize(vEye);
        float edge=pow(1.-abs(dot(n,eye)),3.);
        vec3 ray=reflect(-eye,n);
        float windowLight=pow(max(dot(ray,normalize(vec3(-.91,.15,.72))),0.),32.);
        float strip=pow(max(dot(normalize(ray.xz),normalize(vec2(.9,.42))),0.),82.);
        float gloss=gl_FrontFacing ? .42*windowLight+.23*strip : .0;
        vec3 light=mix(vec3(.43,.79,.88),vec3(1.),min(1.,.55*edge+gloss*2.));
        gl_FragColor=vec4(light,alpha+edge*.43+gloss);
        #include <colorspace_fragment>
      }`,
  });
  object.renderOrder=3;
  return object;
}

export function bulb(bench,p,x,z,household=false,led=false){
  const b=group(p,x,.078,z,led?'LedLamp':'FilamentLamp');
  shadow(bench,p,.27)(x,z);
  // An insulating MES base, two slotted mounting holes, the screw cap
  // and a second contact below it.
  cylinder(b,0,.044,0,.184,.084,graphite);
  cylinder(b,0,.087,0,.16,.018,ink);
  rim(b,0,.085,0,.161,.006,steel);
  for(const sign of [-1,1]){
    cylinder(b,sign*.137,.095,0,.022,.004,0x101c20);
    screw(b,sign*.137,.099,0,.018,brass);
  }
  cylinder(b,0,.12,0,.105,.068,0x313e3e);
  rim(b,0,.15,0,.096,.012,0x0e171d);
  cylinder(b,0,.185,0,.072,.073,0xb9873a,.47);
  spring(b,0,.157,0,.071,.063,5,brass,.006);
  rim(b,0,.222,0,.067,.008,graphite);
  const emitter=group(b,0,.228,0);
  let shine;
  if(led){
    const sink=lathe(emitter,[[.063,0],[.075,.016],[.084,.045],[.099,.113],[.12,.138],[.12,.15],[0,.15]],cream,.07);
    sink.material.roughness=.47;
    copies(emitter,new T.BoxGeometry(),list(38,i=>{
      const a=i*2*pi/38;
      return [.094*sin(a),.078,.094*cos(a),0xacb6b7,.006,.066,.004,-.22,a];
    }));
    shine=lathe(emitter,[[.115,.148],[.126,.169],[.129,.191],[.126,.229],[.103,.266],[.067,.289],[.029,.303],[0,.305]],0xfffaeb);
    shine.material.emissive.setHex(0xffda92);
    lettering(bench,b,0,.311,.102,.135,.057,'LED',-.23);
  }else{
    if(household)emitter.scale.set(1.19,1.51,1.19);
    const envelope=vessel(emitter,[[.062,0],[.062,.019],[.074,.034],[.097,.063],[.104,.083],
      [.107,.105],[.105,.124],[.098,.144],[.088,.16],[.069,.179],[.044,.192],[.022,.198],[0,.2]],.125);
    envelope.name='BulbGlass';
    const glassStem=vessel(emitter,[[.025,0],[.021,.054],[.016,.069],[0,.074]],.4);
    glassStem.renderOrder=2;
    for(const s of [-1,1])cable(emitter,[[s*.015,0,0],[s*.014,.061,0],[s*.05,.091,0],[s*.049,.116,0]],.0032,steel,.45);
    const filament=group(emitter,-.049,.116,0,'Tungsten');
    filament.rotation.z=top;
    shine=spring(filament,0,0,0,.005,.098,10,0x51382b,.0024,10);
    shine.material.emissive.setHex(0xffb227);
  }
  const glow=texture(bench,128,128,(g,w)=>{
    const c=g.createRadialGradient(64,64,0,64,64,64);
    c.addColorStop(0,'#fff9caff');c.addColorStop(.15,'#ffdd8cb5');c.addColorStop(.48,'#ffb54839');c.addColorStop(1,'#ff941100');
    g.fillStyle=c;g.fillRect(0,0,w,w);
  });
  const sprite=new T.Sprite(new T.SpriteMaterial({map:glow,blending:T.AdditiveBlending,transparent:true,
    depthWrite:false,toneMapped:false}));
  b.add(sprite);sprite.position.y=household?.42:.347;sprite.renderOrder=4;
  const light=new T.PointLight(led?0xffecd2:0xffc470,0,1.31,1.75);
  b.add(light);light.position.y=sprite.position.y;
  return brightness=>{
    const r=Math.sqrt(Math.max(0,brightness));
    shine.material.emissiveIntensity=(led?.72:11)*r;
    sprite.scale.setScalar((household?.39:.31)+r*.318);
    sprite.material.opacity=Math.min(1,r*1.06);
    light.intensity=.17*r;
  };
}

export function cell(bench,root,reversible){
  const b=group(root,0,0,0);
  soft(b,0,.028,0,.565,.052,.247,blue);
  block(b,0,.048,0,.516,.012,.175,graphite);
  for(const s of [-1,1]){
    soft(b,s*.264,.122,0,.041,.216,.241,blue,.012);
    block(b,s*.241,.119,0,.008,.171,.145,steel,.54);
    if(reversible)block(b,s*.21,.007,0,.109,.014,.101,brass,.52);
    else{
      cylinder(b,s*.253,.232,0,.031,.025,steel);
      screw(b,s*.253,.255,0,.029,brass);
    }
  }
  const barrel=alongX(cylinder(b,0,.142,0,.093,.395,0x193548,.3));
  barrel.material.roughness=.27;
  alongX(cylinder(b,-.151,.142,0,.094,.091,copper));
  for(const s of [-1,1]){
    alongX(cylinder(b,.201*s,.142,0,.091,.009,steel,.58));
    lettering(bench,b,s*.143,.142,.095,.077,.084,s<0?'+':'−',0,'#ffffff');
    lettering(bench,b,s*.143,.237,0,.076,.078,s<0?'+':'−',top,'#ffffff');
  }
  alongX(cylinder(b,-.224,.142,0,.029,.038,steel));
  const coil=group(b,.205,.142,0);coil.rotation.z=top;
  spring(coil,0,0,0,.036,.035,4,steel,.004,12);
  lettering(bench,b,0,.143,.095,.174,.059,'1.5 V',0,'#fbf0cf');
  lettering(bench,b,0,.237,0,.174,.059,'1.5 V',top,'#fbf0cf');
}
export function jaw(p,c){
  const pair=[];
  for(const s of [-1,1]){
    const arm=group(p,0,.046,0);
    arm.rotation.x=-s*.067;
    soft(arm,0,s*.019,.064,.091,.041,.18,c,.014,.07);
    block(arm,0,s*.016,-.046,.054,.012,.103,steel,.55);
    block(arm,0,s*.012,-.109,.09,.011,.037,steel,.56);
    for(let i=0;i<7;i++)pair.push([i*.012-.036,.043+s*.009,-.122,0xcfd7d6,.008,.012,.012,.09,0,.785]);
  }
  copies(p,new T.BoxGeometry(),pair,.6,.24);
  cylinder(p,0,.049,-.019,.023,.088,steel,.6).rotation.z=top;
  for(const s of [-1,1])alongX(cylinder(p,s*.044,.049,-.019,.016,.007,brass));
  cylinder(p,0,.046,.151,.027,.066,c).rotation.x=top;
  for(let i=0;i<3;i++)cylinder(p,0,.046,.141+i*.012,.03,.006,graphite).rotation.x=top;
  // Lower contact shoe, also present on the Rapier jaw collider.
  block(p,0,.019,-.109,.097,.038,.061,steel,.54);
}

// Reuse the cable mesh, ring indices and UVs during a drag. Only the
// centreline and its parallel-transport frame follow the insulated boot.
export function lead(parent,start,c,side){
  const back=side>0&&start[0]<.5;
  const curve=new T.CatmullRomCurve3([new T.Vector3(...start),...list(back?6:4,()=>new T.Vector3())]);
  const n=28,radial=7,r=.016;
  const mesh=fit(parent,new T.TubeGeometry(curve,n,r,radial,false),c,0,0,0,.11);
  const {position,normal}=mesh.geometry.attributes;
  mesh.frustumCulled=false;
  const a=new T.Vector3(),b=new T.Vector3(),prev=new T.Vector3(Infinity,0,0);
  return (x,y,z)=>{
    if(a.set(x,y,z).distanceToSquared(prev)<.000001)return;
    prev.copy(a);
    const [p,t]=curve.points,[u,w,k]=curve.points.slice(-3);
    const turn=side*.13;
    if(back){
      // Run the return behind the meter and along the tray rim, clear of
      // the lamp and its exposed posts.
      t.set(.419,.148,-.964);
      curve.points[2].set(.975,.113,-1.019);
      curve.points[3].set(1.292,.11,-.843);
    }else t.set(p.x+turn,p.y+.092,p.z+.133);
    u.set(side*1.316,.138,Math.max(.18,Math.min(.78,z+.1)));
    w.set(x+turn,Math.max(y,.16),Math.min(1.09,z+.185));
    k.set(x,y,z);
    curve.updateArcLengths();
    const {normals,binormals}=curve.computeFrenetFrames(n,false);
    for(let i=0;i<=n;i++){
      curve.getPointAt(i/n,a);
      for(let j=0;j<=radial;j++){
        const phi=j*2*pi/radial,idx=i*(radial+1)+j;
        b.copy(normals[i]).multiplyScalar(-cos(phi)).addScaledVector(binormals[i],sin(phi));
        normal.setXYZ(idx,b.x,b.y,b.z);position.setXYZ(idx,a.x+r*b.x,Math.max(.098,a.y+r*b.y),a.z+r*b.z);
      }
    }
    normal.needsUpdate=position.needsUpdate=true;
  };
}
export function dial(bench,root,x,y,z,id,caption){
  const base=group(root,x,y,z);
  cylinder(base,0,-.035,0,.161,.07,graphite);
  rim(base,0,-.003,0,.153,.009,steel);
  decal(bench,base,0,.002,0,.301,.301,(g,w)=>{
    g.translate(w/2,w/2);
    for(let i=-12;i<=12;i++){
      g.save();g.rotate(i*2.33/12);
      g.fillStyle=Math.abs(i)===12?'#ff9751':'#e0f6ec';
      g.fillRect(-2,-236,5,i%3?19:45);g.restore();
    }
  },top,256*2,256*2);
  const knob=group(base,0,0,0,id);
  cylinder(knob,0,.034,0,.096,.071,0x3d5357);
  cylinder(knob,0,.071,0,.093,.014,ink);
  const notches=list(32,i=>{
    const a=2*pi*i/32;
    return [.096*sin(a),.039,.096*cos(a),0x91a6a8,.006,.054,.006,0,a];
  });
  copies(knob,new T.BoxGeometry(),notches,.32);
  block(knob,0,.079,-.057,.016,.006,.079,orange);
  lettering(bench,base,0,.004,.103,.119,.054,caption,top,'#fff8ea');
  return {knob,update:v=>{knob.rotation.y=(.5-v)*4.66;}};
}
export function ammeter(bench,root){
  const housing=group(root,.18,.155,-.692);
  soft(housing,0,0,0,.423,.152,.332,0xd89e3a,.019);
  const panel=group(housing,0,.082,0);
  panel.rotation.x=-1.175;
  soft(panel,0,0,0,.414,.324,.037,ink,.014);
  decal(bench,panel,0,.002,.02,.384,.284,(g,w,h)=>{
    g.fillStyle='#eee7cf';g.fillRect(0,0,w,h);
    g.translate(w/2,h*.919);
    for(let i=-20;i<=20;i++){
      const a=i*.0395;
      g.save();g.rotate(a);
      g.fillStyle=i>12?'#c03a29':'#102732';
      g.fillRect(-1,-h*.729,2,i%5===0?30:16);
      g.restore();
      if(i%10===0){
        g.fillStyle='#122732';g.font='bold 28px sans-serif';g.textAlign='center';
        g.fillText((i+20)*5,h*.821*sin(a),-h*.81*cos(a)+5);
      }
    }
    g.font='bold 40px monospace';g.fillText('mA',0,-h*.31);
  },0,576,426);
  const needle=group(panel,0,-.117,.029,'AmmeterNeedle');
  block(needle,0,.111,0,.004,.215,.004,red);
  cylinder(panel,0,-.116,.032,.016,.009,graphite).rotation.x=top;
  return amps=>{needle.rotation.z=.79-1.58*Math.min(1,amps/.2);};
}
export function ironPiece(p,n){
  const finish=soft(p,0,.035,0,.095,.07,.095,[0x99a7b4,0xb9bcc0,0x92969e][n],.005,.48);
  finish.material.roughness=.32;
  const holes=[];
  for(let i=0;i<=n;i++)holes.push([.021*(i-n*.5),.071,0,graphite,.006,.002,.006]);
  copies(p,new T.CylinderGeometry(1,1,1,10),holes);
}
export function compass(bench,p){
  const base=group(p,-.36,.078,.45,'Compass');
  cylinder(base,0,.039,0,.207,.078,ink);
  rim(base,0,.078,0,.193,.013,brass);
  decal(bench,base,0,.081,0,.375,.375,(g,w)=>{
    g.translate(w/2,w/2);
    g.fillStyle='#f5ebc8';g.beginPath();g.arc(0,0,w/2,0,2*pi);g.fill();
    for(let i=0;i<72;i++){
      g.save();g.rotate(i*pi/36);g.fillStyle=i===0?'#c7331a':'#193b4b';
      g.fillRect(-2,-246,4,i%3?13:28);g.restore();
    }
    g.font='bold 54px sans-serif';g.textAlign='center';g.textBaseline='middle';
    ['N','E','S','W'].forEach((s,i)=>{
      g.fillStyle=i?'#193b4b':'#bd361c';g.fillText(s,180*sin(pi*i/2),-180*cos(pi*i/2));
    });
  },top,512,512);
  const needle=group(base,0,.092,0,'CompassNeedle');
  for(const d of [-1,1]){
    const tip=fit(needle,new T.ConeGeometry(.028,.132,4),d>0?steel:red,0,0,.066*d,.3);
    tip.rotation.x=d*pi/2;tip.scale.z=.37;
  }
  cylinder(base,0,.095,0,.012,.028,brass);
  return a=>{needle.rotation.y=-a;};
}
