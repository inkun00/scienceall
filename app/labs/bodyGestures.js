import {registerApparatusZoom} from './apparatusZoom.js'

// Coordinates are fractions of the stationary viewport, before the view transform.
export function gestures(el,{begin,view,orbit}){
  const fingers=new Map()
  let drag=null,z=1,x=0,y=0
  const point=e=>{
    const r=el.getBoundingClientRect()
    return {x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height}
  }
  const local=p=>({x:(p.x-x)/z,y:(p.y-y)/z})
  function transform(f,a,b=a){
    const anchor=local(a)
    z=Math.max(1,Math.min(6,z*f))
    x=Math.min(0,Math.max(1-z,b.x-z*anchor.x))
    y=Math.min(0,Math.max(1-z,b.y-z*anchor.y))
    view(z,x,y)
  }
  function pair(){
    const [a,b]=fingers.values()
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(2,Math.hypot((a.x-b.x)*el.clientWidth,(a.y-b.y)*el.clientHeight))}
  }
  function cancel(){
    drag?.action?.cancel?.()
    el.removeAttribute?.('data-apparatus-held')
    drag=null
  }
  function down(e){
    if(e.button!==0&&e.button!==2)return
    e.preventDefault()
    el.setPointerCapture(e.pointerId)
    const p=point(e)
    fingers.set(e.pointerId,p)
    if(fingers.size>1){cancel();return}
    const pan=e.button===2||e.shiftKey
    drag={start:p,action:pan?null:begin(local(p),p),pan,moved:false}
    if(drag.action?.wheel)el.setAttribute?.('data-apparatus-held','')
  }
  function move(e){
    const prev=fingers.get(e.pointerId)
    if(!prev)return
    const p=point(e),a=fingers.size>=2?pair():null
    fingers.set(e.pointerId,p)
    if(a){const b=pair();transform(b.d/a.d,a,b);return}
    if(!drag)return
    const d=drag
    if(!d.moved&&Math.hypot((p.x-d.start.x)*el.clientWidth,(p.y-d.start.y)*el.clientHeight)<3)return
    d.moved=true
    if(d.action?.move)d.action.move(local(p),p)
    else if(!d.pan&&orbit?.(p.x-prev.x,p.y-prev.y))return
    else transform(1,prev,p)
  }
  function end(e){
    if(!fingers.has(e.pointerId))return
    if(e.type==='pointerup'){
      move(e)
      drag?.action?.end?.(drag.moved,local(point(e)))
      el.removeAttribute?.('data-apparatus-held')
      drag=null
    }else cancel()
    fingers.delete(e.pointerId)
  }
  const events={pointerdown:down,pointermove:move,pointerup:end,pointercancel:end,lostpointercapture:end,
    contextmenu:e=>e.preventDefault(),wheel:e=>{
    if(e.ctrlKey||e.metaKey)return
    e.preventDefault()
    if(drag?.action?.wheel){drag.action.wheel(e);return}
      if(!fingers.size)transform(Math.exp(-e.deltaY*.002),point(e))
    }}
  for(const [k,fn] of Object.entries(events))el.addEventListener(k,fn,{passive:false})
  const blur=()=>{cancel();fingers.clear()}
  const escape=e=>{
    if(e.key!=='Escape'||!fingers.size)return
    e.preventDefault()
    e.stopPropagation()
    blur()
  }
  const owner=el.ownerDocument
  const hidden=()=>{if(owner?.hidden)blur()}
  window.addEventListener('keydown',escape,true)
  owner?.addEventListener('visibilitychange',hidden)
  window.addEventListener('blur',blur)
  const reset=()=>{cancel();fingers.clear();transform(0,{x:.5,y:.5})}
  const unregister=registerApparatusZoom(el.querySelector('canvas')??el,{
    viewport:()=>el.getBoundingClientRect(),getView:()=>({x,y,z}),reset,
    zoomFrom(start,f,a,b){
      if(drag)return
      x=start.x
      y=start.y
      z=start.z
      transform(f,a,b)
    }
  })
  return {zoom:f=>transform(f,{x:.5,y:.5}),reset,
    frame(cx,cy,magnification){
      if(fingers.size)return
      z=1;x=0;y=0
      transform(magnification,{x:cx,y:cy},{x:.5,y:.5})
    },
    dispose(){
      unregister()
      cancel()
      window.removeEventListener('keydown',escape,true)
      owner?.removeEventListener('visibilitychange',hidden)
      window.removeEventListener('blur',blur)
      for(const [k,fn] of Object.entries(events))el.removeEventListener(k,fn)
    }}
}
