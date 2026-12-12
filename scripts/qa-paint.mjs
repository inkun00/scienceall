// A static Three scene can sleep. Pace pointer input by browser paints,
// independent of renderer work. Assertions still inspect the rendered world.
export async function waitForPaints(read,count){
  await read(n=>new Promise(resolve=>{
    function tick(){
      if(--n<=0)resolve(true);
      else requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }),count);
}
