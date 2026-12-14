import * as T from 'three'

export const brass='#efae39', steel='#829dab', rubber='#168887', orange='#ed6643'
export const clamp=t=>Math.max(0,Math.min(1,t))
const v=p=>new T.Vector3(...p)

// Tool geometry is in bench coordinates. The orthographic projection also
// projects the pick bounds, so a change of depth moves the touch region too.
export function bench(scene){
  const materials=new Map(), geometries=new Set(), handles={}
  function material(color){
    if(typeof color!=='string')return color
    if(!materials.has(color)){
      const glass=color==='glass', water=color==='water'
      const mat=new T.MeshPhongMaterial({color:glass?'#90c8d3':water?'#ec5861':color,
        side:T.DoubleSide,transparent:glass||water,opacity:water?.65:1,depthWrite:!glass&&!water,
        shininess:glass?100:42,specular:glass?0xffffff:0x484440})
      if(glass)mat.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
          float edge=pow(1.-abs(normal.z),2.);
          float glint=pow(max(dot(normal,normalize(vec3(-.49,.18,.85))),0.),140.);
          diffuseColor.a=.06+.65*edge+.32*glint;
          outgoingLight=mix(outgoingLight,vec3(.06,.24,.32),edge)+glint;
          #include <opaque_fragment>`)
      }
      if(color===steel||color===brass||color==='#9cbcc7'||color==='#85aaba'){
        mat.shininess=105
        mat.specular.setHex(color===brass?0xfed489:0xb3cdda)
        mat.onBeforeCompile=shader=>{
          shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
            vec3 reflected=reflect(normalize(-vViewPosition),normal);
            float stripe=smoothstep(.82,1.,cos(9.*reflected.x+2.6*reflected.y));
            outgoingLight=outgoingLight*(.78+.19*reflected.y)+.23*stripe;
            #include <opaque_fragment>`)
        }
      }
      if(color===rubber||color===orange)mat.shininess=13
      if(water){
        mat.opacity=.74
        mat.specular.setHex(0xfbdac9)
        mat.shininess=89
      }
      const timber=['#b47543','#b67c4c','#bc8550','#e3b77e'].includes(color)
      if(timber||['#eaa948','#c69853','#f4d69f'].includes(color)){
        mat.shininess=9
        mat.customProgramCacheKey=()=>timber?'wood':'fiber'
        mat.onBeforeCompile=shader=>{
          shader.vertexShader='varying vec2 surfaceUV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsurfaceUV=uv;')
          shader.fragmentShader='varying vec2 surfaceUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
            #include <color_fragment>
            float speckle=fract(4312.53*sin(dot(floor(surfaceUV*300.),vec2(31.41,86.21))));
            float grain=sin(200.*surfaceUV.x+5.*sin(9.*surfaceUV.y)+sin(76.*surfaceUV.x));
            diffuseColor.rgb*=.88+.18*speckle${timber?'+.08*grain':''};
          `)
        }
      }
      materials.set(color,mat)
    }
    return materials.get(color)
  }
  function group(parent,x=0,y=0,z=0){
    const g=new T.Group()
    g.position.set(x,y,z)
    parent.add(g)
    return g
  }
  function mesh(parent,geometry,color,x=0,y=0,z=0){
    geometries.add(geometry)
    const m=new T.Mesh(geometry,material(color))
    if(color==='glass')m.renderOrder=4
    m.castShadow=m.receiveShadow=!m.material.transparent
    m.position.set(x,y,z)
    parent.add(m)
    return m
  }
  const box=(p,x,y,z,w,h,d,c)=>mesh(p,new T.BoxGeometry(w,h,d),c,x,y,z)
  const cylinder=(p,x,y,z,r,h,c,top=r)=>mesh(p,new T.CylinderGeometry(top,r,h,48),c,x,y,z)
  const turn=(p,profile,c)=>mesh(p,new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),64),c)
  function ring(p,x,y,z,r,t,c,front=false){
    const m=mesh(p,new T.TorusGeometry(r,t,10,48),c,x,y,z)
    if(!front)m.rotation.x=Math.PI/2
    return m
  }
  const sphere=new T.SphereGeometry(1,32,20)
  function ball(p,x,y,z,a,b,d,c){
    const m=mesh(p,sphere,c,x,y,z)
    m.scale.set(a,b,d)
    return m
  }
  function tube(p,points,r,c){
    const curve=new T.CatmullRomCurve3(points.map(v))
    return mesh(p,new T.TubeGeometry(curve,Math.max(8,points.length*7),r,12),c)
  }
  function rod(p,a,b,r,c){
    const m=cylinder(p,0,0,0,r,1,c)
    function place(a,b){
      const dir=v(b).sub(v(a))
      m.position.copy(v(a)).lerp(v(b),.5)
      m.scale.y=dir.length()
      m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize())
    }
    place(a,b)
    place.mesh=m
    return place
  }
  const marks=new Map()
  function print(p,x,y,z,value){
    if(!marks.has(value)){
      const paper=document.createElement('canvas')
      paper.width=144
      paper.height=64
      const pen=paper.getContext('2d')
      pen.fillStyle='#203748'
      pen.font='bold 54px sans-serif'
      pen.textAlign='center'
      pen.fillText(value,72,52)
      const map=new T.CanvasTexture(paper)
      map.colorSpace=T.SRGBColorSpace
      marks.set(value,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
    }
    const mark=mesh(p,new T.PlaneGeometry(28,12.5),marks.get(value),x,y,z)
    mark.renderOrder=5
  }
  function cup(p,r,h,step,units){
    turn(p,[[0,0],[r-4,0],[r,4],[r,h-3],[r+2,h],[r-2,h],[r-2,6],[0,6]],'glass')
    ring(p,0,h,0,r,1.4,'#9cbcc7')
    ring(p,0,3,0,r-2,1.6,'#85aaba')
    for(let i=1;6+i*step<h;i++){
      const y=6+i*step
      if(units && !(i%2))print(p,-10,y,r,i*units)
      tube(p,[[0,y,r],[6,y,r-.2],[i%2?10:17,y,r-(i%2?1:3)]],.85,'#335568')
    }
  }
  const texCanvas=document.createElement('canvas')
  texCanvas.width=texCanvas.height=128
  const ctx=texCanvas.getContext('2d')
  const grad=ctx.createRadialGradient(64,64,0,64,64,64)
  grad.addColorStop(0,'rgba(28,48,68,.48)')
  grad.addColorStop(1,'rgba(28,48,68,0)')
  ctx.fillStyle=grad
  ctx.fillRect(0,0,128,128)
  const texture=new T.CanvasTexture(texCanvas)
  const shade=new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false})
  function shadow(x,y,z,r,d=r){
    const m=mesh(scene,new T.PlaneGeometry(3*r,3*d),shade,x,y,z)
    m.rotation.x=-Math.PI/2
    m.renderOrder=-2
  }
  function grip(id,m){handles[id]=m;m.name='Grip-'+id;return m}
  function station(level){
    const top=box(scene,240,level-5,0,800,10,560,'#c7d9d8')
    top.material.shininess=12
    top.material.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec2 board;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nboard=position.xz;')
      shader.fragmentShader='varying vec2 board;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 cell=fract(board/24.+.5);
        float grid=1.-smoothstep(0.,.047,min(abs(cell.x-.5),abs(cell.y-.5)));
        diffuseColor.rgb*=1.-.083*grid-.10*smoothstep(85.,244.,-board.y);
      `)
    }
    const wall=box(scene,240,178,-241,800,520,5,'#c7dce1')
    wall.receiveShadow=false
    wall.material.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec2 wallUV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwallUV=position.xy;')
      shader.fragmentShader='varying vec2 wallUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 xy=wallUV+vec2(.26*wallUV.y,0.);
        float light=smoothstep(-186.,190.,xy.y)*(.12+.11*smoothstep(.1,.88,cos(.031*xy.x)));
        diffuseColor.rgb*=.83+light-.14*length(wallUV/vec2(280.,204.));
      `)
    }
    box(scene,240,level+9,-233,800,18,8,steel)
    box(scene,240,level+21,-233,800,4,9,'#f4fcfb')
  }
  return {scene,station,mesh,group,box,cylinder,turn,ring,ball,tube,rod,cup,print,shadow,grip,handles,material,dispose(){
    geometries.forEach(g=>g.dispose())
    materials.forEach(m=>m.dispose())
    marks.forEach(m=>{m.map.dispose();m.dispose()})
    texture.dispose()
    shade.dispose()
  }}
}
