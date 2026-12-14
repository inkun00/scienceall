import { lessons as weatherLessons, restore } from './g5Weather.js';
export const lessons = {
  sieve: ['자갈과 모래 고르기', '체를 가운데 받침에 놓고 시료 통을 체 위로 옮겨 기울이세요. 체 손잡이를 좌우로 가볍게 흔드세요. 시료 다시 담기로 기록을 남기고 다른 체와 비교하세요.', ['굵은 눈 체','고운 눈 체']],
  'magnet-sort': ['철 조각 모으기', '자석 집게를 잡고 천천히 철 조각 위로 옮겨요. 철이 붙으면 오른쪽 수거함 위에서 놓으세요. 스프링이 자석을 덮개에서 멀리 당겨 철이 떨어져요. 집게를 든 채 안쪽 자석만 올려도 돼요.', ['철 조각 1','철 조각 2','철 조각 3','철 조각 4']],
  layers: ['물과 기름을 따로 담기', '컵을 꼭지 밑에 놓고 빨간 손잡이를 끌어 열어요. 청록색 윗마개는 아래로 끌어 닫고 위로 끌어 빼요. 깔때기를 문지르면 두 층이 섞여요. 가라앉힌 뒤 꼭지를 조금 열어 경계에서 컵을 바꾸세요. 경계의 몇 방울은 쟁반에 흘려도 돼요. 물 48 mL와 기름 28 mL 이상을 혼입 없이 모으세요.', ['파란 컵','노란 컵']],
  'salt-sand': ['소금과 모래 분리하기', '물병을 시료 컵 위로, 시료 컵을 거름종이 위로 차례로 옮겨 기울이세요. 거름장치를 옮기면 접시도 출구 밑에 놓으세요. 거른 뒤 접시를 가열판에 놓고 앞쪽 다이얼을 오른쪽으로 끌어 데워요. 물은 끓기 전에도 증발해요. 모형은 가열과 증발 시간을 줄여 보여 줘요.', ['시료 컵','거름종이','증발 접시']],
  'clean-water': ['여과층 비교하기', '비커를 출구 밑에 놓으세요. 여과층 하나를 투명 통에 끼우고 흙탕물 통을 그 위에서 기울이세요. 흙탕물 다시 채우기로 기록을 남기고 층마다 100 mL를 비교하세요. 층을 겹쳐도 돼요. 맑아져도 마시지 마세요.', ['자갈층','모래층','천층']],
  ...weatherLessons,
};

export const meshPitch = {Coarse:.10, Fine:.05};
export const grainRadii = [.012,.024,.060]; // Small sand, large sand, gravel (model units).
export function passesMesh(radius, mesh) {
  return 2*radius < meshPitch[mesh]-.012;
}
export function sieveBars(mesh) {
  const pitch=meshPitch[mesh], count=Math.round(.30/pitch), bars=[];
  for(let i=-count;i<=count;i++) {
    bars.push([[i*pitch,0,0],[.006,.007,.30]], [[0,0,i*pitch],[.30,.007,.006]]);
  }
  for(const sign of [-1,1]) {
    bars.push([[sign*.30,.04,0],[.011,.045,.31]],[[0,.04,sign*.30],[.30,.045,.011]]);
  }
  return bars;
}

// A damped attraction with a finite capture range. Acceleration is in model units/s².
export function magneticForce(iron, delta, velocity, mass, attached=false) {
  const distance=Math.hypot(delta.x,delta.y,delta.z);
  if(!iron || (!attached && distance>.33)) return {x:0,y:0,z:0};
  return Object.fromEntries(['x','y','z'].map(axis=>[axis,
    mass*(230*delta[axis]-27*velocity[axis]+(axis==='y'?9.81:0))]));
}
export const liquids = [{name:'물',density:1,volume:60},{name:'식용유',density:.92,volume:40}]
  .sort((a,b)=>b.density-a.density);
export const filterNames=['Gravel','Sand','Cloth'];
export function record(q,saved={}) {
  if(weatherLessons[q]) return restore(q,saved);
  const comparison=q==='sieve'||q==='clean-water';
  if(comparison && saved?.measured!==true) saved={};
  const entries=lessons[q][2].map((_,i)=>saved?.experiment===q && typeof saved.entries?.[i]==='string'?saved.entries[i]:'');
  return {experiment:q,entries,ready:entries.every(Boolean),...(comparison?{measured:true}:{})};
}

// A stage index alone carries no measurements.
export const observe=(q,saved)=>record(q,saved);
