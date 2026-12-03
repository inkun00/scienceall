import { clamp } from './biology-motion.js';
import { materialTest } from './materials-earth-sound.js';

export const PROPERTY_CLAMP = {x:158,y:100};
export const PROPERTY_LIGHT = {x:154,y:62};
export const PROPERTY_WATERLINE = 68;
export const PROPERTY_REFERENCE_ARM = .85;
export const PROPERTY_LOAD = {x:PROPERTY_CLAMP.x-36+72*PROPERTY_REFERENCE_ARM,y:92};
export const PROPERTY_SCRATCH_LENGTH = 16;

export function propertyClamped(strip) {
  return Math.abs(strip.x-PROPERTY_CLAMP.x)<=.01 && Math.abs(strip.y-PROPERTY_CLAMP.y)<=.01;
}

export function propertyOptics(strip,lamp,sample) {
  const ready=propertyClamped(strip) && Math.hypot(lamp.x-PROPERTY_LIGHT.x,lamp.y-PROPERTY_LIGHT.y)<=11;
  return ready ? materialTest(sample,0).light : null;
}

export function propertyLoad(strip,load,sample) {
  if (!propertyClamped(strip) || Math.abs(load.y-PROPERTY_LOAD.y)>12 || Math.abs(load.x-strip.x)>36) return null;
  const arm=clamp((load.x-strip.x+36)/72,0,1);
  const reference=Math.abs(load.x-PROPERTY_LOAD.x)<.01 && Math.abs(load.y-PROPERTY_LOAD.y)<.01;
  const tip=materialTest(sample,4,.05).bend*arm**2*(3-arm)/2;
  return {arm,reference,tip};
}

// The pointer can skip across the narrow strip between events. Clip the segment
// of the nail tip actually in contact with the specimen and count only that stroke.
export function propertyScratchSegment(strip,from,to) {
  if (!propertyClamped(strip)) return 0;
  const options=[
    [from.x,to.x-from.x,strip.x-30,strip.x+30],
    [from.y+6,to.y-from.y,strip.y-8,strip.y+8],
  ];
  let lo=0,hi=1;
  for(const [v,d,min,max] of options){
    if(!d){if(v<min||v>max)return 0;continue;}
    lo=Math.max(lo,Math.min((min-v)/d,(max-v)/d));
    hi=Math.min(hi,Math.max((min-v)/d,(max-v)/d));
    if(hi<=lo)return 0;
  }
  return Math.abs(to.x-from.x)*(hi-lo);
}

export function propertyTankRelease(strip) {
  // The entire equal-width coupon must fit between the walls when released.
  if(strip.x<302||strip.x>352||strip.y<PROPERTY_WATERLINE||strip.y>178)return null;
  return clamp((strip.y-PROPERTY_WATERLINE)/500,.006,.22);
}
