import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Focus,Maximize,Microscope as Lens,Minus,Plus,RotateCcw,X} from 'lucide-react';
import {opticalField,objectives,samples,shiftStage,featureInField} from '../physics/microscope.js';
import {createFieldPainter} from './g4Optics.js';
import './observatory.css';

function Eyepiece({field,update}){
  const canvas=useRef(null),points=useRef(new Map()),pinch=useRef(0);
  const latest=useRef(field),render=useRef(null);
  const {id,objective,focus,width,light,x,y,sharp,clarity,visible}=field;
  function turn(direction){
    const index=objectives.indexOf(latest.current.objective)+direction;
    if(objectives[index])update({objective:objectives[index]});
  }
  useLayoutEffect(()=>{latest.current=field;render.current?.();},[field]);
  useLayoutEffect(()=>{
    const el=canvas.current,paint=createFieldPainter(),ctx=el.getContext('2d');
    let frame,timer;
    function schedule(){
      if(!frame)frame=requestAnimationFrame(draw);
    }
    function draw(){
      frame=null;
      clearTimeout(timer);
      const size=Math.round(el.getBoundingClientRect().width*(devicePixelRatio||1));
      if(!size)return;
      if(el.width!==size)el.width=el.height=size;
      const v=latest.current;
      paint(ctx,size,size,v,performance.now()/1000);
      if(v.id==='Ciliate'&&v.light>.08)timer=setTimeout(schedule,52);
    }
    function wheel(e){
      if(e.ctrlKey||!e.deltaY)return;
      e.preventDefault();
      turn(e.deltaY<0?1:-1);
    }
    const observer=new ResizeObserver(schedule);
    observer.observe(el);render.current=schedule;
    el.addEventListener('wheel',wheel,{passive:false});
    window.addEventListener('resize',schedule);schedule();
    return ()=>{
      render.current=null;observer.disconnect();cancelAnimationFrame(frame);clearTimeout(timer);
      el.removeEventListener('wheel',wheel);window.removeEventListener('resize',schedule);
    };
  },[]);
  function shift(dx,dy){
    const {x,y}=shiftStage(latest.current,dx,dy,canvas.current.clientWidth);
    update({x,y});
  }
  function move(e){
    const p=points.current,last=p.get(e.pointerId);
    if(!last)return;
    const here=[e.clientX,e.clientY];
    p.set(e.pointerId,here);
    if(p.size===1)shift(here[0]-last[0],here[1]-last[1]);
    else{
      const [a,b]=[...p.values()];
      const d=Math.hypot(a[0]-b[0],a[1]-b[1]);
      if(!pinch.current)pinch.current=d;
      if(Math.abs(d-pinch.current)>35){turn(d>pinch.current?1:-1);pinch.current=d;}
    }
  }
  const arrows={ArrowRight:[14,0],ArrowLeft:[-14,0],ArrowDown:[0,14],ArrowUp:[0,-14]};
  function key(e){
    if(arrows[e.key])shift(...arrows[e.key]);
    else if(['+','=','-'].includes(e.key))turn(e.key==='-'?-1:1);
    else if(e.key==='Home')update({x:0,y:0});
    else return;
    e.preventDefault();
  }
  const unit=width/9;
  return <div className="scope-view">
    <div className="scope-circle">
      <canvas ref={canvas} tabIndex={0} aria-label="현미경 시야. 끌기와 방향키로 재물대 이동, 휠과 핀치 또는 더하기와 빼기 키로 대물렌즈 전환"
        data-field-um={width}
        style={{filter:id&&!sharp?'blur('+((1-clarity)*6).toFixed(2)+'px)':'none'}}
        onKeyDown={key} onPointerDown={e=>{
          if(e.button!==0)return;
          e.currentTarget.setPointerCapture(e.pointerId);
          points.current.set(e.pointerId,[e.clientX,e.clientY]);
        }} onPointerMove={move} onLostPointerCapture={e=>{points.current.delete(e.pointerId);pinch.current=0;}} />
      <span className="scope-bar">{unit} µm</span>
      {!id&&<span className="scope-empty">실험대에 표본을 올려요</span>}
    </div>
    <div className="scope-settings">
      <b>접안 10× · 대물 {objective}× = {objective*10}배</b>
      <div className="scope-lenses">{objectives.map(o=><button type="button" key={o} aria-label={'대물렌즈 '+o+'배'}
        aria-pressed={objective===o} onClick={()=>update({objective:o})}>{10*o}×</button>)}</div>
      <label>조동 <input type="range" aria-label="조동 초점" min="0" max="1000" step="1" value={Math.round(focus*1000)}
        onChange={e=>update({focus:+e.target.value/1000})}/></label>
      <div className="scope-fine">미동
        <button type="button" aria-label="미동 초점 낮추기" onClick={()=>update({focus:focus-.001})}><Minus size={14}/></button>
        <output>{(focus*100).toFixed(1)}</output>
        <button type="button" aria-label="미동 초점 높이기" onClick={()=>update({focus:focus+.001})}><Plus size={14}/></button>
      </div>
      <label>조명 <input type="range" aria-label="현미경 조명" min="0" max="100" value={Math.round(light*100)}
        onChange={e=>update({light:+e.target.value/100})}/></label>
      <button type="button" onClick={()=>update({x:0,y:0})}><Focus size={15}/>재물대 중앙</button>
      <button type="button" onClick={()=>update({x:0,y:0,objective:4,focus:0,light:.84})}><RotateCcw size={15}/>광학 초기화</button>
      <div>시야 지름 {width.toLocaleString()} µm · 재물대 {Math.round(x)}, {Math.round(y)} µm</div>
      <strong role="status">{!id?'빈 재물대':samples[id].name+' · '+(light<=.08?'조명을 올려요':!visible?'특징이 보이도록 재물대를 옮겨요':sharp?'선명해요 · '+featureInField(id,objective):'선명도 '+Math.round(100*clarity)+'%')}</strong>
    </div>
  </div>;
}

export function Microscope({controls,opener}){
  const [field,set]=useState(()=>opticalField(null)),[full,expand]=useState(false);
  const dialog=useRef(null);
  useEffect(()=>{
    const scene=controls.current;
    scene?.connectScope(set);
    return ()=>scene?.connectScope(null);
  },[controls]);
  useLayoutEffect(()=>{
    opener.current=()=>expand(true);
    if(full)dialog.current.showModal();
    return ()=>{opener.current=null;};
  },[opener,full]);
  const view=<Eyepiece field={field} update={delta=>controls.current?.setScope(delta)}/>;
  const help=<div className="scope-note">시야를 끌어 재물대를 옮기면 상은 반대로 움직여요. 휠이나 두 손가락으로 배율을 바꿔요. 고배율에서는 미동으로 맞춰요. 표본 크기와 눈금은 교육용 모형 값이에요.</div>;
  return <div className="scope-console">
    <header><Lens size={18}/>현미경 관찰창
      <button type="button" onClick={()=>expand(true)}><Maximize size={16}/>관찰창 크게</button></header>
    {!full&&view}{help}
    {full&&<dialog ref={dialog} className="scope-console scope-dialog" onClose={()=>expand(false)}>
      <header><Lens size={18}/>현미경 관찰창
        <button type="button" onClick={()=>dialog.current.close()}><X size={16}/>실험대로</button></header>
      {view}{help}
    </dialog>}
  </div>;
}
