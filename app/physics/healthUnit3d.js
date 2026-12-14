export const lessons = {
  infection: {
    title: '감염병 분류 안내소', mount: 'mountHealthInfection3D',
    guide: '두 모형을 분류하고 방패 표시 위에 독감 접종 카드를 올려 비교해요. 순서는 자유예요.',
    next: '초록 접종 카드를 노란 방패 쪽에 놓거나 꺼내 보세요. 접종 뒤 보호가 생기기까지는 시간이 걸려요.',
    sites: { Infectious: '감염병', Other: '비감염병' },
    items: { Allergy: ['꽃가루 알레르기', 'Other'], Flu: ['독감', 'Infectious'] },
  },
  'community-impact': {
    title: '함께 돌보는 행사', mount: 'mountHealthCommunity3D',
    guide: '축제에 온 사람들이 도움을 받을 수 있게 표지판을 세워요.',
    next: '몸이 불편한 친구는 쉼터로 안내하고, 모두가 손 소독제와 마스크를 쓸 수 있게 도와주세요.',
    sites: { Rest: '보건 쉼터', Pump: '손 소독대', Booth: '마스크 나눔대' },
    items: { Share: ['마스크 나눠요', 'Booth'], Help: ['편히 쉬어요', 'Rest'], Clean: ['함께 손 닦아요', 'Pump'] },
  },
  routes: {
    title: '상황에 맞는 예방 도구', mount: 'mountHealthRoutes3D',
    guide: '도구를 들어 감염병이 퍼지는 길에 놓아 보세요.',
    next: '기침할 때 튀는 침방울, 함께 만지는 손잡이, 음식과 물, 모기를 원하는 순서로 살펴보세요.',
    sites: { Breath: '기침 침방울', Touch: '공용 손잡이', Food: '음식과 물', Insect: '모기' },
    items: { Net: ['모기장', 'Insect'], Mask: ['마스크', 'Breath'], SafeWater: ['끓인 물', 'Food'], Soap: ['비누', 'Touch'] },
  },
  habits: {
    title: '예방 습관 실천표', mount: 'mountHealthHabits3D',
    guide: '파란 손잡이로 적신 뒤 손 양쪽을 비누로 30초 이상 문지르고 헹궈요. 손목 띠를 누르면 손이 뒤집혀요.',
    next: '기침할 때 쓸 옷소매와 나만 쓸 수건도 알맞은 자리에 놓아 보세요.',
    sites: { Sink: '손 씻기', Cough: '기침 예절', Shelf: '내 위생용품' },
    items: { Towel: ['내 수건', 'Shelf'], Soap: ['비누', 'Sink'], Sleeve: ['옷소매', 'Cough'] },
  },
};

const bounded = (value, max) => Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : 0;

// Illustrative classroom scales, independent of real disease statistics.
export function immunity(vaccinated) {
  const defense = vaccinated ? 75 : 25;
  return { defense, spread: (100 - defense) * 0.8 };
}

export function community(placed) {
  const has = id => Number(placed.includes(id));
  return { care: 2 * has('Help') + has('Clean') + has('Share'),
    spread: 6 - 2 * has('Clean') - 2 * has('Share') - has('Help') };
}

export function residue(seconds, strokes) {
  return Math.exp(-0.075 * bounded(seconds, 30) - 0.055 * bounded(strokes, 40));
}

// Local fluorescent teaching marks. Only a moving bar passing over a mark
// transfers foam. The coefficients set the time scale of this classroom model.
export const cleanEnough = state => !state.marks || state.marks.every(v=>v <= .25);
export function scrubMarks(marks, points, from, to, angle, time) {
  const c=Math.cos(angle),s=Math.sin(angle);
  if (!(time>0) || Math.hypot(from.x-to.x,from.z-to.z)<.0001) return marks;
  return points.map((p,i)=>{
    let contact=0;
    for(let j=0;j<8;j++){
      const t=(j+.5)/8, dx=p.x-from.x-(to.x-from.x)*t, dz=p.z-from.z-(to.z-from.z)*t;
      const d2=((c*dx-s*dz)/.127)**2+((s*dx+c*dz)/.104)**2;
      if(d2<=1) contact+=1/8;
    }
    return marks[i]*Math.exp(-.51*contact*bounded(time,.12));
  });
}

export function initialRecord(quest, saved = {}) {
  const { items } = lessons[quest];
  const placed = Object.keys(items).filter(id => Array.isArray(saved?.placed) && saved.placed.includes(id)
    && !(quest === 'habits' && id === 'Soap'));
  const seconds = quest === 'habits' ? bounded(saved?.seconds, 30) : 0;
  const strokes = quest === 'habits' ? Math.floor(bounded(saved?.strokes, 1000)) : 0;
  const marks = quest==='habits' && Array.isArray(saved?.marks) && saved.marks.length===24
    ? saved.marks.map(v=>Number.isFinite(v)?bounded(v,1):1) : undefined;
  const scrubbed = seconds >= 30 && strokes >= 2 && cleanEnough({marks});
  // Old completed records predate the faucet. A new experiment always starts dry.
  const legacyFinished = saved?.manualWash === undefined && saved?.rinsed === undefined &&
    saved?.placed?.includes?.('Soap') === true && scrubbed;
  const manualWash = quest === 'habits';
  const wetHands = manualWash && (saved?.wetHands === true || seconds > 0);
  const rinsed = scrubbed && (legacyFinished || saved?.rinsed === true);
  if (rinsed) {
    placed.push('Soap');
    // Rinsing removes residual dye permanently. New lather can require
    // another rinse, but cannot bring erased markings back.
    if(marks)marks.fill(0);
  }
  const vaccinated = quest === 'infection' && saved?.vaccinated === true;
  // Misplaced tools are visible and retrievable, but do not count as evidence.
  const wrong = {}, occupied = new Set(placed.map(key=>items[key][1]));
  for (const id of Object.keys(items)) {
    const site=saved?.wrong?.[id];
    if(placed.includes(id)||typeof site!=='string'||!Object.hasOwn(lessons[quest].sites,site)||
       site===items[id][1]||occupied.has(site)||(quest==='habits'&&(site==='Sink'||id==='Soap')))continue;
    wrong[id]=site;
    occupied.add(site);
  }
  const locations = {};
  for (const id of [...placed,...Object.keys(wrong)]) {
    const spot = saved?.locations?.[id];
    if (spot && fitsStation(spot.x,spot.z) && Number.isFinite(spot.angle))
      locations[id] = { x:spot.x, z:spot.z, angle:spot.angle };
  }
  const loose = {};
  for (const id of Object.keys(items)) {
    const p = saved?.loose?.[id];
    if(!placed.includes(id) && !wrong[id] && p && [p.x,p.z,p.angle].every(Number.isFinite) &&
      Math.abs(p.x)<=1.33 && p.z>=.26 && p.z<=.60)
      loose[id]={x:p.x,z:p.z,angle:p.angle};
  }
  return { placed, seconds, strokes, vaccinated, manualWash, wetHands, rinsed, locations,
    ...(Object.keys(wrong).length?{wrong}:{}), ...(manualWash?{back:saved?.back===true}:{}),
    ...(marks?{marks}:{}), ...(Object.keys(loose).length?{loose}:{}),
    ready: placed.length === Object.keys(items).length && (quest !== 'infection' || vaccinated) };
}

export function fitsStation(x,z) {
  return Number.isFinite(x) && Number.isFinite(z) && Math.abs(x)<=.19 && Math.abs(z)<=.115;
}

export function pickUp(quest, state, id) {
  const wrong={...state.wrong};
  delete wrong[id];
  return initialRecord(quest,{...state,wrong,placed:state.placed.filter(key=>key!==id),
    vaccinated:state.vaccinated && id!=='VaccinePass'});
}

export function turnWater(state) {
  return initialRecord('habits',{...state, manualWash:true, wetHands:true, rinsed:state.seconds>=30 && state.strokes>=2});
}

export function placeTool(quest, state, id, site) {
  if (!site || lessons[quest].items[id]?.[1] !== site) return state;
  return initialRecord(quest, { ...state, placed: [...state.placed, id] });
}

export function rub(state, seconds, strokes) {
  if (!state.wetHands || state.rinsed) return state;
  return initialRecord('habits', { ...state, seconds: state.seconds + bounded(seconds, 30),
    strokes: state.strokes + bounded(strokes, 1000) });
}

export function readings(quest, state) {
  if (quest === 'infection') {
    return [`분류한 모형 ${state.placed.length} / 2`, `접종 카드 ${Number(state.vaccinated)} / 1`];
  }
  if (quest === 'community-impact') {
    const { care } = community(state.placed);
    return [`배려 점수 ${care} / 4`, `안내한 장소 ${state.placed.length} / 3`];
  }
  if (quest === 'routes') return [`맞춘 예방 도구 ${state.placed.length} / 4`];
  const remaining=state.marks?state.marks.filter(v=>v>.25).length:residue(state.seconds,state.strokes)>.25?24:0;
  return [`문지른 시간 ${Math.floor(state.seconds)} / 30초`,
    `남은 형광 표시 ${state.rinsed ? 0 : remaining} / 24`];
}
