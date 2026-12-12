import * as T from 'three';

const tau=2*Math.PI;
const V=(...a)=>new T.Vector3(...a);

// A tapered blade with a folded midrib. Lateral veins sit on the curved surface.
export function leafBlade(parent,length,width){
  const points=[],idx=[],tints=[];
  const point=(u,w)=>{
    const spread=Math.max(0,Math.sin(Math.PI*u))**.78;
    return [u*length,length*(.117*Math.sin(Math.PI*u)-.079*u*u)+width*.23*spread*Math.abs(w),width*spread*w];
  };
  for(let i=0;i<=24;i++){
    for(let j=0;j<=8;j++){
      const u=i/24,w=j/4-1;
      points.push(...point(u,w));
      const c=new T.Color(j===4?0xacc85c:0x448722);
      tints.push(...c.multiplyScalar(.84+.19*Math.sin(i*1.49)+.08*w).toArray());
      const n=i*9+j;
      if(j<8&&i<24)idx.push(n,n+1,n+9,n+1,n+10,n+9);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(tints,3));
  geo.setIndex(idx);geo.computeVertexNormals();
  const leaf=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide}));
  const lines=[];
  for(let i=1;i<=7;i++)for(const sign of [-1,1]){
    const pt=j=>{
      const p=point(i*.106+j*.021,j*sign*.119);
      p[1]+=.005*length;
      return p;
    };
    for(let j=0;j<7;j++)lines.push(...pt(j),...pt(j+1));
  }
  const ribs=new T.BufferGeometry();
  ribs.setAttribute('position',new T.Float32BufferAttribute(lines,3));
  const veins=new T.LineSegments(ribs,new T.LineBasicMaterial({color:0xb4d466}));
  // Lines have a wide default picking tolerance. Only the physical leaf
  // surface can intercept a pointer directed at the neighbouring animal.
  veins.raycast=()=>{};
  leaf.add(veins);
  leaf.castShadow=leaf.receiveShadow=true;
  parent.add(leaf);
  return leaf;
}

function thread(parent,points,width,material){
  const g=new T.TubeGeometry(new T.CatmullRomCurve3(points.map(a=>V(...a))),6,width,5);
  const mesh=new T.Mesh(g,material);
  parent.add(mesh);
}

// Structures remain children of the movable sample and follow its rotation.
export function plantDetails(q,node){
  const stem=new T.MeshStandardMaterial({color:0x488130});
  const root=new T.MeshStandardMaterial({color:0xd5ab6c});
  if(q==='roots'||q==='leaves'){
    for(let j=0;j<2;j++){
      const specimen=node((q==='roots'?'Plant':'Branch')+j);
      if(q==='roots')for(let i=0;i<7;i++){
        const x=.069*Math.cos(i),z=.069*Math.sin(i);
        for(let k=0;k<4;k++){
          const f=.29+.173*k,d=(k%2?1:-1)*.56;
          const p=[x*f,.16-.145*f,z*f],dx=x*f+z*d,dz=z*f-x*d;
          thread(specimen,[p,[dx,p[1]-.018,dz],[dx+.015,p[1]-.039,dz+.012]],.0029,root);
        }
      }
      if(q==='leaves'&&j===1)continue;
      for(let i=0;i<3;i++){
        const sign=i%2?1:-1;
        const leaf=leafBlade(specimen,.194,.054);
        leaf.position.set(.079*sign,.29+i*.074,0);
        leaf.rotation.set(0,sign<0?Math.PI+.24:-.23,.33);
      }
    }
  }else if(q==='flower-fruit'){
    const gold=new T.MeshStandardMaterial({color:0xf3a219});
    for(let i=0;i<3;i++){
      const target=node('Specimen'+i);
      const top=[.177,.28,.35][i];
      thread(target,[[0,top,0],[0,top+.036,0],[.023,top+.053,.004]],.008,stem);
      for(let j=0;j<8;j++){
        const a=j*tau/8,x=Math.cos(a),z=Math.sin(a);
        if(!i){
          const p=[.06*x,.187+.009*Math.cos(a*3),.06*z];
          thread(target,[[.024*x,.131,.024*z],[.049*x,.158,.049*z],p],.003,stem);
          const pollen=new T.Mesh(new T.SphereGeometry(.009,9,6),gold);
          pollen.position.set(...p);target.add(pollen);
        }else{
          const leaf=leafBlade(target,.083,.022);
          leaf.position.y=top;leaf.rotation.set(0,a,-.2);
        }
      }
    }
  }
}

// Broad, crinkled host leaf. The midrib and its branches use the same
// surface function as the blade so they follow every fold when viewed edge-on.
export function cabbageLeaf(parent,vein){
  const positions=[],colors=[],triangles=[];
  const rows=84,cols=56;
  function surface(u,w){
    const span=Math.max(0,Math.sin(Math.PI*u))**.53;
    const edge=w*w;
    const curl=Math.sin(tau*(u*6.2+.19*w))+.51*Math.sin(tau*(u*13.2-.4*w));
    const width=.554*span*(.63+.65*u)*(1+.051*edge*curl);
    const x=1.47*u-.772+.017*edge*Math.cos(24*u);
    const z=w*width+.016*Math.sin(tau*u);
    const cup=.057*edge*span;
    const ripple=.019*edge*edge*curl*span;
    const bulge=.011*(1-Math.cos(44*u-6*Math.abs(w)))*Math.abs(w)*span;
    const y=.239-.075*(1-u)**9+cup+ripple+bulge;
    return [x,y,z];
  }
  for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
    const u=i/rows,w=2*j/cols-1;
    positions.push(...surface(u,w));
    const shade=new T.Color(0x8fab48).lerp(new T.Color(0x387136),Math.min(1,u*.6+.41*Math.abs(w)));
    const relief=Math.sin(u*45-6*Math.abs(w))*Math.sin(w*27+u*21);
    colors.push(...shade.multiplyScalar(1+.088*relief+.066*Math.sin(147*u+21*w)).toArray());
    const n=i*(cols+1)+j;
    if(i<rows&&j<cols)triangles.push(n,n+1,n+cols+1,n+1,n+cols+2,n+cols+1);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(triangles);geometry.computeVertexNormals();
  const leaf=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.61}));
  leaf.name='Cabbage blade';leaf.receiveShadow=leaf.castShadow=true;parent.add(leaf);
  const midrib=0xc8d58f,minor=0x9db573;
  // The petiole rises from the rosette and gradually flattens into the midrib.
  const base=V(-1.035,-.047,-.017);
  const stalk=new T.CatmullRomCurve3([base,V(-.991,.047,-.014),V(-.918,.11,-.008),
    V(-.829,.144,0),V(...surface(0,0)),V(...surface(.033,0))]);
  const petiole=new T.Mesh(new T.TubeGeometry(stalk,24,.032,12),
    new T.MeshStandardMaterial({color:0xc8d58f,roughness:.72}));
  petiole.name='Leaf stalk';
  petiole.castShadow=true;
  parent.add(petiole);
  for(let i=0;i<6;i++){
    const angle=1.15+.791*i;
    const companion=leafBlade(parent,.58+.16*Math.cos(i*4.25),.179+.036*Math.sin(3*i));
    companion.position.set(-1.008,.021,-.016);
    companion.rotation.set(0,angle,.38+.43*Math.abs(Math.sin(i*2.04)));
  }
  for(let i=0;i<28;i++){
    const u=i/28;
    vein(surface(u,0),surface(u+1/28,0),.004+.024*(1-u)**3,midrib);
  }
  for(const side of [-1,1])for(let i=0;i<7;i++){
    const base=.054+.114*i+.012*side+.017*Math.sin(3.78*i+side);
    const reach=.852+.115*Math.sin(i*2.11+side);
    const skew=.049*Math.cos(i*1.54-side);
    const branchPoint=(f,bend=0,spread=0)=>surface(
      base+(.112+skew)*f+.056*f*f+.009*Math.sin(f*6.1+i)*f+bend,side*(f*reach+spread));
    const branch=f=>branchPoint(f);
    for(let j=0;j<16;j++){
      const u=j/17;
      vein(branch(u),branch(u+1/17),.009-.005*u,midrib);
      if(j===4||j===8||j===11){
        for(const direction of [-1,1]){
          const rib=t=>branchPoint(u,t*(.034+.059*direction+.014*Math.sin(i+j+t)),
              (.183+.041*Math.cos(i+side+j))*t);
          for(let n=0;n<5;n++)vein(rib(n/5),rib((n+1)/5),.0026,minor);
        }
      }
    }
  }
}
