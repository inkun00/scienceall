import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { finishSpecimens } from './g3SurfaceFinishes.js';

// Add small fittings in each GLB part's own coordinate system so they follow the grab.
export function finishHealthKit(model, quest, bench) {
  const node = name => model.getObjectByName(name);
  const white = '#fcf7e6', dark = '#202f3d', blue = '#428aba', gold = '#e2a443';
  function part(parent, geometry, color, x, y, z, finish='') {
    const material = new T.MeshStandardMaterial({ color, roughness:finish==='Metal'?.26:.63,
      metalness:finish==='Metal'?.55:0, name:finish });
    const obj = new T.Mesh(geometry,material);
    obj.castShadow = obj.receiveShadow = true;
    obj.position.set(x,y,z);
    parent.add(obj);
    return obj;
  }
  const bar = (parent,col,x,y,z,w,h,d,finish) =>
    part(parent,new RoundedBoxGeometry(w,h,d,2,.006),col,x,y,z,finish);
  const ball = (parent,col,x,y,z,a,b,c) => {
    const m = part(parent,new T.SphereGeometry(1,18,12),col,x,y,z);
    m.scale.set(a,b,c);
    return m;
  };
  const rim = (parent,col,x,y,z,r,t) =>
    part(parent,new T.TorusGeometry(r,t,8,36),col,x,y,z,'Metal');
  function tube(parent,col,path,r,finish) {
    const points=path.map(p=>new T.Vector3(...p));
    const line=path.length===2?new T.LineCurve3(...points):new T.CatmullRomCurve3(points);
    return part(parent,new T.TubeGeometry(line,path.length*3,r,6,false),col,0,0,0,finish);
  }
  const cast = [];
  function visitor(parent,x,z,hair,shirt) {
    const rig = new T.Group();
    rig.position.set(x,0,z);
    for (const p of [...parent.children]) {
      if(p.name.startsWith('Detail') && Math.abs(p.position.x-x)<.055 &&
        Math.abs(p.position.z-z)<.025 && p.position.y>0 && p.position.y<.32 && p.scale.x<.09) {
        p.position.sub(rig.position);rig.add(p);
      }
    }
    parent.add(rig);
    const member={rig,site:parent.name,x,z,arms:[]};
    cast.push(member);
    parent=rig; x=z=0;
    ball(parent,hair,x,.312,z-.009,.068,.047,.065);
    for(let i=0;i<5;i++)ball(parent,hair,x+(i-2)*.022,.319,z+.038,.021,.019,.022);
    ball(parent,'#e6ac81',0,.272,.062,.007,.006,.005);
    bar(parent,'#edba94',0,.239,0,.042,.041,.046);
    for (const sign of [-1,1]) {
      ball(parent,dark,x+sign*.023,.283,z+.059,.006,.008,.005);
      ball(parent,hair,x+sign*.056,.30,z+.009,.011,.02,.024);
      ball(parent,'#ebb08c',sign*.062,.276,.001,.01,.016,.012);
      const arm=new T.Group();arm.position.set(sign*.065,.207,0);parent.add(arm);
      ball(arm,shirt,0,-.037,0,.021,.047,.023);
      const elbow=new T.Group();elbow.position.set(0,-.071,0);arm.add(elbow);
      ball(elbow,shirt,0,-.029,0,.019,.044,.022);
      bar(elbow,white,0,-.056,0,.034,.009,.039,'Cotton');
      ball(elbow,'#d89d78',0,-.076,0,.017,.021,.018);
      member.arms.push({sign,arm,elbow});
      ball(parent,dark,sign*.023,.298,.056,.011,.002,.003);
      ball(parent,dark,x+sign*.029,.017,z+.014,.025,.017,.036);
    }
    bar(parent,white,x,.27,z+.061,.026,.003,.005);
    bar(parent,white,x,.182,z+.054,.05,.036,.005);
    bar(parent,shirt,x,.184,z+.058,.036,.007,.004);
  }
  const towel = node('Towel');
  let hand;
  if (towel) {
    for (let i=0;i<3;i++) {
      const y=.02+i*.026;
      bar(towel,'#f8e4bd',0,y,0,.218,.027,.146,'Cotton');
      for (const x of [-.087,.087]) bar(towel,blue,x,y+.002,0,.009,.028,.148);
    }
    visitor(node('Cough'),0,-.25,'#432813','#288471');
    for(const x of [-.047,.047]){
      bar(node('Sleeve'),'#398c7a',x,.081,0,.087,.117,.093,'Fabric').rotation.z=x*4;
      bar(node('Sleeve'),white,x*1.24,.031,0,.087,.022,.096,'Cotton');
    }
    const sink=node('Sink');
    // Place a ribbed soap dish within reach even when the sink fills the view.
    node('Soap').position.set(-.501,.133,.088);
    bar(model,white,-.501,.103,.088,.295,.049,.202);
    for(let j=-3;j<=3;j++)bar(model,'#9ecac8',-.501+j*.038,.129,.088,.009,.009,.17);
    for(const side of [-1,1])bar(model,white,-.501+side*.14,.137,.088,.015,.026,.195);
    const rimMesh=rim(sink,white,0,.075,0,.252,.024);
    rimMesh.rotation.x=Math.PI/2;
    rimMesh.scale.y=.77;
    for(const name of ['Detail5','Detail6']) node(name).material=new T.MeshStandardMaterial({color:'#adbfc4',metalness:.54,roughness:.21});
    for(const name of ['Detail5','Detail6']) node(name).visible=false;
    const neck=new T.CatmullRomCurve3([[0,.052,-.23],[0,.354,-.23],[0,.415,-.214],[0,.443,-.175],[0,.443,-.083],[0,.406,-.049]].map(p=>new T.Vector3(...p)));
    const chrome=part(sink,new T.TubeGeometry(neck,36,.023,16,false),'#c5cdd2',0,0,0,'Metal');
    chrome.material.metalness=.91;
    chrome.material.roughness=.16;
    for (const [y,z,r,h] of [[.052,-.23,.052,.05],[.224,-.23,.031,.319],[.418,-.23,.043,.11],[.398,-.049,.029,.033]]) {
      part(sink,new T.CylinderGeometry(r,r*1.04,h,32),'#b6c9cf',0,y,z,'Metal');
      rim(sink,dark,0,y-h/2,z,r,.0025).rotation.x=Math.PI/2;
    }
    const spray = new T.Group();
    spray.name='Spray';
    sink.add(spray);
    for(let i=0;i<20;i++)ball(spray,'#9edce5',0,0,0,.004,.007,.004);
    // One reversible, hand-shaped silicone practice model. The back has
    // nails at the distal joints, the palm has transverse flexion lines.
    for(let i=8;i<=13;i++)node('Detail'+i).visible=false;
    hand=new T.Group();
    hand.name='PracticeHand';
    hand.position.set(0,.19,0);
    sink.add(hand);
    const skin='#e5a27c',line='#bd795d';
    ball(hand,skin,0,0,.008,.135,.052,.108);
    ball(hand,skin,.078,.007,.029,.061,.041,.066);
    ball(hand,skin,0,0,.12,.086,.043,.119);
    for(let i=0;i<4;i++){
      const x=(i-1.5)*.065;
      const len=[.109,.138,.149,.129][i],width=[.025,.029,.03,.027][i];
      const start=-.042,tip=start-len;
      ball(hand,skin,x,0,start-len/2,width,.032,len*.54);
      ball(hand,skin,x,-.003,tip+.02,width*.93,.03,.037);
      ball(hand,'#f4c7b3',x,-.031,tip+.018,width*.69,.006,.024);
      ball(hand,skin,x,-.018,start,width,.023,.029);
      for(const t of [.37,.66]){
        const z=start-len*t;
        tube(hand,line,[[x-width*.58,.026,z],[x,.032,z+.002],[x+width*.58,.026,z]],.0013);
      }
    }
    ball(hand,skin,.141,0,.015,.036,.035,.073).rotation.y=-.962;
    ball(hand,skin,.183,0,-.024,.031,.03,.04).rotation.y=-.89;
    ball(hand,'#f4c7b3',.189,-.029,-.031,.019,.005,.024).rotation.y=-.89;
    tube(hand,line,[[-.066,.044,-.019],[-.006,.052,-.012],[.055,.048,-.024]],.0016);
    tube(hand,line,[[.017,.053,.005],[.046,.047,.032],[.048,.04,.071]],.0015);
    const watch=bar(sink,'#117376',0,.19,.168,.184,.113,.067,'Grip');
    watch.name='Wrist';
    const wristTag=bench.createPlaque('뒤집기','#106869',0,.063,0,.179,.071,-1.19);
    watch.add(wristTag.mesh);
    for(const side of [-1,1])bar(sink,gold,side*.086,.195,.168,.012,.116,.071,'Metal');
    const lever=bar(sink,blue,.074,.481,-.23,.205,.049,.067,'Metal');
    lever.name='WaterLever';
    rim(sink,white,.146,.484,-.23,.022,.005).rotation.x=Math.PI/2;
    const foam=new T.Group();
    foam.name='Lather';
    sink.add(foam);
    for(let i=0;i<22;i++) {
      const r=.009+.012*(.5+.5*Math.sin(i*7));
      const b=ball(foam,'#e8ffff',.125*Math.cos(i*4),.24+.008*Math.sin(i),-.02+.115*Math.sin(i*5),r,r,r);
      b.material.transparent=true;
      b.material.opacity=.68;
      b.material.depthWrite=false;
    }
  }
  if (quest==='community-impact') {
    ['Rest','Pump','Booth'].forEach((id,i)=>{
      const group=node(id);
      const accent=['#137b86','#46834e','#cb8527'][i];
      visitor(group,-.2,-.1,['#463128','#273b4b','#583027'][i],accent);
      for(let n=-2;n<=2;n++) {
        const x=n*.108;
        const c=n%2===0?accent:white;
        ball(group,c,x,.42,-.131,.054,.043,.012);
        bar(group,c,x,.47,-.28,.108,.022,.31,'Fabric');
      }
      for (const x of [-.202,.202]) bar(group,'#ac774b',x,.055,-.286,.035,.11,.12,'Wood');
      bar(group,'#ab7340',0,.127,-.18,.46,.09,.028,'Wood');
      for (const x of [-.17,0,.17]) bar(group,gold,x,.13,-.162,.011,.011,.01,'Metal');
    });
    const pump=node('Pump'),booth=node('Booth'),rest=node('Rest');
    bar(pump,white,-.018,.249,-.268,.10,.023,.095);
    const pumpHead=new T.Group();
    pumpHead.name='PumpHead';pumpHead.position.set(.063,.262,-.25);pump.add(pumpHead);
    part(pump,new T.CylinderGeometry(.052,.06,.098,24),'#72c4c9',.063,.196,-.25,'Glass');
    rim(pump,white,.063,.24,-.25,.047,.006).rotation.x=Math.PI/2;
    part(pumpHead,new T.CylinderGeometry(.019,.02,.043,14),white,0,0,0);
    bar(pumpHead,white,-.041,.021,.015,.13,.019,.032);
    bar(pumpHead,white,-.095,.014,.015,.021,.025,.029);
    for(let i=0;i<4;i++) {
      const p=bar(booth,i%2?'#a9e1ed':'#74bdce',.048,.167+i*.01,-.276,.215,.012,.11,'Fabric');
      for(const sign of [-1,1])rim(p,white,sign*.104,.001,0,.034,.0027).rotation.x=Math.PI/2;
    }
    bar(booth,white,.048,.156,-.276,.253,.011,.128);
    for(let j=0;j<2;j++)bar(rest,white,.023,.236,-.206,j?.082:.023,j?.023:.082,.008);
    bar(rest,'#c04037',.023,.236,-.221,.177,.115,.022);
    for(const group of [rest,pump,booth]){
      for(const side of [-1,1])bar(group,'#d4dcda',side*.23,.252,-.178,.015,.422,.015,'Metal');
      bar(group,'#ae743e',0,.143,-.27,.52,.027,.218,'Wood');
    }
    for (const id of ['Share','Help','Clean']) rim(node(id),gold,0,.009,0,.106,.007).rotation.x=Math.PI/2;
  }
  if(quest==='routes') {
    visitor(node('Breath'),-.14,-.30,'#433225','#4978b6');
    for(let i=-2;i<=2;i++) bar(node('Mask'),i%2?white:'#87cee3',0,.085+i*.018,.044,.174,.018,.014,'Cloth');
    for (const x of [-.11,.11]) rim(node('Mask'),white,x,.084,0,.041,.004);
    for(let i=-6;i<=6;i++) {
      const xx=i*.013;
      const height=.166*Math.sqrt(1-(xx/.109)**2);
      bar(node('Net'),white,xx,height/2,.056,.0018,height,.002,'Fabric');
    }
    for(const sign of [-1,1]) {
      const strap=new T.CatmullRomCurve3([[.078,.12,.043],[.13,.128,-.013],[.138,.096,-.086],[.11,.044,-.055],[.08,.042,.043]].map(([x,y,z])=>new T.Vector3(x*sign,y,z)));
      part(node('Mask'),new T.TubeGeometry(strap,16,.004,6,false),white,0,0,0,'Cotton');
    }
    for(let i=-3;i<=3;i++) bar(node('Net'),white,0,.075+i*.016,.045,.159,.003,.005,'Fabric');
    for(let i=0;i<3;i++) rim(node('SafeWater'),white,0,.057+i*.017,0,.074,.002).rotation.x=Math.PI/2;
    for(let i=0;i<3;i++) bar(node('Touch'),'#825631',-.103+i*.092,.20,-.308,.004,.366,.006,'Wood');
    rim(node('Touch'),gold,.1,.2,-.298,.067,.007);
    rim(node('Food'),white,-.115,.024,-.28,.124,.012).rotation.x=Math.PI/2;
    for(let i=26;i<=34;i++)node('Detail'+i).visible=false;
    const knob=node('Detail16');
    bar(knob.parent,gold,.038,.2,-.21,.168,.028,.027,'Metal');
    const plate=node('Food');
    for(let j=0;j<8;j++){
      const a=j*2.4;
      ball(plate,j%2?'#d06e3e':'#649148',-.123+Math.cos(a)*.07,.123+Math.cos(a)*.012,-.28+Math.sin(a)*.045,.019,.016,.02);
    }
    for(const side of [-1,1])rim(node('SafeWater'),white,0,.17+side*.007,0,.061,.003).rotation.x=Math.PI/2;
    bar(node('SafeWater'),blue,0,.187,0,.124,.018,.123);
    const bed=node('Insect');
    bar(bed,'#8b6444',0,.038,-.319,.424,.069,.246,'Wood');
    bar(bed,'#f2e2c5',0,.084,-.319,.418,.05,.242,'Cotton');
    bar(bed,'#97c9d6',.066,.116,-.319,.274,.025,.249,'Cotton');
    ball(bed,white,-.136,.121,-.319,.055,.026,.093);
    for(let i=0;i<3;i++)bar(bed,white,-.051+.011*i,.13,-.319,.004,.002,.239,'Fabric');
  }
  if(node('Soap')) {
    bar(node('Soap'),'#f5c2a5',0,quest==='habits'?.037:.065,0,.21,.075,.127,'Cotton');
    rim(node('Soap'),white,0,quest==='habits'?.089:.124,0,.031,.003).rotation.x=Math.PI/2;
  }
  if(quest==='infection') {
    const card=bar(model,'#1b8b85',0,.126,.50,.322,.044,.196);
    card.name='VaccinePass';
    for(const w of [.104,.031]) bar(card,white,-.077,.024,0,w,.007,.135-w);
    for(let i=-1;i<=1;i++) bar(card,white,.066,.024,i*.034,.098,.007,.009);
    const shield=node('Shield');
    shield.position.set(.12,.239,-.412);
    rim(shield,gold,0,0,0,.155,.009);
    bar(model,'#304a54',.12,.10,-.301,.39,.055,.409,'Metal');
    bar(model,'#1c3e49',.12,.22,-.456,.338,.301,.04,'Metal');
    bar(model,'#4c6369',.12,.131,-.168,.344,.008,.202);
    const led=bar(model,'#edaf48',-.007,.138,-.31,.052,.01,.016);
    led.name='CardContact';
    for(const side of [-1,1])bar(model,'#c1d7d9',.12+side*.177,.143,-.179,.014,.026,.211,'Metal');
    for(let j=0;j<18;j++){
      const a=j*2.4,rad=.023*Math.sqrt((j+.5)/18);
      ball(node('Allergy'),'#ffd559',Math.cos(a)*rad,.105+Math.sin(a)*rad,.045,.004,.004,.004);
    }
    for(let i=0;i<16;i++) {
      const a=i*2.4, y=i/8-1, r=Math.sqrt(1-y*y)*.084;
      ball(node('Flu'),'#e79375',r*Math.sin(a),.1+y*.083,r*Math.cos(a),.014,.014,.014);
    }
    for(const id of ['Infectious','Other']) for(const x of [-.29,.29]) bar(node(id),white,x,.17,0,.048,.012,.425);
  }
  // Respond to placement without stealing the tool's grab target from the learner.
  const cover = new T.Group();
  if(quest==='routes'){
    node('Breath').add(cover);
    cover.position.set(-.14,.254,-.24);
    for(let i=-1;i<2;i++)bar(cover,i?'#ccf1fa':'#90d7ee',0,i*.014,0,.096,.016,.016,'Cloth');
    for(const x of [-.053,.053])rim(cover,white,x,0,-.009,.019,.002).rotation.y=1;
  }
  const veil=new T.Group(),bug=new T.Group(),wings=[];
  if(quest==='routes'){
    const site=node('Insect');
    bug.name='Mosquito';
    veil.name='BedNet';
    site.add(veil,bug);
    const frame='#bbc6c6',body='#573c2c';
    // A shallow arc with a slow display clock keeps both translucent wings
    // readable. The insect remains above the net and outside the bedding.
    ball(bug,body,0,0,0,.029,.032,.042);
    ball(bug,'#503825',0,-.002,.046,.023,.023,.019);
    for(let i=0;i<8;i++){
      const r=.017-.00095*i;
      ball(bug,i%2?'#a37949':'#604531',0,-i*.003,-.042-i*.018,r,r,.018);
    }
    tube(bug,dark,[[0,0,.06],[0,-.012,.105],[0,-.028,.166]],.0026);
    for(const side of [-1,1]){
      ball(bug,'#183634',side*.014,.002,.053,.012,.015,.012);
      tube(bug,body,[[side*.009,.008,.061],[side*.023,.018,.092],[side*.048,.024,.13]],.0018);
      for(let i=-1;i<=1;i++){
        const p=[side*.016,-.012,i*.016];
        const knee=[side*(.069+.009*i),.018-.006*i,i*.083];
        const ankle=[side*(.096+.01*i),-.065,i*.139];
        tube(bug,body,[p,knee],.0036);
        tube(bug,'#3e302b',[knee,ankle],.003);
        tube(bug,dark,[ankle,[ankle[0]+side*.024,-.092,i*.165],[ankle[0]+side*.056,-.097,i*.174]],.0018);
      }
      const root=new T.Group();
      root.position.set(side*.015,.012,-.012);root.rotation.y=side*.48;
      bug.add(root);wings.push({root,side});
      const wing=ball(root,'#9eafa5',side*.087,0,0,.092,.0022,.031);
      wing.name='Wing'+(side===1?'Right':'Left');
      Object.assign(wing.material,{transparent:true,opacity:.49,depthWrite:false,side:T.DoubleSide});
      for(let i=-1;i<=1;i++)tube(root,'#795d48',[[0,0,0],[side*.076,0,.028*i],[side*.168,0,i*.009]],.0013);
    }
    const net=[];
    const add=(a,b)=>net.push(...a,...b);
    for(const x of [-.219,.219])for(const z of [-.452,-.186])
      bar(veil,frame,x,.189,z,.009,.36,.009,'Metal');
    for(let i=0;i<=22;i++){
      const x=-.219+.438*i/22;
      for(const z of [-.452,-.186])add([x,.052,z],[x,.369,z]);
      add([x,.369,-.452],[x,.369,-.186]);
    }
    for(let i=0;i<=16;i++){
      const z=-.452+.266*i/16,y=.052+.317*i/16;
      for(const x of [-.219,.219]){
        add([x,.052,z],[x,.369,z]);
        add([x,y,-.452],[x,y,-.186]);
      }
      for(const end of [-.452,-.186])add([-.219,y,end],[.219,y,end]);
      add([-.219,.369,z],[.219,.369,z]);
    }
    const grid=new T.BufferGeometry();
    grid.setAttribute('position',new T.Float32BufferAttribute(net,3));
    veil.add(new T.LineSegments(grid,new T.LineBasicMaterial({color:'#f1ffff',transparent:true,opacity:.76})));
  }
  finishSpecimens(model,texture=>bench.ownedTex.push(texture));
  let age=0,pressed=0,roll=0,netHeight=0;
  const led=node('CardContact'),pump=node('PumpHead');
  const droplets=quest==='routes'?Array.from({length:6},(_,i)=>node('Detail'+(7+i))):[];
  return (state,dt,instant=false)=>{
    age+=dt;
    const has=id=>state.placed.includes(id);
    const ease=instant?1:1-Math.exp(-dt*9);
    if(hand) {
      roll+=((state.back?Math.PI:0)-roll)*ease;
      hand.rotation.z=roll;
    }
    if(pump){
      pressed+=((has('Clean')?.022:0)-pressed)*ease;
      pump.position.y=.262-pressed;
    }
    if(led){
      led.material.color.set(state.vaccinated?'#3ede84':'#edaf48');
      led.material.emissive.set(state.vaccinated?'#207441':'#733716');
    }
    for (const {site,rig,x,z,arms} of cast) {
      const tool={Rest:'Help',Pump:'Clean',Booth:'Share',Cough:'Sleeve'}[site];
      const active=tool && has(tool);
      const approach=ease;
      const cough=active&&site==='Cough';
      for(const {arm,elbow,sign} of arms){
        const reach=cough?sign===1:active;
        const angle=reach?(cough?1.58:1.08):0;
        arm.rotation.x+=(-angle-arm.rotation.x)*approach;
        arm.rotation.z+=((reach?-.31:.19)*sign-arm.rotation.z)*approach;
        elbow.rotation.x+=((reach?(cough?-1.84:-.62):-.08)-elbow.rotation.x)*approach;
        elbow.rotation.y+=((reach?(cough?-.9:-.25)*sign:0)-elbow.rotation.y)*approach;
      }
      rig.position.x+=(x+(active&&!cough?.063:0)-rig.position.x)*approach;
      rig.position.z+=(z-(active && site!=='Cough'?.04:0)-rig.position.z)*approach;
      rig.rotation.y+=((active?(cough?.35:1.42):site==='Breath'?.44:0)-rig.rotation.y)*approach;
      rig.rotation.x+=((active?(site==='Rest'?.28:.13):0)-rig.rotation.x)*approach;
    }
    if(quest==='routes') {
      cover.visible=has('Mask');
      netHeight+=((has('Net')?1:0)-netHeight)*ease;
      veil.visible=has('Net');
      veil.scale.y=.36+.64*netHeight;
      bug.position.set(.075*Math.sin(age*1.39),.265+.268*netHeight+.024*Math.cos(age*3.6),-.304+.049*Math.sin(age*2));
      bug.rotation.y=.78+Math.sin(age*1.3)*.52;
      for(const {root,side} of wings) {
        root.rotation.z=side*.41*Math.sin(2*Math.PI*5.5*age);
        root.rotation.x=.42*Math.cos(2*Math.PI*5.5*age);
      }
      cover.position.set(-.113,.266,-.244);
      cover.rotation.y=.44;
      for(const [i,d] of droplets.entries()){
        const t=(age*.96+i/6)%1;
        d.visible=!cover.visible;
        d.position.set(-.106+t*.21,.266-.086*t*t,-.243+t*.12);
        d.scale.setScalar(.009-.004*t);
      }
      node('Detail19').material.opacity=has('SafeWater')?.25:.8;
      node('Detail19').material.transparent=true;
      node('Detail16').rotation.y=has('Soap')?-.55:0;
    }
  };
}
