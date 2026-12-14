import React from 'react';
import { clockLabel,latitudeName,seasonAt,solidScale,earth,sun } from '../physics/earthMotion.js';
import './g6-observation.css';

function useGesture(controls,setting){
  const gesture=React.useRef(null);
  function start(e){
    if(e.button!==0||gesture.current!=null||!controls.current?.startInput(setting))return false;
    gesture.current=e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    return true;
  }
  function finish(e,cancel){
    if(gesture.current!==e.pointerId)return;
    gesture.current=null;controls.current?.finishInput(cancel);
  }
  const end={
    onPointerUp:e=>{
      const box=e.currentTarget.getBoundingClientRect();
      finish(e,e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom);
    },
    onPointerCancel:e=>finish(e,true),onLostPointerCapture:e=>finish(e,true),
  };
  return {gesture,start,end};
}

export function Measurement({controls,setting,label,value,min,max,step=1,formatted,locked}){
  const {gesture,start,end}=useGesture(controls,setting);
  function change(e){
    const v=e.currentTarget.valueAsNumber;
    if(gesture.current!=null)controls.current?.preview(setting,v);
    else controls.current?.configure(setting,v);
  }
  return <label className="sky-instrument">
    <span>{label}</span><output>{formatted}</output>
    <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={formatted}
      aria-label={label} disabled={locked} onPointerDown={start} onChange={change} {...end}/>
  </label>;
}

function SkySight({controls,canvas,north}){
  const {gesture,start,end}=useGesture(controls,'aim');
  function locate(e){
    if(!north||gesture.current!==e.pointerId)return;
    const rect=e.currentTarget.getBoundingClientRect();
    controls.current?.preview('aim',[(e.clientX-rect.left-rect.width/2)/(.442*rect.width),
      (e.clientY-rect.top-rect.height/2)/(.442*rect.height)]);
  }
  return <figure>
    <strong>{north?'북쪽을 향한 관측창':'북위 37° · 머리 위 밤하늘'}</strong>
    <canvas width={1280} height={1280} role="img" aria-label={north?'북쪽 하늘에서 별을 짚어 고도 읽기':'북쪽을 위로 놓은 밤하늘 지도'} ref={canvas}
      {...(north&&{onPointerDown:e=>{if(start(e))locate(e);},onPointerMove:locate,...end})}/>
    <figcaption/>
    <small>{north?'지도를 짚으면 북두칠성·카시오페이아자리와 북극성 중 가장 가까운 별을 찾아요.':
      '중앙은 머리 위, 원 둘레는 지평선이에요. 노란 원은 대표 별, 민트색 십자 표시는 태양 반대 방향이에요.'}</small>
  </figure>;
}

export function SkyConsole({controls,q}){
  const [state,setState]=React.useState(null),canvas=React.useRef(null);
  const star=q==='star-path',orbit=q==='orbit',day=q==='day-night';
  React.useLayoutEffect(()=>{
    const live=controls.current;
    live?.connectSky(setState,canvas.current);
    return ()=>live?.connectSky(null,null);
  },[controls]);
  const go=(key,value)=>controls.current?.configure(key,value);
  const scale=orbit&&state?.mode==='scale';
  const view=orbit&&state?solidScale(state.value,state.mode,state.focus,state.zoom):null;
  return <section className={'sky-console'+(star?' north-sight':'')} aria-label="천문 관측 기구">
    {state&&<>
      <Measurement controls={controls} setting="value" value={state.value} locked={Boolean(state.off)}
        label={orbit?'춘분부터 공전 각도':star?'경과 시간':'태양시'}
        min={orbit||star||day?0:480} max={orbit?359.9:star?360:day?1439:960} step={orbit?.1:1}
        formatted={orbit?state.value.toFixed(1)+'°':clockLabel(state.value+(day?720:0))}/>
      {!star&&<Measurement controls={controls} setting="parameter" value={state.parameter}
        label={orbit?'관측 태양시':day?'마을의 위도':'막대 높이'} min={orbit?20:day?-65:10} max={orbit?24:day?65:40}
        formatted={orbit?clockLabel(state.parameter*60):day?latitudeName(state.parameter):state.parameter+' cm'}/>}
      {orbit&&<>
        {scale&&<div className="sky-switch">
          {['earth','sun'].map((id,i)=><button key={id} type="button" onClick={()=>go('focus',id)}
            aria-pressed={state.focus===id}>{i?'태양 중심':'지구 중심'}</button>)}
        </div>}
        {scale&&<Measurement controls={controls} setting="zoom" value={state.zoom} label="실제 비율 확대"
          min={0} max={100} formatted={view.zoom.toFixed(1)+'배'}/>}
        <small>{state.off?'지구의를 고리에 올려요.':
          '태양까지 '+Math.round(seasonAt(state.value).distance).toLocaleString('ko-KR')+' km · 지구 지름 '+Math.round(earth.radius*2).toLocaleString('ko-KR')+' km · 태양 지름 '+(sun.radius*2).toLocaleString('ko-KR')+' km'}</small>
        <small>{scale?'지름과 간격을 같은 비율로 줄였어요. 작은 원은 중심을 찾기 위한 표지예요.':'거리에 비해 천체를 크게 그렸어요. 실제 비율에서 거리를 비교해요.'}</small>
      </>}
    </>}
    {(star||orbit)&&<SkySight controls={controls} canvas={canvas} north={star}/>}
    <details>
      <summary>관측 기준과 자료</summary>
      {star||orbit?<p>별은 J2000 기준 좌표와 밝기를 사용했어요. 대기 굴절과 도시 불빛은 생략했어요.
        {' '}<a href="/art/solar/sky-catalogue.txt" target="_blank" rel="noreferrer">Olaf Frohn · d3-celestial 별 목록과 이용 조건</a></p>:null}
      {!star&&<p>태양과 지구 표면 지도는 <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noreferrer">Solar System Scope</a>의
        {' '}<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a> 자료를 구면에 맞춰 비춘 모형이에요.</p>}
      <p>{orbit?'지구와 달의 공통 중심이 그리는 타원을 사용해요. 실제 날짜와 천체력을 계산하는 달력과 차이가 있어요. 1 AU는 약 1억 5천만 km예요.':
        star?'별판의 시간은 시작 후 지난 시간이에요. 북극성 가까이에서 별의 이동이 얼마나 작은지 비교하세요.':
        '태양이 가장 높을 때를 12시로 정했어요. 시계로 보는 한국 표준시와 차이가 있어요.'}</p>
    </details>
  </section>;
}

export function SkyActions({controls,q,p={}}){
  const go=(k,v)=>controls.current?.configure(k,v);
  return <>
    {q==='orbit'&&['space','scale','bench'].map((v,i)=>
      <button key={v} type="button" aria-pressed={(p.mode??'space')===v} onClick={()=>go('mode',v)}>
        {['우주 궤도','실제 비율','실험대 모형'][i]}</button>)}
    {q==='star-path'&&<>
      <button type="button" aria-pressed={p.trails!==false} onClick={()=>go('trails')}>별 자취</button>
      <button type="button" onClick={()=>go('aim')}>북극성 조준</button>
    </>}
    {q==='day-night'&&<button type="button" aria-pressed={p.lamp!==false} onClick={()=>go('lamp')}>전등 전원</button>}
    {q!=='sun-path'&&<button type="button" aria-pressed={p.lines!==false} onClick={()=>go('lines')}>
      {q==='day-night'?'빛의 경로':'별자리선'}</button>}
    <button type="button" onClick={()=>go('evidence')}>현재 위치 관찰</button>
    <button type="button" onClick={()=>controls.current?.newTrial()}>기록을 두고 재배치</button>
  </>;
}
