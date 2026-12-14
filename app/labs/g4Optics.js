// Illustrative live field, not captured imagery. Contrast, enlargement and
// movement are exaggerated to show structures on a small classroom monitor.
// Morphology references: Nikon MicroscopyU galleries, Spirogyra Algae,
// Paramecium Conjugation and Paramecium (Protozoan) Videos.
import {sampleRadius,strandAngle,strandPitch,swimmerPose,tissueCell} from '../physics/microscope.js';
const TAU=Math.PI*2;
const {sin,cos,abs,pow}=Math;

function layer(w,h,scale) {
  const canvas=document.createElement('canvas');
  canvas.width=w*scale;canvas.height=h*scale;
  canvas.getContext('2d').scale(scale,scale);
  return canvas.getContext('2d');
}
function generator(seed) {
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
function stops(g,...colors) {
  for(const [i,c] of colors.entries()) g.addColorStop(i/(colors.length-1),c);
  return g;
}
function dot(c,x,y,r,fill,ry=r,angle=0) {
  c.fillStyle=fill;c.beginPath();c.ellipse(x,y,r,ry,angle,0,TAU);c.fill();
}
function trace(c,p,w,color) {
  c.lineWidth=w;c.strokeStyle=color;c.stroke(p);
}
function membrane(c,p,depth=1) {
  // A phase halo and an asymmetric rear edge. Thin crescents resemble
  // refracted light at the interface rather than a solid perimeter.
  trace(c,p,23*depth,'#ffffe52d');
  trace(c,p,10*depth,'#fffde49c');
  trace(c,p,5*depth,'#edeebf');
  trace(c,p,3*depth,'#293c5de6');
  c.save();c.translate(1.5*depth,1.5*depth);
  trace(c,p,1.4*depth,'#b7fcffdc');c.restore();
}
function granule(c,x,y,r,tint) {
  dot(c,x,y,r*1.45,'#fff7c95e');
  dot(c,x,y,r,tint);
  dot(c,x-r*.25,y-r*.28,r*.49,'#f0fbce8a',r*.34,-.4);
}
// A single cylindrical filament. Render each cell's far turn, cytoplasm
// and near turn separately, so ribbons have both foreshortening and depth.
function filament(seed,radius,scale) {
  const rand=generator(seed),c=layer(1390,246,scale);
  const R=radius,step=R*1.76;
  c.translate(0,123);c.lineCap='round';
  const wall=new Path2D();
  for(const sign of [-1,1]) {
    wall.moveTo(0,sign*R);wall.lineTo(1390,sign*R);
  }
  membrane(c,wall,.85);
  c.fillStyle=stops(c.createLinearGradient(0,-R,0,R),
    '#374b42be','#b7d6858c','#deecb451','#daeaa732','#b4cc8060','#7fa45097','#1a37477d');
  c.fillRect(0,-R,1390,2*R);
  let x=-R;
  while(x<1390){
    const length=R*(4.6+rand()*1.15),end=x+length;
    const side=new Path2D();side.moveTo(x,-R+1);side.quadraticCurveTo(x+3,0,x,R-1);
    membrane(c,side,.59);
    c.save();c.beginPath();c.rect(x+2,-R+3,length-4,2*R-6);c.clip();
    const phase=rand()*TAU,spacing=step*(.94+rand()*.2);
    function ribbon(near) {
      const center=u=>phase+u*TAU/spacing+.13*sin(u*.07);
      const fronts=[[],[]];
      const finish=()=>{
        if(fronts[0].length<2) {fronts[0]=[];fronts[1]=[];return;}
        const path=new Path2D();
        const pts=fronts[0].concat(fronts[1].reverse());
        path.moveTo(...pts[0]);
        for(let i=1;i<pts.length;i++)path.lineTo(...pts[i]);
        path.closePath();
        c.fillStyle=stops(c.createLinearGradient(0,-R,0,R),
          '#163f2b','#629f27','#96be40','#60871b','#204225');
        c.fill(path);trace(c,path,1.6,'#163d26c9');
        c.save();c.clip();
        for(let i=0;i<490;i++){
          const u=pts[0][0]+rand()*(spacing*.8+12)-10;
          const v=(rand()*2-1)*R;
          dot(c,u,v,rand()*2.8+.45,rand()>.45?'#ddec6761':'#15482499',.65+rand()*1.7,rand()*3);
        }
        c.restore();fronts[0]=[];fronts[1]=[];
      };
      for(let u=-12;u<length+13;u+=.8) {
        const t=center(u);
        if((cos(t)>0)!==near){finish();continue;}
        const y=sin(t)*(R-6)+1.3*sin(t*8);
        const width=R*(.108+.07*abs(cos(t)))+rand()*2.3+sin(t*9)*1.5;
        fronts[0].push([x+u-width,y]);fronts[1].push([x+u+width,y+rand()*.9]);
      }
      finish();
      // Pyrenoids are embedded within, and spaced along, the twisting band.
      for(let u=5;u<length-4;u+=4.4+rand()*4.6){
        const t=center(u);
        if((cos(t)>0)!==near) continue;
        const y=sin(t)*(R-6);
        granule(c,x+u+rand()*3-1.5,y,(2.0+rand()*2.9)*R/49,'#2b461aaa');
      }
    }
    c.globalAlpha=.52;ribbon(false);c.globalAlpha=1;
    const nx=x+.47*length+rand()*.07*length,ny=rand()*10-5;
    for(let i=0;i<10;i++){
      const thread=new Path2D();
      thread.moveTo(nx,ny);
      thread.quadraticCurveTo(nx+rand()*19-9,ny+(i%2?18:-18),nx+rand()*135-67,(i%2?R:-R));
      trace(c,thread,2.5,'#eff4c271');trace(c,thread,.92,'#29434b82');
    }
    dot(c,nx,ny,12,'#edfab389',10);
    granule(c,nx,ny,6.6,'#384650ba');
    ribbon(true);
    for(let i=0;i<430;i++) {
      const y=(rand()*2-1)*R;
      dot(c,x+rand()*length,y,.45+rand()*1.9,rand()>.57?'#fff8b275':'#32512a6a',rand()*1.5+.3,rand()*3);
    }
    c.restore();x=end;
  }
  for(const sign of [-1,1]) {
    c.fillStyle='#eefcb38a';c.fillRect(0,sign*(R-4),1390,1.5);
    for(let j=0;j<740;j++){
      const x=rand()*1390;
      dot(c,x,sign*(R-4+rand()*6),rand()*2+.3,rand()>.6?'#1b364c73':'#c9e59150');
    }
  }
  return c.canvas;
}
// A tapered, asymmetrical pellicle. Local +X is the rounded anterior end.
// Calculate the same contour for internal tissue, surface texture and hairs.
function contour(t) {
  const x=cos(t),y=sin(t);
  return [203*x,73*y*(1+.17*x-.09*cos(2*t))+10*sin(2.9*x)-5*x];
}
function ciliate(scale) {
  const c=layer(548,306,scale),rand=generator(139);
  c.translate(274,153);
  const edge=new Path2D(),hairs=[];
  for(let i=0;i<295;i++) {
    const t=TAU*i/295;
    const [x,y]=contour(t),[x1,y1]=contour(t+.002);
    const angle=Math.atan2(x-x1,y1-y);
    if(i===0)edge.moveTo(x,y);else edge.lineTo(x+rand()-.5,y+rand()-.5);
    hairs.push([x,y,angle,9+rand()*6]);
  }
  edge.closePath();
  trace(c,edge,53,'#fffbe515');trace(c,edge,35,'#fff3c334');
  membrane(c,edge,1.18);
  c.save();c.clip(edge);
  c.fillStyle=stops(c.createLinearGradient(5,-90,-6,93),
    '#272b4bf5','#62646bab','#d0c6a890','#828790cf','#172442eb');
  c.fillRect(-226,-100,452,200);
  // Scattered inclusions, uneven cortex, small refractive food vacuoles.
  for(let i=0;i<3700;i++){
    const x=rand()*420-210,y=rand()*178-89;
    const core=Math.exp(-((x/68)**2+((y+13)/30)**2));
    if(rand()<core*.94)continue;
    const r=pow(rand(),3)*5.35+.54;
    const tint=['#1c2544d4','#2a2e44ce','#434547c5','#443651bc','#82765cb0'][i%5];
    granule(c,x,y,r,tint);
  }
  // Rows of cortical granules follow the projection of the curved surface.
  for(let j=0;j<19;j++){
    const f=cos(j*Math.PI/18);
    for(let i=0;i<71;i++){
      const t=Math.PI*(i+.2*rand())/71,[x,y]=contour(t),[,opp]=contour(-t);
      dot(c,x,(y+opp)/2+(y-opp)/2*f+rand()*2,2.2,'#2335536c',1.2,.3);
    }
  }
  for(let i=0;i<24;i++){
    const x=rand()*342-171,y=rand()*110-55;
    if(abs(x)<61 && y<20) continue;
    const r=rand()*7+4;
    const g=stops(c.createRadialGradient(x-2,y-2,.2,x,y,r),
      '#d1c9abed','#777877ed','#142841f9','#fef8d6c9');
    dot(c,x,y,r,g);
    for(let k=0;k<6;k++)dot(c,x+(rand()-.5)*r,y+(rand()-.5)*r,rand()*1.6+.7,'#20273e90');
  }
  // Macronucleus and adjacent micronucleus.
  c.save();c.translate(-13,-16);c.rotate(-.17);
  const nucleus=new Path2D('M-51 -2 C-51 -24 -26 -19 1 -23 C34 -26 56 -13 51 4 C48 19 13 15 -6 18 C-35 22 -53 14 -51 -2Z');
  membrane(c,nucleus,.89);
  c.fillStyle=stops(c.createLinearGradient(-32,-19,11,17),
    '#272e4f','#475565','#162440');
  c.fill(nucleus);c.clip(nucleus);
  for(let i=0;i<350;i++)dot(c,rand()*106-53,rand()*47-24,rand()*1.3+.35,i%2?'#a0b5b54a':'#0e123965');
  c.restore();
  granule(c,-49,9,6.5,'#253153');
  // Oral depression and tapering channel. Its cilia point into the groove.
  const groove=new Path2D('M134 57 Q68 39 25 30 Q-4 22 -23 43 Q-21 57 8 51 Q88 73 134 57Z');
  c.fillStyle=stops(c.createLinearGradient(63,31,61,63),'#162637ed','#627881df','#f6efcac9');
  c.fill(groove);trace(c,groove,3,'#f6e7c3a6');
  for(let i=0;i<48;i++){
    const path=new Path2D(),x=i*2.6;
    path.moveTo(x,34+x*.24);path.quadraticCurveTo(x-5,40+x*.18,x-12,44+x*.13);
    trace(c,path,1.2,i%2?'#d8e3cdc2':'#111a33df');
  }
  trace(c,edge,11,'#1920447a');
  trace(c,edge,4,'#1825409e');
  c.restore();
  return {body:c.canvas,hairs};
}

function movingParts(c,hairs,time) {
  const fringe=new Path2D();
  for(let i=0;i<hairs.length;i++) {
    const [x,y,a,r]=hairs[i];
    const phase=i*.43-time*18;
    const b=a+.27+.65*sin(phase);
    fringe.moveTo(x,y);
    fringe.quadraticCurveTo(x+cos(b)*r*.72,y+sin(b)*r*.72,
      x+cos(b+.4*cos(phase))*r,y+sin(b+.4*cos(phase))*r);
  }
  trace(c,fringe,1.25,'#2c3d559c');
  for(const sign of [-1,1]) {
    const x=sign*117,y=sign*4-9;
    // Slow filling followed by a faster contraction, with staggered phases.
    const phase=(time*.21+(sign===1?.46:0))%1;
    const size=6+9*Math.min(phase/.84,(1-phase)/.16);
    const rays=new Path2D();
    for(let i=0;i<8;i++) {
      const a=i*TAU/8+.12*sign+.14*cos(i*32),r=size+10+5*sin(i*21);
      rays.moveTo(x,y);
      rays.quadraticCurveTo(x+cos(a+.21)*r*.65,y+sin(a+.21)*r*.65,x+cos(a)*r,y+sin(a)*r);
    }
    trace(c,rays,5,'#fff5d994');trace(c,rays,2,'#2b394cb9');
    dot(c,x,y,size+2,'#f4f1d5b0',size*.91+2);
    dot(c,x,y,size,stops(c.createRadialGradient(x-2,y-3,0,x,y,size),
      '#f9f7de','#c1d4ce','#838e97','#344853'),size*.91);
  }
}

// Illustrative tissue coordinates are in micrometres. Cull rows outside
// the current field and draw cell walls and organelles at the output density.
// A continuous, slightly undulating boundary shared by the two cells
// on either side. The optical stage and the tissue positions use µm.
function epidermis(c,{id,x,y,width}){
  const leaf=id==='Slide1',{dx,dy}=tissueCell(leaf,0,0);
  const r=width/2,fine=width<2000;
  c.save();c.lineJoin='round';c.lineCap='round';
  for(let row=Math.floor((y-r)/dy)-1;row<=Math.ceil((y+r)/dy)+1;row++){
    for(let col=Math.floor((x-r)/dx)-1;col<=Math.ceil((x+r)/dx)+1;col++){
      const {u,v,nx,ny,pore}=tissueCell(leaf,row,col);
      if(Math.hypot(u-x,v-y)>r+dx)continue;
      const rand=generator((row+190)*10241+col+140);
      c.save();c.translate(u,v);
      const wall=new Path2D(),n=leaf?18:12;
      const point=(a,b)=>{
        const gx=u+a*dx,gy=v+b*dy;
        const j=leaf?5.2:1.6;
        return [a*dx+j*sin(gy*.132+gx*.022)+3.4*sin(.011*gy+.027*gx),
          b*dy+j*sin(gx*.137+gy*.019)+3.1*cos(.019*gx-.031*gy)];
      };
      for(let side=0;side<4;side++)for(let i=0;i<n;i++){
        const z=i/n-.5;
        wall.lineTo(...point(side===0?z:side===1?.5:side===2?-z:-.5,side===0?-.5:side===1?z:side===2?.5:-z));
      }
      wall.closePath();
      const tone=rand();
      c.fillStyle=leaf?'rgba(157,194,118,'+(.124+tone*.258)+')':'rgba(214,142,179,'+(.128+tone*.25)+')';
      c.fill(wall);trace(c,wall,3.2,leaf?'#75866f':'#ad7a8b');trace(c,wall,1.23,'#fffce3d1');
      if(fine){
        c.save();c.clip(wall);c.scale(.955,.92);
        trace(c,wall,1.7,leaf?'#6797454d':'#b7739b4a');
        for(let n=0;n<45;n++){
          const a=rand()*TAU,m=rand()>.3?.43:.32;
          dot(c,cos(a)*m*dx,sin(a)*m*dy,rand()*1.63,'#58464631');
        }
        c.restore();
      }
      if(!leaf){
        const a=rand()*.65;
        dot(c,nx,ny,15,'#b680a875',11,a);
        dot(c,nx,ny,11,'#875079c4',9,a);
        dot(c,nx+3,ny-1,3.4,'#543261');
        if(fine)for(let n=0;n<12;n++)dot(c,nx+(rand()-.5)*16,ny+(rand()-.5)*11,rand()*1.7,'#ffebfe49');
      }else if(pore){
        c.rotate((rand()-.5)*1.27);
        const open=2.4+rand()*2;
        dot(c,0,0,open,'#343a32',17.4);
        for(const sign of [-1,1]){
          c.save();c.scale(sign,1);
          const cell=new Path2D();
          cell.moveTo(.2,-21);cell.bezierCurveTo(26,-22,26,22,.2,21);
          cell.bezierCurveTo(-2,16,open*2,3,.2,-21);cell.closePath();
          c.fillStyle='#b9d293';c.fill(cell);trace(c,cell,1.5,'#4c7944');
          for(const [cx,cy] of [[6,-16],[13,-9],[11,0],[14,8],[8,15]]){
            dot(c,cx,cy,2.6,'#307138',1.84,rand()*1.2);
            if(fine)dot(c,cx+.58,cy-.34,1.33,'#83b651',.68);
          }
          c.restore();
        }
      }
      c.restore();
    }
  }
  c.restore();
}

export function createFieldPainter(){
  let density,swimmer,strand,slide,slideKey;
  return function paint(c,w,h,field,time=0){
    const {id,x,y,width,light,clarity}=field;
    const d=Math.min(w,h), px=d/width;
    c.save();
    c.fillStyle='#08151d';c.fillRect(0,0,w,h);
    c.translate(w/2,h/2);
    c.beginPath();c.arc(0,0,d/2,0,TAU);c.clip();
    const shade=c.createRadialGradient(0,0,d*.22,0,0,d*.5);
    c.fillStyle=stops(shade,'#fffae6','#e0e9d9','#cedbca','#99adad');
    c.fillRect(-d/2,-d/2,d,d);
    if(id){
      c.save();
      c.scale(px,px);c.translate(-x,-y);
      c.beginPath();c.arc(0,0,sampleRadius,0,TAU);c.clip();
      // Cache generated tiles at or above the requested physical pixel density.
      const scale=Math.max(1,Math.ceil(px/2));
      if(density!==scale){density=scale;swimmer=strand=null;}
      if(id==='Algae'){
        strand??=filament(177,51,density);
        c.rotate(strandAngle);
        for(let i=-6;i<=6;i++)for(let j=-4;j<=4;j++)
          c.drawImage(strand,j*695-347.5+157*sin(i*8),i*strandPitch-61.5,695,123);
      }else if(id==='Ciliate'){
        swimmer??=ciliate(density);
        for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
          const [u,v,heading]=swimmerPose(i,j,time);
          if(Math.hypot(u-x,v-y)>width/2+132)continue;
          c.save();c.translate(u,v);c.rotate(heading);c.scale(.5,.5);
          c.drawImage(swimmer.body,-274,-153,548,306);
          if(width<2000)movingParts(c,swimmer.hairs,time+12+i*1.41+j*.89);
          c.restore();
        }
      }else{
        // Rasterise each view from cell coordinates at the current device
        // density. Only focus and illumination can reuse a prepared field.
        const key=[id,x,y,width,d].join('|');
        if(key!==slideKey){
          slideKey=key;
          const plate=layer(d,d,1);
          plate.scale(px,px);plate.translate(width/2-x,width/2-y);
          epidermis(plate,field);slide=plate.canvas;
        }
        if(clarity<.998)c.filter='blur('+((1-clarity)*d*.014).toFixed(2)+'px)';
        c.drawImage(slide,x-width/2,y-width/2,width,width);
      }
      c.restore();
      if(clarity<.9){
        c.fillStyle='rgba(220,231,213,'+(.81*(1-clarity))+')';
        c.fillRect(-d/2,-d/2,d,d);
      }
    }
    c.fillStyle='rgba(0,6,14,'+(1-light)+')';c.fillRect(-d/2,-d/2,d,d);
    c.restore();
  };
}
