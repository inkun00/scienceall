import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const up=new T.Vector3(0,1,0);
const v=(...xyz)=>new T.Vector3(...xyz);
function group(parent,name,xyz=[0,0,0]){
  const joint=new T.Group();
  joint.name=name; joint.position.fromArray(xyz);parent.add(joint);return joint;
}

// Batch rigid details at each joint. Eyes, mouth, toes and shell ribs
// remain part of the 3D surface at both inspection distances.
function part(parent,name,make,roughness=.58){
  const shapes=[];
  function add(g,color,offset,orient) {
    if(orient)g.applyQuaternion(orient);
    g.translate(...offset);
    const point=g.attributes.position;
    const values=new Float32Array(3*point.count);
    const c=new T.Color(typeof color==='function'?0xffffff:color);
    for(let i=0;i<point.count;i++){
      if(typeof color==='function')c.set(color(point.getX(i),point.getY(i),point.getZ(i)));
      c.toArray(values,3*i);
    }
    g.setAttribute('color',new T.BufferAttribute(values,3));
    shapes.push(g);
  }
  const oval=(p,r,c,rot=[0,0,0],n=16)=>add(
    new T.SphereGeometry(1,n,Math.max(6,n/2)).scale(...r),c,p,
    new T.Quaternion().setFromEuler(new T.Euler(...rot)));
  const bone=(a,b,w,t,c)=>{
    const d=v(...b).sub(v(...a));
    add(new T.CylinderGeometry(t,w,d.length(),10),c,v(...a).lerp(v(...b),.5).toArray(),
      new T.Quaternion().setFromUnitVectors(up,d.normalize()));
  };
  make(oval,bone,add);
  const geometry=mergeGeometries(shapes);
  shapes.forEach(g=>g.dispose());
  const o=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness}));
  o.name=name;o.castShadow=o.receiveShadow=true;parent.add(o);
  return o;
}

function burrow(parent,x,z,r) {
  part(parent,'Burrow',(oval)=>{
    oval([x,-.004,z],[r,.01,r*.78],0x392d26);
    for(let j=0;j<17;j++){
      const a=j*2.4,d=r*(1.08+.17*Math.cos(4*j)),b=r*(.12+.058*Math.sin(2*j));
      oval([x+Math.cos(a)*d,.003,z+Math.sin(a)*d*.82],[b,.65*b,b],j%2?0x917456:0x765e47,undefined,10);
    }
  });
}

function fiddler(site){
  burrow(site,.11,-.098,.048);
  const body=group(site,'AustrucaLactea',[0,.057,0]);
  const eyes=0x122025,sideColor=0x6d806f,ivory=0xfff9e3;
  part(body,'MottledCarapace',(oval,bone)=>{
    oval([0,0,0],[.085,.039,.058],(x,y,z)=>{
      const spot=Math.cos(191*x+88*z)+Math.sin(z*280+y*175)+Math.cos(x*445-y*99);
      return y<-.009?0xc6b498:spot>.36?0x314856:spot<-.85?0x97a79a:0x677875;
    },undefined,52);
    oval([0,-.018,.04],[.058,.021,.018],0xd2c1a0);
    for(const s of [-1,1]){
      const top=[s*.042,.06,.039];
      bone([s*.024,.012,.042],top,.006,.003,sideColor);
      oval(top,[.009,.012,.009],eyes);
      oval([s*.043,.063,.047],[.002,.002,.0015],ivory);
      bone([s*.011,-.006,.059],[s*.022,.001,.089],.0018,.0005,0xb58c55);
      for(let i=0;i<4;i++)oval([s*(.023+i*.011),.012,.054-i*.005],[.007,.005,.004],0x8ea79e);
    }
  },.34);
  const legs=[];
  for(const s of [-1,1]) for(let j=0;j<4;j++){
    const a=(j-1.55)*.03;
    const pivot=group(body,'WalkingLeg',[s*.05,-.008,a*.69]);
    const knee=[s*(.063-.003*Math.abs(j-1)),.029,a*.7];
    const ankle=[s*.092,-.015,a*.95];
    const foot=[s*.112,-.049,a*1.18];
    part(pivot,'LegJoints',(oval,bone)=>{
      bone([0,0,0],knee,.009,.006,0xa4865b);
      oval(knee,[.009,.008,.007],sideColor);
      bone(knee,ankle,.0066,.0049,0xb2a779);
      bone(ankle,foot,.0053,.0008,0x6e6450);
    });
    legs.push({pivot,s,j});
  }
  const signal=group(body,'DisplayClaw',[.066,-.014,.034]);
  part(signal,'Chela',(oval,bone)=>{
    bone([0,0,0],[.027,.004,.039],.012,.018,0xd0af7e);
    oval([.017,.011,.064],[.042,.033,.023],ivory,[0,-.15,.22],32);
    bone([-.003,-.003,.069],[-.065,-.01,.069],.014,.005,ivory);
    bone([-.065,-.01,.069],[-.094,0,.071],.005,.0009,ivory);
    bone([-.012,.024,.066],[-.065,.019,.07],.013,.006,0xffefba);
    bone([-.065,.019,.07],[-.094,.005,.071],.006,.001,ivory);
  },.34);
  const feeding=group(body,'FeedingClaw',[-.051,-.016,.044]);
  part(feeding,'SmallPincer',(oval,bone)=>{
    bone([0,0,0],[-.015,-.022,.016],.008,.006,sideColor);
    oval([-.014,-.025,.022],[.009,.009,.008],0xd2c4a3);
    for(const s of [-1,1])bone([-.014+s*.005,-.026,.024],[-.009+s*.002,-.039,.029],.004,.001,ivory);
  });
  return t=>{
    const step=Math.sin(t*.94), speed=Math.abs(Math.cos(t*.94));
    body.position.x=.043*step;
    for(const {pivot,s,j} of legs){
      const phase=t*4.7+Math.PI*(j+(s<0?1:0));
      pivot.rotation.z=s*speed*.084*Math.max(0,Math.sin(phase));
      pivot.rotation.y=s*speed*.12*Math.cos(phase);
    }
    signal.rotation.x=-.1-.9*Math.max(0,Math.sin(t*1.7))**3;
    feeding.rotation.x=-.79*Math.max(0,Math.sin(4.2*t))**2;
  };
}

function bivalve(site){
  burrow(site,-.045,-.007,.067);
  const shell=group(site,'Bivalve',[-.012,.018,.012]);
  shell.rotation.z=-.28;
  part(shell,'Valves',(oval,bone,add)=>{
    for(const s of [-1,1]){
      const geo=new T.SphereGeometry(1,66,42);
      const pos=geo.attributes.position;
      for(let i=0;i<pos.count;i++){
        const a=pos.getX(i),b=pos.getY(i),c=pos.getZ(i);
        const growth=Math.hypot(1.2*a,b-.86);
        const ribs=1+.055*Math.sin(68*growth)+.02*Math.cos(a*108);
        pos.setXYZ(i,.095*a*(1-b*.12),b*.067,.034*c*ribs);
      }
      geo.computeVertexNormals();
      add(geo,(x,y)=>{
        const f=66*Math.hypot(1.24*x/.095,y/.067-.86);
        return Math.cos(f)<-.47?0x856142:Math.sin(f*.25+x*42)>.53?0xc59664:0xead4ab;
      },[0,0,s*.019]);
    }
  },.41);
  const siphon=group(site,'PairedSiphon',[.08,0,-.015]);
  part(siphon,'SiphonOpenings',(oval,bone,add)=>{
    for(const s of [-1,1]){
      const x=.012*s,y=s<0?.064:.077;
      bone([x,0,0],[x,y,0],.015,.011,0xdfad77);
      oval([x,y+.0005,0],[.008,.001,.008],0x473631);
      add(new T.TorusGeometry(.01,.0026,8,18).rotateX(Math.PI/2),0xffdfb4,[x,y,0]);
    }
  });
  return t=>{siphon.scale.y=.85+.12*Math.sin(1.4*t)-.41*Math.max(0,Math.cos(t*.75))**8;};
}

function ragworm(site) {
  burrow(site,-.123,.006,.027);
  const count=96;
  const joints=new T.InstancedMesh(new T.SphereGeometry(1,10,7),new T.MeshStandardMaterial({
    color:0xb26048,roughness:.3}),count);
  joints.name='Chaetigers';
  site.add(joints);
  const lobes=new T.InstancedMesh(new T.ConeGeometry(1,1,6),new T.MeshStandardMaterial({
    color:0xe69b66,roughness:.51}),count*2);
  lobes.name='Parapodia';site.add(lobes);
  const bristles=new T.InstancedMesh(new T.ConeGeometry(1,1,4),new T.MeshStandardMaterial({
    color:0xf6d29c}),count*4);
  bristles.name='Chaetae';site.add(bristles);
  for(const series of [joints,lobes,bristles]){
    series.frustumCulled=false;
    series.instanceMatrix.setUsage(T.DynamicDrawUsage);
  }
  const head=group(site,'WormHead');
  part(head,'Palps',(oval,bone)=>{
    oval([0,0,0],[.012,.008,.012],0x863f31);
    for(const s of [-1,1]){
      bone([.006,0,s*.005],[.019,.006,s*.009],.003,.001,0xb5704a);
      for(let j=0;j<2;j++){
        oval([j*.006-.003,.007,s*.005],[.0016,.0013,.0015],0x2f211e,undefined,10);
        bone([0,0,s*.01],[.013*(j?1:-1),0,s*.022],.0015,.0004,0xe3a771);
      }
    }
  });
  const temp=new T.Object3D();
  const tints=new T.Color();
  for(let i=0;i<count;i++)joints.setColorAt(i,tints.setHSL(.03,.16,.84+.14*Math.sin(3*i)));
  return t=>{
    // Equal-length links keep the chain inextensible during lateral waves.
    let x=-.128,z=.006;
    for(let i=0;i<count;i++){
      const u=i/count,a=Math.sin(u*9.6-t*2.16)*.74;
      const r=.004+.007*Math.pow(Math.sin(Math.PI*u*.82),.65);
      x+=.00304*Math.cos(a);z+=.00304*Math.sin(a);
      temp.position.set(x,.002+r*.73,z);
      temp.scale.set(.00228,r*.74,r);
      temp.rotation.set(0,-a,0);
      temp.updateMatrix();joints.setMatrixAt(i,temp.matrix);
      for(const s of [-1,1]){
        const j=2*i+(s+1)/2;
        const phase=Math.sin(14*u-2.16*t)*s;
        temp.position.set(x-s*r*Math.sin(a),.006+phase*.001,z+s*r*Math.cos(a));
        temp.rotation.set(s*1.77,-a-.33*s,0,'YXZ');
        temp.scale.set(.0017,r*.88,.002);temp.updateMatrix();
        lobes.setMatrixAt(j,temp.matrix);
        for(let l=0;l<2;l++){
          temp.position.set(x-s*r*1.47*Math.sin(a)-.001*l,.006+phase*.001+l*.001,z+s*r*1.47*Math.cos(a));
          temp.rotation.y=-a-s*(.26+l*.43);
          temp.scale.set(.00036,.006,.00036);temp.updateMatrix();
          bristles.setMatrixAt(2*j+l,temp.matrix);
        }
      }
      if(i===count-1){
        head.position.set(x,.009,z);head.rotation.y=-a;
      }
    }
    for(const series of [joints,lobes,bristles])series.instanceMatrix.needsUpdate=true;
  };
}

function shorebird(site){
  site.rotation.y=-.61;
  const legs=0x625134;
  part(site,'Sandpiper',(oval,bone)=>{
    oval([0,.166,0],[.081,.078,.137],0xf4ebd9,[.26,0,0],32);
    for(const s of [-1,1]){
      bone([s*.03,.126,0],[s*.036,.069,-.018],.008,.006,legs);
      bone([s*.036,.069,-.018],[s*.034,.003,.008],.006,.004,legs);
      for(let k=-1;k<2;k++)bone([s*.034,0,.008],[s*.034+.018*k,-.002,.041],.003,.001,legs);
      oval([s*.047,.185,-.03],[.043,.05,.125],0x87705a,[.18,s*.13,0]);
      for(let j=0;j<7;j++){
        oval([s*(.068+.012*Math.sin(.46*j)),.194-.006*j,.035-j*.024],
          [.011,.025,.066],j%2?0x4d493f:0x736451,[.43,s*.22,0]);
      }
      for(let j=0;j<4;j++)oval([s*.02,.18+j*.003,-.139],[.031,.009,.062],
        j%2?0xe3dbcc:0x66544a,[.14,s*.21,0]);
    }
  });
  const neck=group(site,'Neck',[0,.175,.078]);
  part(neck,'ForagingHead',(oval,bone)=>{
    oval([0,.047,.017],[.047,.082,.045],0xcbb396,[.32,0,0]);
    oval([0,.109,.046],[.053,.05,.062],0xa99174);
    oval([0,.091,.058],[.046,.031,.053],0xf3e8ce);
    bone([0,.105,.094],[0,.092,.226],.011,.002,0x292724);
    for(const s of [-1,1]){
      oval([s*.046,.12,.055],[.008,.009,.04],0xf8eada,[.14,0,0]);
      oval([s*.048,.111,.06],[.009,.01,.01],0x1d1d19);
      oval([s*.056,.114,.062],[.002,.002,.002],0xfff9e3);
    }
  });
  return t=>{
    neck.rotation.x=.19+1.07*Math.pow(Math.max(0,Math.sin(t*2.1)),3);
    neck.rotation.y=.18*Math.sin(.89*t);
  };
}

export function createTidalHabitat(node){
  const builders={SiteClam:bivalve,SiteCrab:fiddler,SiteWorm:ragworm,Bird:shorebird};
  const motion=Object.entries(builders).map(([id,build])=>{
    const site=node(id);
    for(const mesh of site.children)mesh.visible=false;
    return build(site);
  });
  let last=-1;
  return t=>{
    // The educational field model shows four specimens at different scales.
    if(t-last<1/38)return;
    last=t;
    for(const animate of motion)animate(t);
  };
}
