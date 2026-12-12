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
    cast.push({rig,site:parent.name,x,z});
    parent=rig; x=z=0;
    ball(parent,hair,x,.312,z-.009,.068,.047,.065);
    for (const sign of [-1,1]) {
      ball(parent,dark,x+sign*.023,.283,z+.059,.006,.008,.005);
      ball(parent,hair,x+sign*.056,.30,z+.009,.011,.02,.024);
      ball(parent,shirt,x+sign*.071,.161,z,.02,.061,.024).rotation.z=sign*.23;
      ball(parent,'#d89d78',x+sign*.08,.104,z,.019,.021,.019);
      ball(parent,dark,x+sign*.029,.017,z+.014,.025,.017,.036);
    }
    bar(parent,white,x,.27,z+.061,.026,.003,.005);
    bar(parent,white,x,.182,z+.054,.05,.036,.005);
    bar(parent,shirt,x,.184,z+.058,.036,.007,.004);
  }
  const towel = node('Towel');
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
    for(let i=0;i<4;i++){
      const x=(i-1.5)*.066;
      const finger=node('Detail'+(i+9));
      // Taper the ends of each finger and articulate the distal joint.
      finger.scale.x=.029;
      const tip=-.093-finger.scale.z*.84;
      ball(sink,'#edb68e',x,.194,tip,.026,.025,.038);
      for (const z of [-.087,-.093]) bar(sink,'#bd805e',x,.219,z,.029,.002,.002);
    }
    const lever=bar(sink,blue,.074,.481,-.23,.205,.049,.067,'Metal');
    lever.name='WaterLever';
    rim(sink,white,.146,.484,-.23,.022,.005).rotation.x=Math.PI/2;
    for (let i=0;i<4;i++) {
      const x=-.099+i*.066;
      ball(sink,'#f5c6a0',x,.208,-.149,.023,.011,.024);
    }
    const foam=new T.Group();
    foam.name='Lather';
    sink.add(foam);
    for(let i=0;i<22;i++) {
      const r=.009+.012*(.5+.5*Math.sin(i*7));
      const b=ball(foam,'#e8ffff',.125*Math.cos(i*4),.24+.008*Math.sin(i),-.02+.115*Math.sin(i*5),r,r,r);
      b.material.transparent=true;
      b.material.opacity=.8;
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
    bar(node('Pump'),white,-.018,.249,-.268,.10,.023,.095);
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
    for(const id of ['Detail27','Detail31']) Object.assign(node(id).material,{transparent:true,opacity:.42});
    ball(node('Insect'),dark,0,.23,-.184,.028,.028,.031);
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
    rim(node('Shield'),gold,0,0,0,.155,.009);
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
  const veil=new T.Group();
  if(quest==='routes'){
    node('Insect').add(veil);
    for (const sign of [-1,1]) for(let j=-7;j<=7;j++){
      bar(veil,white,.21*sign,.17,-.29+j*.022,.0018,.34,.0018);
      bar(veil,white,j*.03,.17,-.29+sign*.154,.0018,.34,.0018);
      bar(veil,white,0,.34,-.29+j*.022,.42,.0018,.0018);
    }
  }
  finishSpecimens(model,texture=>bench.ownedTex.push(texture));
  return (state,dt)=>{
    const has=id=>state.placed.includes(id);
    for (const {site,rig,x,z} of cast) {
      const tool={Rest:'Help',Pump:'Clean',Booth:'Share',Cough:'Sleeve'}[site];
      const active=tool && has(tool);
      const approach=1-Math.exp(-dt*6);
      rig.position.x+=(x+(active?.083:0)-rig.position.x)*approach;
      rig.position.z+=(z-(active && site!=='Cough'?.04:0)-rig.position.z)*approach;
      rig.rotation.y+=((active?.96:0)-rig.rotation.y)*approach;
      rig.rotation.x+=((active?(site==='Rest'?.28:.13):0)-rig.rotation.x)*approach;
    }
    if(quest==='routes') {
      cover.visible=has('Mask');
      veil.visible=has('Net');
      for(let k=7;k<13;k++)node('Detail'+k).visible=!cover.visible;
      node('Detail19').material.opacity=has('SafeWater')?.25:.8;
      node('Detail19').material.transparent=true;
      node('Detail16').rotation.y=has('Soap')?-.55:0;
    }
  };
}
