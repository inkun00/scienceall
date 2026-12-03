import React, { useEffect, useRef, useState } from 'react';
import { PhysicsBench } from './PhysicsBench.jsx';
import { springScene, transferScene, clipScene } from './comparison-scenes.js';
import { createSpringScale } from '../physics/spring-scale.js';
import { TRANSFER_CUPS, transferWaterDepth, transferStoneCup, transferPourPose,
  advanceTransferPour, transferReadingComplete } from '../physics/water-transfer.js';

function recordSample(value, index, patch) {
  const selected = index == null ? value.selected ?? [] : [...new Set([...(value.selected ?? []), index])];
  return { ...value, ...patch, selected, ready: selected.length === 2 };
}

function SpringScale({ activity, value, change }) {
  const loads = value.loads ?? [];
  // For this calibrated spring, Hooke's law makes the extensions additive.
  const extension = loads.reduce((cm, i) => cm + activity.values[i], 0);
  const [reading, setReading] = useState(extension);
  const current = useRef(extension);
  const store = useRef();
  store.current = { value, change };
  const loadKey = loads.join(',');
  useEffect(() => {
    let closed = false;
    let frame;
    let simulation;
    const sample = loads.length === 1 ? loads[0] : null;
    const combined = loads.length === 2;
    function show(cm) {
      current.current = cm;
      setReading(cm);
    }
    function finish() {
      show(extension);
      const { value: saved, change: write } = store.current;
      if ((saved.loads ?? []).join(',') !== loadKey) return;
      if (combined && saved.combinedExtension !== extension) {
        write({ ...saved, combinedExtension: extension });
      } else if (sample !== null && !saved.selected?.includes(sample)) {
        write(recordSample(saved, sample, {}));
      }
    }
    if (current.current === extension || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finish();
      return;
    }
    createSpringScale(current.current, extension).then((model) => {
      if (closed) { model.free(); return; }
      simulation = model;
      let last = performance.now();
      let lag = 0;
      function advance(now) {
        lag += Math.min(80, now - last);
        last = now;
        let result;
        while (lag >= 1000 / 60) {
          result = model.step();
          lag -= 1000 / 60;
          if (result.steady) { finish(); return; }
        }
        if (result) show(result.extension);
        frame = requestAnimationFrame(advance);
      }
      frame = requestAnimationFrame(advance);
    }).catch(() => { if (!closed) finish(); });
    return () => { closed = true; cancelAnimationFrame(frame); simulation?.free(); };
  }, [loadKey, extension]);
  function place(next) {
    change({ ...value, loads: next });
  }
  return <>
    <div className="apparatus-reading"><span>용수철이 늘어난 길이</span><strong>{Math.max(0, Math.round(reading * 10) / 10)} cm</strong></div>
    <div className="spring-experiment">
      <PhysicsBench scene3d={springScene} sceneState={{reading}} label="용수철저울에 꾸러미 달기" hint="꾸러미를 고리에 걸어 보세요. 두 개를 함께 걸거나 각각 내려놓을 수 있어요." resetKey={loads.join(',')}
        items={activity.labels.map((label, i) => ({ id: String(i), label, color: i ? '#d6e1ec' : '#eddbc0', mass: i ? 2.5 : 1,
          w: i ? 58 : 72, h: 40, x: loads.includes(i) ? 110 + (loads.length === 2 ? (i === 0 ? -35 : 35) : 0) : 265 + 83 * i,
          y: loads.includes(i) ? 72 + reading * 8 : 145, seated: loads.includes(i) }))}
        zones={[{ id: 'hook', label: '저울 고리', x: 110, y: 116, w: 145, h: 135 }, { id: 'tray', label: '꾸러미 받침', x: 304, y: 150, w: 170, h: 75 }]}
        onDrop={(id, zone) => { const i = Number(id); place(zone === 'hook' ? [...new Set([...loads, i])] : loads.filter((item) => item !== i)); }} />
    </div>
  </>;
}

function WaterTransfer({ activity, value, change }) {
  const total=activity.values[0];
  const oldNarrow=Math.min(total,Math.max(0,Number(value.narrow)||0));
  const water=value.transferWater ?? {wide:total-oldNarrow,narrow:oldNarrow,spilled:0};
  const stone=value.stone??null;
  const visits=value.transferStoneVisits??[];
  const comparison=value.transferComparison ?? null;
  const [tilted,setTilted]=useState(null);
  const [placement,setPlacement]=useState(0);
  const [note,setNote]=useState('');
  const hands=useRef(null);
  const positions=useRef({});
  const latest=useRef(null);
  latest.current={value,change,water};
  const round=n=>Number(n.toFixed(1));

  function record(nextWater, nextStone, nextVisits) {
    const {value:saved,change:write}=latest.current;
    const compared=saved.transferComparison ??
      (transferReadingComplete(nextWater,total)?{before:total,after:round(nextWater.narrow)}:null);
    const next={...saved,transferWater:nextWater,stone:nextStone,transferStoneVisits:nextVisits,
      transferComparison:compared,ready:Boolean(saved.ready || (compared && nextVisits.length===2))};
    latest.current={...latest.current,value:next,water:nextWater};
    write(next);
  }
  function save(grip) {
    if(grip.water===grip.saved)return;
    const saved=latest.current.value;
    const oldSpill=grip.saved.spilled;
    grip.saved=grip.water;
    record(grip.water,saved.stone??null,saved.transferStoneVisits??[]);
    if(oldSpill<1e-8 && grip.water.spilled>=1e-8)setNote('물이 그릇 밖으로 흘렀어요. 받침대로 흘린 양도 따로 표시해요.');
    else if(transferReadingComplete(grip.water,total))setNote('물을 하나도 흘리지 않아 두 그릇 사이에서 옮긴 양이 같아요.');
  }
  function stop(){
    const grip=hands.current;
    if(!grip)return;
    hands.current=null;
    cancelAnimationFrame(grip.frame);
    save(grip);
    setTilted(null);
  }
  useEffect(()=>()=>{
    if(hands.current)cancelAnimationFrame(hands.current.frame);
    hands.current=null;
  },[]);

  function grab(id){
    if(id==='stone')return;
    if(latest.current.value.stone===id)setNote('돌을 꺼낸 뒤 물을 따라 보세요. 돌과 물은 따로 비교해요.');
    const now=performance.now(), initial=latest.current.water;
    const grip={id,water:initial,saved:initial,pose:null,last:now,nextSave:now,frame:0};
    hands.current=grip;
    function advance(now){
      if(hands.current!==grip)return;
      const dt=Math.min(.12,Math.max(0,(now-grip.last)/1000));
      grip.last=now;
      grip.water=advanceTransferPour(grip.water,grip.pose,dt);
      if(now>=grip.nextSave){save(grip);grip.nextSave=now+65;}
      grip.frame=requestAnimationFrame(advance);
    }
    grip.frame=requestAnimationFrame(advance);
  }
  function move(id,point){
    const grip=hands.current;
    if(!grip || id!==grip.id)return;
    grip.pose=transferPourPose(id,point,positions.current[id==='wide'?'narrow':'wide'],latest.current.value.stone);
    setTilted(grip.pose);
  }
  function drop(id,zone,point){
    stop();
    if(id==='stone'){
      const saved=latest.current.value;
      const destination=point?transferStoneCup(point,positions.current):null;
      const observed=saved.transferStoneVisits??[];
      const nextVisits=destination?[...new Set([...observed,destination])]:observed;
      record(latest.current.water,destination,nextVisits);
      setNote(destination?'돌은 그릇을 바꿔도 모양과 부피가 그대로예요. 물이 있으면 돌이 밀어낸 만큼 수면이 높아져요.'
        :'돌을 받침대로 돌려놓았어요. 그릇에 넣으려면 입구 안쪽에서 놓으세요.');
    }
    setPlacement(n=>n+1);
  }
  const items=TRANSFER_CUPS.map(cup=>({
    id:cup.id,label:cup.label+', 물 '+round(water[cup.id])+' 밀리리터',x:cup.x,y:cup.y,w:cup.w,h:cup.h,
    collisionFilter:{category:2,mask:3},fill:transferWaterDepth(water[cup.id],cup,stone===cup.id)/cup.heightCm,
    volume:water[cup.id],seated:true,
  }));
  const stoneCup=TRANSFER_CUPS.find(cup=>cup.id===stone);
  items.push({id:'stone',label:'돌',x:stoneCup?.x??200,y:stoneCup?174:154,w:28,h:19,seated:true,
    collisionFilter:{category:4,mask:1}});

  return <div className="transfer-bench" onPointerUpCapture={stop} onPointerCancelCapture={stop}
    onKeyDownCapture={event=>{if(['Enter',' ','Escape'].includes(event.key)&&!event.repeat)stop();}}>
    <PhysicsBench scene3d={transferScene} sceneState={{tilted,stone,water}} label="돌과 물을 옮기는 실험대"
      hint="물 든 그릇을 높게 들어 다른 그릇 입구 가까이 옮겨 기울여요. 물줄기가 입구 안에 오는 위치를 찾으세요. 돌은 두 그릇에 따로 넣어 보세요."
      resetKey={placement} items={items}
      zones={TRANSFER_CUPS.map(cup=>({id:cup.id,label:cup.label+' 입구',anchor:cup.id,x:0,y:-cup.height/2-30,w:cup.radius*2,h:60}))}
      onBodyPosition={(id,point)=>{positions.current[id]=point;}}
      onGrab={grab} onMove={move} onCancel={stop} onDrop={drop} />
    <dl className="comparison-log transfer-readings" aria-label="그릇별 물과 높이">
      {TRANSFER_CUPS.map(cup=><div key={cup.id}><dt>{cup.label}</dt>
        <dd>{round(water[cup.id])} mL · 물 높이 {round(transferWaterDepth(water[cup.id],cup,stone===cup.id))} cm</dd></div>)}
      <div><dt>흘린 물</dt><dd>{water.spilled>=1e-6 && water.spilled<.05 ? '0.1 mL 미만' : `${round(water.spilled)} mL`}</dd></div>
      <div><dt>두 그릇과 받침대의 물 합계</dt><dd>{round(water.wide+water.narrow+water.spilled)} mL</dd></div>
    </dl>
    {note&&<p role="status">{note}</p>}
    <ul className="comparison-log" aria-label="모양과 물의 양 관찰 기록">
      <li>돌 옮기기 <strong>{visits.length}/2 그릇</strong></li>
      <li>흘리지 않고 물 옮기기 <strong>{comparison?`${comparison.before} → ${comparison.after} mL`:'관찰 전'}</strong></li>
      {comparison&&<li>같은 양의 물 높이 <strong>{round(transferWaterDepth(comparison.before,TRANSFER_CUPS[0],false))} → {round(transferWaterDepth(comparison.after,TRANSFER_CUPS[1],false))} cm</strong></li>}
    </ul>
    <p>같은 양이라도 좁은 그릇의 수면이 더 높아요. 돌을 넣어 수면이 올라가도 물의 양은 그대로예요.</p>
  </div>;
}

function ClipProbe({ activity, value, change }) {
  const position = value.clipPosition ?? null;
  const [preview, setPreview] = useState(null);
  const percentAt = (x) => Math.round(Math.min(100, Math.max(0, (x - 50) / 3)));
  const readings = value.clipReadings ?? (position === null ? [] : [percentAt(position)]);
  const clipCount = (x) => Math.round(activity.values[1] + (activity.values[0] - activity.values[1]) * (Math.min(1, Math.abs(x - 200) / 122)) ** 2);
  const percent = preview ?? (position === null ? null : percentAt(position));
  const measuredCount = percent === null ? null : clipCount(50 + 3 * percent);
  function probe(x) {
    const placement = percentAt(x);
    const clipPosition = 50 + 3 * placement;
    const count = clipCount(clipPosition);
    change(recordSample(value, count === activity.values[0] ? 0 : count === activity.values[1] ? 1 : null, {
      clipPosition, clipReadings: readings.includes(placement) ? readings : [...readings, placement],
    }));
  }
  return <>
    <div className="apparatus-reading"><span>막대자석에 붙은 클립 · 실험 모형</span><strong>{measuredCount === null ? '—' : `${measuredCount}개`}</strong></div>
    <div className="clip-experiment"><PhysicsBench scene3d={clipScene} sceneState={{count:measuredCount ?? activity.values[0]}} label="클립을 막대자석에 대어 보기" resetKey={position} hint="자석을 따라 클립을 옮겨 보세요. 놓은 위치와 붙은 개수가 기록돼요."
      items={[{ id: 'clips', label: '철 클립', x: position ?? 200, y: position === null ? 45 : 126, w: 55, h: 36 }]}
      zones={[{ id: 'bar', label: '막대자석', hideLabel: true, x: 200, y: 130, w: 300, h: 63 }]}
      onMove={(_, point, zone) => setPreview(zone ? percentAt(point.x) : null)}
      onCancel={() => setPreview(null)}
      onDrop={(_, zone, point) => { setPreview(null); if (zone) probe(point.x); }} /></div>
    {readings.length > 0 && <div>
      <h4>측정 위치 · S극 0%에서 N극 100%까지</h4>
      <ul className="comparison-log" aria-label="클립 위치별 기록">{readings.map((p) =>
        <li key={p}>{p}% · <strong>{clipCount(50 + 3 * p)}개</strong></li>)}</ul>
    </div>}
  </>;
}

export function EquipmentComparison(props) {
  const { activity, value, toolIds } = props;
  const Model = { spring: SpringScale, transfer: WaterTransfer, clips: ClipProbe }[activity.apparatus];
  const combined = value.combinedExtension;
  if (activity.apparatus === 'transfer') return <WaterTransfer {...props} />;
  return <><Model {...props} /><ul className="comparison-log" aria-label="비교 관찰 기록" aria-live="polite">
    {activity.labels.map((label, index) => <li key={label}>{label} <strong>{value.selected?.includes(index) ? `${activity.values[index]} ${activity.unit}` : '관찰 전'}</strong></li>)}
    {activity.apparatus === 'spring' && <li>두 꾸러미 함께 <strong>{combined == null ? '관찰 전' : `${combined} ${activity.unit}`}</strong></li>}
  </ul>
    {value.ready && toolIds.includes('balance') && <p className="instrument-reading">두 값의 차이 {Math.abs(activity.values[0] - activity.values[1])} {activity.unit}</p>}
  </>;
}
