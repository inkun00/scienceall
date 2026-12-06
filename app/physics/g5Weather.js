export const places = ['나무 그늘','운동장','강가'];
export const meters = ['Thermo','Wind','Rain'];
export const names = {Thermo:'온습도계',Wind:'풍향·풍속계',Rain:'우량계',Parcel:'온습도계',
  Ice:'냉각팩',Wet:'젖은 스펀지',Lift:'상승·하강',Barometer:'기압계',Lamp:'열등',Shade:'가림판'};
export const zones = ['컵 뚜껑','지표 공기','높은 공기'];
export const towns = ['서쪽','동쪽'];
export const lessons = {
  station:['학교 주변 기상 관측','세 기구를 한 곳에 모아 10시까지 기다려요. 다른 두 곳에서도 같은 가상 시간대를 재생해요. 놓인 기구를 누르면 높이가 바뀌어요. 비교할 때는 모두 낮은 받침을 써요.',places.flatMap(p=>meters.map(id=>p+' · '+names[id]))],
  'dew-fog-cloud':['응결하는 위치 찾기','컵에 온습도계와 파란 냉각팩을 놓고 기다려요. 젖은 스펀지를 더해 비교한 뒤 세 도구를 지표와 높은 공기로 옮겨요. 놓인 팩을 누르면 약하게 또는 강하게 식혀요. 앞줄로 빼면 효과가 사라져요.',['컵 · 물방울 없음','컵 · 이슬','지표 · 안개','높은 곳 · 구름']],
  'sea-breeze':['해풍과 육풍 관찰하기','가운데 열등을 눌러 두 곳을 함께 데워요. 해풍을 기록하면 다시 눌러 끄거나 가림판을 가운데로 옮기고 기다려요. 열등과 판을 옆으로 옮겨 받는 빛도 비교해요.',['함께 가열 · 해풍','가열 후 냉각 · 육풍']],
  'pressure-map':['마을 기압 지도','기압계를 마을에 놓고 기다려요. 젖은 스펀지와 화살표를 같은 곳에 옮겨요. 화살표를 눌러 상승·하강을 바꾸거나 도구를 앞줄로 빼요. 두 마을에서 구름이 생길 때와 없을 때를 비교해요.',towns.flatMap(t=>[t+' · 맑음',t+' · 구름'])],
};
export const notes = {
  station:'가상 관측을 매번 09시부터 재생해요. 기온·습도와 바람은 10시 값, 강수량은 한 시간 합계예요. 받침 높이는 기구마다 다르며 그림은 축척과 달라요. 지도 위쪽이 북쪽이에요.',
  'dew-fog-cloud':'22 °C 공기를 새로 넣고 식히는 모형이에요. 습도는 식히기 전 값이에요. 이슬점은 이 공기에서 응결이 시작되는 온도예요. 컵에서는 뚜껑만, 나머지 두 곳에서는 공기를 식혀요.',
  'sea-breeze':'같은 질량에서 모래는 물보다 빨리 데워지고 식어요. 따뜻한 쪽에서 공기가 올라가요. 노란 점은 지표, 흰 점은 위에서 돌아오는 공기예요. 빛을 가려도 온도차가 남으면 바람이 이어져요.',
  'pressure-map':'가상 지도예요. 저기압에서는 공기가 올라가며 식기 쉽고 고기압에서는 내려오며 따뜻해지기 쉬워요. 화살표로 다른 흐름을 만들어 보세요. 습도는 이동 전 값, 구름 덮임은 모형의 추정값이에요.',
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
function valid(q,s) {
  if(!s || Object.keys(s).length!==Object.keys(initial[q]).length) return false;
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
  return uncovered/(1+((s.Lamp-x)/1.1)**2);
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
export function air(s) {
  const dew='Parcel' in s, site=dew?s.Parcel:s.Barometer;
  const rh=site>=0 && s.Wet===site?80:45, point=dewPoint(22,rh);
  const up=s.Lift===site?!s.down:site===0;
  const target=site<0?22:dew?(s.Ice===site?(s.weak?20:14):22):up?14:26;
  const amount=site<0?0:clamp((point-s.t)/5);
  return {site,rh,point,up,target,amount};
}
export function advance(q,s,dt) {
  if(q==='sea-breeze') {
    s.land=approach(s.land,22+14*light(s,-.65),dt,3);
    s.sea=approach(s.sea,22+14*light(s,.65),dt,3*418/83);
  } else if(q==='station') {
    s.minutes=together(s)?Math.min(60,s.minutes+dt*12):0;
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
export function wind(s) {
  const i=s.Wind;
  if(i<0) return {speed:0,dx:0,dz:0};
  const speed=[1.2,3.1,4.6][i]*(.8+.2*s.minutes/60)*(height(s,1)/3)**.25;
  return {speed,dx:[0,1,Math.SQRT1_2][i],dz:[1,0,-Math.SQRT1_2][i]};
}
// Integral of a synthetic shower: dry for 10 min, then increasing intensity.
export const rainfall=s=>s.Rain<0?0:[.4,.4,.8][s.Rain]*(Math.max(0,s.minutes-10)/50)**2;
export function instrument(s,k) {
  const i=s[meters[k]],h=height(s,k);
  if(i<0) return '';
  const f=1-s.minutes/60;
  const value=k===0?n([23,27,25][i]-f-.3*(h-1.5))+' °C · '+Math.round([69,53,74][i]+4*f+2*(h-1.5))+'%':
    k===1?['북풍 ↓','서풍 →','남서풍 ↗'][i]+' '+n(wind(s).speed)+' m/s':rainfall(s).toFixed(2)+' mm';
  return h+' m · '+value;
}
export function reading(q,s) {
  if(q==='station') {
    const clock=s.minutes===60?'10:00':'09:'+String(Math.floor(s.minutes)).padStart(2,'0');
    const status=!together(s)?'비교 대기 · 한 곳에 모으세요':s.raised?'비교 제외 · 높은 기구를 눌러 낮추세요':s.minutes===60?'비교 기록':'관측 중';
    return ['가상 09:00 → '+clock+' · '+status,...meters.map((id,k)=>s[id]<0?'':places[s[id]]+' '+names[id]+' '+instrument(s,k)).filter(Boolean)];
  }
  if(q==='sea-breeze') {
    const v=flow(s);
    return ['모래 '+n(s.land)+' °C · 물 '+n(s.sea)+' °C',
      v===0?'온도차가 작아 잔잔해요':(v<0?'해풍 · 바다 → 육지':'육풍 · 육지 → 바다')+' · 위쪽은 반대',
      '열등 '+(s.on?'켜짐':'꺼짐')+' · 받는 빛 '+Math.round(light(s,-.65)*100)+'% / '+Math.round(light(s,.65)*100)+'%'];
  }
  const {site,rh,point,up}=air(s);
  if(site<0) return [q==='pressure-map'?'가상 지도 · 기압계를 옮기세요':'온습도계를 옮기세요'];
  const base='처음 22 °C · '+rh+'% · 이슬점 '+n(point)+' °C';
  if(q==='pressure-map') return ['가상 '+towns[site]+' '+[1003,1024][site]+' hPa · '+(up?'상승':'하강'),
    '공기 '+n(s.t)+' °C · 구름 덮임 '+Math.round(100*s.drops)+'%',base];
  return [zones[site]+' '+n(s.t)+' °C · '+(s.drops<.02?'물방울 없음':['이슬','안개','구름'][site]),
    base,site===0?'주변 공기 22 °C · 맑음':'공기 속 작은 물방울을 살펴보세요'];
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
  if(q==='pressure-map') return site*2+Number(amount>0);
  if(s.Ice!==site) return -1;
  return amount>0?site+1:site===0?0:-1;
}
export function restore(q,saved) {
  const old=saved?.experiment===q?saved:null;
  const current=old?.weather===2 && valid(q,old.scene)?old:null;
  const scene={...(current?.scene||initial[q])};
  const samples=Array.from({length:q==='station'?3:lessons[q][2].length},(_,i)=>{
    const sample=current?.samples?.[i];
    return valid(q,sample)&&slot(q,sample)===i?{...sample}:null;
  });
  if(q==='sea-breeze'&&!samples[0]) samples[1]=null;
  const entries=lessons[q][2].map((_,i)=>{
    const sample=samples[q==='station'?Math.floor(i/3):i];
    if(!sample) return '';
    return q==='station'?(i%3===2?'09:00–10:00 · ':'10:00 · ')+instrument(sample,i%3):
      reading(q,sample).slice(0,q==='pressure-map'?3:2).join(' · ');
  });
  const prior=old?.weather===2?old.legacy:old?.entries;
  const legacy=Array.isArray(prior)?prior.slice(0,9).map(t=>typeof t==='string'?t.slice(0,160):''):[];
  return {experiment:q,weather:2,scene,samples,entries,legacy,ready:samples.every(Boolean)};
}
export function capture(q,state) {
  const i=slot(q,state.scene);
  if(i<0 || (q==='sea-breeze'&&i===1&&!state.samples[0])) return state;
  const samples=state.samples.slice();
  samples[i]={...state.scene};
  return restore(q,{...state,samples});
}

export function tip(q,{scene:s,samples,ready}) {
  if(ready) return '비교 기록을 모았어요. 조건을 다시 바꾸면 같은 칸에 새 결과가 기록돼요.';
  if(q==='sea-breeze') return samples[0]?
    '빛을 모두 막아도 바람이 곧바로 바뀔까요? 모래와 물의 온도를 지켜보세요.':
    '가림판은 앞줄에 두세요. 열등을 가운데 켜고 물이 24 °C가 될 때까지 기다려요.';
  if(q==='station') return s.raised?'비교에서 제외돼요. 높은 받침 위의 기구를 눌러 낮추세요.':
    together(s)&&s.minutes<60?'강수량이 쌓이고 있어요. 도중에 기구를 옮기면 09시부터 다시 재요.':
      places[samples.findIndex(v=>!v)]+'에 세 기구를 모아 보세요. 바람 이름은 불어오는 쪽이고 점은 바람을 따라가요.';
  if(q==='dew-fog-cloud') {
    const pack=s.weak?'약한 냉각':'강한 냉각';
    return pack+' · '+(!samples[0]?'컵 뚜껑만 식혀 보세요. 스펀지를 앞줄로 빼면 건조해져요.':
      zones[samples.findIndex(v=>!v)-1]+'에 세 도구를 모아 강하게 식혀 보세요.');
  }
  const next=samples.findIndex(v=>!v);
  return towns[Math.floor(next/2)]+' 마을에 기압계를 놓고 '+(next%2?
    '스펀지와 위쪽 화살표를 더해 보세요.':'스펀지를 빼거나 화살표를 아래로 돌려 보세요.');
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
      if(id==='Lamp') s.on=true;
    } else return false;
  } else {
    if(tap) {
      if(station&&s[id]>=0) s.raised^=1<<parts[q].indexOf(id);
      else if(id==='Ice') s.weak=!s.weak;
      else if(id==='Lift') s.down=!s.down;
      else return false;
    } else {
      const i=xs.findIndex(x=>Math.abs(p.x-x)<.39&&Math.abs(p.z-centerZ)<.38);
      if(i<0 && !(p.z>.26&&p.z<.75&&Math.abs(p.x)<1.46)) return false;
      if(i===s[id]) return true;
      s[id]=i;
      if(station&&i<0) s.raised&=~(1<<parts[q].indexOf(id));
      if(id==='Parcel'||id==='Barometer') {s.t=22;s.drops=0;}
    }
    if(station) s.minutes=0;
    else s.age=0;
  }
  return true;
}
