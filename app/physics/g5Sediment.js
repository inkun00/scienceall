// Ferguson & Church (2004), eq. 4. Quartz grains in still water at 20 °C.
// https://geoweb.uwyo.edu/geol5330/FergusonChurch_GrainSettling_JSR04.pdf
export function settlingSpeed(mm) {
  const d = mm / 1000;
  const rg = 1.65 * 9.81;
  return rg * d * d / (18e-6 + Math.sqrt(.75 * rg * d ** 3));
}

export const capacity = 20;
export const floorY = .12, waterY = .56;
export const diameters = [8, .6, .01];
const speeds = diameters.map(settlingSpeed);
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const finite = (n, fallback) => Number.isFinite(n) ? n : fallback;
const indices = [0, 1, 2];
const eps = 1e-10;
// Illustrative loose and fully packed heights, not a constitutive law for rocks.
export const layerThickness = (i, pressure) =>
  [.14, .105, .09][i] * (1 - [.20, .32, .45][i] * clamp(pressure, 0, 1));
const heightAt = ({i,n}, pressure) => layerThickness(i, pressure) * n / capacity;
export const bedHeight = state => state.layers.reduce((sum, l) => sum + l.height, 0);
const cm = h => (100*h).toFixed(2)+' cm';

// Reconstruct the inventory from the destinations. Old saves had only ordered
// cups and a press stroke, so each recorded cup represented one full layer.
export function depositionRecord(saved) {
  const legacy = !Array.isArray(saved?.layers);
  const pressure = clamp(finite(saved?.pressure, 0), 0, 1);
  const layers = legacy ? indices.filter(i =>
    Math.abs(parseFloat(saved?.entries?.[i])-100*layerThickness(i,0))<eps)
    .map(i => ({i,n:capacity,height:layerThickness(i,pressure)})) : saved.layers;
  const state = {
    speed: saved?.speed===600 ? 600 : 1, elapsed: Math.max(0, finite(saved?.elapsed, 0)),
    layers: [], sinking: [], spilled: [0,0,0], spills: [], remaining: [capacity,capacity,capacity],
    pressBefore: 0,
  };
  const counts = [0,0,0];
  for (const l of layers.slice(0,3*capacity)) {
    if (!indices.includes(l?.i) || !Number.isInteger(l.n)) continue;
    const n = Math.min(l.n,state.remaining[l.i]);
    if (n<=0) continue;
    const layer = {i:l.i,n};
    const max = heightAt(layer,0);
    layer.height = clamp(finite(l.height,max),heightAt(layer,1),max);
    state.layers.push(layer);
    state.remaining[l.i]-=n;
    counts[l.i]+=n;
  }
  for (const key of ['sinking','spills']) {
    if (!Array.isArray(saved?.[key])) continue;
    for (const p of saved[key].slice(0,3*capacity)) {
      if (!indices.includes(p?.i) || !state.remaining[p.i] || ![p.x,p.y,p.z].every(Number.isFinite)) continue;
      state[key].push({i:p.i,x:p.x,y:p.y,z:p.z,v:finite(p.v,0)});
      state.remaining[p.i]--;
      if (key==='spills') state.spilled[p.i]++;
    }
  }
  const loose = state.layers.reduce((sum,l)=>sum+heightAt(l,0),0);
  const height = bedHeight(state);
  const before = legacy && saved?.entries?.[3] ? loose : Math.min(loose,finite(saved?.pressBefore,0));
  if (!state.sinking.length && before > height+eps) state.pressBefore=before;
  state.entries = counts.map(n=>n ? n+'묶음 퇴적' : '');
  state.entries.push(state.pressBefore && cm(before)!==cm(height) ? cm(before)+' → '+cm(height) : '');
  state.ready = state.entries.every(Boolean);
  return state;
}

// Rotate the lower (right) edge of the GLB cup rim around the cup base.
export function cupLip(p, tilt) {
  const a = tilt*Math.PI/180;
  const x = p.x+.23*Math.sin(a)+.14*Math.cos(a);
  const y = p.y+.23*Math.cos(a)-.14*Math.sin(a);
  return {x,y,z:p.z,inside:Math.abs(x)<=.615 && Math.abs(p.z+.22)<=.285};
}

function emit(state,i,lip) {
  const {x,y,z,inside}=lip;
  state.remaining[i]--;
  if (inside) {
    state.sinking.push({i,x,y,z,v:0});
    state.pressBefore=0;
  } else {
    state.spilled[i]++;
    state.spills.push({i,x,y,z,v:0});
  }
}

const airTime = p => p.y<=waterY ? 0 :
  (Math.sqrt(p.v*p.v+2*9.81*(p.y-waterY))-p.v)/9.81;

function advanceParticle(p,dt) {
  const air = airTime(p);
  if (dt<air) {
    p.y -= dt*(p.v+4.905*dt);
    p.v += 9.81*dt;
  } else {
    p.y = Math.min(p.y,waterY)-(dt-air)*speeds[p.i];
    p.v = 0;
  }
}

// Recompute the next contact whenever the bed rises. This preserves arrival
// order even when a coarse grain overtakes a fine one within one fast frame.
export function settle(state,dt) {
  while (state.sinking.length) {
    const top = floorY+bedHeight(state);
    let first = 0, contact = Infinity;
    state.sinking.forEach((p,j)=>{
      const t = airTime(p)+Math.max(0,Math.min(waterY,p.y)-top)/speeds[p.i];
      if (t<contact) {contact=t;first=j;}
    });
    const step = Math.min(dt,contact);
    state.sinking.forEach(p=>advanceParticle(p,step));
    state.elapsed += step;
    if (contact>dt) break;
    dt -= step;
    const [{i}] = state.sinking.splice(first,1);
    let layer = state.layers.at(-1);
    if (layer?.i!==i || layer.height<heightAt(layer,0)-eps) {
      layer={i,n:0,height:0};
      state.layers.push(layer);
    }
    layer.n++;
    layer.height=heightAt(layer,0);
  }
}

// Hand motion and cup flow use real seconds. Only free fall and settling
// advance on the model clock. Credit is a fraction of the next bundle still
// in the cup and may be discarded on release without losing any material.
export function advancePour(state,seconds,cup) {
  const rate = cup && state.remaining[cup.i] ? 6*clamp((cup.tilt-42)/48,0,1) : 0;
  if (rate) {
    const lip = cupLip(cup.position,cup.tilt);
    while (state.remaining[cup.i] && seconds>0) {
      const wait = (1-cup.credit)/rate;
      if (wait>seconds+eps) {cup.credit+=seconds*rate;break;}
      settle(state,wait*state.speed);
      seconds=Math.max(0,seconds-wait);
      cup.credit=0;
      emit(state,cup.i,lip);
    }
  }
  settle(state,seconds*state.speed);
}

// The plate follows the hand until contact. Further travel removes available
// pore space, irreversibly and without changing the number or kind of grains.
export function compact(state,bottom) {
  const h = bedHeight(state);
  const travel = floorY+h-bottom;
  if (state.sinking.length || travel<=eps) return;
  const space = state.layers.reduce((sum,l)=>sum+l.height-heightAt(l,1),0);
  if (space<=eps) return;
  const fraction = Math.min(1,travel/space);
  if (!state.pressBefore) state.pressBefore=h;
  for (const l of state.layers) l.height-=(l.height-heightAt(l,1))*fraction;
}
