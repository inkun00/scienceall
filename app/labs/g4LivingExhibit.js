import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {sceneFrame,chronicles} from '../physics/g4Term1BUnit3d.js';

// Physical exhibition models on a common recording dial. Each recording
// has its own normalized time base. Only the playhead can run backwards.
export function livingScenes(model,n,quest,textures,kit){
  if(!chronicles[quest])return;
  const {box,egg,ring,cyl,part,group,pipe,glass,dial,ink,brass,teal,white,steel,tau}=kit;
  const fns=[];
  let swim;
  function paint(surface,width,height,x,y,z,callback,rotation=0){
    const output=document.createElement('canvas');
    output.width=490;output.height=Math.round(490*height/width);
    const ctx=output.getContext('2d'),map=new T.CanvasTexture(output);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;textures.push(map);
    const m=part(surface,new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map}),x,y,z);
    m.rotation.x=rotation;
    function draw(state){
      ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
      callback(ctx,output.width,output.height,state);
      ctx.restore();map.needsUpdate=true;
    }
    return draw;
  }
  function stamp(base,text,width,x,y,z,rotation=0,bg='#15505b'){
    paint(base,width,width*.36,x,y,z,(ctx,w,h)=>{
      ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#fff7de';ctx.font='bold 108px "Malgun Gothic"';
      ctx.fillText(text,w/2,h/2+7,w*.91);
    },rotation)();
  }
  function display(base,type){
    const plot=paint(base,.485,.214,0,.16,-.144,(ctx,w,h,v)=>{
      const dough=type==='Bread',filter=type==='Filter';
      ctx.fillStyle='#0b303d';ctx.fillRect(0,0,w,h);
      ctx.font='bold 43px "Malgun Gothic"';ctx.fillStyle='#f8f7ee';
      ctx.fillText(dough?'반죽 '+Math.round(v.volume)+' mL':filter?'유기물 '+Math.round(v.remaining)+'%':'물감 '+v.marks+'점',w/2,37);
      const sample=t=>{
        const {gas,remaining,marks}=sceneFrame(t);
        return h-18-(dough?gas/90:filter?remaining/100:marks/20)*(h-92);
      };
      for(let i=0;i<=4;i++){
        ctx.fillStyle='#245361';ctx.fillRect(30,h-18-i*(h-92)/4,w-60,2);
      }
      function graph(t,col){
        ctx.beginPath();ctx.lineWidth=7;ctx.lineCap='round';ctx.strokeStyle=col;
        for(let i=0;i<=100;i++)ctx.lineTo(30+(w-60)*i*t/100,sample(i*t/100));
        ctx.stroke();
      }
      graph(1,'#51747a');graph(v.t,'#69ecd1');
      ctx.fillStyle='#ffcf58';ctx.beginPath();
      ctx.arc(30+(w-60)*v.t,sample(v.t),11,0,tau);ctx.fill();
    });
    fns.push(plot);
  }
  function dots(base,color,list){
    const parts=list.map(([x,y,z,r,h=r,d=r,a=0])=>new T.SphereGeometry(1,8,6).scale(r,h,d).rotateY(a).translate(x,y,z));
    const merged=mergeGeometries(parts);
    parts.forEach(g=>g.dispose());
    return part(base,merged,color,0,0,0);
  }
  const sequence=(num,fn)=>Array.from({length:num},(_,i)=>fn(i));
  // Metal frame, graduated manual jog control, and stops at the two limits.
  const dx=-1.223;
  box(model,ink,dx,.128,.355,.387,.098,.36,.022);
  dial(model,dx,.207,.355);
  for(const k of [-1,1]){
    const a=1.88*k;
    box(model,0xf3c039,dx+.165*Math.sin(a),.181,.355-.165*Math.cos(a),.053,.009,.012).rotation.y=-a;
  }
  // GLTF sorts Detail10 before Detail2. Keep each rack's tray and three
  // sides by name, independent of its child order in the exported scene.
  function rack(node){
    for(const c of node.children)if(/^Detail\d+$/.test(c.name))c.visible=Number(c.name.slice(6))<16;
  }
  if(quest==='fungi-cabinet'){
    const forest=n('Forest');
    rack(forest);
    const log=group(forest,'Log',-.014,.107,-.093);
    log.rotation.y=-.13;
    cyl(log,0x674023,0,0,0,.083,.51,.077).rotation.z=Math.PI/2;
    for(let i=0;i<3;i++){
      const r=.067-i*.019;
      const m=ring(log,0xc18c52,.256,.001,0,r,.003);
      m.rotation.set(0,Math.PI*.5,0);
    }
    const moss=dots(log,0x698536,sequence(110,i=>{
      const a=i*2.4;
      return [.236*Math.sin(i*17),.068+.016*Math.cos(a),.049*Math.sin(a),.017,.018,.012];
    }));
    const caps=sequence(5,i=>{
      const bud=group(log,'Fruit'+i,.097*(i-2),.061,.026*Math.sin(i*6.7));
      bud.rotation.z=.25*Math.sin(i*10);
      cyl(bud,0xffe6b6,0,.042,0,.011,.084,.016);
      egg(bud,0xb86830,0,.09,0,.043,.029,.045);
      ring(bud,0xffdaa1,0,.076,0,.037,.006);
      return bud;
    });
    // Branching hyphal threads interwoven with the original fruiting stalks.
    const fluff=n('Hyphae'),line=[];
    for(let i=0;i<184;i++){
      const a=2.4*i,r=.079*Math.sqrt(i/184);
      let x=.55*r*Math.cos(a),z=.4*r*Math.sin(a),y=.013;
      for(let j=0;j<8;j++){
        const u=x+.005*Math.cos(a+.73*Math.sin(j*3+i));
        const v=z+.003*Math.sin(a+.82*Math.sin(j*4+i)),h=y+.0022*Math.cos(j+i)+.0012;
        line.push(x,y,z,u,h,v,u,h,v,u+.004*Math.sin(a),h+.004,v-.005*Math.cos(a));
        x=u;z=v;y=h;
      }
    }
    const fiber=new T.BufferGeometry();
    fiber.setAttribute('position',new T.Float32BufferAttribute(line,3));
    fluff.add(new T.LineSegments(fiber,new T.LineBasicMaterial({color:0xf4f6d3,opacity:.73,transparent:true})));
    dots(n('BreadMold'),0xa86831,sequence(84,i=>[.109*Math.sin(7*i),.023,.068*Math.cos(i*13),.002+.0015*Math.cos(i),.0018,.002]));
    const dry=n('Dry');
    dry.position.set(1.225,.114,.042);
    // Detached glass slide sized forest record; print the reading on its top.
    const label=group(model,'DryPlate',0,0,0);
    stamp(label,'35% · 10°C',.188,0,.021,0,-Math.PI/2,'#705945');
    dry.add(label);label.scale.set(5,25,1/.12);
    fns.push(({coverage,t},dry)=>{
      const extent=Math.sqrt(coverage/69);
      fluff.scale.set(extent,.61+.39*t,extent);
      caps.forEach((b,i)=>b.scale.setScalar((dry?.1:.48+.52*t)*(.75+.24*Math.cos(i*5))));
      moss.scale.y=dry?.57:1;
      moss.material.color.setHex(dry?0x8f6c3a:0x698536);
    });
  }
  if(quest==='bacteria-cards'){
    // An enlarged relief on the sample contains cocci and rods. The objects
    // below it are ordinary teaching props, with no live cultures.
    const food=n('Food'),floor=n('Soil'),sink=n('Sink');
    rack(food);rack(floor);
    const jar=group(food,'Pot',-.124,.021,-.084);
    cyl(jar,white,0,.09,0,.086,.173,.066);
    cyl(jar,teal,0,.091,0,.081,.09,.073);
    stamp(jar,'요구르트',.149,0,.092,.084);
    ring(jar,steel,0,.173,0,.084,.005);
    cyl(jar,0xe9e4ca,0,.173,0,.081,.007);
    const bottle=group(food,'Kimchi',.116,.018,-.09);
    cyl(bottle,glass(0xffeee3,.31),0,.094,0,.084,.184);
    cyl(bottle,0x973a20,0,.072,0,.08,.137);
    ring(bottle,steel,0,.169,0,.082,.004);
    dots(bottle,0xe7ac62,sequence(20,i=>[.051*Math.cos(i*2.4),.137+.014*Math.sin(i*14),.051*Math.sin(i*2.4),.021,.015,.012,i]));
    stamp(bottle,'김치',.106,0,.09,.086,0,'#893621');
    const disk=group(food,'Relief',0,.308,-.168);disk.rotation.x=1.18;
    cyl(disk,0xbddeda,0,0,0,.094,.009);
    ring(disk,steel,0,.005,0,.093,.006);
    dots(disk,0x6a447a,sequence(13,i=>[.074*Math.sin(i*4)*Math.cos(i),.011,.07*Math.cos(i*4),i%2?.017:.007,.006,.006,i]));
    box(floor,0x553421,0,.049,-.079,.61,.056,.24);
    dots(floor,0x886446,sequence(93,i=>[.275*Math.sin(i*3.8),.079,.11*Math.cos(i*5.6)-.08,.016,.007,.014,i]));
    const foliage=sequence(20,i=>{
      const leaf=group(floor,'Leaf'+i,.21*Math.sin(i*6.77),.09+i*.0025,-.092+.057*Math.cos(i*5));
      leaf.rotation.y=4.7*i;leaf.rotation.x=.1*Math.cos(i);
      egg(leaf,[0xbf9b36,0xc45d31,0x9a6b28,0x817635][i%4],0,0,0,.074,.011,.037);
      box(leaf,0xe4ba75,-.009,.01,0,.143,.003,.002);
      for(const s of [-1,1])for(const j of [-1,1]){
        box(leaf,0xe3b169,.023*j,.0101,s*.013,.042,.002,.003).rotation.y=-s*.67;
      }
      return leaf;
    });
    const sample=group(sink,'PracticeHand',-.022,.136,-.073);
    const skin=0xeeb78d;
    egg(sample,skin,0,0,0,.05,.009,.045);
    for(let i=0;i<4;i++)egg(sample,skin,.048,.001,(i-1.5)*.021,.048-.005*Math.abs(i-1),.009,.010);
    egg(sample,skin,.014,.001,-.043,.039,.008,.013).rotation.y=.67;
    const spots=sequence(20,i=>egg(sample,0x9048a5,.04*Math.sin(i*2.4),.009,.029*Math.cos(i*3.79),.004,.004,.004));
    const spout=cyl(sink,glass(0x81cced,.66),0,.182,-.08,.008,.063,.006);
    fns.push(v=>{
      spout.visible=v.t>.06&&v.t<.94;
      for(const [i,m] of spots.entries())m.visible=i<v.marks;
      for(const [i,m] of foliage.entries()){
        const left=v.litter/5-i;
        m.visible=left>.01;
        m.scale.setScalar(Math.sqrt(Math.min(1,Math.max(0,left))));
      }
    });
  }
  if(quest==='microbe-impacts'){
    const sea=n('Sea'),bakery=n('Bakery'),milk=n('Dairy');
    [bakery,milk,sea].forEach(rack);
    const loaf=n('Dough');loaf.visible=true;loaf.material=new T.MeshStandardMaterial({color:0xffcf87,roughness:.81});
    loaf.scale.set(.162,.061,.095);
    const pan=group(bakery,'Pan',0,.022,-.074);
    cyl(pan,0x965e3d,0,.024,0,.195,.046,.19);
    ring(pan,steel,0,.058,0,.195,.009);
    cyl(pan,glass(0xe8efe5,.2),0,.114,0,.193,.185);
    ring(pan,steel,0,.208,0,.193,.005);
    for(let i=0;i<11;i++)box(pan,ink,.025,.043+.0158*i,.194,i%5?.016:.034,.003,.003);
    // Gas pockets just inside the cut surface.
    const holes=sequence(17,i=>{
      const u=.87*Math.sin(2.4*i),v=.89*Math.cos(i*3.1)*Math.sqrt(1-u*u);
      return egg(loaf,0xbd7439,u,v,Math.sqrt(Math.max(0,1-u*u-v*v)),.04,.061,.021);
    });
    const aquarium=group(sea,'Aquarium',0,.026,-.081);
    box(aquarium,0x185463,0,.144,-.137,.61,.287,.014);
    box(aquarium,glass(0x73c7d9,.23),0,.139,0,.615,.272,.268,.008);
    box(aquarium,ink,0,.013,0,.623,.011,.276);
    for(const s of [-1,1]){
      box(aquarium,ink,0,.279,s*.134,.623,.009,.008);
      box(aquarium,ink,s*.307,.279,0,.009,.009,.277);
    }
    dots(aquarium,0xbaa36e,sequence(85,i=>[.29*Math.sin(i*23),.02+.01*Math.cos(i*27),.12*Math.sin(i*7),.021,.014,.015]));
    for(let j=0;j<5;j++){
      const x=j<2?-.268:.267;
      pipe(aquarium,0x66944a,[[x,.019,-.07+j*.02],[x-.012,.074,-.042],[x+.02*Math.sin(j),.117+.045*Math.sin(j*3),-.041]],.005);
    }
    const minnow=group(aquarium,'Minnow',0,.144,0);
    // Upper jaw, paired eyes and pectoral fins. The flexible caudal fin is
    // attached to the narrow end of the body, not translated on its own.
    const fish=n('Fish');fish.removeFromParent();minnow.add(fish);fish.visible=true;
    fish.position.set(0,0,0);fish.geometry=new T.SphereGeometry(1,36,22);
    const p=fish.geometry.attributes.position,colors=[];
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=.84+.27*x;
      p.setXYZ(i,x,y*k+.04*Math.cos(3*x),z*k);
      const c=new T.Color(0xe59931).lerp(new T.Color(0xffefd8),Math.max(0,Math.min(1,-y*1.45)));
      if(y>.14)c.lerp(new T.Color(0x685131),Math.min(1,y*.72));
      if(Math.abs(y+.05)<.14&&x<.5)c.multiplyScalar(.32);
      colors.push(...c.toArray());
    }
    fish.geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    fish.geometry.computeVertexNormals();
    fish.material=new T.MeshStandardMaterial({vertexColors:true,roughness:.36,metalness:.21});
    fish.scale.set(.093,.042,.026);
    minnow.scale.setScalar(.76);
    const caudal=group(minnow,'Tail',-.066,0,0);
    egg(caudal,0xd97c2a,-.02,0,0,.031,.013,.011);
    const gold=glass(0xe8ac4d,.86);
    for(const side of [-1,1]){
      egg(caudal,gold,-.057,.015*side,0,.036,.014,.004).rotation.z=-.51*side;
      const eye=egg(minnow,0xebb864,.058,.011,.02*side,.011,.011,.005);
      eye.name=side===1?'Eye':'LeftEye';
      egg(minnow,ink,.06,.011,.024*side,.007,.007,.003);
      egg(minnow,white,.062,.014,.027*side,.0024,.0024,.0015);
      egg(minnow,gold,.008,-.012,.027*side,.024,.009,.003).rotation.z=.47;
      pipe(minnow,0x9a5526,[[.04,.022,.019*side],[.034,.004,.023*side],[.039,-.02,.017*side]],.0012);
    }
    egg(minnow,gold,-.022,.03,0,.032,.014,.003).rotation.z=-.52;
    pipe(minnow,0x692f1a,[[.082,-.008,-.009],[.092,-.005,0],[.082,-.008,.009]],.0016);
    const pod=group(aquarium,'Zooplankton',-.197,.147,.057);
    egg(pod,0xf8d6ad,0,0,0,.012,.02,.011);
    for(const s of [-1,1])pipe(pod,0xeda373,[[0,.012,0],[s*.014,.025,0],[s*.023,.021,.005]],.0011);
    for(let i=0;i<4;i++)egg(pod,0xffc391,0,-.021-.006*i,0,.007-i*.001,.005,.006);
    const algae=sequence(18,i=>egg(aquarium,0xa1cf53,-.24+.043*Math.sin(i*7),.077+i*.009,.074,.006,.003,.003));
    swim=now=>{
      const a=now*.82,x=.115*Math.sin(a),z=.048*Math.cos(a);
      minnow.position.set(x,.142+.018*Math.sin(now*2.3),z);
      minnow.rotation.y=Math.atan2(.048*Math.sin(a),.115*Math.cos(a));
      minnow.rotation.z=.073*Math.cos(now*2.3);
      caudal.rotation.y=.43*Math.sin(now*14.2);
      pod.position.y=.146+.047*Math.sin(now*2.07);
      pod.rotation.z=.41*Math.sin(7*now);
      for(const [i,m] of algae.entries())m.position.y=.077+i*.009+.011*Math.sin(now*1.5+i);
    };
    for(const [i,label] of ['우유','발효유','변질 예'].entries()){
      const x=.185*(i-1),t=group(milk,'Dairy'+i,x,.022,-.105);
      cyl(t,glass(0xdcebf4,.37),0,.113,0,.084,.204,.072);
      cyl(t,i===2?0xe7db9b:white,0,.084,0,.075,.15,.066);
      cyl(t,i===2?0x935044:teal,0,.222,0,.089,.018);
      stamp(t,label,.142,0,.09,.088,0,i===2?'#85462c':'#14546a');
      if(i===1){
        const mound=egg(t,0xffffeb,0,.155,0,.07,.045,.066);
        fns.push(v=>mound.scale.y=.006+.04*v.milk);
      }
      if(i===2)dots(t,0xb09454,sequence(13,i=>[.048*Math.cos(i*4),.158,.045*Math.sin(i*4),.015,.009,.012]));
    }
    for(const [i,id] of ['Milk','Yeast','Plankton'].entries()){
      const pin=n(id);pin.clear();
      cyl(pin,steel,0,.081,0,.012,.154);cyl(pin,ink,0,.003,0,.051,.015);
      const specimen=group(pin,id+'Model',0,.14,0);
      cyl(specimen,0xf9eed9,0,0,0,.101,.022).rotation.x=1.01;
      const glassFace=group(specimen,'SpecimenFace',0,0,0);glassFace.rotation.x=1.01;
      ring(glassFace,brass,0,.009,0,.099,.007);
      if(!i)dots(glassFace,0x526288,sequence(8,k=>[.059*Math.cos(k*2.4),.017,.064*Math.sin(k*2.4),.022,.008,.009,k*.63]));
      if(i===1)for(let j=0;j<4;j++){
        const x=.051*Math.cos(j*1.63),z=.05*Math.sin(j*1.63);
        egg(glassFace,0xd1994a,x,.024,z,.024,.015,.019);
        egg(glassFace,0xf9c571,x-.017,.028,z-.014,.012,.01,.009);
      }
      if(i===2)for(let j=-1;j<=1;j++){
        const shape=group(glassFace,'Diatom',j*.04,.02,0);shape.rotation.y=.42;
        egg(shape,0x758236,0,0,0,.016,.01,.055);
        for(let k=-3;k<4;k++)box(shape,0xf1da70,0,.01,.012*k,.023,.002,.003);
      }
    }
    fns.push(v=>{
      const radius=.061*v.volume/120;
      loaf.scale.y=radius;loaf.position.y=.065+radius;
      holes.forEach((m,i)=>m.visible=v.gas>i*5);
    });
  }
  if(quest==='science-exhibit'){
    for(const [i,id] of ['Breakdown','Bubbles','Study','Soap','Loaf','Tank'].entries()){
      const piece=n(id);
      piece.position.x=-.855+.395*i;
      if(i<3){
        for(const c of piece.children.slice(1))c.visible=false;
        box(piece,ink,0,.095,0,.211,.153,.029,.01);
        stamp(piece,['분해','기체','씻기'][i],.186,0,.099,.016);
        for(let k=0;k<3;k++)box(piece,brass,-.008*k,.146-k*.007,.017,.141-k*.015,.003,.002);
      }
    }
    for(const id of ['Bread','Filter','Hygiene'])display(n(id),id);
    const water=cyl(n('Tank'),glass(0x826744,.82),0,.141,0,.059,.126);
    const froth=dots(n('Tank'),0xeeeeec,sequence(21,i=>[.039*Math.sin(i*2.4),.102+.079*(i%7)/6,.038*Math.cos(i*2.4),.005]));
    pipe(n('Tank'),steel,[[.016,.202,0],[.016,.24,0],[.092,.24,0],[.092,.112,0]],.004);
    fns.push(v=>{
      water.material.color.setHex(0x826744).lerp(new T.Color(0x89d3d7),1-v.remaining/100);
      froth.position.y=.02*Math.sin(v.t*12);
    });
  }
  return {swim,apply(t,dry=false){
    const v=sceneFrame(t);this.frame=v;
    n('Dial').rotation.y=2.2-4.4*v.t;
    for(const render of fns)render(v,dry);
  }};
}
