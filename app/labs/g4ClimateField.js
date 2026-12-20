import { exhibitMesh } from './toolModel.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { incheonDecades } from '../content/incheonClimate.js';
import { heatTemperatures } from '../physics/g4Heat.js';
import { gasScale, gasSettled } from '../physics/g4Gas.js';
import { PLAN_BUDGET, planCards, planCost, planReports } from '../physics/g4Plan.js';

const tau=Math.PI*2;
const ink='#213b4a', cream='#f3ead1', brass='#e9ab4c', steel='#728e9a', teal='#0b777c';
const v=(x,y,z)=>new THREE.Vector3(x,y,z);
function part(parent,name,x=0,y=0,z=0) {
  const o=new THREE.Group();
  o.name=name;
  o.position.set(x,y,z);
  parent.add(o);
  return o;
}

// Fixed details share vertex colours and a single draw per movable assembly.
function assembly(parent,name,x=0,y=0,z=0) {
  const geometries=[];
  function put(shape,c,x,y,z,rx=0,ry=0,rz=0) {
    const g=shape.index ? shape.toNonIndexed() : shape;
    g.deleteAttribute('uv');
    g.rotateX(rx);g.rotateY(ry);g.rotateZ(rz);g.translate(x,y,z);
    const n=g.getAttribute('position').count, values=new Float32Array(n*3);
    const color=new THREE.Color(c);
    for(let i=0;i<n;i++)color.toArray(values,i*3);
    g.setAttribute('color',new THREE.BufferAttribute(values,3));
    geometries.push(g);
    if(g!==shape)shape.dispose();
  }
  return {
    box:(c,x,y,z,w,h,d,...r)=>put(new THREE.BoxGeometry(w,h,d),c,x,y,z,...r),
    round:(c,x,y,z,w,h,d,r)=>put(new RoundedBoxGeometry(w,h,d,2,r),c,x,y,z),
    tube:(c,x,y,z,r,h,...a)=>put(new THREE.CylinderGeometry(r,r,h,20),c,x,y,z,...a),
    ball:(c,x,y,z,w,h,d,...r)=>put(new THREE.SphereGeometry(1,10,7).scale(w,h,d),c,x,y,z,...r),
    finish(metalness=.08) {
      const mesh=new THREE.Mesh(mergeGeometries(geometries),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.61,metalness}));
      for(const g of geometries)g.dispose();
      mesh.name=name;mesh.position.set(x,y,z);
      mesh.castShadow=mesh.receiveShadow=true;
      parent.add(mesh);
      return mesh;
    }
  };
}

function house(parent,name,x,y,z,roof) {
  const a=assembly(parent,name,x,y,z);
  a.box('#e7d4b1',0,.113,0,.435,.22,.295);
  for(let i=-1;i<=1;i++) {
    a.box(cream,i*.142,.105,.151,.109,i?.11:.20,.012);
    a.box(i?'#50839c':ink,i*.142,.104,.159,.089,i?.086:.186,.01);
    if(i){
      a.box(cream,i*.142,.105,.166,.006,.09,.006);
      a.box(cream,i*.142,.105,.166,.097,.006,.006);
      a.box(brass,i*.142,.05,.17,.115,.009,.02);
    }else a.ball(brass,.027,.09,.17,.008,.008,.008);
  }
  for(const dz of [-.081,.041]) for(const s of [-1,1]) {
    a.box(cream,.22*s,.112,dz,.012,.099,.08);
    a.box('#476070',.226*s,.112,dz,.008,.082,.061);
  }
  a.box('#6e756f',0,.018,.17,.16,.033,.051);
  a.box(roof,0,.233,0,.48,.032,.35);
  for(let i=-8;i<=8;i++)a.box('#975e46',i*.028,.251,0,.003,.005,.35);
  for(let j=-3;j<=3;j++)a.box('#633932',0,.25,j*.047,.48,.004,.002);
  return a.finish();
}

function vehicle(assets,parent,name,x,y,z,c,bus=false) {
  const model=bus?assets.bus:assets.car;
  if(model){
    const body=part(parent,name,x,y,z);
    body.add(model.clone());
    return body;
  }
  const a=assembly(parent,name,x,y,z);
  const width=bus?.46:.284;
  a.round(c,0,bus?.088:.078,0,width,bus?.088:.076,.142,.016);
  a.round('#254557',bus?0:-.017,bus?.157:.124,0,bus?.455:.17,.074,.133,.01);
  a.round(c,bus?0:-.017,bus?.2:.154,0,bus?.462:.144,.015,.131,.006);
  if(bus){
    a.round('#ced3ce',-.081,.215,0,.156,.022,.089,.009);
    for(let k=0;k<6;k++)a.box(steel,-.137+k*.022,.229,0,.007,.005,.068);
    for(const side of [-1,1]){
      const z=side*.073;
      a.box('#eff2dd',0,.103,z,.453,.01,.005);
      a.box(ink,.172,.12,z,.067,.143,.007);
      a.box('#82a7bb',.172,.149,z+side*.004,.058,.061,.005);
      a.box('#bec0ba',.172,.12,z+side*.008,.006,.141,.003);
      a.box('#608093',-.127,.175,z-.005*side,.063,.009,.002);
      a.box('#608093',-.043,.175,z-.005*side,.063,.009,.002);
      a.box(ink,.215,.174,side*.083,.019,.033,.018);
    }
    a.box(cream,.231,.147,0,.006,.009,.127);
    a.box('#323937',.231,.078,0,.008,.026,.081);
    for(let j=0;j<6;j++)a.box(steel,.236,.078,-.031+j*.013,.006,.018,.004);
  }
  for(let j=0;j<(bus?5:2);j++)a.box(c,(bus?-.161:-.028)+j*(bus?.083:.077),bus?.165:.125,0,.008,.06,.136);
  for(const s of [-1,1]) {
    a.box('#fff7c6',width*.5,.075,.045*s,.008,.019,.028);
    a.box('#bf3517',-width*.5,.081,.052*s,.008,.026,.019);
    a.box(steel,0,.057,.073*s,width*.93,.011,.005);
    for(const f of [-1,1]) {
      a.tube('#1a2329',f*width*.303,.039,.07*s,.038,.027,Math.PI/2);
      a.tube(steel,f*width*.303,.039,.085*s,.022,.007,Math.PI/2);
      a.tube(cream,f*width*.303,.039,.09*s,.008,.004,Math.PI/2);
    }
  }
  a.box(ink,width*.5,.059,0,.011,.021,.041);
  return a.finish(.2);
}

function tree(a,x,z,r) {
  a.tube('#916242',x,.11*r,z,.021*r,.22*r);
  for(let k=0;k<14;k++){
    const angle=k*2.4, rad=.098*r*Math.sqrt(1-(k/14)**2);
    a.ball(['#337455','#659635','#38673f','#94aa49'][k%4],
      x+rad*Math.cos(angle),(.193+.011*k)*r,z+rad*Math.sin(angle),.069*r,.085*r,.068*r);
  }
}

export async function createClimateField(bench,model,quest,targets,highlights) {
  const streets=quest==='human-activities'||quest==='climate-plan';
  const [car,bus]=await Promise.all([
    streets?exhibitMesh(bench,'hatchback'):null,
    quest==='climate-plan'?exhibitMesh(bench,'city-bus'):null,
  ]);
  const fleet={car,bus};
  const root=part(bench.scene,'ClimateField');
  bench.owned.push(root);
  const node=id=>model.getObjectByName(id);
  const parts=new Map(),updates=[];
  function control(mesh,id,w,h,d) {
    const group=part(root,'Control_'+id);
    group.position.copy(mesh.position);mesh.position.set(0,0,0);
    group.add(mesh);
    bench.preparePart(group,id,targets,highlights);
    if(w)bench.addGrabHitbox(group,w,h,d,id,targets);
    parts.set(id,group);
    return group;
  }
  function label(parent,x,y,z,w,h,text,background=ink,rot=-Math.PI/2) {
    const plaque=bench.createPlaque(text,background,0,0,0,w,h,rot,32);
    parent.add(plaque.mesh);plaque.mesh.position.set(x,y,z);
    let last=text;
    return (next,bg=background)=>{
      if(last!==next){plaque.update(next,bg);last=next;}
    };
  }
  const field=assembly(root,'SurveyPlatform');
  // Portable field base, machined rails, corner bolts and specimen rests.
  field.round('#91684c',0,.022,-.93,2.984,.056,.84,.024);
  field.round('#244952',0,.061,-.96,2.966,.038,.77,.017);
  for(const s of [-1,1]) {
    field.box('#a6ada2',s*1.473,.079,-.297,.026,.02,2.05);
    for(const z of [-1.28,.69])field.tube('#e1cb9a',s*1.47,.083,z,.024,.018);
  }
  field.box('#668995',0,.08,.729,2.91,.018,.016);
  if(quest!=='rising-sea'){
    for(const o of model.children.filter(o=>o.position.z===.47))
      field.round('#557880',o.position.x,.117,.47,.329,.084,.222,.016);
  }
  let selected='', shadeBar,shadeRoll,dial,traffic=[], screen;
  if(quest==='climate-records'){
    const a=assembly(root,'StevensonScreen',-1,.08,-.774);
    for(const i of [-1,1])for(const j of [-1,1])
      a.box(cream,i*.222,.241,j*.154,.03,.482,.028);
    for(const y of [.173,.495,.538])a.box('#fffdf1',0,y,0,.534,.026,.403);
    for(let j=0;j<9;j++){
      const y=.205+j*.032;
      for(const i of [-1,1])a.box('#fbf6e6',i*.222,y,0,.046,.016,.322,0,0,i*.45);
      a.box('#e7eeee',0,y,-.155,.44,.015,.048,.45);
    }
    for(const i of [-1,1]){
      a.box(steel,i*.083,.329,-.045,.068,.268,.034);
      a.tube(cream,i*.083,.33,-.02,.012,.231);
      a.tube(i>0?'#2f6c9a':'#b04339',i*.083,.288,-.007,.005,.144);
      a.ball(ink,i*.083,.213,-.009,.011,.013,.011);
      for(let j=0;j<16;j++)a.box(ink,i*.083+.023,.248+.012*j,-.021,j%5?.01:.02,.002,.006);
    }
    a.finish();
    const door=assembly(root,'LouverDoor',-1.224,.424,-.59);
    for(let j=0;j<9;j++)door.box('#fff8e6',.222,(j-4)*.031,0,.44,.018,.044,-.46);
    for(const i of [0,.444])door.box(cream,i,0,.004,.027,.288,.039);
    door.ball(brass,.418,0,.041,.026,.044,.024);
    screen=control(door.finish(),'WeatherDoor');
    bench.addGrabHitbox(screen,.452,.305,.056,'WeatherDoor',targets);targets.at(-1).position.x=.222;
    const screenName=label(root,-1,.673,-.601,.493,.106,'백엽통 · 열기',teal,-.84);
    field.box(steel,-1,.633,-.624,.021,.09,.021);
    const stand=assembly(root,'ArchiveRack');
    for(let i=0;i<3;i++){
      const x=-.335+.635*i, info=incheonDecades[i];
      stand.box('#a46739',x,.213,-.828,.585,.318,.04,-.37);
      stand.box(brass,x,.292,-.942,.051,.452,.03);
      stand.box(cream,x,.232,-.791,.544,.304,.017,-.37);
      label(root,x,.293,-.796,.495,.104,info.years,'#38586c',-.37);
      label(root,x,.177,-.747,.466,.116,info.mean.toFixed(1)+' °C',i===1?'#a4562e':'#186166',-.37);
      label(node(info.id),0,.019,0,.265,.14,info.mean.toFixed(1)+' °C','#206c77');
    }
    stand.finish();
    updates.push(s=>{
      screen.rotation.y=s.screenOpen?-1.23:0;
      screenName(s.screenOpen?'백엽통 · 닫기':'백엽통 · 열기');
    });
  }
  if(quest==='human-activities'){
    for(const id of ['SiteCar','SiteForest','SitePlant'])node(id).visible=false;
    const a=assembly(root,'Roadside');
    a.box('#49545b',-.775,.094,-.627,1.344,.026,.4);
    a.box('#898f8f',-.671,.096,-1.082,1.144,.032,.313);
    for(let i=0;i<5;i++){
      a.box(cream,-1.339+i*.29,.109,-.463,.133,.004,.013);
      if(i<4)a.box(cream,-1.188+i*.342,.114,-1.09,.01,.005,.251);
    }
    for(const z of [-.804,-.419])a.box(brass,-.775,.11,z,1.336,.005,.012);
    const sample=vehicle(fleet,root,'BaseTraffic',-1.26,.11,-.628,'#e6ba4d');
    sample.rotation.y=Math.PI;
    for(let j=0;j<3;j++){
      const id='Traffic'+j;
      const car=vehicle(fleet,root,'ParkedCar'+j,-.918+.331*j,.111,-1.081,['#3680b7','#bf572c','#369374'][j]);
      traffic.push(control(car,id,.302,.239,.222));
    }
    label(root,-1.29,.151,-1.077,.19,.14,'P','#247090');
    a.box('#91ab65',.173,.106,-.803,.464,.058,.785);
    for(let j=0;j<7;j++)tree(a,.176+Math.sin(20*j)*.102,-1.09+.087*j,.68+.26*Math.sin(j+1));
    a.round('#d6c092',.886,.227,-.798,.707,.247,.496,.019);
    for(let j=0;j<8;j++){
      a.box(ink,.616+j*.077,.23,-.545,.054,.105,.011);
      a.box(cream,.616+j*.077,.23,-.537,.055,.008,.004);
    }
    for(let j=0;j<2;j++) {
      const x=.738+j*.263;
      a.tube(steel,x,.49,-.872,.071,.35);
      for(const y of [.495,.596,.661])a.tube('#b34730',x,y,-.872,.075,.034);
      a.tube(ink,x,.68,-.872,.056,.009);
    }
    for(const x of [-.82,0,.82]){
      a.box(steel,x+.151,.315,-.3,.30,.014,.018);
      a.tube(cream,x,.334,-.30,.089,.019);
      a.tube(teal,x,.346,-.30,.073,.012);
      a.tube('#276493',x,.356,-.30,.059,.009);
    }
    a.finish();
    const probe=node('Probe');
    const handle=assembly(probe,'CO2Analyzer');
    handle.round('#f0b234',0,.02,.002,.159,.074,.193,.018);
    handle.tube(ink,0,.021,-.155,.032,.132,Math.PI/2);
    for(let j=0;j<6;j++)handle.tube(steel,0,.021,-.214+.011*j,.033,.004,Math.PI/2);
    for(const x of [-.036,0,.036])handle.tube(x?ink:teal,x,.059,.062,.013,.012);
    handle.finish(.15);
    const lcd=label(probe,0,.065,-.009,.123,.073,'칸',ink);
    updates.push((s,d,sample)=>{
      traffic.forEach((o,i)=>{
        o.position.z=d?.id==='Traffic'+i ? d.z : (s.gas.mask & (1<<i)) ? -.628 : -1.081;
      });
      lcd(sample?.site ? gasScale(s.gas.air[sample.site]) : '칸');
    });
  }
  if(quest==='climate-impacts'){
    const roofs=[];
    for(const side of [-1,1]){
      const x=side*.411;
      house(root,'TestRoof'+side,x,.086,-.848,'#bc6335');
      const a=assembly(root,'InstrumentFrame'+side,x,.08,-.848);
      a.round('#686156',0,.007,0,.604,.023,.503,.012);
      for(const dz of [-.185,.185]) {
        a.tube(steel,0,.343,dz,.009,.532,0,0,Math.PI/2);
        for(const dx of [-.251,.251])a.tube(steel,dx,.168,dz,.009,.34);
      }
      a.box('#586764',.231,.03,.224,.04,.059,.074);
      a.tube(brass,.231,.168,.146,.007,.306);
      a.finish(.18);
      roofs.push(label(root,x,.211,-.594,.351,.117,'32.0 °C',ink,-.67));
    }
    const a=assembly(root,'StripedCanvas',.171,.433,-.848);
    for(let i=0;i<16;i++)a.box(i%2?cream:teal,.015+i*.03,0,0,.03,.009,.377);
    shadeRoll=a.finish();
    const b=assembly(root,'ShadePull',.171,.451,-.848);
    b.tube(brass,0,0,0,.022,.427,Math.PI/2);
    b.tube('#bc562a',0,0,0,.041,.163,Math.PI/2);
    shadeBar=control(b.finish(),'Canopy',.108,.097,.436);
    for(const [x,id,text,c] of [[-.993,'Timer','시작',teal],[1.03,'Report','기록','#a64c23']]) {
      const watch=assembly(root,'Stopwatch'+id,x,.185,-.851);
      watch.tube(ink,0,-.034,0,.165,.129);
      watch.tube(c,0,.034,0,.154,.029);
      watch.tube(brass,0,.004,-.176,.036,.066,Math.PI/2);
      for(let j=0;j<30;j++){
        const r=tau*j/30;
        watch.box(cream,Math.sin(r)*.132,.053,-Math.cos(r)*.132,.005,.006,j%5?.014:.029,0,-r);
      }
      const clock=control(watch.finish(.26),id);
      const line=label(clock,0,.06,0,.197,.105,text,c);
      if(id==='Timer')updates.push(s=>line(s.heat.running?'멈춤':s.heat.minutes===30?'다시':s.heat.minutes?'계속':'시작'));
    }
    const dry=assembly(root,'DryField');
    for(let i=0;i<8;i++){
      const x=.612+.076*i,z=-.435+.041*Math.sin(i);
      dry.tube('#927a39',x,.22,z,.006,.184);
      for(const dir of [-1,1]) for(let j=0;j<3;j++)
        dry.ball(j?'#89914a':'#b28840',x+.025*dir,.19+.046*j,z,.044,.008,.013,0,0,-.64*dir);
    }
    for(let j=0;j<37;j++){
      const r=j*tau/37;
      dry.ball(j%3?'#9e896a':'#766c60',-.88+.311*Math.sin(r),.159,-.346+.112*Math.cos(r),.036,.02+.016*Math.cos(3*j),.025);
    }
    dry.finish();
    updates.push((s,d)=>{
      const f=(d?.id==='Canopy'?d.shade:s.heat.shade)/100;
      shadeRoll.scale.x=Math.max(.001,f);
      shadeRoll.visible=f>0;
      shadeBar.position.x=.171+.48*f;
      const {left,right}=heatTemperatures(s.heat);
      roofs[0](left.toFixed(1)+' °C');roofs[1](right.toFixed(1)+' °C');
    });
  }
  if(quest==='climate-plan'){
    const town=assembly(root,'TownBlocks');
    town.box('#5d6368',-.95,.095,-.794,.856,.029,.594);
    for(let i=0;i<5;i++)town.box(cream,-1.289+i*.164,.114,-.752,.081,.004,.013);
    town.box('#a1b273',-.063,.097,-.731,.773,.034,.684);
    tree(town,.178,-.894,.9);tree(town,-.312,-.992,.81);
    town.round('#928464',.908,.099,-.747,.961,.037,.686,.014);
    const bus=vehicle(fleet,root,'BusService',-.924,.112,-.907,'#da9b42',true);
    label(bus,0,.083,.092,.106,.038,'마을 버스',ink,0);
    node('Bus').children.filter(o=>o.position.y>.02).forEach(o=>{o.visible=false;});
    const busCard=vehicle(fleet,node('Bus'),'BusMiniature',0,.022,0,'#da9b42',true);
    busCard.scale.setScalar(.56);
    const cars=[-1.167,-.723].map((x,i)=>vehicle(fleet,root,'Commute'+i,x,.113,-.634,i?'#568194':'#b34e32'));
    const shade=assembly(root,'PlazaAwning',-.074,.113,-.658);
    for(const s of [-1,1])for(const j of [-1,1])shade.tube(steel,s*.196,.146,j*.121,.011,.29);
    for(let i=0;i<10;i++)shade.box(i%2?teal:cream,-.215+.048*i,.29,0,.048,.02,.335);
    const canopy=shade.finish();
    for(const x of [-.188,.036]){
      town.box('#844421',x,.174,-.639,.166,.023,.06);
      for(const sign of [-1,1])town.box(steel,x+sign*.064,.133,-.639,.012,.067,.032);
    }
    const hall=house(root,'HallLights',.635,.119,-.828,'#aa724e');
    const room=house(root,'CoolingHall',1.129,.119,-.828,teal);
    const light=assembly(root,'LightWindows');
    for(const side of [-1,1])light.box('#ffd871',.635+.142*side,.224,-.659,.088,.086,.005);
    const lit=light.finish();
    const shadeSign=label(room,0,.29,.13,.421,.114,'쉼터 개방',teal,-.51);
    const coins=Array.from({length:PLAN_BUDGET},(_,i)=>{
      const coin=assembly(root,'BudgetCoin'+i,-.532+i*.266,.143,-.292);
      coin.tube('#b67524',0,0,0,.095,.027);
      coin.tube('#ffd55a',0,.015,0,.083,.01);
      coin.box('#976823',0,.023,0,.012,.005,.094);
      coin.box('#976823',0,.023,.041,.039,.005,.012);
      return coin.finish(.46);
    });
    town.finish();
    for(const [id,x,w] of [['Bus',-.947,.819],['Shade',-.065,.716],['Power',.635,.452],['Shelter',1.129,.458]]){
      const p=part(root,'Visit'+id,x,.248,-.759);
      bench.addGrabHitbox(p,w,.394,.563,'Visit'+id,targets);
      parts.set('Visit'+id,p);
      label(root,x,.131,-.433,w*.84,.096,planCards[id].name,'#395264',-.99);
    }
    updates.push(({entries})=>{
      bus.visible=!!entries.Bus;
      cars.forEach(o=>o.visible=!bus.visible);
      canopy.visible=!!entries.Shade;
      lit.visible=!entries.Power;
      shadeSign(entries.Shelter?'쉼터 개방':'회관 별관',entries.Shelter?teal:ink);
      coins.forEach((o,i)=>o.visible=i<PLAN_BUDGET-planCost(entries));
    });
  }
  if(quest==='rising-sea'){
    for(const [i,id] of ['Walk','House','Hall'].entries()){
      const ledge=node(id);
      const gauge=assembly(ledge,'CoastScale'+id,-.301,0,.093);
      gauge.box(cream,0,.457-ledge.position.y,0,.043,.055,.02);
      gauge.box(steel,0,(.46-ledge.position.y)/2,0,.032,.46-ledge.position.y,.018);
      for(let j=0;j<=14;j++){
        const y=.08+.025*j-ledge.position.y;
        if(y>=0)gauge.box(j===0||j===2||j===4?brass:ink,-.003,y,.013,j%2?.017:.026,.005,.01);
      }
      gauge.finish();
      label(ledge,-.277,.494-ledge.position.y,.1,.183,.076,[3,7,12][i]+' cm',ink,-.51);
      if(i){
        for(const obj of ledge.children)if(/^Detail/.test(obj.name)&&obj.position.y>0)obj.visible=false;
        house(ledge,'Shore'+id,0,.001,-.189,i===1?'#bd6144':teal).scale.setScalar(.765);
      }
    }
    const controlBase=assembly(root,'HeaterDial',-.584,.161,.262);
    controlBase.tube(ink,0,-.03,0,.113,.082);
    controlBase.tube('#bbbeb1',0,.024,0,.098,.027);
    controlBase.box('#bd5124',0,.049,-.045,.021,.016,.091);
    dial=controlBase.finish(.23);
    control(dial,'Heating',.224,.156,.212);
    const w=label(root,-.574,.165,.363,.212,.071,'15 W',teal,-.83);
    updates.push((s,d)=>{
      const watts=d?.id==='Heating'?d.watts:s.coastal.watts;
      dial.rotation.y=2.3-4.6*watts/15;
      w(watts+' W');
    });
  }
  field.finish();
  let drag=null;
  function start(id,ray,s){
    if(s.plan) selected='';
    if(!parts.has(id))return false;
    const obj=parts.get(id);
    const plane=new THREE.Plane(v(0,1,0),-obj.position.y);
    const point=ray.ray.intersectPlane(plane,v(0,0,0));
    if(!point)return false;
    drag={id,plane,point,original:obj.position.clone(),z:obj.position.z,
      initial:s.heat?.shade??s.coastal?.watts,shade:s.heat?.shade,watts:s.coastal?.watts};
    return true;
  }
  function move(ray){
    if(!drag)return;
    const p=ray.ray.intersectPlane(drag.plane,v(0,0,0));
    if(!p){drag.invalid=true;return;}
    const dx=p.x-drag.point.x,dz=p.z-drag.point.z;
    drag.invalid=false;
    drag.distance=Math.hypot(dx,dz);
    if(drag.id==='Canopy')drag.shade=25*THREE.MathUtils.clamp(Math.round(drag.initial/25+dx/.12),0,4);
    if(drag.id==='Heating')drag.watts=THREE.MathUtils.clamp(Math.round(drag.initial+30*(dx-dz)),0,15);
    if(drag.id.startsWith('Traffic'))drag.z=THREE.MathUtils.clamp(drag.original.z+dz,-1.13,-.56);
  }
  function finish(cancelled,s,act,hint) {
    if(!drag)return false;
    const d=drag,id=d.id;
    drag=null;
    if(cancelled||d.invalid)return true;
    const tap=(d.distance??0)<.055;
    if(id==='Heating')act({type:'watts',watts:d.watts});
    else if(id==='Canopy')act({type:'heat-shade',shade:d.shade});
    else if(id.startsWith('Traffic')){
      const bit=1<<Number(id.at(-1));
      if(tap||Boolean(s.gas.mask & bit)!==(d.z>-.853))act({car:bit});
    }else if(tap){
      if(id==='WeatherDoor')act({type:'screen'});
      if(id==='Timer')act({type:s.heat.running?'heat-pause':'heat-start'});
      if(id==='Report')act({type:'heat-record'});
      if(id.startsWith('Visit')){
        const card=planCards[id.slice(5)];
        selected='“'+planReports[card.report]+'”';
        hint(selected+' · '+card.name+'에 동전 '+card.cost+'개가 필요해요.');
      }
    }
    return true;
  }
  return {
    start,move,finish,reset(){drag=null;selected='';},busy:()=>Boolean(drag),
    update(s,sample,held) {
      for(const fn of updates)fn(s,drag,sample);
      if(held==='Probe')return '';
      if(s.gas)return '도로 '+s.gas.cars+'대 · '+gasScale(s.gas.air.Car)+' · '+(gasSettled(s.gas)?'일정':'혼합 중')+' (모형)';
      if(s.coastal)return '';
      if(s.heat) {
        const t=heatTemperatures(s.heat);
        return (drag?.shade??s.heat.shade)+'% · '+s.heat.minutes.toFixed(1)+'분 · '+t.left.toFixed(1)+' / '+t.right.toFixed(1)+' °C';
      }
      if(s.plan)return selected || '남은 동전 '+(PLAN_BUDGET-planCost(s.entries))+'개 · 마을을 눌러 주민 의견 듣기';
      if(s.screenOpen)return '백엽통 · 직사광선을 막고 공기는 통해요';
      return '인천 · 10년 평균  '+incheonDecades.map(p=>p.mean.toFixed(1)).join(' → ')+' °C';
    }
  };
}
