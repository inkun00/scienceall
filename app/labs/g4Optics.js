// Illustrative live field, not captured imagery. Contrast, enlargement and
// movement are exaggerated to show structures on a small classroom monitor.
// Morphology references: Nikon MicroscopyU galleries, Spirogyra Algae,
// Paramecium Conjugation and Paramecium (Protozoan) Videos.
const W=1024,H=520,TAU=Math.PI*2;
const {sin,cos,abs,pow}=Math;

function layer(w=W,h=H) {
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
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
function background() {
  const c=layer(),rand=generator(921);
  c.fillStyle=stops(c.createRadialGradient(430,218,32,495,266,632),
    '#c6cdc3','#b9c4bb','#a1b2ac','#8b989d');
  c.fillRect(0,0,W,H);
  // Fine suspended debris and soft out-of-plane droplets.
  for(let i=0;i<350;i++){
    const x=rand()*W,y=rand()*H,r=pow(rand(),6)*18+.8;
    const g=c.createRadialGradient(x,y,r*.1,x,y,r);
    g.addColorStop(0,'#efefcd25');g.addColorStop(.44,'#d3cda00a');
    g.addColorStop(.62,'#58687934');g.addColorStop(.77,'#fff8c82e');g.addColorStop(1,'#98949000');
    dot(c,x,y,r,g);
    if(i%14===0) {
      for(let j=0;j<7;j++)granule(c,x+rand()*12,y+rand()*11,.5+rand()*2,'#44504872');
    }
  }
  return c.canvas;
}
function lens() {
  const c=layer(),rand=generator(13);
  const pixels=c.createImageData(W,H);
  for(let i=0;i<pixels.data.length;i+=4) {
    const light=rand()>.46?255:0;
    pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=light;
    pixels.data[i+3]=rand()*11;
  }
  c.putImageData(pixels,0,0);
  // The camera sensor crops the illuminated field at the top and bottom.
  const g=c.createRadialGradient(512,260,100,512,260,561);
  for(const [n,color] of [[0,'#ffead405'],[.65,'#0a27340a'],[.89,'#0c1b2c38'],
    [.96,'#10182768'],[.981,'#181929a8'],[.992,'#263c4bbe'],[1,'#091317']]) g.addColorStop(n,color);
  c.fillStyle=g;c.fillRect(0,0,W,H);
  return c.canvas;
}
// A single cylindrical filament. Render each cell's far turn, cytoplasm
// and near turn separately, so ribbons have both foreshortening and depth.
function filament(seed,radius) {
  const rand=generator(seed),c=layer(1390,Math.ceil(radius*2+144));
  const R=radius,step=R*1.76;
  c.translate(0,c.canvas.height/2);c.lineCap='round';
  const wall=new Path2D();
  for(const sign of [-1,1]) {
    wall.moveTo(0,sign*R);wall.lineTo(c.canvas.width,sign*R);
  }
  membrane(c,wall,.85);
  c.fillStyle=stops(c.createLinearGradient(0,-R,0,R),
    '#374b42be','#b7d6858c','#deecb451','#daeaa732','#b4cc8060','#7fa45097','#1a37477d');
  c.fillRect(0,-R,c.canvas.width,2*R);
  let x=-R;
  while(x<c.canvas.width){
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
    c.fillStyle='#eefcb38a';c.fillRect(0,sign*(R-4),c.canvas.width,1.5);
    for(let j=0;j<740;j++){
      const x=rand()*c.canvas.width;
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
function ciliate() {
  const c=layer(548,306),rand=generator(139);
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
// Blur reusable layers only on focus changes. Combining fine and coarse
// image pyramids keeps the focus rack smooth without per-frame convolutions.
function focalLayer(source) {
  const levels=[source];
  return function draw(c,x,y,scale,angle,blur,opacity=1){
    const level=Math.min(5,Math.log2(1+blur));
    const index=Math.floor(level),weight=level-index;
    const w=source.width,h=source.height;
    c.save();c.translate(x,y);c.rotate(angle);c.scale(scale,scale);
    c.imageSmoothingQuality='medium';
    for(let i=index;i<=Math.ceil(level);i++) {
      if(!levels[i]){
        const factor=Math.max(1,2**(i-1));
        const reduced=layer(Math.round(w/factor),Math.round(h/factor));
        reduced.filter='blur(1.25px)';
        reduced.drawImage(source,0,0,reduced.canvas.width,reduced.canvas.height);
        levels[i]=reduced.canvas;
      }
      c.globalAlpha=opacity*(i===index?1-weight:weight);
      c.drawImage(levels[i],-w/2,-h/2,w,h);
    }
    c.restore();
  };
}
export function createMicroscopeField(canvas) {
  canvas.width=W;canvas.height=H;
  const c=canvas.getContext('2d'),light=background(),glass=lens();
  let algae,swimmer,hairs,priorSlide,priorFocus,priorFrame;
  return (slide,focus,time)=>{
    const moving=slide==='Ciliate',green=slide==='Algae';
    time=Number.isFinite(time)?Math.max(0,time):0;
    const frame=moving?Math.floor(time*20):0;
    focus=Number.isFinite(focus)?Math.max(0,Math.min(1,focus)):0;
    if(priorSlide===slide && priorFocus===focus && priorFrame===frame)return;
    priorSlide=slide;priorFocus=focus;priorFrame=frame;
    const miss=focus-(moving ? .72 : .32);
    const blur=.16+pow(abs(miss),1.55)*110;
    c.drawImage(light,0,0);
    if(green) {
      if(!algae) algae=[focalLayer(filament(177,51)),focalLayer(filament(305,41))];
      const [main,strand]=algae;
      strand(c,490,102,1.08,.51,2.4+abs(miss+.08)*38,.72);
      strand(c,510,493,.93,-.35,1.1+abs(miss-.06)*47,.74);
      main(c,512,251,1,-.31,blur);
    } else if(moving) {
      if(!swimmer){
        const cell=ciliate();
        swimmer=focalLayer(cell.body);hairs=cell.hairs;
      }
      const a=time*.44;
      swimmer(c,967-115*sin(a*.61),489+57*cos(a*.61),.75,Math.atan2(-57*sin(a*.61),-115*cos(a*.61)),3+abs(miss-.1)*42,.64);
      swimmer(c,93+88*sin(a*.8),38+83*cos(a*.8),.62,-a*.8,2+abs(miss+.08)*44,.71);
      const x=512+202*sin(a),y=253+87*cos(a)+6*sin(5*a);
      const turn=Math.atan2(-87*sin(a)+30*cos(5*a),202*cos(a));
      c.save();c.translate(x,y);c.rotate(turn);
      swimmer(c,0,0,1,0,blur);
      if(blur<3){
        c.globalAlpha=(1-blur/3)**2;
        movingParts(c,hairs,time);
      }
      c.restore();
    }
    c.drawImage(glass,0,0);
    c.save();
    c.font='bold 29px "Malgun Gothic",sans-serif';
    c.textBaseline='middle';c.fillStyle='#08181fe0';
    if(green||moving){
      c.fillRect(0,0,288,61);
      c.fillStyle='#eaf7f3';
      c.fillText((green?'40':'100')+'× · 관찰 모형',35,31);
    }else{
      c.textAlign='center';c.font='bold 38px "Malgun Gothic",sans-serif';
      c.fillText('프레파라트를 올려요',W/2,H/2);
    }
    c.restore();
  };
}
