import {BoxGeometry, Float32BufferAttribute, Vector3} from 'three';
import {
  boundaryAt, boundaryReading, clamp, depthCm, surfaceHeight, rockNames,
  grainMatches, grainDescriptions, moldHeights, inferEnvironment,
  fossilConclusions, fossils, lessons,
} from '../physics/g5Term1AUnit3d.js';

const indices=[0,1,2];
const sampleAt=(p,spacing,z,rx,rz)=>indices.findIndex(i=>
  Math.abs(p.x-(i-1)*spacing)<=rx && Math.abs(p.z-z)<=rz);
const lensAt=p=>sampleAt(p,.84,-.25,.29,.19);
const slotAt=p=>sampleAt(p,.84,.045,.24,.14);
// The bristles are 7 cm behind the brush pivot.
const brushAt=p=>sampleAt(p,.89,-.13,.34,.26);
const {clay,radius,align,press,lift}=moldHeights;

// The GLB imprint sticks out of a flat slab. Sample the undersides of
// the shell's ellipsoidal ribs to press an actual hollow into the slab.
function makeClay(node) {
  const slab=node('Clay'), stamp=node('Imprint');
  stamp.visible=false;
  const geo=new BoxGeometry(1,1,1,160,1,104);
  slab.geometry=geo;
  slab.material=slab.material.clone();
  slab.material.vertexColors=true;
  const vertices=geo.attributes.position;
  const colors=new Float32BufferAttribute(new Float32Array(vertices.count*3).fill(1),3);
  geo.setAttribute('color',colors);
  const ribs=node('Shell').children.map(rib=>{
    rib.updateMatrix();
    return {inverse:rib.matrix.clone().invert(),ry:rib.scale.y};
  });
  const p=new Vector3(), profile=[];
  for (let i=0;i<vertices.count;i++) {
    if (vertices.getY(i)<0) continue;
    const x=vertices.getX(i)*slab.scale.x+slab.position.x-stamp.position.x;
    const z=vertices.getZ(i)*slab.scale.z+slab.position.z-stamp.position.z;
    let depth=0;
    for (const {inverse,ry} of ribs) {
      p.set(x,0,z).applyMatrix4(inverse);
      if (p.lengthSq()<1) depth=Math.max(depth,ry*Math.sqrt(1-p.lengthSq()));
    }
    if (depth) profile.push([i,depth]);
  }
  let last;
  return height=>{
    const gap=clamp(height-clay,0,radius);
    if (gap===last) return;
    last=gap;
    for (const [i,depth] of profile) {
      const dent=Math.max(0,depth-gap), shade=1-.55*dent/radius;
      vertices.setY(i,.5-dent/slab.scale.y);
      colors.setXYZ(i,shade,shade,shade);
    }
    vertices.needsUpdate=colors.needsUpdate=true;
    geo.computeVertexNormals();
  };
}

export function createObservations({quest,node,move,home,vec,plaque,bench,targets,highlights}) {
  const labels=lessons[quest][2];
  const tagLabels=[];
  if (quest==='grains') rockNames.forEach((name,i)=>{
    const id='Tag'+i, p=node(id).position;
    const sign=plaque(name,p.x,p.y+.072,p.z,.40);
    bench.preparePart(sign,id,targets,highlights);
    tagLabels.push(sign);
  });
  if (quest==='layers') {
    const ruler=node('Ruler');
    // The two upper bands in the GLB are almost the same shade of brown.
    for (const band of ruler.parent.children) {
      if (band.material?.name==='wood') band.material.color.setHex(0x745338);
      if (band.material?.name==='mud') band.material.color.setHex(0xbb674b);
    }
    for (const part of ruler.children) {
      // Keep 1 cm graduations and room to grasp the handle at the lowest reading.
      if (part.material.name==='dark') part.position.y*=.01/.023;
      if (part.material.name==='gold') {part.scale.y=.22;part.position.y=.04;}
      if (part.material.name==='red') {
        part.material.color.setHex(0xfb2529);
        part.scale.x=.40;
        part.position.set(-.26,0,-.02);
      }
    }
  }
  const dent=quest==='mold' ? makeClay(node) : null;
  const shellAt=y=>vec(0,y,-.12);
  let before;

  function view(s,held) {
    if (quest==='layers') {
      move('Ruler',vec(.67,s.height,.18));
      return '맨 위에서 '+depthCm(s.height)+' cm'+(boundaryAt(s.height)<0?'':' · 경계 근처');
    }
    if (quest==='grains') {
      const sample=lensAt(node('Lens').position);
      for (const i of indices) {
        node('Rock'+i).scale.setScalar(sample===i?1.32:1);
        const slot=s.tags.indexOf(i);
        if (slot>=0) move('Tag'+i,vec((slot-1)*.84,.148,.045));
        const tag=node('Tag'+i).position;
        tagLabels[i].position.set(tag.x,tag.y+.072,tag.z);
      }
      if (held?.startsWith('Tag')) {
        const slot=slotAt(node(held).position);
        if (slot>=0) return labels[slot]+' · '+(s.seen[slot]?grainDescriptions[slot]:'관찰 전');
      }
      return sample<0?'확대경을 표본 위에 놓아 보세요':grainDescriptions[sample];
    }
    if (quest==='mold') {
      if (held!=='Shell' && s.aligned) move('Shell',shellAt(s.pressedY || align));
      if (s.stage===3) move('Cover',vec(0,clay+.04,-.20));
      const y=node('Shell').position.y;
      dent(s.pressedY || (s.aligned?y:align));
      if (s.stage===0 && s.aligned) return y<=press?'눌렸어요. 손을 놓으세요':'껍데기를 아래로 누르세요';
      if (s.stage===1) return y>=lift?'손을 놓고 자국을 살펴보세요':'껍데기를 위로 들어 올리세요';
      if (s.stage===2) return '줄무늬 자국 위에 모래 덮개를 놓으세요';
      return s.stage===3?'모래가 자국을 덮었어요':'껍데기를 찰흙 가운데 위로 옮기세요';
    }
    s.dust.forEach((fraction,i)=>{
      const cover=node('Dust'+i);
      cover.visible=fraction<1;
      cover.scale.x=.67*Math.max(.001,1-fraction);
      cover.position.x=(i-1)*.89+.335*fraction;
    });
    const i=brushAt(node('Brush').position);
    return i<0?'드러난 표본 '+s.dust.filter(v=>v===1).length+' / 3'
      : labels[i]+' · '+(s.dust[i]===1?fossils[i]:Math.floor(100*s.dust[i])+'%');
  }

  function start(s,id) {
    if (id.startsWith('Tag') && s.tags.includes(Number(id.at(-1)))) return 'locked';
    if ((id==='Shell' && s.stage>=2) || (id==='Cover' && s.stage===3)) return 'locked';
    before={position:node(id).position.clone(),dust:s.dust?.slice()};
    if (id.startsWith('Tag')) home('Lens');
    return id==='Ruler' || (id==='Shell' && s.aligned) ? 'vertical' : 'horizontal';
  }

  function drag(s,id,target,old) {
    if (id==='Ruler') {
      s.height=clamp(target.y,.16,surfaceHeight);
      return;
    }
    if (id==='Shell' && s.aligned) {
      move(id,shellAt(clamp(target.y,s.pressedY || clay,.68)));
      return;
    }
    const p=target.clone();
    if (id==='Brush') {
      const i=brushAt(p);
      if (i>=0 && i===brushAt(old))
        s.dust[i]=Math.min(1,s.dust[i]+Math.abs(p.x-old.x)/1.05);
      p.y=.36;
    } else if (id==='Shell') p.y=align;
    else if (id==='Cover') p.y=.34;
    else if (id==='Lens') p.y=.36;
    else p.y=.20;
    move(id,p);
  }

  function release(s,id,target,cancelled) {
    if (cancelled) {
      if (id==='Ruler') s.height=before.position.y;
      if (id==='Brush') s.dust=before.dust;
      move(id,before.position);
      return;
    }
    if (id==='Ruler') {
      const i=boundaryAt(s.height);
      if (i<0) return '두 층의 색이 바뀌는 곳에 빨간 선을 맞춰 보세요.';
      s.measured[i]=s.height;
      return boundaryReading(i,s.height);
    }
    if (id==='Lens') {
      const i=lensAt(target);
      if (i<0) {home(id);return '표본의 알갱이 위에 확대경을 놓아 보세요.';}
      s.seen[i]=true;
      return labels[i]+' · '+grainDescriptions[i];
    }
    if (id.startsWith('Tag')) {
      const tag=Number(id.at(-1)), slot=slotAt(target);
      home(id);
      if (slot<0) return '표본 바로 앞의 빈 홈에 이름표를 놓으세요.';
      if (!s.seen[slot]) return labels[slot]+'을 먼저 확대경으로 관찰해 보세요.';
      if (s.tags[slot]>=0) return '이미 이름표가 놓인 홈이에요.';
      if (!grainMatches(slot,tag)) return rockNames[tag]+'과 맞지 않아요. '+grainDescriptions[slot];
      s.tags[slot]=tag;
      return labels[slot]+' · '+rockNames[tag]+' · '+grainDescriptions[slot];
    }
    if (id==='Shell') {
      const y=node(id).position.y;
      if (!s.aligned) {
        if (Math.abs(target.x)>.27 || Math.abs(target.z+.12)>.21) {
          home(id);
          return '껍데기를 찰흙 가운데 위에 놓으세요.';
        }
        s.aligned=1;
        return '껍데기를 다시 잡아 아래로 꾹 누른 뒤 놓으세요.';
      }
      if (s.stage===0) {
        if (y>press) return '찰흙에 껍데기가 잠길 만큼 아래로 누르세요.';
        s.pressedY=y;
        s.stage=1;
        return '껍데기를 다시 잡아 위로 들어 올린 뒤 놓으세요.';
      }
      if (y<lift) return '껍데기를 찰흙에서 더 높이 들어 올려 보세요.';
      s.liftedY=y;
      s.stage=2;
      s.aligned=0;
      home(id);
      return '줄무늬가 패였어요. 살펴본 뒤 모래 덮개를 놓으세요.';
    }
    if (id==='Cover') {
      home(id);
      if (s.stage!==2) return '껍데기를 눌렀다가 들어 올려 자국을 먼저 확인하세요.';
      if (Math.abs(target.x)>.24 || Math.abs(target.z+.20)>.18) return '자국 가운데에 덮개를 놓으세요.';
      s.stage=3;
      return '이처럼 묻힌 흔적이 오래 보존되면 화석이 될 수 있어요.';
    }
    home('Brush');
    return s.dust.some((d,i)=>d===1 && !s.entries[i])
      ? '드러난 무늬와 관찰 기록을 보고 옛 환경을 추리하세요.'
      : '표본 위에서 붓을 좌우로 여러 번 쓸어 보세요.';
  }

  function infer(s,i,answer) {
    if (quest!=='clues' || !indices.includes(i) || s.entries[i]) return;
    if (s.dust[i]!==1) return '먼저 붓으로 무늬를 드러내세요.';
    if (!inferEnvironment(i,answer)) return [
      '이 조개류가 사는 물은 어떤 물일까요?',
      '이 고사리와 비슷한 식물은 어디에서 잘 자랄까요?',
      '발가락 모양이 눌릴 만큼 땅이 단단했을까요, 물렀을까요?',
    ][i];
    s.entries[i]=answer;
    return fossilConclusions[i];
  }

  return {view,start,drag,release,infer,reset(){before=null;}};
}
