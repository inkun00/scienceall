import {leafBlade,cabbageLeaf} from './fieldBotany.js';
import * as T from 'three';
import { wildlife } from './wildlife.js';
import { makeKit } from './fieldLandscape.js';

// Distances are display units. Keep substrate outside the animal's hit area.
const sizes={rabbit:1.08,frog:.83,duck:1.01,fish:.98,dragonfly:.57,butterfly:.56,
  larva:.74,snail:.77,crab:.85,goral:1.3};

function occupant(subject,parent){
  const {root,animate}=wildlife(subject);
  const holder=new T.Group();
  holder.add(root);
  holder.scale.setScalar(sizes[subject]);
  holder.rotation.y=subject==='crab'?-1.25:-.413;
  parent.add(holder);
  const base={butterfly:1.15,dragonfly:1.04,larva:.245,fish:-.224,duck:0}[subject]??0;
  holder.position.y=base;
  const fly=['butterfly','dragonfly'].includes(subject);
  const swim=subject==='fish'||subject==='duck';
  const start=holder.rotation.y;
  const step=t=>{
    animate(t);
    if(fly){
      holder.position.set(.137*sin(t*1.43),base+.092*sin(t*2.4),.092*sin(2*t));
      holder.rotation.y=start+.266*sin(t*1.72);
      holder.rotation.z=.092*sin(t*3.04);
    }else if(swim){
      const a=t*(subject==='duck'?.35:.72);
      holder.position.set(.322*sin(a),base+.013*sin(t*2.4),-.243*cos(a));
      holder.rotation.y=-Math.atan2(.243*sin(a),.322*cos(a));
    }else if(subject==='crab'){
      holder.position.x=.141*sin(t*1.17);
    }else if(subject==='snail'||subject==='larva'){
      const a=t*(subject==='snail'?.066:.23);
      holder.position.x=.137*sin(a);
      holder.rotation.y=start-PI*T.MathUtils.smoothstep(-cos(a),-.29,.29);
    }
  };
  return {holder,step};
}

const {sin,cos,PI}=Math;
const tau=2*PI;
const wet=new Set(['lily','pool','reeds','boat','gauge','stack','duck','fish']);
const airborne=new Set(['moon','sun','cloud','stars']);
export async function placeSpecimen(p,index,environment) {
  const {textures,height,water}=environment;
  const subject=p.subject;
  const sky=airborne.has(subject);
  const x=(index?1:-1)*(sky?4.1:2.18);
  const farBank=u=>-5.3+sin(u*.36)-sin(u*.65)*.28-sin(u*.27)*.58;
  let z=sky?-10:0;
  if(water){
    if(subject==='bank'){
      z=farBank(x);
    }else if(['strata','sand','pebbles'].includes(subject)){
      z=.06;
      while(z>-1.9&&height(x,z)>.042)z-=.045;
      while(z<1.2&&height(x,z)<.042)z+=.045;
    }else if(wet.has(subject)){
      while(z>-2.7&&height(x,z)>(subject==='fish'?-.56:-.362))z-=.1;
    }else{
      z=1.34;
    }
  }
  const ground=sky?4.4:wet.has(subject)&&water?0:height(x,z);
  const root=new T.Group();root.name='Specimen:'+subject;
  root.position.set(x,ground,z);
  const {add,line,tree,finish,random}=makeKit(root,textures,index+subject.length+177);
  const rock=(x,y,z,a,b,c,color=0xd8ccbc)=>add('stone',color,x,y,z,a,b,c,.12,random()*2,.13,'rock');
  const tube=(a,b,r,c=0xe4dbbe)=>line(a,b,r,c);
  function grass(dx,dz,h,flower){
    line([dx,0,dz],[dx,h,dz],.017,0x42862b);
    for(let j=0;j<6;j++){
      const a=j*2.4, y=h*(.14+j*.114);
      add('ball',j%2?0x529128:0x376e22,dx+.105*cos(a),y,dz-.105*sin(a),.16,.018,.058,0,a,.44);
    }
    if(flower){
      for(let j=0;j<10;j++){
        const a=j*tau/10;
        add('ball',flower,dx+.089*cos(a),h,dz-.089*sin(a),.075,.045,.042,.36,a,.21);
      }
      add('ball',0xffac11,dx,h+.028,dz,.067,.04,.067);
    }
  }
  function fan(y,colour) {
    for(let j=0;j<23;j++){
      const a=(j-11)*.057;
      tube([0,y,-.27],[sin(a)*.59,y+.1*cos(a),-.27+.62*cos(a)],.029,j%2?colour:0xf3e0bd);
    }
  }
  let target=root,step;
  if(sizes[subject]){
    const animal=occupant(subject,root);
    target=animal.holder;step=animal.step;
    if(subject==='butterfly')grass(.12,.04,.86,0xffe076);
    if(subject==='dragonfly')grass(-.2,.02,.8);
    if(subject==='larva')cabbageLeaf(root,tube);
    if(subject==='crab')add('ball',0x25170f,.63,.015,.21,.103,.016,.082);
    if(subject==='goral')rock(0,-.27,0,1.4,.29,1.14);
  }else switch(subject){
    case 'tree': case 'apple': case 'needle':
      tree(0,-.055,0,3.65,subject==='needle'?'pine':subject);break;
    case 'mountain':case 'cone': {
      const geo=new T.CylinderGeometry(subject==='cone'?.49:.12,1.45,1.64,32,10,true);
      const pos=geo.attributes.position;
      for(let i=0;i<pos.count;i++){
        const r=1+.046*sin(pos.getX(i)*22+pos.getZ(i)*4);
        pos.setXYZ(i,pos.getX(i)*r,pos.getY(i),pos.getZ(i)*r);
      }
      geo.computeVertexNormals();
      const peak=new T.Mesh(geo,new T.MeshStandardMaterial({map:textures.rock,color:0xa48978,side:T.DoubleSide}));
      peak.position.y=.75;peak.castShadow=true;root.add(peak);
      add('rod',0x422e24,0,1.39,0,.48,.12,.48);break;
    }
    case 'leaf':case 'dew':{
      for(let j=0;j<5;j++){
        const a=j*1.257,r=j?.3:0,h=j?.43:.71;
        tube([0,0,0],[cos(a)*r,h,sin(a)*r],.019,0x458332);
        if(j){
          const blade=leafBlade(root,.69,.18);
          blade.position.set(cos(a)*r,h,sin(a)*r);
          blade.rotation.set(0,-a,.225);
          continue;
        }
        add('ball',j?0x4d8e2f:0x91bb44,cos(a)*r,h,sin(a)*r,.59,.046,.255,0,-a,.19);
      }
      line([-.53,.65,0],[.53,.855,0],.012,0xd0de79);
      for(let j=-4;j<=4;j++)for(let sign of [-1,1]){
        const a=j*.09;
        line([a,.755+.19*a,0],[a+.1,.76+.19*a,.18*sign],.005,0xb7d252);
      }
      if(subject==='dew')for(let j=0;j<16;j++){
        const x=random()*.7-.35,z=random()*.26-.13,s=.016+random()*.04;
        add('ball',0x90e2ed,x,.775+.19*x,z,s,s*.86,s);
        add('ball',0xf2ffff,x-s*.41,.775+.19*x+s*.68,z,s*.3,s*.2,s*.21);
      }
      break;
    }
    case 'burr':{
      tube([0,0,0],[0,.76,0],.038,0x769731);
      add('ball',0x6d812b,0,.86,0,.34,.37,.34);
      for(let i=0;i<94;i++){
        const v=new T.Vector3().setFromSphericalCoords(1,Math.acos(1-2*i/94),i*2.4);
        const a=d=>[v.x*d,.86+v.y*d,v.z*d];
        tube(a(.33),a(.48),.009,0x916e1d);
        const b=a(.44);b[0]+=.05;tube(a(.48),b,.009,0x934e16);
      }break;
    }
    case 'sprout':
      grass(0,0,.6);
      for(const side of [-1,1]){
        const blade=leafBlade(root,.42,.137);
        blade.position.y=.555;blade.rotation.set(0,side===1?.14:3.05,.38);
      }
      for(const side of [-1,1])add('ball',0xaacc42,side*.109,.25,0,.144,.069,.067,0,0,side*.45);
      break;
    case 'herb':case 'flowers':case 'bean':
      for(let i=0;i<19;i++){
        const a=i*2.4,r=.64*Math.sqrt(i/19);
        grass(cos(a)*r,sin(a)*r,.43+random()*.68,subject==='flowers'?(i%2?0xffeda8:0xff8292):null);
        if(subject==='bean')add('ball',0x96bc3b,cos(a)*r+.072,.41,sin(a)*r,.052,.18,.039,0,.3,.4);
      }break;
    case 'reeds':
      for(let i=0;i<26;i++){
        const x=random()*.94-.47,z=random()*.65-.34,h=.67+random()*.86;
        tube([x,-.5,z],[x+.06,h,z],.017,0x63842c);
        add('leaf',0x96a93b,x-.07,h*.36,z,.045,h*.37,.039,.2,0,.23);
        if(i%3===0)add('ball',0x824527,x+.06,h,z,.041,.15,.044);
      }break;
    case 'lily':
      for(let i=0;i<10;i++){
        const a=i*2.4,r=.56*Math.sqrt(i/10);
        add('rod',i%2?0x648b1c:0x447331,cos(a)*r,.02+i*.002,sin(a)*r,.19,.016,.16);
      }
      for(let i=0;i<24;i++){
        const a=i*2.4;
        add('ball',i%2?0xffbccc:0xffe9ed,.116*cos(a),.14+i*.003,-.116*sin(a),.167,.037,.061,0,a,i*.043);
      }
      add('ball',0xffb32b,0,.18,0,.068,.149,.068);break;
    case 'cactus':
      for(const [x,y,h] of [[0,.96,1.93],[.45,1.16,.73],[-.39,1.33,.52]]){
        if(x)tube([0,y-h*.38,0],[x,y-h*.38,0],.114,0x338055);
        add('rod',0x3e8957,x,y,0,.154,h,.154);
        add('ball',0x488959,x,y+h/2,0,.154,.161,.154);
        for(let j=0;j<72;j++){
          const a=j*2.4;add('cone',0xebe29c,x+.16*cos(a),y+h*(j/72-.49),.16*sin(a),.008,.07,.008,0,-a,-1);
        }
      }break;
    case 'log':case 'roots':{
      if(subject==='roots'){
        line([-.17,-.015,-.12],[-.28,1.18,-.22],.19,0xefcd95,'bark','limb');
        for(let j=0;j<8;j++){
          const a=j*tau/8,dx=.77*cos(a),dz=.72*sin(a);
          line([-.16,.31,-.11],[dx,.015,dz],.077,0xe3ad72,'bark','limb');
          line([dx*.74,.081,dz*.74],[dx+.22*dz,.01,dz-.22*dx],.027,0xe6b983,'bark','limb');
        }
      }else line([-.74,.14,0],[.62,.18,.15],.205,0xf7cdab,'bark');
      break;
    }
    case 'mushrooms':
      for(let j=0;j<7;j++){
        const x=.42*cos(j*2.4),z=.32*sin(j*2.4),h=.25+random()*.33;
        add('rod',0xffecc8,x,h*.46,z,.056,h,.055);
        add('ball',0xeeb777,x,h,z,h*.48,h*.235,h*.48);
        add('ball',0xffedca,x,h*.94,z,h*.47,h*.119,h*.47);
        for(let i=0;i<20;i++){
          const a=i*tau/20;
          tube([x,h*.813,z],[x+h*.438*cos(a),h*.91,z+h*.438*sin(a)],.004,0xab784a);
        }
      }break;
    case 'granite':case 'basalt':case 'fuel':case 'conglomerate':{
      const dark=subject==='basalt'||subject==='fuel';
      rock(0,.32,0,.73,.57,.62,dark?0x454a50:0xf7f1de);
      for(let j=0;j<80;j++){
        const a=j*2.4,r=.4*Math.sqrt(j/80),s=subject==='conglomerate'?.063:.028;
        const y=.826-r*r*.82;
        add('stone',dark?0x121718:j%3?0x8d8177:0xe6cfa8,cos(a)*r,y,sin(a)*r,s,.024,s);
      }break;
    }
    case 'bank':{
      // The cliff follows the far bank. Its top and sides run into the same
      // height field as the upland. The undercut retreats from the water.
      const position=[],uv=[],colors=[],triangles=[];
      const exposed=environment.type==='strata';
      const cols=74,rows=exposed?100:30;
      const deposits=[0x7d5945,0xffd887,0xa95f43,0xffe9b4,0xaa6243,0xefd38b];
      const boundaries=[.205,.31,.456,.535,.691];
      for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
        const u=i/cols,a=(2*u-1)*2.42,t=j/rows;
        const w=Math.sqrt(Math.max(0,1-(2*u-1)**2));
        const edge=farBank(x+a)-z;
        const front=.72+.084*sin(3*a)+.077*sin(7*a+2*t)+.34*T.MathUtils.smoothstep(t,.24,.61);
        const dz=edge-.56+(front+.56)*w-Math.max(0,t-.78)*7.8;
        const top=1.11+.067*sin(a*3);
        const y=T.MathUtils.lerp(-.27+1.48*Math.min(1,t/.77),top,T.MathUtils.smoothstep(t,.7,.78));
        position.push(a,y*w-.235*(1-w)+.038*sin(a*7+t)-ground,dz);
        uv.push(u*2,t);
        const bedding=t+.025*sin(.93*a)+.012*sin(a*2.81+t*6);
        const bed=boundaries.filter(b=>bedding>=b).length;
        const sediment=exposed?deposits[bed]:t<.26?0x825939:0xc49963;
        const c=new T.Color(t>.81?0x829b4c:sediment);
        const seam=exposed&&boundaries.some(b=>Math.abs(bedding-b)<.006);
        colors.push(...c.multiplyScalar(seam?.54:.98+.072*sin(55*t+a*.65)).toArray());
        if(i<cols&&j<rows){
          const v=i+j*(cols+1);
          triangles.push(v,v+1,v+cols+1,v+1,v+cols+2,v+cols+1);
        }
      }
      const geom=new T.BufferGeometry();
      geom.setIndex(triangles);
      geom.setAttribute('position',new T.Float32BufferAttribute(position,3));
      geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      geom.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      geom.computeVertexNormals();
      const face=new T.Mesh(geom,new T.MeshStandardMaterial({vertexColors:true,map:textures.rock,side:T.DoubleSide}));
      face.castShadow=face.receiveShadow=true;root.add(face);
      break;
    }
    case 'strata':case 'stack': {
      // Successive weathered beds.
      const stack=subject==='stack';
      const layers=7;
      let level=stack?-.42:-.21;
      for(let j=0;j<layers;j++){
        const width=(stack?.56:1.09)+.16*random(),h=.25+.1*random();
        const geometry=new T.CylinderGeometry(1,1,h+.032,36,3);
        const v=geometry.attributes.position;
        for(let k=0;k<v.count;k++){
          const a=v.getX(k),b=v.getZ(k);
          const r=1+.062*sin(15*a+4*b+j)+.039*cos(11*b-5*a+j);
          v.setXYZ(k,a*width*r,v.getY(k)+.074*a+.025*sin(a*6+b),b*r*.67);
        }
        geometry.computeVertexNormals();
        const bed=new T.Mesh(geometry,new T.MeshStandardMaterial({map:textures.rock,
          color:j%2?0xffdba1:0xb57f5f,roughness:1}));
        bed.position.y=level+h*.5;
        bed.castShadow=bed.receiveShadow=true;root.add(bed);
        level+=h;
      }break;
    }
    case 'pool': {
      // A shallow patch of the surface, hit tested at the waterline.
      const patch=new T.Mesh(new T.CircleGeometry(.83,40),new T.MeshBasicMaterial({
        color:0x55e1ce,transparent:true,opacity:.17,depthWrite:false
      }));
      patch.rotation.x=-PI/2;patch.position.y=.005;patch.renderOrder=2;root.add(patch);
      for(let i=0;i<29;i++){
        const a=i*2.4,r=.69*Math.sqrt(i/29),s=.06+random()*.12;
        rock(cos(a)*r,-.105,sin(a)*r,s,s*.79,s*.84);
      }
      break;
    }
    case 'earth':case 'pebbles':case 'sand':
      add('ball',subject==='sand'?0xffd69f:0xb99874,0,-.013,0,1.13,.14,.876,0,.2,0,'rock');
      for(let j=0;j<100;j++){
        const a=j*2.4,r=.78*Math.sqrt(j/100);
        const s=subject==='sand'?.046:.04+.099*random();
        const offset=Math.max(.126-.085*r*r,.015+height(x+cos(a)*r,z+sin(a)*r)-ground);
        rock(cos(a)*r,offset,sin(a)*r,s,s*.68,s*.8,subject==='sand'?0xecc387:j%2?0x9c8971:0xd2c5a5);
      }break;
    case 'shell':case 'fossil':
      if(subject==='fossil')add('box',0xa88362,0,.13,0,1.18,.31,.95,.08,0,0,'rock');
      fan(subject==='fossil'?.29:.078,subject==='fossil'?0x805a3d:0xffad7d);break;
    case 'tracks':case 'burrow':
      for(let j=0;j<4;j++){
        const x=j*.29-.45,z=j%2?.22:-.06,y=height(root.position.x+x,root.position.z+z)-ground;
        add('ball',subject==='tracks'?0x3d2519:0x160c05,x,y+.016,z,.132,.023,.104);
        if(subject==='burrow')for(let k=0;k<18;k++){
          const a=k*tau/18;
          add('stone',0x92663e,x+.132*cos(a),y+.019,z+.102*sin(a),.038,.038,.038);
        }
        for(let i=0;i<4;i++)add('ball',subject==='tracks'?0x45291d:0xb29a6f,x-.09+i*.06,y+.032,z-.113,.029,.025,.046);
      }break;
    case 'boat':
      add('ball',0x984821,0,.021,0,1.05,.315,.42);
      add('ball',0xfbc463,0,.11,0,1.045,.25,.42);
      add('box',0xf3f0d4,.14,.49,0,.78,.44,.53);
      add('box',0x1a4c66,.14,.58,.271,.68,.17,.026);
      tube([.2,.59,0],[.2,1.32,0],.022);
      add('box',0xe55135,.35,1.24,0,.31,.16,.02);break;
    case 'gauge':
      add('box',0xf5e5c8,0,.46,0,.23,1.94,.18);
      for(let i=0;i<14;i++)add('box',i%5?0x133747:0xd13213,-.03,i*.1,.093,i%5?.078:.15,.026,.014);
      break;
    case 'sun':case 'moon':{
      add('ball',subject==='sun'?0xfff788:0xfff8df,0,0,0,1.03,1.03,1.03,0,0,0,'',true);
      if(subject==='moon')for(let i=0;i<27;i++){
        const a=i*2.4,r=.88*Math.sqrt(i/27),s=.026+random()*.12;
        add('ball',i%2?0xd1c5a8:0xada58c,cos(a)*r,sin(a)*r,Math.sqrt(1.061-r*r),s,s,.021,0,0,0,'',true);
      }break;
    }
    case 'cloud':
      for(let j=0;j<12;j++)add('ball',j%2?0xfcfaf2:0xf6f8f4,random()*2.5-1.25,random()*.72,random(),.7,.52,.55,0,0,0,'',true);
      break;
    case 'stars':{
      const path=[[-1.74,.83],[-1.06,.72],[-.67,.41],[-.12,.24],[1.32,.38],[1.08,-.46],[.15,-.51]];
      path.forEach(([x,y],i)=>{
        add('ball',0xffffce,x,y,0,.093,.093,.093,0,0,0,'',true);
        if(i)tube([...path[i-1],0],[x,y,0],.014,0x9ecdee);
      });
      tube([...path[6],0],[...path[3],0],.014,0x9ecdee);break;
    }
    case 'home':
      add('box',0xf3d9a9,0,.69,0,2,1.55,1.54);
      for(let i of [-1,1]){
        add('box',0xa33e20,i*.57,1.75,0,1.4,.145,1.86,0,0,-i*.56);
        add('box',0x335b72,i*.61,.87,.775,.46,.5,.034);
      }
      add('box',0x715040,0,.44,.79,.46,.94,.04);break;
    case 'road':case 'gates':case 'car':{
      add('box',0x404147,0,.095,0,2.78,.16,1.18);
      for(let j=-2;j<=2;j++)add('box',0xffdc89,j*.55,.18,0,.34,.015,.053);
      if(subject==='car'){
        add('box',0xc54827,0,.49,0,1.56,.36,.74);
        add('box',0x123d50,.15,.72,0,.84,.36,.69);
        add('box',0xf05b2d,.15,.94,0,.89,.08,.69);
        for(const x of [-.48,.48])for(const z of [-.38,.38])add('rod',0x222327,x,.351,z,.19,.095,.19,PI/2);
      }
      if(subject==='gates')for(const x of [-1,1]){
        tube([x,0,-.4],[x,1,-.4],.048);add('box',0xf85925,x,.94,-.4,.27,.26,.14);
      }break;
    }
    case 'station':
      for(let i of [-1,1])for(let j of [-1,1])tube([i*.32,0,j*.31],[i*.32,1.63,j*.31],.039,0xf2ead9);
      for(let i=0;i<11;i++)add('box',i===10?0xfff6e4:0xefeee7,0,.8+i*.08,0,i===10?.98:.74,.053,i===10?.86:.68);
      break;
    case 'wind':case 'turbine':
      tube([0,0,0],[0,2.16,0],.06,0xeeeae4);
      if(subject==='wind'){
        tube([-.49,2.12,0],[.45,2.12,0],.024,0x914327);
        add('box',0xff5511,-.39,2.12,0,.25,.24,.04);
        add('cone',0xd34717,.47,2.12,0,.12,.31,.1,0,0,-PI/2);
      }else{
        add('ball',0xdddde5,0,2.16,.14,.145,.145,.21);
        for(let j=0;j<3;j++){
          const a=j*tau/3;
          add('limb',0xfffdf6,.61*cos(a),2.16+.61*sin(a),.15,.104,1.26,.065,0,0,a-PI/2);
        }
      }break;
    case 'solar':
      tube([0,0,0],[0,.86,0],.06);
      for(let i=-2;i<=2;i++)for(let j=-1;j<=1;j++)add('box',0x1c4779,i*.31,.96-j*.22,j*.234,.298,.046,.309,.75);
      break;
    case 'scope':
      for(let j=0;j<3;j++)tube([cos(j*tau/3)*.5,0,sin(j*tau/3)*.5],[0,1.03,0],.038);
      tube([-.54,.85,0],[.59,1.6,0],.156,0xede6dc);
      tube([.56,1.58,0],[.72,1.69,0],.184,0x233446);
      tube([-.7,.73,0],[-.52,.86,0],.08,0x13263c);break;
    case 'shadow':
      add('rod',0xc4b48e,0,.099,0,.85,.22,.85);
      tube([0,.19,0],[0,1.18,0],.024,0xc23b14);
      for(let j=0;j<24;j++){
        const a=j*tau/24;
        add('box',0x433624,cos(a)*.76,.215,-sin(a)*.76,.13,.009,.021,0,a);
      }break;
    default:throw new Error('관찰 대상 누락 '+subject);
  }
  finish();
  root.updateMatrixWorld(true);
  const box=new T.Box3().setFromObject(target);
  const center=box.getCenter(new T.Vector3());
  const extent=box.getSize(new T.Vector3());
  if(step){
    extent.x=Math.max(extent.x,extent.z,subject==='fish'?1.53:subject==='duck'?1.88:0);
    extent.z=Math.max(extent.x,extent.z);
  }
  return {root,target,step,center,extent,sky};
}
