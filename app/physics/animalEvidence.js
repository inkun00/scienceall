import { CLASSIFY_SPECIMENS, LAND_ANIMALS, WATER_AIR_ANIMALS, HABITAT_SPECS } from './animalUnit3d.js';

export function motionRecorded(id, record) {
  const land = LAND_ANIMALS[id];
  const duration = land ? land.duration : 2.4;
  if (!record || record.id !== id || record.t !== duration || !Number.isFinite(record.effort) ||
      record.effort < .8 || record.effort > 1) return false;
  if (land) return Number.isFinite(record.distanceCm) && record.distanceCm > 0 &&
    Number.isFinite({rabbit:record.peakCm,mole:record.digMarks,earthworm:record.segGapMm}[id]);
  return !!WATER_AIR_ANIMALS[id] && Number.isFinite(record.distCm) && record.distCm > 0 &&
    Number.isFinite(record.speedCmS) && Number.isFinite(record.pushMarks);
}

// Re-recording updates an existing key without changing its insertion order.
// Legacy saves with several takes contain no reliable chronological order.
export function latestTake(records, lastRecorded) {
  const takes=Object.values(records);
  if (lastRecorded===undefined && takes.length===1) return takes[0];
  return takes.find(take=>take.id===lastRecorded);
}

export function strokeRecorded(id, record) {
  if (!record || typeof record.manual!=='boolean' || !Number.isFinite(record.pushMarks) ||
      record.pushMarks<=0 || !Number.isFinite(record.distanceCm) || record.distanceCm<=0) return false;
  return id==='bare' ? record.areaCm2===100
    : id==='webbed' && Number.isFinite(record.areaCm2) && record.areaCm2>=150 && record.areaCm2<=350;
}

export function animalGoals(quest, s={}) {
  if (quest==='classify') return Object.values(CLASSIFY_SPECIMENS).map(({id,label,tray})=>
    [label,s?.inspected?.[id]===true && s?.sorted?.[id]===tray]);
  if (quest==='habitats') return Object.values(HABITAT_SPECS).map(({id,animal,animalId})=>
    [animal,Array.isArray(s?.scouted) && s.scouted.includes(id) && (!s.placements || s.placements[animalId]===id)]);
  if (quest==='invention') return [['맨손',strokeRecorded('bare',s?.records?.bare)],
    ['물갈퀴 장갑',strokeRecorded('webbed',s?.records?.webbed)]];
  return Object.values(quest==='land'?LAND_ANIMALS:WATER_AIR_ANIMALS).map(({id,label})=>
    [label,motionRecorded(id,s?.records?.[id])]);
}

export const animalReady = (quest,s) => animalGoals(quest,s).every(([,ok])=>ok);

// A wide lens on a fixed support. Coordinates share the virtual bench scale.
// A tracking point has to stay in the calibrated field throughout the sample.
export function inFrame(point, camera) {
  const depth = camera.z - point.z;
  return depth > 0 && Math.abs(point.x-camera.x) <= depth*1.82 &&
    Math.abs(point.y-camera.y) <= depth*1.45;
}
