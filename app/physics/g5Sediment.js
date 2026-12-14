// Ferguson & Church (2004), eq. 4. Quartz grains in still water at 20 °C.
// https://geoweb.uwyo.edu/geol5330/FergusonChurch_GrainSettling_JSR04.pdf
export function settlingSpeed(mm, {grainDensity=2650,waterDensity=1000}={}) {
  const d = mm / 1000;
  const rg = Math.max(0,grainDensity/waterDensity-1) * 9.81;
  return rg * d * d / (18e-6 + Math.sqrt(.75 * rg * d ** 3));
}

export const capacity = 60, calibrationBundles = 20, maxPourRate = 15;
export const classroomSpeed = 1800; // mud multiplier, not a uniform model clock
export const speedOptions = [classroomSpeed, 1, 600];
export const pourUnit = 1/8, pourAngle = 42;
export const floorY = .12, waterY = .56, spillY = .10;
export const diameters = [8, .6, .01];
export const soilColors = ['#595c60', '#e6ac4f', '#984b30'];
const speeds = diameters.map(settlingSpeed);
// Add the same water velocity to every grain in the classroom animation.
// This compresses the wait for fines while preserving all speed differences.
const classroomVelocities = speeds.map(v => v + (classroomSpeed-1)*speeds[2]);
export const sandDensities=[2650,4000]; // kg/m³; the second is a model comparison specimen.
const denseSandSpeed=settlingSpeed(diameters[1],{grainDensity:sandDensities[1]});
function waterSpeed(i,speed,sandDensity) {
  if (i===1 && sandDensity===sandDensities[1]) {
    return speed===classroomSpeed ? denseSandSpeed+(classroomSpeed-1)*speeds[2] : denseSandSpeed*speed;
  }
  return speed===classroomSpeed ? classroomVelocities[i] : speeds[i]*speed;
}
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const finite = (n, fallback) => Number.isFinite(n) ? n : fallback;
const indices = [0, 1, 2];
const eps = 1e-10;
export const cols = 21, rows = 10, dx = 1.23/cols, dz = .57/rows;
export const brushRadius = .115;
const size = rows*cols;
// Splitting bundles into binary fractions keeps inventory sums exact when
// material crosses cell boundaries. Heights in the stacks are local metres.
const part = 1/32, transfer = 1/2048, volumeScale = 1/8;
export function cellIndex(x,z) {
  if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x)>.615 || z<-.505 || z>.065) return -1;
  return Math.min(cols-1,Math.floor((x+.615)/dx)) +
    cols*Math.min(rows-1,Math.floor((z+.505)/dz));
}
export const cellCenter = k => ({
  x:(k%cols+.5)*dx-.615, z:(Math.floor(k/cols)+.5)*dz-.505,
});
export const cellHeight = (state,k) => state.cells[k]?.reduce((sum,l)=>sum+l.height,0) ?? 0;
export const bedHeight = state => state.cells.reduce((sum,_,k)=>sum+cellHeight(state,k),0)/size;

// Mean thickness of the original 20 bundles spread across the entire floor.
export const layerThickness = (i, pressure) =>
  volumeScale * [.14, .105, .09][i] * (1 - [.20, .32, .45][i] * clamp(pressure, 0, 1));
const heightAt = (i,n,pressure) => size * layerThickness(i,pressure) * n / calibrationBundles;

function add(stack,i,n,height) {
  const last=stack.at(-1);
  // Keep fresh grains separate from packed grains of the same material.
  if (last?.i===i && Math.abs(last.height/last.n-height/n)<eps) {
    last.n+=n;
    last.height+=height;
  } else stack.push({i,n,height});
}

// Previous models had no landing positions. Distribute each layer as evenly
// as possible, in its original order, retaining its degree of compaction.
function migrate(state,saved) {
  const fullCups = !Array.isArray(saved.layers);
  const layers = fullCups ? indices.filter(i =>
    Math.abs(parseFloat(saved.entries?.[i])-100*layerThickness(i,0)/volumeScale)<eps)
    .map(i=>({i,n:calibrationBundles,height:layerThickness(i,finite(saved.pressure,0))/volumeScale})) : saved.layers;
  let k=0;
  for (const l of layers.slice(0,3*calibrationBundles)) {
    if (!indices.includes(l?.i) || !Number.isInteger(l.n) || l.n<=0) continue;
    const {i}=l, n=Math.min(l.n,calibrationBundles-(capacity-state.remaining[i]));
    if (!n) continue;
    const max=heightAt(i,part,0);
    const h=clamp(finite(l.height*volumeScale*size*part/l.n,max),heightAt(i,part,1),max);
    for (let j=0;j<n/part;j++) {
      add(state.cells[k],i,part,h);
      k=(k+101)%size; // coprime to size; distribute even a partial cup
    }
    state.remaining[i]-=n;
    state.migrated=true;
  }
  return fullCups && saved.entries?.[3] ? Infinity : finite(saved.pressBefore,0)*volumeScale;
}

// Read the bed from the bottom up. Compaction can split a single material band.
export function gradedColumn(stack) {
  const bands=stack.filter((layer,i)=>i===0 || layer.i!==stack[i-1].i);
  return bands.length===3 && bands.every((layer,i)=>layer.i===i);
}

// Lift a small representative sample into suspension. Removing sediment from
// the actual bed keeps the solid inventory constant even across save/resume.
export function stirColumn(state,point) {
  if (state.sinking.some(p=>p.mixed || p.swirled)) return false;
  const k=cellIndex(point.x,point.z);
  if (k<0) return false;
  const near=[k,...neighbors[k].map(n=>n.index)];
  const amount=i=>near.reduce((sum,j)=>sum+state.cells[j].reduce((n,l)=>n+(l.i===i?l.n:0),0),0);
  // A paddle samples the material actually under it, independent of the order
  // in which it was poured. One- and two-material trials stay observable.
  const materials=indices.filter(i=>amount(i)>=pourUnit);
  if (!materials.length) return false;
  const mixed=materials.length===3;
  if (mixed) {state.sortArrival=[];state.compared=false;}
  state.swirl={k,materials,elapsed:0,arrivals:[]};
  for (const i of materials) {
    let need=pourUnit;
    for (const j of near) {
      for (const layer of state.cells[j]) {
        if (!need || layer.i!==i) continue;
        const take=Math.min(need,layer.n);
        layer.height*=1-take/layer.n;
        layer.n-=take;
        need-=take;
      }
      state.cells[j]=state.cells[j].filter(l=>l.n>0);
      if (!need) break;
    }
    state.sinking.push({i,n:pourUnit,...cellCenter(k),y:waterY,v:0,...(mixed?{mixed:true}:{swirled:true})});
  }
  state.comparison=null;
  state.pressBefore=0;
  return true;
}

// A scoop recovers only settled spills, never grains still in flight.
export function collectSpills(state,points) {
  const returned=[0,0,0];
  state.spills=state.spills.filter(p=>{
    if(p.y>spillY || !points.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<.213))return true;
    returned[p.i]+=p.n;
    return false;
  });
  returned.forEach((n,i)=>{state.remaining[i]+=n; state.spilled[i]-=n;});
  return returned;
}

export function depositionRecord(saved={}) {
  saved ??= {};
  const state = {
    speed: speedOptions.includes(saved.speed) ? saved.speed : classroomSpeed,
    sandDensity:sandDensities.includes(saved.sandDensity)?saved.sandDensity:sandDensities[0],
    elapsed: Math.max(0, finite(saved.elapsed, 0)),
    classroomElapsed: Math.max(0, finite(saved.classroomElapsed, 0)),
    cells: Array.from({length:size},()=>[]), sinking: [], spilled: [0,0,0], spills: [], remaining: [capacity,capacity,capacity],
    sortArrival: [], pressBefore: 0, migrated: saved.migrated===true, hand:null, comparison:null,
  };
  let before=finite(saved.pressBefore,0);
  if (Array.isArray(saved.cells)) {
    state.cells.forEach((stack,k)=>{
      if (!Array.isArray(saved.cells[k])) return;
      for (const l of saved.cells[k]) {
        if (!indices.includes(l?.i) || !Number.isFinite(l.n) || !Number.isInteger(l.n/transfer)) continue;
        const {i,n}=l;
        if (n<=0 || n>state.remaining[i]) continue;
        const min=heightAt(i,n,1), max=heightAt(i,n,0);
        const h=finite(l.height,max);
        stack.push({i,n,height:h<min-eps || h>max+eps ? clamp(h,min,max) : h});
        state.remaining[i]-=n;
      }
    });
    // Individual cells can hold finer fractions, but the total deposited
    // must still be a whole number of pour units.
    for (const i of indices) if (!Number.isInteger(state.remaining[i]/pourUnit)) {
      state.cells=state.cells.map(stack=>stack.filter(l=>l.i!==i));
      state.remaining[i]=capacity;
      before=0;
    }
    const {hand,comparison:c}=saved;
    if (cellIndex(hand?.x,hand?.z)>=0) state.hand={x:hand.x,z:hand.z};
    if (['sweep','tamp'].includes(c?.kind) && Number.isInteger(c.k) && c.k>=0 && c.k<size &&
        [c.before,c.range].every(h=>Number.isFinite(h) && h>=0 && h<=waterY-floorY)) {
      state.comparison={kind:c.kind,k:c.k,before:c.before,range:c.range};
    }
  } else {
    before=migrate(state,saved);
  }
  const counts=state.remaining.map(n=>capacity-n);
  for (const key of ['sinking','spills']) {
    if (!Array.isArray(saved?.[key])) continue;
    for (const p of saved[key].slice(0,3*capacity/pourUnit)) {
      if (!indices.includes(p?.i) || ![p.x,p.y,p.z].every(Number.isFinite)) continue;
      const {n=1}=p; // Older particles represented a whole bundle.
      if ((n!==pourUnit && n!==1) || n>state.remaining[p.i]) continue;
      if (key==='sinking' && cellIndex(p.x,p.z)<0) continue;
      state[key].push({i:p.i,n,x:p.x,y:p.y,z:p.z,v:finite(p.v,0),...(p.mixed===true && key==='sinking'?{mixed:true}:p.swirled===true && key==='sinking'?{swirled:true}:{})});
      state.remaining[p.i]-=n;
      if (key==='spills') state.spilled[p.i]+=n;
    }
  }
  const loose = counts.reduce((sum,n,i)=>sum+heightAt(i,n,0),0)/size;
  const height = bedHeight(state);
  if (before>loose+eps) before=loose;
  if (!state.sinking.length && before > height+eps) state.pressBefore=before;
  state.entries = counts.map(n=>n ? n+'묶음 퇴적' : '');
  const digits=state.pressBefore ? Math.max(2,Math.ceil(-Math.log10((before-height)*100))) : 2;
  const cm=h=>(100*h).toFixed(digits)+' cm';
  state.entries.push(state.pressBefore ? cm(before)+' → '+cm(height) : '');
  if (Array.isArray(saved.sortArrival) && saved.sortArrival.length<=3 &&
      saved.sortArrival.every((v,i)=>v===i)) state.sortArrival=[...saved.sortArrival];
  const sample=saved.swirl;
  if(Number.isInteger(sample?.k) && sample.k>=0 && sample.k<size &&
      Array.isArray(sample.materials) && sample.materials.length>0 && sample.materials.length<=3 &&
      sample.materials.every((id,index,a)=>indices.includes(id) && a.indexOf(id)===index) &&
      Array.isArray(sample.arrivals) && sample.arrivals.length<=sample.materials.length &&
      Number.isFinite(sample.elapsed) && sample.elapsed>=0 &&
      sample.arrivals.every((r,j,a)=>r && r.i===sample.materials[j] &&
        r.t>=(a[j-1]?.t??0) && Number.isFinite(r.t) && r.t<=sample.elapsed)) {
    state.swirl={k:sample.k,materials:[...sample.materials],elapsed:sample.elapsed,
      arrivals:sample.arrivals.map(({i,t})=>({i,t}))};
  }
  const completed=state.swirl?.arrivals.length===3 && state.swirl.materials.length===3;
  // Keep the last completed comparison while exploring a single material.
  state.compared=completed || (saved.compared===true && state.sortArrival.length===3) ||
    (state.sortArrival.length===3 && !saved.swirl && state.cells.some(gradedColumn));
  const sorted=state.sortArrival.length===3 && state.compared && counts.every(n=>n>=pourUnit);
  state.entries.push(sorted ? '혼합 시료 도착 · 자갈 → 모래 → 진흙' : '');
  state.ready = state.entries.every(Boolean);
  return state;
}

// Rotate the lower (right) edge of the GLB cup rim around the cup base.
export function cupLip(p, tilt) {
  const a = tilt*Math.PI/180;
  const x = p.x+.23*Math.sin(a)+.14*Math.cos(a);
  const y = p.y+.23*Math.cos(a)-.14*Math.sin(a);
  return {x,y,z:p.z,inside:cellIndex(x,p.z)>=0};
}

function emit(state,i,lip) {
  const {x,y,z,inside}=lip;
  const p={i,n:pourUnit,x,y,z,v:0};
  state.remaining[i]-=p.n;
  if (inside) {
    state.sinking.push(p);
    state.pressBefore=0;
    state.comparison=null;
  } else {
    state.spilled[i]+=p.n;
    state.spills.push(p);
  }
}

const airTime = p => p.y<=waterY ? 0 :
  (Math.sqrt(p.v*p.v+2*9.81*(p.y-waterY))-p.v)/9.81;

function fall(p,dt) {
  p.y -= dt*(p.v+4.905*dt);
  p.v += 9.81*dt;
}

function advanceParticle(p,dt,speed,sandDensity) {
  const air = airTime(p);
  if (dt<air) {
    fall(p,dt);
  } else {
    p.y = Math.min(p.y,waterY)-(dt-air)*waterSpeed(p.i,speed,sandDensity);
    p.v = 0;
  }
}

const neighbors = Array.from({length:size},(_,k)=>{
  const p=cellCenter(k), near=[];
  for (let u=-1;u<=1;u++) for (let v=-1;v<=1;v++) {
    const index=cellIndex(p.x+u*dx,p.z+v*dz);
    if (index>=0 && index!==k) near.push({index,distance:Math.hypot(u*dx,v*dz)});
  }
  return near;
});

// Leave 2 cm of water above the bed. If a crest fills up, let incoming
// grains cross it to the closest cell with room, then resume rolling.
// Even all three loose cups average less than 13 cm over the floor.
const maxBed = waterY-floorY-.02;
function crestEdge(state,k,h) {
  const x=k%cols, z=Math.floor(k/cols);
  let next=k, nearest=Infinity;
  for (let j=0;j<size;j++) {
    const d=((j%cols-x)*dx)**2+((Math.floor(j/cols)-z)*dz)**2;
    if (d<nearest && cellHeight(state,j)+h<=maxBed) {
      next=j;
      nearest=d;
    }
  }
  return next;
}

// Roll incoming grains down the steepest adjacent slope until stable.
// The illustrative repose slope and the walls bound each pile locally.
function deposit(state,{i,n=1,x,z}) {
  const origin=cellIndex(x,z), h=heightAt(i,part,0);
  for (let j=0;j<n/part;j++) {
    let k=origin;
    for (;;) {
      let next=k, steepest=.62;
      const top=cellHeight(state,k)+h;
      for (const {index,distance} of neighbors[k]) {
        const slope=(top-cellHeight(state,index))/distance;
        if (slope>steepest) { next=index; steepest=slope; }
      }
      if (next===k && top>maxBed) next=crestEdge(state,k,h);
      if (next===k) break;
      k=next;
    }
    add(state.cells[k],i,part,h);
  }
}

// Recompute the next contact whenever the bed rises. This preserves arrival
// order even when a coarse grain overtakes a fine one within one fast frame.
export function settle(state,dt,speed=1) {
  const count=state.sinking.length;
  for (const p of state.spills) {
    if (p.y<=spillY) continue;
    fall(p,dt);
    if (p.y<=spillY) {p.y=spillY;p.v=0;}
  }
  while (state.sinking.length) {
    let first = 0, contact = Infinity, firstEntry = Infinity;
    state.sinking.forEach((p,j)=>{
      const top = floorY+cellHeight(state,cellIndex(p.x,p.z));
      const air = airTime(p);
      firstEntry = Math.min(firstEntry,air);
      const t = air+Math.max(0,Math.min(waterY,p.y)-top)/waterSpeed(p.i,speed,state.sandDensity);
      if (t<contact) {contact=t;first=j;}
    });
    const step = Math.min(dt,contact);
    if (state.swirl && state.swirl.arrivals.length<state.swirl.materials.length) state.swirl.elapsed+=step;
    state.sinking.forEach(p=>advanceParticle(p,step,speed,state.sandDensity));
    // The classroom animation has no single physical time multiplier.
    if (speed===classroomSpeed) state.classroomElapsed+=step;
    else state.elapsed += step + Math.max(0,step-firstEntry)*(speed-1);
    if (contact>dt) break;
    dt -= step;
    const particle=state.sinking.splice(first,1)[0];
    deposit(state,particle);
    if (particle.mixed) state.sortArrival.push(particle.i);
    if ((particle.mixed||particle.swirled) && state.swirl) {
      state.swirl.arrivals.push({i:particle.i,t:state.swirl.elapsed});
      if (particle.mixed && state.swirl.arrivals.length===3) state.compared=true;
    }
  }
  return state.sinking.length<count;
}

// Flow and free fall use real seconds. Credit is measured in bundles still
// in the cup and may be discarded on release without losing any material.
export function advancePour(state,seconds,cup) {
  let landed=false;
  const rate = cup && state.remaining[cup.i] ? maxPourRate*clamp((cup.tilt-pourAngle)/(90-pourAngle),0,1) : 0;
  if (rate) {
    const lip = cupLip(cup.position,cup.tilt);
    while (state.remaining[cup.i] && seconds>0) {
      const wait = (pourUnit-cup.credit)/rate;
      if (wait>seconds+eps) {cup.credit+=seconds*rate;break;}
      if (settle(state,wait,state.speed)) landed=true;
      seconds=Math.max(0,seconds-wait);
      cup.credit=0;
      emit(state,cup.i,lip);
    }
  }
  return settle(state,seconds,state.speed) || landed;
}

// Sample by travel, carrying sub-step motion across pointer events.
export const sweepStride=.026;
export function sweepTo(state,stroke,to) {
  const origin=stroke.sample;
  const distance=Math.hypot(to.x-origin.x,to.z-origin.z);
  const steps=Math.floor((distance+eps)/sweepStride);
  let moved=0;
  for (let s=1;s<=steps;s++) {
    const f=s*sweepStride/distance;
    const next={x:origin.x+f*(to.x-origin.x),z:origin.z+f*(to.z-origin.z)};
    moved+=sweep(state,stroke.sample,next);
    stroke.sample=next;
  }
  return moved;
}

// Visit each cell along the stroke once, from the trailing edge forwards.
// Move only its surface layer, no farther than the next cell and never uphill.
export function sweep(state,from,to) {
  if (state.sinking.length || cellIndex(from.x,from.z)<0 || cellIndex(to.x,to.z)<0) return 0;
  const vx=to.x-from.x, vz=to.z-from.z, length=Math.hypot(vx,vz);
  if (length<eps) return 0;
  const u=Math.round(vx/length), v=Math.round(vz/length);
  const path=[];
  for (let k=0;k<size;k++) {
    const {x,z}=cellCenter(k);
    const t=((x-from.x)*vx+(z-from.z)*vz)/(length*length);
    const distance=Math.hypot(x-from.x-clamp(t,0,1)*vx,z-from.z-clamp(t,0,1)*vz);
    const target=cellIndex(x+dx*u,z+dz*v);
    if (target>=0 && distance<brushRadius) path.push({k,target,t,distance});
  }
  path.sort((a,b)=>a.t-b.t);
  let moved=0;
  for (const {k,target,distance} of path) {
    const stack=state.cells[k], l=stack.at(-1);
    if (!l) continue;
    const depth=Math.min(.015,length)*(1-(distance/brushRadius)**2);
    const limit=Math.min(depth,(cellHeight(state,k)-cellHeight(state,target))/2);
    const n=Math.min(l.n,transfer*Math.floor((limit+eps)*l.n/l.height/transfer));
    if (n<=0) continue;
    const height=l.height*n/l.n;
    add(state.cells[target],l.i,n,height);
    if (n===l.n) stack.pop();
    else { l.n-=n; l.height-=height; }
    moved+=n;
  }
  return moved;
}

// Real seconds under the hand determine the amount of pore space removed.
// Pressure falls off at the edge; each layer stops at its packed thickness.
export function compact(state,p,seconds) {
  if (state.sinking.length || !state.cells[cellIndex(p.x,p.z)]?.length || !(seconds>0)) return false;
  let changed=false;
  for (let k=0;k<size;k++) {
    const {x,z}=cellCenter(k);
    const weight=1-((x-p.x)**2+(z-p.z)**2)/brushRadius**2;
    if (weight<=0) continue;
    for (const l of state.cells[k]) {
      const min=heightAt(l.i,l.n,1);
      if (l.height-min<=eps) continue;
      if (!state.pressBefore) state.pressBefore=bedHeight(state);
      const reduction=(heightAt(l.i,l.n,0)-min)*weight*seconds/1.5;
      l.height=Math.max(min,l.height-reduction);
      changed=true;
    }
  }
  return changed;
}
