import { G, clamp } from './biology-motion.js';
import { couponDepth, incline, materialTest, materials } from './materials-earth-sound.js';
import {
  TRANSFER_CUPS as boardCups,
  advanceTransferPour,
  retainedWater,
  transferPourPose,
  transferWaterDepth,
} from './water-transfer.js';
import {
  CUP_WATERLINE,
  advanceAirCup,
  clampCupAgainstRim,
  createAirCup,
  cupProfile,
  cupWaterSurfaceSpan,
} from './inverted-cup.js';

export const MATTER_SPECIMENS = [
  { id: 'Wood', index: 0, label: '나무', massG: 9.3, magnetic: false, floats: true, lightPct: 0, scratchable: true, bendMm: 0.4, mu: 0.42 },
  { id: 'Glass', index: 1, label: '유리', massG: 37.5, magnetic: false, floats: false, lightPct: 90, scratchable: false, bendMm: 0.05, mu: 0.30 },
  { id: 'Rubber', index: 2, label: '고무', massG: 16.8, magnetic: false, floats: false, lightPct: 0, scratchable: true, bendMm: 22.0, mu: 0.86 },
  { id: 'Iron', index: 3, label: '철', massG: 118.1, magnetic: true, floats: false, lightPct: 0, scratchable: true, bendMm: 0.02, mu: 0.38 },
];

export function evaluateSpecimenMaterial(index) {
  const meta = MATTER_SPECIMENS[clamp(index, 0, 3)];
  const phys = materialTest(meta.index, 4, 0.05);
  return {
    ...meta,
    density: phys.density,
    massG: Number(phys.massG.toFixed(1)),
    frequencyHz: Math.round(phys.frequency),
    magnetic: phys.magnetic,
    lightPct: Math.round(phys.light),
    scratchable: phys.scratch,
    floats: phys.buoyancy > 0,
    bendMm: Number((phys.bend * 1000).toFixed(1)),
    hardness: phys.hardness,
    mu: phys.friction,
  };
}

// Point load at a from the fixed jaw of a cantilever of free length L.
// Tip displacement F a²(3L−a)/(6EI) relative to the same load at the tip.
export function tipDeflection(fullMm, loadOffset) {
  const u=clamp((loadOffset+.12)/.26,0,1);
  return Math.round(fullMm*u*u*(3-u)*50)/100;
}

// Clamped left end at −.12, free measuring point at +.14. The section
// beyond the point load continues along the tangent at the contact.
export function cantileverFraction(x, loadOffset) {
  const a = clamp(loadOffset+.12,0,.26);
  const d = Math.max(0,x+.12);
  if (!a || !d) return 0;
  return (d < a ? d*d*(3*a-d)/(a*a) : 3*d-a)/(3*.26-a);
}

export function assemblySocket(kind, dx, dz, angle=0) {
  if (Math.abs(dx)>.175 || Math.abs(Math.sin(angle))>.32) return false;
  return kind==='win' ? Math.abs(dz-.152)<.084 :
    kind==='foot' && Math.abs(dz+.032)<.092;
}

export function hasComparison(tested) {
  const samples=Object.values(tested).filter(t=>t && Object.keys(t).length);
  return samples.length>=2 && ['scratch','light','bend','water'].every(k=>samples.some(t=>t[k]!=null));
}

export function paperFits(dx,dy,entered=false) {
  return Math.abs(dx)<=.135 && dy>=-.235 && dy<=.085 && (dy<=-.14 || entered);
}

// Follow upward, load-bearing contacts. A specimen can rest on another
// specimen, while a nearby body in the hand contributes no static load.
export function panLoad(available, restsOn) {
  const supported=['pan'];
  for(let i=0;i<supported.length;i++){
    for(const key of available){
      if(!supported.includes(key) && restsOn(key,supported[i]))supported.push(key);
    }
  }
  supported.shift();
  const grams=supported.reduce((sum,key)=>{
    // Nominal demonstration tools, not weights of the rendered meshes.
    if(key==='magnet')return sum+40;
    if(key==='hammer')return sum+100;
    return sum+evaluateSpecimenMaterial(MATTER_SPECIMENS.find(m=>m.id===key).index).massG;
  },0);
  const specimen=supported.length===1 && MATTER_SPECIMENS.some(m=>m.id===supported[0])
    ? supported[0]:null;
  return {grams:+grams.toFixed(1),supported,specimen};
}

export function settledSample(count,tare,seconds) {
  return count===1 && tare===0 && seconds>=.23;
}

// Contact tolerance covers the rounded tip and the top of the coupon.
export function tipOnCoupon(tip, center) {
  return Math.abs(tip.x-center.x)<=.168 && Math.abs(tip.z-center.z)<=.051 &&
    Math.abs(tip.y-(center.y+.018))<=.013;
}

// Retain the measured extent of the scratch, including off-axis endpoints.
export function scoreExtent(track,x,z) {
  const px=clamp(x,-.168,.168), pz=clamp(z,-.048,.048);
  if (!track) return {left:px,right:px,z0:pz,z1:pz};
  if (px<track.left) return {...track,left:px,z0:pz};
  if (px>track.right) return {...track,right:px,z1:pz};
  return track;
}

export function scratchTravel(previous,x) {
  return previous===null ? 0 : Math.abs(x-previous)*3.8;
}

export function restorePour(saved) {
  const amounts=saved?.volumes??[saved?.wideMl,saved?.narrowMl,saved?.spilledMl];
  if(Array.isArray(amounts) && amounts.length===3 &&
      amounts.every(v=>Number.isFinite(v) && v>=0) &&
      Math.abs(amounts.reduce((a,b)=>a+b,0)-150)<.001) {
    const [wide,narrow,spilled]=amounts;
    return {wide,narrow,spilled,spillX:200};
  }
  return {wide:150,narrow:0,spilled:0,spillX:200};
}

export function rampReadingValid({contact,angle,target,slide,speed}) {
  return contact && target>=30 && Math.abs(angle-target)<.1 && slide<.055 && speed<.03;
}

// A classroom magnet model with a short-range force cap.

export function magneticAttractionForce(distanceM, isMagnetic) {
  if (!isMagnetic) return 0;
  const d = Math.max(0.06, distanceM);
  if (d > 0.55) return 0;
  return clamp(0.18 / (d * d), 0, 14);
}

// 3D Buoyancy & quadratic drag vertical acceleration for specimen dropped into water tank
export function tankBuoyancyAcceleration(materialIndex, yCenter, waterSurfaceY, tankFloorY, vy = 0) {
  const halfH = 0.018;
  const submergedFrac = clamp((waterSurfaceY - (yCenter - halfH)) / (2 * halfH), 0, 1);
  if (submergedFrac <= 0) return -G;
  const density = materials[clamp(materialIndex, 0, 3)].density;
  const buoyAcc = (1000 / density) * G * submergedFrac;
  const dragAcc = -(3.2 + 4.2 * submergedFrac) * vy;
  const net = buoyAcc - G + dragAcc;
  if (yCenter <= tankFloorY + halfH && net < 0) return 0;
  return clamp(net, -25, 25);
}

// True 3D ballistic pouring trajectory from tilted beaker/cup lip
export function compute3DPourTrajectory({
  cupId,
  cupPos,
  angleDeg,
  targetPos,
  targetRadius,
  targetRimY,
  targetWaterY,
  trayY = 0.04,
  flowRate = 1,
  segments = 14,
}) {
  const isWide = cupId === 'wide';
  const dir = isWide ? 1 : -1;
  const rOut = isWide ? 0.232 : 0.150;
  const hCup = isWide ? 0.38 : 0.56;
  // Natural hand-pour pivot near the upper-middle body so tilting keeps the pouring spout near the cup mouth
  const pivotH = hCup * 0.55;
  const topFromPivot = hCup - pivotH;
  const rad = (Math.abs(angleDeg) * Math.PI) / 180;
  const lipX = cupPos.x + dir * (rOut * Math.cos(rad) + topFromPivot * Math.sin(rad));
  const lipY = cupPos.y + pivotH + topFromPivot * Math.cos(rad) - rOut * Math.sin(rad);
  const lipZ = cupPos.z;

  const vx = dir * (0.14 + 0.08 * clamp(flowRate, 0, 1));
  const vy0 = -0.06;

  // Check horizontal x where parabolic arc crosses receiver rim height
  let hitsTarget = false;
  let impactY = trayY;
  if (lipY > targetRimY - 0.01) {
    const dyRim = Math.max(0, lipY - targetRimY);
    const tRim = (vy0 + Math.sqrt(vy0 * vy0 + 2 * G * dyRim)) / G;
    const xAtRim = lipX + vx * tRim;
    if (Math.hypot(xAtRim-targetPos.x,lipZ-(targetPos.z??lipZ)) <= targetRadius - 0.018) {
      hitsTarget = true;
      impactY = clamp(targetWaterY, trayY + 0.02, targetRimY - 0.01);
    }
  }

  const dyTotal = Math.max(0, lipY - impactY);
  const tImpact = (vy0 + Math.sqrt(vy0 * vy0 + 2 * G * dyTotal)) / G;
  const xImpact = lipX + vx * tImpact;

  const points = [];
  const segs = clamp(Math.round(segments), 4, 64);
  for (let i = 0; i <= segs; i++) {
    const t = (tImpact * i) / segs;
    points.push({
      x: lipX + vx * t,
      y: Math.max(impactY, lipY + vy0 * t - 0.5 * G * t * t),
      z: lipZ,
    });
  }
  return { lipX, lipY, lipZ, hitsTarget, impactX: xImpact, impactY, points };
}

// The 150 mL lab uses taller interiors than the 70 mL board.
// Keep the calibrated cross sections for both readings and flow.
const unitsPerCm = 0.062;
const TRANSFER_CUPS = boardCups.map(cup => {
  const fillHeight = cup.id === 'wide' ? 0.35 : 0.52;
  return { ...cup, heightCm: fillHeight / unitsPerCm, fillHeight };
});

// An open mouth needs a compound side wall, not a solid cylinder.
export const blockHalfSide=.065;
export const vesselShells={
  wide:{radius:.214,height:.38},
  narrow:{radius:.133,height:.56},
};
export function vesselWallSegments({radius,height}) {
  const n=24, thickness=.006;
  return Array.from({length:n},(_,i)=>{
    const phi=2*Math.PI*i/n;
    return {
      halfWidth:(radius+2*thickness)*Math.tan(Math.PI/n),
      halfHeight:height/2,
      thickness, phi,
      x:(radius+thickness)*Math.sin(phi),
      z:(radius+thickness)*Math.cos(phi),
    };
  });
}
export function blockInside(p,base,shell) {
  return p.y<base.y+shell.height-blockHalfSide && p.y>base.y &&
    Math.hypot(p.x-base.x,p.z-base.z)<shell.radius-blockHalfSide+.004;
}

export function vesselLevel(depthCm, cup) {
  return clamp(depthCm * unitsPerCm, 0, cup.fillHeight);
}

// Re-export real water transfer & inverted-cup engines + 3D world helpers
export {
  TRANSFER_CUPS,
  advanceTransferPour,
  retainedWater,
  transferPourPose,
  transferWaterDepth,
  CUP_WATERLINE,
  advanceAirCup,
  clampCupAgainstRim,
  createAirCup,
  cupProfile,
  cupWaterSurfaceSpan,
  couponDepth,
  incline,
};

// Air still escapes from an empty cup, but the tissue observations require a
// dry sample present throughout the run. The trial only closes above water.
export function advanceCupExperiment(state, pose, dt, paperInstalled) {
  const next = advanceAirCup(state, pose, dt);
  return paperInstalled ? next : {...next, wet:false, trial:null, seen:state.seen};
}

export function cupLocalPoint(dx,dy,angle) {
  const a=angle*Math.PI/180, c=Math.cos(a), s=Math.sin(a);
  return { x:c*dx-s*dy, y:s*dx+c*dy };
}

export function passedCupLip(before, after, entered) {
  if (after.y<-.17 || Math.abs(after.x)>.137) return false;
  if (before.y>-.17 || before.y===after.y) return entered;
  const t=(-.17-before.y)/(after.y-before.y);
  return Math.abs(before.x+t*(after.x-before.x))<.13;
}

export const DESIGN_WINDOWS = [
  { id: 'Plastic', label: '투명 플라스틱 판', transparent: true, visibilityText: '안쪽 표본이 선명하게 보여요' },
  { id: 'Wood', label: '두꺼운 나무 판', transparent: false, visibilityText: '빛이 막혀 안이 보이지 않아요' },
  { id: 'Rubber', label: '불투명 고무 판', transparent: false, visibilityText: '빛이 막혀 안이 보이지 않아요' },
];

export const DESIGN_FEET = [
  { id: 'Rubber', label: '고무 받침', materialIndex: 2, mu: 0.86 },
  { id: 'Wood', label: '나무 받침', materialIndex: 0, mu: 0.42 },
  { id: 'Glass', label: '매끈한 유리 받침', materialIndex: 1, mu: 0.30 },
];

export function evaluateDesignBox({ windowId = null, footId = null, rampDeg = 0 } = {}) {
  const win = DESIGN_WINDOWS.find((w) => w.id === windowId) || null;
  const foot = DESIGN_FEET.find((f) => f.id === footId) || null;
  const mu = foot ? foot.mu : 0.42;
  const criticalDeg = (Math.atan(mu) * 180) / Math.PI;
  const slidesAtRamp = rampDeg > criticalDeg;
  const ideal = Boolean(win?.transparent && foot?.id === 'Rubber');
  return {
    window: win,
    foot,
    mu,
    criticalDeg: Number(criticalDeg.toFixed(1)),
    slidesAtRamp,
    transparent: Boolean(win?.transparent),
    ideal,
  };
}
