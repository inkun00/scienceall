export const coldControls = {
  id: 'freeze-cold', label: '냉각판', rocker: { x: 39, y: 150 }, dial: { x: 92, y: 150 },
  outlet: { x: 110, y: 150 }, rest: { x: 104, y: 182 }, socket: { x: 149, y: 182 },
};
export const warmControls = {
  id: 'freeze-hot', label: '온열판', rocker: { x: 307, y: 150 }, dial: { x: 363, y: 150 },
  outlet: { x: 292, y: 150 }, rest: { x: 296, y: 182 }, socket: { x: 248, y: 182 },
};
export const kettleControls = {
  id: 'mix-hot', label: '주전자 가열판', rocker: { x: 42, y: 155 }, dial: { x: 88, y: 155 },
  outlet: { x: 105, y: 155 }, rest: { x: 98, y: 187 }, socket: { x: 143, y: 187 },
};
export const sampleTaps = {
  fill: { x: 139, y: 39, tipX: 186, tipY: 49, label: '20 °C 물', color: '#357d9a' },
  draw: { x: 257, y: 38, tipX: 219, tipY: 64, label: '흡입 펌프', color: '#86a491' },
};
export const kettleTaps = {
  chilled: { x: 20, y: 19, tipX: 62, tipY: 24, label: '0 °C 물', color: '#4b86a2' },
  fresh: { x: 123, y: 19, tipX: 74, tipY: 24, label: '15 °C 물', color: '#537d6a' },
};
