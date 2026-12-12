import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {ArrowLeft, ArrowRight, BookOpen, Compass, Maximize, Minimize, Minus, Plus, RotateCcw, ScanSearch} from 'lucide-react';
import {recordedPoint} from './fieldSites.js';
import './fieldTrip.css';

function Survey({site,point,record,proceed,started}) {
  const canvas=useRef(null), pins=useRef([]), api=useRef(null);
  const onRecord=useRef(record);
  onRecord.current=record;
  const [focus,arrive]=useState(-1);
  const [hint,tell]=useState('');
  const [phase,phaseTo]=useState('loading');
  const [attempt,retry]=useState(0);
  const [full,expand]=useState(false);
  const panel=useRef(null);
  const chosen=site.points[focus];
  const captured=chosen && point===chosen;
  useEffect(()=>{
    const controller=new AbortController();
    const {signal}=controller;
    const start=async()=>{
      phaseTo('loading');
      const {mountSurvey}=await import('./fieldSurvey.js');
      if(signal.aborted)return;
      const instance=await mountSurvey(canvas.current,site,{
        signal, pins:pins.current,
        onArrive(i){arrive(i);tell('');},
        onRecord(i){onRecord.current(site.points[i]);tell('');},
        onMiss:tell,
      });
      if(!signal.aborted){api.current=instance;phaseTo('ready');}
    };
    start().catch(error=>{
      if(!signal.aborted){console.error(error);phaseTo('failed');}
    });
    return ()=>{controller.abort();api.current=null;};
  },[site,attempt]);
  useLayoutEffect(()=>{
    if(!full)return;
    const node=panel.current;
    const previous=document.activeElement;
    const blocked=[];
    for(let el=node;el&&el!==document.body;el=el.parentElement){
      for(const sibling of el.parentElement.children){
        if(sibling!==el&&sibling instanceof HTMLElement&&!sibling.inert){
          blocked.push(sibling);sibling.inert=true;
        }
      }
    }
    const escape=e=>{if(e.key==='Escape')expand(false);};
    document.addEventListener('keydown',escape);
    canvas.current.focus({preventScroll:true});
    return ()=>{
      document.removeEventListener('keydown',escape);
      blocked.forEach(el=>{el.inert=false;});
      previous?.focus({preventScroll:true});
    };
  },[full]);

  useLayoutEffect(()=>{
    if(captured&&!full&&innerWidth<700){
      panel.current.querySelector('footer').scrollIntoView({block:'nearest',behavior:'instant'});
    }
  },[captured,full]);
  const travel=i=>api.current?.travel(i);
  const ready=phase==='ready';
  return <section className={'field-trip'+(full?' field-full':'')} ref={panel}
    role={full?'dialog':'region'} aria-modal={full||undefined} aria-label={site.name}>
    <header>
      <Compass size={24} aria-hidden/>
      <h2>{site.name}</h2>
      <button type="button" className="field-home" onClick={()=>travel(-1)} disabled={!ready}>
        <RotateCcw size={16}/> 전경
      </button>
      <button type="button" aria-label={full?'원래 크기로':'현장 화면 최대화'} onClick={()=>expand(!full)}>
        {full?<Minimize size={18}/>:<Maximize size={18}/>}
      </button>
    </header>
    <div className="field-scene">
      <canvas ref={canvas} tabIndex={0} aria-label={site.name+' 3D 현장. 방향키로 회전, 숫자 1과 2로 이동, Enter로 관찰, 0으로 전경 보기.'}/>
      {site.points.map((p,i)=><button type="button" key={p.subject}
        ref={el=>{pins.current[i]=el;}} className={'field-pin'+(point===p?' found':'')}
        hidden={!ready||focus!==-1} aria-label={p.label+' 지점으로 이동'} onClick={()=>travel(i)}>
        <b>{i+1}</b>{p.label}
      </button>)}
      {ready && <div className="field-zoom">
        <button type="button" aria-label="가까이 보기" onClick={()=>api.current?.magnify(.82)}><Plus size={18}/></button>
        <button type="button" aria-label="멀리 보기" onClick={()=>api.current?.magnify(1.22)}><Minus size={18}/></button>
      </div>}
      {!ready && <div className="field-wait" role="status">
        {phase==='failed'?<>현장을 열지 못했어요. <button type="button" onClick={()=>retry(n=>n+1)}>다시 열기</button></>:'탐사 장비를 준비하고 있어요…'}
      </div>}
    </div>
    <footer>
      {point && !chosen || captured?<BookOpen size={23}/>:<ScanSearch size={23}/>}
      <div role="status">
        <strong>{focus===-2?'관찰 지점 이동 중…':captured?'관찰 수첩 · '+point.label:
          chosen?chosen.label+'에 도착했어요':point?'수첩에 담은 단서 · '+point.label:'어디부터 살펴볼까요?'}</strong>
        <span>{hint || (focus===-2?'주변을 살펴보세요.':captured?point.note:chosen?
          '화면 속 관찰 대상을 직접 짚어 수첩에 담아요.':point?'다른 지점을 탐사하거나 실험을 이어 가요.':
          '화면을 끌어 둘러보고, 번호를 눌러 이동해요.')}</span>
      </div>
      <button className="field-proceed" type="button" onClick={proceed}>
        {site.id.endsWith('/planet-map')?'우주로 출발':started?'실험 이어가기':point?'비교 실험':'실험 먼저'} <ArrowRight size={16}/>
      </button>
    </footer>
  </section>;
}

export function FieldTrip({site,value,change,children}) {
  const point=recordedPoint(site,value);
  const [visiting,visit]=useState(!point && !value?.fieldStarted);
  const [started,begin]=useState(!visiting);
  function proceed(){
    if(!started)change(current=>({...current,fieldStarted:true}));
    begin(true);visit(false);
  }
  function record(p){
    change(current=>({...current,fieldObservation:{site:site.id,subject:p.subject}}));
  }
  // Keep the actual tools in place during a visit. A run reset remounts both.
  return <>
    {visiting&&<Survey {...{site,point,record,proceed,started}}/>}
    {started&&<div className="field-lens" data-field-site={site.type} hidden={visiting}
      style={visiting?{display:'none'}:undefined}>
      {children(<div className="field-breadcrumb">
        <button type="button" onClick={()=>visit(true)}><ArrowLeft size={14}/> 현장 복귀</button>
        <span>{point?'관찰 수첩 · '+point.label:'현장 단서는 나중에 기록해도 돼요'}</span>
      </div>)}
    </div>}
  </>;
}
