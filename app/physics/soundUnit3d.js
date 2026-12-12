import { soundSpeeds } from './materials-earth-sound.js';

export const lengths = [8, 12, 16];
export const validLength = cm => Number.isFinite(cm) && cm>=8 && cm<=16;
export const tenth = cm => Math.round(cm*10)/10;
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
  const heard=quest==='noise' ? Object.fromEntries(seen.map(key=>{
    const db=value?.heard?.[key];
    return [key,Number.isInteger(db) && db>=54 && db<=72 ? db : 72];
  })) : {};
  return { seen, heard, length: quest==='pitch' && validLength(value?.length) ? tenth(value.length) : 12,
    trials: quest==='pitch' && Array.isArray(value?.trials)
      ? [...new Set(value.trials.filter(validLength).map(tenth))].slice(-6) : [],
    mount: ['volume','pitch'].includes(quest) && ['locked','loose'].includes(value?.mount) ? value.mount : 'tray',
    sourceDb: quest==='noise' && Number.isInteger(value?.sourceDb) && value.sourceDb>=54 && value.sourceDb<=72 ? value.sourceDb : 72,
    panel: quest === 'noise' && Object.hasOwn(panels,value?.panel) ? value.panel : null,
    ready: seen.length === allowed.length &&
      (quest!=='noise' || new Set(Object.values(heard)).size===1) };
}
export function observe(quest, state, key) {
  const seen = [...new Set([...state.seen, key])];
  if(quest==='pitch' && validLength(+key)) {
    const trials=[...(state.trials ?? []).filter(cm=>cm!==+key),+key];
    return initialRecord(quest,{...state,seen,trials});
  }
  const heard=quest==='noise' ? {...state.heard,[key]:state.sourceDb} : {};
  return initialRecord(quest, { ...state, seen, heard, panel: quest === 'noise' ? key : state.panel });
}
export function observationLabel(quest, key, db=72) {
  switch (quest) {
    case 'vibrate': return instruments[key]+(key === 'Metal' ? '가' : '이')+' 떨려요';
    case 'volume': return key === 'weak' ? '약하게 · 작은 소리' : '세게 · 큰 소리';
    case 'pitch': return key+' cm · '+Math.round(rulerFrequency(+key))+' Hz'+({'8':' · 높은 소리','12':' · 가운데 음','16':' · 낮은 소리'}[key] ?? '');
    case 'medium': return media[key].name+' 통로에서 들려요';
    case 'noise': return panels[key].name+' · '+Math.round(noiseReading(key,db).db)+' dB';
  }
}

export const edge = -.365;
export const rulerX = cm => edge + (cm-12)/12;
export function rulerPlacement(quest,{ x,z },yaw=0,tilt=0) {
  // Only a level, straight blade fits between the guides under the jaw.
  if(![x,z,yaw,tilt].every(Number.isFinite) || Math.abs(z-.08)>.15 ||
    Math.abs(Math.atan2(Math.sin(yaw),Math.cos(yaw)))>.19 || Math.abs(tilt)>.075) return null;
  if(quest==='volume') return Math.abs(x-edge)<.18 ? 12 : null;
  const cm=12+(x-edge)*12;
  if(cm<7.55 || cm>16.45) return null;
  return lengths.find(stop=>Math.abs(stop-cm)<=.45) ?? tenth(cm);
}
// First bending eigenmode of a cantilever, normalized at the free tip.
export function modeShape(u) {
  if(u<=0) return 0;
  if(u>=1) return 1;
  const b=1.875104068711961, x=b*u;
  const c=(Math.cosh(b)+Math.cos(b))/(Math.sinh(b)+Math.sin(b));
  return (Math.cosh(x)-Math.cos(x)-c*(Math.sinh(x)-Math.sin(x)))/2;
}
// Relative pitch, gain and decay of each audible partial. Timbres are illustrative.
export function partials(id) {
  if(id==='Skin') return [[1,.67,.86],[1.59,.23,.54],[2.14,.1,.36]];
  if(id.startsWith('Bar')) return [[1,.74,2.4],[3.92,.18,1.16],[8.7,.08,.32]];
  if(id.startsWith('String')) return [[1,.68,1.45],[2,.2,.84],[3,.12,.57]];
  return [[1,.8,1.65],[6.267,.16,.55],[17.55,.04,.19]];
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
  const distance = Math.hypot(z+.34,x-(lane-1)*.9);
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
