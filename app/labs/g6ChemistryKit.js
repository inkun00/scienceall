import { exhibitMesh } from './toolModel.js';
import * as T from 'three';
import { finishTray } from './g5FieldKit.js';
import { ink,steel,cream,orange,graphite,fit,collar,block,soft,cylinder,lathe,
  group,glass,cable,texture,decal,lettering,lcd,copies } from './precisionParts.js';
import * as s from '../physics/g6Term1AUnit3d.js';

const top=-Math.PI/2,teal=0x27736c,clear=0xd9f3f5;
const array=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const clearForm=(g,keep)=>g.children.slice().forEach(m=>{if(m!==keep)g.remove(m);});
const sphere=(p,r,x,y,z,c)=>fit(p,new T.SphereGeometry(r,28,18),c,x,y,z,.08);

function scale(bench,p,x,y,z,w,h,max,step,unit='mL'){
  return decal(bench,p,x,y,z,w,h,(g,W,H)=>{
    g.textBaseline='middle';g.fillStyle='#193949';g.strokeStyle='#edf7f5';
    g.font='bold 64px sans-serif';
    for(let i=1;i<=max;i++){
      const y=H*(1-i/max);
      const major=i%step===0;
      g.fillRect(0,y-3,major?W*.32:W*.17,6);
      if(major){
        g.lineWidth=7;
        const text=String(i)+(i===max?' '+unit:'');
        g.strokeText(text,W*.373,Math.max(35,y),W*.62);
        g.fillText(text,W*.373,Math.max(35,y),W*.62);
      }
    }
  },0,314,1216);
}
function vessel(bench,node,i,q) {
  const cup=node('Cup'+i),liquid=node('Liquid'+i),mix=q==='mixing',lake=q==='acidification';
  clearForm(cup,liquid);
  const r=lake?.416:.26,h=lake?.21:.4;
  // Form a continuous glass wall with a rolled lip and drawn pouring spout.
  const vessel=glass(lathe(cup,[[0,.002],[r-.021,.002],[r-.008,.007],[r,.017],
    [r,h-.013],[r+.005,h-.005],[r+.004,h],[r-.004,h],[r-.009,h-.01],
    [r-.009,.031],[r-.018,.022],[0,.022]],clear,.16),lake?.095:.14);
  if(!lake){
    const pos=vessel.geometry.attributes.position;
    for(let j=0;j<pos.count;j++){
      const x=pos.getX(j),z=pos.getZ(j),y=pos.getY(j);
      if(x>.199&&y>.27){
        const amount=.05*Math.exp(-(z*z)/.0034)*(y-.27)/.13;
        pos.setXYZ(j,x+amount,y+amount*.14,z);
      }
    }
    vessel.geometry.computeVertexNormals();
    const marks=mix?40:30;
    const height=mix?.355:.27;
    scale(bench,cup,-.045,.022+height/2,r+.006,.115,height,marks,mix?5:10,mix?'mL':'');
    if(!mix){
      // The length of each interval represents 5 mL of a 150 mL sample.
      const face=cup.children.at(-1),map=face.material.map,g=map.image.getContext('2d');
      g.clearRect(0,0,314,1216);
      g.fillStyle='#203846';g.font='bold 68px sans-serif';
      for(let j=1;j<=30;j++){
        const y=1216*(1-j/30),main=j%10===0;
        g.fillRect(0,y,main?88:j%2?33:56,6);
        if(main){
          g.strokeText(j*5+(j===30?' mL':''),110,Math.max(36,y),199);
          g.fillText(j*5+(j===30?' mL':''),110,Math.max(36,y),199);
        }
      }
    }
    lettering(bench,cup,.091,.197,r-.006,.095,.042,mix?'40 mL':'200 mL',0,'#173745','#edfdf197').rotation.y=.34;
    const film=glass(collar(cup,r-.022,.292,0xefffff,.004),.51);
    film.name='Meniscus'+i;
  }else collar(cup,r,.201,0xbed4d3);
  collar(cup,r-.01,.019,0x7aa5ac,.005);
  liquid.material=liquid.material.clone();
  Object.assign(liquid.material,{transparent:true,opacity:lake?.24:q==='carbonate'?.265:.58,depthWrite:false,roughness:.18});
  liquid.scale.x=liquid.scale.z=lake?.395:.239;
  liquid.renderOrder=2;
}
function indicators({bench,root,node,action}){
  const pip=node('Dropper');
  clearForm(pip);
  glass(lathe(pip,[[.007,0],[.013,.026],[.021,.069],[.023,.249],[.032,.278],[.032,.308],
    [.024,.308],[.017,.257],[.016,.068],[.004,0]],clear,.12),.43);
  const charge=cylinder(pip,0,.172,0,.016,.226,0x729458,.03);
  const bulb=group(pip,0,.279,0);
  lathe(bulb,[[.028,0],[.047,.011],[.061,.048],[.065,.092],[.055,.133],[.035,.152],[0,.158]],teal,.02);
  for(let i=0;i<4;i++)collar(bulb,.064,.062+i*.011,0x328e82,.0037);
  collar(pip,.036,.285,graphite,.005);
  for(let i=0;i<10;i++)collar(pip,.023,.061+i*.021,ink,i%5?.0007:.0018);
  lettering(bench,pip,0,.248,.025,.052,.024,'1 mL',0);
  const tint=[0x56887a,0xfbfaf2,0x875bb0],caps=[];
  s.indicatorBottles.forEach((x,i)=>{
    const body=group(root,x,.08,.468,'Agent'+i);
    const bottle=lathe(body,[[0,0],[.092,0],[.102,.01],[.102,.141],[.092,.156],[.053,.181],[.049,.188],[.049,.201],[0,.201]],0x633113,.23);
    bottle.material.roughness=.23;
    cylinder(body,0,.092,0,.103,.096,cream,.04);
    const cap=cylinder(body,0,.217,0,.062,.055,tint[i],.05);
    copies(body,new T.CylinderGeometry(.003,.003,.046,6),array(24,j=>[.061*Math.sin(j*Math.PI/12),.216,.061*Math.cos(j*Math.PI/12),tint[i]]));
    caps.push([cap,collar(body,.104,.015,orange)]);
    lettering(bench,body,0,.094,.106,.168,.07,['BTB','페놀프탈레인','양배추'][i]);
    lettering(bench,root,x,.087,.648,.311,.071,s.pipetteAgent[i],top,'#ffffff','#20455a');
    action(body);
  });
  const well=group(root,s.rinseCenter[0],.08,s.rinseCenter[1]);
  glass(cylinder(well,0,.10,0,.152,.20,clear),.2);
  glass(cylinder(well,0,.074,0,.136,.13,0x6eb4db),.36);
  collar(well,.149,.198,steel);
  lettering(bench,root,s.rinseCenter[0],.088,.666,.32,.062,'헹굼 물',top,'#ffffff','#1d5664');
  // Visible dye front and an expanding surface ring on impact.
  const ripples=array(9,()=>{
    const front=glass(sphere(root,1,0,0,0,clear),.46);
    const ring=glass(collar(root,1,0,0xe6fbff,.026),.69);
    front.renderOrder=ring.renderOrder=4;
    return {front,ring};
  });
  return a=>{
    const k=s.pipetteAgent.indexOf(a.indicatorName);
    charge.material.color.setHex(a.contaminated?0xac6a40:tint[k]);
    const h=.224*a.remaining/s.dropCount;
    charge.scale.y=h/.226;charge.position.y=.037+h/2;
    charge.visible=h>0;
    bulb.scale.y=1-a.pulse[0];
    caps.forEach(([,m],i)=>{m.visible=i===k;});
    ripples.forEach(({front,ring},i)=>{
      const dye=a.spread.at(-1-i);
      front.visible=ring.visible=!!dye;
      if(!dye)return;
      const t=(a.time-dye.time)/1.5,c=node('Cup'+dye.i).position;
      const x=c.x+(dye.x-c.x)*(1-t),z=c.z+(dye.z-c.z)*(1-t),r=.016+.19*t;
      ring.position.set(x,.375,z);ring.scale.setScalar(r);
      ring.material.opacity=.81*(1-t)**3;
      front.position.set(x,.36-.146*t,z);front.scale.set(r,.012+.077*t,r);
      front.material.color.set(dye.color);front.material.opacity=.54*(1-t);
    });
  };
}
function balances({bench,root,node,action}){
  const cap=group(root,0,.08,.42,'CapLever');
  soft(cap,0,.061,0,.325,.122,.288,ink);
  const button=cylinder(cap,0,.14,0,.099,.049,orange,.15);
  collar(cap,.106,.122,steel);
  lettering(bench,root,0,.085,.652,.392,.079,'풍선 덮개',top,'#ffffff','#193d4c');
  action(cap);
  const readings=[],valves=[];
  for(const [i,x] of [-.68,.68].entries()){
    const body=group(root,x,.081,-.2);
    soft(body,0,.002,.061,.678,.027,.733,0x778281,.015);
    collar(body,.291,.012,steel,.007);
    soft(body,0,.04,.357,.632,.069,.184,0xd4d6cd);
    readings.push(lcd(bench,body,0,.103,.386,.381,.089,-.877));
    for(const side of [-1,1])cylinder(body,side*.255,.081,.363,.027,.016,side>0?teal:orange);
    const rock=node('Chalk'+i);
    clearForm(rock);
    const form=new T.DodecahedronGeometry(1,3),u=form.attributes.position;
    for(let j=0;j<u.count;j++){
      const a=new T.Vector3().fromBufferAttribute(u,j);
      a.multiplyScalar((.76+.055*Math.sin(14*a.z+3*a.x)*Math.sin(8*a.y)) /
        Math.max(Math.abs(a.x),Math.abs(a.y),Math.abs(a.z))**.72);
      u.setXYZ(j,a.x*.061,a.y*.047,a.z*.053);
    }
    form.computeVertexNormals();
    const grain=fit(rock,form,0xf5e9d2,0,0,0,.01);
    grain.material.roughness=.97;
    const pores=array(117,j=>{
      const a=Math.cos(2.4*j)*Math.sqrt(j/117),b=Math.sin(2.4*j)*Math.sqrt(j/117);
      const x=.045*a,y=.036*b,z=.039*Math.sqrt(1-a*a-b*b);
      return [x,y,z,0xd3c8b1,.9,1.1,1];
    });
    copies(rock,new T.IcosahedronGeometry(.0025),pores,.02);
    const seal=group(root,x,.479,-.2);
    cylinder(seal,0,.008,0,.265,.022,0xc6817b);
    collar(seal,.259,.009,0x925645,.008);
    cylinder(seal,0,.04,0,.039,.06,0xcb726b);
    valves.push(seal);
  }
  return (a)=>{
    button.position.y=a.capped?.127:.144;
    button.material.color.setHex(a.capped?0x48aa7b:orange);
    readings.forEach((write,i)=>{
      write(a.masses[i].toFixed(2)+' g');
      valves[i].visible=a.capped;
    });
  };
}
function dispensers({bench,root,node}){
  const levels=[],displays=[];
  for(const [i,x] of [-.83,.83].entries()){
    node(i?'Detail17':'Detail10').visible=false;
    const c=i?0x259ab4:0xe8a447;
    const stand=group(root,x,.079,-.2);
    soft(stand,0,.025,0,.523,.05,.444,ink);
    cylinder(stand,0,.292,-.131,.019,.556,steel);
    for(const y of [.213,.422]){
      soft(stand,0,y,-.105,.21,.028,.112,steel);
      cylinder(stand,.104,y,-.108,.025,.044,graphite).rotation.z=Math.PI/2;
    }
    const body=node('Barrel'+i),plunger=node('Piston'+i);
    clearForm(body);clearForm(plunger);
    // The black lower edge is the volume reference. With the plunger
    // retracted, air above the remaining fluid is visible in the barrel.
    glass(cylinder(body,0,.134,0,.079,.276,0xbbdeec),.21);
    collar(body,.077,.014,steel);collar(body,.079,.273,steel);
    cylinder(body,0,-.015,0,.024,.056,c);
    soft(body,0,.273,0,.24,.017,.15,cream,.007);
    scale(bench,body,.029,.139,.083,.083,.25,25,5);
    const m=cylinder(body,0,.139,0,.067,.25,c,.04);
    glass(m,.69);levels.push(m);
    cable(root,[[x,.193,-.2],[x,.151,-.2],[x*.82,.14,-.2],[x*.62,.26,-.2],
      [x*.51,.516,-.2],[x*.31,.6,-.2],[x*.16,.589,-.2],[x*.16,.54,-.2]],.018,0xa3cad1,.21);
    cylinder(root,x*.16,.549,-.2,.022,.042,c);
    block(plunger,0,-.082,0,.068,.17,.016,cream);
    block(plunger,0,-.082,0,.016,.17,.068,cream);
    cylinder(plunger,0,-.173,0,.065,.026,0x1e2c39);
    collar(plunger,.065,-.181,graphite,.004);
    cylinder(plunger,0,.009,0,.124,.033,c,.13);
    collar(plunger,.115,.027,cream,.003);
    lettering(bench,plunger,0,.026,0,.181,.079,i?'염기성':'산성',top);
    soft(stand,0,.049,.129,.436,.087,.18,0x477080);
    displays.push(lcd(bench,stand,0,.139,.174,.33,.091,-1.02));
    lettering(bench,stand,0,.055,.222,.226,.044,'누적 분주',0,'#ffffff','#214151');
  }
  return a=>levels.forEach((level,i)=>{
    const dose=i?a.baseMl:a.acidMl;
    level.visible=dose<25;
    level.scale.y=1-dose/25;
    level.position.y=.014+.125*level.scale.y;
    displays[i](dose+' mL');
  });
}
function brushKit({bench,node}){
  const soaps=[],stains=[],bristles=[];
  for(const [i,id] of ['Cleaner0','Cleaner1'].entries()){
    const c=i?0x2dabae:0xdc9640;
    const pump=node(id);clearForm(pump);
    const pad=group(pump,0,.012,0);
    cylinder(pad,0,.029,0,.101,.039,cream);
    const hairs=copies(pad,new T.CylinderGeometry(.006,.004,1,5),array(84,j=>{
      const a=2.4*j,r=.101*Math.sqrt(j/84);
      return [r*Math.cos(a),0,r*Math.sin(a),[0xd6d5ba,0xc4b993,0x9f8959][j%3],1,.031,1,0,a,.07];
    }),0);
    bristles.push({pad,hairs});
    const handle=group(pump,0,.058,0);
    glass(lathe(handle,[[0,0],[.085,0],[.102,.018],[.099,.126],[.08,.169],[.05,.187],[0,.187]],clear),.30);
    const fill=cylinder(handle,0,.063,0,.092,.108,c,.08);
    cylinder(handle,0,.128,0,.018,.24,cream);
    collar(handle,.098,.017,steel);
    collar(handle,.098,.124,ink,.011);
    const press=group(handle,0,.172,0);
    cylinder(press,0,0,0,.069,.071,ink);
    const rubber=sphere(press,.084,0,.023,0,c);rubber.scale.y=.42;
    lettering(bench,handle,0,.079,.108,.145,.081,i?'세제':'식초',0,'#112933','#fef9dc');
    soaps.push({fill,press});
    const surface=node(i?'Detail23':'Detail1');
    surface.material=surface.material.clone();
    surface.material.color.setHex(i?0xe7dfcd:0xa3bdc1);
    const stain=node('Stain'+i);clearForm(stain);
    const cells=s.stainCells();
    const stainMesh=copies(stain,new T.IcosahedronGeometry(1,1),cells.map(({x,z},k)=>
      [x,.003,z,(i?[0x966021,0xb47625,0xae5a1b]:[0xf5edc4,0xe6dfd1,0xfff3db])[k%3]]),.02,i?.17:.91);
    stains.push(stainMesh);
  }
  const temp=new T.Object3D();
  const version=[-1,-1];
  return a=>soaps.forEach(({fill,press},i)=>{
    const h=1-a.brushLoad[i]/s.brushCapacity;
    fill.visible=h>0;
    press.position.y=.172-.12*a.pulse[i];
    fill.scale.y=h;fill.position.y=.009+.054*h;
    const p=node('Cleaner'+i).position;
    const onTile=Math.abs(p.z+.2)<.295&&Math.abs(Math.abs(p.x)-.68)<.42;
    const length=onTile?T.MathUtils.clamp(p.y-.16+.03,.031,.096):.034;
    bristles[i].hairs.scale.y=length/.031;
    bristles[i].hairs.position.y=.016-length/2;
    if(version[i]===a.stains[i])return;
    version[i]=a.stains[i];
    const part=stains[i];
    a.residue[i].forEach(({x,z,remaining},k)=>{
      const r=Math.sqrt(remaining);
      temp.position.set(x,.002,z);
      temp.scale.set(.033*r,(.004+.003*Math.cos(19*k))*r,.024*r);
      temp.rotation.y=.26*Math.cos(13*k);temp.updateMatrix();part.setMatrixAt(k,temp.matrix);
    });
    part.instanceMatrix.needsUpdate=true;
    part.visible=a.stains[i]>0;
  });
}
function pondKit({bench,node,root,action}){
  const valve=group(root,...s.acidValve,'Valve');
  cylinder(valve,0,.049,0,.123,.098,ink);
  cylinder(valve,0,.107,0,.048,.037,brass);
  const wheel=soft(valve,0,.14,0,.225,.042,.055,orange,.018);
  cylinder(valve,0,.161,0,.022,.011,steel);
  lettering(bench,root,s.acidValve[0],.088,.668,.417,.072,'유입 밸브',top,'#ffffff','#173649');
  action(valve);
  const chip=group(root,...s.limestoneHome,'Limestone');
  const rock=fit(chip,new T.DodecahedronGeometry(1,2),0xded6af,0,0,0,.02);
  rock.scale.set(.093,.041,.077);
  const map=texture(bench,256,256,(g,w,h)=>{
    g.fillStyle='#f9f4e6';g.fillRect(0,0,w,h);
    for(let j=0;j<4400;j++){
      const x=Math.sin(613.2*j),y=Math.cos(41.9*j);
      g.fillStyle=['#62392376','#dcb15793','#47392947'][j%3];
      g.fillRect((x+1)*127,(y+1)*127,2,1.6);
    }
  });
  rock.material.map=map;rock.material.bumpMap=map;rock.material.bumpScale=.01;
  lettering(bench,root,s.limestoneHome[0],.088,.668,.315,.072,'석회석',top,'#ffffff','#173649');
  const inlet=node('Inlet'),probe=node('Probe');
  clearForm(inlet);clearForm(probe);
  cable(inlet,[[-.13,.016,0],[-.13,.242,0],[-.122,.301,0],[-.063,.317,0],
    [-.004,.293,0],[0,.241,0],[0,.17,0]],.038,0x62949e,.22);
  cylinder(inlet,0,.192,0,.044,.042,graphite);
  cylinder(inlet,-.13,.055,0,.048,.071,steel);
  for(let j=0;j<4;j++)cylinder(inlet,-.13,.103+j*.021,0,.043,.008,ink);
  soft(probe,0,.318,0,.163,.182,.076,teal,.021);
  const display=lcd(bench,probe,0,.339,.043,.124,.057,0);
  lettering(bench,probe,0,.272,.043,.083,.035,'물의 성질',0,'#ffffff');
  cylinder(probe,0,.138,0,.023,.213,graphite);
  collar(probe,.024,.061,steel,.005);
  glass(sphere(probe,.023,0,.026,0,0xb9e2fc),.46);
  cylinder(probe,0,.038,0,.008,.046,0xe8cd68);
  for(let i=0;i<2;i++){
    const p=node('Cup'+i);
    const stones=array(93,k=>{
      const a=k*2.4,r=.348*Math.sqrt(k/93);
      return [r*Math.cos(a),.021,r*Math.sin(a),[0x826e51,0x9e9d89,0x75876d,0xb8ac8e][k%4],
        .029+.012*Math.cos(k),.013,.027,0,a];
    });
    copies(p,new T.DodecahedronGeometry(1),stones,.04);
    for(const side of [-1,1]){
      const plant=group(p,side*.257,.022,-.216);
      const leaves=array(15,k=>[.041*Math.sin(k),.038,.03*Math.cos(k),[0x4a7746,0x7f9b38][k%2],
        .009,.061+.013*Math.sin(k*4),.006,.25*Math.sin(k),0,.57*Math.cos(k)]);
      copies(plant,new T.IcosahedronGeometry(1,1),leaves,.02);
    }
  }
  return a=>{
    wheel.rotation.y=a.inletActive?0:Math.PI/2;
    wheel.material.color.setHex(a.inletActive?0x3ad29d:orange);
    chip.visible=a.doseLake<0;
    display(a.reading?.ready?s.lakeObservation(a.reading.pH,true):'—');
  };
}
const brass=0xb38b42;
export async function assembleChemistryKit(bench,root,node,q,action){
  finishTray(bench,node('Tray'),root);
  for(let i=0;i<3;i++)if(node('Cup'+i))vessel(bench,node,i,q);
  const make={indicator:indicators,carbonate:balances,mixing:dispensers,'daily-use':brushKit,acidification:pondKit}[q];
  const render=make({bench,root,node,action});
  if(q==='carbonate'||q==='acidification'){
    const sample=await exhibitMesh(bench,'limestone');
    if(sample && q==='carbonate'){
      // Identical specimen and 100 x 75 x 84 mm contact box on both pans.
      for(const id of ['Chalk0','Chalk1'])node(id).clear().add(sample.clone());
    } else if(sample){
      sample.scale.set(.168/.1,.074/.075,.128/.084);
      node('Limestone').clear().add(sample);
    }
  }
  return render;
}
