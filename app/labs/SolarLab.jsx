import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Orbit,MoveHorizontal,RotateCcw,Telescope,Check,ArrowLeftRight} from 'lucide-react';
import {AU,bodies,position,diameter,lightSpeed,signalPath,innerOrbit,orbitNote,comparePair,comparisonNote} from '../physics/solarSystem.js';
import {record} from '../physics/g4Term2AUnit3d.js';
import './observatory.css';

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const fmt=km=>Math.round(km).toLocaleString('ko-KR')+' km';
const units=km=>km>=AU*.1?(km/AU).toFixed(2)+' AU':fmt(km);
const face=(i,days)=>{
  const [x,,z]=position(bodies[i],days);
  return i?Math.atan2(-x,-z)+.72:0;
};
const initial=i=>({mode:'flight',target:i,other:i===5?3:5,yaw:face(i,0),pitch:.23,level:0,days:0,source:i===0?3:0,progress:0,measure:false});
const names=bodies.map(b=><option key={b.id} value={b.index}>{b.name}</option>);

function Space({value,change,main,start,history}){
  const [view,set]=useState(()=>history.current||initial(start));
  useLayoutEffect(()=>{history.current=view;},[view,history]);
  const {mode,target,other,level,days}=view, size=mode==='size',map=mode==='map';
  const [display,displayAs]=useState(null), [error,fail]=useState(''),[trial,retry]=useState(0);
  const frameReady=display?.target===target&&display?.other===other&&display?.mode===mode;
  const [play,run]=useState(false),[sending,emit]=useState(false);
  const signal=map&&view.measure;
  const source=bodies[view.source],light=signalPath(source,bodies[target],days,view.progress);
  useEffect(()=>{
    if(!sending||!signal)return;
    let prev=performance.now(),frame=0,part=view.progress;
    function advance(now){
      if(!document.hidden)part=Math.min(1,part+Math.min(80,now-prev)*.24/light.travel);
      prev=now;
      set(v=>({...v,progress:part}));
      if(part<1)frame=requestAnimationFrame(advance);else emit(false);
    }
    frame=requestAnimationFrame(advance);
    return ()=>cancelAnimationFrame(frame);
  },[sending,signal,light.travel]);
  function measure(active){
    run(false);emit(false);
    patch({measure:active,outside:null,progress:0,source:view.source===target?(target===0?3:0):view.source,...(active&&view.source>4?{level:1}:{})});
  }
  const api=useRef(null),canvas=useRef(null),tags=useRef([]),touches=useRef(new Map());
  const b=bodies[target],peer=bodies[other];
  const {entries}=main?record('planet-map',value):{entries:{}};
  const measured=entries[b.id]===orbitNote(b)||!!(value?.ready&&entries[b.id]),paired=comparePair(b,peer);
  const count=bodies.slice(1).filter(o=>entries[o.id]===orbitNote(o)||(value?.ready&&entries[o.id])).length;
  useEffect(()=>{
    let active=true;
    const node=canvas.current;
    const lost=e=>{e.preventDefault();fail('우주 화면 연결이 끊겼어요.');};
    node.addEventListener('webglcontextlost',lost);
    import('./solarView.js').then(({mountSpace})=>{
      if(!active)return;
      api.current=mountSpace(node,tags.current,next=>{
        if(!next)fail('표면 지도를 불러오지 못했어요.');
        else displayAs(prev=>prev?.span===next.span&&prev?.width===next.width&&prev?.target===next.target&&prev?.other===next.other&&prev?.mode===next.mode?prev:next);
      });
      api.current.update(latest.current);
    }).catch(()=>{if(active)fail('우주 화면을 열지 못했어요.');});
    return ()=>{active=false;node.removeEventListener('webglcontextlost',lost);api.current?.dispose();api.current=null;};
  },[trial]);
  const latest=useRef(view);
  useLayoutEffect(()=>{latest.current=view;api.current?.update(view);},[view]);
  useEffect(()=>{
    if(!play)return;
    const id=setInterval(()=>{
      if(!document.hidden&&canvas.current?.clientWidth)set(v=>({...v,days:v.days+1}));
    },100);
    return ()=>clearInterval(id);
  },[play]);
  function patch(delta){set(v=>({...v,...delta}));}
  function select(i){
    emit(false);
    patch({target:i,outside:null,other:i===other?target:other,source:i===view.source?target:view.source,progress:0,
      ...(map&&i>4?{level:1}:{}),...(!map&&!size?{yaw:face(i,days),pitch:.23,level:0}:{})});
  }
  function innerMap(){
    const next=innerOrbit(view);
    if(next.target!==target||next.source!==view.source){
      emit(false);
      if(signal)next.outside={source:view.source,target,other,progress:view.progress};
    }
    patch(next);
  }
  function fullMap(){
    if(signal&&view.outside){
      emit(false);
      patch({...view.outside,level:1,outside:null});
    }else patch({level:1});
  }
  function modeTo(next){
    run(false);emit(false);
    patch({outside:null,source:view.source===target?(target===0?3:0):view.source,measure:false,progress:0,mode:next,level:next==='map'?1:0,yaw:next==='flight'?face(target,days):0,pitch:next==='map'?1.56:next==='size'?0:.23});
  }
  function zoom(by){
    emit(false);run(false);
    set(v=>v.mode==='size'?v:{...v,measure:false,mode:'flight',level:clamp((v.mode==='map'?1:v.level)+by,0,1)});
  }
  useEffect(()=>{
    const surface=canvas.current;
    const wheel=e=>{
      if(latest.current.mode==='size'||e.ctrlKey)return;
      e.preventDefault();zoom(clamp(e.deltaY*.00035,-.06,.06));
    };
    surface.addEventListener('wheel',wheel,{passive:false});
    return ()=>surface.removeEventListener('wheel',wheel);
  },[trial]);
  function rotate(dx,dy){
    set(v=>({...v,yaw:v.yaw-dx*.012,pitch:clamp(v.pitch+dy*.01,-1.56,1.56)}));
  }
  function drag(e){
    const pts=touches.current, old=pts.get(e.pointerId);
    if(!old)return;
    const x=e.clientX,y=e.clientY;
    pts.set(e.pointerId,{x,y});
    const two=[...pts.values()].find(p=>p!==pts.get(e.pointerId));
    if(!two)rotate(x-old.x,y-old.y);
    else zoom(Math.log(Math.max(1,Math.hypot(old.x-two.x,old.y-two.y))/Math.max(1,Math.hypot(x-two.x,y-two.y)))/12);
  }
  function key(e){
    const keys={ArrowRight:[20,0],ArrowLeft:[-20,0],ArrowUp:[0,-16],ArrowDown:[0,16]};
    if(keys[e.key])rotate(...keys[e.key]);
    else if(['+','=','-'].includes(e.key))zoom(e.key==='-'?.04:-.04);
    else if(e.key.toLowerCase()==='r')modeTo(mode);
    else return;
    e.preventDefault();
  }
  function save(){
    if(!main||!frameReady||error||(size?!paired:!target))return;
    const id=size?'Compare':b.id, text=size?comparisonNote:orbitNote(b);
    change(current=>({...current,observer:{target,other,days,mode,level,yaw:view.yaw,pitch:view.pitch},...record('planet-map',{entries:{...current?.entries,[id]:text}})}));
  }
  const range=Math.hypot(...position(b,days));
  const time=Math.round(range/lightSpeed);
  const scale=display?display.span*76/display.width:0;
  return <section className="cosmos" aria-label="태양계 우주 탐사">
    <div className="cosmos-tabs">
      {[['flight','근접 비행',Telescope],['map','궤도 지도',Orbit],['size','지름 비교',MoveHorizontal]].map(([id,label,Symbol])=>
        <button key={id} type="button" aria-pressed={mode===id} onClick={()=>modeTo(id)}><Symbol size={16}/>{label}</button>)}
      <button className="space-reset" type="button" aria-label="우주 시점 초기화" onClick={()=>{set(initial(start));run(false);emit(false);}}><RotateCcw size={16}/></button>
    </div>
    <div className="cosmos-sky">
      <canvas key={trial} ref={canvas} tabIndex={0} aria-label="우주 공간. 끌거나 방향키로 돌리고, 휠이나 두 손가락 또는 더하기와 빼기 키로 거리를 바꿔요."
        onKeyDown={key} onPointerDown={e=>{
          if(e.button!==0)return;
          e.currentTarget.setPointerCapture(e.pointerId);
          touches.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
        }} onPointerMove={drag} onLostPointerCapture={e=>touches.current.delete(e.pointerId)} />
      {bodies.map(o=><button key={o.id} type="button" hidden ref={el=>{tags.current[o.index]=el;}}
        className="body-tag" aria-pressed={target===o.index} aria-label={o.name+' 위치 선택'} onClick={()=>select(o.index)}>{o.name}</button>)}
      <div className="space-legend">{size?'같은 배율 · 간격 임의':signal?'두 천체를 고정한 모형 · 노란 점은 빛의 위치':map?'같은 축척 · 점은 위치 표식':level>.5?'같은 축척 · 점은 위치 표식':'같은 축척 · 끌어서 회전'}</div>
      {size&&frameReady&&[b,peer].map((o,i)=>o.radius*2/display.span*display.width<12&&
        <button type="button" key={o.id} className="tiny-world" style={{left:(50+display.pairX[i]*100)+'%'}}
          aria-label={o.name+' 확대 관찰'} onClick={()=>{select(o.index);patch({mode:'flight',level:0,yaw:face(o.index,days),pitch:.23});}}>
          <span>{o.name} 확대</span>
        </button>)}
      <div className="space-scale">{scale>0&&units(scale)}</div>
      {(!display||error)&&<div className="space-wait" role="status">{error||'우주선을 준비하고 있어요…'}
        {error&&<button type="button" onClick={()=>{fail('');displayAs(null);retry(n=>n+1);}}>다시 열기</button>}</div>}
    </div>
    <nav aria-label="탐사할 천체">{bodies.map(o=><button type="button" key={o.id}
      aria-pressed={target===o.index} onClick={()=>select(o.index)}>
      {o.name}{(entries[o.id]===orbitNote(o)||!!(value?.ready&&entries[o.id]))&&<Check aria-label="기록됨" size={13}/>}</button>)}</nav>
    {size?<div className="space-pair">
      <label>왼쪽 <select value={target} onChange={e=>select(+e.target.value)}>{names}</select><b>{diameter(b)}</b></label>
      <button type="button" aria-label="비교 위치 바꾸기" onClick={()=>select(other)}><ArrowLeftRight size={16}/></button>
      <label>오른쪽 <select value={other} onChange={e=>{const i=+e.target.value;patch({other:i,target:i===target?other:target});}}>{names}</select><b>{diameter(peer)}</b></label>
      <strong>{b.radius>peer.radius?b.name:peer.name} 지름 ≈ {b.radius>peer.radius?peer.name:b.name}의 {Math.max(b.radius/peer.radius,peer.radius/b.radius).toFixed(2)}배</strong>
    </div>:<>
      <div className="space-control">{map?<><button type="button" aria-pressed={!level} onClick={innerMap}>안쪽 궤도</button>
        <button type="button" aria-pressed={!!level} onClick={fullMap}>전체 궤도</button>
        <button type="button" onClick={()=>modeTo('flight')}>{b.name} 접근</button>
        <button type="button" aria-pressed={play} onClick={()=>{if(signal)measure(false);run(!play);}}>{play?'정지':'공전'} · 1초에 10일</button>
        <button type="button" aria-pressed={signal} onClick={()=>measure(!signal)}>빛으로 거리 재기</button></>:
        <label>가까이 <input type="range" aria-label="우주 비행 거리" min={0} max={1} step={.001} value={level} onChange={e=>patch({level:+e.target.value})}/> 멀리</label>}
      </div>
      {signal&&<div className="space-signal">
        <label>출발 <select value={view.source} aria-label="빛의 출발 천체" onChange={e=>{
          const i=+e.target.value;emit(false);
          if(i===target)select(view.source);
          else patch({source:i,outside:null,progress:0,...(i>4?{level:1}:{})});
        }}>{names}</select></label>
        <button type="button" aria-label="빛의 방향 바꾸기" onClick={()=>select(view.source)}><ArrowLeftRight size={15}/></button>
        <label>도착 <select value={target} aria-label="빛의 도착 천체" onChange={e=>select(+e.target.value)}>{names}</select></label>
        <button type="button" onClick={()=>{if(view.progress>=1)patch({progress:0});emit(!sending);}}>{sending?'빛 멈추기':'빛 보내기'}</button>
        <input type="range" min="0" max="1" step=".001" aria-label="빛의 이동 비율" value={view.progress}
          onChange={e=>{emit(false);patch({progress:+e.target.value});}}/>
        <output>{source.name} → {b.name} · {fmt(light.length)} · 빛의 이동 {Math.round(light.elapsed)} / {Math.round(light.travel)}초</output>
        {view.outside&&<small role="status">먼 천체는 화면 밖에 있어 안쪽 천체로 바꿨어요. ‘전체 궤도’를 누르면 {bodies[view.outside.source].name} → {bodies[view.outside.target].name}의 멈춘 지점으로 돌아가요.</small>}
        <small>1초에 4분 · 공전을 멈춘 두 중심 사이의 직선거리예요.</small>
      </div>}
      <div className="space-data"><b>{b.name} · 지름 {diameter(b)}</b>
        {target!==0&&<><span>태양에서 {b.au.toFixed(3)} AU · 궤도 긴반지름</span>
        <span>모형 {days}일째 · 태양까지 {fmt(range)} · 빛으로 {Math.floor(time/60)}분 {time%60}초</span></>}</div>
      <div className="orbit-ruler" aria-label="태양부터 해왕성까지 같은 간격 단위를 쓴 거리 눈금">
        {bodies.map(o=><i key={o.id} className={o===b?'selected':''} style={{left:100*o.au/bodies[8].au+'%'}}/>)}
      </div>
      <div className="orbit-labels"><span>태양</span><span>10 AU</span><span>20 AU</span><span>해왕성</span></div>
    </>}
    {main&&<footer>
      <span>궤도 {count}/8 · 지름 {entries.Compare?'기록함':'0/1'}</span>
      {size&&!paired?<button type="button" onClick={()=>patch({target:3,other:5})}>지구와 목성 나란히</button>:
        <button type="button" disabled={!frameReady||!!error||(size?!!entries.Compare:!target||measured)} onClick={save}>
          {size?entries.Compare?'지름 비교 기록함':'지구·목성 지름 기록':target?b.name+(measured?' 기록함':' 거리 기록'):'행성을 골라요'}
        </button>}
      {!size&&!entries.Compare&&<button type="button" onClick={()=>{modeTo('size');patch({target:3,other:5});}}>지구·목성 비교</button>}
    </footer>}
    <details><summary>우주 탐사 안내 · 모형과 자료</summary>
      {main&&<p>원하는 순서로 여덟 행성의 거리를 기록하고 지구와 목성의 지름을 비교해요. 실험대 모형의 칸은 순서만 나타내요.</p>}
      <p>1 AU는 지구와 태양 사이의 대표 거리로 약 1억 5천만 km예요. 궤도 긴반지름은 타원에서 긴 지름의 절반이에요. 아래 눈금은 이 값의 비교예요. 실제 태양까지 거리는 공전하면서 달라져요.</p>
      <p>근접 비행은 카메라의 관찰 범위를 바꿔요. 멀어지면 행성이 한 픽셀보다 작아져요. 위에서 본 궤도 지도를 돌리면 원근에 따라 간격이 짧아 보여요. 지름은 고리를 뺀 평균값이에요.</p>
      <p>J2000 시점에서 출발하는 고정 타원 모형으로 오늘의 위치와 달라요. 위성·상호 중력·자전은 생략했고 무늬, 조명, 고리 방향은 관찰용이에요.</p>
      <a href="https://ssd.jpl.nasa.gov/planets/phys_par.html">NASA JPL 크기</a> · <a href="https://ssd.jpl.nasa.gov/planets/approx_pos.html">궤도</a> · 표면 지도 <a href="https://www.solarsystemscope.com/textures/">Solar System Scope</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>)
    </details>
  </section>;
}

export function SolarLab({id,value,change,children}){
  const main=id.endsWith('/planet-map');
  const saved=value?.observer;
  const canResume=main&&bodies[saved?.target]&&bodies[saved?.other]&&saved.target!==saved.other&&
    ['size','map','flight'].includes(saved.mode)&&[saved.days,saved.level,saved.yaw,saved.pitch].every(Number.isFinite);
  const history=useRef(canResume?{...initial(saved.target),...saved}:null);
  function compare(){
    history.current={...initial(3),mode:'size',days:history.current?.days??0,yaw:0,pitch:0};
    show(true);
  }
  const [open,show]=useState(main);
  // Slot numbers describe the sorting tray, not a distance measurement.
  // Older complete missions keep their original evidence.
  const tray=main?{
    onCompare:compare,
    value:{...value,entries:{...(value?.tray??Object.fromEntries(
      bodies.slice(1).filter(o=>value?.entries?.[o.id]===o.index+'번').map(o=>[o.id,o.index+'번']))),
      Compare:value?.entries?.Compare},sky:value?.trayControls},
    change:update=>change(current=>{
      const next=typeof update==='function'?update(current):update;
      return {...current,tray:next.entries,trayControls:next.sky};
    }),
  }:null;
  return <>
    <button type="button" className="space-switch" onClick={()=>show(!open)}>
      <Orbit size={17}/>{open?main?'행성 모형 실험대 열기':'실험대로 돌아가기':'우주에서 크기·거리 탐사'}
    </button>
    {open&&<Space history={history} value={value} change={change} main={main} start={id.endsWith('/polaris-route')?2:3}/>}
    {main?(open?null:React.cloneElement(children,tray)):<div hidden={open}>{children}</div>}
  </>;
}
