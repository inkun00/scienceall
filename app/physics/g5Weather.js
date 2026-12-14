export const places = ['나무 그늘','운동장','강가'];
export const meters = ['Thermo','Wind','Rain'];
export const names = {Thermo:'온습도계',Wind:'풍향·풍속계',Rain:'우량계',Parcel:'온습도계',
  Ice:'냉각팩',Wet:'젖은 스펀지',Lift:'공기 피스톤',Barometer:'기압계',Lamp:'열등',Shade:'가림판'};
export const zones = ['컵 뚜껑','지표 공기','높은 공기'];
export const towns = ['서쪽','동쪽'];
export const lessons = {
  station:['학교 주변 기상 관측','기구 하나만 설치해도 측정이 시작돼요. 세 기구를 한 곳에 모으면 9시부터 함께 재요. 기구를 눌러 높이를 바꿔 보세요. 세 곳을 비교할 때는 모두 낮은 받침에서 10시까지 기다려요.',places.flatMap(p=>meters.map(id=>p+' · '+names[id]))],
  'dew-fog-cloud':['응결하는 위치 찾기','컵에 온습도계와 파란 냉각팩을 놓고 기다려요. 젖은 스펀지를 더해 비교한 뒤 세 도구를 지표와 높은 공기로 옮겨요. 놓인 팩을 누르면 약하게 또는 강하게 식혀요. 앞줄로 빼면 효과가 사라져요.',['컵 · 물방울 없음','컵 · 이슬','지표 · 안개','높은 곳 · 구름']],
  'sea-breeze':['해풍과 육풍 관찰하기','열등을 눌러 켜거나 끄고, 가림판을 옮겨 온도차와 바람을 살펴요. 열등을 가운데 켜면 모래와 물이 같은 양의 빛을 받아요. 두 곳이 데워진 뒤 빛을 가려 보세요.',['함께 가열 · 해풍','가열 후 냉각 · 육풍']],
  'pressure-map':['마을 기압 지도','마을에 기압계와 젖은 스펀지를 놓아 보세요. 공기 피스톤을 같은 곳에 놓고 손잡이를 위아래로 끌어 팽창과 압축을 바꿔요. 두 마을에서 구름이 생길 때와 없을 때를 비교해요.',towns.flatMap(t=>[t+' · 맑음',t+' · 구름'])],
};
export const notes = {
  station:'가상 관측을 매번 09시부터 재생해요. 기온·습도와 바람은 10시 값, 강수량은 한 시간 합계예요. 학교용 받침 높이는 기구마다 달라요. 우량계는 입구가 안쪽 관보다 10배 넓고 관 속 수위를 더 확대해 보여 줘요. 지도 위쪽이 북쪽이에요.',
  'dew-fog-cloud':'22 °C 공기를 새로 넣고 식히는 모형이에요. 처음 습도와 식은 뒤의 습도를 비교해요. 공기가 포화되면 현재 이슬점은 기온과 같고 습도는 100%예요. 컵에서는 뚜껑만, 나머지 두 곳에서는 공기를 식혀요. 눈에 보이도록 작은 물방울을 확대했어요.',
  'sea-breeze':'같은 질량에서 모래는 물보다 빨리 데워지고 식어요. 따뜻한 쪽에서 공기가 올라가요. 노란 점은 지표, 흰 점은 위에서 돌아오는 공기예요. 빛을 가려도 온도차가 남으면 바람이 이어져요.',
  'pressure-map':'가상 지도예요. 저기압에서는 공기가 올라가며 식기 쉽고 고기압에서는 내려오며 따뜻해지기 쉬워요. 기압계는 지상의 기압을 재요. 피스톤은 상승할 때 팽창과 하강할 때 압축을 보여 주는 작은 공기 모형이에요. 공기 속 열 교환은 생략했어요. 구름 덮임은 추정값이에요.',
};
const initial = {
  station:{Thermo:-1,Wind:-1,Rain:-1,raised:0,minutes:0},
  'dew-fog-cloud':{Parcel:-1,Ice:-1,Wet:-1,weak:false,t:22,drops:0,age:0},
  'sea-breeze':{Lamp:0,Shade:2,on:false,land:22,sea:22},
  'pressure-map':{Barometer:-1,Wet:-1,Lift:-1,down:false,t:22,drops:0,age:0},
};
const between=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b;
const integer=(v,a,b)=>Number.isInteger(v)&&between(v,a,b);
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const n=t=>t.toFixed(1);
const approach=(v,target,dt,tau)=>Math.abs(v-target)<.005?target:target+(v-target)*Math.exp(-dt/tau);
export const together=s=>s.Thermo>=0 && s.Thermo===s.Wind && s.Wind===s.Rain;
const extra={
  station:{ThermoTime:60,WindTime:60,RainTime:60},
  'dew-fog-cloud':{cold:1,damp:1},'pressure-map':{stroke:1,damp:1},'sea-breeze':{power:1}
};
function valid(q,s) {
  if(!s||typeof s!=='object'||Object.keys(initial[q]).some(k=>!Object.hasOwn(s,k)))return false;
  for(const [k,v] of Object.entries(s)){
    if(!Object.hasOwn(initial[q],k)&&(!Object.hasOwn(extra[q],k)||!between(v,0,extra[q][k])))return false;
  }
  if(q==='sea-breeze') return between(s.Lamp,-.95,.95) && (s.Shade===2 || between(s.Shade,-1,1))
    && typeof s.on==='boolean' && between(s.land,22,36) && between(s.sea,22,36);
  if(q==='station') return meters.every((id,k)=>integer(s[id],-1,2) && (s[id]>=0 || !(s.raised & (1<<k)))) && integer(s.raised,0,7)
    && between(s.minutes,0,together(s)?60:0);
  const dew=q==='dew-fog-cloud';
  return (dew?['Parcel','Ice','Wet']:['Barometer','Lift','Wet']).every(id=>integer(s[id],-1,dew?2:1))
    && typeof (dew?s.weak:s.down)==='boolean' && between(s.t,14,dew?22:26)
    && between(s.drops,0,1) && between(s.age,0,10)
    && ((dew?s.Parcel:s.Barometer)>=0 || (s.t===22 && s.drops===0 && s.age===0));
}

// Uniform finite beam footprint at the screen, projected between source and basin.
// Equal masses, linear heat loss to 22 °C; time constants scaled by heat capacity.
export function light(s,x) {
  if(!s.on) return 0;
  const ray=.55*s.Lamp+.45*x;
  const uncovered=s.Shade===2?1:clamp((Math.abs(ray-s.Shade)-.35)/.30);
  return (s.power??1)*uncovered/(1+((s.Lamp-x)/1.1)**2);
}
export function flow(s) {
  const diff=s.sea-s.land;
  return Math.sign(diff)*clamp((Math.abs(diff)-.20)/5);
}
// NPL Magnus approximation over liquid water.
// https://www.npl.co.uk/resources/q-a/dew-point-and-relative-humidity
export function dewPoint(t,rh) {
  const a=17.62*t/(243.12+t)+Math.log(rh/100);
  return 243.12*a/(17.62-a);
}
export const saturation=t=>6.112*Math.exp(17.62*t/(243.12+t)); // hPa over water
export const ratio=(p,e)=>622*e/(p-e); // g of vapour per kg dry air
export const ambient=[1003,1024];
export const cooling=s=>s.weak?.25:s.cold??1;
export const lift=s=>(s.down?-1:1)*(s.stroke??1);
export function air(s) {
  const dew='Parcel' in s,site=dew?s.Parcel:s.Barometer;
  const rh=site>=0&&s.Wet===site?45+35*(s.damp??1):45;
  const ground=dew?1013.25:ambient[site]??1013.25;
  const direction=site<0?0:s.Lift===site?lift(s):site===0?1:-1;
  // An air parcel in a movable piston expands as pressure decreases.
  // V/V0 chosen for +/- 8 or 4 K at full travel. Poisson's law for dry
  // air (gamma 1.4), ignoring released latent heat in this comparison.
  const volume=dew?1:1+Math.abs(direction)*((295.15/(direction>=0?287.15:299.15))**2.5-1);
  const target=site<0?22:dew?(s.Ice===site?22-8*cooling(s):22):
    Math.round((295.15*volume**(-.4)-273.15)*1e6)/1e6;
  const p=dew?ground:ground*((s.t+273.15)/295.15)**3.5;
  const vapor=saturation(22)*rh/100;
  const initial=ratio(ground,vapor);
  const excess=Math.max(0,initial-ratio(p,saturation(s.t)));
  // The dew point of the vapour we started with is only the threshold.
  // Once saturated, subtract condensed water before reading the meter.
  // A cold lid condenses its boundary film, leaving room air unchanged.
  const threshold=dewPoint(22,rh*p/ground);
  const surface=dew&&site===0;
  const remaining=surface?initial:initial-excess;
  const actualP=p*remaining/(622+remaining);
  const gasT=surface?22:s.t;
  const nowRh=surface?rh:Math.min(100,100*actualP/saturation(gasT));
  const point=nowRh>=100-1e-8?gasT:dewPoint(gasT,nowRh);
  return {site,rh,nowRh,point,threshold,remaining,gasT,up:direction>0,target,volume,p,ground,initial,excess,
    // Visibility is a teaching scale, not a forecast of sky cover.
    amount:site<0?0:clamp(excess/4)};
}
export function advance(q,s,dt) {
  if(!Number.isFinite(dt)||dt<=0)return;
  if(q==='sea-breeze') {
    s.land=approach(s.land,22+14*light(s,-.65),dt,3);
    s.sea=approach(s.sea,22+14*light(s,.65),dt,3*418/83);
  } else if(q==='station') {
    const linked=together(s);
    s.minutes=linked?Math.min(60,s.minutes+dt*12):0;
    for(const id of meters){
      const key=id+'Time';
      s[key]=s[id]<0?0:linked?s.minutes:Math.min(60,(s[key]??0)+dt*12);
    }
  } else {
    const {site,target}=air(s);
    if(site<0) return;
    s.age=Math.min(10,s.age+dt);
    s.t=approach(s.t,target,dt,.8);
    s.drops=approach(s.drops,air(s).amount,dt,.55);
  }
}

export const heights=[1.5,3,.5];
export const height=(s,k)=>heights[k]+((s.raised>>k)&1);
// Each instrument also runs on its own. Only a synchronised observation
// may populate the three comparison rows of a location.
export const timeFor=(s,id)=>together(s)?s.minutes:s[id+'Time']??s.minutes;
export const clock=t=>t===60?'10:00':'09:'+String(Math.floor(t)).padStart(2,'0');
export function wind(s) {
  const i=s.Wind;
  if(i<0) return {speed:0,dx:0,dz:0};
  const speed=[1.2,3.1,4.6][i]*(.8+.2*timeFor(s,'Wind')/60)*(height(s,1)/3)**.25;
  return {speed,dx:[0,1,Math.SQRT1_2][i],dz:[1,0,-Math.SQRT1_2][i]};
}
// Integral of a synthetic shower: dry for 10 min, then increasing intensity.
export const rainfall=s=>s.Rain<0?0:[.4,.4,.8][s.Rain]*(Math.max(0,s.minutes-10)/50)**2;
export function rainGauge(s){
  const mm=rainfall({...s,minutes:timeFor(s,'Rain')});
  // 8-inch collector. A measuring tube of one tenth the area.
  return {mm,ml:Math.PI*101.6**2*mm/1000,depthMm:mm*10};
}
export function instrument(s,k) {
  const i=s[meters[k]],h=height(s,k);
  if(i<0) return '';
  const f=1-timeFor(s,meters[k])/60;
  const value=k===0?n([23,27,25][i]-f-.3*(h-1.5))+' °C · '+Math.round([69,53,74][i]+4*f+2*(h-1.5))+'%':
    k===1?['북풍 ↓','서풍 →','남서풍 ↗'][i]+' '+n(wind(s).speed)+' m/s':rainGauge(s).mm.toFixed(2)+' mm';
  return h+' m · '+value;
}
export function stationDisplay(s,k) {
  const id=meters[k];
  if(!id||s[id]<0)return id?names[id]+' · 관측할 곳에 설치해요':'';
  const time=clock(timeFor(s,id));
  const value=instrument(s,k).split(' · ').slice(1).join(' · ');
  if(k===2)return time+' · 강수 '+value+' · '+rainGauge(s).ml.toFixed(1)+' mL';
  return time+' · '+value;
}
export function reading(q,s) {
  if(q==='station') {
    const linked=together(s);
    const status=!linked?'기구별 측정 · 한 곳에 모아 비교':s.raised?'비교 제외 · 높은 기구를 눌러 낮추세요':s.minutes===60?'비교 기록':'관측 중';
    return [(linked?'가상 09:00 → '+clock(s.minutes)+' · ':'')+status,
      ...meters.map((id,k)=>s[id]<0?'':(linked?'':clock(timeFor(s,id))+' ')+places[s[id]]+' '+names[id]+' '+instrument(s,k)).filter(Boolean)];
  }
  if(q==='sea-breeze') {
    const v=flow(s);
    return ['모래 '+n(s.land)+' °C · 물 '+n(s.sea)+' °C',
      v===0?'온도차가 작아 잔잔해요':(v<0?'해풍 · 바다 → 육지':'육풍 · 육지 → 바다')+' · 위쪽은 반대',
      '열등 '+(s.on?Math.round(100*(s.power??1))+'%':'꺼짐')+' · 받는 빛 '+Math.round(light(s,-.65)*100)+'% / '+Math.round(light(s,.65)*100)+'%'];
  }
  const {site,rh,nowRh,point,up,excess,p}=air(s);
  if(site<0) return [q==='pressure-map'?'가상 지도 · 기압계를 옮기세요':'온습도계를 옮기세요'];
  const humidity=Math.round(rh)+'%'+(q==='dew-fog-cloud'&&site===0?'':' → '+Math.round(nowRh)+'%');
  const base='처음 22 °C · '+humidity+' · 현재 이슬점 '+n(point)+' °C';
  if(q==='pressure-map') return ['가상 '+towns[site]+' '+ambient[site]+' hPa · '+(s.Lift===site&&s.stroke===0?'정지':up?'상승':'하강'),
    '공기 '+n(s.t)+' °C · '+Math.round(p)+' hPa · 구름 덮임 '+Math.round(100*s.drops)+'%',base];
  return [zones[site]+' '+n(s.t)+' °C · '+(s.drops<.02?'물방울 없음':['이슬','안개','구름'][site]),
    base,site===0?'주변 공기 22 °C · 맑음':'마른 공기 1 kg당 응결량 '+n(excess)+' g'];
}

// Only settled observations count. A station sample is atomic across instruments.
export function slot(q,s) {
  if(q==='station') return together(s)&&!s.raised&&s.minutes===60?s.Thermo:-1;
  if(q==='sea-breeze') {
    const a=light(s,-.65),b=light(s,.65);
    if(a>.5 && Math.abs(a-b)<.05 && s.sea>=24 && s.land-s.sea>=1) return 0;
    return !a&&!b&&s.sea-s.land>=.5?1:-1;
  }
  const {site,target,amount}=air(s);
  if(site<0 || s.age<2 || Math.abs(s.t-target)>.04 || Math.abs(s.drops-amount)>.004) return -1;
  if(amount>0&&s.drops<.02)return -1;
  if(q==='pressure-map') return site*2+Number(amount>0);
  if(s.Ice!==site) return -1;
  return amount>0?site+1:site===0?0:-1;
}
// Cooling may be observed first if a real warming interval was seen.
export function warmPair(s) {
  return valid('sea-breeze',s)&&s.land>22.5&&s.sea>22.5&&
    light(s,-.65)>.5&&Math.abs(light(s,-.65)-light(s,.65))<.05;
}
export function restore(q,saved) {
  const old=saved?.experiment===q?saved:null;
  const current=old?.weather===2 && valid(q,old.scene)?old:null;
  const scene={...(current?.scene||initial[q])};
  const samples=Array.from({length:q==='station'?3:lessons[q][2].length},(_,i)=>{
    const sample=current?.samples?.[i];
    return valid(q,sample)&&slot(q,sample)===i?{...sample}:null;
  });
  const warming=q==='sea-breeze'&&warmPair(current?.warming)?{...current.warming}:null;
  if(q==='sea-breeze'&&!samples[0]&&!warming) samples[1]=null;
  const entries=lessons[q][2].map((_,i)=>{
    const sample=samples[q==='station'?Math.floor(i/3):i];
    if(!sample) return '';
    return q==='station'?(i%3===2?'09:00–10:00 · ':'10:00 · ')+instrument(sample,i%3):
      reading(q,sample).slice(0,q==='pressure-map'?3:2).join(' · ');
  });
  const prior=old?.weather===2?old.legacy:old?.entries;
  const legacy=Array.isArray(prior)?prior.slice(0,9).map(t=>typeof t==='string'?t.slice(0,160):''):[];
  return {experiment:q,weather:2,scene,samples,entries,legacy,ready:samples.every(Boolean),...(warming?{warming}:{})};
}
export function capture(q,state) {
  const i=slot(q,state.scene);
  if(i<0 || (q==='sea-breeze'&&i===1&&!state.samples[0]&&!warmPair(state.warming))) return state;
  const samples=state.samples.slice();
  samples[i]={...state.scene};
  return restore(q,{...state,samples});
}

export function tip(q,{scene:s,samples,ready}) {
  if(ready) return '비교 기록을 모았어요. 조건을 다시 바꾸면 같은 칸에 새 결과가 기록돼요.';
  if(q==='sea-breeze'&&s.on&&(s.power??1)<.68)return '열등을 잡고 E 또는 둘째 손가락으로 위로 밀어 빛을 강하게 해요.';
  if(q==='sea-breeze') return samples[0]?
    '빛을 모두 막아도 바람이 곧바로 바뀔까요? 모래와 물의 온도를 지켜보세요.':
    '가림판은 앞줄에 두세요. 열등을 가운데 놓고 눌러 켜세요. 물이 24 °C가 될 때까지 지켜봐요.';
  if(q==='station') return s.raised?'비교에서 제외돼요. 높은 받침 위의 기구를 눌러 낮추세요.':
    together(s)&&s.minutes<60?'강수량이 쌓이고 있어요. 도중에 기구를 옮기면 09시부터 다시 재요.':
      places[samples.findIndex(v=>!v)]+'에 세 기구를 모아 보세요. 바람 이름은 불어오는 쪽이고 점은 바람을 따라가요.';
  if(q==='dew-fog-cloud') {
    const pack='냉각 '+Math.round(100*cooling(s))+'% · 수분 '+Math.round(100*(s.damp??1))+'%';
    return pack+' · '+(!samples[0]?'컵 뚜껑만 식혀 보세요. 스펀지를 앞줄로 빼면 건조해져요.':
      zones[samples.findIndex(v=>!v)-1]+'에 세 도구를 모아 강하게 식혀 보세요.');
  }
  const next=samples.findIndex(v=>!v);
  return towns[Math.floor(next/2)]+' 마을에 기압계를 놓고 '+(next%2?
    '젖은 스펀지와 피스톤을 놓고 손잡이를 올려 보세요.':'스펀지를 빼거나 피스톤을 눌러 보세요.');
}

export const parts={
  station:meters, 'dew-fog-cloud':['Ice','Parcel','Wet'], 'sea-breeze':['Lamp','Shade'],
  'pressure-map':['Lift','Barometer','Wet'],
};
export const sites=[-.91,0,.91], centerZ=-.20;
export const positions=q=>q==='sea-breeze'?[-.65,.65]:q==='pressure-map'?[-.73,.73]:sites;

export function drop(q,s,id,p,tap,cancelled) {
  if(cancelled || !parts[q].includes(id) || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return false;
  const sea=q==='sea-breeze',station=q==='station',xs=positions(q);
  if(sea) {
    if(id==='Shade'&&tap) return false;
    if(id==='Lamp'&&tap) s.on=!s.on;
    else if(id==='Shade'&&p.z>.23&&p.z<.76&&Math.abs(p.x)<1.46) s.Shade=2;
    else if(Math.abs(p.z-centerZ)<.40&&Math.abs(p.x)<=1.06) {
      s[id]=Math.abs(p.x)<.07?0:clamp(p.x,-.95,.95);
    } else return false;
  } else {
    if(tap) {
      if(station&&s[id]>=0) s.raised^=1<<parts[q].indexOf(id);
      else if(id==='Ice') {s.weak=!s.weak;s.cold=1;}
      else if(id==='Lift') {s.down=!s.down;s.stroke=1;}
      else if(id==='Wet') s.damp=(s.damp??1)>.5?.35:1;
      else return false;
    } else {
      const i=xs.findIndex(x=>Math.abs(p.x-x)<.39&&Math.abs(p.z-centerZ)<.38);
      if(i<0 && !(p.z>.26&&p.z<.75&&Math.abs(p.x)<1.46)) return false;
      if(i===s[id]) return true;
      s[id]=i;
      if(station&&i<0) s.raised&=~(1<<parts[q].indexOf(id));
      if(id==='Parcel'||id==='Barometer') {s.t=22;s.drops=0;}
    }
    if(station){
      // A moved sensor starts over. Unmoved, independent instruments keep
      // measuring. Reuniting all three starts a shared observation window.
      for(const key of meters)s[key+'Time']=key===id||together(s)?0:(s[key+'Time']??s.minutes);
      s.minutes=0;
    }
    else s.age=0;
  }
  return true;
}

// Same continuous controls for a second contact, wheel and keyboard.
// Changing a setting never commits an observation while the grip is active.
export function adjust(q,s,id,delta){
  if(!Number.isFinite(delta)||!delta||!parts[q].includes(id))return false;
  if(q==='station'){
    if(s[id]<0)return false;
    const mask=1<<meters.indexOf(id);
    const raised=delta>0?s.raised|mask:s.raised&~mask;
    if(raised!==s.raised)drop(q,s,id,{x:0,z:0},true,false);
    return true;
  }
  if(id==='Lamp')s.power=clamp((s.power??1)+delta);
  else if(id==='Ice'){
    s.cold=clamp(cooling(s)+delta);s.weak=false;
  }else if(id==='Wet')s.damp=clamp((s.damp??1)+delta);
  else if(id==='Lift'){
    const value=clamp(lift(s)+delta,-1,1);
    s.down=value<0;s.stroke=Math.abs(value);
  }else return false;
  if('age' in s)s.age=0;
  return true;
}
export function setting(q,s,id){
  if(q==='station')return names[id]+' · '+height(s,meters.indexOf(id))+' m';
  if(id==='Lamp')return '열등 '+(s.on?'켜짐':'꺼짐')+' · 세기 '+Math.round((s.power??1)*100)+'%';
  if(id==='Ice')return '냉각 '+Math.round(100*cooling(s))+'%';
  if(id==='Wet')return '스펀지 수분 '+Math.round(100*(s.damp??1))+'%';
  if(id==='Lift')return (s.down?'압축':'팽창')+' '+Math.round(Math.abs(lift(s))*100)+'%';
  return names[id];
}
