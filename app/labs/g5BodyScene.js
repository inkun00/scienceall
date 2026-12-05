export const ink='#243e57', rim='#516e88', pale='#c9dbe5', white='#fff9ef',
  gold='#ffba36', water='#369fee', red='#ed5d66', rose='#ef9899', mint='#21bfae'
export const between = ([x,y],[u,v],t) => [x+(u-x)*t,y+(v-y)*t]
export function along(points,t) {
  const a = Math.max(0,Math.min(1,t))*(points.length-1)
  const i = Math.min(points.length-2,Math.floor(a))
  return between(points[i], points[i+1], a-i)
}

// Fixed frontal projection keeps distances and touch coordinates the same
// across trials. Layers are shallow 3D solids with a shared label plane.
export function diagram() {
  const shapes=[], labels=[], targets=[]
  const shape=(kind,x,y,w,h,color,layer=0,angle=0)=>
    shapes.push({kind,x,y,w,h,color,layer,angle})
  const oval=(...args)=>shape('oval',...args)
  const box=(...args)=>shape('box',...args)
  function pipe(points,d,color,layer=0) {
    points.forEach(([x,y],i)=>{
      oval(x,y,d,d,color,layer)
      if (!i) return
      const [u,v]=points[i-1]
      shape('rod',(u+x)/2,(v+y)/2,Math.hypot(x-u,y-v),d,color,layer,Math.atan2(y-v,x-u))
    })
  }
  function label(x,y,text,size=19,color=ink) { labels.push({x,y,text,size,color}) }
  function hit(id,x,y,w,h,name,move,release) { targets.push({id,x,y,w,h,name,move,release}) }
  function grip(x,y,symbol) {
    box(x,y,59,29,ink,8)
    box(x,y-2,56,28,gold,9)
    label(x,y-2,symbol,21)
  }
  return {shapes,labels,targets,oval,box,pipe,label,hit,grip}
}
