// Static apparatus renders on demand. A lesson owns its simulation clock
// and decides when an observation (fall, reaction, timed trial...) is over.
export function experimentLoop(bench, draw, active, resetClock, controls, clock=globalThis){
  const canvas=bench.renderer.domElement;
  const listeners=new AbortController();
  let pending=null, asleep=true, disposed=false, remaining=0, last;
  function schedule(){
    if(!disposed && pending===null)pending=clock.requestAnimationFrame(render);
  }
  function wake(){
    if(disposed)return;
    // Contacts and a steady reading need a few consecutive substeps.
    remaining=550;
    schedule();
  }
  function render(now){
    pending=null;
    if(disposed)return;
    if(asleep)resetClock();
    draw(now);
    // A blocked frame (shader compilation, background tab) cannot count
    // as time spent settling. The physics benches also cap their step.
    const dt=asleep ? 0 : Math.min(50,Math.max(0,now-last));
    last=now;
    remaining=Math.max(active()?340:0,remaining-dt);
    asleep=remaining<=0;
    if(!asleep)schedule();
  }
  const opts={signal:listeners.signal,capture:true,passive:true};
  for(const name of ['pointerdown','pointermove','pointerup','pointercancel',
    'lostpointercapture','pointerleave','wheel'])canvas.addEventListener(name,wake,opts);
  for(const name of ['keydown','blur','focus'])clock.addEventListener(name,wake,opts);
  clock.document.addEventListener('visibilitychange',wake,opts);
  bench.cameraRig.onViewChange(wake);
  // Toolbar, keyboard and reset must all wake a sleeping lesson.
  const api={};
  for(const [name,desc] of Object.entries(Object.getOwnPropertyDescriptors(controls))){
    if(desc.get || desc.set){
      Object.defineProperty(api,name,desc);
      continue;
    }
    const method=desc.value;
    if(name==='dispose')continue;
    api[name]=typeof method==='function'?function(...args){
      if(disposed)return;
      wake();
      return method.apply(controls,args);
    }:method;
  }
  api.dispose=()=>{
    if(disposed)return;
    disposed=true;
    listeners.abort();
    bench.cameraRig.onViewChange(null);
    if(pending!==null)clock.cancelAnimationFrame(pending);
    controls.dispose();
  };
  wake();
  return api;
}

// Rapier's built-in sleep flag cannot be used for bodies driven every step.
// Use actual speeds so falling objects continue to settle after release.
export function moving(world){
  let busy=false;
  world.forEachRigidBody(body=>{
    if(busy || !body.isDynamic() || !body.isEnabled() || body.isSleeping())return;
    const v=body.linvel(),w=body.angvel();
    busy=v.x*v.x+v.y*v.y+v.z*v.z>.0004 || w.x*w.x+w.y*w.y+w.z*w.z>.0225;
  });
  return busy;
}
