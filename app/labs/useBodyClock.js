import {useEffect} from 'react'

export function useBodyClock(running,set,tick){
  useEffect(()=>{
    if(!running)return
    let last=performance.now(),id,carry=0
    function frame(now){
      carry+=Math.min(.2,Math.max(0,(now-last)/1000))*60
      const n=Math.floor(carry)
      carry-=n
      last=now
      if(n)set(prev=>tick(prev,n))
      id=requestAnimationFrame(frame)
    }
    id=requestAnimationFrame(frame)
    return ()=>cancelAnimationFrame(id)
  },[running,set,tick])
}
