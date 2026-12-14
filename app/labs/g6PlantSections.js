const tau=2*Math.PI;
const skins=['#537743','#679537','#ab3022'],walls=['#c5d777','#a9c848','#f6653d'];
const seeds=['#eff1bd','#efe8bd','#ffe08a'];
function dot(c,x,y,r,h,a,color){
  c.beginPath();c.ellipse(x,y,r,h,a,0,tau);c.fillStyle=color;c.fill();
}
function random(){
  let seed=73648;
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
}

// A three-loculed tomato. Use the same transverse arrangement, rotation and
// seed attachment sites in the physical slice and in the larger view.
export function fruitFace(c,i,r=200){
  c.save();c.scale(r/200,r/200);
  const rand=random();
  dot(c,0,0,200,200,0,skins[i]);
  dot(c,0,0,194,194,0,walls[i]);
  for(let n=0;n<3300;n++){
    const a=rand()*tau,b=Math.sqrt(rand())*192;
    dot(c,Math.cos(a)*b,Math.sin(a)*b,.6+rand()*1.32,.4+rand(),a,n%3?'#63181a21':'#fff3ba44');
  }
  for(let k=0;k<3;k++){
    c.save();c.rotate(k*tau/3);
    c.beginPath();c.moveTo(-108,-108);
    c.bezierCurveTo(-68,-183,65,-177,114,-110);
    c.bezierCurveTo(148,-63,63,-45,24,-27);
    c.bezierCurveTo(-2,-14,-12,-23,-39,-35);
    c.bezierCurveTo(-79,-53,-148,-51,-108,-108);
    c.fillStyle=['#789742','#698d24','#bc4720'][i];c.fill();
    c.strokeStyle=['#94a45b','#668318','#b93f2c'][i];c.lineWidth=6;c.stroke();
    c.save();c.clip();
    for(let n=0;n<442;n++){
      const x=rand()*258-129,y=rand()*165-176;
      dot(c,x,y,2+rand(),.5,rand(),n%2?'#fbed8569':'#ffe48053');
    }
    c.restore();
    c.beginPath();c.moveTo(-29,0);c.lineTo(-15,-59);
    c.bezierCurveTo(-131,-114,-18,-146,15,-109);
    c.bezierCurveTo(77,-125,85,-71,21,-61);c.lineTo(31,0);
    c.fillStyle=['#d8e582','#d4df89','#fe9263'][i];c.fill();
    for(let j=0;j<10;j++){
      const a=(j-.33)*.32,x=-81*Math.cos(a),y=-78-55*Math.sin(a);
      const rx=i===0?5:i===1?7:10,ry=i===0?8:i===1?11:14;
      dot(c,x,y,rx+2,ry+2,a-1.59,'#49401970');
      dot(c,x,y,rx,ry,a-1.59,seeds[i]);
      dot(c,x-1.5,y-1.6,.49*rx,.81*ry,a-1.59,i?'#f6ca6e':'#f8fad0');
    }
    c.restore();
  }
  dot(c,0,0,44,44,0,['#d5e77a','#d5df89','#ffab75'][i]);
  c.restore();
}

export function stemFace(c,stain,r=200){
  const rand=random();
  c.save();c.scale(r/200,r/200);
  dot(c,0,0,200,200,0,'#3e6d34');dot(c,0,0,191,191,0,'#a3b771');
  for(let y=-190;y<191;y+=11){
    for(let x=-190;x<191;x+=12){
      const u=x+3*rand(),v=y+4*rand();
      if(Math.hypot(u,v)>184)continue;
      dot(c,u,v,5.2+rand(),5.2,0,Math.hypot(u,v)>136?'#c1d587':'#ecedbe');
    }
  }
  for(let i=0;i<6;i++){
    c.save();c.rotate(i*tau/6);
    dot(c,0,-139,33,21,0,'#558a4e');
    dot(c,0,-114,30,32,0,'#899159');
    for(let j=0;j<7;j++){
      const x=j<3?(j-1)*17:(j-4.5)*11;
      const y=j<3?-103:-121;
      const radius=j<3?9:5.8;
      dot(c,x,y,radius,radius,0,stain?'#a72c46':'#587946');
      dot(c,x,y,radius*.68,radius*.68,0,stain?'#ee5564':'#f7e8bc');
    }
    for(let j=0;j<17;j++)dot(c,rand()*40-20,-135-rand()*14,2.4,3.4,0,'#7da95e');
    c.restore();
  }
  c.restore();
}

export function paintPlantSection(c,w,h,q,i,stain,yaw=0){
  c.save();
  c.fillStyle='#102f35';c.fillRect(0,0,w,h);
  if(i<0){c.restore();return;}
  const stem=q==='stems';
  c.scale(w/1200,h/496);
  c.save();c.translate(280,248);c.rotate(-yaw);
  if(stem)stemFace(c,stain,216);else fruitFace(c,i,216);
  c.restore();
  c.textAlign='left';c.fillStyle='#f3f7d3';c.font='700 62px sans-serif';
  c.fillText(stem?'줄기의 가로 단면':['꽃의 씨방','덜 익은 열매','익은 열매'][i],582,116,568);
  c.fillStyle='#aee8cc';c.font='600 43px sans-serif';
  const lines=stem?[stain?'붉은색 고리 무리  ·  물관':'물관에 색소가 닿기 전', '초록색 무리  ·  체관 쪽','가운데 밝은 부분  ·  속']:
    i===0?['연한 알갱이  ·  밑씨','바깥 테두리  ·  씨방벽','가운데와 이어진 세 칸']:
      [i===1?'연한 알갱이  ·  자라는 씨':'노란 알갱이  ·  씨','씨를 둘러싼 열매의 벽','꽃의 씨방과 비교해 봐요'];
  lines.forEach((line,j)=>c.fillText(line,584,219+78*j,575));
  c.restore();
}
