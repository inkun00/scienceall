const sites = ['나무 그늘', '운동장', '강가'];
const instruments = ['온습도계', '풍향·풍속계', '우량계'];
export const lessons = {
  sieve: ['자갈과 모래 고르기', '체를 가운데 받침에 놓고 시료 통을 체 위로 옮겨 기울이세요. 체 손잡이를 좌우로 흔든 뒤 다른 체로 비교하세요.', ['굵은 눈 체','고운 눈 체']],
  'magnet-sort': ['철 조각 모으기', '막대자석을 철과 플라스틱 위로 천천히 옮기세요. 철이 붙으면 오른쪽 수거함 위에서 손을 놓으세요.', ['철 조각 1','철 조각 2','철 조각 3','철 조각 4']],
  layers: ['물과 기름을 따로 담기', '파란 컵을 꼭지 밑에 놓고 빨간 손잡이를 누르세요. 아래층이 빠지면 노란 컵으로 바꾸고 다시 여세요.', ['파란 컵','노란 컵']],
  'salt-sand': ['소금과 모래 분리하기', '물병을 시료 컵 위로, 시료 컵을 거름종이 위로 차례로 옮겨 기울이세요. 마지막에 접시를 가열판에 놓으세요.', ['시료 컵','거름종이','증발 접시']],
  'clean-water': ['여과층 비교하기', '여과층 하나를 투명 통에 끼우고 흙탕물 통을 그 위에서 60° 넘게 기울이세요. 다른 층으로 바꿔 같은 양을 비교하세요.', ['자갈층','모래층','천층']],
  station: ['학교 주변 기상 관측', '앞줄의 관측 기기를 각 지점에 놓으세요. 같은 한 시간 동안의 관측값을 비교하세요.', sites.flatMap(site=>instruments.map(tool=>site+' · '+tool))],
  'dew-fog-cloud': ['응결하는 위치 찾기', '수증기가 든 공기를 찬 판, 지표 공기, 높은 공기 구역으로 옮기세요. 물방울이 어디에 나타나는지 보세요.', ['찬 금속판','지표 공기','높은 공기']],
  'sea-breeze': ['해풍과 육풍 관찰하기', '열등을 눌러 낮의 온도를 읽으세요. 가림판을 열등 아래에 놓아 밤을 만들고 바람 방향을 비교하세요.', ['낮','밤']],
  'pressure-map': ['마을 기압 지도', '기압계를 서쪽과 동쪽 마을에 놓고 기압과 하늘의 구름 덮임을 기록하세요.', ['서쪽 저기압 마을','동쪽 고기압 마을']],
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
export function separation(stage) {
  return {water:stage>0 && stage<3?50:0, dissolved:stage>0 && stage<3?8:0,
    drySalt:stage===0 || stage===3?8:0, sandInCup:stage<2?12:0, sandOnPaper:stage>=2?12:0,
    evaporated:stage===3?50:0};
}
export const filterNames=['Gravel','Sand','Cloth'];
export function filtering(index) {
  const trapped=[1,2,3][index];
  const turbidity=[100,65,33,12][trapped];
  return {trapped,turbidity,dissolved:2};
}
const readings=[[23,69,'북',1.2,.4],[27,53,'서',3.1,.4],[25,74,'남서',4.6,.8]];
export function weather(site, instrument) {
  const [temp,rh,direction,speed,rain]=readings[site];
  return [temp+' °C · '+rh+' %',direction+'풍 '+speed+' m/s',rain+' mm'][instrument];
}
export const coldZones=[14,16,10];
export function condensate(temp,site,dewPoint=18) {
  return temp<=dewPoint?['이슬 · 물체 표면','안개 · 지표 부근 공기','구름 · 높은 공기'][site]:null;
}
export function breeze(night) {
  const heat=night?-418:836; // Equal net heat (J) relative to a 22 °C reference, 100 g each.
  const land=22+heat/83, sea=22+heat/418;
  return {land,sea,direction:land>sea?'해풍 · 바다 → 육지':'육풍 · 육지 → 바다'};
}
export function pressure(east) {
  return east?{hPa:1024,cloud:18}:{hPa:1003,cloud:86};
}

export function record(q,saved={}) {
  const entries=lessons[q][2].map((_,i)=>saved?.experiment===q && typeof saved.entries?.[i]==='string'?saved.entries[i]:'');
  return {experiment:q,entries,ready:entries.every(Boolean)};
}
export function observe(q,saved,index,reading) {
  const state=record(q,saved);
  if(!Number.isInteger(index) || index<0 || index>=state.entries.length) return state;
  if((q==='salt-sand'||q==='layers') && index>0 && !state.entries[index-1]) return state;
  let value;
  switch(q) {
    case 'sieve': {
      if(!reading || reading.gravel!==0 || !Number.isInteger(reading.sand) || reading.sand<0 || reading.sand>8) return state;
      value='통과한 모래 '+reading.sand+'/8 · 통과한 자갈 0/4';break;
    }
    case 'magnet-sort': value='철 수거함에 분리';break;
    case 'layers': value=liquids[index].name+' '+liquids[index].volume+' mL';break;
    case 'salt-sand': {
      const mass=separation(index+1);
      value=['물 50 g에 녹은 소금 '+mass.dissolved+' g','거름종이에 남은 모래 '+mass.sandOnPaper+' g',
        '증발한 물 '+mass.evaporated+' g · 소금 결정 '+mass.drySalt+' g'][index];break;
    }
    case 'clean-water': value='상대 탁도 100 → '+filtering(index).turbidity+' · 녹은 물질 2 g 통과';break;
    case 'station': value=weather(Math.floor(index/3),index%3);break;
    case 'dew-fog-cloud': value=condensate(coldZones[index],index)+' · '+coldZones[index]+' °C';break;
    case 'sea-breeze': {
      const {land,sea,direction}=breeze(index);
      value='모래 '+land.toFixed(1)+' °C · 물 '+sea.toFixed(1)+' °C · '+direction;break;
    }
    case 'pressure-map': {
      const {hPa,cloud}=pressure(index);
      value=hPa+' hPa · 운량 '+cloud+' %';break;
    }
  }
  state.entries[index]=value;
  return record(q,state);
}
