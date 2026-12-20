import React, {useState} from 'react';

function EggComparison(){
  const [sample,select]=useState('달걀 껍데기');
  const [time,setTime]=useState(0);
  const shell=sample==='달걀 껍데기';
  return <>
    <p>같은 크기의 {sample} 조각을 두 용액에 각각 넣은 모형이에요. 시간 손잡이를 움직여 비교하세요.</p>
    <div className="story-controls-row">{['달걀 껍데기','삶은 달걀흰자'].map(name=>
      <button type="button" key={name} aria-pressed={name===sample} onClick={()=>{select(name);setTime(0);}}>{name}</button>)}</div>
    <label>관찰 시간 · {['처음','잠시 뒤','시간이 더 지난 뒤'][time]}
      <input type="range" min="0" max="2" step="1" value={time} onChange={event=>setTime(+event.target.value)} style={{width:'100%'}}/>
    </label>
    <div aria-live="polite">{['묽은 염산 · 산성','묽은 수산화 나트륨 용액 · 염기성'].map((solution,i)=>{
      const reacts=shell ? i===0 : i===1;
      const stage=reacts?time:0;
      return <p key={solution}><strong>{solution}</strong> · {!time?'조각을 넣었어요':!stage?'눈에 띄는 변화가 없어요':
        shell ? (stage===1?'표면에 기포가 생겨요':'기포가 생기며 조각이 작아져요') :
        (stage===1?'흰자 표면이 물러져요':'흰자가 서서히 녹아 용액이 뿌옇게 흐려져요')}</p>;
    })}</div>
    <small>시간과 변화는 비교용이에요. 실제 약품은 선생님의 지도 없이 다루지 마세요.</small>
  </>;
}

function LakeCard(){
  const [caption,setCaption]=useState('');
  const text=['호수 산성화 피해 알림 · 가상 관찰','비교 호수 — 처음과 비슷한 물과 물고기 움직임',
    '시험 호수 — 산성인 물이 들어온 뒤 산성이 뚜렷해지고 물고기 움직임이 줄었어요.',
    '내가 전할 말 — '+caption.trim(),'실제 영향은 생물과 환경에 따라 달라요.'].join('\n');
  return <>
    <label>두 호수의 관찰 결과로 친구에게 어떤 피해를 알리고 싶나요?
      <textarea rows="2" style={{display:'block',width:'100%'}} maxLength={180} value={caption}
        onChange={event=>setCaption(event.target.value)} placeholder="내가 전할 말"/>
    </label>
    <div style={{whiteSpace:'pre-line',overflowWrap:'anywhere'}}>{text}</div>
    {caption.trim()&&<a className="button primary" download="호수-피해-알림.txt" href={'data:text/plain;charset=utf-8,'+encodeURIComponent(text)}>발표 자료 저장</a>}
    <p>이 화면을 보여 주거나 저장한 자료로 친구에게 발표해요. 파일은 내 기기에만 저장돼요.</p>
  </>;
}

export function AcidNotes({quest,entries,ready,comparison}){
  if(quest==='daily-use')return <p className="air-scale-hint">이 모형은 염기성 세제를 써요. 제품마다 성질이 다르고 기름때 제거에는 계면활성제의 역할이 커요.</p>;
  if(quest==='indicator')return ready ? <p className="air-scale-hint">식초는 산성, 베이킹소다 물은 염기성이에요. 두 컵의 색을 물과 비교해 설명해 보세요.</p> : null;
  const mixing=quest==='mixing',lake=quest==='acidification';
  if(lake&&!ready)return null;
  return <details className="air-scale-guide">
    <summary>{lake?'두 호수의 관찰 기록으로 피해 알림 자료 만들기':mixing?'붉은 양배추 지시약으로 비교하기':'달걀 껍데기와 흰자 비교 실험'}</summary>
    {lake?<LakeCard/>:mixing?<>
      <p>같은 양으로 따로 준비한 용액에 BTB 대신 붉은 양배추 지시약을 넣는다면? 기록한 양에 따른 예상 색이에요. 실제 색은 진하기에 따라 달라져요.</p>
      {(comparison??entries).map((dose,i)=>dose&&<p key={i}>{dose} · {['붉은 계열','보라 계열','푸른색~녹색 계열'][i]}</p>)}
      {!entries.some(Boolean)&&<p>피스톤을 밀고 잠시 기다리면 비교할 수 있어요.</p>}
    </>:<EggComparison/>}
  </details>;
}
