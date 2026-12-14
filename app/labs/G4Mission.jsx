import React,{useEffect,useState} from 'react';
import {Crosshair, ScanSearch, Layers, RotateCcw, CircleHelp, ChevronDown} from 'lucide-react';
import './g4Mission.css';

// Tool IDs are scene nodes. The last two strings explain the observation in
// either branch of a prediction, independently of the student's graded answer.
const stations={
  'metal-sort': ['Magnet 자석|Paper 종이|Can 캔|Button 단추|Wood 나무|Clip 클립|Screw 나사','종이 한 장을 사이에 두면 철에 작용하는 힘이 사라질까요?','남아요','사라져요','종이가 맞닿는 것을 막아도 자기력은 종이를 지나 철에 작용해요.'],
  'pole-inspection':['Magnet 막대자석|Mark0 표지①|Mark1 표지②','클립이 더 많이 모이는 곳은 어디일까요?','양 끝','가운데','막대자석의 두 극 부근에서 클립을 끌어당기는 힘이 더 커요.'],
  'compass-bench':['BarA 자석①|BarB 자석②|Compass 나침반','마주 보는 두 극이 같다면 어떻게 될까요?','멀어져요','가까워져요','같은 극은 밀고 다른 극은 당겨요. 자침의 방향도 주변 자기장에 따라 변해요.'],
  'magnetic-latch':['Magnet 자석|FanSwitch 풍량|Handle 손잡이|Plate 철판|Wood 나무|Rubber 고무','같은 바람에서 자석에 더 잘 붙는 재료는 무엇일까요?','철판','나무','철판은 자석에 끌려 문을 붙잡아요. 바람이 미는 힘보다 잠금 힘이 커야 닫혀 있어요.'],
  'water-forms':['Ice 얼음|Beaker 비커|Kettle 주전자','주전자에서 나온 수증기 자체가 눈에 보일까요?','안 보여요','보여요','수증기는 보이지 않는 기체예요. 하얀 김은 작은 물방울이고 화면의 점은 이동을 나타내요.'],
  'freezing-measurement':['Tare 영점|Sample 실린더|Switch 온도|Scale 저울','새지 않는 물이 얼 때 무엇이 늘어날까요?','부피','무게','같은 양의 물이 얼면 무게는 그대로이고 부피가 커져요. 실린더 눈금과 저울 표시를 함께 읽어요.'],
  'vapor-route':['Beaker 비커|Switch 열판|Probe 탐지기|Cloth 젖은천','젖은 천은 물이 끓지 않아도 마를까요?','말라요','끓어야 해요','증발은 물의 표면에서 일어나요. 끓을 때는 물속에서도 수증기 기포가 생겨요.'],
  'condensation-trail':['Cubes 얼음|Cold 찬컵|Warm 수조|Probe 탐침','컵 바깥의 물방울은 어디서 왔을까요?','공기 중 수증기','컵 안의 얼음','공기 중 수증기가 차가운 표면에서 열을 잃어 액체로 변해요.'],
  'collector-design':['Cup 받는컵|Flat 평평한판|Hole 구멍판|Slope 경사판|Switch 전원','같은 시간 동안 물방울을 컵으로 모으기 좋은 판은 무엇일까요?','경사판','평평한 판','판에서 응결한 물방울은 중력이 작용해 낮은 쪽으로 흘러요. 그 아래에 컵이 있어야 해요.'],
  'river-trail':['Can 물뿌리개|Channel 상류|Basin 하류|Tap 수도꼭지','완만한 하류에서 흐름이 느려지면 모래는 어떻게 될까요?','쌓여요','더 빨리 가요','물 흐름이 약해지면 모래를 운반하는 힘이 줄어들어 퇴적이 일어나요.'],
  'volcano-model':['Dial 조절부|Magma 분화구|Melt 붉은띠|Dust 재|Steam 기체|Wind 바람','산비탈을 따라 흘러내리는 붉은 띠는 무엇을 나타낼까요?','용암','화산재','지표로 흘러나온 마그마가 용암이에요. 작은 화산재와 기체는 공기 중에 퍼져요.'],
  'rock-samples':['Lens 돋보기|A 표본A|B 표본B|C 표본C|D 표본D','천천히 식은 암석에서 더 잘 보이는 것은 무엇일까요?','큰 결정','작은 결정','마그마가 천천히 식으면 결정이 자랄 시간이 길어요. 이 표본들은 밝기와 알갱이 크기를 함께 비교해요.'],
  'ground-alert':['Dial 조절부|Book 책|Cover 보호|Leave 대피|Shelter 실내','책상과 책이 다르게 움직일 수 있는 이유는 무엇일까요?','책이 원래 운동을 유지하려 해요','책의 무게가 사라져요','책상은 바닥을 따라 움직이지만 책에는 관성이 있어요. 마찰이 충분하지 않으면 미끄러져요.'],
  'fungi-cabinet':['Lens 돋보기|Cap 버섯|BreadMold 곰팡이|Damp 습한기록|Dry 건조한기록|Dial 시점','빵 표면의 솜털처럼 얽힌 부분은 무엇일까요?','균사','잎맥','곰팡이는 가느다란 균사가 얽혀 있어요. 버섯도 곰팡이와 같은 균류예요.'],
  'pond-slide':['Algae 표본가|Ciliate 표본나|Dial 초점|Turret 대물렌즈|Lamp 조명|Screen 관찰창','나선 모양의 초록색 띠가 보이는 생물은 어느 것일까요?','해캄','짚신벌레','해캄은 초록색 세포가 이어져 있어요. 짚신벌레는 섬모로 헤엄치는 한 개의 세포예요.'],
  'bacteria-cards':['Decay 낙엽|Wash 손씻기|Ferment 식품|Dial 시점','모든 세균이 해로울까요?','아니요','네','일부 세균은 병을 일으키지만 다른 세균은 낙엽을 분해하거나 식품을 만드는 데 도움을 줘요.'],
  'microbe-impacts':['Milk 세균|Yeast 효모|Plankton 원생생물|Dial 시점|Dough 반죽','효모가 반죽 속에 만드는 것은 무엇일까요?','기체','모래','효모가 만든 기체가 반죽 속에 갇혀 부풀어요. 바다의 작은 생물은 먹이사슬을 이어요.'],
  'science-exhibit':['Breakdown 분해|Bubbles 기체|Study 연구|Soap 비누|Loaf 빵|Tank 정화조|Dial 시점','물 정화에 활용되는 작은 생물의 특징은 무엇일까요?','오염 물질 분해','빛 반사','정화 시설은 작은 생물이 일부 오염 물질을 분해하는 작용을 이용해요.']
};

function nextTool(q,v,index,tools){
  const setup=v.waterSetup,poses=setup?.poses||{};
  if(q==='freezing-measurement')return !setup?.tared?'Tare':poses.Sample?.site!=='scale'?'Sample':'Switch';
  if(q==='collector-design'){
    if(!poses.Cup?.site)return 'Cup';
    const lid=['Flat','Hole','Slope'].find(k=>poses[k]?.site==='rack');
    return lid?(v.entries?.[lid]?lid:'Switch'):['Flat','Hole','Slope'][index];
  }
  if(q==='vapor-route')return !poses.Beaker?.site?'Beaker':!setup.drive&&!v.entries?.boil?'Switch':'Probe';
  if(q==='condensation-trail')return !poses.Cubes?.site?'Cubes':'Probe';
  if(q==='pond-slide')return v.apparatus?.slide&&!v.entries?.[v.apparatus.slide]?'Dial':tools[index]?.[0];
  if(q==='river-trail')return v.apparatus?.remaining===0&&Math.hypot((v.apparatus?.can?.[0]??0)-.91,(v.apparatus?.can?.[1]??0)-.431)<.096?'Tap':'Can';
  if(q==='volcano-model')return v.apparatus?.observed?tools[index+2]?.[0]:'Dial';
  if(q==='ground-alert')return !v.entries?.vibration?'Dial':index===1&&v.apparatus?.level?'Dial':tools[index+2]?.[0];
  if(q==='magnetic-latch')return v.entries?.wind?'Handle':v.magnetKit?.experiment?.windLevel?'FanSwitch':'Magnet';
  if(q==='metal-sort')return index<2?'Magnet':tools[index]?.[0];
  if(q==='fungi-cabinet'&&index===3)return 'Dial';
  if(q==='rock-samples'||q==='fungi-cabinet'){
    const sample=tools[index+1]?.[0];
    return sample==='Damp'||v.apparatus?.inspected?.includes(sample)?sample:'Lens';
  }
  if(q==='pole-inspection')return index===0?'Magnet':'Mark1';
  return tools[index]?.[0];
}

export function Mission({quest:q,value:v,rows,canvas,ready,embedded=false}){
  const [toolset,prompt,yes,no,why]=stations[q];
  const tools=toolset.split('|').map(pair=>pair.split(' '));
  const [picked,select]=useState(null),[show,setShow]=useState(!embedded);
  const [question,toggle]=useState(false),[answer,respond]=useState(null);
  const pending=rows.findIndex(row=>row.value==='관찰 전');
  const count=rows.filter(row=>row.value!=='관찰 전').length;
  const suggested=pending===-1?null:nextTool(q,v,pending,tools);
  const id=picked||suggested||tools[0][0];
  const send=(mode,object=id,on=show)=>canvas.current?.dispatchEvent(new CustomEvent('studio-view',{detail:{mode,id:object,show:on}}));
  useEffect(()=>{if(ready)send('track',id,show&&(picked||pending!==-1));},[ready,id,show,picked,pending]);
  useEffect(()=>{
    const reset=()=>{select(null);respond(null);toggle(false);setShow(!embedded);};
    const node=canvas.current;
    node?.addEventListener('studio-reset',reset);
    return ()=>node?.removeEventListener('studio-reset',reset);
  },[]);
  const reversed=q.length%2===0;
  return <section className="g4-mission" aria-label="탐구 길잡이">
    <div className="g4-progress"><span className="g4-count">{count} / {rows.length}</span>
      <div className="g4-current"><strong>{pending===-1?'관찰을 마쳤어요. 아래 기록을 비교해요.':'관찰 제안 · '+rows[pending].label}</strong>
        <div className="g4-dots">{rows.map(row=><span key={row.label} className={row.value==='관찰 전'?'':'g4-complete'}/>)}</div>
      </div>
      <button type="button" onClick={()=>toggle(!question)} aria-expanded={question}><CircleHelp/>생각해 보기<ChevronDown/></button>
    </div>
    {question&&<div className="g4-predict"><strong>{prompt}</strong>
      <div>{(reversed?[no,yes]:[yes,no]).map(label=><button type="button" key={label} aria-pressed={label===answer} onClick={()=>respond(label)}>{label}</button>)}</div>
      {answer&&<p role="status">{answer===yes?'맞아요. ':'다시 생각해 봐요. '}{why}</p>}</div>}
    <div className="g4-cameras">
      <button type="button" aria-pressed={show} onClick={()=>setShow(!show)}><Crosshair/>위치</button>
      <label><select aria-label="자세히 볼 도구" value={picked||''} onChange={e=>{select(e.target.value||null);setShow(true);send('home',e.target.value||suggested,true);}}>
        <option value="">추천 · {tools.find(t=>t[0]===suggested)?.[1]||'전체'}</option>
        {tools.map(([key,name])=><option key={key} value={key}>{name}</option>)}
      </select></label>
      <button type="button" onClick={()=>{select(id);send('detail')}}><ScanSearch/>가까이</button>
      <button type="button" onClick={()=>send('plan')}><Layers/>위에서</button>
      <button type="button" onClick={()=>{select(null);send('home',suggested)}}><RotateCcw/>전체</button>
    </div>
  </section>;
}

export function TemperatureTrace({samples}){
  const points=samples.map((v,i)=>(39+i*474/Math.max(60,samples.length-1))+','+(64-v*2.5)).join(' ');
  return <figure className="g4-plot">
    <figcaption>모형 온도 변화 · °C <small>가열·냉동 중 0.15초 간격으로 기록 · 최근 {samples.length}개</small></figcaption>
    <svg viewBox="0 0 524 89" role="img" aria-label="온도 변화 그래프">
      {[20,10,0,-6].map(t=><g key={t}><text x="4" y={68-t*2.5} fontSize="11">{t}</text>
        <path d={'M35 '+(64-t*2.5)+'h480'} stroke={t===0?'#62989a':'#d0dcdf'}/></g>)}
      <polyline points={points} fill="none" stroke="#097784" strokeWidth={2.6}/>
    </svg>
  </figure>
}
