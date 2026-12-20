import { stars, figures, starById } from './schoolSkyCatalogue.js';
import { degree, horizon, polarTime, starAngle, tau, seasonAt } from '../physics/earthMotion.js';

const named=new Map([
  [11767,'북극성'],[54061,'두베'],[53910,'메라크'],[67301,'알카이드'],[65378,'미자르'],
  [6686,'셰다르'],[746,'카프'],[49669,'레굴루스'],[102098,'데네브'],[113963,'마르카브'],
  [27989,'베텔게우스'],[24436,'리겔'],[91262,'베가'],[97649,'알타이르'],[32349,'시리우스'],
]);
const regions=['Leo','Cyg','Peg','Ori'];
const bright=[49669,102098,113963,27989];
const poleFigures=['UMa','Cas'];
const northLimit=47;
const poleStarIds=[11767,...poleFigures.flatMap(id=>figures[id].flat())];
const left=(deg)=>Math.cos(deg*degree),up=(deg)=>Math.sin(deg*degree);

export function polePoint(star,hours){
  const angle=polarTime(hours)-star.ra;
  const r=Math.tan((90-star.dec)*degree/2)/Math.tan(northLimit*degree/2);
  return [-r*up(angle),-r*left(angle)];
}
export function zenithPoint(star,lst){
  const v=horizon(star.ra,star.dec,lst),r=(90-v.altitude)/90;
  // Face up with the top of the chart pointing north. East is to the left.
  return [-up(v.azimuth)*r,-left(v.azimuth)*r];
}
export function nearby(p){
  const time=polarTime(p.value/60),[x,y]=p.reticle;
  let best=Infinity,closest;
  for(const id of poleStarIds){
    const star=starById.get(id);
    const [u,v]=polePoint(star,p.value/60);
    const d=Math.hypot(u-x,v-y);
    if(d<best){best=d;closest={star,x:u,y:v,name:named.get(id)||'HIP '+id,sky:horizon(star.ra,star.dec,time)};}
  }
  return closest;
}
export function brightStar(season){
  const id=bright[season.i],s=starById.get(id);
  return {...horizon(s.ra,s.dec,season.lst),name:named.get(id),id};
}

function circle(c,x,y,r,fill,stroke,width=1){
  c.beginPath();c.arc(x,y,r,0,tau);
  if(fill){c.fillStyle=fill;c.fill();}
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke();}
}
function text(c,value,x,y,color,size,max=275){
  c.font='700 '+size+'px system-ui,sans-serif';
  c.textAlign='center';c.textBaseline='middle';
  c.fillStyle=color;c.strokeStyle='#052034';c.lineWidth=6;c.lineJoin='round';
  c.strokeText(value,x,y,max);c.fillText(value,x,y,max);
}
function shape(c,list,points,colour,weight){
  c.strokeStyle=colour;c.lineWidth=weight;c.lineCap='round';
  for(const line of list){
    c.beginPath();let started=false;
    for(const id of line){
      const point=points.get(id);
      if(!point){started=false;continue;}
      if(!started)c.moveTo(...point);else c.lineTo(...point);
      started=true;
    }
    c.stroke();
  }
}

export function drawChart(c,size,q,p){
  const pole=q==='star-path',hours=p.value/60;
  const season=pole?null:seasonAt(p.value,p.parameter);
  const focus=pole?nearby(p):brightStar(season);
  const fig=pole?poleFigures:[regions[season.i]];
  const anchors=new Set(fig.flatMap(id=>figures[id].flat()));
  const points=new Map();
  const radius=442;
  c.save();c.clearRect(0,0,size,size);
  c.translate(size/2,size/2);c.scale(size/1000,size/1000);
  circle(c,0,0,499,'#0a2133','#436876',2);
  const gradient=c.createRadialGradient(-111,-84,25,0,0,450);
  gradient.addColorStop(0,'#071127');gradient.addColorStop(.74,'#0d253f');gradient.addColorStop(1,'#1b4460');
  circle(c,0,0,radius,gradient,'#79a0af',2);
  for(let j=0;j<120;j++){
    const x=Math.cos(tau*j/120),y=Math.sin(tau*j/120),len=j%5===0?19:6;
    c.strokeStyle=j%5?'#30718a':'#93c1bc';c.lineWidth=j%5?1.3:2.4;
    c.beginPath();c.moveTo(445*x,445*y);c.lineTo((445+len)*x,(445+len)*y);c.stroke();
  }
  c.save();c.beginPath();c.arc(0,0,radius,0,tau);c.clip();
  c.setLineDash([3,7]);
  for(let j=1;j<=3;j++)circle(c,0,0,j*radius/4,null,'#4781a488',1.8);
  c.beginPath();c.strokeStyle='#4b9dae88';
  for(let j=0;j<6;j++){
    const x=radius*Math.cos(tau*j/12),y=radius*Math.sin(tau*j/12);
    c.moveTo(x,y);c.lineTo(-x,-y);
  }
  c.stroke();c.setLineDash([]);
  if(!pole&&p.off){
    text(c,'지구의를 고리에 놓아요',0,0,'#fce4a7',38,550);
    c.restore();c.restore();return;
  }
  for(const star of stars){
    if(pole&&(star.dec<90-northLimit||horizon(star.ra,star.dec,polarTime(hours)).altitude<0))continue;
    const [x,y]=pole?polePoint(star,hours):zenithPoint(star,season.lst);
    if(Math.hypot(x,y)>(pole?1.06:1))continue;
    points.set(star.id,[radius*x,radius*y]);
  }
  if(pole&&p.trails&&hours>0){
    for(const [id,[x,y]] of points){
      const a=Math.atan2(y,x);
      c.beginPath();c.arc(0,0,Math.hypot(x,y),a,a+starAngle(hours)*degree);
      c.strokeStyle=anchors.has(id)?'#8ddbeb88':'#b6eaff37';c.lineWidth=anchors.has(id)?3:1.5;c.stroke();
    }
  }
  if(p.lines)for(const id of fig)shape(c,figures[id],points,id==='Cas'?'#74cbd9':'#f6bf6c',3.2);
  for(const [id,[x,y]] of points){
    const star=starById.get(id);
    const r=Math.max(1.3,7.8-star.mag*1.66)+(anchors.has(id)?1.75:0);
    const color=star.bv>1?'#ffd7a1':star.bv<.15?'#b6e0ff':'#fffaf1';
    if(r>4){
      circle(c,x,y,r*2.5,'#a9e7ff1f');
      circle(c,x,y,r*1.49,'#d1efff40');
    }
    circle(c,x,y,r,color);
  }
  if(pole){
    // Stereographic projection of the northern horizon (latitude 37°).
    // Clip the ends of trails that dip below the ground.
    const b=37*degree;
    c.beginPath();c.moveTo(-600,600);
    for(let i=-90;i<=90;i++){
      const R=radius/(Math.tan(northLimit*degree/2)*(1+Math.cos(b)*left(i)));
      c.lineTo(R*up(i),R*Math.sin(b)*left(i));
    }
    c.lineTo(600,600);c.closePath();c.fillStyle='#15323a';c.fill();
    c.lineWidth=2;c.strokeStyle='#548780';c.stroke();
    text(c,'북쪽 지평선',0,386,'#b5eee8',23);
    // The actual pole is distinct from Polaris. Its offset is small
    // even in a long exposure.
    const [x,y]=points.get(11767);
    circle(c,0,0,16,null,'#63eecc',2.4);
    circle(c,x,y,4.2,'#ffdf80');
    text(c,'북극성',0,42,'#ffe491',26);
    if(p.lines)for(const [id,name] of [[54061,'북두칠성'],[4427,'카시오페이아자리']]){
      const [sx,sy]=points.get(id);
      text(c,name,sx*.72,sy*.72,'#dff9f6',26);
    }
    const [tx,ty]=p.reticle.map(v=>radius*v);
    if(Math.hypot(tx,ty)>8){
      circle(c,tx,ty,23,null,'#6cfdc9',3);
      const [fx,fy]=points.get(focus.star.id)||[tx,ty];
      circle(c,fx,fy,12,null,'#fff6b3',2);
    }
  }else{
    const pt=points.get(focus.id);
    if(pt){
      const [x,y]=pt;
      circle(c,x,y,17,null,'#f9d677',3);
      text(c,focus.name,x*.84,y*.84+(y<0?20:-20),'#ffe491',28,168);
    }
    const point=zenithPoint({ra:season.ra+180,dec:-season.dec},season.lst);
    const [x,y]=point.map(v=>v*radius);
    if(Math.hypot(x,y)<=radius){
      c.beginPath();c.moveTo(x-10,y);c.lineTo(x+10,y);c.moveTo(x,y-10);c.lineTo(x,y+10);
      c.lineWidth=3;c.strokeStyle='#75f1e2';c.stroke();
    }
  }
  c.restore();
  const labels=pole?['위','왼쪽','아래','오른쪽']:['북','동','남','서'];
  const locations=[[0,-470],[-469,0],[0,470],[469,0]];
  labels.forEach((l,i)=>text(c,l,...locations[i],'#cfefeb',28,i%2?55:80));
  c.restore();
}
