import { soundSpeeds } from './materials-earth-sound.js';

export const lengths = [8, 12, 16];
export const media = {
  Wood: { name: '나무', speed: soundSpeeds[0], intensity: .90 },
  Water: { name: '물', speed: soundSpeeds[1], intensity: .52 },
  Air: { name: '공기', speed: soundSpeeds[2], intensity: .16 },
};
// Effective intensity losses in this model room, at the same source setting.
export const panels = {
  Empty: { name: '빈 판', loss: 0 }, Foam: { name: '흡음 스펀지', loss: .96 },
  Mat: { name: '방음 매트', loss: .90 }, Curtain: { name: '커튼', loss: .70 },
};
export const instruments = { Drum: '북의 막', Metal: '철금 막대', String: '고무줄' };
export const rice = { radius: .016, restitution: .48, surface: .452 };
export const slot = { x: 0, z: -.30, top: .0975, panelHalfHeight: .278 };
export function fitsSlot({ x, z }, yaw = 0) {
  return Math.abs(x-slot.x) < .18 && Math.abs(z-slot.z) < .24 && Math.abs(Math.sin(yaw)) < .26;
}

export function rulerFrequency(cm) {
  return 220 * (12/cm) ** 2;
}
export function pluck(strength) {
  const force = Math.min(1, Math.max(0, strength));
  return { amplitude: .15*force, gain: .20*force, jumpSpeed: 2.8*force };
}
export function noiseReading(key, sourceDb = 72) {
  const intensity = (1 - panels[key].loss) * 10**((sourceDb-72)/10);
  return { intensity, gain: Math.sqrt(intensity), db: 72 + 10*Math.log10(intensity) };
}
export const observations = {
  vibrate: Object.keys(instruments), volume: ['weak', 'strong'], pitch: lengths.map(String),
  medium: Object.keys(media), noise: Object.keys(panels),
};
export function initialRecord(quest, value = {}) {
  const allowed = observations[quest];
  const seen = allowed.filter(key => Array.isArray(value?.seen) && value.seen.includes(key));
  return { seen, length: quest==='pitch' && lengths.includes(value?.length) ? value.length : 12,
    mount: ['volume','pitch'].includes(quest) && ['locked','loose'].includes(value?.mount) ? value.mount : 'tray',
    sourceDb: quest==='noise' && Number.isInteger(value?.sourceDb) && value.sourceDb>=54 && value.sourceDb<=72 ? value.sourceDb : 72,
    panel: quest === 'noise' && seen.includes(value?.panel) ? value.panel : null,
    ready: seen.length === allowed.length };
}
export function observe(quest, state, key) {
  const seen = [...new Set([...state.seen, key])];
  return initialRecord(quest, { ...state, seen, panel: quest === 'noise' ? key : state.panel });
}
export function observationLabel(quest, key) {
  switch (quest) {
    case 'vibrate': return instruments[key]+(key === 'Metal' ? '가' : '이')+' 떨려요';
    case 'volume': return key === 'weak' ? '약하게 · 작은 소리' : '세게 · 큰 소리';
    case 'pitch': return key+' cm · '+Math.round(rulerFrequency(+key))+' Hz · '+({'8':'높은 소리','12':'가운데 음','16':'낮은 소리'})[key];
    case 'medium': return media[key].name+' 통로에서 들려요';
    case 'noise': return panels[key].name+' · '+Math.round(noiseReading(key).db)+' dB';
  }
}

export const edge = -.365;
export const rulerX = cm => edge + (cm-12)/12;
export function rulerPlacement(quest, { x, z }, yaw = 0) {
  const allowed = quest==='volume' ? [12] : lengths;
  if (Math.abs(z-.08)>.15 || Math.abs(yaw)>.25) return null;
  const cm = allowed.reduce((a,b)=>Math.abs(x-rulerX(a))<Math.abs(x-rulerX(b)) ? a : b);
  return Math.abs(x-rulerX(cm))<.18 ? cm : null;
}
export function rulerNote(quest, state, pressure) {
  if (state.mount!=='locked' || !Number.isFinite(pressure) || pressure<=0) return null;
  const pitch = quest==='pitch';
  return { key:pitch ? String(state.length) : pressure>=.58 ? 'strong' : 'weak',
    force:pitch ? .70 : Math.min(1,pressure), hz:rulerFrequency(pitch ? state.length : 12) };
}
export function impactStrength(dropY, contactY) {
  return Math.min(1, Math.sqrt(2*9.81*Math.max(0,dropY-contactY))/3.5);
}
// Bench scale for the three paths only. The visual pulse runs at 1/1200 speed.
export function reception(key, x, z) {
  const lane = Object.keys(media).indexOf(key);
  if (lane<0 || Math.abs(x-(lane-1)*.9)>.19 || z<-.11 || z>.27) return null;
  const distance = z+.34;
  const seconds = distance/media[key].speed;
  return { distance, seconds, animationSeconds:seconds*1200, gain:Math.sqrt(media[key].intensity) };
}

// Rapier's broad phase also returns neighbours that never touched the head.
export function struckSurface(world, head, surfaces) {
  let hit=null, strongest=0;
  world.contactPairsWith(head,other=>{
    if(!surfaces.has(other.handle)) return;
    world.contactPair(head,other,manifold=>{
      for(let i=0;i<manifold.numContacts();i++) {
        const impulse=manifold.contactImpulse(i);
        if(impulse>strongest) {
          strongest=impulse;
          hit=surfaces.get(other.handle);
        }
      }
    });
  });
  return hit;
}
