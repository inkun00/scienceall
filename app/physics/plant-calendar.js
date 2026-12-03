import { DAY, seasons } from './biology-motion.js';

const beanStages = [
  [0,'seed','흙에 콩 씨를 심음'],
  [12,'sprout','콩 씨에서 싹이 남'],
  [48,'leaves','잎과 줄기가 자람'],
  [105,'flower','콩꽃이 핌'],
  [145,'pod','콩꼬투리가 자람'],
  [202,'ripe','꼬투리가 마르고 새 씨가 여묾'],
  [245,'finished','첫해 콩은 말라 죽고 새 씨가 남음'],
];
const appleStages = [
  [0,'bud','살아 있는 가지에서 눈이 자람'],
  [40,'flower','같은 가지에 사과꽃이 핌'],
  [67,'leaves','잎이 자람'],
  [100,'greenFruit','작은 열매가 자람'],
  [164,'ripe','사과가 익음'],
  [218,'autumn','열매를 따고 잎이 물듦'],
  [270,'dormant','잎은 떨어졌지만 줄기와 가지는 살아서 겨울을 지냄'],
];
const dates = [[0,27,116,163,226,286,365,730], [0,53,185,286,365,415,550,650,730]];

export function plantCalendar(t) {
  const day = Math.max(0, Math.min(730,t / DAY));
  const model=seasons(day*DAY);
  const beanEntry=beanStages.findLast(entry=>day>=entry[0]);
  const appleEntry=appleStages.findLast(entry=>day%365>=entry[0]);
  const beanAlive=beanEntry[1]!=='finished';
  const beanLabel=day>=365?'지난해 콩은 되살아나지 않고, 남겨 둔 새 씨는 아직 심지 않음':beanEntry[2];
  return {
    day,
    calendar:day>=730?'3년째 봄 시작 · 두 번째 겨울 뒤':model.calendar,
    temperature:model.temperature,
    daylight:model.daylight,
    plants:[
      {id:'콩 A',stage:beanEntry[1],label:beanLabel,alive:beanAlive,seeds:day>=202,height:model.bean},
      {id:'사과나무 B',stage:appleEntry[1],label:appleEntry[2],alive:true,seeds:false,height:model.tree},
    ],
  };
}

export function plantCalendarMilestones(t, plant) {
  return dates[plant].filter(day=>day*DAY<=t).map(day=>{
    const model=plantCalendar(day*DAY);
    return {day,calendar:model.calendar,plant:model.plants[plant]};
  });
}
