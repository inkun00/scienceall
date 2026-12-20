// Static benches sleep until the camera, a tool, or a control changes.
// Use a fresh time origin after sleep so an idle period never advances a trial.
export function createBenchLoop(bench,dt,step,active,draw,clock=globalThis){
  let frame=null, previous=null, elapsed=0, disposed=false;
  function invalidate(){
    if(!disposed && frame===null)frame=clock.requestAnimationFrame(render);
  }
  function render(now){
    frame=null;
    if(disposed)return;
    if(previous!==null)elapsed+=Math.min(.08,(now-previous)/1000);
    while(elapsed>=dt){step();elapsed-=dt;}
    draw(now);
    bench.renderer.render(bench.scene,bench.camera);
    if(active()){
      previous=now;
      invalidate();
    }else{
      previous=null;
      elapsed=0;
    }
  }
  bench.cameraRig.onViewChange(invalidate);
  return {invalidate,dispose(){
    disposed=true;
    bench.cameraRig.onViewChange(null);
    if(frame!==null)clock.cancelAnimationFrame(frame);
  }};
}

// One input can arrive between two 120 Hz ticks. Both the rendered hand and
// the tool must already reflect it, without fast-forwarding physical time.
export function moveGrip(item,target){
  item.mesh.position.copy(target);
  item.rb.setNextKinematicTranslation(target);
}

export function showGrip(bench,item){
  if(!item)return;
  const {x,y,z}=item.mesh.position;
  bench.showHand({x:x+.05,y:y+.13,z:z+.06,pose:'grab',
    ...(item.mesh.name==='Bus' ? {handScale:.42,pitch:-.5} : {})});
}
