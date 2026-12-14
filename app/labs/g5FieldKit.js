import * as THREE from 'three';

// Blend the local CC0 outcrop photograph with a light ground. Retain the
// specimen colour, use the same photographed surface to modulate relief.
export async function prepareStone(bench) {
  const image=await new THREE.ImageLoader().loadAsync('/art/field/rock_face_03.webp');
  const c=document.createElement('canvas');
  c.width=c.height=768;
  const g=c.getContext('2d');
  g.fillStyle='#ffffff';g.fillRect(0,0,768,768);
  g.filter='grayscale(1) contrast(1.42) brightness(1.42)';
  g.globalAlpha=.78;g.drawImage(image,0,0,768,768);
  const map=new THREE.CanvasTexture(c);
  map.wrapS=map.wrapT=THREE.MirroredRepeatWrapping;
  map.anisotropy=4;
  bench.ownedTex.push(map);
  return (object,color,bumpScale=.003)=>{
    const m=object.material;
    if(!object.geometry.attributes.uv){
      // Original untextured field specimens have no UV stream. Use the
      // upper face as the reference plane for the sediment pattern.
      const p=object.geometry.attributes.position,uv=new Float32Array(p.count*2);
      for(let j=0;j<p.count;j++){
        uv[2*j]=p.getX(j)+.5;
        uv[2*j+1]=p.getZ(j)+.5+.13*p.getY(j);
      }
      object.geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    }
    if(color)m.color.setHex(color);
    m.map=map;m.bumpMap=map;m.bumpScale=bumpScale;
    m.roughness=.86;m.needsUpdate=true;
    return object;
  };
}

export function finishTray(bench,tray,root){
  // A patterned non-slip working surface, raised edge and pressed corner rivets.
  const c=document.createElement('canvas');
  c.width=128;c.height=128;
  const g=c.getContext('2d');
  g.fillStyle='#ffffff';g.fillRect(0,0,128,128);
  for(let y=0;y<128;y+=8)for(let x=0;x<128;x+=8){
    g.fillStyle='#c3c3c3';g.fillRect(x,y,3,3);
    g.fillStyle='#dfdfdf';g.fillRect(x+4,y+4,3,3);
  }
  const mat=new THREE.CanvasTexture(c);
  mat.wrapS=mat.wrapT=THREE.RepeatWrapping;
  mat.repeat.set(12,6);mat.anisotropy=4;bench.ownedTex.push(mat);
  const pad=fit(root,new THREE.BoxGeometry(2.94,.003,1.46),0x214957,0,.0775,0,0);
  pad.material.map=mat;
  tray.material=tray.material.clone();
  tray.material.color.setHex(0x142f39);
  for(const k of [-1,1]){
    fit(root,new THREE.BoxGeometry(2.978,.036,.026),0x90b2b6,0,.078,.735*k);
    fit(root,new THREE.BoxGeometry(.025,.036,1.46),0x90b2b6,1.474*k,.078,0);
    for(const z of [-.69,.69]){
      fit(root,new THREE.CylinderGeometry(.028,.031,.014,18),0xc4d3d4,1.435*k,.084,z);
      fit(root,new THREE.BoxGeometry(.028,.005,.006),0x425257,1.435*k,.091,z);
    }
  }
}

export function fit(parent,geometry,color,x=0,y=0,z=0,metalness=.44){
  const part=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color,metalness,roughness:metalness?.33:.68}));
  part.position.set(x,y,z);
  parent.add(part);
  return part;
}
export function collar(parent,radius,y,color=0xc2d0d0,tube=.006){
  const part=fit(parent,new THREE.TorusGeometry(radius,tube,8,48),color,0,y);
  part.rotation.x=Math.PI/2;
  return part;
}

// An orthographic pass through the glass shows actual particles, seen from
// the tool rather than a fixed picture of a perfect example of each rock.
export function rockLens({bench,node}) {
  const scene=new THREE.Scene();
  const target=new THREE.WebGLRenderTarget(320,320,{samples:2});
  scene.background=new THREE.Color(0x323b42);
  const light=new THREE.DirectionalLight(0xffefdc,2.3);
  light.position.set(-.6,.4,-.24);
  scene.add(light,new THREE.HemisphereLight(0xe1efff,0xffe7cf,1.62));
  const camera=new THREE.OrthographicCamera(-.064,.064,.064,-.064,.005,1.9);
  camera.up.set(0,0,-1);
  const lens=node('Lens');
  const glass=new THREE.Mesh(new THREE.CircleGeometry(.134,64),
    new THREE.MeshBasicMaterial({map:target.texture,toneMapped:false}));
  glass.position.y=.028;
  glass.rotation.x=-Math.PI/2;
  glass.visible=false;
  lens.add(glass);
  collar(lens,.145,.023,0xf5ce80,.009);
  const grip=fit(lens,new THREE.CylinderGeometry(.035,.029,.203,24),0x534441,0,0,.252,0);
  grip.rotation.x=Math.PI/2;
  for(let j=0;j<5;j++)collar(grip,.033,.025+j*.014,j===4?0xf3c480:0x896957,.003);
  const copies=[0,1,2,3].map(i=>node('Rock'+i).clone());
  let last='';
  return {
    dispose(){target.dispose();},
    show(i){
      glass.visible=i>=0;
      if(i<0)return;
      const p=lens.position,r=node('Rock'+i).position;
      const key=i+' '+(p.x-r.x).toFixed(4)+' '+(p.z-r.z).toFixed(4);
      if(key===last)return;
      last=key;
      const rock=copies[i];
      rock.position.set(0,0,0);
      scene.add(rock);
      camera.position.set(p.x-r.x,.52,p.z-r.z);
      camera.lookAt(p.x-r.x,0,p.z-r.z);
      const renderer=bench.renderer,before=renderer.getRenderTarget();
      try{
        renderer.setRenderTarget(target);
        renderer.render(scene,camera);
      }finally{
        renderer.setRenderTarget(before);
        scene.remove(rock);
      }
    }
  };
}
