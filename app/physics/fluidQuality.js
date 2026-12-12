// The preference belongs to the device, separately from student records.
// Each experiment takes a snapshot when it mounts. Never change the
// lesson's clock, measured volumes or scoring when reducing detail.
export const fluidKey='scienceall.fluid.v1';
export const levels=['light','standard','high'];
export const labels={auto:'자동',light:'가벼움',standard:'표준',high:'정밀'};
let temporary;
const safe=value=>Object.hasOwn(labels,value)?value:'auto';

export const hasTemporaryChoice=()=>temporary!==undefined;

export function preference(){
  if(temporary)return temporary;
  try{return safe(globalThis.localStorage?.getItem(fluidKey));}
  catch{return 'auto';}
}

export function chooseFluid(value){
  temporary=safe(value);
  try{
    globalThis.localStorage.setItem(fluidKey,temporary);
    temporary=undefined;
    return true;
  }catch{return false;}
}

export function resolveQuality(value,device=globalThis.navigator){
  if(levels.includes(value))return value;
  const cores=device?.hardwareConcurrency||4, memory=device?.deviceMemory||4;
  if(cores<=2 || memory<=2 || device?.connection?.saveData)return 'light';
  return device?.gpu && cores>=8 && memory>=8?'high':'standard';
}

const settings={
  light:{rings:7,sides:6,grid:8,spray:0,segments:8},
  standard:{rings:16,sides:10,grid:16,spray:12,segments:14},
  high:{rings:32,sides:16,grid:32,spray:36,segments:24},
};
export const qualitySettings=level=>settings[level];
export function fluidQuality(){
  const selection=preference();
  const level=resolveQuality(selection);
  return {level,auto:selection==='auto',...settings[level]};
}
export function detail(low,normal,high){
  return [low,normal,high][levels.indexOf(resolveQuality(preference()))];
}

// One-way reduction within a scene avoids repeatedly toggling under load.
export function frameBudget(profile){
  let slow=0, n=0, level=levels.indexOf(profile.level);
  return seconds=>{
    if(profile.auto && level>0 && seconds>0 && seconds<.25){
      if(seconds>.033)slow++;
      if(++n>=48){
        if(slow>=24)level--;
        n=slow=0;
      }
    }
    return levels[level];
  };
}
