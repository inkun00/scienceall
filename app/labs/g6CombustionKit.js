import { exhibitMesh } from './toolModel.js';
import * as T from 'three';
import {ink,steel,cream,orange,graphite,block,soft,cylinder,lathe,group,glass,collar,
  fit,lettering,lcd,decal,copies,cable,texture} from './precisionParts.js';
import {specimens,bell,products,grid,candle,bottles,terminals,tools,names,assay,fullFuel,
  deck,clamp,wattLabel,oxygenLabel} from '../physics/combustionReadings.js';
import {mountSamples} from './g6CombustionSamples.js';

const {sin,cos,PI:pi}=Math;
const deg=pi/180,top=-pi/2,brass=0xbf8f43,teal=0x208078,red=0xc53538;
const bead=(p,x,y,z,r,c)=>fit(p,new T.SphereGeometry(r,26,18),c,x,y,z,.1);
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
function bed(bench,p){
  const tray=soft(p,0,-.032,0,3.026,.071,2.346,0x455662,.029,.54);
  tray.name='Tray';
  const mat=soft(p,0,-.0245,0,2.946,.049,2.263,0x244859,.02,.06);
  tray.position.y=-.0365;
  mat.material.roughness=.64;
  const grain=texture(bench,128,128,(g,w,h)=>{
    g.fillStyle='#ffffff';g.fillRect(0,0,w,h);
    for(let i=0;i<w;i+=8)for(let j=0;j<h;j+=8){
      g.fillStyle='#ccc';g.fillRect(i,j,3,3);
      g.fillStyle='#dedede';g.fillRect(i+4,j+4,3,3);
    }
  });
  grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.repeat.set(13,10);mat.material.map=grain;
  const studs=[];
  for(const s of [-1,1]){
    block(p,0,.001,1.102*s,2.889,.002,.008,brass);
    block(p,s*1.442,.001,0,.008,.002,2.211,brass);
    for(const a of [-1,1]){
      studs.push([1.479*s,0,a*1.135,steel,.021,.011,.021]);
      block(p,1.479*s,.006,a*1.135,.035,.003,.004,graphite).rotation.y=.77;
    }
  }
  copies(p,new T.CylinderGeometry(1,1,1,24),studs,.53,.33);
}
function shadow(bench,p,r=.34){
  const blob=decal(bench,p,0,.002,0,r*2,r*2,(g,w)=>{
    const col=g.createRadialGradient(w/2,w/2,w*.11,w/2,w/2,w/2);
    col.addColorStop(0,'#040512af');col.addColorStop(.63,'#04071360');col.addColorStop(1,'#04070b00');
    g.fillStyle=col;g.fillRect(0,0,w,w);
  },top,128,128);
  blob.renderOrder=0;
  return blob;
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
function slideClamp(root,tool,high,r){
  const rail=group(root,0,.046,-1.04);
  block(rail,0,0,0,2.62,.065,.072,steel,.51);
  block(rail,0,.031,0,2.574,.009,.041,ink);
  const foot=group(rail,0,0,0);
  soft(foot,0,.044,0,.159,.076,.158,graphite);
  const upright=cylinder(foot,0,0,0,.028,1,steel,.68);
  const clampHead=group(foot,0,0,0);
  soft(clampHead,0,0,0,.127,.096,.121,teal);
  const arm=cylinder(clampHead,0,0,0,.019,1,steel,.63);
  arm.rotation.x=pi/2;
  collar(tool,r,high,brass,.012);
  soft(tool,0,high,-r,.09,.057,.064,graphite);
  return pos=>{
    foot.position.x=pos.x;
    const h=high+pos.y-rail.position.y;
    upright.scale.y=h;upright.position.y=h/2;
    clampHead.position.y=h;
    const d=pos.z-rail.position.z-r;
    arm.scale.y=d;arm.position.z=d/2;
  };
}
function probeBody(bench,p,oxygen=false){
  lathe(p,[[.008,.33],[.107,.33],[.113,.343],[.112,.49],[.107,.528],[.089,.546]],0x566066,.19);
  const handle=lathe(p,[[.105,.519],[.113,.54],[.112,.623],[.102,.712],[.086,.756],[.077,.822],[.07,.842]],0x218683,.06);
  handle.material.roughness=.38;
  lathe(p,[[.076,.754],[.079,.778],[.074,.93],[.068,.945],[.001,.945]],0x353d43,.21);
  for(const y of [.556,.582,.61])collar(p,.111,y,0x287a79,.003);
  soft(p,0,.72,.087,.051,.073,.012,0x173f46,.006);
  bead(p,0,.724,.095,.015,0x9ff7d5);
  lettering(bench,p,0,.438,.115,.144,.065,oxygen?'O₂':'CO₂',0,'#fff');
  lathe(p,[[.001,0],[.06,0],[.072,.011],[.072,.318],[.08,.331],[.001,.332]],0x515960,.23);
  collar(p,.071,.018,steel,.003);
  const vents=[];
  for(let i=0;i<8;i++){
    const a=i*pi/4;
    for(let j=0;j<(oxygen?1:5);j++)
      vents.push([.071*sin(a),.055+.05*j,.071*cos(a),0x08161c,.013,.018,.004,0,a,0]);
  }
  copies(p,new T.SphereGeometry(1,10,7),vents,.05,.9);
}
function fireMesh(holder){
  const outer=lathe(holder,[[.001,0],[.023,.009],[.036,.029],[.033,.055],
    [.026,.079],[.012,.114],[.005,.142],[0,.163]],0xffa526,0);
  outer.name='Flame';
  outer.material.dispose();
  outer.material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{time:{value:0}},
    vertexShader:`
      varying float h;uniform float time;
      void main(){
        h=position.y/.163;vec3 p=position;
        p.x+=h*h*(.007*sin(time*9.)+.004*cos(time*17.));
        p.z+=h*h*.005*sin(time*14.);p.y*=.978+.025*sin(time*10.3);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying float h;
      void main(){
        vec3 glow=mix(vec3(.13,.45,1.),vec3(1.,.45,.038),smoothstep(.04,.21,h));
        glow=mix(glow,vec3(1.,.94,.47),smoothstep(.19,.48,h)*(1.-smoothstep(.52,.93,h)));
        gl_FragColor=vec4(glow,.48+.42*sin(h*3.14159));
        #include <colorspace_fragment>
      }`,
  });
  outer.renderOrder=2;
  return outer;
}
function jar(bench,root,action){
  const base=group(root,candle.x,0,candle.z,'Candlestick');
  shadow(bench,base,.249);
  glass(collar(base,.377,.006,0x7de6de,.006),.76);
  cylinder(base,0,.024,0,.149,.042,graphite);
  lathe(base,[[.001,.04],[.149,.04],[.159,.063],[.144,.06],[.111,.05],[.087,.093],[.001,.093]],brass,.66);
  collar(base,.11,.069,brass,.012);collar(base,.15,.057,steel,.006);
  const wax=group(base,0,.085,0,'Wax');
  lathe(wax,[[.001,0],[.09,0],[.092,.281],[.088,.301],[.074,.304],[.058,.289],[.04,.283],[0,.281]],0xffe6c0,.016);
  glass(cylinder(wax,0,.285,0,.065,.009,0xffebb3,.03),.64);
  for(const [a,h] of [[.353,.086],[.698,.061],[1.245,.145],[3.228,.082],[5.461,.055]]){
    bead(wax,.089*cos(a),.294-h/2,.089*sin(a),.011,0xffedcd).scale.y=h/.02;
  }
  const wick=group(base,0,.38,0,'Wick');
  cable(wick,[[0,-.009,0],[0,.019,0],[.009,.048,-.002]],.006,0x292220,.016);
  const flame=group(wick,.004,.021,0,'LightCone');
  const skin=fireMesh(flame);
  const core=bead(flame,0,.043,0,.022,0xfff9a3);
  core.scale.y=1.71;core.material.emissive.setHex(0xffbc59);
  const light=new T.PointLight(0xffa74d,.2,1.42,2);
  light.position.y=.056;flame.add(light);
  const cover=action(group(root,0,0,0,'Cover'));
  vessel(cover,[[.395,.012],[.391,.023],[.372,.047],[.374,.074],[.375,.639],
    [.371,.691],[.36,.741],[.334,.784],[.303,.819],[.25,.842],[.189,.862],
    [.12,.886],[.105,.911],[.101,.978],[.128,.98],[.128,1.008],[.083,1.008]]);
  for(const [r,y,h] of [[.391,.012,.012],[.372,.05,.005],[.117,1.003,.009],[.105,.981,.006]])
    glass(collar(cover,r,y,0xdcfaff,h),.57);
  glass(cylinder(cover,0,.968,0,.078,.157,0xb9e4eb),.51);
  const lift=action(group(cover,0,1.079,0,'Lift'));
  const knob=glass(bead(lift,0,0,0,.087,0xc1f4f9),.61);
  knob.scale.y=.84;
  collar(lift,.083,-.017,brass,.007);
  const track=slideClamp(root,cover,.94,.108);
  const meter=group(root,-.696,0,-.869,'OxygenMeter');
  const sensor=group(meter,-.508,.016,-.145,'OxygenProbe');
  probeBody(bench,sensor,true);
  const socket=group(base,-.188,0,0);
  cylinder(socket,0,.005,0,.032,.01,steel);
  for(const z of [-.012,0,.012])block(socket,0,.011,z,.043,.002,.006,ink);
  soft(meter,0,.121,-.15,.679,.226,.19,graphite,.023);
  const screen=lcd(bench,meter,0,.158,-.033,.537,.157,-.497);
  lettering(bench,meter,0,.046,-.046,.246,.053,'O₂   %',0,'#99eacc');
  let time=0;
  return {render(a,dt){
    const {pos,reading:m,p}=a;
    track(pos);
    time+=dt*p.speed;
    const power=clamp((m.oxygen-14.65)/6.35,.081,1)*clamp(m.fuel/4,.1,1);
    const height=.056+.944*m.fuel/fullFuel;
    wax.scale.y=height;wick.position.y=.085+.285*height;
    flame.visible=m.lit;light.visible=m.lit;
    flame.scale.setScalar(.31+.69*power);
    skin.material.uniforms.time.value=time;
    light.intensity=m.lit?(.147+.011*sin(time*14))*power:0;
    screen(oxygenLabel(m)+' %');
  }};
}
// A separate cold finger holds a thin condensate film. Scale each
// spherical cap by the cube root of its share of the deposited mass.
function coldSurface(bench,root,i){
  const plate=group(root,i?.733:-.733,0,.928,'ColdPlate'+i);
  soft(plate,0,.044,0,.817,.077,.289,0x4f707a,.016,.46);
  soft(plate,0,.083,0,.77,.011,.252,0x355965,.005,.66);
  lettering(bench,plate,0,.09,0,.21,.08,i?'후':'전',top,'#b7f3ff');
  const dots=[];
  for(let j=0;j<48;j++){
    const x=(j%12-5.5)*.059+.013*sin(4*j+.17);
    const z=(Math.floor(j/12)-1.5)*.056+.009*cos(j*11);
    if(Math.abs(x)<.09&&Math.abs(z)<.051)continue;
    const r=(.5+.46*sin(j*67+22)*cos(j*3.2))*.0233;
    dots.push([x,z,r]);
  }
  const caps=copies(plate,new T.SphereGeometry(1,14,10),dots.map(([x,z])=>[x,.091,z,0x84d6e9]),.11,.079);
  const points=copies(plate,new T.SphereGeometry(1,6,5),dots.map(([x,z])=>[x,.091,z,0xf4fdff]),.01,.15);
  const transform=new T.Object3D();
  let amount=-1,target=0,prev;
  return {
    active:()=>Math.abs(target-amount)>.0005,
    update(temperature,dt){
      if(temperature!==prev){prev=temperature;target=assay(i,temperature).mg;}
      const next=amount<0||Math.abs(target-amount)<.002?target:target+(amount-target)*Math.exp(-dt/.28);
      if(next===amount)return;
      amount=next;caps.visible=points.visible=next>.0001;
      if(!caps.visible)return;
      for(const [j,[x,z,r]] of dots.entries()){
        const s=Math.cbrt(next/3.1)*r;
        transform.position.set(x,.091,z);transform.scale.set(s,s*.82,s);
        transform.updateMatrix();caps.setMatrixAt(j,transform.matrix);
        transform.position.set(x+s*.42,.091+s*.717,z+s*.298);
        transform.scale.set(s*.21,s*.078,s*.141);transform.updateMatrix();
        points.setMatrixAt(j,transform.matrix);
      }
      caps.instanceMatrix.needsUpdate=points.instanceMatrix.needsUpdate=true;
    },
  };
}
function samples(bench,root,action){
  const plates=bottles.map(({x,z},i)=>{
    const flask=group(root,x,0,z,'Bottle'+i);
    shadow(bench,flask,.29);
    vessel(flask,[[.001,.011],[.161,.011],[.183,.019],[.193,.053],[.194,.407],
      [.188,.461],[.171,.491],[.157,.503],[.152,.525],[.152,.612],[.158,.614],
      [.158,.624],[.137,.624],[.137,.6]],.133);
    for(const [r,y,h] of [[.18,.021,.008],[.148,.612,.009],[.149,.592,.005],[.15,.578,.005]]){
      glass(collar(flask,r,y,0xd6f7ff,h),.55);
    }
    const lid=glass(cylinder(flask,0,.612,0,.137,.014,0xb6e1eb),.17);
    lid.name='Septum';
    collar(flask,.156,.6,i?orange:teal,.01);
    const ticks=list(12,j=>[.128,j*.026+.071,.148,0xd8fbff,(j%5?.028:.067),.004,.003,0,.717]);
    copies(flask,new T.BoxGeometry(),ticks);
    const label=group(flask,0,.251,.193);
    lettering(bench,label,0,0,0,.285,.124,i?'연소 후':'연소 전',0,'#fff',i?'#975137':'#185c6c');
    lettering(bench,flask,0,.003,.298,.453,.095,i?'B  연소 후':'A  연소 전',top,'#fff',i?'#975137':'#185c6c');
    // Archived limewater comparison, not a reaction in the sensor vessel.
    const archive=group(root,i?1.228:-1.228,0,-.875,'Limewater'+i);
    vessel(archive,[[.001,.012],[.09,.012],[.11,.04],[.11,.405],[.107,.425],[.068,.452],[.068,.51]],.102);
    glass(cylinder(archive,0,.166,0,.105,.252,i?0xefefdf:0x94e7fe,0),i?.92:.23);
    glass(collar(archive,.102,.292,0xd6f9ff,.004),.7);
    if(i){
      const particles=list(64,j=>[.092*cos(j*4)*sin(j),.044+(j*.162)%.239,.092*sin(j*4)*sin(j),0xf0f6e9,.005,.004,.006]);
      copies(archive,new T.IcosahedronGeometry(1,0),particles,.015);
    }
    cylinder(archive,0,.503,0,.079,.084,i?orange:teal);
    lettering(bench,archive,0,.348,.111,.245,.082,i?'석회수 B':'석회수 A',0,'#17303a','#f5eed7');
    return coldSurface(bench,root,i);
  });
  const probe=action(group(root,0,0,0,'Probe'));
  probeBody(bench,probe);
  const lift=action(group(probe,0,.952,0,'Lift'));
  cylinder(lift,0,0,0,.077,.049,orange);
  collar(lift,.071,.024,brass,.004);
  const support=slideClamp(root,probe,.815,.082);
  const adjust=action(group(root,0,0,.937,'Temperature'));
  cylinder(adjust,0,.024,0,.119,.047,steel);
  cylinder(adjust,0,.068,0,.106,.054,ink);
  const knob=group(adjust,0,0,0,'Thermostat');
  soft(knob,0,.083,.071,.024,.032,.068,orange);
  lettering(bench,adjust,0,.096,0,.141,.059,'°C',top,'#fff');
  const meter=group(root,0,.221,-.841,'GasMeter');
  meter.rotation.x=-.528;
  const panel=lcd(bench,meter,0,0,.04,.54,.161,0);
  soft(meter,0,-.025,-.037,.618,.274,.131,graphite,.017);
  lettering(bench,meter,0,-.125,.031,.4,.055,'석회수',0,'#c2f4e4');
  soft(root,0,.053,-.924,.58,.106,.184,graphite);
  return {
    active:()=>plates.some(m=>m.active()),
    render(a,dt){
      support(a.pos);knob.rotation.y=(a.p.temperature-17.5)*.113;
      const m=a.reading;
      panel(m.ready?(m.cloudy?'뿌옇게':'맑음'):m.i<0?'—':'···');
      for(const surface of plates)surface.update(a.p.temperature,dt);
    },
  };
}
function dock(bench,root,t,i){
  const base=group(root,t.x,0,t.z,'Socket'+i);
  const ring=collar(base,.315,.006,0xccbd85,.009);
  for(const d of [-1,1]){
    cylinder(base,d*.091,.004,0,.044,.009,brass,.58);
    collar(base,.048,.009,d>0?red:ink,.009).position.x=d*.091;
    lettering(bench,base,d*.09,.011,0,.067,.06,d>0?'+':'−',top,'#1d272e');
    block(root,t.x+d*.091,.002,-.674,.009,.002,.983,d>0?0xc46948:0x8d9fa5,.2);
  }
  lettering(bench,base,0,.011,-.18,.342,.106,'접점 '+(i+1),top,'#ffe5a5');
  return on=>{ring.material.emissive.setHex(on?0x26ce8d:0x161100);};
}
function basePlate(bench,root,action,id){
  const node=action(group(root,0,0,0,id));
  cylinder(node,0,.031,0,.262,.056,graphite);
  cylinder(node,0,.064,0,.26,.028,id==='Fossil'?0xb6603a:teal,.17);
  for(const side of [-1,1])cylinder(node,side*.091,.002,0,.045,.007,brass,.52);
  collar(node,.252,.072,steel,.008);
  lettering(bench,node,0,.082,.181,.27,.069,names[id],top,'#fff');
  return node;
}
function photovoltaics(bench,root,action){
  const base=basePlate(bench,root,action,'Solar');
  cylinder(base,0,.206,0,.026,.256,steel);
  const pivot=group(base,0,.346,0,'Collector');
  cylinder(pivot,0,0,0,.035,.498,steel).rotation.z=pi/2;
  soft(pivot,0,.039,0,.473,.031,.35,steel,.006,.64);
  const cells=block(pivot,0,.059,0,.451,.006,.332,0xffffff);
  cells.material.roughness=.21;
  const map=texture(bench,960,720,g=>{
    g.fillStyle='#96b6ce';g.fillRect(0,0,960,720);
    for(let i=0;i<8;i++)for(let j=0;j<6;j++){
      g.save();g.translate(i*120+60,j*120+60);
      const gradient=g.createLinearGradient(-54,-58,50,49);
      gradient.addColorStop(0,['#09214b','#122c51','#162950'][(i*2+j)%3]);
      gradient.addColorStop(.45,'#1b4477');gradient.addColorStop(1,'#152549');
      g.fillStyle=gradient;
      g.beginPath();
      for(let k=0;k<4;k++){g.lineTo(-47,-58);g.lineTo(47,-58);g.rotate(pi/2);}
      g.closePath();g.fill();
      g.fillStyle='#95b6d387';for(let k=-52;k<53;k+=5)g.fillRect(-52,k,104,1);
      g.fillStyle='#ecfdff';for(let k=-30;k<=30;k+=30)g.fillRect(k-1,-59,2,118);
      g.restore();
    }
  });
  cells.material.map=map;cells.material.roughness=.16;
  glass(block(pivot,0,.064,0,.456,.003,.337,0xc4e6ff),.058);
  const tilt=action(group(pivot,.279,.006,0,'Tilt'));
  cylinder(tilt,0,0,0,.065,.053,orange).rotation.z=pi/2;
  soft(tilt,.015,.055,0,.043,.069,.019,cream);
  cable(base,[[.032,.315,.021],[.066,.253,.049],[.043,.114,.059],[.091,.08,0]],.006,red);
  return angle=>pivot.rotation.x=angle*deg;
}
function blades(p){
  // Chord and twist change continuously along the blade span. A thin
  // elliptical section shows its leading edge even from the side.
  const vertices=[],faces=[],colors=[];
  const n=19;
  for(let i=0;i<=n;i++)for(let j=0;j<12;j++){
    const s=i/n,a=j*pi/6,t=.57*(1-s)+.11;
    const chord=.023*Math.min(1,.47+s*3)*(1-.69*s*s),b=Math.cos(a)*chord,c=Math.sin(a)*.004;
    vertices.push(.025+s*.155,.012*s*s+b*Math.cos(t)-c*Math.sin(t),b*Math.sin(t)+c*Math.cos(t));
    const color=new T.Color(i>=n-1?0xe76449:0xbf1d2c);
    colors.push(color.r,color.g,color.b);
    if(i<n){
      const f=i*12+j,g=i*12+(j+1)%12;
      faces.push(f,g,f+12,g,g+12,f+12);
    }
  }
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geom.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geom.setIndex(faces);geom.computeVertexNormals();
  for(let i=0;i<3;i++){
    const wing=fit(p,geom,0xffffff,0,0,0,.07);
    wing.rotation.z=i*2*pi/3;wing.material.vertexColors=true;wing.material.side=T.DoubleSide;
  }
}
function wind(bench,root,action){
  const base=basePlate(bench,root,action,'Wind');
  for(let j=0;j<3;j++){
    const arm=group(base,0,.115,0);arm.rotation.y=j*2*pi/3+pi;
    soft(arm,0,0,.144,.053,.043,.271,0x24a2a9,.012);
    cylinder(arm,0,-.016,.266,.029,.058,graphite);
  }
  cylinder(base,0,.14,0,.057,.104,teal);
  cylinder(base,0,.478,0,.024,.672,steel,.62);
  soft(base,0,.808,0,.115,.109,.221,red,.026);
  cylinder(base,0,.807,.104,.048,.062,steel).rotation.x=pi/2;
  cable(base,[[0,.798,-.094],[0,.79,-.19],[0,.809,-.292]],.009,graphite);
  soft(base,0,.843,-.265,.016,.13,.112,teal).rotation.x=-.43;
  const wheel=group(base,0,.807,.14,'Rotor');
  const spinner=group(wheel,0,0,0);spinner.scale.setScalar(1.82);blades(spinner);
  bead(wheel,0,0,.013,.062,red).scale.z=1.34;
  return angle=>wheel.rotation.z=-angle;
}
function thermal(bench,root,action,heap){
  const base=basePlate(bench,root,action,'Fossil');
  soft(base,-.052,.199,.018,.216,.235,.156,0xc39267,.007);
  const chimney=group(base,.118,.081,-.068);
  lathe(chimney,[[.001,0],[.057,0],[.036,.524],[.029,.524],[.028,.452]],0xe6e3d6,.11);
  for(let i=0;i<3;i++){
    const r=.039+i*.004;
    fit(chimney,new T.CylinderGeometry(r-.001,r+.002,.064,28),red,0,.476-i*.13,0,.13);
  }
  collar(chimney,.036,.524,graphite,.004);
  cylinder(chimney,0,.507,0,.034,.008,0x252a2b);
  const windows=[];
  for(let i=0;i<5;i++)for(let j=0;j<3;j++)
    windows.push([-.13+i*.039,.158+j*.054,.097,0x253844,.026,.033,.006]);
  copies(base,new T.BoxGeometry(),windows);
  block(base,-.052,.322,.019,.231,.017,.169,steel);
  cable(base,[[.036,.282,-.037],[.087,.288,-.025],[.12,.268,-.034]],.012,steel);
  const coal=list(36,j=>[.145+.046*cos(j*7),.133+.024*sin(j*9),.074+.046*sin(j*5.4),j%3?0x34343a:0x171e22,.018,.024,.021,j,0,j]);
  soft(base,.147,.104,.077,.127,.058,.139,ink);
  if(heap){
    heap.position.set(.147,.133,.077);
    heap.scale.set(.68,.84,.84);
    base.add(heap);
  } else copies(base,new T.IcosahedronGeometry(1,0),coal,.21,.86);
}
function network(bench,root,action,heap){
  const ports=terminals.map((t,i)=>dock(bench,root,t,i));
  const tilt=photovoltaics(bench,root,action),rotor=wind(bench,root,action);
  thermal(bench,root,action,heap);
  const village=group(root,0,0,-.986,'Village');
  soft(village,0,.054,0,2.575,.103,.238,0x427463,.014);
  const roofs=[0x77513b,red,0x1a5868,0x735e50],blocks=[],windows=[],panels=[];
  for(let i=0;i<8;i++){
    const x=(i<4?-1.177:.408)+(i%4)*.256,h=.178+.13*(i%3);
    blocks.push([x,.107+h/2,0,cream,.195,h,.189]);
    panels.push([x,.107+h+.048,0,roofs[i%4],.163,.096,.163,0,pi/4,0]);
    for(let j=0;j<Math.floor(h/.086);j++)
      for(let k=-1;k<2;k++)windows.push([x+k*.053,.161+j*.085,.096,0x495456,.037,.051,.005]);
  }
  copies(village,new T.BoxGeometry(),blocks,.056,.65);
  copies(village,new T.ConeGeometry(1,1,4),panels,.084,.59);
  const lamps=copies(village,new T.BoxGeometry(),windows,.11);
  lamps.material.emissive.setHex(0xffc440);
  soft(village,0,.182,0,.523,.304,.242,ink,.014);
  const screen=lcd(bench,village,0,.226,.147,.433,.128,-.464);
  lettering(bench,village,0,.113,.124,.464,.079,'조명   10 W',0,'#ffe1a6');
  return {render(a){
    const {reading:m}=a;
    tilt(m.tilt);rotor(a.rotor);
    ports.forEach((fn,i)=>fn(!!m.slots[i]));
    lamps.material.emissiveIntensity=m.watts*.294;
    screen(wattLabel(m,1)+' W');
  }};
}
export async function combustionKit(bench,q){
  const root=group(bench.scene,0,deck,0,'AnalysisStation');
  bed(bench,root);
  const parts=[],action=obj=>{parts.push(obj);return obj;};
  const scene=q===specimens?await mountSamples(bench,root,action):
    q===bell?jar(bench,root,action):q===products?samples(bench,root,action):network(bench,root,action,await exhibitMesh(bench,'coal-heap'));
  const items=tools[q].map(id=>[id,parts.find(obj=>obj.name===id),
    q===specimens||q===bell?null:shadow(bench,root,q===products?.19:.343)]);
  return {roots:[root],parts,dispose:scene.dispose,active:scene.active,render(a,dt){
    for(const [id,mesh,blob] of items){
      const pt=a.p.items[id];
      mesh.position.copy(pt);
      if(blob){
        blob.position.x=pt.x;blob.position.z=pt.z;
        blob.material.opacity=1/(1+pt.y*9);blob.scale.setScalar(1+pt.y);
      }
    }
    scene.render(a,dt);
  }};
}
