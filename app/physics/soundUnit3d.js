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
export function fitsSlot({ x, z }) {
  return Math.abs(x-slot.x) < .25 && Math.abs(z-slot.z) < .27;
}

export function rulerFrequency(cm) {
  return 220 * (12/cm) ** 2;
}
export function pluck(strength) {
  const force = Math.min(1, Math.max(0, strength));
  return { amplitude: .15*force, gain: .20*force, jumpSpeed: 2.8*force };
}
export function noiseReading(key) {
  const intensity = 1 - panels[key].loss;
  return { intensity, gain: Math.sqrt(intensity), db: 72 + 10*Math.log10(intensity) };
}
export const observations = {
  vibrate: Object.keys(instruments), volume: ['weak', 'strong'], pitch: lengths.map(String),
  medium: Object.keys(media), noise: Object.keys(panels),
};
export function initialRecord(quest, value = {}) {
  const allowed = observations[quest];
  const seen = allowed.filter(key => Array.isArray(value?.seen) && value.seen.includes(key));
  return { seen, length: lengths.includes(value?.length) ? value.length : 12,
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
    case 'pitch': return key+' cm · '+({'8':'높은 소리','12':'가운데 음','16':'낮은 소리'})[key];
    case 'medium': return media[key].name+'에서 소리가 들려요';
    case 'noise': return panels[key].name+' · '+Math.round(noiseReading(key).db)+' dB';
  }
}
