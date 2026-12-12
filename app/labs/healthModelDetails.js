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
  function visitor(parent,x,z,hair,shirt) {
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
  finishSpecimens(model,texture=>bench.ownedTex.push(texture));
}
