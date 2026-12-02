// Physical two-position range selector on the face of the teaching hotplate.
export const kettleRangePosition = { x: 65, y: 155 };

export function makeKettleRange(ctx, model, pot) {
  const {x,y} = kettleRangePosition;
  const control = model.stand(x,y,38,0);
  model.slab(control, 22, 11, 3, '#2d464e');
  model.slab(control, 16, 3.8, 1, '#142e36',0,1,2);
  const selector = model.slab(control, 7.2, 5.6, 3, '#e5ad61',0,1,3.8);
  model.tag(control, '85°  끓임', 22, 5, 0, -5, 3);
  const mist = [];
  for(let i=0;i<7;i++){
    const material = new ctx.THREE.MeshBasicMaterial({color:'#d3e1e5',transparent:true,opacity:0,depthWrite:false});
    const drop = model.add(pot,new ctx.THREE.Mesh(new ctx.THREE.SphereGeometry(1,9,6),material));
    mist.push(drop);
  }
  return (mode, vaporRate, lidOpen) => {
    selector.position.x = mode === 'boil' ? 5.1 : -5.1;
    const density = Math.min(1, vaporRate / .15);
    const time = performance.now() / 1600;
    mist.forEach((cloud,i) => {
      cloud.visible = density > .001;
      if (!cloud.visible) return;
      const t = (time+i/7) % 1;
      const outletX = lidOpen ? 4 * Math.sin(i) : -30 - 8 * t;
      cloud.position.set(outletX+Math.sin(8*t+i)*2*t, 13+24*t, 2+Math.cos(4*t+i)*2*t);
      cloud.scale.setScalar(1.2+4*t);
      // The visible plume represents droplets condensed above the outlet.
      cloud.material.opacity = .40 * density * Math.sin(Math.PI*t);
    });
  };
}
