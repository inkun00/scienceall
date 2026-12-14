import * as T from 'three';

// Anatomy uses a common local frame. Forward is +X, up is +Y.
// Bake the rigid detail of each joint into a single vertex-coloured mesh.
const {sin,cos,PI,max,min,abs}=Math, tau=PI*2;
const v=(...p)=>new T.Vector3(...p);
const black=0x171512,ivory=0xfff7da;
const sides=[-1,1];

function sculpt(name){
  const root=new T.Group(), batches=new Map(),motions=[];
  root.name='Living:'+name;
  const finish=new T.MeshStandardMaterial({vertexColors:true,roughness:.79,side:T.DoubleSide});
  // Fine pigment variation is anchored to the mesh, so it moves with the limb.
  const furred=['rabbit','goral','arctic','fennec','mole'].includes(name);
  finish.customProgramCacheKey=()=>furred?'coat-1':'skin-1';
  finish.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 hidePosition;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nhidePosition = position;');
    shader.fragmentShader='varying vec3 hidePosition;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
      vec3 coord = hidePosition * ${furred?'vec3(95.,440.,391.)':'vec3(185.)'};
      vec3 hash = fract(floor(coord) * vec3(.1031,.11369,.13787));
      hash += dot(hash,hash.yzx+19.19);
      float speck = fract((hash.x+hash.y)*hash.z)-.5;
      diffuseColor.rgb *= 1.+speck*${furred?'.39':'.14'};`);
  };
  const membrane=new T.MeshStandardMaterial({vertexColors:true,transparent:true,opacity:.39,
    depthWrite:false,side:T.DoubleSide,roughness:.24});
  function joint(parent,label,x=0,y=0,z=0){
    const pivot=new T.Group();pivot.position.set(x,y,z);pivot.name=label;parent.add(pivot);
    return pivot;
  }
  function piece(parent,geo,color,translucent=false){
    let bin=batches.get(parent);
    if(!bin)batches.set(parent,bin=[[],[]]);
    bin[translucent?1:0].push([geo,new T.Color(color)]);
  }
  function oval(parent,c,x,y,z,w,h,d,roll=0,yaw=0,pitch=0){
    const n=max(w,h,d)>.1?22:12;
    piece(parent,new T.SphereGeometry(1,n,n/2+1).scale(w,h,d)
      .rotateX(pitch).rotateZ(roll).rotateY(yaw).translate(x,y,z),c);
  }
  function branch(parent,c,a,b,r,s=r){
    const d=v(...b).sub(v(...a));
    const geo=new T.CylinderGeometry(s,r,d.length(),r>.025?12:6,1);
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(v(0,1,0),d.normalize()));
    piece(parent,geo.translate(...a.map((n,i)=>(n+b[i])/2)),c);
  }
  function vein(parent,c,points,r){
    piece(parent,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>v(...p))),points.length*3,r,5),c);
  }
  function patch(parent,c,pts,glass=false){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pts.flat(),3));
    const idx=[];
    for(let j=2;j<pts.length;j++)idx.push(0,j-1,j);
    g.setIndex(idx);g.computeVertexNormals();piece(parent,g,c,glass);
  }
  // Interpolated cross sections give neck, back and belly a continuous profile.
  function profile(parent,c,sections,belly,pattern){
    const g=new T.BufferGeometry(),positions=[],idx=[],colors=[];
    const path=new T.CatmullRomCurve3(sections.map(([x,y,h])=>v(x,y,h)));
    const widths=new T.CatmullRomCurve3(sections.map(([x,,h,d])=>v(x,d,h)));
    const steps=sections.length*4;
    for(let i=0;i<=steps;i++){
      const {x,y,z:h}=path.getPoint(i/steps),d=widths.getPoint(i/steps).y;
      for(let j=0;j<28;j++){
        const a=tau*j/28;
        positions.push(x,y+h*cos(a),d*sin(a));
        const pigment=new T.Color(c);
        if(belly)pigment.lerp(new T.Color(belly),T.MathUtils.smoothstep(-cos(a),.25,.88));
        pattern?.(pigment,x,y+h*cos(a),d*sin(a),a);
        colors.push(...pigment.multiplyScalar(.94+.055*sin(i*3+j*13)).toArray());
        if(i===steps)continue;
        const k=i*28+j,l=i*28+(j+1)%28;
        idx.push(k,l,k+28,l,l+28,k+28);
      }
    }
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setIndex(idx);g.computeVertexNormals();piece(parent,g,0xffffff);
  }
  function eye(parent,x,y,z,r,iris=0x613813,slit=false){
    const side=Math.sign(z);
    oval(parent,black,x,y,z,r*1.12,r,r*.75);
    oval(parent,iris,x,y,z+side*.43*r,r*.94,r*.89,r*.45);
    oval(parent,0x080b0e,x,y,z+side*.78*r,r*.76,r*(slit?.28:.76),r*.27);
    oval(parent,0xffffff,x+r*.23,y+r*.29,z+side*r,r*.17,r*.17,r*.09);
  }
  function fur(parent,c,x,y,z,w,h,d,count,length){
    for(let j=0;j<count;j++){
      const a=2.39996*j,b=1-2*(j+.5)/count,s=Math.sqrt(1-b*b);
      const p=[x+w*s*cos(a),y+h*b,z+d*s*sin(a)];
      branch(parent,c[j%c.length],p,[p[0]-length,p[1]+length*(b-.4),p[2]+length*.45*sin(a)],length*.103,.0001);
    }
  }
  function build(){
    for(const [parent,parts] of batches)parts.forEach((pieces,layer)=>{
      if(!pieces.length)return;
      const vertices=[],normals=[],colors=[],indices=[];
      for(const [geo,c] of pieces){
        const index=geo.index,base=vertices.length/3;
        const {position,normal,color}=geo.attributes;
        for(let i=0;i<(index?.count??position.count);i++)indices.push(base+(index?index.getX(i):i));
        for(let i=0;i<position.count;i++){
          vertices.push(position.getX(i),position.getY(i),position.getZ(i));
          normals.push(normal.getX(i),normal.getY(i),normal.getZ(i));
          if(color)colors.push(color.getX(i),color.getY(i),color.getZ(i));
          else colors.push(c.r,c.g,c.b);
        }
        geo.dispose();
      }
      const g=new T.BufferGeometry();
      for(const [k,a] of Object.entries({position:vertices,normal:normals,color:colors}))
        g.setAttribute(k,new T.Float32BufferAttribute(a,3));
      g.setIndex(indices);
      const mesh=new T.Mesh(g,layer?membrane:finish);
      mesh.castShadow=!layer;mesh.receiveShadow=true;
      mesh.name=parent.name+' surface';parent.add(mesh);
    });
    batches.clear();
    return {root,animate(t,effort=0){for(const fn of motions)fn(t,effort);}};
  }
  return {root,joint,oval,branch,vein,patch,profile,eye,fur,motion:fn=>motions.push(fn),build};
}

function rabbit(k){
  const {root:r,profile,oval,branch,eye,joint,motion,fur,vein}=k;
  const brown=0x967455,cream=0xe3c9a3;
  const body=joint(r,'Ribcage');
  profile(body,brown,[[-.52,.32,.012,.01],[-.39,.33,.242,.23],[-.21,.35,.277,.265],
    [.02,.35,.239,.211],[.21,.376,.224,.177],[.31,.48,.145,.148],[.37,.56,.04,.041]],cream);
  fur(body,[0x9f8463,0x68503c,0xb59978],-.201,.355,0,.313,.271,.265,680,.023);
  oval(r,cream,-.528,.281,0,.111,.096,.093,-.67);
  const head=joint(body,'Head',.256,.533,0);
  profile(head,brown,[[-.097,.049,.012,.013],[.013,.078,.162,.153],[.127,.059,.17,.145],
    [.216,.004,.114,.118],[.314,-.041,.058,.068],[.329,-.051,.016,.024]],cream);
  const nose=joint(head,'Nose',.311,-.041,0);
  oval(nose,0x603d34,.015,.006,0,.024,.017,.031);
  for(const s of sides){
    const ear=joint(head,'Pinna '+s,.005,.185,s*.073);
    oval(ear,0x765846,0,.173,0,.070,.219,.035);
    oval(ear,0xc9867c,.021,.183,.017*s,.052,.176,.019,0,-s*.36);
    oval(ear,0x49342a,0,.356,0,.043,.041,.021);
    eye(head,.134,.082,s*.139,.032);
    vein(head,cream,[[.092,.111,s*.137],[.132,.126,s*.136],[.177,.108,s*.125]],.008);
    oval(head,cream,.245,-.066,.059*s,.078,.057,.065);
    for(let i=0;i<7;i++){
      const a=i*.016;
      vein(nose,0xe7dac3,[[-.041,-a*.35,.063*s],[-.001,.019-a*.66,.155*s],
        [.046+.06*sin(i),.061-a*1.65,(.196+.052*cos(i))*s]],.0014);
    }
    const haunch=joint(r,'Hock '+s,-.287,.326,.164*s);
    oval(haunch,brown,.065,-.082,0,.186,.238,.121,-.58);
    oval(haunch,0xad896a,-.019,-.226,.01*s,.125,.071,.075,.42);
    const foot=joint(haunch,'Hind paw '+s,-.102,-.284,.04*s);
    oval(foot,0xae9275,.155,0,0,.19,.045,.068,.015);
    const arm=joint(r,'Forelimb '+s,.196,.344,.115*s);
    oval(arm,brown,.018,-.09,0,.064,.157,.06,.15);
    branch(arm,0xbc9770,[.025,-.16,0],[.056,-.299,0],.048,.037);
    oval(arm,cream,.102,-.301,0,.079,.04,.049);
    for(let j=0;j<4;j++){
      oval(foot,cream,.324,.002,(j-1.5)*.028,.042,.029,.017);
      oval(arm,cream,.163,-.312,(j-1.5)*.021,.029,.024,.014);
    }
    motion((t,jump)=>{
      ear.rotation.set(s*(.22+.136*sin(t*2.3+s))+.04*cos(t*4),s*.45,.39+.14*sin(t*1.7+s)-.11*jump);
      arm.rotation.z=.52*jump;haunch.rotation.z=-.72*jump;foot.rotation.z=-.25*jump;
    });
  }
  motion(t=>{
    head.rotation.z=.036*cos(t*1.81)-.16*max(0,sin(t*.92))**3;
    head.rotation.y=.16*sin(t*1.08);
    nose.position.y=-.041+.005*sin(t*23);
    body.scale.y=1+.013*sin(t*5.5);
  });
}

function mole(k) {
  const {root:r,profile,joint,oval,branch,vein,eye,motion,fur,patch}=k;
  profile(r,0x372d29,[[-.48,.18,.021,.024],[-.41,.21,.115,.13],[-.22,.23,.191,.205],
    [.051,.23,.198,.214],[.208,.194,.166,.159],[.25,.18,.103,.122]],0x65564a);
  fur(r,[0x312825,0x463934,0x685346],-.079,.229,0,.366,.189,.204,740,.032);
  const head=joint(r,'Snout',.18,.205,0);
  profile(head,0x382f2e,[[-.103,0,.03,.05],[-.015,.024,.153,.169],
    [.142,.014,.119,.135],[.241,-.014,.065,.089],[.305,-.025,.035,.063]],0x805f51);
  oval(head,0xc38c79,.309,-.023,0,.043,.041,.063);
  vein(r,0x644e4a,[[-.41,.17,0],[-.53,.129,0],[-.61,.091,.04],[-.671,.11,.091]],.018);
  for(const s of sides) {
    eye(head,.134,.051,.123*s,.011);
    oval(head,0x724439,.34,-.011,.025*s,.009,.012,.011);
    for(let i=0;i<5;i++) vein(head,0xe9d4b5,[[.243,.003-i*.009,s*.063],
      [.264-.012*i,-.016,s*.105],[.285-.025*i,-.051+i*.018,s*.177]],.0017);
    const paw=joint(r,'Digging paw '+s,.124,.204,.118*s);
    branch(paw,0x594039,[0,0,0],[-.07,-.046,.094*s],.069,.078);
    branch(paw,0xad7360,[-.07,-.046,.094*s],[.076,-.075,.114*s],.067,.055);
    oval(paw,0xc18472,.101,-.075,.133*s,.098,.102,.031);
    for(let j=-2;j<=2;j++) {
      const tip=[.241-.016*j*j,-.093+.053*j,.162*s];
      branch(paw,0xc28f79,[.122,-.071+.026*j,.137*s],tip,.025,.014);
      const bend=[tip[0]+.041,tip[1]-.005,.156*s];
      branch(paw,0xd6bea3,tip,bend,.015,.011);
      branch(paw,0xf7e6c2,bend,[bend[0]+.027,bend[1]-.023,.149*s],.011,.001);
      if(j<2)patch(paw,0xb57d6f,[[.105,-.059,.147*s],tip,[.208,-.04+.053*j,.159*s]]);
    }
    const rear=joint(r,'Hind paw '+s,-.269,.134,.135*s);
    oval(rear,0x604942,0,-.018,0,.095,.096,.067);
    branch(rear,0x875645,[.008,0,0],[-.052,-.115,.021*s],.041,.017);
    for(let j=-2;j<=2;j++)branch(rear,0xc48b71,[-.05,-.113,.021*s],[.036-.007*j*j,-.118,(.019+.013*j)*s],.008,.004);
    motion((t,power)=>{
      const phase=(t*2.5)%1;
      const sweep=phase<.38?-1+phase/.38*1.55:.55-(phase-.38)/.62*1.55;
      paw.rotation.y=s*(power ? -.69+sweep*1.04 : -.29+.017*sin(3*t));
      paw.rotation.z=power?sweep*.18:0;
      rear.rotation.z=power ? .086*sin(5*Math.PI*t+s):0;
    });
  }
  motion((t,power)=>{
    head.rotation.y=(power ? .16:.06)*sin(8.5*t);
    head.rotation.z=-.04+.048*cos(6*t);
  });
}

function mammal(k,kind){
  const {root:r,profile,oval,branch,eye,joint,motion,fur,vein}=k;
  const goat=kind==='goral',fox=kind==='fennec',snow=kind==='arctic';
  const c=goat?0x675b50:fox?0xd9ac76:0xe6e7e6;
  const down=goat?0xb39e82:0xfff6df;
  const y=goat?.64:.45;
  profile(r,c,[[-.55,y,.024,.02],[-.44,y,.221,.156],[-.21,y,.246,.191],
    [.15,y,.237,.192],[.33,y,.257,.184],[.428,y+.155,.158,.13],[.49,y+.258,.131,.116]],down);
  fur(r,[c,goat?0x40392f:down,c],-.025,y,0,.497,.253,.187,790,snow?.058:.03);
  const head=joint(r,'Neck',.435,y+.208,0);
  profile(head,c,[[-.11,.046,.01,.01],[.012,.084,.171,.138],[.135,.065,.148,.114],
    [.22,.012,.078,.084],[.33,-.013,.052,.052]],down);
  oval(head,black,.327,-.012,0,.045,.037,.052);
  const tail=joint(r,'Tail',-.45,y+.084,0);
  if(goat){
    oval(tail,0x2d2723,-.068,-.14,0,.049,.207,.065,-.36);
    oval(r,0xdec9ad,.477,y+.142,0,.097,.107,.107);
    vein(r,0x342e28,[[-.48,y+.17,0],[-.244,y+.248,0],[.29,y+.26,0],[.42,y+.347,0]],.031);
  }else{
    oval(tail,c,-.327,-.13,.007,.39,snow?.166:.115,.129,.33);
    oval(tail,fox?0x33201c:0xffffff,-.657,-.24,0,.126,.077,.07,.28);
  }
  for(const s of sides){
    const ear=joint(head,'Ear '+s,0,.147,.072*s);
    const size=fox?.335:snow?.115:.154;
    if(!goat){
      k.patch(ear,0xd49e87,[[size*.254,0,-size*.32],[size*.254,0,size*.32],[0,size,0]]);
      oval(ear,c,0,size*.33,0,size*.214,size*.51,size*.32);
      k.branch(ear,c,[0,size*.44,0],[0,size*1.16,0],size*.207,.009);
    }else oval(ear,c,0,size*.46,0,size*.29,size*.6,size*.29);
    oval(ear,0xd99e89,size*.126,size*.47,size*.144*s,size*.174,size*.46,size*.172);
    eye(head,.137,.076,.113*s,.025,0x926536,goat);
    if(goat)for(let j=0;j<14;j++){
      const a=j/14;
      const p=u=>[.039-.18*u*u,.189+.262*u,.065*s+.035*s*u];
      branch(head,j%2?0x352f28:0x211f1c,p(a),p(a+1/14),.037*(1-a),.034*(1-a));
    }
    for(const i of sides){
      const x=.326*i,z=.128*s;
      const h=y*.53;
      oval(r,c,x,y*.83,z,i===-1 ? .112:.087,y*.363,.081,i*.197);
      branch(r,c,[x,h+.071,z],[x+.056*i,.164,z],.058,.032);
      branch(r,goat?0x443a30:c,[x+.056*i,.164,z],[x+.047*i,.059,z],.033,.028);
      if(goat) {
        for(const toe of sides){
          const dz=toe*.035;
          oval(r,0x1f1d1c,x+.047*i+.026,.044,z+dz,.079,.047,.027,-.21,-.16*toe);
          branch(r,0x6a5541,[x+.047*i+.004,.063,z+dz],[x+.047*i+.08,.047,z+dz*1.18],.009,.004);
        }
      } else {
        const px=x+.047*i;
        oval(r,down,px+.021,.056,z,.077,.05,.058);
        for(let j=-1.5;j<=1.5;j++){
          const toe=px+.077-.006*j*j;
          oval(r,down,toe,.029,z+j*.028,.034,.026,.016);
          branch(r,0x594a3d,[toe+.023,.03,z+j*.028],[toe+.037,.018,z+j*.028],.007,.002);
        }
      }
    }
    motion(t=>ear.rotation.x=s*((goat?.91:.34)+.094*sin(t*2+s)));
  }
  motion(t=>{
    head.rotation.y=.31*sin(t*.96);
    head.rotation.z=-.08-.26*max(0,sin(t*.74))**3;
    tail.rotation.y=.13*cos(t*2);
  });
}

function frog(k,spotted=false){
  const {root:r,joint,oval,vein,branch,eye,patch,profile,motion}=k;
  const green=spotted?0x668743:0x629343,light=spotted?0xefe9cd:0xe2da92,spot=spotted?0x243621:0x34562f;
  profile(r,green,[[-.43,.19,.016,.027],[-.27,.206,.154,.219],[-.08,.238,.199,.239],
    [.16,.278,.168,.245],[.315,.279,.132,.213],[.464,.233,.046,.091],[.48,.225,.011,.024]],light,spotted?(pigment,x,y,z,angle)=>{
      if(cos(angle)<.3)return;
      if(abs(z)<.016)pigment.setHex(0xe1d67f);
      else if(abs(z)>.086&&sin(x*57+z*21)+cos(41*z-x*6)>.57)pigment.setHex(0x203822);
    }:null);
  const throat=joint(r,'Buccal floor',.291,.164,0);
  oval(throat,light,0,0,0,.145,.069,.16);
  motion(t=>throat.scale.y=1+.18*sin(7.4*t)+.066*sin(t*14.8));
  for(const s of sides){
    oval(r,green,.241,.39,.153*s,.104,.109,.105);
    eye(r,.275,.411,.222*s,.063,0xc79638,true);
    oval(r,0x77643f,.108,.301,.244*s,.05,.051,.013);
    vein(r,spot,[[.46,.229,.074*s],[.349,.22,.187*s],[.161,.207,.229*s]],.006);
    vein(r,0xb6c56c,[[.195,.413,.137*s],[.005,.407,.133*s],[-.16,.383,.123*s],[-.358,.30,.086*s]],.017);
    for(let i=0;i<9;i++){
      const a=i*.046;
      oval(r,spot,.103-a,.42-.104*(a/.42)**2,(.02+.062*(i%2))*s,.02+.015*(i%3),.012,.017);
    }
    const hind=joint(r,'Folded leg '+s,-.284,.201,.195*s);
    oval(hind,green,.119,-.028,.05*s,.226,.103,.108,-.39,-s*.13);
    oval(hind,0x64803f,.105,-.086,.153*s,.221,.063,.059,.14);
    branch(hind,green,[-.091,-.114,.16*s],[.144,-.169,.215*s],.041,.023);
    const front=joint(r,'Foreleg '+s,.147,.235,.16*s);
    branch(front,green,[0,0,0],[-.076,-.091,.143*s],.05,.043);
    branch(front,green,[-.076,-.091,.143*s],[.087,-.199,.178*s],.043,.027);
    for(let i=0;i<5;i++){
      const p=j=>[.224+.032*cos(j-2),-.192,(.135+j*.051)*s];
      branch(hind,green,[.144,-.169,.215*s],p(i),.012,.007);
      if(i<4){
        patch(hind,0x9ab451,[[.144,-.169,.215*s],p(i),p(i+1)]);
        const q=[.191+.016*cos(i-1.5),-.221,(.117+.048*i)*s];
        branch(front,green,[.087,-.199,.178*s],q,.011,.006);
        oval(front,0x88a95c,...q,.011,.007,.01);
      }
    }
    motion((t,hop)=>{hind.rotation.z=-1.84*hop;front.rotation.z=.65*hop;});
  }
}

function duck(k){
  const {root:r,profile,joint,oval,branch,vein,patch,eye,motion}=k;
  // Waterline crosses the lower breast. Feet stroke below that plane.
  profile(r,0xb9b0a0,[[-.74,.253,.004,.011],[-.51,.143,.087,.156],[-.33,.089,.175,.207],
    [-.097,.073,.221,.25],[.136,.097,.242,.231],[.308,.144,.216,.182],[.404,.212,.102,.115]],0xdedace);
  oval(r,0x713b28,.261,.175,0,.182,.22,.203,-.3);
  const head=joint(r,'Mallard head',.29,.265,0);
  profile(head,0x114d39,[[-.108,.139,.009,.007],[-.072,.192,.15,.103],[.018,.192,.185,.137],[.112,.229,.121,.108],[.174,.202,.051,.073]]);
  oval(head,ivory,.004,.065,0,.142,.041,.148,.12);
  oval(head,0x164334,.002,.137,0,.132,.069,.14);
  oval(head,0xc98c21,.226,.145,0,.138,.026,.087,-.134);
  oval(head,0xf0bd35,.224,.166,0,.14,.043,.083,-.136);
  oval(head,black,.358,.141,0,.018,.012,.019);
  for(const s of sides){
    eye(head,.082,.239,s*.123,.019);
    oval(head,0x392715,.214,.197,s*.044,.023,.006,.009);
    oval(r,0x443d35,-.255,.168,s*.154,.374,.103,.089,.03);
    for(let i=0;i<17;i++){
      oval(r,i<6?0x3e3531:i<8?0x3345a7:i===8?ivory:i%2?0x968777:0xad9b8a,
        -.474+i*.027,.146+.004*i,s*(.159+.076*sin(i*.159)),.135,.036,.028,-.305);
    }
    const foot=joint(r,'Webbed foot '+s,-.152,-.062,s*.099);
    const hub=[-.056,-.152,.016*s];
    branch(foot,0xe99724,[0,0,0],hub,.021,.016);
    const web=joint(foot,'Toe fan '+s,...hub);
    const toe=i=>[.198-.031*abs(i),-.032,(i*.101+.009)*s];
    for(let i=-1;i<=1;i++){
      if(i<1)patch(web,0xde7317,[[0,0,0],toe(i),[.155,-.027,((i+.5)*.101+.009)*s],toe(i+1)]);
      branch(web,0xffb338,[0,0,0],toe(i),.012,.005);
    }
    // Spread the web during the backward power stroke. A pitched,
    // narrower web presents less area on its way back to the breast.
    motion((t,effort)=>{
      const a=4.8*t+effort;
      const push=(1+s*cos(a))*.5;
      foot.rotation.z=-.15-s*.66*sin(a);
      foot.rotation.y=.22*s;
      web.rotation.z=-.28-push*.96;
      web.scale.z=.44+.66*push;
    });
  }
  vein(r,0x192421,[[-.535,.214,0],[-.597,.25,0],[-.545,.293,0],[-.531,.266,0]],.014);
  motion(t=>{head.rotation.y=.29*sin(t*1.29);head.rotation.z=-.09+.07*sin(t*2.17);});
}

function fish(k){
  const {root:r,profile,joint,oval,branch,patch,eye,motion}=k;
  profile(r,0x517778,[[-.45,0,.021,.013],[-.37,0,.062,.034],[-.139,.009,.131,.084],[.079,.016,.161,.099],
    [.315,.008,.108,.083],[.454,.013,.014,.019]],0xe8dba3);
  patch(r,0x425249,[[.118,.146,0],[-.044,.252,0],[-.263,.148,0],[-.24,.11,0]]);
  const tail=joint(r,'Caudal fin',-.369,0,0);
  for(const s of sides){
    patch(tail,0x8f6540,[[.035,.058*s,0],[-.211,.177*s,0],[-.16,.036*s,0],[-.142,0,0],[.035,0,0]]);
    for(let i=0;i<7;i++)branch(tail,0x60462d,[0,i*.007*s,0],[-.14-i*.011,.028*i*s,0],.003);
    eye(r,.302,.042,.077*s,.032,0xe4b44b);
    const fin=joint(r,'Pectoral fin '+s,.133,-.014,.088*s);
    patch(fin,0x917443,[[0,0,0],[-.091,-.102,.087*s],[-.14,-.046,.077*s]]);
    for(let i=0;i<12;i++)for(let j=-2;j<=2;j++){
      const x=.159-.033*i;
      oval(r,j>0?0x547578:0xafb388,x,j*.036+.01,s*(.098-(x-.07)**2*.245-j*j*.004),
        .026,.017,.006,-.11);
    }
    motion(t=>fin.rotation.y=.35*s*sin(t*6.8));
  }
  motion((t,effort)=>{tail.rotation.y=.56*sin(t*8.6+effort);r.rotation.y=.095*sin(t*8.6-1.37);});
}

function crab(k){
  const {root:r,joint,oval,branch,eye,motion}=k;
  const shell=0x844027,leg=0xa65330;
  oval(r,shell,0,.195,0,.246,.118,.328);
  oval(r,0xc4814d,.005,.141,0,.217,.066,.264);
  for(let i=0;i<62;i++){
    const a=2.4*i,d=Math.sqrt(i/65);
    oval(r,i%2?0xb96e49:0x572f21,.233*d*cos(a),.199+.116*Math.sqrt(1-d*d),.319*d*sin(a),.017,.008,.011);
  }
  for(const s of sides){
    branch(r,leg,[.173,.214,.164*s],[.218,.287,.185*s],.032,.023);
    eye(r,.219,.285,.183*s,.029);
    for(let j=0;j<4;j++){
      const x=.112-j*.092;
      const foot=joint(r,'Walking leg '+s+' '+j,x,.174,s*.197);
      const knee=[x*.69,.112,s*.228],ankle=[x*1.19,-.035,s*.356];
      branch(foot,leg,[0,0,0],knee,.044,.03);
      branch(foot,0x8f4326,knee,ankle,.036,.015);
      branch(foot,0xd1a36c,ankle,[x*1.22,-.174,.427*s],.017,.003);
      motion(t=>{
        const step=sin(t*6+s+j*PI)*max(0,sin(t*1.17));
        foot.rotation.x=s*(-.15*max(0,step));foot.rotation.y=.16*step;
      });
    }
    const claw=joint(r,'Chela '+s,.123,.15,.226*s);
    branch(claw,leg,[0,0,0],[.122,-.014,.174*s],.045,.046);
    oval(claw,0xb34c27,.206,.011,.142*s,.138,.093,.083,.04,.52*s);
    branch(claw,0xf1c29a,[.26,-.025,.107*s],[.391,-.021,.062*s],.046,.006);
    const digit=joint(claw,'Dactyl '+s,.251,.046,.119*s);
    branch(digit,0xe4af84,[0,0,0],[.077,.015,-.017*s],.033,.025);
    branch(digit,0x724127,[.077,.015,-.017*s],[.14,-.036,-.054*s],.026,.004);
    motion(t=>{digit.rotation.z=.16+.32*sin(2.66*t+s);claw.rotation.y=.1*sin(3*t+s);});
  }
}

function snail(k,aquatic=false){
  const {root:r,joint,oval,vein,branch,motion}=k;
  profileFoot();
  function profileFoot(){
    k.profile(r,0x856c50,[[-.57,.026,.004,.005],[-.29,.079,.076,.125],[.083,.091,.086,.144],[.343,.094,.089,.105],[.488,.078,.031,.052]],0xc9b592);
  }
  oval(r,0xa86731,-.091,.335,0,.348,.334,.291);
  for(const s of sides){
    const spiral=[];
    for(let i=0;i<114;i++){
      const a=i*.151,d=.014+i*.00285;
      spiral.push([-.091+cos(a)*d,.335+sin(a)*d,.293*s*Math.sqrt(max(.01,1-(d/.337)**2))]);
    }
    vein(r,0x512e14,spiral,.02);
    vein(r,0xe3b77e,spiral.map(([x,y,z])=>[x,y+.014,z*1.008]),.007);
    for(let i=0;i<35;i++){
      const a=i*.18;
      const p=d=>[-.091+cos(a)*.346*d,.335+sin(a)*.333*d,.294*s*Math.sqrt(1-d*d)];
      vein(r,0xc3844e,[p(.62),p(.82),p(.94),p(.995)],.003);
    }
    // Ramshorn pond snails have one pair of feelers and eyes at their bases.
    if(aquatic){
      const feeler=joint(r,'Tentacle '+s,.399,.168,.045*s);
      vein(feeler,0x775d42,[[0,0,0],[.099,.105,.078*s],[.258,.137,.147*s]],.011);
      oval(r,black,.398,.188,.082*s,.018,.018,.018);
      motion(t=>{feeler.rotation.z=.23*sin(t*2.54+s);feeler.rotation.y=.21*cos(t*2.1+s);});
      continue;
    }
    for(let j=0;j<2;j++){
      const stalk=joint(r,'Tentacle '+s+' '+j,.396,.175,.037*s);
      const tip=j?[.12,.198,.118*s]:[.112,.014,.095*s];
      branch(stalk,0x755c42,[0,0,0],tip,.018,.009);
      oval(stalk,j?black:0x80674b,...tip,.016,.017,.016);
      motion(t=>{stalk.rotation.z=.17*sin(t*2.54+s+j);stalk.rotation.y=.14*cos(t*2.1+j);});
    }
  }
  oval(r,0x947c5b,.353,.148,0,.109,.081,.089,.72);
  for(let i=0;i<10;i++){
    const edge=joint(r,'Foot wave '+i,-.399+.079*i,.023,0);
    oval(edge,0xbd9968,0,0,0,.068,.019,.12);
    motion(t=>edge.position.y=.023+.006*sin(i*.75+t*5.72));
  }
}

function insect(k,name){
  const {root:r,profile,joint,branch,oval,eye,patch,vein,motion}=k;
  const dragon=name==='dragonfly',moth=name==='moth',hopper=name==='hopper';
  const c=dragon?0x1a714d:hopper?0x677931:moth?0x846045:0x42422b;
  const x=dragon?.72:.427;
  profile(r,c,[[-x,0,.009,.009],[-x*.78,0,.032,.033],[-.14,.012,.043,.044],
    [-.029,.018,.076,.079],[.102,.031,.076,.069],[.15,.032,.03,.033]],0xb9ad60);
  for(let i=0;i<9;i++){
    const d=.125+(x-.147)*i/9;
    oval(r,dragon?0x272f22:0x7e7a43,-d,.01,0,.008,.045-.0014*i,.045-.0014*i);
  }
  oval(r,c,.155,.04,0,.077,.074,.087);
  for(const s of sides){
    eye(r,.189,.055,.068*s,dragon?.062:.031,dragon?0x35857a:0x302316);
    const end=dragon?[.248,.099,.041*s]:[.42,.204,.157*s];
    const feeler=joint(r,'Antenna '+s,.192,.069,.03*s);
    const tip=[end[0]-.192,end[1]-.069,end[2]-.03*s];
    vein(feeler,black,[[0,0,0],[.07,.07,.037*s],tip],.004);
    motion(t=>{
      feeler.rotation.y=.13*sin(3.67*t+s);
      feeler.rotation.z=.12*sin(2.92*t+s);
    });
    if(!dragon&&!hopper)oval(feeler,0x302727,...tip,.024,.008,.008,.36);
    for(let i=0;i<3;i++){
      const z=s*(.12+.014*i),a=.102-.084*i;
      const leg=joint(r,'Leg '+i+' '+s,a,0,.041*s);
      const rear=hopper&&i===2;
      const knee=rear?[-.268,.164,z]:[.082-i*.078,-.04,z*.48];
      const toe=rear?[-.094,-.141,z]:[.148-i*.127,-.141,z];
      branch(leg,c,[0,0,0],knee,rear?.044:.009,rear?.022:.007);
      branch(leg,black,knee,toe,rear?.014:.006,.004);
      branch(leg,black,toe,[toe[0]+.035,-.147,z],.005);
      if(rear)motion((t,jump)=>leg.rotation.z=1.3*jump);
    }
    if(hopper){
      oval(r,0x819040,-.135,.033,s*.039,.226,.045,.014,.166);
      continue;
    }
    for(let j=0;j<2;j++){
      const wing=joint(r,(j?'Hindwing ':'Forewing ')+s,.066-j*.103,.059,.04*s);
      const p=(a,b,h=0)=>[a,h,b*s];
      if(dragon){
        const shift=j?-.23:.107;
        const pt=(w,f,h)=>p(w+f*shift,f*.74,h);
        const rim=[p(0,0),pt(.068,.39),pt(.055,.82),pt(.012,1),pt(-.044,.95),
          pt(-.089,.61),pt(j?-.124:-.066,.24),pt(-.051,.061)];
        patch(wing,0xc7eeec,rim,true);
        vein(wing,0x354740,[...rim,p(0,0)],.0034);
        for(let i=0;i<18;i++){
          const f=.1+i*.046;
          branch(wing,0x436358,pt(.045,f),pt(j?-.078:-.058,f+.023),.0013);
        }
        branch(wing,0x613d25,pt(.044,.74),pt(.047,.84),.009);
      }else{
        const base=moth?0x9f8156:j?0xe5e3ad:0xfffdec;
        const rim=j?[[0,0],[.087,.4],[.009,.548],[-.114,.59],[-.227,.556],[-.36,.447],[-.383,.31],[-.305,.165],[-.106,.012]]
          :[[0,0],[.251,.34],[.367,.614],[.365,.69],[.281,.738],[.137,.701],[-.115,.596],[-.139,.298]];
        patch(wing,base,rim.map(([a,b])=>p(a,b)));
        for(let l=2;l<rim.length;l++){
          const [a,b]=rim[l];vein(wing,moth?0x664829:0xc6c596,[p(0,0,.003),p(a*.27,b*.46,.003),p(a,b,.003)],.0024);
        }
        if(!j){
          patch(wing,0x343633,[[.367,.614],[.365,.69],[.281,.738],[.137,.701],[.224,.658],[.289,.596],[.314,.495]].map(([a,b])=>p(a,b,.005)));
          for(let i=0;i<2;i++)oval(wing,0x353732,.169-.174*i,.002,s*(.482-.047*i),.044,.011,.052);
        }else oval(wing,0x343633,-.087,.001,.495*s,.036,.01,.033);
      }
      motion(t=>{
        const a=dragon?.225*sin(57*t+j*1.52):.48+.68*sin(t*(moth?23:15)+.081*j);
        wing.rotation.x=-s*(a+(j?.021:0));
      });
    }
  }
}

function larva(k){
  const {root:r,joint,branch,oval,motion}=k;
  for(let i=0;i<13;i++){
    const seg=joint(r,'Segment '+i,.451-i*.075,.104,0);
    const head=i===0;
    const h=head?.078:.083+.009*sin(PI*i/13)-.018*(i>10);
    oval(seg,head?0x699329:0x83ad37,0,0,0,.072,h,h*.98);
    if(!head)oval(seg,0xe0db62,0,h-.004,0,.057,.01,.01);
    for(const s of sides){
      if(head){
        for(let j=0;j<6;j++)oval(seg,black,.031*cos(j*.71),.031*sin(j*.71),.069*s,.004,.004,.004);
        branch(seg,0x533916,[.05,-.043,s*.02],[.056,-.078,.004*s],.011,.004);
      }else{
        oval(seg,0xbfd251,0,-.016,(h-.002)*s,.042,.006,.006);
        oval(seg,0x756e36,0,.006,h*s,.006,.004,.004);
        for(let j=0;j<6;j++){
          const a=j*.49;
          branch(seg,0xccdb7a,[0,h*cos(a),h*s*sin(a)],[.003,(h+.012)*cos(a),(h+.012)*s*sin(a)],.001,.0005);
        }
        if(i<=3)branch(seg,0x4e651c,[0,-.045,.048*s],[.026,-.104,.052*s],.014,.006);
        if(i>=6&&i<=9||i===12)oval(seg,0x72962f,0,-.076,.046*s,.026,.029,.021);
      }
    }
    motion(t=>{
      const wave=sin(t*4.35+i*.57);
      seg.position.x=.451-i*.075+.016*wave;
      seg.position.y=.105+.022*max(0,wave)+(head?.014*sin(t*3):0);
      seg.rotation.z=head?.21*sin(t*3):0;
    });
  }
}

export function wildlife(kind){
  const k=sculpt(kind);
  switch(kind){
    case 'rabbit':rabbit(k);break;
    case 'mole':mole(k);break;
    case 'fennec':case 'arctic':case 'goral':mammal(k,kind);break;
    case 'pondFrog':frog(k,true);break;
    case 'ramshorn':snail(k,true);break;
    case 'frog':frog(k);break;
    case 'snail':snail(k);break;
    case 'fish':fish(k);break;
    case 'duck':duck(k);break;
    case 'crab':crab(k);break;
    case 'larva':larva(k);break;
    case 'moth':case 'dragonfly':case 'butterfly':case 'hopper':insect(k,kind);break;
    default:throw new Error('Unknown species '+kind);
  }
  const rig=k.build();
  rig.animate(0);
  return rig;
}

// Fit a detailed body to the existing specimen's local space. Keep the named
// parent, sensors and physics bodies, so saved measurements use the same frame.
export function dress(node,kind,yaw=0,floorY){
  if(!node)return ()=>{};
  node.updateWorldMatrix(true,true);
  const inverse=node.matrixWorld.clone().invert(),bounds=new T.Box3();
  node.traverse(child=>{
    if(!child.isMesh)return;
    child.geometry.computeBoundingBox();
    bounds.union(child.geometry.boundingBox.clone().applyMatrix4(
      new T.Matrix4().multiplyMatrices(inverse,child.matrixWorld)));
    child.raycast=()=>{};
    if(child===node){
      child.material.visible=false;
    }else child.visible=false;
  });
  const rig=wildlife(kind);
  const frame=new T.Group();
  frame.rotation.y=yaw;
  frame.add(rig.root);
  const b=new T.Box3().setFromObject(frame);
  const span=box=>Math.max(...box.getSize(v()).toArray());
  const scale=span(bounds)/span(b);
  frame.scale.setScalar(scale);
  frame.position.copy(bounds.getCenter(v())).addScaledVector(b.getCenter(v()),-scale);
  frame.position.y=kind==='duck'?0:(floorY??bounds.min.y)-b.min.y*scale;
  node.add(frame);
  return (time,effort)=>rig.animate(time,effort);
}
